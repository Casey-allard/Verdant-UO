import { FIELD_BOSSES } from './field-bosses.js';
import { canAct } from './kernel.js';
import { canWalk } from './map.js';

const rules = {
  cairnmaw: { weak: 'bow', gold: 43, item: 'hide', qty: 4, respawn: 480000 },
  'ash-regent': { weak: 'spell', gold: 65, item: 'ingot', qty: 3, respawn: 780000 },
  'winter-dam': { weak: 'melee', gold: 40, item: 'hide', qty: 5, respawn: 540000 },
  'glass-jackal': { weak: 'bow', gold: 55, item: 'gem', qty: 2, respawn: 660000 },
};
const styles = {
  melee: { reach: 1, power: 9 },
  bow: { reach: 6, power: 7 },
  spell: { reach: 6, power: 12 },
};
const definitions = new Map(FIELD_BOSSES.map((def) => [def.id, def]));
const integer = (n, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= 0 && n <= max;
const token = (s) => typeof s === 'string' && /^[A-Za-z0-9:_-]{1,160}$/.test(s);
const distance = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
function newHunt(def, newId, born) {
  return {
    id: def.id,
    wave: newId(),
    born,
    hp: def.hp,
    revision: 0,
    healAt: 0,
    respawnAt: 0,
    fighters: [],
    victories: [],
  };
}
export const freshHunts = (newId, time) => FIELD_BOSSES.map((def) => newHunt(def, newId, time));
export const huntDefinition = (id) => definitions.get(id);

export function fitHunt(run) {
  const d = definitions.get(run.id),
    rule = rules[d.id];
  return {
    ...d,
    kind: 'fieldBoss',
    alive: run.hp > 0,
    hp: run.hp,
    maxHp: d.hp,
    weakness: rule.weak,
    respawnAt: run.respawnAt,
  };
}
export function refreshHunts(hunts, time, newId) {
  let changed = false;
  for (const run of hunts) {
    const def = definitions.get(run.id);
    if (run.hp === 0) {
      if (time < run.respawnAt) continue;
      const history = run.victories;
      Object.assign(run, newHunt(def, newId, time), { victories: history });
      changed = true;
    } else if (run.hp < def.hp && run.healAt && time >= run.healAt) {
      const pulses = 1 + Math.floor((time - run.healAt) / 4000);
      run.hp = Math.min(def.hp, run.hp + 2 * pulses);
      run.healAt += 4000 * pulses;
      run.revision++;
      changed = true;
      if (run.hp === def.hp) {
        const history = run.victories;
        Object.assign(run, newHunt(def, newId, time), { victories: history });
      }
    }
  }
  return changed;
}
export function huntIntent(run, owner, characterId, style, newId) {
  const f = run.fighters.find((f) => f.owner === owner && f.characterId === characterId);
  return {
    kind: 'hunt-strike',
    id: run.id,
    wave: run.wave,
    beat: (f?.beat || 0) + 1,
    requestId: newId(),
    style,
  };
}
export function acceptHuntStrike(hunts, intent, owner, actor, time) {
  const def = definitions.get(intent?.id),
    style = Object.hasOwn(styles, intent?.style) ? styles[intent.style] : null;
  if (
    !def ||
    !style ||
    intent.kind !== 'hunt-strike' ||
    !token(intent.requestId) ||
    !token(owner) ||
    !token(actor?.characterId) ||
    !integer(time) ||
    !canWalk(actor.x, actor.y) ||
    actor.sailing ||
    actor.transit
  )
    return false;
  const run = hunts.find((r) => r.id === def.id);
  if (
    run.wave !== intent.wave ||
    !canAct(actor.dead === false, distance(def, actor) <= style.reach, run.hp > 0)
  )
    return false;
  let f = run.fighters.find((row) => row.owner === owner);
  if (
    (f && (f.characterId !== actor.characterId || time < f.at + 1450)) ||
    (!f && run.fighters.length >= 17) ||
    intent.beat !== (f?.beat || 0) + 1
  )
    return false;
  const ally = run.fighters.some(
    (other) => other.owner !== owner && time - other.at >= 0 && time - other.at < 7500,
  );
  const rule = rules[def.id];
  const amount = Math.min(run.hp, style.power + (intent.style === rule.weak ? 4 : 0) + (ally ? 3 : 0));
  if (!f) {
    f = { owner, characterId: actor.characterId, beat: 0, at: 0, dealt: 0, backlash: 0 };
    run.fighters.push(f);
  }
  f.beat++;
  f.at = time;
  f.dealt += amount;
  f.backlash += ally ? 1 : intent.style === 'melee' ? 4 : 3;
  run.hp -= amount;
  run.revision++;
  run.healAt = time + 28000;
  if (!run.hp) {
    run.healAt = 0;
    run.respawnAt = time + rule.respawn;
    const shares = run.fighters
      .filter((f) => time - f.at <= 90000)
      .map(({ owner, characterId, backlash }) => ({ owner, characterId, backlash }));
    run.victories = [...run.victories, { wave: run.wave, shares }].slice(-3);
  }
  return true;
}
export function readHunts(rows) {
  if (!Array.isArray(rows) || rows.length !== FIELD_BOSSES.length) return null;
  const out = [];
  const share = (f) => f && token(f.owner) && token(f.characterId) && integer(f.backlash, 10000000);
  for (const [i, v] of rows.entries()) {
    const d = FIELD_BOSSES[i];
    if (
      !v ||
      v.id !== d.id ||
      !token(v.wave) ||
      !integer(v.born) ||
      !integer(v.hp, d.hp) ||
      !integer(v.healAt) ||
      !integer(v.respawnAt) ||
      !integer(v.revision) ||
      Boolean(v.respawnAt) !== (v.hp === 0) ||
      !Array.isArray(v.fighters) ||
      v.fighters.length > 17 ||
      !v.fighters.every(
        (f) => share(f) && integer(f.beat, 1000000) && integer(f.at) && integer(f.dealt, 100000000),
      ) ||
      new Set(v.fighters.map((f) => f.owner)).size !== v.fighters.length ||
      !Array.isArray(v.victories) ||
      v.victories.length > 3
    )
      return null;
    if (
      v.victories.some(
        (w) =>
          !w ||
          !token(w.wave) ||
          !Array.isArray(w.shares) ||
          w.shares.length > 17 ||
          !w.shares.length ||
          !w.shares.every(share) ||
          new Set(w.shares.map((f) => f.owner)).size !== w.shares.length,
      ) ||
      new Set(v.victories.map((w) => w.wave)).size !== v.victories.length
    )
      return null;
    const pick = ({ owner, characterId, backlash }) => ({ owner, characterId, backlash });
    out.push({
      id: v.id,
      wave: v.wave,
      born: v.born,
      hp: v.hp,
      revision: v.revision,
      healAt: v.healAt,
      respawnAt: v.respawnAt,
      fighters: v.fighters.map((f) => ({ ...pick(f), beat: f.beat, at: f.at, dealt: f.dealt })),
      victories: v.victories.map((w) => ({ wave: w.wave, shares: w.shares.map(pick) })),
    });
  }
  return out;
}
export function validHuntLedger(ledger) {
  return (
    ledger === undefined ||
    (Array.isArray(ledger) &&
      ledger.length <= 50000 &&
      ledger.every(
        (r) =>
          r &&
          definitions.has(r.id) &&
          token(r.wave) &&
          integer(r.backlash) &&
          typeof r.paid === 'boolean',
      ) &&
      new Set(ledger.map((r) => r.wave)).size === ledger.length)
  );
}
export function settleHunts(hunts, owner, c) {
  let damage = 0;
  const wins = [];
  function apply(id, wave, f, won) {
    if (!f) return;
    const ledger = (c.huntLedger ??= []);
    let r = ledger.find((r) => r.wave === wave);
    if (!r) {
      if (ledger.length >= 50000) return;
      r = { id, wave, backlash: 0, paid: false };
      ledger.push(r);
    }
    damage += Math.max(0, f.backlash - r.backlash);
    r.backlash = Math.max(r.backlash, f.backlash);
    if (won && !r.paid) {
      const grant = rules[id];
      c.bank.gold += grant.gold;
      c.bank.items[grant.item] = (c.bank.items[grant.item] || 0) + grant.qty;
      r.paid = true;
      wins.push({ name: definitions.get(id).name, ...grant });
    }
  }
  const mine = (f) => f.owner === owner && f.characterId === c.id;
  for (const run of hunts) {
    apply(run.id, run.wave, run.fighters.find(mine), false);
    for (const w of run.victories) apply(run.id, w.wave, w.shares.find(mine), true);
  }
  return { damage, wins };
}
