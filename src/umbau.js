// Raeumt eine Map vor jeder Runde um: Zwischenwaende, geschlossene Tueren, Moebel, Kleinkram und Startplaetze.
// Alle Spieler rechnen dasselbe aus derselben Zufallszahl aus. Deshalb hier NUR + - * / und Wurzeln (auf jedem Geraet bitgenau gleich),
// kein Math.sin/cos/atan2/hypot (die duerfen sich zwischen Safari und Chrome in der letzten Stelle unterscheiden).
import * as THREE from 'three';
const S = .25, H2 = Math.sqrt(.5), QT = [[0, 1], [H2, H2], [1, 0], [H2, -H2]], DIR = [[1, 0], [-1, 0], [0, 1], [0, -1]], V3 = THREE.Vector3, DOWN = new V3(0, -1, 0), abs = Math.abs, sq = Math.sqrt;

/** Bauplan je Map. Masse in Metern, z ist nach vorn negativ.
 *  top: Hoehe, aus der der Boden gesucht wird; floor: erlaubte Bodenhoehen; levels: feste Ablagen (Werkbank, Palettenregal); gap: Abstand zur Wand
 *  walls: Zwischenwand bei x (oder z) von a bis b, p = Wahrscheinlichkeit, door = Durchgangsbreite; doors: Tueren, die zu sein koennen */
export const PLAN = {
  villa: {
    top: 1.3, sTop: 1.3, floor: [-.05, .05], levels: [.92], gap: .035, flat: .05, up: .05, perm: [0, 2, 3, 4], align: 1, post: 'lack',
    regions: [[0, -6.6, 9.6, 0], [9.6, -6.6, 14, 0], [0, -11.2, 5, -6.6], [5, -11.2, 9.2, -6.6], [9.2, -11.2, 14, -6.6]],
    walls: [{ x: 4.1, a: -6.51, b: -.15, h: 3.2, m: 'putz', t: .13, door: 1.15, p: .55 }, { x: 8.12, a: -6.51, b: -.15, h: 3.2, m: 'putz', t: .11, door: 1.15, p: .3 }, { z: -4.95, a: 4.1, b: 9.45, h: 3.2, m: 'gruen', t: .13, door: 1.2, p: .5 }, { x: 9.6, a: -4.9, b: -1.7, h: 3.2, m: 'putz', t: .13, p: .5 }],
    doors: [{ z: -6.6, a: 2.2, b: 3.3, h: 2.25 }, { z: -6.6, a: 6.4, b: 8, h: 2.45 }, { z: -6.6, a: 11.2, b: 12.3, h: 2.25 }, { x: 5, a: -10.1, b: -9, h: 2.25 }, { x: 9.2, a: -8.7, b: -7.6, h: 2.25 }],
  },
  halle: {
    top: 1.05, sTop: 2.9, floor: [-.02, .56], keep: [[19.8, -7.2, 21.3, -5.8], [3.8, -9.3, 5, -7.9], [16.9, -12.3, 17.8, -10]], levels: [.92, .144, 1.275, 1.419, 2.575, 2.719], gap: .05, flat: .06, up: .05, post: 'stahl',
    regions: [[0, -13, 5.4, -8.6], [17.6, -12.4, 23.7, -9.9], [0, -13, 24, 0]],
    blocks: { p: .7, m: 'contain', size: [4.4, 2.5, 2.3], at: [[9.9, -6.9], [14.4, -6.9], [20.2, -2.7], [3.2, -6.7]] },
    walls: [{ x: 7, a: -5.9, b: -.2, h: 2.6, m: 'holz', door: 1.4, p: .5 }, { x: 6.9, a: -12.8, b: -8.2, h: 2.6, m: 'blau', door: 1.4, p: .5 }, { x: 17, a: -5.8, b: -.2, h: 2.6, m: 'holz', door: 1.5, p: .5 }, { z: -4.64, a: 8.3, b: 12.2, h: 2.5, m: 'blau', p: .4 }, { z: -4.64, a: 12.3, b: 16.2, h: 2.5, m: 'holz', p: .4 }, { z: -9.1, a: 8.3, b: 12.2, h: 2.5, m: 'holz', p: .4 }, { z: -9.1, a: 12.3, b: 16.2, h: 2.5, m: 'blau', p: .4 }, { x: 12.25, a: -9, b: -4.7, h: 2.5, m: 'holz', door: 1.6, p: .5 }, { x: 5.9, a: -8.4, b: -4.4, h: 2.4, m: 'blau', p: .3 }],
  },
  gasse: {
    top: 1, sTop: 1, floor: [-.05, .15], levels: [.9, .33], gap: .17, flat: .08, up: .05, post: 'stahl',
    regions: [[2.7, 0, 9.3, 5.6], [24, -15, 33.4, -9], [0, -15, 24, 0]],
    walls: [{ x: 10, a: -6.4, b: -.25, h: 2.3, m: 'holz', door: 1.5, p: .5 }, { z: -7.4, a: .3, b: 8.6, h: 2.3, m: 'holz', door: 1.5, p: .5 }, { x: 15.4, a: -13, b: -8, h: 2.3, m: 'holz', p: .5 }, { x: 15, a: -5.8, b: -.25, h: 2.3, m: 'holz', door: 1.5, p: .5 }, { z: -6.6, a: 16.2, b: 23.7, h: 2.3, m: 'holz', door: 1.6, p: .5 }, { z: -10.6, a: 5.2, b: 12.4, h: 2.3, m: 'holz', door: 1.6, p: .4 }, { x: 6.3, a: 1.5, b: 5.5, h: 3.04, m: 'gwand', door: 1.2, p: .55 }, { x: 26.4, a: -12.7, b: -9.1, h: 2.3, m: 'holz', p: .5 }, { x: 29.4, a: -14.9, b: -11.4, h: 2.3, m: 'holz', p: .5 }],
  },
  fort: {
    top: .9, sTop: 2.2, floor: [-.95, .28], keep: [[9.3, -.7, 12.8, 3.1]], levels: [1, 1.8], gap: .14, flat: .3, up: .25, rough: .07, post: 'balken', stay: [/boulder|lifebuoy/, 2], pier: [9.2, 4, 12.5, 23],
    regions: [[16.9, -13.4, 22, -7.6], [-.4, -22, 22, .1], [-7, 2.2, 24.6, 13.4], [9.5, 13.4, 12.2, 22.9], [7, .1, 15, 2.2]], weight: [1.4, 1, .3, .8, .1],
    walls: [{ x: 6.2, a: -15, b: -8.2, h: 2.1, m: 'mauer', t: .42, door: 1.6, p: .5 }, { z: -15.6, a: 7.2, b: 15.6, h: 2.1, m: 'mauer', t: .42, door: 1.8, p: .5 }, { x: 14.4, a: -8.8, b: -2.4, h: 2.2, m: 'holz', door: 1.6, p: .5 }, { z: -7.3, a: .5, b: 5.8, h: 2.2, m: 'holz', door: 1.4, p: .5 }, { x: 13.2, a: -21.6, b: -17.7, h: 2.4, m: 'holz', door: 1.3, p: .5 }, { x: 9.8, a: -21.6, b: -17.7, h: 2.4, m: 'holz', door: 1.3, p: .35 }, { x: 17.8, a: -21.5, b: -15, h: 2.1, m: 'mauer', t: .42, door: 1.6, p: .5 }, { z: -6.4, a: 15.4, b: 21.6, h: 2.2, m: 'holz', door: 1.5, p: .4 }],
  },
};

