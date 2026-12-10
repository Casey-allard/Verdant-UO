import { ITEMS } from './catalog.js';
import { canTransfer } from './kernel.js';
import { terminal, validLot, validTradeId } from './trade-record.js';

const ok = () => ({ ok: true });
const fail = (message) => ({ ok: false, message });
const label = (lot) => (lot ? lot.qty + ' ' + (ITEMS[lot.item]?.name || 'gold') : 'nothing');
const signature = (t) =>
  t.steward ? t.revision + '/' + t.peerRevision : t.peerRevision + '/' + t.revision;
const matches = (lot, other) => lot?.item === other?.item && lot?.qty === other?.qty;
const getBalance = (c, item) => (item === 'gold' ? c.gold : c.inventory[item] || 0);
function moveBalance(c, lot, sign) {
  if (!lot) return;
  const prior = getBalance(c, lot.item),
    next = prior + sign * lot.qty;
  if (!Number.isSafeInteger(next) || next < 0 || (sign === -1 && !canTransfer(prior, lot.qty)))
    throw Error('Your pack does not contain that offer.');
  if (lot.item === 'gold') c.gold = next;
  else if (next) c.inventory[lot.item] = next;
  else delete c.inventory[lot.item];
}
function row(id, p, steward) {
  return {
    id,
    steward,
    peer: p.id,
    peerChar: p.characterId,
    name: p.name,
    phase: steward ? 'inviting' : 'invited',
    revision: 0,
    peerRevision: 0,
    offer: null,
    peerOffer: null,
    accepted: null,
    peerAccepted: null,
    acknowledged: false,
  };
}
const samePerson = (p, t) => p?.id === t.peer && p.characterId === t.peerChar;
const nearby = (c, p) =>
  c &&
  !c.dead && !c.transit &&
  p &&
  !p.dead && !p.transit &&
  Number.isInteger(p.x) &&
  Number.isInteger(p.y) &&
  Math.max(Math.abs(c.x - p.x), Math.abs(c.y - p.y)) <= 2;
const revision = (n) => Number.isInteger(n) && n >= 0 && n <= 1000000;

