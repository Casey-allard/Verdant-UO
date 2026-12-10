import * as world from './map.js';
import { ITEMS, STOCK } from './catalog.js';
import { canTurnIn, canTransfer } from './kernel.js';

const profiles = {
  greyhaven: { exports: ['fish', 'cloth'], imports: ['ingot', 'log'], work: 'arrow', qty: 8 },
  alderwick: { exports: ['log', 'bow', 'arrow'], imports: ['ingot', 'fish'], work: 'buckler', qty: 1 },
  stonecross: { exports: ['ore', 'ingot'], imports: ['cloth', 'log'], work: 'ingot', qty: 2 },
  highmere: { exports: ['wool', 'cloth'], imports: ['ore', 'fish'], work: 'bandage', qty: 6 },
  frostwatch: {
    exports: ['hide', 'leather'],
    imports: ['ingot', 'log', 'bread'],
    work: 'leather',
    qty: 1,
  },
  reedbank: {
    exports: ['fish', 'garlic', 'ginseng'],
    imports: ['bow', 'cloth'],
    work: 'bandage',
    qty: 6,
  },
  brightwater: { exports: ['cloth', 'pearl'], imports: ['hide', 'ingot'], work: 'staff', qty: 1 },
  ironholt: { exports: ['ore', 'ingot', 'mail'], imports: ['log', 'cloth'], work: 'sword', qty: 1 },
  sunspire: {
    exports: ['sulfur', 'mandrake', 'gem'],
    imports: ['fish', 'leather'],
    work: 'staff',
    qty: 1,
  },
  thornwall: { exports: ['log', 'hide', 'bow'], imports: ['ingot', 'cloth'], work: 'arrow', qty: 8 },
  saltreach: { exports: ['fish', 'spiderSilk'], imports: ['sword', 'log'], work: 'buckler', qty: 1 },
  starfall: { exports: ['pearl', 'gem', 'fish'], imports: ['cloth', 'sword'], work: 'bandage', qty: 6 },
};
const size = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
export const towns = () =>
  world.SETTLEMENTS || [{ id: 'greyhaven', name: 'Greyhaven Harbor', x: 31, y: 31 }];
export function nearestTown(p) {
  return towns().reduce((best, t) => (size(p, t) < size(p, best) ? t : best));
}
const townById = (id) => towns().find((t) => t.id === id);
const vendors = new Map();
function merchant(id) {
  if (!vendors.has(id))
    vendors.set(
      id,
      world.mapEntities.find((e) => e.id === (id === 'greyhaven' ? 'mercer' : id + '-vendor')),
    );
  return vendors.get(id);
}
const markets = new Map();
export function marketAt(vendor) {
  if (!vendor) return null;
  const town = townById(vendor.settlement) || nearestTown(vendor),
    profile = profiles[town.id] || profiles.greyhaven;
  if (markets.has(town.id)) return markets.get(town.id);
  const stock =
    town.id === 'greyhaven'
      ? [...STOCK]
      : [
          ...new Set([
            ...STOCK.filter((id) => !['mail', 'sword', 'bow', 'recallRune', 'houseDeed'].includes(id)),
            ...profile.exports,
            'spade',
            'bandage',
          ]),
        ];
  const buy = {},
    sell = {};
  for (const [id, item] of Object.entries(ITEMS)) {
    const price = item.price;
    const supply = profile.exports.includes(id),
      demand = profile.imports.includes(id);
    buy[id] =
      town.id === 'greyhaven'
        ? price
        : Math.max(1, Math.round(price * (supply ? 0.65 : demand ? 1.5 : 1.1)));
    sell[id] =
      town.id === 'greyhaven'
        ? Math.max(1, Math.floor(price * 0.5))
        : Math.max(1, Math.floor(price * (supply ? 0.33 : demand ? 1.12 : 0.55)));
  }
  const market = {
    townId: town.id,
    name: town.name,
    stock,
    buy,
    sell,
    exports: profile.exports,
    imports: profile.imports,
  };
  markets.set(town.id, market);
  return market;
}
function neighbours(id) {
  const links = (world.ROAD_LINKS || [])
    .flatMap((r) => (r.from === id ? [r.to] : r.to === id ? [r.from] : []))
    .filter(townById);
  if (id === 'starfall') links.push('saltreach', 'greyhaven');
  if (['saltreach', 'greyhaven'].includes(id) && townById('starfall')) links.push('starfall');
  return [...new Set(links)];
}
export function passages(vendor) {
  if (!vendor || vendor.wild) return { from: null, options: [] };
  const from = townById(vendor.settlement) || nearestTown(vendor);
  return {
    from: from.id,
    options: neighbours(from.id).map((id) => {
      const to = townById(id),
        ferry = [from.id, to.id].includes('starfall'),
        d = size(from, to);
      return {
        id,
        name: to.name,
        x: to.x,
        y: to.y,
        mode: ferry ? 'ferry' : 'coach',
        fare: Math.min(19, 3 + Math.ceil(d / 77)),
        durationMs: Math.min(28000, 4500 + Math.round(d * 32)),
      };
    }),
  };
}
export function arrivalAt(id) {
  const town = townById(id);
  if (!town) return null;
  const vendor = merchant(id) || town;
  for (let radius = 1; radius <= 6; radius++)
    for (let dy = -radius; dy <= radius; dy++)
      for (let dx = -radius; dx <= radius; dx++) {
        const x = vendor.x + dx,
          y = vendor.y + dy;
        if (Math.max(Math.abs(dx), Math.abs(dy)) === radius && world.canWalk(x, y)) return { x, y };
      }
  return world.canWalk(town.x, town.y) ? { x: town.x, y: town.y } : null;
}

