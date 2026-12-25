// Materialien: gescannte PBR-Texturen + gebackenes Licht.
//  lm    = Waende/Boeden: Lightmap        vtx = feste Moebel: Licht pro Eckpunkt
//  probe = bewegliche Gegenstaende UND Spieler: Lichtsonden-Gitter (deshalb sehen
//          verwandelte Spieler exakt so aus wie echte Gegenstaende)
import { tex } from './files.js';
import * as THREE from 'three';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';

const PARS_V = `
varying vec3 vWP;
#ifdef L_VTX
attribute vec4 aLight; varying vec3 vL; uniform float uLightMax;
#endif
`;
const MAIN_V = `
#include <project_vertex>
{ vec4 wp = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  wp = instanceMatrix * wp;
#endif
  vWP = ( modelMatrix * wp ).xyz; }
#ifdef L_VTX
  vL = aLight.rgb * aLight.rgb * uLightMax;
#endif
`;
const PARS_F = `
#include <lights_physical_pars_fragment>
varying vec3 vWP;
#ifdef L_VTX
varying vec3 vL;
#endif
uniform highp sampler3D uPr; uniform vec3 uPrLo, uPrHi, uPrN; uniform vec3 uZLo, uZHi, uZCap; uniform float uEnvLum, uBox;
vec3 prFace( vec3 g, float f ) { return texture( uPr, vec3( ( g.xy + 0.5 ) / uPrN.xy, ( clamp( g.z + 0.5, 0.5, uPrN.z - 0.5 ) + f * uPrN.z ) / ( uPrN.z * 6.0 ) ) ).rgb; }
vec3 probeE( vec3 p, vec3 n ) {
  vec3 g = clamp( ( p - uPrLo ) / ( uPrHi - uPrLo ), 0.0, 1.0 ) * ( uPrN - 1.0 ); vec3 w = n * n;
  return w.x * prFace( g, n.x > 0.0 ? 0.0 : 1.0 ) + w.y * prFace( g, n.y > 0.0 ? 2.0 : 3.0 ) + w.z * prFace( g, n.z > 0.0 ? 4.0 : 5.0 );
}
float lum3( vec3 c ) { return dot( c, vec3( .2126, .7152, .0722 ) ); }
vec3 envDir( vec3 r ) {
  if ( uBox < 0.5 ) return r;
  vec3 a = ( uZHi - vWP ) / r, b = ( uZLo - vWP ) / r, m = max( a, b ); float t = max( min( min( m.x, m.y ), m.z ), 0.0 );
  return vWP + r * t - uZCap;
}
`;
const MAPS_F = `
{
  vec3 wN = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix );
  vec3 wG = transformNormalByInverseViewMatrix( nonPerturbedNormal, viewMatrix );
  vec3 sp = vWP + wG * 0.14; vec3 E;
  #if defined( USE_LIGHTMAP )
    E = texture2D( lightMap, vLightMapUv ).rgb;
  #elif defined( L_VTX )
    E = vL;
  #endif
  #if defined( USE_LIGHTMAP ) || defined( L_VTX )
    #ifdef HQ
      E *= clamp( ( lum3( probeE( sp, wN ) ) + 1e-4 ) / ( lum3( probeE( sp, wG ) ) + 1e-4 ), 0.55, 1.6 );
    #endif
  #else
    E = probeE( sp, wN );
  #endif
  irradiance += E * PI;
  #ifdef USE_ENVMAP
    vec3 rv = reflect( - geometryViewDir, geometryNormal ); rv = normalize( mix( rv, geometryNormal, pow4( material.roughness ) ) );
    rv = transformDirectionByInverseViewMatrix( rv, viewMatrix );
    float occ = clamp( lum3( E ) / max( uEnvLum, 1e-4 ), 0.0, 1.6 ); occ = mix( occ, sqrt( occ ), smoothstep( 0.35, 0.05, material.roughness ) );
    radiance += textureLod( envMap, envDir( rv ), roughnessToMip( material.roughness ) ).rgb * envMapIntensity * occ;
  #endif
}
`;

