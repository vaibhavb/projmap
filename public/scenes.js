// More Mystic Myopia backdrops, one per game, in the same red-ink festival style as mystic.js.
// Each scene = a pre-rendered static layer (frame, title, fixed art) + a per-frame animated layer.
// Theme 'white' = red on white; 'dark' = red on black (for a projector on a white wall).
import * as K from './mystic.js';
import { drawMystic } from './mystic.js';

const { W0, H0, runes, arrowhead, star, moon, rng } = K;
const TAU = Math.PI * 2;
const ease = (x) => x * x * (3 - 2 * x);
const clamp01 = (x) => Math.max(0, Math.min(1, x));

export const SCENE_IDS = ['oracle', 'squares', 'bureau', 'fairy', 'solstice', 'passport'];
const TITLES = { oracle: 'THE ORACLE', squares: 'MAGIC SQUARES', bureau: 'MINISTRY OF MAYBE', fairy: 'THE GREEN FAIRY', solstice: 'CHASE THE DARKEST NIGHT', passport: 'PASSPORT' };

const cache = new Map();
function layer(key, w, h, build) {
  let cv = cache.get(key);
  if (!cv) {
    cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const c = cv.getContext('2d');
    c.scale(w / W0, h / H0);
    c.fillStyle = K.BLACK; c.fillRect(0, 0, W0, H0);
    build(c);
    cache.set(key, cv);
  }
  return cv;
}

const PINES = [[110, 880, 110], [190, 890, 70], [300, 892, 50], [1370, 892, 50], [1480, 890, 70], [1560, 880, 110]];
function frame(c, title) {
  const R = rng(3);
  for (const [x, b, h] of PINES) K.pine(c, x, b, h);
  K.ground(c);
  runes(c, title, 836, 26, 64, 46, 12, 9, R);
  runes(c, 'MYSTIC MYOPIA 2026', 836, 908, 22, 16, 7, 4, R, { color: K.BLACK, jitter: 1.2 });
}

const FLAKES = (() => { const R = rng(77); return Array.from({ length: 50 }, () => ({ x: R() * W0, y: R() * H0, v: 14 + R() * 26, s: 1.5 + R() * 2, ph: R() * 6.3 })); })();
function snow(c, t) {
  c.fillStyle = K.DIM;
  for (const f of FLAKES) {
    const y = (f.y + f.v * t) % H0, x = f.x + Math.sin(t * 0.6 + f.ph) * 18;
    c.beginPath(); c.arc(x, y, f.s, 0, 7); c.fill();
  }
}

// ---------------------------------------------------------------- Oracle
const GRID = [[11, 0, 1, 2], [10, -1, -1, 3], [9, -1, -1, 4], [8, 7, 6, 5]];
const OCS = 125, OCX = 836, OCY = 470, OX = OCX - 2 * OCS, OY = OCY - 2 * OCS;
function signCell(s) { for (let r = 0; r < 4; r++) for (let q = 0; q < 4; q++) if (GRID[r][q] === s) return [q, r]; return [0, 0]; }
const signPos = (s) => { const [q, r] = signCell(s); return [OX + q * OCS + OCS / 2, OY + r * OCS + OCS / 2]; };

