import { icon, escapeHtml as esc, chapters } from './view-helpers.js';
import { mapEntities, terrainAt, WORLD_SIZE } from './map.js';
const atlasSites = [
  ...mapEntities,
  { id: 'tideglass-sentinel', kind: 'sentinel', name: 'Tideglass Sentinel', x: 52, y: 50 },
];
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
      'Visit Mara to buy and sell. Tallis keeps gold and items in a vault that survives your character’s death.',
    ],
  },
  travel: {
    lead: 'The market square connects Greyhaven’s quays to Briarwood, Dunmere Quarry, and the Hollow Crypt.',
    points: [
      'Click a clear tile or hold the arrow keys or WASD to walk. Click a person or resource to approach and interact.',
      'Select a landmark to approach it. Board a skiff at the Greyhaven mooring, sail to Lantern Isle, and click the island mooring to disembark.',
      'Tab switches peace and war mode when the map is focused. Press I for the backpack, K for skills, C for crafting, and J for your journal.',
    ],
  },
};
export function showGuide(id = 'combat') {
  const ch = chapters.find((c) => c.id === id) || chapters[0],
    entry = guideContent[ch.id];
  return `<div class="eyebrow">Traveler’s field guide</div><h2>${ch.title}</h2><div class="dialog-nav">${chapters.map((c) => `<button data-guide="${c.id}" class="${ch.id === c.id ? 'chosen' : ''}">${c.title}</button>`).join('')}</div><img class="guide-banner" src="./assets/illustrations/${ch.image}.webp" alt=""><p>${entry.lead}</p><ul class="instruction-list">${entry.points.map((p) => `<li>${p}</li>`).join('')}</ul>`;
}
export function showAtlas(playing) {
  return `<div class="eyebrow">World atlas</div><h2>The Greyhaven coast</h2><canvas id="atlas-map" width="500" height="255" aria-label="Map of the harbor, forest, quarry and crypt"></canvas><p>${playing ? 'Choose a landmark to approach. Reach Lantern Isle by skiff.' : 'Greyhaven Harbor lies between the wooded marches and the eastern quarry.'}</p><div class="atlas-grid">${atlasSites
    .filter((e) => !['enemy', 'sheep'].includes(e.kind))
    .map(
      (e) =>
        `<${playing ? 'button' : 'div'} class="atlas-site" ${playing ? `data-travel="${e.id}"` : ''}><strong>${esc(e.name)}</strong><small>${esc(e.kind)} · ${e.x}, ${e.y}</small></${playing ? 'button' : 'div'}>`,
    )
    .join('')}</div>`;
}
export function drawAtlas(player) {
  const canvas = document.querySelector('#atlas-map');
  if (!canvas) return;
  const g = canvas.getContext('2d');
  const w = canvas.width,
    h = canvas.height,
    sx = w / WORLD_SIZE,
    sy = h / WORLD_SIZE;
  const palette = {
    water: '#314b47',
    shale: '#908b69',
    dock: '#aa956d',
    dirt: '#c1ac7a',
    sand: '#b2a479',
    moss: '#60704e',
    grass: '#81865c',
    cobble: '#a9a07c',
    crypt: '#77766b',
  };
  for (let y = 0; y < WORLD_SIZE; y++)
    for (let x = 0; x < WORLD_SIZE; x++) {
      g.fillStyle = palette[terrainAt(x, y)] || '#78835e';
      g.fillRect(x * sx, y * sy, sx + 1, sy + 1);
    }
  g.fillStyle = '#332e22';
  g.font = 'bold 16px Georgia';
  g.textAlign = 'center';
  g.shadowColor = '#ddd2aa';
  g.shadowBlur = 3;
  for (const [label, x, y] of [
    ['Briarwood', 13, 11],
    ['Dunmere', 47, 10],
    ['Greyhaven', 30, 30],
    ['Hollow Crypt', 51, 53],
    ['Lantern Isle', 13, 52],
  ])
    g.fillText(label, x * sx, y * sy);
  g.shadowBlur = 0;
  for (const e of atlasSites) {
    g.fillStyle = e.kind === 'enemy' ? '#8f4935' : '#4b4732';
    g.fillRect(e.x * sx - 1, e.y * sy - 1, 3, 3);
  }
  if (player) {
    g.fillStyle = '#ffe19a';
    g.strokeStyle = '#452e19';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(player.x * sx, player.y * sy, 4, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
}
export function showIdentity(identity, status, playing) {
  return `<div class="eyebrow">${icon('gem')} Stitch network</div><h2>Your Prism ID</h2>
 <p>A Prism ID lets other travelers recognize you across sessions. The signing key stays in this browser. Joining the shared shard sends your public ID, character name, and position to connected players.</p>
 ${identity ? `<h3>Active identity</h3><code>${esc(identity)}</code>` : '<p>Your first character creates a Prism ID on this device. You can also link an existing ID.</p>'}
 <p>Character saves, inventory, and bank balances stay in this browser. Download a sealed character backup to carry a save to a device linked to the same ID.</p>
 ${playing ? `<p class="network-status">${esc(status.detail)}</p><button class="outline-button" data-network-toggle>${status.state === 'offline' ? 'Join shared shard' : 'Leave shared shard'}</button>` : ''}
 <div class="button-row"><button class="outline-button" data-open="saves">Character backups</button></div><div class="button-row"><a class="text-link" href="./identity.html">Manage or link a Prism ID ${icon('arrow-up', 'tiny')}</a></div>`;
}
