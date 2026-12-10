import { WORLD_SIZE } from './map.js';
// Little-endian packed rows: four F32s per tile, then one F64 elevation per tile.
export const TILE_COUNT = WORLD_SIZE * WORLD_SIZE;
export const MATRIX_BYTES = TILE_COUNT * 4 * Float32Array.BYTES_PER_ELEMENT;
export const SLAB_BYTES = MATRIX_BYTES + TILE_COUNT * Float64Array.BYTES_PER_ELEMENT;
export async function buildGeometry() {
  const { terrainHeight } = await import('./engine.js');
  const bytes = new Uint8Array(SLAB_BYTES),
    view = new DataView(bytes.buffer);
  for (let row = 0; row < TILE_COUNT; row++) {
    const x = row % WORLD_SIZE,
      y = Math.floor(row / WORLD_SIZE);
    view.setFloat32(row * 16, x, true);
    view.setFloat32(row * 16 + 4, y, true);
    view.setFloat64(MATRIX_BYTES + row * 8, terrainHeight(x, y), true);
  }
  return bytes;
}
