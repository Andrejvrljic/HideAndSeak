// Raeumt eine Map vor jeder Runde um: Zwischenwaende, geschlossene Tueren, Moebel, Kleinkram und Startplaetze.
// Alle Spieler rechnen dasselbe aus derselben Zufallszahl aus. Deshalb hier NUR + - * / und Wurzeln (auf jedem Geraet bitgenau gleich),
// kein Math.sin/cos/atan2/hypot (die duerfen sich zwischen Safari und Chrome in der letzten Stelle unterscheiden).
import * as THREE from 'three';
import { SZENEN } from './szenen.js';
const S = .25, H2 = Math.sqrt(.5), QT = [[0, 1], [H2, H2], [1, 0], [H2, -H2]], DIR = [[1, 0], [-1, 0], [0, 1], [0, -1]], V3 = THREE.Vector3, DOWN = new V3(0, -1, 0), abs = Math.abs, sq = Math.sqrt;

/** Bauplan je Map. Masse in Metern, z ist nach vorn negativ.
 *  top: Hoehe, aus der der Boden gesucht wird; floor: erlaubte Bodenhoehen; levels: feste Ablagen (Werkbank, Palettenregal); gap: Abstand zur Wand
 *  walls: Zwischenwand bei x (oder z) von a bis b, p = Wahrscheinlichkeit, door = Durchgangsbreite; doors: Tueren, die zu sein koennen */
