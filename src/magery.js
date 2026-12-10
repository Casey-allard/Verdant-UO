// Circles, words, mana and reagents follow the archived UO Stratics spell table.
// https://uo.stratics.com/content/basics/spells_archive.shtml
import { canWalk, getRegion, spawn, WORLD_SIZE } from './map.js';

import { legacyTownLanding } from './town-migration.js';

const cost = [0, 4, 6, 9, 11, 14, 20, 40, 50];
function spell(id, name, circle, words, reagents, target, description, range) {
  return {
    id,
    name,
    circle,
    words,
    mana: cost[circle],
    reagents: Object.fromEntries(reagents.split(' ').map((id) => [id, 1])),
    target,
    description,
    range,
  };
}
export const SPELLS = [
  spell('heal', 'Heal', 1, 'In Mani', 'garlic ginseng spiderSilk', 'self', 'Mend a minor wound.'),
  spell(
    'reactiveArmor',
    'Reactive Armor',
    1,
    'Flam Sanct',
    'garlic spiderSilk sulfur',
    'self',
    'Absorb up to 3 damage from each creature’s melee strikes for 35 seconds.',
  ),
  spell('cure', 'Cure', 2, 'An Nox', 'garlic ginseng', 'self', 'Clear poison from your body.'),
  spell('harm', 'Harm', 2, 'An Mani', 'nightshade spiderSilk', 'enemy', 'Wound a nearby creature.', 5),
  spell(
    'strength',
    'Strength',
    2,
    'Uus Mani',
    'mandrake nightshade',
    'self',
    'Gain eight effective Strength for melee damage for 45 seconds.',
  ),
  spell(
    'fireball',
    'Fireball',
    3,
    'Vas Flam',
    'pearl',
    'enemy',
    'Throw a ball of flame at a distant creature.',
    7,
  ),
  spell(
    'poison',
    'Poison',
    3,
    'In Nox',
    'nightshade',
    'enemy',
    'Inflict five pulses of poison over fifteen seconds.',
    6,
  ),
  spell(
    'greaterHeal',
    'Greater Heal',
    4,
    'In Vas Mani',
    'garlic ginseng mandrake spiderSilk',
    'self',
    'Restore a substantial amount of health.',
  ),
  spell(
    'recall',
    'Recall',
    4,
    'Kal Ort Por',
    'pearl bloodMoss mandrake',
    'rune',
    'Travel to the selected marked rune.',
  ),
  spell(
    'paralyze',
    'Paralyze',
    5,
    'An Ex Por',
    'garlic mandrake spiderSilk',
    'enemy',
    'Hold a creature still for ten seconds. Damage releases it.',
    6,
  ),
  spell(
    'explosion',
    'Explosion',
    6,
    'Vas Ort Flam',
    'bloodMoss mandrake',
    'enemy',
    'Set off a powerful blast on the target after two and a half seconds.',
    7,
  ),
  spell(
    'mark',
    'Mark',
    6,
    'Kal Por Ylem',
    'pearl bloodMoss mandrake',
    'rune',
    'Inscribe your present location on a rune in your pack.',
  ),
  spell(
    'chainLightning',
    'Chain Lightning',
    7,
    'Vas Ort Grav',
    'pearl bloodMoss mandrake sulfur',
    'enemy',
    'Arc through the target and up to three nearby creatures, losing power on each jump.',
    8,
  ),
  spell(
    'gateTravel',
    'Gate Travel',
    7,
    'Vas Rel Por',
    'pearl mandrake sulfur',
    'rune',
    'Open a two-way gate to your selected rune for thirty seconds.',
  ),
  spell(
    'earthquake',
    'Earthquake',
    8,
    'In Vas Por',
    'bloodMoss ginseng mandrake sulfur',
    'area',
    'Halve the current health of creatures within six paces, leaving them alive.',
  ),
];

