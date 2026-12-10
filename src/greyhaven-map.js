// All positions are world tiles. The same map drives collision, picking and simulation.
export const WORLD_SIZE = 64;
export const spawn = Object.freeze({ x: 31, y: 31 });
export const mapEntities = [
  ['mercer', 'vendor', 'Mara the Provisioner', 28, 30],
  ['ironbell', 'forge', 'Ironbell Forge', 37, 27],
  ['elen', 'healer', 'Sister Elen', 32, 24],
  ['tallis', 'banker', 'Tallis the Banker', 24, 31],
  ['captain', 'trainer', 'Captain Rowan', 32, 36],
  ['harbor-school', 'fish', 'Harbor Fishing Pier', 24, 39],
  ['old-oak', 'tree', 'Ancient Oak', 14, 16],
  ['east-iron', 'ore', 'Iron Vein', 49, 14],
  ['grey-wolf', 'enemy', 'Grey Wolf', 17, 19, 'wolf'],
  ['crypt-warden', 'enemy', 'Crypt Warden', 48, 49, 'skeleton'],
  ['cellar-rat', 'enemy', 'Wharf Rat', 20, 35, 'rat'],
  ['stray-sheep', 'sheep', 'Woolly Ewe', 20, 24],
  ['weavers-loom', 'loom', 'Weaver’s Loom', 26, 34],
  ['wayfarer-shrine', 'shrine', 'Wayfarer’s Shrine', 38, 20],
  ['vault-chest', 'chest', 'Forgotten Strongbox', 51, 51],
  ['orchard-tree', 'tree', 'Orchard Oak', 22, 25],
  ['harbor-mooring', 'mooring', 'Greyhaven Skiff Mooring', 25, 39],
  ['lantern-mooring', 'mooring', 'Lantern Isle Wharf', 17, 51],
  ['island-cache', 'chest', 'Castaway’s Cache', 10, 50],
  ['pearl-bank', 'fish', 'Pearl Oyster Shoal', 14, 51],
].map(([id, kind, name, x, y, species]) =>
  Object.freeze({ id, kind, name, x, y, ...(species ? { species } : {}) }),
);

// The anchor marks a building's near corner. All footprints have a clear street entrance.
export const buildings = [
  [28, 26, 3, 3, 'inn', 'russet'],
  [33, 23, 3, 2, 'chapel', 'slate'],
  [38, 26, 3, 3, 'smith', 'slate'],
  [24, 30, 3, 2, 'bank', 'moss'],
  [27, 33, 2, 2, 'weaver', 'russet'],
  [37, 33, 2, 2, 'cottage', 'moss'],
  [32, 38, 2, 2, 'watch', 'slate'],
  [23, 35, 2, 2, 'dockhouse', 'russet'],
  [44, 18, 2, 2, 'cottage', 'russet'],
  [19, 24, 2, 2, 'cottage', 'moss'],
  [43, 41, 2, 2, 'watch', 'slate'],
  [53, 13, 3, 2, 'smith', 'slate'],
].map(([x, y, w, d, kind, roof]) => ({ x, y, w, d, kind, roof }));

