import * as map from './map.js';

const dirs = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
];
const span = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const octile = (a, b) => {
  const dx = Math.abs(a.x - b.x),
    dy = Math.abs(a.y - b.y);
  return Math.max(dx, dy) * 10 + Math.min(dx, dy) * 4;
};
const key = (x, y) => y * map.WORLD_SIZE + x;

class Queue {
  heap = [];
  add(node) {
    let i = this.heap.length;
    this.heap.push(node);
    while (i) {
      const p = (i - 1) >> 1;
      if (this.heap[p].score <= node.score) break;
      this.heap[i] = this.heap[p];
      i = p;
    }
    this.heap[i] = node;
  }
  pop() {
    const top = this.heap[0],
      last = this.heap.pop();
    if (this.heap.length) {
      let i = 0;
      while (i * 2 + 1 < this.heap.length) {
        let q = i * 2 + 1;
        if (q + 1 < this.heap.length && this.heap[q + 1].score < this.heap[q].score) q++;
        if (this.heap[q].score >= last.score) break;
        this.heap[i] = this.heap[q];
        i = q;
      }
      this.heap[i] = last;
    }
    return top;
  }
}
export function canStep(x, y, dx, dy, walkable = map.canWalk) {
  return walkable(x + dx, y + dy) && (!(dx && dy) || (walkable(x + dx, y) && walkable(x, y + dy)));
}
function direct(start, goal, reach, walkable) {
  const steps = [];
  let x = start.x,
    y = start.y;
  const n = span(start, goal);
  for (let i = 1; i <= n && span({ x, y }, goal) > reach; i++) {
    const nx = Math.round(start.x + ((goal.x - start.x) * i) / n),
      ny = Math.round(start.y + ((goal.y - start.y) * i) / n);
    if (!canStep(x, y, nx - x, ny - y, walkable)) return null;
    steps.push({ x: nx, y: ny });
    x = nx;
    y = ny;
  }
  return steps;
}
function segment(start, goal, reach, walkable, budget, limit) {
  if (span(start, goal) <= reach) return [];
  const line = direct(start, goal, reach, walkable);
  if (line) return line;
  const open = new Queue(),
    best = new Map();
  const origin = { x: start.x, y: start.y, g: 0, score: 0, parent: null };
  open.add(origin);
  best.set(key(start.x, start.y), 0);
  let count = 0;
  while (open.heap.length && budget.remaining > 0 && count < limit) {
    const n = open.pop();
    if (best.get(key(n.x, n.y)) !== n.g) continue;
    count++;
    budget.remaining--;
    if (span(n, goal) <= reach) {
      const out = [];
      for (let at = n; at.parent; at = at.parent) out.push({ x: at.x, y: at.y });
      return out.reverse();
    }
    for (const [dx, dy] of dirs) {
      const x = n.x + dx,
        y = n.y + dy,
        k = key(x, y),
        g = n.g + (dx && dy ? 14 : 10);
      if ((best.get(k) ?? Infinity) <= g || !canStep(n.x, n.y, dx, dy, walkable)) continue;
      best.set(k, g);
      const h = octile({ x, y }, goal);
      // A small goal bias breaks ties in open terrain and bounds the frontier in wilderness.
      open.add({ x, y, g, parent: n, score: g + h * 1.08 });
    }
  }
  return null;
}
const networks = new Map();
function roads(mode) {
  if (networks.has(mode)) return networks.get(mode);
  const points = new Map();
  function vertex(x, y) {
    const k = key(x, y);
    if (!points.has(k)) points.set(k, { x, y, edges: [] });
    return points.get(k);
  }
  for (const road of (mode === 'sea' ? map.SEA_LINKS : map.ROAD_LINKS) || []) {
    let previous = null;
    for (let i = 1; i < road.points.length; i++) {
      const [ax, ay] = road.points[i - 1],
        [bx, by] = road.points[i];
      const parts = Math.max(1, Math.ceil(Math.max(Math.abs(ax - bx), Math.abs(ay - by)) / 16));
      for (let j = 0; j <= parts; j++) {
        const point = vertex(
          Math.round(ax + ((bx - ax) * j) / parts),
          Math.round(ay + ((by - ay) * j) / parts),
        );
        if (previous && point !== previous) {
          previous.edges.push(point);
          point.edges.push(previous);
        }
        previous = point;
      }
    }
  }
  const network = [...points.values()];
  networks.set(mode, network);
  return network;
}
function roadPlan(start, goal, mode) {
  const graph = roads(mode);
  if (!graph.length) return null;
  const nearest = (p) =>
    graph.reduce((best, v) => (octile(p, v) < octile(p, best) ? v : best), graph[0]);
  const from = nearest(start),
    to = nearest(goal);
  if (from === to) return null;
  const frontier = new Queue(),
    distances = new Map([[from, 0]]),
    parents = new Map();
  frontier.add({ v: from, score: 0, g: 0 });
  while (frontier.heap.length) {
    const { v, g } = frontier.pop();
    if (g !== distances.get(v)) continue;
    if (v === to) {
      const path = [];
      for (let at = v; at; at = parents.get(at)) path.push(at);
      return path.reverse();
    }
    for (const next of v.edges) {
      const cost = g + octile(v, next);
      if (cost >= (distances.get(next) ?? Infinity)) continue;
      distances.set(next, cost);
      parents.set(next, v);
      frontier.add({ v: next, g: cost, score: cost + octile(next, to) });
    }
  }
  return null;
}

export function findPath(start, goal, reach, walkable = map.canWalk, mode = 'road') {
  if (
    ![start, goal].every(
      (p) =>
        Number.isInteger(p.x) &&
        Number.isInteger(p.y) &&
        p.x >= 0 &&
        p.y >= 0 &&
        p.x < map.WORLD_SIZE &&
        p.y < map.WORLD_SIZE,
    )
  )
    return null;
  const cache = new Map(),
    budget = { remaining: 36000 };
  const clear = (x, y) => {
    if (x < 0 || y < 0 || x >= map.WORLD_SIZE || y >= map.WORLD_SIZE) return false;
    const k = key(x, y);
    if (!cache.has(k)) cache.set(k, !!walkable(x, y));
    return cache.get(k);
  };
  if (mode && span(start, goal) > 95) {
    const route = roadPlan(start, goal, mode);
    if (route) {
      let last = start;
      const result = [];
      for (const node of [...route, goal]) {
        const allowance = node === goal ? reach : 0;
        const leg = segment(last, node, allowance, clear, budget, 5200);
        if (!leg) {
          last = null;
          break;
        }
        result.push(...leg);
        if (leg.length) last = leg.at(-1);
      }
      if (last) return result;
    }
  }
  return segment(start, goal, reach, clear, budget, span(start, goal) < 30 ? 2200 : 24000);
}
