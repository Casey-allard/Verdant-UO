import * as old from './greyhaven-map.js';
import { sectorOf } from './kernel.js';
import { buildWilds } from './wilds.js';
import { FIELD_BOSSES } from './field-bosses.js';
import { townPlans, courtFloor, civicArt } from './town-plans.js';
import {
  WORLD_SIZE,
  CHUNK_SIZE,
  DISTRICTS,
  SETTLEMENTS,
  DUNGEONS,
  ROAD_LINKS,
  SEA_LINKS,
  PORTS,
  REGION_NAMES,
} from './geography.js';
export { WORLD_SIZE, CHUNK_SIZE, DISTRICTS, SETTLEMENTS, DUNGEONS, ROAD_LINKS, SEA_LINKS, PORTS };
export const spawn = old.spawn,
  hash = old.hash;
const legacy = (x, y) => x >= 0 && y >= 0 && x < CHUNK_SIZE && y < CHUNK_SIZE;
const inside = (x, y) =>
  Number.isInteger(x) && Number.isInteger(y) && x > 0 && y > 0 && x < WORLD_SIZE - 1 && y < WORLD_SIZE - 1;
const key = (x, y) => y * WORLD_SIZE + x;
const dist = (a, x, y) => Math.max(Math.abs(a.x - x), Math.abs(a.y - y));
const sector = sectorOf;
const size = 32,
  gridWidth = WORLD_SIZE / size,
  cell = (x, y) => Math.floor(y / size) * gridWidth + Math.floor(x / size);
function register(bins, item, x0, y0, x1, y1) {
  for (
    let gy = Math.max(0, Math.floor(y0 / size));
    gy <= Math.min(gridWidth - 1, Math.floor(y1 / size));
    gy++
  )
    for (
      let gx = Math.max(0, Math.floor(x0 / size));
      gx <= Math.min(gridWidth - 1, Math.floor(x1 / size));
      gx++
    ) {
      const k = gy * gridWidth + gx;
      let group = bins.get(k);
      if (!group) {
        group = [];
        bins.set(k, group);
      }
      group.push(item);
    }
}
const roadBins = new Map(),
  seaBins = new Map(),
  townBins = new Map(),
  dungeonBins = new Map();
for (const t of SETTLEMENTS) register(townBins, t, t.x - 20, t.y - 20, t.x + 20, t.y + 20);
for (const d of DUNGEONS) register(dungeonBins, d, d.x - 12, d.y - 12, d.x + 12, d.y + 12);
function indexLines(routes, bins, width) {
  for (const route of routes) {
    for (let i = 1; i < route.points.length; i++) {
      const [ax, ay] = route.points[i - 1],
        [bx, by] = route.points[i],
        dx = bx - ax,
        dy = by - ay;
      const seg = { ax, ay, dx, dy, len: dx * dx + dy * dy, width };
      register(
        bins,
        seg,
        Math.min(ax, bx) - width,
        Math.min(ay, by) - width,
        Math.max(ax, bx) + width,
        Math.max(ay, by) + width,
      );
    }
  }
}
indexLines(ROAD_LINKS, roadBins, 2.1);
indexLines(SEA_LINKS, seaBins, 3.7);
function nearSegment(bins, x, y) {
  for (const s of bins.get(cell(x, y)) || []) {
    const t = Math.max(0, Math.min(1, ((x - s.ax) * s.dx + (y - s.ay) * s.dy) / s.len)),
      dx = x - s.ax - t * s.dx,
      dy = y - s.ay - t * s.dy;
    if (dx * dx + dy * dy <= s.width * s.width) return true;
  }
  return false;
}
export const isRoad = (x, y) => nearSegment(roadBins, x, y);
export function settlementAt(x, y) {
  return (townBins.get(cell(x, y)) || []).find((t) => dist(t, x, y) <= 11);
}
export function isGuarded(x, y) {
  if (legacy(x, y)) return x >= 22 && x <= 39 && y >= 22 && y <= 39;
  return !!settlementAt(x, y);
}
function dungeonAt(x, y) {
  return (dungeonBins.get(cell(x, y)) || []).find((d) => dist(d, x, y) <= 9);
}
function nearestBiome(x, y) {
  let biome = 'meadow',
    best = Infinity;
  // Warp the watershed boundaries without changing any town's expected biome.
  const px = x + 12 * Math.sin(y * 0.029) + 7 * Math.cos(x * 0.044),
    py = y + 13 * Math.cos(x * 0.025);
  for (let i = 1; i < SETTLEMENTS.length; i++) {
    const t = SETTLEMENTS[i],
      d = (t.x - px) ** 2 + (t.y - py) ** 2;
    if (d < best) {
      best = d;
      biome = t.biome;
    }
  }
  return biome;
}
const covers = {
  woodland: 'moss',
  highland: 'heath',
  moor: 'moor',
  tundra: 'snow',
  marsh: 'marsh',
  meadow: 'grass',
  volcanic: 'basalt',
  desert: 'dune',
  autumn: 'autumn',
  coast: 'grass',
  island: 'palmgrass',
};
const placeTiles = new Map(),
  protectedTiles = new Set();
