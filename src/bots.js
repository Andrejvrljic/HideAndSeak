// Computergegner fuer eine echte Runde ohne Mitspieler: Wegenetz, Verstecken, Suchen.
// Bots benutzen dieselbe Physik und dieselben Regeln wie Menschen. Der Sucher-Bot weiss nicht, wo jemand steckt:
// er laeuft Runden, sieht nur in Blickrichtung und ohne Hindernis, hoert Pfeifen ungenau und greift auch mal daneben.
import * as THREE from 'three';
import { Body } from './physics.js';
const V3 = THREE.Vector3, DOWN = new V3(0, -1, 0), C = .4, a = new V3(), b = new V3(), rnd = (x, y) => x + Math.random() * (y - x), rd = x => Math.round(x * 100) / 100, turn = (f, to, k) => f + Math.atan2(Math.sin(to - f), Math.cos(to - f)) * Math.min(1, k);

export const BOTS = [['Kim', 'Female_Adult_01'], ['Alex', 'Male_Adult_08'], ['Robin', 'Female_Adult_05'], ['Toni', 'Male_Adult_14'], ['Sam', 'Female_Adult_08']];
/** go/run: Tempo, eye: Misstrauen pro Sekunde, ear: Hoerfehler in Metern, hear: reagiert auf Pfeifen, miss: Fehlgriffe, pipe: Pfeifabstand, move: Platzwechsel */
export const LEVELS = {
  leicht: { go: 2.9, run: 3.7, eye: .085, ear: 4.2, hear: .5, miss: .12, pipe: 25, move: 0, wait: 1 },
  mittel: { go: 3.5, run: 4.2, eye: .11, ear: 3.2, hear: .65, miss: .08, pipe: 35, move: .3, wait: .6 },
  schwer: { go: 4.2, run: 4.7, eye: .22, ear: 2, hear: .9, miss: .04, pipe: 45, move: .6, wait: .35 },
};

