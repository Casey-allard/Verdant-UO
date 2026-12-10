import test from 'node:test';
import assert from 'node:assert/strict';
import { createParty, PARTY_CAPACITY } from '../src/party.js';

function companions() {
  const members = new Map(),
    queue = [];
  for (const name of ['A', 'B', 'C', 'D', 'E', 'F']) {
    const player = { id: name, name, characterId: 'char-' + name, x: 12, y: 15, hp: 10, maxHp: 20 };
    const notes = [],
      aids = [];
    const party = createParty({
      available: () => [...members.values()].filter((v) => v.player.id !== name).map((v) => v.player),
      local: () => player,
      send: (to, p) => {
        if (!members.has(to)) return false;
        queue.push({ from: name, to, p: structuredClone(p) });
        return true;
      },
      notice: (text) => notes.push(text),
      aid: (p) => {
        aids.push(p.id);
        return { ok: true };
      },
    });
    members.set(name, { player, party, notes, aids });
  }
  function flush() {
    let n = 0;
    while (queue.length) {
      assert.ok(++n < 100);
      const e = queue.shift();
      if (members.has(e.from) && members.has(e.to))
        members.get(e.to).party.receive({ ...members.get(e.from).player }, e.p);
    }
  }
  function admit(from, to) {
    assert.equal(members.get(from).party.invite(to), true);
    flush();
    assert.equal(members.get(to).party.state().phase, 'invited');
    assert.ok(members.get(to).party.accept());
    flush();
  }
  function close() {
    for (const { party } of members.values()) party.close();
  }
  return { members, queue, flush, admit, close };
}

test('five accepted seats share private speech; the sixth seat and a member-issued invitation are refused', () => {
  const { members, admit, flush, close } = companions();
  const a = members.get('A'),
    b = members.get('B'),
    f = members.get('F');
  try {
    admit('A', 'B');
    assert.equal(b.party.invite('C'), false);
    for (const id of ['C', 'D', 'E']) admit('A', id);
    assert.equal(a.party.state().count, PARTY_CAPACITY);
    assert.equal(a.party.invite('F'), false);
    assert.equal(b.party.say('The expedition is ready.'), true);
    flush();
    for (const k of ['A', 'C', 'D', 'E'])
      assert.match(members.get(k).notes.at(-1), /\[Party\] B: The expedition/);
    assert.equal(f.notes.length, 0);
    assert.equal(b.party.offerAid(() => ({ ok: true })).ok, false);
    assert.ok(b.party.offerAid(() => ({ ok: true }), 'E').ok);
    flush();
    assert.deepEqual(members.get('E').aids, ['B']);
    assert.deepEqual(a.aids, []);
    members.get('E').player.x += 12;
    let spent = 0;
    assert.equal(
      b.party.offerAid(() => {
        spent++;
        return { ok: true };
      }, 'E').ok,
      false,
    );
    assert.equal(spent, 0);
  } finally {
    close();
  }
});

test('voluntary leader departure transfers leadership and old admission credentials cannot rejoin', () => {
  const { members, admit, flush, queue, close } = companions();
  const [a, b, c, d] = [...members.values()];
  try {
    admit('A', 'B');
    admit('A', 'C');
    admit('A', 'D');
    const seat = c.party.state().members.find((p) => p.id === 'A');
    a.party.leave();
    flush();
    assert.equal(b.party.state().leaderId, 'B');
    assert.ok(b.party.state().isLeader);
    assert.equal(c.party.state().count, 3);
    assert.equal(c.party.invite('E'), false);
    admit('B', 'E');
    c.party.leave();
    flush();
    assert.equal(b.party.state().count, 3);
    const n = b.aids.length;
    b.party.receive(a.player, { op: 'aid', key: seat.ticket, seq: 1 });
    assert.equal(b.aids.length, n);
    assert.equal(a.party.say('Departed'), false);
    assert.equal(c.party.say('Departed'), false);
    assert.ok(d.party.rendezvous('stonecross'));
    flush();
    assert.equal(b.party.state().marker.id, 'stonecross');
    assert.deepEqual(queue, []);
  } finally {
    close();
  }
});

test('unexpected leader disconnect elects the earliest remaining admission and permits a fresh invitation', () => {
  const { members, admit, flush, close } = companions();
  const a = members.get('A'),
    b = members.get('B'),
    c = members.get('C');
  try {
    admit('A', 'B');
    admit('A', 'C');
    members.delete('A');
    b.party.drop('A');
    c.party.drop('A');
    flush();
    assert.equal(b.party.state().count, 2);
    assert.equal(c.party.state().leaderId, 'B');
    admit('B', 'D');
    assert.equal(c.party.state().count, 3);
    members.set('A', a);
    a.party.close();
    admit('B', 'A');
    assert.equal(a.party.state().count, 4);
  } finally {
    close();
  }
});

test('an older two-person client can accept a new leader and send private speech', () => {
  const { members, queue, close } = companions();
  const a = members.get('A'),
    b = members.get('B');
  try {
    assert.ok(a.party.invite('B'));
    const { key } = queue.shift().p;
    a.party.receive(b.player, { op: 'accept', key });
    assert.equal(a.party.state().capacity, 2);
    assert.equal(a.party.state().isLeader, true);
    assert.equal(a.party.state().canInvite, false);
    assert.equal(a.party.invite('C'), false);
    a.party.receive(b.player, { op: 'chat', key, text: 'Meet by the well.' });
    assert.match(a.notes.at(-1), /B: Meet by the well/);
    assert.ok(a.party.say('On my way.'));
    assert.equal(queue.at(-1).p.op, 'chat');
    a.party.receive(b.player, { op: 'leave', key });
    assert.equal(a.party.state().phase, 'alone');
  } finally {
    close();
  }
});