export function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/** Drehung um die Hochachse als halber Winkel [sin, cos]: Vierteldrehung k plus kleine Abweichung t = tan(w/2) */
const turn = (k, t) => { const n = sq(1 + t * t), [y, w] = QT[k & 3]; return mk((y + w * t) / n, (w - y * t) / n); }, mk = (y, w) => ({ y, w, c: w * w - y * y, s: 2 * y * w });
const rx = (r, x, z) => r.c * x + r.s * z, rz = (r, x, z) => r.c * z - r.s * x;
/** Ueberlappen zwei gedrehte Rechtecke {x, z, hx, hz, r}? */
function hit2(a, b, e = 0) {
  const dx = b.x - a.x, dz = b.z - a.z; for (const [p, q] of [[a, b], [b, a]]) for (const [ax, az, h] of [[p.r.c, -p.r.s, p.hx], [p.r.s, p.r.c, p.hz]]) { const d = abs(dx * ax + dz * az), o = abs(q.r.c * ax - q.r.s * az) * q.hx + abs(q.r.s * ax + q.r.c * az) * q.hz; if (d >= h + o + e) return false; } return true;
}
const R0 = mk(0, 1);

export class Umbau {
  /** W: Welt mit J, base (BVH aus Waenden und festen Dingen), propCol(id) */
  constructor(W, fits) {
    this.W = W; this.P = PLAN[W.id]; this.box = new THREE.Box3(); this.m4 = new THREE.Matrix4(); this.R = new THREE.Ray(); this.fits = fits; if (!this.P) return;
    this.grid(); this.meta(); this.surfaces();
  }
  cast(x, y, z, d, far) { this.R.origin.set(x, y, z); this.R.direction.copy(d); return this.W.base.raycastFirst(this.R, THREE.DoubleSide, 0, far); }
  floorY(x, z) {
    const P = this.P; let y = NaN; for (const [a, b] of P.rough ? [[.0031, .0047], [.052, .071]] : [[.0031, .0047]]) { const h = this.cast(x + a, P.top, z + b, DOWN, P.top - P.floor[0] + .01); if (h && abs(h.face.normal.y) > .7 && h.point.y <= P.floor[1] + .001 && !(h.point.y <= y)) y = h.point.y; } return y;     // zweiter Strahl: Fuge zwischen zwei Brettern
  }
  id(x, z) { const i = Math.floor((x - this.x0) / S), k = Math.floor((z - this.z0) / S); return i < 0 || k < 0 || i >= this.nx || k >= this.nz ? -1 : k * this.nx + i; }
  region(x, z) { return this.P.regions.findIndex(r => x >= r[0] && z >= r[1] && x <= r[2] && z <= r[3]); }

