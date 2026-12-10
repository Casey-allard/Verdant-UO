import {validHuntLedger} from './hunts.js';
import { validAdventureJournal } from './expeditions.js';
import { validExploration } from './exploration.js';
import { validContracts,validPassage } from './commerce.js';
import { MARKED_RUNES, readGate } from './magery.js';
import { isExchangeBook } from './trade-record.js';
import { ITEMS, SKILLS, TEMPLATES } from './catalog.js';
import { WORLD_SIZE, canWalk, mapEntities } from './map.js';
import { canSail } from './sailing.js';

import { migrateTownRecord } from './town-migration.js';

const entityById=new Map(mapEntities.map(e=>[e.id,e]));
const knownItem = (id) => Object.hasOwn(ITEMS,id);
const templateIds = TEMPLATES.map((t) => t.id);
const int = (n, max = Number.MAX_SAFE_INTEGER, min = 0) =>
  Number.isSafeInteger(n) && n >= min && n <= max;
const text = (value, max) => typeof value === 'string' && value.length > 0 && value.length <= max;
const bool = (value) => typeof value === 'boolean';
const id = (value) => text(value, 100) && /^[a-zA-Z0-9_-]+$/.test(value);
const dict = (value) =>
  !!value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;
const fields = (value, allowed) =>
  dict(value) && Object.keys(value).every((key) => allowed.includes(key));
const pairs = (value, fn) => dict(value) && Object.entries(value).every(([key, val]) => fn(key, val));
const list = (value, fn) => Array.isArray(value) && value.every(fn);
const place = (o) => int(o.x, WORLD_SIZE - 1) && int(o.y, WORLD_SIZE - 1);
const bag = (value) => pairs(value, (key, amount) => knownItem(key) && int(amount));
const vault = (value) => fields(value, ['gold', 'items']) && int(value.gold) && bag(value.items);
const optional = (value, fn) => value === undefined || fn(value);

function check(condition, field) {
  if (!condition) throw new Error(`Invalid saved ${field}.`);
}

function pet(p) {
  return (
    p === null ||
    (fields(p, [
      'id',
      'kind',
      'species',
      'name',
      'x',
      'y',
      'alive',
      'hp',
      'maxHp',
      'command',
      'attackId',
      'nextAttack',
      'aboard',
    ]) &&
      p.kind === 'pet' &&
      id(p.id) &&
      p.id.startsWith('pet-') &&
      ['wolf', 'rat', 'sheep'].includes(p.species) &&
      text(p.name, 64) &&
      place(p) &&
      bool(p.alive) &&
      int(p.maxHp, 1000, 1) &&
      int(p.hp, p.maxHp) &&
      ['follow', 'guard', 'stay', 'attack'].includes(p.command) &&
      (p.attackId === null || id(p.attackId)) &&
      Number.isFinite(p.nextAttack) &&
      p.nextAttack >= 0 &&
      optional(p.aboard, bool))
  );
}

function house(h) {
  return (
    h === null ||
    (fields(h, ['id', 'kind', 'name', 'x', 'y', 'alive', 'storage']) &&
      h.kind === 'house' &&
      h.id === 'player-house' &&
      text(h.name, 80) &&
      place(h) &&
      bool(h.alive) &&
      vault(h.storage))
  );
}

function savedGate(gate) {
  if (gate === null) return true;
  if (
    !fields(gate, ['id', 'from', 'to', 'until']) ||
    !int(gate.until) ||
    !fields(gate.from, ['x', 'y']) ||
    !fields(gate.to, ['x', 'y'])
  )
    return false;
  // An expired gate still describes a valid old save. Its live endpoints are filtered by the gameplay clock.
  return Boolean(readGate(gate, Math.min(Date.now(), gate.until - 1)));
}

function creatureEffects(effects) {
  return (
    fields(effects, ['poisonUntil', 'poisonNext', 'frozenUntil', 'blastAt', 'blastDamage']) &&
    Object.entries(effects).every(([key, value]) =>
      key === 'blastDamage' ? int(value, 100) : int(value),
    )
  );
}

