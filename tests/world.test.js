import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORLD_SIZE,
  CHUNK_SIZE,
  SETTLEMENTS,
  DUNGEONS,
  ROAD_LINKS,
  SEA_LINKS,
  spawn,
  mapEntities,
  canWalk,
  getRegion,
} from '../src/map.js';
import { BERTHS, canSail } from '../src/sailing.js';
import { createGame } from '../src/game.js';
import { HW, HH } from '../src/world-art.js';
import { getChunkGeometry, projectionBackend } from '../src/world-projection.js';

test('the published VerdantUI SIMD guest projects every world tile correctly', async () => {
  assert.equal(projectionBackend, 'VerdantUI SIMD128');
  for (let cy = 0; cy < 16; cy++)
    for (let cx = 0; cx < 16; cx++) {
      const g = await getChunkGeometry(cx, cy);
      for (let i = 0; i < 4096; i++) {
        const x = cx * CHUNK_SIZE + (i % 64),
          y = cy * CHUNK_SIZE + (i >> 6);
        assert.equal(g.planeX[i], (x - y) * HW);
        assert.equal(g.planeY[i], (x + y) * HH);
      }
    }
});
function verifyPassage(route, passable) {
  for (let i = 1; i < route.points.length; i++) {
    const [ax, ay] = route.points[i - 1],
      [bx, by] = route.points[i],
      n = Math.max(Math.abs(ax - bx), Math.abs(ay - by));
    let last = [ax, ay];
    for (let j = 0; j <= n; j++) {
      const x = Math.round(ax + ((bx - ax) * j) / n),
        y = Math.round(ay + ((by - ay) * j) / n);
      assert.ok(passable(x, y), `${route.name} at ${x},${y}`);
      if (last[0] !== x && last[1] !== y) {
        assert.ok(passable(last[0], y), `${route.name} corner ${last[0]},${y}`);
        assert.ok(passable(x, last[1]), `${route.name} corner ${x},${last[1]}`);
      }
      last = [x, y];
    }
  }
}
test('land and sea paths reach each authored interaction from the appropriate port', () => {
  for (const route of ROAD_LINKS) verifyPassage(route, canWalk);
  for (const route of SEA_LINKS) verifyPassage(route, canSail);
  for (const site of [...mapEntities, ...SETTLEMENTS, ...DUNGEONS])
    assert.ok(canWalk(site.x, site.y), site.name);
  for (const berth of BERTHS) {
    assert.ok(canSail(berth.water.x, berth.water.y), berth.name);
    assert.ok(canWalk(berth.land.x, berth.land.y), berth.name);
  }
});

test('a sailor can steer, reload afloat, land, salvage treasure and sail home', () => {
  let time = 10000;
  const data = new Map(),
    storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  const make = () => createGame({ storage, now: () => time, rng: () => 0.5 });
  let g = make();
  const created = g.createCharacter({ name: 'Sailor', template: 'ranger' });
  assert.equal(created.ok, true);
  const player = () => g.getState().character;
  function advance(n = 80) {
    for (let i = 0; i < n; i++) {
      time += 140;
      g.step(140);
    }
  }
  function click(id) {
    assert.equal(g.act('interact', { id }).ok, true);
    advance();
  }
  assert.equal(g.act('sail').ok, false);
  click('harbor-mooring');
  assert.equal(player().sailing, true);
  assert.equal(canSail(player().x, player().y), true);
  assert.equal(g.act('walkTo', { ...spawn }).ok, false);
  assert.equal(g.act('walkTo', { x: 23, y: 47 }).ok, true);
  advance();
  assert.equal(player().x, 23);
  assert.equal(player().y, 47);
  assert.equal(g.act('sail').ok, false);
  g.save();
  g = make();
  assert.equal(g.selectCharacter(created.id).ok, true);
  assert.equal(player().sailing, true);
  assert.equal(player().y, 47);
  click('lantern-mooring');
  assert.equal(player().sailing, false);
  assert.equal(g.getState().region, 'Lantern Isle');
  click('island-cache');
  assert.equal(player().gold, 51);
  assert.equal(player().inventory.pearl, 3);
  click('pearl-bank');
  assert.equal(player().inventory.pearl, 4);
  click('lantern-mooring');
  assert.equal(player().sailing, true);
  click('harbor-mooring');
  assert.equal(player().sailing, false);
  assert.equal(g.getState().region, 'Greyhaven Harbor');
});

test('the five new dungeon entry courts and station chambers are connected inside their walls', () => {
  for (const d of DUNGEONS.slice(1)) {
    const entry = [d.x, d.y - 8],
      todo = [entry],
      seen = new Set([entry.join(',')]);
    for (let i = 0; i < todo.length; i++) {
      const [x, y] = todo[i];
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ]) {
        const tx = x + dx,
          ty = y + dy,
          id = tx + ',' + ty;
        if (Math.abs(tx - d.x) > 8 || Math.abs(ty - d.y) > 8 || seen.has(id) || !canWalk(tx, ty)) continue;
        todo.push([tx, ty]);
        seen.add(id);
      }
    }
    assert.ok(seen.size > 175 && seen.size < 265, d.name + ' has a collision-enclosed interior');
    for (const [dx, dy] of [
      [0, 0],
      [-4, -3],
      [4, -3],
      [4, 3],
      [-4, 3],
      [2, 5],
      [-8, 8],
      [5, -5],
    ])
      assert.ok(seen.has(d.x + dx + ',' + (d.y + dy)), `${d.name} chamber ${dx},${dy}`);
  }
});

test('the eleven settlement courts have different landmarks and walkable routes to both outer neighborhoods', async () => {
  const { townPlans } = await import('../src/town-plans.js');
  const { getChunk } = await import('../src/map.js');
  const landmarks = new Set();
  for (const t of SETTLEMENTS.slice(1)) {
    const plan = townPlans[t.id],
      [kind, dx, dy] = plan.main;
    const x = t.x + dx,
      y = t.y + dy,
      chunk = getChunk(x >> 6, y >> 6);
    assert.ok(
      chunk.buildings.some((b) => b.kind === kind && b.x === x && b.y === y),
      t.name + ' centerpiece',
    );
    landmarks.add(kind);
    const queue = [[t.x, t.y]],
      reached = new Set([t.x + ',' + t.y]);
    for (let i = 0; i < queue.length; i++) {
      const [a, b] = queue[i];
      for (const [ax, ay] of [
        [a + 1, b],
        [a - 1, b],
        [a, b + 1],
        [a, b - 1],
      ]) {
        const k = ax + ',' + ay;
        if (Math.abs(ax - t.x) > 18 || Math.abs(ay - t.y) > 18 || reached.has(k) || !canWalk(ax, ay))
          continue;
        reached.add(k);
        queue.push([ax, ay]);
      }
    }
    for (const [wx, wy] of plan.quarters) {
      assert.ok(Math.max(Math.abs(wx), Math.abs(wy)) >= 9);
      assert.ok(reached.has(t.x + wx + ',' + (t.y + wy)), t.name + ' ward ' + wx + ',' + wy);
    }
    for (const e of mapEntities.filter(
      (e) =>
        e.id.startsWith(t.id + '-') &&
        ['banker', 'healer', 'trainer', 'vendor', 'loom', 'forge', 'mooring'].includes(e.kind) &&
        !e.wild,
    )) {
      assert.ok(reached.has(e.x + ',' + e.y), e.name + ' accessible from plaza');
    }
  }
  assert.equal(landmarks.size, 11);
});
