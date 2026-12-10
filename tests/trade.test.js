import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game.js';
import { createTrade } from '../src/trade.js';
import { portableExchanges } from '../src/trade-record.js';

function exchange() {
  let clock = 100000;
  const queue = [],
    clients = {};
  const sender = (x) => ({
    id: x.id,
    characterId: x.c.id,
    name: x.c.name,
    x: x.c.x,
    y: x.c.y,
    dead: x.c.dead,
  });
  function connect(id) {
    const other = id === 'alice' ? 'bob' : 'alice';
    const old = clients[id],
      data = old?.data || new Map();
    const storage = {
      getItem: (k) => data.get(k),
      setItem: (k, v) => {
        if (storage.full) throw Error('Quota');
        data.set(k, v);
      },
    };
    const g = createGame({ identity: id, storage, now: () => clock });
    if (old) g.selectCharacter(old.c.id);
    else g.createCharacter({ name: id });
    const t = createTrade(g, {
      now: () => clock,
      send: (to, m) => {
        queue.push({ from: id, to, msg: structuredClone(m) });
        return true;
      },
    });
    clients[id] = { id, g, t, data, storage, c: g.getState().character };
    if (clients[other]) presence();
    return clients[id];
  }
  function presence() {
    clock += 2000;
    for (const c of Object.values(clients))
      c.t.updatePeers(
        Object.values(clients)
          .filter((x) => x !== c)
          .map(sender),
      );
  }
  function deliver(packet) {
    clients[packet.to].t.receive(packet.msg, sender(clients[packet.from]));
  }
  function flush(stop) {
    let calls = 0;
    while (queue.length) {
      const p = queue.shift();
      if (stop?.(p)) return p;
      deliver(p);
      assert.ok(calls++ < 60, 'exchange must converge');
    }
  }
  connect('alice');
  connect('bob');
  function agreed() {
    const a = clients.alice,
      b = clients.bob;
    assert.ok(a.t.invite('bob').ok);
    flush();
    assert.ok(b.t.join().ok);
    flush();
    assert.ok(a.t.offer('gold', 8).ok);
    flush();
    assert.ok(b.t.offer('bread', 2).ok);
    flush();
  }
  return { clients, queue, flush, deliver, presence, connect, agreed };
}

test('two participants reserve goods, revise terms, and settle exactly once', () => {
  const s = exchange(),
    { alice: a, bob: b } = s.clients;
  s.agreed();
  assert.equal(a.c.gold, 27);
  assert.equal(b.c.inventory.bread, undefined);
  assert.ok(a.t.accept().ok);
  s.flush();
  assert.ok(b.t.offer('bandage', 1).ok);
  s.flush();
  assert.equal(b.c.inventory.bread, 2);
  assert.equal(b.c.inventory.bandage, 2);
  assert.equal(a.t.state().trade.accepted, null);
  assert.equal(b.t.state().trade.peerAccepted, null);
  assert.ok(a.t.accept().ok);
  s.flush();
  assert.ok(b.t.accept().ok);
  const commit = s.flush((p) => p.msg.type === 'decision' && p.msg.outcome === 'committed');
  assert.ok(commit);
  s.deliver(commit);
  s.deliver(commit);
  s.flush();
  assert.equal(a.c.inventory.bandage, 4);
  assert.equal(a.c.gold, 27);
  assert.equal(b.c.gold, 43);
  assert.equal(b.c.inventory.bandage, 2);
  assert.ok(portableExchanges(a.c.exchanges));
  assert.ok(portableExchanges(b.c.exchanges));
  assert.equal(a.c.exchanges[0].phase, 'committed');
});

test('canceling before both accept returns escrow without duplicating gold or goods', () => {
  const s = exchange(),
    { alice: a, bob: b } = s.clients;
  s.agreed();
  assert.equal(b.t.offer('bandage', 100).ok, false);
  assert.equal(b.t.state().trade.offer.item, 'bread');
  assert.ok(a.t.accept().ok);
  s.flush();
  assert.ok(b.t.cancel().ok);
  s.flush();
  assert.equal(a.c.gold, 35);
  assert.equal(b.c.inventory.bread, 2);
  assert.equal(a.c.exchanges[0].phase, 'aborted');
  assert.ok(portableExchanges(a.c.exchanges));
  assert.equal(b.t.cancel().ok, false);
});

test('a prepared guest and a committed steward recover a lost decision after both reload', () => {
  const s = exchange();
  let { alice: a, bob: b } = s.clients;
  s.agreed();
  a.t.accept();
  s.flush();
  b.t.accept();
  const dropped = s.flush((p) => p.msg.type === 'decision' && p.msg.outcome === 'committed');
  assert.ok(dropped);
  s.queue.length = 0;
  assert.equal(b.c.exchanges[0].phase, 'prepared');
  assert.equal(a.c.exchanges[0].phase, 'committed');
  assert.throws(() => b.g.backupRecord('bob', b.c.id), /outstanding player trades/);
  assert.equal(b.g.removeCharacter(b.c.id), false);
  assert.equal(b.t.cancel().ok, true);
  s.queue.length = 0;
  assert.equal(b.c.inventory.bread, undefined);
  a = s.connect('alice');
  b = s.connect('bob');
  s.presence();
  s.flush();
  assert.equal(a.c.inventory.bread, 4);
  assert.equal(b.c.gold, 43);
  assert.ok(portableExchanges(a.c.exchanges));
  assert.ok(portableExchanges(b.c.exchanges));
  s.deliver(dropped);
  s.flush();
  assert.equal(b.c.gold, 43);
});

test('a failed durable reservation preserves the previous escrow and refuses the proposal', () => {
  const s = exchange(),
    { alice: a } = s.clients;
  s.agreed();
  const last = structuredClone(a.t.state().trade);
  a.storage.full = true;
  assert.equal(a.t.offer('gold', 12).ok, false);
  assert.equal(a.c.gold, 27);
  assert.deepEqual(a.t.state().trade, last);
  assert.equal(s.queue.length, 0);
  const back = s.connect('alice');
  assert.equal(back.c.gold, 27);
  assert.equal(back.t.state().trade.offer.qty, 8);
});

test('forged decisions, wrong character, distant acceptance and pretrade restore are rejected', () => {
  const s = exchange(),
    { alice: a, bob: b } = s.clients;
  const original = a.g.backupRecord('alice', a.c.id);
  s.agreed();
  const t = b.t.state().trade;
  const spoof = {
    v: 1,
    type: 'decision',
    tradeId: t.id,
    fromChar: a.c.id,
    toChar: b.c.id,
    outcome: 'committed',
    token: '1/1',
  };
  b.t.receive(spoof, { id: 'other', characterId: a.c.id });
  b.t.receive(spoof, { id: 'alice', characterId: a.c.id });
  assert.equal(b.c.gold, 35);
  b.c.x += 4;
  s.presence();
  s.flush();
  assert.equal(a.t.accept().ok, false);
  a.t.cancel();
  s.flush();
  a.g.createCharacter({ name: 'temporary' });
  assert.throws(() => a.g.previewRestore('alice', original), /newer player trade/);
});
