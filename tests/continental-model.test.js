import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';

function characterStorage() {
  const rows = new Map();
  return {
    getItem: (key) => rows.get(key) ?? null,
    setItem: (key, value) => rows.set(key, value),
    key: (index) => [...rows.keys()][index],
    get length() { return rows.size; },
  };
}

// One fresh kernel isolates the cold address cache from the rest of the game.
// Counting actual guest instances makes this a deterministic memory/work bound.
test('one million continental tile addresses need at most 1,024 Wasm district checks', async (t) => {
  const { sectorOf } = await import('../src/kernel.js?cold-continental-grid');
  const Original = WebAssembly.Instance;
  let instances = 0;
  WebAssembly.Instance = new Proxy(Original, {
    construct(target, args) {
      instances++;
      return Reflect.construct(target, args);
    },
  });
  try {
    for (let axis = 0; axis < 1024; axis++) assert.equal(sectorOf(axis), Math.floor(axis / 64));
    assert.equal(instances, 1024);
    const begin = performance.now();
    let lastDistrict = 0;
    for (let y = 0; y < 1024; y++) {
      for (let x = 0; x < 1024; x++) {
        const district = 16 * sectorOf(y) + sectorOf(x);
        assert.equal(district, 16 * Math.floor(y / 64) + Math.floor(x / 64));
        lastDistrict = district;
      }
    }
    for (const invalid of [Infinity, NaN, -1, 1024, Number.MAX_SAFE_INTEGER, 7.5, '1000'])
      assert.equal(sectorOf(invalid), -1);
    assert.equal(instances, 1024, 'warm traversal and invalid coordinates allocate no guest instances');
    assert.equal(lastDistrict, 255);
    t.diagnostic(`Full warm address sweep took ${Math.round(performance.now() - begin)} ms`);
  } finally {
    WebAssembly.Instance = Original;
  }
});

test('the original Greyhaven release archive migrates and restores a distant marked rune', async () => {
  const { readFile } = await import('node:fs/promises');
  const { createGame } = await import('../src/game.js');
  const { createBackup, openBackup } = await import('../src/backups.js');
  const { validateCharacterRecord } = await import('../src/backup-record.js');
  const { createPrism } = await import('../vendor/stitch/src/prism-id.js');
  const { SETTLEMENTS, canWalk } = await import('../src/map.js');
  const { markedRune } = await import('../src/magery.js');
  const { exploreAction, cacheLocation } = await import('../src/exploration.js');
  // Exported by c2da588bd27df14c63ae83d014b38639ca4b1b9c, the 64×64 release.
  const old = JSON.parse(await readFile(new URL('fixtures/greyhaven-v1-character.json', import.meta.url)));
  assert.equal(Object.hasOwn(old.c.skills, 'Cartography'), false);
  const identity = await createPrism();
  const restored = await openBackup(identity, await createBackup(identity, old));
  assert.equal(restored.record.c.skills.Cartography, 0);
  assert.equal(restored.record.c.bank.gold, 87);
  assert.equal(restored.record.c.inventory.log, 12);
  assert.equal(Object.hasOwn(old.c.skills, 'Cartography'), false, 'migration leaves the source archive intact');
  const corrupt = structuredClone(old);
  delete corrupt.c.skills.Archery;
  assert.throws(() => validateCharacterRecord(corrupt), /skills/);

  const game = createGame({ identity: identity.prism, storage: characterStorage() });
  const receipt = game.previewRestore(identity.prism, restored.record);
  await game.restoreRecord(identity.prism, restored.record, receipt);
  const { character } = game.selectCharacter(old.c.id);
  assert.deepEqual([character.x, character.y], [31, 31]);
  const city = SETTLEMENTS.find((place) => place.id === 'sunspire');
  assert.ok(city.x > 800 && city.y > 600 && canWalk(city.x, city.y));
  character.x = city.x;
  character.y = city.y;
  const rune = 'rune-' + city.x + '-' + city.y;
  assert.equal(markedRune(rune).id, rune);
  character.inventory[rune] = 1;
  character.selectedRune = rune;
  const surveyor = { train: () => {}, hasMerchant: true };
  assert.equal(exploreAction('obtainChart', character, surveyor).ok, true);
  Object.assign(character, cacheLocation(city));
  assert.equal(exploreAction('survey', character, surveyor).ok, true);
  assert.equal(exploreAction('digTreasure', character, surveyor).ok, true);
  assert.equal(exploreAction('digTreasure', character, surveyor).ok, false);
  character.x = city.x;
  character.y = city.y;
  const distant = await openBackup(identity, await createBackup(identity, game.backupRecord(identity.prism, character.id)));
  assert.deepEqual([distant.record.c.x, distant.record.c.y], [city.x, city.y]);
  assert.equal(distant.record.c.selectedRune, rune);
  assert.equal(distant.record.c.inventory[rune], 1);
  const destinationStorage = characterStorage();
  const destination = createGame({ identity: identity.prism, storage: destinationStorage });
  await destination.restoreRecord(identity.prism, distant.record, destination.previewRestore(identity.prism, distant.record));
  const reloaded = createGame({ identity: identity.prism, storage: destinationStorage });
  assert.equal(reloaded.selectCharacter(old.c.id).ok, true);
  const state = reloaded.getState();
  assert.deepEqual([state.character.x, state.character.y], [city.x, city.y]);
  assert.equal(state.selectedRune, rune);
  assert.ok(state.character.exploration.recovered.includes(city.id));
  assert.equal(state.character.exploration.chart, null);
  assert.equal(state.character.bank.gold, old.c.bank.gold);
  const outside = structuredClone(distant.record);
  outside.c.x = 1024;
  assert.throws(() => validateCharacterRecord(outside), /world position/);
});

