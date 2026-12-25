// Cloudflare: das Spiel liegt als statische Dateien bereit, jeder Raum ist ein eigenes Durable Object.
// Gleiches Protokoll wie server.js.
const MAX = 12, SIZE = 16384, IDLE = 70e3;
export default {
  async fetch(req, env) {
    const u = new URL(req.url); if (u.pathname === '/api/health') return new Response('ok', { headers: { 'x-vv': '1', 'cache-control': 'no-store' } });
    if (u.pathname === '/ws') {
      if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('WebSocket erwartet', { status: 426 }); const from = req.headers.get('origin'); if (from && new URL(from).host !== u.host) return new Response('Fremde Seite', { status: 403 });
      const code = (u.searchParams.get('code') ?? '').toUpperCase(); if (!/^[A-Z]{4}$/.test(code)) return new Response('Ungültiger Code', { status: 400 }); return env.RAUM.get(env.RAUM.idFromName(code)).fetch(req);
    } return new Response('Nicht gefunden', { status: 404 });
  },
};
export class Raum {
  constructor() { this.c = new Map(); this.n = 0; }
  fetch() {
    const [client, ws] = Object.values(new WebSocketPair()); ws.accept(); let id; const send = m => { try { ws.send(JSON.stringify(m)); } catch {} };
    const bye = () => { if (!id || !this.c.delete(id)) return; this.all(id, { t: 'bye', id }); if (!this.c.size) { clearInterval(this.timer); this.timer = null; } };
    const err = msg => { send({ t: 'err', msg }); ws.close(1000); };
    ws.addEventListener('message', e => {
      if (typeof e.data !== 'string' || e.data.length > SIZE) return; let m; try { m = JSON.parse(e.data); } catch { return; } if (!m || typeof m !== 'object') return; const me = this.c.get(id); if (me) me.t = Date.now();
      if (m.t === 'join' && !id) {
        if (!this.c.size && !m.create) return err('Raum nicht gefunden. Stimmt der Code?'); if (this.c.size && m.create) return err('Code schon vergeben, bitte nochmal.'); if (this.c.size >= MAX) return err('Der Raum ist voll.');
        id = 'p' + (++this.n).toString(36); const s = m.state && typeof m.state === 'object' ? { ...m.state } : {}; send({ t: 'hi', id, peers: [...this.c].map(([i, c]) => [i, c.s]) }); this.c.set(id, { ws, s, t: Date.now(), bye }); this.all(id, { t: 's', id, p: s });
        this.timer ??= setInterval(() => { for (const c of [...this.c.values()]) if (Date.now() - c.t > IDLE) { c.bye(); try { c.ws.close(1000); } catch {} } }, 20e3);
      } else if (me && m.t === 's' && m.p && typeof m.p === 'object') { Object.assign(me.s, m.p); this.all(id, { t: 's', id, p: m.p }); } else if (me && m.t === 'e') this.all(id, { t: 'e', id, m: m.m });
    });
    ws.addEventListener('close', bye); ws.addEventListener('error', bye); return new Response(null, { status: 101, webSocket: client });
  }
  all(not, m) { const s = JSON.stringify(m); for (const [i, c] of this.c) if (i !== not) try { c.ws.send(s); } catch {} }
}
