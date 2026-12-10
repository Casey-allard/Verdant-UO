// A topographic chart sampled from the exact world that supplies collision and navigation.
import { WORLD_SIZE, SETTLEMENTS, DUNGEONS, ROAD_LINKS, SEA_LINKS, atlasSurface } from './map.js';

const ink = {
  water: [100, 146, 143],
  dock: [181, 148, 100],
  sand: [219, 192, 139],
  cobble: [179, 166, 133],
  dirt: [194, 172, 125],
  grass: [180, 184, 132],
  moss: [133, 156, 116],
  shale: [173, 168, 142],
  crypt: [144, 146, 131],
  heath: [156, 166, 117],
  moor: [168, 151, 131],
  snow: [208, 215, 199],
  marsh: [139, 166, 136],
  basalt: [146, 133, 118],
  dune: [220, 184, 126],
  autumn: [186, 155, 106],
  palmgrass: [150, 174, 124],
  bridge: [180, 143, 102],
};
const noise = (x, y, n = 0) => {
  let k = Math.imul(x + 31 * n, 374761393) + Math.imul(y, 668265263);
  k = Math.imul(k ^ (k >>> 13), 1274126177);
  return ((k ^ (k >>> 16)) >>> 0) / 4294967296;
};
let chartImage;
function terrainChart() {
  if (chartImage) return chartImage;
  const size = 448,
    canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d'),
    data = g.createImageData(size, size),
    types = new Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const t = atlasSurface(
        Math.min(WORLD_SIZE - 1, Math.floor(((x + 0.5) * WORLD_SIZE) / size)),
        Math.min(WORLD_SIZE - 1, Math.floor(((y + 0.5) * WORLD_SIZE) / size)),
      );
      types[i] = t;
      const base = ink[t] || ink.grass,
        water = t === 'water';
      const shore =
        (x > 0 && (types[i - 1] === 'water') !== water) ||
        (y > 0 && (types[i - size] === 'water') !== water);
      const shade =
        (noise(x, y) - 0.5) * 9 +
        (noise(x >> 3, y >> 3) - 0.5) * 4 +
        (water ? Math.sin(y * 0.58 + x * 0.031) * 1.8 : 0) +
        (shore ? (water ? -19 : -13) : 0);
      for (let k = 0; k < 3; k++) data.data[i * 4 + k] = base[k] + shade;
      data.data[i * 4 + 3] = 255;
    }
  g.putImageData(data, 0, 0);
  // Small ink marks describe forest, saltwater and ranges without changing the sampled coastline.
  for (let y = 5; y < size - 4; y += 5)
    for (let x = 5; x < size - 4; x += 5) {
      const u = Math.floor(x + noise(x, y, 2) * 4),
        v = Math.floor(y + noise(x, y, 3) * 4),
        t = types[v * size + u];
      const n = noise(x, y, 6);
      if (n > 0.47) continue;
      g.beginPath();
      g.lineWidth = 0.59;
      if (['snow', 'basalt', 'shale'].includes(t) && n < 0.32) {
        g.strokeStyle = 'rgba(73,67,52,.46)';
        g.moveTo(u - 3, v + 2);
        g.lineTo(u, v - 3);
        g.lineTo(u + 3, v + 2);
        g.moveTo(u, v - 3);
        g.lineTo(u + 1, v + 1);
      } else if (['moss', 'heath', 'autumn', 'palmgrass'].includes(t)) {
        g.strokeStyle = 'rgba(55,76,51,.42)';
        g.moveTo(u, v - 2);
        g.lineTo(u - 1.8, v + 1.5);
        g.lineTo(u + 1.8, v + 1.5);
        g.closePath();
      } else if (t === 'water' && n < 0.26) {
        g.strokeStyle = 'rgba(50,93,94,.28)';
        g.moveTo(u - 2, v);
        g.quadraticCurveTo(u, v + 1, u + 2.5, v - 0.3);
      } else continue;
      g.stroke();
    }
  chartImage = canvas;
  return canvas;
}
function line(g, points, screen, color, width = 1, dash = []) {
  if (!points?.length) return;
  g.save();
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineJoin = 'round';
  g.setLineDash(dash);
  g.beginPath();
  points.forEach(([x, y], i) => {
    const p = screen({ x, y });
    if (i) g.lineTo(p.x, p.y);
    else g.moveTo(p.x, p.y);
  });
  g.stroke();
  g.restore();
}
export function projection({ x, y, zoom }, width, height) {
  const scale = (Math.min(width, height) * zoom) / (WORLD_SIZE * 1.025);
  return {
    scale,
    screen: (p) => ({ x: (p.x - x) * scale + width / 2, y: (p.y - y) * scale + height / 2 }),
    tile: (p) => ({
      x: Math.round(x + (p.x - width / 2) / scale),
      y: Math.round(y + (p.y - height / 2) / scale),
    }),
  };
}
function marker(g, x, y, kind, active) {
  g.save();
  g.translate(x, y);
  if (active) {
    g.strokeStyle = '#f8ebbc';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(0, 0, 8.8, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = '#785b3a';
    g.lineWidth = 1;
    g.stroke();
  }
  g.fillStyle = kind === 'dungeon' ? '#733f39' : kind === 'settlement' ? '#334c3d' : '#766039';
  g.strokeStyle = '#eddbaf';
  g.lineWidth = 1.15;
  g.beginPath();
  if (kind === 'settlement') {
    g.moveTo(-4.4, 3.8);
    g.lineTo(-4.4, -2.7);
    g.lineTo(-2.6, -2.7);
    g.lineTo(-2.6, -0.8);
    g.lineTo(-1.2, -0.8);
    g.lineTo(-1.2, -3.8);
    g.lineTo(1.2, -3.8);
    g.lineTo(1.2, -0.8);
    g.lineTo(2.6, -0.8);
    g.lineTo(2.6, -2.7);
    g.lineTo(4.4, -2.7);
    g.lineTo(4.4, 3.8);
    g.closePath();
  } else if (kind === 'dungeon') {
    g.moveTo(0, -5.5);
    g.lineTo(5.1, 0);
    g.lineTo(0, 5.5);
    g.lineTo(-5.1, 0);
    g.closePath();
  } else {
    g.arc(0, 0, 3.1, 0, Math.PI * 2);
  }
  g.fill();
  g.stroke();
  g.restore();
}
function legendCompass(g, width) {
  const x = width - 27,
    y = 34;
  g.save();
  g.translate(x, y);
  g.fillStyle = '#364f44';
  g.strokeStyle = '#40554a';
  g.lineWidth = 0.8;
  g.beginPath();
  g.arc(0, 0, 9.5, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.moveTo(0, -15);
  g.lineTo(3, 0);
  g.lineTo(0, 12);
  g.lineTo(-3, 0);
  g.closePath();
  g.stroke();
  g.beginPath();
  g.moveTo(0, -15);
  g.lineTo(3, 0);
  g.lineTo(-3, 0);
  g.closePath();
  g.fill();
  g.font = 'bold 9px Georgia';
  g.textAlign = 'center';
  g.fillText('N', 0, -18);
  g.restore();
}
export function paintChart(
  canvas,
  camera,
  { places = [], selected, player, peers = [], detailed = true, route = null, search = null } = {},
) {
  const box = canvas.getBoundingClientRect(),
    w = Math.round(box.width),
    h = Math.round(box.height);
  if (!w || !h) return;
  const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const { screen, scale } = projection(camera, w, h),
    origin = screen({ x: 0, y: 0 }),
    side = WORLD_SIZE * scale;
  g.fillStyle = '#749998';
  g.fillRect(0, 0, w, h);
  g.drawImage(terrainChart(), origin.x, origin.y, side, side);
  if (detailed) {
    g.save();
    g.strokeStyle = 'rgba(57,76,58,.15)';
    g.lineWidth = 0.7;
    g.beginPath();
    const grid = camera.zoom <= 2 ? 128 : 32;
    for (let i = 0; i <= WORLD_SIZE; i += grid) {
      const p = screen({ x: i, y: i });
      g.moveTo(origin.x, p.y);
      g.lineTo(origin.x + side, p.y);
      g.moveTo(p.x, origin.y);
      g.lineTo(p.x, origin.y + side);
    }
    g.stroke();
    g.restore();
  }
  for (const r of ROAD_LINKS) {
    line(g, r.points, screen, '#806e50', detailed ? 1.9 : 1.5);
    line(g, r.points, screen, '#dac597', detailed ? 0.85 : 0.55);
  }
  for (const r of SEA_LINKS) line(g, r.points, screen, '#476e71', detailed ? 1.2 : 0.7, [3, 3]);
  if (route) line(g, route, screen, '#9a3f31', 2, [4, 3]);
  if (search) {
    const p = screen(search);
    g.beginPath();
    g.arc(p.x, p.y, Math.max(5, search.radius * scale), 0, Math.PI * 2);
    g.fillStyle = '#b3593d22';
    g.fill();
    g.strokeStyle = '#914b34';
    g.setLineDash([3, 2]);
    g.stroke();
    g.setLineDash([]);
  }
  const used = [];
  function label(site, p) {
    const text = site.name,
      small = site.kind !== 'settlement';
    g.font = (small ? 'italic ' : 'bold ') + (w < 420 ? '10px' : '12px') + ' Georgia';
    const tw = g.measureText(text).width;
    let left = p.x + 8;
    if (left + tw > w - 3) left = p.x - tw - 8;
    const y = p.y + (site.kind === 'dungeon' ? 11 : 3);
    const rect = [left - 2, y - 10, tw + 4, 13];
    if (
      site.id !== selected?.id &&
      used.some(
        (b) =>
          b[0] < rect[0] + rect[2] &&
          b[0] + b[2] > rect[0] &&
          b[1] < rect[1] + rect[3] &&
          b[1] + b[3] > rect[1],
      )
    )
      return;
    used.push(rect);
    g.strokeStyle = '#e7d9ad';
    g.lineWidth = 2.6;
    g.lineJoin = 'round';
    g.strokeText(text, left, y);
    g.fillStyle = '#393f30';
    g.fillText(text, left, y);
  }
  const ordered = places
    .slice()
    .sort((a, b) => Number(b.id === selected?.id) - Number(a.id === selected?.id));
  for (const site of ordered) {
    const p = screen(site);
    if (p.x < 0 || p.y < 0 || p.x > w || p.y > h) continue;
    marker(g, p.x, p.y, site.kind, site.id === selected?.id);
    if (detailed && (site.id === selected?.id || site.kind === 'settlement' || camera.zoom > 2))
      label(site, p);
  }
  for (const peer of peers) {
    const p = screen(peer);
    g.beginPath();
    g.arc(p.x, p.y, 3.3, 0, 7);
    g.fillStyle = '#5e4985';
    g.fill();
  }
  if (player) {
    const p = screen(player);
    g.beginPath();
    g.arc(p.x, p.y, 5, 0, 7);
    g.fillStyle = '#fff8ca';
    g.fill();
    g.strokeStyle = '#395946';
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = '#243e30';
    g.fillRect(p.x - 1.4, p.y - 1.4, 2.8, 2.8);
  }
  if (detailed) {
    legendCompass(g, w);
    const len = camera.zoom < 2 ? 100 : camera.zoom < 5 ? 50 : 20;
    const x = 13,
      y = h - 13;
    g.strokeStyle = '#42584a';
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(x, y - 3);
    g.lineTo(x, y + 1);
    g.lineTo(x + len * scale, y + 1);
    g.lineTo(x + len * scale, y - 3);
    g.stroke();
    g.font = '10px Georgia';
    g.fillStyle = '#354a40';
    g.fillText(len + ' tiles', x, y - 5);
  }
}
export function paintMiniMap(canvas, c, peers) {
  if (!canvas || !c) return;
  const signature = [c.x, c.y, ...peers.flatMap((p) => [p.x, p.y]), canvas.clientWidth].join('/');
  if (canvas.dataset.signature === signature) return;
  canvas.dataset.signature = signature;
  paintChart(
    canvas,
    { x: c.x, y: c.y, zoom: 6.5 },
    {
      player: c,
      peers,
      detailed: false,
      places: [
        ...SETTLEMENTS.map((t) => ({ ...t, kind: 'settlement' })),
        ...DUNGEONS.map((t) => ({ ...t, kind: 'dungeon' })),
      ],
    },
  );
}
