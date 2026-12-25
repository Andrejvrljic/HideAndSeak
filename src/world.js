// Laedt eine Map: Geometrie, Licht, Himmel, Kollision (BVH) und platziert alle Gegenstaende.
import { release } from './files.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { MeshBVH } from 'three-mesh-bvh';

const M4 = () => new THREE.Matrix4();

/** Himmel direkt aus dem Panorama. Als scene.background wuerde three.js daraus einen Wuerfel mit 6 x 2048 x 2048 machen: fast 300 MB. */
function skyMesh(t, gain) {
  t.mapping = THREE.UVMapping; t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.LinearSRGBColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
  const m = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({ name: 'himmel', side: THREE.BackSide, depthWrite: false, toneMapped: false, fog: false, uniforms: { t: { value: t }, gain: { value: gain } },
    vertexShader: 'varying vec3 d; void main() { d = position; vec4 p = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1. ); gl_Position = p.xyww; }',
    fragmentShader: 'varying vec3 d; uniform sampler2D t; uniform float gain; void main() { vec3 n = normalize( d ); gl_FragColor = vec4( texture2D( t, vec2( atan( n.z, n.x ) * 0.15915494 + .5, asin( clamp( n.y, -1., 1. ) ) * 0.31830989 + .5 ) ).rgb * gain, 1. ); }' }));
  m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = 1; m.userData.sky = 1; return m;
}

export class World {
  constructor(renderer, materials, q) { this.r = renderer; this.mats = materials; this.q = q; this.scene = new THREE.Scene(); this.dyn = new THREE.Group(); this.time = { value: 0 }; }

  async load(id, onProgress = () => {}) {
    const base = `assets/maps/${id}/`, J = this.J = await (await fetch(base + 'map.json')).json(); this.id = id; this.scene.clear(); this.dyn.clear(); this.scene.add(this.dyn);
    let done = 0; const steps = 5 + J.zones.length, tick = v => (onProgress(Math.min(.55, ++done / steps * .55), 'Umgebung wird geladen'), v);
    const pm = new THREE.PMREMGenerator(this.r), hdr = new HDRLoader();
    const [gltf, probe, lightmap, sky, ...envs] = await Promise.all([
      new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(base + 'geo.glb').then(tick),
      fetch(base + 'probes.bin').then(r => r.arrayBuffer()).then(tick),
      this.mats.hdr(base + 'light.ktx2').then(tick),
      J.sky ? this.mats.hdr(base + 'sky.ktx2').then(tick) : null,
      ...J.zones.map((_, i) => hdr.loadAsync(base + `env${i}.hdr`).then(t => { t.mapping = THREE.EquirectangularReflectionMapping; const e = pm.fromEquirectangular(t).texture; t.dispose(); return tick(e); })),
    ]);
    pm.dispose();
    const [nx, ny, nz] = J.probe.n, p3 = new THREE.Data3DTexture(this.probeData = new Uint16Array(probe), nx, ny, nz * 6); p3.format = THREE.RGBAFormat; p3.type = THREE.HalfFloatType; p3.minFilter = p3.magFilter = THREE.LinearFilter; p3.unpackAlignment = 1; p3.needsUpdate = true;
    lightmap.colorSpace = THREE.LinearSRGBColorSpace; lightmap.minFilter = lightmap.magFilter = THREE.LinearFilter; lightmap.generateMipmaps = false; lightmap.anisotropy = 4;
    this.mats.clear(); this.mats.setMap({ J, envs, probe: p3, lightmap, time: this.time }); this.envs = envs;
    this.scene.background = new THREE.Color(0); this.sky = sky; if (sky) this.scene.add(skyMesh(sky, J.skyGain ?? 1));
    if (J.fog) this.scene.fog = new THREE.FogExp2(new THREE.Color(...(J.fogColor ?? [.5, .5, .5])), J.fog); else this.scene.fog = null;
    this.gltf = gltf.scene; this.gltf.updateMatrixWorld(true);
    this.parts = new Map(); this.cols = new Map(); const stat = [];
    this.gltf.traverse(o => { if (!o.isMesh) return; let n = o; while (n && !/^[acsw]:/.test(n.userData.name ?? n.name)) n = n.parent; const k = n?.userData.name ?? n?.name; if (!k) return; const [t, ...r] = k.split(':'); const rest = r.join(':');
      if (t === 'a') { if (!this.parts.has(rest)) this.parts.set(rest, []); this.parts.get(rest).push(o); } else if (t === 'c') this.cols.set(rest, o); else stat.push([t, +r[0], o]); });
    this.buildStatic(stat); this.buildItems(); this.buildLights(); this.buildCollision(stat);
    onProgress(.6, 'Texturen werden geladen'); const w = [...this.mats.cache.values()].flatMap(m => m.userData.wait ?? []); let n = 0; await Promise.all(w.map(p => p.then(() => onProgress(.6 + .35 * ++n / w.length, 'Texturen werden geladen')))); release();
    return this;
  }

