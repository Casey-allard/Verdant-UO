// Original low-resolution artwork. A shared isometric projection lets faces, roof tiles,
// foliage, ship rigging and smaller street furniture register on the walkable map.
import { HW, HH } from './projection-scale.js';
import { townPlans, civicArt } from './town-plans.js';
import { paintTownLandmark } from './town-sprites.js';
import { paintMarketLandmark } from './market-sprites.js';
export { HW, HH };
const P = (x, y, z = 0) => [Math.round((x - y) * HW), Math.round((x + y) * HH - z * HW)];
const sprites = new Map(),
  tiles = new Map();
function blend(a, b, t) {
  const s = (n) => n.toString(16).padStart(2, '0');
  const c = (i) =>
    Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t);
  return `#${s(c(1))}${s(c(3))}${s(c(5))}`;
}
function random(seed) {
  let n = seed + 9781;
  return () => {
    n = (Math.imul(1664525, n) + 1013904223) | 0;
    return (n >>> 0) / 4294967296;
  };
}
function poly(c, points, color, line) {
  c.beginPath();
  c.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) c.lineTo(...points[i]);
  c.closePath();
  c.fillStyle = color;
  c.fill();
  if (line) {
    c.strokeStyle = line;
    c.lineWidth = 0.8;
    c.stroke();
  }
}
function line(c, points, color, width = 1) {
  c.beginPath();
  c.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) c.lineTo(...points[i]);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}