// Natural scenery must never hide a fixed lair or a wild gathering node.
const wildClearings = new Set(FIELD_BOSSES.map(({ x, y }) => key(x, y)));
const sacred = [];
const encounterTypes = {
  woodland: 'spider',
  highland: 'troll',
  moor: 'harpy',
  tundra: 'iceWolf',
  marsh: 'wraith',
  meadow: 'boar',
  volcanic: 'golem',
  desert: 'bandit',
  autumn: 'wolf',
  coast: 'boar',
  island: 'harpy',
};
function add(id, kind, name, x, y, town, species) {
  const e = { id, kind, name, x, y, ...(town ? { settlement: town } : {}), ...(species ? { species } : {}) };
  sacred.push(e);
  protectedTiles.add(key(x, y));
  return e;
}
for (const t of SETTLEMENTS.slice(1)) {
  // Keep the six original terminals in their saved locations as the neighborhoods grow.
  for (const [kind, name, dx, dy] of [
    ['vendor', 'Outfitter', -3, 0],
    ['banker', 'Treasurer', 3, 0],
    ['healer', 'Chirurgeon', 0, -4],
    ['trainer', 'Marshal', 0, 4],
    ['forge', 'Smithy', 5, -3],
    ['loom', 'Weavers’ Hall', -5, 3],
  ])
    add(`${t.id}-${kind}`, kind, `${t.name} ${name}`, t.x + dx, t.y + dy, t.id);
  add(`${t.id}-tree`, 'tree', `${t.name} Coppice`, t.x + 14, t.y - 8, t.id);
  add(`${t.id}-ore`, 'ore', `${t.name} Outcrop`, t.x + 13, t.y + 13, t.id);
  add(`${t.id}-sheep`, 'sheep', `${t.name} Flock`, t.x - 8, t.y - 13, t.id);
  const beast = encounterTypes[t.biome];
  add(
    `${t.id}-wilds`,
    'enemy',
    `${t.name} ${beast === 'iceWolf' ? 'Frost Wolf' : beast.charAt(0).toUpperCase() + beast.slice(1)}`,
    t.x + 17,
    t.y - 14,
    t.id,
    beast,
  );
  for (const [dx, dy] of [
    [0, 0],
    [-2, 2],
  ])
    protectedTiles.add(key(t.x + dx, t.y + dy));
}
for (const d of DUNGEONS.slice(1)) {
  add(`${d.id}-relic`, 'chest', `${d.name} Reliquary`, d.x + 2, d.y + 5, null);
  add(`${d.id}-shrine`, 'shrine', `${d.name} Waystone`, d.x - 8, d.y + 8, null);
  add(`${d.id}-watcher`, 'enemy', `${d.name} Watcher`, d.x + 5, d.y - 5, null, encounterTypes[d.biome]);
  for (const [dx, dy] of [
    [0, 0],
    [-4, -3],
    [4, -3],
    [4, 3],
    [-4, 3],
    [-7, 8], // The corner waystone has a door into the shrine court.
  ])
    protectedTiles.add(key(d.x + dx, d.y + dy));
}
for (const b of PORTS.slice(2)) {
  add(b.id, 'mooring', b.name, b.land.x, b.land.y, b.settlement);
  add(`${b.settlement}-fish`, 'fish', `${b.name} Fishing Net`, b.land.x + 1, b.land.y, b.settlement);
  for (let i = 0; i < 3; i++) placeTiles.set(key(b.land.x + i, b.land.y), 'dock');
  placeTiles.set(key(b.water.x, b.water.y), 'water');
}
// The highways carry working shrines, timber stands, mineral seams and staffed coaching stops.
// Place each site beside its surveyed centerline and outside the old harbor district.
const restNames = [
  'Foxglove Cairn',
  'Bent Bough',
  'Westgate Halt',
  'The Three Sisters',
  'Hartwood Oak',
  'Copper Lantern',
  'Heatherbell',
  'Old Stone Beacon',
  'The Split Ash',
  'Pilgrim’s Rest',
  'Wrenwatch',
  'Twin Pines',
  'Miller’s Turn',
  'Larch Gate',
  'Whistler’s Rock',
  'Glassmaker’s Rest',
  'Ashfell Post',
  'Gullstone',
  'Shepherd’s Bell',
  'The Elder Yew',
  'Slate Hollow',
  'Blackpine Halt',
  'Hearthstone',
  'Longwater',
  'Windmill Reach',
  'Blackthorn',
  'Tarnwatch',
  'Amber Rise',
  'Briar’s End',
  'Tumbledown',
  'Thorncross',
  'Sunken Bell',
  'Westwind',
  'White Birch',
  'Crownstone',
  'Sea Mirror',
  'The Old Orchard',
  'Windward',
  'Redstone',
  'Mossmere',
  'The Broken Crown',
  'Hawthorn Hill',
];
export const ROAD_SITES = [];
for (const [routeIndex, route] of ROAD_LINKS.entries()) {
  let total = 0;
  const parts = [];
  for (let i = 1; i < route.points.length; i++) {
    const a = route.points[i - 1],
      b = route.points[i],
      length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    parts.push({ a, b, length, from: total });
    total += length;
  }
  for (const [stopIndex, ratio] of [0.39, 0.72].entries()) {
    const part = parts.find((p) => p.from + p.length >= total * ratio),
      u = (total * ratio - part.from) / part.length;
    const dx = part.b[0] - part.a[0],
      dy = part.b[1] - part.a[1],
      px = Math.round(part.a[0] + dx * u),
      py = Math.round(part.a[1] + dy * u);
    if (legacy(px, py)) continue;
    const x = px + Math.round((-dy / part.length) * 3),
      y = py + Math.round((dx / part.length) * 3),
      index = routeIndex * 2 + stopIndex;
    const kind = ['shrine', 'tree', 'ore', 'vendor'][index % 4],
      caption = { shrine: 'Waystone', tree: 'Grove', ore: 'Seam', vendor: 'Coaching Inn' }[kind];
    if (seaOrBeach(x, y) === 'water' || nearSegment(seaBins, x, y)) continue;
    const t = SETTLEMENTS.find((t) => t.id === route.from) || SETTLEMENTS[0];
    const site = add(
      `road-${route.from}-${route.to}-${stopIndex}`,
      kind,
      `${restNames[index]} ${caption}`,
      x,
      y,
      t.id,
    );
    site.road = route.name;
    ROAD_SITES.push(site);
  }
}
add('lantern-shrine', 'shrine', 'Lantern Keeper’s Shrine', 9, 52, 'lantern');

