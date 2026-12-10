// Original isometric civic artwork. Screen-space details sit on timber or stone faces.
export function paintMarketLandmark(c, kind, v, { rect, poly, line, oval, box, edge, shadow, barrel }) {
  const beam = (a, b, color = '#725233', w = 3) => line(c, [a, b], color, w);
  const block = (x, y, z, w, d, h, color) => box(c, x, y, z, w, d, h, color, '#494638');
  const post = (x, y, h, color = '#876341') => block(x, y, 0, 0.13, 0.13, h, color);
  const p = (points, fill, stroke = '#494638') => poly(c, points, fill, stroke);
  const shadowAt = (rx, ry) => shadow(c, 0, 0, rx, ry);
  const bundle = (x, y, base = '#c6bb9e') => {
    oval(c, x, y + 1, 8, 3, '#766c55');
    oval(c, x, y - 1, 8, 4, base);
    for (let i = 0; i < 6; i++)
      oval(c, x - 5 + i * 2, y - 3 + (i % 2), 2.6, 2.5, i % 2 ? '#d7d0b7' : '#b6ae92');
    beam([x - 3, y - 5], [x - 4, y + 2], '#8b7c5d', 1.2);
    beam([x + 4, y - 5], [x + 3, y + 2], '#847c66', 1.2);
  };
  const spokeWheel = (x, y, rx, ry) => {
    oval(c, x + 3, y, rx, ry, '#433d2c');
    oval(c, x, y, rx, ry, '#98724b');
    oval(c, x, y, rx - 2, ry - 3, '#433e30');
    for (let k = 0; k < 12; k++) {
      const a = (k * Math.PI) / 6,
        ex = x + Math.cos(a) * rx,
        ey = y + Math.sin(a) * ry;
      beam([x, y], [ex, ey], '#ae885d', 1.3);
      beam([ex - 1, ey], [ex + 2, ey + 1], '#c49e68', 1.5);
    }
    oval(c, x, y, 3, 3, '#d2b47b');
  };
  switch (kind) {
    case 'alder-sawmill': {
      shadowAt(35, 10);
      block(-1.35, -1.25, 0, 2.6, 1.9, 0.35, '#a58b64');
      for (const [x, y] of [
        [-1.2, -1.2],
        [0.95, -1.2],
        [-1.2, 0.45],
        [0.95, 0.45],
      ])
        post(x, y, 1.85);
      block(-1.27, -1.28, 1.7, 2.42, 1.85, 0.16, '#a37a4e');
      p(
        [
          [-36, -29],
          [-16, -53],
          [23, -33],
          [5, -10],
        ],
        '#738076',
      );
      p(
        [
          [-16, -53],
          [7, -56],
          [43, -36],
          [23, -33],
        ],
        '#a0a28e',
      );
      for (let k = 0; k < 9; k++)
        beam([-32 + k * 4.4, -27 + k * 2.2], [-15 + k * 4.4, -49 + k * 2.2], '#99a391', 1);
      beam([-36, -29], [5, -9], '#77583b', 2);
      beam([5, -10], [24, -33], '#b48b5e', 2);
      spokeWheel(-23, -8, 10, 16);
      beam([4, -4], [31, -16], '#9e7e56', 4);
      for (let k = 0; k < 4; k++) beam([9 + k * 4, -5 - k * 2], [9 + k * 4, -1 - k * 2], '#d0ae78', 1);
      p(
        [
          [4, -20],
          [9, -23],
          [21, -11],
          [16, -8],
        ],
        '#a8b2a6',
      );
      for (let k = 0; k < 5; k++) beam([7 + k * 2, -19 + k * 2], [6 + k * 2, -16 + k * 2], '#d8d2b7', 1);
      break;
    }
    case 'wool-hall': {
      shadowAt(40, 9);
      block(-1.2, -0.85, 0, 2.35, 1.55, 0.25, '#aa9677');
      for (const [x, y] of [
        [-1.07, -0.75],
        [0.95, -0.75],
        [-1.07, 0.57],
        [0.95, 0.57],
      ])
        post(x, y, 1.65);
      p(
        [
          [-34, -24],
          [-22, -47],
          [16, -28],
          [4, -5],
        ],
        '#8c6659',
      );
      p(
        [
          [-22, -47],
          [0, -52],
          [36, -34],
          [16, -28],
        ],
        '#b49377',
      );
      for (let i = 0; i < 7; i++) {
        const x = -33 + i * 5.25,
          y = -23 + i * 2.55;
        p(
          [
            [x, y],
            [x + 5.5, y + 2.7],
            [x + 5.5, y + 8],
            [x + 3, y + 8],
            [x, y + 5],
          ],
          i % 2 ? '#ede0bb' : '#865957',
        );
      }
      for (let i = 0; i < 4; i++) {
        const x = -13 + i * 6;
        rect(c, x, -17 + i * 2, 4, 12, i % 2 ? '#ad7b66' : '#657e87');
      }
      beam([-16, -20], [14, -5], '#a48252', 2);
      bundle(-19, 1);
      bundle(-5, 5);
      bundle(-13, -1);
      break;
    }
    case 'cider-press': {
      shadowAt(35, 10);
      block(-1.2, -1.15, 0, 2.15, 1.9, 0.32, '#918a72');
      block(-0.75, -0.8, 0.32, 1.48, 1.28, 0.45, '#a0784c');
      for (const [x, y] of [
        [-0.85, -0.75],
        [0.8, -0.75],
        [-0.85, 0.55],
        [0.8, 0.55],
      ])
        post(x, y, 2.35);
      block(-0.94, -0.87, 2.13, 2.05, 0.3, 0.3, '#ab8054');
      block(-0.94, 0.48, 2.13, 2.05, 0.24, 0.3, '#9c704b');
      block(-0.16, -0.79, 2.34, 0.32, 1.58, 0.21, '#a88050');
      rect(c, -1, -48, 4, 39, '#654c31');
      for (let j = 0; j < 12; j++) beam([-2, -47 + j * 2.5], [4, -49 + j * 2.5], '#c5a26b', 1.1);
      beam([-16, -47], [17, -58], '#cfa36c', 2.4);
      oval(c, 0, -8, 14, 6, '#a57f49');
      for (let j = 0; j < 17; j++) {
        const a = j * 2.4;
        oval(
          c,
          Math.cos(a) * 11,
          -10 + Math.sin(a) * 3,
          (j % 3) + 1,
          2,
          ['#bc5b40', '#d9944c', '#c6773a'][j % 3],
        );
      }
      barrel(c, 24, 0, 0.67);
      barrel(c, 26, -8, 0.55);
      break;
    }
    case 'salt-windmill': {
      shadowAt(33, 9);
      p(
        [
          [-17, 0],
          [-13, -36],
          [2, -45],
          [18, -35],
          [22, 1],
          [2, 10],
        ],
        '#b7ae8b',
      );
      p(
        [
          [2, 10],
          [2, -39],
          [16, -35],
          [22, 1],
        ],
        '#857e67',
      );
      p(
        [
          [-18, -36],
          [0, -61],
          [20, -36],
          [1, -27],
        ],
        '#636d68',
      );
      p(
        [
          [-1, -59],
          [20, -36],
          [2, -28],
        ],
        '#485856',
      );
      for (let i = 0; i < 14; i++) {
        let y = -28 + i * 2;
        beam([-13 + (i % 3), y], [-7 + (i % 3), y + 2], '#cfc3a2', 1);
      }
      p(
        [
          [-11, 2],
          [-11, -10],
          [-6, -13],
          [-3, -11],
          [-3, 6],
        ],
        '#554d3e',
      );
      const hub = [-5, -37];
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2 - 0.52,
          dx = Math.cos(a),
          dy = Math.sin(a);
        const at = (d, w) => [hub[0] + dx * d - dy * w, hub[1] + dy * d + dx * w];
        p([at(8, 0), at(30, 0), at(29, 6), at(10, 5)], '#d9caa3');
        beam(at(-2, 0), at(32, 0), '#69523b', 2);
        for (let h = 10; h < 30; h += 4) beam(at(h, 0), at(h, 5), '#ad956d', 0.8);
      }
      oval(c, ...hub, 2.8, 2.8, '#b58c54');
      break;
    }
    case 'star-observatory': {
      shadowAt(32, 9);
      block(-0.95, -1.06, 0, 2.0, 2.05, 0.31, '#b7a88c');
      p(
        [
          [-24, -2],
          [-24, -25],
          [0, -38],
          [25, -26],
          [25, -2],
          [0, 10],
        ],
        '#a49579',
      );
      p(
        [
          [0, -38],
          [25, -26],
          [25, -2],
          [0, 10],
        ],
        '#79745e',
      );
      for (let i = 0; i < 5; i++) {
        const x = -20 + i * 9,
          y = -16 + Math.abs(i - 2) * 2;
        rect(c, x, y, 3, 8, '#364846');
      }
      oval(c, 0, -26, 26, 10, '#6f795b');
      p(
        [
          [-25, -26],
          [-21, -39],
          [-13, -47],
          [-2, -52],
          [11, -51],
          [21, -42],
          [26, -27],
          [12, -23],
          [-8, -20],
        ],
        '#4f8b86',
      );
      p(
        [
          [-2, -52],
          [10, -49],
          [21, -42],
          [26, -27],
          [13, -24],
          [11, -38],
        ],
        '#326a66',
      );
      for (const xx of [-16, -6, 7, 18]) beam([0, -52], [xx, -24 + Math.abs(xx) * 0.05], '#acc6a5', 1);
      beam([-26, -26], [-8, -20], '#ceb273', 2);
      beam([-8, -20], [26, -27], '#a48855', 2);
      const sx = 1,
        sy = -57;
      for (const radius of [8, 10]) {
        c.save();
        c.translate(sx, sy);
        c.rotate(radius === 8 ? -0.65 : 0.55);
        c.beginPath();
        c.ellipse(0, 0, radius, 3.7, 0, 0, Math.PI * 2);
        c.strokeStyle = '#dbbd78';
        c.lineWidth = 1.2;
        c.stroke();
        c.restore();
      }
      beam([sx, sy - 7], [sx, sy + 8], '#b9924e', 1.1);
      oval(c, sx, sy, 2, 2, '#e0c289');
      break;
    }
    case 'timber-stack': {
      shadowAt(15, 4);
      for (let i = 0; i < 5; i++) {
        const x = -11 + (i % 3) * 4,
          y = -2 + Math.floor(i / 3) * -4;
        beam([x, y], [x + 19, y - 7], '#72563a', 4);
        oval(c, x, y, 2.4, 2.3, '#bb9461');
      }
      break;
    }
    case 'sawhorse':
    case 'lance-rack': {
      shadowAt(12, 4);
      beam([-9, -9], [11, -3], '#785837', 2.6);
      for (const x of [-8, 7]) {
        beam([x, -8], [x - 3, 1], '#99744d', 2);
        beam([x, -8], [x + 2, 2], '#6e543b', 2);
      }
      if (kind === 'lance-rack')
        for (let i = 0; i < 4; i++) {
          const x = -9 + i * 4;
          beam([x, 0], [x + 5, -22], '#b89d68', 1.2);
          p(
            [
              [x + 4, -21],
              [x + 7, -26],
              [x + 7, -20],
            ],
            '#a9b6ae',
          );
        }
      break;
    }
    case 'wool-bales':
      shadowAt(10, 4);
      bundle(-5, 0);
      bundle(4, 2);
      bundle(0, -3);
      break;
    case 'sheep-pen':
    case 'stakes': {
      shadowAt(18, 5);
      for (let i = 0; i < 7; i++) {
        const x = -15 + i * 4.7,
          y = -6 + i * 2.1,
          h = kind === 'stakes' ? 24 - (i % 3) * 2 : 10;
        p(
          [
            [x - 1.5, y],
            [x - 1.5, y - h],
            [x, y - h - 3],
            [x + 2, y - h],
            [x + 2, y + 1],
          ],
          i % 2 ? '#9a8869' : '#8e7552',
        );
      }
      beam([-15, -11], [15, 2], '#b6a27a', 2);
      beam([-15, -6], [15, 7], '#786547', 2);
      break;
    }
    case 'slag-crucible': {
      shadowAt(12, 5);
      p(
        [
          [-11, -8],
          [-8, 0],
          [1, 4],
          [9, 0],
          [12, -8],
        ],
        '#77756a',
      );
      oval(c, 0, -8, 12, 5, '#3e433c');
      oval(c, 0, -8, 9, 3, '#e7813f');
      beam([-6, -8], [4, -7], '#f3bc5e', 1.2);
      break;
    }
    case 'fish-rack': {
      shadowAt(13, 4);
      for (let x of [-11, 11]) beam([x, 0], [x, -18], '#805f3e', 2.6);
      beam([-13, -18], [13, -13], '#a18556', 2.4);
      for (let i = 0; i < 6; i++) {
        const x = -8 + i * 3.3,
          y = -16 + i * 0.6;
        beam([x, y], [x, y + 2], '#544b3d', 0.8);
        oval(c, x, y + 5, 1.5, 3, '#b6b7a4');
        p(
          [
            [x, y + 7],
            [x - 2, y + 9],
            [x + 2, y + 9],
          ],
          '#8b9287',
        );
      }
      break;
    }
    case 'caravan-rugs': {
      shadowAt(11, 4);
      for (let i = 0; i < 3; i++) {
        p(
          [
            [-13 + i * 6, -4 + i * 2],
            [-5 + i * 6, -9 + i * 2],
            [6 + i * 6, -4 + i * 2],
            [-1 + i * 6, 1 + i * 2],
          ],
          ['#a35f54', '#587f7a', '#c19357'][i],
        );
        beam([-9 + i * 6, -4 + i * 2], [-4 + i * 6, -7 + i * 2], '#d4bc87', 1);
      }
      break;
    }
    case 'urns':
    case 'apple-baskets': {
      shadowAt(12, 4);
      for (let i = 0; i < 3; i++) {
        const x = [-6, 6, 0][i],
          y = [-3, -2, 2][i];
        oval(c, x, y - 2, 5, 6, kind === 'urns' ? '#aa7656' : '#a6875b');
        oval(c, x, y - 6, 4.5, 1.8, '#68553d');
        if (kind === 'apple-baskets')
          for (let j = 0; j < 6; j++)
            oval(c, x - 2 + (j % 3) * 2, y - 7 + Math.floor(j / 3), 1.4, 1.2, j % 2 ? '#b65c3b' : '#d18d47');
      }
      break;
    }
    case 'salt-pan': {
      shadowAt(16, 5);
      block(-0.6, -0.4, 0, 1.35, 0.88, 0.13, '#957d5c');
      p(
        [
          [-13, -2],
          [-3, -7],
          [16, 0],
          [3, 6],
        ],
        '#d2d2b5',
      );
      for (let i = 0; i < 5; i++) beam([-7 + i * 3, -2 + i], [-3 + i * 3, -4 + i], '#edf0d5', 1);
      break;
    }
    case 'chart-table': {
      shadowAt(11, 5);
      block(-0.41, -0.37, 0, 0.83, 0.74, 0.5, '#9a7951');
      p(
        [
          [-9, -9],
          [-1, -14],
          [8, -9],
          [0, -5],
        ],
        '#d2c49d',
      );
      beam([-5, -9], [2, -11], '#6a827a', 1);
      oval(c, 5, -12, 3, 2, '#b89457');
      break;
    }
    default:
      return false;
  }
  return true;
}
