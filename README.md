# Verwandel-Versteck

**Spielen:** https://verwandel-versteck.dinnerboneagg.workers.dev

Verstecken spielen in fotorealistischen Umgebungen, direkt im Browser. Du schaust einen Gegenstand an, speicherst ihn, gehst an einen guten Platz und verwandelst dich. Ein Sucher muss alle finden. **Wer als Letzter gefunden wird, gewinnt.**

## Spielen

Voraussetzung ist [Node.js](https://nodejs.org) ab Version 20.

```bash
npm install
```

```bash
npm start
```

Danach `http://localhost:8080` öffnen. Mitspieler im gleichen WLAN nehmen die Adresse, die beim Start angezeigt wird. Eine Person klickt auf „Raum erstellen“ und gibt den vierstelligen Code weiter, die anderen treten bei. „Suchen üben“ und „Verstecken üben“ gehen auch allein.

Der Ordner läuft ebenso auf reinem Webspace (zum Beispiel GitHub Pages). Dann verbinden sich die Browser direkt miteinander (WebRTC), vermittelt über den öffentlichen PeerJS-Dienst.

## Regeln

- 2 bis 12 Spieler, immer genau ein Sucher (reihum, zufällig oder fest gewählt).
- Allein geht auch: „Gegen Bots spielen“ startet eine echte Runde mit 1 bis 5 Bots (`src/bots.js`). Sie verstecken sich, verwandeln sich, pfeifen und können auch der Sucher sein. Stärke: leicht, mittel, schwer.
- Erst verstecken (45 s), dann suchen (10 min). Beides ist in der Lobby einstellbar.
- Klickt der Sucher auf einen normalen Gegenstand, verliert er 5 Sekunden.
- Alle 45 Sekunden pfeifen die Verstecker automatisch.
- Wer als Letzter gefunden wird, gewinnt. Läuft die Zeit ab, gewinnen alle, die noch versteckt sind. Bei nur einem Verstecker gewinnt der Sucher, wenn er ihn findet.

## Steuerung

| Taste | Wirkung |
| --- | --- |
| W A S D, Maus, Leertaste, Shift | Laufen, umsehen, springen, schleichen (auch als Gegenstand) |
| E oder Klick | Verstecker: angesehenen Gegenstand speichern |
| 1–6 oder Mausrad | gespeicherten Gegenstand wählen |
| F / Q | verwandeln / wieder Mensch werden |
| R halten | als Gegenstand drehen |
| Klick / L | Sucher: fangen / Taschenlampe |
| G | pfeifen |

Man sieht sich immer selbst von oben. Auf Handy und Tablet erscheinen Joystick und Knöpfe, Umsehen geht durch Wischen.

## Maps

Altbau-Villa, Alte Lagerhalle, Hinterhof bei Dämmerung, Piratenfort am Meer.

## Technik

- three.js mit WebGL 2, ohne Build-Schritt. Alle Bibliotheken liegen in `vendor/`.
- Gescannte Modelle und Materialien. Das indirekte Licht ist mit Blender Cycles (Pathtracing) vorberechnet: als Lightmap für Wände, pro Eckpunkt für feste Möbel und als Lichtsonden-Gitter für bewegliche Gegenstände. Verwandelte Spieler benutzen dieselben Lichtsonden wie echte Gegenstände, deshalb verrät sie die Beleuchtung nicht.
- `src/rules.js` enthält die Spielregeln, `src/net.js` die Verbindungen, `src/world.js` und `src/materials.js` die Grafik.
- `tools/bundle.mjs` baut eine Fassung mit wenigen großen Dateien (für Hoster mit Dateilimit).
- `tools/` baut die Maps: `villa.py`, `halle.py`, `gasse.py`, `fort.py` (Blender-Python-Modul `bpy`), danach `light.py` und `pack.mjs`.

`M.keep` in jeder Map-Datei legt fest, wie viele bewegliche Gegenstände liegen bleiben.

Tests:

```bash
npm test
```

## Quellen

Siehe [CREDITS.md](CREDITS.md).

## Veröffentlichen (GitHub + Cloudflare)

Jeder Push startet `.github/workflows/cloudflare.yml`: Tests, dann Upload zu Cloudflare Workers. Dafür braucht das Repo unter *Settings → Secrets and variables → Actions* zwei Secrets: `CLOUDFLARE_API_TOKEN` (Vorlage „Edit Cloudflare Workers“) und `CLOUDFLARE_ACCOUNT_ID`. Die Räume laufen als Durable Object (`cloudflare/worker.js`).
