import { configureDiscovery, configuredDiscovery } from './discovery.js';
import { configureRelay, readRelay } from './ice-settings.js';
import * as Prism from '../vendor/stitch/src/prism-id.js';
import {
  activeSession,
  listProfiles,
  loadOrCreateSession,
  saveSession,
  selectProfile,
} from './prism-identity.js';

const el = (id) => document.getElementById(id);
const say = (text) => {
  el('status').textContent = text;
};
let exchange = null;
function stop() {
  if (!exchange) return;
  clearTimeout(exchange.timer);
  exchange.unsubscribe?.();
  exchange.bus.close();
  exchange = null;
}
function begin(offer) {
  stop();
  const active = { offer, bus: Prism.createRelayBus(), request: null };
  active.timer = setTimeout(
    () => {
      if (exchange !== active) return;
      stop();
      el('offering').hidden = true;
      el('pair-code').textContent = '';
      say('This link has expired. Create a fresh link to continue.');
    },
    Math.max(0, offer.expires - Date.now()),
  );
  exchange = active;
  return active;
}
async function subscribe(flow, callback) {
  flow.topic = await Prism.rendezvousTopic(flow.offer.secret);
  flow.unsubscribe = flow.bus.subscribe(flow.topic, async (bytes) => {
    if (flow !== exchange || bytes.length > 262144) return;
    const value = JSON.parse(new TextDecoder().decode(bytes));
    await callback(value);
  });
}
async function publish(flow, record) {
  const ok = await flow.bus.publish(flow.topic, new TextEncoder().encode(JSON.stringify(record)));
  if (!ok)
    throw new Error('The Stitch relay could not publish the link. Check the connection and try again.');
}
async function paint() {
  const { ids, active } = await listProfiles();
  el('held').textContent = active || 'No Prism ID selected.';
  el('create').hidden = Boolean(active);
  el('offer').hidden = !active;
  el('profiles').hidden = ids.length < 2;
  el('profiles').replaceChildren(...ids.map((id) => new Option(id, id, false, active === id)));
}
function handle(id, type, fn) {
  el(id).addEventListener(type, async (e) => {
    e.preventDefault();
    const control = e.submitter || e.currentTarget;
    control.disabled = true;
    try {
      await fn();
    } catch (err) {
      say(err.message || 'The identity request could not complete.');
    } finally {
      control.disabled = false;
    }
  });
}
handle('create', 'click', async () => {
  await loadOrCreateSession();
  await paint();
  say('Your Prism ID is ready.');
});
handle('profiles', 'change', async () => {
  stop();
  el('offering').hidden = true;
  el('pair-code').textContent = '';
  await selectProfile(el('profiles').value);
  await paint();
  say('Active ID changed.');
});
handle('offer', 'click', async () => {
  const held = await activeSession();
  const { offer, pending, uri } = await Prism.createLinkOffer(held, { now: Date.now() });
  const flow = begin(offer);
  flow.held = held;
  flow.pending = pending;
  await subscribe(flow, (value) => {
    if (value?.kind !== Prism.KIND.request || flow.request) return;
    flow.request = value;
    el('verify').hidden = false;
    el('code').focus();
    say('A device answered. Enter the code shown on that device.');
  });
  el('offering').hidden = false;
  el('verify').hidden = true;
  el('code').value = '';
  el('offer-uri').value = uri;
  say('Share this link privately with the device you want to add.');
});
handle('copy', 'click', async () => {
  try {
    await navigator.clipboard.writeText(el('offer-uri').value);
    say('Link copied.');
  } catch {
    el('offer-uri').select();
    say('The link is selected for copying.');
  }
});
handle('verify', 'submit', async () => {
  const flow = exchange;
  if (!flow?.request) throw new Error('Create a link first.');
  // Retain the exact response for a possible retry after uncertain relay delivery.
  if (!flow.acceptance) {
    flow.acceptance = await Prism.acceptLinkRequest(flow.held, flow.pending, flow.request, {
      now: Date.now(),
      confirmCode: el('code').value.trim(),
    });
    await saveSession(flow.acceptance.session);
  }
  await publish(flow, flow.acceptance.response);
  stop();
  el('offering').hidden = true;
  say('Device confirmed. The other browser can now use this ID.');
});
handle('join', 'submit', async () => {
  const offer = Prism.parseLinkUri(el('uri').value.trim());
  if (offer.expires <= Date.now() || offer.expires > Date.now() + 310000)
    throw new Error('Request a fresh five-minute link.');
  const { ids } = await listProfiles();
  if (ids.includes(offer.prism)) {
    await selectProfile(offer.prism);
    await paint();
    say('This browser already holds that ID. It is now selected.');
    return;
  }
  const flow = begin(offer);
  el('offering').hidden = true;
  const device = await Prism.createDevice();
  await subscribe(flow, async (value) => {
    if (value?.kind !== Prism.KIND.response || flow.finishing) return;
    flow.finishing = true;
    try {
      const held = await Prism.completeLink(device, offer, value);
      if (flow !== exchange || Date.now() >= offer.expires) return;
      await saveSession(held, { select: true });
      stop();
      el('pair-code').textContent = '';
      el('uri').value = '';
      await paint();
      say('Device linked. This browser now uses your existing Prism ID.');
    } finally {
      flow.finishing = false;
    }
  });
  const code = await Prism.linkCode(offer.secret, device.record);
  el('pair-code').textContent = 'Enter ' + code + ' on the device that offered the link.';
  say('Waiting for device confirmation.');
  await publish(flow, await Prism.requestLink(device, offer));
});
addEventListener('pagehide', stop);
paint().catch(() => say('Browser storage is unavailable. Enable site storage and reload.'));

el('discovery-url').value = configuredDiscovery() || '';
handle('discovery', 'submit', () => {
  configureDiscovery(el('discovery-url').value.trim());
  say('Shard discovery setting saved for this tab. Rejoin the shard to use it.');
});
const relay = readRelay();
if (relay) {
  el('turn-url').value = relay.urls;
  el('turn-user').value = relay.username;
  el('turn-pass').value = relay.credential;
}
handle('ice', 'submit', () => {
  configureRelay(el('turn-url').value.trim(), el('turn-user').value, el('turn-pass').value);
  say('Connection settings saved for this tab.');
});
handle('clear-turn', 'click', () => {
  configureRelay('');
  el('ice').reset();
  say('Custom relay cleared.');
});

const current = new URL(location.href);
const realm = new URL('./', current);
for (const key of ['meet', 'steward']) {
  const value = current.searchParams.get(key);
  if (value) realm.searchParams.set(key, value);
}
for (const link of document.querySelectorAll('header a[href="./"]')) link.href = realm.href;
