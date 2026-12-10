import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game.js';
import { createBackup, openBackup } from '../src/backups.js';
import { validateCharacterRecord } from '../src/backup-record.js';
import {
  createPrism,
  createDevice,
  createLinkOffer,
  requestLink,
  linkCode,
  acceptLinkRequest,
  completeLink,
  kappa,
} from '../vendor/stitch/src/prism-id.js';

function storage() {
  const rows = new Map();
  return {
    getItem: (k) => rows.get(k) ?? null,
    setItem: (k, v) => rows.set(k, v),
    get length() {
      return rows.size;
    },
    key: (i) => [...rows.keys()][i],
  };
}

async function linkMember(session) {
  const device = await createDevice();
  const { offer, pending } = await createLinkOffer(session, { now: Date.now() });
  const request = await requestLink(device, offer);
  const accept = await acceptLinkRequest(session, pending, request, {
    now: Date.now(),
    confirmCode: await linkCode(offer.secret, device.record),
  });
  return completeLink(device, offer, accept.response);
}

test('a separate linked member restores an encrypted character after restarting its game', async () => {
  const first = await createPrism(),
    second = await linkMember(first);
  assert.notEqual(first.device.id, second.device.id);
  const game = createGame({ identity: first.prism, storage: storage() });
  const traveler = game.createCharacter({ name: 'Mira', template: 'mage' }).character;
  traveler.skills.Magery = 50.1;
  traveler.skillLocks = { Magery: 'locked' };
  traveler.bank.items.gem = 2;
  traveler.bank.gold = 41;
  traveler.frontier = { murders: 3, until: 0, detained: 0 };
  const record = game.backupRecord(first.prism, traveler.id);
  const archive = await createBackup(first, record);
  assert.deepEqual(Object.keys(JSON.parse(archive)).sort(), [
    'address',
    'format',
    'owner',
    'sealed',
    'version',
  ]);
  assert.doesNotMatch(archive, /Mira|"inventory"|"raw"|"keyring"/);
  const restored = await openBackup(second, archive);
  const disk = storage();
  const destination = createGame({ identity: second.prism, storage: disk });
  const observed = destination.previewRestore(second.prism, restored.record);
  assert.equal(observed.previousName, null);
  await destination.restoreRecord(second.prism, restored.record, observed);
  const restarted = createGame({ identity: second.prism, storage: disk });
  assert.equal(restarted.selectCharacter(traveler.id).ok, true);
  assert.equal(restarted.getState().character.bank.gold, 41);
  assert.equal(restarted.getState().character.frontier.murders, 3);
  assert.equal(restarted.getState().character.skills.Magery, 50.1);
  assert.deepEqual(restarted.getState().character.bank.items, { gem: 2 });
  assert.deepEqual(restarted.getState().character.skillLocks, { Magery: 'locked' });
  assert.throws(() => restarted.previewRestore(second.prism, record), /Character Hall/);

  const other = await createPrism();
  await assert.rejects(openBackup(other, archive), /Prism ID/);
  const changed = JSON.parse(archive);
  changed.sealed.ciphertext =
    (changed.sealed.ciphertext[0] === 'A' ? 'B' : 'A') + changed.sealed.ciphertext.slice(1);
  await assert.rejects(openBackup(first, JSON.stringify(changed)), /damaged/);
  changed.address = await kappa(changed.sealed);
  await assert.rejects(openBackup(first, JSON.stringify(changed)), /could not open/);
});

