// Phone remote: edits the shared mesh over the LAN. The display page renders it.
import { defaultState, resample, flatten, seedMesh } from './mesh.js';

const fmt = (b) => (b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB');

const $ = (id) => document.getElementById(id);
const pad = $('pad'), ctx = pad.getContext('2d');
const token = new URLSearchParams(location.search).get('token');
const ASPECT = 16 / 9;

let state = defaultState();
let dragging = false;
let lib = [];
let step = 4; // nudge size in projector pixels (assumes a 1920x1080 output)

// ---- server link ----
const es = new EventSource('/events?role=control');
es.addEventListener('state', (e) => { if (!dragging) { state = JSON.parse(e.data); draw(); syncButtons(); renderContent(); } });
es.addEventListener('library', (e) => { lib = JSON.parse(e.data); renderContent(); });
es.addEventListener('presence', (e) => {
  const p = JSON.parse(e.data);
  $('dot').classList.toggle('ok', p.displays > 0);
  $('status').textContent = p.displays > 0 ? 'projector connected' : 'no projector page open';
});
es.onerror = () => { $('dot').classList.remove('ok'); $('status').textContent = 'reconnecting…'; };

let sendTimer = null, dirty = false;
function push() {
  dirty = true;
  if (sendTimer) return;
  sendTimer = setTimeout(() => {
    sendTimer = null;
    if (!dirty) return;
    dirty = false;
    fetch('/state' + (token ? `?token=${encodeURIComponent(token)}` : ''), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(state), keepalive: true,
    }).catch(() => {});
  }, 33);
}
const commit = (next) => { state = next; draw(); syncButtons(); push(); };

// ---- drawing: a 16:9 mini-map of the projector output ----
function frameRect() {
  const w = pad.clientWidth, h = pad.clientHeight;
  let fw = w - 16, fh = fw / ASPECT;
  if (fh > h - 16) { fh = h - 16; fw = fh * ASPECT; }
  return { x: (w - fw) / 2, y: (h - fh) / 2, w: fw, h: fh };
}
function fit() {
  const dpr = devicePixelRatio || 1;
  pad.width = Math.round(pad.clientWidth * dpr);
  pad.height = Math.round(pad.clientHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  draw();
}
addEventListener('resize', fit);
const toPad = (p, r) => [r.x + p[0] * r.w, r.y + p[1] * r.h];

function draw() {
  const r = frameRect();
  ctx.clearRect(0, 0, pad.clientWidth, pad.clientHeight);
  ctx.strokeStyle = '#30363d'; ctx.lineWidth = 1; ctx.strokeRect(r.x, r.y, r.w, r.h);
  const P = (i, j) => toPad(state.pts[j * state.cols + i], r);
  ctx.strokeStyle = '#2dd4bf'; ctx.lineWidth = 1.5;
  for (let j = 0; j < state.rows; j++) { ctx.beginPath(); for (let i = 0; i < state.cols; i++) { const [x, y] = P(i, j); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); }
  for (let i = 0; i < state.cols; i++) { ctx.beginPath(); for (let j = 0; j < state.rows; j++) { const [x, y] = P(i, j); j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); }
  state.pts.forEach((p, i) => {
    const [x, y] = toPad(p, r);
    ctx.fillStyle = i === state.sel ? '#facc15' : '#2dd4bf';
    ctx.beginPath(); ctx.arc(x, y, i === state.sel ? 9 : 6, 0, Math.PI * 2); ctx.fill();
  });
  $('sel').textContent = `point ${state.sel % state.cols + 1},${Math.floor(state.sel / state.cols) + 1} of ${state.cols}×${state.rows}`;
}

// ---- touch: pick the nearest point, then move it by the finger's *movement* (no jump, no finger covering it) ----
let last = null;
pad.addEventListener('pointerdown', (e) => {
  const r = frameRect(), b = pad.getBoundingClientRect();
  const x = e.clientX - b.left, y = e.clientY - b.top;
  let best = -1, bd = Infinity;
  state.pts.forEach((p, i) => { const [px, py] = toPad(p, r); const d = Math.hypot(px - x, py - y); if (d < bd) { bd = d; best = i; } });
  if (best < 0 || bd > 90) return;
  state.sel = best; dragging = true; last = [x, y];
  pad.setPointerCapture(e.pointerId); draw(); push();
});
pad.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const r = frameRect(), b = pad.getBoundingClientRect();
  const x = e.clientX - b.left, y = e.clientY - b.top;
  const p = state.pts[state.sel];
  p[0] = Math.min(1, Math.max(0, p[0] + (x - last[0]) / r.w));
  p[1] = Math.min(1, Math.max(0, p[1] + (y - last[1]) / r.h));
  last = [x, y]; draw(); push();
});
const endDrag = () => { dragging = false; last = null; };
pad.addEventListener('pointerup', endDrag);
pad.addEventListener('pointercancel', endDrag);

