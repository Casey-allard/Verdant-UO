import { projectGeometry } from './project-geometry.js';
self.onmessage = async ({ data }) => {
  try {
    const result = await projectGeometry({
      storage: navigator.storage,
      locks: navigator.locks,
      cx: data.cx,
      cy: data.cy,
    });
    self.postMessage(result, [result.relief.buffer, result.planeX.buffer, result.planeY.buffer]);
  } catch (err) {
    self.postMessage({ error: String(err?.message || err) });
  }
};
