const el = (tag, text = '') => Object.assign(document.createElement(tag), { textContent: text });

export function mountGuildPanel(root, guild) {
  if (!guild) {
    root.replaceChildren(el('p', 'Enter the realm with your character to open the guild register.'));
    return () => {};
  }
  const body = el('div'),
    status = el('p');
  status.setAttribute('role', 'status');
  root.replaceChildren(body, status);
  let last = '';
  function run(work) {
    return async () => {
      const result = await work();
      status.textContent = result?.message || '';
    };
  }
  function button(label, work) {
    const b = el('button', label);
    b.type = 'button';
    b.className = 'action-btn';
    b.addEventListener('click', run(work));
    return b;
  }
  function field(label, limit) {
    const wrap = el('label', label),
      input = el('input');
    input.maxLength = limit;
    input.required = true;
    input.setAttribute('aria-label', label);
    wrap.append(input);
    return [wrap, input];
  }
  function paint() {
    const { charter, founder, invite, pending, peers, messages } = guild.state();
    const snapshot = JSON.stringify([
      charter,
      founder,
      invite,
      pending,
      peers.map((p) => [p.id, p.characterId, p.name]),
      messages,
    ]);
    if (snapshot === last) return;
    last = snapshot;
    body.replaceChildren();
    if (!charter) {
      if (invite) {
        body.append(
          el('h3', invite.name),
          el('p', invite.founder.name + ' invites you to join. ' + invite.purpose),
        );
        if (pending) body.append(el('p', 'The founder is recording your acceptance.'));
        else
          body.append(
            button('Accept guild invitation', () => guild.accept()),
            button('Decline invitation', () => guild.decline()),
          );
        return;
      }
      const form = el('form'),
        [nameLabel, name] = field('Guild name', 40),
        [purposeLabel, purpose] = field('Charter purpose', 180);
      const submit = el('button', 'Found guild');
      submit.className = 'action-btn';
      submit.type = 'submit';
      form.append(nameLabel, purposeLabel, submit);
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        run(() => guild.found(name.value, purpose.value))();
      });
      body.append(
        el(
          'p',
          'Found a guild under this character’s PRISM signature, or accept an invitation from another founder.',
        ),
        form,
      );
      return;
    }
    body.append(
      el('h3', charter.name),
      el('p', charter.purpose),
      el('p', 'Founded by ' + charter.founder.name + ' · Charter revision ' + charter.version),
    );
    const roster = el('ul');
    for (const m of charter.members) {
      const p = peers.find((p) => p.id === m.id && p.characterId === m.characterId);
      const item = el(
        'li',
        m.name + (m.id === charter.founder.id ? ' · Founder' : ' · Member') + (p ? ' · Online' : ''),
      );
      if (founder && m.id !== charter.founder.id)
        item.append(
          ' ',
          button('Dismiss ' + m.name, () => guild.remove(m.id)),
        );
      roster.append(item);
    }
    body.append(roster);
    if (founder)
      for (const p of peers.filter((p) => !charter.members.some((m) => m.id === p.id)))
        body.append(button('Invite ' + p.name + ' to guild', () => guild.invite(p.id)));
    const form = el('form'),
      [sayLabel, say] = field('Guild speech', 240);
    const submit = el('button', 'Speak to guild');
    submit.type = 'submit';
    submit.className = 'action-btn';
    form.append(sayLabel, submit);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const out = await guild.speak(say.value);
      if (out.ok) say.value = '';
      status.textContent = out.message;
    });
    const history = el('div');
    history.setAttribute('role', 'log');
    for (const line of messages) history.append(el('p', line));
    body.append(history, form);
    if (founder) {
      const area = el('div'),
        first = button('Dissolve guild', () => {
          area.replaceChildren(
            el('p', 'Dissolve the guild and release every member?'),
            button('Confirm dissolution', () => guild.dissolve()),
            button('Keep guild', () => area.replaceChildren(first)),
          );
        });
      area.append(first);
      body.append(area);
    } else body.append(button('Resign membership', () => guild.leave()));
  }
  paint();
  return guild.subscribe(paint);
}
