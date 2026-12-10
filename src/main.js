import { icon, escapeHtml as esc, paths, chapters } from './view-helpers.js';
import { showGuide, showIdentity } from './dialogs.js';
import { mountAtlas } from './atlas.js';
import { paintMiniMap } from './cartography.js';
import { nearestTown } from './commerce.js';
import { meetingTown, realmLink } from './realm-links.js';
import { SETTLEMENTS } from './map.js';
import { createGuild } from './guild.js';
import { mountGuildPanel } from './guild-panel.js';
import { mountContractPanel } from './contract-panel.js';
import { mountChronicle } from './chronicle-panel.js';
import { toggleAmbience } from './ambience.js';
import { activeSession } from './prism-identity.js';
import { createFrontier } from './frontier.js';
import { createTrade } from './trade.js';
import { mountTradePanel } from './trade-panel.js';
import { mountFrontierPanel } from './frontier-panel.js';
import { mountCottageHall } from './cottage-panel.js';
import { mountSavePanel } from './save-panel.js';
import { mountCustomCreation } from './custom-creation.js';
import { getPrismIdentity, joinShard } from './network.js';
import { playShell, attachUi } from './play-ui.js';
import { createGame, TEMPLATES, ITEMS } from './game.js';

const $ = (s) => document.querySelector(s);
const gate = $('#gate'),
  play = $('#play'),
  dialog = $('#dialog'),
  content = $('#dialog-content');
const initialStatus = () => ({ state: 'offline', detail: 'Local play' });
let game = createGame(),
  modelOff,
  world = null,
  playing = false,
  busy = false,
  identity = null;
let custom = null,
  tunic = '#766640';
let selectedPath = 'warrior',
  selectedSave = null,
  composing = false,
  tab = 'nearby',
  currentContext = null;
let preferredAtlasId = null,
  zoom = 1,
  guild = null,
  trade = null,
  frontier = null,
  session = null,
  netGeneration = 0,
  peers = [],
  networkStatus = initialStatus(),
  remoteLog = [],
  logKey = '',
  areaMode = null;
let dialogType = '',
  disposeDialog = null,
  toastTimer,
  speechTimer,
  frame = 0,
  timestamp = 0,
  lastMove = 0,
  releaseLock = null;
