import { icon, escapeHtml as esc, paths } from './view-helpers.js';
import { ITEMS, RECIPES, STOCK, SPELLS, GUIDES } from './catalog.js';

import { explorationInfo } from './exploration.js';
import { citizenName } from './townsfolk.js';
import { mapEntities } from './map.js';
import { FIELD_BOSSES } from './field-bosses.js';
import { EXPEDITIONS } from './adventures.js';
const vendors = mapEntities.filter((e) => e.kind === 'vendor' && !e.wild);
const tabs = {
  nearby: 'Nearby',
  pack: 'Backpack',
  skills: 'Skills',
  craft: 'Craft',
  spells: 'Spellbook',
  journal: 'Journal',
  travel: 'Travel',
};
const label = (id) => ITEMS[id]?.name || id;
const goods = (items) =>
  Object.entries(items)
    .map(([id, n]) => n + ' × ' + label(id))
    .join(', ');
const distance = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const button = (text, action, attrs = '') =>
  `<button type="button" class="action-btn" data-act="${action}" ${attrs}>${text}</button>`;
const row = (title, detail, action = '') =>
  `<div class="item-row"><span><strong>${esc(title)}</strong>${detail ? `<small>${esc(detail)}</small>` : ''}</span>${action}</div>`;
const stat = (title, current, max, cls) =>
  `<div class="stat ${cls}"><div><span>${title}</span><small>${current}/${max}</small></div><i><b style="width:${Math.max(0, Math.min(100, (current / max) * 100))}%"></b></i></div>`;