/** Begehbare Flaeche als Raster, von den Startpunkten aus geflutet */
export class Nav {
  constructor(W) { this.W = W; this.nodes = []; this.col = new Map(); }
  static async build(W, say) {
    const N = new Nav(W), J = W.J, q = N.nodes, lo = J.probe.lo, hi = J.probe.hi; let t = performance.now();
    for (const s of [...W.spawns.seeker, ...W.spawns.hider]) { const x = Math.round(s[0] / C), z = Math.round(s[2] / C); for (const [i, k] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) if (N.add(x + i, z + k, s[1])) break; }
    for (let i = 0; i < q.length && q.length < 14000; i++) {
      const n = q[i]; if (n.x < lo[0] - .5 || n.x > hi[0] + .5 || n.z < lo[2] - .5 || n.z > hi[2] + .5) continue;
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (dx || dz) { const m = N.at(n.ix + dx, n.iz + dz, n.y, .5) ?? N.add(n.ix + dx, n.iz + dz, n.y); if (m && N.step(n, m)) n.nb.push(m.i); }
      if (i % 40 === 0 && performance.now() - t > 30) { say?.(); await new Promise(r => setTimeout(r)); t = performance.now(); }
    } return N;
  }
  /** Leicht versetzt, damit der Strahl nie genau durch die Fuge zweier Bodenplatten faellt */
  floor(x, y, z) { for (const o of [.013, -.021]) { const h = this.W.ray(a.set(x + o, y + .75, z + o * 1.3), DOWN, 1.35); if (h && Math.abs(h.normal.y) > .6) return h.point.y; } return null; }
  at(ix, iz, y, tol = .7) { let r = null; for (const n of this.col.get(ix * 4096 + iz) ?? []) if (Math.abs(n.y - y) < (r ? Math.abs(r.y - y) : tol)) r = n; return r; }
  add(ix, iz, y0) {
    const x = ix * C, z = iz * C, y = this.floor(x, y0, z); if (y == null || Math.abs(y - y0) > .5 || y < (this.W.J.seaZ ?? -1e9)) return null; const o = this.probe ??= new Body(); o.pos.set(x, y, z); if (!o.fits(this.W, null)) { o.pos.y += .2; if (!o.fits(this.W, null)) return null; }     // zweiter Versuch: direkt vor Bordstein oder Stufe
    const n = { i: this.nodes.length, ix, iz, x, y, z, nb: [], t: 0 }, k = ix * 4096 + iz; this.nodes.push(n); this.col.has(k) ? this.col.get(k).push(n) : this.col.set(k, [n]); return n;
  }
  /** Rampe und Treppe ja, hohe Kante nein */
  step(n, m) { const y = this.floor((n.x + m.x) / 2, Math.max(n.y, m.y) - .1, (n.z + m.z) / 2); return y != null && Math.abs(y - n.y) < .3 && Math.abs(m.y - y) < .3; }
  near(p, r = 3) { const ix = Math.round(p.x / C), iz = Math.round(p.z / C); let g = null, d = 1e9; for (let i = -r; i <= r; i++) for (let k = -r; k <= r; k++) { const n = this.at(ix + i, iz + k, p.y, 1.1); if (!n || !n.nb.length) continue; const e = Math.hypot(n.x - p.x, n.z - p.z) + Math.abs(n.y - p.y); if (e < d) { d = e; g = n; } } return g; }
  /** Freie gerade Linie auf dem Raster */
  line(p, m) { const L = Math.hypot(m.x - p.x, m.z - p.z), s = Math.ceil(L / .2); let y = p.y; for (let i = 1; i <= s; i++) { const n = this.at(Math.round((p.x + (m.x - p.x) * i / s) / C), Math.round((p.z + (m.z - p.z) * i / s) / C), y, .45); if (!n || n.nb.length < 5) return false; y = n.y; } return true; }
  /** A* mit Binaerhaufen; Wandnaehe kostet mehr */
  path(p, to) {
    const s = this.near(p, 4), Q = this.nodes; if (!s || !to) return null; const g = new Map([[s.i, 0]]), from = new Map(), done = new Set(), H = [], h = n => Math.hypot(n.x - to.x, n.z - to.z) + Math.abs(n.y - to.y);
    const push = e => { let i = H.push(e) - 1; while (i) { const u = i - 1 >> 1; if (H[u][0] <= e[0]) break; H[i] = H[u]; i = u; } H[i] = e; }, pop = () => { const r = H[0], e = H.pop(); if (H.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[c][0] >= e[0]) break; H[i] = H[c]; i = c; } H[i] = e; } return r; };
    push([h(s), s.i]); while (H.length) { const [, i] = pop(); if (done.has(i)) continue; done.add(i); if (i === to.i) { const r = [Q[i]]; for (let k = i; from.has(k);) r.push(Q[k = from.get(k)]); return r.reverse(); } const n = Q[i]; for (const j of n.nb) { if (done.has(j)) continue; const m = Q[j], c = g.get(i) + Math.hypot(m.x - n.x, m.z - n.z, m.y - n.y) * (m.nb.length < 8 ? 1.7 : 1); if (c < (g.get(j) ?? 1e9)) { g.set(j, c); from.set(j, i); push([c + h(m), j]); } } } return null;
  }
}

