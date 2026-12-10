import { frontierOutcome } from './kernel.js';
import { isGuarded, WORLD_SIZE } from './map.js';

const COOLDOWN = 2000;
const WARRANT = 120000;
const DETENTION = 12000;
const VALID_FOR = 8000;
const DAMAGE = 5;
const MURDERER = 5;
const tag = (value) => typeof value === 'string' && value.length > 0 && value.length <= 80;
const nearby = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= 1;
const guarded = (p) => isGuarded(p.x, p.y);
const alive = (p) =>
  p &&
  tag(p.characterId) &&
  !p.dead &&
  !p.transit &&
  Number.isInteger(p.hp) &&
  p.hp > 0 &&
  [p.x, p.y].every((v) => Number.isInteger(v) && v >= 0 && v < WORLD_SIZE);
const innocent = (record, now) => record.murders < MURDERER && record.until <= now;
const blank = () => ({ murders: 0, until: 0, detained: 0 });

function validateRecord(value, now) {
  if (
    !value ||
    !Number.isInteger(value.murders) ||
    value.murders < 0 ||
    value.murders > 1000000 ||
    ![value.until, value.detained].every(
      (n) => Number.isSafeInteger(n) && n >= 0 && n <= now + WARRANT + 10000,
    )
  )
    return null;
  return { murders: value.murders, until: value.until, detained: value.detained };
}

function merge(a, b) {
  return {
    murders: Math.max(a.murders, b.murders),
    until: Math.max(a.until, b.until),
    detained: Math.max(a.detained, b.detained),
  };
}

// Recover existing device convictions together with the portable character record.
export function frontierRecord(owner, character, storage, now = Date.now()) {
  const key =
    'verdant-uo:frontier:1:' + encodeURIComponent(owner) + ':' + encodeURIComponent(character.id);
  let saved = validateRecord(character.frontier, now) || blank();
  try {
    const local = validateRecord(JSON.parse(storage?.getItem(key) || 'null'), now);
    if (local) saved = merge(saved, local);
  } catch {}
  return saved;
}

