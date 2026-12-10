import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame } from '../src/game.js';
import { canWalk, terrainAt } from '../src/map.js';
import { validateCharacterRecord } from '../src/backup-record.js';
import { openBackup } from '../src/backups.js';
import { markedRune } from '../src/magery.js';
import { legacyTownLanding, migrateTownRecord } from '../src/town-migration.js';
import { createPrism, sealPrivate } from '../vendor/stitch/src/prism-id.js';

// Exported with the published ccd9df8 game and its original collision and rune validator.
const fixture = JSON.parse(
  readFileSync(new URL('./fixtures/ccd9df8-reedbank-mage.json', import.meta.url)),
);
const pos = ({ x, y }) => ({ x, y });
function storage() {
  const rows = new Map();
  return {
    getItem: (k) => rows.get(k) ?? null,
    setItem: (k, v) => rows.set(k, v),
    key: (i) => [...rows.keys()][i],
    get length() {
      return rows.size;
    },
  };
}
function storeOld(disk, owner, record) {
  const prefix = 'verdant-uo:v1:' + encodeURIComponent(owner) + ':';
  disk.setItem(prefix + 'roster', JSON.stringify([record.c.id]));
  disk.setItem(prefix + 'char:' + record.c.id, JSON.stringify(record));
}
function checkRestored(c) {
  assert.deepEqual(pos(c), { x: 210, y: 366 });
  assert.equal(canWalk(c.x, c.y), true);
  for (const key of [
    'inventory',
    'bank',
    'selectedRune',
    'equipment',
    'goals',
    'chestClaimAt',
    'skills',
    'stats',
  ])
    assert.deepEqual(c[key], fixture.c[key], key);
  assert.equal(canWalk(c.gate.from.x, c.gate.from.y), true);
  assert.notDeepEqual(c.gate.from, c.gate.to);
}
test('a ccd9df8 raw character moves to the canal bank, retaining vault, claims and usable marked rune', () => {
  const owner = 'previous-member',
    disk = storage(),
    old = structuredClone(fixture);
  assert.equal(terrainAt(old.c.x, old.c.y), 'water');
  assert.equal(canWalk(146, 85), false, 'Alderwick built on this former rune destination');
  storeOld(disk, owner, old);
  const game = createGame({ storage: disk, identity: owner });
  const selected = game.selectCharacter(old.c.id);
  assert.equal(selected.ok, true);
  checkRestored(selected.character);
  const next = createGame({ storage: disk, identity: owner });
  checkRestored(next.selectCharacter(old.c.id).character);
  const rune = markedRune(old.c.selectedRune);
  assert.deepEqual(pos(rune), { x: 146, y: 84 });
  assert.equal(rune.id, old.c.selectedRune);
  assert.equal(next.act('cast', { spell: 'recall' }).ok, true);
  assert.deepEqual(pos(next.getState().character), pos(rune));
});

test('a previously sealed payload with original coordinates restores safely through a new roster', async () => {
  const session = await createPrism(),
    disk = storage(),
    format = 'shards-of-verdant/character';
  const { address, sealed } = await sealPrivate(session, {
    at: Date.now(),
    format,
    version: 1,
    owner: session.prism,
    snapshot: JSON.stringify(fixture),
  });
  const data = JSON.stringify({ format, version: 1, owner: session.prism, address, sealed });
  const opened = await openBackup(session, data);
  checkRestored(opened.record.c);
  const game = createGame({ identity: session.prism, storage: disk });
  const preview = game.previewRestore(session.prism, opened.record);
  await game.restoreRecord(session.prism, opened.record, preview);
  checkRestored(game.selectCharacter(fixture.c.id).character);
  assert.deepEqual(pos(fixture.c), { x: 210, y: 367 });
});

test('existing town and harbor ground stay exact; permanent obstacles and malformed coordinates remain invalid', () => {
  for (const position of [
    { x: 31, y: 31 },
    { x: 206, y: 374 },
  ]) {
    const record = structuredClone(fixture);
    Object.assign(record.c, position);
    delete record.c.gate;
    assert.deepEqual(pos(validateCharacterRecord(record).c), position);
    assert.strictEqual(migrateTownRecord(record), record);
  }
  for (const position of [
    { x: 158, y: 93 },
    { x: -1, y: 367 },
    { x: '0210', y: 367 },
    { x: 210.1, y: 367 },
  ]) {
    const record = structuredClone(fixture);
    Object.assign(record.c, position);
    assert.equal(legacyTownLanding(position.x, position.y), null);
    assert.equal(markedRune('rune-' + position.x + '-' + position.y), null);
    assert.throws(() => validateCharacterRecord(record), /world position/);
    const disk = storage();
    storeOld(disk, 'sample', record);
    assert.equal(
      createGame({ identity: 'sample', storage: disk }).selectCharacter(record.c.id).ok,
      false,
    );
  }
});