class Bot {
  constructor(B, id, s) { this.B = B; this.id = id; this.body = new Body(); this.body.shape(null); this.body.pos.set(s[0], s[1] + .05, s[2]); this.home = this.body.pos.clone(); this.face = s[3] * Math.PI / 180 + Math.PI; this.prop = -1; this.path = null; this.mode = 'start'; this.t = 0; this.sendT = 0; this.v = 0; }
  get pos() { return this.body.pos; }
  go(node) { this.path = node && this.B.nav.path(this.pos, node); this.pi = 0; this.aim = null; this.sk = 0; this.skT = 0; this.skP = this.pos.clone(); return !!this.path; }
  /** Ein Stueck laufen. true = angekommen */
  walk(dt, speed) {
    const P = this.path, p = this.pos, N = this.B.nav; if (!P) return true; while (this.pi < P.length && Math.hypot(P[this.pi].x - p.x, P[this.pi].z - p.z) < .3 && Math.abs(P[this.pi].y - p.y) < .8) this.pi++; if (this.pi >= P.length) { this.path = null; this.sk = 0; this.stand(dt); return true; }
    this.aT = (this.aT ?? 0) - dt; if (!this.aim || this.aT < 0) { this.aT = .15; let j = this.pi; for (let k = Math.min(P.length - 1, this.pi + 14); k > this.pi; k--) if (N.line(p, P[k])) { j = k; break; } this.pi = j; } const m = this.aim = P[this.pi]; let dx = m.x - p.x, dz = m.z - p.z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    if (this.sk > 1) { const D = Math.hypot(L, m.y - p.y), k = Math.min(1, speed * dt / Math.max(D, 1e-3)); p.lerp(a.set(m.x, m.y + .02, m.z), k); this.body.vel.set(0, 0, 0); if (k === 1 || D < .1) { this.sk = 0; this.skT = 0; this.skP.copy(p); } }     // haengt fest: sanft zum naechsten Punkt
    else { const j = this.sk === 1 && this.skT < .1 ? 4.6 : 0; if (this.body.step(this.B.W, dt, b.set(dx, 0, dz), speed, j)) { p.copy(this.home); this.body.vel.set(0, 0, 0); this.path = null; return true; } this.skT += dt; if (this.skT > .7) { if (this.skP.distanceTo(p) < speed * .18) this.sk++; else this.sk = 0; this.skT = 0; this.skP.copy(p); } }
    this.face = turn(this.face, Math.atan2(dx, dz), dt * 9); this.v = speed; return false;
  }
  stand(dt) { this.body.step(this.B.W, dt, b.set(0, 0, 0), 0, 0); this.v = 0; }
  become(i) { const inf = i >= 0 ? this.B.g.propInfo(i) : null; this.prop = inf ? i : -1; this.inf = inf; this.body.shape(inf?.size ?? null); }
  send(t) { const p = this.pos, q = [rd(p.x), rd(p.y), rd(p.z), rd(this.face), this.prop], s = q.join(); if (t - this.sendT < (s === this.lastQ ? 1 : .066)) return; this.sendT = t; this.lastQ = s; const S = this.B.g.bus.peers.get(this.id); if (S) S.q = q; this.B.g.pose(this.id, q); }
}

export class Bots {
  constructor(g, level) { this.g = g; this.L = LEVELS[level] ?? LEVELS.mittel; }
  async begin(say) {
    const g = this.g, W = this.W = g.world, G = g.G; this.nav = W.nav ??= await Nav.build(W, say); this.bots = []; for (const n of this.nav.nodes) n.t = -rnd(0, 20);
    for (const id of g.bus?.peers.keys() ?? []) { const sk = G.players[id] === 'seek', S = sk ? W.spawns.seeker : W.spawns.hider, o = new Bot(this, id, S[(G.spawn?.[id] ?? 0) % S.length]); o.seeker = sk; o.t = rnd(.3, 2); this.bots.push(o); if (sk) { this.S = o; o.doubt = new Map(); o.lim = new Map(); o.at = new Map(); } } this.used = [];
  }
  update(dt, t) {
    const g = this.g, G = g.G; if (!this.bots || G.wait || G.phase !== 'hide' && G.phase !== 'seek') return;
    if (G.phase === 'seek' && this.sT == null) { this.sT = t; for (const o of this.bots) o.pipe = t + this.L.pipe * rnd(.7, 1.2); }
    for (const o of this.bots) { const r = G.players[o.id]; if (r === 'hide') this.hider(o, dt, t, G); else if (r === 'seek') this.seeker(o, dt, t, G); else continue; o.send(t); if (g.G.phase === 'end') return; }
    /* Sind alle Bots versteckt und wartet nur noch der Mensch, geht es frueher los */
    if (G.phase === 'hide' && G.seeker === g.bus.me && G.end - t > 4 && this.bots.every(o => o.mode === 'still')) g.setG({ ...G, end: t + 3 });
  }

