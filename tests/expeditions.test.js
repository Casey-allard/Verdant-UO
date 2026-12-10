import test from 'node:test';
import assert from 'node:assert/strict';
import { EXPEDITIONS } from '../src/adventures.js';
import {
  advanceExpedition,
  adventureEntities,
  expeditionHint,
  freshExpeditions,
  nextExpeditionIntent,
  readExpeditions,
  refreshExpeditions,
  settleExpeditions,
  talkToPatron,
  validAdventureJournal,
} from '../src/expeditions.js';
import { createGame, ITEMS } from '../src/game.js';
import { canWalk } from '../src/map.js';

function expedition(id) {
  let time = 300000,
    seq = 0;
  const uuid = () => 'run-' + ++seq,
    runs = freshExpeditions(uuid);
  const run = runs.find((r) => r.id === id);
  function act(key, owner = 'A', changes = {}) {
    time += 1000;
    refreshExpeditions(runs, time, uuid);
    const node = adventureEntities(runs).find((s) => s.dungeon === id && s.key === key);
    const intent = nextExpeditionIntent(run, node, owner, uuid);
    return advanceExpedition(
      runs,
      intent,
      owner,
      { x: node.x, y: node.y, dead: false, characterId: 'char-' + owner, ...changes },
      time,
    );
  }
  return {
    run,
    runs,
    act,
    advance: (dt) => {
      time += dt;
      refreshExpeditions(runs, time, uuid);
    },
    time: () => time,
  };
}
function finishAbbey(g) {
  const liturgy = expeditionHint(g.run, g.time())
    .match(/reads (.*?)\. Notes/)[1]
    .split(' · ');
  for (const [i, key] of liturgy.entries()) assert.equal(g.act(key, i % 2 ? 'B' : 'A').ok, true);
}

