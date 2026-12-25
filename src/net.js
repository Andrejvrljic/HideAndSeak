// Verbindungen. Alle Wege bieten dieselbe Schnittstelle ("Bus"):
//   me, peers: Map(id -> Zustand), set(patch), emit(msg), on(typ, fn), close()
// set() ist absolut und darf Pakete verlieren, emit() ist zuverlaessig und geordnet.
//  1. WebSocket  - eigener Server (node server.js) oder Cloudflare (cloudflare/worker.js)
//  2. Claude-Raum - Seite als Artifact auf claude.ai
//  3. WebRTC     - rein statisches Hosting (z. B. GitHub Pages), Vermittlung ueber PeerJS
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), b => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[b % 24]).join('');
const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => (b % 36).toString(36)).join('');

class Bus {
  constructor() { this.peers = new Map(); this.h = {}; this.state = {}; }
  on(t, f) { (this.h[t] ??= []).push(f); return this; }
  fire(t, ...a) { for (const f of this.h[t] ?? []) try { f(...a); } catch (e) { console.error(e); } }
  recvState(id, patch) { if (!patch || typeof patch !== 'object') return; const isNew = !this.peers.has(id), s = { ...this.peers.get(id), ...patch }; this.peers.set(id, s); if (isNew) this.fire('join', id, s); this.fire('state', id, patch, s); }
  drop(id) { if (!this.peers.has(id)) return; const s = this.peers.get(id); this.peers.delete(id); this.fire('leave', id, s); }
}

export class WsBus extends Bus {
  static async open(code, create, state) {
    const b = new WsBus(); b.state = state; b.ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws?code=' + code);
    await new Promise((ok, no) => { const t = setTimeout(() => no(new Error('Server antwortet nicht.')), 6000); b.ws.onopen = () => b.raw({ t: 'join', code, create, state }); b.ws.onerror = () => no(new Error('Keine Verbindung zum Server.'));
      b.ws.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'err') { clearTimeout(t); no(new Error(m.msg)); } if (m.t === 'hi') { clearTimeout(t); b.me = m.id; for (const [i, s] of m.peers) b.peers.set(i, s); b.ws.onmessage = x => b.recv(JSON.parse(x.data)); b.ws.onclose = () => b.fire('lost'); ok(); } }; });
    b.ka = setInterval(() => b.raw({ t: 'p' }), 20000);   // haelt die Leitung in der Lobby offen
    return b;
  }
  raw(m) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  recv(m) { if (m.t === 's') this.recvState(m.id, m.p); else if (m.t === 'e') this.fire('msg', m.id, m.m); else if (m.t === 'bye') this.drop(m.id); }
  set(p) { Object.assign(this.state, p); this.raw({ t: 's', p }); }
  emit(m) { this.raw({ t: 'e', m }); }
  close() { clearInterval(this.ka); this.ws.onclose = null; this.ws.close(); }
}

/** Claude-Artifact: Anwesenheit traegt Zustand UND die letzten Ereignisse (so darf jeder Gast mitspielen). */
export class RoomBus extends Bus {
  static async open(code, create, state) {
    const room = await window.claude.use('room'); if (!room) throw new Error('Hier ist kein Mehrspieler-Raum verfügbar.');
    const b = new RoomBus(); b.room = await room.join('vv-' + code.toLowerCase()); b.ev = []; b.seq = 0; b.seen = new Map(); b.state = { ...state, j: Date.now() };
    await b.room.presence({ s: b.state, ev: [] }); await new Promise(r => setTimeout(r, 1800)); const mine = () => b.room.peers().find(p => p.sameTab); for (let i = 0; i < 40 && !mine(); i++) await new Promise(r => setTimeout(r, 150)); b.me = mine()?.peer ?? rid();
    const others = b.room.peers().filter(p => !p.sameTab && p.presence?.s); if (!create && !others.length) { b.room.leave(); throw new Error('Raum nicht gefunden. Stimmt der Code?'); }
    for (const p of others) { b.peers.set(p.peer, p.presence.s); b.seen.set(p.peer, Math.max(0, ...(p.presence.ev ?? []).map(e => e[0]))); }
    b.off = b.room.onPeers(c => { for (const p of [...c.joined, ...c.updated]) if (!p.sameTab && p.presence?.s) { b.recvState(p.peer, p.presence.s); let last = b.seen.get(p.peer) ?? 0; for (const [n, m] of p.presence.ev ?? []) if (n > last) { last = n; b.fire('msg', p.peer, m); } b.seen.set(p.peer, last); } for (const p of c.left) if (!p.sameTab) b.drop(p.peer); }, () => b.fire('lost')); return b;
  }
  push(o) { this.room.presence(o).catch(() => {}); }
  set(p) { Object.assign(this.state, p); this.push({ s: { ...this.state } }); }
  emit(m) { this.ev = [...this.ev.slice(-7), [++this.seq, m]]; this.push({ s: { ...this.state }, ev: this.ev }); }
  close() { this.off?.(); this.room.leave().catch(() => {}); }
}

