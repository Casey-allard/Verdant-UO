import { SETTLEMENTS, DUNGEONS } from './geography.js';

export const rendezvous = [...SETTLEMENTS, ...DUNGEONS].map(({ id, name, x, y }) => ({ id, name, x, y }));
export const PARTY_CAPACITY = 5;
const uuid = (value) => typeof value === 'string' && /^[\da-f-]{36}$/i.test(value);
const plain = (value, n) =>
  typeof value === 'string' &&
  value.trim().length > 0 &&
  value.length <= n &&
  !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value);
const coordinate = (n) => Number.isSafeInteger(n) && n >= 0 && n < 1024;
const matching = (seat, avatar) =>
  seat && avatar && seat.id === avatar.id && (!seat.characterId || seat.characterId === avatar.characterId);
const canTend = (a, b) =>
  a &&
  b &&
  !a.dead &&
  !b.dead &&
  !a.transit &&
  !b.transit &&
  [a.x, a.y, b.x, b.y].every(coordinate) &&
  Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= 1;
const makeSeat = (p, ticket) => ({
  id: p.id,
  characterId: p.characterId || null,
  name: p.name || 'Traveler',
  ticket,
});
function validRoster(list) {
  return (
    Array.isArray(list) &&
    list.length >= 2 &&
    list.length <= PARTY_CAPACITY &&
    new Set(list.map((s) => s?.id)).size === list.length &&
    new Set(list.map((s) => s?.ticket)).size === list.length &&
    list.every(
      (s) =>
        plain(s?.id, 128) &&
        plain(s.name, 48) &&
        (!s.characterId || plain(s.characterId, 80)) &&
        uuid(s.ticket),
    )
  );
}

