// Nachbearbeitung wie bei einer Kamera: Umgebungsverdeckung, Bloom, AgX-Tonwerte, Vignette, Korn.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { N8AOPass } from 'n8ao';

const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const mat = (fs, u, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false, toneMapped: false, ...o });

export class Post {
  constructor(renderer, scene, camera, q) {
    Object.assign(this, { r: renderer, scene, camera, q }); renderer.toneMapping = THREE.NoToneMapping; const H = { type: THREE.HalfFloatType, depthBuffer: false };
    this.rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: q.msaa }); this.out = new THREE.WebGLRenderTarget(1, 1, H); this.ldr = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
    if (q.ao) { const a = this.ao = new N8AOPass(scene, camera, 1, 1); Object.assign(a.configuration, { aoRadius: .7, distanceFalloff: .6, intensity: 2.4, gammaCorrection: false, halfRes: q.aoHalf, depthAwareUpsampling: true, aoSamples: q.aoSamples, denoiseSamples: 6, denoiseRadius: 8, accumulate: false }); a.configuration.color = new THREE.Color(.02, .015, .01); a.beautyRenderTarget.samples = q.msaa; }
    this.mips = Array.from({ length: q.bloom ? 6 : 0 }, () => new THREE.WebGLRenderTarget(1, 1, H));
    const V2 = () => new THREE.Vector2();
    this.down = mat(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float first;
      vec3 s( vec2 o ) { vec3 c = texture2D( t, vUv + o * px ).rgb; if ( ! ( dot( c, vec3( 1. ) ) < 3e5 ) ) c = vec3( 0. ); c = max( c, vec3( 0. ) ); return first > .5 ? c / ( 1. + max( c.r, max( c.g, c.b ) ) * .08 ) : c; }
      void main() { vec3 c = s( vec2( 0 ) ) * .125; c += ( s( vec2( -1, -1 ) ) + s( vec2( 1, -1 ) ) + s( vec2( -1, 1 ) ) + s( vec2( 1, 1 ) ) ) * .125; c += ( s( vec2( -2, 0 ) ) + s( vec2( 2, 0 ) ) + s( vec2( 0, -2 ) ) + s( vec2( 0, 2 ) ) ) * .0625; c += ( s( vec2( -2, -2 ) ) + s( vec2( 2, -2 ) ) + s( vec2( -2, 2 ) ) + s( vec2( 2, 2 ) ) ) * .03125; gl_FragColor = vec4( min( c, vec3( 60. ) ), 1. ); }`, { t: null, px: V2(), first: 0 });
    this.up = mat(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; void main() { vec3 c = vec3( 0 ); for ( int x = -1; x <= 1; x ++ ) for ( int y = -1; y <= 1; y ++ ) c += texture2D( t, vUv + vec2( x, y ) * px ).rgb * ( x == 0 ? 2. : 1. ) * ( y == 0 ? 2. : 1. ); gl_FragColor = vec4( c / 16., 1. ); }`, { t: null, px: V2() }, { blending: THREE.AdditiveBlending, transparent: true });
    this.fin = mat(`varying vec2 vUv; uniform sampler2D t, b; uniform float exposure, bloom, time, vig, grain, sat, contrast, hurt, blind; uniform vec3 tint; uniform vec2 res;
      vec3 agx( vec3 c ) {
        const mat3 A = mat3( 0.856627153315983, 0.137318972929847, 0.11189821299995, 0.0951212405381588, 0.761241990602591, 0.0767994186031903, 0.0482516061458583, 0.101439036467562, 0.811302368396859 );
        const mat3 S = mat3( 0.6274, 0.0691, 0.0164, 0.3293, 0.9195, 0.0880, 0.0433, 0.0113, 0.8956 ), Si = mat3( 1.6605, -0.1246, -0.0182, -0.5876, 1.1329, -0.1006, -0.0728, -0.0083, 1.1187 );
        const mat3 O = mat3( 1.1271005818144368, -0.1413297634984383, -0.14132976349843826, -0.11060664309660323, 1.157823702216272, -0.11060664309660294, -0.016493938717834573, -0.016493938717834257, 1.2519364065950405 );
        c = A * ( S * c ); c = clamp( ( log2( max( c, 1e-10 ) ) + 12.47393 ) / 16.5, 0., 1. );
        vec3 x2 = c * c, x4 = x2 * x2; c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + 0.4298 * x2 + 0.1191 * c - 0.00232;
        float l = dot( c, vec3( .2126, .7152, .0722 ) ); c = pow( max( c, 0. ), vec3( contrast ) ); c = l * ( 1. - sat ) + c * sat;
        c = O * c; c = pow( max( c, 0. ), vec3( 2.2 ) ); return clamp( Si * c, 0., 1. ); }
      float h( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * .1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
      void main() { vec2 d = vUv - .5; float r2 = dot( d, d ); vec3 c = texture2D( t, vUv ).rgb; if ( ! ( dot( c, vec3( 1. ) ) < 3e5 ) ) c = vec3( .2 );   // ungueltige Werte nie weitergeben
        #ifdef CA
          vec2 o = d * r2 * .006; c.r = texture2D( t, vUv - o ).r; c.b = texture2D( t, vUv + o ).b;
        #endif
        c = mix( c, texture2D( b, vUv ).rgb, bloom ); c *= exposure * tint * ( 1. - vig * r2 * 1.5 ); c = agx( c ); c = mix( c * 12.92, 1.055 * pow( c, vec3( 1. / 2.4 ) ) - .055, step( .0031308, c ) );
        float n = h( gl_FragCoord.xy + fract( time ) * 311. ) - .5; c += n * grain * ( 1. - .6 * dot( c, vec3( .333 ) ) ); c = mix( c, c * vec3( 1., .35, .3 ), hurt * smoothstep( .1, .5, r2 ) ); c *= 1. - blind; gl_FragColor = vec4( c, 1. ); }`,
      { t: null, b: null, exposure: 1, bloom: .05, time: 0, vig: .55, grain: q.grain, sat: 1.12, contrast: 1.18, tint: new THREE.Color(1, 1, 1), hurt: 0, blind: 0, res: V2() }, { defines: q.hq ? { CA: 1 } : {} });
    this.fx = mat(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; float L( vec3 c ) { return dot( c, vec3( .299, .587, .114 ) ); }
      void main() { vec3 m = texture2D( t, vUv ).rgb, a = texture2D( t, vUv + vec2( -1, -1 ) * px ).rgb, b = texture2D( t, vUv + vec2( 1, -1 ) * px ).rgb, c = texture2D( t, vUv + vec2( -1, 1 ) * px ).rgb, e = texture2D( t, vUv + vec2( 1, 1 ) * px ).rgb;
        float lm = L( m ), la = L( a ), lb = L( b ), lc = L( c ), le = L( e ), mn = min( lm, min( min( la, lb ), min( lc, le ) ) ), mx = max( lm, max( max( la, lb ), max( lc, le ) ) ); vec2 d = vec2( - ( ( la + lb ) - ( lc + le ) ), ( la + lc ) - ( lb + le ) );
        float k = max( ( la + lb + lc + le ) * .03125, .0078125 ), r = 1. / ( min( abs( d.x ), abs( d.y ) ) + k ); d = clamp( d * r, -8., 8. ) * px; vec3 A = .5 * ( texture2D( t, vUv + d * -.16667 ).rgb + texture2D( t, vUv + d * .16667 ).rgb ), B = A * .5 + .25 * ( texture2D( t, vUv - d * .5 ).rgb + texture2D( t, vUv + d * .5 ).rgb ); float lB = L( B ); vec3 o = ( lB < mn || lB > mx ) ? A : B;
        vec3 n = ( a + b + c + e ) * .25; o += clamp( ( m - n ) * .22, -.04, .04 ); gl_FragColor = vec4( o, 1. ); }`, { t: null, px: V2(), flip: 0 }, { vertexShader: 'varying vec2 vUv; uniform float flip; void main() { vUv = vec2( mix( uv.x, 1. - uv.x, flip ), uv.y ); gl_Position = vec4( position.xy, 0.0, 1.0 ); }' });
    this.quad = new FullScreenQuad();
  }
  /** Ganze Map seitenverkehrt zeigen (Steuerung, Namen und Ton drehen in game.js mit) */
  mirror(on) { this.fx.uniforms.flip.value = on ? 1 : 0; }
  /** Aufwendige Schritte weglassen (Rettung, wenn ein Geraet sie nicht schafft) */
  simple() { if (!this.ao && !this.mips.length) return false; this.ao?.dispose?.(); this.ao = null; for (const m of this.mips) m.dispose(); this.mips = []; return true; }
  /** Wie unterschiedlich sind die Bildpunkte? Fast 0 = einfarbiges Bild */
  spread() {
    const { w, h } = this, a = new Uint8Array(w * 4); let n = 0, s = 0, q = 0; for (let k = 1; k < 8; k++) { this.r.readRenderTargetPixels(this.ldr, 0, h * k >> 3, w, 1, a); for (let i = 0; i < a.length; i += 12) { const v = (a[i] + a[i + 1] + a[i + 2]) / 3; n++; s += v; q += v * v; } }
    this.r.setRenderTarget(null); return Math.sqrt(Math.max(0, q / n - (s / n) ** 2));
  }
  setSize(w, h) { this.w = w; this.h = h; this.rt.setSize(w, h); this.out.setSize(w, h); this.ldr.setSize(w, h); this.ao?.setSize(w, h); let a = w, b = h; for (const m of this.mips) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); m.setSize(a, b); } }
  setScene(s, c) { this.scene = s; this.camera = c; if (this.ao) { this.ao.scene = s; this.ao.camera = c; } }
  pass(m, target, clear) { this.quad.material = m; this.r.setRenderTarget(target); if (clear) this.r.clear(); this.quad.render(this.r); }
  render(time) {
    const { r } = this; let src; r.autoClear = true;
    if (this.ao) { this.ao.renderToScreen = false; this.ao.render(r, this.out, this.rt, 0, false); src = this.out.texture; } else { r.setRenderTarget(this.rt); r.render(this.scene, this.camera); src = this.rt.texture; }
    r.autoClear = false; let t = src, pw = this.w, ph = this.h;
    for (let i = 0; i < this.mips.length; i++) { const u = this.down.uniforms; u.t.value = t; u.px.value.set(1 / pw, 1 / ph); u.first.value = i ? 0 : 1; this.pass(this.down, this.mips[i], true); t = this.mips[i].texture; pw = this.mips[i].width; ph = this.mips[i].height; }
    for (let i = this.mips.length - 1; i > 0; i--) { const u = this.up.uniforms; u.t.value = this.mips[i].texture; u.px.value.set(1 / this.mips[i].width, 1 / this.mips[i].height); this.pass(this.up, this.mips[i - 1]); }
    const f = this.fin.uniforms; f.t.value = src; f.b.value = this.mips[0]?.texture ?? src; f.bloom.value = this.mips.length ? (this.bloom ?? .035) / 3 : 0; f.time.value = time % 10; this.pass(this.fin, this.ldr); this.fx.uniforms.t.value = this.ldr.texture; this.fx.uniforms.px.value.set(1 / this.w, 1 / this.h); this.pass(this.fx, null);
  }
}
