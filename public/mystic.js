// "Mystic Myopia" scene for the Midwinter Magick Festival: red on black.
// Projected onto a white surface, black = no light (the white shows through), red = lit.
// Drawn in a 1672x941 design space, scaled to the content canvas.
// Static art (trees, hills, title) is rendered once to an offscreen layer; the eye,
// sunburst, moons, stars and snow animate on top each frame.

const W0 = 1672, H0 = 941;
// Two themes: 'white' (red ink on white) and 'dark' (red on black, for a projector on a white wall).
const THEMES = {
  white: { RED: '#e00000', DIM: '#ee8c8c', DEEP: '#f7caca', BLACK: '#ffffff' },
  dark: { RED: '#ff1a1a', DIM: '#a80000', DEEP: '#650000', BLACK: '#000000' },
};
let RED, DIM, DEEP, BLACK;
function setTheme(name) { ({ RED, DIM, DEEP, BLACK } = THEMES[name]); }
setTheme('white');

function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- monoline rune-ish capitals (x,y in 0..1, y down), like the festival lettering ----
const OCT = [[.3, 0], [.7, 0], [1, .2], [1, .8], [.7, 1], [.3, 1], [0, .8], [0, .2], [.3, 0]];
const GLYPHS = {
  M: [[[0, 1], [0, 0], [.5, .6], [1, 0], [1, 1]]],
  Y: [[[0, 0], [.5, .5], [1, 0]], [[.5, .5], [.5, 1]]],
  S: [[[1, .1], [.7, 0], [.3, 0], [0, .15], [.05, .4], [.5, .5], [.95, .6], [1, .85], [.7, 1], [.3, 1], [0, .9]]],
  T: [[[0, 0], [1, 0]], [[.5, 0], [.5, 1]]],
  I: [[[0, 0], [0, 1]]],
  C: [[[1, .12], [.7, 0], [.3, 0], [0, .2], [0, .8], [.3, 1], [.7, 1], [1, .88]]],
  O: [OCT],
  P: [[[0, 1], [0, 0], [.8, 0], [1, .15], [1, .4], [.8, .55], [0, .55]]],
  A: [[[0, 1], [.5, 0], [1, 1]], [[.2, .65], [.8, .65]]],
  D: [[[0, 0], [0, 1], [.6, 1], [1, .7], [1, .3], [.6, 0], [0, 0]]],
  W: [[[0, 0], [.25, 1], [.5, .4], [.75, 1], [1, 0]]],
  N: [[[0, 1], [0, 0], [1, 1], [1, 0]]],
  E: [[[1, 0], [0, 0], [0, 1], [1, 1]], [[0, .5], [.7, .5]]],
  R: [[[0, 1], [0, 0], [.8, 0], [1, .15], [1, .4], [.8, .55], [0, .55]], [[.5, .55], [1, 1]]],
  G: [[[1, .12], [.7, 0], [.3, 0], [0, .2], [0, .8], [.3, 1], [.8, 1], [1, .85], [1, .55], [.55, .55]]],
  K: [[[0, 0], [0, 1]], [[1, 0], [0, .6]], [[.35, .4], [1, 1]]],
  F: [[[1, 0], [0, 0], [0, 1]], [[0, .5], [.7, .5]]],
  V: [[[0, 0], [.5, 1], [1, 0]]],
  L: [[[0, 0], [0, 1], [1, 1]]],
  2: [[[0, .2], [.3, 0], [.7, 0], [1, .2], [1, .4], [0, 1], [1, 1]]],
  0: [OCT],
  1: [[[.2, .2], [.5, 0], [.5, 1]]],
  3: [[[0, .1], [.5, 0], [1, .2], [.5, .48], [1, .75], [.5, 1], [0, .9]]],
  4: [[[.7, 1], [.7, 0], [0, .65], [1, .65]]],
  5: [[[1, 0], [.1, 0], [0, .45], [.7, .4], [1, .7], [.7, 1], [0, .9]]],
  7: [[[0, 0], [1, 0], [.4, 1]]],
  8: [[[.5, .5], [.1, .3], [.3, 0], [.7, 0], [.9, .3], [.5, .5], [.05, .75], [.3, 1], [.7, 1], [.95, .75], [.5, .5]]],
  H: [[[0, 0], [0, 1]], [[1, 0], [1, 1]], [[0, .5], [1, .5]]],
  U: [[[0, 0], [0, .8], [.3, 1], [.7, 1], [1, .8], [1, 0]]],
  B: [[[0, 0], [0, 1], [.7, 1], [1, .8], [1, .62], [.7, .5], [0, .5]], [[0, 0], [.7, 0], [1, .2], [1, .35], [.7, .5]]],
  Z: [[[0, 0], [1, 0], [0, 1], [1, 1]]],
  J: [[[1, 0], [1, .8], [.7, 1], [.3, 1], [0, .8]]],
  Q: [OCT, [[.6, .7], [1, 1.12]]],
  X: [[[0, 0], [1, 1]], [[1, 0], [0, 1]]],
  '-': [[[0, .5], [1, .5]]],
  '?': [[[0, .2], [.3, 0], [.7, 0], [1, .2], [.9, .4], [.5, .55], [.5, .72]], [[.5, .95], [.5, 1]]],
  6: [[[.9, .05], [.5, 0], [.1, .3], [0, .7], [.2, 1], [.8, 1], [1, .75], [.8, .5], [.3, .5], [.05, .65]]],
};

