import { atDoor, cottageId, mayEnter, ownsDoor, GUEST_LIMIT } from './housing.js';

const node = (tag, text) => {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  return el;
};

// The public UI consumes door records only. The existing personal lockbox is opened
// by the owner from the in-world house service, never by a visitor action.
export function mountCottageHall(root, game, session, openTrade) {
  const title = node('h2', 'Cottage doors'), body = node('div'), status = node('p');
  status.setAttribute('role', 'status');
  root.replaceChildren(title, body, status);
  let selection = null, previous = '';
  const act = (op, plot, guest) => {
    const result = game.housingAction(op, { x:plot.x, y:plot.y, guest });
    status.textContent = result.message;
    draw();
  };
  function button(label, click) {
    const el = node('button',label); el.type='button'; el.className='small-btn'; el.onclick=click;
    return el;
  }
  function draw() {
    const state = game.getState(), c = state.character;
    if (!c) return;
    const {plots, owner, inside} = game.getCottages();
    const peers = (session()?.getPeers() || []).filter(p=>!p.dead && !p.transit);
    const own = c.house;
    const stamp = JSON.stringify([plots,inside,c.x,c.y,own?.x,own?.y,selection,state.context?.id,
      peers.map(p=>[p.id,p.name,p.x,p.y])]);
    if (stamp === previous) return;
    previous = stamp;
    body.replaceChildren();
    const selected = plots.find(p=>cottageId(p)===selection) ||
      plots.find(p=>cottageId(p)===state.context?.id) ||
      plots.find(p=>atDoor(c,p) || cottageId(p)===inside) ||
      plots.find(p=>ownsDoor(p,owner,c.id));
    if (own && !plots.some(p=>ownsDoor(p,owner,c.id))) {
      body.append(node('h3','Your cottage'),node('p','South door at '+own.x+', '+(own.y+1)+'. Register the door to invite visitors. Your lockbox stays with this character.'));
      if (atDoor(c,own)) body.append(button('Register my door',()=>act('register',own)));
      else body.append(button('Walk to my door',()=>{const r=game.act('walkTo',{x:own.x,y:own.y+1,title:'Cottage door'});status.textContent=r.message||'Walking to the door.';}));
    }
    if (plots.length) {
      const label=node('label','Door directory'), select=node('select');
      const prompt=node('option','Choose a cottage');prompt.value='';select.append(prompt);
      for (const p of plots) {
        const option=node('option',p.ownerName+'’s cottage · '+p.x+', '+(p.y+1));
        option.value=cottageId(p);select.append(option);
      }
      select.value=selected?cottageId(selected):'';
      select.onchange=()=>{selection=select.value;previous='';draw();};
      label.append(select);body.append(label);
    } else body.append(node('p','No doors are registered in this realm.'));
    if (!selected) return;
    const p=selected, ownDoor=ownsDoor(p,owner,c.id), at=atDoor(c,p);
    body.append(node('h3',p.ownerName+'’s cottage'),
      node('p','Owner '+p.ownerName+' · South door '+p.x+', '+(p.y+1)+'.'));
    const signature=node('details'), summary=node('summary','Owner Prism ID');
    signature.append(summary,node('code',p.owner));body.append(signature);
    if (inside===cottageId(p)) {
      body.append(node('p','You are inside the sitting room.'),button('Leave cottage',()=>act('leave',p)));
    } else if (!at) {
      body.append(button('Walk to south door',()=>{const r=game.act('walkTo',{x:p.x,y:p.y+1,title:p.ownerName+'’s cottage'});status.textContent=r.message||'Walking to the door.';}));
    } else if (mayEnter(p,owner,c.id)) body.append(button('Enter cottage',()=>act('enter',p)));
    else body.append(node('p','The door is locked. The owner can add your Prism ID to the guest list.'));
    if (at && peers.some(other=>Math.max(Math.abs(other.x-c.x),Math.abs(other.y-c.y))<=1) && openTrade)
      body.append(button('Trade at the door',openTrade));
    if (!ownDoor || !at) return;
    body.append(node('h3','Guest access'),node('p',p.guests.length+' of '+GUEST_LIMIT+' guest places used.'));
    for (const guest of p.guests) {
      const name=peers.find(peer=>peer.id===guest)?.name || guest.slice(0,17)+'…';
      body.append(button('Revoke '+name,()=>act('revoke',p,guest)));
    }
    if (p.guests.length===GUEST_LIMIT) return;
    const candidates=peers.filter(peer=>!p.guests.includes(peer.id));
    if (candidates.length) {
      for (const peer of candidates) body.append(button('Invite '+peer.name,()=>act('grant',p,peer.id)));
    }
    const label=node('label','Invite by Prism ID'), input=node('input');
    input.placeholder='sha256:…';input.maxLength=71;input.autocomplete='off';label.append(input);
    body.append(label,button('Grant guest access',()=>act('grant',p,input.value.trim())));
  }
  draw();
  const stop=game.subscribe(draw);
  // Presence changes independently of character state when an arriving guest is idle.
  const presenceTimer=setInterval(draw,750);
  return ()=>{clearInterval(presenceTimer);stop();};
}
