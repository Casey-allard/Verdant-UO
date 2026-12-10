import { MemoryBackingStore, OpfsSyncBackingStore } from '../vendor/verdant-ui/vram-backing.js';
import { districtHashes } from './district-hashes.js';
import { DISTRICTS } from './geography.js';
import { SLAB_BYTES, checkDistrict, buildGeometry } from './geometry-format.js';

export const GEOMETRY_SHA = 'ee4469a42f446fa01fdd27b59842aa7573f96921713342c5862504180a520b45';
async function matches(bytes, digestExpected) {
  if (bytes.byteLength !== SLAB_BYTES || !globalThis.crypto?.subtle) return false;
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return (
    Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('') === digestExpected
  );
}
async function sourceBytes() {
  const url = new URL('../assets/world/greyhaven-geometry-v1.bin', import.meta.url);
  if (url.protocol === 'file:' && globalThis.process?.versions?.node) {
    const { readFile } = await import('node:fs/promises');
    return new Uint8Array(await readFile(url));
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Geometry delivery failed (${r.status})`);
  return new Uint8Array(await r.arrayBuffer());
}
// A failed or corrupt network response is recoverable from the engine which generated the release slab.
async function canonical(source, cx, cy, expected) {
  if (globalThis.crypto?.subtle) {
    try {
      const data = await source(cx, cy);
      if (await matches(data, expected)) return data;
    } catch {
      /* rebuild below */
    }
  }
  const data = await buildGeometry(cx, cy);
  if (globalThis.crypto?.subtle && !(await matches(data, expected)))
    throw new Error('Terrain engine and release geometry disagree');
  return data;
}
function readExact(backing, into) {
  return backing.byteLength === SLAB_BYTES && backing.readRange(0, into) === SLAB_BYTES;
}
/** Read the canonical geometry into the caller's arena. Only a dedicated worker passes storage. */
export async function readWorldGeometry(into, { storage = null, locks = null, source, cx = 0, cy = 0 } = {}) {
  if (into.byteLength !== SLAB_BYTES) throw new RangeError('Incorrect geometry destination capacity');
  checkDistrict(cx, cy);
  const expected = districtHashes[cy * DISTRICTS + cx];
  const id = !cx && !cy ? `greyhaven-geometry-v1-${GEOMETRY_SHA}` : `continent-v1-${cx}-${cy}-${expected}`;
  source ??= cx || cy ? buildGeometry : sourceBytes;
  let verified = null;
  async function bytes() {
    return (verified ??= await canonical(source, cx, cy, expected));
  }
  async function local() {
    const backing = new MemoryBackingStore(id, await bytes());
    try {
      if (!readExact(backing, into)) throw new Error('Truncated memory backing');
      return { backing: backing.kind, cache: 'resident' };
    } finally {
      backing.close();
    }
  }
  if (!storage?.getDirectory || !globalThis.crypto?.subtle) return local();
  async function disk() {
    const root = await storage.getDirectory();
    const dir = await root.getDirectoryHandle('verdant-uo-vram', { create: true });
    const file = await dir.getFileHandle(id + '.bin', { create: true });
    const handle = await file.createSyncAccessHandle();
    let backing;
    try {
      backing = new OpfsSyncBackingStore(id, handle);
      if (readExact(backing, into) && (await matches(into, expected)))
        return { backing: backing.kind, cache: 'warm' };
      const data = await bytes();
      handle.truncate(0);
      let written = 0;
      while (written < data.length) {
        const n = handle.write(data.subarray(written), { at: written });
        if (n <= 0) throw new Error('Short geometry write');
        written += n;
      }
      handle.flush();
      // The public reader snapshots extent length on construction. Rebind after the write.
      backing = new OpfsSyncBackingStore(id, handle);
      if (!readExact(backing, into) || !(await matches(into, expected)))
        throw new Error('Cached geometry verification failed');
      return { backing: backing.kind, cache: 'filled' };
    } finally {
      if (backing) backing.close();
      else handle.close();
    }
  }
  try {
    // Blocking another tab's simulation is unnecessary for a bounded read-only asset.
    // OPFS's own exclusive handle still protects writes when Web Locks is unavailable.
    return locks?.request
      ? await locks.request(id, { ifAvailable: true }, (lock) => (lock ? disk() : local()))
      : await disk();
  } catch {
    return local();
  }
}
