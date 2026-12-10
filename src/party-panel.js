// The panel can be closed without ending an in-world party.
export function mountPartyPanel(container, session, game) {
  container.textContent = '';
  const element = (tag, text = '') => Object.assign(document.createElement(tag), { textContent: text });
  if (!session?.party) {
    container.append(element('p', 'Join the shared shard to form a party.'));
    return () => {};
  }
  const party = session.party;
  const body = element('div'),
    actions = element('div'),
    feedback = element('p');
  const form = element('form'),
    field = element('input'),
    submit = element('button', 'Send privately');
  body.className = 'party-members';
  actions.className = 'button-row';
  feedback.setAttribute('role', 'status');
  form.className = 'button-row';
  field.placeholder = 'Speak to your companion';
  field.maxLength = 240;
  field.setAttribute('aria-label', 'Private party message');
  submit.className = 'action-btn';
  form.append(field, submit);
  form.onsubmit = (e) => {
    e.preventDefault();
    if (party.say(field.value.trim())) field.value = '';
  };
  container.append(body, actions, form, feedback);
  function button(label, press) {
    const b = element('button', label);
    b.type = 'button';
    b.className = 'action-btn';
    b.onclick = press;
    return b;
  }
  let previous = '';
  function paint() {
    const { phase, member, marker, travellers } = party.state();
    const rendered = JSON.stringify([phase, member, marker, travellers]);
    if (previous === rendered) return;
    previous = rendered;
    body.textContent = '';
    actions.textContent = '';
    form.hidden = phase !== 'joined';
    if (phase === 'alone') {
      body.append(
        element(
          'p',
          travellers.length
            ? 'Choose a traveller to invite.'
            : 'Waiting for another traveller to join Greyhaven.',
        ),
      );
      for (const peer of travellers)
        actions.append(button('Invite ' + peer.name, () => party.invite(peer.id)));
      return;
    }
    if (!member) return;
    if (phase === 'joined') {
      body.append(
        element('p', member.name + ' · ' + member.profession + ' · tile ' + member.x + ', ' + member.y),
      );
      if (marker) body.append(element('p', 'Rally at ' + marker.x + ', ' + marker.y + '.'));
      actions.append(
        button('Rally here', () => party.rally()),
        button('Use bandage', () => {
          const result = party.offerAid((pos) => game.givePartyAid(pos));
          feedback.textContent = result?.message || '';
        }),
      );
      if (marker)
        actions.append(
          button('Walk to rally', () => {
            const result = game.act('walkTo', { x: marker.x, y: marker.y });
            feedback.textContent = result?.message || 'Travelling to the rally point.';
          }),
        );
    } else {
      body.append(
        element(
          'p',
          phase === 'invited'
            ? member.name + ' invited you to a party.'
            : 'Waiting for ' + member.name + ' to confirm.',
        ),
      );
      if (phase === 'invited') actions.append(button('Accept invitation', () => party.accept()));
    }
    actions.append(
      button(phase === 'joined' ? 'Leave party' : 'Cancel invitation', () => party.leave()),
    );
  }
  paint();
  return party.subscribe(paint);
}