  // ---- Verstecken ----
  plan(o) {
    for (let k = 0; k < 14; k++) { const q = this.g.hideSpot(); if (!q) return false; const inf = this.g.propInfo(q[4]), big = Math.max(...inf.size); if (this.L.wait === 1 && big < .5 && k < 10) continue; if (this.used.some(u => u !== o.spot && Math.hypot(u[0] - q[0], u[2] - q[2]) < 2.5)) continue;
      const p = new V3(q[0], q[1], q[2]), n = this.nav.near(p, 3); if (!n || Math.hypot(n.x - p.x, n.z - p.z) > 1.1 || Math.abs(n.y - p.y) > .5) continue; const d = b.set(p.x - n.x, 0, p.z - n.z), L = d.length(); if (L > .05 && this.W.ray(new V3(n.x, p.y + .25, n.z), d.divideScalar(L).clone(), L)) continue;
      if (!o.go(n)) continue; this.used = this.used.filter(u => u !== o.spot); this.used.push(o.spot = q); o.mode = 'walk'; return true; } return false;
  }
  hider(o, dt, t, G) {
    const g = this.g, late = G.phase === 'hide' ? G.end - t < 2.5 : o.prop < 0;
    if (G.phase === 'seek' && t > o.pipe) { o.pipe = t + this.L.pipe * rnd(.85, 1.15); g.onMsg(o.id, { k: 'whistle' }); this.noise(o.pos, t); }
    if (o.mode === 'start') { o.stand(dt); o.t -= dt; if (o.t < 0 && !this.plan(o)) o.t = 1; if (late) this.settle(o, true); return; }
    if (o.mode === 'walk') { if (o.walk(dt, o.prop >= 0 ? 3.6 : 4.2)) { if (o.prop !== o.spot[4]) o.become(o.spot[4]); o.mode = 'slide'; o.t = 2.5; } else if (late && o.prop < 0) this.settle(o, true); return; }
    if (o.mode === 'slide') { const [x, , z, y] = o.spot, dx = x - o.pos.x, dz = z - o.pos.z, L = Math.hypot(dx, dz); o.t -= dt; o.v = 1.4; o.body.step(this.W, dt, b.set(dx / (L || 1), 0, dz / (L || 1)), L < .06 ? 0 : Math.min(1.6, L * 5), 0); o.face = turn(o.face, y, dt * 5); if (L < .06 && Math.abs(Math.sin((o.face - y) / 2)) < .03 && o.body.ground || o.t < 0) this.settle(o); return; }
    if (o.mode === 'still') { o.v = 0; if (o.t > 0) { o.t -= dt; o.stand(dt); } if (G.phase !== 'seek' || !this.L.move || t < o.moveT) return; o.moveT = t + rnd(18, 40); const S = this.seekerPos(); if (S && S.distanceTo(o.pos) > 8 && !this.sees(S, o.pos, .4) && Math.random() < this.L.move) { const sp = o.spot; if (!this.plan(o)) o.spot = sp; } }
  }
  settle(o, now) { if (now && o.prop < 0) { const i = o.spot?.[4] ?? this.g.hideSpot()?.[4]; if (i != null) o.become(i); } o.path = null; o.mode = 'still'; o.t = .6; o.moveT = (this.sT ?? performance.now() / 1000) + rnd(40, 90); }
  seekerPos() { return this.S ? this.S.pos : this.g.me?.pos; }

