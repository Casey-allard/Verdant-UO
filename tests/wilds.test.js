import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canWalk,
  mapEntities,
  WILD_HABITATS,
  WILD_SITES,
  ROAD_LINKS,
  SETTLEMENTS,
  DUNGEONS,
} from '../src/map.js';
import { FIELD_BOSSES } from '../src/field-bosses.js';
import { createGame, ITEMS } from '../src/game.js';

const wild = mapEntities.filter((e) => e.wild);
const distance = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
test('continent habitats have unique passable stations, local ecology and four distinct shared lairs', () => {
  assert.ok(wild.length >= 1900);
  assert.ok(WILD_HABITATS.length >= 700);
  assert.equal(new Set(wild.map((s) => s.id)).size, wild.length);
  assert.equal(new Set(wild.map((s) => s.x + ',' + s.y)).size, wild.length);
  assert.ok(wild.every((e) => e.id.length <= 80 && canWalk(e.x, e.y) && (e.x >= 64 || e.y >= 64)));
  assert.equal(new Set(WILD_HABITATS.map((s) => s.biome)).size, 11);
  assert.equal(WILD_SITES.filter((e) => e.charted && e.description).length, 28);
  for (const b of FIELD_BOSSES) {
    assert.ok(WILD_SITES.some((s) => s.id === b.id && s.description && s.kind === 'fieldBoss'));
    assert.ok(canWalk(b.x, b.y));
    assert.equal(
      wild.some((e) => e.x === b.x && e.y === b.y),
      false,
    );
    assert.ok(wild.some((e) => e.kind === 'enemy' && distance(b, e) <= 17));
  }
  assert.deepEqual(
    new Set(wild.filter((e) => e.kind === 'herb').map((e) => e.yieldItem)),
    new Set(['pearl', 'bloodMoss', 'garlic', 'ginseng', 'mandrake', 'nightshade', 'spiderSilk', 'sulfur']),
  );
  assert.ok(wild.some((e) => e.species === 'troll' && e.veteran && e.tier === 'deep'));
});
test('off-road sample has a field interaction within sixteen paces at its 95th percentile', () => {
  const segments = ROAD_LINKS.flatMap((r) => r.points.slice(1).map((b, i) => [r.points[i], b]));
  function besideRoad(x, y) {
    return segments.some(([[ax, ay], [bx, by]]) => {
      const dx = bx - ax,
        dy = by - ay,
        t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
      return (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2 <= 12 ** 2;
    });
  }
  const bins = new Map();
  for (const e of wild) {
    const k = (e.x >> 5) + 32 * (e.y >> 5),
      group = bins.get(k) || [];
    group.push(e);
    bins.set(k, group);
  }
  const sample = [];
  for (let y = 8; y < 1024; y += 16)
    for (let x = 8; x < 1024; x += 16) {
      const point = { x, y };
      if (
        !canWalk(x, y) ||
        (x < 64 && y < 64) ||
        besideRoad(x, y) ||
        SETTLEMENTS.some((s) => distance(point, s) <= 26) ||
        DUNGEONS.some((s) => distance(point, s) <= 18)
      )
        continue;
      let nearest = Infinity;
      for (let sy = Math.max(0, (y >> 5) - 2); sy <= Math.min(31, (y >> 5) + 2); sy++)
        for (let sx = Math.max(0, (x >> 5) - 2); sx <= Math.min(31, (x >> 5) + 2); sx++)
          for (const e of bins.get(sx + 32 * sy) || []) nearest = Math.min(nearest, distance(point, e));
      sample.push(nearest);
    }
  sample.sort((a, b) => a - b);
  assert.ok(sample.length > 2000);
  assert.ok(sample[sample.length >> 1] <= 12);
  assert.ok(sample[Math.floor(sample.length * 0.95)] <= 16);
  assert.ok(sample.at(-1) <= 36);
});
test('foraging an off-road reagent uses the ordinary backpack, skill, depletion and save systems', () => {
  let t = 1000000;
  const map = new Map(),
    storage = { getItem: (k) => map.get(k), setItem: (k, v) => map.set(k, v) };
  const game = createGame({ storage, identity: 'herbalist', now: () => t, rng: () => 0.4 });
  const c = game.createCharacter({ name: 'Fenn' }).character;
  const site = wild.find((e) => e.kind === 'herb' && e.yieldItem === 'bloodMoss' && e.tier === 'deep');
  Object.assign(c, { x: site.x, y: site.y });
  assert.ok(game.act('interact', { id: site.id }).ok);
  assert.equal(c.inventory.bloodMoss, 1);
  assert.equal(c.skills.Camping, 0.1);
  assert.ok(game.getSharedWorld().nodes.some((n) => n.id === site.id));
  assert.equal(game.act('interact', { id: site.id }).ok, false);
  assert.equal(game.backupRecord('herbalist', c.id).c.inventory.bloodMoss, 1);
  t += 20000;
  game.advanceSharedWorld();
  assert.ok(game.act('interact', { id: site.id }).ok);
  assert.equal(c.inventory.bloodMoss, 2);
  assert.equal(ITEMS.bloodMoss.type, 'reagent');
});
test('recorded expedition equipment and patron pay survive signed-transfer serialization', () => {
  const game = createGame({ storage: null, identity: 'test', now: () => 100000 });
  const c = game.createCharacter({ name: 'Toria' }).character;
  c.expeditionQuests = { 'rootbound-barrow': { accepted: true, due: true, completed: 1 } };
  c.expeditionLedger = [{ wave: 'wave-88', paid: true, backlash: 2 }];
  c.bank.items.thornBow = 1;
  Object.assign(c, { x: 144, y: 102 });
  assert.ok(game.act('interact', { id: 'rootbound-barrow.patron' }).ok);
  assert.equal(c.gold, 55);
  const record = game.backupRecord('test', c.id);
  assert.equal(record.c.expeditionQuests['rootbound-barrow'].due, false);
  assert.equal(record.c.bank.items.thornBow, 1);
});