  /** Begehbare Zellen der leeren Map */
  grid() {
    const { J } = this.W, L = J.probe.lo, Hh = J.probe.hi, RG = this.P.regions; this.x0 = Math.max(L[0] - 3, Math.min(...RG.map(r => r[0]))); this.z0 = Math.max(L[2] - 3, Math.min(...RG.map(r => r[1]))); this.nx = Math.ceil((Math.min(Hh[0] + 3, Math.max(...RG.map(r => r[2]))) - this.x0) / S); this.nz = Math.ceil((Math.min(Hh[2] + 3, Math.max(...RG.map(r => r[3]))) - this.z0) / S);
    const n = this.nx * this.nz; this.fy = new Float64Array(n).fill(NaN); this.walk = new Uint8Array(n); const p = new V3();
    for (let i = 0; i < n; i++) { const x = this.cx(i), z = this.cz(i); if (this.region(x, z) < 0) continue; const y = this.fy[i] = this.floorY(x, z); if (y === y) { p.set(x, y, z); let f = this.fits(p); if (!f) { p.y += .24; f = this.fits(p); } this.walk[i] = f ? 1 : 0; } }   // zweiter Versuch: direkt vor einer Stufe oder Schwelle
    const s = J.spawns.seeker[0]; this.start = this.id(s[0], s[2]); this.block = new Uint8Array(n); this.seen = new Uint8Array(n); this.queue = new Int32Array(n); this.flood(); this.reach = this.seen.slice();
    /* Stellplaetze: erreichbar, oder dicht neben erreichbar ohne Wand dazwischen (z. B. unter dem Palettenregal) */
    this.cells = RG.map(() => []); this.edges = RG.map(() => []); const d = new V3();
    for (let i = 0; i < n; i++) {
      if (!(this.fy[i] === this.fy[i])) continue; const x = this.cx(i), z = this.cz(i), y = this.fy[i]; let ok = this.reach[i];
      for (let a = -3; a <= 3 && !ok; a++) for (let b = -3; b <= 3 && !ok; b++) { const j = this.id(x + a * S, z + b * S); if (j < 0 || !this.reach[j] || abs(this.fy[j] - y) > .2) continue; const D = sq(a * a + b * b) * S; d.set(a * S / D, 0, b * S / D); ok = !this.cast(x, y + .22, z, d, D); }
      if (!ok) continue; const r = this.region(x, z); this.cells[r].push(i);
      for (let k = 0; k < 4; k++) { const [dx, dz] = DIR[k], h = this.cast(x, y + .35, z, d.set(dx, 0, dz), .7); if (h && abs(h.face.normal.x * dx + h.face.normal.z * dz) > .9) this.edges[r].push({ x, z, y, k, at: k < 2 ? h.point.x : h.point.z }); }
    }
  }
  cx(i) { return this.x0 + (i % this.nx + .5) * S; } cz(i) { return this.z0 + (Math.floor(i / this.nx) + .5) * S; }
  flood() {
    const { seen, queue: Q, nx, fy, walk, block } = this; seen.fill(0); let n = 0, e = 0; if (this.start < 0) return 0; seen[this.start] = 1; Q[e++] = this.start;
    while (n < e) { const i = Q[n++], x = i % nx; for (let k = 0; k < 4; k++) { const j = k === 0 ? (x + 1 < nx ? i + 1 : -1) : k === 1 ? (x ? i - 1 : -1) : k === 2 ? i + nx : i - nx; if (j < 0 || j >= seen.length || seen[j] || !walk[j] || block[j] || abs(fy[j] - fy[i]) > .32) continue; seen[j] = 1; Q[e++] = j; } } return e;
  }
  /** Belegt den Platz im Raster. Wird dadurch eine Ecke abgeschnitten: zuruecknehmen und false */
  claim(b, tol = 6) {
    const m = .37, R = sq(b.hx * b.hx + b.hz * b.hz) + m, add = [], w = this.live ?? this.reach; for (let x = b.x - R; x <= b.x + R + S; x += S) for (let z = b.z - R; z <= b.z + R + S; z += S) { const i = this.id(x, z); if (i < 0 || this.block[i] || !this.walk[i]) continue; const dx = this.cx(i) - b.x, dz = this.cz(i) - b.z, u = abs(b.r.c * dx - b.r.s * dz) - b.hx, v = abs(b.r.s * dx + b.r.c * dz) - b.hz; if (u < m && v < m) { this.block[i] = 1; add.push(i); } }
    let gone = 0; for (const i of add) if (w[i]) gone++; const got = this.flood(); if (got < this.count - gone - tol) { for (const i of add) this.block[i] = 0; return false; } this.count = got; this.live = this.seen.slice(); return true;
  }