function coastX(y) {
  return 23 + y * 0.23 + 19 * Math.sin(y * 0.015) + 12 * Math.sin(y * 0.037);
}
function island(x, y) {
  return ((x - 115) / 28) ** 2 + ((y - 680) / 23) ** 2;
}
export function biomeAt(x, y) {
  return settlementAt(x, y)?.biome || dungeonAt(x, y)?.biome || nearestBiome(x, y);
}
function seaOrBeach(x, y) {
  const west = x - coastX(y),
    east = 948 + 25 * Math.sin(y * 0.01) - x,
    south = 930 + 28 * Math.cos(x * 0.011) - y,
    north = y - 12 - 7 * Math.sin(x * 0.013),
    r = island(x, y);
  if (r <= 1) return r > 0.82 ? 'sand' : '';
  const edge = Math.min(west, east, south, north);
  return edge < 0 ? 'water' : edge < 4 ? 'sand' : '';
}
export function atlasSurface(x, y) {
  if (legacy(x, y)) return old.terrainAt(x, y);
  if (x < 0 || y < 0 || x >= WORLD_SIZE || y >= WORLD_SIZE) return 'water';
  const place = placeTiles.get(key(x, y));
  if (place) return place;
  const city = settlementAt(x, y),
    ruin = dungeonAt(x, y),
    road = isRoad(x, y),
    channel = nearSegment(seaBins, x, y);
  if (city && dist(city, x, y) <= 7) return 'cobble';
  // Passages are open along their full charted length, including under road bridges.
  if (channel) return road ? 'bridge' : 'water';
  if (ruin) return 'crypt';
  if (protectedTiles.has(key(x, y))) return covers[nearestBiome(x, y)] || 'grass';
  if (city) return road ? 'cobble' : covers[city.biome];
  const shore = seaOrBeach(x, y);
  if (shore === 'water') return road ? 'bridge' : 'water';
  if (road) return 'dirt';
  return shore || covers[nearestBiome(x, y)];
}
export function getRegion(x, y) {
  if (legacy(x, y)) return old.getRegion(x, y);
  const town = settlementAt(x, y),
    dungeon = dungeonAt(x, y);
  if (town) return town.name;
  if (dungeon) return dungeon.name;
  return atlasSurface(x, y) === 'water' ? 'The Verdant Sea' : REGION_NAMES[nearestBiome(x, y)];
}
// Index authored footprints once. Generated wilderness objects only exist in resident districts.
const propsByChunk = new Map(),
  buildingsByChunk = new Map(),
  walls = new Set();
