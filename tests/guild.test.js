import test from 'node:test';
import assert from 'node:assert/strict';
import { createPrism } from '../vendor/stitch/src/prism-id.js';
import { createGuild } from '../src/guild.js';

async function network() {
  const nodes = {},
    packets = [];
  let now = Date.now();
  for (const name of ['Aster', 'Willow', 'Rowan']) {
    const profile = await createPrism(),
      character = { id: crypto.randomUUID(), name };
    const avatar = { id: profile.prism, characterId: character.id, name },
      db = new Map();
    const subject = {
      avatar,
      open: () =>
        createGuild({
          identity: profile.prism,
          character,
          device: async () => profile,
          now: () => now,
          storage: { getItem: (k) => db.get(k), setItem: (k, v) => db.set(k, v) },
          session: () => ({
            getPeers: () =>
              Object.values(nodes)
                .filter((p) => p.avatar.id !== avatar.id)
                .map((p) => p.avatar),
            guildSend(to, packet) {
              packets.push({ from: avatar, to, p: structuredClone(packet) });
              return true;
            },
          }),
        }),
    };
    nodes[name] = subject;
    subject.guild = subject.open();
  }
  async function flush() {
    while (packets.length) {
      const { from, to, p } = packets.shift();
      const receiver = Object.values(nodes).find((n) => n.avatar.id === to);
      assert.ok(receiver);
      await receiver.guild.receive(p, from);
    }
  }
  const { Aster: a, Willow: b, Rowan: c } = nodes;
  await Promise.all([a, b, c].map((n) => n.guild.ready));
  async function join() {
    assert.ok((await a.guild.invite(b.avatar.id)).ok);
    await flush();
    assert.ok(b.guild.state().invite);
    assert.ok((await b.guild.accept()).ok);
    await flush();
  }
  return { a, b, c, flush, join, packets, advance: (v) => (now += v) };
}

test('signed guild charter and voluntary enrollment survive reload; only members receive speech and the founder can revoke', async () => {
  const { a, b, c, flush, join } = await network();
  assert.ok((await a.guild.found('Shipwrights', 'Provide skiffs to the island.')).ok);
  await join();
  assert.equal(b.guild.state().charter.members.length, 2);
  b.guild.close();
  b.guild = b.open();
  await b.guild.ready;
  assert.equal(b.guild.state().charter.name, 'Shipwrights');
  assert.ok((await b.guild.speak('Meet at the eastern wharf.')).ok);
  await flush();
  assert.match(a.guild.state().messages.at(-1), /Willow.*wharf/);
  assert.equal(c.guild.state().messages.length, 0);
  assert.equal((await b.guild.remove(a.avatar.id)).ok, false);
  assert.ok((await a.guild.remove(b.avatar.id)).ok);
  await flush();
  assert.equal(b.guild.state().charter, null);
  assert.equal((await b.guild.speak('Hello')).ok, false);
  b.guild.close();
  b.guild = b.open();
  await b.guild.ready;
  assert.equal(b.guild.state().charter, null);
});

test('forged or expired invitations do not enroll; an unsolicited old charter cannot undo a resignation', async () => {
  const { a, b, flush, join, packets, advance } = await network();
  await a.guild.found('The Lantern', 'Keep watch.');
  await a.guild.invite(b.avatar.id);
  const original = packets.shift(),
    forged = structuredClone(original.p);
  forged.cert.proof.body.payload.name = 'Replaced';
  await b.guild.receive(forged, original.from);
  assert.equal(b.guild.state().invite, null);
  await b.guild.receive(original.p, original.from);
  advance(125000);
  assert.equal((await b.guild.accept()).ok, false);
  await join();
  await a.guild.touch();
  const old = packets.find((p) => p.p.op === 'charter').p;
  await flush();
  await b.guild.leave();
  await flush();
  assert.equal(b.guild.state().charter, null);
  await b.guild.receive(old, a.avatar);
  assert.equal(b.guild.state().charter, null);
  await a.guild.dissolve();
  assert.equal(a.guild.state().charter, null);
});

test('a returning member learns of a dismissal even after the founder dissolved that charter', async () => {
  const { a, b, flush, join, packets } = await network();
  await a.guild.found('Stonewrights', 'Build shelters.');
  await join();
  await a.guild.remove(b.avatar.id);
  packets.length = 0; // The member disconnected before the revised register arrived.
  await a.guild.dissolve();
  assert.equal(b.guild.state().charter.members.length, 2);
  b.guild.close();
  b.guild = b.open();
  await b.guild.ready;
  await b.guild.touch();
  await flush();
  assert.equal(b.guild.state().charter, null);
});
