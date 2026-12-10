// Each chamber has four reachable stations in the authored dungeon footprint.
const offsets = [
  [-4, -3],
  [4, -3],
  [4, 3],
  [-4, 3],
];
const contracts = [
  {
    id: 'rootbound-barrow',
    name: 'Rootbound Barrow',
    x: 185,
    y: 188,
    town: 'Alderwick',
    patron: 'Wren, the Mosswife',
    px: 144,
    py: 102,
    title: 'The Stag Beneath the Roots',
    flavor:
      'Alderwick’s orchards flower twice and rot on the bough. A king with antlers of living thorn has stirred under the old burial mound.',
    brief:
      'Wake both root seals within 32 seconds. Use the binding cairn to hold the king, then strike before its roots unravel.',
    prize: 'thornBow',
    gold: 44,
    stations: [
      ['sun', 'Sunroot Seal', 'shrine'],
      ['rain', 'Rainroot Seal', 'shrine'],
      ['king', 'The Antler King', 'troll'],
      ['bind', 'Winding Cairn', 'ore'],
    ],
  },
  {
    id: 'cinder-vault',
    name: 'Cinder Vault',
    x: 787,
    y: 325,
    town: 'Ironholt',
    patron: 'Reeve Halden',
    px: 741,
    py: 408,
    title: 'The Red Temper',
    flavor:
      'The last master of Ironholt sealed his unbroken mail inside a volcano. The surviving smiths still keep his furnace lit.',
    brief:
      'The bellows add two measures of heat; the sluice releases one. At three, pour the mold. Keep returning to three heat and hammer two plates on the finishing anvil.',
    prize: 'cinderMail',
    gold: 52,
    stations: [
      ['bellows', 'Firebox Bellows', 'forge'],
      ['sluice', 'Water Sluice', 'shrine'],
      ['mold', 'Master’s Casting Mold', 'chest'],
      ['anvil', 'Finishing Anvil', 'forge'],
    ],
  },
  {
    id: 'drowned-abbey',
    name: 'Drowned Abbey',
    x: 150,
    y: 585,
    town: 'Saltreach',
    patron: 'Cantor Ysabel',
    px: 289,
    py: 799,
    title: 'The Bells Below the Tide',
    flavor:
      'Saltreach remembers a choir that kept watch over the strait. Three bells still sing behind the drowned transept.',
    brief:
      'Consult the abbey’s current hymn, then ring the three bells in the indicated four-note order. Reach the reliquary before the sea returns.',
    prize: 'tidalPearl',
    gold: 38,
    stations: [
      ['low', 'Deep Bronze Bell', 'shrine'],
      ['middle', 'Pilgrim’s Bell', 'shrine'],
      ['high', 'Silver Treble Bell', 'shrine'],
      ['relic', 'Choir Reliquary', 'chest'],
    ],
  },
  {
    id: 'glassdeep',
    name: 'Glassdeep',
    x: 748,
    y: 760,
    town: 'Sunspire',
    patron: 'Ilyra, Lens Keeper',
    px: 821,
    py: 676,
    title: 'The Duel of Three Mirrors',
    flavor:
      'A rival of Sunspire’s lens guild has claimed the sun chamber. His mirrored guard can turn any blow back upon its wielder.',
    brief:
      'Rotate all three mirrors to align the sunlight. In the duel, turn the mirror that catches his guard to expose him, then land a blow at the dais.',
    prize: 'glassSabre',
    gold: 58,
    stations: [
      ['west', 'West Lens', 'shrine'],
      ['north', 'North Lens', 'ore'],
      ['east', 'East Lens', 'shrine'],
      ['rival', 'Cassian of the Bright Veil', 'bandit'],
    ],
  },
  {
    id: 'frostwound',
    name: 'Frostwound',
    x: 885,
    y: 96,
    town: 'Frostwatch',
    patron: 'Captain Asta',
    px: 821,
    py: 153,
    title: 'Bring the Surveyor Home',
    flavor:
      'A snow bridge broke under Frostwatch’s winter survey. A courier with a map of the pass is still below the ice.',
    brief:
      'Free the surveyor. Prepare the brazier, rope crossing and refuge in order; after each, lead the surveyor forward before the route freezes. Two travelers can scout and escort.',
    prize: 'rimeSpear',
    gold: 46,
    stations: [
      ['guide', 'Edda, Trapped Surveyor', 'trainer'],
      ['beacon', 'Rescue Brazier', 'forge'],
      ['rope', 'Rope Crossing', 'chest'],
      ['camp', 'Refuge of the North Wind', 'shrine'],
    ],
  },
];
export const EXPEDITIONS = Object.freeze(
  contracts.map(({ stations, ...d }) =>
    Object.freeze({
      ...d,
      art: './assets/illustrations/' + d.id + '.webp',
      stations: stations.map(([key, name, species], i) => ({
        id: d.id + '.' + key,
        key,
        name,
        species,
        x: d.x + offsets[i][0],
        y: d.y + offsets[i][1],
        kind: 'expedition',
        dungeon: d.id,
        alive: true,
      })),
      giver: {
        id: d.id + '.patron',
        kind: 'questgiver',
        name: d.patron,
        species: 'trainer',
        x: d.px,
        y: d.py,
        dungeon: d.id,
        alive: true,
      },
    }),
  ),
);
export const ADVENTURE_GEAR = {
  thornBow: ['Barrow thornbow', 'weapon', 66, { skill: 'Archery', damage: 12, range: 7 }],
  cinderMail: ['Cinderweave hauberk', 'armor', 90, { defense: 7 }],
  tidalPearl: ['Abbey tide pearl', 'supply', 32],
  glassSabre: ['Sunspire glass sabre', 'weapon', 76, { skill: 'Swordsmanship', damage: 13 }],
  rimeSpear: ['Northwind hunting spear', 'weapon', 72, { skill: 'Fencing', damage: 12 }],
};
export const expeditionById = new Map(EXPEDITIONS.map((d) => [d.id, d]));