test('crossing all 256 map districts and queuing distant geometry keeps resident slabs bounded', async (t) => {
  const { getChunk, residentMapChunks, MAP_CHUNK_LIMIT } = await import('../src/map.js');
  const { getChunkGeometry, residentGeometryChunks, GEOMETRY_CHUNK_LIMIT } = await import('../src/world-projection.js');
  const { HW, HH } = await import('../src/world-art.js');
  const { terrainHeight } = await import('../src/engine.js');
  const started = performance.now();
  const origin = getChunk(0, 0);
  const originGround = origin.ground.slice();
  for (let cy = 0; cy < 16; cy++) {
    for (let cx = 0; cx < 16; cx++) {
      const chunk = getChunk(cx, cy);
      assert.deepEqual([chunk.cx, chunk.cy, chunk.ground.length, chunk.blocked.length], [cx, cy, 4096, 4096]);
      assert.ok(residentMapChunks() <= MAP_CHUNK_LIMIT);
    }
  }
  assert.equal(MAP_CHUNK_LIMIT, 12);
  assert.equal(residentMapChunks(), MAP_CHUNK_LIMIT);
  assert.notEqual(getChunk(0, 0), origin, 'the original map slab was evicted');
  assert.deepEqual(getChunk(0, 0).ground, originGround, 'an evicted district regenerates identically');
  const elapsed = performance.now() - started;
  assert.equal(GEOMETRY_CHUNK_LIMIT, 9);
  await Promise.all(Array.from({ length: 16 }, async (_, cy) => {
    const cx = 15;
    const pending = getChunkGeometry(cx, cy);
    assert.ok(residentGeometryChunks() <= GEOMETRY_CHUNK_LIMIT);
    const geometry = await pending;
    assert.equal(geometry.projection, 'VerdantUI SIMD128');
    for (const row of [0, 63, 64, 2032, 4095]) {
      const x = cx * 64 + row % 64, y = cy * 64 + Math.floor(row / 64);
      assert.equal(geometry.planeX[row], (x - y) * HW);
      assert.equal(geometry.planeY[row], (x + y) * HH);
      assert.equal(geometry.relief[row], terrainHeight(x, y));
    }
    assert.ok(residentGeometryChunks() <= GEOMETRY_CHUNK_LIMIT);
  }));
  assert.equal(residentGeometryChunks(), GEOMETRY_CHUNK_LIMIT);
  await assert.rejects(getChunkGeometry(16, 15), RangeError);
  assert.equal(getChunk(15, 16), null);
  t.diagnostic(`Generated all 256 map districts in ${Math.round(elapsed)} ms`);
});
