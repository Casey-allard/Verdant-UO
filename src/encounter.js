// The steward owns the Sentinel's HP, turn order and distribution of the vault.
import { canAct } from './kernel.js';
import { canWalk } from './map.js';

export const SENTINEL = Object.freeze({
  id: 'tideglass-sentinel',
  name: 'Tideglass Sentinel',
  kind: 'sentinel',
  species: 'sentinel',
  x: 52,
  y: 50,
  maxHp: 90,
});
export const STRIKE_INTERVAL = 1500;
export const RESPAWN_DELAY = 120000;
const RESONANCE_WINDOW = 5200;
const MAX_FIGHTERS = 17;
const HISTORY_DEPTH = 3;
const textId = (value) => typeof value === 'string' && /^[a-zA-Z0-9:-]{1,80}$/.test(value);
const integer = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
const matches = (row, owner, characterId) => row.owner === owner && row.characterId === characterId;

export function freshEncounter(wave, since) {
  return { wave, since, hp: SENTINEL.maxHp, respawnAt: 0, fighters: [], spoils: [] };
}
export function sentinelEntity(encounter) {
  return { ...SENTINEL, hp: encounter.hp, alive: encounter.hp > 0, respawnAt: encounter.respawnAt };
}
export function nextStrike(encounter, owner, characterId, requestId) {
  const fighter = encounter.fighters.find((row) => matches(row, owner, characterId));
  return {
    kind: 'sentinel-strike',
    id: SENTINEL.id,
    wave: encounter.wave,
    beat: (fighter?.beat ?? 0) + 1,
    requestId,
  };
}

// Input positions come from signed-in session presence. The intention describes only a target and turn.
export function strikeSeal(encounter, intent, owner, actor, time) {
  if (
    intent?.kind !== 'sentinel-strike' ||
    intent.id !== SENTINEL.id ||
    intent.wave !== encounter.wave ||
    !textId(intent.requestId) ||
    !textId(owner) ||
    !textId(actor?.characterId) ||
    !canWalk(actor.x, actor.y)
  )
    return false;
  const near = Math.max(Math.abs(actor.x - SENTINEL.x), Math.abs(actor.y - SENTINEL.y)) <= 1;
  if (!canAct(actor.dead === false, near, encounter.hp > 0)) return false;
  let fighter = encounter.fighters.find((row) => row.owner === owner);
  if (fighter && (fighter.characterId !== actor.characterId || time < fighter.at + STRIKE_INTERVAL))
    return false;
  if (
    intent.beat !== (fighter?.beat ?? 0) + 1 ||
    (!fighter && encounter.fighters.length >= MAX_FIGHTERS)
  )
    return false;
  // The array preserves turn order even when both attacks arrive in the same millisecond.
  const previous = encounter.fighters.at(-1);
  const resonance = previous && previous.owner !== owner && time - previous.at <= RESONANCE_WINDOW;
  const damage = resonance ? 14 : 6;
  if (fighter) encounter.fighters.splice(encounter.fighters.indexOf(fighter), 1);
  else fighter = { owner, characterId: actor.characterId, beat: 0, at: 0, backlash: 0 };
  fighter.beat++;
  fighter.at = time;
  if (previous && !resonance) fighter.backlash += 2;
  encounter.fighters.push(fighter);
  encounter.hp = Math.max(0, encounter.hp - damage);
  if (encounter.hp === 0) {
    encounter.respawnAt = time + RESPAWN_DELAY;
    encounter.spoils.push({
      wave: encounter.wave,
      shares: encounter.fighters.map(({ owner, characterId, backlash }) => ({
        owner,
        characterId,
        backlash,
      })),
    });
    encounter.spoils = encounter.spoils.slice(-HISTORY_DEPTH);
  }
  return true;
}
export function awakenSentinel(encounter, time, nextId) {
  if (encounter.hp || time < encounter.respawnAt) return false;
  Object.assign(encounter, freshEncounter(nextId(), time), { spoils: encounter.spoils });
  return true;
}

// Validate before replacing the last known steward snapshot or touching an inventory.
export function readEncounter(value) {
  const v = value;
  if (
    !v ||
    !textId(v.wave) ||
    !integer(v.since, 0, Number.MAX_SAFE_INTEGER) ||
    !integer(v.hp, 0, SENTINEL.maxHp) ||
    !integer(v.respawnAt, 0, Number.MAX_SAFE_INTEGER) ||
    (v.hp === 0) !== v.respawnAt > 0 ||
    !Array.isArray(v.fighters) ||
    v.fighters.length > MAX_FIGHTERS ||
    !Array.isArray(v.spoils) ||
    v.spoils.length > HISTORY_DEPTH
  )
    return null;
  const share = (p) =>
    p && textId(p.owner) && textId(p.characterId) && integer(p.backlash, 0, 2 * SENTINEL.maxHp);
  const uniqueOwners = (rows) => new Set(rows.map((p) => p.owner)).size === rows.length;
  if (
    !v.fighters.every(
      (p) => share(p) && integer(p.beat, 1, SENTINEL.maxHp) && integer(p.at, 0, Number.MAX_SAFE_INTEGER),
    ) ||
    !uniqueOwners(v.fighters)
  )
    return null;
  if (
    !v.spoils.every(
      (s) =>
        s &&
        textId(s.wave) &&
        Array.isArray(s.shares) &&
        s.shares.length > 0 &&
        s.shares.length <= MAX_FIGHTERS &&
        s.shares.every(share) &&
        uniqueOwners(s.shares),
    ) ||
    new Set(v.spoils.map((s) => s.wave)).size !== v.spoils.length
  )
    return null;
  const pick = ({ owner, characterId, backlash }) => ({ owner, characterId, backlash });
  return {
    wave: v.wave,
    since: v.since,
    hp: v.hp,
    respawnAt: v.respawnAt,
    fighters: v.fighters.map((p) => ({ ...pick(p), beat: p.beat, at: p.at })),
    spoils: v.spoils.map((s) => ({ wave: s.wave, shares: s.shares.map(pick) })),
  };
}

// Ledger and resulting balances are saved together in one character record.
// Keeping the per-wave receipt also covers character changes and browser reconnects.
export function settleEncounter(encounter, owner, character) {
  let backlash = 0,
    awards = 0;
  const ledger = (character.sealLedger ??= []);
  function apply(wave, row, victory) {
    if (!row) return;
    let receipt = ledger.find((r) => r.wave === wave);
    if (!receipt) {
      receipt = { wave, backlash: 0, paid: false };
      ledger.push(receipt);
    }
    backlash += Math.max(0, row.backlash - receipt.backlash);
    receipt.backlash = Math.max(receipt.backlash, row.backlash);
    if (victory && !receipt.paid) {
      receipt.paid = true;
      character.bank.gold += 30;
      character.bank.items.gem = (character.bank.items.gem || 0) + 1;
      awards++;
    }
  }
  const mine = (a) => matches(a, owner, character.id);
  for (const s of encounter.spoils) apply(s.wave, s.shares.find(mine), true);
  apply(encounter.wave, encounter.fighters.find(mine), false);
  return { backlash, awards };
}
