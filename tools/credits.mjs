// Erzeugt CREDITS.md aus den fertigen Maps: node tools/credits.mjs
import fs from 'node:fs'; const D = 'assets/maps/', M = new Set(), T = new Set(); const HD = { villa: 'belfast_farmhouse', halle: 'qwantani_late_afternoon_puresky', gasse: 'industrial_sunset_puresky', fort: 'qwantani_late_afternoon_puresky' }; const src = fs.readFileSync('tools/villa.py', 'utf8') + fs.readFileSync('tools/halle.py', 'utf8') + fs.readFileSync('tools/gasse.py', 'utf8') + fs.readFileSync('tools/fort.py', 'utf8');
const alias = [...src.matchAll(/'(modular_\w+|[a-z]\w+_\d\d|[a-z_]+)'/g)].map(m => m[1]); const names = new Set(fs.readFileSync('tools/models.txt', 'utf8').split(/\s+/).filter(Boolean));
for (const m of fs.readdirSync(D)) { const J = JSON.parse(fs.readFileSync(D + m + '/map.json')); for (const a of J.assets) if (names.has(a.id)) M.add(a.id); for (const a of Object.values(J.arch)) if (a.tex) T.add(a.tex); } for (const a of alias) if (names.has(a) && /modular|cable|fluorescent|overhead|roller/.test(a)) M.add(a);
const L = (s, p) => [...s].sort().map(x => `[${x}](https://polyhaven.com/a/${x})`).join(', ');
fs.writeFileSync('CREDITS.md', `# Bildquellen und Lizenzen

## Poly Haven (CC0)

Alle Gegenstände, Gebäude-Bausätze, Oberflächen und Himmel stammen von [Poly Haven](https://polyhaven.com) und sind gemeinfrei (CC0 1.0). Vielen Dank an die Künstlerinnen und Künstler.

**Modelle (${M.size}):** ${L(M)}

**Materialien (${T.size}):** ${L(T)}

**Himmel:** ${L(new Set(Object.values(HD)))}

Die Modelle wurden für das Spiel verkleinert und neu komprimiert.

## Microsoft Rocketbox (MIT)

Figuren und Bewegungen: [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox), Copyright (c) Microsoft Corporation. Lizenztext: [vendor/licenses/microsoft-rocketbox.md](vendor/licenses/microsoft-rocketbox.md)

## Software

[three.js](https://threejs.org) (MIT), [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) (MIT), [N8AO](https://github.com/N8python/n8ao) (CC0), [PeerJS](https://peerjs.com) (MIT), [meshoptimizer](https://github.com/zeux/meshoptimizer) (MIT), [Basis Universal](https://github.com/BinomialLLC/basis_universal) (Apache 2.0). Lizenztexte liegen in \`vendor/licenses/\`.

Maps, Lichtberechnung, Klänge und Spielcode wurden für dieses Projekt neu erstellt.
`); console.log(M.size, 'Modelle', T.size, 'Materialien');