export function createTrade(game, { send = () => false, notify = () => {}, now = Date.now } = {}) {
  let peers = [],
    incoming = null;
  const listeners = new Set(),
    retry = new Map();
  const char = () => game.getState().character;
  const book = () => char()?.exchanges || [];
  const live = () => book().find((t) => !terminal(t));
  const record = (id) => book().find((t) => t.id === id);
  const peerFor = (t) => peers.find((p) => samePerson(p, t));
  function emit() {
    for (const fn of listeners) fn();
  }
  function state() {
    return {
      character: char(),
      trade: live() || incoming || null,
      records: book(),
      peers: peers.filter((p) => nearby(char(), p)),
      online: peers,
    };
  }
  function change(id, fn) {
    const result = game.editExchange((c) => {
      const t = c.exchanges.find((t) => t.id === id);
      return t ? fn(t, c) : fail('Exchange not found.');
    });
    emit();
    return result;
  }
  function packet(t, type, extra = {}) {
    if (!char()) return false;
    return send(t.peer, {
      v: 1,
      type,
      tradeId: t.id,
      fromChar: char().id,
      toChar: t.peerChar,
      ...extra,
    });
  }
  function sendState(t) {
    packet(t, 'state', { revision: t.revision, offer: t.offer, accepted: t.accepted });
  }
  function sync(t) {
    if (!t) return;
    switch (t.phase) {
      case 'inviting':
        packet(t, 'invite');
        break;
      case 'open':
        if (!t.steward) packet(t, 'join');
        sendState(t);
        break;
      case 'preparing':
        packet(t, 'prepare', { token: signature(t) });
        break;
      case 'prepared':
        packet(t, 'ready', { token: signature(t) });
        break;
      case 'committed':
      case 'aborted':
        if (t.steward) packet(t, 'decision', { outcome: t.phase, token: signature(t) });
        else if (t.phase === 'aborted' && !t.acknowledged) packet(t, 'cancel');
        else packet(t, 'ack', { outcome: t.phase });
    }
  }
  function add(t, journal) {
    if (live() || book().length >= 4096)
      return fail('Finish the current exchange before starting another.');
    const result = game.editExchange((c) => {
      c.exchanges.push(t);
      return { ok: true, journal };
    });
    if (result.ok) sync(t);
    emit();
    return result;
  }
  function invite(peerId) {
    const p = peers.find((p) => p.id === peerId);
    if (!nearby(char(), p) || !validTradeId(p.characterId))
      return fail('Stand within two paces of a living traveler.');
    if (incoming) return fail('Answer the current invitation first.');
    return add(row(crypto.randomUUID(), p, true), 'You invite ' + p.name + ' to trade.');
  }
  function join() {
    if (!incoming) return fail('There is no invitation.');
    const p = peerFor(incoming);
    if (!nearby(char(), p)) return fail('The other traveler is out of reach.');
    const t = incoming;
    incoming = null;
    t.phase = 'open';
    return add(t, 'You open a trade with ' + t.name + '.');
  }
  function offer(item, qty) {
    const t = live(),
      lot = { item, qty };
    if (!t || t.phase !== 'open' || !nearby(char(), peerFor(t)))
      return fail('Open a trade beside its other participant.');
    if (!validLot(lot) || t.revision >= 1000000)
      return fail('Choose an item or gold and a positive whole quantity.');
    const result = change(t.id, (x, c) => {
      moveBalance(c, x.offer, 1);
      moveBalance(c, lot, -1);
      x.offer = lot;
      x.revision++;
      x.accepted = null;
      x.peerAccepted = null;
      return { ok: true, journal: 'You reserve ' + label(lot) + ' for the exchange.' };
    });
    if (result.ok) sendState(record(t.id));
    return result;
  }
  function accept() {
    const t = live();
    if (!t || t.phase !== 'open' || !t.offer || !t.peerOffer || !nearby(char(), peerFor(t)))
      return fail('Both travelers must be nearby with offers on the table.');
    const r = change(t.id, (x) => {
      x.accepted = signature(x);
      return { ok: true, journal: 'You accept the current terms with ' + x.name + '.' };
    });
    if (r.ok) {
      sendState(record(t.id));
      maybePrepare(record(t.id));
    }
    return r;
  }
  function maybePrepare(t) {
    if (
      !t?.steward ||
      t.phase !== 'open' ||
      !t.offer ||
      !t.peerOffer ||
      t.accepted !== signature(t) ||
      t.peerAccepted !== signature(t) ||
      !nearby(char(), peerFor(t))
    )
      return;
    const r = change(t.id, (x) => {
      x.phase = 'preparing';
      return ok();
    });
    if (r.ok) sync(record(t.id));
  }
  function settle(t, outcome, heardDecision = false) {
    if (terminal(t))
      return t.phase === outcome ? ok() : fail('The trade already has a different decision.');
    return change(t.id, (x, c) => {
      if (outcome === 'committed' && (!x.offer || !x.peerOffer))
        return fail('Both offers are required.');
      const credit = outcome === 'committed' ? x.peerOffer : x.offer;
      // Trade delivery goes into the pack. The original offer was removed on reservation.
      moveBalance(c, credit, 1);
      x.phase = outcome;
      x.acknowledged = heardDecision;
      return {
        ok: true,
        journal:
          outcome === 'committed'
            ? 'Trade completed: ' +
              label(x.offer) +
              ' for ' +
              label(x.peerOffer) +
              ' from ' +
              x.name +
              '.'
            : 'Trade canceled. Reserved goods return to your pack.',
      };
    });
  }
  function cancel() {
    if (incoming) {
      const t = incoming;
      incoming = null;
      packet(t, 'cancel');
      emit();
      return ok();
    }
    const t = live();
    if (!t) return fail('There is no open exchange.');
    if (t.phase === 'prepared') {
      packet(t, 'cancel');
      return { ok: true, message: 'Cancellation requested. The steward must confirm the outcome.' };
    }
    const r = settle(t, 'aborted');
    if (r.ok) sync(record(t.id));
    return r;
  }
  function receive(m, p) {
    const c = char();
    if (
      !c ||
      m?.v !== 1 ||
      !validTradeId(m.tradeId) ||
      m.toChar !== c.id ||
      m.fromChar !== p?.characterId ||
      typeof p.id !== 'string'
    )
      return;
    let t = record(m.tradeId);
    if (!t) {
      if (m.type === 'invite' && nearby(c, p) && !live() && (!incoming || incoming.id === m.tradeId)) {
        const fresh = !incoming;
        incoming = row(m.tradeId, p, false);
        if (fresh) notify(p.name + ' wants to trade.');
        emit();
      } else if (
        m.type === 'decision' &&
        m.outcome === 'aborted' &&
        incoming?.id === m.tradeId &&
        samePerson(p, incoming)
      ) {
        packet(incoming, 'ack', { outcome: 'aborted' });
        incoming = null;
        emit();
      } else if (m.type === 'decision' && m.outcome === 'aborted') {
        // An abandoned invitation created no escrow on this device.
        packet({ id: m.tradeId, peer: p.id, peerChar: p.characterId }, 'ack', { outcome: 'aborted' });
      }
      return;
    }
    if (!samePerson(p, t)) return;
    if (terminal(t)) {
      if (m.type === 'decision' && !t.steward && m.outcome === t.phase) {
        if (!t.acknowledged)
          change(t.id, (x) => {
            x.acknowledged = true;
            return ok();
          });
        packet(t, 'ack', { outcome: t.phase });
      } else if (m.type === 'ack' && t.steward && m.outcome === t.phase) {
        if (!t.acknowledged)
          change(t.id, (x) => {
            x.acknowledged = true;
            return ok();
          });
      } else if (t.steward && ['ready', 'cancel', 'join', 'state'].includes(m.type)) sync(t);
      else if (!t.steward && m.type === 'prepare') sync(t);
      return;
    }
    if (m.type === 'invite' && !t.steward) {
      sync(t);
      return;
    }
    if (m.type === 'join' && t.steward && t.phase === 'inviting') {
      if (!nearby(c, p)) {
        cancel();
        return;
      }
      if (
        change(t.id, (x) => {
          x.phase = 'open';
          return { ok: true, journal: x.name + ' joins your exchange.' };
        }).ok
      )
        sendState(record(t.id));
      return;
    }
    if (m.type === 'state' && ['open', 'preparing'].includes(t.phase)) {
      if (
        !revision(m.revision) ||
        (!validLot(m.offer) && !(m.offer === null && m.revision === 0)) ||
        m.revision < t.peerRevision
      )
        return;
      if (m.revision === t.peerRevision && !matches(t.peerOffer, m.offer)) return;
      const newer = m.revision > t.peerRevision;
      const key = t.steward ? t.revision + '/' + m.revision : m.revision + '/' + t.revision;
      const consent = m.accepted === key ? key : null;
      if (!newer && consent === t.peerAccepted) return;
      const r = change(t.id, (x) => {
        if (newer) {
          x.peerRevision = m.revision;
          x.peerOffer = m.offer ? { item: m.offer.item, qty: m.offer.qty } : null;
          x.accepted = null;
          x.phase = 'open';
        }
        x.peerAccepted = consent;
        return ok();
      });
      if (r.ok) {
        if (newer) sendState(record(t.id));
        maybePrepare(record(t.id));
      }
      return;
    }
    if (m.type === 'prepare' && !t.steward) {
      if (t.phase === 'prepared') {
        sync(t);
        return;
      }
      if (
        t.phase !== 'open' ||
        !t.offer ||
        !t.peerOffer ||
        m.token !== signature(t) ||
        t.accepted !== m.token
      ) {
        sendState(t);
        return;
      }
      if (!nearby(c, p)) {
        cancel();
        return;
      }
      const r = change(t.id, (x) => {
        x.phase = 'prepared';
        return { ok: true, journal: 'Both offers are locked. Waiting for the steward’s decision.' };
      });
      if (r.ok) sync(record(t.id));
      return;
    }
    if (m.type === 'ready' && t.steward && t.phase === 'preparing' && m.token === signature(t)) {
      const r = settle(t, nearby(c, p) ? 'committed' : 'aborted');
      if (r.ok) sync(record(t.id));
      return;
    }
    if (m.type === 'decision' && !t.steward) {
      const commit = m.outcome === 'committed';
      if (!commit && m.outcome !== 'aborted') return;
      if (commit && (t.phase !== 'prepared' || m.token !== signature(t))) return;
      if (settle(t, m.outcome, true).ok) packet(t, 'ack', { outcome: m.outcome });
      return;
    }
    if (m.type === 'cancel' && t.steward) {
      if (settle(t, 'aborted').ok) sync(record(t.id));
    }
  }
  function updatePeers(value = []) {
    peers = value;
    for (const t of book()) {
      if (
        (!terminal(t) || !t.acknowledged) &&
        peerFor(t) &&
        now() - (retry.get(t.id) ?? -Infinity) > 1800
      ) {
        retry.set(t.id, now());
        sync(t);
      }
    }
    emit();
  }
  return {
    state,
    invite,
    join,
    offer,
    accept,
    cancel,
    receive,
    updatePeers,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
