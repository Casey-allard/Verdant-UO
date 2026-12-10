import { SETTLEMENTS, ROAD_LINKS, PORTS, SEA_LINKS } from './map.js';
import { passages } from './commerce.js';

const timetable = new Map(SETTLEMENTS.map((town) => [town.id, passages(town).options]));
const portsByTown = new Map(PORTS.map((port) => [port.settlement, port]));
function lineBetween(links, from, to) {
  const link = links.find(
    (r) => (r.from === from && r.to === to) || (r.from === to && r.to === from),
  );
  return link ? (link.from === from ? link.points : link.points.toReversed()) : [];
}
function seaLine(from, to) {
  const start = portsByTown.get(from),
    end = portsByTown.get(to);
  if (!start || !end) return [];
  const queue = [{ port: start.id, points: [] }],
    visited = new Set([start.id]);
  for (const { port, points } of queue) {
    if (port === end.id) return points;
    for (const link of SEA_LINKS) {
      const next = link.from === port ? link.to : link.to === port ? link.from : null;
      if (!next || visited.has(next)) continue;
      visited.add(next);
      queue.push({ port: next, points: points.concat(lineBetween(SEA_LINKS, port, next)) });
    }
  }
  return [];
}

// Prefer the least expensive available ticket combination. Fewer transfers break ties.
export function itinerary(from, to) {
  if (!timetable.has(from) || !timetable.has(to) || from === to) return [];
  const frontier = [{ id: from, fare: 0, legs: [] }],
    visited = new Set();
  while (frontier.length) {
    frontier.sort((a, b) => a.fare - b.fare || a.legs.length - b.legs.length);
    const current = frontier.shift();
    if (current.id === to) return current.legs;
    if (visited.has(current.id)) continue;
    visited.add(current.id);
    for (const leg of timetable.get(current.id)) {
      if (visited.has(leg.id)) continue;
      frontier.push({
        id: leg.id,
        fare: leg.fare + current.fare,
        legs: [...current.legs, { ...leg, from: current.id }],
      });
    }
  }
  return [];
}

export function itineraryLine(legs) {
  return legs.flatMap((l) =>
    l.mode === 'ferry' ? seaLine(l.from, l.id) : lineBetween(ROAD_LINKS, l.from, l.id),
  );
}
