import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game.js';
import { FIELD_BOSSES } from '../src/field-bosses.js';
import { freshHunts, huntIntent, acceptHuntStrike, refreshHunts, readHunts } from '../src/hunts.js';
import { canWalk } from '../src/map.js';
const [giant, regent] = FIELD_BOSSES;
let counter = 0;
const id = () => 'hunt-test-' + ++counter;
const near = (boss, side) => {
  for (let d = 1; d <= 5; d++)
    if (canWalk(boss.x + side * d, boss.y)) return { x: boss.x + side * d, y: boss.y };
  return { x: boss.x, y: boss.y };
};

test('each fixed lair has independent health, validated range and deterministic recovery', () => {
  const t = 100000,
    runs = freshHunts(id, t);
  assert.equal(runs.length, 4);
  for (const [i, boss] of FIELD_BOSSES.entries()) {
    assert.ok(canWalk(boss.x, boss.y));
    const run = runs[i],
      a = { ...near(boss, 1), dead: false, characterId: 'hunter' };
    const intent = huntIntent(run, 'owner', a.characterId, 'bow', id);
    assert.equal(acceptHuntStrike(runs, intent, 'owner', { ...a, x: 1, y: 1 }, t), false);
    assert.equal(acceptHuntStrike(runs, intent, 'owner', { ...a, transit: true }, t), false);
    assert.equal(acceptHuntStrike(runs, intent, 'owner', a, t), true);
    const hp = run.hp;
    assert.ok(hp < boss.hp);
    assert.equal(acceptHuntStrike(runs, intent, 'owner', a, t + 2000), false);
    const tooFast = huntIntent(run, 'owner', a.characterId, 'bow', id);
    assert.equal(acceptHuntStrike(runs, tooFast, 'owner', a, t + 250), false);
  }
  const hurt = runs[0].hp;
  assert.ok(refreshHunts(runs, t + 28000, id));
  assert.equal(runs[0].hp, hurt + 2);
  assert.deepEqual(readHunts(runs), runs);
  const bad = structuredClone(runs);
  bad[0].fighters[0].backlash = -1;
  assert.equal(readHunts(bad), null);
});

test('two character clients combine archery and magery; both vaults settle once after reload', () => {
  let now = 200000;
  const stores = {};
  function make(owner, template) {
    const mem = (stores[owner] ??= new Map());
    const g = createGame({
      identity: owner,
      storage: { getItem: (k) => mem.get(k), setItem: (k, v) => mem.set(k, v) },
      now: () => now,
      rng: () => 0.4,
    });
    if (g.listCharacters().length) g.selectCharacter(g.listCharacters()[0].id);
    else g.createCharacter({ name: owner, template });
    return g;
  }
  const steward = createGame({ storage: null, now: () => now });
  const a = make('Archer', 'ranger'),
    b = make('Mage', 'mage');
  const actors = [
    [a, 'Archer'],
    [b, 'Mage'],
  ];
  for (const [g, name] of actors) {
    const c = g.getState().character;
    Object.assign(c, near(giant, name === 'Mage' ? 1 : -1));
    g.setWorldAuthority(false, (m) => steward.applyWorldIntent(m, name, { ...c, characterId: c.id }));
    g.applySharedWorld(steward.getSharedWorld());
  }
  // Stay within a single submitted strike per turn. Both characters see the same wave.
  const sync = () => {
    for (const [g] of actors) g.applySharedWorld(steward.getSharedWorld());
  };
  for (let i = 0; i < 30 && steward.getSharedWorld().hunts[0].hp > 0; i++) {
    now += 2000;
    for (const [online] of actors) {
      online.step(1000);
      online.step(1000);
    }
    const [g, name] = actors[i % 2];
    const c = g.getState().character;
    const r =
      name === 'Mage'
        ? g.act('cast', { id: giant.id, spell: 'harm' })
        : g.act('attack', { id: giant.id });
    assert.ok(r.ok, r.message);
    g.act('war', { enabled: false });
    sync();
  }
  const snapshot = steward.exportWorldState(),
    victory = snapshot.hunts[0];
  assert.equal(victory.hp, 0);
  assert.equal(victory.victories.at(-1).shares.length, 2);
  for (const [g] of actors) {
    assert.equal(g.getState().character.bank.gold, 43);
    assert.equal(g.getState().character.bank.items.hide, 4);
    assert.ok(g.getState().character.hp < g.getState().character.maxHp);
    g.applySharedWorld(snapshot);
    assert.equal(g.getState().character.bank.gold, 43);
  }
  assert.ok(a.getState().character.inventory.arrow < 35);
  assert.ok(b.getState().character.inventory.nightshade < 8);
  const rejoined = make('Archer', 'ranger');
  rejoined.setWorldAuthority(false);
  rejoined.applySharedWorld(snapshot);
  assert.equal(rejoined.getState().character.bank.gold, 43);
  const replacement = createGame({ storage: null, now: () => now });
  assert.ok(replacement.restoreWorldState(snapshot));
  now = victory.respawnAt + 1;
  assert.ok(replacement.advanceSharedWorld());
  const reopened = replacement.exportWorldState().hunts[0];
  assert.equal(reopened.hp, giant.hp);
  assert.notEqual(reopened.wave, victory.wave);
  assert.equal(reopened.victories.at(-1).wave, victory.wave);
});

test('a new authority refuses a malformed hunt before changing any other subsystem', () => {
  const host = createGame({ storage: null });
  const old = host.exportWorldState(),
    bad = structuredClone(old);
  bad.hunts[0].hp = regent.hp + 300;
  bad.nodes = [];
  assert.equal(host.restoreWorldState(bad), false);
  assert.deepEqual(host.exportWorldState(), old);
});

test('sustained combat retries a refused outbound strike without spending an extra arrow', () => {
  let now = 100000;
  let attempts = 0;
  const archer = createGame({ storage: null, now: () => now, identity: 'hunter' });
  const c = archer.createCharacter({ name: 'Hunter', template: 'ranger' }).character;
  const steward = createGame({ storage: null, now: () => now });
  Object.assign(c, near(giant, 1));
  archer.setWorldAuthority(false, (intent) => {
    attempts++;
    if (attempts === 1) return false;
    return steward.applyWorldIntent(intent, 'hunter', { ...c, characterId: c.id });
  });
  archer.applySharedWorld(steward.getSharedWorld());
  const arrows = c.inventory.arrow;
  assert.equal(archer.act('attack', { id: giant.id }).ok, false);
  assert.equal(c.inventory.arrow, arrows);
  for (let i = 0; i < 22; i++) {
    now += 100;
    archer.step(100);
    archer.applySharedWorld(steward.getSharedWorld());
  }
  const quarry = steward.getSharedWorld().hunts[0];
  assert.equal(attempts, 2);
  assert.equal(quarry.fighters[0].beat, 1);
  assert.equal(c.inventory.arrow, arrows - 1);
  assert.ok(quarry.hp < giant.hp);
});