function oracleStatic(c) {
  const R = rng(4);
  c.strokeStyle = K.RED; c.lineCap = 'butt';
  c.lineWidth = 10; c.strokeRect(OX, OY, 4 * OCS, 4 * OCS);
  c.lineWidth = 5;
  for (let i = 1; i <= 3; i++) {
    const seg = i === 2 ? [[0, 1], [3, 4]] : [[0, 4]];
    for (const [a, b] of seg) {
      c.beginPath(); c.moveTo(OX + i * OCS, OY + a * OCS); c.lineTo(OX + i * OCS, OY + b * OCS); c.stroke();
      c.beginPath(); c.moveTo(OX + a * OCS, OY + i * OCS); c.lineTo(OX + b * OCS, OY + i * OCS); c.stroke();
    }
  }
  for (let s = 0; s < 12; s++) { const [x, y] = signPos(s); runes(c, String(s + 1), x - OCS / 2 + 26, y - OCS / 2 + 12, 22, 13, 4, 3, R, { jitter: 1 }); }
  runes(c, 'PANCHANG', OCX, OCY - 34, 34, 22, 7, 5, R);
  runes(c, 'SUN AND MOON', OCX, OCY + 22, 20, 14, 5, 3.5, R);
  ['VARA', 'TITHI', 'NAKSHATRA', 'YOGA', 'KARANA'].forEach((w, i) => {
    const y = 230 + i * 100;
    runes(c, w, 300, y, 40, 26, 8, 6, R);
    c.lineWidth = 5; c.beginPath(); c.moveTo(470, y + 20); c.lineTo(540, y + 20); c.stroke();
    arrowhead(c, 556, y + 20, 0, 22, 5);
  });
  [['BRING YOUR', 300], ['BIRTHDAY', 360], ['WE READ', 500], ['THE SKY', 560]].forEach(([w, y]) => runes(c, w, 1385, y, 40, 26, 8, 6, R));
}
function oracleAnim(c, t) {
  c.strokeStyle = K.RED; c.lineWidth = 3;
  const r = 382;
  c.beginPath(); c.arc(OCX, OCY, r, 0, TAU); c.stroke();
  c.lineWidth = 2; c.beginPath(); c.arc(OCX, OCY, r - 30, 0, TAU); c.stroke();
  for (let i = 0; i < 27; i++) { // the 27 nakshatras turn slowly
    const a = (i / 27) * TAU + t * 0.05, big = i % 9 === 0;
    c.lineWidth = big ? 6 : 2.5;
    c.beginPath(); c.moveTo(OCX + Math.cos(a) * (r - 30), OCY + Math.sin(a) * (r - 30)); c.lineTo(OCX + Math.cos(a) * (r + (big ? 10 : 0)), OCY + Math.sin(a) * (r + (big ? 10 : 0))); c.stroke();
  }
  const along = (speed) => { const u = (t / speed) % 12, i = Math.floor(u), f = ease(clamp01((u - i) * 2.2)); const a = signPos(i), b = signPos((i + 1) % 12); return { i, p: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f] }; };
  const sun = along(5), mo = along(2);
  c.fillStyle = K.RED; c.globalAlpha = 0.13;
  for (const s of [sun.i, mo.i]) { const [x, y] = signPos(s); c.fillRect(x - OCS / 2 + 3, y - OCS / 2 + 3, OCS - 6, OCS - 6); }
  c.globalAlpha = 1;
  const [sx, sy] = [sun.p[0] - 24, sun.p[1] + 20];
  c.beginPath(); c.arc(sx, sy, 16, 0, TAU); c.fill();
  c.strokeStyle = K.RED; c.lineWidth = 4;
  for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU + t; c.beginPath(); c.moveTo(sx + Math.cos(a) * 21, sy + Math.sin(a) * 21); c.lineTo(sx + Math.cos(a) * 33, sy + Math.sin(a) * 33); c.stroke(); }
  moon(c, mo.p[0] + 26, mo.p[1] + 20, 20, 1.5 + Math.sin(t * 0.4) * 0.5, 0);
}

