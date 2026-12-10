import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game.js';
import {
  SENTINEL,
  STRIKE_INTERVAL,
  RESPAWN_DELAY,
  freshEncounter,
  nextStrike,
  strikeSeal,
  awakenSentinel,
  readEncounter,
} from '../src/encounter.js';

const actorA = { x: 52, y: 51, characterId: 'arden', dead: false };
const actorB = { x: 52, y: 50, characterId: 'nere', dead: false };
const first = freshEncounter('wave-one', 20000);

test('the steward enforces reach, life, cooldown, wave membership and turn order', () => {
  const encounter = structuredClone(first);
  const swing = nextStrike(encounter, 'peer-a', actorA.characterId, 'request-a');
  for (const actor of [
    { ...actorA, x: 3 },
    { ...actorA, dead: true },
    { ...actorA, x: 51.6 },
    { ...actorA, characterId: null },
  ]) {
    assert.equal(strikeSeal(encounter, swing, 'peer-a', actor, 20000), false);
  }
  assert.equal(strikeSeal(encounter, swing, 'peer-a', actorA, 20000), true);
  assert.equal(encounter.hp, 84);
  const next = nextStrike(encounter, 'peer-a', actorA.characterId, 'request-b');
  assert.equal(strikeSeal(encounter, next, 'peer-a', actorA, 20001), false);
  assert.equal(strikeSeal(encounter, swing, 'peer-a', actorA, 22500), false);
  assert.equal(strikeSeal(encounter, next, 'peer-a', { ...actorA, characterId: 'other' }, 22500), false);
  assert.equal(strikeSeal(encounter, { ...next, wave: 'wave-two' }, 'peer-a', actorA, 22500), false);
  assert.equal(strikeSeal(encounter, next, 'peer-a', actorA, 22500), true);
  assert.equal(encounter.fighters[0].backlash, 2);
  const allies = nextStrike(encounter, 'peer-b', actorB.characterId, 'request-c');
  assert.equal(strikeSeal(encounter, allies, 'peer-b', actorB, 22500), true);
  assert.equal(encounter.hp, 64);
  assert.equal(encounter.fighters[1].backlash, 0);
  assert.deepEqual(readEncounter(encounter), encounter);
  assert.equal(readEncounter({ ...encounter, hp: -1 }), null);
  assert.equal(
    readEncounter({ ...encounter, fighters: [...encounter.fighters, ...encounter.fighters] }),
    null,
  );
});

test('two characters break the seal, recover rewards after reconnect, and preserve the wave across steward migration', () => {
  let time = 1000000;
  const makeClient = (identity, storage = new Map()) => ({
    storage,
    game: createGame({
      identity,
      storage: { getItem: (key) => storage.get(key), setItem: (key, data) => storage.set(key, data) },
      now: () => time,
    }),
  });
  const host = makeClient('peer-a'),
    peer = makeClient('peer-b');
  const a = host.game.createCharacter({ name: 'Arden' }).character;
  const b = peer.game.createCharacter({ name: 'Nere' }).character;
  Object.assign(a, { x: 52, y: 51 });
  Object.assign(b, { x: 52, y: 50 });
  const payload = { id: SENTINEL.id };
  let pending;
  peer.game.setWorldAuthority(false, (intent) => {
    pending = intent;
    return true;
  });
  const initial = host.game.getSharedWorld();
  const sync = () => peer.game.applySharedWorld(host.game.getSharedWorld());
  const dispatchGuest = () =>
    host.game.applyWorldIntent(pending, 'peer-b', { x: b.x, y: b.y, characterId: b.id, dead: b.dead });
  sync();
  for (let i = 0; i < 7; i++) {
    time += STRIKE_INTERVAL;
    if (i % 2 === 0) assert.equal(host.game.act('interact', payload).ok, true);
    else {
      assert.equal(peer.game.act('attack', payload).pending, true);
      assert.equal(dispatchGuest(), true);
      assert.equal(dispatchGuest(), false);
    }
    if (i < 6) sync();
  }
  assert.equal(host.game.getSharedWorld().sentinel.hp, 0);
  assert.equal(a.bank.gold, 30);
  assert.equal(a.bank.items.gem, 1);
  assert.equal(b.bank.gold, 0);
  // Last-hit snapshot was missed on disconnect. Load the character again first.
  peer.game.save();
  const resumed = makeClient('peer-b', peer.storage).game;
  resumed.setWorldAuthority(false, () => false);
  resumed.selectCharacter(b.id);
  const victory = host.game.getSharedWorld();
  resumed.applySharedWorld(victory);
  resumed.applySharedWorld(victory);
  resumed.applySharedWorld(initial);
  assert.equal(resumed.getSharedWorld().sentinel.hp, 0);
  assert.equal(resumed.getState().character.bank.gold, 30);
  assert.deepEqual(resumed.getState().character.bank.items, { gem: 1 });
  resumed.setWorldAuthority(true);
  time += RESPAWN_DELAY - 1;
  resumed.step(1000);
  assert.equal(resumed.getSharedWorld().sentinel.hp, 0);
  time += 2;
  resumed.step(1000);
  const renewed = resumed.getSharedWorld().sentinel;
  assert.equal(renewed.hp, SENTINEL.maxHp);
  assert.notEqual(renewed.wave, victory.sentinel.wave);
  assert.equal(resumed.applyWorldIntent(pending, 'peer-b', actorB), false);
  const other = resumed.createCharacter({ name: 'Eira' }).character;
  assert.equal(other.bank.gold, 0);
  resumed.selectCharacter(b.id);
  assert.equal(resumed.getState().character.bank.gold, 30);
  assert.equal(
    awakenSentinel(renewed, time, () => 'unneeded'),
    false,
  );
});
