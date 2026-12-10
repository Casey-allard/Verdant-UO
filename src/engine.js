import { loadGuest } from './wasm.js';

const engineModule = await loadGuest(
  new URL('../vendor/verdant-engine/verdant-wasm.wasm', import.meta.url),
);
const engine = new WebAssembly.Instance(engineModule, {}).exports;
const greyhavenSeed = 2941n;
if (engine.verdant_wasm_init(greyhavenSeed) !== 1)
  throw new Error('Greyhaven terrain initialization failed');

// Continuous relief in engine world units. Coordinate offsets keep the harbor off the seed's central plateau.
export function terrainHeight(tileX, tileY) {
  return engine.verdant_wasm_terrain_height(tileX + 19, tileY + 29, 1);
}

// Euler–Bernoulli free-bar frequency ratios supplied by Verdant's acoustics kernel.
export const chimeRatios = Object.freeze(
  [0, 1, 2].map(
    (mode) => engine.verdant_wasm_modal_bar_numer(mode) / engine.verdant_wasm_modal_bar_denom(),
  ),
);
