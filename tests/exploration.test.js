import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game.js';
import { SETTLEMENTS, canWalk } from '../src/map.js';
import { cacheLocation, explorationInfo, validExploration } from '../src/exploration.js';
import { findPath } from '../src/navigation.js';
import { validateCharacterRecord } from '../src/backup-record.js';

test('every regional survey chart leads to a distinct cache reachable on foot from its town', () => {
  const spots = new Set();
  for (const town of SETTLEMENTS) {
    const cache = cacheLocation(town);
    assert.ok(canWalk(cache.x, cache.y), town.name);
    assert.ok(findPath(town, cache, 0)?.length >= 8, town.name);
    spots.add(cache.x + ',' + cache.y);
  }
  assert.equal(spots.size, 12);
});

test('a surveyor follows a clue, takes a close bearing and recovers one coffer through normal character actions', () => {
  const db = new Map(),
    storage = { getItem: (k) => db.get(k), setItem: (k, v) => db.set(k, v) };
  const game = createGame({ identity: 'surveyor', storage, rng: () => 0.45 });
  const town = SETTLEMENTS.find((t) => t.id === 'alderwick');
  const created = game.createCharacter({ name: 'Mira Reed', home: town.id });
  const current = () => game.getState().character;
  assert.ok(created.ok);
  const balance = current().gold;
  assert.ok(game.act('obtainChart').ok);
  assert.equal(current().gold, balance - 9);
  assert.ok(!game.act('obtainChart').ok);
  assert.ok(!game.act('digTreasure').ok);
  const { chart } = explorationInfo(current());
  assert.match(chart.clue, /Alderwick/);
  assert.ok(game.act('walkTo', chart.place).ok);
  for (let i = 0; i < 500 && game.getState().journey; i++) game.step(140);
  assert.ok(!game.act('digTreasure').ok);
  assert.ok(game.act('survey').ok);
  assert.ok(game.act('digTreasure').ok);
  assert.ok(!game.act('digTreasure').ok);
  assert.ok(current().inventory.gem >= 1);
  assert.equal(current().gold, balance - 9 + 24);
  assert.ok(current().exploration.visited.includes(town.id));
  assert.deepEqual(current().exploration.recovered, [town.id]);
  const record = game.backupRecord('surveyor', created.id);
  validateCharacterRecord(record);
  game.save();
  const next = createGame({ identity: 'surveyor', storage });
  assert.ok(next.selectCharacter(created.id).ok);
  assert.deepEqual(next.getState().character.exploration, current().exploration);
  assert.equal(validExploration({ visited: ['unknown'], recovered: [], chart: null }), false);
  assert.equal(
    validExploration({
      visited: [],
      recovered: [town.id],
      chart: { town: town.id, surveyed: true },
    }),
    false,
  );
});
