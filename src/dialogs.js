import { icon, escapeHtml as esc, chapters } from './view-helpers.js';
import { realmLink } from './realm-links.js';
const guideContent = {
  combat: {
    lead: 'A profession gives you a place to begin. Your skills grow with use, and anyone can learn to cast or carry a blade.',
    points: [
      'Turn on War mode and select a creature to attack. A bow consumes arrows and keeps you at a distance.',
      'Open the spellbook to see each spell’s reagents and mana cost. Select a foe before casting an offensive spell.',
      'In the Hollow Crypt, strike the Tideglass Sentinel’s seal. Alternate blows with another traveler to break its ward and avoid backlash.',
      'A bandage binds wounds. If you fall, travel as a ghost to Sister Elen or a shrine, then return to your corpse for your belongings.',
    ],
  },
  craft: {
    lead: 'Timber, iron, fleece, and fish connect the countryside to the workshops around the harbor.',
    points: [
      'Visit an oak with your starting hatchet, or fish from the harbor pier with your pole. A pickaxe or shears are available from Mara.',
      'One timber makes eight arrows. Smelt ore and forge equipment at Ironbell Forge, or take fleece to the loom.',
      'Provisioners specialize in regional goods. Take a workshop order, escort freight, or sell in another town. Bankers keep gold and items safe when your character falls.',
    ],
  },
  travel: {
    lead: 'Twelve settlements trade across the Open Marches. Roads connect the mainland and mariners serve the island of Starfall Quay.',
    points: [
      'Click a clear tile or hold the arrow keys or WASD to walk. Click a person or resource to approach and interact.',
      'Press M to open the atlas. Select a settlement and choose Set course to travel on foot. Visit a provisioner to book a coach or ferry. At a mooring, board a skiff and sail to another marked berth.',
      'Stand beside a townsperson and say “job” or “rumor” in the travel journal. A provisioner, banker or trainer can also respond to a request for their service.',
      'Open Travel for local commissions, treasure charts, guilds, and dungeon expeditions. Seek each expedition’s patron for the contract and its reward.',
      'Tab switches peace and war mode when the map is focused. Press I for the backpack, K for skills, C for crafting, and J for your journal.',
    ],
  },
};
export function showGuide(id = 'combat') {
  const ch = chapters.find((c) => c.id === id) || chapters[0],
    entry = guideContent[ch.id];
  return `<div class="eyebrow">Traveler’s field guide</div><h2>${ch.title}</h2><div class="dialog-nav">${chapters.map((c) => `<button data-guide="${c.id}" class="${ch.id === c.id ? 'chosen' : ''}">${c.title}</button>`).join('')}</div><img class="guide-banner" src="./assets/illustrations/${ch.image}.webp" alt=""><p>${entry.lead}</p><ul class="instruction-list">${entry.points.map((p) => `<li>${p}</li>`).join('')}</ul>`;
}
export function showIdentity(identity, status, playing, town) {
  return `<div class="eyebrow">${icon('gem')} Stitch network</div><h2>Your Prism ID</h2>
 <p>A Prism ID lets other travelers recognize you across sessions. The signing key stays in this browser. Joining the shared shard sends your public ID, character name, and position to connected players.</p>
 ${identity ? `<h3>Active identity</h3><code>${esc(identity)}</code>` : '<p>Your first character creates a Prism ID on this device. You can also link an existing ID.</p>'}
 <p>Character saves, inventory, and bank balances stay in this browser. Download a sealed character backup to carry a save to a device linked to the same ID.</p>
 ${playing ? `<p class="network-status">${esc(status.detail)}</p><button class="outline-button" data-network-toggle>${status.state === 'offline' ? 'Join shared shard' : 'Leave shared shard'}</button>` : ''}
 ${playing && town ? `<h3>Meet in ${esc(town.name)}</h3><p>Share this realm and starting town with another traveler.</p><div class="button-row"><button class="outline-button" data-copy-meeting>Copy meeting link</button></div><input class="meeting-url" type="text" aria-label="Meeting link" readonly hidden value="${esc(realmLink('./', { town }))}">` : ''}
 <div class="button-row"><button class="outline-button" data-open="saves">Character backups</button><button class="outline-button" data-open="chronicle">Realm chronicle</button></div><div class="button-row"><a class="text-link" href="${esc(realmLink('./identity.html'))}">Manage or link a Prism ID ${icon('arrow-up', 'tiny')}</a></div>`;
}
