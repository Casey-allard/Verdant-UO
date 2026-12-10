import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game.js';
import { mapEntities, spawn } from '../src/map.js';

function shard(name = 'Aldwyn', template = 'warrior', options = {}) {
  let time = 500000;
  const store = new Map();
  const storage = { getItem: (k) => store.get(k), setItem: (k, v) => store.set(k, v) };
  const game = createGame({ storage, rng: () => 0.4, now: () => time, ...options });
  assert.equal(game.createCharacter({ name, template }).ok, true);
  function advance(ms) {
    for (let elapsed = 0; elapsed < ms; elapsed += 100) {
      const dt = Math.min(100, ms - elapsed);
      time += dt;
      game.step(dt);
    }
  }
  function go(id) {
    game.act('interact', { id });
    advance(7000);
  }
  return { game, advance, go, storage, now: () => time, player: () => game.getState().character };
}

test('characters persist under their original PRISM identity and cap at five', () => {
  const { game: g, player } = shard();
  const id = player().id;
  assert.equal(player().maxHp, 45);
  for (const name of ['Ira', 'Oren', 'Will', 'Rowan'])
    assert.equal(g.createCharacter({ name, template: 'mage' }).ok, true);
  assert.equal(g.createCharacter({ name: 'Sixth' }).ok, false);
  g.setIdentity('another');
  assert.deepEqual(g.listCharacters(), []);
  g.setIdentity('local');
  assert.equal(g.listCharacters().length, 5);
  assert.equal(g.selectCharacter(id).character.name, 'Aldwyn');
  assert.equal(g.removeCharacter(id), true);
  assert.equal(g.listCharacters().length, 4);
});

test('harvest, depletion, craft, buy, sell and banking use map proximity', () => {
  const { game: g, player, go } = shard();
  assert.equal(g.act('buy', { item: 'arrow' }).ok, false);
  go('orchard-tree');
  assert.equal(player().inventory.log, 1);
  assert.equal(g.act('interact', { id: 'orchard-tree' }).ok, false);
  assert.equal(g.act('craft', { recipe: 'arrows' }).ok, true);
  assert.equal(player().inventory.arrow, 8);
  go('mercer');
  assert.equal(g.getState().context.type, 'vendor');
  assert.equal(g.act('sell', { item: 'arrow', qty: 3 }).ok, true);
  assert.equal(g.act('buy', { item: 'pickaxe' }).ok, true);
  go('tallis');
  assert.equal(g.act('bank', { item: 'pickaxe', qty: 1 }).ok, true);
  assert.equal(player().inventory.pickaxe, undefined);
  assert.equal(player().bank.items.pickaxe, 1);
  assert.equal(g.act('bank', { item: 'pickaxe', qty: 1, direction: 'withdraw' }).ok, true);
  assert.equal(player().goals.bank, true);
  assert.equal(player().skills.Lumberjacking, 0.1);
  assert.equal(g.act('bank', { item: 'gold', qty: -1 }).ok, false);
});

test('combat leaves lootable remains, and healing and death keep bank contents safe', () => {
  const { game: g, go, advance, player } = shard();
  go('tallis');
  g.act('bank', { item: 'gold', qty: 10 });
  g.act('attack', { id: 'cellar-rat' });
  advance(10000);
  const body = g.getState().corpses.find((b) => b.name.startsWith('Wharf Rat'));
  assert.ok(body);
  assert.equal(g.act('loot', { id: body.id }).ok, true);
  advance(2000);
  assert.ok(player().inventory.hide);
  const warden = mapEntities.find((e) => e.species === 'skeleton');
  g.act('walkTo', { x: warden.x, y: warden.y });
  advance(110000);
  assert.equal(player().dead, true);
  assert.equal(player().gold, 0);
  assert.equal(player().bank.gold, 10);
  assert.equal(g.act('cast', { spell: 'heal' }).ok, false);
  const own = g.getState().corpses.find((b) => b.owner === player().id);
  assert.ok(own?.items.sword);
  g.act('respawn');
  advance(15000);
  assert.equal(player().dead, false);
  g.act('loot', { id: own.id });
  advance(10000);
  assert.ok(player().inventory.sword);
  assert.equal(player().bank.gold, 10);
});

