// An operator-selected ntfy endpoint changes only rendezvous delivery. Native
// Stitch still signs, frames, admits, reassembles and verifies every signal.
import { WebRtcTransportNode } from '../vendor/stitch/src/layer5-transport/index.js';
import { RELAY_EVENT_BYTES } from '../vendor/stitch/src/layer5-transport/relay-framing.js';

const KEY = 'verdant-uo/discovery/1';
const utf8 = new TextEncoder();
export function discoveryBase(value) {
  if (!value) return null;
  if (typeof value !== 'string' || value.length > 1024)
    throw Error('Enter a valid discovery server URL.');
  const url = new URL(value);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (
    (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) ||
    url.username ||
    url.password ||
    url.hash ||
    url.search
  )
    throw Error('Use an HTTPS discovery URL, or HTTP on loopback.');
  return url.href.replace(/\/+$/, '');
}
export function configuredDiscovery() {
  try {
    return discoveryBase(sessionStorage.getItem(KEY));
  } catch {
    return null;
  }
}
export function configureDiscovery(value) {
  const base = discoveryBase(value);
  if (base) sessionStorage.setItem(KEY, base);
  else sessionStorage.removeItem(KEY);
}

export class OperatorDiscoveryTransport extends WebRtcTransportNode {
  constructor(options, base) {
    // Suppress upstream's fixed public HTTPS/WSS origins for this session.
    super({ ...options, publicSignaling: false });
    this.endpoint = discoveryBase(base);
  }

  _dispatchRelay(job) {
    if (job.scope === 'signal') {
      job.url = this.endpoint + '/' + this.signalTopic();
      job.fetchImpl = globalThis.fetch.bind(globalThis);
    }
    return super._dispatchRelay(job);
  }

  connect(channel) {
    super.connect(channel);
    const generation = this.generation,
      assembler = this.signalAssembler;
    const current = () => !this.closed && this.generation === generation;
    const url = new URL(this.endpoint + '/' + this.signalTopic() + '/ws');
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    this.admission.reserve('refresh', { requests: 1 });
    this.ws = new WebSocket(url);
    this.ws.onopen = () => {
      if (!current()) return;
      this.emit('signaling_ready', { topic: this.signalTopic(), channelKey: this.channelKey });
      this.sendSignal({ kind: 'announce' });
    };
    this.ws.onmessage = async (event) => {
      if (!current()) return;
      try {
        if (
          typeof event.data !== 'string' ||
          event.data.length > RELAY_EVENT_BYTES ||
          utf8.encode(event.data).length > RELAY_EVENT_BYTES
        )
          return;
        const envelope = JSON.parse(event.data);
        if (envelope.event !== 'message' || typeof envelope.message !== 'string' || envelope.attachment)
          return;
        const signal = await assembler.accept(envelope.message);
        if (current() && signal && signal.from !== this.peerId) await this.handleSignal(signal);
      } catch {
        if (current())
          this.emit('relay_frame_refused', { scope: 'signal', code: 'invalid-relay-frame' });
      }
    };
  }
}