function checkCharacter(c) {
  check(
    fields(c, [
      'id',
      'name',
      'template',
      'appearance',
      'stats',
      'x',
      'y',
      'hp',
      'maxHp',
      'stamina',
      'maxStamina',
      'mana',
      'maxMana',
      'dead',
      'gold',
      'inventory',
      'equipment',
      'skills',
      'bank',
      'pet',
      'house',
      'goals',
      'kills',
      'createdAt',
      'custom',
      'skillLocks',
      'facing',
      'chestClaimAt',
      'islandCacheAt',
      'sailing',
      'sealLedger',
      'frontier',
      'exchanges',
      'effects',
      'gate',
      'selectedRune','huntLedger',
      'contracts', 'transit','exploration','expeditionLedger','expeditionQuests',
    ]),
    'character fields',
  );
  check(
    id(c.id) &&
      text(c.name, 96) &&
      [...c.name].length <= 24 &&
      c.name.trim() === c.name &&
      !/[\u0000-\u001f\u007f]/u.test(c.name) &&
      templateIds.includes(c.template),
    'character identity',
  );
  check(
    fields(c.appearance, ['color']) &&
      optional(c.appearance.color, (v) => typeof v === 'string' && /^#[\da-f]{3,8}$/i.test(v)),
    'appearance',
  );
  check(
    fields(c.stats, ['str', 'dex', 'int']) &&
      ['str', 'dex', 'int'].every((k) => int(c.stats[k], 100, 1)) &&
      Object.values(c.stats).reduce((a, b) => a + b, 0) <= 225,
    'attributes',
  );
  check(
    optional(c.sailing, bool) && (c.sailing ? canSail(c.x, c.y) : canWalk(c.x, c.y)),
    'world position',
  );
  check(
    optional(c.facing, (v) => Array.isArray(v) && v.length === 2 && v.every((n) => int(n, 1, -1))),
    'facing',
  );
  check(
    c.maxHp === c.stats.str &&
      c.maxMana === c.stats.int &&
      c.maxStamina === c.stats.dex &&
      int(c.hp, c.maxHp) &&
      int(c.stamina, c.maxStamina) &&
      int(c.mana, c.maxMana) &&
      bool(c.dead) &&
      c.dead === (c.hp === 0),
    'vitals',
  );
  check(int(c.gold) && bag(c.inventory) && vault(c.bank), 'possessions');
  check(
    fields(c.equipment, ['weapon', 'armor', 'offhand']) &&
      ['weapon', 'armor', 'offhand'].every(
        (k) =>
          c.equipment[k] === null ||
          (knownItem(c.equipment[k]) &&
            ITEMS[c.equipment[k]].type === k &&
            c.inventory[c.equipment[k]] > 0),
      ),
    'equipment',
  );
  check(
    pairs(c.skills, (k, n) => SKILLS.includes(k) && int(n * 10, 1000)) &&
      Object.values(c.skills).reduce((sum, n) => sum + Math.round(n * 10), 0) <= 7000 &&
      SKILLS.every((k) => Object.hasOwn(c.skills, k)),
    'skills',
  );
  check(
    optional(c.custom, bool) &&
      optional(c.skillLocks, (v) =>
        pairs(v, (k, n) => SKILLS.includes(k) && ['up', 'down', 'locked'].includes(n)),
      ),
    'skill settings',
  );
  check(pet(c.pet) && house(c.house), 'home or companion');
  check(
    int(c.kills) &&
      int(c.createdAt) &&
      optional(c.chestClaimAt, int) &&
      optional(c.islandCacheAt, int) &&
      pairs(
        c.goals,
        (k, v) => id(k) && !['constructor', 'prototype', '__proto__'].includes(k) && bool(v),
      ),
    'journal',
  );
  check(
    optional(
      c.effects,
      (v) =>
        fields(v, ['strengthUntil', 'armorUntil', 'poisonUntil', 'poisonNext']) &&
        Object.values(v).every((n) => int(n)),
    ) &&
      optional(c.gate, savedGate) &&
      optional(c.selectedRune, (r) => r === 'recallRune' || Object.hasOwn(MARKED_RUNES, r)),
    'magery',
  );
  check(validHuntLedger(c.huntLedger),'field hunt receipts');
  check(validAdventureJournal(c),'expedition journal');
  check(optional(c.exploration,validExploration)&&optional(c.contracts,validContracts)&&optional(c.transit,validPassage),'travel and commissions');
  check(optional(c.exchanges, isExchangeBook), 'player trades');
  check(
    optional(
      c.frontier,
      (v) =>
        fields(v, ['murders', 'until', 'detained']) &&
        int(v.murders, 1000000) &&
        int(v.until) &&
        int(v.detained),
    ),
    'frontier convictions',
  );
  check(
    optional(c.sealLedger, (rows) =>
      list(
        rows,
        (r) =>
          fields(r, ['wave', 'backlash', 'paid']) &&
          text(r.wave, 160) &&
          int(r.backlash) &&
          bool(r.paid),
      ),
    ),
    'encounter receipts',
  );
}

export function validateCharacterRecord(record) {
  check(
    fields(record, ['v', 'c', 'corpses', 'entities', 'log', 'nodes']) && record.v === 1,
    'record version',
  );
  // The original v1 shard predated Cartography. Preserve every existing skill and
  // require all of the original roster while admitting its new starting value.
  if (dict(record.c) && dict(record.c.skills) && !Object.hasOwn(record.c.skills, 'Cartography')) {
    record = { ...record, c: { ...record.c, skills: { ...record.c.skills, Cartography: 0 } } };
  }
  record = migrateTownRecord(record);
  checkCharacter(record.c);
  check(
    list(
      record.corpses,
      (b) =>
        fields(b, ['id', 'kind', 'name', 'x', 'y', 'owner', 'items', 'gold', 'expires']) &&
        b.kind === 'corpse' &&
        id(b.id) &&
        text(b.name, 100) &&
        place(b) &&
        bag(b.items) &&
        int(b.gold) &&
        int(b.expires) &&
        (b.owner === undefined || b.owner === record.c.id),
    ),
    'corpses',
  );
  check(
    list(
      record.entities,
      (e) =>
        fields(e, ['id', 'alive', 'hp', 'x', 'y', 'respawnAt', 'effects']) &&
        ['enemy', 'sheep'].includes(entityById.get(e.id)?.kind) &&
        place(e) &&
        bool(e.alive) &&
        optional(e.hp, (n) => int(n, 10000)) &&
        int(e.respawnAt) &&
        optional(e.effects, creatureEffects),
    ),
    'creatures',
  );
  check(
    list(
      record.log,
      (l) =>
        fields(l, ['id', 'time', 'text', 'kind']) &&
        int(l.id) &&
        int(l.time) &&
        text(l.kind, 64) &&
        text(l.text, 4096),
    ) && record.log.length <= 100,
    'log',
  );
  check(
    list(
      record.nodes,
      (n) =>
        fields(n, ['id', 'owner', 'requestId', 'readyAt']) &&
        entityById.has(n.id) &&
        text(n.owner, 512) &&
        id(n.requestId) &&
        int(n.readyAt),
    ),
    'resource nodes',
  );
  return record;
}