  buildStatic(list) {
    for (const [t, z, o] of list) {
      const g = o.geometry; if (t === 's' && g.attributes.color) { g.setAttribute('aLight', g.attributes.color); g.deleteAttribute('color'); }
      const mode = t === 'w' ? (this.J.arch[o.material.name]?.water ? 'probe' : 'lm') : g.attributes.aLight && !/canvas|artwork/.test(o.material.name) ? 'vtx' : 'probe', name = o.material.name, m = this.mats.get(name, mode, z), k = new THREE.Mesh(g, m), gl = m.userData.glass;
      k.applyMatrix4(o.matrixWorld); k.matrixAutoUpdate = false; k.updateMatrix(); k.castShadow = !gl; k.receiveShadow = !gl; k.renderOrder = gl ? 5 : 0; this.scene.add(k);
    }
  }
  buildItems() {
    const { J } = this, groups = new Map(); this.items = J.items.map((r, i) => ({ i, asset: r[0], def: J.assets[r[0]], pos: new THREE.Vector3(r[1], r[2], r[3]), quat: new THREE.Quaternion(r[4], r[5], r[6], r[7]), scale: r[8], static: !!r[9], zone: r[10] }));
    for (const it of this.items) { it.m = M4().compose(it.pos, it.quat, new THREE.Vector3().setScalar(it.scale)); if (it.static) continue; const k = it.def.id + '|' + it.zone; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(it); }
    for (const [k, l] of groups) {
      const [id, z] = k.split('|');
      for (const p of this.parts.get(id) ?? []) {
        const m = this.mats.get(p.material.name, 'probe', +z), gl = m.userData.glass; let mesh;
        if (l.length > 1) { mesh = new THREE.InstancedMesh(p.geometry, m, l.length); l.forEach((it, i) => mesh.setMatrixAt(i, M4().multiplyMatrices(it.m, p.matrixWorld))); mesh.computeBoundingSphere(); mesh.computeBoundingBox?.(); }
        else { mesh = new THREE.Mesh(p.geometry, m); mesh.matrix.multiplyMatrices(l[0].m, p.matrixWorld); mesh.matrixAutoUpdate = false; }
        mesh.castShadow = !gl; mesh.receiveShadow = !gl; mesh.renderOrder = gl ? 5 : 0; this.scene.add(mesh);
      }
    }
  }
  /** Sichtbares Modell eines Gegenstands (fuer verwandelte Spieler, Scan-Umriss, Vorschau) */
  propMesh(id, zone = 0) {
    const g = new THREE.Group();
    for (const p of this.parts.get(id) ?? []) { const m = this.mats.get(p.material.name, 'probe', zone), k = new THREE.Mesh(p.geometry, m), gl = m.userData.glass; k.applyMatrix4(p.matrixWorld); k.castShadow = !gl; k.receiveShadow = !gl; k.renderOrder = gl ? 5 : 0; k.userData.mat = p.material.name; g.add(k); }
    g.userData.zone = zone; return g;
  }
  setZone(g, zone) { if (g.userData.zone === zone) return; g.userData.zone = zone; g.traverse(o => { if (o.isMesh && o.userData.mat) o.material = this.mats.get(o.userData.mat, 'probe', zone); }); }
  zoneAt(p) { let b = 0, bd = 1e9; this.J.zones.forEach((z, i) => { let d = 0; for (const k of [0, 1, 2]) { const v = p.getComponent(k); d += Math.max(z.lo[k] - v, 0, v - z.hi[k]) ** 2; } if (d < bd - 1e-9) { bd = d; b = i; } }); return b; }

