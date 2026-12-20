// projmap server: serves the pages, holds the one shared state, fans it out over SSE.
// Zero dependencies. Run on the Mac now, on a Raspberry Pi later.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { defaultState, defaultContent, validState } from './public/mesh.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUB = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT) || 8000;
const STATE_FILE = process.env.STATE_FILE || path.join(ROOT, 'state.json');
const TOKEN = process.env.TOKEN || ''; // optional: if set, writes (state, upload, delete) need ?token=...
const CONTENT_DIR = process.env.CONTENT_DIR || path.join(ROOT, 'content');
const MAX_UPLOAD = (Number(process.env.MAX_UPLOAD_MB) || 1024) * 1024 * 1024;
fs.mkdirSync(CONTENT_DIR, { recursive: true });
const MEDIA = { '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp' };
const authed = (url) => !TOKEN || url.searchParams.get('token') === TOKEN;

let state = defaultState();
try {
  const s = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  if (validState(s)) state = { ...s, content: s.content ?? defaultContent() };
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
const presence = () => ({ displays: [...clients].filter((c) => c.role === 'display').length, controllers: [...clients].filter((c) => c.role !== 'display' && c.role !== 'preview').length }); // 'preview' = the phone's embedded view, not a real display or controller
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

function cleanName(raw) {
  return path.basename(String(raw || '')).normalize('NFC').replace(/[^\w.\- ()]/g, '_').replace(/^\.+/, '').slice(0, 100);
}
function library() {
  return fs.readdirSync(CONTENT_DIR)
    .filter((n) => !n.startsWith('.') && MEDIA[path.extname(n).toLowerCase()])
    .map((name) => { const st = fs.statSync(path.join(CONTENT_DIR, name)); return { name, size: st.size, mtime: st.mtimeMs, type: MEDIA[path.extname(name).toLowerCase()].split('/')[0] }; })
    .sort((a, b) => b.mtime - a.mtime);
}
const json = (res, code, obj) => res.writeHead(code, { 'Content-Type': 'application/json' }).end(JSON.stringify(obj));

// Static file with Range support (video seeking/looping needs it).
function sendFile(req, res, file, type) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404).end('not found'); return; }
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    let start = 0, end = st.size - 1, code = 200;
    const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' };
    if (m && (m[1] || m[2])) {
      if (m[1]) { start = Number(m[1]); if (m[2]) end = Math.min(Number(m[2]), end); }
      else { start = Math.max(0, st.size - Number(m[2])); }
      if (start > end || start >= st.size) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }).end(); return; }
      code = 206; headers['Content-Range'] = `bytes ${start}-${end}/${st.size}`;
    }
    headers['Content-Length'] = end - start + 1;
    res.writeHead(code, headers);
    fs.createReadStream(file, { start, end }).on('error', () => res.destroy()).pipe(res);
  });
}

function handleUpload(req, res, url) {
  const name0 = cleanName(url.searchParams.get('name'));
  const ext = path.extname(name0).toLowerCase();
  if (!name0 || !MEDIA[ext]) return json(res, 415, { error: 'unsupported file type' });
  if (Number(req.headers['content-length']) > MAX_UPLOAD) return json(res, 413, { error: 'too large' });
  let name = name0, n = 0;
  const base = name0.slice(0, name0.length - ext.length);
  while (fs.existsSync(path.join(CONTENT_DIR, name))) name = `${base}-${++n}${ext}`;
  const dest = path.join(CONTENT_DIR, name), tmp = dest + '.part';
  let size = 0;
  const limit = new Transform({ transform(chunk, _e, cb) { size += chunk.length; size > MAX_UPLOAD ? cb(new Error('too large')) : cb(null, chunk); } });
  pipeline(req, limit, fs.createWriteStream(tmp))
    .then(() => { fs.renameSync(tmp, dest); broadcast('library', library()); json(res, 201, { name }); })
    .catch(() => { fs.rm(tmp, { force: true }, () => {}); if (!res.headersSent) json(res, 400, { error: 'upload failed' }); });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api/content') {
    if (req.method === 'GET') return json(res, 200, library());
    if (req.method === 'POST') return authed(url) ? handleUpload(req, res, url) : json(res, 401, { error: 'token required' });
  }
  if (url.pathname.startsWith('/api/content/') && req.method === 'DELETE') {
    if (!authed(url)) return json(res, 401, { error: 'token required' });
    const name = decodeURIComponent(url.pathname.slice('/api/content/'.length));
    if (name !== cleanName(name) || !MEDIA[path.extname(name).toLowerCase()]) return json(res, 400, { error: 'bad name' });
    fs.rm(path.join(CONTENT_DIR, name), { force: true }, () => {
      if (state.content.kind === 'file' && state.content.name === name) { state = { ...state, content: defaultContent() }; broadcast('state', state); save(); }
      broadcast('library', library());
      json(res, 200, library());
    });
    return;
  }
  if (req.method === 'GET' && url.pathname.startsWith('/content/')) {
    const name = decodeURIComponent(url.pathname.slice('/content/'.length));
    if (name !== cleanName(name) || !MEDIA[path.extname(name).toLowerCase()]) { res.writeHead(404).end(); return; }
    return sendFile(req, res, path.join(CONTENT_DIR, name), MEDIA[path.extname(name).toLowerCase()]);
  }
  if (req.method === 'GET' && url.pathname === '/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    const client = { res, role: url.searchParams.get('role') || 'control' };
    clients.add(client);
    sse(res, 'state', state);
    sse(res, 'library', library());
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
    if (!authed(url)) { res.writeHead(401).end(); return; }
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 65536) req.destroy(); });
    req.on('end', () => {
      try {
        const s = JSON.parse(body);
        if (!validState(s)) throw new Error('invalid state');
        state = { cols: s.cols, rows: s.rows, pts: s.pts, grid: s.grid, edit: s.edit, sel: s.sel, content: s.content ?? state.content };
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
