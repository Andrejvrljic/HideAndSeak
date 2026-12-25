// Menues und Anzeigen. Namen von Mitspielern immer nur als Text einsetzen (nie als HTML).
import { AVATARS } from './actors.js';
export const $ = s => document.querySelector(s);
export const MAPS = [['villa', 'Altbau-Villa'], ['halle', 'Alte Lagerhalle'], ['gasse', 'Hinterhof bei Dämmerung'], ['fort', 'Piratenfort am Meer']];
export const mapTitle = id => MAPS.find(m => m[0] === id)?.[1] ?? 'Zufall';
export const mapPic = id => `assets/ui/${id}.jpg`;
const el = (t, p = {}, ...c) => { const e = document.createElement(t); for (const [k, v] of Object.entries(p)) k in e ? e[k] = v : e.setAttribute(k, v); e.append(...c); return e; };
const mem = {}; export const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('vv-' + k)) ?? d; } catch { return mem[k] ?? d; } }, set(k, v) { mem[k] = v; try { localStorage.setItem('vv-' + k, JSON.stringify(v)); } catch {} } };
export const fmt = s => { s = Math.max(0, Math.ceil(s)); return `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`; };

/** Auswahl mit Pfeiltasten-Bedienung */
function radios(box, items, cur, pick) {
  box.replaceChildren(...items.map(([id, node]) => { const b = node; b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.id = id; b.onclick = () => { mark(box, id); pick(id); }; return b; })); mark(box, cur);
  box.onkeydown = e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const l = [...box.children].filter(b => !b.disabled), i = l.findIndex(b => b.getAttribute('aria-checked') === 'true'), n = l[(i + d + l.length) % l.length]; n?.click(); n?.focus(); };
}
export function mark(box, id) { for (const b of box.children) { const on = b.dataset.id === id; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; } }

export class UI {
  constructor() {
    this.name = store.get('name', ''); this.avatar = store.get('avatar', AVATARS[Math.random() * AVATARS.length | 0][0]); $('#name').value = this.name; $('#name').oninput = e => { this.name = e.target.value.trim(); store.set('name', this.name); };
    radios($('#avatars'), AVATARS.map(([id, n]) => [id, el('button', { title: n }, el('img', { src: `assets/ui/${id}.jpg`, alt: '' }), el('span', { textContent: n }))]), this.avatar, id => { this.avatar = id; store.set('avatar', id); });
    for (const d of document.querySelectorAll('dialog')) { d.querySelector('[data-close]').onclick = () => d.close(); d.onclick = e => { if (e.target === d) d.close(); }; }
    $('#how').onclick = $('#pHow').onclick = () => $('#dHow').showModal(); $('#set').onclick = $('#pSet').onclick = () => $('#dSet').showModal(); this.bg('villa');
  }
  playerName() { return this.name || AVATARS.find(a => a[0] === this.avatar)[1]; }
  bg(id) { $('#menu').style.backgroundImage = `url(${mapPic(id)})`; }
  show(w) { $('#menu').hidden = !(w === 'start' || w === 'lobby'); $('#start').hidden = w !== 'start'; $('#lobby').hidden = w !== 'lobby'; $('#hud').hidden = w !== 'game'; $('#menu').scrollTop = 0; if (w !== 'game') { $('#end').hidden = $('#pause').hidden = $('#blind').hidden = $('#load').hidden = true; } }
  msg(t) { $('#msg').textContent = t ?? ''; }
  loading(id, k = 0, t = '') { const L = $('#load'); L.hidden = !id; if (!id) return; if (this.lid !== id) { this.lid = id; L.querySelector('.pic').style.backgroundImage = `url(${mapPic(id)})`; $('#loadTitle').textContent = mapTitle(id); } L.querySelector('.bar i').style.transform = `scaleX(${k})`; $('#loadText').textContent = t; }

