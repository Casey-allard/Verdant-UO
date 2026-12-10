import { projectGeometry } from './project-geometry.js';

async function loadWorld() {
  if (typeof Worker === 'undefined') return projectGeometry();
  let worker, timer;
  try {
    worker = new Worker(new URL('./world-geometry.worker.js', import.meta.url), { type: 'module' });
    return await new Promise((resolve, reject) => {
      // Private browsing and quota backends occasionally leave OPFS opens pending.
      timer = setTimeout(() => reject(new Error('Geometry worker timed out')), 4000);
      worker.onmessage = ({ data }) => (data.error ? reject(new Error(data.error)) : resolve(data));
      worker.onerror = () => reject(new Error('Geometry worker could not initialize'));
      worker.onmessageerror = () => reject(new Error('Geometry worker message could not be decoded'));
      worker.postMessage('project');
    });
  } catch {
    return projectGeometry();
  } finally {
    clearTimeout(timer);
    worker?.terminate();
  }
}
const world = await loadWorld();
export const {
  planeX,
  planeY,
  relief,
  projection: projectionBackend,
  backing: geometryBacking,
  cache: geometryCache,
} = world;
