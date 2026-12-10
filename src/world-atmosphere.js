// Every browser derives the same clock and fronts from UTC, without a shard timer.
export const REALM_DAY_MS = 24 * 60_000;
const FRONT_MS = 3 * 60_000;
const skies = {
  coast: ['Clear', 'Sea mist', 'Rain', 'Clear'],
  island: ['Sea mist', 'Clear', 'Rain', 'Clear'],
  woodland: ['Clear', 'Rain', 'Morning mist', 'Clear'],
  marsh: ['Marsh mist', 'Rain', 'Marsh mist', 'Clear'],
  tundra: ['Snow', 'Clear', 'Snow', 'Ice mist'],
  volcanic: ['Ashfall', 'Clear', 'Ashfall', 'Heat haze'],
  desert: ['Clear', 'Sand drift', 'Heat haze', 'Clear'],
  autumn: ['Falling leaves', 'Clear', 'Rain', 'Morning mist'],
  highland: ['Clear', 'Rain', 'Hill mist', 'Clear'],
  moor: ['Hill mist', 'Rain', 'Clear', 'Clear'],
  meadow: ['Clear', 'Rain', 'Clear', 'Morning mist'],
};
const washes = {
  'Sea mist': '#b9d2c8',
  'Morning mist': '#d2cdb5',
  'Marsh mist': '#bec5ac',
  'Ice mist': '#c2d1e0',
  'Hill mist': '#b9c4c1',
  'Heat haze': '#e6be82',
  Rain: '#7995a7',
  Snow: '#d8e4eb',
  Ashfall: '#9c9286',
  'Sand drift': '#ddbc76',
};
const streams = {
  Rain: { color: '#bdcdd1', count: 58, dx: -22, dy: 97 },
  Snow: { color: '#e3eaf0', count: 49, dx: 8, dy: 23 },
  Ashfall: { color: '#b3a69c', count: 30, dx: -6, dy: 14 },
  'Sand drift': { color: '#d9bb85', count: 46, dx: 51, dy: 9 },
  'Falling leaves': { color: '#c99e52', count: 19, dx: 8, dy: 19 },
};
function mix(value) {
  let n = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return (n ^ (n >>> 16)) >>> 0;
}
const glyphs = Array.from({ length: 64 }, (_, i) => ({
  x: mix(i + 43) / 2 ** 32,
  y: mix(i + 131) / 2 ** 32,
  phase: mix(i + 76) / 2 ** 32,
}));
const wrap = (v, limit) => ((v % limit) + limit) % limit;
export function realmSky(utc, biome, underground = false) {
  const minute = Math.floor(wrap(utc, REALM_DAY_MS) / 1_000);
  const hour = minute / 60;
  const period = hour < 5 || hour >= 20 ? 'Night' : hour < 8 ? 'Dawn' : hour < 17 ? 'Daylight' : 'Dusk';
  const sun = Math.cos(((hour - 12) * Math.PI) / 12);
  const shadow = Math.min(0.24, Math.max(0, (0.43 - sun) * 0.19));
  const gold = Math.max(0, 1 - Math.abs(sun) * 3) * 0.1;
  const fronts = skies[biome] || skies.meadow;
  const seed = [...(biome || '')].reduce((h, letter) => (Math.imul(h, 31) + letter.charCodeAt(0)) | 0, 1);
  const weather = underground ? 'Sheltered' : fronts[mix(Math.floor(utc / FRONT_MS) ^ seed) % fronts.length];
  const time = String(Math.floor(hour)).padStart(2, '0') + ':' + String(minute % 60).padStart(2, '0');
  return {
    period,
    time,
    weather,
    shadow: underground ? shadow * 0.42 : shadow,
    gold: underground ? 0 : gold,
  };
}
export function drawAtmosphere(ctx, sky, width, height, enabled, reducedMotion, animationMs) {
  ctx.save();
  const wash = (color, amount) => {
    if (amount <= 0) return;
    ctx.globalAlpha = amount;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, width, height);
  };
  wash('#1d2d50', sky.shadow);
  wash('#edac66', sky.gold);
  if (enabled && washes[sky.weather]) wash(washes[sky.weather], sky.weather.includes('mist') ? 0.095 : 0.055);
  const stream = enabled && !reducedMotion && streams[sky.weather];
  if (stream) {
    const t = animationMs / 1000;
    ctx.fillStyle = stream.color;
    for (let i = 0; i < stream.count; i++) {
      const p = glyphs[i],
        speed = 0.65 + p.phase * 0.7;
      const x = wrap(p.x * width + t * stream.dx * speed, width),
        y = wrap(p.y * height + t * stream.dy * speed, height);
      ctx.globalAlpha = 0.25 + 0.38 * p.phase;
      if (sky.weather === 'Rain') {
        ctx.fillRect(x, y, 1, 3);
        ctx.fillRect(x + 1, y - 2, 1, 2);
      } else if (sky.weather === 'Sand drift') ctx.fillRect(x, y, 3, 1);
      else ctx.fillRect(x, y, p.phase > 0.78 ? 2 : 1, 1);
    }
  }
  ctx.restore();
}