const distance = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const position = (p) => p && canWalk(p.x, p.y);
const tile = (p) => ({ x: p.x, y: p.y });
const runeId = (p) => 'rune-' + p.x + '-' + p.y;
// Coordinate-bearing items can use the existing inventory, corpse, bank and player-trade rules.
// Resolve only rune IDs that are actually carried, traded or restored. The coordinate
// spelling stays compatible with the original harbor saves. No tile catalogue is allocated.
export function markedRune(id) {
  if (typeof id !== 'string' || !/^rune-(0|[1-9]\d{0,3})-(0|[1-9]\d{0,3})$/.test(id)) return null;
  const [, rawX, rawY] = id.split('-');
  const x = Number(rawX), y = Number(rawY);
  if (x <= 0 || y <= 0 || x >= WORLD_SIZE - 1 || y >= WORLD_SIZE - 1) return null;
  const landing = canWalk(x, y) ? { x, y } : legacyTownLanding(x, y);
  if (!landing) return null;
  return { id, name: getRegion(landing.x, landing.y) + ' rune (' + landing.x + ', ' + landing.y + ')',
    type: 'rune', price: 35, ...landing };
}

export function withMarkedRunes(entries) {
  const base = Object.assign(Object.create(null), entries);
  return new Proxy(base, {
    get(target, id) { return Object.hasOwn(target,id) ? target[id] : markedRune(id) || undefined; },
    getOwnPropertyDescriptor(target, id) {
      const field = Reflect.getOwnPropertyDescriptor(target, id);
      if (field) return field;
      const rune = markedRune(id);
      if (rune) return {configurable:true, enumerable:false, writable:false, value:rune};
    },
    has(target,id) { return Object.hasOwn(target,id) || Boolean(markedRune(id)); }
  });
}
export const MARKED_RUNES = withMarkedRunes({});
const harbor = { id: 'recallRune', name: 'Harbor recall rune', ...spawn };
export function carriedRunes(c) {
  if (!c) return [];
  return Object.keys(c.inventory)
    .filter((id) => c.inventory[id] > 0 && (id === harbor.id || MARKED_RUNES[id]))
    .map((id) => (id === harbor.id ? harbor : MARKED_RUNES[id]));
}
export function selectedRune(c, runes = carriedRunes(c)) {
  return runes.find((r) => r.id === c.selectedRune) || runes[0] || null;
}
export function readGate(value, now = Date.now()) {
  if (
    !value ||
    typeof value.id !== 'string' ||
    !/^[a-zA-Z0-9-]{1,80}$/.test(value.id) ||
    !Number.isSafeInteger(value.until) ||
    value.until <= now ||
    value.until > now + 35000 ||
    !position(value.from) ||
    !position(value.to) ||
    !distance(value.from, value.to)
  )
    return null;
  return { id: value.id, from: tile(value.from), to: tile(value.to), until: value.until };
}
export function gateEnds(gate, now, owner) {
  if (!readGate(gate, now)) return [];
  return ['from', 'to'].map((side) => {
    const point = side === 'from' ? gate.to : gate.from;
    return {
      id: 'gate-' + owner + ':' + gate.id + '-' + side,
      kind: 'moongate',
      name: 'Moongate to ' + getRegion(point.x, point.y),
      ...gate[side],
      destination: tile(point),
      until: gate.until,
      alive: true,
    };
  });
}
export function travel(c, point) {
  if (c.pet && (c.pet.aboard || (c.pet.command === 'follow' && distance(c, c.pet) <= 2))) {
    delete c.pet.aboard;
    Object.assign(c.pet, tile(point));
  }
  c.sailing = false;
  Object.assign(c, tile(point));
}
export function poison(victim, time) {
  victim.effects ??= {};
  Object.assign(victim.effects, { poisonUntil: time + 15000, poisonNext: time + 3000 });
}
export function poisonDamage(victim, time) {
  const fx = victim.effects;
  if (!fx?.poisonNext || time < fx.poisonNext) return 0;
  const pulses = Math.max(0, 1 + Math.floor((Math.min(time, fx.poisonUntil) - fx.poisonNext) / 3000));
  fx.poisonNext += pulses * 3000;
  if (fx.poisonNext > fx.poisonUntil) {
    delete fx.poisonNext;
    delete fx.poisonUntil;
  }
  return pulses * 2;
}

