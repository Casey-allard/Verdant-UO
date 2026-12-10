export function mountFrontierPanel(root, frontier) {
  const el = (type, text, cls) => {
    const node = document.createElement(type);
    node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };
  const button = (text, fn) => {
    const node = el('button', text, 'outline-button');
    node.type = 'button';
    node.onclick = fn;
    return node;
  };
  if (!frontier) {
    root.replaceChildren(el('p', 'Join the shared shard to use frontier combat.'));
    return () => {};
  }
  const consent = el(
    'p',
    'Joining allows nearby enrolled travelers to wound or kill your character in the wilderness. Carried belongings drop on your local corpse. Leaving immediately ends consent for future strikes.',
  );
  const law = el(
    'p',
    'Wounding an innocent marks the aggressor criminal for two minutes. Killing an innocent adds a murder. Five murders mark a traveler as a murderer. Harbor guards intercept attacks and detain the attacker for twelve seconds.',
  );
  const detail = el('p', '');
  const toggle = button('', () => {
    frontier.setEnabled(!frontier.state().enabled);
    paint();
  });
  const list = el('div', '', 'panel-list');
  const feedback = el('p', '');
  feedback.setAttribute('role', 'status');
  root.replaceChildren(consent, law, detail, toggle, list, feedback);
  let last = '';
  function paint() {
    const state = frontier.state();
    detail.textContent =
      state.status +
      ' · ' +
      state.murders +
      ' recorded murder' +
      (state.murders === 1 ? '' : 's') +
      (state.guarded ? ' · Guarded harbor' : ' · Wilderness') +
      (state.detained ? ' · Detained for ' + state.detained + 's' : '');
    toggle.textContent = state.enabled ? 'Leave frontier rules' : 'Join frontier rules';
    toggle.disabled = !state.online;
    toggle.setAttribute('aria-pressed', String(state.enabled));
    const key = JSON.stringify([
      state.enabled,
      state.guarded,
      state.detained > 0,
      state.cooldown,
      state.targets,
    ]);
    if (key === last) return;
    last = key;
    list.replaceChildren();
    if (!state.enabled) return;
    if (!state.targets.length) list.append(el('p', 'No other enrolled travelers are visible.'));
    for (const target of state.targets) {
      const row = el('div', '', 'actions');
      const guarded = target.guarded || state.guarded;
      row.append(
        el(
          'span',
          target.name + ' · ' + target.status + (target.nearby ? ' · Within reach' : ' · Out of reach'),
        ),
      );
      const strike = button(
        state.cooldown
          ? 'Recovering · ' + state.cooldown + 's'
          : guarded
            ? 'Attack under guard'
            : 'Strike',
        () => {
          feedback.textContent = frontier.attack(target.id)
            ? 'Strike submitted to the shard steward.'
            : 'You cannot strike that traveler now.';
        },
      );
      strike.disabled = !target.nearby || state.detained > 0 || state.cooldown > 0;
      row.append(strike);
      list.append(row);
    }
  }
  paint();
  const off = frontier.subscribe(paint),
    timer = setInterval(paint, 500);
  return () => {
    clearInterval(timer);
    off();
  };
}
