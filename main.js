// projmap: single-surface mesh-warp projection mapping in WebGL2.
// Content -> texture -> drawn on a Catmull-Rom surface through a draggable control mesh.

const canvas = document.getElementById('gl');
const hud = document.getElementById('hud');
const gl = canvas.getContext('webgl2', { antialias: false });
if (!gl) throw new Error('WebGL2 not available');

const STORE = 'projmap.mesh.v2';
const G = 64; // render segments per axis
const state = { edit: true, grid: true, sel: 0, drag: -1, ...loadMesh() };

// ---- control mesh (normalized 0..1 of canvas). pts[j*cols+i] = [x,y] ----
function seedMesh(cols, rows, quad = [[0.2, 0.2], [0.8, 0.2], [0.8, 0.8], [0.2, 0.8]]) {
  const H = squareToQuad(quad), pts = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) pts.push(applyH(H, i / (cols - 1), j / (rows - 1)));
  return { cols, rows, pts };
}
function loadMesh() {
  try {
    const m = JSON.parse(localStorage.getItem(STORE));
    if (m && m.pts && m.pts.length === m.cols * m.rows) return m;
  } catch {}
  return seedMesh(4, 4);
}
const saveMesh = () => localStorage.setItem(STORE, JSON.stringify({ cols: state.cols, rows: state.rows, pts: state.pts }));

// ---- homography (unit square -> quad), used to seed a perspective-correct mesh ----
function squareToQuad(p) {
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
function applyH(m, u, v) {
  const w = m[6] * u + m[7] * v + m[8];
  return [(m[0] * u + m[1] * v + m[2]) / w, (m[3] * u + m[4] * v + m[5]) / w];
}

// ---- smooth surface through the control points (Catmull-Rom both ways) ----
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
function evalSurface(m, u, v) {
  const rowPts = [];
  for (let j = 0; j < m.rows; j++) rowPts.push(evalLine((i) => m.pts[j * m.cols + i], m.cols, u));
  return evalLine((j) => rowPts[j], m.rows, v);
}
function resample(cols, rows) {
  const pts = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) pts.push(evalSurface(state, i / (cols - 1), j / (rows - 1)));
  Object.assign(state, { cols, rows, pts, sel: 0 });
  saveMesh();
}

// ---- shaders ----
function compile(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
function program(vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}

const VS = `#version 300 es
in vec2 pos; in vec2 uv; out vec2 vuv;
void main(){ vuv = uv; gl_Position = vec4(pos.x*2.-1., 1.-pos.y*2., 0., 1.); }`;

const FS = `#version 300 es
precision highp float;
in vec2 vuv; out vec4 o; uniform sampler2D tex;
void main(){ o = texture(tex, vuv); }`;

const prog = program(VS, FS);
const U = { tex: gl.getUniformLocation(prog, 'tex') };

const vao = gl.createVertexArray();
gl.bindVertexArray(vao);
const NV = (G + 1) * (G + 1);
const posData = new Float32Array(NV * 2);
const uvData = new Float32Array(NV * 2);
for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) {
  const k = (j * (G + 1) + i) * 2;
  uvData[k] = i / G; uvData[k + 1] = j / G;
}
const idx = [];
for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
  const a = j * (G + 1) + i, b = a + 1, c = a + G + 1, d = c + 1;
  idx.push(a, b, c, b, d, c);
}
const posBuf = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
gl.bufferData(gl.ARRAY_BUFFER, posData, gl.DYNAMIC_DRAW);
const aPos = gl.getAttribLocation(prog, 'pos');
gl.enableVertexAttribArray(aPos);
gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
const uvBuf = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
gl.bufferData(gl.ARRAY_BUFFER, uvData, gl.STATIC_DRAW);
const aUv = gl.getAttribLocation(prog, 'uv');
gl.enableVertexAttribArray(aUv);
gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 0, 0);
gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);

function updateMesh() {
  for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) {
    const [x, y] = evalSurface(state, i / G, j / G);
    const k = (j * (G + 1) + i) * 2;
    posData[k] = x; posData[k + 1] = y;
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, posData);
}

// ---- content: 2D canvas by default, or a dropped video/image ----
const content = document.createElement('canvas');
content.width = 1280; content.height = 720;
const cx = content.getContext('2d');
let media = null; // HTMLVideoElement | HTMLImageElement

function drawTestContent(t) {
  const { width: w, height: h } = content;
  const g = cx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, `hsl(${(t * 20) % 360} 80% 45%)`);
  g.addColorStop(1, `hsl(${(t * 20 + 120) % 360} 80% 35%)`);
  cx.fillStyle = g; cx.fillRect(0, 0, w, h);
  if (state.grid) {
    cx.strokeStyle = 'rgba(255,255,255,.7)'; cx.lineWidth = 2;
    for (let x = 0; x <= w; x += w / 16) { cx.beginPath(); cx.moveTo(x, 0); cx.lineTo(x, h); cx.stroke(); }
    for (let y = 0; y <= h; y += h / 9) { cx.beginPath(); cx.moveTo(0, y); cx.lineTo(w, y); cx.stroke(); }
    cx.lineWidth = 6; cx.strokeRect(3, 3, w - 6, h - 6);
  }
  cx.fillStyle = '#fff'; cx.font = 'bold 72px ui-monospace, Menlo, monospace';
  cx.textAlign = 'center'; cx.textBaseline = 'middle';
  cx.fillText('TL', 80, 50); cx.fillText('TR', w - 80, 50);
  cx.fillText('BR', w - 80, h - 50); cx.fillText('BL', 80, h - 50);
  cx.fillText(t.toFixed(1) + 's', w / 2, h / 2);
}

