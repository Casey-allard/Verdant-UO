import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createParty } from '../src/party.js';

test('browser Stitch modules match their pinned source digests', async () => {
  const root = new URL('../vendor/stitch/', import.meta.url);
  const pin = JSON.parse(await readFile(new URL('upstream.json', root)));
  for (const [path, expected] of Object.entries(pin.sha256)) {
    const bytes = await readFile(new URL(path, root));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), expected, path);
  }
});

test('party actions are bound to an accepted invitation, current route and one-use aid sequence', () => {
  const peer = { id: 'peer-a', name: 'Ivo', x: 2, y: 3 };
  const other = { ...peer, id: 'peer-b' };
  const key = crypto.randomUUID(),
    sent = [];
  let heals = 0;
  const party = createParty({
    available: () => [peer, other],
    local: () => ({ x: 3, y: 4 }),
    notice() {},
    send: (id, packet) => {
      sent.push({ id, packet });
      return true;
    },
    aid: () => {
      heals++;
      return { ok: true };
    },
  });
  try {
    party.receive(peer, { op: 'invite', key });
    party.receive(peer, { op: 'aid', key, seq: 1 });
    assert.equal(heals, 0);
    assert.equal(party.accept(), true);
    party.receive(peer, { op: 'joined', key });
    party.receive(other, { op: 'aid', key, seq: 1 });
    assert.equal(heals, 0);
    party.receive(peer, { op: 'aid', key, seq: 1 });
    party.receive(peer, { op: 'aid', key, seq: 1 });
    assert.equal(heals, 1);
    assert.equal(party.say('Meet at the pier.'), true);
    assert.equal(sent.at(-1).id, peer.id);
    party.drop(peer.id);
    party.receive(peer, { op: 'aid', key, seq: 2 });
    assert.equal(heals, 1);
  } finally {
    party.close();
  }
});
