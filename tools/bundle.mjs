// Fertige Webseite mit wenigen Dateien bauen: node tools/bundle.mjs <zielordner> [texturordner]
// Fasst assets/tex zu Paketen bis 30 MB zusammen (fuer Hoster mit Dateilimit). Der Spielcode bleibt unveraendert.
import fs from 'node:fs'; import path from 'node:path';
const out = process.argv[2], ROOT = path.resolve(import.meta.dirname, '..'), TEX = process.argv[3] ?? ROOT + '/assets/tex', MAX = 30e6, KOPF = Buffer.from('VVPACK1 Texturen, Verzeichnis in index.json\n'.padEnd(64)); if (!out) throw new Error('Zielordner fehlt');
for (const f of ['index.html', 'style.css', 'CREDITS.md', 'src', 'vendor', 'assets/maps', 'assets/avatars', 'assets/ui']) fs.cpSync(path.join(ROOT, f), path.join(out, f), { recursive: true });
const use = new Map(), add = (id, m) => { if (typeof id === 'string') use.set(id, (use.get(id) ?? new Set()).add(m)); };
for (const m of fs.readdirSync(ROOT + '/assets/maps')) { const J = JSON.parse(fs.readFileSync(`${ROOT}/assets/maps/${m}/map.json`)); for (const d of Object.values(J.materials)) for (const k of ['map', 'nor', 'arm', 'emis']) add(d[k], m); for (const a of Object.values(J.arch)) if (a.tex) for (const s of ['_diff', '_nor', '_arm']) add(a.tex + s, m); }
for (const a of Object.values(JSON.parse(fs.readFileSync(ROOT + '/assets/avatars/avatars.json')))) for (const d of Object.values(a.materials)) for (const k of ['map', 'nor', 'arm']) add(d[k], 'figuren');
const G = {}; for (const f of fs.readdirSync(ROOT + '/assets/tex').sort()) { const id = f.replace(/\.(jpg|ktx2)$/, ''), u = use.get(id); if (!u || f === 'index.json') continue; (G[[...u].sort().join('-')] ??= []).push(f); }
const dir = path.join(out, 'assets/pack'), I = { packs: [], files: {} }; fs.mkdirSync(dir, { recursive: true });
for (const [g, l] of Object.entries(G)) { let parts, off, n = 0; const neu = () => { parts = [KOPF]; off = KOPF.length; }, flush = () => { if (parts.length < 2) return; const name = `${g}${n++ || ''}.bin`; fs.writeFileSync(path.join(dir, name), Buffer.concat(parts)); I.packs.push(name); neu(); }; neu();
  for (const f of l) { const b = fs.readFileSync(`${TEX}/${f}`); if (off + b.length > MAX) flush(); I.files[f] = [I.packs.length, off, b.length]; parts.push(b); off += b.length; } flush(); }
fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(I)); const h = path.join(out, 'index.html'); fs.writeFileSync(h, fs.readFileSync(h, 'utf8').replace('<link rel="stylesheet"', '<meta name="vv-pack" content="assets/pack/index.json">\n<link rel="stylesheet"'));
console.log(I.packs.map(p => `${p} ${(fs.statSync(path.join(dir, p)).size / 1e6).toFixed(1)} MB`).join('\n'), '\n' + Object.keys(I.files).length, 'Texturen');
