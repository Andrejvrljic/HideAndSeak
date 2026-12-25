// Spielablauf: verbindet Regeln, Netz, Welt und Anzeige.
import * as THREE from 'three';
import * as R from './rules.js';
import { World } from './world.js'; import { Body } from './physics.js'; import { Actor, AvatarLib } from './actors.js'; import { Materials } from './materials.js'; import { Post } from './post.js';
import { UI, $, MAPS, mapTitle, fmt, store } from './ui.js'; import { SoloBus, connect, newCode, transport } from './net.js'; import { Bots, BOTS, LEVELS } from './bots.js';
const V3 = THREE.Vector3, now = () => performance.now() / 1000, UP = new V3(0, 1, 0), REACH = 3.3, SAVE = 9, WHISTLE = 45;
const vec = new V3(), v2 = new V3(), ray = new THREE.Raycaster(), rd2 = (x, n = 100) => Math.round(x * n) / n;

export class Game {
  constructor(r, q, ui, input, sound) {
    Object.assign(this, { r, q, ui, input, sound }); this.mats = new Materials(r, q); this.lib = new AvatarLib(this.mats); this.cam = new THREE.PerspectiveCamera(74, 1, .05, 1500); this.actors = new Map(); this.G = R.newGame(); this.yaw = 0; this.pitch = 0; this.body = new Body(); this.slots = Array(6).fill(null); this.sel = 0; this.view = 'start'; this.scale = q.scale; this.ft = 16; this.expo = 1; this.bind();
  }
  bind() {
    const u = this.ui, go = async (code, create) => { u.msg('Verbinde …'); $('#create').disabled = $('#join').disabled = true; try { await this.enter(code, create); u.msg(''); } catch (e) { console.warn(e); u.msg(e.message || 'Verbindung fehlgeschlagen.'); } $('#create').disabled = $('#join').disabled = false; };
    $('#create').onclick = () => { this.sound.unlock(); go(newCode(), true); }; const join = () => { this.sound.unlock(); $('#code').blur(); const c = $('#code').value.toUpperCase().replace(/[^A-Z]/g, ''); /^[A-Z]{4}$/.test(c) ? go(c, false) : u.msg('Der Code besteht aus 4 Buchstaben.'); }; $('#join').onclick = join; const C = $('#code');
    C.onkeydown = e => { if (e.key === 'Enter') join(); };   // Klammern noetig: ein zurueckgegebenes false wuerde jeden Buchstaben verschlucken
    C.oninput = e => { if (e.isComposing) return; const v = C.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); if (v !== C.value) C.value = v; }; C.onfocus = () => C.select();
    $('#soloSeek').onclick = () => { this.sound.unlock(); this.solo('seek'); }; $('#soloHide').onclick = () => { this.sound.unlock(); this.solo('hide'); };
    $('#vsBots').onclick = () => { this.sound.unlock(); this.versus(); };
    $('#leave').onclick = $('#pLeave').onclick = () => this.leave(); $('#begin').onclick = $('#again').onclick = () => this.start(); $('#toLobby').onclick = () => this.setG({ ...this.G, phase: 'lobby' }); $('#share').onclick = async () => { const l = location.href.split('#')[0] + '#' + this.code; try { await navigator.clipboard.writeText(l); $('#share').textContent = 'Kopiert'; } catch { this.ui.feed(l); $('#share').textContent = l; return; } setTimeout(() => $('#share').textContent = 'Link kopieren', 1800); };
    $('#resume').onclick = () => { this.pause(false); this.input.lock(); }; $('#menuBtn').onclick = () => this.pause(true); $('#blind').onclick = () => this.input.lock();
    this.input.onlock = on => { if (on) this.pause(false); else if (this.playing() && !this.input.touch) this.pause(true); }; this.input.ontap = (x, y) => this.tapped(x, y); this.input.ontouch = () => document.body.classList.add('touch'); if (this.input.touch) document.body.classList.add('touch');
  }
  playing() { return this.view === 'game' && (this.G.phase === 'hide' || this.G.phase === 'seek') && !this.G.wait && $('#load').hidden; }
  pause(on, title = 'Pause', btn = 'Weiterspielen') { if (on && this.G.phase === 'end') return; $('#pause').hidden = !on; if (on) { $('#pause h2').textContent = title; $('#resume').textContent = btn; } }
  /** Der Browser gibt die Maus nur nach einem Klick frei: deshalb ein Startknopf */
  intro(t) { if (!this.input.touch && !this.input.locked) this.pause(true, t, 'Los geht’s'); }

  // ---- Raum ----
  myState() { return { n: this.ui.playerName().slice(0, 14), a: this.ui.avatar, ld: 0 }; }
  async enter(code, create) { const b = await connect(code, create, this.myState()); this.code = code; this.attach(b, create); this.link = await transport() !== 'room'; if (this.link) history.replaceState(null, '', '#' + code); }
  attach(b, create) {
    this.bus = b; const j = [...b.peers.values()].map(s => s.j || 0); b.set({ j: create ? 1 : Math.max(0, ...j) + 1 }); this.G = R.newGame(); this.G.v = 0;
    for (const [, s] of b.peers) if (s.G && s.G.v >= (this.G.v || 0)) this.recvG(s.G); b.on('join', (id, s) => { this.ui.feed(`${s.n ?? 'Jemand'} ist da`); if (this.isHost()) this.pushG(); this.refresh(); }).on('state', (id, p) => this.onState(id, p)).on('leave', (id, s) => { this.ui.feed(`${s.n ?? 'Jemand'} ist gegangen`); this.dropActor(id); if (this.isHost()) { const g = R.left(this.G, id); this.setG(g === this.G ? { ...g } : g); } this.refresh(); }).on('msg', (id, m) => this.onMsg(id, m)).on('lost', () => { this.leave(); this.ui.msg('Die Verbindung wurde getrennt.'); }); this.refresh(); this.syncPhase();
  }
  leave() { this.onrun?.(false); const b = this.bus; this.bus = null; this.botInit = this.bots = this.botOpt = null; b?.close(); clearInterval(this.botT); this.clearActors(); this.G = R.newGame(); this.view = 'start'; this.input.on = false; this.input.unlock(); this.ui.show('start'); this.sound.ambience(null); if (location.hash) history.replaceState(null, '', location.pathname + location.search); }
  hostId() { let h = this.bus.me, hj = this.bus.state.j ?? 1e9; for (const [i, s] of this.bus.peers) { const j = s.j ?? 1e9; if (!s.bot && (j < hj || j === hj && i < h)) { h = i; hj = j; } } return h; }
  isHost() { return !!this.bus && this.hostId() === this.bus.me; }
  all() { return [[this.bus.me, this.bus.state], ...this.bus.peers]; }
  nameOf(id) { return id === this.bus.me ? this.bus.state.n : this.bus.peers.get(id)?.n ?? this.names?.[id] ?? 'Jemand'; }
  setG(g) { g.v = (this.G.v || 0) + 1; const old = this.G; this.G = g; this.pushG(); this.changed(old); }
  pushG() { const g = { ...this.G }; g.rem = g.end && !g.wait ? rd2(g.end - now()) : 0; delete g.end; this.bus.set({ G: g }); this.gT = now(); }
  recvG(g) { const old = this.G; if ((g.v || 0) < (old.v || 0)) return; const { rem, ...x } = g; this.G = { ...x, end: rem ? now() + rem : 0 }; this.changed(old); }
  onState(id, p) { if (p.G && id === this.hostId() && !this.isHost()) this.recvG(p.G); if (p.q) this.pose(id, p.q); if ('n' in p || 'a' in p || 'j' in p) this.refresh(); if ('ld' in p && this.isHost()) this.checkLoaded(); }
  onMsg(id, m) {
    if (!m || typeof m !== 'object') return; const A = this.actors.get(id);
    if (m.k === 'hit' && this.isHost() && id === this.G.seeker) this.judge(m.id); if (m.k === 'miss' && this.isHost() && id === this.G.seeker) this.judge(null);
    if (m.k === 'miss' && A) this.sound.play('miss', A.pos); if (m.k === 'whistle' && A) this.heard(A.pos);
  }
  /** Pfeifen: der Sucher sieht am Bildschirmrand gruen, aus welcher Richtung es kam */
  heard(p) { this.sound.play('whistle', p); if (this.role() === 'seeker' && this.G.phase === 'seek') { (this.pipes ??= []).push({ p: p.clone(), t: now() }); if (this.pipes.length > 6) this.pipes.shift(); } }
  pipeGlow(t) {
    const L = this.pipes = (this.pipes ?? []).filter(x => t - x.t < 3 && this.G.phase === 'seek'), s = Math.sin(this.yaw), c = Math.cos(this.yaw), b = this.body.pos;
    this.ui.pipes(L.map(x => { const dx = x.p.x - b.x, dz = x.p.z - b.z, D = Math.hypot(dx, dz) || 1, a = t - x.t; return { x: (dx * c - dz * s) / D * this.side, y: (dx * s + dz * c) / D, k: Math.min(1, a / .15) * Math.min(1, (3 - a) / 1.1) * (.86 + .14 * Math.cos(a * 9)) * Math.max(.72, 1.05 - D / 60) }; }));
  }
  judge(id) { const g = id ? R.found(this.G, id, now()) : R.miss(this.G); if (g !== this.G) this.setG(g); }
  refresh() { if (this.view === 'lobby') { const h = this.hostId(); this.ui.lobby({ code: this.code, link: this.link, bots: this.botOpt, setBots: o => this.setBots(o), players: this.all().map(([id, s]) => ({ id, n: s.n ?? '?', a: s.a, me: id === this.bus.me, host: id === h, bot: s.bot })), host: this.isHost(), opt: this.G.opt, score: this.G.score }, o => this.isHost() && this.setG({ ...this.G, opt: R.cleanOpt({ ...this.G.opt, ...o }) })); } if (this.view === 'game' && this.G.phase === 'end') this.showEnd(); }
  start() { if (!this.isHost()) return; try { const ids = this.all().map(p => p[0]).sort(); const g = R.startRound(this.G, ids, MAPS.map(m => m[0]), now()); this.setG({ ...g, wait: true, wt: 0 }); this.waitT = now(); this.checkLoaded(); } catch (e) { this.ui.msg(e.message); } }
  checkLoaded() { const g = this.G; if (!g.wait || !this.isHost()) return; const pl = this.all().filter(([i]) => i in g.players), n = pl.filter(([, s]) => s.bot || s.ld === g.round).length; if (n === pl.length || (now() - this.waitT > 120 && this.bus.state.ld === g.round)) this.setG({ ...g, wait: false, end: now() + (g.free ? 0 : g.opt.hide) }); }

  // ---- Phasenwechsel ----
  changed(old) {
    const g = this.G; if (g.round !== old.round && g.phase !== 'lobby') this.newRound(); else if (g.phase !== old.phase || g.wait !== old.wait) this.syncPhase();
    if (g.round === old.round && g.found.length > old.found.length) { for (const f of g.found.slice(old.found.length)) { this.ui.feed(f.id === this.bus.me ? 'Du wurdest gefunden!' : `${this.nameOf(f.id)} wurde gefunden`); this.sound.play('found'); if (f.id === this.bus.me) this.toSpect(); else this.actors.get(f.id)?.setProp(null); } }
    this.refresh();
  }
  /** -1, wenn die Map in dieser Runde gespiegelt ist */
  get side() { return this.world?.mirror ? -1 : 1; }
  role() { const p = this.G.players[this.bus.me]; return p === 'hide' ? 'hider' : p === 'seek' ? 'seeker' : 'spect'; }
  syncPhase() {
    const g = this.G; if (!this.bus) return;
    if (g.phase === 'lobby') { this.view = 'lobby'; this.input.on = false; this.input.unlock(); this.ui.show('lobby'); this.clearActors(); this.sound.ambience(null); this.refresh(); return; }
    if (g.round && this.mapOf !== g.round && !this.loadingR) return void this.newRound(); if (this.mapOf !== g.round) return;
    this.ui.loading(g.wait ? g.map : null, 1, 'Warte auf Mitspieler'); if (g.wait) return;
    if (g.phase === 'hide' && this.startedR !== g.round) { this.startedR = g.round; this.sound.play('go'); if (this.role() === 'hider') this.ui.feed(g.free ? 'Probier alles in Ruhe aus' : this.input.touch ? 'Such dir einen Gegenstand aus!' : 'Such dir einen Gegenstand und versteck dich!'); if (this.role() === 'hider') this.intro('Du versteckst dich'); }
    if (g.phase === 'seek') { this.whT = now(); if (this.role() === 'seeker') this.intro('Du bist der Sucher'); if (this.role() !== 'seeker') this.ui.feed('Der Sucher kommt!'); this.sound.play('go'); }
    if (this.role() === 'spect' && this.watch == null) this.nextWatch(1);
    if (g.phase === 'end') { this.input.unlock(); this.pause(false); const w = g.winner?.includes(this.bus.me); this.sound.play(w ? 'win' : 'lose'); for (const [id, a] of this.actors) { a.setProp(null); a.cheer = g.winner?.includes(id); } this.endT = now(); this.showEnd(); } else this.ui.end(null);
  }
  showEnd() {
    const g = this.G, me = this.bus.me, W = g.winner ?? [], nm = W.map(i => i === me ? 'Du' : this.nameOf(i)), title = !W.length ? 'Unentschieden' : W.length === 1 ? (W[0] === me ? 'Du gewinnst!' : `${nm[0]} gewinnt!`) : `${nm.slice(0, -1).join(', ')} und ${nm.at(-1)} gewinnen!`;
    const why = { letzter: 'Als Letzter gefunden', gefunden: 'Der Verstecker wurde gefunden', zeit: 'Die Zeit ist um', 'sucher-weg': 'Der Sucher ist gegangen', 'alle-weg': 'Alle Verstecker sind gegangen' }[g.why] ?? '';
    const list = [...R.hidersLeft(g).map(i => ({ id: i, t: 'nicht gefunden' })), ...[...g.found].reverse().map(f => ({ id: f.id, t: `gefunden nach ${fmt(f.t)}` })), { id: g.seeker, t: 'Sucher' }].map(x => ({ n: this.nameOf(x.id), t: x.t, w: W.includes(x.id) })); this.ui.end({ why, title, list, host: this.isHost() });
  }
  async newRound() {
    const g = this.G, round = g.round; if (this.loadingR === round) return; this.loadingR = round; this.onrun?.(true); this.names = Object.fromEntries(this.all().map(([i, s]) => [i, s.n])); this.view = 'game'; this.ui.show('game'); this.ui.end(null); this.ui.blind(false); this.pause(false); this.ui.loading(g.map, .02, 'Umgebung wird geladen'); this.input.on = false; this.clearActors();
    try {
      if (this.world?.id !== g.map) { this.world?.dispose(); if (this.world) await this.mats.disposeAll(); const w = this.world = new World(this.r, this.mats, this.q); await w.load(g.map, (k, t) => this.ui.loading(g.map, k, t), g.seed ?? round); w.floorY = (w.J.seaZ ?? 0) - 4; this.flash = new THREE.SpotLight(0xfff1dc, 0, 0, .5, .75, 2); w.scene.add(this.flash, this.flash.target); this.glow = this.mkGlow(); this.thumbs = new Map(); this.info = new Map(); if (this.post) this.post.setScene(w.scene, this.cam); else this.post = new Post(this.r, w.scene, this.cam, this.q); this.resize(true); } else { this.ui.loading(g.map, .5, 'Räume werden umgebaut'); await new Promise(r => setTimeout(r, 30)); this.world.arrange(g.seed ?? round); this.info.clear(); this.aim(-1); }
      this.post.mirror(this.world.mirror); this.sound.mirror = this.world.mirror;
    } catch (e) { console.error(e); this.leave(); this.ui.msg('Die Map konnte nicht geladen werden. Bitte versuch es noch einmal.' + (e?.message ? ` (${String(e.message).slice(0, 120)})` : '')); return; }
    if (!this.bus || this.G.round !== round) { this.loadingR = null; if (this.bus) this.syncPhase(); return; }
    this.ui.loading(g.map, .96, 'Figuren werden geladen'); this.spawn(); for (const [id, s] of this.bus.peers) { const a = this.actor(id); await a.setAvatar(this.validAv(s.a)); if (s.q) this.pose(id, s.q); } await this.me.setAvatar(this.validAv(this.bus.state.a)); await this.mats.ready();
    if (this.botOpt) { this.ui.loading(g.map, .98, 'Bots sehen sich um'); const B = new Bots(this, this.botOpt.level); await B.begin(); if (!this.bus) return; this.bots = B; }
    this.cam.position.copy(this.body.pos).add(v2.set(0, 1.6, 0)); this.ui.loading(g.map, .99, 'Grafik wird vorbereitet'); await new Promise(r => setTimeout(r, 30)); try { await this.r.compileAsync(this.world.scene, this.cam); } catch {} this.world.shadows([], false, true); this.adapt(1); if (!this.bus) return;
    this.mapOf = round; this.loadingR = null; this.input.on = true; this.sound.ambience(this.world.J.ambience); this.bus.set({ ld: round }); if (this.botInit) this.botInit(); this.checkLoaded(); this.syncPhase();
  }
  validAv(a) { return /^(Male|Female)_Adult_\d\d$|^(Construction|Security)_Male_01$/.test(a) ? a : 'Male_Adult_01'; }
  spawn() {
    const g = this.G, role = this.role(), L = role === 'seeker' ? this.world.spawns.seeker : this.world.spawns.hider, s = L[(g.spawn?.[this.bus.me] ?? 0) % L.length]; this.body = new Body(); this.body.shape(null); this.body.pos.set(s[0], s[1] + .05, s[2]); this.home = this.body.pos.clone(); this.yaw = THREE.MathUtils.degToRad(s[3]); this.pitch = -.75; this.camE = null; this.prop = -1; this.face = this.yaw + Math.PI; this.slots = Array(6).fill(null); this.sel = 0; this.lampOn = role === 'seeker'; this.cool = 0; this.spect = role === 'spect'; this.watch = null; this.camD = 1;
    this.me = this.actor(this.bus.me); this.me.setProp(null); this.me.last.copy(this.me.pos.copy(this.body.pos)); this.ui.slots(this.slots, this.sel, i => this.pick(i)); this.setHud(); this.sendT = 0; this.lastQ = null;
  }
  setHud() { const r = this.spect ? 'spect' : this.role(); this.ui.hud(r, r === 'hider' ? [['E', 'Speichern'], ['F', 'Verwandeln'], ['WASD', 'Bewegen, auch als Gegenstand'], ['Q', 'Mensch'], ['R', 'Drehen'], ['G', 'Pfeifen']] : r === 'seeker' ? [['Klick', 'Fangen'], ['L', 'Lampe'], ['Shift', 'Schleichen']] : [['Klick', 'Nächster Spieler']]); }
  toSpect() { this.spect = true; this.prop = -1; this.me?.setProp(null); this.setHud(); this.watch = null; this.nextWatch(1); }
  nextWatch(d) { const l = [...this.actors].filter(([i]) => i !== this.bus.me && this.G.players[i] && this.G.players[i] !== 'out').map(x => x[0]); if (!l.length) return; const i = l.indexOf(this.watch); this.watch = l[(i + d + l.length) % l.length]; this.ui.feed(`Du siehst ${this.nameOf(this.watch)} zu`); }

  // ---- Figuren der Mitspieler ----
  actor(id) { let a = this.actors.get(id); if (!a) { a = new Actor(this.world, this.lib); a.id = id; this.actors.set(id, a); } return a; }
  dropActor(id) { this.actors.get(id)?.dispose(); this.actors.delete(id); } clearActors() { for (const id of [...this.actors.keys()]) this.dropActor(id); this.me = null; }
  pose(id, q) { if (!Array.isArray(q) || q.length < 5 || q.some(x => !Number.isFinite(x)) || !this.world?.items || this.loadingR && !this.actors.has(id) || this.view !== 'game') return; const a = this.actor(id); if (!a.aid) a.setAvatar(this.validAv(this.bus.peers.get(id)?.a)); a.push(now(), { p: [q[0], q[1], q[2]], y: q[3], i: q[4] }); a.next = q[4]; }
  propInfo(i) {
    if (this.info.has(i)) return this.info.get(i); const it = this.world.items[i]; if (!it || it.static || it.gone || !it.def.morph) return null; const e = new THREE.Euler().setFromQuaternion(it.quat, 'YXZ'), tilt = new THREE.Quaternion().setFromAxisAngle(UP, -e.y).multiply(it.quat), m = new THREE.Matrix4().compose(new V3(), tilt, new V3().setScalar(it.scale)), b = new THREE.Box3();
    for (const p of this.world.parts.get(it.def.id) ?? []) { const M = m.clone().multiply(p.matrixWorld), a = p.geometry.attributes.position; for (let k = 0; k < a.count; k++) b.expandByPoint(vec.fromBufferAttribute(a, k).applyMatrix4(M)); }
    const s = b.getSize(new V3()), c = b.getCenter(new V3()), off = new V3(-c.x, -b.min.y, -c.z), full = new THREE.Matrix4().makeTranslation(off).multiply(m); const r = { i, zone: it.zone, id: it.def.id, name: it.def.name, size: [s.x, s.y, s.z], m: full, inv: full.clone().invert(), yaw: e.y }; this.info.set(i, r); return r;
  }
  dress(a, i) { const inf = i >= 0 ? this.propInfo(i) : null, k = inf ? i : null; if (a.k === k) return; a.k = k; const was = a.inf; a.inf = inf; a.setProp(null); if (inf) { a.setProp(inf.id); a.prop.applyMatrix4(inf.m); } if (was !== undefined || inf) this.sound.play(inf ? 'morph' : 'unmorph', a === this.me ? null : a.pos); }
  mkGlow() { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, c: { value: new THREE.Color(1, .55, .12) } }, vertexShader: '#include <common>\nvarying vec3 n, v; void main() { vec4 p = modelViewMatrix * vec4( position, 1. ); n = normalize( normalMatrix * normal ); v = normalize( - p.xyz ); p.xyz += v * .006 + n * .004; gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec3 n, v; uniform float t; uniform vec3 c; void main() { float f = pow( clamp( 1. - abs( dot( normalize( n ), normalize( v ) ) ), 0., 1. ), 1.6 ); gl_FragColor = vec4( c * ( 1.2 + .5 * sin( t * 6. ) ), .05 + f * .7 ); }' }); const g = new THREE.Group(); g.matrixAutoUpdate = false; g.visible = false; this.world.scene.add(g); return { g, m, i: -1 }; }
  aim(i) { const G = this.glow; if (G.i === i) return; G.i = i; G.g.clear(); G.g.visible = i >= 0; if (i < 0) return; const it = this.world.items[i]; G.g.matrix.copy(it.m); G.g.matrixWorldNeedsUpdate = true; for (const p of this.world.parts.get(it.def.id) ?? []) { const k = new THREE.Mesh(p.geometry, G.m); k.applyMatrix4(p.matrixWorld); k.renderOrder = 9; G.g.add(k); } }
  /** Vorschaubild eines gespeicherten Gegenstands */
  thumb(inf) {
    const S = 128, rt = this.tRT ??= new THREE.WebGLRenderTarget(S, S, { samples: 4, colorSpace: THREE.SRGBColorSpace }), sc = new THREE.Scene(), g = new THREE.Group(), r = this.r; for (const p of this.world.parts.get(inf.id) ?? []) { const s = this.mats.get(p.material.name, 'probe', inf.zone), m = new THREE.MeshLambertMaterial({ map: s.map, color: s.color, transparent: s.transparent, opacity: s.opacity, alphaTest: s.alphaTest, side: s.side }); const k = new THREE.Mesh(p.geometry, m); k.applyMatrix4(p.matrixWorld); g.add(k); } g.applyMatrix4(inf.m); sc.add(g, new THREE.HemisphereLight(0xffffff, 0x8a7a66, 2.4)); const l = new THREE.DirectionalLight(0xfff0dc, 2.6); l.position.set(2, 3, 3); sc.add(l);
    const R0 = Math.hypot(...inf.size) / 2, c = new THREE.PerspectiveCamera(30, 1, .01, 50), y = inf.size[1] / 2; c.position.set(.62, .45, .95).normalize().multiplyScalar(R0 / Math.sin(Math.PI / 12) * .98).add(vec.set(0, y, 0)); c.lookAt(0, y, 0); const old = r.getClearAlpha(); r.setClearAlpha(0); r.setRenderTarget(rt); r.autoClear = true; r.render(sc, c); const px = new Uint8Array(S * S * 4); r.readRenderTargetPixels(rt, 0, 0, S, S, px); r.setRenderTarget(null); r.setClearAlpha(old);
    const cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d'), im = x.createImageData(S, S); for (let j = 0; j < S; j++) im.data.set(px.subarray((S - 1 - j) * S * 4, (S - j) * S * 4), j * S * 4); x.putImageData(im, 0, 0); g.traverse(o => o.material?.dispose()); return cv;
  }

  // ---- Aktionen ----
  pick(i) { this.sel = (i + 6) % 6; this.ui.slots(this.slots, this.sel, k => this.pick(k)); }
  act(a) {
    const g = this.G, hid = this.role() === 'hider' && !this.spect, sk = this.role() === 'seeker'; if (a === 'help') return $('#dHow').showModal();
    if (this.spect) { if (a === 'fire' || a === 'next') this.nextWatch(1); if (a === 'alt' || a === 'prev') this.nextWatch(-1); return; }
    if (hid) {
      if (a.startsWith('slot')) this.pick(+a[4]); if (a === 'next') this.pick(this.sel + 1); if (a === 'prev') this.pick(this.sel - 1); if (a === 'whistle') this.whistle(); if (a === 'rot' && this.prop >= 0) this.face += Math.PI / 8;
      if (a === 'save' || a === 'fire') { if (this.target != null) this.save(this.target); else if (a === 'save') { this.sound.play('deny'); if (this.input.touch) this.ui.feed('Ziele mit dem Kreuz auf einen Gegenstand'); } }
      if (a === 'morph') this.morph(); if (a === 'human' && this.prop >= 0) this.become(-1);
    }
    if (sk) { if (a === 'light') { this.lampOn = !this.lampOn; this.sound.play('tick'); } if ((a === 'fire') && g.phase === 'seek') this.grab(); }
  }
  save(i) { const inf = this.propInfo(i), same = this.slots.findIndex(s => s?.id === inf.id && s.i === i); if (same >= 0) return this.pick(same); const free = this.slots.indexOf(null), k = free >= 0 ? free : this.sel; this.slots[k] = { ...inf, cv: this.thumb(inf) }; this.pick(k); this.sound.play('save'); this.ui.feed(`${inf.name} gespeichert`); }
  /** Handy: Gegenstand direkt antippen = speichern, Zuschauer: naechster Spieler */
  tapped(x, y) { if (!this.playing() || !$('#pause').hidden) return; if (this.spect) return this.nextWatch(1); if (this.role() !== 'hider') return; const d = new V3((x / innerWidth * 2 - 1) * this.side, 1 - y / innerHeight * 2, .5).unproject(this.cam).sub(this.cam.position).normalize(), i = this.item(d) ?? this.assist(d, k => this.item(k)); if (i != null) this.save(i); }
  /** Verwandelbarer Gegenstand in Blickrichtung d */
  item(d) { const h = this.world.ray(this.cam.position.clone().addScaledVector(d, this.camD * .7), d, SAVE), it = h && h.owner >= 0 ? this.world.items[h.owner] : null; return it && !it.static && it.def.morph ? it.i : null; }
  /** Zielhilfe auf dem Handy: knapp daneben zaehlt auch */
  assist(d, f) { if (!this.input.touch) return null; const s = new V3().crossVectors(d, UP); if (s.lengthSq() < 1e-4) s.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); s.normalize(); const u = new V3().crossVectors(s, d); for (const R of [.022, .045]) for (let k = 0; k < 8; k++) { const w = k * Math.PI / 4, r = f(d.clone().addScaledVector(s, Math.cos(w) * R).addScaledVector(u, Math.sin(w) * R).normalize()); if (r != null) return r; } return null; }
  morph() { const s = this.slots[this.sel]; if (!s && this.prop >= 0) return this.become(-1); if (!s) { this.sound.play('deny'); this.ui.feed('Speichere zuerst einen Gegenstand'); return; } if (this.prop === s.i) return this.become(-1); this.become(s.i); }
  become(i) {
    const inf = i >= 0 ? this.propInfo(i) : null, sz = inf?.size ?? null, b = this.body, old = b.pos.clone(); let ok = b.fits(this.world, sz); for (let k = 0; !ok && k < 24; k++) { const w = k * 2.4, d = .1 + k * .035; b.pos.copy(old).add(vec.set(Math.sin(w) * d, .02 + (k % 3) * .06, Math.cos(w) * d)); ok = b.fits(this.world, sz) && !this.world.ray(v2.copy(old).setY(old.y + .3), vec.copy(b.pos).sub(old).setY(0).normalize(), d); }
    if (!ok) { b.pos.copy(old); this.sound.play('deny'); this.ui.feed('Hier ist zu wenig Platz'); return; } if (inf && this.prop < 0) this.face = this.yaw; if (!inf) this.face = this.yaw + Math.PI; this.prop = i; b.shape(sz); this.dress(this.me, i); this.sendPose(true); if (inf) { this.ui.feed(`Du bist jetzt: ${inf.name}`); if (!this.told) { this.told = 1; this.ui.feed(this.input.touch ? 'Du kannst weiter laufen' : 'Mit W A S D kannst du weiter laufen'); } }
  }
  whistle() { if (now() - (this.lastWh ?? -9) < 3) return; this.lastWh = now(); this.bots?.noise(this.body.pos, now()); this.sound.play('whistle', this.body.pos); this.bus.emit({ k: 'whistle' }); }
  /** Trifft der Blick einen Verstecker? */
  hitPlayer(o, d, far) {
    let best = null; const m = new THREE.Matrix4(), im = new THREE.Matrix4(), r = new THREE.Ray();
    for (const [id, a] of this.actors) { if (this.G.players[id] !== 'hide') continue; let t = null; m.compose(a.pos, new THREE.Quaternion().setFromAxisAngle(UP, a.yaw), new V3(1, 1, 1));
      if (a.inf) { const col = this.world.propCol(a.inf.id); if (col) { im.copy(m).multiply(a.inf.m).invert(); r.origin.copy(o).applyMatrix4(im); r.direction.copy(d).transformDirection(im); const h = col.raycastFirst(r, THREE.DoubleSide); if (h) t = h.point.clone().applyMatrix4(im.invert()).distanceTo(o); } if (t == null && Math.max(...a.inf.size) < .45) { const c = v2.copy(a.pos); c.y += a.inf.size[1] / 2; r.origin.copy(o); r.direction.copy(d); const p = r.intersectSphere(new THREE.Sphere(c, .2), vec); if (p) t = p.distanceTo(o); } }
      else { r.origin.copy(o); r.direction.copy(d); const p = r.intersectBox(new THREE.Box3(v2.copy(a.pos).add(vec.set(-.32, 0, -.32)).clone(), vec.copy(a.pos).add(new V3(.32, 1.8, .32)).clone()), new V3()); if (p) t = p.distanceTo(o); }
      if (t != null && t < far && (!best || t < best.t)) best = { id, t }; } return best;
  }
  /** Was liegt unter dem Kreuz? Gemessen wird ab der Figur, nicht ab der Kamera. */
  aimed(players, d = this.cam.getWorldDirection(new V3())) {
    const o = this.cam.position.clone().addScaledVector(d, this.camD * .7), w = this.world.ray(o, d, 12), p = players ? this.hitPlayer(o, d, (w?.dist ?? 12) + .06) : null, t = p?.t ?? w?.dist; if (t == null) return { w, p, near: false, point: o.addScaledVector(d, 6) };
    const point = o.clone().addScaledVector(d, t), b = this.body.pos, eye = new V3(b.x, Math.max(b.y + .3, Math.min(b.y + 1.6, point.y)), b.z), D = eye.distanceTo(point); let near = D <= REACH; if (near && D > .5) { eye.y = b.y + 1.5; const L = eye.distanceTo(point), h = this.world.ray(eye, point.clone().sub(eye).divideScalar(L), L - .3); if (h && h.owner < 0) near = false; } return { w, p, near, point };
  }
  grab() {
    if (now() < this.cool) return; let A = this.aimed(true); const real = a => a.p || a.w?.owner >= 0 && !this.world.items[a.w.owner].static && this.world.items[a.w.owner].def.morph; if (!real(A)) A = this.assist(this.cam.getWorldDirection(new V3()), k => { const a = this.aimed(true, k); return a.near && real(a) ? a : null; }) ?? A; const { w, p, near } = A; this.ui.hit(); this.sound.play('grab'); if (!near) { this.cool = now() + .35; this.ui.feed('Zu weit weg, geh näher ran'); return; }
    if (p) { this.cool = now() + .6; this.isHost() ? this.judge(p.id) : this.bus.emit({ k: 'hit', id: p.id }); return; } const it = w.owner >= 0 ? this.world.items[w.owner] : null;
    if (it && !it.static && it.def.morph) { this.cool = now() + 1.3; this.sound.play('miss'); this.ui.feed(`Nur ${it.def.name}. ${R.MISS_COST} Sekunden weg!`); this.bus.emit({ k: 'miss' }); if (this.isHost()) this.judge(null); } else this.cool = now() + .35;
  }
  sendPose(force) { const p = this.body.pos, t = now(), hz = this.bus.room ? 8 : 15; if (!force && t - this.sendT < 1 / hz) return; const sk = this.role() === 'seeker', q = [rd2(p.x), rd2(p.y), rd2(p.z), rd2(sk ? this.yaw + Math.PI : this.face), this.prop], s = q.join(); if (s === this.lastQ && t - this.sendT < 2) return; this.lastQ = s; this.sendT = t; this.bus.set({ q }); }

  // ---- Bildschleife ----
  frame(dt) {
    if (this.view !== 'game' || !this.world || !this.me || this.mapOf !== this.G.round) return; dt = Math.min(dt, .1); if (this.dirty) { this.dirty = false; this.resize(); } const g = this.G, t = now(), host = this.isHost(); this.world.time.value += dt;
    if (host && !g.wait) { const n = g.free ? g : R.tick(g, t); if (n !== g) this.setG(n); else if (t - this.gT > 5) this.pushG(); } if (host && g.wait) this.checkLoaded();
    const role = this.role(), blind = role === 'seeker' && g.phase === 'hide' && !g.wait, act = this.input.take(), live = this.playing(), [lx, ly] = this.input.look(); if (live && !blind) { this.yaw -= lx * this.side; this.pitch = Math.max(-1.8, Math.min(.5, this.pitch - ly)); if ($('#pause').hidden) for (const a of act) this.act(a); }
    if (host && this.bots) this.bots.update(dt, t); this.ui.blind(blind, this.G.end - t); const ax = this.input.axes(), can = live && !blind && !this.spect; if (!this.spect) this.walk(dt, can ? { ...ax, x: ax.x * this.side } : { x: 0, y: 0 }, can && (this.input.k.has('Space') || act.includes('jump')), role);
    for (const [id, a] of this.actors) { if (a !== this.me) { a.sample(t - .13); if (a.next !== undefined && g.phase !== 'end' && g.players[id] !== 'out') this.dress(a, a.next); if (g.players[id] === 'out') this.dress(a, -1); a.visible = g.phase === 'end' ? true : g.players[id] !== 'out' && id in g.players; } a.update(dt); }
    this.camera(dt, role); this.steps(dt); this.hud(t, role, dt); this.pipeGlow(t); if (can || this.spect) this.sendPose();
    const lamp = role === 'seeker' && this.lampOn && !blind; this.flash.intensity = lamp ? 26 / Math.max(.6, this.expo) : 0; if (lamp) { const A = this.aimed(false).point, b = this.body.pos; this.flash.position.set(b.x - Math.sin(this.yaw) * .4, b.y + 1.35, b.z - Math.cos(this.yaw) * .4); if (A.distanceTo(this.flash.position) < .8) A.addScaledVector(vec.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), .8); this.flash.target.position.lerp(A, Math.min(1, dt * 14)); this.flash.target.updateMatrixWorld(); }
    if (g.phase === 'seek' && role === 'hider' && !this.spect && !g.free) { if (t - this.whT > WHISTLE) { this.whT += WHISTLE; this.whistle(); this.ui.feed('Du musstest pfeifen'); } const S = this.actors.get(g.seeker), D = S ? S.pos.distanceTo(this.body.pos) : 99; if (D < 8 && t > (this.hb ?? 0)) { this.hb = t + .45 + D * .1; this.sound.play('heart', null, 1.2 - D / 8); } this.fear = D < 8 ? 1 - D / 8 : 0; } else this.fear = 0;
    if (g.phase === 'seek' && role === 'seeker' && t - this.whT > WHISTLE && this.botInit) { this.whT += WHISTLE; let k = 0; for (const [id, a] of this.actors) if (g.players[id] === 'hide') setTimeout(() => this.bus && this.heard(a.pos), k++ * 700); }
    this.adapt(1 - Math.exp(-dt * 1.6)); this.fc = (this.fc ?? 0) + 1; const mv = [...this.actors.values()].some(a => a.moved || a.mix && !a.prop && a.visible); this.world.shadows([...this.actors.values()].filter(a => a.visible), this.fc % this.q.shadowEvery === 0 && mv, this.fc % 60 === 0);
    this.sound.listener(this.cam.position, this.cam.getWorldDirection(vec)); this.post.fin.uniforms.hurt.value = this.fear * .7; this.post.render(t); this.proof(t); this.perf(dt);
  }
  walk(dt, ax, jump, role) {
    const b = this.body, s = Math.sin(this.yaw), c = Math.cos(this.yaw), w = vec.set(ax.x * c - ax.y * s, 0, -ax.x * s - ax.y * c), pr = this.prop >= 0; let sp = role === 'seeker' ? 4.7 : pr ? 4 : 4.4; if (ax.slow) sp *= .42; const was = b.ground, vy = b.vel.y;
    if (b.step(this.world, dt, w.clone(), sp, jump ? 5.6 : 0)) { b.pos.copy(this.home); b.vel.set(0, 0, 0); } if (!was && b.ground && vy < -3) this.sound.play('land', b.pos, .8);
    if (w.lengthSq() > .01) { const to = pr ? this.yaw : Math.atan2(w.x, w.z), d = Math.atan2(Math.sin(to - this.face), Math.cos(to - this.face)); this.face += d * Math.min(1, dt * (pr ? 9 : 12)); } if (pr && this.input.k.has('KeyR')) this.face += dt * 1.8; this.me.pos.copy(b.pos); this.me.yaw = role === 'seeker' ? this.yaw + Math.PI : this.face; 
  }
  /** Man sieht sich immer selbst schraeg von oben. Am Ende kreist die Kamera um den Gewinner. */
  camera(dt) {
    const cam = this.cam, g = this.G;
    if (g.phase === 'end') {
      const W = this.actors.get(g.winner?.[0]) ?? this.me, a = (now() - (this.endT ?? 0)) * .22 + 2, dir = new V3(-Math.cos(a), -.13, -Math.sin(a)).normalize(), back = dir.clone().negate(), P = W.pos.clone().setY(W.pos.y + 1.15), h = this.world.ray(P, back, 3.05);
      cam.position.copy(P).addScaledVector(back, h ? Math.max(.4, h.dist - .15) : 2.9); cam.lookAt(vec.copy(cam.position).add(dir)); this.me.visible = true; return;
    }
    const W = this.spect ? this.actors.get(this.watch) : this.me, inf = W?.inf, P = (W?.pos ?? this.body.pos).clone(), D = inf ? Math.min(4.8, 2.1 + Math.max(...inf.size)) : 3.7; P.y += inf ? inf.size[1] * .8 + .1 : 1.62;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), top = this.world.ray(P, UP, D + .3), ceil = top ? Math.max(.12, top.dist - .22) : D;
    /* Kamera in Hoehenwinkel e: unter der Decke bleiben, vor Waenden naeher heran */
    const probe = e => { const u = new V3(sy * Math.cos(e) * D, Math.min(Math.sin(e) * D, ceil), cy * Math.cos(e) * D), len = u.length(); u.divideScalar(len); let d = len; for (const [x, y] of [[0, 0], [.14, 0], [-.14, 0], [0, -.12]]) { const h = this.world.ray(v2.copy(P).add(vec.set(x * cy, y, -x * sy)), u, len + .15); if (h) d = Math.min(d, h.dist - .15); } return { u, len, d: Math.max(.1, d) }; };
    /* Steht hinten etwas im Weg, steigt die Kamera hoeher, statt in den Kopf zu rutschen */
    const want = Math.max(.42, Math.min(1.45, -this.pitch)); let e = want, best = -1; for (let k = want; k < 1.62; k += .17) { const q = probe(Math.min(k, 1.45)); if (q.d > best + .15) { best = q.d; e = Math.min(k, 1.45); } if (q.d > q.len * .85) break; }
    this.camE = this.camE == null ? e : this.camE + (e - this.camE) * Math.min(1, dt * 7); const q = probe(this.camE); this.camD = q.d < this.camD ? q.d : this.camD + (q.d - this.camD) * Math.min(1, dt * 7); cam.position.copy(P).addScaledVector(q.u, this.camD);
    /* Das Kreuz liegt etwas vor der Figur, damit sie nichts verdeckt */
    const ea = Math.asin(q.u.y), v = Math.max(-1.55, Math.max(.15 - ea, Math.min(.15 - want, .45 - ea)) + Math.max(0, this.pitch + .42) + Math.min(0, this.pitch + 1.45)); cam.lookAt(vec.set(-sy * Math.cos(v), Math.sin(v), -cy * Math.cos(v)).add(cam.position));
    this.me.visible = !this.spect && this.camD > (inf ? .22 : .4);
  }
  steps(dt) { for (const [id, a] of this.actors) { const v = a === this.me ? Math.hypot(this.body.vel.x, this.body.vel.z) * (this.body.ground ? 1 : 0) : a.speed; if (v < 1.2 || !a.visible && a !== this.me || this.spect && a === this.me) continue; a.st = (a.st ?? 0) + v * dt; if (a.st > (a.inf ? .8 : 1.55)) { a.st = 0; const quiet = v < 2.4 ? .3 : 1; this.sound.play(a.inf ? 'slide' : 'step', a === this.me ? null : a.pos, a === this.me ? .35 * quiet : quiet); } } }
  hud(t, role, dt) {
    const g = this.G, n = R.hidersLeft(g).length; this.ui.top(this.spect ? 'Zuschauer' : role === 'seeker' ? 'Sucher' : g.free ? 'Üben' : 'Verstecker', g.free ? '∞' : fmt(g.end - t), g.free ? 'frei' : g.phase === 'hide' ? 'Verstecken' : `${n} versteckt`, !g.free && (g.phase === 'seek' && g.end - t < 30 || g.phase === 'hide' && g.end - t < 10)); const sec = Math.ceil(g.end - t); if (!g.free && sec !== this.sec && sec > 0 && sec <= (g.phase === 'hide' ? 5 : 10)) this.sound.play('tick'); this.sec = sec;
    this.target = null; let hint = ''; const d = this.cam.getWorldDirection(new V3());
    if (role === 'hider' && !this.spect && g.phase !== 'end') { const i = this.item(d) ?? this.assist(d, k => this.item(k)); if (i != null) { const it = this.world.items[i]; this.target = i; hint = this.input.touch ? it.def.name : `${it.def.name}: E zum Speichern`; } }
    if (this.input.touch && role === 'hider') { const S = this.slots[this.sel]; this.ui.touch(this.prop >= 0, this.prop >= 0 && (!S || S.i === this.prop) ? 'Mensch' : 'Verwandeln', this.target != null, !!S); }
    this.ui.near(role === 'seeker' && g.phase === 'seek' && this.aimed(true).near); this.aim(this.target ?? -1); this.glow.m.uniforms.t.value = t; this.ui.hint(hint);
    const L = []; if (role !== 'seeker' || g.phase === 'end') for (const [id, a] of this.actors) { if (a === this.me || !a.visible || !(id in g.players)) continue; vec.copy(a.pos); vec.y += a.inf ? a.inf.size[1] + .25 : 2; const D = vec.distanceTo(this.cam.position); vec.project(this.cam); if (vec.z < 1 && D < 40) L.push({ t: this.nameOf(id) + (id === g.seeker ? ' (Sucher)' : ''), x: (vec.x * this.side + 1) / 2 * innerWidth, y: (1 - vec.y) / 2 * innerHeight }); } this.ui.labels(L);
  }
  /** Auge gewoehnt sich an hell und dunkel (aus den Lichtsonden berechnet) */
  adapt(k) {
    const J = this.world.J, P = J.probe, c = this.spect || this.G.phase === 'end' ? this.cam.position : v2.copy(this.body.pos).setY(this.body.pos.y + 1.2), g = [0, 1, 2].map(i => Math.max(0, Math.min(P.n[i] - 1, Math.round((c.getComponent(i) - P.lo[i]) / (P.hi[i] - P.lo[i]) * (P.n[i] - 1))))), D = this.world.probeData, S = P.n[0] * P.n[1]; let l = 0; for (let f = 0; f < 6; f++) { const o = 4 * ((g[2] + f * P.n[2]) * S + g[1] * P.n[0] + g[0]), h = THREE.DataUtils.fromHalfFloat; l += .2126 * h(D[o]) + .7152 * h(D[o + 1]) + .0722 * h(D[o + 2]); } l /= 6;
    const ref = J.adaptRef ??= J.envLum.at(J.outdoor || J.id !== 'villa' ? -1 : 0), e = J.exposure * Math.max(.75, Math.min(2.1, Math.pow(ref / Math.max(l, 1e-4), .38))); this.expo += (e - this.expo) * k; this.post.fin.uniforms.exposure.value = this.expo;
  }
  resize(force) { if (!this.post) return; const w = innerWidth, h = innerHeight, p = Math.min(devicePixelRatio || 1, 2) * this.scale; const W = Math.max(320, Math.round(w * p)), H = Math.max(200, Math.round(h * p)); if (!force && W === this.pw && H === this.ph) return; this.pw = W; this.ph = H; this.r.setPixelRatio(1); this.r.setSize(W, H, false); this.post.setSize(W, H); this.cam.aspect = w / h; this.cam.fov = w / h < 1 ? 86 : 72; /* Bildmitte nach oben schieben: Figur steht frei ueber den Knoepfen */ const up = w / h < 1 ? .19 : .08; this.cam.setViewOffset(w, h, 0, up * h, w, h); document.documentElement.style.setProperty('--cy', (50 - up * 100) + '%'); }
  /** Kommt wirklich ein Bild an? Bleibt es einfarbig oder ist der Grafikspeicher voll, wird die Grafik vereinfacht. */
  proof(t) {
    if (t < (this.wT ?? 0) || document.hidden) return; if (this.wM !== this.mapOf) { this.wM = this.mapOf; this.wN = 0; this.wT = t + 1; return; } const gl = this.r.getContext(), full = gl.getError() === gl.OUT_OF_MEMORY, flat = this.post.spread() < 1.6; this.wN = full ? 3 : flat ? this.wN + 1 : 0; this.wT = t + (this.wN ? .6 : 12);
    if (this.wN < 3) return; this.wN = 0; console.warn('Bild kommt nicht an', full ? 'Speicher voll' : 'einfarbig'); if (this.post.simple()) this.ui.feed('Grafik wurde vereinfacht'); else this.onbroken?.('bild');
  }
  /** Aufloesung automatisch anpassen, damit es fluessig bleibt */
  perf(dt) { this.ft += (dt * 1000 - this.ft) * .05; if (store.get('fps', false)) { $('#fps').hidden = false; $('#fps').textContent = `${1000 / this.ft | 0} FPS  ${this.pw}×${this.ph}`; } else $('#fps').hidden = true; if (!this.q.auto || document.hidden) return; const t = now(); if (t < (this.pt ?? 0)) return; this.pt = t + 1.5; const s = this.scale; if (this.ft > 24 && s > .5) this.scale = Math.max(.5, s * .87); else if (this.ft < 13 && s < this.q.scale) this.scale = Math.min(this.q.scale, s * 1.08); if (s !== this.scale) this.dirty = true; }

  // ---- Echte Runde gegen Bots ----
  versus() {
    const b = new SoloBus(this.myState()), n = +store.get('bots', 4), level = store.get('level', 'mittel'); this.code = 'BOTS'; this.link = null; b.state.j = 0; this.bus = b; this.botInit = null; this.G = R.newGame(); this.G.v = 0; this.botOpt = { n: n >= 1 && n <= BOTS.length ? n : 4, level: level in LEVELS ? level : 'mittel' }; this.setBots({}); this.syncPhase();
  }
  setBots(o) { const B = Object.assign(this.botOpt, o), P = this.bus.peers; store.set('bots', B.n); store.set('level', B.level); P.clear(); BOTS.slice(0, B.n).forEach(([n, a], i) => P.set('bot' + i, { n, a, j: 9 + i, bot: 1, ld: 0 })); this.refresh(); }
  // ---- Ueben ohne Mitspieler ----
  async solo(kind) {
    const b = new SoloBus(this.myState()), N = ['Kim', 'Alex', 'Robin', 'Toni', 'Sam'], AV = ['Female_Adult_01', 'Male_Adult_08', 'Female_Adult_05', 'Male_Adult_14', 'Female_Adult_08']; this.code = 'SOLO'; b.state.j = 0; for (let i = 0; i < (kind === 'seek' ? 5 : 1); i++) b.peers.set('bot' + i, { n: N[i] + ' (Bot)', a: AV[i], j: 9 + i, bot: 1, ld: 0 }); this.bus = b; this.G = R.newGame(); this.G.v = 0;
    this.botInit = kind === 'seek' ? () => { for (const [id, s] of b.peers) { const q = this.hideSpot(); if (q) { s.q = q; this.pose(id, q); } } } : null; const g = R.startRound({ ...this.G, opt: { ...this.G.opt, seeker: kind === 'seek' ? 'ich' : 'bot0', hide: kind === 'seek' ? 4 : 10 } }, ['ich', ...b.peers.keys()], MAPS.map(m => m[0]), now()); if (kind === 'hide') { delete g.players.bot0; g.free = true; } b.on('state', () => {}); this.setG({ ...g, wait: true }); this.waitT = now();
  }
  /** Glaubwuerdiger Platz fuer einen Bot-Gegenstand: neben etwas Aehnlichem auf dem Boden */
  hideSpot() {
    const W = this.world, L = W.items.filter(i => !i.static && !i.gone && i.def.morph && Math.max(...i.def.size) < 1.4 && Math.max(...i.def.size) > .3), b = new Body(); for (let k = 0; k < 400; k++) { const it = L[Math.random() * L.length | 0], near = L[Math.random() * L.length | 0], inf = this.propInfo(it.i); if (!inf) continue; const a = Math.random() * 6.28, d = .5 + Math.random() * .9; vec.set(near.pos.x + Math.cos(a) * d, near.pos.y + 1.1, near.pos.z + Math.sin(a) * d); if (W.ray(v2.copy(near.pos).setY(near.pos.y + 1.1), new V3(Math.cos(a), 0, Math.sin(a)), d)) continue; const h = W.ray(vec, new V3(0, -1, 0), 2.6); if (!h || Math.abs(h.normal.y) < .95 || h.owner >= 0) continue; b.pos.copy(h.point); b.pos.y += .02; if (!b.fits(W, inf.size)) continue; return [rd2(h.point.x), rd2(h.point.y), rd2(h.point.z), rd2(near.yaw ?? a), it.i]; } return null;
  }
}
