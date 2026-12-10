import { getChunk, tileFromChunk, dungeonFloorAt, townFloorAt, terrainAt, hash, WORLD_SIZE } from './map.js';
import { peekChunkGeometry, getChunkGeometry } from './world-projection.js';
import { HW, HH, terrainSprite } from './world-art.js';
const PATCH = 8,
  HALF = PATCH * HW,
  HEIGHT = PATCH * HH * 2;
export const PATCH_LIMIT = 56;
export function project(x, y) {
  if (Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < WORLD_SIZE && y < WORLD_SIZE) {
    const g = peekChunkGeometry(x >> 6, y >> 6),
      n = (y % 64) * 64 + (x % 64);
    if (g) return { x: g.planeX[n], y: g.planeY[n] };
  }
  return { x: (x - y) * HW, y: (x + y) * HH };
}
function clipTiles(ox, oy, width, height) {
  const corners = [
    [-100, -28],
    [width + 100, -28],
    [-100, height + 138],
    [width + 100, height + 138],
  ].map(([px, py]) => {
    const u = (px - ox) / HW,
      v = (py - oy) / HH;
    return [(u + v) * 0.5, (v - u) * 0.5];
  });
  return [0, 1].map((axis) => [
    Math.max(0, Math.floor(Math.min(...corners.map((p) => p[axis])))),
    Math.min(WORLD_SIZE - 1, Math.ceil(Math.max(...corners.map((p) => p[axis])))),
  ]);
}
function makePatch(px, py, g) {
  const startX = px * PATCH,
    startY = py * PATCH,
    cx = startX >> 6,
    cy = startY >> 6,
    chunk = getChunk(cx, cy),
    origin = project(startX, startY);
  const image = document.createElement('canvas');
  image.width = 2 * HALF + 4;
  image.height = HEIGHT + 4;
  const ctx = image.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const sparkles = [];
  for (let y = startY; y < startY + PATCH; y++)
    for (let x = startX; x < startX + PATCH; x++) {
      const i = (y % 64) * 64 + (x % 64),
        kind = tileFromChunk(chunk, x, y),
        p = g ? { x: g.planeX[i], y: g.planeY[i] } : project(x, y);
      const offsetX = Math.round(p.x - origin.x + HALF + 2),
        offsetY = Math.round(p.y - origin.y + HH + 1),
        tint = g ? Math.floor(Math.abs(g.relief[i]) * 0.75) % 4 : 0;
      const variant = Math.floor(hash(x, y, 14) * 4) * 4 + tint;
      ctx.drawImage(
        terrainSprite(
          kind === 'crypt' ? dungeonFloorAt(x, y) : kind === 'cobble' ? townFloorAt(x, y) : kind,
          variant,
        ),
        offsetX - HW - 1,
        offsetY - HH - 1,
      );
      if (kind === 'water') {
        if (hash(x, y, 93) < 0.12) sparkles.push({ p, phase: hash(x, y, 102) * Math.PI * 2 });
        const edge = (a, b, dx, dy) => {
          if (terrainAt(x + dx, y + dy) === 'water') return;
          ctx.strokeStyle = 'rgba(199,204,166,.62)';
          ctx.lineWidth = 1.35;
          ctx.beginPath();
          ctx.moveTo(offsetX + a[0], offsetY + a[1]);
          ctx.lineTo(offsetX + b[0], offsetY + b[1]);
          ctx.stroke();
        };
        edge([0, -HH], [HW, 0], 0, -1);
        edge([-HW, 0], [0, -HH], -1, 0);
      }
    }
  return { image, sparkles, precise: !!g };
}
export function createLandscape(onReady) {
  const patches = new Map(),
    pending = new Set();
  let visibleDistricts = 0,
    visiblePatchCount = 0;
  function draw(ctx, ox, oy, width, height) {
    const [[x0, x1], [y0, y1]] = clipTiles(ox, oy, width, height),
      sparkles = [],
      objects = [];
    visibleDistricts = 0;
    visiblePatchCount = 0;
    for (let cy = y0 >> 6; cy <= y1 >> 6; cy++)
      for (let cx = x0 >> 6; cx <= x1 >> 6; cx++) {
        visibleDistricts++;
        const chunk = getChunk(cx, cy);
        // Filter before allocating sort entries, even when a district contains a dense forest.
        for (const o of chunk.scenery)
          if (o.x >= x0 && o.x <= x1 && o.y >= y0 && o.y <= y1)
            objects.push({ ...o, variant: o.args.length ? o.args[0] : Math.floor(hash(o.x, o.y, 49) * 7) });
        for (const b of chunk.buildings)
          if (b.x >= x0 && b.x <= x1 && b.y >= y0 && b.y <= y1)
            objects.push({ ...b, building: b, kind: 'building', variant: 0 });
      }
    const sampled = new Set();
    for (let py = y0 >> 3; py <= y1 >> 3; py++)
      for (let px = x0 >> 3; px <= x1 >> 3; px++) {
        const sx = px * PATCH,
          sy = py * PATCH,
          p = project(sx, sy),
          left = Math.round(p.x + ox - HALF - 2),
          top = Math.round(p.y + oy - HH - 1);
        if (left + 2 * HALF + 4 < 0 || top + HEIGHT + 4 < 0 || left > width || top > height) continue;
        visiblePatchCount++;
        const id = py * (WORLD_SIZE / PATCH) + px,
          cx = sx >> 6,
          cy = sy >> 6,
          district = cy * 16 + cx,
          g = peekChunkGeometry(cx, cy);
        if (!sampled.has(district) && sampled.size < 8) {
          sampled.add(district);
          if (!g && !pending.has(district)) {
            pending.add(district);
            getChunkGeometry(cx, cy)
              .then(() => onReady())
              .catch(() => {})
              .finally(() => pending.delete(district));
          }
        }

        let patch = patches.get(id);
        if (!patch || (!patch.precise && g)) patch = makePatch(px, py, g);
        patches.delete(id);
        patches.set(id, patch);
        if (patches.size > PATCH_LIMIT) patches.delete(patches.keys().next().value);
        ctx.drawImage(patch.image, left, top);
        sparkles.push(...patch.sparkles);
      }
    return { objects, sparkles, x0, x1, y0, y1 };
  }
  return {
    draw,
    clear() {
      patches.clear();
    },
    stats() {
      return {
        patches: patches.size,
        visibleDistricts,
        visiblePatches: visiblePatchCount,
        pending: pending.size,
      };
    },
  };
}