// Meer: mehrere ueberlagerte Wellenzuege, Schaum an der Wasserlinie
const WATER_F = `
{ vec2 p = vWP.xz; float D = length( vViewPosition ), T = uTime; vec2 g = vec2( 0. ); float a = .035, k = .55, h = 0.; vec2 d = vec2( .25, -1. );
  for ( int i = 0; i < 15; i ++ ) { d = mat2( .8, -.6, .6, .8 ) * d * ( mod( float( i ), 2. ) < 1. ? 1. : -1. ); vec2 n = normalize( d ); float x = dot( n, p ) * k + T * sqrt( 9.8 * k ) * .55 + h * 2.; float s = exp( sin( x ) - 1. ); float fade = 1. / ( 1. + D * k * .012 ) * smoothstep( 70., 10., D * k * .1 ); g += n * k * a * s * cos( x ) * fade * 4.6; h += s * a; a *= .76; k *= 1.4; }
  vec3 wn = normalize( vec3( - g.x, 1., - g.y ) ); normal = normalize( ( viewMatrix * vec4( wn, 0. ) ).xyz ); roughnessFactor = mix( .1, .36, smoothstep( 5., 160., D ) );
  float sh = vWP.z - uShore, w = sin( T * .55 + p.x * .23 ) * .55 + sin( T * .31 - p.x * .11 ) * .35, f = 0.; float nz = sin( p.x * 5.1 + h * 40. ) * sin( p.y * 6.7 - T * .6 ) * .5 + sin( p.x * 13. - p.y * 9. + T ) * .3;
  f = smoothstep( .95, .2, abs( sh - 1.2 - w ) + nz * .5 ) * .55 + smoothstep( .8, .1, abs( sh - .3 - w * .6 ) + nz * .3 ) * .6;  f *= step( sh, 9. );
  diffuseColor.rgb = mix( diffuseColor.rgb + vec3( .01, .07, .065 ) * smoothstep( 9., -1., sh ), vec3( .8 ), clamp( f, 0., 1. ) ); diffuseColor.a = mix( mix( .5, .985, smoothstep( -.4, 5., sh ) ), 1., clamp( f, 0., 1. ) ); roughnessFactor = mix( roughnessFactor, .9, clamp( f, 0., 1. ) ); }
`;

/** Manche Geraete melden ASTC-HDR, zeigen es aber falsch an: ein einfarbiger Testblock (4, 0.5, 0.25) muss stimmen. */
function astcHdrWorks(r) {
  try {
    const block = new Uint8Array(16).fill(255); block[0] = 0xfc; [4, .5, .25, 1].forEach((v, i) => { const h = THREE.DataUtils.toHalfFloat(v); block[8 + i * 2] = h & 255; block[9 + i * 2] = h >> 8; });
    const t = new THREE.CompressedTexture([{ data: block, width: 4, height: 4 }], 4, 4, THREE.RGBA_ASTC_4x4_Format, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    const m = new THREE.ShaderMaterial({ uniforms: { t: { value: t } }, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'uniform sampler2D t;void main(){gl_FragColor=vec4(texture2D(t,vec2(.5)).rgb/8.,1.);}', depthTest: false, depthWrite: false, toneMapped: false });
    const rt = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }), g = new THREE.PlaneGeometry(2, 2), k = new THREE.Mesh(g, m), o = new Uint8Array(4), old = r.getRenderTarget(); k.frustumCulled = false;
    r.setRenderTarget(rt); r.render(k, new THREE.Camera()); r.readRenderTargetPixels(rt, 0, 0, 1, 1, o); r.setRenderTarget(old); t.dispose(); m.dispose(); g.dispose(); rt.dispose();
    return Math.abs(o[0] - 128) < 4 && Math.abs(o[1] - 16) < 4 && Math.abs(o[2] - 8) < 4;
  } catch { return false; }
}