const chunkKey = (cx, cy) => cy * DISTRICTS + cx;
function append(bins, record) {
  const n = chunkKey(Math.floor(record.x / 64), Math.floor(record.y / 64));
  if (!bins.has(n)) bins.set(n, []);
  bins.get(n).push(record);
}
function prop(kind, x, y, variant = 0, solid = false) {
  if (solid && (isRoad(x, y) || protectedTiles.has(key(x, y)))) return;
  if (kind === 'vault-wall') {
    const d = dungeonAt(x, y);
    if (d) {
      kind = 'wall-' + d.biome;
      variant += 2 * Math.floor(hash(x, y, 125) * 3);
    }
  }
  append(propsByChunk, { kind, x, y, args: [variant] });
  if (solid) walls.add(key(x, y));
}
for (const p of old.scenery) append(propsByChunk, p);
for (const b of old.buildings) append(buildingsByChunk, b);
// Market architecture uses two independent side streets per town, joining the main plaza at
// different angles. Paving suppresses natural obstacles, while historic roads and piers take priority.
const wardStreets = new Set();
for (const t of SETTLEMENTS.slice(1)) {
  const plan = townPlans[t.id];
  for (const [x0, y0, x1, y1] of plan.channels || []) {
    for (let dx = x0; dx <= x1; dx++)
      for (let dy = y0; dy <= y1; dy++) {
        const x = t.x + dx,
          y = t.y + dy,
          k = key(x, y);
        if (!placeTiles.has(k) && !protectedTiles.has(k))
          placeTiles.set(k, isRoad(x, y) ? 'bridge' : 'water');
      }
  }
  for (const [dx, dy, material] of plan.quarters) {
    let x = t.x,
      y = t.y;
    // Branch at the edge of the central court, then run to a district's working yard.
    const xFirst = dx < 0;
    const stepStreet = () => {
      const k = key(x, y),
        previous = atlasSurface(x, y);
      if (placeTiles.has(k) || previous === 'water' || previous === 'bridge') return;
      wardStreets.add(k);
      if (dist(t, x, y) > 7) placeTiles.set(k, material);
    };
    for (const horizontal of [xFirst, !xFirst]) {
      const distance = horizontal ? dx : dy;
      for (let n = 0; n < Math.abs(distance); n++) {
        if (horizontal) x += Math.sign(distance);
        else y += Math.sign(distance);
        stepStreet();
      }
    }
  }
  const [landmark, ox, oy] = plan.main;
  function addLandmark(kind, dx, dy) {
    const x = t.x + dx,
      y = t.y + dy;
    append(buildingsByChunk, { x, y, w: 2, d: 2, kind, roof: plan.roof });
    // Arch, palisade and crane can overhang a road, but never obstruct its right of way.
    for (const [ax, ay] of [
      [x, y],
      [x - 1, y],
    ]) {
      const k = key(ax, ay);
      if (!isRoad(ax, ay) && !protectedTiles.has(k) && !wardStreets.has(k)) walls.add(k);
    }
  }
  addLandmark(landmark, ox, oy);
  for (const [dx, dy, kind] of plan.houses) {
    const x = t.x + dx,
      y = t.y + dy,
      w = kind === 'inn' || kind === 'weaver' ? 3 : 2,
      d = 2;
    const cells = [];
    for (let a = x - w + 1; a <= x; a++) for (let b = y - d + 1; b <= y; b++) cells.push([a, b]);
    if (
      cells.some(
        ([a, b]) =>
          walls.has(key(a, b)) ||
          protectedTiles.has(key(a, b)) ||
          wardStreets.has(key(a, b)) ||
          isRoad(a, b) ||
          atlasSurface(a, b) === 'water',
      )
    )
      continue;
    append(buildingsByChunk, { x, y, w, d, kind, roof: plan.roof });
    for (const [a, b] of cells) walls.add(key(a, b));
  }
  for (const [kind, dx, dy, variant = 0] of plan.decor) {
    const x = t.x + dx,
      y = t.y + dy;
    if (protectedTiles.has(key(x, y)) || walls.has(key(x, y))) continue;
    if (civicArt.has(kind)) addLandmark(kind, dx, dy);
    else prop(kind, x, y, variant);
  }
}
for (const site of ROAD_SITES) {
  prop('signpost', site.x + 1, site.y, 0);
  if (site.kind === 'vendor') {
    prop('stall', site.x, site.y - 1, 1);
    prop('barrels', site.x + 2, site.y);
    prop('lamp', site.x - 1, site.y - 1);
  }
}
for (const d of DUNGEONS.slice(1)) {
  for (let i = -8; i <= 8; i++)
    for (const sign of [-1, 1]) {
      if (Math.abs(i) > 1) {
        prop('vault-wall', d.x + i, d.y + sign * 8, 0, true);
        prop('vault-wall', d.x + sign * 8, d.y + i, 1, true);
      }
    }
  prop('arch', d.x, d.y - 8);
  prop('sarcophagus', d.x + 3, d.y + 1);
  prop('brazier', d.x - 6, d.y + 5);
  prop('brazier', d.x + 6, d.y - 4);
}
// Three interior passages branch from the entry court. Each room keeps two walkable doorways.
const chambers = {
  'rootbound-barrow': {
    runs: [
      [-6, -1, -2, -1],
      [2, -1, 6, -1],
      [1, 2, 1, 6],
      [-3, -7, -3, -5],
    ],
    decor: [
      ['root-altar', -5, -5],
      ['amber-oak', 5, 4],
      ['grave', -5, 2],
    ],
  },
  'cinder-vault': {
    runs: [
      [-7, -2, -3, -2],
      [1, -2, 5, -2],
      [-2, 2, -2, 6],
      [4, 1, 4, 4],
    ],
    decor: [
      ['anvil', -5, -4],
      ['cinder-spire', 2, 4],
      ['forge', 5, 5],
    ],
  },
  glassdeep: {
    runs: [
      [-6, -2, -3, -2],
      [-2, -5, -2, -2],
      [2, 3, 6, 3],
      [2, 4, 2, 6],
    ],
    decor: [
      ['tall-crystal', -6, 4],
      ['tall-crystal', 5, -4],
      ['shrine', 3, 5],
    ],
  },
  frostwound: {
    runs: [
      [-6, -4, -6, -1],
      [-6, -1, -3, -1],
      [1, -3, 4, -3],
      [1, 2, 1, 6],
    ],
    decor: [
      ['snow-pine', -6, 4],
      ['brazier', 3, -5],
      ['ice-rock', 5, 4],
    ],
  },
  'drowned-abbey': {
    runs: [
      [-6, -2, -3, -2],
      [2, -2, 6, -2],
      [-2, 2, -2, 6],
      [2, 2, 2, 6],
    ],
    decor: [
      ['abbey-bell', -5, -4],
      ['abbey-bell', 5, -4],
      ['reeds', -6, 5],
    ],
  },
};
for (const d of DUNGEONS.slice(1)) {
  const room = chambers[d.id];
  for (const [x0, y0, x1, y1] of room.runs) {
    for (let dy = y0; dy <= y1; dy++)
      for (let dx = x0; dx <= x1; dx++) prop('vault-wall', d.x + dx, d.y + dy, x0 === x1 ? 1 : 0, true);
  }
  for (const [kind, dx, dy] of room.decor) prop(kind, d.x + dx, d.y + dy);
}
const climateProps = {
  moss: ['oak', 'pine'],
  heath: ['boulder', 'pine'],
  moor: ['heather', 'boulder'],
  snow: ['snow-pine', 'ice-rock'],
  marsh: ['willow', 'reeds'],
  grass: ['oak', 'pine'],
  basalt: ['basalt-rock', 'cinder-spire'],
  dune: ['cactus', 'sand-rock'],
  autumn: ['amber-oak', 'bush'],
  palmgrass: ['palm', 'oak'],
};
const terrainNames = [
  'water',
  'dock',
  'sand',
  'dirt',
  'cobble',
  'crypt',
  'shale',
  'grass',
  'moss',
  'bridge',
  'heath',
  'moor',
  'snow',
  'marsh',
  'basalt',
  'dune',
  'autumn',
  'palmgrass',
  'sunstone',
  'saltyard',
];
const codes = new Map(terrainNames.map((s, i) => [s, i])),
  chunks = new Map();
