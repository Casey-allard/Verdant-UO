import { ITEMS } from './catalog.js';
import { paintDoll, paintItem } from './paperdoll-art.js';
import { escapeHtml as esc } from './view-helpers.js';

const slots = { weapon: 'Main hand', offhand: 'Off hand', armor: 'Body' };
const draggableType = 'application/x-greyhaven-item';
const usable = new Set(['food', 'supply', 'relic', 'deed']);
function loadStyles() {
  if (document.querySelector('[data-paperdoll-style]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('./paperdoll.css', import.meta.url).href;
  link.dataset.paperdollStyle = '';
  document.head.append(link);
}
function cell(token, item, label, count, slot) {
  const has = Boolean(item),
    name = has ? ITEMS[item]?.name : 'Empty';
  const aria = slot ? `${slots[slot]} · ${name}` : name + (count > 1 ? ` · ${count} in backpack` : '');
  return `<button type="button" class="pd-cell ${slot ? 'pd-slot' : 'pd-stack'}" data-token="${esc(token)}" ${slot ? `data-slot="${slot}"` : ''} ${has ? `draggable="true" data-item="${esc(item)}"` : ''} aria-label="${esc(aria)}" title="${esc(aria)}" aria-pressed="false">
    <span class="pd-objects">${has ? `<canvas data-item-art="${esc(item)}" width="32" height="32" aria-hidden="true"></canvas>` : '<span class="pd-empty" aria-hidden="true">◇</span>'}${count > 1 ? `<b>${count}</b>` : ''}</span>
    ${label ? `<span class="pd-label">${esc(label)}</span>` : ''}</button>`;
}
function looseItems(c) {
  return Object.entries(c.inventory)
    .filter(([id]) => ITEMS[id])
    .map(([id, count]) => [id, count - (c.equipment[ITEMS[id].type] === id ? 1 : 0)])
    .filter(([, count]) => count > 0);
}
function facts(item) {
  const values = [item.type];
  if (item.damage) values.push(`${item.damage} damage`);
  if (item.defense) values.push(`${item.defense} defense`);
  if (item.range) values.push(`${item.range}-tile range`);
  if (item.skill) values.push(item.skill);
  return values.join(' · ');
}
export function mountPaperdoll(root, game) {
  loadStyles();
  let selected = 'slot:weapon',
    signature = '',
    carried = null,
    lastMessage = '';
  root.innerHTML = `<section class="pd-panel" aria-label="Character paperdoll"><div class="eyebrow">Character paperdoll</div><h2 class="pd-name"></h2>
    <div class="pd-body"><figure class="pd-display" data-equip-zone><canvas width="138" height="186" class="pd-figure"></canvas></figure>
      <div class="pd-storage"><h3>Equipment</h3><div class="pd-slots" aria-label="Equipment slots"></div>
      <div class="pd-bag" data-pack-zone><div class="pd-bag-header"><h3>Backpack</h3><span class="pd-gold"></span></div><div class="pd-grid" aria-label="Backpack items"></div></div>
      <div class="pd-inspect"></div></div></div><p class="pd-help">Drag gear onto the figure to wear it, or back into the pack to remove it. Select an item for button controls.</p><div class="pd-feedback" role="status" aria-live="polite"></div></section>`;
  const q = (selector) => root.querySelector(selector);
  function status(text) {
    lastMessage = text || '';
    q('.pd-feedback').textContent = lastMessage;
  }
  function selection(c) {
    const [from, key] = selected.split(':');
    return { from, key, id: from === 'slot' ? c.equipment[key] : key };
  }
  function inspect(c) {
    const { from, key, id } = selection(c),
      item = ITEMS[id];
    for (const el of root.querySelectorAll('[data-token]'))
      el.setAttribute('aria-pressed', String(el.dataset.token === selected));
    const title = item?.name || slots[key] + ' · Empty';
    const detail = item ? facts(item) : 'Choose compatible gear in your backpack.';
    const command = item
      ? from === 'slot'
        ? 'unequip'
        : Object.hasOwn(slots, item.type)
          ? 'equip'
          : usable.has(item.type)
            ? 'use'
            : null
      : null;
    const verb =
      command === 'unequip' ? 'Remove' : command === 'equip' ? 'Equip' : command === 'use' ? 'Use' : '';
    q('.pd-inspect').innerHTML =
      `<div><strong>${esc(title)}</strong><small>${esc(detail)}</small></div>${command ? `<button type="button" class="action-btn" data-doll-action="${command}">${verb}</button>` : ''}`;
  }
  function redraw() {
    const c = game.getState().character;
    if (!c) return;
    const fingerprint = JSON.stringify([
      c.id,
      c.name,
      c.template,
      c.appearance,
      c.equipment,
      c.inventory,
      c.gold,
      c.dead,
    ]);
    if (fingerprint === signature || carried) return;
    signature = fingerprint;
    const focus = root.contains(document.activeElement)
      ? {
          token: document.activeElement.dataset.token,
          action: document.activeElement.dataset.dollAction,
        }
      : null;
    q('.pd-name').textContent = c.name;
    const figure = q('.pd-figure');
    figure.setAttribute('role', 'img');
    figure.setAttribute(
      'aria-label',
      c.name +
        ' wearing ' +
        Object.values(c.equipment)
          .filter((id) => ITEMS[id])
          .map((id) => ITEMS[id].name)
          .join(', '),
    );
    paintDoll(figure, c);
    q('.pd-slots').innerHTML = Object.entries(slots)
      .map(([slot, label]) => cell('slot:' + slot, c.equipment[slot], label, 0, slot))
      .join('');
    const stacks = looseItems(c);
    q('.pd-gold').textContent = c.gold + ' gold';
    q('.pd-grid').innerHTML = stacks.length
      ? stacks.map(([id, count]) => cell('bag:' + id, id, null, count)).join('')
      : '<small class="pd-no-items">Your pack is empty.</small>';
    if (selected.startsWith('bag:') && !stacks.some(([id]) => selected === 'bag:' + id)) {
      const slot = Object.keys(slots).find((s) => c.equipment[s] === selected.slice(4));
      selected = slot ? 'slot:' + slot : stacks.length ? 'bag:' + stacks[0][0] : 'slot:weapon';
    }
    for (const canvas of root.querySelectorAll('[data-item-art]'))
      paintItem(canvas, canvas.dataset.itemArt, ITEMS[canvas.dataset.itemArt].type);
    inspect(c);
    if (focus?.token) {
      const same =
        [...root.querySelectorAll('[data-token]')].find((el) => el.dataset.token === focus.token) ||
        root.querySelector('[aria-pressed="true"]');
      same?.focus({ preventScroll: true });
    } else if (focus?.action)
      (q('[data-doll-action]') || root.querySelector('[aria-pressed="true"]'))?.focus({
        preventScroll: true,
      });
  }
  function execute(type, item, slot) {
    const before = selected;
    if (type === 'equip') selected = 'slot:' + ITEMS[item].type;
    else if (type === 'unequip') selected = 'bag:' + item;
    const result = game.act(type, type === 'unequip' ? { slot } : { item });
    if (!result?.ok) selected = before;
    signature = '';
    redraw();
    status(result?.message);
  }
  function click(event) {
    const c = game.getState().character;
    if (!c) return;
    const control = event.target.closest('[data-doll-action],[data-token]');
    if (!control || !root.contains(control)) return;
    if (control.dataset.token) {
      selected = control.dataset.token;
      inspect(c);
      status('');
      return;
    }
    const { id, key } = selection(c);
    execute(control.dataset.dollAction, id, key);
  }
  function start(event) {
    const button = event.target.closest('[data-item][data-token]');
    if (!button || !root.contains(button) || !event.dataTransfer) return;
    carried = { item: button.dataset.item, slot: button.dataset.slot || null };
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData(draggableType, button.dataset.token);
    root.classList.add('pd-dragging');
  }
  function over(event) {
    if (!carried) return;
    const zone = event.target.closest('[data-equip-zone],[data-slot],[data-pack-zone]');
    root.querySelector('.pd-drop')?.classList.remove('pd-drop');
    if (!zone || !root.contains(zone)) return;
    event.preventDefault();
    zone.classList.add('pd-drop');
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
  }
  function end() {
    carried = null;
    root.classList.remove('pd-dragging');
    root.querySelector('.pd-drop')?.classList.remove('pd-drop');
    redraw();
  }
  function drop(event) {
    if (!carried) return;
    event.preventDefault();
    const { item, slot } = carried;
    const zone = event.target.closest('[data-equip-zone],[data-slot],[data-pack-zone]');
    end();
    if (!zone || !root.contains(zone)) return;
    if (zone.hasAttribute('data-pack-zone')) {
      if (slot) execute('unequip', item, slot);
      return;
    }
    const type = ITEMS[item]?.type;
    if (!Object.hasOwn(slots, type) || (zone.dataset.slot && zone.dataset.slot !== type)) {
      status('That item does not fit this equipment slot.');
      return;
    }
    if (!slot) execute('equip', item, type);
  }
  const listeners = { click, dragstart: start, dragover: over, dragend: end, drop };
  for (const [name, handler] of Object.entries(listeners)) root.addEventListener(name, handler);
  const unsubscribe = game.subscribe(redraw);
  redraw();
  return () => {
    unsubscribe();
    for (const [name, handler] of Object.entries(listeners)) root.removeEventListener(name, handler);
    root.classList.remove('pd-dragging');
  };
}
