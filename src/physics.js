// Kapsel-Physik gegen die Welt-BVH: laufen, springen, an Waenden gleiten, Stufen steigen.
import * as THREE from 'three';
const G = -13, tmpBox = new THREE.Box3(), seg = new THREE.Line3(), a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), before = new THREE.Vector3();

export class Body {
  constructor() { this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.r = .3; this.h = 1.75; this.ground = false; this.air = 0; }
  /** Groesse fuer Mensch oder Gegenstand [Breite, Hoehe, Tiefe] */
  shape(size) { if (!size) { this.r = .28; this.h = 1.72; } else { const w = Math.min(size[0], size[2]) / 2; this.r = Math.max(.05, Math.min(.42, w * .86, size[1] * .5)); this.h = Math.max(this.r * 2 + .001, Math.min(size[1], 1.9)); } }
  step(world, dt, wish, speed, jump) {
    const acc = this.ground ? 14 : 4; const k = 1 - Math.exp(-acc * dt); this.vel.x += (wish.x * speed - this.vel.x) * k; this.vel.z += (wish.z * speed - this.vel.z) * k;
    this.air = this.ground ? 0 : this.air + dt; if (jump && this.air < .1 && this.vel.y < 1) { this.vel.y = jump; this.air = 1; this.ground = false; }
    this.vel.y = Math.max(-25, this.vel.y + G * dt); const move = this.vel.length() * dt, n = Math.min(12, Math.ceil(move / (this.r * .6)) || 1); for (let i = 0; i < n; i++) this.sub(world, dt / n);
    return this.pos.y < world.floorY;
  }
  sub(world, dt) {
    this.pos.addScaledVector(this.vel, dt); const r = this.r; seg.start.set(this.pos.x, this.pos.y + r, this.pos.z); seg.end.set(this.pos.x, this.pos.y + this.h - r, this.pos.z); before.copy(seg.start); let steep = 0;
    for (let it = 0; it < 2; it++) {
      tmpBox.makeEmpty().expandByPoint(seg.start).expandByPoint(seg.end).expandByScalar(r);
      world.bvh.shapecast({ intersectsBounds: x => x.intersectsBox(tmpBox), intersectsTriangle: t => { const dist = t.closestPointToSegment(seg, a, b); if (dist < r) { const depth = r - dist; if (dist < 1e-6) { t.getNormal(d); if (d.dot(this.vel) > 0) d.negate(); } else d.copy(b).sub(a).divideScalar(dist); if (d.y > .55) steep = Math.max(steep, d.y); seg.start.addScaledVector(d, depth); seg.end.addScaledVector(d, depth); } } });
    }
    d.copy(seg.start).sub(before); this.ground = (d.y > Math.abs(dt * this.vel.y * .25) || steep > .55) && this.vel.y <= 1.5; const L = Math.max(0, d.length() - 1e-5); d.normalize(); this.pos.addScaledVector(d, L);
    if (this.ground) this.vel.y = Math.min(0, this.vel.y) * .2; else { const v = d.dot(this.vel); if (v < 0) this.vel.addScaledVector(d, -v); }
  }
  /** Passt eine Kapsel dieser Groesse hierher? */
  fits(world, size) {
    const o = new Body(); o.shape(size); const r = o.r * .82; seg.start.set(this.pos.x, this.pos.y + r + .05, this.pos.z); seg.end.set(this.pos.x, Math.max(this.pos.y + r + .06, this.pos.y + o.h - r), this.pos.z); tmpBox.makeEmpty().expandByPoint(seg.start).expandByPoint(seg.end).expandByScalar(r);
    let hit = false; world.bvh.shapecast({ intersectsBounds: x => !hit && x.intersectsBox(tmpBox), intersectsTriangle: t => { if (t.closestPointToSegment(seg, a, b) < r) return hit = true; } }); return !hit;
  }
}