test('spells consume the correct reagents, and a new role can learn skills', () => {
  const { game: g, player, advance, go } = shard('Enid', 'mage');
  const before = player().inventory.pearl;
  g.act('cast', { spell: 'fireball', id: 'cellar-rat' });
  advance(4000);
  assert.equal(player().inventory.pearl, before - 1);
  assert.ok(g.getState().corpses.some((body) => body.name.startsWith('Wharf Rat')));
  go('captain');
  assert.equal(g.act('train', { skill: 'Swordsmanship' }).ok, true);
  assert.equal(player().skills.Swordsmanship, 1);
});

test('a shared harvest claim awards the successful guest exactly once', () => {
  const h = shard('Alice', 'ranger', { identity: 'peer-a' }),
    g = shard('Bob', 'warrior', { identity: 'peer-b' });
  const target = mapEntities.find((e) => e.id === 'orchard-tree');
  let sent = null;
  g.game.setWorldAuthority(false, (intent) => {
    sent = intent;
  });
  g.go(target.id);
  assert.ok(sent);
  assert.equal(g.player().inventory.log, undefined);
  assert.equal(h.game.applyWorldIntent(sent, 'peer-b', spawn), false);
  assert.equal(h.game.applyWorldIntent(sent, 'peer-b', g.player()), true);
  assert.equal(h.game.applyWorldIntent(sent, 'peer-b', g.player()), false);
  g.game.applySharedWorld(h.game.getSharedWorld());
  g.game.applySharedWorld(h.game.getSharedWorld());
  assert.equal(g.player().inventory.log, 1);
});

test('a tamed animal follows orders and keeps its place through a reload', () => {
  const { game: g, player, advance } = shard();
  g.act('tame', { id: 'stray-sheep' });
  advance(6000);
  const p = player().pet;
  assert.equal(p?.species, 'sheep');
  assert.equal(g.act('pet', { command: 'stay' }).ok, true);
  const position = [p.x, p.y];
  g.act('walkTo', { x: spawn.x, y: spawn.y });
  advance(5000);
  assert.deepEqual([p.x, p.y], position);
  g.save();
  g.selectCharacter(player().id);
  assert.equal(player().pet.id, p.id);
  assert.equal(g.getState().entities.find((e) => e.id === 'stray-sheep').alive, false);
  assert.equal(g.act('pet', { command: 'follow' }).ok, true);
  advance(12000);
  assert.ok(Math.max(Math.abs(player().pet.x - player().x), Math.abs(player().pet.y - player().y)) <= 1);
  assert.equal(g.act('pet', { command: 'release' }).ok, true);
  assert.equal(player().pet, null);
});

test('placing a cottage consumes a deed only for a valid plot and stores its lockbox', () => {
  const { game: g, player, advance, go } = shard();
  // A supplied balance isolates plot collision and persistence from the economy tests.
  player().gold = 225;
  go('mercer');
  assert.equal(g.act('buy', { item: 'houseDeed' }).ok, true);
  assert.equal(g.act('placeHouse', { x: player().x, y: player().y }).ok, false);
  assert.equal(player().inventory.houseDeed, 1);
  const plot = { x: 41, y: 31 };
  assert.equal(g.act('walkTo', plot).ok, true);
  advance(6000);
  assert.equal(g.act('placeHouse', plot).ok, true);
  assert.equal(player().inventory.houseDeed, undefined);
  assert.deepEqual([player().x, player().y], [41, 32]);
  assert.equal(g.act('walkTo', plot).ok, false);
  assert.equal(g.act('house', { direction: 'deposit', item: 'bread', qty: 1 }).ok, true);
  g.save();
  g.selectCharacter(player().id);
  assert.equal(player().house.storage.items.bread, 1);
  assert.equal(g.act('house', { direction: 'withdraw', item: 'bread', qty: 1 }).ok, true);
  assert.equal(player().inventory.bread, 2);
});

test('party bandages require adjacency and enforce recovery time and supplies', () => {
  const a = shard(),
    b = shard('Eda', 'mage');
  b.player().hp = 1;
  assert.equal(a.game.givePartyAid({ x: 0, y: 0 }).ok, false);
  assert.equal(a.game.givePartyAid(b.player()).ok, true);
  assert.equal(a.player().inventory.bandage, 2);
  assert.equal(b.game.receivePartyAid(a.player()).ok, true);
  assert.equal(b.player().hp, 8);
  assert.equal(b.game.receivePartyAid(a.player()).ok, false);
  assert.equal(a.game.givePartyAid(b.player()).ok, false);
});

