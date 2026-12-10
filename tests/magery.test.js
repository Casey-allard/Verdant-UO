import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, ITEMS, SPELLS } from '../src/game.js';
import { canWalk, spawn } from '../src/map.js';
import { readGate, poison } from '../src/magery.js';
import { validLot } from '../src/trade-record.js';

function mage(name = 'Mora', rng = () => 0.9) {
  let time = 100000;
  const saves = new Map(),
    storage = { getItem: (id) => saves.get(id), setItem: (id, v) => saves.set(id, v) };
  const game = createGame({ identity: name, storage, now: () => time, rng });
  const c = game.createCharacter({ name, template: 'mage' }).character;
  c.stats.int = c.maxMana = c.mana = 100;
  for (const id of Object.keys(ITEMS)) if (ITEMS[id].type === 'reagent') c.inventory[id] = 40;
  function step(ms) {
    for (let i = 0; i < ms; i += 100) {
      const d = Math.min(ms - i, 100);
      time += d;
      game.step(d);
    }
  }
  const cast = (spell, id) => game.act('cast', { spell, id });
  return { c, game, step, cast, now: () => time };
}
test('fifteen spells span the eight historic circles and require the eight classic reagents', () => {
  assert.equal(SPELLS.length, 15);
  assert.deepEqual([...new Set(SPELLS.map((s) => s.circle))], [1, 2, 3, 4, 5, 6, 7, 8]);
  const regs = new Set(SPELLS.flatMap((s) => Object.keys(s.reagents)));
  assert.equal(regs.size, 8);
  for (const r of regs) assert.equal(ITEMS[r].type, 'reagent');
});

test('Mark makes tangible runes, Recall honors the selected rune, and both ends of a shared gate work', () => {
  const a = mage(),
    b = mage('Sera');
  const at = { x: 10, y: 50 };
  assert.equal(canWalk(at.x, at.y), true);
  Object.assign(a.c, at);
  a.c.inventory.blankRune = 2;
  assert.equal(a.cast('mark').ok, true);
  const island = a.c.selectedRune;
  assert.equal(a.c.inventory.blankRune, 1);
  assert.equal(a.c.inventory[island], 1);
  assert.ok(validLot({ item: island, qty: 1 }));
  // Bank holdings use the same concrete item, preserving its name and coordinates.
  Object.assign(a.c, { x: 24, y: 31 });
  assert.ok(a.game.act('interact', { id: 'tallis' }).ok);
  assert.ok(a.game.act('bank', { item: island, direction: 'deposit' }).ok);
  assert.equal(a.c.bank.items[island], 1);
  assert.equal(a.game.getState().runes.length, 0);
  assert.ok(a.game.act('bank', { item: island, direction: 'withdraw' }).ok);
  a.step(3000);
  Object.assign(a.c, spawn);
  assert.equal(a.cast('mark').ok, true);
  assert.equal(a.c.inventory.blankRune, undefined);
  const harbor = a.c.selectedRune;
  assert.notEqual(harbor, island);
  a.step(3000);
  assert.equal(a.game.act('attuneRune', { item: island }).ok, true);
  assert.equal(a.cast('gateTravel').ok, true);
  const gate = structuredClone(a.c.gate);
  b.step(a.now() - b.now());
  b.game.setTravelGates([{ id: 'Mora', gate }]);
  const ends = b.game.getState().entities.filter((e) => e.kind === 'moongate');
  assert.equal(ends.length, 2);
  assert.equal(b.game.act('interact', { id: ends.find((e) => e.x === spawn.x).id }).ok, true);
  assert.deepEqual([b.c.x, b.c.y], [at.x, at.y]);
  assert.equal(b.game.act('interact', { id: ends.find((e) => e.x === at.x).id }).ok, true);
  assert.deepEqual([b.c.x, b.c.y], [spawn.x, spawn.y]);
  a.step(3500);
  a.c.mana = 100;
  assert.ok(a.cast('recall').ok);
  assert.deepEqual([a.c.x, a.c.y], [at.x, at.y]);
  a.step(2000);
  a.c.mana = 100;
  assert.ok(a.game.act('use', { item: harbor }).ok);
  assert.deepEqual([a.c.x, a.c.y], [spawn.x, spawn.y]);
  assert.equal(a.game.backupRecord('Mora', a.c.id).c.selectedRune, harbor);
  b.step(34000);
  assert.equal(
    b.game.getState().entities.some((e) => e.kind === 'moongate'),
    false,
  );
  assert.equal(readGate({ ...gate, to: { x: -1, y: 4 } }, a.now()), null);
});

test('a failed mark or blocked gate charges neither reagents nor mana', () => {
  const { game, c, cast } = mage();
  const before = c.mana;
  const reagents = c.inventory.pearl;
  c.sailing = true;
  assert.equal(cast('mark').ok, false);
  c.sailing = false;
  delete c.inventory.blankRune;
  assert.equal(cast('recall').ok, false);
  c.inventory.recallRune = 1;
  assert.equal(cast('gateTravel').ok, false);
  Object.assign(c, { x: 24, y: 31 });
  c.house = { x: spawn.x, y: spawn.y };
  assert.equal(cast('recall').ok, false);
  assert.equal(c.mana, before);
  assert.equal(c.inventory.pearl, reagents);
  assert.equal(game.act('attuneRune', { item: 'rune-10-50' }).ok, false);
});