test('all commissions have accessible stations, place-specific art and concrete rewards', () => {
  assert.equal(EXPEDITIONS.length, 5);
  for (const d of EXPEDITIONS) {
    assert.ok(canWalk(d.giver.x, d.giver.y), d.id);
    assert.equal(d.stations.length, 4);
    assert.equal(new Set(d.stations.map((s) => s.key)).size, 4);
    const entry = { x: d.x, y: d.y - 8 },
      queue = [entry],
      reachable = new Set([entry.x + ',' + entry.y]);
    for (let i = 0; i < queue.length; i++)
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const x = queue[i].x + dx,
          y = queue[i].y + dy,
          k = x + ',' + y;
        if (Math.max(Math.abs(x - d.x), Math.abs(y - d.y)) > 8 || reachable.has(k) || !canWalk(x, y))
          continue;
        reachable.add(k);
        queue.push({ x, y });
      }
    for (const s of d.stations) assert.ok(reachable.has(s.x + ',' + s.y), s.id);
    assert.ok(ITEMS[d.prize]);
    assert.ok(d.art.endsWith(d.id + '.webp'));
    assert.ok(d.brief.length > 55);
  }
});
test('root seals have a joint timing window, a snare, and a vulnerable guardian', () => {
  const g = expedition('rootbound-barrow');
  assert.equal(g.act('sun', 'A', { x: 31, y: 31 }).ok, false);
  assert.equal(g.act('sun', 'A', { dead: true }).ok, false);
  g.act('sun');
  g.advance(35000);
  g.act('rain', 'B');
  assert.equal(g.run.stage, 'prelude');
  g.act('sun');
  assert.equal(g.run.stage, 'climax');
  g.act('king');
  assert.equal(g.run.progress[1], 36);
  assert.equal(g.run.fighters.find((f) => f.owner === 'A').backlash, 3);
  for (let i = 0; i < 3; i++) {
    g.act('bind', 'B');
    g.act('king');
  }
  assert.equal(g.run.stage, 'complete');
  assert.equal(g.act('king').ok, false);
});
test('cinder forging requires balancing heat, pouring and two separate plate tempers', () => {
  const g = expedition('cinder-vault');
  assert.equal(g.act('mold').ok, false);
  g.act('bellows');
  g.act('bellows');
  g.act('bellows');
  assert.equal(g.run.progress[0], 1);
  g.act('bellows');
  g.act('mold');
  assert.equal(g.run.stage, 'climax');
  for (let i = 0; i < 2; i++) {
    g.act('bellows');
    g.act('sluice', 'B');
    g.act('anvil');
  }
  assert.equal(g.run.stage, 'complete');
  assert.equal(g.run.spoils[0].shares.length, 2);
});
test('the flooded abbey rejects dissonance and requires recovering the relic before the tide', () => {
  const g = expedition('drowned-abbey');
  const hymn = expeditionHint(g.run, g.time())
    .match(/reads (.*?)\. Notes/)[1]
    .split(' · ');
  g.act(hymn[0]);
  g.act(hymn[0]);
  assert.equal(g.run.progress[0], 0);
  finishAbbey(g);
  g.advance(19000);
  assert.equal(g.run.stage, 'prelude');
  finishAbbey(g);
  g.act('relic', 'B');
  assert.equal(g.run.stage, 'complete');
});
test('glass lenses unlock a duelist with a changing directional guard', () => {
  const g = expedition('glassdeep');
  const goal = expeditionHint(g.run)
    .match(/east at (.*?)\./)[1]
    .split(' / ');
  for (const [i, key] of ['west', 'north', 'east'].entries())
    for (let j = 0; j < ['dawn', 'zenith', 'dusk'].indexOf(goal[i]); j++) g.act(key, 'B');
  assert.equal(g.run.stage, 'climax');
  g.act('rival');
  assert.equal(g.run.progress[0], 3);
  assert.ok(g.run.fighters.find((f) => f.owner === 'A').backlash > 0);
  for (let i = 0; i < 3; i++) {
    g.act(['west', 'north', 'east'][g.run.progress[1]], 'B');
    g.act('rival');
  }
  assert.equal(g.run.stage, 'complete');
});
test('the frost escort advances between camps and an unattended prepared crossing freezes', () => {
  const g = expedition('frostwound');
  assert.equal(g.act('rope').ok, false);
  g.act('guide');
  g.act('beacon', 'B');
  g.advance(31000);
  assert.equal(g.act('guide').ok, false);
  g.act('beacon', 'B');
  g.act('guide');
  const marker = adventureEntities(g.runs).find((s) => s.id === 'frostwound.guide');
  assert.ok(marker.x > 885);
  for (const key of ['rope', 'camp']) {
    g.act(key, 'B');
    g.act('guide');
  }
  assert.equal(g.run.stage, 'complete');
  assert.equal(g.run.progress[0], 3);
});
test('two contributors claim once after reconnect, report the commission, and preserve victories at reopen', () => {
  const g = expedition('drowned-abbey');
  const player = () => ({ id: 'char-A', gold: 0, bank: { items: {}, gold: 0 } });
  const c = player();
  talkToPatron(c, g.run.id);
  finishAbbey(g);
  g.act('relic', 'B');
  const saved = readExpeditions(g.runs);
  assert.deepEqual(saved, g.runs);
  settleExpeditions(saved, 'A', c);
  settleExpeditions(saved, 'A', c);
  assert.equal(c.bank.gold, 38);
  assert.deepEqual(c.bank.items, { tidalPearl: 1 });
  assert.ok(c.expeditionQuests[g.run.id].due);
  talkToPatron(c, g.run.id);
  assert.equal(c.gold, 20);
  talkToPatron(c, g.run.id);
  assert.equal(c.gold, 20);
  assert.ok(validAdventureJournal(c));
  const uninvited = player();
  settleExpeditions(saved, 'stranger', uninvited);
  assert.equal(uninvited.bank.gold, 0);
  g.advance(181000);
  assert.equal(g.run.stage, 'prelude');
  assert.notEqual(saved.find((r) => r.id === g.run.id).wave, g.run.wave);
  assert.deepEqual(readExpeditions(g.runs), g.runs);
  const absent = player();
  settleExpeditions(g.runs, 'A', absent);
  assert.equal(absent.bank.gold, 38);
});
test('a characterless operator validates the whole snapshot, arbitrates beat/life/reach, and restores mid-run', () => {
  let now = 500000;
  const h = createGame({ storage: null, now: () => now }),
    d = EXPEDITIONS[0],
    station = d.stations[0];
  const current = () => h.getSharedWorld().expeditions[0];
  const intent = nextExpeditionIntent(current(), station, 'guest', () => 'action1');
  const pos = { x: station.x, y: station.y, characterId: 'char-guest', dead: false };
  assert.equal(h.applyWorldIntent(intent, 'guest', { ...pos, x: 31 }), false);
  assert.equal(h.applyWorldIntent(intent, 'guest', { ...pos, dead: true }), false);
  assert.equal(h.applyWorldIntent(intent, 'guest', pos), true);
  now += 2500;
  assert.equal(h.applyWorldIntent(intent, 'guest', pos), false);
  const save = h.getSharedWorld(),
    copy = createGame({ storage: null, now: () => now });
  assert.equal(copy.restoreWorldState(save), true);
  assert.deepEqual(copy.getSharedWorld().expeditions, save.expeditions);
  const malformed = structuredClone(save);
  malformed.expeditions[0].stage = 'invalid';
  assert.equal(copy.restoreWorldState(malformed), false);
  assert.deepEqual(copy.getSharedWorld().expeditions, save.expeditions);
});
