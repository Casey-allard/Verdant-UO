import { WebRtcTransportNode } from '../vendor/stitch/src/layer5-transport/index.js';
import { ResourceAdmission } from '../vendor/stitch/src/layer2-schedulers/policy.js';
import { isKappa, logFromRecords, signAction, verifyAction } from '../vendor/stitch/src/prism-id.js';
import { validChronicle } from './chronicle.js';
import { configuredIce } from './ice-settings.js';
import { configuredDiscovery, OperatorDiscoveryTransport } from './discovery.js';
import { retainStitchSubscription } from './relay-reconnect.js';
import { readGate } from './magery.js';
import { sectorOf } from './kernel.js';
import { WORLD_SIZE } from './map.js';
import { createParty } from './party.js';
import { loadOrCreateSession } from './prism-identity.js';

const CHANNEL = 'verdant-uo-greyhaven-v2';
const ACTION = 'verdant-uo/join-shard';
const AUDIENCE = 'urn:verdant-uo:greyhaven:1';
const PROTOCOL = 'verdant-uo/shard/2';
// Reserve headroom under Stitch’s 512 KiB application-message limit for the chronicle.
const MAX_WORLD_BYTES = 400 * 1024;
const encoder = new TextEncoder();
const MAX_PEERS = 16;
const HEARING_TILES = 12;

export async function getPrismIdentity() {
  const { prism } = await loadOrCreateSession();
  return { id: prism };
}

function plainText(value, limit) {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    value.length <= limit &&
    !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value)
  );
}

function tile(value) {
  return Number.isSafeInteger(value) && value >= 0 && value < WORLD_SIZE;
}
function vitality(value) {
  return Number.isSafeInteger(value) && value >= 0 && value <= 4095;
}
function sameSector(a, b) {
  return a && b && sectorOf(a.x) === sectorOf(b.x) && sectorOf(a.y) === sectorOf(b.y);
}
function areaOfInterest(a, b) {
  return (
    a &&
    b &&
    Math.abs(sectorOf(a.x) - sectorOf(b.x)) <= 1 &&
    Math.abs(sectorOf(a.y) - sectorOf(b.y)) <= 1
  );
}
function packetBytes(value) {
  return encoder.encode(JSON.stringify(value)).length;
}
export function invitedSteward() {
  const id = new URL(location.href).searchParams.get('steward');
  if (id !== null && !isKappa(id))
    throw new Error('This realm invitation contains an invalid steward ID.');
  return id;
}

function avatar(value) {
  if (!value || !plainText(value.name, 48) || !tile(value.x) || !tile(value.y)) return null;
  return {
    name: value.name,
    x: value.x,
    y: value.y,
    sailing: value.sailing === true,
    transit: value.transit === true,
    gate: readGate(value.gate),
    color: typeof value.color === 'string' && /^#[0-9a-f]{6}$/i.test(value.color) ? value.color : null,
    characterId: plainText(value.characterId, 80) ? value.characterId : null,
    dead: value.dead === true,
    hp: vitality(value.hp) ? value.hp : null,
    maxHp: vitality(value.maxHp) ? value.maxHp : null,
    profession: plainText(value.profession, 48) ? value.profession : 'Adventurer',
  };
}

function sameGate(left, right) {
  return (
    left === right ||
    Boolean(
      left &&
        right &&
        left.id === right.id &&
        left.until === right.until &&
        left.from.x === right.from.x &&
        left.from.y === right.from.y &&
        left.to.x === right.to.x &&
        left.to.y === right.to.y,
    )
  );
}

function validTrade(packet, senderChar, recipientChar) {
  return (
    packet &&
    packet.v === 1 &&
    plainText(packet.type, 48) &&
    plainText(packet.tradeId, 100) &&
    plainText(packet.fromChar, 80) &&
    plainText(packet.toChar, 80) &&
    packet.fromChar === senderChar &&
    packet.toChar === recipientChar &&
    new TextEncoder().encode(JSON.stringify(packet)).length <= 2500
  );
}