// ---------------------------------------------------------------- Magic Squares
const LOSHU = [[4, 9, 2], [3, 5, 7], [8, 1, 6]];
const SCS = 150, SQX = 836 - 1.5 * SCS, SQY = 470 - 1.5 * SCS;
const SPOS = {}; LOSHU.forEach((row, r) => row.forEach((n, q) => { SPOS[n] = [SQX + q * SCS + SCS / 2, SQY + r * SCS + SCS / 2]; }));
function squaresStatic(c) {
  const R = rng(5);
  c.strokeStyle = K.RED; c.lineWidth = 12; c.strokeRect(SQX, SQY, 3 * SCS, 3 * SCS);
  c.lineWidth = 6;
  for (let i = 1; i < 3; i++) {
    c.beginPath(); c.moveTo(SQX + i * SCS, SQY); c.lineTo(SQX + i * SCS, SQY + 3 * SCS); c.stroke();
    c.beginPath(); c.moveTo(SQX, SQY + i * SCS); c.lineTo(SQX + 3 * SCS, SQY + i * SCS); c.stroke();
  }
  for (let n = 1; n <= 9; n++) runes(c, String(n), SPOS[n][0], SPOS[n][1] - 40, 80, 52, 0, 12, R);
  for (let r = 0; r < 3; r++) runes(c, '15', SQX + 3 * SCS + 70, SQY + r * SCS + SCS / 2 - 17, 34, 22, 6, 5, R);
  for (let q = 0; q < 3; q++) runes(c, '15', SQX + q * SCS + SCS / 2, SQY + 3 * SCS + 28, 34, 22, 6, 5, R);
  runes(c, '15', SQX - 70, SQY + 3 * SCS + 28, 34, 22, 6, 5, R);
  runes(c, 'EVERY LINE', 330, 380, 56, 38, 10, 8, R);
  runes(c, 'ADDS TO 15', 330, 470, 56, 38, 10, 8, R);
  runes(c, 'TRY IT', 1480, 380, 56, 38, 10, 8, R);
  runes(c, 'ANY WAY', 1480, 470, 56, 38, 10, 8, R);
}
function squaresAnim(c, t) {
  const cyc = 15, u = t % cyc, prog = clamp01(u / 9) * 8; // segments 1→2→…→9
  const fade = u > 12 ? 1 - (u - 12) / 3 : 1;
  const k = Math.floor(prog), f = prog - k;
  c.globalAlpha = fade * 0.1; c.fillStyle = K.RED;
  for (let n = 1; n <= Math.min(9, k + 2); n++) c.fillRect(SPOS[n][0] - SCS / 2 + 4, SPOS[n][1] - SCS / 2 + 4, SCS - 8, SCS - 8);
  c.globalAlpha = fade * 0.5; c.strokeStyle = K.RED; c.lineWidth = 9; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(...SPOS[1]);
  let head = SPOS[1];
  for (let n = 2; n <= 9 && n - 2 <= k; n++) {
    const a = SPOS[n - 1], b = SPOS[n], g = n - 2 === k ? f : 1;
    head = [a[0] + (b[0] - a[0]) * g, a[1] + (b[1] - a[1]) * g]; c.lineTo(...head);
  }
  c.stroke();
  c.fillStyle = K.RED; c.beginPath(); c.arc(head[0], head[1], 15, 0, TAU); c.fill();
  c.globalAlpha = 1; c.lineCap = 'butt';
}