  lobby(s, act) {   // s: {code, players:[{id,n,a,me,host}], host, opt, score}
    $('#lcode').textContent = s.code; $('#pcount').textContent = s.players.length; $('#share').hidden = !s.link; $('#lclab').hidden = !!s.bots; if (s.bots) $('#lcode').textContent = 'Gegen Bots'; $('#lobby').classList.toggle('vs', !!s.bots); for (const [q, k] of [['#oBots', 'n'], ['#oLevel', 'level']]) { const e = $(q); e.closest('label').hidden = !s.bots; if (s.bots) { e.value = s.bots[k]; e.onchange = () => s.setBots({ [k]: k === 'n' ? +e.value : e.value }); } }
    $('#players').replaceChildren(...s.players.map(p => el('li', {}, el('img', { src: `assets/ui/${AVATARS.some(a => a[0] === p.a) ? p.a : AVATARS[0][0]}.jpg`, alt: '' }), el('b', { textContent: p.n }), el('small', { textContent: [p.me && 'du', p.host && !s.bots && 'Leitung', p.bot && 'Bot', s.score[p.id] && `${s.score[p.id]} Sieg${s.score[p.id] > 1 ? 'e' : ''}`].filter(Boolean).join(', ') }))));
    $('#wait').textContent = s.players.length < 2 ? 'Gib den Code weiter. Ab 2 Spielern geht es los.' : s.host ? '' : 'Die Leitung startet die Runde.';
    const M = $('#maps'); if (!M.children.length) radios(M, [['zufall', 'Zufall'], ...MAPS].map(([id, t]) => { const p = el('span', { className: 'p' }); p.style.backgroundImage = id === 'zufall' ? MAPS.map((m, i) => `url(${mapPic(m[0])})`).join(',') : `url(${mapPic(id)})`; if (id === 'zufall') { p.style.backgroundSize = '50% 50%'; p.style.backgroundRepeat = 'no-repeat'; p.style.backgroundPosition = '0 0, 100% 0, 0 100%, 100% 100%'; } return [id, el('button', {}, p, el('span', { textContent: t }))]; }), s.opt.map, id => act({ map: id })); mark(M, s.opt.map); for (const b of M.children) b.disabled = !s.host; this.bg(s.opt.map === 'zufall' ? 'villa' : s.opt.map);
    const S = $('#oSeeker'); S.replaceChildren(...[['reihum', 'Reihum'], ['zufall', 'Zufällig'], ...s.players.map(p => [p.id, p.n])].map(([v, t]) => el('option', { value: v, textContent: t }))); S.value = s.opt.seeker; if (S.selectedIndex < 0) S.value = 'reihum'; $('#oHide').value = s.opt.hide; $('#oSeek').value = s.opt.seek; S.onchange = () => act({ seeker: S.value }); $('#oHide').onchange = e => act({ hide: +e.target.value }); $('#oSeek').onchange = e => act({ seek: +e.target.value }); for (const x of [S, $('#oHide'), $('#oSeek')]) x.disabled = !s.host;
    $('#begin').hidden = !s.host; $('#begin').disabled = s.players.length < 2;
  }
  hud(role, keys) { document.body.classList.remove('hider', 'seeker', 'spect'); document.body.classList.add(role); $('#keys').replaceChildren(...keys.map(([k, t]) => el('span', {}, t, el('kbd', { textContent: k })))); }
  top(role, t, left, low) { const s = (q, v) => { const e = $(q); if (e.textContent !== v) e.textContent = v; }; s('#role', role); s('#clock', t); s('#left', left); $('#clock').classList.toggle('low', !!low); }
  hint(t) { const h = $('#hint'); if (h.textContent !== t) h.textContent = t; $('#cross').classList.toggle('on', !!t); }
  feed(t) { const l = el('li', { textContent: t }); $('#feed').append(l); while ($('#feed').children.length > 5) $('#feed').firstChild.remove(); setTimeout(() => l.remove(), 6000); }
  /** Gruener Schein am Rand: x nach rechts, y nach unten (= hinter dir), k Staerke */
  pipes(l) {
    const B = $('#pipes'); if (!l.length && !B.children.length) return; while (B.children.length < l.length) B.append(el('i')); while (B.children.length > l.length) B.lastChild.remove(); const w = innerWidth, h = innerHeight, cy = h * (parseFloat(document.documentElement.style.getPropertyValue('--cy')) || 50) / 100;
    l.forEach((p, i) => { const q = Math.min(p.x ? (p.x > 0 ? w / 2 : -w / 2) / p.x : 1e9, p.y ? (p.y > 0 ? h - cy : -cy) / p.y : 1e9), e = B.children[i]; e.style.transform = `translate(${w / 2 + p.x * q}px,${cy + p.y * q}px) translate(-50%,-50%) rotate(${Math.atan2(p.y, p.x)}rad)`; e.style.opacity = p.k; });
  }
  near(on) { $('#cross').classList.toggle('near', on); }
  hit() { const c = $('#cross').classList; c.add('hit'); setTimeout(() => c.remove('hit'), 160); }
  /** Handyknoepfe zeigen nur, was gerade geht */
  touch(prop, main, aim, any) { const k = [prop, main, aim, any].join(); if (k === this.tk) return; this.tk = k; $('#bMain').textContent = main; $('#bMain').classList.toggle('off', !any && !prop); $('#bSave').classList.toggle('hot', aim); $('#bSave').classList.toggle('off', !aim); $('#bRot').hidden = !prop; }
  slots(list, sel, pick) { document.body.classList.toggle('hasSlots', list.some(Boolean)); $('#slots').replaceChildren(...list.map((s, i) => { const b = el('button', { title: s ? s.name : 'Leer', className: s ? '' : 'leer' }, el('kbd', { textContent: i + 1 })); if (s) b.append(s.cv, el('small', { textContent: s.name })); b.classList.toggle('sel', i === sel); b.setAttribute('aria-label', s ? s.name : `Platz ${i + 1} leer`); b.onpointerdown = e => { e.preventDefault(); pick(i); }; return b; })); }
  labels(l) { const B = $('#labels'); while (B.children.length < l.length) B.append(el('span')); [...B.children].forEach((s, i) => { const x = l[i]; s.hidden = !x; if (!x) return; if (s.textContent !== x.t) s.textContent = x.t; s.style.transform = `translate(${x.x | 0}px,${x.y | 0}px) translate(-50%,-100%)`; }); }
  blind(on, n) { $('#blind').hidden = !on; if (on) { const t = String(Math.max(0, Math.ceil(n))); if ($('#blindNum').textContent !== t) $('#blindNum').textContent = t; } }
  end(e) { $('#end').hidden = !e; if (!e) return; $('#endWhy').textContent = e.why; $('#endTitle').textContent = e.title; $('#endList').replaceChildren(...e.list.map(x => el('li', { className: x.w ? 'w' : '' }, el('span', { textContent: x.n }), el('span', { textContent: x.t })))); $('#again').hidden = $('#toLobby').hidden = !e.host; $('#endWait').textContent = e.host ? '' : 'Die Leitung startet die nächste Runde.'; }
}
