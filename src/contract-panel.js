const element = (tag, text) => Object.assign(document.createElement(tag), { textContent: text || '' });

export function mountContractPanel(root, game) {
  const body = element('div'),
    status = element('p');
  status.setAttribute('role', 'status');
  root.replaceChildren(body, status);
  let previous = '';
  function action(label, type, id) {
    const b = element('button', label);
    b.className = 'action-btn';
    b.type = 'button';
    b.dataset.contract = id;
    b.dataset.contractAction = type;
    b.addEventListener('click', () => {
      const answer = game.act(type, { id });
      status.textContent = answer?.message || '';
      paint();
    });
    return b;
  }
  function list(container, contracts, active, market) {
    for (const entry of contracts) {
      const card = element('article');
      card.className = 'item-row';
      const text = element('div');
      text.append(element('strong', entry.name), element('p', entry.description));
      if (entry.target)
        text.append(element('small', entry.target.name + ' · ' + entry.target.x + ', ' + entry.target.y));
      const dest = entry.destinationName || entry.destination;
      const total = entry.required || entry.objective?.qty || 1;
      text.append(
        element(
          'small',
          (dest ? 'Deliver to ' + dest + ' · ' : '') +
            (active ? (entry.progress || 0) + ' / ' + total + ' · ' : '') +
            entry.reward +
            ' gold',
        ),
      );
      const control = active
        ? action('Claim payment', 'deliverContract', entry.id)
        : action('Accept commission', 'acceptContract', entry.id);
      if (active) control.disabled = market?.townId !== entry.destination || entry.progress < total;
      card.append(text, control);
      container.append(card);
    }
  }
  function paint() {
    if (typeof game.getContracts !== 'function') return;
    const data = game.getContracts();
    const key = JSON.stringify([
      data.active,
      data.available,
      data.reputation,
      data.completed,
      data.market?.townId,
    ]);
    if (key === previous) return;
    previous = key;
    body.replaceChildren();
    body.append(element('h3', 'Your commission book'));
    if (!data.active?.length) body.append(element('p', 'Visit a provisioner to accept a commission.'));
    else list(body, data.active, true, data.market);
    if (data.market) body.append(element('h3', data.market.name + ' noticeboard'));
    if (data.available?.length) list(body, data.available, false, data.market);
    else if (data.market) body.append(element('p', 'No new commissions are posted here.'));
    if (data.market)
      body.append(element('p', 'Local standing · ' + (data.reputation?.[data.market.townId] || 0)));
    if (data.completed) {
      body.append(
        element('h3', 'Paid commissions'),
        element('p', data.completed + ' completed · ' + data.earned + ' gold earned'),
      );
      for (const rec of data.recent || []) body.append(element('p', rec.name + ' · ' + rec.reward + ' gold'));
    }
  }
  paint();
  return game.subscribe(paint);
}