/** WebRTC ueber PeerJS: Ersteller ist Verteiler fuer alle. */
export class PeerBus extends Bus {
  static async lib() { if (!window.Peer) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/peerjs.min.js'; s.onload = ok; s.onerror = () => no(new Error('PeerJS fehlt')); document.head.append(s); }); }
  static async open(code, create, state) {
    await PeerBus.lib(); const b = new PeerBus(); b.state = state; const hid = 'verwandel-versteck-' + code.toLowerCase(), opt = window.PEER_OPTIONS ?? {}; b.links = new Map(); b.host = create;
    await new Promise((ok, no) => { const p = b.peer = create ? new window.Peer(hid, opt) : new window.Peer(opt), t = setTimeout(() => no(new Error('Zeitüberschreitung beim Verbinden.')), 15000), fail = m => { clearTimeout(t); p.destroy(); no(new Error(m)); };
      p.on('error', e => { if (b.me) return e.type === 'network' || e.type === 'disconnected' ? null : console.warn(e); fail(e.type === 'peer-unavailable' ? 'Raum nicht gefunden. Stimmt der Code?' : e.type === 'unavailable-id' ? 'Code schon vergeben, bitte nochmal.' : 'Verbindung fehlgeschlagen (' + e.type + ').'); }); p.on('disconnected', () => { if (!p.destroyed) setTimeout(() => !p.destroyed && p.reconnect(), 1500); });
      p.on('open', id => { if (create) { clearTimeout(t); b.me = id; ok(); } else { const c = p.connect(hid, { reliable: true }), f = p.connect(hid, { reliable: false, label: 'fast', serialization: 'json' }); b.c = c; b.f = f; c.on('open', () => c.send({ t: 'join', state })); c.on('data', m => { if (m.t === 'hi') { clearTimeout(t); b.me = id; for (const [i, s] of m.peers) b.peers.set(i, s); ok(); } else b.recv(m); }); f.on('data', m => b.recv(m)); c.on('close', () => b.fire('lost')); } });
      if (create) p.on('connection', c => { if (c.label === 'fast') { c.on('open', () => { const l = b.links.get(c.peer) ?? {}; l.f = c; b.links.set(c.peer, l); }); c.on('data', m => b.relay(c.peer, m, true)); return; }
        c.on('data', m => { if (m.t === 'join') { const l = b.links.get(c.peer) ?? {}; l.c = c; b.links.set(c.peer, l); c.send({ t: 'hi', peers: [[b.me, b.state], ...b.peers] }); b.recvState(c.peer, m.state); b.fan({ t: 's', id: c.peer, p: m.state }, c.peer); } else b.relay(c.peer, m); }); const bye = () => { if (!b.links.delete(c.peer)) return; b.drop(c.peer); b.fan({ t: 'bye', id: c.peer }); }; c.on('close', bye); c.on('iceStateChanged', s => /failed|closed/.test(s) && bye()); }); });
    addEventListener('pagehide', () => b.peer?.destroy()); return b;
  }
  fan(m, except, fast) { for (const [i, l] of this.links) if (i !== except) { const c = fast && l.f?.open ? l.f : l.c; if (c?.open) c.send(m); } }
  relay(id, m, fast) { if (m.t === 's') { this.recvState(id, m.p); this.fan({ t: 's', id, p: m.p }, id, fast); } else if (m.t === 'e') { this.fire('msg', id, m.m); this.fan({ t: 'e', id, m: m.m }, id); } }
  recv(m) { if (m.t === 's') this.recvState(m.id, m.p); else if (m.t === 'e') this.fire('msg', m.id, m.m); else if (m.t === 'bye') this.drop(m.id); }
  set(p) { Object.assign(this.state, p); const fast = 'q' in p && Object.keys(p).length === 1; if (this.host) this.fan({ t: 's', id: this.me, p }, null, fast); else { const c = fast && this.f?.open ? this.f : this.c; if (c?.open) c.send({ t: 's', p }); } }
  emit(m) { if (this.host) this.fan({ t: 'e', id: this.me, m }); else if (this.c?.open) this.c.send({ t: 'e', m }); }
  close() { this.peer?.destroy(); }
}

/** Uebungsmodus ohne Netz */
export class SoloBus extends Bus { constructor(state) { super(); this.me = 'ich'; this.state = state; } set(p) { Object.assign(this.state, p); } emit() {} close() {} }

let mode;
export async function transport() {
  if (mode) return mode; if (window.claude?.use) { const r = await Promise.race([window.claude.use('room').catch(() => null), new Promise(r => setTimeout(r, 8000, null))]); return mode = r ? 'room' : 'none'; }
  try { if ((await fetch('api/health', { cache: 'no-store' })).headers.get('x-vv') === '1') return mode = 'ws'; } catch {} return mode = 'peer';
}
export async function connect(code, create, state) { const m = await transport(); if (m === 'none') throw new Error('Mehrspieler ist in dieser Ansicht nicht verfügbar.'); return (m === 'ws' ? WsBus : m === 'room' ? RoomBus : PeerBus).open(code, create, state); }
