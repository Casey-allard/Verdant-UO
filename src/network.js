import { WebRtcTransportNode } from '../vendor/stitch/src/layer5-transport/index.js';
import { ResourceAdmission } from '../vendor/stitch/src/layer2-schedulers/policy.js';
import { isKappa, logFromRecords, signAction, verifyAction } from '../vendor/stitch/src/prism-id.js';
import { configuredIce } from './ice-settings.js';
import { readGate } from './magery.js';
import { WORLD_SIZE } from './map.js';
import { createParty } from './party.js';
import { loadOrCreateSession } from './prism-identity.js';

const CHANNEL = 'verdant-uo-greyhaven-v1';
const ACTION = 'verdant-uo/join-shard';
const AUDIENCE = 'urn:verdant-uo:greyhaven:1';
const PROTOCOL = 'verdant-uo/shard/1';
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

function position(value) {
  return Number.isSafeInteger(value) && value >= 0 && value < 4096;
}

function avatar(value) {
  if (
    !value ||
    !plainText(value.name, 48) ||
    !position(value.x) ||
    value.x >= WORLD_SIZE ||
    !position(value.y) ||
    value.y >= WORLD_SIZE
  )
    return null;
  return {
    name: value.name,
    x: value.x,
    y: value.y,
    sailing: value.sailing === true,
    gate: readGate(value.gate),
    color: typeof value.color === 'string' && /^#[0-9a-f]{6}$/i.test(value.color) ? value.color : null,
    characterId: plainText(value.characterId, 80) ? value.characterId : null,
    dead: value.dead === true,
    hp: position(value.hp) ? value.hp : null,
    maxHp: position(value.maxHp) ? value.maxHp : null,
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
  onPartyNotice = () => {},
  onPartyAid = () => {},
  publicSignaling = true,
  iceServers = configuredIce(),
} = {}) {
  if (!globalThis.RTCPeerConnection || !globalThis.crypto?.subtle) {
    throw new Error('Stitch needs a secure browser with WebRTC support.');
  }
  let self = avatar(character);
  if (!self) throw new Error('Choose a character before joining the shard.');
  const session = await loadOrCreateSession();
  const peers = new Map();
  const joinedAt = Date.now();
  let closed = false,
    leader = session.prism,
    relay = 'connecting';
  let lastStatus = '',
    dirty = false,
    lastWorld = '';
  const mesh = new WebRtcTransportNode({
    channelKey: CHANNEL,
    peerId: crypto.randomUUID(),
    publicSignaling,
    iceServers,
    publicRelayConsent: () => false,
    admission: new ShardAdmission(),
    onEvent: event,
  });
  mesh.maxPeers = MAX_PEERS;
  const current = (peer) => !closed && peers.get(peer.route) === peer;
  const verified = () => [...peers.values()].filter((p) => p.id);
  const party = createParty({
    available: () =>
      verified()
        .filter((p) => p.avatar)
        .map((p) => ({ ...p.avatar, id: p.id })),
    local: () => self,
    notice: onPartyNotice,
    aid: onPartyAid,
    send(id, packet) {
      const p = verified().find((p) => p.id === id);
      if (!p) return false;
      if (packet.op === 'aid' || packet.op === 'rally') send(p.route, 'presence', { avatar: self });
      return send(p.route, 'party', { value: packet });
    },
  });
  function status() {
    const count = verified().length;
    const state = count ? 'connected' : relay === 'unavailable' ? 'degraded' : 'discovering';
    const detail = count
      ? `Connected to ${count} traveller${count === 1 ? '' : 's'}`
      : relay === 'unavailable'
        ? 'Public discovery unavailable · local play continues'
        : relay === 'ready'
          ? 'Listening for travellers on Stitch'
          : 'Searching for travellers';
    if (detail === lastStatus) return;
    lastStatus = detail;
    onStatus({ state, detail });
  }
  function presence() {
    party.touch();
    onPresence(
      verified()
        .filter((p) => p.avatar)
        .map((p) => ({ ...p.avatar, id: p.id })),
    );
  }
  function elect() {
    const candidates = [{ id: session.prism, joinedAt }, ...verified()];
    // Prefer an incumbent to avoid replacing a populated shard with a new
    // traveller’s empty map. Genesis digest breaks same-millisecond ties.
    candidates.sort((a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id, 'en'));
    const next = candidates[0].id;
    if (next !== leader) {
      leader = next;
      lastWorld = '';
      onAuthority(leader === session.prism);
    }
    status();
  }
  function send(route, type, data = {}) {
    if (closed) return false;
    try {
      return mesh.sendToPeer(route, { protocol: PROTOCOL, type, ...data });
    } catch {
      return false;
    }
  }
  function hears(other) {
    return other && Math.max(Math.abs(self.x - other.x), Math.abs(self.y - other.y)) <= HEARING_TILES;
  }
  function fanout(type, data) {
    let submitted = false;
    for (const p of verified()) submitted = send(p.route, type, data) || submitted;
    return submitted;
  }
  function world(force = false) {
    if (leader !== session.prism || !getWorld || !verified().length) return;
    const value = getWorld();
    const bytes = JSON.stringify(value);
    if (!bytes || bytes.length > 24576 || (!force && bytes === lastWorld)) return;
    if (fanout('world', { value })) lastWorld = bytes;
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
      lastIntent: 0,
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
        { nonce: m.nonce, from: mesh.routingPeerId, to: route, joinedAt },
        { now: Date.now(), audience: AUDIENCE },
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
        audience: AUDIENCE,
        now: Date.now(),
        window: 60000,
      });
      if (!current(peer)) return;
      if (!decision.allowed || verified().some((other) => other.id === body.prism))
        return disconnect(peer);
      peer.id = body.prism;
      peer.joinedAt = p.joinedAt;
      clearTimeout(peer.timeout);
      elect();
      send(route, 'ready');
      send(route, 'presence', { avatar: self });
      world(true);
      return;
    }
    if (!peer.id) return;
    if (m.type === 'ready') {
      send(route, 'presence', { avatar: self });
      world(true);
    } else if (m.type === 'presence') {
      const next = avatar(m.avatar);
      if (next) {
        peer.avatar = next;
        presence();
      }
    } else if (
      m.type === 'trade' &&
      peer.avatar &&
      validTrade(m.value, peer.avatar.characterId, self.characterId)
    ) {
      if (now - (peer.tradeAt || 0) >= 1000) {
        peer.tradeAt = now;
        peer.tradeCount = 0;
      }
      peer.tradeCount = (peer.tradeCount || 0) + 1;
      if (peer.tradeCount <= 12) onTrade(structuredClone(m.value), { ...peer.avatar, id: peer.id });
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
    } else if (m.type === 'party' && peer.avatar) {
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
      JSON.stringify(m.value || null).length <= 24576
    ) {
      onWorld(m.value);
    } else if (
      m.type === 'intent' &&
      leader === session.prism &&
      peer.avatar &&
      now - peer.lastIntent >= 200 &&
      plainText(m.value?.requestId, 80) &&
      ((m.value.kind === 'harvest' && plainText(m.value.id, 96)) ||
        (m.value.kind === 'sentinel-strike' &&
          m.value.id === 'tideglass-sentinel' &&
          plainText(m.value.wave, 80) &&
          Number.isSafeInteger(m.value.beat) &&
          m.value.beat > 0 &&
          m.value.beat <= 128))
    ) {
      peer.lastIntent = now;
      onWorldIntent(m.value, peer.id, {
        x: peer.avatar.x,
        y: peer.avatar.y,
        dead: peer.avatar.dead,
        characterId: peer.avatar.characterId,
      });
      world(true);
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
  // Surface blocked rendezvous even when an upstream socket closes without
  // emitting a mesh event. Established data channels continue independently.
  if (mesh.ws) {
    const unavailable = () => {
      if (!closed) {
        relay = 'unavailable';
        status();
      }
    };
    mesh.ws.addEventListener('error', unavailable);
    mesh.ws.addEventListener('close', unavailable);
  }
  if (publicSignaling && !mesh.ws) relay = 'unavailable';
  status();
  onAuthority(true);
  let ticks = 0;
  const timer = setInterval(() => {
    ticks++;
    if (dirty || ticks % 20 === 0) {
      fanout('presence', { avatar: self });
      dirty = false;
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
    getPeers() {
      return verified()
        .filter((p) => p.avatar)
        .map((p) => ({ ...p.avatar, id: p.id }));
    },
    getLeader() {
      return leader;
    },
    tradeSend(id, value) {
      const peer = verified().find((p) => p.id === id);
      if (!peer?.avatar || !validTrade(value, self.characterId, peer.avatar.characterId)) return false;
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
      if (!peer?.avatar) return false;
      send(peer.route, 'presence', { avatar: self });
      return send(peer.route, 'frontier', { value });
    },
    update(value) {
      const next = avatar({ ...self, ...value });
      if (next && sameGate(self.gate, next.gate)) next.gate = self.gate;
      if (next && Object.keys(next).some((k) => next[k] !== self[k])) {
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
      if (!host || !value) return false;
      // Flush movement before a tile interaction on the same ordered channel.
      send(host.route, 'presence', { avatar: self });
      return send(host.route, 'intent', { value });
    },
    close,
  };
}
