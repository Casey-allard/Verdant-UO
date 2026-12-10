import { canWalk } from './map.js';

// Exact formerly walkable cells removed by the town rebuild after ccd9df8.
// Grouped by settlement. A previous wall, permanent water or wilderness cell is never admitted.
const rebuilt = new Set(
  [
    // Alderwick
    '146,85 148,85 147,86 148,86 155,87 156,87 152,88 153,88 155,88 152,89',
    '153,89 149,92 150,92 151,92 149,93 150,93 151,93 147,96 148,96 137,102',
    '138,102 137,103 138,103 140,104 141,104 136,107 137,107 136,108 137,108',
    // Stonecross
    '323,133 324,133 325,133 327,133 328,133 323,134 324,134 325,134 327,134 328,134',
    '338,136 338,137 329,138 330,138 329,139 332,141 333,141 342,151 343,151 344,151',
    '342,152 343,152 344,152',
    // Highmere
    '557,105 558,105 557,106 558,106 567,106 568,106 567,107 568,107 561,109 562,109',
    '560,116 561,116 551,123 552,123 553,123 551,124 552,124 553,124 556,126 557,126',
    '556,127 557,127',
    // Frostwatch
    '834,138 835,138 834,139 835,139 829,140 830,140 829,141 830,141 835,143 836,143',
    '835,144 836,144 822,146 828,147 829,147 829,155 830,155 813,156 814,156 829,156',
    '830,156 813,157 814,157 813,162 814,162 813,163 814,163',
    // Reedbank
    '207,358 208,358 207,359 208,359 210,367 211,367 212,367 213,367 213,368 207,369',
    '207,370 208,370 209,370 210,370 211,370 210,371 200,378 201,378 202,378 211,378',
    '212,378 213,378 200,379 201,379 211,379 212,379 213,379 200,380 201,380 197,384',
    '198,384 199,384 196,387 197,387 196,388 197,388',
    // Brightwater
    '451,407 452,407 451,408 452,408 453,408 458,408 459,408 460,408 461,408 462,408',
    '463,408 449,409 450,409 450,411 461,411 462,411 463,411 449,412 450,412 461,412',
    '462,412 463,412 448,415 463,415 464,415 448,416 463,416 464,416 448,417 448,418',
    '448,419 448,420 448,421',
    // Ironholt
    '732,393 728,395 729,395 728,396 729,396 736,396 737,396 736,397 737,397 730,398',
    '740,402 746,409 747,409 746,410 747,410 750,413 751,413 750,414 751,414 753,417',
    '754,417 753,418',
    // Sunspire
    '831,662 832,662 833,662 831,663 832,663 833,663 825,671 826,671 829,674 830,674',
    '827,679 828,679 829,679 827,680 828,680 829,680 817,686 818,686 817,687 818,687',
    // Thornwall
    '542,706 543,706 544,706 542,707 543,707 544,707 547,709 548,709 547,710 548,710',
    '536,711 537,711 538,711 536,712 537,712 538,712 536,716 537,716 526,728 527,728',
    '526,729 527,729 522,731 519,732 520,732 521,732 519,733 521,733',
    // Saltreach
    '283,790 281,791 282,791 283,791 292,793 293,793 285,795 286,795 285,796 286,796',
    '295,800 296,800 295,801 296,801 297,801 298,801 285,803 286,803 302,803 303,803',
    '304,803 285,804 286,804 302,804 303,804 304,804',
    // Starfall Quay
    '108,674 109,674 108,675 111,677 112,677 120,683 120,684 121,684 120,687 121,687',
    '120,688 121,688 104,692 105,692 104,693 105,693',
  ]
    .join(' ')
    .split(' '),
);

// Prefer a cardinal neighbor and then the closest Manhattan ring. Allowing a
// caller to omit an occupied tile keeps an old two-ended gate open on both sides.
export function legacyTownLanding(x, y, occupied = () => false) {
  if (
    !Number.isSafeInteger(x) ||
    !Number.isSafeInteger(y) ||
    !rebuilt.has(x + ',' + y) ||
    canWalk(x, y)
  )
    return null;
  for (let radius = 1; radius <= 4; radius++) {
    for (let dy = -radius; dy <= radius; dy++) {
      const width = radius - Math.abs(dy);
      for (const dx of width ? [-width, width] : [0]) {
        if (canWalk(x + dx, y + dy) && !occupied(x + dx, y + dy)) return { x: x + dx, y: y + dy };
      }
    }
  }
  return null;
}

const plain = (o) => !!o && Object.getPrototypeOf(o) === Object.prototype;
function relocate(point, occupied) {
  if (!plain(point)) return point;
  const landing = legacyTownLanding(point.x, point.y, occupied);
  return landing ? { ...point, ...landing } : point;
}
function migrateGate(gate) {
  if (
    !plain(gate) ||
    !plain(gate.from) ||
    !plain(gate.to) ||
    (gate.from.x === gate.to.x && gate.from.y === gate.to.y)
  )
    return gate;
  const from = relocate(gate.from, (x, y) => x === gate.to.x && y === gate.to.y);
  const to = relocate(gate.to, (x, y) => x === from.x && y === from.y);
  return from === gate.from && to === gate.to ? gate : { ...gate, from, to };
}
function migrateList(list) {
  if (!Array.isArray(list)) return list;
  const moved = list.map((p) => relocate(p));
  return moved.some((p, i) => p !== list[i]) ? moved : list;
}

export function migrateTownRecord(record) {
  if (!plain(record) || !plain(record.c)) return record;
  const source = record.c;
  const house = source.house;
  const avoidsHouse = (x, y) =>
    house && x >= house.x - 1 && x <= house.x && y >= house.y - 1 && y <= house.y;
  let c = source.sailing ? source : relocate(source, avoidsHouse);
  const gate = migrateGate(c.gate);
  const pet = c.pet?.aboard ? c.pet : relocate(c.pet, avoidsHouse);
  if (pet !== c.pet) c = { ...c, pet };
  if (gate !== c.gate) c = { ...c, gate };
  const corpses = migrateList(record.corpses),
    entities = migrateList(record.entities);
  return c === source && corpses === record.corpses && entities === record.entities
    ? record
    : { ...record, c, corpses, entities };
}