GLYPHS[9] = GLYPHS[6].map((l) => l.map(([u, v]) => [1 - u, 1 - v]));

function arrowhead(c, x, y, ang, size, lw) {
  // open chevron pointing along `ang` (radians), tip at (x,y)
  c.lineWidth = lw; c.lineJoin = 'miter'; c.lineCap = 'butt';
  c.beginPath();
  for (const s of [-1, 1]) {
    const a = ang + Math.PI + s * 0.55;
    c.moveTo(x + Math.cos(a) * size, y + Math.sin(a) * size);
    c.lineTo(x, y);
  }
  c.stroke();
}

function runes(c, text, cx0, top, h, gw, gap, lw, R, opts = {}) {
  const widths = [...text].map((ch) => (ch === ' ' ? gw * 0.6 : ch === 'I' ? 0 : gw));
  const total = widths.reduce((a, b) => a + b, 0) + gap * (widths.length - 1);
  let x = cx0 - total / 2;
  c.strokeStyle = c.fillStyle = opts.color || RED;
  c.lineWidth = lw; c.lineJoin = 'miter'; c.lineCap = 'butt'; c.miterLimit = 4;
  [...text].forEach((ch, i) => {
    const g = GLYPHS[ch];
    if (g) {
      const j = () => (R() - 0.5) * (opts.jitter ?? 4);
      for (const line of g) {
        c.beginPath();
        line.forEach(([u, v], k) => {
          const px = x + u * gw + j(), py = top + v * h + j();
          k ? c.lineTo(px, py) : c.moveTo(px, py);
        });
        c.stroke();
      }
      if (opts.arrows) {
        const bottom = top + h;
        if (ch === 'Y') {
          const ax = x + gw / 2;
          c.beginPath(); c.moveTo(ax, bottom); c.lineTo(ax, bottom + 82); c.stroke();
          arrowhead(c, ax, bottom + 98, Math.PI / 2, 40, lw * 0.9);
        } else if (ch === 'I') { // a pointed spike
          c.beginPath(); c.moveTo(x - lw * 0.6, bottom); c.lineTo(x + lw * 0.6, bottom); c.lineTo(x, bottom + 78); c.closePath(); c.fill();
        } else if (ch === 'A' && i === text.length - 1) {
          arrowhead(c, x + gw + 22, bottom + 34, 1.05, 52, lw * 0.9);
          c.beginPath(); c.moveTo(x + gw, bottom); c.lineTo(x + gw + 22, bottom + 34); c.stroke();
        }
      }
    }
    x += widths[i] + gap;
  });
}

// ---- trees, icicles, pines, hills (static) ----
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