export class Materials {
  constructor(renderer, q) {
    this.r = renderer; this.q = q; this.cache = new Map(); this.tex = new Map();
    this.ktx = new KTX2Loader().setTranscoderPath('vendor/basis/').detectSupport(renderer).setWorkerLimit(q.workers ?? Math.min(6, Math.max(2, (navigator.hardwareConcurrency || 4) - 1)));
    const c = this.ktx.workerConfig; if (c.astcHDRSupported && !astcHdrWorks(renderer)) { console.warn('ASTC-HDR wird gemeldet, stimmt aber nicht. Rechne um.'); c.astcHDRSupported = false; }
    this.aniso = Math.min(q.aniso, renderer.capabilities.getMaxAnisotropy());
  }
  parse(b) { return new Promise((ok, no) => this.ktx.parse(b, ok, no)); }
  /** Auf Handys grosse Stufen weglassen und die Kopie im Arbeitsspeicher nach dem Hochladen freigeben */
  slim(t) {
    const X = this.q.texMax, m = t.mipmaps; if (X && m?.length > 1) { while (m.length > 1 && Math.max(m[0].width, m[0].height) > X) m.shift(); t.image = { ...t.image, width: m[0].width, height: m[0].height }; }
    if (this.q.workers) t.onUpdate = () => { for (const x of t.mipmaps ?? []) x.data = null; if (t.image?.close) t.image.close(); t.onUpdate = null; }; return t;
  }
  /** HDR-Licht und Himmel. Klappt das direkte ASTC-HDR-Format (iPhone, Mac) nicht, wird umgerechnet. */
  async hdr(url) {
    const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); const b = await r.arrayBuffer();
    try { return await this.parse(b.slice(0)); } catch (e) { const c = this.ktx.workerConfig; if (!c.astcHDRSupported) throw e; console.warn('ASTC-HDR nicht nutzbar, rechne um', e); c.astcHDRSupported = false; return this.parse(b); }
  }
  /** Normalmaps: JPEG, auf schwachen Geraeten halb so gross */
  async jpg(id) {
    const b = new Blob([await tex(id + '.jpg')], { type: 'image/jpeg' }), o = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }; let i = await createImageBitmap(b, o);
    if (this.q.norMax && i.width > this.q.norMax) { const k = await createImageBitmap(b, { ...o, resizeWidth: this.q.norMax, resizeHeight: Math.round(i.height * this.q.norMax / i.width), resizeQuality: 'high' }); i.close(); i = k; }
    const t = new THREE.Texture(i); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
  }
  texture(id, srgb, nor) {
    if (!id) return null;
    if (!this.tex.has(id)) this.tex.set(id, (nor ? this.jpg(id) : tex(id + '.ktx2').then(b => this.parse(b))).then(t => { this.slim(t); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = this.aniso; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; return t; }).catch(e => { console.warn('Textur fehlt', id, e); return null; }));
    return this.tex.get(id);
  }
  setMap(ctx) { this.ctx = ctx; }                       // {J, envs[], probe, lightmap}
  clear() { for (const m of this.cache.values()) m.dispose(); this.cache.clear(); }
  async disposeAll() { this.clear(); for (const p of this.tex.values()) (await p)?.dispose(); this.tex.clear(); }

  /** name: Materialname, mode: lm|vtx|probe, zone: Index */
  get(name, mode, zone) {
    const key = name + '|' + mode + '|' + zone; let m = this.cache.get(key); if (m) return m;
    const { J } = this.ctx; m = J.arch[name] ? this.arch(J.arch[name]) : this.model(J.materials[name] ?? {});
    m.name = name; this.lit(m, mode, zone); this.cache.set(key, m); return m;
  }
  use(m, slot, id, srgb) { if (!id) return; m.userData.wait ??= []; m.userData.wait.push(this.texture(id, srgb, slot === 'normalMap').then(t => { if (!t) return; m[slot] = t; if (slot === 'armMap') { m.roughnessMap = m.metalnessMap = t; delete m.armMap; } m.needsUpdate = true; })); }
  arch(a) {
    if (a.glass) return new THREE.MeshStandardMaterial({ color: new THREE.Color(...a.tint), roughness: .04, metalness: 0, transparent: true, opacity: .12, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.2, userData: { glass: 1 } });
    if (a.water) return new THREE.MeshStandardMaterial({ color: new THREE.Color(...a.tint), roughness: .1, metalness: 0, transparent: true, userData: { water: 1, glass: 1 } });
    const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(...a.tint), roughness: a.rough, metalness: a.metal ?? 1 });
    if (a.tex) { this.use(m, 'map', a.tex + '_diff', true); this.use(m, 'normalMap', a.tex + '_nor'); this.use(m, 'armMap', a.tex + '_arm'); m.normalScale.set(a.nor, -a.nor); }
    if (a.emis) m.emissive.setRGB(a.emis[0], a.emis[1], a.emis[2]).multiplyScalar(a.emis[3]);
    return m;
  }
  model(d) {
    const c = d.color ?? [1, 1, 1, 1], t = d.tint ?? [1, 1, 1], col = new THREE.Color(c[0] * t[0], c[1] * t[1], c[2] * t[2]);
    if (d.flame) return new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 2.6, .8), transparent: true, opacity: .8, depthWrite: false, userData: { glass: 1 } });
    if (d.glass) { const m = new THREE.MeshStandardMaterial({ color: col, roughness: .06, metalness: 0, transparent: true, opacity: d.map ? .3 : Math.max(.22, Math.min(.6, c[3] ?? .3)), depthWrite: false, userData: { glass: 1 } }); if (d.map) this.use(m, 'map', d.map, true); return m; }
    const m = new THREE.MeshStandardMaterial({ color: col, roughness: d.arm ? 1 : d.rough ?? .6, metalness: d.arm ? 1 : d.metal ?? 0 });
    if (d.ds || d.mask) m.side = THREE.DoubleSide;
    if (d.mask) { m.alphaTest = .45; m.alphaToCoverage = this.q.msaa > 0; }
    this.use(m, 'map', d.map, true); this.use(m, 'normalMap', d.nor); this.use(m, 'armMap', d.arm); m.normalScale.set(1, -1);
    if (d.emis) { m.emissive.setRGB(1, .82, .6).multiplyScalar(d.glow ?? 1.4); if (typeof d.emis === 'string') this.use(m, 'emissiveMap', d.emis, true); }
    return m;
  }
  /** Licht-Shader einhaengen; auch fuer Figuren nutzbar */
  lit(m, mode, zone) {
    if (!m.isMeshStandardMaterial) return m;
    const c = this.ctx, u = this.uniforms(zone); m.userData.u = u; m.envMap = c.envs[zone] ?? null; m.envMapIntensity ||= 1; m.defines ??= {};
    if (mode === 'lm' && c.lightmap) { m.lightMap = c.lightmap; m.lightMap.channel = 1; }
    if (mode === 'vtx') m.defines.L_VTX = 1;
    if (this.q.hq) m.defines.HQ = 1;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + PARS_V).replace('#include <project_vertex>', MAIN_V);
      s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', PARS_F).replace('#include <lights_fragment_maps>', MAPS_F);
      if (m.userData.water) { s.uniforms.uTime = c.time; s.uniforms.uShore = { value: c.J.shore ?? 0 }; s.fragmentShader = s.fragmentShader.replace('uniform highp sampler3D uPr;', 'uniform float uTime, uShore;\nuniform highp sampler3D uPr;').replace('#include <normal_fragment_maps>', WATER_F); }
    };
    m.customProgramCacheKey = () => mode + (this.q.hq ? 1 : 0) + (m.userData.water ? 'w' : ''); return m;
  }
  uniforms(zone) {
    const c = this.ctx; c.u ??= []; if (c.u[zone]) return c.u[zone];
    const J = c.J, z = J.zones[zone], V = a => new THREE.Vector3(...a);
    return c.u[zone] = { uPr: { value: c.probe }, uPrLo: { value: V(J.probe.lo) }, uPrHi: { value: V(J.probe.hi) }, uPrN: { value: V(J.probe.n) }, uZLo: { value: V(z.lo) }, uZHi: { value: V(z.hi) }, uZCap: { value: V(z.cap) }, uEnvLum: { value: J.envLum[zone] }, uBox: { value: J.outdoor ? 0 : 1 }, uLightMax: { value: J.lightMax } };
  }
  ready() { return Promise.all([...this.cache.values()].flatMap(m => m.userData.wait ?? [])); }
}
