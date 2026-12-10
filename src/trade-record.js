import { ITEMS } from './catalog.js';

export const terminal = (t) => t.phase === 'committed' || t.phase === 'aborted';
export const validLot = (lot) =>
  lot &&
  typeof lot === 'object' &&
  Object.keys(lot).length === 2 &&
  (lot.item === 'gold' || Object.hasOwn(ITEMS, lot.item)) &&
  Number.isSafeInteger(lot.qty) &&
  lot.qty > 0 &&
  lot.qty <= 999999;
const tokenValue = (v) => v === null || (typeof v === 'string' && /^\d{1,7}\/\d{1,7}$/.test(v));
const text = (v, max) =>
  typeof v === 'string' &&
  v.length > 0 &&
  v.length <= max &&
  !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(v);
export const validTradeId = (v) => typeof v === 'string' && /^[a-zA-Z0-9_-]{4,80}$/.test(v);
export function isExchangeBook(rows) {
  if (!Array.isArray(rows) || rows.length > 4096 || rows.filter((t) => t && !terminal(t)).length > 1)
    return false;
  const keys = [
    'id',
    'steward',
    'peer',
    'peerChar',
    'name',
    'phase',
    'revision',
    'peerRevision',
    'offer',
    'peerOffer',
    'accepted',
    'peerAccepted',
    'acknowledged',
  ];
  return (
    new Set(rows.map((t) => t?.id)).size === rows.length &&
    rows.every(
      (t) =>
        t &&
        Object.keys(t).every((k) => keys.includes(k)) &&
        validTradeId(t.id) &&
        typeof t.steward === 'boolean' &&
        text(t.peer, 160) &&
        validTradeId(t.peerChar) &&
        text(t.name, 64) &&
        ['inviting', 'invited', 'open', 'preparing', 'prepared', 'committed', 'aborted'].includes(
          t.phase,
        ) &&
        [t.revision, t.peerRevision].every((n) => Number.isInteger(n) && n >= 0 && n <= 1000000) &&
        [t.offer, t.peerOffer].every((lot) => lot === null || validLot(lot)) &&
        tokenValue(t.accepted) &&
        tokenValue(t.peerAccepted) &&
        typeof t.acknowledged === 'boolean',
    )
  );
}
export const portableExchanges = (rows) => (rows || []).every((t) => terminal(t) && t.acknowledged);
export function canRestoreExchanges(oldRows = [], newRows = []) {
  if (!portableExchanges(oldRows) || !portableExchanges(newRows)) return false;
  return oldRows.every((old) =>
    newRows.some(
      (next) =>
        next.id === old.id &&
        next.peer === old.peer &&
        next.phase === old.phase &&
        next.peerChar === old.peerChar &&
        next.steward === old.steward &&
        next.revision === old.revision &&
        next.peerRevision === old.peerRevision,
    ),
  );
}