function drawTree(c, seed) {
  const R = rng(seed);
  const icicles = [];
  let budget = 60000;
  const disc = (x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
  c.fillStyle = RED;

  function limb(x, y, a, len, w, depth) {
    const steps = Math.floor(len / 4);
    for (let i = 0; i < steps && budget > 0; i++) {
      const f = i / steps, ww = Math.max(2.6, w * (1 - 0.8 * f));
      a += (R() - 0.5) * 0.16;
      x += Math.cos(a) * 4; y += Math.sin(a) * 4; budget--;
      if (x > 700 || x < -30 || y < -10 || y > 900 || (y > 220 && x > 400) || (y > 480 && x > 300)) break;
      disc(x, y, ww / 2);
      const p = depth < 2 ? 0.035 : 0.06 / Math.sqrt(Math.max(1, depth - 1));
      if (depth < 7 && i > 3 && ww > 2.4 && R() < p) {
        const side = R() < 0.5 ? -1 : 1;
        limb(x, y, a + side * (0.4 + R() * 0.65), len * (0.4 + R() * 0.28) * (1 - f * 0.4), ww * 0.85, depth + 1);
      }
      if (depth >= 1 && ww > 3 && R() < 0.018) icicles.push([x, y + ww / 2, 26 + R() * 84, 3 + ww * 0.45]);
    }
  }

  // trunk: tapered, sinuous
  const P = [[135, 950], [150, 870], [85, 770], [122, 655], [62, 545], [102, 435], [70, 335], [96, 235], [92, 160]];
  const Wd = [128, 104, 94, 86, 78, 68, 58, 46, 36];
  const dense = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    for (let k = 0; k < 14; k++) {
      const t = k / 14;
      dense.push([catmull(p0[0], p1[0], p2[0], p3[0], t), catmull(p0[1], p1[1], p2[1], p3[1], t), Wd[i] + (Wd[i + 1] - Wd[i]) * t]);
    }
  }
  for (const [x, y, w] of dense) disc(x, y, w / 2);
  // roots along the ground
  limb(150, 925, -0.12, 360, 44, 3);
  limb(110, 935, 0.05, 250, 36, 4);
  // main limbs
  limb(82, 335, -1.12, 470, 36, 1);
  limb(78, 440, -0.5, 250, 26, 1);
  limb(96, 250, -1.38, 340, 26, 1);
  limb(64, 548, -0.2, 190, 20, 2);
  limb(80, 330, -2.25, 210, 20, 2);
  limb(96, 235, -1.85, 250, 20, 2);

  // bark: dark cuts along the trunk, and knot-holes
  c.strokeStyle = BLACK; c.lineWidth = 3; c.lineCap = 'round';
  dense.forEach(([x, y, w], i) => {
    if (i % 2) return;
    const off = (R() - 0.5) * w * 0.7;
    c.beginPath(); c.moveTo(x + off, y); c.quadraticCurveTo(x + off + (R() - 0.5) * 10, y + 14, x + off + (R() - 0.5) * 8, y + 30); c.stroke();
  });
  for (const [kx, ky, kr] of [[104, 645, 30], [72, 520, 24], [132, 790, 26]]) {
    c.fillStyle = BLACK; c.beginPath(); c.ellipse(kx, ky, kr * 0.6, kr, 0.15, 0, 7); c.fill();
    c.fillStyle = DIM; c.beginPath(); c.ellipse(kx, ky + kr * 0.25, kr * 0.28, kr * 0.5, 0.15, 0, 7); c.fill();
  }

  // icicles, and a few beaded arrows hanging like in the poster
  c.fillStyle = RED; c.strokeStyle = RED;
  let arrows = 0;
  for (const [x, y, len, wd] of icicles) {
    if (len > 92 && arrows < 3 && x > 140) {
      arrows++;
      c.lineWidth = 4; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 130); c.stroke();
      for (const d of [28, 62]) { c.beginPath(); c.arc(x, y + d, 6, 0, 7); c.fill(); }
      arrowhead(c, x, y + 168, Math.PI / 2, 26, 4);
      c.beginPath(); c.moveTo(x, y + 130); c.lineTo(x, y + 168); c.stroke();
      continue;
    }
    c.beginPath(); c.moveTo(x - wd, y); c.lineTo(x + wd, y); c.lineTo(x + (R() - 0.5) * 3, y + len); c.closePath(); c.fill();
  }
}