export const MAP_CHUNK_LIMIT = 12;
function naturalProp(x, y, tile) {
  if (
    wardStreets.has(key(x, y)) ||
    wildClearings.has(key(x, y)) ||
    protectedTiles.has(key(x, y)) ||
    settlementAt(x, y) ||
    dungeonAt(x, y) ||
    isRoad(x, y)
  )
    return null;
  const pair = climateProps[tile];
  if (!pair) return null;
  const n = hash(x, y, 106),
    density = tile === 'moss' ? 0.19 : tile === 'dune' ? 0.033 : 0.079;
  if (n < density) return pair[hash(x, y, 71) > 0.7 ? 1 : 0];
  if (n > 0.966)
    return tile === 'dune' || tile === 'basalt'
      ? 'rubble'
      : tile === 'snow'
        ? 'snow-tuft'
        : tile === 'marsh'
          ? 'reeds'
          : 'flowers';
  return null;
}
const solidNatural = new Set([
  'oak',
  'pine',
  'boulder',
  'snow-pine',
  'ice-rock',
  'willow',
  'basalt-rock',
  'cinder-spire',
  'cactus',
  'sand-rock',
  'amber-oak',
  'palm',
]);
function archivedWalkable(x, y, tile) {
  return x === 63 || y === 63 ? tile !== 'water' : old.canWalk(x, y);
}
export function getChunk(cx, cy) {
  if (
    !Number.isInteger(cx) ||
    !Number.isInteger(cy) ||
    cx < 0 ||
    cy < 0 ||
    cx >= DISTRICTS ||
    cy >= DISTRICTS
  )
    return null;
  const id = chunkKey(cx, cy);
  if (chunks.has(id)) {
    const hit = chunks.get(id);
    chunks.delete(id);
    chunks.set(id, hit);
    return hit;
  }
  const ground = new Uint8Array(4096),
    blocked = new Uint8Array(4096),
    scenery = [...(propsByChunk.get(id) || [])],
    buildings = buildingsByChunk.get(id) || [];
  for (let i = 0; i < 4096; i++) {
    const x = cx * 64 + (i % 64),
      y = cy * 64 + (i >> 6),
      tile = atlasSurface(x, y);
    ground[i] = codes.get(tile);
    const k = key(x, y);
    if (legacy(x, y)) {
      blocked[i] = archivedWalkable(x, y, tile) ? 0 : 1;
      continue;
    }
    blocked[i] = !inside(x, y) || tile === 'water' || walls.has(k) ? 1 : 0;
    if (!blocked[i]) {
      const kind = naturalProp(x, y, tile);
      if (kind) {
        scenery.push({ x, y, kind, args: [] });
        if (solidNatural.has(kind)) blocked[i] = 1;
      }
    }
  }
  const value = { cx, cy, ground, blocked, scenery, buildings };
  chunks.set(id, value);
  if (chunks.size > MAP_CHUNK_LIMIT) chunks.delete(chunks.keys().next().value);
  return value;
}
export function terrainAt(x, y) {
  return atlasSurface(x, y);
}
export function canWalk(x, y) {
  if (!inside(x, y)) return false;
  const cx = sector(x),
    cy = sector(y);
  if (cx < 0 || cy < 0) return false;
  const chunk = chunks.get(chunkKey(cx, cy));
  if (chunk) return !chunk.blocked[(y % 64) * 64 + (x % 64)];
  // Atlas queries and long routes can inspect faraway points without paging out the camera's district.
  const tile = atlasSurface(x, y);
  if (legacy(x, y)) return archivedWalkable(x, y, tile);
  return tile !== 'water' && !walls.has(key(x, y)) && !solidNatural.has(naturalProp(x, y, tile));
}
export function residentMapChunks() {
  return chunks.size;
}
export { spawn as START, mapEntities as LOCATIONS, getRegion as zoneAt, canWalk as isWalkable };

