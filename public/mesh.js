// Pure mesh math, shared by the display, the phone editor and the server.
// A state is { cols, rows, pts: [[x,y]...], grid, edit, sel }. Coordinates are normalized 0..1.

export function squareToQuad(p) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = p;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  let a, b, c, d, e, f, g, h;
  if (Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9) {
    a = x1 - x0; b = x2 - x1; c = x0; d = y1 - y0; e = y2 - y1; f = y0; g = 0; h = 0;
  } else {
    const den = dx1 * dy2 - dx2 * dy1;
    g = (dx3 * dy2 - dx2 * dy3) / den;
    h = (dx1 * dy3 - dx3 * dy1) / den;
    a = x1 - x0 + g * x1; b = x3 - x0 + h * x3; c = x0;
    d = y1 - y0 + g * y1; e = y3 - y0 + h * y3; f = y0;
  }
  return [a, b, c, d, e, f, g, h, 1];
}

export function applyH(m, u, v) {
  const w = m[6] * u + m[7] * v + m[8];
  return [(m[0] * u + m[1] * v + m[2]) / w, (m[3] * u + m[4] * v + m[5]) / w];
}

const DEFAULT_QUAD = [[0.2, 0.2], [0.8, 0.2], [0.8, 0.8], [0.2, 0.8]];

export function seedMesh(cols, rows, quad = DEFAULT_QUAD) {
  const H = squareToQuad(quad), pts = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) pts.push(applyH(H, i / (cols - 1), j / (rows - 1)));
  return { cols, rows, pts };
}

const SCENES = ['mystic', 'oracle', 'squares', 'bureau', 'fairy', 'solstice', 'passport', 'cycle'].map((n) => (n === 'mystic' ? n : 'mystic-' + n));
export const PATTERNS = [...SCENES, ...SCENES.map((n) => n + '-dark'), 'test', 'white', 'black', 'bars', 'checker'];
export const defaultContent = () => ({ kind: 'pattern', id: 'mystic', audio: false });
export const defaultState = () => ({ ...seedMesh(4, 4), grid: true, edit: true, sel: 0, content: defaultContent() });

// kind: pattern {id} | color {hex} | file {name}. Returns true if well formed.
export function validContent(c) {
  if (!c || typeof c !== 'object' || typeof c.audio !== 'boolean') return false;
  if (c.kind === 'pattern') return PATTERNS.includes(c.id);
  if (c.kind === 'color') return typeof c.hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(c.hex);
  if (c.kind === 'file') return typeof c.name === 'string' && c.name.length > 0 && c.name.length <= 120 && !/[\\/]/.test(c.name) && !c.name.startsWith('.');
  return false;
}

export function cornersOf(s) {
  return [0, s.cols - 1, s.cols * s.rows - 1, s.cols * (s.rows - 1)].map((i) => s.pts[i]);
}

function cr(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

function evalLine(get, n, u) {
  if (n === 2) { const a = get(0), b = get(1); return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; }
  const gu = u * (n - 1), i = Math.min(Math.floor(gu), n - 2), t = gu - i;
  const at = (k) => get(Math.max(0, Math.min(n - 1, k)));
  const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
  return [cr(p0[0], p1[0], p2[0], p3[0], t), cr(p0[1], p1[1], p2[1], p3[1], t)];
}

// Smooth surface through the control points; u,v in 0..1.
export function evalSurface(m, u, v) {
  const rowPts = [];
  for (let j = 0; j < m.rows; j++) rowPts.push(evalLine((i) => m.pts[j * m.cols + i], m.cols, u));
  return evalLine((j) => rowPts[j], m.rows, v);
}

// New state with a different density, keeping the current shape.
export function resample(s, cols, rows) {
  const pts = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) pts.push(evalSurface(s, i / (cols - 1), j / (rows - 1)));
  return { ...s, cols, rows, pts, sel: 0 };
}

export const flatten = (s) => ({ ...s, ...seedMesh(s.cols, s.rows, cornersOf(s)), sel: 0 });

// Reject anything that isn't a well-formed state (used by the server on POST).
export function validState(s) {
  if (!s || typeof s !== 'object') return false;
  const { cols, rows, pts } = s;
  if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 2 || rows < 2 || cols > 9 || rows > 9) return false;
  if (!Array.isArray(pts) || pts.length !== cols * rows) return false;
  if (!pts.every((p) => Array.isArray(p) && p.length === 2 && p.every((n) => Number.isFinite(n) && n >= -0.5 && n <= 1.5))) return false;
  if (s.content !== undefined && !validContent(s.content)) return false;
  return Number.isInteger(s.sel) && s.sel >= 0 && s.sel < pts.length && typeof s.grid === 'boolean' && typeof s.edit === 'boolean';
}
