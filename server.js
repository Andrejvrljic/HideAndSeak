// Kleiner Server: liefert das Spiel aus und vermittelt zwischen den Spielern eines Raums.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { fileURLToPath } from 'node:url'; import { WebSocketServer } from 'ws';
const ROOT = path.dirname(fileURLToPath(import.meta.url)), PORT = +(process.env.PORT ?? 8080), OPEN = ['index.html', 'style.css', 'src', 'vendor', 'assets', 'tools/viewer.html', 'CREDITS.md'], MAX = 12;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.md': 'text/plain; charset=utf-8' };
const server = http.createServer((req, res) => {
  let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (p === '/api/health') { res.writeHead(200, { 'x-vv': '1' }).end('ok'); return; }
  const f = path.normalize(path.join(ROOT, p === '/' ? 'index.html' : p)), rel = path.relative(ROOT, f).split(path.sep).join('/');
  if (rel.startsWith('..') || !OPEN.some(o => rel === o || rel.startsWith(o + '/'))) { res.writeHead(404).end('Nicht gefunden'); return; }
  fs.stat(f, (e, s) => { if (e || !s.isFile()) { res.writeHead(404).end('Nicht gefunden'); return; } const tag = `"${s.size}-${s.mtimeMs | 0}"`; if (req.headers['if-none-match'] === tag) { res.writeHead(304).end(); return; } res.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream', 'content-length': s.size, etag: tag, 'cache-control': 'no-cache' }); if (req.method === 'HEAD') res.end(); else fs.createReadStream(f).pipe(res); });
});
const rooms = new Map(), wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16384 }); let nid = 0;
wss.on('connection', ws => {
  let room, id; ws.alive = true; ws.on('pong', () => ws.alive = true); const send = (w, m) => w.readyState === 1 && w.send(JSON.stringify(m)), all = m => { const s = JSON.stringify(m); for (const [i, c] of room.c) if (i !== id && c.ws.readyState === 1) c.ws.send(s); };
  ws.on('message', d => {
    let m; try { m = JSON.parse(d); } catch { return; } if (!m || typeof m !== 'object') return;
    if (m.t === 'join' && !room) {
      const code = String(m.code ?? '').toUpperCase().slice(0, 8); if (!/^[A-Z]{4}$/.test(code)) return send(ws, { t: 'err', msg: 'Ungültiger Code.' }); let r = rooms.get(code);
      if (!r && !m.create) return send(ws, { t: 'err', msg: 'Raum nicht gefunden. Stimmt der Code?' }); if (r && m.create) return send(ws, { t: 'err', msg: 'Code schon vergeben, bitte nochmal.' }); if (r?.c.size >= MAX) return send(ws, { t: 'err', msg: 'Der Raum ist voll.' });
      if (!r) rooms.set(code, r = { code, c: new Map() }); room = r; id = 'p' + (++nid).toString(36); send(ws, { t: 'hi', id, peers: [...r.c].map(([i, c]) => [i, c.s]) }); r.c.set(id, { ws, s: { ...(typeof m.state === 'object' ? m.state : {}) } }); all({ t: 's', id, p: r.c.get(id).s });
    } else if (room && m.t === 's' && m.p && typeof m.p === 'object') { Object.assign(room.c.get(id).s, m.p); all({ t: 's', id, p: m.p }); } else if (room && m.t === 'e') all({ t: 'e', id, m: m.m });
  });
  ws.on('close', () => { if (!room) return; room.c.delete(id); all({ t: 'bye', id }); if (!room.c.size) rooms.delete(room.code); }); ws.on('error', () => {});
});
setInterval(() => { for (const w of wss.clients) { if (!w.alive) { w.terminate(); continue; } w.alive = false; w.ping(); } }, 15000).unref();
server.listen(PORT, () => { console.log(`Verwandel-Versteck läuft: http://localhost:${server.address().port}`); for (const l of Object.values(os.networkInterfaces())) for (const a of l ?? []) if (a.family === 'IPv4' && !a.internal) console.log(`  Im gleichen WLAN:       http://${a.address}:${server.address().port}`); });