// The leader admits consenting characters and distributes the revisioned roster.
// Bandages use a direct authenticated route to the selected character.
export function createParty({ available, local, send, notice, aid }) {
  let group = null,
    invitation = null,
    timer = null,
    marker = null;
  const listeners = new Set(),
    sequences = new Map(),
    rates = new Map();
  const self = () => ({ ...(local() || {}), id: local()?.id || 'local' });
  const leader = () => group?.seats[0].id;
  const isLeader = () => leader() === self().id;
  const seat = (id) => group?.seats.find((p) => p.id === id);
  const peer = (id) => available().find((p) => p.id === id);
  const touch = () => {
    for (const fn of listeners) fn();
  };
  function cancel() {
    clearTimeout(timer);
    timer = null;
    invitation = null;
  }
  function clear() {
    cancel();
    group = null;
    marker = null;
    sequences.clear();
    rates.clear();
    touch();
  }
  function startInvite(p, key, ticket, phase, legacy = false) {
    cancel();
    invitation = { id: p.id, characterId: p.characterId || null, key, ticket, phase, legacy };
    timer = setTimeout(() => {
      cancel();
      touch();
      notice('The party invitation expired.');
    }, 45000);
    touch();
  }
  function transmit(id, op, body = {}) {
    if (!group) return false;
    return send(id, { op, key: group.key, fromSeat: seat(self().id)?.ticket, ...body });
  }
  function broadcast(op, body = {}) {
    let delivered = false;
    for (const s of group?.seats || [])
      if (s.id !== self().id) delivered = transmit(s.id, op, body) || delivered;
    return delivered;
  }
  function publishRoster() {
    broadcast('roster', { version: group.version, seats: group.seats });
    touch();
  }
  function detach(id) {
    if (!seat(id)) return;
    const formerLeader = id === leader();
    group.seats = group.seats.filter((s) => s.id !== id);
    group.version++;
    if (group.seats.length < 2) clear();
    else if (isLeader()) publishRoster();
    else {
      if (formerLeader) transmit(leader(), 'sync');
      touch();
    }
  }
  function invite(id) {
    const p = peer(id);
    if (
      !p ||
      invitation ||
      seat(id) ||
      (group && (group.legacy || !isLeader() || group.seats.length >= PARTY_CAPACITY))
    )
      return false;
    const key = group?.key || crypto.randomUUID(),
      ticket = crypto.randomUUID();
    startInvite(p, key, ticket, 'offered');
    if (send(id, { op: 'invite', key, ticket })) return true;
    cancel();
    touch();
    return false;
  }
  function accept() {
    if (invitation?.phase !== 'invited') return false;
    const h = invitation;
    h.phase = 'accepting';
    touch();
    if (send(h.id, { op: 'accept', key: h.key, ticket: h.ticket })) return true;
    cancel();
    touch();
    return false;
  }
  function cancelInvite() {
    if (!invitation) return false;
    const h = invitation;
    cancel();
    send(h.id, { op: 'cancel', key: h.key, ticket: h.ticket });
    touch();
    return true;
  }
  function leave() {
    if (!group) {
      cancelInvite();
      return;
    }
    if (invitation) cancelInvite();
    if (group.legacy) transmit(group.seats.find((s) => s.id !== self().id).id, 'leave');
    else if (isLeader()) broadcast('handoff', { version: group.version + 1 });
    else transmit(leader(), 'depart');
    clear();
  }
  function admit(p, h) {
    if (!group) group = { key: h.key, version: 0, seats: [makeSeat(self(), crypto.randomUUID())] };
    if (!isLeader() || group.seats.length >= PARTY_CAPACITY || seat(p.id)) return;
    group.seats.push(makeSeat(p, h.ticket));
    group.version++;
    cancel();
    transmit(p.id, 'joined', { ticket: h.ticket, version: group.version, seats: group.seats });
    publishRoster();
    notice(p.name + ' joined the party.');
  }
  function applyRoster(p, msg, joining) {
    if (
      !validRoster(msg.seats) ||
      msg.seats[0].id !== p.id ||
      !matching(msg.seats[0], p) ||
      !Number.isSafeInteger(msg.version) ||
      msg.version < 1
    )
      return;
    const next = msg.seats.find((s) => s.id === self().id);
    if (!matching(next, self()) || next.ticket !== (joining ? invitation.ticket : seat(self().id)?.ticket))
      return;
    if (!joining && (p.id !== leader() || msg.version <= group.version)) return;
    const known = new Map(group?.seats.map((s) => [s.id, s]) || []);
    group = { key: msg.key, version: msg.version, seats: msg.seats.map((s) => makeSeat(s, s.ticket)) };
    for (const [id, old] of known)
      if (seat(id)?.ticket !== old.ticket) {
        sequences.delete('in:' + old.ticket);
        sequences.delete('out:' + old.ticket);
      }
    if (joining) {
      cancel();
      notice('You joined ' + p.name + '’s party.');
    }
    touch();
  }
  function slow(id, kind, interval) {
    const k = id + '|' + kind,
      now = performance.now(),
      time = rates.get(k) ?? -Infinity;
    if (now - time < interval) return true;
    rates.set(k, now);
    return false;
  }
  function describe(event, actor, own = false) {
    if (event.kind === 'chat' && plain(event.text, 240))
      notice('[Party] ' + (own ? 'You' : actor.name) + ': ' + event.text);
    else if (event.kind === 'rally' && coordinate(event.x) && coordinate(event.y)) {
      marker = { x: event.x, y: event.y };
      touch();
      notice(actor.name + ' marked a rally point at ' + marker.x + ', ' + marker.y + '.');
    } else if (event.kind === 'rendezvous') {
      const place = rendezvous.find((p) => p.id === event.place);
      if (!place) return;
      marker = { ...place };
      touch();
      notice(actor.name + ' called a rendezvous at ' + place.name + '.');
    }
  }
  function forward(p, payload) {
    const actor = seat(p.id);
    if (!actor) return false;
    const kind = payload.kind;
    let ev;
    if (kind === 'chat' && plain(payload.text, 240)) ev = { kind, text: payload.text };
    if (kind === 'rally' && coordinate(p.x) && coordinate(p.y)) ev = { kind, x: p.x, y: p.y };
    if (kind === 'rendezvous' && rendezvous.some((d) => d.id === payload.place))
      ev = { kind, place: payload.place };
    if (!ev || slow(p.id, kind, kind === 'chat' ? 300 : 750)) return false;
    broadcast('event', { actor: p.id, actorSeat: actor.ticket, ...ev });
    describe(ev, actor, p.id === self().id);
    return true;
  }
  function action(kind, body = {}) {
    if (!group) return false;
    // Older two-person sessions accepted ordinary direct message operations.
    if (group.legacy) {
      const remote = group.seats.find((s) => s.id !== self().id);
      const delivered = transmit(remote.id, kind, body);
      if (delivered) describe({ kind, ...body, ...(kind === 'rally' ? local() : {}) }, self(), true);
      return delivered;
    }
    if (isLeader()) return forward(self(), { kind, ...body });
    return transmit(leader(), kind, body);
  }
  function receive(p, msg) {
    if (!p || !peer(p.id) || !uuid(msg?.key) || typeof msg.op !== 'string') return;
    const h = invitation,
      op = msg.op;
    if (op === 'invite') {
      if (group || h || performance.now() < (p.nextInvite || 0)) {
        if (h?.ticket !== msg.ticket) send(p.id, { op: 'busy', key: msg.key, ticket: msg.ticket });
        return;
      }
      if (msg.ticket !== undefined && !uuid(msg.ticket)) return;
      p.nextInvite = performance.now() + 5000;
      startInvite(p, msg.key, msg.ticket || msg.key, 'invited', !msg.ticket);
      notice(p.name + ' invited you to a party. Open Party to answer.');
      return;
    }
    // A previous client acknowledges the unique invitation key alone. Preserve that
    // bilateral group until it ends, as it cannot validate a five-seat roster.
    if (
      !group &&
      op === 'accept' &&
      h?.phase === 'offered' &&
      h.id === p.id &&
      h.key === msg.key &&
      (!h.characterId || p.characterId === h.characterId) &&
      msg.ticket === undefined
    ) {
      group = {
        legacy: true,
        key: h.key,
        version: 1,
        seats: [makeSeat(self(), crypto.randomUUID()), makeSeat(p, h.key)],
      };
      cancel();
      transmit(p.id, 'joined');
      touch();
      return;
    }
    if (
      h &&
      h.id === p.id &&
      (!h.characterId || p.characterId === h.characterId) &&
      msg.key === h.key &&
      (msg.ticket === h.ticket || (h.legacy && !msg.ticket))
    ) {
      if (op === 'cancel' || op === 'busy') {
        cancel();
        touch();
        return;
      }
      if (op === 'accept' && h.phase === 'offered') {
        admit(p, h);
        return;
      }
      if (op === 'joined' && h.phase === 'accepting') {
        if (h.legacy && !msg.seats) {
          group = {
            legacy: true,
            key: h.key,
            version: 1,
            seats: [makeSeat(p, h.key), makeSeat(self(), crypto.randomUUID())],
          };
          cancel();
          touch();
        } else applyRoster(p, msg, true);
        return;
      }
    }
    const sender = seat(p.id);
    if (
      !group ||
      msg.key !== group.key ||
      !matching(sender, p) ||
      (!group.legacy && msg.fromSeat !== sender.ticket)
    )
      return;
    if (op === 'roster') {
      applyRoster(p, msg, false);
      return;
    }
    if (op === 'sync' && isLeader()) {
      transmit(p.id, 'roster', { version: group.version, seats: group.seats });
      return;
    }
    if (op === 'handoff' && p.id === leader() && msg.version === group.version + 1) {
      detach(p.id);
      return;
    }
    if ((op === 'depart' || op === 'leave') && (isLeader() || group.legacy)) {
      detach(p.id);
      return;
    }
    if (op === 'chat' || op === 'rally' || op === 'rendezvous') {
      if (group.legacy && !slow(p.id, op, 300))
        describe({ ...msg, kind: op, ...(op === 'rally' ? { x: p.x, y: p.y } : {}) }, sender);
      else if (isLeader()) forward(p, { ...msg, kind: op });
      return;
    }
    if (op === 'event' && p.id === leader()) {
      const actor = seat(msg.actor);
      if (actor && actor.ticket === msg.actorSeat) describe(msg, actor, actor.id === self().id);
    } else if (op === 'aid' && (group.legacy || msg.toSeat === seat(self().id)?.ticket)) {
      const k = 'in:' + sender.ticket,
        old = sequences.get(k) || 0;
      if (!Number.isSafeInteger(msg.seq) || msg.seq !== old + 1) return;
      sequences.set(k, msg.seq);
      if (canTend(local(), p) && aid(p)?.ok) notice(p.name + ' bandaged your wounds.');
    }
  }
  function offerAid(give, id) {
    if (!group) return { ok: false, message: 'Join a party first.' };
    const candidates = group.seats.filter((s) => s.id !== self().id);
    const target = id ? seat(id) : candidates.length === 1 ? candidates[0] : null;
    const p = target && peer(target.id),
      me = self();
    if (!matching(target, p) || p.id === me.id)
      return { ok: false, message: 'Choose a connected party member.' };
    if (!canTend(me, p))
      return { ok: false, message: 'Stand beside your living party member to use a bandage.' };
    const result = give(p);
    if (!result?.ok) return result;
    const k = 'out:' + target.ticket,
      seq = (sequences.get(k) || 0) + 1;
    if (!transmit(p.id, 'aid', { seq, toSeat: target.ticket }))
      return { ok: false, message: 'The bandage was used but the connection closed.' };
    sequences.set(k, seq);
    return { ok: true, message: 'You tended to ' + p.name + '.' };
  }
  function drop(id) {
    if (invitation?.id === id) {
      cancel();
      touch();
    }
    if (!seat(id)) return;
    // A departing leader passes the party to the first remaining admission.
    // Only the leader edits the roster for an ordinary member disconnect.
    if (id === leader() || isLeader()) detach(id);
    else touch();
  }
  return {
    invite,
    accept,
    cancelInvite,
    leave,
    receive,
    drop,
    touch,
    offerAid,
    say: (words) => plain(words, 240) && action('chat', { text: words }),
    rally: () => action('rally'),
    rendezvous: (id) => rendezvous.some((p) => p.id === id) && action('rendezvous', { place: id }),
    state() {
      const members = (group?.seats || [])
        .filter((s) => s.id !== self().id)
        .map((s) => ({ ...s, ...(peer(s.id) || {}), online: matching(s, peer(s.id)) === true }));
      const me = self();
      for (const person of members) person.near = person.online && canTend(me, person);
      const pending = invitation ? peer(invitation.id) : null;
      return {
        phase: group ? 'joined' : invitation?.phase || 'alone',
        member: group ? members[0] : pending,
        members,
        marker,
        isLeader: isLeader(),
        canInvite: isLeader() && !group?.legacy && group.seats.length < PARTY_CAPACITY,
        capacity: group?.legacy ? 2 : PARTY_CAPACITY,
        leaderId: leader(),
        count: group?.seats.length || 0,
        pending: pending && invitation.phase === 'offered' ? pending : null,
        travellers: available()
          .filter((p) => !seat(p.id))
          .map((p) => ({ id: p.id, name: p.name })),
      };
    },
    close() {
      leave();
      clear();
      listeners.clear();
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
