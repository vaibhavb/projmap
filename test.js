// node test.js : mesh math + server round trip. No dependencies.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { seedMesh, evalSurface, squareToQuad, applyH, resample, flatten, validState, defaultState } from './public/mesh.js';

// surface passes through control points and matches the homography at the center
const quad = [[.2, .2], [.8, .25], [.75, .8], [.25, .7]];
const m = seedMesh(4, 4, quad);
for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
  const p = evalSurface(m, i / 3, j / 3), q = m.pts[j * 4 + i];
  assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-9);
}
const c = evalSurface(m, .5, .5), h = applyH(squareToQuad(quad), .5, .5);
assert.ok(Math.hypot(c[0] - h[0], c[1] - h[1]) < 1e-3);
// resampling keeps the shape
const r = resample({ ...defaultState(), ...m }, 6, 6);
assert.ok(Math.hypot(evalSurface(r, .5, .5)[0] - c[0], evalSurface(r, .5, .5)[1] - c[1]) < 1e-3);
assert.equal(flatten({ ...defaultState(), ...m }).pts.length, 16);
assert.equal(validState(defaultState()), true);
assert.equal(validState({ ...defaultState(), cols: 3 }), false);
assert.equal(validState({ ...defaultState(), pts: [[NaN, 0], ...defaultState().pts.slice(1)] }), false);
console.log('mesh ok');

// server round trip
const PORT = 18000 + Math.floor(Math.random() * 1000);
const STATE_FILE = path.join(os.tmpdir(), `projmap-test-${process.pid}.json`);
const srv = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT, STATE_FILE }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((res) => srv.stdout.on('data', (d) => String(d).includes('projmap on') && res()));
const base = `http://127.0.0.1:${PORT}`;
try {
  const events = [];
  const ac = new AbortController();
  const stream = await fetch(base + '/events?role=display', { signal: ac.signal });
  (async () => { const dec = new TextDecoder(); for await (const ch of stream.body) events.push(dec.decode(ch)); })().catch(() => {});
  await new Promise((r) => setTimeout(r, 200));
  assert.ok(events.join('').includes('event: state'), 'initial state pushed');

  const next = { ...defaultState(), sel: 5, grid: false };
  next.pts[5] = [0.5, 0.5];
  let res = await fetch(base + '/state', { method: 'POST', body: JSON.stringify(next) });
  assert.equal(res.status, 204);
  await new Promise((r) => setTimeout(r, 200));
  assert.ok(events.join('').includes('"grid":false'), 'update broadcast to display');
  assert.deepEqual((await (await fetch(base + '/state')).json()).pts[5], [0.5, 0.5]);

  res = await fetch(base + '/state', { method: 'POST', body: JSON.stringify({ cols: 3 }) });
  assert.equal(res.status, 400, 'bad state rejected');
  assert.equal((await fetch(base + '/%2e%2e/server.js')).status === 200, false, 'no path traversal');
  assert.equal((await fetch(base + '/control')).status, 200);
  assert.equal((await fetch(base + '/mesh.js')).status, 200);
  const info = await (await fetch(base + '/info')).json();
  assert.equal(info.displays, 1);

  await new Promise((r) => setTimeout(r, 450)); // debounce flush
  const saved = JSON.parse((await import('node:fs')).readFileSync(STATE_FILE, 'utf8'));
  assert.equal(saved.sel, 5, 'persisted to disk');
  ac.abort();
  console.log('server ok');
} finally {
  srv.kill();
  try { (await import('node:fs')).unlinkSync(STATE_FILE); } catch {}
}