// ---------------------------------------------------------------- Ministry of Maybe
function paper(c, x, y, w, h, rot, label, R) {
  c.save(); c.translate(x, y); c.rotate(rot);
  c.fillStyle = K.BLACK; c.strokeStyle = K.RED; c.lineWidth = 5;
  c.fillRect(-w / 2, -h / 2, w, h); c.strokeRect(-w / 2, -h / 2, w, h);
  runes(c, label, 0, -h / 2 + 24, 28, 20, 6, 5, R, { jitter: 1.5 });
  c.lineWidth = 3; c.setLineDash([14, 8]);
  for (let yy = -h / 2 + 90; yy < h / 2 - 30; yy += 38) { c.beginPath(); c.moveTo(-w / 2 + 24, yy); c.lineTo(w / 2 - 24, yy); c.stroke(); }
  c.setLineDash([]); c.restore();
}
function bureauStatic(c) {
  const R = rng(6);
  paper(c, 250, 560, 300, 420, -0.14, 'FORM 11-A', R);
  paper(c, 330, 500, 300, 420, 0.07, 'FORM 27-B', R);
  paper(c, 1420, 560, 300, 420, 0.13, 'FORM 404', R);
  paper(c, 1340, 500, 300, 420, -0.06, 'FORM 9-Z', R);
}
const SPLAT = (() => { const R = rng(9); return Array.from({ length: 26 }, () => { const a = R() * TAU, d = 262 + R() * 70; return [Math.cos(a) * d, Math.sin(a) * d, 2 + R() * 6]; }); })();
function bureauAnim(c, t) {
  const R = rng(8), u = t % 8;
  let sc = 1, al = 1, sh = 0;
  if (u < 0.25) { const k = u / 0.25; sc = 1.7 - 0.7 * k * k; al = k; }
  else if (u < 0.5) sh = (0.5 - u) * 14;
  else if (u > 6.2) al = Math.max(0, 1 - (u - 6.2));
  if (al <= 0) return;
  c.save(); c.translate(836 + (Math.sin(t * 90) * sh), 470 + (Math.cos(t * 70) * sh)); c.rotate(-0.17); c.scale(sc, sc); c.globalAlpha = al;
  c.strokeStyle = K.RED; c.lineWidth = 16; c.beginPath(); c.arc(0, 0, 250, 0, TAU); c.stroke();
  c.lineWidth = 5; c.beginPath(); c.arc(0, 0, 216, 0, TAU); c.stroke();
  runes(c, 'MINISTRY OF', 0, -168, 38, 25, 8, 6, R, { jitter: 2 });
  runes(c, 'MAYBE', 0, -62, 112, 62, 12, 17, R, { jitter: 3 });
  runes(c, 'FORM 27-B', 0, 84, 34, 22, 7, 5, R, { jitter: 2 });
  c.fillStyle = K.RED; star(c, -170, 12, 16); star(c, 170, 12, 16);
  c.fillStyle = K.RED; for (const [x, y, r] of SPLAT) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  c.restore(); c.globalAlpha = 1;
}

// ---------------------------------------------------------------- Green Fairy
function fairyPath(t) { return [836 + 400 * Math.sin(t * 0.5), 400 + 150 * Math.sin(t * 1.0)]; }
function fairyStatic(c) {
  const R = rng(10);
  moon(c, 836, 430, 235, 1.2, 0);
  runes(c, 'TYGER TYGER BURNING BRIGHT', 836, 768, 44, 36, 10, 8, R);
  runes(c, 'ONE LINE AT A TIME', 836, 832, 22, 16, 6, 4, R, { jitter: 1.5 });
}
function drawFairy(c, x, y, t) {
  c.save(); c.translate(x, y); c.scale(1.7, 1.7);
  const flap = Math.sin(t * 16);
  c.fillStyle = K.RED; c.strokeStyle = K.RED;
  for (const s of [-1, 1]) {
    c.save(); c.translate(0, -12); c.rotate(s * (0.45 + 0.25 * flap));
    c.globalAlpha = 0.55; c.beginPath(); c.ellipse(s * 24, -12, 26, 11 + 4 * Math.abs(flap), s * -0.5, 0, TAU); c.fill();
    c.globalAlpha = 1; c.lineWidth = 2; c.stroke(); c.restore();
  }
  c.beginPath(); c.arc(0, -26, 10, 0, TAU); c.fill();
  c.beginPath(); c.moveTo(0, -15); c.lineTo(-15, 20); c.lineTo(15, 20); c.closePath(); c.fill();
  c.lineWidth = 3; c.lineCap = 'round';
  for (const [x2, y2] of [[-16, -20], [18, -26], [-6, 34], [6, 34]]) { c.beginPath(); c.moveTo(Math.sign(x2) * (Math.abs(y2) > 30 ? 4 : 0), Math.abs(y2) > 30 ? 20 : -8); c.lineTo(x2, y2); c.stroke(); }
  star(c, 20, -30, 11, 0.2 * Math.sin(t * 9));
  c.restore();
}
function fairyAnim(c, t) {
  c.fillStyle = K.RED;
  for (let k = 14; k >= 1; k--) { // sparkle trail
    const [x, y] = fairyPath(t - k * 0.07), f = 1 - k / 15;
    c.globalAlpha = f; star(c, x + 10, y + 26 + k * 1.5, 11 * f, 0.2 * Math.sin(t * 8 + k));
  }
  c.globalAlpha = 1;
  const [x, y] = fairyPath(t); drawFairy(c, x, y, t);
  for (const [sx, sy, r] of [[420, 220, 14], [1260, 190, 18], [600, 620, 10], [1130, 640, 12], [250, 380, 9], [1430, 420, 11]]) star(c, sx, sy, r, 0.25 * Math.sin(t * 2 + sx));
}