export function hash(x, y, seed = 0) {
  let n = Math.imul(x + seed, 0x1f1f1f1f) ^ Math.imul(y - seed, 0x6c8e9cf5);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
const rect = (x, y, l, t, r, b) => x >= l && x <= r && y >= t && y <= b;
const coast = (x) =>
  x < 19 ? 36 + Math.floor(Math.sin(x * 0.5) * 2) : 36 + Math.max(0, Math.floor((x - 28) * 1.5));
const sea = (x, y) => x < 46 && y >= coast(x);
const dock = (x, y) =>
  rect(x, y, 23, 35, 25, 43) || rect(x, y, 19, 40, 25, 42) || rect(x, y, 28, 36, 29, 40);
function islandRadius(x, y) {
  return ((x - 10) / 5.6) ** 2 + ((y - 51) / 4.3) ** 2;
}
const islandPier = (x, y) => rect(x, y, 14, 51, 17, 51);
export function getRegion(x, y) {
  if (islandRadius(x, y) <= 1.1 || islandPier(x, y)) return 'Lantern Isle';
  if (sea(x, y) && (x < 17 || y > 45)) return 'The Verdant Sea';
  if (x >= 41 && y >= 41) return 'The Hollow Crypt';
  if (x >= 41 && y <= 21) return 'Dunmere Quarry';
  if (x <= 21 && y <= 26) return 'Briarwood';
  if ((x >= 21 && x <= 39 && y >= 22 && y <= 44) || sea(x, y)) return 'Greyhaven Harbor';
  return 'The Marches';
}
function nearLine(x, y, a, b, width) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy) < width;
}
const trails = [
  [
    [31, 31],
    [13, 16],
  ],
  [
    [32, 30],
    [49, 14],
  ],
  [
    [32, 33],
    [50, 50],
  ],
  [
    [30, 31],
    [22, 39],
  ],
  [
    [31, 26],
    [38, 20],
  ],
  [
    [25, 29],
    [20, 35],
  ],
];
export function terrainAt(x, y) {
  if (islandPier(x, y)) return 'dock';
  const radius = islandRadius(x, y);
  if (radius <= 1) return radius < 0.58 ? 'grass' : 'sand';
  if (sea(x, y)) return dock(x, y) ? 'dock' : 'water';
  if (x < 46 && y >= coast(x) - 1) return x >= 20 && x <= 31 ? 'cobble' : 'sand';
  if (getRegion(x, y) === 'The Hollow Crypt') return 'crypt';
  if (rect(x, y, 24, 25, 37, 36)) return 'cobble';
  if (trails.some(([a, b]) => nearLine(x, y, a, b, 1.25))) return 'dirt';
  if (getRegion(x, y) === 'Dunmere Quarry') return 'shale';
  if (getRegion(x, y) === 'Briarwood') return 'moss';
  return 'grass';
}
const props = [];
function prop(kind, x, y, ...args) {
  props.push({ kind, x, y, args });
}
// The quay has four berths; masts, rigging and hulls sit in the water alongside the footway.
for (const [x, y] of [
  [23, 37],
  [25, 38],
  [23, 43],
  [25, 43],
  [20, 40],
  [19, 42],
  [28, 40],
  [29, 40],
])
  prop('bollard', x, y);
prop('boat', 26, 42, 0);
prop('boat', 21, 44, 1);
prop('boat', 30, 39, 2);
prop('cart', 36, 29);
prop('well', 30, 28);
prop('stall', 27, 29, 0);
prop('stall', 35, 31, 1);
prop('stall', 29, 34, 2);
for (const [x, y] of [
  [29, 26],
  [34, 26],
  [28, 33],
  [34, 35],
  [25, 35],
  [34, 24],
  [31, 36],
  [38, 29],
])
  prop('lamp', x, y);
for (const [x, y] of [
  [22, 33],
  [22, 36],
  [25, 38],
  [23, 38],
  [37, 32],
  [36, 26],
  [29, 28],
  [25, 33],
])
  prop('barrels', x, y);
for (const [x, y] of [
  [22, 32],
  [21, 34],
  [23, 37],
  [34, 31],
  [37, 25],
  [25, 32],
])
  prop('crates', x, y);
for (const [x, y] of [
  [29, 25],
  [35, 27],
  [31, 23],
  [35, 34],
  [24, 26],
])
  prop('flowers', x, y);
for (const [x, y] of [
  [37, 22],
  [38, 21],
  [39, 21],
  [17, 23],
  [16, 23],
  [20, 23],
  [39, 34],
  [39, 35],
])
  prop('fence', x, y);
for (const [x, y] of [
  [45, 43],
  [46, 44],
  [47, 45],
  [50, 45],
  [52, 46],
  [54, 47],
  [54, 48],
  [54, 49],
  [44, 47],
  [44, 50],
  [46, 53],
  [49, 54],
  [51, 54],
])
  prop('ruin', x, y);
