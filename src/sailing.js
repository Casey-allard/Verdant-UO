import { WORLD_SIZE, terrainAt } from './map.js';

export const BERTHS = Object.freeze([
  {
    id: 'harbor-mooring',
    name: 'Greyhaven Fishing Pier',
    land: { x: 25, y: 39 },
    water: { x: 26, y: 39 },
  },
  { id: 'lantern-mooring', name: 'Lantern Isle Wharf', land: { x: 17, y: 51 }, water: { x: 18, y: 51 } },
]);
export function canSail(x, y) {
  return (
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    x > 0 &&
    y > 0 &&
    x < WORLD_SIZE - 1 &&
    y < WORLD_SIZE - 1 &&
    terrainAt(x, y) === 'water'
  );
}
export function nearbyBerth(character, id) {
  return BERTHS.find(
    (b) =>
      (!id || b.id === id) &&
      Math.max(Math.abs(character.x - b.land.x), Math.abs(character.y - b.land.y)) <= 1,
  );
}
