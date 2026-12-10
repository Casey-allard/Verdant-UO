import { loadGuest } from './wasm.js';
import { TILE_COUNT, MATRIX_BYTES, SLAB_BYTES } from './geometry-format.js';
import { readWorldGeometry } from './world-geometry.js';
import { HW, HH } from './projection-scale.js';

export async function projectGeometry(storageOptions) {
  const rows = TILE_COUNT,
    matrix = 524288,
    axis = matrix + SLAB_BYTES,
    outX = axis + 16,
    outY = outX + rows * 4;
  let memory, kernel;
  try {
    const module = await loadGuest(new URL('../assets/world/verdant-simd.wasm', import.meta.url));
    memory = new WebAssembly.Memory({ initial: 16, maximum: 16 });
    kernel = new WebAssembly.Instance(module, { env: { memory } }).exports;
  } catch {
    /* Scalar projection uses the same vRAM-backed geometry in restricted runtimes. */
  }
  const offset = kernel ? matrix : 0,
    arena = kernel ? memory.buffer : new ArrayBuffer(SLAB_BYTES);
  const status = await readWorldGeometry(new Uint8Array(arena, offset, SLAB_BYTES), storageOptions);
  const relief = new Float64Array(arena, offset + MATRIX_BYTES, rows).slice();
  if (kernel) {
    const vector = new Float32Array(arena, axis, 4);
    vector.set([HW, -HW, 0, 0]);
    kernel.mul_mat_f32(matrix, axis, outX, 4, rows);
    vector.set([HH, HH, 0, 0]);
    kernel.mul_mat_f32(matrix, axis, outY, 4, rows);
    return {
      ...status,
      projection: 'VerdantUI SIMD128',
      relief,
      planeX: new Float32Array(arena, outX, rows).slice(),
      planeY: new Float32Array(arena, outY, rows).slice(),
    };
  }
  const coords = new Float32Array(arena, 0, rows * 4),
    planeX = new Float32Array(rows),
    planeY = new Float32Array(rows);
  for (let i = 0; i < rows; i++) {
    const x = coords[i * 4],
      y = coords[i * 4 + 1];
    planeX[i] = (x - y) * HW;
    planeY[i] = (x + y) * HH;
  }
  return { ...status, projection: 'scalar', relief, planeX, planeY };
}