  // ---- Suchen ----
  sees(p, q, h, far = 1e9) { const D = Math.hypot(q.x - p.x, q.z - p.z); if (D > far) return false; for (const y of [h * .5, h * .9]) { const e = new V3(p.x, p.y + 1.6, p.z), d = new V3(q.x, q.y + y, q.z).sub(e), L = d.length(); if (L < .4 || !this.W.ray(e, d.divideScalar(L), Math.max(.05, L - .22), false)) return true; } return false; }
  targets() {
    const g = this.g, P = g.G.players, l = []; for (const o of this.bots) if (P[o.id] === 'hide') l.push({ id: o.id, pos: o.pos, inf: o.inf, v: o.v }); if (P[g.bus.me] === 'hide') l.push({ id: g.bus.me, pos: g.body.pos, inf: g.prop >= 0 ? g.propInfo(g.prop) : null, v: Math.hypot(g.body.vel.x, g.body.vel.z), me: true }); return l;
  }
  /** Pfeifen: nur die ungefaehre Richtung zaehlt */
  noise(p, t) { const o = this.S; if (!o || o.mode === 'grab' || t < (o.earT ?? 0) || Math.random() > this.L.hear * (o.pos.distanceTo(p) < 16 ? 1 : .5)) return; const w = rnd(0, 6.28), r = rnd(.3, 1) * this.L.ear, n = this.nav.near(a.set(p.x + Math.cos(w) * r, p.y, p.z + Math.sin(w) * r), 6); if (n && o.go(n)) { o.mode = 'walk'; o.keen = t + 16; o.earT = t + 14; } }
  /** Steht der Gegenstand frei herum, faellt er eher auf */
  odd(x) { let n = 0, same = 0; for (const i of this.W.items) { if (i.gone) continue; const D = Math.hypot(i.pos.x - x.pos.x, i.pos.z - x.pos.z); if (Math.abs(i.pos.y - x.pos.y) > 2 || D > 3) continue; if (D < 1.3) n++; if (i.def.id === x.inf.id && !i.static) same = 1; } return (n ? n > 1 ? .65 : .9 : 1.7) * (same ? .75 : 1); }
  look(o, t) {
    const L = this.L, left = !(this.g.G.players[this.g.bus.me] === 'hide'); let hit = null;
    for (const x of this.targets()) {
      const dx = x.pos.x - o.pos.x, dz = x.pos.z - o.pos.z, D = Math.hypot(dx, dz), h = x.inf ? x.inf.size[1] : 1.7, act = !x.inf || x.v > .5, far = act ? 13 : 6.5; if (D > far || D > 1.2 && (dx * Math.sin(o.face) + dz * Math.cos(o.face)) / D < .5 || !this.sees(o.pos, x.pos, h)) continue;
      const was = o.at.get(x.id); if (was && was.distanceTo(x.pos) > 1 && !act) o.doubt.set(x.id, 0); o.at.set(x.id, x.pos.clone()); let k = act ? (x.inf ? 1.6 : 3) * (1.3 - D / 13) : L.eye * Math.pow(1.15 - D / far, 1.3) * this.odd(x) * (t < (o.keen ?? 0) ? 2 : 1) * (left ? 4 : 1);
      const d = (o.doubt.get(x.id) ?? 0) + k * .2; o.doubt.set(x.id, d); if (!o.lim.has(x.id)) o.lim.set(x.id, rnd(.5, 1.4)); if (d > (act ? .8 : o.lim.get(x.id)) && (!hit || D < hit.D)) hit = { id: x.id, D };
    } return hit;
  }
  seeker(o, dt, t, G) {
    if (G.phase === 'hide') { o.stand(dt); return; } const L = this.L; o.t -= dt; for (const [k, v] of o.doubt) o.doubt.set(k, Math.max(0, v - dt * .004));
    { const n = this.nav.at(Math.round(o.pos.x / C), Math.round(o.pos.z / C), o.pos.y); if (n && n !== o.last) { o.last = n; for (let i = -4; i <= 4; i++) for (let k = -4; k <= 4; k++) { const m = this.nav.at(n.ix + i, n.iz + k, n.y); if (m) m.t = t; } } }
    if (o.mode !== 'grab' && (o.eT = (o.eT ?? 0) - dt) < 0) { o.eT = .2; const h = t > (o.rest ?? 0) && this.look(o, t); if (h) { o.mode = 'grab'; o.goal = { id: h.id }; o.rT = 0; o.hold = 0; o.lost = 0; o.path = null; } }
    if (o.mode === 'grab') return this.chase(o, dt, t);
    if (o.mode === 'walk') { if (o.walk(dt, L.go)) { o.mode = 'look'; o.t = rnd(1, 2.2) + L.wait; o.f0 = o.face; o.side = Math.random() < .5 ? 1 : -1; } return; }
    if (o.mode === 'look') {
      o.stand(dt); o.face = turn(o.face, o.f0 + o.side * Math.sin(Math.min(1, o.t / 2) * Math.PI * 2) * 1.5, dt * 4); if (o.t > 0) return;
      if (Math.random() < L.miss) { const l = this.W.items.filter(i => !i.static && !i.gone && i.def.morph && i.pos.distanceTo(o.pos) < 4.5 && Math.abs(i.pos.y - o.pos.y) < 1.2 && this.sees(o.pos, i.pos, .4)), i = l[Math.random() * l.length | 0]; if (i) { o.mode = 'grab'; o.goal = { item: i }; o.rT = 0; o.hold = 0; o.lost = 0; return; } }
    }
    /* naechstes Ziel: lange nicht besucht, nicht zu weit weg */
    const Q = this.nav.nodes; let best = null, bv = -1e9; for (let k = 0; k < 40; k++) { const n = Q[Math.random() * Q.length | 0]; if (n.nb.length < 4 || n.bad) continue; const D = Math.hypot(n.x - o.pos.x, n.z - o.pos.z), v = Math.min(120, t - n.t) - D * 2.2 - (D < 2 ? 40 : 0) + rnd(0, 12); if (v > bv) { bv = v; best = n; } }
    if (best) { if (o.go(best)) o.mode = 'walk'; else { best.bad = true; o.mode = 'look'; o.t = .1; o.f0 = o.face; o.side = 1; } }
  }
  chase(o, dt, t) {
    const L = this.L, x = o.goal.item ? { pos: o.goal.item.pos, h: .4, v: 0 } : this.targets().find(y => y.id === o.goal.id), stop = () => { o.mode = 'look'; o.t = rnd(1.2, 2.4); o.f0 = o.face; o.side = 1; o.path = null; o.rest = t + 1.2; }; if (!x) return stop();
    const h = x.h ?? (x.inf ? x.inf.size[1] : 1.7), see = this.sees(o.pos, x.pos, h), D = Math.hypot(x.pos.x - o.pos.x, x.pos.z - o.pos.z); if (see) { (o.seen ??= new V3()).copy(x.pos); o.lost = 0; } else { o.lost += dt; o.seen ??= x.pos.clone(); }
    if (see && D < 2.6 && Math.abs(x.pos.y - o.pos.y) < 2) {
      o.stand(dt); o.path = null; const f = Math.atan2(x.pos.x - o.pos.x, x.pos.z - o.pos.z); o.face = turn(o.face, f, dt * 10); if (Math.cos(o.face - f) > .95) o.hold += dt; if (o.hold < .25 + L.wait * .5) return;
      const id = o.goal.id; stop(); this.g.sound.play('grab', o.pos); if (id) { o.doubt.delete(id); this.g.onMsg(o.id, { k: 'hit', id }); } else this.g.onMsg(o.id, { k: 'miss' }); return;
    }
    o.hold = 0; o.rT -= dt; if (!o.path || o.rT < 0) { o.rT = .5; const n = this.nav.near(o.seen, 5); if (!n || !o.go(n)) { if (o.goal.id) o.doubt.set(o.goal.id, 0); return stop(); } }
    const end = o.walk(dt, L.run); if (end && !see || end && D > 2.6 || o.lost > 6) { if (o.goal.id) { o.doubt.set(o.goal.id, .2); o.keen = t + 12; } stop(); }
  }
}