test('timed poison and paralysis survive reload, release on damage and resolve once', () => {
  const a = mage();
  let enemy = a.game.getState().entities.find((e) => e.id === 'crypt-warden');
  Object.assign(a.c, { x: 51, y: 51 });
  a.c.stats.str = a.c.hp = a.c.maxHp = 80;
  assert.ok(a.cast('paralyze', enemy.id).ok);
  const before = enemy.hp;
  const pos = { x: enemy.x, y: enemy.y };
  a.step(2500);
  assert.deepEqual([enemy.x, enemy.y], [pos.x, pos.y]);
  assert.ok(a.cast('poison', enemy.id).ok);
  a.game.save();
  let record = a.game.backupRecord('Mora', a.c.id);
  assert.ok(record.entities.find((e) => e.id === enemy.id).effects.poisonNext);
  a.game.selectCharacter(a.c.id);
  enemy = a.game.getState().entities.find((e) => e.id === enemy.id);
  a.step(3600);
  assert.equal(enemy.hp, before - 2);
  assert.equal(enemy.effects.frozenUntil, undefined);
  assert.ok(a.cast('explosion', enemy.id).ok);
  const hp = enemy.hp;
  a.step(2000);
  assert.equal(enemy.hp, hp);
  a.step(1400);
  assert.ok(enemy.hp <= hp - 18);
  assert.equal(enemy.effects?.blastAt, undefined);
});

test('Cure, Greater Heal and the two defensive buffs respond to the actual player condition', () => {
  const a = mage();
  const c = a.c;
  c.stats.str = c.maxHp = 40;
  c.hp = 1;
  poison(c, a.now());
  assert.equal(a.cast('heal').ok, false);
  assert.equal(a.cast('greaterHeal').ok, false);
  assert.ok(a.cast('cure').ok);
  assert.equal(c.effects.poisonNext, undefined);
  a.step(1500);
  assert.ok(a.cast('heal').ok);
  assert.equal(c.hp, 12);
  a.step(1500);
  assert.ok(a.cast('greaterHeal').ok);
  assert.equal(c.hp, 39);
  a.step(2000);
  assert.ok(a.cast('strength').ok);
  assert.equal(c.effects.strengthUntil, a.now() + 45000);
  a.step(1500);
  assert.ok(a.cast('reactiveArmor').ok);
  assert.equal(c.effects.armorUntil, a.now() + 35000);
  const record = a.game.backupRecord('Mora', c.id);
  assert.ok(record.c.effects.armorUntil);
  a.step(46000);
  assert.equal(c.effects.armorUntil, undefined);
  assert.equal(c.effects.strengthUntil, undefined);
});

test('Chain Lightning arcs between nearby enemies, and Earthquake spares distant targets and cannot kill', () => {
  const a = mage();
  const monsters = ['grey-wolf', 'crypt-warden', 'cellar-rat'].map((id) =>
    a.game.getState().entities.find((e) => e.id === id),
  );
  assert.equal(monsters.length, 3);
  Object.assign(a.c, { x: 31, y: 31 });
  for (const [i, e] of monsters.entries()) Object.assign(e, { x: 31 + i, y: 31, hp: 50, maxHp: 50 });
  assert.ok(a.cast('chainLightning', monsters[0].id).ok);
  assert.deepEqual(
    monsters.map((e) => e.hp),
    [27, 31, 35],
  );
  a.step(3500);
  a.c.mana = 100;
  Object.assign(monsters[0], { x: 30, y: 31, hp: 3 });
  Object.assign(monsters[1], { x: 32, y: 31, hp: 1 });
  Object.assign(monsters[2], { x: 51, y: 50, hp: 19 });
  assert.ok(a.cast('earthquake').ok);
  assert.deepEqual(
    monsters.map((e) => e.hp),
    [2, 1, 19],
  );
});

test('melee Strength and Reactive Armor alter real attack and defence outcomes', () => {
  function fight(enhance) {
    const a = mage('Mora', () => 0.4);
    const c = a.c;
    c.hp = c.maxHp = c.stats.str = 15;
    c.equipment.offhand = null;
    const bolt = a.game.getState().entities.find((e) => e.id === 'crypt-warden');
    if (enhance) {
      assert.ok(a.cast('reactiveArmor').ok);
      a.step(1500);
      assert.ok(a.cast('strength').ok);
    }
    Object.assign(c, { x: 48, y: 50 });
    const original = bolt.hp;
    assert.ok(a.game.act('attack', { id: bolt.id }).ok);
    const dealt = original - bolt.hp;
    a.step(700);
    return { dealt, taken: 15 - c.hp };
  }
  const plain = fight(false),
    warded = fight(true);
  assert.ok(warded.taken < plain.taken);
  assert.ok(warded.dealt > plain.dealt);
});

test('a wharf rat can poison its victim and Cure prevents further pulses', () => {
  const a = mage('Mora', () => 0.1);
  a.c.hp = a.c.maxHp = a.c.stats.str = 45;
  const rat = a.game.getState().entities.find((e) => e.id === 'cellar-rat');
  Object.assign(a.c, { x: rat.x, y: rat.y });
  a.step(700);
  assert.ok(a.c.effects.poisonUntil > a.now());
  Object.assign(a.c, spawn);
  a.step(3500);
  const hp = a.c.hp;
  assert.ok(a.cast('cure').ok);
  a.step(7000);
  assert.ok(a.c.hp >= hp);
});
