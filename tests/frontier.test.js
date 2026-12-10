import test from 'node:test';
import assert from 'node:assert/strict';
import { createFrontier } from '../src/frontier.js';

function pair() {
  let time = 100000,
    serial = 0,
    leader = 'A';
  const clients = {},
    packets = [];
  for (const id of ['A', 'B']) {
    const avatar = { characterId: 'c' + id, name: id, x: 40, y: 31, hp: 10, dead: false, id };
    const writes = new Map();
    const game = {
      getState: () => ({ character: { ...avatar, id: avatar.characterId } }),
      applyFrontierDamage(amount) {
        avatar.hp = Math.max(0, avatar.hp - amount);
        avatar.dead = !avatar.hp;
        return { ok: true, dead: avatar.dead };
      },
    };
    const connection = {
      getLeader: () => leader,
      getPeers: () =>
        Object.values(clients)
          .filter((c) => c.avatar.id !== id)
          .map((c) => c.avatar),
      sendFrontier(to, p) {
        packets.push({ from: id, to, p });
        return true;
      },
    };
    clients[id] = {
      avatar,
      open: () =>
        createFrontier({
          game,
          identity: id,
          session: () => connection,
          now: () => time,
          nonce: () => String(++serial),
          storage: { getItem: (k) => writes.get(k), setItem: (k, v) => writes.set(k, v) },
        }),
    };
  }
  for (const p of Object.values(clients)) p.f = p.open();
  function flush() {
    let n = 0;
    while (packets.length) {
      if (++n > 100) throw Error('Packet loop');
      const { to, from, p } = packets.shift();
      clients[to].f.receive(from, p);
    }
  }
  for (const p of Object.values(clients)) p.f.touch();
  flush();
  const { A, B } = clients;
  function consent() {
    A.f.setEnabled(true);
    B.f.setEnabled(true);
    flush();
  }
  return { A, B, flush, consent, packets, advance: (n) => (time += n), elect: (id) => (leader = id) };
}

test('only consenting adjacent living characters take one steward-approved hit; cooling down prevents a second hit', () => {
  const { A, B, flush, consent, packets, advance } = pair();
  A.f.setEnabled(true);
  flush();
  assert.equal(A.f.attack('B'), false);
  consent();
  B.avatar.x = 45;
  assert.equal(A.f.attack('B'), false);
  B.avatar.x = 40;
  A.f.attack('B');
  const hit = packets.find((packet) => packet.p.op === 'hit');
  assert.ok(hit);
  packets.push(hit);
  flush();
  assert.equal(B.avatar.hp, 5);
  assert.equal(A.f.state().status, 'Criminal');
  A.f.attack('B');
  flush();
  assert.equal(B.avatar.hp, 5);
  advance(2100);
  A.f.attack('B');
  flush();
  assert.equal(B.avatar.dead, true);
  assert.equal(A.f.state().murders, 1);
  const next = A.open();
  assert.equal(next.state().murders, 1);
  assert.equal(next.state().enabled, false);
  advance(65000);
  B.f.receive('A', hit.p);
  assert.equal(B.avatar.hp, 0);
});

test('withdrawal rotates consent tokens, guards intercept, stale steward cannot authorize harm', () => {
  const { A, B, flush, consent, packets, advance, elect } = pair();
  consent();
  A.f.attack('B');
  const hit = packets.find((p) => p.p.op === 'hit').p;
  B.f.setEnabled(false);
  B.f.setEnabled(true);
  flush();
  assert.equal(B.avatar.hp, 10);
  B.f.receive('A', hit);
  assert.equal(B.avatar.hp, 10);
  advance(2100);
  A.avatar.x = B.avatar.x = 31;
  A.f.attack('B');
  flush();
  assert.equal(B.avatar.hp, 10);
  assert.equal(A.f.state().detained, 12);
  advance(13000);
  A.avatar.x = B.avatar.x = 40;
  A.f.attack('B');
  elect('B');
  flush();
  assert.equal(B.avatar.hp, 10);
});

test('self defence against a wanted aggressor does not add a murder or criminal flag', () => {
  const { A, B, flush, consent } = pair();
  consent();
  A.f.attack('B');
  flush();
  A.avatar.hp = 5;
  B.f.attack('A');
  flush();
  assert.equal(A.avatar.dead, true);
  assert.equal(B.f.state().murders, 0);
  assert.equal(B.f.state().status, 'Innocent');
});

test('the fifth innocent killing persists a murderer title after the temporary flag expires', () => {
  const { A, B, flush, consent, advance } = pair();
  consent();
  for (let count = 1; count <= 5; count++) {
    B.avatar.hp = 5;
    B.avatar.dead = false;
    assert.equal(A.f.attack('B'), true);
    flush();
    assert.equal(A.f.state().murders, count);
    advance(2100);
  }
  advance(125000);
  assert.equal(A.open().state().status, 'Murderer');
});

test('a continental town intercepts enrolled travelers and booked passengers cannot attack or be hit', () => {
  const { A, B, flush, consent, advance } = pair();
  consent();
  A.avatar.transit = { to: 'sunspire' };
  assert.equal(A.f.attack('B'), false);
  assert.equal(B.f.attack('A'), false);
  delete A.avatar.transit;
  assert.equal(A.f.attack('B'), true);
  B.avatar.transit = true;
  flush();
  assert.equal(B.avatar.hp, 10, 'the target boarded after the steward issued a ruling');
  delete B.avatar.transit;
  advance(2100);
  A.avatar.x = B.avatar.x = 823;
  A.avatar.y = B.avatar.y = 674;
  assert.equal(A.f.attack('B'), true);
  flush();
  assert.equal(A.f.state().detained, 12);
  assert.equal(B.avatar.hp, 10, 'Sunspire guards intercepted the strike');
});
