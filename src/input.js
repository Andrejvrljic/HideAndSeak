// Tastatur + Maus und Touch-Steuerung in einer gemeinsamen Form.
import { isTouch } from './quality.js';
export class Input {
  constructor(el, ui) {
    this.el = el; this.k = new Set(); this.move = { x: 0, y: 0 }; this.dx = this.dy = 0; this.acts = []; this.sens = 1; this.touch = isTouch(); this.locked = false; this.on = false;
    addEventListener('keydown', e => { if (!this.on || e.target.closest?.('input,select,textarea')) return; const c = e.code; if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(c)) e.preventDefault(); if (e.repeat) return; this.k.add(c); const a = { KeyE: 'save', KeyF: 'morph', KeyQ: 'human', KeyR: 'lock', KeyG: 'whistle', KeyH: 'help', KeyL: 'light', Space: 'jump' }[c]; if (a) this.acts.push(a); if (/^Digit[1-6]$/.test(c)) this.acts.push('slot' + (c[5] - 1)); });
    addEventListener('keyup', e => this.k.delete(e.code)); addEventListener('blur', () => this.k.clear());
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; if (!this.locked) this.k.clear(); this.onlock?.(this.locked); });
    document.addEventListener('mousemove', e => { if (this.locked && Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) { this.dx += e.movementX; this.dy += e.movementY; } });
    el.addEventListener('mousedown', e => { if (this.touch || !this.on) return; if (!this.locked) { this.lock(); return; } this.acts.push(e.button === 2 ? 'alt' : 'fire'); }); el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('wheel', e => { if (this.locked) { e.preventDefault(); this.acts.push(e.deltaY > 0 ? 'next' : 'prev'); } }, { passive: false });
    this.bindTouch(ui);
  }
  lock() { if (this.touch) return; try { const p = this.el.requestPointerLock({ unadjustedMovement: true }); p?.catch?.(() => this.el.requestPointerLock()?.catch?.(() => this.drag())); } catch { this.drag(); } }
  /** Falls die Maus nicht gefangen werden darf (eingebettete Seiten): Umsehen mit gedrueckter Maus */
  drag() { if (this.dragging) return; this.dragging = true; let d = null; this.locked = true; this.onlock?.(true); this.el.addEventListener('pointerdown', e => d = [e.clientX, e.clientY]); addEventListener('pointerup', () => d = null); addEventListener('pointermove', e => { if (d) { this.dx += (e.clientX - d[0]) * 1.6; this.dy += (e.clientY - d[1]) * 1.6; d = [e.clientX, e.clientY]; } }); }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  bindTouch(ui) {
    const st = ui.querySelector('#stick'), zo = ui.querySelector('#zone'), kn = st.firstElementChild; let sid = null, lid = null, o, l, tap = null;
    /* Der Joystick springt unter den Daumen: man muss ihn nicht genau treffen */
    zo.addEventListener('pointerdown', e => { if (sid != null) return; sid = e.pointerId; try { zo.setPointerCapture(sid); } catch {} st.style.translate = ''; const r = st.getBoundingClientRect(), R = r.width / 2, x = Math.max(R + 4, e.clientX), y = Math.min(innerHeight - R - 4, e.clientY); o = [x, y]; st.style.translate = `${x - r.x - R}px ${y - r.y - R}px`; st.classList.add('on'); mv(e); }); const mv = e => { if (e.pointerId !== sid) return; let x = (e.clientX - o[0]) / 48, y = (e.clientY - o[1]) / 48; const n = Math.hypot(x, y); if (n > 1) { x /= n; y /= n; } this.move = n < .12 ? { x: 0, y: 0 } : { x, y }; kn.style.transform = `translate(${x * 40}px,${y * 40}px)`; }; const up = e => { if (e.pointerId === sid) { sid = null; this.move = { x: 0, y: 0 }; kn.style.transform = st.style.translate = ''; st.classList.remove('on'); } }; zo.addEventListener('pointermove', mv); zo.addEventListener('pointerup', up); zo.addEventListener('pointercancel', up);
    this.el.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch' || !this.on) return; this.touch = true; this.ontouch?.(); lid = e.pointerId; l = [e.clientX, e.clientY]; tap = { x: l[0], y: l[1], t: e.timeStamp, far: 0 }; }); const lm = e => { if (e.pointerId !== lid) return; const x = e.clientX - l[0], y = e.clientY - l[1]; if (tap) { tap.far = Math.max(tap.far, Math.hypot(e.clientX - tap.x, e.clientY - tap.y)); } this.dx += x * 2.6; this.dy += y * 2.6; l = [e.clientX, e.clientY]; }, lu = e => { if (e.pointerId !== lid) return; lid = null; if (tap && e.type === 'pointerup' && tap.far < 9 && e.timeStamp - tap.t < 500) this.ontap?.(tap.x, tap.y); tap = null; }; this.el.addEventListener('pointermove', lm); this.el.addEventListener('pointerup', lu); this.el.addEventListener('pointercancel', lu);
    for (const b of ui.querySelectorAll('[data-act]')) b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); this.acts.push(b.dataset.act); if (b.dataset.act === 'rot') this.k.add('KeyR'); if (lid == null) { lid = e.pointerId; l = [e.clientX, e.clientY]; tap = null; } });   // vom Knopf aus weiterwischen = umsehen
    for (const b of ui.querySelectorAll('[data-act]')) { b.addEventListener('pointermove', lm); for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, e => { if (b.dataset.act === 'rot') this.k.delete('KeyR'); lu(e); }); }
    for (const n of ['gesturestart', 'dblclick']) document.addEventListener(n, e => { if (this.on) e.preventDefault(); }, { passive: false });
  }
  /** Bewegungswunsch: x rechts, y vorwaerts */
  axes() { const k = this.k, h = (...c) => c.some(x => k.has(x)) ? 1 : 0; let x = h('KeyD', 'ArrowRight') - h('KeyA', 'ArrowLeft') + this.move.x, y = h('KeyW', 'ArrowUp') - h('KeyS', 'ArrowDown') - this.move.y; const n = Math.hypot(x, y); if (n > 1) { x /= n; y /= n; } return { x, y, slow: h('ShiftLeft', 'ShiftRight') }; }
  look() { const r = [this.dx * .0021 * this.sens, this.dy * .0021 * this.sens]; this.dx = this.dy = 0; return r; }
  take() { const a = this.acts; this.acts = []; return a; }
}
