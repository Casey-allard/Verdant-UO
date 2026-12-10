import { WORLD_SIZE, spawn, canWalk, terrainAt, biomeAt, getRegion, mapEntities, hash } from './map.js';
import { project, createLandscape } from './world-patches.js';
import { artFor, HW, HH } from './world-art.js';
import { canSail } from './sailing.js';
import { realmSky, drawAtmosphere } from './world-atmosphere.js';
import { peekChunkGeometry, geometryBacking, geometryCache, projectionBackend } from './world-projection.js';
export {
  WORLD_SIZE,
  spawn as START,
  mapEntities as LOCATIONS,
  canWalk as isWalkable,
  getRegion as zoneAt,
} from './map.js';
export { projectionBackend };
function compass(ctx, ox, oy) {
  const p = project(spawn.x, spawn.y),
    dx = p.x + ox,
    dy = p.y + oy;
  if (dx < -30 || dy < -20 || dx > ctx.canvas.width + 30 || dy > ctx.canvas.height + 20) return;
  ctx.save();
  ctx.translate(dx, dy);
  ctx.scale(1, 0.5);
  for (const [radius, color, thickness] of [
    [28, '#716f59', 2],
    [25, '#b7ad86', 1.2],
    [17, '#827e64', 0.9],
  ]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 8; i++) {
    const a = ((i - 2) * Math.PI) / 4,
      reach = i % 2 ? 15 : 23,
      sides = [a - 0.29, a + 0.29];
    for (let j = 0; j < 2; j++) {
      ctx.fillStyle = j ? '#b0a680' : '#777a60';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(sides[j]) * 5, Math.sin(sides[j]) * 5);
      ctx.lineTo(Math.cos(a) * reach, Math.sin(a) * reach);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}
function ring(c, x, y, color) {
  c.strokeStyle = color;
  c.lineWidth = 1;
  c.beginPath();
  c.ellipse(x, y + 0.4, 7.8, 3.4, 0, 0, Math.PI * 2);
  c.stroke();
}
function lozenge(c, x, y, color) {
  c.strokeStyle = color;
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(x - HW, y);
  c.lineTo(x, y - HH);
  c.lineTo(x + HW, y);
  c.lineTo(x, y + HH);
  c.closePath();
  c.stroke();
}
function label(c, name, x, y, logicalW) {
  c.save();
  c.font = '8px Georgia, serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const w = Math.min(logicalW - 8, Math.ceil(c.measureText(name).width) + 12);
  x = Math.max(w / 2 + 3, Math.min(logicalW - w / 2 - 3, x));
  y = Math.max(8, y);
  c.fillStyle = 'rgba(30,33,26,.92)';
  c.fillRect(Math.floor(x - w / 2), Math.floor(y - 6), w, 12);
  c.strokeStyle = '#a5976e';
  c.lineWidth = 0.6;
  c.strokeRect(Math.floor(x - w / 2) + 0.5, Math.floor(y - 6) + 0.5, w - 1, 11);
  c.fillStyle = '#f1e0b4';
  c.fillText(name, x, y, logicalW - 20);
  c.restore();
}
function boundsFor(kind) {
  if (kind === 'moongate') return { w: 11, h: 33 };
  if (kind === 'mooring') return { w: 8, h: 23 };
  if (kind === 'skiff') return { w: 18, h: 25 };
  if (kind === 'house') return { w: 29, h: 65 };
  if (kind === 'sentinel') return { w: 14, h: 36 };
  if (kind === 'tree') return { w: 17, h: 47 };
  if (['player', 'peer', 'trainer', 'healer', 'vendor', 'banker', 'skeleton', 'shrine'].includes(kind))
    return { w: 7, h: 29 };
  if (['rat', 'corpse'].includes(kind)) return { w: 7, h: 8 };
  if (kind === 'fish') return { w: 13, h: 15 };
  return { w: 12, h: 17 };
}
export function createWorldView(canvas, { onTile, onEntity, onAtmosphere } = {}) {
  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const weatherKey = 'shards-of-verdant.weather';
  let weatherEnabled = true;
  try {
    weatherEnabled = localStorage.getItem(weatherKey) !== 'off';
  } catch {}
  let lastSkyKey = '',
    sky = null;
  function updateSky(focus) {
    const utc = Date.now(),
      reducedMotion = motionPreference.matches;
    const token = [Math.floor(utc / 1000), focus.x, focus.y, weatherEnabled, reducedMotion].join(',');
    if (token !== lastSkyKey) {
      const tile = terrainAt(focus.x, focus.y);
      const biome =
        tile === 'water' || (focus.x < 64 && focus.y < 64 && focus.y > 25)
          ? 'coast'
          : biomeAt(focus.x, focus.y);
      const next = { ...realmSky(utc, biome, tile === 'crypt'), enabled: weatherEnabled, reducedMotion };
      const changed = !sky || ['time', 'weather', 'enabled', 'reducedMotion'].some((k) => next[k] !== sky[k]);
      sky = next;
      lastSkyKey = token;
      if (changed) {
        canvas.dataset.realmTime = sky.time;
        canvas.dataset.realmWeather = sky.weather;
        onAtmosphere?.({ ...sky });
      }
    }
    return sky;
  }
  function setWeatherEnabled(value) {
    weatherEnabled = Boolean(value);
    try {
      localStorage.setItem(weatherKey, weatherEnabled ? 'on' : 'off');
    } catch {}
    dirty = true;
    return updateSky(model.player || spawn).enabled;
  }
  const c = canvas.getContext('2d', { alpha: false });
  canvas.dataset.renderer = projectionBackend;
  canvas.dataset.geometryBacking = geometryBacking;
  canvas.dataset.geometryCache = geometryCache;
  let model = { player: null, entities: mapEntities, peers: [] },
    frame = 0,
    stopped = false,
    lastPaint = 0,
    lastTime = 0,
    camera = null;
  let width = 0,
    height = 0,
    pointer = null,
    hover = null,
    hitboxes = [],
    clickMark = null,
    dirty = true;
  let actorBins = new Map();
  const tracks = new Map(),
    health = new Map();
  let pulses = [],
    actorId = null;
  const landscape = createLandscape(() => {
    dirty = true;
  });
  let zoom = 1,
    lastRenderMs = 0,
    framesDrawn = 0;
  function resize() {
    const box = canvas.getBoundingClientRect();
    const scale = Math.max((box.width < 550 ? 1.45 : 1.72) * zoom, box.width / 1000, box.height / 640);
    width = Math.max(1, Math.round(box.width / scale));
    height = Math.max(1, Math.round(box.height / scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      c.imageSmoothingEnabled = false;
      dirty = true;
    }
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();
  function local(clientX, clientY) {
    const b = canvas.getBoundingClientRect();
    return {
      x: ((clientX - b.left) * width) / (b.width || 1),
      y: ((clientY - b.top) * height) / (b.height || 1),
    };
  }
  function tileAt(clientX, clientY) {
    const p = local(clientX, clientY);
    return invert(p);
  }
  function invert(p) {
    const shift = camera || project(spawn.x, spawn.y),
      x = (p.x - width * 0.5 + shift.x) / HW,
      y = (p.y - height * 0.54 + shift.y) / HH;
    return { x: Math.round((x + y) * 0.5), y: Math.round((y - x) * 0.5) };
  }
  function pick(p) {
    return (
      hitboxes.findLast((v) => p.x >= v.x - v.w && p.x <= v.x + v.w && p.y >= v.y - v.h && p.y <= v.y + 2)
        ?.entity || null
    );
  }
  function move(e) {
    pointer = local(e.clientX, e.clientY);
    dirty = true;
  }
  function leave() {
    pointer = null;
    hover = null;
    dirty = true;
  }
  function click(e) {
    if (e.button !== 0 && e.button !== 2) return;
    const p = local(e.clientX, e.clientY),
      ent = e.button === 0 ? pick(p) : null;
    if (ent) onEntity?.(ent);
    else {
      const t = invert(p);
      clickMark = { ...t, until: performance.now() + 700 };
      onTile?.(t.x, t.y);
    }
    dirty = true;
  }
  function menu(e) {
    e.preventDefault();
  }
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerleave', leave);
  canvas.addEventListener('pointerup', click);
  canvas.addEventListener('contextmenu', menu);
  function track(ent, now) {
    const key = ent.id || ent.kind;
    let prior = tracks.get(key);
    if (!prior || Math.abs(ent.x - prior.x) > 2 || Math.abs(ent.y - prior.y) > 2)
      prior = { x: ent.x, y: ent.y, fromX: ent.x, fromY: ent.y, start: now - 200 };
    if (prior.x !== ent.x || prior.y !== ent.y) {
      const t = Math.min(1, (now - prior.start) / 145);
      prior = {
        x: ent.x,
        y: ent.y,
        fromX: prior.fromX + (prior.x - prior.fromX) * t,
        fromY: prior.fromY + (prior.y - prior.fromY) * t,
        start: now,
      };
    }
    tracks.set(key, prior);
    const t = Math.min(1, (now - prior.start) / 145);
    return {
      x: prior.fromX + (prior.x - prior.fromX) * t,
      y: prior.fromY + (prior.y - prior.fromY) * t,
      step: t < 1 ? (Math.floor(t * 4) % 2 ? 1 : -1) : 0,
    };
  }
  function paint(now) {
    if (stopped) return;
    frame = requestAnimationFrame(paint);
    if (!width || !height || (!dirty && now - lastPaint < 65) || document.hidden) return;
    const started = performance.now();
    const delta = lastTime ? Math.min(100, now - lastTime) : 100;
    lastTime = now;
    lastPaint = now;
    dirty = false;
    const player = model.player,
      focus = player || spawn;
    const atmosphere = updateSky(focus);
    const ornamentalTime = atmosphere.reducedMotion ? 0 : now;
    const playerPos = player ? track({ ...player, kind: 'player' }, now) : focus,
      target = project(playerPos.x, playerPos.y);
    if (!camera || Math.hypot(camera.x - target.x, camera.y - target.y) > 155) camera = { ...target };
    else {
      const a = 1 - Math.exp(-delta / 90);
      camera.x += (target.x - camera.x) * a;
      camera.y += (target.y - camera.y) * a;
    }
    const ox = Math.round(width * 0.5 - camera.x),
      oy = Math.round(height * 0.54 - camera.y),
      visible = (p, mx, my) =>
        p.x + ox >= -mx && p.x + ox <= width + mx && p.y + oy >= -12 && p.y + oy <= height + my;
    const openSea = terrainAt(focus.x, focus.y) === 'water' || getRegion(focus.x, focus.y) === 'Lantern Isle';
    c.fillStyle = openSea ? '#477673' : '#465643';
    c.fillRect(0, 0, width, height);
    const land = landscape.draw(c, ox, oy, width, height);
    compass(c, ox, oy);
    const geo = peekChunkGeometry(focus.x >> 6, focus.y >> 6);
    if (geo) {
      canvas.dataset.geometryBacking = geo.backing;
      canvas.dataset.geometryCache = geo.cache;
    }
    canvas.dataset.district = (focus.x >> 6) + ',' + (focus.y >> 6);
    for (const { p, phase } of land.sparkles) {
      if (!visible(p, 4, 3)) continue;
      const light = Math.max(0, Math.sin(ornamentalTime / 1100 + phase));
      if (light < 0.65) continue;
      c.fillStyle = `rgba(209,222,193,${(light - 0.65) * 0.8})`;
      c.fillRect(
        p.x + ox + Math.round(Math.sin(ornamentalTime / 3100 + phase) * 3),
        p.y + oy,
        2 + light * 4,
        1,
      );
    }
    if (clickMark && clickMark.until > now) {
      const p = project(clickMark.x, clickMark.y);
      lozenge(
        c,
        p.x + ox,
        p.y + oy,
        (player?.sailing ? canSail : canWalk)(clickMark.x, clickMark.y) ? '#d3c594' : '#bc8971',
      );
    }
    const ordered = [];
    for (const o of land.objects) {
      const p = project(o.x, o.y);
      if (visible(p, o.building ? 120 : 48, o.building ? 130 : 58)) ordered.push({ o, p, depth: o.x + o.y });
    }
    const live = (e, kind, poss) => {
      if (!Number.isFinite(e.x) || !Number.isFinite(e.y) || e.alive === false || e.aboard) return;
      const pos = poss || track(e, now),
        p = project(pos.x, pos.y);
      if (visible(p, 40, 55))
        ordered.push({ o: { ...pos, kind, entity: e, variant: 0 }, p, depth: pos.x + pos.y + 0.08 });
    };
    for (let cy = land.y0 >> 6; cy <= land.y1 >> 6; cy++)
      for (let cx = land.x0 >> 6; cx <= land.x1 >> 6; cx++)
        for (const e of actorBins.get(cy * 16 + cx) || []) live(e, e.species || e.kind);
    for (const e of model.corpses || []) live(e, 'corpse');
    for (const peer of model.peers || []) live(peer, 'peer');
    if (player) live(player, 'player', playerPos);
    ordered.sort((a, b) => a.depth - b.depth);
    hitboxes = [];
    for (const { o, p } of ordered) {
      const x = Math.round(p.x + ox),
        y = Math.round(p.y + oy),
        e = o.entity;
      if (o.kind === 'player') ring(c, x, y, model.warMode ? '#d89271' : '#e3d29b');
      else if (e && (e.id === model.selectedId || hover === e.id))
        ring(c, x, y, e.kind === 'enemy' ? '#d88c6c' : '#c3c7a3');
      const opts = o.building || {
        color: e?.appearance?.color || e?.color,
        ghost: e?.dead,
        step: o.step,
        weapon: e?.equipment?.weapon,
        shield: e?.equipment?.offhand,
        armor: e?.equipment?.armor,
      };
      const spr = artFor(e?.sailing ? 'skiff' : o.kind, o.variant || 0, opts);
      // Fade foreground architecture near the player's body so doorways remain navigable.
      if (
        o.building &&
        player &&
        o.x + o.y > playerPos.x + playerPos.y &&
        Math.abs(p.x - target.x) < (o.building.w + o.building.d) * HW * 0.5 &&
        p.y - target.y > 0 &&
        p.y - target.y < 65
      )
        c.globalAlpha = 0.58;
      if (e?.sailing) {
        const bob = Math.round(Math.sin(ornamentalTime / 450) * 0.65),
          facing = e.facing || [0, 1];
        c.save();
        c.translate(x, y + bob);
        if (facing[0] - facing[1] < 0) c.scale(-1, 1);
        c.drawImage(spr.image, -spr.ax, -spr.ay);
        c.restore();
      } else if (e?.facing && e.facing[0] - e.facing[1] < 0) {
        c.save();
        c.translate(x, y);
        c.scale(-1, 1);
        c.drawImage(spr.image, -spr.ax, -spr.ay);
        c.restore();
      } else c.drawImage(spr.image, x - spr.ax, y - spr.ay);
      c.globalAlpha = 1;
      if (o.kind === 'moongate') {
        c.save();
        c.globalAlpha = 0.35 + 0.2 * Math.sin(ornamentalTime / 380);
        c.strokeStyle = '#c6eef2';
        c.beginPath();
        c.ellipse(x, y - 15, 7 + Math.sin(ornamentalTime / 310), 13.5, 0, 0, Math.PI * 2);
        c.stroke();
        c.restore();
      }
      if (o.building?.kind === 'smith') {
        const sx = x - (o.building.w / 2 - o.building.d + 0.52) * HW,
          sy = y - (o.building.w / 2 + o.building.d - 0.65) * HH - 3.45 * HW;
        for (let i = 0; i < 4; i++) {
          const t = (ornamentalTime / 3800 + i / 4) % 1;
          c.fillStyle = `rgba(205,196,171,${(1 - t) * 0.24})`;
          c.beginPath();
          c.ellipse(
            sx + Math.sin(t * 4) * 2 + t * 4,
            sy - t * 16,
            1.5 + t * 3,
            1.5 + t * 2,
            0,
            0,
            Math.PI * 2,
          );
          c.fill();
        }
      }
      if (e?.maxHp && e.hp < e.maxHp && (e.id === model.selectedId || o.kind === 'player')) {
        const top = y - boundsFor(o.kind).h - 3;
        c.fillStyle = '#3a3930';
        c.fillRect(x - 8, top, 16, 2);
        c.fillStyle = '#b07558';
        c.fillRect(x - 8, top, Math.ceil((16 * e.hp) / e.maxHp), 2);
      }
      if (e && o.kind !== 'player') {
        const b = boundsFor(o.kind);
        hitboxes.push({ x, y, ...b, entity: e });
      }
    }
    drawAtmosphere(c, atmosphere, width, height, weatherEnabled, atmosphere.reducedMotion, now);
    pulses = pulses.filter((p) => now - p.at < 760);
    for (const hit of pulses) {
      const time = Math.min(1, (now - hit.at) / 760),
        p = project(hit.x, hit.y),
        x = p.x + ox,
        y = p.y + oy;
      const color = hit.change > 0 ? '#b9e2a5' : hit.spell ? '#f1b879' : '#edaa91';
      if (time < 0.48 && hit.from) {
        const a = project(hit.from.x, hit.from.y),
          t = Math.min(1, time / 0.42);
        const sx = a.x + ox + (p.x - a.x) * t,
          sy = a.y + oy - 15 + (p.y - a.y) * t - 4 * Math.sin(t * Math.PI);
        c.strokeStyle = hit.spell ? '#f3ad59' : '#ae996c';
        c.lineWidth = 1.3;
        c.beginPath();
        c.moveTo(sx - (p.x - a.x) * 0.06, sy - (p.y - a.y) * 0.06);
        c.lineTo(sx, sy);
        c.stroke();
        if (hit.spell) {
          c.fillStyle = '#ffe0a5';
          c.beginPath();
          c.arc(sx, sy, 2.1, 0, Math.PI * 2);
          c.fill();
        }
      }
      c.save();
      c.globalAlpha = Math.min(1, (1 - time) * 4);
      c.textAlign = 'center';
      c.font = 'bold 8px Georgia';
      const text = (hit.change > 0 ? '+' : '') + hit.change;
      c.lineWidth = 2;
      c.strokeStyle = '#3b362b';
      c.strokeText(text, x, y - 24 - time * 12);
      c.fillStyle = color;
      c.fillText(text, x, y - 24 - time * 12);
      c.restore();
    }
    const hot = pointer ? pick(pointer) : null;
    hover = hot?.id || null;
    canvas.style.cursor = hot ? 'pointer' : 'crosshair';
    const lbl = hot || (model.entities || []).find((e) => e.id === model.selectedId && e.alive !== false);
    if (lbl) {
      const a = hitboxes.find((v) => v.entity.id === lbl.id);
      if (a) label(c, lbl.name, a.x, a.y - a.h - 7, width);
    }
    lastRenderMs = performance.now() - started;
    framesDrawn++;
  }
  frame = requestAnimationFrame(paint);
  function render(state = {}) {
    const player = state.player;
    if (actorId !== player?.id) {
      actorId = player?.id;
      health.clear();
      tracks.clear();
      pulses = [];
    }
    actorBins = new Map();
    for (const e of state.entities || []) {
      if (e.alive === false) continue;
      const key = (e.y >> 6) * 16 + (e.x >> 6);
      let bin = actorBins.get(key);
      if (!bin) {
        bin = [];
        actorBins.set(key, bin);
      }
      bin.push(e);
    }
    const activeIds = new Set([
      player?.id,
      'player-mana',
      ...(state.entities || []).map((e) => e.id),
      ...(state.corpses || []).map((e) => e.id),
      ...(state.peers || []).map((e) => e.id),
    ]);
    for (const id of tracks.keys()) if (!activeIds.has(id)) tracks.delete(id);
    for (const id of health.keys()) if (!activeIds.has(id)) health.delete(id);
    const lastMana = health.get('player-mana');
    for (const e of [player, ...(state.entities || [])]) {
      if (!e || !Number.isFinite(e.hp) || !Number.isFinite(e.maxHp)) continue;
      const old = health.get(e.id);
      health.set(e.id, e.hp);
      if (old === undefined || old === e.hp || old === 0 || Math.abs(e.hp - old) < 2) continue;
      const spell = Number.isFinite(lastMana) && player?.mana < lastMana;
      const ranged = e !== player && e.hp < old && (spell || player?.equipment?.weapon === 'bow');
      pulses.push({
        at: performance.now(),
        x: e.x,
        y: e.y,
        change: e.hp - old,
        spell,
        from: ranged ? { x: player.x, y: player.y } : null,
      });
    }
    if (player) health.set('player-mana', player.mana);
    if (pulses.length > 16) pulses = pulses.slice(-16);
    canvas.style.filter = player?.dead ? 'grayscale(.88)' : '';
    model = state;
    dirty = true;
  }
  return {
    render,
    tileAt,
    setWeatherEnabled,
    atmosphere() {
      return { ...updateSky(model.player || spawn) };
    },
    setZoom(value) {
      if (Number.isFinite(value)) {
        zoom = Math.max(0.75, Math.min(1.6, value));
        resize();
      }
      return zoom;
    },
    centerPlayer() {
      camera = null;
      dirty = true;
    },
    stats() {
      return { ...landscape.stats(), zoom, lastRenderMs, framesDrawn };
    },
    destroy() {
      landscape.clear();
      stopped = true;
      cancelAnimationFrame(frame);
      ro.disconnect();
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerleave', leave);
      canvas.removeEventListener('pointerup', click);
      canvas.removeEventListener('contextmenu', menu);
    },
  };
}
