// Display page: renders the shared mesh state onto the projector output.
// Editing happens from the phone (/control); this page only draws.
import { evalSurface, defaultState } from './mesh.js';

const canvas = document.getElementById('gl');
const hud = document.getElementById('hud');
const hudInfo = document.getElementById('hud-info');
const gl = canvas.getContext('webgl2', { antialias: false });
if (!gl) throw new Error('WebGL2 not available');

let state = defaultState();

// ---- live state from the server ----
const es = new EventSource('/events?role=display');
es.addEventListener('state', (e) => { state = JSON.parse(e.data); });
es.addEventListener('presence', (e) => {
  const p = JSON.parse(e.data);
  hudInfo.textContent = `controllers connected: ${p.controllers}`;
});
fetch('/info').then((r) => r.json()).then((i) => { hudInfo.dataset.urls = i.urls.join('  '); showUrls(); });
function showUrls() { document.getElementById('hud-urls').textContent = hudInfo.dataset.urls || ''; }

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
const uTex = gl.getUniformLocation(prog, 'tex');

// ---- mesh buffers ----
const G = 64; // render segments per axis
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
const vao = gl.createVertexArray();
gl.bindVertexArray(vao);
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
let media = null;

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

// ---- overlay for handles, shown on the projector only while `edit` is on ----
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

const toPx = ([x, y]) => [x * canvas.width, y * canvas.height];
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

// ---- local-only keys: f fullscreen, h hide help ----
addEventListener('keydown', (e) => {
  if (e.key === 'h') hud.classList.toggle('hidden');
  else if (e.key === 'f') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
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
  gl.uniform1i(uTex, 0);
  gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.bindVertexArray(vao);
  updateMesh();
  gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
  drawOverlay();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