export const PLAN = {
  villa: {
    top: 1.3, sTop: 1.3, floor: [-.05, .05], levels: [.92], gap: .035, flat: .05, up: .05, align: 1, post: 'lack',
    regions: [[0, -6.6, 9.6, 0], [9.6, -6.6, 14, 0], [0, -11.2, 5, -6.6], [5, -11.2, 9.2, -6.6], [9.2, -11.2, 14, -6.6]],
    wahl: [[], [], [{ x: 8.12, a: -6.51, b: -.15, h: 3.2, m: 'putz', t: .11, door: 1.15 }], [{ z: -4.95, a: .15, b: 9.45, h: 3.2, m: 'gruen', t: .13, door: 1.3 }], [{ z: -4.95, a: .15, b: 9.45, h: 3.2, m: 'gruen', t: .13, door: 1.3 }, { x: 8.12, a: -4.88, b: -.15, h: 3.2, m: 'putz', t: .11, door: 1.15 }]],
    walls: [{ x: 9.6, a: -4.9, b: -1.7, h: 3.2, m: 'putz', t: .13, p: .5 }],
    doors: [{ z: -6.6, a: 2.2, b: 3.3, h: 2.25 }, { z: -6.6, a: 6.4, b: 8, h: 2.45 }, { z: -6.6, a: 11.2, b: 12.3, h: 2.25 }, { x: 5, a: -10.1, b: -9, h: 2.25 }, { x: 9.2, a: -8.7, b: -7.6, h: 2.25 }],
  },
  halle: {
    top: 1.05, sTop: 2.9, floor: [-.02, .56], keep: [[19.8, -7.2, 21.3, -5.8], [3.8, -9.3, 5, -7.9], [16.9, -12.3, 17.8, -10]], levels: [.92, .144, 1.275, 1.419, 2.575, 2.719], gap: .05, flat: .06, up: .05, post: 'stahl',
    regions: [[0, -13, 5.4, -8.6], [17.6, -12.4, 23.7, -9.9], [0, -13, 24, 0]],
    blocks: { p: .7, m: 'contain', size: [4.4, 2.5, 2.3], at: [[9.9, -6.9], [14.4, -6.9], [20.2, -2.7], [3.2, -6.7]] },
    walls: [{ x: 7, a: -5.9, b: -.2, h: 2.6, m: 'holz', door: 1.4, p: .5 }, { x: 11.2, a: -12.8, b: -10.2, h: 2.6, m: 'blau', door: 1.3, p: .5 }, { x: 18, a: -5.8, b: -.2, h: 2.6, m: 'holz', door: 1.5, p: .5 }, { z: -4.64, a: 8.3, b: 12.2, h: 2.5, m: 'blau', p: .4 }, { z: -4.64, a: 12.3, b: 16.2, h: 2.5, m: 'holz', p: .4 }, { z: -9.1, a: 8.3, b: 12.2, h: 2.5, m: 'holz', p: .4 }, { z: -9.1, a: 12.3, b: 16.2, h: 2.5, m: 'blau', p: .4 }, { x: 12.25, a: -9, b: -4.7, h: 2.5, m: 'holz', door: 1.6, p: .5 }, { x: 5.9, a: -8.4, b: -4.4, h: 2.4, m: 'blau', p: .3 }],
  },
  gasse: {
    top: 1, sTop: 1, floor: [-.05, .15], levels: [.9, .33], gap: .17, flat: .08, up: .05, post: 'stahl',
    regions: [[2.7, 0, 9.3, 5.6], [24, -15, 33.4, -9], [0, -15, 24, 0]],
    walls: [{ x: 10, a: -6.4, b: -.25, h: 2.3, m: 'holz', door: 1.5, p: .5 }, { z: -7.4, a: .3, b: 8.6, h: 2.3, m: 'holz', door: 1.5, p: .5 }, { x: 15.4, a: -13, b: -8, h: 2.3, m: 'holz', p: .5 }, { x: 15, a: -5.8, b: -.25, h: 2.3, m: 'holz', door: 1.5, p: .5 }, { z: -6.6, a: 16.2, b: 23.7, h: 2.3, m: 'holz', door: 1.6, p: .5 }, { z: -10.6, a: 5.2, b: 12.4, h: 2.3, m: 'holz', door: 1.6, p: .4 }, { x: 6.3, a: 1.5, b: 5.5, h: 3.04, m: 'gwand', door: 1.2, p: .55 }, { x: 26.4, a: -12.7, b: -9.1, h: 2.3, m: 'holz', p: .5 }, { x: 29.4, a: -14.9, b: -11.4, h: 2.3, m: 'holz', p: .5 }],
  },
  fort: {
    top: .9, sTop: 2.2, floor: [-.95, .28], keep: [[9.3, -.7, 12.8, 3.1]], levels: [1, 1.8], gap: .14, flat: .3, up: .25, rough: .07, post: 'balken', stay: [/boulder|lifebuoy|trunk/, 2], pier: [9.2, 4, 12.5, 23],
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
  /** Kommt man zu Fuss bis auf d an die Vorderseite von p heran? (mehrere freie Zellen, nicht nur eine Ritze) */
  heran(p, d = 1.1) { const l = this.live ?? this.reach, x0 = p.x + (p.F?.[0] ?? 0) * .4, z0 = p.z + (p.F?.[1] ?? 0) * .4; let n = 0; for (let x = x0 - d; x <= x0 + d; x += S) for (let z = z0 - d; z <= z0 + d; z += S) { const i = this.id(x, z); if (i >= 0 && l[i]) n++; } return n; }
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
    for (const m of L) m.back = 3;     // alle Modelle schauen nach +z
    /* Haengelampen sind nicht begehbar gespeichert: hohe Schraenke sollen trotzdem nicht hineinragen */
    this.hang = J.items.filter(r => r[9] && /lamp|light|chandelier|fan$/i.test(J.assets[r[0]].id)).map(r => { const s = J.assets[r[0]].size, e = Math.max(s[0], s[2]) / 2 * r[8]; return { x: r[1], z: r[3], y0: r[2], y1: r[2] + s[1] * r[8], hx: e, hz: e, r: R0 }; });
  }
  /** Ablageflaechen: feste (Werkbank, Palettenregal) und auf Moebeln (Tischplatte, Regalbretter) */
  surfaces() {
    const P = this.P, up = this.up = []; for (const r of P.regions) for (let x = r[0] + .1; x < r[2]; x += .2) for (let z = r[1] + .1; z < r[3]; z += .2) { if (P.regions[this.region(x, z)] !== r) continue; this.R.origin.set(x, P.sTop, z); this.R.direction.copy(DOWN); for (const h of this.W.base.raycast(this.R, THREE.DoubleSide, 0, P.sTop)) if (P.levels.some(l => abs(l - h.point.y) < .012) && abs(h.face.normal.y) > .95) up.push({ x, z, y: h.point.y }); }
    this.top = new Map(); for (const id of this.hosts) this.oben(id);
  }
  flaeche(id) {
    const b = this.W.propCol(id), l = []; if (!b) return l; const B = b.getBoundingBox(this.box.clone()); for (let x = B.min.x + .05; x < B.max.x; x += .1) for (let z = B.min.z + .05; z < B.max.z; z += .1) { this.R.origin.set(x, B.max.y + .5, z); this.R.direction.copy(DOWN); let a = 9; for (const h of b.raycast(this.R, THREE.DoubleSide).sort((p, q) => q.point.y - p.point.y)) { const y = h.point.y; if (y > .04 && y < 1.62 && a - y > .2 && abs(h.face.normal.y) > .95) l.push([x, y, z]); a = y; } } return l;
  }

  // ---------------------------------------------------------------- eine Runde
  arrange(seed) {
    if (!this.P) return null; const R = this.rnd = rng(seed), P = this.P; this.block.fill(0); this.live = null; this.count = this.flood(); this.put = []; this.boxes = []; this.keep = (P.keep ?? []).map(k => ({ x: (k[0] + k[2]) / 2, z: (k[1] + k[3]) / 2, hx: (k[2] - k[0]) / 2, hz: (k[3] - k[1]) / 2, r: R0 })); this.solid = []; this.edge = this.edges.map(l => l.slice());
    this.build(); this.out = new Array(this.M.length).fill(null); this.used = new Set(); this.res = []; this.szene = 0; const L = this.M.filter(Boolean); this.lines = new Map(); this.restRaum = null; this.uebrig = [];
    /* 1. ganze Szenen (Wohnzimmer, Werkbank, Cafe ...), 2. was uebrig ist: zu seinesgleichen oder an die Wand */
    SZENEN[this.W.id]?.(this, R); for (const m of L) if (!this.out[m.i]) this.used.delete(m); for (const m of L.filter(m => !this.used.has(m)).sort((a, b) => b.vol - a.vol || a.i - b.i)) { this.szene++; this.uebrig.push(m.id); const b = this.rest(m); if (b) this.used.add(m); }
    const out = this.out;
    return { items: out, boxes: this.boxes, solid: this.solid, spawns: this.spawns(), mirror: !!(seed & 1) };
  }
  build() {
    const P = this.P, R = this.rnd; if (P.blocks && R() < P.blocks.p) { const B = P.blocks, at = B.at[Math.floor(R() * B.at.length)], [w, h, d] = B.size, x = at[0] + (R() - .5) * .8, z = at[1] + (R() - .5) * .3, b = { x, z, hx: w / 2, hz: d / 2, y0: 0, y1: h, r: R0 }; if (this.claim(b)) { this.put.push(b); this.solid.push([x - w / 2, 0, z - d / 2, x + w / 2, h, z + d / 2]); this.container(B.m, b); } }
    const wahl = P.wahl ? P.wahl[Math.floor(R() * P.wahl.length)] : []; this.variante = P.wahl?.indexOf(wahl) ?? 0; for (const w of [...wahl, ...P.walls ?? []]) { const go = R() < (w.p ?? 2), u = R(), v = R(); if (go) for (let k = 0; k < 5; k++) if (this.wall(w, (u + k * .31) % 1, v)) break; }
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
  free(b, host, e = .012, ex = null) {
    for (const p of this.put) if (p !== host && p !== ex && b.y0 < p.y1 - .004 && b.y1 > p.y0 + .004 && hit2(b, p)) return false; for (const p of this.hang) if (b.y1 > p.y0 && hit2(b, p)) return false; if (!host) { for (const p of this.keep) if (hit2(b, p)) return false; for (const p of this.res) if (p.szene !== this.szene && hit2(b, p)) return false; }
    this.box.min.set(-b.hx + e, b.y0 + (host ? .016 : .05 + (this.P.rough ?? 0)), -b.hz + e); this.box.max.set(b.hx - e, Math.max(b.y0 + .07 + (this.P.rough ?? 0), b.y1), b.hz - e); const q = b.r; this.m4.set(q.c, 0, q.s, b.x, 0, 1, 0, 0, -q.s, 0, q.c, b.z, 0, 0, 0, 1); return !this.W.base.intersectsBox(this.box, this.m4);
  }
  /** Steht der Gegenstand rundum auf? Liefert die Hoehe */
  stand(b) { const f = [], tol = .022 + (this.P.rough ?? 0) * (b.hx + b.hz > 1 ? 3 : 1.5); for (const [u, v] of [[0, 0], [.8, .8], [-.8, .8], [.8, -.8], [-.8, -.8]]) { const y = this.floorY(b.x + rx(b.r, u * b.hx, v * b.hz), b.z + rz(b.r, u * b.hx, v * b.hz)); if (!(y === y)) return NaN; f.push(y); } const lo = Math.min(...f), hi = Math.max(...f); return hi - lo > tol ? NaN : this.P.rough ? f[0] * .5 + lo * .5 : hi; }
  done(m, b, sink = 0) { b.m = m; this.put.push(b); const x = b.x - rx(b.r, m.ox, m.oz), z = b.z - rz(b.r, m.ox, m.oz), q = new THREE.Quaternion(0, b.r.y, 0, b.r.w).multiply(m.tilt); return { p: [x, b.y0 - m.oy - sink, z], q: [q.x, q.y, q.z, q.w] }; }
  floor(m, reg) {
    const R = this.rnd, P = this.P, rock = /boulder/.test(m.id), nr = this.cells.length;
    const high = m.back >= 0 && m.h > 1.25; for (let k = 0; k < (high ? 900 : 260); k++) {
      const g = k < 130 ? reg : Math.floor(R() * nr); if (P.stay?.[0].test(m.id) && g !== P.stay[1]) continue; const wall = !rock && (high ? k < 700 : k % 130 < 110), L = wall ? this.edge[g] : this.cells[g]; if (!L.length) continue; const c = L[Math.floor(R() * L.length)], b = { hx: m.hx, hz: m.hz }; let e = null;
      if (wall) {
        e = c; /* Rueckseite m.back (lokal) zeigt zur Wand e.k (Welt) */ let t = 0; for (; t < 4; t++) { const q = mk(...QT[t]), B = DIR[m.back < 0 ? 3 : m.back]; if (rx(q, B[0], B[1]) * DIR[e.k][0] + rz(q, B[0], B[1]) * DIR[e.k][1] > .5) break; } b.r = turn(t, m.max > 1 || P.align ? (R() - .5) * .012 : (R() - .5) * .1);
        const dep = (m.back >= 0 && m.back < 2 ? m.hx : m.hz) + P.gap + (m.max > 1 ? 0 : R() * .06), s = (R() - .5) * S; if (e.k < 2) { b.x = e.at - DIR[e.k][0] * dep; b.z = e.z + s; } else { b.z = e.at - DIR[e.k][1] * dep; b.x = e.x + s; }
      } else { const x = this.cx(c) + (R() - .5) * S, z = this.cz(c) + (R() - .5) * S, al = P.align && m.max > .5 || m.max > 1.6; b.x = x; b.z = z; b.r = turn(Math.floor(R() * 4), al ? (R() - .5) * (R() < .7 ? .02 : .3) : (R() - .5) * .8284); }
      if (rock && P.pier && b.x > P.pier[0] - m.max / 2 && b.x < P.pier[2] + m.max / 2 && b.z > P.pier[1] - m.max / 2) continue; const y = this.stand(b); if (!(y === y)) continue; b.y0 = y; b.y1 = y + m.h; if (e && !this.leans(b, m, e) || !this.free(b)) continue; if (m.h > .3 && m.hx * m.hz > .02 && !this.claim(b, P.rough ? 10 : 5)) continue; return this.done(m, b, rock ? m.h * .16 : 0);
    } return null;
  }
  /** Ist hinter dem Moebel wirklich glatte Wand (kein Fenster, keine Ecke)? */
  leans(b, m, e) {
    const side = m.back >= 0 && m.back < 2, w = (side ? m.hz : m.hx) * .85, d = new V3(DIR[e.k][0], 0, DIR[e.k][1]), D = side ? m.hx : m.hz; if (e.e != null) { const c = e.k < 2 ? b.z : b.x; return c - w > e.a && c + w < e.e; }
    for (const u of [-w, 0, w]) for (const y of m.h > .7 ? [.3, Math.min(m.h * .9, 1.7)] : [Math.min(.3, m.h * .8)]) { const x = b.x + (e.k < 2 ? 0 : u), z = b.z + (e.k < 2 ? u : 0), h = this.cast(x, b.y0 + y, z, d, D + .9); if (!h || abs((e.k < 2 ? h.point.x : h.point.z) - e.at) > this.P.flat) return false; if (this.W.baseOwn[h.faceIndex] === -2 && this.W.id === 'villa') return false; } return true;
  }
  // ---------------------------------------------------------------- Werkzeuge fuer Szenen (szenen.js)
  // Jeder Gegenstand schaut in seinem Modell nach +z. Ein gestellter Gegenstand p hat p.F (vorn) und p.L (seitlich) als Weltrichtung.
  /** Noch freien Gegenstand holen: Namen der Reihe nach probieren */
  T(...ids) { for (const id of ids) { const l = this.M.filter(m => m && m.id === id && !this.used.has(m)); if (l.length) { const m = l[Math.floor(this.rnd() * l.length)]; this.used.add(m); return m; } } return null; }
  alle(...ids) { const l = []; for (const id of ids) for (let m; (m = this.T(id));) l.push(m); return l; }
  gib(...l) { for (const m of l.flat()) if (m && !this.out[m.i]) this.used.delete(m); return null; }
  /** Alles oder nichts: bis zu n Versuche, danach ist alles wie vorher */
  tx(fn, n = 8) {
    for (let k = 0; k < n; k++) { const s = [this.block.slice(), this.count, this.live, this.put.length, this.res.length, this.out.slice(), new Set(this.used)]; const r = fn(k); if (r) return r; this.block.set(s[0]); [, this.count, this.live] = s; this.put.length = s[3]; this.res.length = s[4]; this.out = s[5]; this.used = s[6]; } return null;
  }
  pose(m, x, z, D) { const c = Math.max(-1, Math.min(1, D[1])), w = sq((1 + c) / 2), r = w < 1e-4 ? mk(1, 0) : mk(D[0] / (2 * w), w), n = sq(r.y * r.y + r.w * r.w); return { x, z, hx: m.hx, hz: m.hz, r: mk(r.y / n, r.w / n) }; }
  dreh(D, t) { const n = 1 + t * t, c = (1 - t * t) / n, s = 2 * t / n; return [D[0] * c + D[1] * s, D[1] * c - D[0] * s]; }
  norm(x, z) { const n = sq(x * x + z * z) || 1; return [x / n, z / n]; }
  /** Halbe Ausdehnung von m (Blick D) in Richtung A */
  ext(m, D, A) { return abs(A[0] * D[1] - A[1] * D[0]) * m.hx + abs(A[0] * D[0] + A[1] * D[1]) * m.hz; }
  /** Hinstellen, wenn Platz ist. o.ex: darf diesen ueberlappen (Stuhl unterm Tisch), o.frei: so viel Platz davor freihalten */
  stell(m, x, z, D, o = {}) {
    if (!m) return null; const b = this.pose(m, x, z, D), y = this.stand(b); if (!(y === y)) return null; b.y0 = y; b.y1 = y + m.h; if (o.wand && !this.lehnt(b, m, D, o) || !this.free(b, null, .012, o.ex)) return null; if (o.in && (x < o.in[0] || x > o.in[2] || z < o.in[1] || z > o.in[3])) return null;
    if (m.h > .3 && m.hx * m.hz > .02 && !this.claim(b, o.tol ?? (this.P.rough ? 14 : this.W.id === 'villa' ? 3 : 12))) return null; this.out[m.i] = this.done(m, b, o.sink ?? 0); b.F = [b.r.s, b.r.c]; b.L = [b.r.c, -b.r.s];
    if (o.frei) { const q = this.pose(m, b.x + b.F[0] * (m.hz + o.frei / 2), b.z + b.F[1] * (m.hz + o.frei / 2), D); q.hz = o.frei / 2; q.szene = this.szene; this.res.push(q); } return b;
  }
  /** Gerade Wandstuecke eines Raums [x0, z0, x1, z1] */
  linien(r) {
    const key = r.join(), c = this.lines.get(key); if (c) return c; const G = [], tol = Math.max(.07, this.P.flat); for (const E of this.edge) for (const e of E) { if (e.x < r[0] || e.x > r[2] || e.z < r[1] || e.z > r[3]) continue; const t = e.k < 2 ? e.z : e.x; G.push({ k: e.k, at: e.at, t, p: e.e != null ? e : null }); }
    G.sort((a, b) => a.k - b.k || (a.p ? 1 : 0) - (b.p ? 1 : 0) || a.t - b.t || a.at - b.at); const L = []; for (const g of G) { const l = L.find(l => l.k === g.k && !l.p === !g.p && abs(l.at - g.at) < tol && g.t - l.e < .3 && g.t - l.e > -.3 && (!g.p || l.p.a === g.p.a)); if (l) { l.e = Math.max(l.e, g.t); const o = l.k % 2 ? 1 : -1; l.at = o > 0 ? Math.max(l.at, g.at) : Math.min(l.at, g.at); } else L.push({ k: g.k, at: g.at, a: g.t, e: g.t, p: g.p }); }
    for (const l of L) { l.a -= .125; l.e += .125; if (l.p) { l.a = Math.max(l.a, l.p.a); l.e = Math.min(l.e, l.p.e); } } const o = L.filter(l => l.e - l.a > .3); this.lines.set(key, o); return o;
  }
  lehnt(b, m, D, o) {
    const l = o.wand; if (l.p) return true; const d = new V3(DIR[l.k][0], 0, DIR[l.k][1]), A = l.k < 2 ? [0, 1] : [1, 0], w = this.ext(m, D, A) * .88; for (const u of [-w, 0, w]) for (const y of m.h > .7 ? [.3, Math.min(m.h * .9, 1.7)] : [Math.min(.3, m.h * .8)]) { const x = b.x + A[0] * u, z = b.z + A[1] * u, h = this.cast(x, b.y0 + y, z, d, 1.6 + m.max); if (!h || abs((l.k < 2 ? h.point.x : h.point.z) - l.at) > this.P.flat) return false; if (this.W.baseOwn[h.faceIndex] === -2 && this.W.id === 'villa') return false; } return true;
  }
  /** Mit dem Ruecken an die Wand. wo: 'mitte' | 'ecke' | sonst irgendwo; quer: laengs zur Wand (Auto), vorn: Gesicht zur Wand (Kanone), nah: in der Naehe von {x, z} */
  wand(m, r, o = {}) {
    if (!m) return null; const R = this.rnd, L = this.linien(r), C = [], w = o.quer ? m.hz : m.hx, dep = o.quer ? m.hx : m.hz; for (const l of L) {
      if (o.k && !o.k.includes(l.k)) continue; const lo = l.a + w + .02, hi = l.e - w - .02, len = l.e - l.a; if (hi < lo - .1) continue; const mid = (lo + hi) / 2, sp = Math.max(0, hi - lo), T = o.wo === 'mitte' ? [mid, mid + (R() - .5) * Math.min(.5, sp), mid + (R() - .5) * sp] : o.wo === 'ecke' ? [lo + R() * .05, hi - R() * .05] : [lo + R() * sp, lo + R() * sp, lo + R() * sp, lo + R() * sp];
      T.forEach((t, i) => { const g = (o.gap ?? this.P.gap) + dep, n = DIR[l.k], x = l.k < 2 ? l.at - n[0] * g : t, z = l.k < 2 ? t : l.at - n[1] * g; let s = R() - (o.wo === 'mitte' ? i * .4 : 0) + Math.min(len, 4) * (o.wo === 'mitte' ? .15 : 0); if (o.nah) { const e = x - o.nah.x, f = z - o.nah.z; s -= sq(e * e + f * f) * .8; } C.push({ s, x, z, l }); }); }
    C.sort((a, b) => b.s - a.s); for (const c of C.slice(0, o.n ?? 36)) { const n = DIR[c.l.k]; let D = o.vorn ? [n[0], n[1]] : [-n[0], -n[1]]; if (o.quer) D = R() < .5 ? [D[1], D[0]] : [-D[1], -D[0]]; D = this.dreh(D, (R() - .5) * (o.j ?? .012)); const b = this.stell(m, c.x, c.z, D, { ...o, wand: c.l }); if (b) { b.linie = c.l; return b; } } return null;
  }
  /** Schraeg in eine Zimmerecke, Blick in den Raum */
  ecke(m, r, o = {}) {
    if (!m) return null; const R = this.rnd, L = this.linien(r), C = []; for (const a of L) if (a.k < 2) for (const b of L) if (b.k > 1) { const x = a.at, z = b.at; if (Math.min(abs(a.a - z), abs(a.e - z)) > .45 || Math.min(abs(b.a - x), abs(b.e - x)) > .45) continue; let s = R(); if (o.nah) { const e = x - o.nah.x, f = z - o.nah.z; s -= sq(e * e + f * f) * .8; } C.push({ s, x, z, D: [-DIR[a.k][0] * H2, -DIR[b.k][1] * H2] }); }
    C.sort((a, b) => b.s - a.s); for (const c of C) for (const e of [.03, .15]) { const rund = o.rund, g = rund ? Math.max(m.hx, m.hz) * 1.36 + .05 + e : m.hx + m.hz + .05 + e, b = this.stell(m, c.x + c.D[0] * g, c.z + c.D[1] * g, this.dreh(c.D, (R() - .5) * (rund ? 2 : .16)), o); if (b) { b.eck = c; return b; } } return null;
  }
  vor(m, p, o = {}) { if (!m || !p) return null; const R = this.rnd, D = this.dreh(o.D ?? p.F, (R() - .5) * (o.j ?? .05)), g = p.hz + (o.g ?? .4) + this.ext(m, D, p.F), q = o.q ?? 0; return this.stell(m, p.x + p.F[0] * g + p.L[0] * q, p.z + p.F[1] * g + p.L[1] * q, D, o); }
  /** Seitlich daneben; rueck: hinten buendig */
  neben(m, p, o = {}) {
    if (!m || !p) return null; const R = this.rnd, S0 = o.s ?? (R() < .5 ? 1 : -1); for (const s of o.s ? [o.s] : [S0, -S0]) { const D = this.dreh(o.D ?? p.F, (R() - .5) * (o.j ?? .05)), g = p.hx + (o.g ?? .06) + this.ext(m, D, p.L), f = (o.rueck === false ? 0 : -p.hz + this.ext(m, D, p.F)) + (o.f ?? 0), x = p.x + p.L[0] * s * g + p.F[0] * f, z = p.z + p.L[1] * s * g + p.F[1] * f, l = o.an, t = l && (l.k < 2 ? z : x); if (l && (t - m.hx < l.a - .12 || t + m.hx > l.e + .12)) continue; const b = this.stell(m, x, z, D, o); if (b) { b.seite = s; b.linie = p.linie; return b; } } return null;
  }
  gegen(p) { return [-p.F[0], -p.F[1]]; }
  /** Gegenueber von p mit Abstand d; ist dort bald eine Wand, dann direkt an die Wand */
  gegenueber(m, p, d0, d1, max) {
    if (!m || !p) return null; const R = this.rnd, h = this.cast(p.x + p.F[0] * (p.hz + .05), p.y0 + .4, p.z + p.F[1] * (p.hz + .05), new V3(p.F[0], 0, p.F[1]), 9), W = h ? h.distance + .05 - 2 * m.hz - this.P.gap : 99, D = this.gegen(p); for (const d of [W >= d0 && W <= max ? W : d0 + R() * (d1 - d0), d0 + R() * (d1 - d0), d0]) if (d <= W + .001) for (const q of [(R() - .5) * .2, .35, -.35]) { const b = this.vor(m, p, { g: d, q, D, j: .01 }); if (b) return b; } return null;
  }
  /** Stuhl an die Tischseite A (Weltrichtung vom Tisch weg), seitlich um q verschoben; ein: so weit unter den Tisch geschoben */
  stuhl(m, t, A, q = 0, ein = .08, o = {}) { if (!m || !t) return null; const R = this.rnd, D = this.dreh([-A[0], -A[1]], (R() - .5) * (o.j ?? .16)), g = this.ext(t.m ?? t, t.F, A) + this.ext(m, D, A) - ein + R() * .1, B = [A[1], -A[0]]; return this.stell(m, t.x + A[0] * g + B[0] * q, t.z + A[1] * g + B[1] * q, D, { ex: t, ...o }); }
  /** Stuehle ringsum: erst die langen Seiten */
  stuehle(l, t, ein) {
    const m = t.m ?? t, F = t.F, L = t.L, lang = m.hx >= m.hz, A = lang ? F : L, B = lang ? L : F, h = Math.max(m.hx, m.hz), q = h > .9 ? h * .42 : 0, N = v => [-v[0], -v[1]], P = q ? [[A, q], [N(A), q], [A, -q], [N(A), -q], [B, 0], [N(B), 0]] : [[A, 0], [N(A), 0], [B, 0], [N(B), 0]]; let n = 0; for (const [a, k] of P) { if (!l.length) break; const s = this.stuhl(l[0], t, a, k, ein); if (s) { l.shift(); n++; } } return n;
  }
  /** Im Kreis um c {x, z, hx, hz}: Richtung A, Abstand g, Blick zur Mitte */
  rund(m, c, A, g, o = {}) { if (!m) return null; const D = this.dreh(o.D ?? [-A[0], -A[1]], (this.rnd() - .5) * (o.j ?? .12)), d = (c.r0 ?? Math.max(c.hx, c.hz)) + g + this.ext(m, D, A); return this.stell(m, c.x + A[0] * d, c.z + A[1] * d, D, o); }
  /** Mitten in den Raum (oder auf den Teppich), gerade ausgerichtet */
  mitte(m, r, o = {}) { if (!m) return null; const R = this.rnd, c = o.c ?? [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2], sp = o.sp ?? .3; for (let k = 0; k < (o.n ?? 14); k++) { const f = 1 + k * .25, D = o.D ? o.D : DIR[Math.floor(R() * 4)], b = this.stell(m, c[0] + (R() - .5) * sp * f, c[1] + (R() - .5) * sp * f, this.dreh([D[0], D[1]], (R() - .5) * (o.j ?? .02)), o); if (b) return b; } return null; }
  /** Obendrauf: u/v = erlaubter Bereich auf der Platte (-1..1 seitlich / hinten..vorn) */
  auf(m, p, o = {}) {
    if (!m || !p?.m?.flat) return null; const M = p.m, l = []; for (const [x, y, z] of this.oben(M.id)) { const a = x * M.sc - M.ox, b = z * M.sc - M.oz, u = a / M.hx, v = b / M.hz; if (o.u && (u < o.u[0] || u > o.u[1]) || o.v && (v < o.v[0] || v > o.v[1]) || o.y && y * M.sc < o.y || o.bis && y * M.sc > o.bis) continue; l.push({ x: p.x + rx(p.r, a, b), z: p.z + rz(p.r, a, b), y: p.y0 - M.oy + y * M.sc, o: p }); }
    const n = this.put.length, e = this.shelf(m, l, { k: o.k ?? 0, j: o.j ?? .1, n: 60 }); if (!e) return null; this.out[m.i] = e; const b = this.put[n]; b.F = [b.r.s, b.r.c]; b.L = [b.r.c, -b.r.s]; return b;
  }
  oben(id) { if (!this.top.has(id)) this.top.set(id, this.flaeche(id)); return this.top.get(id); }
  /** Kiste auf Kiste: gleiche Mitte, etwas verrutscht */
  stapel(m, p, o = {}) { if (!m || !p) return null; const R = this.rnd; for (let k = 0; k < 4; k++) { const D = this.dreh(o.D ?? p.F, (R() - .5) * (o.j ?? .14)), b = this.pose(m, p.x + (R() - .5) * .04 + (o.x ?? 0), p.z + (R() - .5) * .04 + (o.z ?? 0), D); b.y0 = p.y1 - (o.ein ?? .008); b.y1 = b.y0 + m.h; if (!this.free(b, p)) continue; this.out[m.i] = this.done(m, b); b.F = [b.r.s, b.r.c]; b.L = [b.r.c, -b.r.s]; b.host = p; return b; } return null; }
  /** Nebeneinander an einer Wand; gibt die gestellten zurueck, der Rest bleibt frei */
  reihe(l, r, o = {}) { l = l.filter(Boolean); if (!l.length) return []; const a = this.wand(l[0], r, o); if (!a) { this.gib(l); return []; } const G = [a]; let li = a, re = a; for (const m of l.slice(1)) { const g = (o.g ?? .05) + this.rnd() * (o.dg ?? .05); let b = this.neben(m, re, { ...o, s: 1, g, an: a.linie }); if (b) re = b; else if ((b = this.neben(m, li, { ...o, s: -1, g, an: a.linie }))) li = b; if (b) G.push(b); else this.gib(m); } return G; }
  /** Dicht gedraengt um das erste herum, moeglichst in der Ecke / an der Wand */
  haufen(l, a, o = {}) { const R = this.rnd, G = [a], c = a.eck ?? (a.linie ? { x: a.x - a.F[0] * 2, z: a.z - a.F[1] * 2 } : a); for (const m of l.filter(Boolean)) { const C = []; for (const p of G) if (p.y0 < .4) for (let k = 0; k < 12; k++) { const D = this.dreh([0, 1], (R() - .5) * 8), A = this.dreh([0, 1], [0, .27, .58, 1, 1.73, 3.73, 999, -3.73, -1.73, -1, -.58, -.27][k]), e = this.ext(p.m, p.F, A) + this.ext(m, D, A) + (o.g ?? .03) + R() * .05, x = p.x + A[0] * e, z = p.z + A[1] * e; C.push({ x, z, D, s: (x - c.x) * (x - c.x) + (z - c.z) * (z - c.z) + R() * .4 }); } C.sort((p, q) => p.s - q.s); let b = null; for (const q of C.slice(0, 16)) if ((b = this.stell(m, q.x, q.z, q.D, o))) break; if (b) G.push(b); else this.gib(m); } return G; }
  /** Feste Ablagen (Kuechenzeile, Werkbank, Regalboden) im Bereich r: Ruecken zur Wand */
  theke(m, r, o = {}) {
    if (!m) return null; const R = this.rnd, l = this.up.filter(u => u.x > r[0] && u.x < r[2] && u.z > r[1] && u.z < r[3] && (!o.y || abs(u.y - o.y) < .02)); if (!l.length) return null; const d = new V3(); for (let n = 0; n < 40; n++) { const u = l[Math.floor(R() * l.length)]; let g = .75, k = -1; for (let i = 0; i < 4; i++) { const h = this.cast(u.x, u.y + .12, u.z, d.set(DIR[i][0], 0, DIR[i][1]), .75); if (h && h.distance < g) { g = h.distance; k = i; } } const D0 = k < 0 ? DIR[2 + Math.floor(R() * 2)] : [-DIR[k][0], -DIR[k][1]], t = k < 0 ? 0 : g - m.hz - (m.hz > .3 ? .015 : .05), D = this.dreh([D0[0], D0[1]], (R() - .5) * .16), b = this.pose(m, u.x - D0[0] * t, u.z - D0[1] * t, D); b.y0 = u.y; b.y1 = u.y + m.h; let ok = 1; for (const [e, f] of [[.8, .6], [-.8, .6], [.8, -.8], [-.8, -.8]]) { const h = this.cast(b.x + rx(b.r, e * b.hx, f * b.hz), u.y + .06, b.z + rz(b.r, e * b.hx, f * b.hz), DOWN, .12); if (!h || abs(h.point.y - u.y) > .015) ok = 0; } if (!ok || !this.free(b, b)) continue; this.out[m.i] = this.done(m, b); b.F = [b.r.s, b.r.c]; b.L = [b.r.c, -b.r.s]; return b; } return null;
  }
  /** Paletten: zusammenhaengende Ablageflaechen der Hoehe y als Rechtecke */
  paletten(y) { const G = []; for (const u of this.up) if (abs(u.y - y) < .012) { const g = G.find(g => u.x > g.x0 - .32 && u.x < g.x1 + .32 && u.z > g.z0 - .32 && u.z < g.z1 + .32 && Math.max(u.x, g.x1) - Math.min(u.x, g.x0) < 1.3); if (g) { g.x0 = Math.min(g.x0, u.x); g.x1 = Math.max(g.x1, u.x); g.z0 = Math.min(g.z0, u.z); g.z1 = Math.max(g.z1, u.z); } else G.push({ x0: u.x, x1: u.x, z0: u.z, z1: u.z }); } return G.filter(g => g.x1 - g.x0 > .7).map(g => ({ x: (g.x0 + g.x1) / 2, z: (g.z0 + g.z1) / 2, y1: y, y0: 0, r: R0, F: [0, 1], L: [1, 0] })); }
  /** Auf eine Palette p an Stelle (a, b) */
  aufPalette(m, p, a, b, D) { return this.stapel(m, p, { x: a, z: b, D, ein: 0, j: .06 }); }
  misch(l) { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }
  /** Reifen & Co. hinlegen: um die Seitenachse gekippt */
  leg(m) { if (!m) return null; const q = new THREE.Quaternion(H2, 0, 0, H2).multiply(m.tilt); return { ...m, tilt: q, flat: false, h: 2 * m.hz, hz: m.h / 2, oy: -(m.oz + m.hz), oz: m.oy + m.h / 2, max: Math.max(2 * m.hx, m.h) }; }
  /** Uebrig gebliebenes: Kleines auf eine passende Ablage, Gleiches zu Gleichem, sonst an die Wand */
  rest(m) {
    const P = this.P, al = this.restRaum ?? P.regions.filter((r, i) => (P.weight?.[i] ?? 1) > .25), natur = P.stay?.[0].test(m.id); let b = null; if (!natur) {
      if (m.h < .95 && m.max < .7 && /box_0|crate|container|jerry|boombox|lamp|vase|book|basket|laptop|chess|gamepad|bust|microwave|Television|bucket|lantern|chest$|drill_press_01|shark|cement/i.test(m.id)) { const top = []; for (const p of this.put) if (p.m && this.hosts.has(p.m.id) && p.m.flat && p.y0 < .6) for (const [x, y, z] of this.oben(p.m.id)) { const a = x * p.m.sc - p.m.ox, c = z * p.m.sc - p.m.oz; top.push({ x: p.x + rx(p.r, a, c), z: p.z + rz(p.r, a, c), y: p.y0 - p.m.oy + y * p.m.sc, o: p }); } const e = this.shelf(m, top, { k: 0, n: 90 }); if (e) return this.out[m.i] = e; if (this.W.id !== 'fort') for (const r of this.misch(P.regions.slice())) if ((b = this.theke(m, r))) return b; }
      if (/barrel|fass|crate|cement|container|can$|bag|box_0|bucket|planter|Shelf/i.test(m.id)) for (const p of this.misch(this.put.filter(p => p.m && p.F && p.m.id === m.id && p.y0 < .6 && !p.host))) { if (/crate_0|cement|container|box_01$/.test(m.id) && !/utility|planter/.test(m.id) && !this.put.some(q => q.host === p) && (b = this.stapel(m, p, { j: .08 }))) return b; if ((b = this.neben(m, p, { g: .05 }))) return b; }
      if (m.id === 'old_tyre') { const l = this.leg(m); for (const r of this.misch(al.slice())) if ((b = this.wand(l, r, { wo: 'ecke' }))) return b; } for (const r of this.misch(al.slice())) if ((b = this.wand(m, r, { wo: this.rnd() < .6 ? 'ecke' : '' }))) return b;
      /* Grosses Moebel ohne freie Wand: diese Runde weglassen statt mitten in den Raum stellen */ if (this.W.id === 'villa' && m.max > .85) return null;
    } return this.out[m.i] = this.floor(m, natur ? P.stay[1] : Math.floor(this.rnd() * P.regions.length));
  }
  shelf(m, top, o = {}) {
    const R = this.rnd; if (!top.length) return null; const d = new V3(); for (let k = 0; k < (o.n ?? 160); k++) {
      const u = top[Math.floor(R() * top.length)], b = { x: u.x + (R() - .5) * .08, z: u.z + (R() - .5) * .08, hx: m.hx, hz: m.hz, y0: u.y, y1: u.y + m.h, r: null }; if (u.o?.m === m) continue; const h = u.o; if (h && m.max > 2 * Math.max(h.hx, h.hz) * 1.02) continue; const t = turn(o.k ?? Math.floor(R() * 4), (R() - .5) * (o.j ?? .12)); b.r = h ? mk(h.r.y * t.w + h.r.w * t.y, h.r.w * t.w - h.r.y * t.y) : t;
      let ok = true; const bv = h && this.W.propCol(h.m.id), q = h?.r, loc = (x, z) => { const a = x - h.x, c = z - h.z; return [(q.c * a - q.s * c + h.m.ox) / h.m.sc, (q.s * a + q.c * c + h.m.oz) / h.m.sc]; };
      for (const [e, f] of [[0, 0], [.72, .72], [-.72, .72], [.72, -.72], [-.72, -.72]]) { const x = b.x + rx(b.r, e * b.hx, f * b.hz), z = b.z + rz(b.r, e * b.hx, f * b.hz); let y = null; if (h) { const [a, c] = loc(x, z); this.R.origin.set(a, (u.y + .06 - h.y0 + h.m.oy) / h.m.sc, c); this.R.direction.copy(DOWN); const i = bv.raycastFirst(this.R, THREE.DoubleSide, 0, .2); y = i && i.point.y * h.m.sc + h.y0 - h.m.oy; } else { const i = this.cast(x, u.y + .06, z, DOWN, .2); y = i && i.point.y; } if (y == null || abs(y - u.y) > .015) { ok = false; break; } }
      if (!ok || !this.free(b, h ?? b)) continue; b.host = h;
      if (h) { /* nicht durch Regalbretter oder Lehnen ragen */ const [a, c] = loc(b.x, b.z), n = 1 / h.m.sc, y = -h.r.y * b.r.w + h.r.w * b.r.y, w = h.r.w * b.r.w + h.r.y * b.r.y, g = mk(y, w); this.box.min.set(-b.hx * n * .96, (u.y + Math.min(.09, m.h * .7) - h.y0 + h.m.oy) * n, -b.hz * n * .96); this.box.max.set(b.hx * n * .96, (b.y1 - h.y0 + h.m.oy) * n, b.hz * n * .96); this.m4.set(g.c, 0, g.s, a, 0, 1, 0, 0, -g.s, 0, g.c, c, 0, 0, 0, 1); if (bv.intersectsBox(this.box, this.m4)) continue; }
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
