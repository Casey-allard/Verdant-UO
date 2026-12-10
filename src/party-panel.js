import { rendezvous } from './party.js';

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
  field.placeholder = 'Speak to your party';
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
  const destinations = element('select');
  destinations.setAttribute('aria-label', 'Atlas rendezvous');
  for (const place of rendezvous) {
    const option = element('option', place.name);
    option.value = place.id;
    destinations.append(option);
  }
  const targets = element('select');
  targets.setAttribute('aria-label', 'Party member');
  let chosen = null;
  targets.onchange = () => {
    chosen = targets.value;
    previous = '';
    paint();
  };
  let previous = '';
  function paint() {
    const {
      phase,
      member,
      members,
      marker,
      travellers,
      isLeader,
      canInvite,
      leaderId,
      pending,
      count,
      capacity,
    } = party.state();
    const rendered = JSON.stringify([phase, member, members, marker, travellers, leaderId, pending, count]);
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
        element(
          'p',
          count +
            ' of ' +
            capacity +
            ' adventurers · ' +
            (isLeader
              ? 'You lead this party.'
              : (members.find((m) => m.id === leaderId)?.name || 'A companion') + ' leads this party.'),
        ),
      );
      const roster = element('ul');
      for (const person of members)
        roster.append(
          element(
            'li',
            person.name +
              ' · ' +
              (person.profession || 'Adventurer') +
              (person.online ? ' · tile ' + person.x + ', ' + person.y : ' · Disconnected'),
          ),
        );
      body.append(roster);
      const connected = members.filter((m) => m.online);
      if (!connected.some((p) => p.id === chosen))
        chosen = connected.find((p) => p.near)?.id || connected[0]?.id;
      targets.replaceChildren();
      for (const person of connected) {
        const option = element('option', person.name + (person.near ? ' · within reach' : ' · out of reach'));
        option.value = person.id;
        targets.append(option);
      }
      if (chosen) targets.value = chosen;
      if (canInvite) {
        if (pending)
          actions.append(
            element('span', 'Waiting for ' + pending.name + ' to accept.'),
            button('Cancel invitation', () => party.cancelInvite()),
          );
        else
          for (const other of travellers)
            actions.append(button('Invite ' + other.name, () => party.invite(other.id)));
      }
      if (marker)
        body.append(
          element(
            'p',
            'Rally at ' + (marker.name ? marker.name + ' · ' : '') + marker.x + ', ' + marker.y + '.',
          ),
        );
      actions.append(
        button('Rally here', () => party.rally()),
        destinations,
        button('Set atlas rendezvous', () => party.rendezvous(destinations.value)),
      );
      if (connected.length) {
        const chosenMember = connected.find((p) => p.id === chosen);
        actions.append(targets);
        const bandage = button('Use bandage', () => {
          const result = party.offerAid((pos) => game.givePartyAid(pos), chosen);
          feedback.textContent = result?.message || '';
        });
        bandage.disabled = !chosenMember?.near;
        actions.append(
          bandage,
          button('Walk to member', () => {
            const which = party.state().members.find((p) => p.id === chosen && p.online);
            if (!which) return;
            const result = game.act('walkTo', { x: which.x, y: which.y });
            feedback.textContent = result?.message || 'Travelling to ' + which.name + '.';
          }),
        );
      }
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
    actions.append(button(phase === 'joined' ? 'Leave party' : 'Cancel invitation', () => party.leave()));
  }
  paint();
  return party.subscribe(paint);
}
