// Alle Klaenge werden live erzeugt - keine Audiodateien noetig.
export class Sound {
  constructor() { this.vol = .7; }
  unlock() {
    if (this.c) { this.c.resume?.(); return; } const C = window.AudioContext ?? window.webkitAudioContext; if (!C) return; const c = this.c = new C(); this.out = c.createGain(); this.out.gain.value = this.vol; const k = c.createDynamicsCompressor(); this.out.connect(k).connect(c.destination);
    const n = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const v = this.rev = c.createConvolver(), L = c.sampleRate * 1.3, b = c.createBuffer(2, L, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const x = b.getChannelData(ch); for (let i = 0; i < L; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / L) ** 3.2; } v.buffer = b; const rg = c.createGain(); rg.gain.value = .22; v.connect(rg).connect(this.out); if (this.amb) this.ambience(this.amb);
  }
  setVol(v) { this.vol = v; if (this.out) this.out.gain.value = v; }
  /** Hoerposition */
  listener(p, f) { if (!this.c) return; this.ear = { p: { x: p.x, y: p.y, z: p.z }, f: { x: f.x, z: f.z } }; const l = this.c.listener; if (l.positionX) { l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z; l.forwardX.value = f.x; l.forwardY.value = f.y; l.forwardZ.value = f.z; l.upY.value = 1; } else { l.setPosition(p.x, p.y, p.z); l.setOrientation(f.x, f.y, f.z, 0, 1, 0); } }
  dst(pos, ref = 2) { const c = this.c; if (!pos) return this.out; if (this.mirror && this.ear) { const { p: e, f } = this.ear, n = f.x * f.x + f.z * f.z || 1, k = 2 * ((pos.x - e.x) * -f.z + (pos.z - e.z) * f.x) / n; pos = { x: pos.x + k * f.z, y: pos.y, z: pos.z - k * f.x }; } const p = c.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = 1.4; p.positionX ? (p.positionX.value = pos.x, p.positionY.value = pos.y, p.positionZ.value = pos.z) : p.setPosition(pos.x, pos.y, pos.z); p.connect(this.out); p.connect(this.rev); return p; }
  hiss(o, { f = 1000, q = 1, g = .3, a = .004, d = .12, type = 'bandpass', f2, at = 0 }) { const c = this.c, t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), v = c.createGain(); s.buffer = this.noise; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + a + d); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + a); v.gain.exponentialRampToValueAtTime(.0004, t + a + d); s.connect(b).connect(v).connect(o); s.start(t, Math.random()); s.stop(t + a + d + .05); }
  tone(o, { f = 440, f2, g = .2, a = .005, d = .2, type = 'sine', at = 0 }) { const c = this.c, t = c.currentTime + at, s = c.createOscillator(), v = c.createGain(); s.type = type; s.frequency.setValueAtTime(f, t); if (f2) s.frequency.exponentialRampToValueAtTime(f2, t + a + d); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + a); v.gain.exponentialRampToValueAtTime(.0004, t + a + d); s.connect(v).connect(o); s.start(t); s.stop(t + a + d + .05); }
  play(n, pos, g = 1) {
    if (!this.c || this.c.state !== 'running') return; const o = this.dst(pos, n === 'whistle' ? 5 : 2), R = Math.random;
    if (n === 'step') { this.hiss(o, { f: 160 + R() * 90, q: .8, g: .5 * g, d: .07 }); this.hiss(o, { f: 2200 + R() * 1200, q: .6, g: .07 * g, d: .05, at: .012 }); }
    if (n === 'slide') this.hiss(o, { f: 420 + R() * 200, q: 1.4, g: .16 * g, a: .03, d: .16 });
    if (n === 'land') { this.hiss(o, { f: 120, q: .7, g: .7 * g, d: .12 }); }
    if (n === 'morph') { this.hiss(o, { f: 300, f2: 3800, q: 3, g: .35, a: .12, d: .22 }); this.tone(o, { f: 180, f2: 620, g: .13, a: .04, d: .28, type: 'triangle' }); this.hiss(o, { f: 180, q: 1, g: .5, d: .1, at: .3 }); }
    if (n === 'unmorph') { this.hiss(o, { f: 3400, f2: 260, q: 3, g: .3, a: .05, d: .28 }); }
    if (n === 'save') { this.tone(o, { f: 1250, g: .1, d: .06 }); this.tone(o, { f: 1870, g: .1, d: .12, at: .07 }); }
    if (n === 'deny') this.tone(o, { f: 170, f2: 120, g: .16, d: .16, type: 'triangle' });
    if (n === 'miss') { this.hiss(o, { f: 900, q: 1.2, g: .5, d: .06 }); this.tone(o, { f: 210, f2: 90, g: .3, d: .16, type: 'triangle' }); }
    if (n === 'grab') this.hiss(o, { f: 700, f2: 1800, q: 1, g: .13, a: .05, d: .1 });
    if (n === 'found') { [0, .12, .24].forEach((t, i) => this.tone(o, { f: [523, 659, 988][i], g: .2, d: .35, at: t, type: 'triangle' })); this.hiss(o, { f: 2500, q: .5, g: .16, d: .4 }); }
    if (n === 'whistle') { this.tone(o, { f: 1150, f2: 1750, g: .4, a: .03, d: .24 }); this.tone(o, { f: 1700, f2: 1080, g: .4, a: .03, d: .4, at: .32 }); }
    if (n === 'heart') { this.tone(o, { f: 58, f2: 38, g: .8 * g, a: .01, d: .13 }); this.tone(o, { f: 50, f2: 34, g: .55 * g, a: .01, d: .16, at: .2 }); }
    if (n === 'tick') this.tone(o, { f: 1000, g: .07, d: .04, type: 'square' });
    if (n === 'go') { this.tone(o, { f: 392, g: .2, d: .5, type: 'sawtooth' }); this.tone(o, { f: 587, g: .16, d: .6, type: 'sawtooth', at: .02 }); }
    if (n === 'win') [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(o, { f, g: .16, d: .7, at: i * .12, type: 'triangle' }));
    if (n === 'lose') [440, 392, 330, 262].forEach((f, i) => this.tone(o, { f, g: .14, d: .5, at: i * .17, type: 'triangle' }));
  }
  /** Raumklang je Map: haus, halle, stadt, meer */
  ambience(kind) {
    this.amb = kind; if (!this.c) return; for (const s of this.an ?? []) try { s.stop(); } catch {} this.an = []; clearInterval(this.at); if (!kind) return; const c = this.c;
    const bed = (f, g, type = 'lowpass', lfo = 0, dep = 0) => { const s = c.createBufferSource(), b = c.createBiquadFilter(), v = c.createGain(); s.buffer = this.noise; s.loop = true; b.type = type; b.frequency.value = f; v.gain.value = g; if (lfo) { const l = c.createOscillator(), a = c.createGain(); l.frequency.value = lfo; a.gain.value = dep; l.connect(a).connect(v.gain); l.start(); this.an.push(l); } s.connect(b).connect(v).connect(this.out); s.start(); this.an.push(s); };
    const R = Math.random, rnd = r => ({ x: (R() - .5) * r, y: 3, z: (R() - .5) * r });
    if (kind === 'haus') { bed(140, .05); this.at = setInterval(() => { if (R() < .5) this.play('tick', rnd(8), .4); if (R() < .1) this.hiss(this.dst(rnd(10)), { f: 260, q: 5, g: .1, a: .05, d: .3 }); }, 1000); }
    if (kind === 'halle') { bed(110, .13); bed(420, .012, 'bandpass', .13, .008); this.at = setInterval(() => { if (R() < .22) this.hiss(this.dst(rnd(22)), { f: 1500 + R() * 900, q: 14, g: .13, d: .5 }); if (R() < .3) this.tone(this.dst(rnd(18)), { f: 1500, f2: 2300, g: .025, d: .05 }); }, 2200); }
    if (kind === 'stadt') { bed(190, .11, 'lowpass', .07, .05); bed(700, .012, 'bandpass', .11, .008); this.at = setInterval(() => { if (R() < .16) { const f = 340 + R() * 90; for (const k of [1, 1.26]) this.tone(this.dst({ x: 40, y: 5, z: 30 }), { f: f * k, g: .3, a: .04, d: .4, type: 'sawtooth' }); } }, 5000); }
    if (kind === 'meer') { bed(480, .1, 'lowpass', .11, .075); bed(1900, .016, 'bandpass', .11, .013); bed(260, .05, 'lowpass', .05, .03); this.at = setInterval(() => { if (R() < .3) { const o = this.dst({ x: (R() - .5) * 50, y: 16, z: 30 * R() }, 8), n = 2 + R() * 3 | 0; for (let i = 0; i < n; i++) this.tone(o, { f: 1350, f2: 880, g: .11, a: .04, d: .22, type: 'sawtooth', at: i * .34 }); } }, 4200); }
  }
}
