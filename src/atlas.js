import {
  WORLD_SIZE,
  WILD_SITES,
  SETTLEMENTS,
  DUNGEONS,
  ROAD_LINKS,
  SEA_LINKS,
  mapEntities,
  getRegion,
} from './map.js';
import { icon, escapeHtml as esc } from './view-helpers.js';
import { paintChart, projection } from './cartography.js';
import { explorationInfo } from './exploration.js';

import { citizenName } from './townsfolk.js';
import { nearestTown } from './commerce.js';
import { itinerary, itineraryLine } from './itinerary.js';
import { EXPEDITIONS } from './adventures.js';
const places = [
  ...SETTLEMENTS.map((p) => ({ ...p, kind: 'settlement' })),
  ...DUNGEONS.map((p) => ({ ...p, kind: 'dungeon' })),
  ...mapEntities
    .filter((p) => !p.wild && !['enemy', 'sheep'].includes(p.kind))
    .map((p) => ({ ...p, name: citizenName(p), landmark: true })),
  ...EXPEDITIONS.flatMap((d) => [d.giver, ...d.stations])
    .filter((p) => !mapEntities.some((e) => e.id === p.id))
    .map((p) => ({ ...p, landmark: true })),
  ...WILD_SITES.map((p) => ({ ...p, landmark: true })),
];
const named = new Map(places.map((p) => [p.id, p]));
const filterNames = {
  settlements: 'Settlements',
  dungeons: 'Dungeons',
  ports: 'Ports',
  wilds: 'Wilderness',
  landmarks: 'Landmarks',
};
const groups = {
  settlements: places.filter((t) => t.kind === 'settlement'),
  dungeons: places.filter((t) => t.kind === 'dungeon'),
  ports: places.filter((t) => t.kind === 'mooring'),
  wilds: places.filter((t) => t.wild),
  landmarks: places.filter((t) => t.landmark && !t.wild && t.kind !== 'mooring'),
};
const distance = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const nearest = (point, list) =>
  list.reduce((a, b) => (!a || distance(point, b) < distance(point, a) ? b : a), null);
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const lore = {
  'hollow-crypt':
    'The Warden bars a forgotten strongbox. Farther inside, the Tideglass Sentinel rewards travelers who alternate their blows.',
  'rootbound-barrow':
    'Roots have split the old barrow doors. Work through its seals and confront the guardian below the forest.',
  'cinder-vault':
    'Vents carry furnace heat through the vault. Balance the chambers before you approach the heart of the forge.',
  'drowned-abbey':
    'Floodwater surrounds an abandoned abbey. Its bells still answer travelers who know the correct sequence.',
  glassdeep:
    'Mirrors turn the desert light into a path through a buried observatory. A rival waits inside.',
  frostwound:
    'A lost expedition left a trail of cold beacons. Relight the route and bring the survivors home.',
};
function routesOf(site) {
  const routes = site.kind === 'mooring' ? SEA_LINKS : ROAD_LINKS;
  return routes
    .filter((r) => r.from === site.id || r.to === site.id)
    .map((r) => ({ name: r.name, other: named.get(r.from === site.id ? r.to : r.from) }))
    .filter((r) => r.other);
}
function description(site) {
  if (site.description || lore[site.id]) return site.description || lore[site.id];
  if (site.kind === 'mooring')
    return 'Board or land your skiff at this berth. The dashed routes on the chart follow open water.';
  if (site.kind === 'vendor')
    return 'Buy local goods, turn in contracts, or book passage at this provisioner.';
  if (site.kind === 'waypoint')
    return 'A point marked on your chart. Travel here on foot or by skiff when the ground permits.';
  return 'A ' + site.kind.replaceAll('-', ' ') + ' in ' + getRegion(site.x, site.y) + '.';
}
const thumb = (site) =>
  site.kind === 'settlement'
    ? './assets/atlas/' + site.id + '.webp'
    : './assets/illustrations/' + (site.id === 'hollow-crypt' ? 'arts-of-war' : site.id) + '.webp';