export function playShell() {
  return `<div class="section-line"><span><i class="diamond"></i> World session</span><button id="leave" class="gate-link">${icon('door', 'tiny')} Character hall</button></div>
 <div class="play-grid"><section class="play-frame map-frame"><div class="map-head"><div>${icon('compass')} <h2 id="region"></h2></div><button class="gate-link" data-open="atlas">Atlas ${icon('map', 'tiny')}</button></div>
 <div class="viewport"><canvas id="world" tabindex="0" aria-label="Open Marches isometric world. Use the arrow keys to move. Explore nearby landmarks in the adjacent panel."></canvas><button class="mini-compass" data-open="atlas" aria-label="Open world atlas"><canvas id="realm-mini"></canvas><small>World atlas ↗</small></button><div class="camera-controls"><button data-view="out" aria-label="Zoom world out">−</button><button data-view="in" aria-label="Zoom world in">+</button><button data-view="center" aria-label="Center on character">◎</button><button data-view="expand" aria-label="Expand world view" aria-pressed="false">⛶</button></div><div id="map-transcript" aria-hidden="true"></div><div class="map-location"><i class="status-dot"></i><span id="coords"></span><button id="sky-state" data-view="weather" aria-label="Toggle regional weather" title="Toggle regional weather effects"></button></div></div>
 <div id="journey-status"></div><div class="toolbar"><button class="tool" data-act="war" id="war-mode">${icon('swords')}<span>Peace mode</span></button><button class="tool" data-tab="pack">${icon('bag')}<span>Backpack</span></button><button class="tool" data-tab="spells">${icon('spark')}<span>Spellbook</span></button><button class="tool" data-open="party">${icon('person')}<span>Party</span></button><button class="tool" data-open="trade">${icon('bag')}<span>Trade</span></button><button class="tool" data-open="frontier">${icon('swords')}<span>Frontier</span></button><button class="tool" data-open="contracts">${icon('book')}<span>Contracts</span></button><button class="tool" data-open="guild">${icon('person')}<span>Guild</span></button></div></section>
 <aside class="play-frame character-sheet"><div class="profile-head"><button class="doll-trigger" data-open="paperdoll" title="Open character paperdoll" aria-label="Open character paperdoll"><img id="player-portrait" alt=""></button><div><div class="eyebrow">Character sheet</div><h2 id="player-name"></h2><small id="player-template"></small></div></div><div class="stat-bars" id="stat-bars"></div><div class="sheet-tabs" aria-label="Character and world panels" role="tablist">${Object.entries(
   tabs,
 )
   .map(([id, name]) => `<button role="tab" class="tab" data-tab="${id}">${name}</button>`)
   .join('')}</div><div id="sheet-body" role="tabpanel" tabindex="0"></div></aside>
 </div><section class="play-frame log-pane"><div class="log-head"><h2>Travel journal</h2><button data-open="identity" class="gate-link" id="net-state">Local play</button></div><div id="log-lines" role="log" tabindex="0"></div><form id="chat-form"><label for="chat-text">Say</label><input id="chat-text" maxlength="240" autocomplete="off" placeholder="Speak, or ask a nearby townsperson about a rumor…"><button class="small-btn">Send ${icon('arrow', 'tiny')}</button></form></section>`;
}
export function paintStats(s) {
  const c = s.character;
  return [
    stat('Health', c.hp, c.maxHp, 'health'),
    stat('Stamina', c.stamina, c.maxStamina, 'stamina'),
    stat('Mana', c.mana, c.maxMana, 'mana'),
  ].join('');
}
export function paintSheet(s, tab, peers) {
  const c = s.character,
    entities = [...s.entities.filter((e) => e.alive !== false), ...s.corpses];
  const selected = entities.find((e) => e.id === s.target);
  const section = (title) => `<h3 class="sheet-heading">${esc(title)}</h3>`;
  const note = (text) => `<p class="sheet-note">${esc(text)}</p>`;
  if (tab === 'nearby') {
    const sorted = entities.slice().sort((a, b) => distance(c, a) - distance(c, b));
    let targetHtml = '';
    if (selected) {
      let acts = button(
        selected.kind === 'sentinel' ? 'Strike seal' : 'Interact',
        'interact',
        `data-id="${esc(selected.id)}"`,
      );
      if (['enemy', 'fieldBoss'].includes(selected.kind))
        acts += button('Attack', 'attack', `data-id="${esc(selected.id)}"`);
      if (['wolf', 'rat'].includes(selected.species) || selected.kind === 'sheep')
        acts += button('Tame', 'tame', `data-id="${esc(selected.id)}"`);
      targetHtml = `<div class="target-box"><small>Selected</small><strong>${esc(selected.name)}${selected.maxHp ? ' · ' + selected.hp + '/' + selected.maxHp : ''}</strong><div class="button-row">${acts}</div></div>`;
    }
    return (
      (s.persistenceWarning
        ? note('Browser storage is unavailable. Progress is held only in this tab. ')
        : '') +
      (c.dead
        ? note('You are a spirit. Seek a healer to regain your body.') +
          button('Walk to a healer', 'respawn')
        : '') +
      targetHtml +
      section('In the vicinity') +
      sorted
        .slice(0, 12)
        .map((e) =>
          row(
            e.name,
            `${e.kind} · ${distance(c, e)} paces`,
            button(
              e.kind === 'sentinel'
                ? 'Strike seal'
                : ['enemy', 'fieldBoss'].includes(e.kind)
                  ? 'Target'
                  : 'Approach',
              ['enemy', 'fieldBoss'].includes(e.kind) ? 'select' : 'interact',
              `data-id="${esc(e.id)}"`,
            ),
          ),
        )
        .join('') +
      (peers.length
        ? section('Other travelers') +
          peers.map((p) => row(p.name, `${p.profession} · ${distance(c, p)} paces`)).join('')
        : '')
    );
  }
  if (tab === 'pack') {
    const list = Object.entries(c.inventory)
      .map(([id, n]) => {
        const worn = Object.values(c.equipment).includes(id);
        if (id === 'houseDeed')
          return row(
            label(id) + ' × ' + n,
            'Place on suitable open ground',
            button('Place', 'prepareHouse'),
          );
        return row(
          label(id) + ' × ' + n,
          worn ? 'Equipped' : ITEMS[id]?.type,
          button(
            worn
              ? 'Inspect'
              : ['weapon', 'armor', 'offhand'].includes(ITEMS[id]?.type)
                ? 'Equip'
                : 'Use',
            worn ? 'inspectItem' : 'use',
            `data-item="${esc(id)}"`,
          ),
        );
      })
      .join('');
    let pet = '';
    if (c.pet) {
      pet =
        section('Companion') +
        row(c.pet.name || 'Tamed companion', c.pet.mode || c.pet.command || 'Companion') +
        '<div class="button-row">' +
        ['follow', 'stay', 'guard', 'attack', 'bandage', 'release']
          .map((command) => button(command, 'pet', `data-command="${command}"`))
          .join('') +
        '</div>';
    }
    return (
      section('Backpack · ' + c.gold + ' gold') +
      '<button class="gate-link" data-open="paperdoll">Open equipment paperdoll →</button> <button class="gate-link" data-open="cottages">Cottage doors →</button>' +
      list +
      pet
    );
  }
  if (tab === 'skills')
    return (
      section('Use-based skills') +
      note(`Strength ${c.stats.str} · Dexterity ${c.stats.dex} · Intelligence ${c.stats.int}`) +
      `<div class="button-row">${button('Track a creature', 'track')}${button('Meditate', 'meditate')}</div>` +
      Object.entries(c.skills)
        .sort((a, b) => b[1] - a[1])
        .map(([k, v]) => {
          const mode = c.skillLocks?.[k] || 'up',
            next = { up: 'locked', locked: 'down', down: 'up' }[mode];
          return row(
            k,
            v.toFixed(1) + ' / 100.0',
            button(
              { up: '↑ Gain', locked: '• Locked', down: '↓ Lower' }[mode],
              'skillLock',
              `data-skill="${esc(k)}" data-mode="${next}" title="Change training behavior for ${esc(k)}"`,
            ),
          );
        })
        .join('')
    );
  if (tab === 'craft')
    return (
      section('Crafting') +
      RECIPES.map((r) =>
        row(
          r.name,
          goods(r.materials) + (r.station ? ' · ' + r.station : ''),
          button('Make', 'craft', `data-recipe="${r.id}"`),
        ),
      ).join('')
    );
  if (tab === 'spells') {
    const runes = s.runes || [],
      activeRune = typeof s.selectedRune === 'object' ? s.selectedRune?.id : s.selectedRune;
    const activeEffects = [
      ['armorUntil', 'Reactive Armor'],
      ['strengthUntil', 'Strength'],
      ['poisonUntil', 'Poisoned'],
    ]
      .filter(([k]) => c.effects?.[k] > Date.now())
      .map(([, name]) => name);
    const runeOptions = runes
      .map((r) =>
        row(
          r.name,
          r.id === activeRune ? 'Selected destination' : 'Travel destination',
          r.id === activeRune ? '' : button('Attune', 'attuneRune', `data-item="${esc(r.id)}"`),
        ),
      )
      .join('');
    const roman = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
    let contents =
      section('Spellbook') +
      note(
        selected
          ? 'Target: ' + selected.name
          : 'Select a creature in Nearby for an offensive spell.',
      );
    if (activeEffects.length) contents += note('Status · ' + activeEffects.join(', '));
    if (runes.length) contents += section('Travel runes') + runeOptions;
    let previous;
    for (const spell of SPELLS) {
      if (spell.circle && spell.circle !== previous) {
        contents += `<div class="circle-name">Circle ${roman[spell.circle]}</div>`;
        previous = spell.circle;
      }
      contents += row(
        spell.name + ' · ' + spell.words,
        spell.mana + ' mana · ' + goods(spell.reagents),
        button(
          'Cast',
          'cast',
          `data-spell="${spell.id}" title="${esc(spell.description || spell.name)}"`,
        ),
      );
    }
    return contents;
  }
  if (tab === 'travel') {
    const log = explorationInfo(c),
      vendor = vendors.reduce((a, b) => (distance(c, b) < distance(c, a) ? b : a));
    const routes = s.passages?.options || [];
    const links =
      '<div class="travel-links"><button data-open="atlas">World atlas ↗</button><button data-open="contracts">Contracts</button><button data-open="guild">Guild hall</button><button data-open="cottages">Cottage doors</button></div>';
    const stations = routes.length
      ? routes
          .map((p) =>
            row(
              p.name,
              p.fare + ' gold · ' + Math.ceil(p.durationMs / 1000) + ' seconds',
              button(
                p.mode === 'ferry' ? 'Book ferry' : 'Book coach',
                'bookPassage',
                `data-id="${esc(p.id)}"`,
              ),
            ),
          )
          .join('')
      : row(
          citizenName(vendor),
          'Book passage at a provisioner',
          button('Approach', 'interact', `data-id="${esc(vendor.id)}"`),
        );
    const survey = log.chart
      ? note(log.chart.clue) +
        row(
          log.chart.surveyed ? 'Close survey recorded' : 'Find the search area',
          'Read your bearings in the travel journal',
          button('Survey', 'survey') + button('Dig', 'digTreasure'),
        )
      : row(
          'Local treasure chart',
          '9 gold at a provisioner, including a spade',
          button('Buy chart', 'obtainChart'),
        );
    return (
      links +
      section('Coach & ferry') +
      stations +
      section('Survey case') +
      note(
        log.visited.length +
          ' of ' +
          log.landmarks.length +
          ' landmarks visited · ' +
          log.recovered.length +
          ' caches recovered',
      ) +
      survey +
      section('Expeditions') +
      EXPEDITIONS.map((d) => {
        const progress = s.expeditions?.find((e) => e.id === d.id);
        return row(
          d.title,
          (progress?.due ? 'Return for payment. ' : progress?.accepted ? progress.hint + ' ' : '') +
            d.patron +
            ' · ' +
            d.town,
          `<button class="action-btn" data-open="atlas" data-destination="${esc(d.id)}">Map</button>` +
            button('Patron', 'interact', `data-id="${esc(d.giver.id)}"`),
        );
      }).join('') +
      section('Field hunts') +
      FIELD_BOSSES.map((b) => {
        const hunt = s.hunts?.find((h) => h.id === b.id);
        const status = hunt?.respawnAt
          ? ' · Lair quiet'
          : hunt?.maxHp
            ? ' · ' + hunt.hp + '/' + hunt.maxHp + ' health'
            : '';
        return row(
          b.name,
          b.region + status,
          `<button class="action-btn" data-open="atlas" data-destination="${esc(b.id)}">Track</button>`,
        );
      }).join('')
    );
  }
  if (tab === 'journal')
    return (
      section('Traveler’s journal') +
      '<div class="travel-links"><button data-open="contracts">Town contracts</button><button data-tab="travel">Survey case & expeditions</button></div>' +
      GUIDES.map((g) => row((c.goals[g.id] ? '✓ ' : '◇ ') + g.name, g.text)).join('')
    );
  if (tab === 'service' && s.context) {
    const context = s.context;
    const close = `<button class="gate-link" data-tab="nearby">Back to nearby</button>`;
    const amount = `<label class="quantity">Quantity <input id="trade-qty" type="number" min="1" max="999999" value="1" inputmode="numeric"></label>`;
    if (context.type === 'vendor')
      return (
        close +
        section(context.title) +
        '<div class="travel-links"><button data-open="contracts">Contract board</button><button data-tab="travel">Coach & ferry</button></div>' +
        amount +
        section('Buy · ' + c.gold + ' gold') +
        (s.market?.stock || STOCK)
          .map((id) =>
            row(
              label(id),
              (s.market?.buy[id] ?? ITEMS[id].price) + ' gold',
              button('Buy', 'buy', `data-item="${id}"`),
            ),
          )
          .join('') +
        section('Sell from backpack') +
        Object.entries(c.inventory)
          .map(([id, n]) =>
            row(
              label(id) + ' × ' + n,
              (s.market?.sell[id] ?? Math.max(1, Math.floor(ITEMS[id].price * 0.5))) + ' gold',
              button('Sell', 'sell', `data-item="${id}"`),
            ),
          )
          .join('')
      );
    if (context.type === 'bank' || context.type === 'house') {
      const vault = context.type === 'bank' ? c.bank : c.house?.storage,
        act = context.type;
      if (!vault) return close;
      return (
        close +
        section(context.title) +
        amount +
        section('Deposit') +
        Object.entries({ gold: c.gold, ...c.inventory })
          .filter(([, n]) => n > 0)
          .map(([id, n]) =>
            row(
              label(id) + ' × ' + n,
              '',
              button('Deposit', act, `data-item="${id}" data-direction="deposit"`),
            ),
          )
          .join('') +
        section('Withdraw') +
        Object.entries({ gold: vault.gold, ...vault.items })
          .filter(([, n]) => n > 0)
          .map(([id, n]) =>
            row(
              label(id) + ' × ' + n,
              '',
              button('Withdraw', act, `data-item="${id}" data-direction="withdraw"`),
            ),
          )
          .join('')
      );
    }
    if (context.type === 'trainer')
      return (
        close +
        section(context.title) +
        note('A lesson costs 5 gold.') +
        Object.entries(c.skills)
          .filter(([, n]) => n < 30)
          .map(([name, n]) =>
            row(name, n.toFixed(1), button('Train', 'train', `data-skill="${esc(name)}"`)),
          )
          .join('')
      );
    return (
      close +
      section(context.title) +
      note('You can craft here using the materials in your pack.') +
      button('View recipes', 'showCraft')
    );
  }
  return '';
}
export function attachUi(state, tab, peers) {
  const c = state.character;
  if (!c) return;
  const patch = (id, html) => {
    const el = document.getElementById(id);
    if (el._html !== html) {
      el.innerHTML = html;
      el._html = html;
    }
  };
  const text = (id, value) => {
    const el = document.getElementById(id);
    if (el.textContent !== String(value)) el.textContent = value;
  };
  const j = state.journey,
    paid = j?.mode === 'coach' || j?.mode === 'ferry';
  patch(
    'journey-status',
    j
      ? `<span>${icon('compass', 'tiny')} ${esc(j.title)} <small>· ${paid ? Math.ceil(j.remainingMs / 1000) + 's to arrival' : j.remainingTiles + ' tiles remaining'}</small></span>${button(paid ? 'Cancel & refund' : 'Stop', paid ? 'cancelPassage' : 'stopJourney')}`
      : '',
  );
  text('region', state.region);
  text('coords', c.x + ' / ' + c.y);
  text('player-name', c.name);
  text(
    'player-template',
    (paths[c.template]?.name || c.template) + (c.dead ? ' · Spirit' : ' · ' + c.gold + ' gold'),
  );
  const portrait = document.getElementById('player-portrait');
  const img = './assets/illustrations/' + (paths[c.template] ? c.template : 'warrior') + '.webp';
  if (portrait.getAttribute('src') !== img) portrait.setAttribute('src', img);
  patch('stat-bars', paintStats(state));
  const sheet = document.getElementById('sheet-body'),
    qty = sheet.querySelector('#trade-qty')?.value;
  patch('sheet-body', paintSheet(state, tab, peers));
  if (qty && sheet.querySelector('#trade-qty')) sheet.querySelector('#trade-qty').value = qty;
  document
    .querySelectorAll('.sheet-tabs .tab')
    .forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  const war = document.querySelector('#war-mode');
  war.setAttribute('aria-pressed', String(state.warMode));
  war.lastElementChild.textContent = state.warMode ? 'War mode' : 'Peace mode';
}
