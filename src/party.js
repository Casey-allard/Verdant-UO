// A party is a two-way invitation on the current authenticated Stitch channels.
// All membership and one-use aid sequence numbers expire with those channels.
export function createParty({ available, local, send, notice, aid }) {
  let bond = null,
    timer = null,
    marker = null;
  const listeners = new Set();
  const touch = () => {
    for (const fn of listeners) fn();
  };
  const member = () => available().find((p) => p.id === bond?.id);
  function clear() {
    clearTimeout(timer);
    timer = null;
    bond = null;
    marker = null;
    touch();
  }
  function pending(id, key, phase) {
    bond = { id, key, phase, incomingAid: 0, outgoingAid: 0, lastChat: 0, lastMarker: 0 };
    clearTimeout(timer);
    timer = setTimeout(() => {
      clear();
      notice('The party invitation expired.');
    }, 45000);
    touch();
  }
  function transmit(op, data = {}) {
    const peer = member();
    return !!peer && send(peer.id, { op, key: bond.key, ...data });
  }
  function joined(peer) {
    clearTimeout(timer);
    bond.phase = 'joined';
    touch();
    notice('You and ' + peer.name + ' formed a party.');
  }
  function receive(peer, msg) {
    if (typeof msg?.op !== 'string' || typeof msg.key !== 'string' || !/^[\da-f-]{36}$/.test(msg.key))
      return;
    if (msg.op === 'invite') {
      if (bond || performance.now() < (peer.nextInvite || 0)) {
        if (bond?.key !== msg.key) send(peer.id, { op: 'busy', key: msg.key });
        return;
      }
      peer.nextInvite = performance.now() + 5000;
      pending(peer.id, msg.key, 'invited');
      notice(peer.name + ' invited you to a party. Open Party to answer.');
      return;
    }
    if (peer.id !== bond?.id || bond.key !== msg.key) return;
    if (msg.op === 'busy' && bond.phase === 'offered') {
      clear();
      notice(peer.name + ' is unavailable for a party invitation.');
      return;
    }
    if (msg.op === 'leave') {
      clear();
      notice(peer.name + ' closed the party.');
      return;
    }
    if (msg.op === 'accept' && bond.phase === 'offered') {
      if (transmit('joined')) joined(peer);
      return;
    }
    if (msg.op === 'joined' && bond.phase === 'accepting') {
      joined(peer);
      return;
    }
    if (bond.phase !== 'joined') return;
    const now = performance.now();
    if (
      msg.op === 'chat' &&
      typeof msg.text === 'string' &&
      msg.text.trim() &&
      msg.text.length <= 240 &&
      !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(msg.text) &&
      now - bond.lastChat >= 300
    ) {
      bond.lastChat = now;
      notice('[Party] ' + peer.name + ': ' + msg.text);
    } else if (msg.op === 'rally' && now - bond.lastMarker >= 750) {
      bond.lastMarker = now;
      marker = { x: peer.x, y: peer.y };
      touch();
      notice(peer.name + ' marked a rally point at ' + marker.x + ', ' + marker.y + '.');
    } else if (msg.op === 'aid' && Number.isSafeInteger(msg.seq) && msg.seq === bond.incomingAid + 1) {
      bond.incomingAid = msg.seq;
      const result = aid(peer);
      if (result?.ok) notice(peer.name + ' bandaged your wounds.');
    }
  }
  return {
    receive,
    touch,
    drop(id) {
      if (bond?.id === id) {
        clear();
        notice('Your companion left the shard.');
      }
    },
    close() {
      clear();
      listeners.clear();
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    state() {
      return {
        phase: bond?.phase || 'alone',
        member: member(),
        marker,
        travellers: available().map((p) => ({ id: p.id, name: p.name })),
      };
    },
    invite(id) {
      const peer = available().find((p) => p.id === id);
      if (bond || !peer) return false;
      pending(id, crypto.randomUUID(), 'offered');
      if (transmit('invite')) return true;
      clear();
      return false;
    },
    accept() {
      if (bond?.phase !== 'invited' || !transmit('accept')) return false;
      bond.phase = 'accepting';
      touch();
      return true;
    },
    leave() {
      if (bond) transmit('leave');
      clear();
    },
    rally() {
      if (bond?.phase !== 'joined' || !transmit('rally')) return false;
      const here = local();
      notice('Party rally point set at ' + here.x + ', ' + here.y + '.');
      return true;
    },
    say(text) {
      if (bond?.phase !== 'joined' || !text?.trim() || text.length > 240 || !transmit('chat', { text }))
        return false;
      notice('[Party] You: ' + text);
      return true;
    },
    offerAid(give) {
      const peer = member();
      if (!peer || bond?.phase !== 'joined') return { ok: false, message: 'Join a party first.' };
      const result = give(peer);
      if (!result?.ok) return result;
      const sequence = bond.outgoingAid + 1;
      if (!transmit('aid', { seq: sequence }))
        return { ok: false, message: 'The bandage was used, but the connection closed.' };
      bond.outgoingAid = sequence;
      return { ok: true, message: 'You tended to ' + peer.name + '.' };
    },
  };
}
