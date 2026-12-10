import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { GEOMETRY_SHA, readWorldGeometry } from '../src/world-geometry.js';
import { buildGeometry, SLAB_BYTES } from '../src/geometry-format.js';
import { projectGeometry } from '../src/project-geometry.js';
import { terrainHeight } from '../src/engine.js';

function simulatedStorage(initial) {
  let contents = initial,
    open = false,
    leases = 0;
  const file = {
    async createSyncAccessHandle() {
      assert.equal(open, false);
      open = true;
      leases++;
      return {
        getSize: () => contents.length,
        truncate: (n) => {
          contents = new Uint8Array(n);
        },
        flush() {},
        close() {
          open = false;
        },
        write(src, { at }) {
          const n = Math.min(7091, src.length),
            next = new Uint8Array(Math.max(contents.length, at + n));
          next.set(contents);
          next.set(src.subarray(0, n), at);
          contents = next;
          return n;
        },
        read(dst, { at }) {
          const n = Math.min(dst.length, contents.length - at, 8293);
          if (n > 0) dst.set(contents.subarray(at, at + n));
          return n;
        },
      };
    },
  };
  const dir = { getFileHandle: async () => file };
  return {
    getDirectory: async () => ({ getDirectoryHandle: async () => dir }),
    leased: () => open,
    leases: () => leases,
  };
}
test('the geometry release is the exact seeded Verdant Engine matrix and relief', async () => {
  const binary = await readFile(new URL('../assets/world/greyhaven-geometry-v1.bin', import.meta.url));
  assert.equal(binary.length, 98304);
  assert.equal(createHash('sha256').update(binary).digest('hex'), GEOMETRY_SHA);
  assert.deepEqual(new Uint8Array(binary), await buildGeometry());
  const result = await projectGeometry();
  assert.equal(result.backing, 'memory');
  for (let row = 0; row < 4096; row++)
    assert.equal(result.relief[row], terrainHeight(row % 64, Math.floor(row / 64)));
});
test('vRAM repairs a corrupt geometry slab and serves an exact warm read', async () => {
  const real = await buildGeometry(),
    bad = real.slice();
  bad[12] ^= 0xff;
  const storage = simulatedStorage(bad),
    dest = new Uint8Array(SLAB_BYTES);
  let loads = 0;
  const source = async () => {
    loads++;
    return real;
  };
  assert.deepEqual(await readWorldGeometry(dest, { storage, source }), {
    backing: 'opfs-sync',
    cache: 'filled',
  });
  assert.equal(loads, 1);
  assert.deepEqual(dest, real);
  assert.equal(storage.leased(), false);
  dest.fill(6);
  assert.deepEqual(await readWorldGeometry(dest, { storage, source }), {
    backing: 'opfs-sync',
    cache: 'warm',
  });
  assert.equal(loads, 1);
  assert.deepEqual(dest, real);
  assert.equal(storage.leased(), false);
});
test('blocked storage, a competing tab and a corrupt download recover the same bytes', async () => {
  const real = await buildGeometry(),
    corrupt = real.slice();
  corrupt[761] ^= 12;
  const storage = simulatedStorage(real),
    dest = new Uint8Array(SLAB_BYTES);
  const result = await readWorldGeometry(dest, {
    storage,
    locks: { request: (_id, _flags, work) => work(null) },
    source: async () => corrupt,
  });
  assert.equal(storage.leases(), 0);
  assert.equal(result.backing, 'memory');
  assert.deepEqual(dest, real);
  const denied = {
    getDirectory: async () => {
      throw new Error('OPFS unavailable');
    },
  };
  assert.equal(
    (await readWorldGeometry(dest, { storage: denied, source: async () => real })).backing,
    'memory',
  );
  assert.deepEqual(dest, real);
});