const tex = gl.createTexture();
gl.bindTexture(gl.TEXTURE_2D, tex);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

// ---- overlay for edit handles (2D canvas on top of GL) ----
const overlay = document.createElement('canvas');
overlay.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none';
document.body.appendChild(overlay);
const oc = overlay.getContext('2d');

function resize() {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = overlay.width = Math.round(innerWidth * dpr);
  canvas.height = overlay.height = Math.round(innerHeight * dpr);
  gl.viewport(0, 0, canvas.width, canvas.height);
}
addEventListener('resize', resize); resize();

// ---- input ----
const HIT = 24;
const toPx = ([x, y]) => [x * canvas.width, y * canvas.height];
function pointer(e) {
  const r = canvas.getBoundingClientRect();
  return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
}
canvas.addEventListener('pointerdown', (e) => {
  if (!state.edit) return;
  const [px, py] = pointer(e);
  let best = -1, bd = Infinity;
  state.pts.forEach((c, i) => {
    const d = Math.hypot((c[0] - px) * canvas.width, (c[1] - py) * canvas.height);
    if (d < bd) { bd = d; best = i; }
  });
  if (bd < HIT * (devicePixelRatio || 1) * 2) { state.drag = best; state.sel = best; canvas.setPointerCapture(e.pointerId); }
});
canvas.addEventListener('pointermove', (e) => {
  if (state.drag < 0) return;
  const [px, py] = pointer(e);
  state.pts[state.drag] = [Math.min(1, Math.max(0, px)), Math.min(1, Math.max(0, py))];
});
canvas.addEventListener('pointerup', () => { if (state.drag >= 0) { state.drag = -1; saveMesh(); } });

const corners = () => [0, state.cols - 1, state.cols * state.rows - 1, state.cols * (state.rows - 1)].map((i) => state.pts[i]);
addEventListener('keydown', (e) => {
  const k = e.key;
  if (k === 'e') state.edit = !state.edit;
  else if (k === 'g') state.grid = !state.grid;
  else if (k === 'h') hud.classList.toggle('hidden');
  else if (k === 'r') { Object.assign(state, seedMesh(4, 4), { sel: 0 }); saveMesh(); }
  else if (k === 'p') { Object.assign(state, seedMesh(state.cols, state.rows, corners()), { sel: 0 }); saveMesh(); } // flatten interior to a perspective plane
  else if (k === ']') { if (state.cols < 9) resample(state.cols + 1, state.rows + 1); }
  else if (k === '[') { if (state.cols > 2) resample(state.cols - 1, state.rows - 1); }
  else if (k === 'Tab') { state.sel = (state.sel + (e.shiftKey ? state.pts.length - 1 : 1)) % state.pts.length; e.preventDefault(); }
  else if (k === 'f') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  else if (k.startsWith('Arrow')) {
    const step = (e.shiftKey ? 10 : 1);
    const c = state.pts[state.sel];
    if (k === 'ArrowLeft') c[0] -= step / canvas.width;
    if (k === 'ArrowRight') c[0] += step / canvas.width;
    if (k === 'ArrowUp') c[1] -= step / canvas.height;
    if (k === 'ArrowDown') c[1] += step / canvas.height;
    saveMesh(); e.preventDefault();
  }
});

addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => {
  e.preventDefault();
  const f = e.dataTransfer.files[0];
  if (!f) return;
  const url = URL.createObjectURL(f);
  if (f.type.startsWith('video/')) {
    const v = document.createElement('video');
    Object.assign(v, { src: url, loop: true, muted: true, playsInline: true });
    v.play(); media = v;
  } else if (f.type.startsWith('image/')) {
    const i = new Image(); i.onload = () => (media = i); i.src = url;
  }
});

// ---- render loop ----
function drawOverlay() {
  oc.clearRect(0, 0, overlay.width, overlay.height);
  if (!state.edit) return;
  const P = (i, j) => toPx(state.pts[j * state.cols + i]);
  oc.strokeStyle = '#0ff'; oc.lineWidth = 1.5;
  for (let j = 0; j < state.rows; j++) { oc.beginPath(); for (let i = 0; i < state.cols; i++) { const [x, y] = P(i, j); i ? oc.lineTo(x, y) : oc.moveTo(x, y); } oc.stroke(); }
  for (let i = 0; i < state.cols; i++) { oc.beginPath(); for (let j = 0; j < state.rows; j++) { const [x, y] = P(i, j); j ? oc.lineTo(x, y) : oc.moveTo(x, y); } oc.stroke(); }
  state.pts.forEach((p, i) => {
    const [x, y] = toPx(p);
    oc.fillStyle = i === state.sel ? '#ff0' : '#0ff';
    oc.beginPath(); oc.arc(x, y, 7 * (devicePixelRatio || 1), 0, Math.PI * 2); oc.fill();
  });
}

function frame(ms) {
  const t = ms / 1000;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  if (media && (media.readyState === undefined || media.readyState >= 2)) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, media);
  } else {
    drawTestContent(t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, content);
  }
  gl.useProgram(prog);
  gl.uniform1i(U.tex, 0);
  gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.bindVertexArray(vao);
  updateMesh();
  gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
  drawOverlay();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