// Identity authentication, membership and ordering come from the live Stitch session.
// Consent is scoped to this connection and character. Only convictions persist locally.
export function createFrontier({
  identity,
  game,
  session,
  now = Date.now,
  nonce = () => crypto.randomUUID(),
  storage,
}) {
  const localId = typeof identity === 'string' ? identity : identity?.id;
  const character = game.getState().character;
  if (!character?.id || !localId) throw Error('Frontier requires a character and PRISM identity.');
  const characterId = character.id;
  const key =
    'verdant-uo:frontier:1:' + encodeURIComponent(localId) + ':' + encodeURIComponent(characterId);
  try {
    storage ??= globalThis.localStorage;
  } catch {}
  let saved = frontierRecord(localId, character, storage, now());
  let enabled = false,
    token = nonce(),
    revision = 0,
    closed = false,
    currentLeader = null,
    lastRequest = -Infinity;
  const states = new Map(),
    routes = new Set(),
    pending = new Map(),
    seen = new Map(),
    accepted = new Map(),
    struck = new Map(),
    subscriptions = new Set();
  const notice = (msg) => game.frontierNotice?.(msg);
  const change = () => {
    for (const fn of subscriptions) fn();
  };
  const selfState = () => ({ characterId, enabled, token, revision, ...saved });
  const selfAvatar = () => {
    const c = game.getState().character;
    return c?.id === characterId
      ? { id: localId, characterId, name: c.name, x: c.x, y: c.y, hp: c.hp, dead: c.dead, transit: Boolean(c.transit) }
      : null;
  };
  const players = () => session()?.getPeers() || [];
  const player = (id) => (id === localId ? selfAvatar() : players().find((p) => p.id === id));
  const stateOf = (id) => (id === localId ? selfState() : states.get(id));
  // Frontier consents are exchanged by the enrolled browsers. The dedicated
  // world service governs persistent encounters and has no player character.
  const leader = () => session()?.getFrontierLeader?.() || session()?.getLeader();
  function send(id, packet) {
    if (id === localId) {
      receive(localId, packet);
      return true;
    }
    return !!session()?.sendFrontier(id, packet);
  }
  function announce() {
    for (const id of routes) send(id, { op: 'state', ...selfState() });
  }
  function record(id, characterIdOfRecord, value) {
    const current = stateOf(id);
    if (!current || current.characterId !== characterIdOfRecord) return;
    if (id === localId) {
      saved = merge(saved, value);
      character.frontier = { ...saved };
      game.save?.();
      try {
        storage?.setItem(key, JSON.stringify(saved));
      } catch {}
    } else states.set(id, { ...current, ...merge(current, value) });
  }
  function trim() {
    const t = now();
    for (const [id, entry] of pending) if (t - entry.time > VALID_FOR) pending.delete(id);
    for (const entries of [seen, accepted, struck])
      for (const [id, at] of entries) if (t - at > 60000) entries.delete(id);
  }
  function touch() {
    if (closed) return;
    const nextLeader = leader();
    if (nextLeader !== currentLeader) {
      pending.clear();
      currentLeader = nextLeader;
    }
    const peers = players();
    const active = new Set(peers.map((p) => p.id));
    for (const id of routes)
      if (!active.has(id)) {
        routes.delete(id);
        states.delete(id);
      }
    for (const p of peers)
      if (!routes.has(p.id)) {
        routes.add(p.id);
        send(p.id, { op: 'state', intro: true, ...selfState() });
      }
    trim();
    change();
  }
  function setEnabled(value) {
    if (closed || !session() || !selfAvatar()) return false;
    const next = Boolean(value);
    if (enabled !== next) {
      enabled = next;
      token = nonce();
      revision++;
      announce();
      change();
    }
    return true;
  }
  function matched(id, display, char, epoch) {
    const status = stateOf(id);
    return (
      alive(display) &&
      status?.characterId === display.characterId &&
      char === display.characterId &&
      epoch === status.token
    );
  }
  function publish(packet) {
    for (const id of routes) send(id, packet);
    send(localId, packet);
  }
  function arrest(attacker, profile) {
    const value = {
      ...blank(),
      murders: profile.murders,
      until: now() + WARRANT,
      detained: now() + DETENTION,
    };
    publish({
      op: 'law',
      issued: now(),
      event: nonce(),
      offender: attacker.id,
      char: attacker.characterId,
      value,
      reason: 'guards',
    });
  }
  function fresh(time) {
    return Number.isSafeInteger(time) && Math.abs(time - now()) <= VALID_FOR;
  }
  function evaluate(from, req) {
    if (leader() !== localId || from === req.target || !tag(req.id) || !fresh(req.issued)) return;
    const attacker = player(from),
      target = player(req.target);
    if (
      !matched(from, attacker, req.fromChar, req.fromToken) ||
      !matched(req.target, target, req.toChar, req.toToken) ||
      !nearby(attacker, target)
    )
      return;
    const profile = stateOf(from),
      previous = struck.get(from),
      requestKey = from + '|' + req.id;
    const outcome = frontierOutcome(
      profile.enabled,
      stateOf(req.target).enabled,
      guarded(attacker) || guarded(target),
    );
    if (
      outcome === 'decline' ||
      seen.has(requestKey) ||
      profile.detained > now() ||
      (previous !== undefined && now() - previous < COOLDOWN)
    )
      return;
    seen.set(requestKey, now());
    struck.set(from, now());
    if (outcome === 'intercept') {
      arrest(attacker, profile);
      return;
    }
    const id = nonce();
    const hit = {
      op: 'hit',
      id,
      from,
      target: req.target,
      fromChar: req.fromChar,
      toChar: req.toChar,
      fromToken: req.fromToken,
      toToken: req.toToken,
      damage: DAMAGE,
      issued: now(),
    };
    pending.set(id, { hit, time: now(), innocent: innocent(stateOf(req.target), now()) });
    send(req.target, hit);
  }
  function takeHit(from, p) {
    if (
      from !== leader() ||
      p.target !== localId ||
      !tag(p.id) ||
      accepted.has(p.id) ||
      p.damage !== DAMAGE ||
      !fresh(p.issued)
    )
      return;
    const a = player(p.from),
      b = selfAvatar();
    if (
      !matched(p.from, a, p.fromChar, p.fromToken) ||
      !matched(localId, b, p.toChar, p.toToken) ||
      !nearby(a, b)
    )
      return;
    if (frontierOutcome(stateOf(p.from).enabled, enabled, guarded(a) || guarded(b)) !== 'strike') return;
    accepted.set(p.id, now());
    const result = game.applyFrontierDamage(DAMAGE, a.name);
    if (result?.ok) send(from, { op: 'receipt', id: p.id, dead: result.dead === true });
  }
  function complete(from, p) {
    if (leader() !== localId || typeof p.dead !== 'boolean') return;
    const ticket = pending.get(p.id);
    if (!ticket || ticket.hit.target !== from || now() - ticket.time > VALID_FOR) return;
    pending.delete(p.id);
    const { hit } = ticket,
      offender = stateOf(hit.from);
    if (!offender || offender.characterId !== hit.fromChar) return;
    const value = {
      murders: Math.min(1000000, offender.murders + Number(ticket.innocent && p.dead)),
      until: ticket.innocent ? now() + WARRANT : offender.until,
      detained: offender.detained,
    };
    publish({
      op: 'law',
      issued: now(),
      event: p.id,
      offender: hit.from,
      char: hit.fromChar,
      value,
      reason: ticket.innocent ? (p.dead ? 'murder' : 'crime') : 'lawful',
    });
  }
  function receive(from, p) {
    if (closed || !p || typeof p !== 'object' || !player(from)) return;
    trim();
    if (p.op === 'state') {
      const old = states.get(from),
        data = validateRecord(p, now());
      if (
        from === localId ||
        !data ||
        !tag(p.token) ||
        !tag(p.characterId) ||
        player(from)?.characterId !== p.characterId ||
        typeof p.enabled !== 'boolean' ||
        !Number.isSafeInteger(p.revision) ||
        p.revision < 0 ||
        (old && p.revision < old.revision)
      )
        return;
      states.set(from, {
        ...merge(old?.characterId === p.characterId ? old : blank(), data),
        enabled: p.enabled,
        characterId: p.characterId,
        token: p.token,
        revision: p.revision,
      });
      if (p.intro === true) send(from, { op: 'state', ...selfState() });
      change();
    } else if (p.op === 'strike') evaluate(from, p);
    else if (p.op === 'hit') takeHit(from, p);
    else if (p.op === 'receipt') complete(from, p);
    else if (
      p.op === 'law' &&
      from === leader() &&
      fresh(p.issued) &&
      tag(p.event) &&
      tag(p.char) &&
      !accepted.has('law|' + p.event)
    ) {
      const value = validateRecord(p.value, now());
      if (!value || !['guards', 'murder', 'crime', 'lawful'].includes(p.reason)) return;
      accepted.set('law|' + p.event, now());
      record(p.offender, p.char, value);
      if (p.offender === localId && p.char === characterId) {
        notice(
          {
            guards: 'Harbor guards stop your attack. You are detained for 12 seconds.',
            murder: 'You have killed an innocent traveler. A murder is recorded.',
            crime: 'You have wounded an innocent traveler. You are flagged criminal for two minutes.',
            lawful: 'Your strike landed against a wanted traveler.',
          }[p.reason],
        );
      }
      change();
    }
  }
  function attack(id) {
    const a = selfAvatar(),
      b = player(id),
      other = stateOf(id);
    if (
      closed ||
      !enabled ||
      !leader() ||
      id === localId ||
      !other?.enabled ||
      other.characterId !== b?.characterId ||
      !alive(a) ||
      !alive(b) ||
      !nearby(a, b) ||
      saved.detained > now()
    )
      return false;
    const sent = send(leader(), {
      op: 'strike',
      id: nonce(),
      issued: now(),
      fromChar: characterId,
      fromToken: token,
      target: id,
      toChar: other.characterId,
      toToken: other.token,
    });
    if (sent) {
      lastRequest = now();
      change();
    }
    return sent;
  }
  function status(record) {
    if (record.murders >= MURDERER) return 'Murderer';
    if (record.until > now()) return 'Criminal';
    return 'Innocent';
  }
  return {
    setEnabled,
    attack,
    receive,
    touch,
    state() {
      const a = selfAvatar();
      return {
        enabled,
        online: !!session() && !closed,
        murders: saved.murders,
        status: status(saved),
        guarded: !!a && guarded(a),
        cooldown: Math.max(0, Math.ceil((lastRequest + COOLDOWN - now()) / 1000)),
        detained: Math.max(0, Math.ceil((saved.detained - now()) / 1000)),
        targets: players().flatMap((p) => {
          const s = states.get(p.id);
          if (!s?.enabled || s.characterId !== p.characterId || !alive(p)) return [];
          return [
            {
              id: p.id,
              name: p.name,
              nearby: alive(a) && nearby(a, p),
              guarded: guarded(p),
              status: status(s),
            },
          ];
        }),
      };
    },
    subscribe(fn) {
      subscriptions.add(fn);
      return () => subscriptions.delete(fn);
    },
    close() {
      if (!closed) {
        if (enabled) setEnabled(false);
        closed = true;
        pending.clear();
        subscriptions.clear();
      }
    },
  };
}