const catalog = new Map();
function definitions(id) {
  if (catalog.has(id)) return catalog.get(id);
  const town = townById(id),
    p = profiles[id] || profiles.greyhaven;
  const local = world.mapEntities
    .filter((e) => e.kind === 'enemy')
    .sort((a, b) => size(town, a) - size(town, b))[0];
  const jobs = [];
  function make(key, name, kind, destination, obj, reward, level = 0, target = null) {
    const dest = townById(destination);
    jobs.push({
      key: id + '.' + key,
      requiresCraft: key === 'work',
      name,
      kind,
      issuer: id,
      issuerName: town.name,
      destination,
      destinationName: dest.name,
      objective: obj,
      required: obj.qty,
      reward,
      level,
      target,
      description:
        kind === 'bounty'
          ? 'Hunt ' +
            obj.qty +
            ' ' +
            obj.species +
            ' near ' +
            target.name +
            ', then return to ' +
            town.name +
            '.'
          : (key === 'work' ? 'Craft ' : 'Bring ') +
            obj.qty +
            ' × ' +
            ITEMS[obj.item].name +
            (key === 'work' ? ' after accepting, then deliver to ' : ' to the merchant at ') +
            dest.name +
            '.',
    });
  }
  make(
    'work',
    'Workshop order',
    'delivery',
    id,
    { item: p.work, qty: p.qty },
    15 + ITEMS[p.work].price * p.qty,
  );
  if (local)
    make('hunt', 'Watch captain’s bounty', 'bounty', id, { species: local.species, qty: 1 }, 28, 0, {
      x: local.x,
      y: local.y,
      name: local.name,
    });
  for (const to of neighbours(id)) {
    const goods = p.exports.find((item) => profiles[to]?.imports.includes(item)) || p.exports[0];
    make(
      'freight-' + to,
      'Freight to ' + townById(to).name,
      'delivery',
      to,
      { item: goods, qty: 3 },
      Math.ceil(size(town, townById(to)) / 9) + ITEMS[goods].price * 4 + 10,
    );
  }
  const distant = towns()
    .filter((t) => t.id !== id)
    .sort((a, b) => size(town, b) - size(town, a))[0];
  if (distant)
    make(
      'charter',
      'Guild charter to ' + distant.name,
      'delivery',
      distant.id,
      { item: p.work, qty: p.qty * 2 },
      100 + ITEMS[p.work].price * p.qty * 3,
      3,
    );
  catalog.set(id, jobs);
  return jobs;
}
function emptyBook() {
  return { active: [], tallies: {}, reputation: {}, completed: 0, earned: 0, recent: [] };
}
function getDefinition(key) {
  if (typeof key !== 'string' || key.length > 96) return null;
  const town = key.split('.')[0];
  return townById(town) ? definitions(town).find((j) => j.key === key) : null;
}
const token = (d, book) => d.key + ':' + (book.tallies[d.key] || 0);
function listed(d, b, c, held) {
  return {
    ...d,
    id: held?.id || token(d, b),
    progress:
      d.kind === 'bounty'
        ? held?.kills || 0
        : Math.min(
            d.required,
            c.inventory[d.objective.item] || 0,
            d.requiresCraft ? held?.produced || 0 : Infinity,
          ),
  };
}
export function contractBoard(c, vendor) {
  if (vendor?.wild || vendor?.road) vendor = null;
  const b = c.contracts || emptyBook(),
    market = marketAt(vendor),
    offers = market ? definitions(market.townId) : [];
  return {
    market,
    completed: b.completed,
    earned: b.earned,
    reputation: b.reputation,
    recent: b.recent,
    available: offers
      .filter((d) => !b.active.some((a) => a.key === d.key) && d.level <= (b.reputation[d.issuer] || 0))
      .map((d) => listed(d, b, c)),
    active: b.active.flatMap((a) => {
      const d = getDefinition(a.key);
      return d ? [listed(d, b, c, a)] : [];
    }),
  };
}
export function contractAction(type, c, vendor, id) {
  if (vendor?.wild || vendor?.road) vendor = null;
  if (typeof id !== 'string' || id.length > 112)
    return { ok: false, message: 'Select a posted commission.' };
  const b = (c.contracts ??= emptyBook()),
    d = getDefinition(id.split(':')[0]);
  if (!d || id !== token(d, b))
    return { ok: false, message: 'That contract has expired or was already paid.' };
  const town = vendor ? marketAt(vendor).townId : null;
  const index = b.active.findIndex((a) => a.id === id);
  if (type === 'acceptContract') {
    if (
      index >= 0 ||
      b.active.length >= 4 ||
      town !== d.issuer ||
      d.level > (b.reputation[d.issuer] || 0)
    )
      return { ok: false, message: 'Visit the posting merchant with an open contract slot.' };
    b.active.push({ id, key: d.key, kills: 0, produced: 0 });
    return { ok: true, message: 'Accepted: ' + d.name + '. ' + d.description };
  }
  const enough =
    d.kind === 'bounty'
      ? index >= 0 && b.active[index].kills >= d.required
      : canTransfer(c.inventory[d.objective.item] || 0, d.required) &&
        (!d.requiresCraft || (index >= 0 && b.active[index].produced >= d.required));
  if (!canTurnIn(town === d.destination, enough, index >= 0))
    return {
      ok: false,
      message: 'Bring the completed order to ' + d.destinationName + ' for payment.',
    };
  if (d.kind === 'delivery') {
    c.inventory[d.objective.item] -= d.required;
    if (c.inventory[d.objective.item] === 0) delete c.inventory[d.objective.item];
  }
  b.active.splice(index, 1);
  b.tallies[d.key] = (b.tallies[d.key] || 0) + 1;
  b.reputation[d.issuer] = (b.reputation[d.issuer] || 0) + 1;
  b.completed++;
  b.earned += d.reward;
  c.gold += d.reward;
  b.recent.unshift({ id, name: d.name, reward: d.reward });
  b.recent = b.recent.slice(0, 8);
  return {
    ok: true,
    message: d.name + ' complete. Earned ' + d.reward + ' gold and standing in ' + d.issuerName + '.',
  };
}
export function recordProduction(c, output) {
  for (const active of c.contracts?.active || []) {
    const d = getDefinition(active.key);
    if (d?.requiresCraft)
      active.produced = Math.min(d.required, (active.produced || 0) + (output[d.objective.item] || 0));
  }
}
export function recordBounty(c, e) {
  for (const active of c.contracts?.active || []) {
    const d = getDefinition(active.key);
    if (d?.kind === 'bounty' && e.species === d.objective.species && size(e, d.target) <= 20)
      active.kills = Math.min(d.required, active.kills + 1);
  }
}
export function validContracts(b) {
  const num = (n) => Number.isSafeInteger(n) && n >= 0;
  const dict = (v) => v && Object.getPrototypeOf(v) === Object.prototype;
  const fields = (v, keys) => dict(v) && Object.keys(v).every((k) => keys.includes(k));
  if (
    !fields(b, ['active', 'tallies', 'reputation', 'completed', 'earned', 'recent']) ||
    !Array.isArray(b.active) ||
    b.active.length > 4 ||
    !dict(b.tallies) ||
    !dict(b.reputation) ||
    !Array.isArray(b.recent) ||
    b.recent.length > 8 ||
    !num(b.completed) ||
    !num(b.earned)
  )
    return false;
  let count = 0,
    gold = 0;
  const standing = {};
  for (const [key, times] of Object.entries(b.tallies)) {
    const d = getDefinition(key);
    if (!d || !num(times) || times > 10000000) return false;
    count += times;
    gold += d.reward * times;
    standing[d.issuer] = (standing[d.issuer] || 0) + times;
  }
  if (
    count !== b.completed ||
    gold !== b.earned ||
    Object.keys(standing).length !== Object.keys(b.reputation).length ||
    !Object.entries(b.reputation).every(([k, v]) => standing[k] === v)
  )
    return false;
  return (
    b.active.every((a) => {
      if (!fields(a, ['id', 'key', 'kills', 'produced'])) return false;
      const d = getDefinition(a.key);
      return (
        d &&
        a.id === token(d, b) &&
        num(a.kills) &&
        a.kills <= d.required &&
        num(a.produced ?? 0) &&
        (a.produced ?? 0) <= d.required
      );
    }) &&
    new Set(b.active.map((a) => a.key)).size === b.active.length &&
    b.recent.every(
      (r) =>
        fields(r, ['id', 'name', 'reward']) &&
        typeof r.id === 'string' &&
        r.id.length < 112 &&
        typeof r.name === 'string' &&
        r.name.length <= 100 &&
        num(r.reward),
    )
  );
}
export function validPassage(t) {
  if (
    !t ||
    !townById(t.from) ||
    !townById(t.to) ||
    !Number.isSafeInteger(t.start) ||
    !Number.isSafeInteger(t.until) ||
    t.until <= t.start
  )
    return false;
  const route = passages(merchant(t.from)).options.find((r) => r.id === t.to);
  return (
    !!route && t.mode === route.mode && t.fare === route.fare && t.until - t.start === route.durationMs
  );
}
