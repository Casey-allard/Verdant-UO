import { projectGeometry } from './project-geometry.js';
self.onmessage = async () => {
  try {
    const result = await projectGeometry({ storage: navigator.storage, locks: navigator.locks });
    self.postMessage(result, [result.relief.buffer, result.planeX.buffer, result.planeY.buffer]);
  } catch (err) {
    self.postMessage({ error: String(err?.message || err) });
  }
};