export function spellProblem(spell, c, e, enemies, time, landWalkable) {
  const rune = selectedRune(c);
  switch (spell.id) {
    case 'cure':
      return c.effects?.poisonNext ? '' : 'You are free of poison.';
    case 'heal':
    case 'greaterHeal':
      if (c.effects?.poisonNext) return 'Cure the poison before healing.';
      return c.hp < c.maxHp ? '' : 'You are already in good health.';
    case 'recall':
    case 'gateTravel':
      if (!rune) return 'Carry a marked rune to choose a travel destination.';
      if (!landWalkable(rune.x, rune.y)) return 'The rune’s destination is obstructed.';
      if (spell.id === 'gateTravel' && (c.sailing || !landWalkable(c.x, c.y) || !distance(c, rune)))
        return 'Open the gate on land away from the destination.';
      return '';
    case 'mark':
      if (c.sailing || !landWalkable(c.x, c.y)) return 'Mark a rune while standing on clear land.';
      if (c.inventory.blankRune) return '';
      if (!rune) return 'Purchase a blank rune from a provisioner first.';
      return distance(c, rune) ? '' : 'This rune already leads here.';
    case 'earthquake':
      return enemies.some((m) => m.kind === 'enemy' && m.alive && m.hp > 1 && distance(c, m) <= 6)
        ? ''
        : 'There are no vulnerable creatures within six paces.';
    case 'explosion':
      return e.effects?.blastAt > time ? 'A blast is already forming around that creature.' : '';
    default:
      return '';
  }
}
export function applySpell(spell, { c, e, enemies, time, rng, wound, message, transfer, newId }) {
  const fx = (c.effects ??= {});
  const power = c.skills.Magery || 0;
  const rune = selectedRune(c);
  function damage(victim, amount) {
    message(spell.name + ' hits ' + victim.name + ' for ' + amount + '.', 'combat');
    wound(victim, amount);
  }
  switch (spell.id) {
    case 'harm':
    case 'fireball':
      damage(e, (spell.id === 'harm' ? 7 : 12) + Math.floor(power / 14 + rng() * 4));
      break;
    case 'heal':
    case 'greaterHeal': {
      const n = Math.min(
        c.maxHp - c.hp,
        spell.id === 'heal' ? 7 + Math.floor(power / 12) : 20 + Math.floor(power / 7),
      );
      c.hp += n;
      message('You restore ' + n + ' health.', 'spell');
      break;
    }
    case 'reactiveArmor':
      fx.armorUntil = time + 35000;
      message('A ward settles around your armor.', 'spell');
      break;
    case 'strength':
      fx.strengthUntil = time + 45000;
      message('Your arms fill with strength.', 'spell');
      break;
    case 'poison':
      poison(e, time);
      message(e.name + ' turns sickly green.', 'spell');
      break;
    case 'cure':
      delete fx.poisonUntil;
      delete fx.poisonNext;
      message('The poison leaves your body.', 'spell');
      break;
    case 'paralyze':
      (e.effects ??= {}).frozenUntil = time + 10000;
      message(e.name + ' freezes in place.', 'spell');
      break;
    case 'explosion':
      Object.assign((e.effects ??= {}), {
        blastAt: time + 2500,
        blastDamage: 18 + Math.floor(power / 9),
      });
      message('Sparks gather around ' + e.name + '.', 'spell');
      break;
    case 'chainLightning': {
      const used = new Set();
      let victim = e,
        amount = 18 + Math.floor(power / 10);
      while (victim && used.size < 4) {
        used.add(victim.id);
        damage(victim, amount);
        const origin = victim;
        victim = enemies
          .filter((m) => m.kind === 'enemy' && m.alive && !used.has(m.id) && distance(origin, m) <= 4)
          .sort((a, b) => distance(origin, a) - distance(origin, b))[0];
        amount = Math.max(3, amount - 4);
      }
      break;
    }
    case 'earthquake':
      for (const m of enemies.filter(
        (m) => m.kind === 'enemy' && m.alive && m.hp > 1 && distance(c, m) <= 6,
      ))
        damage(m, Math.floor(m.hp / 2));
      break;
    case 'mark': {
      const marked = runeId(c),
        source = c.inventory.blankRune ? 'blankRune' : rune.id;
      transfer(c.inventory, { [source]: 1 }, -1);
      transfer(c.inventory, { [marked]: 1 });
      c.selectedRune = marked;
      message('You mark a rune for ' + getRegion(c.x, c.y) + ' (' + c.x + ', ' + c.y + ').', 'spell');
      break;
    }
    case 'recall':
      travel(c, rune);
      message(
        'The rune carries you to ' + getRegion(c.x, c.y) + ' (' + c.x + ', ' + c.y + ').',
        'spell',
      );
      break;
    case 'gateTravel':
      c.gate = { id: newId(), from: tile(c), to: tile(rune), until: time + 30000 };
      message('A blue gate opens. Travelers may cross from either side for thirty seconds.', 'spell');
      break;
  }
}