export function tileFromChunk(chunk, x, y) {
  return terrainNames[chunk.ground[(y % 64) * 64 + (x % 64)]];
}

export function dungeonFloorAt(x, y) {
  if (legacy(x, y)) return 'crypt';
  const biome = dungeonAt(x, y)?.biome;
  return (
    {
      woodland: 'barrowstone',
      volcanic: 'slagstone',
      desert: 'glassstone',
      tundra: 'froststone',
      marsh: 'abbeytile',
    }[biome] || 'crypt'
  );
}

// Site generation samples collision without materializing distant districts. Reserving a
// wild site suppresses foliage without changing its underlying beach or regional terrain.
const wilderness = buildWilds({
  tile: atlasSurface,
  clear: canWalk,
  isRoad,
  isGuarded,
  biome: biomeAt,
  settlements: SETTLEMENTS,
  dungeons: DUNGEONS,
  occupied: (x, y) => protectedTiles.has(key(x, y)) || wildClearings.has(key(x, y)),
});
for (const { x, y } of wilderness.entities) wildClearings.add(key(x, y));
for (const { kind, x, y } of wilderness.props) {
  if (canWalk(x, y) && !wildClearings.has(key(x, y)) && !protectedTiles.has(key(x, y))) {
    wildClearings.add(key(x, y));
    prop(kind, x, y);
  }
}
export const WILD_SITES = Object.freeze(wilderness.sites);
export const WILD_HABITATS = Object.freeze(wilderness.habitats);
export const mapEntities = Object.freeze([...old.mapEntities, ...sacred, ...wilderness.entities]);

export function townFloorAt(x, y) {
  if (legacy(x, y)) return 'cobble';
  const t = settlementAt(x, y);
  return t ? courtFloor(t.id, x - t.x, y - t.y) : 'cobble';
}
