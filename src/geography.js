// Continental charts use absolute tile coordinates. District ownership is independent of routes.
export const WORLD_SIZE = 1024,
  CHUNK_SIZE = 64,
  DISTRICTS = WORLD_SIZE / CHUNK_SIZE;
const towns = [
  ['greyhaven', 'Greyhaven Harbor', 31, 31, 'coast', 'The old timber port at the head of the western sea.'],
  ['alderwick', 'Alderwick', 146, 100, 'woodland', 'A forest market where bowyers work beneath the alders.'],
  ['stonecross', 'Stonecross', 336, 144, 'highland', 'A fortified crossing on the old northern highway.'],
  ['highmere', 'Highmere', 565, 112, 'moor', 'Shepherds and dyers cluster beneath a hilltop watch.'],
  ['frostwatch', 'Frostwatch', 823, 151, 'tundra', 'A snowy frontier refuge overlooking the White Stair.'],
  ['reedbank', 'Reedbank', 206, 374, 'marsh', 'A western estuary town built on pilings above the reed beds.'],
  [
    'brightwater',
    'Brightwater',
    456,
    406,
    'meadow',
    'A river market whose quays serve both banks of the Greenwater.',
  ],
  [
    'ironholt',
    'Ironholt',
    743,
    406,
    'volcanic',
    'Smelters and stonecutters live beneath the black slag hills.',
  ],
  ['sunspire', 'Sunspire', 823, 674, 'desert', 'A caravan city of shaded courts and sun-baked stone.'],
  ['thornwall', 'Thornwall', 534, 719, 'autumn', 'A walled orchard market on the southern pilgrim road.'],
  ['saltreach', 'Saltreach', 291, 797, 'coast', 'Salt sheds and fishing quays line the southern sound.'],
  [
    'starfall',
    'Starfall Quay',
    115,
    680,
    'island',
    'An offshore harbor watched by a lantern tower and a chart house.',
  ],
];
export const SETTLEMENTS = towns.map(([id, name, x, y, biome, description]) =>
  Object.freeze({ id, name, x, y, biome, description }),
);
export const DUNGEONS = [
  ['hollow-crypt', 'The Hollow Crypt', 48, 49, 'crypt'],
  ['rootbound-barrow', 'Rootbound Barrow', 185, 188, 'woodland'],
  ['cinder-vault', 'Cinder Vault', 787, 325, 'volcanic'],
  ['glassdeep', 'Glassdeep', 748, 760, 'desert'],
  ['frostwound', 'Frostwound', 885, 96, 'tundra'],
  ['drowned-abbey', 'Drowned Abbey', 150, 585, 'marsh'],
].map(([id, name, x, y, biome]) => ({ id, name, x, y, biome }));
const anchors = new Map([...SETTLEMENTS, ...DUNGEONS].map((p) => [p.id, [p.x, p.y]]));
function route(from, to, via, name) {
  return { from, to, name, points: [anchors.get(from), ...via, anchors.get(to)] };
}
export const ROAD_LINKS = [
  route(
    'greyhaven',
    'alderwick',
    [
      [33, 31],
      [33, 30],
      [59, 30],
      [59, 31],
      [62, 31],
      [62, 32],
      [65, 32],
      [91, 44],
      [119, 76],
    ],
    'The Alder Road',
  ),
  route(
    'greyhaven',
    'reedbank',
    [
      [33, 31],
      [33, 32],
      [35, 32],
      [35, 34],
      [38, 34],
      [38, 36],
      [61, 36],
      [61, 38],
      [62, 38],
      [62, 61],
      [65, 66],
      [101, 122],
      [125, 224],
      [165, 307],
    ],
    'Western Post Road',
  ),
  route(
    'alderwick',
    'stonecross',
    [
      [190, 94],
      [260, 135],
    ],
    'Crown Road',
  ),
  route(
    'alderwick',
    'reedbank',
    [
      [160, 174],
      [138, 250],
      [184, 315],
    ],
    'Willow Way',
  ),
  route(
    'alderwick',
    'rootbound-barrow',
    [
      [191, 136],
      [192, 164],
    ],
    'Barrow Walk',
  ),
  route(
    'stonecross',
    'highmere',
    [
      [378, 123],
      [459, 143],
      [506, 124],
    ],
    'Crown Road',
  ),
  route(
    'highmere',
    'frostwatch',
    [
      [630, 100],
      [705, 135],
      [760, 122],
    ],
    'White Stair',
  ),
  route(
    'frostwatch',
    'frostwound',
    [
      [850, 145],
      [857, 113],
    ],
    'Glacier Track',
  ),
  route(
    'stonecross',
    'brightwater',
    [
      [338, 216],
      [385, 275],
      [410, 352],
    ],
    'Greenwater Road',
  ),
  route(
    'highmere',
    'brightwater',
    [
      [589, 209],
      [512, 285],
      [480, 344],
    ],
    'Shepherd Road',
  ),
  route(
    'frostwatch',
    'ironholt',
    [
      [849, 207],
      [805, 262],
      [805, 349],
    ],
    'Cinder Pass',
  ),
  route(
    'ironholt',
    'cinder-vault',
    [
      [761, 374],
      [776, 349],
    ],
    'Slag Road',
  ),
  route(
    'reedbank',
    'brightwater',
    [
      [277, 361],
      [331, 397],
      [394, 381],
    ],
    'Merchant Road',
  ),
  route(
    'brightwater',
    'ironholt',
    [
      [530, 398],
      [626, 430],
      [681, 391],
    ],
    'Merchant Road',
  ),
  route(
    'reedbank',
    'drowned-abbey',
    [
      [192, 445],
      [170, 511],
    ],
    'Reed Pilgrimage',
  ),
  route(
    'reedbank',
    'saltreach',
    [
      [224, 489],
      [268, 600],
      [235, 704],
    ],
    'Salt Road',
  ),
  route(
    'brightwater',
    'thornwall',
    [
      [432, 489],
      [470, 553],
      [501, 630],
    ],
    'Orchard Way',
  ),
  route(
    'ironholt',
    'sunspire',
    [
      [763, 501],
      [790, 549],
      [775, 608],
    ],
    'Amber Road',
  ),
  route(
    'sunspire',
    'glassdeep',
    [
      [798, 702],
      [779, 754],
    ],
    'Glass Trail',
  ),
  route(
    'sunspire',
    'thornwall',
    [
      [765, 689],
      [700, 663],
      [621, 711],
    ],
    'Southern Road',
  ),
  route(
    'thornwall',
    'saltreach',
    [
      [465, 743],
      [401, 737],
      [339, 782],
    ],
    'Southern Road',
  ),
];
// A berth has one exact landing and a free adjacent water cell. The offshore city is reached by sea.
export const PORTS = [
  ['harbor-mooring', 'Greyhaven Fishing Pier', 25, 39, 26, 39, 'greyhaven'],
  ['lantern-mooring', 'Lantern Isle Wharf', 17, 51, 18, 51, 'lantern'],
  ['reedbank-mooring', 'Reedbank Pilings', 195, 381, 194, 381, 'reedbank'],
  ['brightwater-mooring', 'Greenwater Quay', 445, 413, 444, 413, 'brightwater'],
  ['starfall-mooring', 'Starfall Quay', 103, 688, 102, 688, 'starfall'],
  ['saltreach-mooring', 'South Sound Wharf', 279, 804, 278, 804, 'saltreach'],
].map(([id, name, x, y, wx, wy, settlement]) => ({
  id,
  name,
  land: { x, y },
  water: { x: wx, y: wy },
  settlement,
}));
const piers = new Map(PORTS.map((b) => [b.id, [b.water.x, b.water.y]]));
function passage(from, to, via, name) {
  return { from, to, name, points: [piers.get(from), ...via, piers.get(to)] };
}
export const SEA_LINKS = [
  passage(
    'harbor-mooring',
    'lantern-mooring',
    [
      [26, 47],
      [21, 48],
    ],
    'The Lantern Crossing',
  ),
  passage(
    'harbor-mooring',
    'reedbank-mooring',
    [
      [26, 51],
      [28, 65],
      [40, 139],
      [64, 196],
      [87, 282],
      [127, 338],
      [166, 381],
    ],
    'North Coast Passage',
  ),
  passage(
    'reedbank-mooring',
    'brightwater-mooring',
    [
      [171, 381],
      [167, 399],
      [248, 416],
      [305, 428],
      [377, 446],
      [420, 418],
    ],
    'Greenwater Estuary',
  ),
  passage(
    'reedbank-mooring',
    'starfall-mooring',
    [
      [163, 381],
      [109, 429],
      [82, 503],
      [59, 618],
      [81, 682],
    ],
    'The Starfall Passage',
  ),
  passage(
    'starfall-mooring',
    'saltreach-mooring',
    [
      [84, 688],
      [79, 735],
      [140, 782],
      [201, 822],
      [255, 811],
    ],
    'Pearl Sound',
  ),
  passage(
    'brightwater-mooring',
    'saltreach-mooring',
    [
      [428, 413],
      [427, 459],
      [408, 507],
      [409, 572],
      [365, 629],
      [363, 718],
      [339, 772],
      [329, 815],
      [313, 831],
      [284, 828],
      [278, 811],
    ],
    'South Greenwater',
  ),
];
export const REGION_NAMES = {
  woodland: 'The Alderwood',
  highland: 'Crown Highlands',
  moor: 'The Heather Moors',
  tundra: 'The White March',
  marsh: 'Reedwater Fen',
  meadow: 'Greenwater Vale',
  volcanic: 'Cinderfell',
  desert: 'The Amber Wastes',
  autumn: 'The Thornwild',
  coast: 'The Salt Coast',
  island: 'The Starfall Isles',
};