function pine(c, x, base, h) {
  c.fillStyle = RED;
  const tiers = [[0.5, 0.0, 0.42], [0.4, 0.28, 0.7], [0.28, 0.56, 1.0]];
  c.fillRect(x - h * 0.03, base - h * 0.12, h * 0.06, h * 0.14);
  for (const [wd, from, to] of tiers) {
    c.beginPath();
    c.moveTo(x - h * wd * 0.5, base - h * 0.1 - h * from * 0.9 * 0.6 - (from ? 0 : 0));
    c.lineTo(x + h * wd * 0.5, base - h * 0.1 - h * from * 0.9 * 0.6);
    c.lineTo(x, base - h * 0.1 - h * to * 0.9);
    c.closePath(); c.fill();
  }
}

function ground(c) {
  c.fillStyle = RED;
  const yAt = (x) => 893 - 16 * Math.sin(x / 120) - 9 * Math.sin(x / 41 + 1) + 14 * Math.exp(-Math.pow((x - 836) / 260, 2)) * -1;
  c.beginPath(); c.moveTo(0, H0);
  for (let x = 0; x <= W0; x += 8) c.lineTo(x, yAt(x));
  c.lineTo(W0, H0); c.closePath(); c.fill();
  c.strokeStyle = BLACK; c.lineWidth = 3; c.setLineDash([70, 46]);
  for (const off of [14, 30]) {
    c.beginPath();
    for (let x = 0; x <= W0; x += 8) { const y = yAt(x) + off + 4 * Math.sin(x / 30 + off); x ? c.lineTo(x, y) : c.moveTo(x, y); }
    c.stroke();
  }
  c.setLineDash([]);
}

function dots(c, R) {
  c.fillStyle = RED;
  for (let i = 0; i < 60; i++) {
    const x = 40 + R() * (W0 - 80), y = 30 + R() * 520;
    if ((x < 520 && y < 520) || (x > 1150 && y < 520)) continue; // trees own the corners
    c.beginPath(); c.arc(x, y, 1 + R() * 1.6, 0, 7); c.fill();
  }
}

function buildStatic(w, h) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const c = cv.getContext('2d');
  c.scale(w / W0, h / H0);
  c.fillStyle = BLACK; c.fillRect(0, 0, W0, H0);
  const R = rng(2026);

  drawTree(c, 11);
  c.save(); c.translate(W0, 0); c.scale(-1, 1); drawTree(c, 29); c.restore();
  dots(c, R);

  for (const [x, b, hh] of [[255, 850, 120], [318, 870, 84], [360, 880, 46], [500, 885, 72], [548, 892, 40],
    [1125, 892, 46], [1168, 880, 72], [1326, 860, 62], [1398, 830, 124], [1446, 890, 42]]) pine(c, x, b, hh);
  ground(c);

  // title
  const top = 566, hh = 150;
  runes(c, 'MYSTIC', 495, top, hh, 100, 22, 17, R, { arrows: true });
  runes(c, 'MYOPIA', 1180, top, hh, 100, 22, 17, R, { arrows: true });
  // subtitle carved into the snowbank
  runes(c, 'MIDWINTER MAGICK 2026', 836, 908, 22, 16, 7, 4, R, { color: BLACK, jitter: 1.2 });
  return cv;
}

// ---- animated pieces ----
function star(c, x, y, r, pulse = 0) {
  const s = r * (1 + pulse);
  c.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8 - Math.PI / 2;
    const rr = i % 2 ? s * 0.13 : (i % 4 === 0 ? s : s * 0.46);
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    i ? c.lineTo(px, py) : c.moveTo(px, py);
  }
  c.closePath(); c.fill();
}

function moon(c, x, y, r, psi, glow) {
  c.save(); c.translate(x, y);
  c.strokeStyle = RED; c.lineWidth = 3; c.globalAlpha = 0.55 + 0.25 * glow;
  c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke();
  c.globalAlpha = 1;
  let p = psi; if (p > Math.PI) { c.scale(-1, 1); p = 2 * Math.PI - p; }
  const rx = r * Math.cos(p);
  c.fillStyle = RED;
  c.beginPath(); c.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
  c.ellipse(0, 0, Math.abs(rx) + 0.01, r, 0, Math.PI / 2, -Math.PI / 2, rx > 0);
  c.closePath(); c.fill();
  if (p > 2.4) { // craters on a near-full moon
    c.fillStyle = BLACK;
    for (const [dx, dy, rr] of [[-.3, -.2, .13], [.25, .1, .1], [-.1, .45, .09], [.4, -.4, .08], [-.45, .25, .07]]) {
      c.beginPath(); c.arc(dx * r, dy * r, rr * r, 0, 7); c.fill();
    }
  }
  c.restore();
}

