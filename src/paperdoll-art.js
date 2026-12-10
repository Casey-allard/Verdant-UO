// Original layered paperdoll and miniature inventory objects, drawn in logical pixels.
const ink = '#38352c',
  linen = '#d9cfac',
  skin = '#bf8d66',
  glow = '#dfb389';
function shape(c, points, color, border = ink, width = 1) {
  c.beginPath();
  c.moveTo(...points[0]);
  for (const point of points.slice(1)) c.lineTo(...point);
  c.closePath();
  c.fillStyle = color;
  c.fill();
  if (border) {
    c.strokeStyle = border;
    c.lineWidth = width;
    c.stroke();
  }
}
function stroke(c, points, color, width = 1) {
  c.beginPath();
  c.moveTo(...points[0]);
  for (const pt of points.slice(1)) c.lineTo(...pt);
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}
function oval(c, x, y, rx, ry, color, edge) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
  if (edge) {
    c.strokeStyle = edge;
    c.lineWidth = 1;
    c.stroke();
  }
}
function dots(c, points, color) {
  c.fillStyle = color;
  for (const [x, y, w = 1, h = 1] of points) c.fillRect(x, y, w, h);
}
function seeded(value) {
  let n = value;
  return () => {
    n = Math.imul(1664525, n) + 1013904223;
    return (n >>> 0) / 4294967296;
  };
}
function sword(c, x, y, length, angle) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  shape(
    c,
    [
      [-1, 8],
      [-1, -2],
      [1, -2],
      [2, 8],
    ],
    '#886641',
  );
  oval(c, 0.3, 8.5, 2, 1.7, '#c0a36e', ink);
  shape(
    c,
    [
      [-1.8, -3],
      [-1.3, -length],
      [0.4, -length - 4],
      [2, -length + 1],
      [2, -3],
    ],
    '#b9c4bc',
  );
  stroke(
    c,
    [
      [0, -length],
      [0, -3],
    ],
    '#e8e5cf',
    0.8,
  );
  shape(
    c,
    [
      [-5, -1],
      [-5, -3],
      [-1, -4],
      [3, -4],
      [6, -2],
      [6, 0],
      [1, -2],
    ],
    '#b9a071',
  );
  c.restore();
}
function shield(c, x, y, r) {
  c.save();
  c.translate(x, y);
  oval(c, 0, 0, r, r * 1.1, '#52554a', ink);
  oval(c, 0, 0, r * 0.88, r * 0.98, '#99774b', '#b6ab8d');
  for (const v of [-0.51, -0.19, 0.17, 0.54]) {
    const h = r * Math.sqrt(0.75 - v * v);
    stroke(
      c,
      [
        [v * r, -h],
        [v * r, h],
      ],
      '#746648',
      0.8,
    );
  }
  oval(c, 0, 0, r * 0.36, r * 0.42, '#8b9486', '#514f43');
  oval(c, -r * 0.1, -r * 0.15, r * 0.16, r * 0.15, '#c4c5aa');
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    oval(c, Math.cos(a) * r * 0.79, Math.sin(a) * r * 0.9, 0.7, 0.7, '#e2cf9a');
  }
  c.restore();
}
function bow(c, x, y, s) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  stroke(
    c,
    [
      [-4, -29],
      [2, -25],
      [6, -16],
      [7, -6],
      [8, 3],
      [6, 13],
      [0, 25],
      [-3, 29],
    ],
    ink,
    3.2,
  );
  stroke(
    c,
    [
      [-4, -29],
      [2, -25],
      [6, -16],
      [7, -6],
      [8, 3],
      [6, 13],
      [0, 25],
      [-3, 29],
    ],
    '#b58d55',
    1.7,
  );
  stroke(
    c,
    [
      [-4, -29],
      [-3, 29],
    ],
    '#c5ba99',
    0.9,
  );
  stroke(
    c,
    [
      [7, -5],
      [8, 4],
    ],
    '#74573a',
    2.6,
  );
  c.restore();
}
function staff(c, x, y, s) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  stroke(
    c,
    [
      [-2, 38],
      [1, 7],
      [3, -23],
      [4, -40],
      [8, -45],
      [8, -50],
      [5, -53],
    ],
    ink,
    3.6,
  );
  stroke(
    c,
    [
      [-2, 38],
      [1, 7],
      [3, -23],
      [4, -40],
      [8, -45],
      [8, -50],
      [5, -53],
    ],
    '#af8b59',
    1.8,
  );
  stroke(
    c,
    [
      [4, -42],
      [2, -47],
      [4, -50],
    ],
    '#a58352',
    1.5,
  );
  shape(
    c,
    [
      [4, -49],
      [6, -52],
      [8, -49],
      [6, -46],
    ],
    '#81b09c',
    '#567966',
    0.8,
  );
  c.restore();
}
function backdrop(c) {
  const bg = c.createLinearGradient(0, 0, 0, 186);
  bg.addColorStop(0, '#293429');
  bg.addColorStop(0.65, '#4a5541');
  bg.addColorStop(1, '#2b362b');
  c.fillStyle = bg;
  c.fillRect(0, 0, 138, 186);
  const r = seeded(39);
  for (let i = 0; i < 1000; i++) {
    c.fillStyle = r() > 0.5 ? 'rgba(188,185,137,.075)' : 'rgba(17,26,20,.08)';
    c.fillRect(r() * 138, r() * 186, 1, 1);
  }
  c.save();
  c.globalAlpha = 0.42;
  for (const radius of [57, 60]) {
    c.strokeStyle = '#a8a17b';
    c.lineWidth = 0.8;
    c.beginPath();
    c.arc(69, 78, radius, Math.PI, Math.PI * 2);
    c.lineTo(69 + radius, 155);
    c.moveTo(69 - radius, 78);
    c.lineTo(69 - radius, 155);
    c.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const a = Math.PI + (i * Math.PI) / 11;
    stroke(
      c,
      [
        [69 + Math.cos(a) * 57, 78 + Math.sin(a) * 57],
        [69 + Math.cos(a) * 60, 78 + Math.sin(a) * 60],
      ],
      '#aa9b71',
      0.8,
    );
  }
  c.restore();
  shape(
    c,
    [
      [20, 163],
      [40, 153],
      [98, 153],
      [119, 163],
      [113, 170],
      [84, 177],
      [48, 177],
      [25, 169],
    ],
    '#777a67',
    '#505746',
  );
  shape(
    c,
    [
      [20, 162],
      [44, 152],
      [96, 152],
      [119, 162],
      [92, 171],
      [46, 171],
    ],
    '#a6a48a',
    '#676b59',
  );
  stroke(
    c,
    [
      [23, 163],
      [48, 170],
      [90, 170],
      [115, 162],
    ],
    '#c0b799',
  );
  oval(c, 68, 163, 23, 5, '#777b67');
}
export function paintDoll(canvas, actor) {
  canvas.width = 138;
  canvas.height = 186;
  const c = canvas.getContext('2d');
  c.lineJoin = 'round';
  c.lineCap = 'round';
  backdrop(c);
  const armor = actor.equipment?.armor,
    weapon = actor.equipment?.weapon,
    robe = armor === 'robe',
    mail = armor === 'mail',
    leather = armor === 'leather';
  const dye = /^#[a-f\d]{6}$/i.test(actor.appearance?.color || '')
    ? actor.appearance.color
    : actor.template === 'mage'
      ? '#64677d'
      : actor.template === 'ranger'
        ? '#65704b'
        : '#6b7775';
  c.save();
  if (actor.dead) c.globalAlpha = 0.6;
  // Cloak silhouette and trousers. All equipment layers share these body landmarks.
  shape(
    c,
    [
      [48, 52],
      [61, 46],
      [75, 46],
      [86, 55],
      [88, 96],
      [94, 133],
      [85, 142],
      [75, 136],
      [70, 140],
      [61, 134],
      [49, 143],
      [40, 138],
      [37, 139],
      [43, 107],
    ],
    '#465341',
  );
  for (const [x, y] of [
    [46, 135],
    [51, 132],
    [81, 134],
    [87, 134],
  ])
    stroke(
      c,
      [
        [65, 53],
        [x, y],
      ],
      '#64715a',
      0.9,
    );
  shape(
    c,
    [
      [52, 92],
      [66, 93],
      [68, 106],
      [63, 130],
      [58, 149],
      [50, 148],
      [51, 126],
      [48, 116],
    ],
    '#6f6e59',
  );
  shape(
    c,
    [
      [65, 92],
      [79, 92],
      [83, 111],
      [86, 129],
      [84, 149],
      [76, 149],
      [72, 130],
      [66, 116],
      [61, 108],
    ],
    '#5c6151',
  );
  stroke(
    c,
    [
      [53, 107],
      [55, 117],
      [53, 132],
    ],
    '#919079',
    1.6,
  );
  stroke(
    c,
    [
      [73, 112],
      [78, 123],
      [79, 134],
    ],
    '#7a7d65',
    1.5,
  );
  for (const [x, shift] of [
    [50, -2],
    [76, 2],
  ]) {
    shape(
      c,
      [
        [x, 136],
        [x + 10, 136],
        [x + 8, 143],
        [x + 8, 153],
        [x + 9 + shift, 156],
        [x + 12 + shift, 158],
        [x + 12 + shift, 161],
        [x - 2 + shift, 161],
        [x - 3 + shift, 160],
        [x, 152],
      ],
      '#66513e',
    );
    stroke(
      c,
      [
        [x, 138],
        [x + 7, 139],
        [x + 9, 137],
      ],
      '#9d7e59',
      1.6,
    );
    stroke(
      c,
      [
        [x + 2, 142],
        [x + 5, 143],
        [x + 1, 146],
        [x + 5, 147],
      ],
      '#ae9068',
      0.85,
    );
    stroke(
      c,
      [
        [x, 157],
        [x + 5 + shift, 158],
        [x + 9 + shift, 158],
      ],
      '#9b7d55',
      1.15,
    );
  }
  const coat = robe ? dye : mail ? '#939d94' : leather ? '#976a48' : '#c4b89a';
  shape(
    c,
    [
      [53, 49],
      [59, 48],
      [64, 46],
      [72, 46],
      [78, 49],
      [85, 51],
      [82, 69],
      [78, 87],
      [81, 97],
      [73, 104],
      [62, 100],
      [54, 102],
      [49, 98],
      [52, 85],
      [49, 67],
    ],
    coat,
  );
  shape(
    c,
    [
      [54, 50],
      [61, 47],
      [67, 50],
      [74, 47],
      [80, 50],
      [73, 57],
      [67, 62],
      [61, 58],
    ],
    dye,
  );
  if (robe) {
    shape(
      c,
      [
        [53, 83],
        [77, 83],
        [80, 104],
        [86, 131],
        [89, 146],
        [79, 150],
        [70, 147],
        [64, 150],
        [57, 148],
        [47, 151],
        [42, 146],
        [47, 121],
      ],
      coat,
    );
    for (const [top, end] of [
      [55, 48],
      [60, 59],
      [70, 72],
      [74, 83],
    ])
      stroke(
        c,
        [
          [top, 90],
          [(top + end) / 2, 119],
          [end, 146],
        ],
        '#525d54',
        1.6,
      );
    stroke(
      c,
      [
        [45, 145],
        [54, 146],
        [63, 145],
        [70, 146],
        [79, 147],
        [87, 144],
      ],
      '#bdad79',
      1.4,
    );
  } else if (leather) {
    shape(
      c,
      [
        [50, 58],
        [60, 54],
        [66, 60],
        [76, 53],
        [82, 59],
        [79, 75],
        [69, 82],
        [56, 77],
      ],
      '#a37953',
    );
    stroke(
      c,
      [
        [54, 64],
        [65, 68],
        [77, 60],
      ],
      '#c39665',
      1.5,
    );
    stroke(
      c,
      [
        [53, 71],
        [65, 76],
        [78, 69],
      ],
      '#795739',
      1.8,
    );
    for (let i = 0; i < 4; i++)
      dots(
        c,
        [
          [56 + i * 6, 66 + Math.sin(i) * 2],
          [57 + i * 5, 74 + Math.sin(i) * 2],
        ],
        '#c9ad77',
      );
  } else if (mail) {
    for (let y = 58; y < 100; y += 3) {
      for (let x = 52 + (y % 2) * 1.4; x < 79; x += 3.3) {
        if (y < 64 && x > 61 && x < 73) continue;
        stroke(
          c,
          [
            [x, y],
            [x + 1, y + 1],
            [x + 2, y],
          ],
          '#53645f',
          0.8,
        );
        dots(c, [[x, y - 1]], '#c7c9b5');
      }
    }
  } else {
    for (const x of [54, 60, 72, 78])
      stroke(
        c,
        [
          [x, 62],
          [x + 1, 73],
          [x - 1, 85],
        ],
        '#9d9884',
        1.2,
      );
  }
  // Sleeves contour the shoulders above the forearms, allowing gauntlets and the shield to overlap.
  for (const side of [-1, 1]) {
    c.save();
    if (side === 1) {
      c.translate(135, 0);
      c.scale(-1, 1);
    }
    shape(
      c,
      [
        [52, 51],
        [47, 52],
        [43, 56],
        [42, 66],
        [39, 76],
        [38, 83],
        [44, 85],
        [48, 76],
        [51, 70],
        [54, 59],
      ],
      robe ? dye : mail ? '#9ca79e' : '#ad9e7d',
    );
    if (armor) {
      shape(
        c,
        [
          [44, 55],
          [49, 51],
          [54, 52],
          [54, 58],
          [52, 63],
          [43, 65],
          [41, 63],
        ],
        mail ? '#99a398' : leather ? '#9c7352' : dye,
      );
      stroke(
        c,
        [
          [44, 61],
          [50, 60],
          [53, 57],
        ],
        mail ? '#c9caba' : '#b5a47a',
        1.2,
      );
    }
    shape(
      c,
      [
        [39, 79],
        [44, 80],
        [43, 88],
        [40, 94],
        [38, 99],
        [35, 100],
        [33, 98],
        [34, 92],
        [36, 88],
      ],
      skin,
    );
    stroke(
      c,
      [
        [39, 82],
        [37, 89],
        [36, 94],
      ],
      glow,
      1.25,
    );
    shape(
      c,
      [
        [37, 84],
        [44, 85],
        [42, 90],
        [36, 91],
      ],
      '#74563f',
    );
    stroke(
      c,
      [
        [37, 85],
        [42, 86],
      ],
      '#b29a71',
    );
    shape(
      c,
      [
        [34, 93],
        [38, 93],
        [41, 96],
        [39, 99],
        [37, 98],
        [36, 101],
        [34, 100],
        [33, 98],
      ],
      skin,
    );
    c.restore();
  }
  shape(
    c,
    [
      [52, 85],
      [63, 87],
      [77, 85],
      [78, 89],
      [63, 91],
      [51, 89],
    ],
    '#6d5138',
  );
  shape(
    c,
    [
      [65, 86],
      [70, 85],
      [70, 90],
      [65, 91],
    ],
    '#bfa16c',
  );
  dots(c, [[66, 87, 2, 2]], '#5c5945');
  if (weapon === 'bow') {
    stroke(
      c,
      [
        [54, 48],
        [39, 28],
      ],
      '#745c3e',
      4,
    );
    for (let i = 0; i < 3; i++) {
      stroke(
        c,
        [
          [48 + i * 2, 43],
          [39 + i * 2, 25 - i],
        ],
        '#9d8155',
      );
      stroke(
        c,
        [
          [40 + i * 2, 30 - i],
          [37 + i * 2, 27 - i],
        ],
        '#b9b9a3',
        1.8,
      );
    }
    shape(
      c,
      [
        [44, 35],
        [50, 31],
        [58, 48],
        [52, 52],
      ],
      '#8e6c48',
    );
  }
  shape(
    c,
    [
      [53, 50],
      [57, 48],
      [80, 81],
      [77, 85],
    ],
    '#896f4a',
  );
  stroke(
    c,
    [
      [54, 50],
      [77, 82],
    ],
    '#c2a471',
    0.95,
  );
  oval(c, 66, 66, 2.2, 2.3, '#c4a46b', '#79694d');
  shape(
    c,
    [
      [61, 38],
      [72, 38],
      [72, 47],
      [68, 51],
      [62, 47],
    ],
    skin,
  );
  stroke(
    c,
    [
      [62, 43],
      [67, 46],
      [71, 43],
    ],
    '#8b624b',
    1.3,
  );
  shape(
    c,
    [
      [59, 30],
      [59, 21],
      [65, 17],
      [73, 19],
      [77, 23],
      [77, 30],
      [79, 33],
      [76, 35],
      [75, 40],
      [69, 43],
      [63, 40],
      [61, 36],
      [58, 35],
    ],
    skin,
  );
  shape(
    c,
    [
      [58, 31],
      [55, 27],
      [56, 21],
      [60, 17],
      [62, 14],
      [68, 15],
      [71, 14],
      [75, 17],
      [78, 20],
      [77, 23],
      [72, 23],
      [69, 21],
      [66, 24],
      [62, 26],
      [61, 33],
    ],
    '#67503b',
  );
  stroke(
    c,
    [
      [58, 22],
      [64, 17],
      [69, 18],
    ],
    '#967454',
    1.9,
  );
  stroke(
    c,
    [
      [69, 18],
      [75, 19],
      [76, 21],
    ],
    '#8d6d4f',
    1.3,
  );
  shape(
    c,
    [
      [63, 33],
      [66, 35],
      [71, 36],
      [75, 33],
      [76, 36],
      [73, 40],
      [68, 42],
      [65, 39],
    ],
    '#846448',
    null,
  );
  stroke(
    c,
    [
      [62, 29],
      [66, 28],
    ],
    '#614a38',
    1.35,
  );
  stroke(
    c,
    [
      [71, 27],
      [75, 27],
    ],
    '#604b38',
    1.2,
  );
  dots(
    c,
    [
      [65, 30, 1.6, 1],
      [74, 29, 1.4, 1],
    ],
    '#403d31',
  );
  stroke(
    c,
    [
      [70, 29],
      [71, 33],
      [73, 33],
    ],
    '#e0b28a',
    1,
  );
  stroke(
    c,
    [
      [68, 36],
      [73, 36],
    ],
    '#745544',
  );
  if (robe) {
    shape(
      c,
      [
        [58, 32],
        [54, 25],
        [58, 17],
        [65, 12],
        [72, 14],
        [77, 19],
        [79, 25],
        [73, 21],
        [67, 19],
        [62, 25],
        [61, 35],
      ],
      dye,
    );
    stroke(
      c,
      [
        [58, 29],
        [61, 21],
        [66, 17],
        [70, 17],
      ],
      '#a8ad93',
      1.2,
    );
  }
  if (weapon === 'sword' || weapon === 'dagger') sword(c, 98, 95, weapon === 'sword' ? 36 : 15, 0.44);
  if (weapon === 'staff') staff(c, 97, 94, 1.05);
  if (weapon === 'bow') bow(c, 93, 95, 1.07);
  if (actor.equipment?.offhand === 'buckler') shield(c, 37, 87, 12);
  c.restore();
}
export function paintItem(canvas, id, type) {
  canvas.width = 32;
  canvas.height = 32;
  const c = canvas.getContext('2d');
  c.lineJoin = 'round';
  c.lineCap = 'round';
  const timber = '#a37d4b',
    steel = '#99aaa4',
    brass = '#c3a46c',
    herb = '#779064';
  if (id === 'sword' || id === 'dagger') {
    sword(c, 9, 23, id === 'sword' ? 23 : 14, 0.72);
    return;
  }
  if (id === 'bow') {
    c.translate(16, 15);
    c.rotate(0.6);
    bow(c, 0, 0, 0.46);
    return;
  }
  if (id === 'staff') {
    c.translate(15, 16);
    c.rotate(0.53);
    staff(c, 0, 0, 0.32);
    return;
  }
  if (id === 'buckler') {
    shield(c, 16, 16, 10.5);
    return;
  }
  if (type === 'armor') {
    const col = id === 'mail' ? steel : id === 'robe' ? '#708478' : '#a4764c';
    shape(
      c,
      [
        [8, 6],
        [13, 4],
        [16, 7],
        [20, 4],
        [24, 6],
        [28, 13],
        [23, 15],
        [21, 12],
        [22, 20],
        [25, 28],
        [19, 29],
        [15, 27],
        [10, 29],
        [7, 27],
        [10, 20],
        [10, 12],
        [7, 15],
        [4, 13],
      ],
      col,
    );
    stroke(
      c,
      [
        [10, 18],
        [16, 19],
        [22, 18],
      ],
      '#745b40',
      2,
    );
    dots(c, [[15, 18, 3, 2]], brass);
    if (id === 'mail')
      for (let y = 9; y <= 25; y += 3)
        for (let x = 11; x <= 20; x += 3)
          stroke(
            c,
            [
              [x, y],
              [x + 1, y + 1],
              [x + 2, y],
            ],
            '#546c62',
            0.8,
          );
    else
      stroke(
        c,
        [
          [10, 7],
          [15, 12],
          [21, 6],
        ],
        '#c0a67e',
        1.2,
      );
    return;
  }
  if (id === 'hatchet' || id === 'pickaxe' || id === 'pole' || id === 'arrow') {
    stroke(
      c,
      [
        [5, 28],
        [23, 7],
      ],
      ink,
      3.4,
    );
    stroke(
      c,
      [
        [5, 28],
        [23, 7],
      ],
      timber,
      2,
    );
    if (id === 'hatchet')
      shape(
        c,
        [
          [17, 7],
          [20, 4],
          [23, 8],
          [27, 10],
          [28, 14],
          [25, 17],
          [20, 13],
        ],
        steel,
      );
    if (id === 'pickaxe') {
      stroke(
        c,
        [
          [14, 4],
          [21, 6],
          [25, 9],
          [29, 15],
        ],
        ink,
        3,
      );
      stroke(
        c,
        [
          [14, 4],
          [21, 6],
          [25, 9],
          [29, 15],
        ],
        steel,
        1.9,
      );
    }
    if (id === 'pole')
      stroke(
        c,
        [
          [22, 7],
          [28, 3],
          [27, 24],
          [25, 26],
          [24, 23],
        ],
        '#b9b497',
      );
    if (id === 'arrow') {
      shape(
        c,
        [
          [20, 8],
          [27, 3],
          [25, 10],
        ],
        steel,
      );
      stroke(
        c,
        [
          [8, 23],
          [3, 24],
          [3, 26],
        ],
        '#c5b79a',
        2,
      );
    }
    return;
  }
  if (id === 'shears') {
    oval(c, 9, 22, 4, 4, '#ac926b', ink);
    oval(c, 18, 24, 4, 4, '#ac926b', ink);
    stroke(
      c,
      [
        [11, 20],
        [22, 4],
        [15, 21],
        [15, 4],
      ],
      steel,
      1.8,
    );
    return;
  }
  if (id === 'log' || id === 'splint') {
    for (const [x, y] of [
      [6, 18],
      [9, 23],
      [7, 14],
    ]) {
      shape(
        c,
        [
          [x, y],
          [22, y - 9],
          [26, y - 7],
          [26, y - 3],
          [x + 4, y + 5],
          [x, y + 3],
        ],
        timber,
      );
      oval(c, x + 2, y + 2, 3.7, 3.2, '#cfa573', ink);
      oval(c, x + 2, y + 2, 1.3, 1, '#825d3c');
    }
    return;
  }
  if (id === 'ore' || id === 'gem') {
    const col = id === 'gem' ? '#70a99e' : '#8e8f80';
    shape(
      c,
      [
        [4, 21],
        [8, 12],
        [16, 6],
        [22, 8],
        [28, 17],
        [22, 24],
        [12, 27],
      ],
      col,
    );
    stroke(
      c,
      [
        [4, 21],
        [14, 20],
        [16, 6],
        [21, 15],
        [28, 17],
      ],
      '#bbc2a8',
      1.3,
    );
    stroke(
      c,
      [
        [14, 20],
        [22, 24],
        [21, 15],
      ],
      '#607766',
      1.3,
    );
    return;
  }
  if (id === 'ingot') {
    shape(
      c,
      [
        [4, 18],
        [8, 13],
        [22, 7],
        [27, 13],
        [29, 18],
        [11, 26],
        [4, 23],
      ],
      steel,
    );
    stroke(
      c,
      [
        [5, 18],
        [12, 20],
        [27, 13],
      ],
      '#cad0bd',
    );
    return;
  }
  if (id === 'bandage' || id === 'cloth' || id === 'wool') {
    const col = id === 'cloth' ? '#878d75' : linen;
    if (id === 'wool') {
      for (const [x, y, r] of [
        [12, 18, 7],
        [20, 19, 6],
        [19, 13, 6],
        [12, 12, 5],
        [8, 17, 4],
      ])
        oval(c, x, y, r, r * 0.83, col, '#aca88b');
    } else {
      shape(
        c,
        [
          [4, 16],
          [17, 8],
          [25, 10],
          [28, 15],
          [26, 20],
          [13, 27],
          [6, 25],
        ],
        col,
      );
      oval(c, 9, 21, 5, 5, '#c6bda1', '#827d68');
      oval(c, 9, 21, 2.8, 2.6, '#908a73');
      stroke(
        c,
        [
          [13, 18],
          [25, 12],
        ],
        '#a6a289',
      );
    }
    return;
  }
  if (id === 'fish') {
    shape(
      c,
      [
        [3, 16],
        [7, 12],
        [15, 10],
        [22, 14],
        [28, 10],
        [26, 17],
        [28, 23],
        [21, 19],
        [13, 22],
        [7, 20],
      ],
      '#809f8e',
    );
    stroke(
      c,
      [
        [7, 17],
        [14, 19],
        [19, 16],
      ],
      '#b7ba9a',
    );
    dots(c, [[7, 14, 2, 2]], ink);
    return;
  }
  if (id === 'bread') {
    oval(c, 16, 17, 12, 8, '#b99056', ink);
    for (let i = 0; i < 3; i++)
      stroke(
        c,
        [
          [9 + i * 6, 12],
          [12 + i * 5, 16],
        ],
        '#dfbb81',
        2,
      );
    return;
  }
  if (id === 'hide') {
    shape(
      c,
      [
        [3, 7],
        [10, 9],
        [13, 5],
        [17, 8],
        [22, 5],
        [22, 11],
        [29, 15],
        [24, 18],
        [26, 24],
        [20, 22],
        [14, 26],
        [9, 24],
        [6, 26],
        [8, 19],
        [3, 17],
        [7, 13],
      ],
      '#ac8658',
    );
    stroke(
      c,
      [
        [11, 12],
        [16, 11],
        [19, 15],
      ],
      '#c6a277',
    );
    return;
  }
  if (id === 'pearl') {
    oval(c, 16, 17, 8, 8, '#535a58', ink);
    oval(c, 14, 14, 3, 2.7, '#a2a593');
    return;
  }
  if (id === 'bone') {
    stroke(
      c,
      [
        [8, 24],
        [24, 8],
      ],
      ink,
      5,
    );
    stroke(
      c,
      [
        [8, 24],
        [24, 8],
      ],
      linen,
      3.3,
    );
    for (const [x, y] of [
      [6, 22],
      [9, 26],
      [22, 6],
      [26, 9],
    ])
      oval(c, x, y, 2.5, 2.7, linen, '#8e8975');
    return;
  }
  if (id === 'spiderSilk') {
    for (let i = 0; i < 5; i++)
      stroke(
        c,
        [
          [4 + i * 4, 23],
          [14, 8],
          [27 - i * 2, 22],
          [5 + i * 3, 10],
          [18, 25],
        ],
        '#c7cbbb',
        0.75,
      );
    return;
  }
  if (type === 'reagent') {
    if (id === 'sulfur') {
      for (const [x, y] of [
        [8, 18],
        [15, 12],
        [20, 19],
        [15, 22],
      ])
        shape(
          c,
          [
            [x - 4, y + 2],
            [x - 3, y - 4],
            [x + 2, y - 5],
            [x + 5, y],
            [x + 2, y + 3],
          ],
          '#ba9a52',
        );
    } else if (id === 'garlic') {
      for (const [x, y] of [
        [12, 21],
        [17, 21],
        [20, 18],
      ])
        oval(c, x, y, 3.6, 4.4, linen, '#948a70');
      stroke(
        c,
        [
          [16, 18],
          [18, 11],
          [17, 6],
        ],
        '#9b985e',
        2,
      );
    } else {
      stroke(
        c,
        [
          [6, 25],
          [15, 17],
          [17, 8],
          [23, 4],
        ],
        timber,
        2,
      );
      for (const [x, y] of [
        [12, 17],
        [16, 12],
        [19, 8],
        [10, 20],
      ]) {
        oval(c, x - 2, y - 1, 3.8, 1.7, herb);
        oval(
          c,
          x + 2,
          y + 2,
          3,
          2.8,
          id === 'nightshade' ? '#796c81' : id === 'bloodMoss' ? '#aa7058' : '#b49a6c',
        );
      }
    }
    return;
  }
  shape(
    c,
    [
      [7, 6],
      [22, 4],
      [25, 24],
      [11, 27],
    ],
    id === 'recallRune' ? '#919e85' : linen,
  );
  for (let i = 0; i < 3; i++)
    stroke(
      c,
      [
        [11, 11 + i * 4],
        [19, 10 + i * 4],
      ],
      '#82775b',
    );
}
