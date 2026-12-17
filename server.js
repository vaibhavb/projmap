// projmap server: serves the pages, holds the one shared state, fans it out over SSE.
// Zero dependencies. Run on the Mac now, on a Raspberry Pi later.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultState, validState } from './public/mesh.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUB = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT) || 8000;
const STATE_FILE = process.env.STATE_FILE || path.join(ROOT, 'state.json');
const TOKEN = process.env.TOKEN || ''; // optional: if set, POST /state needs ?token=...

let state = defaultState();
try {
  const s = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  if (validState(s)) state = s;
} catch {}

let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const tmp = STATE_FILE + '.tmp';
    fs.writeFile(tmp, JSON.stringify(state), (err) => { if (!err) fs.rename(tmp, STATE_FILE, () => {}); });
  }, 300);
}

const clients = new Set(); // { res, role }
const sse = (res, event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
const presence = () => ({ displays: [...clients].filter((c) => c.role === 'display').length, controllers: [...clients].filter((c) => c.role !== 'display').length });
const broadcast = (event, data) => clients.forEach((c) => sse(c.res, event, data));

function lanUrls() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces()))
    for (const i of list || []) if (i.family === 'IPv4' && !i.internal) out.push(`http://${i.address}:${PORT}`);
  return out;
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };

function serveStatic(req, res, pathname) {
  if (pathname === '/') pathname = '/index.html';
  if (pathname === '/control') pathname = '/control.html';
  const file = path.normalize(path.join(PUB, pathname));
  if (!file.startsWith(PUB + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404).end('not found'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'GET' && url.pathname === '/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    const client = { res, role: url.searchParams.get('role') || 'control' };
    clients.add(client);
    sse(res, 'state', state);
    broadcast('presence', presence());
    req.on('close', () => { clients.delete(client); broadcast('presence', presence()); });
    return;
  }
  if (req.method === 'GET' && url.pathname === '/info') {
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ urls: lanUrls().map((u) => u + '/control'), ...presence() }));
    return;
  }
  if (req.method === 'GET' && url.pathname === '/state') {
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(state));
    return;
  }
  if (req.method === 'POST' && url.pathname === '/state') {
    if (TOKEN && url.searchParams.get('token') !== TOKEN) { res.writeHead(401).end(); return; }
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 65536) req.destroy(); });
    req.on('end', () => {
      try {
        const s = JSON.parse(body);
        if (!validState(s)) throw new Error('invalid state');
        state = { cols: s.cols, rows: s.rows, pts: s.pts, grid: s.grid, edit: s.edit, sel: s.sel };
        broadcast('state', state);
        save();
        res.writeHead(204).end();
      } catch {
        res.writeHead(400).end('bad state');
      }
    });
    return;
  }
  if (req.method === 'GET') return serveStatic(req, res, decodeURIComponent(url.pathname));
  res.writeHead(405).end();
});

setInterval(() => clients.forEach((c) => c.res.write(': hb\n\n')), 20000);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`projmap on :${PORT}`);
  console.log('  display (open on the projector):', `http://localhost:${PORT}/`);
  lanUrls().forEach((u) => console.log('  phone remote:', u + '/control'));
});