// ---------------------------------------------------------------- Solstice
const SKY = (() => { const R = rng(12); return Array.from({ length: 34 }, () => [60 + R() * (W0 - 120), 130 + R() * 560, 4 + R() * 8]); })();
function solsticeStatic(c) {
  const R = rng(13);
  ['OUT', 'WIND', 'FOG'].forEach((w, i) => runes(c, w, 215, 300 + i * 80, 44, 30, 9, 7, R));
  ['SHADOW', 'QUIET', 'COLD'].forEach((w, i) => runes(c, w, 1455, 300 + i * 80, 44, 30, 9, 7, R));
}
function solsticeAnim(c, t) {
  const u = (t % 32) / 32;
  const s = u < 0.55 ? ease(u / 0.55) : u < 0.8 ? 1 : 1 - ease((u - 0.8) / 0.2);
  c.fillStyle = K.RED; c.globalAlpha = Math.max(0, 1 - s * 0.95);
  for (const [x, y, r] of SKY) star(c, x, y, r, 0.3 * Math.sin(t * 1.5 + x));
  c.globalAlpha = 1;
  const sy = 1150 - 700 * s, sx = 836;
  c.save(); c.beginPath(); c.rect(0, 0, W0, 874); c.clip();
  c.fillStyle = K.RED; c.strokeStyle = K.RED;
  const N = 28;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU + t * 0.1, L = (i % 2 ? 270 : 340) * (1 + 0.06 * Math.sin(t * 2 + i)), hw = 0.075;
    c.beginPath(); c.moveTo(sx + Math.cos(a - hw) * 175, sy + Math.sin(a - hw) * 175); c.lineTo(sx + Math.cos(a) * L, sy + Math.sin(a) * L); c.lineTo(sx + Math.cos(a + hw) * 175, sy + Math.sin(a + hw) * 175); c.closePath(); c.fill();
  }
  c.beginPath(); c.arc(sx, sy, 150, 0, TAU); c.fill();
  c.strokeStyle = K.BLACK; c.lineWidth = 8; c.beginPath(); c.arc(sx, sy, 118, 0, TAU); c.stroke();
  c.fillStyle = K.BLACK; star(c, sx, sy, 92, 0.05 * Math.sin(t * 3));
  c.strokeStyle = K.RED; // six helpers close in on the light
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + t * 0.2, d = 430 - 24 * Math.sin(t * 2 + i); arrowhead(c, sx + Math.cos(a) * (d - 26), sy + Math.sin(a) * (d - 26), a + Math.PI, 26, 7); }
  c.restore();
}

// ---------------------------------------------------------------- Passport
const COLS = [299, 657, 1015, 1373], ROWS = [335, 625];
const STAMPS = [['MOUSE TAROT', -0.1], ['EARL OF WORM', 0.06], ['PRETTY MESSY', -0.05], ['WHITE ELEPHANT', 0.09],
  ['TROLLTOWN', 0.07], ['YALDA NIGHT', -0.08], ['BUTOH GHOST', 0.05], ['ORBITAL MECHANICS', -0.07]];