  buildLights() {
    const { J } = this; this.lights = [];
    if (J.sun) {
      const E = Math.max(...J.sun.E), l = new THREE.DirectionalLight(new THREE.Color(...J.sun.E.map(c => c / E)), E), d = new THREE.Vector3(...J.sun.dir), b = J.shadowBox ?? [...J.probe.lo, ...J.probe.hi], c = new THREE.Vector3((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2);
      l.position.copy(c).addScaledVector(d, 60); l.target.position.copy(c); l.castShadow = true; const s = l.shadow; s.mapSize.setScalar(this.q.shadow); s.camera.near = 1; s.camera.far = 140; s.bias = -.0002; s.normalBias = J.sun.normalBias ?? .02; s.radius = 2.2;
      l.updateMatrixWorld(); l.target.updateMatrixWorld(); const inv = M4().lookAt(l.position, c, new THREE.Vector3(0, 1, 0)).setPosition(l.position).invert(), v = new THREE.Vector3(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (let i = 0; i < 8; i++) { v.set(b[i & 1 ? 3 : 0], b[i & 2 ? 4 : 1], b[i & 4 ? 5 : 2]).applyMatrix4(inv); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
      Object.assign(s.camera, { left: x0 - .3, right: x1 + .3, bottom: y0 - .3, top: y1 + .3 }); s.camera.updateProjectionMatrix(); this.scene.add(l, l.target); this.lights.push(l); this.sun = l;
    }
    J.lamps.forEach((a, i) => {
      const I = Math.max(...a.I), col = new THREE.Color(...a.I.map(c => c / I)); const l = a.kind === 'spot' ? new THREE.SpotLight(col, I, 0, a.angle * Math.PI / 360, a.blend, 2) : new THREE.PointLight(col, I, 0, 2);
      l.position.set(...a.p); if (l.isSpotLight) { l.target.position.set(...(a.aim ?? [a.p[0], a.p[1] - 1, a.p[2]])); this.scene.add(l.target); }
      if (a.shadow && l.isSpotLight && i < this.q.spots) { l.castShadow = true; l.shadow.mapSize.setScalar(Math.min(1024, this.q.shadow / 2)); l.shadow.bias = -.0005; l.shadow.normalBias = .02; l.shadow.radius = 3; l.shadow.camera.near = .15; }
      this.scene.add(l); this.lights.push(l);
    });
    this.scene.traverse(o => { if (o.material && !o.material.userData.glass && !o.userData.sky) o.material.shadowSide = THREE.DoubleSide; });
  }

  buildCollision(stat) {
    const P = [], own = []; const v = new THREE.Vector3(); let tri = 0; this.owners = own;
    const add = (g, m, o) => { const a = g.attributes.position, ix = g.index, n = ix ? ix.count : a.count; for (let i = 0; i < n; i++) { v.fromBufferAttribute(a, ix ? ix.getX(i) : i).applyMatrix4(m); P.push(v.x, v.y, v.z); } for (let i = 0; i < n / 3; i++) own[tri++] = o; };
    for (const [t, , o] of stat) if (t === 'w' && !this.J.arch[o.material.name]?.glass && !this.J.arch[o.material.name]?.water) add(o.geometry, o.matrixWorld, -1);
    for (const it of this.items) { const c = this.cols.get(it.def.id); if (c) add(c.geometry, M4().multiplyMatrices(it.m, c.matrixWorld), it.i); }
    for (const b of this.J.blockers) add(new THREE.BoxGeometry(b[3] - b[0], b[4] - b[1], b[5] - b[2]), M4().makeTranslation((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2), -2);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); this.bvh = new MeshBVH(g, { indirect: true, maxLeafSize: 6 });
    this.propCol = id => { const c = this.cols.get(id); if (!c) return null; if (!c.bvh) { const k = c.geometry.clone().applyMatrix4(c.matrixWorld); c.bvh = new MeshBVH(k); } return c.bvh; };
  }
  /** Strahl gegen die Welt. glass=false: durch Fensterscheiben schauen */
  ray(o, d, far = 100, glass = true) {
    const r = new THREE.Ray(o, d);
    if (glass) { const h = this.bvh.raycastFirst(r, THREE.DoubleSide, 0, far); return h ? { dist: h.distance, owner: this.owners[h.faceIndex], point: h.point, normal: h.face.normal } : null; }
    let b = null; for (const h of this.bvh.raycast(r, THREE.DoubleSide, 0, far)) if (this.owners[h.faceIndex] !== -2 && (!b || h.distance < b.distance)) b = h; return b ? { dist: b.distance, owner: this.owners[b.faceIndex], point: b.point, normal: b.face.normal } : null;
  }
  /** Schatten nur dort neu zeichnen, wo sich etwas bewegt hat */
  shadows(actors, moved, all) { this.sl ??= (() => { const l = []; this.scene.traverse(o => o.isLight && o.castShadow && l.push(o)); for (const o of l) o.shadow.autoUpdate = false; return l; })(); for (const l of this.sl) if (all || moved && (l.isDirectionalLight || actors.some(a => a.pos.distanceTo(l.position) < 9))) l.shadow.needsUpdate = true; }
  dispose() { this.scene.traverse(o => { o.geometry?.dispose(); o.shadow?.dispose?.(); o.isInstancedMesh && o.dispose(); }); this.envs?.forEach(e => e.dispose()); const c = this.mats.ctx; c?.probe?.dispose(); c?.lightmap?.dispose(); this.sky?.dispose(); this.scene.traverse(o => o.userData.sky && o.material.dispose()); }
}
