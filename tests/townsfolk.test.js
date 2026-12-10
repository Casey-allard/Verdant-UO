import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game.js';
import { mapEntities, SETTLEMENTS } from '../src/map.js';
import { answerSpeech, citizenName } from '../src/townsfolk.js';
import { EXPEDITIONS } from '../src/adventures.js';

const vendor = (t) => mapEntities.find((e) => e.id === (t.id === 'greyhaven' ? 'mercer' : t.id + '-vendor'));
test('each settlement has a named outfitter and its own job, direction, trade, hunt and rumor lines', () => {
  const lines = new Map(['name', 'job', 'where', 'trade', 'hunt', 'rumor'].map((k) => [k, new Set()]));
  for (const town of SETTLEMENTS) {
    const e = vendor(town),
      actor = { x: e.x, y: e.y };
    for (const [k, answers] of lines) {
      const answer = answerSpeech(actor, [e], k);
      assert.equal(answer.actor.id, e.id);
      assert.ok(answer.reply.length > 10);
      assert.ok(!answers.has(answer.reply), town.name + ' lacks a distinct ' + k);
      answers.add(answer.reply);
    }
  }
  assert.equal(citizenName(vendor(SETTLEMENTS[0])), 'Mara the Provisioner');
  assert.equal(
    citizenName(vendor(SETTLEMENTS.find((t) => t.id === 'alderwick'))),
    'Nell Yewhand, Outfitter of Alderwick',
  );
});
test('ordinary speech uses proximity, whole utterances, the selected listener and explicit NPC names', () => {
  const g = createGame({ storage: null });
  const c = g.createCharacter({ name: 'Alda' }).character;
  const say = (text) => g.act('say', { text });
  Object.assign(c, { x: 28, y: 30 });
  assert.match(say('Mara, what is your name?').reply, /Mara the Provisioner/);
  assert.equal(say('There is a rumor about the harbor.').reply, undefined);
  assert.equal(say('Tallis, job?').reply, undefined);
  assert.equal(say('vendor buy 70 arrows').reply, undefined);
  Object.assign(c, { x: 45, y: 30 });
  assert.equal(say('rumor').reply, undefined);
  const target = EXPEDITIONS.find((e) => e.id === 'frostwound').giver;
  Object.assign(c, { x: target.x, y: target.y });
  const a = say('Captain Asta, rumor?');
  assert.match(a.reply, /prepare shelter/i);
  c.dead = true;
  assert.equal(say('job').reply, undefined);
  assert.equal(g.getState().log.at(-1).text, 'Alda: job');
});
test('trade, banking and training shortcuts open exactly the existing adjacent service without spending', () => {
  const g = createGame({ storage: null }),
    c = g.createCharacter({ name: 'Mira' }).character;
  const start = JSON.stringify([c.gold, c.inventory, c.skills, c.bank]);
  const say = (text) => g.act('say', { text });
  Object.assign(c, { x: 26, y: 30 });
  assert.match(say('vendor buy').reply, /closer/);
  assert.equal(g.getState().context, null);
  Object.assign(c, { x: 28, y: 30 });
  assert.ok(say('vendor sell').ok);
  assert.equal(g.getState().context.id, 'mercer');
  g.act('close');
  Object.assign(c, { x: 24, y: 31 });
  assert.ok(say('bank').ok);
  assert.equal(g.getState().context.type, 'bank');
  g.act('close');
  Object.assign(c, { x: 32, y: 36 });
  assert.ok(say('train').ok);
  assert.equal(g.getState().context.type, 'trainer');
  assert.equal(JSON.stringify([c.gold, c.inventory, c.skills, c.bank]), start);
});
test('a named citizen can be addressed before the nearer listener, and the selected NPC breaks a distance tie', () => {
  const c = { x: 40, y: 40 },
    v = { id: 'mercer', kind: 'vendor', name: 'Mara the Provisioner', x: 40, y: 40 },
    t = { id: 'tallis', kind: 'banker', name: 'Tallis the Banker', x: 41, y: 40 };
  assert.equal(answerSpeech(c, [v, t], 'Tallis: name?').actor.id, 'tallis');
  assert.equal(answerSpeech(c, [v, { ...t, x: 40 }], 'job', t.id).actor.id, t.id);
});