function oval(c, x, y, rx, ry, fill) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
  c.fill();
}
function rect(c, x, y, w, h, col) {
  c.fillStyle = col;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
function face(c, pts, col, outline) {
  poly(
    c,
    pts.map((p) => P(...p)),
    col,
    outline,
  );
}
function edge(c, pts, col, w = 1) {
  line(
    c,
    pts.map((p) => P(...p)),
    col,
    w,
  );
}
function box(c, x, y, z, w, d, h, col, edgeCol) {
  face(
    c,
    [
      [x, y + d, z],
      [x + w, y + d, z],
      [x + w, y + d, z + h],
      [x, y + d, z + h],
    ],
    blend(col, '#121b16', 0.27),
    edgeCol,
  );
  face(
    c,
    [
      [x + w, y, z],
      [x + w, y + d, z],
      [x + w, y + d, z + h],
      [x + w, y, z + h],
    ],
    blend(col, '#18201c', 0.48),
    edgeCol,
  );
  face(
    c,
    [
      [x, y, z + h],
      [x + w, y, z + h],
      [x + w, y + d, z + h],
      [x, y + d, z + h],
    ],
    col,
    edgeCol,
  );
}
function shadow(c, x = 0, y = 0, rx = 13, ry = 5) {
  oval(c, x + 3, y + 2, rx, ry, 'rgba(20,27,16,.28)');
}
const roofColors = {
  russet: '#ae5233',
  moss: '#536d5c',
  slate: '#596b78',
  frost: '#93a7aa',
  ocher: '#ae8051',
  ash: '#5d5556',
};
function building(c, b, r) {
  const { w, d, kind, roof } = b,
    X = 0.48,
    Y = 0.48,
    L = X - w + 0.09,
    B = Y - d + 0.09,
    h = kind === 'watch' ? 2.95 : kind === 'chapel' ? 2.1 : 1.75;
  const wall = ['smith', 'bank', 'watch', 'chapel'].includes(kind) ? '#c4b995' : '#dbc99c';
  const stone = kind === 'bank' || kind === 'watch' || kind === 'smith';
  face(
    c,
    [
      [L + 0.45, B + 0.28, 0],
      [X + 0.9, B + 0.28, 0],
      [X + 0.9, Y + 0.34, 0],
      [L + 0.45, Y + 0.34, 0],
    ],
    'rgba(16,27,19,.3)',
  );
  box(c, L, B, 0, w - 0.09, d - 0.09, h, wall, '#443f31');
  box(c, L - 0.025, B - 0.025, 0, w - 0.04, d - 0.04, 0.22, '#9c987a', '#5d6051');
  function plane(side, u, z, offset = 0.005) {
    return side === 0 ? [u, Y + offset, z] : [X + offset, u, z];
  }
  function panel(side, u, v, z1, z2, col) {
    face(c, [plane(side, u, z1), plane(side, v, z1), plane(side, v, z2), plane(side, u, z2)], col);
  }
  for (let side = 0; side < 2; side++) {
    const lo = side === 0 ? L : B,
      hi = side === 0 ? X : Y,
      timber = side === 0 ? '#6e4c2e' : '#493f30';
    if (stone) {
      for (let z = 0.3, i = 0; z < h; z += 0.24, i++)
        for (let k = lo - 0.26 + (i % 2) * 0.27; k < hi; k += 0.55) {
          const a = Math.max(lo + 0.02, k + 0.025),
            e = Math.min(hi - 0.02, k + 0.51);
          if (e <= a) continue;
          panel(
            side,
            a,
            e,
            z,
            Math.min(h - 0.01, z + 0.19),
            blend(side === 0 ? '#b5ad8d' : '#979783', r() > 0.5 ? '#726e5a' : '#d0c3a4', r() * 0.35),
          );
        }
    } else {
      for (let k = lo + 0.1; k <= hi + 0.1; k += 0.83)
        panel(side, k, Math.min(k + 0.08, hi), 0.18, h, timber);
      for (let k = lo + 0.12; k < hi - 0.45; k += 0.83)
        edge(c, [plane(side, k, 0.76), plane(side, Math.min(k + 0.69, hi - 0.12), h - 0.12)], timber, 1.5);
      panel(side, lo, hi, 0.8, 0.88, timber);
      panel(side, lo, hi, h - 0.15, h - 0.03, timber);
    }
    const m = (lo + hi) / 2;
    for (const u of [lo + 0.42, hi - 0.4]) {
      if (Math.abs(u - m) < 0.42 && side === 0) continue;
      const z = h - 0.96;
      panel(side, u - 0.2, u + 0.2, z, z + 0.58, timber);
      panel(side, u - 0.14, u + 0.14, z + 0.06, z + 0.5, side ? '#42483c' : '#5b5235');
      panel(side, u - 0.1, u + 0.02, z + 0.1, z + 0.45, '#d0a864');
      panel(side, u + 0.045, u + 0.1, z + 0.1, z + 0.45, '#8b805a');
      panel(side, u - 0.2, u + 0.2, z + 0.25, z + 0.29, timber);
      panel(side, u - 0.25, u + 0.24, z - 0.03, z + 0.02, '#a88962');
    }
    if (side === 0) {
      panel(side, m - 0.25, m + 0.26, 0.18, 1.2, '#5a4633');
      panel(side, m - 0.18, m + 0.18, 0.19, 1.09, '#382d22');
      for (let i = 0; i < 4; i++)
        panel(
          side,
          m - 0.16 + i * 0.085,
          m - 0.1 + i * 0.085,
          0.2,
          1.0,
          blend('#715232', '#37291d', i * 0.1),
        );
      const [bx, by] = P(...plane(side, m + 0.11, 0.62));
      rect(c, bx, by, 2, 1, '#e4b66d');
      box(c, m - 0.33, Y + 0.01, 0, 0.66, 0.29, 0.12, '#b2ab92');
    }
  }
  if (kind === 'watch') {
    // A crenellated stone tower marks the quay approach.
    box(c, L - 0.11, B - 0.11, h - 0.1, w + 0.13, d + 0.13, 0.24, '#bbb59a', '#756f5b');
    box(c, L + 0.07, B + 0.07, h + 0.13, w - 0.3, d - 0.3, 0.06, '#8c8a76');
    for (let i = 0; i < 3; i++)
      for (const near of [false, true]) {
        box(
          c,
          L + (i * (w - 0.44)) / 2,
          near ? Y - 0.17 : B,
          h + 0.12,
          0.32,
          0.2,
          0.27,
          '#c1b79a',
          '#777461',
        );
        if (i === 1)
          box(
            c,
            near ? X - 0.17 : L,
            B + (i * (d - 0.44)) / 2,
            h + 0.12,
            0.2,
            0.32,
            0.27,
            '#c1b79a',
            '#777461',
          );
      }
    const [fx, fy] = P((L + X) / 2, (B + Y) / 2, h + 0.13);
    line(
      c,
      [
        [fx, fy],
        [fx, fy - 26],
      ],
      '#625541',
      1.4,
    );
    poly(
      c,
      [
        [fx, fy - 25],
        [fx + 8, fy - 24],
        [fx + 14, fy - 20],
        [fx + 8, fy - 21],
        [fx, fy - 19],
      ],
      '#aa5645',
      '#765447',
    );
    for (const side of [0, 1]) {
      const [u, v] = P(...plane(side, side ? (Y + B) / 2 : (X + L) / 2, h - 0.34));
      poly(
        c,
        [
          [u - 3, v],
          [u + 3, v + 1],
          [u + 3, v + 12],
          [u, v + 15],
          [u - 3, v + 12],
        ],
        '#895346',
      );
      line(
        c,
        [
          [u, v + 3],
          [u, v + 10],
        ],
        '#d0ac6d',
      );
    }
    return;
  }
  // Gable ends and two pitched, individually tiled planes. Ridge runs along y.
  const mid = (L + X) / 2,
    rise = kind === 'chapel' ? 1.85 : 1.25,
    roofCol = roofColors[roof] || roofColors.russet;
  face(
    c,
    [
      [L, Y + 0.01, h],
      [X, Y + 0.01, h],
      [mid, Y + 0.01, h + rise],
    ],
    stone ? '#b4af95' : '#d2b789',
    '#473e30',
  );
  edge(
    c,
    [
      [mid, Y + 0.02, h],
      [mid, Y + 0.02, h + rise],
    ],
    '#6a4b32',
    2,
  );
  for (let i = 0; i < 3; i++) {
    const u = (i + 1) / 4,
      x = L + (mid - L) * u;
    edge(
      c,
      [
        [x, Y + 0.02, h],
        [x, Y + 0.02, h + u * rise],
      ],
      '#765939',
      1,
    );
  }
  for (let side = 0; side < 2; side++) {
    const ex = side === 0 ? L - 0.19 : X + 0.19;
    const at = (u, v) => [ex + (mid - ex) * u, B - 0.17 + (Y - B + 0.34) * v, h - 0.09 + (rise + 0.09) * u];
    const base = blend(roofCol, side ? '#282b25' : '#dba579', side ? 0.2 : 0.24);
    face(c, [at(0, 0), at(1, 0), at(1, 1), at(0, 1)], base, '#494134');
    const rows = 9,
      cols = Math.ceil(d * 4.4);
    for (let i = 0; i < rows; i++) {
      for (let j = -1; j < cols; j++) {
        const u = i / rows,
          u2 = (i + 1) / rows,
          v = Math.max(0, (j + (i % 2) * 0.5) / cols),
          v2 = Math.min(1, (j + 1 + (i % 2) * 0.5) / cols);
        if (v2 <= v) continue;
        const col = blend(base, r() > 0.46 ? '#ecbd87' : '#33392e', 0.064 + r() * 0.19);
        face(c, [at(u, v), at(u2, v), at(u2, v2), at(u, v2)], col);
        edge(c, [at(u, v), at(u, v2)], blend(col, '#3b3228', 0.4), 0.7);
      }
    }
    edge(c, [at(0, 1), at(1, 1)], '#d9bd85', 2);
    edge(c, [at(0, 0), at(0, 1)], '#443e32', 2);
  }
  edge(
    c,
    [
      [mid, B - 0.24, h + rise + 0.015],
      [mid, Y + 0.22, h + rise + 0.015],
    ],
    blend(roofCol, '#ddcb9b', 0.42),
    2.5,
  );
  const chx = mid + 0.31,
    chy = B + 0.4;
  box(c, chx, chy, h + rise - 0.5, 0.29, 0.31, 0.85, '#ad8768', '#5c4d3d');
  box(c, chx - 0.04, chy - 0.04, h + rise + 0.32, 0.37, 0.4, 0.13, '#a69d81', '#4e4c40');
  if (kind === 'chapel') {
    const x = mid - 0.12,
      y = B + 0.25,
      z = h + rise - 0.22;
    box(c, x - 0.23, y - 0.21, z, 0.49, 0.45, 0.75, '#c0b598', '#6d6b5a');
    const [bx, by] = P(x, y + 0.24, z + 0.52);
    oval(c, bx, by, 2.1, 3.4, '#564f42');
    for (const [a, b] of [
      [
        [x - 0.34, y + 0.34],
        [x + 0.36, y + 0.34],
      ],
      [
        [x + 0.36, y + 0.34],
        [x + 0.36, y - 0.34],
      ],
    ])
      face(
        c,
        [
          [...a, z + 0.72],
          [...b, z + 0.72],
          [x, y, z + 1.65],
        ],
        a[0] === b[0] ? '#4c6262' : '#7b8b7d',
        '#494f46',
      );
    const [sx, sy] = P(x, y, z + 1.65);
    line(
      c,
      [
        [sx, sy],
        [sx, sy - 7],
      ],
      '#c3a66a',
      1.3,
    );
    line(
      c,
      [
        [sx - 2, sy - 5],
        [sx + 2, sy - 5],
      ],
      '#c3a66a',
    );
  }
  if (kind === 'inn') {
    for (let i = 0; i < 7; i++) {
      const u = L + 0.38 + i * 0.28,
        rr = u + 0.28;
      const col = i % 2 ? '#d4c49f' : '#667951';
      face(
        c,
        [
          [u, Y + 0.02, 1.4],
          [rr, Y + 0.02, 1.4],
          [rr, Y + 0.65, 1.16],
          [u, Y + 0.65, 1.16],
        ],
        col,
        '#8b8160',
      );
      face(
        c,
        [
          [u, Y + 0.65, 1.16],
          [rr, Y + 0.65, 1.16],
          [rr - 0.04, Y + 0.65, 1.01],
          [u + 0.04, Y + 0.65, 1.01],
        ],
        col,
      );
    }
    for (const u of [L + 0.38, L + 2.3])
      edge(
        c,
        [
          [u, Y + 0.59, 0],
          [u, Y + 0.59, 1.2],
        ],
        '#695842',
        1.6,
      );
  }
  if (kind === 'inn' || kind === 'bank' || kind === 'weaver') {
    const y = Y + 0.13,
      x = X - 0.2;
    edge(
      c,
      [
        [x, y, 1.62],
        [x, y + 0.55, 1.62],
      ],
      '#483a29',
      2,
    );
    const [px, py] = P(x, y + 0.45, 1.62);
    line(
      c,
      [
        [px - 3, py],
        [px - 3, py + 3],
        [px + 3, py + 3],
        [px + 3, py],
      ],
      '#594b36',
    );
    poly(
      c,
      [
        [px - 5, py + 3],
        [px + 4, py + 3],
        [px + 4, py + 10],
        [px, py + 13],
        [px - 5, py + 11],
      ],
      kind === 'inn' ? '#6b783d' : '#855746',
      '#55432e',
    );
    rect(c, px - 2, py + 6, 4, 2, '#e7cc87');
  }
}
function tree(c, r, pine = false, old = false) {
  const h = old ? 42 : 29 + r() * 10,
    spread = old ? 22 : 14 + r() * 4;
  shadow(c, 0, 0, spread * 0.9, 6);
  poly(
    c,
    [
      [-4, 1],
      [-2, -h * 0.61],
      [2, -h * 0.68],
      [3, -4],
      [8, 0],
      [3, 0],
      [0, -2],
      [-5, 2],
    ],
    '#594a33',
  );
  line(
    c,
    [
      [-1, -2],
      [0, -h * 0.48],
      [-8, -h * 0.72],
    ],
    '#847153',
    2,
  );
  line(
    c,
    [
      [1, -h * 0.38],
      [7, -h * 0.62],
      [9, -h * 0.74],
    ],
    '#544834',
    2,
  );
  if (pine) {
    for (let i = 0; i < 4; i++) {
      const cy = -4 - i * h * 0.16,
        s = spread * (1 - i * 0.19);
      poly(
        c,
        [
          [-s, cy - 3],
          [-s * 0.57, cy - 6],
          [-s * 0.32, cy - 10],
          [0, cy - h * 0.48],
          [s * 0.57, cy - 8],
          [s, cy - 1],
          [s * 0.43, cy + 1],
          [s * 0.15, cy + 2],
          [-s * 0.4, cy + 1],
        ],
        i % 2 ? '#465b43' : '#3c543e',
      );
      poly(
        c,
        [
          [-s, cy - 3],
          [-s * 0.4, cy - 8],
          [0, cy - h * 0.48],
          [-s * 0.09, cy - 6],
          [-s * 0.45, cy - 4],
        ],
        '#64754e',
      );
    }
  } else {
    const clusters = [];
    for (let i = 0; i < 22; i++) {
      const ang = r() * Math.PI * 2,
        rad = Math.sqrt(r());
      clusters.push({
        x: Math.cos(ang) * spread * 0.77 * rad,
        y: -h * 0.84 + Math.sin(ang) * spread * 0.72 * rad,
        s: 4 + r() * 4,
      });
    }
    clusters.sort((a, b) => a.y - b.y);
    const pal = ['#3c5136', '#4b6339', '#607444', '#72844b', '#829153'];
    oval(c, 0, -h * 0.84, spread * 0.88, spread * 0.68, '#3c5136');
    for (const v of clusters) {
      const shade = Math.min(3, Math.max(0, Math.round((1 - (v.x + v.y + h * 0.84) / spread) * 1.7)));
      oval(c, v.x, v.y, v.s, v.s * 0.7, pal[shade]);
      oval(c, v.x - 1, v.y - 2, v.s * 0.78, v.s * 0.44, pal[shade + 1]);
      for (let j = 0; j < 5; j++)
        rect(
          c,
          v.x + (r() - 0.5) * v.s * 1.4,
          v.y - 2 + (r() - 0.5) * v.s * 0.65,
          1 + r() * 2,
          1,
          r() > 0.3 ? pal[shade + 1] : '#a2a267',
        );
    }
  }
}
function barrel(c, x, y, scale = 1) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  oval(c, 0, 0, 5, 2, '#493b2b');
  poly(
    c,
    [
      [-4, -9],
      [-5, -6],
      [-4, 0],
      [3, 1],
      [5, -1],
      [5, -7],
      [3, -10],
    ],
    '#92643b',
    '#5a4631',
  );
  rect(c, -2, -8, 1, 8, '#bd8d51');
  rect(c, 2, -8, 1, 8, '#6a4f35');
  for (const v of [-7, -2])
    line(
      c,
      [
        [-4, v],
        [0, v + 1],
        [4, v],
      ],
      '#514e40',
      1.5,
    );
  oval(c, 0, -9, 4.6, 1.8, '#bb8b51');
  line(
    c,
    [
      [-2, -10],
      [3, -9],
    ],
    '#7c5b39',
  );
  c.restore();
}
function crates(c) {
  box(c, -0.4, -0.14, 0, 0.64, 0.53, 0.52, '#a17f4b', '#644f35');
  for (let i = 0; i < 3; i++)
    edge(
      c,
      [
        [-0.4, 0.39, 0.12 + i * 0.15],
        [0.24, 0.39, 0.12 + i * 0.15],
      ],
      '#554834',
      0.7,
    );
  edge(
    c,
    [
      [-0.37, 0.4, 0.47],
      [0.22, 0.4, 0.08],
    ],
    '#bd9860',
    2,
  );
  box(c, 0.16, -0.37, 0, 0.37, 0.4, 0.36, '#b48e52', '#63533a');
}
function rocks(c, r, ore = false) {
  shadow(c, 0, 0, 12, 4);
  for (let i = 0; i < 6; i++) {
    const x = (r() - 0.5) * 19,
      y = (r() - 0.5) * 6,
      s = 3 + r() * 5;
    poly(
      c,
      [
        [x - s, y],
        [x - s * 0.6, y - s],
        [x + s * 0.3, y - s * 1.2],
        [x + s, y - s * 0.35],
        [x + s * 0.4, y + 2],
      ],
      '#737b73',
      '#555e55',
    );
    poly(
      c,
      [
        [x - s * 0.6, y - s],
        [x + s * 0.3, y - s * 1.2],
        [x + s * 0.5, y - s * 0.77],
        [x - s * 0.25, y - s * 0.57],
      ],
      '#a7aaa0',
    );
    if (ore)
      line(
        c,
        [
          [x - s * 0.45, y - s * 0.25],
          [x - s * 0.2, y - s * 0.5],
          [x + s * 0.25, y - s * 0.65],
        ],
        '#c2966b',
        2,
      );
  }
}
function boat(c, variant) {
  const hull = [
    [-0.33, -1.48, 0.11],
    [0.26, -1.15, 0.15],
    [0.48, -0.62, 0.15],
    [0.51, 0.55, 0.12],
    [0.32, 1.24, 0.15],
    [0, 1.57, 0.18],
    [-0.34, 0.96, 0.13],
    [-0.44, -0.55, 0.13],
  ];
  face(
    c,
    hull.map(([x, y, z]) => [x + 0.03, y + 0.07, z - 0.16]),
    '#223e3b',
  );
  face(c, hull, '#674d36', '#433c2f');
  face(
    c,
    hull.map(([x, y, z]) => [x * 0.8, y * 0.92, z + 0.08]),
    '#b39763',
    '#4e4130',
  );
  for (let i = -1; i < 1.3; i += 0.29)
    edge(
      c,
      [
        [-0.32, i, 0.2],
        [0.29, i, 0.2],
      ],
      '#7e694d',
      1,
    );
  edge(
    c,
    [
      [0, 0, 0.23],
      [0, 0, 2.7],
    ],
    '#65553a',
    2,
  );
  edge(
    c,
    [
      [0, 0.64, 2.48],
      [0, -0.64, 2.31],
    ],
    '#7d6a49',
    2,
  );
  if (variant !== 1) {
    face(
      c,
      [
        [0, 0.58, 2.48],
        [0, -0.61, 2.33],
        [0.1, -0.65, 1.22],
        [0.17, -0.09, 1.16],
        [0.13, 0.66, 1.36],
      ],
      variant === 2 ? '#ba9667' : '#d7c8a1',
      '#938363',
    );
    for (let i = 0; i < 3; i++)
      edge(
        c,
        [
          [0, -0.52 + i * 0.4, 2.34 + i * 0.055],
          [0.13, -0.55 + i * 0.4, 1.2 + i * 0.03],
        ],
        '#b2a17e',
        0.7,
      );
  }
  for (const y of [-1.2, 1.23])
    edge(
      c,
      [
        [0, 0, 2.55],
        [0, y, 0.22],
      ],
      '#8c8870',
      0.8,
    );
  const [x, y] = P(0, 0, 2.72);
  poly(
    c,
    [
      [x, y],
      [x + 7, y + 2],
      [x, y + 4],
    ],
    '#a45742',
  );
}
function human(c, kind, r, color, ghost = false, step = 0) {
  const pal = {
    player: '#536e71',
    vendor: '#9e6444',
    healer: '#c4b694',
    banker: '#685276',
    trainer: '#737c79',
    skeleton: '#b8af92',
    peer: '#656d99',
  };
  const cloth = /^#[a-f0-9]{6}$/i.test(color || '') ? color : pal[kind] || pal.player;
  shadow(c, 0, 0, 6, 2.4);
  if (ghost) c.globalAlpha = 0.6;
  const sh = blend(cloth, '#182d26', 0.5),
    hi = blend(cloth, '#f4d29a', 0.38),
    skin = kind === 'skeleton' ? '#d5c59e' : '#d3a174',
    dark = '#42382b';
  poly(
    c,
    [
      [-3, -10],
      [-1, -9],
      [-1 + step, -1],
      [-4 + step, 1],
      [-5 + step, 0],
    ],
    '#514b3c',
    dark,
  );
  poly(
    c,
    [
      [0, -10],
      [4, -10],
      [3 - step, -2],
      [1 - step, 0],
      [-1 - step, -1],
    ],
    '#554d40',
    dark,
  );
  rect(c, -5 + step, -1, 4, 2, '#443629');
  rect(c, 1 - step, -2, 4, 2, '#46392f');
  poly(
    c,
    [
      [-4, -20],
      [-1, -19],
      [3, -18],
      [5, -10],
      [4, -6],
      [-5, -7],
      [-6, -11],
    ],
    sh,
    dark,
  );
  poly(
    c,
    [
      [-4, -19],
      [0, -18],
      [3, -18],
      [3, -12],
      [4, -9],
      [0, -8],
      [-4, -9],
      [-3, -13],
    ],
    cloth,
  );
  line(
    c,
    [
      [-2, -18],
      [-2, -15],
      [-1, -14],
    ],
    hi,
    2,
  );
  line(
    c,
    [
      [-4, -10],
      [0, -9],
      [4, -10],
    ],
    '#66513b',
    2,
  );
  rect(c, 0, -10, 2, 1, '#d0b576');
  poly(
    c,
    [
      [-5, -19],
      [-3, -17],
      [-4, -13],
      [-6, -11],
      [-7, -12],
    ],
    blend(cloth, '#ecce96', 0.2),
    dark,
  );
  rect(c, -7, -13, 2, 3, skin);
  poly(
    c,
    [
      [2, -18],
      [4, -19],
      [6, -17],
      [6, -14],
      [4, -12],
      [3, -14],
    ],
    cloth,
    dark,
  );
  rect(c, 5, -14, 2, 3, skin);
  rect(c, -1, -22, 3, 4, '#ad7e57');
  poly(
    c,
    [
      [-3, -25],
      [-1, -27],
      [3, -26],
      [4, -24],
      [3, -21],
      [1, -20],
      [-2, -21],
    ],
    skin,
    dark,
  );
  rect(c, 2, -24, 1, 1, dark);
  rect(c, 2, -22, 2, 1, '#a87d55');
  if (kind === 'trainer' || kind === 'player' || kind === 'peer') {
    poly(
      c,
      [
        [-4, -24],
        [-3, -27],
        [0, -29],
        [3, -27],
        [4, -25],
        [1, -25],
        [-2, -23],
      ],
      kind === 'trainer' ? '#898f86' : '#6c5744',
      dark,
    );
    if (kind === 'trainer') {
      line(
        c,
        [
          [-3, -25],
          [-1, -28],
          [1, -28],
        ],
        '#c9cec0',
      );
      poly(
        c,
        [
          [-8, -18],
          [-5, -19],
          [-3, -16],
          [-4, -10],
          [-7, -9],
          [-9, -13],
        ],
        '#7e8270',
        '#4a5146',
      );
      edge(
        c,
        [
          [0.33, 0, 0.63],
          [0.51, 0, 1.45],
        ],
        '#c4c9b5',
        1.6,
      );
    } else {
      line(
        c,
        [
          [-3, -20],
          [1, -17],
          [3, -13],
        ],
        '#b89a60',
        1.6,
      );
      poly(
        c,
        [
          [-5, -17],
          [-4, -12],
          [-6, -7],
          [-7, -8],
        ],
        sh,
      );
    }
  } else if (kind === 'healer') {
    poly(
      c,
      [
        [-4, -22],
        [-4, -26],
        [-1, -29],
        [3, -27],
        [4, -24],
        [1, -25],
        [0, -23],
        [-2, -22],
      ],
      '#c5bfa3',
      '#8c896e',
    );
    line(
      c,
      [
        [6, -1],
        [7, -23],
      ],
      '#826a44',
      1.6,
    );
  } else if (kind === 'skeleton') {
    rect(c, -2, -25, 2, 2, dark);
    rect(c, 2, -25, 2, 2, dark);
    for (let j = 0; j < 3; j++)
      line(
        c,
        [
          [-3, -17 + j * 2],
          [0, -15 + j * 2],
          [3, -16 + j * 2],
        ],
        '#dfccb0',
      );
  } else
    poly(
      c,
      [
        [-4, -24],
        [-3, -27],
        [0, -28],
        [3, -27],
        [4, -25],
        [1, -26],
        [-2, -24],
      ],
      '#6d5942',
      dark,
    );
}
function animal(c, species, r) {
  const sheep = species === 'sheep',
    rat = species === 'rat',
    sz = rat ? 0.55 : 1;
  c.save();
  c.scale(sz, sz);
  shadow(c, 0, 0, 9, 3);
  const hide = sheep
    ? '#c7bea2'
    : rat
      ? '#705d4d'
      : species === 'iceWolf'
        ? '#bcc9c4'
        : species === 'boar'
          ? '#806956'
          : '#788079';
  if (rat)
    line(
      c,
      [
        [-6, -4],
        [-11, -2],
        [-16, -3],
        [-18, -5],
      ],
      '#9e8571',
      1.7,
    );
  else if (!sheep)
    poly(
      c,
      [
        [-6, -9],
        [-14, -7],
        [-16, -9],
        [-12, -11],
        [-6, -12],
      ],
      '#56645c',
      '#4f564b',
    );
  for (const x of [-5, -2, 4, 7])
    line(
      c,
      [
        [x, -8],
        [x - 1, -1],
      ],
      '#595b4d',
      2,
    );
  oval(c, 0, -9, 9, 5, hide);
  oval(c, -2, -11, 6, 3, blend(hide, '#dbccb0', 0.25));
  if (sheep)
    for (let i = 0; i < 10; i++) oval(c, (r() - 0.5) * 14, -10 + (r() - 0.5) * 6, 2.6, 2.2, '#d9d0b4');
  poly(
    c,
    [
      [5, -13],
      [6, -17],
      [8, -15],
      [10, -16],
      [11, -13],
      [14, -11],
      [12, -9],
      [7, -9],
    ],
    sheep ? '#686559' : hide,
    '#57574b',
  );
  if (species === 'boar') {
    poly(
      c,
      [
        [8, -10],
        [12, -9],
        [14, -12],
        [13, -8],
        [10, -7],
      ],
      '#dcca9c',
      '#87745a',
    );
    for (let n = 0; n < 5; n++)
      line(
        c,
        [
          [-6 + n * 2, -12],
          [-5 + n * 2, -15],
        ],
        '#5b5042',
        1.5,
      );
  }
  rect(c, 10, -13, 1, 1, '#211f1a');
  rect(c, 13, -11, 2, 1, '#282b24');
  c.restore();
}
function stall(c, variant) {
  const colors = ['#ae654c', '#4e7d76', '#ae9154'];
  shadow(c, 0, 0, 15, 5);
  box(c, -0.65, -0.28, 0, 1.22, 0.67, 0.46, '#9c7644', '#5d4c35');
  for (const u of [-0.59, 0.54])
    for (const v of [-0.24, 0.33])
      edge(
        c,
        [
          [u, v, 0],
          [u, v, 1.35],
        ],
        '#695137',
        2,
      );
  for (let i = 0; i < 7; i++) {
    const a = -0.71 + i * 0.21;
    const col = i % 2 ? '#d4bf90' : colors[variant % 3];
    face(
      c,
      [
        [a, -0.39, 1.31],
        [a + 0.21, -0.39, 1.31],
        [a + 0.21, 0, 1.54],
        [a, 0, 1.54],
      ],
      blend(col, '#e5d3a2', 0.15),
    );
    face(
      c,
      [
        [a, 0, 1.54],
        [a + 0.21, 0, 1.54],
        [a + 0.21, 0.53, 1.19],
        [a, 0.53, 1.19],
      ],
      col,
    );
    face(
      c,
      [
        [a, 0.53, 1.19],
        [a + 0.21, 0.53, 1.19],
        [a + 0.21, 0.53, 1.04],
        [a + 0.105, 0.53, 0.99],
        [a, 0.53, 1.04],
      ],
      blend(col, '#4d4333', 0.2),
    );
  }
  for (let i = 0; i < 12; i++) {
    const [x, y] = P(-0.41 + (i % 5) * 0.18, 0.24 - Math.floor(i / 5) * 0.12, 0.51);
    oval(c, x, y, 1.7, 1.2, ['#ab7541', '#a8513e', '#96874c'][i % 3]);
  }
}
function lamp(c) {
  shadow(c, 0, 0, 4, 2);
  box(c, -0.12, -0.12, 0, 0.24, 0.24, 0.2, '#9b977d');
  line(
    c,
    [
      [0, 0],
      [0, -23],
    ],
    '#524c39',
    2,
  );
  line(
    c,
    [
      [0, -22],
      [2, -25],
      [6, -25],
      [7, -23],
    ],
    '#514d3c',
    1.6,
  );
  rect(c, 4, -22, 6, 7, '#484b3c');
  rect(c, 5, -21, 4, 4, '#f2cd83');
  rect(c, 6, -20, 2, 2, '#ffe5ad');
  poly(
    c,
    [
      [3, -22],
      [7, -25],
      [11, -22],
    ],
    '#5f6250',
  );
}
function propSprite(c, k, v, r) {
  switch (k) {
    case 'wall-highland':
    case 'wall-woodland':
    case 'wall-volcanic':
    case 'wall-desert':
    case 'wall-tundra':
    case 'wall-marsh': {
      const col = {
          'wall-highland': '#949b95',
          'wall-woodland': '#899075',
          'wall-volcanic': '#786b60',
          'wall-desert': '#aba585',
          'wall-tundra': '#a0b4af',
          'wall-marsh': '#80958a',
        }[k],
        n = 4 + Math.floor(v / 2);
      for (let row = 0; row < n; row++)
        for (let i = 0; i < 3; i++) {
          const u = -0.48 + i * 0.33,
            z = row * 0.21,
            tone = blend(col, '#354338', r() * 0.26);
          if (v % 2) box(c, -0.13, u, z, 0.27, 0.32, 0.21, tone, '#626b5e');
          else box(c, u, -0.13, z, 0.32, 0.27, 0.21, tone, '#626b5e');
        }
      if (k === 'wall-tundra' || k === 'wall-desert') {
        const cover = k === 'wall-tundra' ? '#cbd8cc' : '#c2b894';
        if (v % 2) box(c, -0.15, -0.49, n * 0.21, 0.31, 0.98, 0.07, cover);
        else box(c, -0.49, -0.15, n * 0.21, 0.98, 0.31, 0.07, cover);
      }
      if (k === 'wall-woodland')
        line(
          c,
          [
            [-3, -10],
            [-2, -5],
            [3, -7],
            [4, -2],
          ],
          '#7e7955',
          1.5,
        );
      if (k === 'wall-volcanic')
        line(
          c,
          [
            [-4, -9],
            [-2, -8],
            [-1, -4],
            [2, -4],
          ],
          '#ab7359',
          0.7,
        );
      break;
    }
    case 'root-altar': {
      box(c, -0.4, -0.32, 0, 0.8, 0.6, 0.46, '#8e967b', '#64725e');
      for (const x of [-6, -2, 4])
        line(
          c,
          [
            [x + 1, -7],
            [x, -13],
            [x - 3, -16],
          ],
          '#867857',
          2,
        );
      oval(c, 0, -10, 3, 2, '#a3ad80');
      break;
    }
    case 'anvil': {
      box(c, -0.3, -0.19, 0, 0.6, 0.4, 0.27, '#827055');
      poly(
        c,
        [
          [-6, -7],
          [-9, -10],
          [-1, -10],
          [2, -11],
          [10, -10],
          [6, -7],
          [3, -7],
          [2, -4],
          [-3, -4],
          [-2, -7],
        ],
        '#869189',
        '#515e54',
      );
      break;
    }
    case 'tall-crystal': {
      shadow(c, 0, 0, 7, 2);
      poly(
        c,
        [
          [-6, -3],
          [-7, -12],
          [-2, -23],
          [3, -15],
          [3, -5],
          [-1, -1],
        ],
        '#83a6a7',
        '#5f8183',
      );
      poly(
        c,
        [
          [-2, -23],
          [-1, -14],
          [-2, -3],
          [-5, -4],
          [-6, -11],
        ],
        '#c2d2bd',
      );
      poly(
        c,
        [
          [1, -1],
          [2, -10],
          [8, -14],
          [9, -6],
          [5, 0],
        ],
        '#91a6a3',
        '#6a837d',
      );
      break;
    }
    case 'abbey-bell': {
      for (const x of [-8, 8])
        line(
          c,
          [
            [x, 1],
            [x, -21],
          ],
          '#716b53',
          2.4,
        );
      line(
        c,
        [
          [-9, -21],
          [9, -22],
        ],
        '#9a8967',
        2.6,
      );
      line(
        c,
        [
          [0, -21],
          [0, -17],
        ],
        '#766b50',
      );
      poly(
        c,
        [
          [-6, -6],
          [-3, -9],
          [-3, -14],
          [-1, -16],
          [2, -16],
          [4, -13],
          [4, -9],
          [7, -6],
        ],
        '#9a986e',
        '#646b58',
      );
      oval(c, 0.3, -6, 6.3, 2, '#797d61', '#5d6253');
      oval(c, 1, -5, 1.2, 1.7, '#aca27b');
      break;
    }
    case 'signpost': {
      line(
        c,
        [
          [0, 1],
          [0, -18],
        ],
        '#746044',
        2,
      );
      poly(
        c,
        [
          [-6, -16],
          [5, -17],
          [8, -15],
          [5, -13],
          [-6, -12],
        ],
        '#a78e5f',
        '#645b42',
      );
      break;
    }
    case 'ice-rock':
    case 'sand-rock':
    case 'basalt-rock': {
      const ice = k === 'ice-rock',
        basalt = k === 'basalt-rock';
      shadow(c, 0, 0, 10, 3);
      for (let i = 0; i < 5; i++) {
        const x = (r() - 0.5) * 15,
          y = (r() - 0.5) * 6,
          w = 3 + r() * 5,
          h = 3 + r() * (basalt ? 13 : 6);
        poly(
          c,
          [
            [x - w, y],
            [x - w * 0.5, y - h],
            [x + w * 0.5, y - h * 1.1],
            [x + w, y - 0.6],
            [x + w * 0.2, y + 2],
          ],
          ice ? '#92aaa8' : basalt ? '#514c4d' : '#af9065',
          ice ? '#708f90' : basalt ? '#434044' : '#8d7756',
        );
        poly(
          c,
          [
            [x - w * 0.5, y - h],
            [x + w * 0.5, y - h * 1.1],
            [x + w * 0.56, y - h * 0.7],
            [x - w * 0.4, y - h * 0.65],
          ],
          ice ? '#c5d4c9' : basalt ? '#7f6f65' : '#d4b580',
        );
      }
      break;
    }
    case 'cinder-spire': {
      shadow(c, 0, 0, 9, 3);
      poly(
        c,
        [
          [-7, 0],
          [-5, -15],
          [-2, -24],
          [2, -27],
          [4, -11],
          [7, -2],
          [3, 2],
        ],
        '#584e50',
        '#484347',
      );
      poly(
        c,
        [
          [-6, -1],
          [-3, -15],
          [1, -25],
          [0, -10],
          [-2, -2],
        ],
        '#867464',
      );
      line(
        c,
        [
          [3, -5],
          [1, -10],
          [2, -13],
        ],
        '#cd8757',
      );
      break;
    }
    case 'cactus': {
      shadow(c, 0, 0, 7, 3);
      line(
        c,
        [
          [0, 0],
          [-1, -22],
        ],
        '#48634f',
        5,
      );
      line(
        c,
        [
          [0, -8],
          [-6, -11],
          [-6, -15],
        ],
        '#577455',
        3,
      );
      line(
        c,
        [
          [1, -14],
          [5, -16],
          [5, -20],
        ],
        '#5e7957',
        3,
      );
      line(
        c,
        [
          [-1, -2],
          [-2, -19],
        ],
        '#93a16a',
        1,
      );
      oval(c, -1, -23, 1.6, 1.2, '#bb8259');
      break;
    }
    case 'palm': {
      const h = 24 + r() * 12;
      shadow(c, 0, 0, 13, 3);
      line(
        c,
        [
          [0, 0],
          [3, -9],
          [4, -20],
          [3, -h],
        ],
        '#796c46',
        3,
      );
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4,
          ex = 3 + Math.cos(a) * 16,
          ey = -h + Math.sin(a) * 7;
        poly(
          c,
          [
            [3, -h],
            [ex * 0.6, -h - 4],
            [ex, ey + 4],
            [ex * 0.7, ey - 1],
            [3, -h + 1],
          ],
          i % 2 ? '#55754a' : '#839454',
        );
      }
      break;
    }
    case 'snow-pine': {
      tree(c, r, true);
      for (let i = 0; i < 4; i++) {
        const n = 3 + i * 2;
        poly(
          c,
          [
            [-n, -35 + i * 6],
            [0, -41 + i * 5],
            [n, -33 + i * 6],
            [n * 0.35, -34 + i * 6],
            [0, -35 + i * 6],
            [-n * 0.5, -33 + i * 6],
          ],
          '#c6d2c7',
        );
      }
      break;
    }
    case 'willow': {
      tree(c, r);
      for (let i = 0; i < 13; i++) {
        const x = (r() - 0.5) * 27;
        line(
          c,
          [
            [x, -27 + r() * 4],
            [x - 1, -19],
            [x - 3, -12 + r() * 4],
          ],
          i % 2 ? '#657a4a' : '#576c48',
          1.2,
        );
      }
      break;
    }
    case 'amber-oak': {
      shadow(c, 0, 0, 12, 4);
      poly(
        c,
        [
          [-3, 1],
          [-1, -21],
          [-5, -30],
          [0, -27],
          [4, -32],
          [2, -18],
          [3, -2],
          [6, 0],
        ],
        '#63553a',
      );
      for (let i = 0; i < 23; i++) {
        const a = r() * Math.PI * 2,
          rad = Math.sqrt(r());
        const x = Math.cos(a) * 13 * rad,
          y = -29 + Math.sin(a) * 10 * rad;
        oval(c, x, y, 5 + r() * 3, 3 + r() * 3, ['#a17c3e', '#af934c', '#8d773f', '#be9a51'][i % 4]);
      }
      break;
    }
    case 'snow-tuft':
    case 'heather':
    case 'reeds': {
      for (let i = 0; i < 10; i++) {
        const x = (r() - 0.5) * 15,
          y = r() * 3,
          h = 3 + r() * (k === 'reeds' ? 10 : 4);
        line(
          c,
          [
            [x, y],
            [x + 1, y - h],
          ],
          k === 'snow-tuft' ? '#9baba1' : '#727d4f',
          1,
        );
        rect(
          c,
          x + 0.4,
          y - h - 1,
          1.5,
          k === 'reeds' ? 3 : 1.5,
          k === 'heather' ? '#a78796' : k === 'snow-tuft' ? '#d9dbcb' : '#927851',
        );
      }
      break;
    }
    case 'spider': {
      shadow(c, 0, 0, 8, 2);
      for (const side of [-1, 1])
        for (let i = 0; i < 4; i++)
          line(
            c,
            [
              [side * 3, -4],
              [side * (7 + i), -9 + i * 2],
              [side * (11 + i), -3 + i],
            ],
            '#504639',
            1.2,
          );
      oval(c, -2, -5, 6, 4, '#6c5545', '#463e34');
      oval(c, 4, -5, 3, 2.4, '#544637');
      rect(c, 5, -6, 2, 1, '#c29467');
      break;
    }
    case 'golem':
    case 'troll': {
      const stone = k === 'golem';
      c.save();
      c.scale(1.14, 1.06);
      human(c, 'trainer', r, stone ? '#81746a' : '#7b8159');
      c.restore();
      for (const side of [-1, 1]) {
        oval(c, side * 5, -20, 4, 4, stone ? '#79695c' : '#777d53');
        line(
          c,
          [
            [side * 3, -27],
            [side * 5, -31],
            [side * 6, -33],
          ],
          stone ? '#ae8057' : '#bca37a',
          2,
        );
      }
      break;
    }
    case 'bandit':
      human(c, 'player', r, '#825a50');
      line(
        c,
        [
          [4, -13],
          [10, -22],
        ],
        '#c9b78d',
        1.5,
      );
      break;
    case 'wraith': {
      c.save();
      c.globalAlpha = 0.78;
      human(c, 'healer', r, '#84988d');
      c.restore();
      break;
    }
    case 'harpy': {
      for (const a of [-1, 1])
        poly(
          c,
          [
            [a * 2, -19],
            [a * 14, -27],
            [a * 10, -15],
            [a * 7, -18],
            [a * 4, -13],
          ],
          '#948b70',
          '#6f6e55',
        );
      human(c, 'banker', r, '#82725d');
      break;
    }
    case 'oak':
    case 'tree':
    case 'pine':
      tree(c, r, k === 'pine', k === 'tree');
      break;
    case 'barrels':
      barrel(c, 3, -2);
      barrel(c, -3, 1, 0.8);
      break;
    case 'bollard':
      box(c, -0.09, -0.09, 0, 0.18, 0.18, 0.4, '#9d8866');
      break;
    case 'crates':
      crates(c);
      break;
    case 'boat':
      boat(c, v);
      break;
    case 'lighthouse': {
      oval(c, 0, 1, 13, 5, '#707969');
      for (let i = 0; i < 12; i++) {
        const z = -i * 3,
          wide = 9 - i * 0.32,
          shade = i > 5 && i < 8 ? '#996d55' : '#b2ac95';
        poly(
          c,
          [
            [-wide, z],
            [-wide + 0.3, z - 3],
            [0, z - 2],
            [0, z + 1],
          ],
          shade,
        );
        poly(
          c,
          [
            [0, z + 1],
            [0, z - 2],
            [wide - 0.3, z - 4],
            [wide, z - 1],
          ],
          blend(shade, '#364739', 0.3),
        );
        if (i % 3 === 0) rect(c, -2, z - 1, 2, 1, '#7c7e6a');
      }
      rect(c, -2, -30, 3, 5, '#666f60');
      rect(c, -2, -15, 3, 6, '#747765');
      rect(c, -3, -7, 4, 7, '#6e6853');
      oval(c, 0, -36, 7, 2.3, '#665f4e');
      rect(c, -5, -44, 10, 7, '#8d8666');
      rect(c, -4, -43, 8, 5, '#f4d998');
      rect(c, 0, -43, 1, 7, '#626754');
      poly(
        c,
        [
          [-8, -45],
          [0, -52],
          [8, -45],
          [1, -43],
        ],
        '#667768',
        '#505f53',
      );
      rect(c, 0, -55, 1, 4, '#a88e58');
      break;
    }
    case 'mooring': {
      box(c, -0.14, -0.14, 0, 0.27, 0.27, 0.76, '#ac8c5d', '#62563e');
      const [x, y] = P(0, 0, 1.07);
      poly(
        c,
        [
          [x - 6, y - 2],
          [x + 5, y - 4],
          [x + 5, y + 4],
          [x - 6, y + 6],
        ],
        '#606e57',
        '#464e40',
      );
      line(
        c,
        [
          [x - 4, y + 2],
          [x - 2, y + 3],
          [x + 2, y + 2],
          [x + 4, y],
        ],
        '#dcc99b',
        1.4,
      );
      line(
        c,
        [
          [x, y - 2],
          [x, y + 2],
        ],
        '#dcc99b',
      );
      break;
    }
    case 'skiff': {
      // A narrow clinker hull, benches and a long oar leave the helmsman visible.
      const rim = [
        [-0.06, -1.15, 0.12],
        [0.26, -0.72, 0.13],
        [0.32, 0.5, 0.13],
        [0.13, 0.94, 0.13],
        [-0.13, 1.08, 0.18],
        [-0.33, 0.5, 0.14],
        [-0.31, -0.64, 0.12],
      ];
      face(
        c,
        rim.map(([x, y, z]) => [x + 0.05, y + 0.04, z - 0.12]),
        '#365a54',
      );
      face(c, rim, '#b28d56', '#5e5039');
      face(
        c,
        rim.map(([x, y, z]) => [x * 0.76, y * 0.89, z + 0.015]),
        '#735c3e',
      );
      for (const y of [-0.54, 0.02, 0.53])
        face(
          c,
          [
            [-0.25, y, 0.17],
            [0.26, y, 0.17],
            [0.25, y + 0.13, 0.17],
            [-0.25, y + 0.13, 0.17],
          ],
          '#b7a078',
          '#73644c',
        );
      c.save();
      c.translate(1, -3);
      c.scale(0.76, 0.76);
      human(c, 'player', r, '#677c72', false, 0);
      c.restore();
      edge(
        c,
        [
          [-0.52, 0.48, -0.03],
          [0.53, -0.46, 0.67],
        ],
        '#c5a575',
        1.8,
      );
      edge(
        c,
        [
          [-0.52, 0.48, -0.03],
          [-0.65, 0.61, -0.03],
        ],
        '#9d8057',
        2.7,
      );
      break;
    }
    case 'cart':
      for (const x of [-7, 5]) {
        oval(c, x, -4, 3, 4, '#4b4333');
        oval(c, x, -4, 1.7, 2.7, '#9c814f');
      }
      box(c, -0.4, -0.28, 0.29, 0.9, 0.54, 0.39, '#b18d53', '#594c36');
      edge(
        c,
        [
          [0.4, 0.22, 0.3],
          [1.02, 0.22, 0.19],
        ],
        '#8e744a',
        1.8,
      );
      break;
    case 'stall':
      stall(c, v);
      break;
    case 'lamp':
      lamp(c);
      break;
    case 'well': {
      oval(c, 0, -0.5, 10, 4.5, '#656755');
      for (let row = 0; row < 3; row++)
        for (let i = 0; i < 11; i++) {
          const a = ((i + row * 0.45) * Math.PI * 2) / 11;
          const x = Math.cos(a) * 8,
            y = Math.sin(a) * 3 - 1 - row * 2.4;
          rect(c, x - 2, y - 1, 5, 2.6, blend('#a8ab8b', '#5c6555', r() * 0.45));
        }
      oval(c, 0, -7.5, 6.4, 2.3, '#32413b');
      for (const i of [-7, 7])
        line(
          c,
          [
            [i, -7],
            [i, -22],
          ],
          '#79603d',
          2,
        );
      poly(
        c,
        [
          [-12, -21],
          [-5, -28],
          [11, -25],
          [6, -18],
        ],
        '#8c5c40',
        '#5b4935',
      );
      poly(
        c,
        [
          [-5, -28],
          [1, -30],
          [14, -25],
          [11, -25],
        ],
        '#ae7851',
      );
      line(
        c,
        [
          [1, -22],
          [1, -9],
        ],
        '#b5a47c',
      );
      break;
    }
    case 'flowers':
    case 'bush': {
      const n = k === 'bush' ? 22 : 8;
      for (let i = 0; i < n; i++) {
        const x = (r() - 0.5) * 15,
          y = (r() - 0.5) * 5;
        oval(c, x, y - 2, 2.3, 2.1, r() > 0.5 ? '#6b7a42' : '#50673d');
        if (i % 2 === 0)
          rect(c, x, y - 4, 1.5, 1.5, k === 'bush' ? '#9ca35f' : ['#d0b16b', '#c39882', '#c0b9a0'][i % 3]);
      }
      break;
    }
    case 'boulder':
    case 'rubble':
    case 'ore':
      rocks(c, r, k === 'ore');
      break;
    case 'fence':
      for (const x of [-0.45, 0.45]) box(c, x, 0, 0, 0.1, 0.1, 0.63, '#a18c64', '#756e50');
      for (const z of [0.24, 0.51])
        edge(
          c,
          [
            [-0.45, 0.07, z],
            [0.5, 0.07, z],
          ],
          '#9a8762',
          2,
        );
      break;
    case 'grave':
      box(c, -0.23, -0.1, 0, 0.43, 0.22, 0.63, '#8d9585', '#616d5f');
      edge(
        c,
        [
          [0, 0.14, 0.16],
          [0, 0.14, 0.48],
        ],
        '#647369',
      );
      edge(
        c,
        [
          [-0.1, 0.14, 0.37],
          [0.1, 0.14, 0.37],
        ],
        '#647369',
      );
      break;
    case 'ruin':
      for (let j = 0; j < 3; j++)
        for (let i = 0; i < 3 - j; i++)
          box(
            c,
            -0.53 + i * 0.38 + j * 0.1,
            -0.19,
            j * 0.24,
            0.36,
            0.36,
            0.22,
            blend('#a8a58a', '#596457', r() * 0.3),
            '#697060',
          );
      break;
    case 'vault-wall': {
      for (let row = 0; row < 4; row++)
        for (let i = 0; i < 3; i++) {
          const a = -0.5 + i * 0.34,
            z = row * 0.21,
            col = blend('#929785', '#414e45', r() * 0.4);
          if (v % 2) box(c, -0.13, a, z, 0.26, 0.32, 0.2, col, '#5f685a');
          else box(c, a, -0.13, z, 0.32, 0.26, 0.2, col, '#5f685a');
        }
      break;
    }
    case 'brazier': {
      box(c, -0.16, -0.16, 0, 0.32, 0.32, 0.67, '#7b7a64', '#4d5549');
      oval(c, 0, -12, 5, 2.2, '#5e5341');
      for (let i = 0; i < 7; i++) {
        const x = (r() - 0.5) * 6;
        poly(
          c,
          [
            [x - 2, -12],
            [x + 1, -14 - r() * 7],
            [x + 1, -12],
          ],
          i % 2 ? '#ecb360' : '#cf8a46',
        );
      }
      break;
    }
    case 'sarcophagus': {
      box(c, -0.52, -0.25, 0, 1.04, 0.5, 0.23, '#898e7e', '#586459');
      box(c, -0.46, -0.22, 0.23, 0.93, 0.43, 0.33, '#979c89');
      box(c, -0.53, -0.26, 0.56, 1.06, 0.54, 0.12, '#b3b4a0', '#737b6a');
      const [x, y] = P(-0.28, 0, 0.72);
      oval(c, x, y, 2.1, 1.5, '#8b9583');
      edge(
        c,
        [
          [-0.17, 0, 0.7],
          [0.37, 0, 0.7],
        ],
        '#8b9583',
        1.8,
      );
      break;
    }
    case 'arch': {
      for (const x of [-0.62, 0.62]) {
        box(c, x - 0.15, -0.18, 0, 0.29, 0.36, 0.2, '#a8ac99');
        box(c, x - 0.09, -0.13, 0.2, 0.18, 0.27, 1.15, '#929989', '#657267');
        box(c, x - 0.16, -0.16, 1.35, 0.31, 0.33, 0.18, '#afb39f');
      }
      const a = P(-0.62, 0, 1.5),
        b = P(0.62, 0, 1.5),
        peak = P(0, 0, 2.0);
      line(c, [a, [peak[0] - 4, peak[1] + 1], peak, [peak[0] + 3, peak[1] + 2], b], '#899382', 4);
      break;
    }
    case 'quarry-beam': {
      box(c, -0.24, -0.13, 0, 0.18, 0.22, 1.0, '#897957', '#625c45');
      edge(
        c,
        [
          [-0.27, 0.02, 1],
          [0.49, 0.02, 1],
        ],
        '#927c54',
        2.8,
      );
      edge(
        c,
        [
          [-0.17, 0.02, 0.49],
          [0.28, 0.02, 1],
        ],
        '#786a4d',
        2,
      );
      break;
    }
    case 'sentinel': {
      shadow(c, 0, 0, 12, 3.5);
      for (const x of [-5, 3]) {
        rect(c, x - 1, -8, 5, 8, '#4b514b');
        rect(c, x - 3, -2, 8, 3, '#5b5f51');
        rect(c, x, -8, 2, 5, '#9c8559');
      }
      poly(
        c,
        [
          [-9, -26],
          [-4, -29],
          [5, -28],
          [10, -22],
          [7, -12],
          [3, -8],
          [-6, -9],
          [-9, -16],
        ],
        '#627068',
        '#3d4843',
      );
      for (const side of [-1, 1]) {
        poly(
          c,
          [
            [side * 4, -27],
            [side * 10, -28],
            [side * 14, -23],
            [side * 12, -19],
            [side * 8, -19],
          ],
          '#838573',
          '#444e45',
        );
        line(
          c,
          [
            [side * 13, -20],
            [side * 14, -12],
            [side * 12, -9],
          ],
          '#59655c',
          4,
        );
        line(
          c,
          [
            [side * 9, -25],
            [side * 12, -23],
          ],
          '#ae955f',
          2,
        );
      }
      poly(
        c,
        [
          [-5, -33],
          [-2, -36],
          [4, -34],
          [6, -31],
          [3, -27],
          [-3, -28],
        ],
        '#858b79',
        '#4b554c',
      );
      line(
        c,
        [
          [-2, -31],
          [3, -31],
        ],
        '#a1ccad',
        2,
      );
      poly(
        c,
        [
          [-6, -23],
          [0, -26],
          [7, -22],
          [4, -16],
          [0, -13],
          [-5, -17],
        ],
        '#9d885b',
        '#544e3c',
      );
      poly(
        c,
        [
          [-3, -21],
          [1, -23],
          [4, -20],
          [1, -15],
          [-2, -16],
        ],
        '#6a9e8e',
        '#465c53',
      );
      line(
        c,
        [
          [-1, -20],
          [1, -21],
          [1, -18],
        ],
        '#bde0c2',
        1.5,
      );
      break;
    }
    case 'chest':
      box(c, -0.36, -0.22, 0.02, 0.72, 0.45, 0.44, '#aa824d', '#544c35');
      for (const x of [-0.22, 0.21]) box(c, x, -0.22, 0.03, 0.055, 0.46, 0.47, '#c2aa67');
      break;
    case 'forge':
      box(c, -0.45, -0.31, 0, 0.9, 0.7, 0.51, '#898b77', '#5d6251');
      oval(c, 0, -9, 6, 3, '#75452b');
      for (let i = 0; i < 8; i++) {
        const x = (r() - 0.5) * 8,
          y = -9 + r() * 2;
        poly(
          c,
          [
            [x - 2, y],
            [x, y - 4 - r() * 4],
            [x + 2, y],
          ],
          i % 2 ? '#e2a14f' : '#f0c777',
        );
      }
      break;
    case 'moongate': {
      shadow(c, 0, 0, 10, 3);
      oval(c, 0, -15, 10.5, 16, '#5b7b8c', '#596c83');
      oval(c, 0, -15, 8.2, 14, '#76a7ba', '#9ccfd3');
      const g = c.createRadialGradient(0, -15, 1, 0, -15, 13);
      g.addColorStop(0, '#405c82');
      g.addColorStop(0.65, '#587e9f');
      g.addColorStop(1, '#9ac9cc');
      oval(c, 0, -15, 6.7, 12.9, g);
      for (let i = 0; i < 16; i++) {
        const a = i * 1.73,
          x = Math.cos(a) * 7,
          y = -15 + Math.sin(a) * 13;
        rect(c, x, y, i % 3 ? 1 : 2, 1, '#ccedf0');
      }
      break;
    }
    case 'shrine':
      box(c, -0.44, -0.44, 0, 0.88, 0.88, 0.22, '#a1a192');
      box(c, -0.22, -0.22, 0.22, 0.44, 0.44, 0.93, '#acac92', '#737668');
      poly(
        c,
        [
          [0, -18],
          [-5, -25],
          [0, -33],
          [4, -25],
        ],
        '#7eac9a',
        '#607c70',
      );
      break;
    case 'loom':
      for (const x of [-0.4, 0.4]) box(c, x, 0.02, 0, 0.1, 0.13, 1.0, '#a28153');
      for (const z of [0.2, 0.92])
        edge(
          c,
          [
            [-0.35, 0.06, z],
            [0.45, 0.06, z],
          ],
          '#a38352',
          2,
        );
      for (let i = 0; i < 10; i++) {
        const x = -0.29 + i * 0.068;
        edge(
          c,
          [
            [x, 0.07, 0.22],
            [x, 0.07, 0.89],
          ],
          i % 3 ? '#c0a77d' : '#ac816b',
        );
      }
      break;
    case 'fish': {
      barrel(c, -5, -2, 0.62);
      line(
        c,
        [
          [0, -2],
          [7, -12],
          [12, -14],
        ],
        '#b3a37b',
      );
      line(
        c,
        [
          [12, -14],
          [13, 0],
        ],
        '#b4b1a2',
        0.7,
      );
      break;
    }
    case 'corpse':
      poly(
        c,
        [
          [-9, 0],
          [-5, -3],
          [2, -4],
          [8, -1],
          [6, 2],
          [1, 1],
          [-4, 3],
        ],
        '#736650',
        '#554e3d',
      );
      break;
  }
}
const cityBrushes = { rect, poly, line, oval, box, face, edge, shadow, barrel };
const marketProps = new Set(Object.values(townPlans).flatMap((plan) => plan.decor.map((row) => row[0])));
export function artFor(kind, variant = 0, opts = {}) {
  const key =
    kind === 'building'
      ? `${kind}.${opts.kind}.${opts.roof}.${opts.w}.${opts.d}`
      : `${kind}.${variant}.${opts.color || ''}.${Number(!!opts.ghost)}.${opts.step || 0}.${opts.weapon || ''}.${opts.shield || ''}.${opts.armor || ''}`;
  if (sprites.has(key)) return sprites.get(key);
  const cn = document.createElement('canvas');
  cn.width = kind === 'building' || kind === 'house' ? 194 : 84;
  cn.height = kind === 'building' || kind === 'house' ? 154 : 96;
  const ax = Math.floor(cn.width / 2),
    ay = cn.height - (kind === 'building' ? 18 : 20),
    c = cn.getContext('2d'),
    r = random(variant * 53 + 65);
  c.translate(ax, ay);
  c.lineJoin = 'round';
  if (kind === 'building' && civicArt.has(opts.kind)) {
    if (!paintTownLandmark(c, opts.kind, variant, cityBrushes))
      paintMarketLandmark(c, opts.kind, variant, cityBrushes);
  } else if (kind === 'building') building(c, opts, r);
  else if (kind === 'house') building(c, { w: 2, d: 2, kind: 'cottage', roof: 'russet' }, r);
  else if (['player', 'peer', 'vendor', 'healer', 'banker', 'trainer', 'skeleton'].includes(kind))
    human(c, kind, r, opts.color, opts.ghost, opts.step || 0);
  else if (['sheep', 'rat', 'wolf', 'iceWolf', 'boar'].includes(kind)) animal(c, kind, r);
  else if (!marketProps.has(kind) || !paintMarketLandmark(c, kind, variant, cityBrushes))
    propSprite(c, kind, variant, r);
  if (kind === 'player' && !opts.ghost) {
    if (opts.weapon === 'staff') {
      line(
        c,
        [
          [7, 1],
          [9, -23],
          [12, -26],
        ],
        '#6e5235',
        2,
      );
      line(
        c,
        [
          [8, -13],
          [10, -24],
        ],
        '#b99559',
      );
      oval(c, 12, -26, 2, 2, '#80a89b');
    }
    if (opts.weapon === 'bow') {
      line(
        c,
        [
          [6, -22],
          [9, -20],
          [10, -14],
          [9, -9],
          [5, -5],
        ],
        '#a58655',
        1.6,
      );
      line(
        c,
        [
          [6, -22],
          [5, -5],
        ],
        '#b9b09a',
        0.65,
      );
    }
    if (opts.weapon === 'sword' || opts.weapon === 'dagger') {
      line(
        c,
        [
          [5, -11],
          [8, -17],
        ],
        '#766441',
        1.6,
      );
      line(
        c,
        [
          [6, -17],
          [10, -15],
        ],
        '#b09d70',
        1.6,
      );
      line(
        c,
        [
          [8, -17],
          [opts.weapon === 'sword' ? 13 : 10, opts.weapon === 'sword' ? -27 : -22],
        ],
        '#d2d5c8',
        1.6,
      );
    }
    if (opts.shield) {
      oval(c, -5, -13, 4.0, 4.8, '#565d50');
      oval(c, -5, -13, 3.1, 3.9, '#a48856');
      oval(c, -5, -13, 1.25, 1.7, '#d0bd89');
    }
    if (opts.armor === 'mail')
      for (let yy = -17; yy < -11; yy += 2)
        for (let xx = -2; xx < 3; xx += 2) rect(c, xx, yy, 1, 1, '#b7b7a4');
  }
  const spr = { image: cn, ax, ay };
  sprites.set(key, spr);
  if (sprites.size > 320) sprites.delete(sprites.keys().next().value);
  return spr;
}
const palettes = {
  barrowstone: ['#777d60', '#858468', '#787c60', '#818567'],
  slagstone: ['#74635f', '#7a6560', '#786962', '#735d59'],
  glassstone: ['#a19678', '#a49e80', '#9c9379', '#a39a83'],
  froststone: ['#91a19e', '#a6b2a9', '#97a6a4', '#a7afa9'],
  abbeytile: ['#687b71', '#708079', '#778577', '#657970'],
  heath: ['#818574', '#7b836e', '#8d8a77', '#92927b'],
  moor: ['#8e8265', '#8e896d', '#9a9078', '#8f856d'],
  snow: ['#c2d0c8', '#b3c3bd', '#d4d8cb', '#c8cfc4'],
  marsh: ['#586d50', '#627455', '#6b7758', '#657751'],
  basalt: ['#665957', '#75615c', '#675c58', '#76645d'],
  dune: ['#c39d68', '#d4b37c', '#cbac76', '#c3a36d'],
  autumn: ['#a39353', '#a08a50', '#998550', '#a38a58'],
  palmgrass: ['#748750', '#809154', '#82965a', '#718749'],
  bridge: ['#9c8460', '#927b5b', '#998666', '#ab946e'],
  quaystone: ['#9ba49b', '#a4afa4', '#94a39f', '#a4aba1'],
  sunstone: ['#c3a773', '#d1b683', '#c9ad78', '#c1a16c'],
  saltyard: ['#b3b29c', '#c2c3aa', '#acae98', '#c6c6af'],
  cobble: ['#928d72', '#9c9479', '#938c73', '#968c73'],
  grass: ['#788653', '#74814e', '#788352', '#7f8958'],
  moss: ['#64794a', '#63764b', '#6c7b4e', '#6e7e51'],
  sand: ['#ada27a', '#b1a67e', '#ac9f76', '#b0a17a'],
  dock: ['#947c56', '#8b7452', '#9b855f', '#94815b'],
  water: ['#477773', '#437572', '#447776', '#477a77'],
  shale: ['#858675', '#7c8170', '#888978', '#8a8977'],
  crypt: ['#747a69', '#737768', '#797c69', '#787c6b'],
  dirt: ['#a1966d', '#a1936b', '#a49970', '#9e946f'],
};
export function terrainSprite(type, variant) {
  const key = type + '.' + variant;
  if (tiles.has(key)) return tiles.get(key);
  const cn = document.createElement('canvas');
  cn.width = HW * 2 + 2;
  cn.height = Math.ceil(HH * 2) + 2;
  const c = cn.getContext('2d');
  c.translate(HW + 1, HH + 1);
  const rand = random(variant * 711 + type.length * 31);
  const base = palettes[type][variant % 4];
  const pts = [
    [-HW - 0.6, 0],
    [0, -HH - 0.6],
    [HW + 0.6, 0],
    [0, HH + 0.6],
  ];
  poly(c, pts, base);
  c.clip();
  if (
    [
      'cobble',
      'sunstone',
      'saltyard',
      'quaystone',
      'crypt',
      'barrowstone',
      'slagstone',
      'glassstone',
      'froststone',
      'abbeytile',
    ].includes(type)
  ) {
    for (let j = -4; j <= 3; j++)
      for (let i = -4; i <= 4; i++) {
        const x = i * 6 + (j % 2) * 3 + rand(),
          y = j * 3.5 + rand() * 0.55,
          w = 4.0 + rand() * 1.2,
          h = 2 + rand() * 0.5;
        const stone = blend(base, rand() < 0.35 ? '#555c4e' : '#d0c2a2', 0.08 + rand() * 0.27);
        poly(
          c,
          [
            [x + 0.7, y],
            [x + w - 0.5, y],
            [x + w, y + 0.6],
            [x + w - 0.5, y + h],
            [x + 0.3, y + h],
            [x, y + 0.6],
          ],
          stone,
        );
        rect(c, x + 1, y, w - 1, 0.65, blend(stone, '#ded1af', 0.18));
      }
  } else if (type === 'dock' || type === 'bridge') {
    for (let j = -3; j <= 3; j++) {
      let a = j * 0.23;
      edge(
        c,
        [
          [a, -1.1, 0],
          [a, 1.1, 0],
        ],
        '#625b44',
        1,
      );
      edge(
        c,
        [
          [a + 0.05, -1.1, 0],
          [a + 0.05, 1.1, 0],
        ],
        '#afa077',
        0.85,
      );
    }
    for (let i = 0; i < 11; i++) rect(c, rand() * 36 - 18, rand() * 18 - 9, 1, 1, '#695e45');
  } else if (type === 'water') {
    for (let i = 0; i < 10; i++) {
      const x = rand() * 38 - 20,
        y = rand() * 18 - 8;
      line(
        c,
        [
          [x, y],
          [x + 2, y - 1],
          [x + 4 + rand() * 5, y - 0.6],
        ],
        rand() > 0.6 ? '#73928a' : '#547e76',
        0.85,
      );
    }
  } else {
    for (let i = 0; i < 96; i++) {
      const x = rand() * 36 - 18,
        y = rand() * 20 - 10,
        n = rand();
      rect(c, x, y, 1 + rand() * 2, 1, blend(base, n > 0.6 ? '#ddcc91' : '#3e5738', rand() * 0.38));
    }
    if (type === 'grass' || type === 'moss')
      for (let i = 0; i < 3; i++) {
        const x = rand() * 32 - 16,
          y = rand() * 16 - 8;
        line(
          c,
          [
            [x - 1, y - 1],
            [x, y],
            [x + 1, y - 2],
          ],
          '#6a7848',
          0.8,
        );
      }
  }
  if (type === 'dune' || type === 'snow' || type === 'basalt' || type === 'marsh') {
    for (let i = 0; i < 2; i++) {
      const x = rand() * 26 - 13,
        y = rand() * 12 - 6;
      if (type === 'dune' || type === 'snow')
        line(
          c,
          [
            [x - 4, y],
            [x, y - 0.7],
            [x + 5, y + 0.3],
          ],
          type === 'dune' ? '#d4b884' : '#d2d8cb',
          0.75,
        );
      else if (type === 'basalt' && variant % 3 === 0)
        line(
          c,
          [
            [x - 3, y + 1],
            [x, y],
            [x + 1, y - 2],
            [x + 5, y - 2],
          ],
          '#8a6b5a',
          0.7,
        );
      else if (type === 'marsh') {
        oval(c, x, y, 3.8, 1.25, '#667d68');
        line(
          c,
          [
            [x - 1, y],
            [x + 1, y],
          ],
          '#8c9a78',
          0.7,
        );
      }
    }
  }
  tiles.set(key, cn);
  return cn;
}