function worldIntentPacket(value) {
  if (!value || !plainText(value.requestId, 80)) return null;
  const { kind, id, requestId, wave, beat, style } = value;
  if (kind === 'cottage') {
    const { op, x, y, guest, revision } = value;
    if (!tile(x) || !tile(y)) return null;
    if (op === 'register') return { kind, op, x, y, requestId };
    if (
      (op === 'grant' || op === 'revoke') &&
      isKappa(guest) &&
      Number.isSafeInteger(revision) &&
      revision > 0
    )
      return { kind, op, x, y, guest, revision, requestId };
    return null;
  }
  if (!plainText(id, 96)) return null;
  if (kind === 'harvest') return { kind, id, requestId };
  if (!plainText(wave, 80) || !Number.isSafeInteger(beat) || beat < 1 || beat > 128) return null;
  if ((kind === 'sentinel-strike' && id === 'tideglass-sentinel') || kind === 'expedition')
    return { kind, id, requestId, wave, beat };
  if (kind === 'hunt-strike' && ['melee', 'bow', 'spell'].includes(style))
    return { kind, id, requestId, wave, beat, style };
  return null;
}

// A new bounded traffic allowance starts every 5 seconds. Each upstream queue
// keeps its original epoch deadline, including while an SCTP send is pending.
class ShardAdmission {
  clock = () => Math.floor(performance.now());
  ledger = null;
  until = 0;
  get state() {
    return this.ledger?.state;
  }
  reserve(kind, amount) {
    const now = this.clock();
    if (now >= this.until || !this.ledger) {
      this.ledger = new ResourceAdmission({
        durationMs: 5000,
        maxActions: 512,
        clock: this.clock,
        limit: {
          requests: 1024,
          transferBytes: 4 * 1024 * 1024,
          storageBytes: 2 * 1024 * 1024,
          computeSteps: 8 * 1024 * 1024,
        },
      });
      this.until = this.ledger.state.endMs;
    }
    return this.ledger.reserve(kind, amount);
  }
}

