import { CHUNK_SIZE, DISTRICTS } from './geography.js';
export const TILE_COUNT = CHUNK_SIZE * CHUNK_SIZE;
export const MATRIX_BYTES = TILE_COUNT * 4 * Float32Array.BYTES_PER_ELEMENT;
export const SLAB_BYTES = MATRIX_BYTES + TILE_COUNT * Float64Array.BYTES_PER_ELEMENT;
export function checkDistrict(cx, cy) {
  if (
    !Number.isInteger(cx) ||
    !Number.isInteger(cy) ||
    cx < 0 ||
    cy < 0 ||
    cx >= DISTRICTS ||
    cy >= DISTRICTS
  )
    throw new RangeError('District outside the continent');
}
export async function buildGeometry(cx = 0, cy = 0) {
  checkDistrict(cx, cy);
  const { terrainHeight } = await import('./engine.js');
  const bytes = new Uint8Array(SLAB_BYTES),
    view = new DataView(bytes.buffer);
  for (let row = 0; row < TILE_COUNT; row++) {
    const x = cx * CHUNK_SIZE + (row % CHUNK_SIZE),
      y = cy * CHUNK_SIZE + Math.floor(row / CHUNK_SIZE);
    view.setFloat32(row * 16, x, true);
    view.setFloat32(row * 16 + 4, y, true);
    view.setFloat64(MATRIX_BYTES + row * 8, terrainHeight(x, y), true);
  }
  return bytes;
}