const EX = 836, EY = 402; // eye centre
const spikeLen = (th) => 1 / Math.hypot(Math.cos(th) / 450, Math.sin(th) / 255);

function sunburst(c, t) {
  const N = 48;
  c.fillStyle = RED;
  for (let i = 0; i < N; i++) {
    const th = (i / N) * Math.PI * 2;
    const r0 = 1 / Math.hypot(Math.cos(th) / 262, Math.sin(th) / 112) - 6;
    let L = spikeLen(th) * (i % 8 === 0 ? 1.12 : i % 2 ? 0.7 : 0.92);
    L *= 1 + 0.07 * Math.sin(t * 2.2 + i * 1.7);
    const hw = (Math.PI / N) * 0.85;
    c.beginPath();
    c.moveTo(EX + Math.cos(th - hw) * r0, EY + Math.sin(th - hw) * r0);
    c.lineTo(EX + Math.cos(th) * L, EY + Math.sin(th) * L);
    c.lineTo(EX + Math.cos(th + hw) * r0, EY + Math.sin(th + hw) * r0);
    c.closePath(); c.fill();
  }
}

function eye(c, t) {
  // blink every ~9s
  const ph = (t % 9);
  const blink = ph > 8.6 ? Math.sin(((ph - 8.6) / 0.4) * Math.PI) : 0;
  const open = 1 - 0.92 * blink;
  const Wd = 268, Hh = 118 * open;
  const almond = (hw, hh) => {
    c.beginPath(); c.moveTo(EX - hw, EY);
    c.quadraticCurveTo(EX, EY - hh * 2, EX + hw, EY);
    c.quadraticCurveTo(EX, EY + hh * 2, EX - hw, EY);
    c.closePath();
  };
  c.save();
  almond(Wd, Hh); c.fillStyle = BLACK; c.fill();
  c.lineJoin = 'round'; c.strokeStyle = RED;
  c.lineWidth = 10; c.stroke();
  // lid crease
  c.lineWidth = 4; c.beginPath(); c.moveTo(EX - Wd + 30, EY - 10);
  c.quadraticCurveTo(EX, EY - Hh * 2.5 - 12, EX + Wd - 30, EY - 10); c.stroke();
  almond(Wd - 5, Hh - 5); c.clip();
  // sclera: deep red with fine vertical veins
  c.fillStyle = DEEP; c.fillRect(EX - Wd, EY - 140, Wd * 2, 280);
  c.strokeStyle = DIM; c.lineWidth = 1.5;
  for (let x = -Wd; x < Wd; x += 9) { c.beginPath(); c.moveTo(EX + x, EY - 120); c.lineTo(EX + x, EY + 120); c.stroke(); }

  // the iris drifts, as if looking around
  const lx = Math.sin(t * 0.45) * 34, ly = Math.sin(t * 0.31 + 1) * 7;
  const ix = EX + lx, iy = EY + ly;
  c.fillStyle = RED; c.beginPath(); c.arc(ix, iy, 132, 0, 7); c.fill();
  c.strokeStyle = BLACK; c.lineWidth = 3;
  for (let i = 0; i < 28; i++) { // radial segments
    const a = (i / 28) * Math.PI * 2 + t * 0.05;
    c.beginPath(); c.moveTo(ix + Math.cos(a) * 92, iy + Math.sin(a) * 92); c.lineTo(ix + Math.cos(a) * 130, iy + Math.sin(a) * 130); c.stroke();
  }
  for (const r of [118, 104]) { c.beginPath(); c.arc(ix, iy, r, 0, 7); c.stroke(); }
  c.fillStyle = BLACK; c.beginPath(); c.arc(ix, iy, 90, 0, 7); c.fill();
  // myopia: the pupil star ghosts apart, then snaps into focus
  const blur = Math.pow(0.5 + 0.5 * Math.sin(t * 0.7), 3) * 16;
  c.fillStyle = RED;
  c.globalAlpha = 0.45; star(c, ix - blur, iy, 74, 0.05 * Math.sin(t * 3)); star(c, ix + blur, iy, 74, 0.05 * Math.sin(t * 3 + 1));
  c.globalAlpha = 1; star(c, ix, iy, 74, 0.05 * Math.sin(t * 3 + 2));
  c.restore();
  // rim: a ring of hatch around the almond edge
  c.save(); almond(Wd + 2, Hh + 2 * open); c.lineWidth = 3; c.strokeStyle = RED; c.stroke(); c.restore();
}

