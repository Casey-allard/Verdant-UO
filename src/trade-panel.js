import { ITEMS } from './catalog.js';
import { escapeHtml as esc } from './view-helpers.js';

const itemName = (id) => (id === 'gold' ? 'Gold' : ITEMS[id]?.name || id);
const offerName = (lot) => (lot ? lot.qty + ' × ' + itemName(lot.item) : 'No offer');
export function mountTradePanel(root, trade) {
  let item = 'gold',
    qty = '1',
    feedback = '';
  function paint() {
    const prevFocus = document.activeElement;
    const field =
      prevFocus === root.querySelector('input')
        ? 'input'
        : prevFocus === root.querySelector('select')
          ? 'select'
          : null;
    const s = trade.state(),
      t = s.trade;
    let html = '';
    if (!t) {
      html = '<p>Choose a nearby traveler to exchange an item or gold.</p>';
      for (const peer of s.peers)
        html += `<button class="outline-button" data-peer="${esc(peer.id)}">Invite ${esc(peer.name)}</button> `;
      if (!s.peers.length) html += '<p>There are no travelers within two paces.</p>';
    } else if (t.phase === 'invited') {
      html = `<p>${esc(t.name)} invites you to trade.</p><div class="button-row"><button class="gold-button" data-command="join">Open exchange</button><button class="outline-button" data-command="cancel">Decline</button></div>`;
    } else {
      const present = s.online.some((p) => p.id === t.peer && p.characterId === t.peerChar);
      const options = { gold: s.character.gold, ...s.character.inventory };
      if (t.offer) options[t.offer.item] = (options[t.offer.item] || 0) + t.offer.qty;
      if (!options[item]) item = Object.keys(options).find((k) => options[k] > 0) || 'gold';
      html = `<h3>${esc(t.name)}</h3><p>${present ? 'Connected' : 'Disconnected · your exchange is saved.'}</p>
      <div class="item-row"><span><strong>Your offer</strong><small>${esc(offerName(t.offer))}${t.accepted ? ' · accepted' : ''}</small></span></div>
      <div class="item-row"><span><strong>Their offer</strong><small>${esc(offerName(t.peerOffer))}${t.peerAccepted ? ' · accepted' : ''}</small></span></div>`;
      if (t.phase === 'open') {
        html += `<div class="training-form"><fieldset><legend>Reserve an offer</legend><div class="creation-skills"><label>Item<select aria-label="Trade item">${Object.entries(
          options,
        )
          .filter(([, n]) => n > 0)
          .map(
            ([id, n]) =>
              `<option value="${esc(id)}" ${id === item ? 'selected' : ''}>${esc(itemName(id))} (${n})</option>`,
          )
          .join(
            '',
          )}</select></label><label>Quantity<input type="number" min="1" max="999999" value="${esc(qty)}" inputmode="numeric"></label></div>
        <button class="outline-button" data-command="offer">Reserve offer</button></fieldset></div>
        <p>Changing an offer clears both acceptances. Reserved goods stay out of your backpack until settlement.</p>
        <button class="gold-button" data-command="accept" ${!present || !t.offer || !t.peerOffer || t.accepted ? 'disabled' : ''}>Accept both offers</button> `;
      } else if (t.phase === 'inviting') html += '<p>Waiting for the other traveler to join.</p>';
      else html += '<p>Both offers are locked. Rejoin with these characters to finish settlement.</p>';
      html += '<button class="outline-button" data-command="cancel">Cancel exchange</button>';
    }
    if (s.records.some((r) => r.phase === 'aborted' || r.phase === 'committed')) {
      html +=
        '<h3>Receipts</h3>' +
        s.records
          .filter((r) => r.phase === 'aborted' || r.phase === 'committed')
          .slice(-4)
          .reverse()
          .map(
            (r) =>
              `<p><strong>${r.phase === 'committed' ? 'Completed' : 'Canceled'}</strong> · ${esc(r.name)}<br>${esc(offerName(r.offer))} ⇄ ${esc(offerName(r.peerOffer))}${r.acknowledged ? '' : ' · awaiting confirmation'}</p>`,
          )
          .join('');
    }
    if (feedback) html += `<p role="status">${esc(feedback)}</p>`;
    if (root._tradeHtml !== html) {
      root.innerHTML = html;
      root._tradeHtml = html;
      if (field) root.querySelector(field)?.focus({ preventScroll: true });
    }
  }
  function input(e) {
    if (e.target.tagName === 'INPUT') qty = e.target.value;
    if (e.target.tagName === 'SELECT') item = e.target.value;
  }
  function click(e) {
    const button = e.target.closest('button');
    if (!button || !root.contains(button)) return;
    const command = button.dataset.command;
    const r = button.dataset.peer
      ? trade.invite(button.dataset.peer)
      : command === 'offer'
        ? trade.offer(item, Number(qty))
        : trade[command]?.();
    feedback = r?.message || '';
    paint();
  }
  const off = trade.subscribe(paint);
  root.addEventListener('click', click);
  root.addEventListener('input', input);
  root.addEventListener('change', input);
  if (!document.querySelector('link[href$="custom-creation.css"]')) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('./custom-creation.css', import.meta.url).href;
    document.head.append(link);
  }
  paint();
  return () => {
    off();
    root.removeEventListener('click', click);
    root.removeEventListener('input', input);
    root.removeEventListener('change', input);
  };
}
