// A pinned steward publishes only a shared-world snapshot whose write has
// completed. The operator supplies a private disk bridge to its own browser.
import { validChronicle } from './chronicle.js';
import { createGame } from './game.js';
import { getPrismIdentity, joinShard } from './network.js';
import { sectorOf } from './kernel.js';

function emptyChronicle() {
  return { harvests: 0, actions: 0, clears: 0, districts: {}, honors: [] };
}

function completedWaves(world) {
  const waves = [];
  const sentinel = world.sentinel;
  if (sentinel && sentinel.hp === 0) waves.push({ id: 'tideglass-sentinel', wave: sentinel.wave });
  for (const expedition of world.expeditions || []) {
    if (expedition.stage === 'complete') waves.push({ id: expedition.id, wave: expedition.wave });
  }
  for (const hunt of world.hunts || []) {
    if (hunt.hp === 0) waves.push({ id: hunt.id, wave: hunt.wave });
  }
  return waves;
}

function recordAction(previous, before, after, intent, actor, now) {
  const ledger = structuredClone(previous);
  const sx = sectorOf(actor.x),
    sy = sectorOf(actor.y);
  const region = sx + ',' + sy;
  const entry = (ledger.districts[region] ||= { actions: 0, harvests: 0, clears: 0 });
  ledger.actions++;
  entry.actions++;
  if (intent.kind === 'harvest') {
    ledger.harvests++;
    entry.harvests++;
  }
  const cleared = new Set(completedWaves(before).map((w) => w.id + '/' + w.wave));
  for (const win of completedWaves(after)) {
    if (cleared.has(win.id + '/' + win.wave)) continue;
    ledger.clears++;
    entry.clears++;
    ledger.honors.unshift({ ...win, name: actor.name, region, at: now });
  }
  ledger.honors.length = Math.min(ledger.honors.length, 24);
  return ledger;
}

// The previous durable state stays observable throughout an in-flight write.
// An ambiguous write stops authority until the operator reloads the disk copies.
export async function openSteward({ load, save, onStatus = () => {}, network = {}, now = Date.now }) {
  const { id } = await getPrismIdentity();
  const held = await load(id);
  const game = createGame({ identity: id, storage: null, now });
  let revision = held?.revision ?? 0;
  let ledger = held?.chronicle ?? emptyChronicle();
  if (
    held &&
    (held.steward !== id ||
      held.v !== 1 ||
      !validChronicle(held.chronicle) ||
      !game.restoreWorldState(held.world))
  )
    throw new Error('The saved realm could not be restored for this Prism device.');
  game.setWorldAuthority(true);
  let committed = game.getSharedWorld(),
    closed = false,
    fault = null,
    queue = Promise.resolve();
  let lastArchive = held ? JSON.stringify(held.world) : '';
  async function write(changedLedger) {
    const world = game.exportWorldState();
    const encoded = JSON.stringify(world);
    if (encoded === lastArchive && changedLedger === ledger && revision) return false;
    const record = { v: 1, steward: id, revision: revision + 1, world, chronicle: changedLedger };
    try {
      await save(record);
    } catch (error) {
      fault = error;
      onStatus({
        state: 'failed',
        detail: 'Persistent save failed. Restart to reconcile the realm archive.',
      });
      throw error;
    }
    revision = record.revision;
    ledger = changedLedger;
    lastArchive = encoded;
    committed = structuredClone(game.getSharedWorld());
    return true;
  }
  await write(ledger);
  function serialize(action) {
    const pending = queue.then(() => {
      if (fault) throw fault;
      if (!closed) return action();
    });
    queue = pending.catch(() => {});
    return pending;
  }
  const conn = await joinShard({
    ...network,
    steward: id,
    service: true,
    onStatus(value) {
      if (!fault) onStatus(value);
    },
    getWorld: () => committed,
    getChronicle: () => ({ ...ledger, revision }),
    onWorldIntent(intent, prism, actor) {
      return serialize(async () => {
        const before = committed;
        if (!game.applyWorldIntent(intent, prism, actor)) return false;
        await write(recordAction(ledger, before, game.getSharedWorld(), intent, actor, now()));
        return true;
      });
    },
  });
  // Replenishment and time-based encounter transitions continue while no
  // player character is present. The archive changes only when the world does.
  let refreshPending = false;
  const timer = setInterval(() => {
    if (fault || refreshPending) return;
    refreshPending = true;
    serialize(async () => {
      game.advanceSharedWorld?.();
      if (await write(ledger)) conn.publishWorld();
    })
      .catch(() => {})
      .finally(() => {
        refreshPending = false;
      });
  }, 1500);
  return {
    id,
    info: () => ({ id, revision, failed: Boolean(fault), travellers: conn.getPeers().length }),
    async close() {
      clearInterval(timer);
      conn.close();
      await queue;
      closed = true;
    },
  };
}
