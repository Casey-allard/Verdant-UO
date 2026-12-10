import { SKILLS, TEMPLATES } from './catalog.js';

export function customizationError(value) {
  const stats = value?.stats,
    skills = value?.skills;
  if (!stats || !skills || typeof stats !== 'object' || typeof skills !== 'object')
    return 'Choose three skills and set your attributes.';
  const attributes = ['str', 'dex', 'int'].map((key) => stats[key]);
  if (
    Object.keys(stats).length !== 3 ||
    attributes.some((n) => !Number.isInteger(n) || n < 10 || n > 45)
  )
    return 'Set each attribute between 10 and 45.';
  if (attributes.reduce((sum, n) => sum + n, 0) !== 65) return 'Distribute exactly 65 attribute points.';
  const choices = Object.entries(skills);
  if (choices.length !== 3 || choices.some(([skill]) => !SKILLS.includes(skill)))
    return 'Choose three different skills.';
  if (choices.some(([, n]) => !Number.isInteger(n) || n < 1 || n > 50))
    return 'Set each starting skill between 1 and 50.';
  if (choices.reduce((sum, [, n]) => sum + n, 0) !== 100) return 'Distribute exactly 100 skill points.';
  return '';
}

const toolsBySkill = {
  Swordsmanship: { sword: 1 },
  Parrying: { buckler: 1 },
  Fencing: { dagger: 1 },
  'Mace Fighting': { staff: 1 },
  Archery: { bow: 1, arrow: 25 },
  Mining: { pickaxe: 1 },
  Fishing: { pole: 1 },
  Lumberjacking: { hatchet: 1 },
  Bowcraft: { hatchet: 1, log: 2 },
  Carpentry: { hatchet: 1, log: 2 },
  Blacksmithy: { pickaxe: 1, ore: 4 },
  Tailoring: { shears: 1, cloth: 1 },
  Healing: { bandage: 6 },
  Veterinary: { bandage: 6 },
  Magery: { staff: 1, robe: 1, pearl: 8, garlic: 8, ginseng: 8, spiderSilk: 8, nightshade: 6 },
};

export function customProfession(base, custom) {
  if (!custom) return base;
  const pack = { ...base.pack };
  for (const skill of Object.keys(custom.skills)) {
    for (const [id, n] of Object.entries(toolsBySkill[skill] || {}))
      pack[id] = Math.max(pack[id] || 0, n);
  }
  const topWeapon = Object.entries(custom.skills)
    .sort((a, b) => b[1] - a[1])
    .map(
      ([s]) =>
        ({
          Archery: 'bow',
          Swordsmanship: 'sword',
          Fencing: 'dagger',
          'Mace Fighting': 'staff',
          Magery: 'staff',
        })[s],
    )
    .find(Boolean);
  const weapon = topWeapon || base.weapon;
  return {
    ...base,
    stats: { ...custom.stats },
    skills: { ...custom.skills },
    pack,
    weapon,
    offhand: weapon === 'bow' ? null : base.offhand,
  };
}

export function defaultCustomization(template) {
  const preset = TEMPLATES.find((t) => t.id === template) || TEMPLATES[0];
  return { stats: { ...preset.stats }, skills: { ...preset.skills } };
}