for (const [x, y] of [
  [46, 46],
  [48, 45],
  [51, 47],
  [52, 53],
  [47, 51],
  [50, 53],
  [44, 51],
  [53, 48],
])
  prop('grave', x, y);
// The crypt's open western vestibule leads to a walled ossuary and inner vault.
for (let x = 43; x <= 59; x++) {
  if (![46, 47, 54].includes(x)) prop('vault-wall', x, 44, 0);
  if (x !== 53 && x !== 54) prop('vault-wall', x, 59, 0);
}
for (let y = 45; y < 59; y++) {
  if (y !== 48 && y !== 49) prop('vault-wall', 43, y, 1);
  if (y !== 54) prop('vault-wall', 59, y, 1);
  if (y !== 47 && y !== 48 && y !== 53 && y !== 54 && y !== 51) prop('vault-wall', 50, y, 1);
}
for (const [x, y] of [
  [45, 45],
  [48, 45],
  [44, 50],
  [51, 48],
  [55, 54],
  [57, 57],
])
  prop('brazier', x, y);
for (const [x, y] of [
  [55, 50],
  [57, 50],
  [55, 56],
  [57, 56],
])
  prop('sarcophagus', x, y);
for (const [x, y] of [
  [46, 44],
  [53, 59],
])
  prop('arch', x, y);
for (const [x, y] of [
  [47, 12],
  [50, 13],
  [54, 15],
  [53, 17],
  [51, 16],
])
  prop('quarry-beam', x, y);
prop('lighthouse', 8, 49);
prop('barrels', 13, 52);
prop('bollard', 17, 51);
prop('boulder', 7, 52);
prop('flowers', 10, 48);
const points = new Set([...props, ...mapEntities].map((p) => `${p.x},${p.y}`));
const insideBuilding = (x, y) =>
  buildings.some((b) => rect(x, y, b.x - b.w + 1, b.y - b.d + 1, b.x, b.y));
for (let y = 1; y < WORLD_SIZE - 1; y++)
  for (let x = 1; x < WORLD_SIZE - 1; x++) {
    if (points.has(`${x},${y}`) || insideBuilding(x, y)) continue;
    const terrain = terrainAt(x, y),
      n = hash(x, y, 106);
    if ((terrain === 'moss' && n < 0.23) || (terrain === 'grass' && n < 0.081))
      prop(n < 0.042 ? 'pine' : 'oak', x, y);
    else if (terrain === 'shale' && n < 0.16) prop('boulder', x, y);
    else if ((terrain === 'moss' || terrain === 'grass') && n > 0.93) prop('bush', x, y);
    else if ((terrain === 'shale' && n > 0.96) || (terrain === 'crypt' && n < 0.035))
      prop('rubble', x, y);
    else if ((terrain === 'grass' && n > 0.85) || (terrain === 'moss' && n > 0.88))
      prop('flowers', x, y);
  }
export const scenery = Object.freeze(props);
const obstacles = new Set(
  props
    .filter((p) =>
      [
        'oak',
        'pine',
        'well',
        'lamp',
        'stall',
        'barrels',
        'crates',
        'cart',
        'boulder',
        'ruin',
        'fence',
        'vault-wall',
        'sarcophagus',
        'lighthouse',
      ].includes(p.kind),
    )
    .map((p) => p.y * WORLD_SIZE + p.x),
);
export function canWalk(x, y) {
  return (
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    x > 0 &&
    y > 0 &&
    x < WORLD_SIZE - 1 &&
    y < WORLD_SIZE - 1 &&
    terrainAt(x, y) !== 'water' &&
    !insideBuilding(x, y) &&
    !obstacles.has(y * WORLD_SIZE + x)
  );
}
export { spawn as START, mapEntities as LOCATIONS, getRegion as zoneAt, canWalk as isWalkable };
