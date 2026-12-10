// Each stable cell identity owns a small habitat. Locations are accepted only on clear,
// connected land and never displace the original harbor, a settlement, road or dungeon.
import { FIELD_BOSSES } from './field-bosses.js';

const biomes = {
  woodland: {
    words: ['Alder', 'Sable', 'Wildwood', 'Hazel', 'Rowan', 'Elder'],
    woods: 'Yew',
    stone: 'Bog iron',
    herbs: ['mandrake', 'ginseng', 'spiderSilk'],
    easy: 'wolf',
    hard: 'spider',
    sites: ['grove', 'forage', 'den', 'grove', 'camp'],
  },
  highland: {
    words: ['Granite', 'Crown', 'Slate', 'High', 'Copper', 'Flint'],
    woods: 'Mountain ash',
    stone: 'Copper',
    herbs: ['sulfur', 'ginseng'],
    easy: 'boar',
    hard: 'troll',
    sites: ['quarry', 'flock', 'den', 'quarry', 'camp'],
  },
  moor: {
    words: ['Heather', 'Lark', 'Wind', 'Briar', 'Cairn', 'Gorse'],
    woods: 'Birch',
    stone: 'Peat iron',
    herbs: ['ginseng', 'mandrake', 'garlic'],
    easy: 'wolf',
    hard: 'harpy',
    sites: ['flock', 'forage', 'den', 'flock', 'camp'],
  },
  tundra: {
    words: ['White', 'Rime', 'Winter', 'Hoar', 'North', 'Ice'],
    woods: 'Black spruce',
    stone: 'Frozen iron',
    herbs: ['ginseng', 'spiderSilk'],
    easy: 'wolf',
    hard: 'iceWolf',
    sites: ['grove', 'quarry', 'den', 'den', 'camp'],
  },
  marsh: {
    words: ['Reed', 'Sedge', 'Fen', 'Silt', 'Egret', 'Mire'],
    woods: 'Willow',
    stone: 'Bog iron',
    herbs: ['bloodMoss', 'nightshade', 'mandrake'],
    easy: 'rat',
    hard: 'wraith',
    sites: ['forage', 'grove', 'den', 'forage', 'camp'],
  },
  meadow: {
    words: ['Clover', 'Oat', 'Lark', 'Meadow', 'Cricket', 'Honey'],
    woods: 'Field maple',
    stone: 'River iron',
    herbs: ['garlic', 'ginseng', 'mandrake'],
    easy: 'boar',
    hard: 'bandit',
    sites: ['flock', 'forage', 'den', 'grove', 'camp'],
  },
  volcanic: {
    words: ['Coal', 'Black', 'Cinder', 'Scoria', 'Ember', 'Ash'],
    woods: 'Blackthorn',
    stone: 'Basalt iron',
    herbs: ['sulfur', 'nightshade'],
    easy: 'bandit',
    hard: 'golem',
    sites: ['quarry', 'forage', 'den', 'quarry', 'camp'],
  },
  desert: {
    words: ['Amber', 'Dust', 'Saffron', 'Glass', 'Red', 'Ochre'],
    woods: 'Acacia',
    stone: 'Red iron',
    herbs: ['sulfur', 'mandrake', 'spiderSilk'],
    easy: 'spider',
    hard: 'bandit',
    sites: ['forage', 'quarry', 'den', 'den', 'camp'],
  },
  autumn: {
    words: ['Russet', 'Bronze', 'Fox', 'Orchard', 'Sloe', 'Gold'],
    woods: 'Chestnut',
    stone: 'Orchard iron',
    herbs: ['mandrake', 'garlic', 'nightshade'],
    easy: 'boar',
    hard: 'wolf',
    sites: ['grove', 'forage', 'flock', 'den', 'camp'],
  },
  coast: {
    words: ['Salt', 'Gull', 'Foam', 'Tern', 'Sail', 'Grey'],
    woods: 'Driftwood',
    stone: 'Sea-worn iron',
    herbs: ['bloodMoss', 'garlic', 'nightshade'],
    easy: 'rat',
    hard: 'bandit',
    sites: ['forage', 'quarry', 'den', 'flock', 'camp'],
  },
  island: {
    words: ['Palm', 'Tide', 'Coral', 'Pearl', 'Lantern', 'Heron'],
    woods: 'Ironwood',
    stone: 'Island iron',
    herbs: ['mandrake', 'ginseng', 'bloodMoss'],
    easy: 'boar',
    hard: 'harpy',
    sites: ['grove', 'forage', 'den', 'grove', 'camp'],
  },
};
const reagentNames = {
  mandrake: 'Forked mandrake',
  ginseng: 'Wild ginseng',
  spiderSilk: 'Gossamer web',
  garlic: 'Wild garlic',
  nightshade: 'Belladonna',
  sulfur: 'Sulfurous fumarole',
  bloodMoss: 'Blood moss',
  pearl: 'Pearl oysters',
};
const speciesNames = {
  wolf: 'wood wolf',
  spider: 'webspinner',
  boar: 'bristleback',
  troll: 'hill troll',
  harpy: 'harpy',
  iceWolf: 'ice wolf',
  rat: 'mire rat',
  wraith: 'marsh wraith',
  bandit: 'road brigand',
  golem: 'slag golem',
};
const nouns = {
  grove: ['Brake', 'Stand', 'Hollow', 'Dingle'],
  quarry: ['Vein', 'Workings', 'Scree', 'Scar'],
  forage: ['Bottom', 'Spring', 'Bed', 'Dell'],
  den: ['Den', 'Watch', 'Nest', 'Lair'],
  flock: ['Croft', 'Fell', 'Fold', 'Pasture'],
  camp: ['Camp', 'Shelter', 'Bothy', 'Halt'],
  shore: ['Reach', 'Shingle', 'Inlet', 'Cove'],
};
const authored = [
  [
    'blackbough',
    'Blackbough Hideaway',
    116,
    143,
    'den',
    'A poacher once set his snares above this hollow. His black-fletched arrows still litter the roots.',
    'Red Hal of Blackbough',
    'bandit',
  ],
  [
    'yew-widow',
    'The Widow’s Yews',
    183,
    59,
    'grove',
    'This stand of yew supplied three generations of Alderwick bowyers. A dense curtain of silk hangs between the boles.',
  ],
  [
    'hermits-kettle',
    'The Hermit’s Kettle',
    102,
    214,
    'camp',
    'A traveling healer keeps a copper kettle boiling over the springs, trading herbs for news of the forest.',
  ],
  [
    'gallow-flint',
    'Gallowflint Cut',
    336,
    66,
    'quarry',
    'Miners fled the upper gallery after a bronze bell rang below the rock. The iron workings remain rich.',
  ],
  [
    'north-corbie',
    'Corbie Crag',
    420,
    156,
    'den',
    'The crag is white with feathers and the remains of stolen sheep. Its matriarch patrols the upper ledge.',
    'The Crooked Matriarch',
    'harpy',
  ],
  [
    'heather-ring',
    'The Heather Ring',
    525,
    61,
    'flock',
    'Shepherds drive their blue-faced ewes into a circle of ancient stones when the fog comes down.',
  ],
  [
    'bleak-mercy',
    'Bleak Mercy',
    647,
    102,
    'camp',
    'Snowbound caravans set a lantern on the old hospice roof so travelers can find it in a whiteout.',
  ],
  [
    'rimehorn',
    'Rimehorn Hollow',
    780,
    79,
    'den',
    'Rimed antlers hang above an ice-choked den. An immense wolf follows the sound of footsteps in the snow.',
    'Rimehorn Stalker',
    'iceWolf',
  ],
  [
    'needle-camp',
    'Needlebreak Camp',
    908,
    164,
    'camp',
    'Frostwatch trappers hang strips of red cloth beside a low stone windbreak.',
  ],
  [
    'fen-lights',
    'The Seven Fen Lights',
    217,
    281,
    'den',
    'Seven blue lights can be seen under the reeds. Their keeper remembers none of the boats that sank here.',
    'Ferryman Without a Face',
    'wraith',
  ],
  [
    'bloodsedge',
    'Bloodsedge Hollow',
    252,
    442,
    'forage',
    'A red seam of moss follows the old streambed under the willows. Apothecaries prize its thickest pads.',
  ],
  [
    'pilgrims-hearth',
    'Pilgrim’s Hearth',
    345,
    485,
    'camp',
    'The inn burned long ago, but a new fire burns on the same hearth for travelers crossing the Greenwater.',
  ],
  [
    'hare-fell',
    'Harebell Fold',
    419,
    316,
    'flock',
    'The herders of Brightwater bring their flocks here while the valley meadows flood.',
  ],
  [
    'painted-ford',
    'Painted Ford',
    522,
    527,
    'den',
    'An outlaw company paints its boots with river chalk before lying in wait. The white footprints are unmistakable.',
    'Lysa Whiteboot',
    'bandit',
  ],
  [
    'copper-cairns',
    'Copper Cairns',
    657,
    374,
    'quarry',
    'Slag and green-stained stone line a seam the Ironholt founders worked with hand tools.',
  ],
  [
    'smelters-grave',
    'The Smelter’s Grave',
    879,
    404,
    'den',
    'A failed smelting left an iron guardian fused to the slag. Scrape the coals and it wakes.',
    'Nine-Nail the Slagbound',
    'golem',
  ],
  [
    'saffron-stop',
    'Saffron Waycamp',
    913,
    536,
    'camp',
    'Caravaners spread saffron cloth over the shade frames. A chest of trade goods sits beside the braziers.',
  ],
  [
    'needle-glass',
    'Needleglass Wash',
    854,
    824,
    'quarry',
    'Flash floods expose iron-streaked sheets of volcanic glass on the bed of a dry watercourse.',
  ],
  [
    'dune-weavers',
    'The Silken Cistern',
    925,
    755,
    'den',
    'Sand has sealed the cistern stairs. A pale brood mother has stretched her webs across the parapet.',
    'Ivory Broodmother',
    'spider',
  ],
  [
    'red-orchard',
    'The Red Orchard',
    591,
    810,
    'grove',
    'Crooked red-leafed trees are all that remain of a vanished pilgrim orchard.',
  ],
  [
    'tuskers-wall',
    'Tusker’s Wall',
    419,
    640,
    'den',
    'A boar with a broken tusk has toppled a low orchard wall and claimed the fruit on both sides.',
    'Split-Tusk',
    'boar',
  ],
  [
    'lantern-pot',
    'Lanternpot Haven',
    331,
    844,
    'camp',
    'A salt-caked ship’s lantern guides travelers to a camp of salvagers on the southern shore.',
  ],
  [
    'tide-spur',
    'Tidespur Cut',
    395,
    888,
    'quarry',
    'A quarry abandoned by the salt merchants opens on a stratum of black iron.',
  ],
  [
    'starfall-glen',
    'The Chartmaker’s Glen',
    94,
    688,
    'forage',
    'Starfall chartmakers gather cordage and medicinal roots here before sounding the western sea.',
  ],
];
function random(a, b, s) {
  let n = Math.imul(a + Math.imul(s, 19), 0x45d9f3b) ^ Math.imul(b + Math.imul(s, 31), 0x119de1f3);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return (n ^ (n >>> 16)) >>> 0;
}
const pointKey = (x, y) => y * 1024 + x;
const radius = (p, x, y) => Math.max(Math.abs(p.x - x), Math.abs(p.y - y));
export function buildWilds({
  tile,
  clear,
  isRoad,
  isGuarded,
  biome,
  settlements,
  dungeons,
  occupied = () => false,
}) {
  const entities = [],
    sites = [],
    props = [],
    habitats = [],
    used = new Set(),
    centers = [];
  const towns = [...settlements],
    ruins = [...dungeons];
  for (const boss of FIELD_BOSSES) {
    used.add(pointKey(boss.x, boss.y));
    centers.push(boss);
    sites.push({ ...boss, kind: 'fieldBoss', wild: true, charted: true, tier: 'deep', wildSite: boss.id });
  }
  function allowed(x, y) {
    return (
      x > 2 &&
      y > 2 &&
      x < 1021 &&
      y < 1021 &&
      (x >= 64 || y >= 64) &&
      !used.has(pointKey(x, y)) &&
      !occupied(x, y) &&
      !isRoad(x, y) &&
      !isGuarded(x, y) &&
      !ruins.some((d) => radius(d, x, y) <= 12) &&
      !towns.some((t) => radius(t, x, y) <= 17) &&
      clear(x, y)
    );
  }
  function findGround(x, y) {
    if (allowed(x, y)) return { x, y };
    // Only search a small neighborhood; an ocean cell should stay ocean.
    for (let r = 1; r <= 5; r++)
      for (let d = -r; d <= r; d++)
        for (const [dx, dy] of [
          [d, -r],
          [d, r],
          [-r, d],
          [r, d],
        ]) {
          if (allowed(x + dx, y + dy)) return { x: x + dx, y: y + dy };
        }
    return null;
  }
  function nearWater(x, y) {
    return [
      [0, 3],
      [0, -3],
      [3, 0],
      [-3, 0],
    ].some(([dx, dy]) => tile(x + dx, y + dy) === 'water');
  }
  function companion(site, index) {
    // Walk to a satellite placement from the anchor so every member of a cluster
    // is reachable from its center, even in a dense forest or at the coastline.
    let x = site.x,
      y = site.y,
      best = null;
    const phase = random(x, y, index) % 4,
      directions = [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ];
    for (let i = 0; i < 6; i++) {
      let moved = false;
      for (let j = 0; j < 4; j++) {
        const [dx, dy] = directions[(phase + (i > 2 ? index : 0) + j) % 4],
          nx = x + dx,
          ny = y + dy;
        if (!clear(nx, ny) || radius(site, nx, ny) <= radius(site, x, y)) continue;
        x = nx;
        y = ny;
        moved = true;
        if (allowed(x, y)) best = { x, y };
        break;
      }
      if (!moved) break;
    }
    return best;
  }
  function populate(id, choice, major) {
    const { x, y } = choice,
      b = biome(x, y),
      land = biomes[b] || biomes.meadow;
    const r = random(x, y, 17);
    const town = towns.reduce((best, t) => (radius(t, x, y) < radius(best, x, y) ? t : best), towns[0]);
    const range = radius(town, x, y);
    const tier = range < 55 ? 'fringe' : range < 120 ? 'march' : 'deep';
    let type = major?.[4] || land.sites[r % land.sites.length];
    if (!major && type === 'camp' && tier === 'deep' && (r >>> 4) % 3 !== 0) type = 'den';
    if (!major && nearWater(x, y) && r % 3 !== 0) type = 'shore';
    const name =
      major?.[1] ||
      land.words[(r >>> 5) % land.words.length] + nouns[type][(r >>> 11) % nouns[type].length].toLowerCase();
    const description = major?.[5] || '';
    const site = {
      id,
      name,
      x,
      y,
      tier,
      biome: b,
      description,
      wild: true,
      wildSite: id,
      charted: !!major && major[8] !== false,
    };
    habitats.push({ ...site, type });
    centers.push(site);
    const herb = type === 'shore' ? 'pearl' : land.herbs[(r >>> 8) % land.herbs.length];
    const beast = major?.[7] || (tier === 'fringe' ? land.easy : land.hard);
    let n = 0;
    function place(kind, label, extra = {}) {
      const first = n === 0,
        point = first ? choice : companion(site, n);
      if (!point) return;
      const entity = {
        ...site,
        ...point,
        id: first ? id : id + '-' + n,
        kind,
        name: first && major ? name + ' · ' + label : label,
        charted: !!major && major[8] !== false && first,
        ...extra,
      };
      if (first && major && major[8] !== false) sites.push({ ...entity, name });
      entities.push(entity);
      used.add(pointKey(point.x, point.y));
      n++;
    }
    const gather = () =>
      place('herb', reagentNames[herb], {
        species: herb === 'sulfur' || herb === 'pearl' ? 'ore' : 'bush',
        yieldItem: herb,
      });
    const animal = (species = beast, leader = false) =>
      place('enemy', leader && major?.[6] ? major[6] : name + ' ' + speciesNames[species], {
        species,
        veteran: leader && (!!major || tier === 'deep'),
      });
    switch (type) {
      case 'camp':
        place(r % 2 ? 'healer' : 'vendor', r % 2 ? 'Trail healer' : 'Camp outfitter', {
          settlement: town.id,
        });
        gather();
        if (major || tier === 'deep') place('shrine', 'Traveler’s cairn');
        props.push({ kind: 'brazier', x: x + 1, y: y + 1 }, { kind: 'barrels', x: x - 2, y: y + 1 });
        break;
      case 'den':
        animal(beast, true);
        animal(beast);
        if (tier === 'deep' || major) animal(land.easy);
        if (r % 2 === 0) gather();
        break;
      case 'flock':
        place('sheep', name + ' ewe');
        place('sheep', 'Wandering ewe');
        gather();
        break;
      case 'quarry':
        place('ore', land.stone + ' seam');
        place('ore', land.stone + ' outcrop');
        gather();
        if (tier === 'deep' && r % 2 === 0) animal();
        break;
      case 'grove':
        place('tree', land.woods + ' grove');
        place('tree', 'Old ' + land.woods.toLowerCase());
        gather();
        if (r % 3 === 0) animal(land.easy);
        break;
      case 'forage':
        gather();
        gather();
        if (r % 2 === 0) animal(land.easy);
        break;
      case 'shore':
        place('fish', 'Inshore fishing ground');
        gather();
        break;
    }
    if (major) props.push({ kind: 'signpost', x: x - 1, y: y + 1 });
  }
  for (const row of authored) {
    const point = findGround(row[2], row[3]);
    if (point) populate('wild-' + row[0], point, row);
  }
  for (const [i, boss] of FIELD_BOSSES.entries()) {
    const point = findGround(boss.x + 10, boss.y + 5);
    const names = ['Brass-Peg Outpost', 'Slagheel Watch', 'Blue-Ice Scout Den', 'Jackal Picket'];
    if (point)
      populate('wild-' + boss.id + '-outpost', point, [
        null,
        names[i],
        point.x,
        point.y,
        'den',
        boss.description,
        null,
        boss.species,
        false,
      ]);
  }
  for (let gy = 0; gy < 32; gy++)
    for (let gx = 0; gx < 32; gx++) {
      // Jitter on a 32-tile lattice remains stable across saves and map streaming.
      const r = random(gx, gy, 79),
        x = gx * 32 + 8 + (r % 17),
        y = gy * 32 + 8 + ((r >>> 9) % 17);
      if (tile(x, y) === 'water' || centers.some((site) => radius(site, x, y) < 12)) continue;
      const point = findGround(x, y);
      if (point) populate('wild-cell-' + gx + '-' + gy, point, null);
    }
  return { entities, sites, props, habitats };
}