export function mountAtlas(
  root,
  { game, playing = false, getPeers = () => [], go, startAt, initialId },
) {
  let c = playing ? game.getState().character : null,
    selected = named.get(initialId) || nearest(c || SETTLEMENTS[0], groups.settlements);
  let camera = { x: WORLD_SIZE / 2, y: WORLD_SIZE / 2, zoom: 1 };
  let category = Object.keys(groups).find((k) => groups[k].includes(selected)) || 'settlements',
    drag = null,
    moved = false,
    redraw = 0;
  let tickets = [],
    nextTicket = null,
    desk = null,
    origin = null;
  root.innerHTML = `<div class="atlas-heading"><div class="eyebrow">Cartographer’s atlas</div><h2>The Open Marches</h2></div>
 <div class="atlas-layout"><div class="chart-column"><div class="chart-paper">
 <canvas id="atlas-map" tabindex="0" aria-label="Interactive continent map. Drag to pan, use plus and minus to zoom, or select a destination from the directory."></canvas>
 <div class="chart-tools"><button type="button" data-chart="out" aria-label="Zoom map out">−</button><button type="button" data-chart="in" aria-label="Zoom map in">+</button><button type="button" data-chart="fit" title="Show whole world" aria-label="Show whole world">${icon('map', 'tiny')}</button>${playing ? `<button type="button" data-chart="me" title="Center on character" aria-label="Center on character">${icon('compass', 'tiny')}</button>` : ''}</div></div>
 <div class="chart-key"><span><i class="key-town"></i>Settlement</span><span><i class="key-ruin"></i>Dungeon</span><span><i class="key-road"></i>Road</span><span><i class="key-sea"></i>Sea lane</span></div></div>
 <aside class="atlas-details"><div class="atlas-selects"><label>Show<select id="atlas-category">${Object.entries(
   filterNames,
 )
   .map(([v, t]) => `<option value="${v}">${t}</option>`)
   .join(
     '',
   )}</select></label><label>Destination<select id="atlas-site"></select></label><label class="atlas-search" hidden>Find a place<input id="chart-search" type="search" placeholder="Name or region" autocomplete="off"></label></div><div id="atlas-place"></div><p id="atlas-feedback" role="status"></p></aside></div>`;
  const canvas = root.querySelector('#atlas-map'),
    select = root.querySelector('#atlas-site'),
    group = root.querySelector('#atlas-category'),
    info = root.querySelector('#atlas-place'),
    feedback = root.querySelector('#atlas-feedback');
  const searchInput = root.querySelector('#chart-search');
  function refreshOptions() {
    group.value = category;
    const canSearch = category === 'landmarks' || category === 'wilds';
    searchInput.parentElement.hidden = !canSearch;
    const q = canSearch ? searchInput.value.trim().toLowerCase() : '';
    const filtered = groups[category].filter(
      (p) => !q || (p.name + ' ' + getRegion(p.x, p.y)).toLowerCase().includes(q),
    );
    select.innerHTML = filtered
      .map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`)
      .join('');
    select.value = selected.id;
    return filtered;
  }
  searchInput.oninput = () => {
    const filtered = refreshOptions();
    if (filtered.length) {
      set(filtered[0], true);
    } else {
      feedback.textContent = 'No matching destinations.';
    }
  };
  function mapSites() {
    let markers = places.filter(
      (p) =>
        p.kind === 'settlement' ||
        p.kind === 'dungeon' ||
        (category === 'ports' && p.kind === 'mooring') ||
        (category === 'wilds' && p.wild),
    );
    if (camera.zoom >= 3) {
      const extras = category === 'landmarks' ? groups.landmarks : groups.ports;
      markers = markers.concat(extras.filter((p) => !markers.includes(p)));
    }
    if (!markers.some((p) => p.id === selected.id)) markers.push(selected);
    return markers;
  }
  function draw() {
    const all = mapSites(),
      journey = playing ? game.getState().journey : null;
    let search = null;
    if (c) {
      const chart = explorationInfo(c).chart;
      if (chart) {
        const rough = chart.surveyed ? 8 : 24;
        search = {
          x: Math.round(chart.place.x / rough) * rough,
          y: Math.round(chart.place.y / rough) * rough,
          radius: rough,
        };
      }
    }
    paintChart(canvas, camera, {
      places: all,
      selected,
      player: c,
      peers: getPeers(),
      search,
      route: tickets.length
        ? itineraryLine(tickets)
        : journey?.destination && c
          ? [
              [c.x, c.y],
              [journey.destination.x, journey.destination.y],
            ]
          : null,
    });
  }
  function schedule() {
    if (!redraw)
      redraw = requestAnimationFrame(() => {
        redraw = 0;
        draw();
      });
  }
  function center(site, zoom) {
    camera = { x: site.x, y: site.y, zoom };
    schedule();
  }
  function set(site, fromDirectory = false) {
    if (!site) return;
    selected = site;
    feedback.textContent = '';
    const targetGroup = Object.keys(groups).find((k) => groups[k].some((p) => p.id === site.id));
    if (targetGroup) {
      category = targetGroup;
      refreshOptions();
    } else select.selectedIndex = -1;
    if (fromDirectory && camera.zoom > 1.1) center(site, camera.zoom);
    details();
    schedule();
  }
  function details() {
    const site = selected,
      nearby =
        site.kind === 'settlement'
          ? mapEntities.filter(
              (e) =>
                ['vendor', 'forge', 'banker', 'healer', 'mooring', 'loom'].includes(e.kind) &&
                distance(e, site) < 18,
            )
          : [];
    const links = routesOf(site);
    const visited = c?.exploration?.visited?.includes(site.id);
    const stop = playing ? game.getPassages() : null,
      pass = stop?.options?.find((p) => p.id === site.id);
    origin = c ? SETTLEMENTS.find((t) => t.id === stop?.from) || nearestTown(c) : null;
    tickets = origin && site.kind === 'settlement' ? itinerary(origin.id, site.id) : [];
    nextTicket = tickets[0];
    desk = origin && named.get(origin.id === 'greyhaven' ? 'mercer' : origin.id + '-vendor');
    const seaCrossing =
      tickets.some((t) => t.mode === 'ferry') &&
      (origin?.id === 'starfall' || site.id === 'starfall');
    const travelPlan = tickets.length
      ? `<div class="itinerary"><h4>Coach & ferry itinerary</h4><ol><li>${esc(origin.name)}</li>${tickets.map((t) => `<li>${esc(t.name)} <small>${esc(t.mode)} · ${t.fare}g</small></li>`).join('')}</ol><p>${tickets.reduce((sum, t) => sum + t.fare, 0)} gold · ${Math.ceil(tickets.reduce((sum, t) => sum + t.durationMs, 0) / 1000)}s aboard</p>
    ${stop?.from ? (pass ? '' : `<button class="outline-button atlas-go" data-chart="first">Book ${esc(nextTicket.mode)} to ${esc(nextTicket.name)}</button>`) : desk ? `<button class="outline-button atlas-go" data-chart="desk">Go to departure counter</button>` : ''}</div>`
      : '';
    const adventure = EXPEDITIONS.find((d) => d.id === site.id);
    const featureArt = ['settlement', 'dungeon'].includes(site.kind);
    info.innerHTML = `${featureArt ? `<img class="atlas-plate" alt="" src="${thumb(site)}">` : ''}
   <div class="eyebrow">${esc(site.kind === 'fieldBoss' ? 'Field hunt' : site.kind.replaceAll('-', ' '))} · ${site.x}, ${site.y}</div><h3>${esc(site.name)}</h3><p>${esc(description(site))}</p>
   ${
     playing
       ? `<div class="atlas-distance">${distance(c, site)} tiles from ${esc(c.name)}${visited ? ' · Visited' : ''}</div>
   ${seaCrossing && !c.sailing ? '<p>Starfall lies across the strait. Sail a skiff between marked ports or travel on the ferry.</p>' : ''}
   <button class="gold-button atlas-go" data-chart="go" ${seaCrossing && !c.sailing ? 'hidden' : ''}>${c.sailing ? (site.kind === 'mooring' ? 'Sail to berth' : 'Set sailing course') : site.kind === 'mooring' ? 'Approach mooring' : 'Set course'} ${icon('arrow', 'tiny')}</button>
   ${pass ? `<button class="outline-button atlas-go" data-chart="passage">${esc(pass.mode === 'coach' ? 'Book coach' : 'Book ferry')} · ${pass.fare} gold</button>` : ''}`
       : site.kind === 'settlement'
         ? `<button class="gold-button atlas-go" data-chart="home">Start in ${esc(site.name)} ${icon('arrow', 'tiny')}</button>`
         : ''
   }
   ${travelPlan}
   ${adventure ? `<h4>${esc(adventure.title)}</h4><p>${esc(adventure.brief)}</p><button class="outline-button atlas-go" data-place="${esc(adventure.giver.id)}">Find ${esc(adventure.patron)}</button>` : ''}
   ${links.length ? `<h4>Routes from here</h4><div class="atlas-links">${links.map((r) => `<button data-place="${esc(r.other.id)}"><strong>${esc(r.other.name)}</strong><small>${esc(r.name)}</small></button>`).join('')}</div>` : ''}
   ${nearby.length ? `<h4>Local services</h4><div class="atlas-links">${nearby.map((e) => `<button data-place="${esc(e.id)}">${esc(e.name)}</button>`).join('')}</div>` : ''}`;
  }
  function setZoom(value, client) {
    const box = canvas.getBoundingClientRect(),
      next = clamp(value, 1, 16);
    if (next === 1) {
      center({ x: WORLD_SIZE / 2, y: WORLD_SIZE / 2 }, 1);
      return;
    }
    if (client) {
      const at = { x: client.x - box.left, y: client.y - box.top },
        a = projection(camera, box.width, box.height).tile(at);
      camera.zoom = next;
      const b = projection(camera, box.width, box.height).tile(at);
      camera.x = clamp(camera.x + a.x - b.x, 0, WORLD_SIZE - 1);
      camera.y = clamp(camera.y + a.y - b.y, 0, WORLD_SIZE - 1);
    } else {
      if (camera.zoom === 1) {
        camera.x = selected.x;
        camera.y = selected.y;
      }
      camera.zoom = next;
    }
    schedule();
  }
  function pointerDown(e) {
    if (e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, cx: camera.x, cy: camera.y, id: e.pointerId };
    moved = false;
    canvas.setPointerCapture(e.pointerId);
  }
  function pointerMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 5) moved = true;
    if (!moved || camera.zoom === 1) return;
    const box = canvas.getBoundingClientRect(),
      scale = projection(camera, box.width, box.height).scale;
    camera.x = clamp(drag.cx - dx / scale, 0, WORLD_SIZE - 1);
    camera.y = clamp(drag.cy - dy / scale, 0, WORLD_SIZE - 1);
    schedule();
  }
  function pointerUp(e) {
    if (!drag) return;
    drag = null;
    if (moved) return;
    const box = canvas.getBoundingClientRect(),
      pr = projection(camera, box.width, box.height),
      p = { x: e.clientX - box.left, y: e.clientY - box.top };
    const hit = mapSites()
      .map((site) => ({ site, d: Math.hypot(pr.screen(site).x - p.x, pr.screen(site).y - p.y) }))
      .sort((a, b) => a.d - b.d)[0];
    if (hit && hit.d < 12) {
      set(hit.site);
      return;
    }
    const tile = pr.tile(p);
    if (tile.x < 0 || tile.y < 0 || tile.x >= WORLD_SIZE || tile.y >= WORLD_SIZE) return;
    set({ ...tile, id: 'chart-pin', name: getRegion(tile.x, tile.y), kind: 'waypoint' });
  }
  function clicked(e) {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.place) {
      searchInput.value = '';
      set(named.get(b.dataset.place), true);
      return;
    }
    switch (b.dataset.chart) {
      case 'in':
        setZoom(camera.zoom * 2);
        break;
      case 'out':
        setZoom(camera.zoom / 2);
        break;
      case 'fit':
        setZoom(1);
        break;
      case 'me':
        if (c) center(c, 5);
        break;
      case 'home':
        startAt(selected.id);
        break;
      case 'first': {
        if (nextTicket) {
          const r = go(named.get(nextTicket.id), 'passage', selected.id);
          if (!r?.ok) feedback.textContent = r?.message || 'No passage available.';
        }
        break;
      }
      case 'desk': {
        if (desk) {
          const r = go(desk, 'course', selected.id);
          if (!r?.ok) feedback.textContent = r?.message || 'This counter cannot be reached.';
        }
        break;
      }
      case 'passage': {
        const r = go(selected, 'passage');
        if (!r?.ok) feedback.textContent = r?.message || 'No passage available.';
        break;
      }
      case 'go': {
        const r = go(selected, 'course');
        if (!r?.ok) feedback.textContent = r?.message || 'This course is blocked.';
        break;
      }
    }
  }
  function keys(e) {
    if (e.key === '+' || e.key === '=') setZoom(camera.zoom * 2);
    else if (e.key === '-') setZoom(camera.zoom / 2);
    else if (e.key === 'Home') setZoom(1);
    else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
      if (camera.zoom === 1) setZoom(2);
      const delta = WORLD_SIZE / (10 * camera.zoom);
      camera.x = clamp(
        camera.x + delta * (Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')),
        0,
        WORLD_SIZE - 1,
      );
      camera.y = clamp(
        camera.y + delta * (Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')),
        0,
        WORLD_SIZE - 1,
      );
      schedule();
    } else return;
    e.preventDefault();
  }
  function wheel(e) {
    e.preventDefault();
    setZoom(camera.zoom * (e.deltaY < 0 ? 1.35 : 1 / 1.35), { x: e.clientX, y: e.clientY });
  }
  group.onchange = () => {
    searchInput.value = '';
    category = group.value;
    set(groups[category][0], true);
  };
  select.onchange = () => set(named.get(select.value), true);
  const events = new AbortController(),
    opts = { signal: events.signal };
  root.addEventListener('click', clicked, opts);
  canvas.addEventListener('pointerdown', pointerDown, opts);
  canvas.addEventListener('pointermove', pointerMove, opts);
  canvas.addEventListener('pointerup', pointerUp, opts);
  canvas.addEventListener('pointercancel', () => (drag = null), opts);
  canvas.addEventListener('keydown', keys, opts);
  canvas.addEventListener('wheel', wheel, { ...opts, passive: false });
  const ro = new ResizeObserver(schedule);
  ro.observe(canvas);
  refreshOptions();
  details();
  schedule();
  let lastLocation = '';
  const off = playing
    ? game.subscribe((s) => {
        c = s.character;
        if (!c) return;
        const location = [c.x, c.y, s.market?.townId, c.transit?.to].join('/');
        if (location !== lastLocation) {
          lastLocation = location;
          details();
        }
        schedule();
      })
    : null;
  return () => {
    events.abort();
    ro.disconnect();
    off?.();
    cancelAnimationFrame(redraw);
  };
}
