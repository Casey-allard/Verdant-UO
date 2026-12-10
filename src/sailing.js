import { WORLD_SIZE, terrainAt, PORTS } from './map.js';
export const BERTHS = PORTS;
export function canSail(x, y) {
  return (
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    x > 0 &&
    y > 0 &&
    x < WORLD_SIZE - 1 &&
    y < WORLD_SIZE - 1 &&
    ['water', 'bridge'].includes(terrainAt(x, y))
  );
}
export function nearbyBerth(character, id) {
  return BERTHS.find(
    (b) =>
      (!id || b.id === id) &&
      Math.max(Math.abs(character.x - b.land.x), Math.abs(character.y - b.land.y)) <= 1,
  );
}