function drawStamp(c, name, rot, x, y, sc, al) {
  const R = rng(name.length * 7 + 1), words = name.split(' '), lines = words.length > 2 ? [words[0] + ' ' + words[1], words[2]] : words;
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(sc, sc); c.globalAlpha = al;
  c.strokeStyle = K.RED; c.fillStyle = K.RED; c.lineWidth = 8; c.strokeRect(-155, -105, 310, 210);
  c.lineWidth = 3; c.strokeRect(-143, -93, 286, 186);
  star(c, 0, -68, 15);
  lines.forEach((w, i) => {
    const n = w.length, gw = Math.min(30, (270 - 0.28 * 30 * (n - 1)) / n), top = (lines.length === 1 ? -22 : -34 + i * 44);
    runes(c, w, 0, top, 34, gw, gw * 0.28, 6, R, { jitter: 1.5 });
  });
  runes(c, 'DEC 19', 0, 62, 22, 15, 5, 3.5, R, { jitter: 1 });
  c.restore(); c.globalAlpha = 1;
}
function passportAnim(c, t) {
  const u = t % 18;
  STAMPS.forEach(([name, rot], i) => {
    const t0 = 0.5 + i * 1.4, k = clamp01((u - t0) / 0.3);
    if (k <= 0) return;
    const out = u > 15.5 ? Math.max(0, 1 - (u - 15.5) / 1.5) : 1;
    drawStamp(c, name, rot, COLS[i % 4] + (k < 1 ? Math.sin(u * 80) * (1 - k) * 6 : 0), ROWS[Math.floor(i / 4)], 1.5 - 0.5 * ease(k), ease(k) * out);
  });
}

const BUILD = { oracle: oracleStatic, squares: squaresStatic, bureau: bureauStatic, fairy: fairyStatic, solstice: solsticeStatic, passport: () => {} };
const ANIM = { oracle: oracleAnim, squares: squaresAnim, bureau: bureauAnim, fairy: fairyAnim, solstice: solsticeAnim, passport: passportAnim };

export function drawScene(id, c, w, h, t, theme = 'white') {
  K.setTheme(theme);
  const base = layer(`${id}|${theme}|${w}x${h}`, w, h, (cc) => { frame(cc, TITLES[id]); BUILD[id](cc); });
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(base, 0, 0);
  c.save(); c.scale(w / W0, h / H0);
  ANIM[id](c, t);
  snow(c, t);
  c.restore();
}

// ---------------------------------------------------------------- Cycle: every backdrop in turn, crossfading
const SEQ = ['mystic', ...SCENE_IDS];
export const CYCLE_DWELL = 40, CYCLE_FADE = 3; // seconds per backdrop, seconds of crossfade
const bufs = [];
function renderInto(target, id, w, h, tl, theme) {
  if (id === 'mystic') drawMystic(target, w, h, tl, theme); else drawScene(id, target, w, h, tl, theme);
}
export function drawCycle(c, w, h, t, theme = 'white', dwell = CYCLE_DWELL, fade = CYCLE_FADE) {
  const k = Math.floor(t / dwell), tin = t - k * dwell;
  const cur = SEQ[k % SEQ.length], nxt = SEQ[(k + 1) % SEQ.length];
  const local = (kk) => t - (kk * dwell - fade); // each backdrop's own clock starts when its fade-in begins
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1;
  if (tin <= dwell - fade) { renderInto(c, cur, w, h, local(k), theme); return; }
  const a = ease((tin - (dwell - fade)) / fade);
  renderInto(c, cur, w, h, local(k), theme);
  if (!bufs[0] || bufs[0].width !== w || bufs[0].height !== h) { bufs[0] = document.createElement('canvas'); bufs[0].width = w; bufs[0].height = h; }
  const bc = bufs[0].getContext('2d'); bc.setTransform(1, 0, 0, 1, 0, 0); bc.globalAlpha = 1;
  renderInto(bc, nxt, w, h, local(k + 1), theme);
  c.globalAlpha = a; c.drawImage(bufs[0], 0, 0); c.globalAlpha = 1;
}
