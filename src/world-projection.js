import { projectGeometry } from './project-geometry.js';
import { checkDistrict } from './geometry-format.js';
import { DISTRICTS } from './geography.js';
export const GEOMETRY_CHUNK_LIMIT = 9;
const resident = new Map(),
  workQueue = [];
let active = 0;
async function loadDistrict(cx, cy) {
  if (typeof Worker === 'undefined') return projectGeometry({ cx, cy });
  let worker, timer;
  try {
    worker = new Worker(new URL('./world-geometry.worker.js', import.meta.url), { type: 'module' });
    return await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('District read timed out')), 4000);
      worker.onmessage = ({ data }) => (data.error ? reject(new Error(data.error)) : resolve(data));
      worker.onerror = () => reject(new Error('Geometry worker could not initialize'));
      worker.onmessageerror = () => reject(new Error('Invalid geometry worker reply'));
      worker.postMessage({ cx, cy });
    });
  } catch {
    return projectGeometry({ cx, cy });
  } finally {
    clearTimeout(timer);
    worker?.terminate();
  }
}
function schedule() {
  while (active < 2 && workQueue.length) {
    const next = workQueue.shift();
    active++;
    loadDistrict(next.cx, next.cy)
      .then(next.resolve, next.reject)
      .finally(() => {
        active--;
        schedule();
      });
  }
}
export async function getChunkGeometry(cx, cy) {
  checkDistrict(cx, cy);
  const id = cy * DISTRICTS + cx;
  if (resident.has(id)) {
    const entry = resident.get(id);
    resident.delete(id);
    resident.set(id, entry);
    return entry.promise;
  }
  if (resident.size >= GEOMETRY_CHUNK_LIMIT) {
    const oldest = [...resident].find(([key, v]) => key !== 0 && v.data);
    if (oldest) resident.delete(oldest[0]);
    else {
      await Promise.race([...resident.values()].filter((e) => !e.data).map((e) => e.promise));
      return getChunkGeometry(cx, cy);
    }
  }
  const entry = { data: null, promise: null };
  entry.promise = new Promise((resolve, reject) => workQueue.push({ cx, cy, resolve, reject })).then(
    (data) => {
      entry.data = data;
      return data;
    },
    (err) => {
      resident.delete(id);
      throw err;
    },
  );
  resident.set(id, entry);
  schedule();
  return entry.promise;
}
export function peekChunkGeometry(cx, cy) {
  return resident.get(cy * DISTRICTS + cx)?.data;
}
export function residentGeometryChunks() {
  return resident.size;
}
const start = await getChunkGeometry(0, 0);
export const {
  planeX,
  planeY,
  relief,
  projection: projectionBackend,
  backing: geometryBacking,
  cache: geometryCache,
} = start;