// ---- buttons ----
function nudge(dx, dy) {
  const p = state.pts[state.sel];
  p[0] = Math.min(1, Math.max(0, p[0] + dx * step / 1920));
  p[1] = Math.min(1, Math.max(0, p[1] + dy * step / 1080));
  draw(); push();
}
document.querySelectorAll('[data-n]').forEach((b) => {
  const [dx, dy] = b.dataset.n.split(',').map(Number);
  let hold = null, rep = null;
  const stop = () => { clearTimeout(hold); clearInterval(rep); };
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); nudge(dx, dy); hold = setTimeout(() => { rep = setInterval(() => nudge(dx, dy), 60); }, 350); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => b.addEventListener(ev, stop));
});
document.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => {
  step = Number(b.dataset.step);
  document.querySelectorAll('[data-step]').forEach((x) => x.classList.toggle('on', x === b));
}));
$('prev').onclick = () => commit({ ...state, sel: (state.sel + state.pts.length - 1) % state.pts.length });
$('next').onclick = () => commit({ ...state, sel: (state.sel + 1) % state.pts.length });
$('more').onclick = () => { if (state.cols < 9) commit(resample(state, state.cols + 1, state.rows + 1)); };
$('less').onclick = () => { if (state.cols > 2) commit(resample(state, state.cols - 1, state.rows - 1)); };
$('flat').onclick = () => commit(flatten(state));
$('grid').onclick = () => commit({ ...state, grid: !state.grid });
$('edit').onclick = () => commit({ ...state, edit: !state.edit });
$('done').onclick = () => commit({ ...state, edit: false, grid: false }); // hide handles, grid and the on-screen help
$('reset').onclick = () => { if (confirm('Reset the mesh to a 4×4 grid?')) commit({ ...state, ...seedMesh(4, 4), sel: 0 }); };

function syncButtons() {
  $('grid').classList.toggle('on', state.grid);
  $('edit').classList.toggle('on', state.edit);
}
fit(); syncButtons();


// ---- tabs ----
function showTab(name) {
  $('p-mesh').hidden = name !== 'mesh';
  $('p-content').hidden = name !== 'content';
  $('p-view').hidden = name !== 'view';
  $('view').src = name === 'view' ? '/?preview=1' : 'about:blank'; // only run the preview while it's open
  $('tab-view').classList.toggle('on', name === 'view');
  $('tab-mesh').classList.toggle('on', name === 'mesh');
  $('tab-content').classList.toggle('on', name === 'content');
  if (name === 'mesh') fit();
}
$('tab-mesh').onclick = () => showTab('mesh');
$('tab-content').onclick = () => showTab('content');
$('tab-view').onclick = () => showTab('view');

// ---- content picker ----
const withToken = (u) => u + (token ? (u.includes('?') ? '&' : '?') + 'token=' + encodeURIComponent(token) : '');
const setContent = (c) => commit({ ...state, content: { audio: state.content.audio, ...c } });

