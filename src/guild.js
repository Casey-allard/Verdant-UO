import { isKappa, logFromRecords, signAction, verifyAction } from '../vendor/stitch/src/prism-id.js';
import { activeSession } from './prism-identity.js';

const AUDIENCE = 'urn:verdant-uo:greyhaven:guild:1';
const CHARTER = 'verdant-uo/guild-charter';
const JOIN = 'verdant-uo/guild-accept';
const LIFETIME = 120000;
const MAX_MEMBERS = 12;
const text = (v, n) => typeof v === 'string' && v.length > 0 && v.length <= n && !/[\x00-\x1f\x7f]/u.test(v);
const same = (a, b) => !!a && !!b && a.id === b.id && a.characterId === b.characterId;
const validMember = (m) => m && isKappa(m.id) && text(m.characterId, 80) && text(m.name, 48);
const member = (p) => ({ id: p.id, characterId: p.characterId, name: p.name });
const data = (certificate) => certificate?.proof?.body?.payload;
const result = (ok, message) => ({ ok, message });
const newer = (a, b) =>
  !b ||
  data(a).version > data(b).version ||
  (data(a).version === data(b).version && a.proof.signature > b.proof.signature);

async function authenticate(certificate, op, owner, now, historical = false) {
  const { proof, records } = certificate || {};
  if (
    !isKappa(owner) ||
    proof?.body?.prism !== owner ||
    proof.body.action !== op ||
    !Array.isArray(records) ||
    !records.length ||
    records.length > 32 ||
    !Number.isSafeInteger(proof.body.at) ||
    proof.body.at > now + 30000 ||
    JSON.stringify(certificate).length > 47000
  )
    return false;
  const log = await logFromRecords(records);
  return (
    await verifyAction(owner, log, proof, {
      audience: AUDIENCE,
      now: historical ? proof.body.at : now,
      window: historical ? 1 : LIFETIME,
    })
  ).allowed;
}

async function checkCharter(cert, now) {
  const r = data(cert);
  if (
    !r ||
    !text(r.guild, 80) ||
    !validMember(r.founder) ||
    !text(r.name, 40) ||
    !text(r.purpose, 180) ||
    !Number.isSafeInteger(r.version) ||
    r.version < 1 ||
    typeof r.dissolved !== 'boolean' ||
    !Array.isArray(r.members) ||
    r.members.length > MAX_MEMBERS ||
    !r.members.every(validMember) ||
    new Set(r.members.map((m) => m.id)).size !== r.members.length ||
    (r.dissolved ? r.members.length !== 0 : !r.members.some((m) => same(m, r.founder)))
  )
    return false;
  return authenticate(cert, CHARTER, r.founder.id, now, true);
}

