// Fixed lairs are continental map landmarks. Field hunts own the single shared actor at each lair.
export const FIELD_BOSSES = Object.freeze([
  {
    id: 'cairnmaw',
    name: 'Cairnmaw the Toll-Taker',
    species: 'troll',
    x: 276,
    y: 197,
    hp: 110,
    region: 'Crown Highlands',
    description:
      'A toll giant guards a broken highland bridge. Caravan guards have driven brass pegs into the parapet to mark his reach.',
  },
  {
    id: 'ash-regent',
    name: 'The Ash Regent',
    species: 'golem',
    x: 822,
    y: 298,
    hp: 150,
    region: 'Cinderfell',
    description:
      'When the old charcoal furnaces split, a figure wearing an iron crown walked out. Its footsteps still glow below the slag ridge.',
  },
  {
    id: 'winter-dam',
    name: 'White-Ear, the Winter Dam',
    species: 'iceWolf',
    x: 893,
    y: 216,
    hp: 100,
    region: 'The White March',
    description:
      'The old she-wolf commands the pass from a den of blue ice. Rime gathers over travelers who cross her trail alone.',
  },
  {
    id: 'glass-jackal',
    name: 'Sable of the Glass Jackals',
    species: 'bandit',
    x: 721,
    y: 790,
    hp: 120,
    region: 'The Amber Wastes',
    description:
      'A band of lens thieves has occupied an abandoned caravanserai. Sable prowls its ruined gate with a sabre of green obsidian.',
  },
]);