function renderContent() {
  const c = state.content;
  const isDark = c.kind === 'pattern' && /^mystic.*-dark$/.test(c.id), baseId = c.kind === 'pattern' ? c.id.replace(/-dark$/, '') : '';
  document.querySelectorAll('[data-p]').forEach((b) => b.classList.toggle('on', c.kind === 'pattern' && (b.dataset.p === c.id || (b.dataset.p.startsWith('mystic') && b.dataset.p === baseId))));
  $('dark').classList.toggle('on', isDark);
  if (c.kind === 'color') $('color').value = c.hex;
  $('audio').textContent = c.audio ? 'Audio on' : 'Audio off';
  $('audio').classList.toggle('on', c.audio);
  const box = $('lib');
  box.replaceChildren(...lib.map((f) => {
    const row = document.createElement('div');
    row.className = 'item' + (c.kind === 'file' && c.name === f.name ? ' on' : '');
    const pick = document.createElement('button');
    pick.className = 'pick';
    const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = (f.type === 'video' ? '🎞 ' : '🖼 ') + f.name;
    const sz = document.createElement('span'); sz.className = 'sz'; sz.textContent = fmt(f.size);
    pick.append(nm, sz);
    pick.onclick = () => setContent({ kind: 'file', name: f.name });
    const x = document.createElement('button'); x.className = 'x'; x.textContent = '✕';
    x.onclick = async () => {
      if (!confirm(`Delete ${f.name}?`)) return;
      const r = await fetch(withToken('/api/content/' + encodeURIComponent(f.name)), { method: 'DELETE' });
      if (!r.ok) $('msg').textContent = 'Delete failed (' + r.status + ')';
    };
    row.append(pick, x);
    return row;
  }));
  if (!lib.length) { const e = document.createElement('div'); e.className = 'sz'; e.style.color = 'var(--mut)'; e.textContent = 'No files yet. Upload a video or image.'; box.append(e); }
}
const dark = () => state.content.kind === 'pattern' && /^mystic.*-dark$/.test(state.content.id);
document.querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => setContent({ kind: 'pattern', id: b.dataset.p + (b.dataset.p.startsWith('mystic') && dark() ? '-dark' : '') })));
$('dark').onclick = () => { const c = state.content; if (c.kind !== 'pattern' || !c.id.startsWith('mystic')) return setContent({ kind: 'pattern', id: 'mystic-dark' }); setContent({ kind: 'pattern', id: dark() ? c.id.replace(/-dark$/, '') : c.id + '-dark' }); };
let colorTimer = null;
$('color').oninput = (e) => { clearTimeout(colorTimer); colorTimer = setTimeout(() => setContent({ kind: 'color', hex: e.target.value }), 40); };
$('audio').onclick = () => commit({ ...state, content: { ...state.content, audio: !state.content.audio } });

// upload one file at a time with progress (XHR gives upload progress; fetch does not)
function uploadOne(file) {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', withToken('/api/content?name=' + encodeURIComponent(file.name)));
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) $('prog').firstElementChild.style.width = (100 * e.loaded / e.total) + '%'; };
    xhr.onload = () => resolve(xhr.status === 201 ? JSON.parse(xhr.responseText).name : (($('msg').textContent = `${file.name}: ${xhr.status === 415 ? 'unsupported type' : 'failed (' + xhr.status + ')'}`), null));
    xhr.onerror = () => { $('msg').textContent = `${file.name}: network error`; resolve(null); };
    xhr.send(file);
  });
}
$('upload').onclick = () => $('file').click();
$('file').onchange = async (e) => {
  const files = [...e.target.files]; e.target.value = '';
  $('prog').hidden = false; $('msg').textContent = '';
  let last = null;
  for (const [i, f] of files.entries()) {
    $('msg').textContent = `Uploading ${i + 1}/${files.length}: ${f.name} (${fmt(f.size)})`;
    $('prog').firstElementChild.style.width = '0';
    last = (await uploadOne(f)) || last;
  }
  $('prog').hidden = true;
  if (last) { $('msg').textContent = 'Uploaded. Tap a file to play it.'; setContent({ kind: 'file', name: last }); }
};
renderContent();
