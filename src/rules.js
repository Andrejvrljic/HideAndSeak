// Spielregeln ohne Grafik und Netz - dadurch direkt testbar (test/rules.test.js).
// Zeiten in Sekunden, "now" ist eine beliebige Uhr des Spielleiters.
export const PHASES = ['lobby', 'hide', 'seek', 'end'];
export const DEFAULTS = { map: 'zufall', hide: 45, seek: 600, seeker: 'reihum', props: 6 };
export const MISS_COST = 5;        // Sekunden Zeitstrafe pro Fehlgriff

export function newGame() { return { phase: 'lobby', round: 0, end: 0, seeker: null, players: {}, order: [], found: [], map: null, winner: null, score: {}, last: null, opt: { ...DEFAULTS } }; }

/** Genau EIN Sucher: gewuenscht, zufaellig oder reihum (wer am laengsten nicht dran war). */
export function pickSeeker(g, ids, rnd = Math.random) {
  if (ids.includes(g.opt.seeker)) return g.opt.seeker;
  if (g.opt.seeker === 'zufall') return ids[Math.floor(rnd() * ids.length)];
  const been = g.been ?? {}, min = Math.min(...ids.map(i => been[i] ?? -1)), l = ids.filter(i => (been[i] ?? -1) === min); return l[Math.floor(rnd() * l.length)];
}
export function startRound(g, ids, maps, now, rnd = Math.random) {
  if (ids.length < 2) throw new Error('Es braucht mindestens 2 Spieler.');
  const seeker = pickSeeker(g, ids, rnd), others = maps.filter(m => m !== g.map); const map = maps.includes(g.opt.map) ? g.opt.map : (others.length ? others : maps)[Math.floor(rnd() * (others.length || maps.length))];
  const round = g.round + 1, same = map === g.map && g.seed != null;
  /* Zufallszahl fuer den Aufbau der Map. Das letzte Bit spiegelt sie: bei derselben Map zweimal nacheinander immer andersherum */
  const seed = Math.floor(rnd() * 1e9) * 2 + (same ? 1 - g.seed % 2 : rnd() < .5 ? 1 : 0);
  return { ...g, phase: 'hide', round, map, seed, seeker, players: Object.fromEntries(ids.map(i => [i, i === seeker ? 'seek' : 'hide'])), found: [], winner: null, last: null, end: now + g.opt.hide, been: { ...g.been, [seeker]: round }, spawn: Object.fromEntries(ids.filter(i => i !== seeker).sort(() => rnd() - .5).map((i, k) => [i, k])) };
}
export const hidersLeft = g => Object.keys(g.players).filter(i => g.players[i] === 'hide');
function finish(g, winner, why) { const score = { ...g.score }; for (const w of winner) score[w] = (score[w] ?? 0) + 1; return { ...g, phase: 'end', winner, why, score, end: 0 }; }

/** Jemand wurde gefunden. Wer als LETZTER gefunden wird, gewinnt. Bei nur einem Verstecker gewinnt der Sucher, wenn er ihn findet. */
export function found(g, id, now) {
  if (g.phase !== 'seek' || g.players[id] !== 'hide') return g;
  const total = Object.values(g.players).filter(p => p !== 'seek').length; g = { ...g, players: { ...g.players, [id]: 'out' }, found: [...g.found, { id, t: Math.round(g.opt.seek - (g.end - now)) }], last: id };
  if (hidersLeft(g).length) return g; return total > 1 ? finish(g, [id], 'letzter') : finish(g, [g.seeker], 'gefunden');
}
export function miss(g) { return g.phase === 'seek' ? { ...g, end: g.end - MISS_COST } : g; }
export function tick(g, now) {
  if (g.phase === 'hide' && now >= g.end) return { ...g, phase: 'seek', end: now + g.opt.seek };
  if (g.phase === 'seek' && now >= g.end) return finish(g, hidersLeft(g), 'zeit'); return g;
}
export function left(g, id) {
  if (!(id in g.players)) return g; const role = g.players[id], players = { ...g.players }; delete players[id]; g = { ...g, players };
  if (g.phase !== 'hide' && g.phase !== 'seek') return g; if (role === 'seek') return finish(g, hidersLeft(g), 'sucher-weg');
  if (role === 'hide' && !hidersLeft(g).length) return g.last && g.players[g.last] ? finish(g, [g.last], 'letzter') : finish(g, [g.seeker], 'alle-weg'); return g;
}
export const cleanOpt = o => ({ map: String(o.map ?? DEFAULTS.map), hide: Math.min(180, Math.max(10, +o.hide || DEFAULTS.hide)), seek: Math.min(900, Math.max(60, +o.seek || DEFAULTS.seek)), seeker: String(o.seeker ?? DEFAULTS.seeker), props: 6 });
