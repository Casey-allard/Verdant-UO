import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLD_SIZE, spawn, mapEntities, canWalk, getRegion } from '../src/map.js';
import { BERTHS, canSail } from '../src/sailing.js';
import { createGame } from '../src/game.js';
import { HW, HH } from '../src/world-art.js';
import { planeX, planeY, projectionBackend } from '../src/world-projection.js';

test('the published VerdantUI SIMD guest projects every world tile correctly', () => {
  assert.equal(projectionBackend, 'VerdantUI SIMD128');
  for (let y = 0; y < WORLD_SIZE; y++)
    for (let x = 0; x < WORLD_SIZE; x++) {
      assert.equal(planeX[y * WORLD_SIZE + x], (x - y) * HW);
      assert.equal(planeY[y * WORLD_SIZE + x], (x + y) * HH);
    }
});

function reachedFrom(start, allowed) {
  const todo = [start],
    seen = new Set([start.y * WORLD_SIZE + start.x]);
  for (let i = 0; i < todo.length; i++) {
    const p = todo[i];
    for (const [dx, dy] of [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ]) {
      const x = p.x + dx,
        y = p.y + dy,
        key = y * WORLD_SIZE + x;
      if (!seen.has(key) && allowed(x, y)) {
        seen.add(key);
        todo.push({ x, y });
      }
    }
  }
  return seen;
}
test('land and sea paths reach each authored interaction from the appropriate port', () => {
  const mainland = reachedFrom(spawn, canWalk),
    island = reachedFrom(BERTHS[1].land, canWalk),
    sea = reachedFrom(BERTHS[0].water, canSail);
  for (const entity of mapEntities) {
    const tile = entity.y * WORLD_SIZE + entity.x;
    if (getRegion(entity.x, entity.y) === 'Lantern Isle') {
      assert.equal(mainland.has(tile), false);
      assert.ok(island.has(tile), entity.name);
    } else assert.ok(mainland.has(tile), entity.name);
  }
  for (const b of BERTHS) assert.ok(sea.has(b.water.y * WORLD_SIZE + b.water.x));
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
