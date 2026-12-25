// Sichtbare Mitspieler: realistische Figuren mit Bewegungsdaten oder der gewaehlte Gegenstand.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

export const AVATARS = [['Male_Adult_01', 'Jonas'], ['Female_Adult_01', 'Mia'], ['Male_Adult_08', 'Ben'], ['Female_Adult_05', 'Lea'], ['Male_Adult_14', 'Paul'], ['Female_Adult_08', 'Nora'], ['Construction_Male_01', 'Bauarbeiter'], ['Security_Male_01', 'Wachmann']];

export class AvatarLib {
  constructor(mats) { this.mats = mats; this.c = new Map(); }
  async meta() { return this.m ??= await (await fetch('assets/avatars/avatars.json')).json(); }
  load(id) { if (!this.c.has(id)) this.c.set(id, new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`assets/avatars/${id}.glb`)); return this.c.get(id); }
  async make(id) {
    const [g, meta] = await Promise.all([this.load(id), this.meta()]), root = clone(g.scene), info = meta[id].materials; root.userData.zone = -1;
    root.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.userData.av = o.material.name; } }); root.userData.info = info; root.userData.clips = g.animations; return root;
  }
  setZone(root, zone) {
    if (root.userData.zone === zone || !this.mats.ctx) return; root.userData.zone = zone;
    root.traverse(o => { if (!o.isMesh) return; const n = o.userData.av, k = `av|${n}|${zone}`; let m = this.mats.cache.get(k);
      if (!m) { const d = root.userData.info[n] ?? {}; m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, name: n }); this.mats.use(m, 'map', d.map, true); this.mats.use(m, 'normalMap', d.nor); this.mats.use(m, 'roughnessMap', d.arm); m.normalScale.set(.9, -.9); if (d.mask) { m.alphaTest = .4; m.side = THREE.DoubleSide; } m.shadowSide = THREE.DoubleSide; this.mats.lit(m, 'probe', zone); this.mats.cache.set(k, m); }
      o.material = m; });
  }
}

export class Actor {
  constructor(world, lib) { this.world = world; this.lib = lib; this.root = new THREE.Group(); world.dyn.add(this.root); this.buf = []; this.pos = new THREE.Vector3(); this.last = new THREE.Vector3(); this.yaw = 0; this.speed = 0; this.prop = null; this.avatar = null; this.visible = true; }
  async setAvatar(id) {
    if (this.aid === id) return; this.aid = id; const a = await this.lib.make(id); if (this.aid !== id || this.dead) return; if (this.avatar) this.root.remove(this.avatar);
    this.avatar = a; this.root.add(a); this.mix = new THREE.AnimationMixer(a); this.act = {}; for (const c of a.userData.clips) { const x = this.act[c.name] = this.mix.clipAction(c); x.play(); x.setEffectiveWeight(c.name === 'idle' ? 1 : 0); } a.visible = !this.prop;
  }
  /** Verwandeln (Gegenstands-ID) oder zurueck zum Menschen (null) */
  setProp(id) {
    if (this.pid === (id ?? null)) return false; this.pid = id ?? null; if (this.prop) { this.root.remove(this.prop); this.prop = null; }
    if (id) { this.prop = this.world.propMesh(id, this.world.zoneAt(this.pos)); this.root.add(this.prop); } if (this.avatar) this.avatar.visible = !id; return true;
  }
  push(t, s) { this.buf.push({ t, ...s }); if (this.buf.length > 20) this.buf.shift(); }
  /** Zwischen Netzwerkpaketen weich ueberblenden */
  sample(t) {
    const b = this.buf; if (!b.length) return; let i = b.length - 1; while (i > 0 && b[i].t > t) i--; const p = b[i], n = b[Math.min(i + 1, b.length - 1)], k = n.t > p.t ? Math.min(1, Math.max(0, (t - p.t) / (n.t - p.t))) : 1, dx = Math.hypot(n.p[0] - p.p[0], n.p[2] - p.p[2]);
    if (dx > 4) this.pos.set(...n.p); else this.pos.set(...p.p.map((v, j) => v + (n.p[j] - v) * k)); let dy = n.y - p.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.yaw = p.y + dy * k;
  }
  update(dt) {
    this.root.position.copy(this.pos); this.root.rotation.y = this.yaw; this.root.visible = this.visible; const v = Math.hypot(this.pos.x - this.last.x, this.pos.z - this.last.z) / Math.max(dt, 1e-3); this.moved = this.pos.distanceToSquared(this.last) > 1e-7; this.last.copy(this.pos); this.speed += (Math.min(v, 8) - this.speed) * Math.min(1, dt * 10);
    const z = this.world.zoneAt(this.pos); if (this.prop) this.world.setZone(this.prop, z);
    if (this.avatar && !this.prop) { this.lib.setZone(this.avatar, z); const s = this.speed, run = THREE.MathUtils.clamp((s - 2.2) / 1.6, 0, 1), wk = THREE.MathUtils.clamp(s / .8, 0, 1) * (1 - run), ch = this.cheer ? 1 : 0; const A = this.act; if (A.idle) { const S = (x, w) => x?.setEffectiveWeight(w); S(A.cheer, ch); S(A.idle, (1 - ch) * (1 - wk - run)); S(A.walk, (1 - ch) * wk); S(A.run, (1 - ch) * run); if (A.walk) A.walk.timeScale = Math.max(.6, s / 1.45); if (A.run) A.run.timeScale = Math.max(.7, s / 3.9); } this.mix.update(dt); }
  }
  dispose() { this.dead = true; this.world.dyn.remove(this.root); this.mix?.stopAllAction(); this.root.traverse(o => o.isSkinnedMesh && o.skeleton.dispose()); }
}