const keys = new Set();
const names = [
  'Alden Grey',
  'Elara Moss',
  'Rowan Vale',
  'Mira Ashford',
  'Thorn Wren',
  'Bryn Hollis',
  'Sorrel Fenn',
  'Nessa Alder',
  'Evren Reed',
  'Tamsin Hart',
];
let nameIndex = 0;
function toast(msg) {
  if (!msg) return;
  $('#notice').textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('#notice').textContent = ''), 3800);
}
function putSpeech(text) {
  const el = $('#map-transcript');
  if (!el) return;
  el.innerHTML = `<span class="map-speech">${esc(text)}</span>`;
  clearTimeout(speechTimer);
  speechTimer = setTimeout(() => el.replaceChildren(), 3500);
}
function paintPaths() {
  $('.paths').innerHTML = Object.entries(paths)
    .map(
      ([id, v]) =>
        `<button type="button" class="path-choice" data-path="${id}" aria-pressed="${id === selectedPath}"><img src="./assets/illustrations/${id}.webp" alt=""><strong>${v.name}</strong>${id === selectedPath ? `<span class="path-check">${icon('check')}</span>` : ''}</button>`,
    )
    .join('');
  $('#discipline-note').textContent = custom
    ? 'Custom disciplines · ' + Object.keys(custom.skills).join(', ')
    : TEMPLATES.find((t) => t.id === selectedPath).description;
}
function paintRoster() {
  const roster = game.listCharacters();
  const useRoster = roster.length > 0 && !composing;
  $('#create-form').hidden = useRoster;
  $('#char-title').textContent = useRoster ? 'Your characters' : 'Create character';
  if (useRoster) {
    if (!roster.some((c) => c.id === selectedSave))
      selectedSave = game.lastCharacter() || roster[0].id;
    $('#roster').innerHTML =
      `<div class="saved-list">${roster.map((c) => `<button class="saved-row ${c.id === selectedSave ? 'chosen' : ''}" data-save="${esc(c.id)}" aria-pressed="${c.id === selectedSave}"><img src="./assets/illustrations/${paths[c.template] ? c.template : 'warrior'}.webp" alt=""><strong>${esc(c.name)}</strong><small>${esc(paths[c.template]?.name || c.template)}${c.dead ? ' · Spirit' : ''}</small></button>`).join('')}</div><div class="roster-actions"><small>${roster.length} of 5 slots</small><button data-open="saves">Backups</button><button data-open="retire">Retire</button>${roster.length < 5 ? '<button data-new>New character +</button>' : ''}</div><button id="resume" class="gold-button enter">Enter realm ${icon('arrow')}</button>`;
  } else
    $('#roster').innerHTML = roster.length
      ? '<div class="roster-actions"><button data-back-roster>← Your characters</button></div>'
      : '';
}
function renderLog(s) {
  const el = $('#log-lines');
  if (!el) return;
  const entries = [...s.log, ...remoteLog].sort((a, b) => a.time - b.time).slice(-100);
  const key = entries.length + ':' + entries.at(-1)?.id + ':' + entries.at(-1)?.text;
  if (key === logKey) return;
  const bottom = el.scrollHeight - el.clientHeight - el.scrollTop < 12;
  const initial = !el.childNodes.length;
  el.innerHTML = entries.map((e) => `<p class="log-${esc(e.kind)}">${esc(e.text)}</p>`).join('');
  if (bottom || initial) el.scrollTop = el.scrollHeight;
  logKey = key;
}
function journal(text, kind = 'speech') {
  remoteLog.push({ id: crypto.randomUUID(), kind, text, time: Date.now() });
  if (remoteLog.length > 80) remoteLog.shift();
  if (playing) renderLog(game.getState());
}
function avatar(c) {
  return {
    characterId: c.id,
    sailing: !!c.sailing,
    transit: !!c.transit,
    gate: c.gate,
    color: c.appearance?.color,
    name: c.name,
    x: c.x,
    y: c.y,
    hp: c.hp,
    maxHp: c.maxHp,
    dead: c.dead,
    profession: c.template,
  };
}
function updateNetworkLabel() {
  if ($('#net-state')) $('#net-state').textContent = networkStatus.detail;
  if (dialog.open && dialogType === 'identity')
    content.innerHTML = showIdentity(
      identity,
      networkStatus,
      playing,
      playing ? nearestTown(game.getState().character) : null,
    );
}
function stopNetwork() {
  netGeneration++;
  trade?.updatePeers([]);
  game.setTravelGates?.([]);
  frontier?.close();
  frontier = null;
  session?.close();
  session = null;
  guild?.touch();
  peers = [];
  networkStatus = initialStatus();
  game.setWorldAuthority(true);
  updateNetworkLabel();
}
async function startNetwork() {
  if (session || networkStatus.state === 'connecting' || !playing) return;
  const n = ++netGeneration;
  networkStatus = { state: 'connecting', detail: 'Connecting to Stitch…' };
  updateNetworkLabel();
  const active = () => playing && n === netGeneration;
  frontier = createFrontier({ identity, game, session: () => session });
  try {
    const connection = await joinShard({
      character: avatar(game.getState().character),
      onGuild: (packet, sender) => active() && guild?.receive(packet, sender),
      onTrade: (msg, sender) => active() && trade?.receive(msg, sender),
      onFrontier: (id, body) => active() && frontier?.receive(id, body),
      onPresence(value) {
        if (active()) {
          peers = value;
          game.setTravelGates?.(value);
          trade?.updatePeers(value);
          frontier?.touch();
          guild?.touch();
          paintGame(game.getState());
        }
      },
      onChat({ name, text }) {
        if (active()) {
          journal(name + ': ' + text);
          putSpeech(name + ': ' + text);
        }
      },
      onStatus(value) {
        if (active()) {
          networkStatus = value;
          updateNetworkLabel();
        }
      },
      onAuthority(host) {
        if (active())
          game.setWorldAuthority(host, (intent) => {
            session?.update(avatar(game.getState().character));
            return session?.worldIntent(intent);
          });
      },
      getWorld: () => game.getSharedWorld(),
      onWorld: (snapshot) => active() && game.applySharedWorld(snapshot),
      onWorldIntent: (intent, id, pos) => active() && game.applyWorldIntent(intent, id, pos),
      onPartyNotice(text) {
        if (active()) {
          journal(text, 'world');
          toast(text);
        }
      },
      onPartyAid: (position) => active() && game.receivePartyAid(position),
    });
    if (!active()) connection.close();
    else {
      session = connection;
      guild?.touch();
      trade?.updatePeers(session.getPeers());
      frontier.touch();
    }
  } catch (error) {
    if (active()) {
      frontier?.close();
      frontier = null;
      networkStatus = initialStatus();
      updateNetworkLabel();
      journal('Stitch: ' + error.message, 'notice');
      toast('Local play · ' + error.message);
    }
  }
}
function paintGame(s) {
  if (!playing || !s.character) return;
  const ctx = s.context;
  if (ctx !== currentContext) {
    currentContext = ctx;
    if (ctx?.type === 'cottage-door' && dialogType !== 'cottages') openDialog('cottages');
    if (ctx && ['bank', 'vendor', 'trainer', 'forge', 'loom', 'house'].includes(ctx.type))
      tab = 'service';
    else if (!ctx && tab === 'service') tab = 'nearby';
  }
  world?.render({
    player: s.character,
    entities: s.entities,
    corpses: s.corpses,
    peers,
    selectedId: s.selectedId,
    warMode: s.warMode,
  });
  session?.update(avatar(s.character));
  session?.publishWorld();
  attachUi(tab === 'travel' ? { ...s, passages: game.getPassages() } : s, tab, peers);
  paintMiniMap($('#realm-mini'), s.character, peers);
  renderLog(s);
}
function bindGame() {
  modelOff?.();
  modelOff = game.subscribe(paintGame);
}
function act(type, payload = {}) {
  const before = game.getState().log.at(-1)?.id;
  const result = game.act(type, payload);
  if (result?.ok === false && result.message) toast(result.message);
  if (game.getState().log.at(-1)?.id !== before) renderLog(game.getState());
  return result;
}
function frameStep(time) {
  if (!playing) return;
  if (!document.hidden) {
    if (!dialog.open && keys.size && time - lastMove >= 140) {
      let horizontal =
        Number(keys.has('arrowright') || keys.has('d')) -
        Number(keys.has('arrowleft') || keys.has('a'));
      let vertical =
        Number(keys.has('arrowdown') || keys.has('s')) -
        Number(keys.has('arrowup') || keys.has('w'));
      if (horizontal || vertical) {
        game.act('move', {
          dx: Math.sign(vertical + horizontal),
          dy: Math.sign(vertical - horizontal),
        });
        lastMove = time;
      }
    }
    game.step(timestamp ? Math.min(time - timestamp, 250) : 0);
  }
  timestamp = time;
  frame = requestAnimationFrame(frameStep);
}
function gateNav() {
  document.querySelector('nav [data-nav="gate"]').textContent = playing ? 'In realm' : 'Realm gate';
  document
    .querySelectorAll('[data-nav]')
    .forEach((a) =>
      a.classList.toggle(
        'active',
        a.dataset.nav ===
          (dialogType === 'guide' ? 'guide' : dialogType === 'atlas' ? 'atlas' : 'gate'),
      ),
    );
}
function closeDialog() {
  if (dialog.open) dialog.close();
}
function clearModal() {
  disposeDialog?.();
  disposeDialog = null;
  dialogType = '';
  gateNav();
}
async function openDialog(type, chapter) {
  if (type === 'gate') {
    closeDialog();
    return;
  }
  if (
    ![
      'guide',
      'atlas',
      'identity',
      'party',
      'custom',
      'saves',
      'frontier',
      'retire',
      'trade',
      'paperdoll',
      'contracts',
      'guild',
      'chronicle',
      'cottages',
    ].includes(type)
  )
    return;
  disposeDialog?.();
  disposeDialog = null;
  dialogType = type;
  if (type === 'cottages' && playing)
    disposeDialog = mountCottageHall(
      content,
      game,
      () => session,
      () => openDialog('trade'),
    );
  if (type === 'guide') content.innerHTML = showGuide(chapter);
  if (type === 'atlas') {
    disposeDialog = mountAtlas(content, {
      game,
      playing,
      getPeers: () => peers,
      initialId: chapter || preferredAtlasId,
      startAt(id) {
        if (game.listCharacters().length >= 5) {
          toast('All five character slots are occupied.');
          return;
        }
        composing = true;
        paintRoster();
        $('#starting-town').value = id;
        closeDialog();
        $('#character-name').focus();
      },
      go(site, mode, goal) {
        const result =
          mode === 'passage'
            ? act('bookPassage', { id: site.id })
            : site.landmark
              ? act('interact', { id: site.id })
              : act('walkTo', { x: site.x, y: site.y, title: site.name });
        if (result?.ok) {
          preferredAtlasId = goal || site.id;
          closeDialog();
          $('#world').focus({ preventScroll: true });
        }
        return result;
      },
    });
  }
  if (type === 'guild' && guild) {
    content.innerHTML =
      '<div class="eyebrow">Guild register</div><h2>Guild hall</h2><div id="guild-panel"></div>';
    disposeDialog = mountGuildPanel($('#guild-panel'), guild);
  }
  if (type === 'contracts' && playing) disposeDialog = mountContractPanel(content, game);
  if (type === 'chronicle') {
    content.innerHTML =
      '<div class="eyebrow">Stitch network</div><h2>Realm chronicle</h2><div id="realm-record"></div>';
    disposeDialog = mountChronicle($('#realm-record'), session);
  }
  if (type === 'identity')
    content.innerHTML = showIdentity(
      identity,
      networkStatus,
      playing,
      playing ? nearestTown(game.getState().character) : null,
    );
  if (type === 'retire') {
    const character = game.listCharacters().find((c) => c.id === selectedSave);
    if (!character || playing) return;
    content.innerHTML = `<div class="eyebrow">Character hall</div><h2>Retire ${esc(character.name)}</h2><p>Retirement removes this character, equipment, and bank from this browser. Download a backup first if you want to keep a copy.</p><p>Type the character’s name to confirm.</p><form id="retire-form"><label>Character name <input name="confirm" autocomplete="off" required></label><p id="retire-error" role="alert"></p><div class="button-row"><button type="submit" class="outline-button" disabled>Retire character</button><button type="button" class="small-btn" id="cancel-retire">Cancel</button></div></form>`;
    const form = $('#retire-form'),
      field = form.elements.confirm,
      submit = form.querySelector('[type=submit]');
    field.oninput = () => {
      submit.disabled = field.value !== character.name;
    };
    $('#cancel-retire').onclick = closeDialog;
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (field.value !== character.name) return;
      submit.disabled = true;
      const r = await game.retireCharacter(character.id, field.value);
      if (r.ok) {
        selectedSave = null;
        closeDialog();
        paintRoster();
      } else {
        $('#retire-error').textContent = r.message;
        submit.disabled = false;
      }
    };
  }
  if (type === 'custom') {
    mountCustomCreation(content, {
      template: selectedPath,
      value: custom,
      color: tunic,
      onApply: (value, color) => {
        custom = value;
        tunic = color;
        paintPaths();
        closeDialog();
      },
      onCancel: closeDialog,
    });
  }
  if (type === 'saves') {
    if (!identity)
      content.innerHTML = `<div class="eyebrow">Character hall</div><h2>Character backups</h2><p>Create a character or link the Prism ID that owns your backup.</p><a href="${esc(realmLink('./identity.html'))}" class="outline-button">Manage Prism ID</a>`;
    else disposeDialog = mountSavePanel(content, game, identity);
  }
  if (type === 'trade') {
    content.innerHTML =
      '<div class="eyebrow">Stitch network</div><h2>Player trade</h2><div id="trade-panel"></div>';
    if (playing && trade) disposeDialog = mountTradePanel($('#trade-panel'), trade);
  }
  if (type === 'paperdoll') {
    content.innerHTML = '<div id="paperdoll-panel"></div>';
    const root = $('#paperdoll-panel');
    try {
      const { mountPaperdoll } = await import('./paperdoll.js');
      if (content.contains(root)) disposeDialog = mountPaperdoll(root, game);
    } catch {
      if (content.contains(root))
        root.textContent = 'Equipment could not load. Reopen the panel to retry.';
    }
  }
  if (type === 'frontier') {
    content.innerHTML =
      '<div class="eyebrow">Shard rules</div><h2>The frontier</h2><div id="frontier-panel"></div>';
    disposeDialog = mountFrontierPanel($('#frontier-panel'), session ? frontier : null);
  }
  if (type === 'party') {
    content.innerHTML = `<div class="eyebrow">Stitch network</div><h2>Traveling party</h2><div id="party-panel"></div><p><button class="outline-button" data-open="guild">Guild hall</button></p>`;
    const root = $('#party-panel');
    if (!session)
      root.innerHTML =
        '<p>Join the shared shard to find other travelers.</p><button data-open="identity" class="outline-button">Network settings</button>';
    else {
      try {
        const { mountPartyPanel } = await import('./party-panel.js');
        if (content.contains(root)) disposeDialog = mountPartyPanel(root, session, game);
      } catch {
        if (content.contains(root))
          root.textContent = 'Party controls could not load. Reopen the panel to retry.';
      }
    }
  }
  if (!dialog.open) dialog.showModal();
  keys.clear();
  gateNav();
}
async function ensureIdentity() {
  if (identity) return identity;
  const result = await getPrismIdentity();
  identity = result.id;
  game.setIdentity(identity);
  return identity;
}
function openLock(id) {
  if (!navigator.locks) return Promise.resolve(true);
  return new Promise((resolve, reject) => {
    navigator.locks
      .request('shards-of-verdant:' + id, { ifAvailable: true }, async (lock) => {
        if (!lock) {
          resolve(false);
          return;
        }
        await new Promise((release) => {
          releaseLock = release;
          resolve(true);
        });
      })
      .catch(reject);
  });
}
async function enter(resume) {
  if (busy || playing) return;
  busy = true;
  const entrance = resume ? $('#resume') : $('#create-form .enter');
  if (entrance) entrance.disabled = true;
  let created = false;
  try {
    await ensureIdentity();
    const { createWorldView } = await import('./world.js');
    if (resume) {
      if (!(await openLock(selectedSave)))
        throw Error('This character is already playing in another tab.');
      const r = game.selectCharacter(selectedSave);
      if (!r.ok) throw Error(r.message);
    } else {
      const r = await game.createCharacterSafely({
        name: $('#character-name').value,
        template: selectedPath,
        home: $('#starting-town').value,
        custom,
        appearance: { color: tunic },
      });
      if (!r.ok) throw Error(r.message);
      selectedSave = r.id;
      created = true;
      if (!(await openLock(selectedSave)))
        throw Error('This character is already playing in another tab.');
    }
    tab = 'nearby';
    currentContext = null;
    areaMode = null;
    remoteLog = [];
    logKey = '';
    peers = [];
    timestamp = 0;
    play.innerHTML = playShell();
    gate.hidden = true;
    play.hidden = false;
    playing = true;
    document.title = 'The Open Marches · Shards of Verdant';
    preferredAtlasId = meetingTown()?.id || null;
    zoom = 1;
    play.classList.remove('expanded-map');
    const canvas = $('#world');
    world = createWorldView(canvas, {
      onAtmosphere({ period, weather, time, enabled }) {
        const sky = $('#sky-state');
        if (sky) {
          sky.textContent = [time, period, enabled ? weather : ''].filter(Boolean).join(' · ');
          sky.setAttribute('aria-pressed', String(enabled));
        }
      },
      onTile(x, y) {
        if (areaMode === 'house') {
          areaMode = null;
          act('placeHouse', { x, y });
        } else act('walkTo', { x, y });
        canvas.focus({ preventScroll: true });
      },
      onEntity(entity) {
        if (peers.some((p) => p.id === entity.id)) {
          openDialog('party');
          return;
        }
        act('interact', { id: entity.id });
        canvas.focus({ preventScroll: true });
      },
    });
    trade = createTrade(game, {
      send: (id, msg) => session?.tradeSend(id, msg),
      notify: (text) => {
        journal(text, 'trade');
        toast(text);
      },
    });
    guild = createGuild({ identity, character: game.getState().character, session: () => session });
    bindGame();
    paintGame(game.getState());
    gateNav();
    registerPlayControls();
    canvas.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    frame = requestAnimationFrame(frameStep);
    if ($('#join-stitch').checked) startNetwork();
  } catch (error) {
    if (playing) leave();
    else {
      releaseLock?.();
      releaseLock = null;
    }
    const msg = error.message || 'The realm could not open.';
    $('#form-error').textContent = msg;
    toast(msg);
    if (created) paintRoster();
  } finally {
    busy = false;
    if (entrance) entrance.disabled = false;
  }
}
function leave() {
  if (!playing) return;
  lastMove = 0;
  keys.clear();
  cancelAnimationFrame(frame);
  game.save();
  stopNetwork();
  guild?.close();
  guild = null;
  trade = null;
  playing = false;
  world?.destroy();
  world = null;
  modelOff?.();
  modelOff = null;
  releaseLock?.();
  releaseLock = null;
  closeDialog();
  clearTimeout(speechTimer);
  play.replaceChildren();
  play.hidden = true;
  gate.hidden = false;
  composing = false;
  if (!game.getState().persistenceWarning) game = createGame({ identity: identity || 'local' });
  paintRoster();
  gateNav();
  document.title = 'Shards of Verdant · Realm Gate';
  window.scrollTo(0, 0);
}
function registerPlayControls() {
  $('#leave').onclick = leave;
  $('#chat-form').onsubmit = (e) => {
    e.preventDefault();
    const input = $('#chat-text'),
      text = input.value.trim().slice(0, 240);
    if (!text) return;
    const spoken = act('say', { text });
    session?.say(text);
    putSpeech(spoken?.reply || game.getState().character.name + ': ' + text);
    input.value = '';
  };
}
function changeTab(id) {
  tab = id;
  const sheet = $('#sheet-body');
  if (sheet) sheet.scrollTop = 0;
  paintGame(game.getState());
}
function handleAction(b) {
  const { act: type, item, id, recipe, spell, skill, direction, command, mode } = b.dataset;
  if (type === 'showCraft') {
    changeTab('craft');
    return;
  }
  if (type === 'inspectItem') {
    toast(ITEMS[item].name + ' is equipped.');
    return;
  }
  if (type === 'prepareHouse') {
    areaMode = 'house';
    toast('Choose a clear patch of grass beside you for your cottage.');
    $('#world').focus();
    return;
  }
  const qty = Number($('#trade-qty')?.value || 1);
  const r = act(type, { item, id, recipe, spell, skill, direction, command, mode, qty });
  if (type === 'select' && r?.ok) changeTab('nearby');
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button,a');
  if (!b) return;
  if (b.hasAttribute('data-copy-meeting')) {
    const input = content.querySelector('.meeting-url');
    if (input) {
      input.hidden = false;
      input.select();
      navigator.clipboard
        ?.writeText(input.value)
        .then(() => toast('Meeting link copied.'))
        .catch(() => toast('Select and copy the meeting link.'));
    }
    return;
  }
  if (b.dataset.nav) {
    e.preventDefault();
    openDialog(b.dataset.nav);
    return;
  }
  if (b.dataset.open) {
    e.preventDefault();
    openDialog(b.dataset.open, b.dataset.destination);
    return;
  }
  if (b.dataset.guide) {
    openDialog('guide', b.dataset.guide);
    return;
  }
  if (b.dataset.path) {
    custom = null;
    selectedPath = b.dataset.path;
    tunic = { warrior: '#766640', ranger: '#536b49', mage: '#756486' }[selectedPath];
    paintPaths();
    $('.path-choice[aria-pressed=true]').focus({ preventScroll: true });
    return;
  }
  if (b.dataset.save) {
    selectedSave = b.dataset.save;
    paintRoster();
    return;
  }
  if (b.hasAttribute('data-new')) {
    composing = true;
    paintRoster();
    $('#character-name').focus();
    return;
  }
  if (b.hasAttribute('data-back-roster')) {
    composing = false;
    paintRoster();
    return;
  }
  if (b.id === 'resume') {
    enter(true);
    return;
  }
  if (b.dataset.view && playing) {
    const kind = b.dataset.view;
    if (kind === 'expand') {
      const expanded = play.classList.toggle('expanded-map');
      b.setAttribute('aria-pressed', String(expanded));
    } else if (kind === 'weather') {
      world?.setWeatherEnabled?.(!world.atmosphere?.()?.enabled);
    } else if (kind === 'center') {
      world?.centerPlayer();
    } else {
      zoom = Math.max(0.75, Math.min(1.6, zoom + (kind === 'in' ? 0.15 : -0.15)));
      world?.setZoom(zoom);
    }
    return;
  }
  if (b.dataset.tab && playing) {
    changeTab(b.dataset.tab);
    return;
  }
  if (b.dataset.act && playing) {
    handleAction(b);
    return;
  }
  if (b.dataset.travel && playing) {
    closeDialog();
    const entity = game.getState().entities.find((o) => o.id === b.dataset.travel);
    if (entity) {
      const r = act('interact', { id: entity.id });
      if (r?.walking) toast('Walking to ' + entity.name + '.');
    }
    return;
  }
  if (b.hasAttribute('data-network-toggle')) {
    if (networkStatus.state === 'offline') startNetwork();
    else stopNetwork();
  }
});
document.addEventListener('keydown', (e) => {
  if (
    !playing ||
    dialog.open ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey ||
    /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) ||
    e.target.isContentEditable
  )
    return;
  const key = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(key)) {
    e.preventDefault();
    keys.add(key);
    return;
  }
  if (e.repeat) return;
  if (key === 'm') {
    openDialog('atlas');
    return;
  }
  const shortcut = { t: 'travel', i: 'pack', k: 'skills', c: 'craft', j: 'journal', b: 'spells' }[
    key
  ];
  if (shortcut) {
    changeTab(shortcut);
    return;
  }
  if ((key === 'tab' && !e.shiftKey && e.target.id === 'world') || key === 'f') {
    if (key === 'f') e.preventDefault();
    act('war');
  }
  if (key === 'escape') {
    areaMode = null;
    keys.clear();
    $('#chat-text').focus();
  }
  if (key === 'enter' && e.target.id === 'world') {
    e.preventDefault();
    $('#chat-text').focus();
  }
});
document.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());
window.addEventListener('pagehide', () => {
  keys.clear();
  if (playing) leave();
});
window.addEventListener('pageshow', async (event) => {
  if (event.persisted) {
    const held = await activeSession();
    identity = held?.prism || null;
    game.setIdentity(identity || 'local');
    paintRoster();
  }
});
document.addEventListener('visibilitychange', () => {
  keys.clear();
  if (document.hidden && playing) game.save();
});
dialog.addEventListener('close', clearModal);
$('.dialog-close').onclick = closeDialog;
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) {
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      closeDialog();
  }
});
$('#identity').onclick = () => openDialog('identity');
$('#audio').onclick = async () => {
  try {
    const on = await toggleAmbience();
    $('#audio').innerHTML = icon(on ? 'sound' : 'mute');
    $('#audio').setAttribute('aria-label', on ? 'Mute ambience' : 'Enable ambience');
    $('#audio').title = on ? 'Mute ambience' : 'Enable ambience';
  } catch (err) {
    toast(err.message);
  }
};
$('#roll-name').onclick = () => {
  nameIndex = (nameIndex + 1 + Math.floor(Math.random() * (names.length - 1))) % names.length;
  $('#character-name').value = names[nameIndex];
  $('#form-error').textContent = '';
};
$('#create-form').onsubmit = (e) => {
  e.preventDefault();
  $('#form-error').textContent = '';
  enter(false);
};
$('#starting-town').innerHTML = SETTLEMENTS.map(
  (t) => `<option value="${esc(t.id)}">${esc(t.name)}</option>`,
).join('');
const rendezvousTown = meetingTown();
if (rendezvousTown) {
  $('#starting-town').value = rendezvousTown.id;
  preferredAtlasId = rendezvousTown.id;
  $('#meeting-banner').hidden = false;
  $('#meeting-banner').textContent =
    'A traveler invited you to meet in ' + rendezvousTown.name + '.';
}
$('#chapter-cards').innerHTML = chapters
  .map(
    (ch) =>
      `<button class="chapter-card" data-guide="${ch.id}"><img class="chapter-art" src="./assets/illustrations/${ch.image}.webp" alt=""><span class="chapter-text"><strong>${ch.title}</strong><small>${ch.desc}</small></span>${icon('chevron')}</button>`,
  )
  .join('');
document.querySelector('.brand').onclick = (e) => {
  e.preventDefault();
  closeDialog();
  if (playing) leave();
  else window.scrollTo({ top: 0 });
};
paintPaths();
try {
  const held = await activeSession();
  if (held) {
    identity = held.prism;
    game.setIdentity(identity);
  }
} catch {
  toast('Browser storage is unavailable. Allow site storage to create a character.');
}
paintRoster();
$('#create-form .enter').disabled = false;
content.addEventListener('shard-restored', () => paintRoster());
if (['#guide', '#atlas'].includes(location.hash)) openDialog(location.hash.slice(1));
