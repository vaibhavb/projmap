// projmap: single-surface corner-pin projection mapping in WebGL.
// Content -> texture -> warped by a homography onto a draggable quad.

const canvas = document.getElementById('gl');
const hud = document.getElementById('hud');
const gl = canvas.getContext('webgl2', { antialias: false });
if (!gl) throw new Error('WebGL2 not available');

const STORE = 'projmap.corners.v1';
const state = { edit: true, grid: true, sel: 0, drag: -1, corners: loadCorners() };

// ---- corners (normalized 0..1 of canvas; order TL, TR, BR, BL) ----
function defaultCorners() {
  return [[0.2, 0.2], [0.8, 0.2], [0.8, 0.8], [0.2, 0.8]];
}
function loadCorners() {
  try {
    const c = JSON.parse(localStorage.getItem(STORE));
    if (Array.isArray(c) && c.length === 4) return c;
  } catch {}
  return defaultCorners();
}
const saveCorners = () => localStorage.setItem(STORE, JSON.stringify(state.corners));

// ---- homography: unit square -> quad (Heckbert), then invert ----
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
  return [a, b, c, d, e, f, g, h, 1]; // row-major 3x3
}
function invert3(m) {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C;
  const k = 1 / det;
  // return column-major for GLSL mat3
  return [
    A * k, B * k, C * k,
    -(b * i - c * h) * k, (a * i - c * g) * k, -(a * h - b * g) * k,
    (b * f - c * e) * k, -(a * f - c * d) * k, (a * e - b * d) * k,
  ];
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
in vec2 pos; out vec2 px;
uniform vec2 res;
void main(){ px = (pos*0.5+0.5)*vec2(1.,-1.)+vec2(0.,1.); px *= res; gl_Position = vec4(pos,0.,1.); }`;

// Pixel -> inverse homography -> uv. Outside the unit square = masked out.
const FS = `#version 300 es
precision highp float;
in vec2 px; out vec4 o;
uniform vec2 res; uniform mat3 inv; uniform sampler2D tex;
void main(){
  vec3 p = inv * vec3(px / res, 1.);
  vec2 uv = p.xy / p.z;
  if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) { o = vec4(0.,0.,0.,1.); return; }
  o = texture(tex, uv);
}`;

const prog = program(VS, FS);
const loc = (n) => gl.getUniformLocation(prog, n);
const U = { res: loc('res'), inv: loc('inv'), tex: loc('tex') };

const vao = gl.createVertexArray();
gl.bindVertexArray(vao);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
const aPos = gl.getAttribLocation(prog, 'pos');
gl.enableVertexAttribArray(aPos);
gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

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
  state.corners.forEach((c, i) => {
    const d = Math.hypot((c[0] - px) * canvas.width, (c[1] - py) * canvas.height);
    if (d < bd) { bd = d; best = i; }
  });
  if (bd < HIT * (devicePixelRatio || 1) * 2) { state.drag = best; state.sel = best; canvas.setPointerCapture(e.pointerId); }
});
canvas.addEventListener('pointermove', (e) => {
  if (state.drag < 0) return;
  const [px, py] = pointer(e);
  state.corners[state.drag] = [Math.min(1, Math.max(0, px)), Math.min(1, Math.max(0, py))];
});
canvas.addEventListener('pointerup', () => { if (state.drag >= 0) { state.drag = -1; saveCorners(); } });

addEventListener('keydown', (e) => {
  const k = e.key;
  if (k >= '1' && k <= '4') state.sel = +k - 1;
  else if (k === 'e') state.edit = !state.edit;
  else if (k === 'g') state.grid = !state.grid;
  else if (k === 'h') hud.classList.toggle('hidden');
  else if (k === 'r') { state.corners = defaultCorners(); saveCorners(); }
  else if (k === 'f') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  else if (k.startsWith('Arrow')) {
    const step = (e.shiftKey ? 10 : 1);
    const c = state.corners[state.sel];
    if (k === 'ArrowLeft') c[0] -= step / canvas.width;
    if (k === 'ArrowRight') c[0] += step / canvas.width;
    if (k === 'ArrowUp') c[1] -= step / canvas.height;
    if (k === 'ArrowDown') c[1] += step / canvas.height;
    saveCorners(); e.preventDefault();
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
  const pts = state.corners.map(toPx);
  oc.strokeStyle = '#0ff'; oc.lineWidth = 2; oc.beginPath();
  pts.forEach(([x, y], i) => (i ? oc.lineTo(x, y) : oc.moveTo(x, y)));
  oc.closePath(); oc.stroke();
  pts.forEach(([x, y], i) => {
    oc.fillStyle = i === state.sel ? '#ff0' : '#0ff';
    oc.beginPath(); oc.arc(x, y, 9 * (devicePixelRatio || 1), 0, Math.PI * 2); oc.fill();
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

  const m = squareToQuad(state.corners);
  gl.useProgram(prog);
  gl.uniform2f(U.res, 1, 1); // px is passed in normalized units below
  gl.uniformMatrix3fv(U.inv, false, invert3(m));
  gl.uniform1i(U.tex, 0);
  gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.bindVertexArray(vao);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

  drawOverlay();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
