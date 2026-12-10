import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game.js';
import { ITEMS } from '../src/catalog.js';
import { markedRune } from '../src/magery.js';
import { SETTLEMENTS, mapEntities, canWalk, spawn } from '../src/map.js';
import { arrivalAt } from '../src/commerce.js';
import { findPath, canStep } from '../src/navigation.js';
import { validateCharacterRecord } from '../src/backup-record.js';

function gameAt(home = 'greyhaven') {
  const store = new Map(),
    storage = { getItem: (k) => store.get(k), setItem: (k, v) => store.set(k, v) };
  let time = 1700000000000;
  const options = { identity: 'traveler', storage, now: () => time, rng: () => 0.45 };
  const game = createGame(options),
    r = game.createCharacter({ name: 'Rene', home });
  assert.equal(r.ok, true);
  function tick(ms) {
    for (let i = 0; i < ms; i += 100) {
      const step = Math.min(100, ms - i);
      time += step;
      game.step(step);
    }
  }
  function reload() {
    game.save();
    const reopened = createGame(options);
    assert.ok(reopened.selectCharacter(r.id).ok);
    return reopened;
  }
  return { game, player: () => game.getState().character, tick, reload, elapse: (ms) => (time += ms) };
}
test('foot routes cross the historical boundary and connect all mainland settlement entrances', () => {
  for (const t of SETTLEMENTS.filter((t) => t.id !== 'starfall')) {
    const path = findPath(spawn, arrivalAt(t.id), 0);
    assert.ok(path, t.name);
    let prior = spawn;
    for (const p of path) {
      assert.ok(Math.abs(prior.x - p.x) <= 1 && Math.abs(prior.y - p.y) <= 1);
      assert.ok(canStep(prior.x, prior.y, p.x - prior.x, p.y - prior.y));
      prior = p;
    }
    assert.deepEqual(prior, arrivalAt(t.id));
  }
  const { game: g, player, tick } = gameAt();
  assert.ok(g.act('interact', { id: 'alderwick-vendor' }).walking);
  assert.equal(g.getState().journey.mode, 'walk');
  tick(30000);
  assert.ok(player().x > 64);
  assert.equal(g.getState().market.townId, 'alderwick');
  assert.equal(g.getState().journey, null);
});
test('work orders require commissioned production; paid receipts persist and refuse a second payment', () => {
  const { game: g, player: c, tick, reload } = gameAt();
  g.act('interact', { id: 'mercer' });
  tick(1500);
  const job = g.getContracts().available.find((j) => j.requiresCraft);
  assert.ok(g.act('acceptContract', { id: job.id }).ok);
  g.act('buy', { item: 'arrow', qty: 8 });
  assert.equal(g.act('deliverContract', { id: job.id }).ok, false);
  g.act('interact', { id: 'orchard-tree' });
  tick(2800);
  assert.ok(g.act('craft', { recipe: 'arrows' }).ok);
  g.act('interact', { id: 'mercer' });
  tick(2800);
  const previous = c().gold;
  assert.ok(g.act('deliverContract', { id: job.id }).ok);
  assert.equal(c().gold, previous + job.reward);
  assert.equal(g.act('deliverContract', { id: job.id }).ok, false);
  const r = reload();
  assert.equal(r.getContracts().completed, 1);
  assert.equal(r.getContracts().reputation.greyhaven, 1);
  assert.notEqual(r.getContracts().available.find((j) => j.requiresCraft).id, job.id);
  validateCharacterRecord(r.backupRecord('traveler', c().id));
});
test('regional supply, freight, discounted local goods and passage work across reloads', () => {
  const { game: g, player: c, elapse, reload } = gameAt('alderwick');
  const market = g.getState().market;
  assert.equal(market.townId, 'alderwick');
  assert.ok(market.buy.log < ITEMS.log.price);
  const order = g.getContracts().available.find((j) => j.destination === 'stonecross');
  assert.ok(g.act('acceptContract', { id: order.id }).ok);
  assert.ok(g.act('buy', { item: order.objective.item, qty: order.required }).ok);
  assert.equal(g.act('deliverContract', { id: order.id }).ok, false);
  const route = g.getPassages().options.find((t) => t.id === 'stonecross'),
    prior = c().gold;
  assert.ok(g.act('bookPassage', { id: route.id }).ok);
  assert.equal(c().gold, prior - route.fare);
  assert.equal(g.getState().journey.mode, 'coach');
  assert.equal(g.act('buy', { item: 'sword' }).ok, false);
  assert.ok(g.act('cancelPassage').ok);
  assert.equal(c().gold, prior);
  g.act('bookPassage', { id: route.id });
  g.save();
  elapse(route.durationMs + 1);
  const r = reload();
  assert.equal(r.getState().market.townId, 'stonecross');
  assert.equal(r.getState().journey, null);
  assert.ok(r.act('deliverContract', { id: order.id }).ok);
  assert.equal(r.getState().character.gold, prior - route.fare + order.reward);
});
test('each town supports a safe start, distinct market and passage back from Starfall', () => {
  for (const town of SETTLEMENTS) {
    const { game: g, player: c, tick } = gameAt(town.id);
    if (town.id === 'greyhaven') {
      g.act('interact', { id: 'mercer' });
      tick(1000);
    }
    assert.ok(canWalk(c().x, c().y));
    assert.equal(g.getState().market.townId, town.id);
    assert.ok(g.getContracts().available.length >= 2);
    assert.ok(g.getPassages().options.length > 0, town.id);
    if (town.id === 'starfall') {
      const ferry = g.getPassages().options.find((t) => t.id === 'greyhaven');
      assert.ok(g.act('bookPassage', { id: 'greyhaven' }).ok);
      tick(ferry.durationMs + 100);
      assert.equal(g.getState().market.townId, 'greyhaven');
    }
  }
});
test('rune coordinates resolve on demand and district simulation exposes local actors', () => {
  const { game: g, player: c } = gameAt('sunspire');
  const id = 'rune-' + c().x + '-' + c().y;
  assert.equal(markedRune(id).x, c().x);
  assert.equal(Object.hasOwn(ITEMS, id), true);
  assert.equal(markedRune('rune-0001-0342'), null);
  assert.equal(markedRune('rune-1024-42'), null);
  assert.ok(Object.keys(ITEMS).length < 100);
  assert.ok(g.getState().entities.length < mapEntities.length / 2);
});
test('a characterless steward exports and atomically rejects malformed shared state', () => {
  const options = { storage: null, now: () => 123456 };
  const a = createGame(options),
    b = createGame(options);
  const site = mapEntities.find((e) => e.id === 'old-oak');
  assert.equal(
    a.applyWorldIntent({ kind: 'harvest', id: site.id, requestId: 'test-claim' }, 'owner', site),
    true,
  );
  const snapshot = a.exportWorldState();
  assert.equal(b.restoreWorldState(snapshot), true);
  assert.deepEqual(b.exportWorldState(), snapshot);
  assert.equal(b.restoreWorldState({ ...snapshot, nodes: [{ id: 'impossible' }] }), false);
  assert.deepEqual(b.exportWorldState(), snapshot);
});