test('restore protects roster capacity, changed targets, other IDs and unconfirmed replacement', async () => {
  const id = 'member-one',
    disk = storage();
  const g = createGame({ identity: id, storage: disk });
  const c = g.createCharacter({ name: 'Corin', template: 'warrior' }).character;
  const record = g.backupRecord(id, c.id);
  const hall = createGame({ identity: id, storage: disk });
  const view = hall.previewRestore(id, record);
  assert.equal(view.previousName, 'Corin');
  await assert.rejects(hall.restoreRecord(id, record, view), /Confirm replacement/);
  const edited = structuredClone(record);
  edited.c.gold = 17;
  await hall.restoreRecord(id, edited, { ...view, replace: true });
  await assert.rejects(
    hall.restoreRecord(id, record, { ...view, replace: true }),
    /local character changed/,
  );
  assert.equal(hall.backupRecord(id, c.id).c.gold, 17);
  assert.throws(() => hall.previewRestore('different', record), /identity|Prism ID/);
  const duplicate = structuredClone(record);
  duplicate.c.id = 'another';
  assert.throws(() => hall.previewRestore(id, duplicate), /already has that name/);
  for (const name of ['Ira', 'Cyr', 'Cia', 'Dor'])
    assert.equal(hall.createCharacter({ name, template: 'ranger' }).ok, true);
  duplicate.c.name = 'Sixth';
  assert.throws(() => hall.previewRestore(id, duplicate), /five/);
  const volatile = createGame({ identity: id, storage: null });
  assert.throws(() => volatile.previewRestore(id, record), /persistent site storage/);
});

test('record validation refuses unsupported save versions, unrecognized fields, invalid balances and positions', () => {
  const owner = 'sample',
    g = createGame({ identity: owner, storage: storage() });
  const c = g.createCharacter({ name: 'Ed', template: 'warrior' }).character;
  const record = g.backupRecord(owner, c.id);
  for (const edit of [
    (r) => {
      r.v = 2;
    },
    (r) => {
      r.c.bank.items.fake = 1;
    },
    (r) => {
      r.c.gold = -1;
    },
    (r) => {
      r.c.skills.Mining = 100.4;
    },
    (r) => {
      r.c.x = -1;
    },
    (r) => {
      r.c.privateKeys = [];
    },
    (r) => {
      r.c.sealLedger = [{ wave: 'round', paid: 'yes', backlash: 0 }];
    },
    (r) => {
      r.c.equipment.weapon = 'ore';
    },
  ]) {
    const broken = structuredClone(record);
    edit(broken);
    assert.throws(() => validateCharacterRecord(broken), /Invalid saved/);
  }
});

test('portable archives retain marked locations and timed magic, and accept a gate that expired in storage', async () => {
  const session = await createPrism();
  const { MARKED_RUNES } = await import('../src/magery.js');
  const g = createGame({ identity: session.prism, storage: storage() });
  const c = g.createCharacter({ name: 'Len', template: 'mage' }).character;
  const rune = Object.values(MARKED_RUNES).find((r) => r.x !== c.x);
  c.selectedRune = rune.id;
  c.effects = { armorUntil: Date.now() + 5000 };
  c.gate = {
    id: 'way-1',
    from: { x: c.x, y: c.y },
    to: { x: rune.x, y: rune.y },
    until: Date.now() - 1000,
  };
  const record = g.backupRecord(session.prism, c.id);
  record.entities[0].effects = {
    frozenUntil: Date.now() + 500,
    blastAt: Date.now() + 1000,
    blastDamage: 20,
  };
  const saved = await openBackup(session, await createBackup(session, record));
  assert.deepEqual(saved.record.c.gate, c.gate);
  assert.equal(saved.record.c.selectedRune, c.selectedRune);
  assert.deepEqual(saved.record.entities[0].effects, record.entities[0].effects);
  for (const edit of [
    (r) => {
      r.c.effects.armorUntil = -1;
    },
    (r) => {
      r.c.gate.to = { x: 999, y: 1 };
    },
    (r) => {
      r.c.selectedRune = 'unknown-rune';
    },
    (r) => {
      r.entities[0].effects.blastDamage = 101;
    },
  ]) {
    const broken = structuredClone(record);
    edit(broken);
    assert.throws(() => validateCharacterRecord(broken), /Invalid saved/);
  }
});