export function createGuild({
  identity,
  character,
  session,
  device = activeSession,
  storage = globalThis.localStorage,
  now = Date.now,
}) {
  const me = {
    id: typeof identity === 'string' ? identity : identity?.id,
    characterId: character.id,
    name: character.name,
  };
  const prefix = 'verdant-uo:guild:1:' + me.id + ':' + encodeURIComponent(me.characterId) + ':';
  const outgoing = new Map(),
    seenPeers = new Set(),
    listeners = new Set(),
    chat = [];
  let current = null,
    invite = null,
    expecting = null,
    closed = false;
  const read = (k) => {
    try {
      return JSON.parse(storage?.getItem(prefix + k) || 'null');
    } catch {
      return null;
    }
  };
  const write = (k, v) => storage?.setItem(prefix + k, JSON.stringify(v));
  const doc = () => data(current) || null;
  const peers = () => session()?.getPeers?.() || [];
  const send = (id, p) => !!session()?.guildSend?.(id, p);
  const notify = () => {
    for (const f of listeners) f();
  };
  function note(message) {
    chat.push(message);
    if (chat.length > 35) chat.shift();
    notify();
  }
  function remember(cert) {
    const r = data(cert);
    if (same(r.founder, me)) write('record:' + r.guild, cert);
    const staying = !r.dissolved && r.members.some((m) => same(m, me));
    if (!staying || doc()?.guild !== r.guild) chat.length = 0;
    current = staying ? cert : null;
    write('current', current);
    expecting = null;
    write('expecting', null);
    invite = null;
    notify();
  }
  let serial = (async () => {
    const held = read('current');
    if (held && (await checkCharter(held, now())) && data(held).members.some((m) => same(m, me)))
      current = held;
    const draft = read('expecting');
    if (draft?.expires > now() && text(draft.guild, 80) && isKappa(draft.owner)) expecting = draft;
    notify();
  })().catch(() => {});
  function queue(work) {
    const task = serial.then(() => (closed ? result(false, 'This character has left the realm.') : work()));
    serial = task.catch(() => {});
    return task.catch((e) => result(false, e.message || 'The guild change could not be recorded.'));
  }
  async function sign(action, payload) {
    const s = await device();
    if (!s || s.prism !== me.id) throw Error('Select this character’s PRISM ID to sign a guild record.');
    const cert = {
      proof: await signAction(s, action, payload, { audience: AUDIENCE, now: now() }),
      records: [...s.log.values()],
    };
    if (JSON.stringify(cert).length > 47000)
      throw Error('The identity record exceeds the guild transport limit.');
    return cert;
  }
  function sendMembers(packet, list) {
    for (const p of peers()) if (list.some((m) => same(m, p))) send(p.id, packet);
  }
  async function update(r, prior = []) {
    const cert = await sign(CHARTER, r);
    if (closed) return result(false, 'This character has left the realm.');
    remember(cert);
    sendMembers({ op: 'charter', cert }, [...r.members, ...prior]);
    return result(true, 'Charter recorded.');
  }
  function found(name, purpose) {
    return queue(async () => {
      name = name?.trim();
      purpose = purpose?.trim();
      if (current || expecting?.expires > now() || !text(name, 40) || !text(purpose, 180))
        return result(false, 'Enter a guild name and a charter purpose.');
      return update({
        guild: crypto.randomUUID(),
        version: 1,
        founder: me,
        name,
        purpose,
        members: [me],
        dissolved: false,
      });
    });
  }
  function invitePeer(id) {
    return queue(() => {
      const p = peers().find((p) => p.id === id),
        r = doc();
      if (
        !r ||
        !same(r.founder, me) ||
        !validMember(p) ||
        r.members.some((m) => m.id === id) ||
        r.members.length >= MAX_MEMBERS
      )
        return result(false, 'Only the founder can invite eligible travelers into an open seat.');
      const ticket = {
        op: 'invite',
        cert: current,
        target: p.characterId,
        token: crypto.randomUUID(),
        expires: now() + LIFETIME,
      };
      if (!send(id, ticket)) return result(false, 'The traveler is no longer connected.');
      outgoing.set(id, { token: ticket.token, expires: ticket.expires, member: member(p) });
      return result(true, 'Invitation sent to ' + p.name + '.');
    });
  }
  function accept() {
    return queue(async () => {
      if (current || expecting?.expires > now() || !invite || invite.expires < now())
        return result(false, 'The invitation has expired.');
      const r = data(invite.cert);
      const payload = { guild: r.guild, owner: r.founder.id, token: invite.token, member: me };
      const cert = await sign(JOIN, payload);
      expecting = { guild: r.guild, owner: r.founder.id, expires: invite.expires };
      write('expecting', expecting);
      if (!send(r.founder.id, { op: 'accept', cert }))
        return result(false, 'The founder must be connected to admit you.');
      notify();
      return result(true, 'Waiting for the signed membership register.');
    });
  }
  function remove(id) {
    return queue(async () => {
      const r = doc(),
        subject = r?.members.find((m) => m.id === id);
      if (!r || !same(r.founder, me) || !subject || same(subject, me))
        return result(false, 'Only the founder may dismiss another member.');
      return update({ ...r, version: r.version + 1, members: r.members.filter((m) => m.id !== id) }, [
        subject,
      ]);
    });
  }
  function leave() {
    return queue(() => {
      const r = doc();
      if (!r || same(r.founder, me)) return result(false, 'Founders may dissolve their guild.');
      if (!send(r.founder.id, { op: 'leave', guild: r.guild, characterId: me.characterId }))
        return result(false, 'The founder must be connected to record a resignation.');
      return result(true, 'Resignation sent to the founder.');
    });
  }
  function dissolve() {
    return queue(async () => {
      const r = doc();
      if (!r || !same(r.founder, me)) return result(false, 'Only the founder can dissolve the guild.');
      return update({ ...r, dissolved: true, version: r.version + 1, members: [] }, r.members);
    });
  }
  function speak(words) {
    return queue(() => {
      words = words?.trim();
      const r = doc();
      if (!r || !text(words, 240)) return result(false, 'Enter 1–240 characters.');
      const list = peers().filter((p) => r.members.some((m) => same(m, p)));
      if (!list.length) return result(false, 'No other guild members are connected.');
      sendMembers({ op: 'speech', guild: r.guild, version: r.version, text: words }, list);
      note(me.name + ' · ' + words);
      return result(true, 'Delivered to connected guild members.');
    });
  }
  function receive(packet, sender) {
    return queue(async () => {
      if (!packet || !validMember(sender) || !peers().some((p) => same(p, sender))) return;
      const r = doc(),
        { op, cert } = packet;
      if (op === 'invite') {
        if (
          current ||
          expecting?.expires > now() ||
          packet.target !== me.characterId ||
          !text(packet.token, 80) ||
          !Number.isSafeInteger(packet.expires) ||
          packet.expires <= now() ||
          packet.expires > now() + LIFETIME + 30000 ||
          !same(data(cert)?.founder, sender) ||
          !(await checkCharter(cert, now())) ||
          data(cert).dissolved
        )
          return;
        invite = packet;
        notify();
      } else if (op === 'accept') {
        const ticket = outgoing.get(sender.id),
          p = data(cert);
        if (
          !r ||
          !same(r.founder, me) ||
          !ticket ||
          ticket.expires < now() ||
          !same(ticket.member, sender) ||
          !same(p?.member, sender) ||
          p.guild !== r.guild ||
          p.owner !== me.id ||
          p.token !== ticket.token ||
          r.members.some((m) => m.id === sender.id) ||
          r.members.length >= MAX_MEMBERS ||
          !(await authenticate(cert, JOIN, sender.id, now()))
        )
          return;
        outgoing.delete(sender.id);
        await update({ ...r, version: r.version + 1, members: [...r.members, member(sender)] });
      } else if (op === 'charter') {
        const next = data(cert);
        const matching =
          next &&
          ((r && next.guild === r.guild && same(next.founder, r.founder)) ||
            (!r &&
              expecting?.guild === next.guild &&
              expecting.owner === next.founder?.id &&
              expecting.expires > now()));
        if (!matching || !newer(cert, current) || !(await checkCharter(cert, now()))) return;
        remember(cert);
      } else if (op === 'sync' && text(packet.guild, 80)) {
        const held = r?.guild === packet.guild ? current : read('record:' + packet.guild);
        if (held && same(data(held).founder, me)) send(sender.id, { op: 'charter', cert: held });
      } else if (
        op === 'leave' &&
        r?.guild === packet.guild &&
        same(r.founder, me) &&
        sender.characterId === packet.characterId &&
        r.members.some((m) => same(m, sender)) &&
        !same(sender, me)
      ) {
        await update({ ...r, version: r.version + 1, members: r.members.filter((m) => !same(m, sender)) }, [
          sender,
        ]);
      } else if (
        op === 'speech' &&
        r?.guild === packet.guild &&
        r.version === packet.version &&
        r.members.some((m) => same(m, sender)) &&
        text(packet.text, 240)
      )
        note(sender.name + ' · ' + packet.text);
    });
  }
  function touch() {
    return queue(() => {
      const ps = peers(),
        ids = new Set(ps.map((p) => p.id + ':' + p.characterId)),
        r = doc();
      for (const old of seenPeers) if (!ids.has(old)) seenPeers.delete(old);
      for (const p of ps) {
        const k = p.id + ':' + p.characterId;
        if (seenPeers.has(k)) continue;
        seenPeers.add(k);
        if (same(r?.founder, p)) send(p.id, { op: 'sync', guild: r.guild });
        else if (r?.members.some((m) => same(m, p))) send(p.id, { op: 'charter', cert: current });
        if (expecting?.owner === p.id) send(p.id, { op: 'sync', guild: expecting.guild });
      }
      notify();
    });
  }
  return {
    ready: serial,
    found,
    invite: invitePeer,
    accept,
    remove,
    leave,
    dissolve,
    speak,
    receive,
    touch,
    decline() {
      if (expecting?.expires > now()) return result(false, 'Your signed acceptance is pending.');
      invite = null;
      expecting = null;
      write('expecting', null);
      notify();
      return result(true, 'Invitation declined.');
    },
    state: () => ({
      charter: doc(),
      founder: same(doc()?.founder, me),
      invite: invite && invite.expires > now() ? data(invite.cert) : null,
      pending: expecting?.expires > now(),
      peers: peers(),
      messages: [...chat],
    }),
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    close() {
      closed = true;
      listeners.clear();
      outgoing.clear();
    },
  };
}
