import { SETTLEMENTS, DUNGEONS, canWalk } from './map.js';
import { canAct, canTransfer } from './kernel.js';

const landmarks = [...SETTLEMENTS, ...DUNGEONS];
const known = new Set(landmarks.map((place) => place.id));
const towns = new Map(SETTLEMENTS.map((town) => [town.id, town]));
const caches = new Map();
const cardinals = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];
const distance = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const result = (ok, message) => ({ ok, message });
const fresh = () => ({ visited: [], recovered: [], chart: null });

export function validExploration(record) {
  if (record === undefined) return true;
  if (
    !record ||
    typeof record !== 'object' ||
    Array.isArray(record) ||
    Object.keys(record).some((k) => !['visited', 'recovered', 'chart'].includes(k))
  )
    return false;
  const list = (items, ids) =>
    Array.isArray(items) &&
    items.length <= ids.size &&
    new Set(items).size === items.length &&
    items.every((id) => ids.has(id));
  return (
    list(record.visited, known) &&
    list(record.recovered, towns) &&
    (record.chart === null ||
      (typeof record.chart === 'object' &&
        Object.keys(record.chart).length === 2 &&
        towns.has(record.chart.town) &&
        !record.recovered.includes(record.chart.town) &&
        typeof record.chart.surveyed === 'boolean'))
  );
}

export function observeLandmark(character) {
  if (!character || character.dead) return;
  const log = (character.exploration ||= fresh());
  for (const site of landmarks) {
    if (distance(character, site) <= 7 && !log.visited.includes(site.id)) log.visited.push(site.id);
  }
}

export function bearing(from, to) {
  const dx = to.x - from.x,
    dy = to.y - from.y;
  if (!dx && !dy) return 'here';
  const names = [
    'east',
    'southeast',
    'south',
    'southwest',
    'west',
    'northwest',
    'north',
    'northeast',
  ];
  return names[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
}

// Follow traversable land from each town. Only cells connected to its streets can hold that town's cache.
export function cacheLocation(town) {
  if (caches.has(town.id)) return caches.get(town.id);
  let start = town;
  if (!canWalk(start.x, start.y)) {
    for (let r = 1; r <= 6 && !canWalk(start.x, start.y); r++)
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++)
          if (canWalk(town.x + dx, town.y + dy)) start = { x: town.x + dx, y: town.y + dy };
  }
  const seed = [...town.id].reduce((n, c) => (Math.imul(31, n) + c.charCodeAt(0)) | 0, 17) >>> 0;
  const angle = ((seed % 360) * Math.PI) / 180;
  const desired = {
    x: town.x + Math.round(Math.cos(angle) * 31),
    y: town.y + Math.round(Math.sin(angle) * 31),
  };
  const queue = [{ x: start.x, y: start.y }],
    seen = new Set([start.x + ',' + start.y]);
  let best = start,
    bestScore = Infinity;
  for (let i = 0; i < queue.length && i < 4000; i++) {
    const cell = queue[i];
    if (distance(town, cell) >= 8) {
      const score = Math.hypot(cell.x - desired.x, cell.y - desired.y);
      if (score < bestScore) {
        bestScore = score;
        best = cell;
        if (score === 0) break;
      }
    }
    for (const [dx, dy] of cardinals) {
      const x = cell.x + dx,
        y = cell.y + dy,
        key = x + ',' + y;
      if (seen.has(key) || distance({ x, y }, town) > 38 || !canWalk(x, y)) continue;
      seen.add(key);
      queue.push({ x, y });
    }
  }
  const spot = { x: best.x, y: best.y };
  caches.set(town.id, spot);
  return spot;
}

export function explorationInfo(c) {
  const log = c.exploration || fresh();
  const town = towns.get(log.chart?.town);
  const place = town ? cacheLocation(town) : null;
  return {
    visited: log.visited,
    recovered: log.recovered,
    landmarks,
    chart: town
      ? {
          town,
          place,
          surveyed: log.chart.surveyed,
          clue: `The surveyor marked a site about ${Math.max(5, Math.round(distance(town, place) / 5) * 5)} paces ${bearing(town, place)} of ${town.name}.`,
        }
      : null,
  };
}

export function exploreAction(type, c, { train, hasMerchant }) {
  if (c.dead || c.sailing) return result(false, 'Go ashore in living form to work a survey.');
  const log = (c.exploration ||= fresh());
  const chart = explorationInfo(c).chart;
  if (type === 'obtainChart') {
    if (chart) return result(false, 'Finish the chart already in your survey case.');
    if (!hasMerchant) return result(false, 'Visit a provisioner to buy a local survey chart.');
    const town = SETTLEMENTS.reduce((a, b) => (distance(c, b) < distance(c, a) ? b : a));
    if (log.recovered.includes(town.id))
      return result(
        false,
        'You recovered this district’s cache. Another town sells a different chart.',
      );
    if (!canTransfer(c.gold, 9)) return result(false, 'A survey chart and spade cost 9 gold.');
    c.gold -= 9;
    c.inventory.spade ||= 1;
    log.chart = { town: town.id, surveyed: false };
    return result(
      true,
      `You obtain the ${town.name} chart and a surveyor’s spade. Read the clue in your travel journal.`,
    );
  }
  if (!chart)
    return result(
      false,
      'Buy a local chart from a provisioner before surveying for buried treasure.',
    );
  const range = distance(c, chart.place);
  if (type === 'survey') {
    if (range > 12)
      return result(
        true,
        `Your sighting places the cache ${bearing(c, chart.place)}. ${chart.clue}`,
      );
    if (!log.chart.surveyed) {
      log.chart.surveyed = true;
      train('Cartography', 'int');
    }
    return result(
      true,
      range <= 1
        ? 'Your bearings cross here. Dig with your spade.'
        : `The cache lies ${range} paces ${bearing(c, chart.place)}.`,
    );
  }
  if (type !== 'digTreasure') return result(false, 'Unknown survey action.');
  if (!c.inventory.spade && !c.inventory.pickaxe)
    return result(false, 'Bring a spade or pickaxe to dig.');
  if (!canAct(!c.dead, range <= 1, log.chart.surveyed))
    return result(false, 'Take a close survey, then dig within one pace of the cache.');
  const reward = 24 + Math.min(50, log.recovered.length * 4);
  c.gold += reward;
  c.inventory.gem = (c.inventory.gem || 0) + 1;
  log.recovered.push(chart.town.id);
  log.chart = null;
  train('Cartography', 'int');
  return result(
    true,
    `You lift a buried coffer containing ${reward} gold and a riverstone gem. The ${chart.town.name} chart is complete.`,
  );
}