function moonArc(c, t) {
  const CX = 836, CY = 560, AR = 492;
  c.strokeStyle = RED; c.lineWidth = 2; c.globalAlpha = 0.7;
  c.beginPath(); c.arc(CX, CY, AR, (-90 - 62) * Math.PI / 180, (-90 + 62) * Math.PI / 180); c.stroke();
  c.beginPath(); c.arc(CX, CY, AR - 42, (-90 - 54) * Math.PI / 180, (-90 + 54) * Math.PI / 180); c.stroke();
  c.globalAlpha = 1;
  const ang = [-50, -36, -18.5, 0, 18.5, 36, 50];
  const rad = [26, 34, 40, 46, 40, 34, 26];
  ang.forEach((a, k) => {
    const rr = AR + (Math.abs(a) > 40 ? 12 : 0);
    const x = CX + Math.sin(a * Math.PI / 180) * rr, y = CY - Math.cos(a * Math.PI / 180) * rr;
    const u = (k + 0.4) / 7; // waxing → full → waning
    const psi = Math.min(2 * Math.PI - 0.12, Math.max(0.12, 2 * Math.PI * u + 0.14 * Math.sin(t * 0.35 + k)));
    moon(c, x, y, rad[k], psi, Math.sin(t * 1.3 + k));
  });
  c.fillStyle = RED;
  for (const a of [-43, -27, -9, 9, 27, 43]) { // beads between the moons
    const x = CX + Math.sin(a * Math.PI / 180) * (AR - 42), y = CY - Math.cos(a * Math.PI / 180) * (AR - 42);
    c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill();
  }
  // a bright bead travels the arc
  const a = Math.sin(t * 0.45) * 58 * Math.PI / 180;
  for (let k = 0; k < 6; k++) {
    const aa = a - Math.sign(Math.cos(t * 0.45)) * k * 0.025;
    c.globalAlpha = 1 - k / 6;
    c.beginPath(); c.arc(CX + Math.sin(aa) * (AR - 21), CY - Math.cos(aa) * (AR - 21), 7 - k * 0.8, 0, 7); c.fill();
  }
  c.globalAlpha = 1;
}

const STARS = [[85, 78, 30], [1588, 78, 30], [372, 492, 24], [1302, 492, 24], [836, 812, 40], [630, 40, 9], [1040, 40, 9], [218, 150, 8], [1456, 150, 8]];
const FLAKES = (() => { const R = rng(7); return Array.from({ length: 70 }, () => ({ x: R() * W0, y: R() * H0, v: 12 + R() * 28, s: 1.5 + R() * 2.2, ph: R() * 6.3 })); })();

let cache = null;
export function drawMystic(cx, w, h, t, theme = 'white') {
  setTheme(theme);
  if (!cache || cache.w !== w || cache.h !== h || cache.theme !== theme) cache = { w, h, theme, layer: buildStatic(w, h) };
  cx.setTransform(1, 0, 0, 1, 0, 0);
  cx.drawImage(cache.layer, 0, 0);
  cx.save();
  cx.scale(w / W0, h / H0);
  sunburst(cx, t);
  eye(cx, t);
  moonArc(cx, t);
  cx.fillStyle = RED;
  for (const [x, y, r] of STARS) star(cx, x, y, r, 0.14 * Math.sin(t * 1.6 + x));
  cx.fillStyle = DIM;
  for (const f of FLAKES) { // snow drifting down
    const y = (f.y + f.v * t) % H0, x = f.x + Math.sin(t * 0.6 + f.ph) * 18;
    cx.beginPath(); cx.arc(x, y, f.s, 0, 7); cx.fill();
  }
  cx.restore();
}

export { RED, DIM, DEEP, BLACK, W0, H0, setTheme, runes, arrowhead, star, moon, rng, pine, ground };