export async function joinShard({
  character,
  onPresence = () => {},
  onChat = () => {},
  onStatus = () => {},
  onAuthority = () => {},
  getWorld,
  onWorld = () => {},
  onWorldIntent = () => {},
  onFrontier = () => {},
  onTrade = () => {},
  onGuild = () => {},
  steward = invitedSteward(),
  service = false,
  getChronicle,
  onRealm = () => {},
  onPartyNotice = () => {},
  onPartyAid = () => {},
  publicSignaling = true,
  discoveryUrl = configuredDiscovery(),
  room = null,
  iceServers = configuredIce(),
} = {}) {
  if (!globalThis.RTCPeerConnection || !globalThis.crypto?.subtle) {
    throw new Error('Stitch needs a secure browser with WebRTC support.');
  }
  let self = service ? null : avatar(character);
  if (!service && !self) throw new Error('Choose a character before joining the shard.');
  const session = await loadOrCreateSession();
  if (steward !== null && !isKappa(steward)) throw new Error('Invalid steward identity.');
  if (service !== (session.prism === steward))
    throw new Error('A durable realm needs its pinned operator device to host it.');
  if (room !== null && (typeof room !== 'string' || !/^[a-z0-9-]{1,40}$/.test(room) || steward))
    throw new Error('Invalid meeting room.');
  const audience = steward ? AUDIENCE + '/' + steward : room ? AUDIENCE + '/room/' + room : AUDIENCE;
  const channel = steward ? 'vuo2-' + steward.slice(7, 47) : room ? 'vuo2-room-' + room : CHANNEL;
  const peers = new Map();
  const joinedAt = Date.now();
  let closed = false,
    leader = steward || session.prism,
    relay = 'connecting';
  let lastStatus = '',
    dirty = false;
  let interestChanged = false,
    chronicle = null,
    pendingIntents = 0;
  let intentTail = Promise.resolve();
  let lastRefusal = null;
  const options = {
    channelKey: channel,
    peerId: crypto.randomUUID(),
    publicSignaling,
    iceServers,
    publicRelayConsent: () => false,
    admission: new ShardAdmission(),
    onEvent: event,
  };
  const mesh =
    publicSignaling && discoveryUrl
      ? new OperatorDiscoveryTransport(options, discoveryUrl)
      : new WebRtcTransportNode(options);
  mesh.maxPeers = MAX_PEERS;
  const current = (peer) => !closed && peers.get(peer.route) === peer;
  const verified = () => [...peers.values()].filter((p) => p.id);
  const party = createParty({
    available: () =>
      verified()
        .filter((p) => !p.service && p.avatar)
        .map((p) => ({ ...p.avatar, id: p.id })),
    local: () => ({ ...self, id: session.prism }),
    notice: onPartyNotice,
    aid: onPartyAid,
    send(id, packet) {
      const p = verified().find((p) => p.id === id);
      if (!p) return false;
      if (packet.op === 'aid' || packet.op === 'rally') send(p.route, 'presence', { avatar: self });
      return send(p.route, 'party', { value: packet });
    },
  });
  const players = () => verified().filter((p) => !p.service && p.avatar);
  const roster = () => players().map((p) => ({ ...p.avatar, id: p.id }));
  function status() {
    const count = verified().filter((p) => !p.service).length;
    if (steward) {
      const online = service || verified().some((p) => p.service && p.id === steward);
      const state = online ? 'connected' : relay === 'unavailable' ? 'degraded' : 'discovering';
      const detail = online
        ? 'Persistent realm · ' +
          count +
          ' fellow traveller' +
          (count === 1 ? '' : 's') +
          (relay === 'unavailable' ? ' · discovery unavailable' : '')
        : relay === 'unavailable'
          ? 'Discovery unavailable · steward offline'
          : 'Waiting for the pinned realm steward';
      if (detail !== lastStatus) {
        lastStatus = detail;
        onStatus({ state, detail, steward, durable: online, signaling: relay });
      }
      return;
    }
    const state = count ? 'connected' : relay === 'unavailable' ? 'degraded' : 'discovering';
    const detail = count
      ? `Connected to ${count} traveller${count === 1 ? '' : 's'}` +
        (relay === 'unavailable' ? ' · discovery unavailable' : '')
      : relay === 'unavailable'
        ? (discoveryUrl ? 'Operator discovery unavailable' : 'Public discovery unavailable') +
          ' · local play continues'
        : relay === 'ready'
          ? discoveryUrl
            ? 'Listening for travellers via ' + new URL(discoveryUrl).host
            : 'Listening for travellers on Stitch'
          : 'Searching for travellers';
    if (detail === lastStatus) return;
    lastStatus = detail;
    onStatus({ state, detail });
  }
  function presence() {
    party.touch();
    onPresence(
      players()
        .filter((p) => areaOfInterest(self, p.avatar))
        .map((p) => ({ ...p.avatar, id: p.id })),
    );
  }
  function elect() {
    const candidates = [{ id: session.prism, joinedAt }, ...verified()];
    // Prefer an incumbent to avoid replacing a populated shard with a new
    // traveller’s empty map. Genesis digest breaks same-millisecond ties.
    candidates.sort((a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id, 'en'));
    const next = steward || candidates[0].id;
    if (next !== leader) {
      leader = next;
      for (const peer of verified()) delete peer.worldImage;
      onAuthority(leader === session.prism);
    }
    status();
  }
  function send(route, type, data = {}) {
    if (closed) return false;
    try {
      if (mesh.sendToPeer(route, { protocol: PROTOCOL, type, ...data })) return true;
      lastRefusal = { type, reason: 'channel-not-open', at: Date.now() };
    } catch (error) {
      lastRefusal = { type, reason: error.code || 'transport-admission', at: Date.now() };
    }
    return false;
  }
  function hears(other) {
    return (
      self && other && Math.max(Math.abs(self.x - other.x), Math.abs(self.y - other.y)) <= HEARING_TILES
    );
  }
  function world(force = false, recipient = null) {
    const destinations = recipient ? [recipient] : verified();
    if (leader !== session.prism || !getWorld || !destinations.length) return;
    const value = getWorld();
    const bytes = JSON.stringify(value);
    if (!bytes || encoder.encode(bytes).length > MAX_WORLD_BYTES) {
      onStatus({
        state: 'degraded',
        detail: 'Shared world exceeds the current network snapshot limit.',
      });
      return;
    }
    const summary = service ? getChronicle?.() : null;
    const revision = summary?.revision ?? null;
    // An accepted send for one peer cannot acknowledge another peer's queue.
    // Retry lagging peers first when an epoch or SCTP back-pressure clears.
    destinations.sort((a, b) => (a.worldAt || 0) - (b.worldAt || 0));
    for (const p of destinations) {
      if (!force && p.worldImage === bytes && p.worldRevision === revision) continue;
      if (send(p.route, 'world', { value, chronicle: summary ?? null })) {
        p.worldImage = bytes;
        p.worldRevision = revision;
        p.worldAt = performance.now();
      }
    }
  }
  function drop(route) {
    const peer = peers.get(route);
    if (!peer) return;
    peers.delete(route);
    clearTimeout(peer.timeout);
    if (peer.id) {
      party.drop(peer.id);
      elect();
      presence();
    }
  }
  function disconnect(peer) {
    drop(peer.route);
    mesh.peers.get(peer.route)?.dc?.close();
  }
  function open(route) {
    if (peers.has(route)) return peers.get(route);
    if (peers.size >= MAX_PEERS) return null;
    const peer = {
      route,
      id: null,
      challenge: crypto.randomUUID(),
      answered: false,
      checking: false,
      avatar: null,
      windowStart: 0,
      count: 0,
      lastChat: 0,
    };
    peers.set(route, peer);
    peer.timeout = setTimeout(() => {
      if (current(peer) && !peer.id) disconnect(peer);
    }, 20000);
    send(route, 'challenge', { nonce: peer.challenge });
    return peer;
  }
  async function receive(route, m) {
    if (closed || m?.protocol !== PROTOCOL) return;
    const peer = peers.get(route) || open(route);
    if (!peer) return;
    const now = performance.now();
    if (now - peer.windowStart >= 1000) {
      peer.count = 0;
      peer.windowStart = now;
    }
    if (++peer.count > 48) return;
    if (m.type === 'challenge') {
      if (peer.answered || typeof m.nonce !== 'string' || !/^[\da-f-]{36}$/i.test(m.nonce)) return;
      peer.answered = true;
      const proof = await signAction(
        session,
        ACTION,
        { nonce: m.nonce, from: mesh.routingPeerId, to: route, joinedAt, service, steward },
        { now: Date.now(), audience },
      );
      if (current(peer)) send(route, 'identity', { records: [...session.log.values()], proof });
      return;
    }
    if (m.type === 'identity') {
      if (peer.id || peer.checking) return;
      peer.checking = true;
      const body = m.proof?.body,
        p = body?.payload;
      if (
        !isKappa(body?.prism) ||
        body.prism === session.prism ||
        body.action !== ACTION ||
        p?.nonce !== peer.challenge ||
        p.steward !== steward ||
        p.service !== (body.prism === steward) ||
        p.from !== route ||
        p.to !== mesh.routingPeerId ||
        !Array.isArray(m.records) ||
        !m.records.length ||
        m.records.length > 32 ||
        JSON.stringify(m).length > 131072
      )
        return disconnect(peer);
      if (!Number.isSafeInteger(p.joinedAt) || p.joinedAt < 1 || p.joinedAt > Date.now() + 60000)
        return disconnect(peer);
      // The custody JSON reader produces null-prototype dictionaries. The
      // Prism canonical encoder requires ordinary JSON objects.
      const evidence = structuredClone({ records: m.records, proof: m.proof });
      const log = await logFromRecords(evidence.records);
      const decision = await verifyAction(body.prism, log, evidence.proof, {
        audience,
        now: Date.now(),
        window: 60000,
      });
      if (!current(peer)) return;
      if (!decision.allowed || verified().some((other) => other.id === body.prism))
        return disconnect(peer);
      peer.id = body.prism;
      peer.service = p.service;
      peer.joinedAt = p.joinedAt;
      clearTimeout(peer.timeout);
      elect();
      send(route, 'ready');
      if (self) send(route, 'presence', { avatar: self });
      world(true, peer);
      return;
    }
    if (!peer.id) return;
    if (m.type === 'ready') {
      if (self) send(route, 'presence', { avatar: self });
      world(true, peer);
    } else if (m.type === 'presence' && !peer.service) {
      const next = avatar(m.avatar);
      if (next) {
        peer.avatar = next;
        presence();
      }
    } else if (
      m.type === 'trade' &&
      peer.avatar &&
      self &&
      validTrade(m.value, peer.avatar.characterId, self.characterId)
    ) {
      if (now - (peer.tradeAt || 0) >= 1000) {
        peer.tradeAt = now;
        peer.tradeCount = 0;
      }
      peer.tradeCount = (peer.tradeCount || 0) + 1;
      if (peer.tradeCount <= 12) onTrade(structuredClone(m.value), { ...peer.avatar, id: peer.id });
    } else if (
      m.type === 'guild' &&
      !service &&
      peer.avatar &&
      m.value &&
      typeof m.value === 'object' &&
      !Array.isArray(m.value) &&
      packetBytes(m.value) <= 49152
    ) {
      if (now - (peer.guildAt || 0) >= 1000) {
        peer.guildAt = now;
        peer.guildCount = 0;
      }
      peer.guildCount = (peer.guildCount || 0) + 1;
      if (peer.guildCount <= 8) onGuild(structuredClone(m.value), { ...peer.avatar, id: peer.id });
    } else if (
      m.type === 'frontier' &&
      peer.avatar &&
      m.value &&
      typeof m.value === 'object' &&
      !Array.isArray(m.value) &&
      JSON.stringify(m.value).length <= 8192
    ) {
      if (now - (peer.frontierAt || 0) >= 1000) {
        peer.frontierAt = now;
        peer.frontierCount = 0;
      }
      peer.frontierCount = (peer.frontierCount || 0) + 1;
      if (peer.frontierCount <= 10)
        onFrontier(peer.id, structuredClone(m.value), { ...peer.avatar, id: peer.id });
    } else if (m.type === 'party' && !service && peer.avatar) {
      const from = { ...peer.avatar, id: peer.id, nextInvite: peer.nextInvite };
      party.receive(from, m.value);
      peer.nextInvite = from.nextInvite;
    } else if (
      m.type === 'say' &&
      hears(peer.avatar) &&
      plainText(m.text, 240) &&
      now - peer.lastChat >= 300
    ) {
      peer.lastChat = now;
      onChat({ id: peer.id, name: peer.avatar.name, text: m.text });
    } else if (
      m.type === 'world' &&
      peer.id === leader &&
      packetBytes(m.value ?? null) <= MAX_WORLD_BYTES
    ) {
      if (
        peer.service &&
        m.chronicle &&
        packetBytes(m.chronicle) <= 65536 &&
        Number.isSafeInteger(m.chronicle.revision) &&
        m.chronicle.revision > 0 &&
        validChronicle(m.chronicle)
      ) {
        chronicle = structuredClone(m.chronicle);
        onRealm(chronicle);
      }
      onWorld(m.value);
    } else if (m.type === 'intent' && leader === session.prism && peer.avatar && !peer.avatar.transit) {
      const intent = worldIntentPacket(m.value);
      if (!intent || pendingIntents >= 32) return;
      if (now - (peer.intentAt ?? -1000) >= 1000) {
        peer.intentAt = now;
        peer.intentCount = 0;
      }
      if (++peer.intentCount > 6) return;
      const actor = { ...peer.avatar, id: peer.id };
      pendingIntents++;
      intentTail = intentTail
        .then(async () => {
          if (
            !current(peer) ||
            leader !== session.prism ||
            peer.avatar?.characterId !== actor.characterId
          )
            return;
          const changed = await onWorldIntent(intent, actor.id, actor);
          world(changed === false, changed === false ? peer : null);
        })
        .catch(() => {
          onStatus({ state: 'degraded', detail: 'Shared-world update could not be committed.' });
        })
        .finally(() => {
          pendingIntents--;
        });
    }
  }
  function event(e) {
    if (closed) return;
    if (e.type === 'signaling_ready') {
      relay = 'ready';
      status();
    } else if (e.type === 'channel_open') open(e.remoteId);
    else if (e.type === 'channel_close' || e.type === 'peer_disconnected') drop(e.remoteId);
    else if (e.type === 'mesh_message')
      receive(e.from, e.msg).catch(() => {
        const peer = peers.get(e.from);
        if (peer && !peer.id) disconnect(peer);
      });
    else if (
      publicSignaling &&
      e.type === 'relay_publish_result' &&
      e.scope === 'signal' &&
      ['refused', 'unknown', 'partial', 'timeout', 'unavailable'].includes(e.outcome)
    ) {
      relay = 'unavailable';
      status();
    }
  }
  mesh.connect();
  const releaseSubscription = retainStitchSubscription(mesh, () => {
    if (!closed) {
      relay = 'unavailable';
      status();
    }
  });
  if (publicSignaling && !mesh.ws) relay = 'unavailable';
  status();
  onAuthority(leader === session.prism);
  let ticks = 0;
  let discoveryAttempts = 0,
    nextAnnouncement = performance.now() + 5000;
  const timer = setInterval(() => {
    ticks++;
    const needsPeer = steward && !service ? !verified().some((p) => p.service) : !verified().length;
    // ntfy's signal stream has no history. Recover a missed or overlapping
    // initial announcement without disturbing established application channels.
    if (!needsPeer) {
      discoveryAttempts = 0;
      nextAnnouncement = performance.now() + 5000;
    } else if (relay === 'ready' && discoveryAttempts < 4 && performance.now() >= nextAnnouncement) {
      mesh.sendSignal({ kind: 'announce' });
      discoveryAttempts++;
      nextAnnouncement = performance.now() + Math.min(60000, 5000 * 2 ** discoveryAttempts);
    }
    if (self && (dirty || ticks % 20 === 0)) {
      const broad = interestChanged || ticks % 20 === 0;
      const companions = new Set(party.state().members.map((p) => p.id));
      for (const p of verified()) {
        if (broad || p.id === leader || companions.has(p.id) || areaOfInterest(self, p.avatar))
          send(p.route, 'presence', { avatar: self });
      }
      dirty = false;
      if (interestChanged) {
        interestChanged = false;
        presence();
      }
    }
    if (ticks % 4 === 0) world(ticks % 40 === 0);
  }, 250);
  function close() {
    if (closed) return;
    closed = true;
    clearInterval(timer);
    for (const peer of peers.values()) clearTimeout(peer.timeout);
    peers.clear();
    party.close();
    releaseSubscription();
    mesh.close();
    removeEventListener('pagehide', close);
    onAuthority(true);
    onPresence([]);
    onStatus({ state: 'offline', detail: 'Local play' });
  }
  addEventListener('pagehide', close, { once: true });
  return {
    party,
    publishWorld() {
      world();
    },
    getPeers: roster,
    getConnectionReport() {
      return {
        signaling: relay,
        verified: verified().length,
        lastRefusal: structuredClone(lastRefusal),
      };
    },
    getChronicle() {
      return structuredClone(service ? (getChronicle?.() ?? null) : chronicle);
    },
    getRealm() {
      return { steward, available: service || verified().some((p) => p.service) };
    },
    getFrontierLeader() {
      return [{ id: session.prism, joinedAt, service }, ...verified()]
        .filter((p) => !p.service)
        .sort((a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id, 'en'))[0]?.id;
    },
    guildSend(id, value) {
      const peer = players().find((p) => p.id === id);
      if (
        !self ||
        !peer ||
        !value ||
        typeof value !== 'object' ||
        Array.isArray(value) ||
        packetBytes(value) > 49152
      )
        return false;
      if (dirty) send(peer.route, 'presence', { avatar: self });
      return send(peer.route, 'guild', { value });
    },
    getLeader() {
      return leader;
    },
    tradeSend(id, value) {
      const peer = verified().find((p) => p.id === id);
      if (!self || !peer?.avatar || !validTrade(value, self.characterId, peer.avatar.characterId))
        return false;
      send(peer.route, 'presence', { avatar: self });
      return send(peer.route, 'trade', { value });
    },
    sendFrontier(id, value) {
      if (
        !value ||
        typeof value !== 'object' ||
        Array.isArray(value) ||
        JSON.stringify(value).length > 8192
      )
        return false;
      const peer = verified().find((p) => p.id === id);
      if (!self || !peer?.avatar) return false;
      send(peer.route, 'presence', { avatar: self });
      return send(peer.route, 'frontier', { value });
    },
    update(value) {
      if (!self) return;
      const next = avatar({ ...self, ...value });
      if (next && sameGate(self.gate, next.gate)) next.gate = self.gate;
      if (next && Object.keys(next).some((k) => next[k] !== self[k])) {
        interestChanged ||= !sameSector(self, next);
        self = next;
        dirty = true;
      }
    },
    say(text) {
      if (!plainText(text, 240)) return false;
      let submitted = false;
      for (const p of verified()) {
        if (!hears(p.avatar)) continue;
        if (dirty) send(p.route, 'presence', { avatar: self });
        submitted = send(p.route, 'say', { text }) || submitted;
      }
      return submitted;
    },
    worldIntent(value) {
      const host = verified().find((p) => p.id === leader);
      if (!self || !host || !value) return false;
      // Flush movement before a tile interaction on the same ordered channel.
      if (!send(host.route, 'presence', { avatar: self })) return false;
      return send(host.route, 'intent', { value });
    },
    close,
  };
}