  /** Eigenschaften jedes beweglichen Gegenstands aus seinem Original-Platz ablesen */
  meta() {
    const { W } = this, { J } = W, v = new V3(), q = new THREE.Quaternion(), t = new THREE.Quaternion(), d = new V3(), bb = new Map(); this.M = J.items.map((r, i) => {
      if (r[9]) return null; const def = J.assets[r[0]]; let y = r[5], w = r[7], n = sq(y * y + w * w); if (n < 1e-6) { y = 0; w = 1; n = 1; } const o = mk(y / n, w / n); t.set(0, -o.y, 0, o.w).multiply(q.set(r[4], r[5], r[6], r[7])); if (abs(t.x) + abs(t.z) < .002) t.set(0, 0, 0, 1); const key = def.id + '|' + r[8] + '|' + [t.x, t.y, t.z, t.w].map(x => Math.round(x * 1e4)).join(); let b = bb.get(key);
      if (!b) { b = new THREE.Box3(); for (const p of [...W.parts.get(def.id) ?? [], W.cols.get(def.id)].filter(Boolean)) { const a = p.geometry.attributes.position; for (let k = 0; k < a.count; k++) b.expandByPoint(v.fromBufferAttribute(a, k).applyMatrix4(p.matrixWorld).multiplyScalar(r[8]).applyQuaternion(t)); } bb.set(key, b); }
      if (b.isEmpty()) return null; const m = { i, id: def.id, tilt: t.clone(), flat: t.w === 1, sc: r[8], hx: (b.max.x - b.min.x) / 2, hz: (b.max.z - b.min.z) / 2, h: b.max.y - b.min.y, ox: (b.max.x + b.min.x) / 2, oz: (b.max.z + b.min.z) / 2, oy: b.min.y, r: o }; m.x = r[1] + rx(o, m.ox, m.oz); m.z = r[3] + rz(o, m.ox, m.oz); m.y = r[2] + m.oy; m.vol = m.hx * m.hz * 4 * (.3 + m.h); m.max = 2 * Math.max(m.hx, m.hz); m.reg = this.region(m.x, m.z); return m;
    });
    const L = this.M.filter(Boolean), T = L.filter(m => /table|desk/i.test(m.id) && m.h > .6 && m.max > 1 && !/coffee/i.test(m.id)); this.hosts = new Set(T.map(m => m.id));
    for (const m of L) {
      const f = this.fy[this.id(m.x, m.z)]; m.up = f === f ? m.y - f > this.P.up : m.y > .3; m.back = -1; m.front = 2; const seat = /chair|stool/i.test(m.id);
      if (m.up) { let s = null; for (const o of L) if (o !== m && o.flat && o.y < m.y && o.y + o.h > m.y - .7 && hit2({ ...m, hx: .02, hz: .02, r: R0 }, o) && o.h > .3) s = o; if (s) this.hosts.add(s.id); }
      else if (!seat || m.max > .8) { let g = .32; for (let k = 0; k < 4; k++) { if (k < 2 ? m.hx > m.hz * 1.25 : m.hz > m.hx * 1.25) continue; const [dx, dz] = DIR[k], e = k < 2 ? m.hx : m.hz, h = this.cast(m.x, m.y + Math.min(m.h * .6, 1.2), m.z, d.set(rx(m.r, dx, dz), 0, rz(m.r, dx, dz)), e + g); if (h && h.distance - e < g) { g = h.distance - e; m.back = k; } } }
      if (seat) { let g = .8; for (const o of T) { const ux = o.x - m.x, uz = o.z - m.z, l = sq(ux * ux + uz * uz), e = l - Math.max(o.hx, o.hz) - m.hz; if (e < g) { g = e; const a = m.r.c * ux - m.r.s * uz, b = m.r.s * ux + m.r.c * uz; m.front = abs(a) > abs(b) ? (a > 0 ? 0 : 1) : (b > 0 ? 2 : 3); } } }
      if (/sofa|^Sofa|Bed/i.test(m.id) && m.back < 0) m.back = 3; m.seat = seat && m.max < .8;
    }
    for (const m of L) if (m.back >= 0) { const n = [0, 0, 0, 0]; for (const o of L) if (o.id === m.id && o.back >= 0) n[o.back]++; const b = n.indexOf(Math.max(...n)); for (const o of L) if (o.id === m.id && !o.up) o.back = b; }
    /* Haengelampen sind nicht begehbar gespeichert: hohe Schraenke sollen trotzdem nicht hineinragen */
    this.hang = J.items.filter(r => r[9] && /lamp|light|chandelier|fan$/i.test(J.assets[r[0]].id)).map(r => { const s = J.assets[r[0]].size, e = Math.max(s[0], s[2]) / 2 * r[8]; return { x: r[1], z: r[3], y0: r[2], y1: r[2] + s[1] * r[8], hx: e, hz: e, r: R0 }; });
  }
  /** Ablageflaechen: feste (Werkbank, Palettenregal) und auf Moebeln (Tischplatte, Regalbretter) */
  surfaces() {
    const P = this.P, up = this.up = []; for (const r of P.regions) for (let x = r[0] + .1; x < r[2]; x += .2) for (let z = r[1] + .1; z < r[3]; z += .2) { if (P.regions[this.region(x, z)] !== r) continue; this.R.origin.set(x, P.sTop, z); this.R.direction.copy(DOWN); for (const h of this.W.base.raycast(this.R, THREE.DoubleSide, 0, P.sTop)) if (P.levels.some(l => abs(l - h.point.y) < .012) && abs(h.face.normal.y) > .95) up.push({ x, z, y: h.point.y }); }
    this.top = new Map(); for (const id of this.hosts) { const b = this.W.propCol(id), l = []; this.top.set(id, l); if (!b) continue; const B = b.getBoundingBox(this.box.clone()); for (let x = B.min.x + .05; x < B.max.x; x += .1) for (let z = B.min.z + .05; z < B.max.z; z += .1) { this.R.origin.set(x, B.max.y + .5, z); this.R.direction.copy(DOWN); let a = 9; for (const h of b.raycast(this.R, THREE.DoubleSide).sort((p, q) => q.point.y - p.point.y)) { const y = h.point.y; if (y > .04 && y < 1.62 && a - y > .2 && abs(h.face.normal.y) > .95) l.push([x, y, z]); a = y; } } }
  }