test('an accepted local bounty pays the living hunter, reaches guild standing and refuses duplicate claims', () => {
  const { game: g, player: c, tick } = gameAt();
  g.act('interact', { id: 'mercer' });
  tick(1500);
  for (let repeat = 0; repeat < 3; repeat++) {
    const job = g.getContracts().available.find((w) => w.kind === 'bounty');
    assert.ok(job);
    assert.ok(g.act('acceptContract', { id: job.id }).ok);
    assert.equal(g.act('turnInBounty', { id: job.id }).ok, false);
    const beast = mapEntities.find(
      (e) => e.kind === 'enemy' && e.x === job.target.x && e.y === job.target.y,
    );
    assert.ok(g.act('attack', { id: beast.id }).ok);
    tick(12000);
    assert.equal(g.getContracts().active[0].progress, job.required);
    if (g.getState().warMode) g.act('war', { enabled: false });
    g.act('interact', { id: 'mercer' });
    tick(3000);
    const balance = c().gold;
    assert.ok(g.act('turnInBounty', { id: job.id }).ok);
    assert.equal(c().gold, balance + job.reward);
    assert.equal(g.act('turnInBounty', { id: job.id }).ok, false);
    tick(50000);
  }
  assert.equal(g.getContracts().reputation.greyhaven, 3);
  assert.ok(g.getContracts().available.some((q) => q.level === 3));
});
test('the authored sea lanes support stepwise skiff navigation between named berths', async () => {
  const { PORTS, SEA_LINKS } = await import('../src/map.js'),
    { canSail } = await import('../src/sailing.js');
  for (const crossing of SEA_LINKS) {
    const from = PORTS.find((p) => p.id === crossing.from),
      to = PORTS.find((p) => p.id === crossing.to);
    const path = findPath(from.water, to.water, 0, canSail, 'sea');
    assert.ok(path, crossing.name);
    let old = from.water;
    for (const tile of path) {
      assert.ok(canStep(old.x, old.y, tile.x - old.x, tile.y - old.y, canSail));
      old = tile;
    }
    assert.deepEqual(old, to.water);
  }
});