test('rosters refresh across clients, recover an unindexed save and reject control characters', async () => {
  const data = new Map();
  const storage = {
    get length() {
      return data.size;
    },
    key: (i) => [...data.keys()][i],
    getItem: (k) => data.get(k),
    setItem: (k, v) => data.set(k, v),
  };
  const a = createGame({ storage }),
    b = createGame({ storage });
  assert.equal((await a.createCharacterSafely({ name: 'Iona' })).ok, true);
  assert.equal((await b.createCharacterSafely({ name: 'Sable' })).ok, true);
  assert.deepEqual(
    a.listCharacters().map((c) => c.name),
    ['Iona', 'Sable'],
  );
  const rosterKey = [...data.keys()].find((k) => k.endsWith(':roster'));
  data.set(rosterKey, '[]');
  assert.equal(b.listCharacters().length, 2);
  assert.equal(b.createCharacter({ name: 'A\u202eB' }).ok, false);
  assert.equal(b.createCharacter({ name: 'A\nB' }).ok, false);
});

test('a read failure leaves existing durable data untouched and keeps play usable', () => {
  const data = new Map(),
    store = { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) };
  const first = createGame({ storage: store });
  first.createCharacter({ name: 'Saved' });
  const prior = [...data.entries()];
  const other = createGame({
    storage: {
      getItem() {
        throw Error('unavailable');
      },
      setItem: store.setItem,
    },
  });
  assert.equal(other.createCharacter({ name: 'Temporary' }).ok, true);
  assert.equal(other.getState().persistenceWarning, true);
  assert.equal(other.listCharacters()[0].name, 'Temporary');
  assert.deepEqual([...data.entries()], prior);
  assert.equal(createGame({ storage: store }).listCharacters()[0].name, 'Saved');
});

test('advanced creation validates attributes and distinct skills before allocating a slot', () => {
  const game = createGame({ storage: null });
  const custom = {
    stats: { str: 20, dex: 20, int: 25 },
    skills: { Mining: 50, Magery: 30, Tailoring: 20 },
  };
  assert.equal(
    game.createCharacter({ name: 'Morgan', custom: { ...custom, stats: { str: 10, dex: 10, int: 44 } } })
      .ok,
    false,
  );
  assert.equal(
    game.createCharacter({
      name: 'Morgan',
      custom: { ...custom, skills: { Mining: 70, Magery: 15, Tailoring: 15 } },
    }).ok,
    false,
  );
  assert.equal(
    game.createCharacter({ name: 'Morgan', custom: { ...custom, skills: { Mining: 50, Magery: 50 } } })
      .ok,
    false,
  );
  assert.equal(game.listCharacters().length, 0);
  assert.equal(game.createCharacter({ name: 'Morgan', template: 'ranger', custom }).ok, true);
  const c = game.getState().character;
  assert.equal(c.custom, true);
  assert.equal(c.hp, 20);
  assert.equal(c.maxMana, 25);
  assert.equal(c.skills.Mining, 50);
  assert.equal(c.skills.Archery, 0);
  assert.ok(c.inventory.pickaxe && c.inventory.pearl && c.inventory.shears);
});

test('practice honors skill locks and exchanges one tenth at the total skill cap', () => {
  const { game: g, player: c, go } = shard();
  for (const key of Object.keys(c().skills)) c().skills[key] = 0;
  for (const key of [
    'Mining',
    'Magery',
    'Tailoring',
    'Mace Fighting',
    'Wrestling',
    'Healing',
    'Lumberjacking',
  ])
    c().skills[key] = 100;
  go('captain');
  const gold = c().gold;
  assert.equal(g.act('train', { skill: 'Fishing' }).ok, false);
  assert.equal(c().gold, gold);
  assert.equal(g.act('skillLock', { skill: 'Mining', mode: 'down' }).ok, true);
  assert.equal(g.act('skillLock', { skill: 'Fishing', mode: 'locked' }).ok, true);
  assert.equal(g.act('train', { skill: 'Fishing' }).ok, false);
  assert.equal(g.act('skillLock', { skill: 'Fishing', mode: 'up' }).ok, true);
  assert.equal(g.act('train', { skill: 'Fishing' }).ok, true);
  assert.equal(c().skills.Fishing, 1);
  assert.equal(c().skills.Mining, 99);
  assert.equal(
    Object.values(c().skills).reduce((n, v) => n + Math.round(v * 10), 0),
    7000,
  );
  g.save();
  g.selectCharacter(c().id);
  assert.equal(c().skillLocks.Mining, 'down');
});