  // ---------------------------------------------------------------- eine Runde
  arrange(seed) {
    if (!this.P) return null; const R = this.rnd = rng(seed), P = this.P; this.block.fill(0); this.live = null; this.count = this.flood(); this.put = []; this.boxes = []; this.keep = (P.keep ?? []).map(k => ({ x: (k[0] + k[2]) / 2, z: (k[1] + k[3]) / 2, hx: (k[2] - k[0]) / 2, hz: (k[3] - k[1]) / 2, r: R0 })); this.solid = []; this.edge = this.edges.map(l => l.slice());
    this.build(); const G = P.regions.map((r, i) => (r[2] - r[0]) * (r[3] - r[1]) * (P.weight?.[i] ?? 1) * (.5 + R())), sum = G.reduce((a, b) => a + b, 0), any = () => { let v = R() * sum; for (let i = 0; i < G.length; i++) if ((v -= G[i]) < 0) return i; return G.length - 1; };
    let to = null; if (P.perm) { const l = P.perm.slice(); do for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } while (l.every((v, i) => v === P.perm[i])); to = new Map(P.perm.map((v, i) => [v, l[i]])); }
    const all = this.M.filter(Boolean).map(m => ({ m, o: m.vol * (.75 + R() * .5) })).sort((a, b) => b.o - a.o).map(x => x.m), out = new Array(this.M.length).fill(null), late = [];
    const goal = m => P.stay?.[0].test(m.id) ? P.stay[1] : to ? to.get(m.reg) ?? (R() < .5 ? m.reg < 0 ? any() : m.reg : any()) : any();
    /* erst Grosses, dann Sitze an die Tische, dann der Rest auf den Boden, zum Schluss Kleines auf Ablagen */
    for (const m of all) { if (m.up || m.seat || m.max < .6 && m.h < .6 && R() < .3 && !P.stay?.[0].test(m.id)) { late.push(m); continue; } out[m.i] = this.floor(m, goal(m)); }
    const tables = this.put.filter(p => p.m && /table|desk/i.test(p.m.id) && p.m.h > .6 && p.m.max > 1 && p.m.flat); for (const m of late) if (m.seat) out[m.i] = tables.length && R() < .7 && this.sit(m, tables) || this.floor(m, goal(m));
    const top = this.up.map(u => ({ ...u, o: null })); for (const p of this.put) if (p.m && this.hosts.has(p.m.id) && p.m.flat) for (const [x, y, z] of this.top.get(p.m.id) ?? []) { const a = x * p.m.sc - p.m.ox, b = z * p.m.sc - p.m.oz; top.push({ x: p.x + rx(p.r, a, b), z: p.z + rz(p.r, a, b), y: p.y0 - p.m.oy + y * p.m.sc, o: p }); }
    for (const m of late) if (!m.seat) out[m.i] = (m.up ? R() < .9 : 1) && this.shelf(m, top) || this.floor(m, goal(m));
    return { items: out, boxes: this.boxes, solid: this.solid, spawns: this.spawns(), mirror: !!(seed & 1) };
  }
  build() {
    const P = this.P, R = this.rnd; if (P.blocks && R() < P.blocks.p) { const B = P.blocks, at = B.at[Math.floor(R() * B.at.length)], [w, h, d] = B.size, x = at[0] + (R() - .5) * .8, z = at[1] + (R() - .5) * .3, b = { x, z, hx: w / 2, hz: d / 2, y0: 0, y1: h, r: R0 }; if (this.claim(b)) { this.put.push(b); this.solid.push([x - w / 2, 0, z - d / 2, x + w / 2, h, z + d / 2]); this.container(B.m, b); } }
    for (const w of P.walls ?? []) { const go = R() < w.p, u = R(), v = R(); if (go) for (let k = 0; k < 5; k++) if (this.wall(w, (u + k * .31) % 1, v)) break; }
    const D = (P.doors ?? []).map(d => [R(), d]).sort((a, b) => a[0] - b[0]); let n = Math.floor(R() * 2.7); for (const [, d] of D) { const b = this.seg(d, d.a, d.b, .06, d.h); if (n > 0 && this.claim(b)) { n--; this.put.push(b); this.solid.push(this.aabb(b)); this.door(d, b); } else this.keep.push({ ...b, hx: b.hx + ('x' in d ? .45 : 0), hz: b.hz + ('z' in d ? .45 : 0) }); }
  }
  seg(w, a, b, t, h, y = 0) { const c = (a + b) / 2, l = (b - a) / 2; return 'x' in w ? { x: w.x, z: c, hx: t / 2, hz: l, y0: y, y1: h, r: R0 } : { x: c, z: w.z, hx: l, hz: t / 2, y0: y, y1: h, r: R0 }; }
  aabb(b) { return [b.x - b.hx, b.y0, b.z - b.hz, b.x + b.hx, b.y1, b.z + b.hz]; }
  add(m, b) { this.boxes.push([m, ...(Array.isArray(b) ? b : this.aabb(b))]); }
  wall(w0, u, v) {
    const w = 'x' in w0 ? { ...w0, x: w0.x } : { ...w0 }, t = w.t ?? .07, P = this.P, L = w.b - w.a, dw = w.door ?? 0, g = w.a + .35 + u * (L - .7 - dw), dh = Math.min(w.h, w.h > 2.9 ? 2.2 : 9), y = -.12, parts = dw ? [[w.a, g], [g + dw, w.b]] : [[w.a, w.b]], bs = parts.map(([a, b]) => this.seg(w, a, b, t, w.h, y));
    if (bs.some(b => this.put.some(p => p.container && hit2(b, p, .1)))) return false; const done = this.block.slice(), c = this.count, live = this.live; for (const b of bs) if (!this.claim(b, 10)) { this.block.set(done); this.count = c; this.live = live; return false; }
    bs.forEach((b, i) => { this.put.push(b); this.solid.push(this.aabb(b)); this.add(w.m, b); const [a, e] = parts[i], ax = 'x' in w; for (let s = a + .15; s < e - .1; s += S) for (const k of ax ? [0, 1] : [2, 3]) { const o = k % 2 ? 1 : -1, x = ax ? w.x + o * (t / 2 + .2) : s, z = ax ? s : w.z + o * (t / 2 + .2), j = this.id(x, z), r = this.region(x, z); if (j >= 0 && r >= 0 && this.fy[j] === this.fy[j]) this.edge[r].push({ x, z, y: this.fy[j], k, at: (ax ? w.x : w.z) + o * t / 2, a, e }); } });
    const q = P.post, s = .05, big = w.h > 2.9;
    if (dw) { for (const e of [g, g + dw]) this.add(q, this.seg(w, e - (big ? .05 : .045), e + (big ? .05 : .045), t + s, dh === 9 ? w.h : dh + (big ? .05 : 0), y)); if (dh < w.h) { const l = this.seg(w, g, g + dw, t, w.h, dh); this.add(w.m, l); this.solid.push(this.aabb(l)); this.add(q, this.seg(w, g - .05, g + dw + .05, t + s, dh + .06, dh - .05)); } const k = this.seg(w, g, g + dw, t, w.h); this.keep.push({ ...k, hx: k.hx + ('x' in w ? .55 : 0), hz: k.hz + ('z' in w ? .55 : 0) }); }
    if (!big) for (const [a, e] of parts) { const n = Math.max(1, Math.round((e - a) / 1.9)); for (let i = 0; i <= n; i++) { const p = a + .05 + (e - a - .1) * i / n; this.add(q, this.seg(w, p - .045, p + .045, t + (w.m === 'mauer' ? -.02 : .09), w.h + (w.m === 'mauer' ? -.02 : .06), y)); } if (w.m === 'mauer') this.add(w.m, this.seg(w, a - .03, e + .03, t + .1, w.h + .1, w.h - .04)); else for (const h of [.35, w.h - .35]) this.add(q, this.seg(w, a, e, t + .05, h + .08, h)); }
    else for (const [a, e] of parts) this.add('lack', this.seg(w, a, e, t + .036, .11));
    return true;
  }
  /** Geschlossene Zimmertuer: Blatt mit Kassetten und Griff */
  door(d, b) {
    const W = d.b - d.a, two = W > 1.4, n = two ? 2 : 1, q = 'front'; for (let i = 0; i < n; i++) { const a = d.a + W * i / n + .012, e = d.a + W * (i + 1) / n - .012; this.add(q, this.seg(d, a, e, .045, d.h - .008, .008)); for (const [y0, y1] of [[.16, .92], [1.12, d.h - .16]]) for (const [p, r, s, t] of [[a + .12, e - .12, y0, y0 + .035], [a + .12, e - .12, y1 - .035, y1], [a + .12, a + .155, y0, y1], [e - .155, e - .12, y0, y1]]) this.add(q, this.seg(d, p, r, .066, t, s)); const g = i ? a + .07 : e - .07; this.add('metall', this.seg(d, g - .02, g + .02, .07, 1.12, .94)); this.add('metall', this.seg(d, i ? g - .01 : g - .11, i ? g + .11 : g + .01, .15, 1.055, 1.035)); this.add('metall', this.seg(d, g - .01, g + .01, .15, 1.055, 1.035)); }
  }
  /** Verschlossener Seecontainer mit Trapezblech */
  container(m, b) {
    b.container = 1; const x0 = b.x - b.hx, x1 = b.x + b.hx, z0 = b.z - b.hz, z1 = b.z + b.hz, h = b.y1; this.add(m, [x0 + .04, .1, z0 + .04, x1 - .04, h - .03, z1 - .04]); for (const [x, z] of [[x0, z0], [x1 - .12, z0], [x0, z1 - .12], [x1 - .12, z1 - .12]]) this.add(m, [x, 0, z, x + .12, h, z + .12]);
    for (const z of [z0, z1 - .1]) for (const y of [0, h - .1]) this.add(m, [x0, y, z, x1, y + (y ? .1 : .14), z + .1]); for (const x of [x0, x1 - .1]) for (const y of [0, h - .1]) this.add(m, [x, y, z0, x + .1, y + (y ? .1 : .14), z1]);
    for (let x = x0 + .2; x < x1 - .2; x += .26) { this.add(m, [x, .14, z0 + .005, x + .13, h - .1, z0 + .05]); this.add(m, [x, .14, z1 - .05, x + .13, h - .1, z1 - .005]); } for (let z = z0 + .2; z < z1 - .2; z += .26) this.add(m, [x0 + .005, .14, z, x0 + .05, h - .1, z + .13]);
    for (const z of [z0 + .45, z0 + .85, z1 - .85, z1 - .45]) this.add('rahmen', [x1 - .02, .12, z - .02, x1 + .02, h - .1, z + .02]);
  }

  /** Quader frei von Waenden, Moebeln und Durchgaengen? */
  free(b, host, e = .012) {
    for (const p of this.put) if (p !== host && b.y0 < p.y1 - .004 && b.y1 > p.y0 + .004 && hit2(b, p)) return false; for (const p of this.hang) if (b.y1 > p.y0 && hit2(b, p)) return false; if (!host) for (const p of this.keep) if (hit2(b, p)) return false;
    this.box.min.set(-b.hx + e, b.y0 + (host ? .016 : .05 + (this.P.rough ?? 0)), -b.hz + e); this.box.max.set(b.hx - e, Math.max(b.y0 + .07 + (this.P.rough ?? 0), b.y1), b.hz - e); const q = b.r; this.m4.set(q.c, 0, q.s, b.x, 0, 1, 0, 0, -q.s, 0, q.c, b.z, 0, 0, 0, 1); return !this.W.base.intersectsBox(this.box, this.m4);
  }
  /** Steht der Gegenstand rundum auf? Liefert die Hoehe */
  stand(b) { const f = [], tol = .022 + (this.P.rough ?? 0) * (b.hx + b.hz > 1 ? 3 : 1.5); for (const [u, v] of [[0, 0], [.8, .8], [-.8, .8], [.8, -.8], [-.8, -.8]]) { const y = this.floorY(b.x + rx(b.r, u * b.hx, v * b.hz), b.z + rz(b.r, u * b.hx, v * b.hz)); if (!(y === y)) return NaN; f.push(y); } const lo = Math.min(...f), hi = Math.max(...f); return hi - lo > tol ? NaN : this.P.rough ? f[0] * .5 + lo * .5 : hi; }
  done(m, b, sink = 0) { b.m = m; this.put.push(b); const x = b.x - rx(b.r, m.ox, m.oz), z = b.z - rz(b.r, m.ox, m.oz), q = new THREE.Quaternion(0, b.r.y, 0, b.r.w).multiply(m.tilt); return { p: [x, b.y0 - m.oy - sink, z], q: [q.x, q.y, q.z, q.w] }; }
  floor(m, reg) {
    const R = this.rnd, P = this.P, rock = /boulder/.test(m.id), nr = this.cells.length;
    const high = m.back >= 0 && m.h > 1.25; for (let k = 0; k < (high ? 900 : 260); k++) {
      const g = k < 130 ? reg : Math.floor(R() * nr); if (P.stay?.[0].test(m.id) && g !== P.stay[1]) continue; const small = m.back < 0 && m.max < 1.35, how = small && k % 130 < 90 ? R() : 1, near = how < .3 ? this.beside(m, g) : null, wall = high ? k < 700 : m.back >= 0 ? k % 130 < 95 && R() < .97 : how > .3 && how < .7, L = wall ? this.edge[g] : this.cells[g]; if (!L.length) continue; const c = L[Math.floor(R() * L.length)], b = near ?? { hx: m.hx, hz: m.hz }; let e = null;
      if (near); else if (wall) {
        e = c; /* Rueckseite m.back (lokal) zeigt zur Wand e.k (Welt) */ let t = 0; for (; t < 4; t++) { const q = mk(...QT[t]), B = DIR[m.back < 0 ? 3 : m.back]; if (rx(q, B[0], B[1]) * DIR[e.k][0] + rz(q, B[0], B[1]) * DIR[e.k][1] > .5) break; } b.r = turn(t, m.max > 1 || P.align ? (R() - .5) * .012 : (R() - .5) * .1);
        const dep = (m.back >= 0 && m.back < 2 ? m.hx : m.hz) + P.gap + (m.max > 1 ? 0 : R() * .06), s = (R() - .5) * S; if (e.k < 2) { b.x = e.at - DIR[e.k][0] * dep; b.z = e.z + s; } else { b.z = e.at - DIR[e.k][1] * dep; b.x = e.x + s; }
      } else { const x = this.cx(c) + (R() - .5) * S, z = this.cz(c) + (R() - .5) * S, al = P.align && m.max > .5 || m.max > 1.6; b.x = x; b.z = z; b.r = turn(Math.floor(R() * 4), al ? (R() - .5) * (R() < .7 ? .02 : .3) : (R() - .5) * .8284); }
      if (rock && P.pier && b.x > P.pier[0] - m.max / 2 && b.x < P.pier[2] + m.max / 2 && b.z > P.pier[1] - m.max / 2) continue; const y = this.stand(b); if (!(y === y)) continue; b.y0 = y; b.y1 = y + m.h; if (e && !this.leans(b, m, e) || !this.free(b)) continue; if (m.h > .3 && m.hx * m.hz > .02 && !this.claim(b, P.rough ? 10 : 5)) continue; return this.done(m, b, rock ? m.h * .16 : 0);
    } return null;
  }
  /** Dicht neben etwas, das schon steht: so entstehen Gruppen statt einzeln verstreuter Sachen */
  beside(m, g) {
    const R = this.rnd, l = this.put.filter(p => p.m && p.m.h > .25 && p.m.max < 1.7 && p.y0 < .6 && this.region(p.x, p.z) === g); if (!l.length) return null; const p = l[Math.floor(R() * l.length)], s = Math.floor(R() * 4), t = turn(Math.floor(R() * 4), (R() - .5) * .16), r = mk(p.r.y * t.w + p.r.w * t.y, p.r.w * t.w - p.r.y * t.y), q = abs(t.c) > .7, w = q ? m.hx : m.hz, d = q ? m.hz : m.hx, G = .03 + R() * .1;
    const lx = s < 2 ? DIR[s][0] * (p.hx + w + G) : (R() - .5) * p.hx, lz = s < 2 ? (R() - .5) * p.hz : DIR[s][1] * (p.hz + d + G); return { x: p.x + rx(p.r, lx, lz), z: p.z + rz(p.r, lx, lz), hx: m.hx, hz: m.hz, r };
  }
  /** Ist hinter dem Moebel wirklich glatte Wand (kein Fenster, keine Ecke)? */
  leans(b, m, e) {
    const side = m.back >= 0 && m.back < 2, w = (side ? m.hz : m.hx) * .85, d = new V3(DIR[e.k][0], 0, DIR[e.k][1]), D = side ? m.hx : m.hz; if (e.e != null) { const c = e.k < 2 ? b.z : b.x; return c - w > e.a && c + w < e.e; }
    for (const u of [-w, 0, w]) for (const y of m.h > .7 ? [.3, Math.min(m.h * .9, 1.7)] : [Math.min(.3, m.h * .8)]) { const x = b.x + (e.k < 2 ? 0 : u), z = b.z + (e.k < 2 ? u : 0), h = this.cast(x, b.y0 + y, z, d, D + .9); if (!h || abs((e.k < 2 ? h.point.x : h.point.z) - e.at) > this.P.flat) return false; if (this.W.baseOwn[h.faceIndex] === -2 && this.W.id === 'villa') return false; } return true;
  }
  /** Stuhl an einen Tisch, Sitzflaeche zum Tisch */
  sit(m, T) {
    const R = this.rnd; for (let k = 0; k < 24; k++) {
      const t = T[Math.floor(R() * T.length)], s = Math.floor(R() * 4), long = s < 2 ? t.hz : t.hx, D = m.front < 2 ? m.hx : m.hz, W = m.front < 2 ? m.hz : m.hx, off = (s < 2 ? t.hx : t.hz) + D + .02 + R() * .16, a = (R() * 2 - 1) * Math.max(0, long - W), lx = s < 2 ? DIR[s][0] * off : a, lz = s < 2 ? a : DIR[s][1] * off;
      /* Drehung: lokale Vorderseite -> -DIR[s] im Tisch */ let q = 0; for (; q < 4; q++) { const z = mk(...QT[q]); if (rx(z, ...DIR[m.front]) * DIR[s][0] + rz(z, ...DIR[m.front]) * DIR[s][1] < -.5) break; } const j = turn(q, (R() - .5) * .22), y = t.r.y * j.w + t.r.w * j.y, w = t.r.w * j.w - t.r.y * j.y, b = { x: t.x + rx(t.r, lx, lz), z: t.z + rz(t.r, lx, lz), hx: m.hx, hz: m.hz, r: mk(y, w) };
      b.y0 = this.stand(b); if (!(b.y0 === b.y0)) continue; b.y1 = b.y0 + m.h; if (!this.free(b) || !this.claim(b)) continue; return this.done(m, b);
    } return null;
  }
  shelf(m, top) {
    const R = this.rnd; if (!top.length) return null; const d = new V3(); for (let k = 0; k < 160; k++) {
      const u = top[Math.floor(R() * top.length)], b = { x: u.x + (R() - .5) * .08, z: u.z + (R() - .5) * .08, hx: m.hx, hz: m.hz, y0: u.y, y1: u.y + m.h, r: null }; if (u.o?.m === m) continue; const h = u.o; if (h && m.max > 2 * Math.max(h.hx, h.hz) * 1.02) continue; const t = turn(Math.floor(R() * 4), (R() - .5) * .12); b.r = h ? mk(h.r.y * t.w + h.r.w * t.y, h.r.w * t.w - h.r.y * t.y) : t;
      let ok = true; const bv = h && this.W.propCol(h.m.id), q = h?.r, loc = (x, z) => { const a = x - h.x, c = z - h.z; return [(q.c * a - q.s * c + h.m.ox) / h.m.sc, (q.s * a + q.c * c + h.m.oz) / h.m.sc]; };
      for (const [e, f] of [[0, 0], [.72, .72], [-.72, .72], [.72, -.72], [-.72, -.72]]) { const x = b.x + rx(b.r, e * b.hx, f * b.hz), z = b.z + rz(b.r, e * b.hx, f * b.hz); let y = null; if (h) { const [a, c] = loc(x, z); this.R.origin.set(a, (u.y + .06 - h.y0 + h.m.oy) / h.m.sc, c); this.R.direction.copy(DOWN); const i = bv.raycastFirst(this.R, THREE.DoubleSide, 0, .2); y = i && i.point.y * h.m.sc + h.y0 - h.m.oy; } else { const i = this.cast(x, u.y + .06, z, DOWN, .2); y = i && i.point.y; } if (y == null || abs(y - u.y) > .015) { ok = false; break; } }
      if (!ok || !this.free(b, h ?? b)) continue;
      if (h) { /* nicht durch Regalbretter oder Lehnen ragen */ const [a, c] = loc(b.x, b.z), n = 1 / h.m.sc, y = -h.r.y * b.r.w + h.r.w * b.r.y, w = h.r.w * b.r.w + h.r.y * b.r.y, g = mk(y, w); this.box.min.set(-b.hx * n * .96, (u.y + .02 - h.y0 + h.m.oy) * n, -b.hz * n * .96); this.box.max.set(b.hx * n * .96, (b.y1 - h.y0 + h.m.oy) * n, b.hz * n * .96); this.m4.set(g.c, 0, g.s, a, 0, 1, 0, 0, -g.s, 0, g.c, c, 0, 0, 0, 1); if (bv.intersectsBox(this.box, this.m4)) continue; }
      return this.done(m, b);
    } return null;
  }
  /** Startplaetze: Sucher irgendwo, Verstecker verteilt und weit weg von ihm */
  spawns() {
    const R = this.rnd, live = this.live ?? this.reach, L = []; for (let i = 0; i < live.length; i++) if (live[i] && this.fy[i] > -.2) { let n = 0; for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const j = this.id(this.cx(i) + a * S, this.cz(i) + b * S); if (j >= 0 && live[j] && abs(this.fy[j] - this.fy[i]) < (this.P.rough ? .2 : .06)) n++; } if (n === 8) L.push(i); }
    const pick = (dS, dH, s, H) => { for (let k = 0; k < 200; k++) { const i = L[Math.floor(R() * L.length)], x = this.cx(i), z = this.cz(i), far = (p, d) => !p || (p[0] - x) * (p[0] - x) + (p[2] - z) * (p[2] - z) > d * d; if (far(s, dS) && H.every(h => far(h, dH)) && !this.put.some(p => p.y1 > this.fy[i] + .05 && p.y0 < this.fy[i] + 1.8 && hit2({ x, z, hx: .4, hz: .4, r: R0 }, p))) return this.look(x, this.fy[i], z); } return null; };
    if (!L.length) return this.W.J.spawns; const s = pick(0, 0, null, []), H = []; for (let k = 0; k < 8; k++) { let p = null; for (let f = 1; !p && f > .1; f *= .7) p = pick(6 * f, 3 * f, s, H); H.push(p ?? s); } return { seeker: [s], hider: H };
  }
  /** Blick dorthin, wo am meisten Platz ist */
  look(x, y, z) { let b = -1, g = 0; const d = new V3(); [[0, -1], [-H2, -H2], [-1, 0], [-H2, H2], [0, 1], [H2, H2], [1, 0], [H2, -H2]].forEach(([a, c], k) => { d.set(a, 0, c); let D = this.cast(x, y + 1.2, z, d, 12)?.distance ?? 12; for (const p of this.put) if (p.y1 > 1) { for (let t = .4; t < D; t += .3) if (hit2({ x: x + a * t, z: z + c * t, hx: .1, hz: .1, r: R0 }, p)) { D = t; break; } } if (D > b + .01) { b = D; g = k * 45; } }); return [x, y, z, g]; }
}

/** Pruefsumme eines Aufbaus: muss auf allen Geraeten gleich sein */
export function sum(L) { let h = 2166136261; const n = v => { h = Math.imul(h ^ Math.round(v * 1000), 16777619); }; for (const i of L.items) if (i) { i.p.forEach(n); i.q.forEach(n); } else n(-7); for (const b of L.solid) b.forEach(n); for (const s of [...L.spawns.seeker, ...L.spawns.hider]) s.forEach(n); return h >>> 0; }
