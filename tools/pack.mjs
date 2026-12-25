// Macht aus den Rohdaten der Bake-Stufe die Spieldateien: komprimierte Geometrie (Meshopt),
// GPU-Texturen (KTX2/Basis), HDR-Lightmap, Himmel. Aufruf: node pack.mjs <map> [<map> ...]
import { NodeIO } from '@gltf-transform/core'; import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { reorder, quantize, resample, prune, dedup } from '@gltf-transform/functions'; import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp'; import fs from 'fs'; import path from 'path'; import { fork } from 'child_process';
const WORK = process.env.MAPWORK, OUT = process.env.MAPOUT ?? WORK + '/build', DST = process.env.GAMEASSETS;
const texId = p => path.basename(p).replace(/\.(jpg|png)$/, '').replace(/_1k|_2k/, '');

if (process.argv[2] === '--worker') {
  const { encodeToKTX2 } = await import('ktx2-encoder');
  const log = console.log; console.log = () => {};
  process.on('message', async j => {
    if (!j) process.exit(0);
    try {
      let raw;
      if (j.hdr) {                       // Halbfloat-RGB-Rohdaten -> UASTC HDR
        const r = await encodeToKTX2(new Uint8Array(fs.readFileSync(j.src)), { isUASTC: true, isHDR: true, imageType: 'hdr', hdrQualityLevel: 1, needSupercompression: true, generateMipmap: false, isKTX2File: true, isSetKTX2SRGBTransferFunc: false, isPerceptual: false });
        fs.writeFileSync(j.dst, r); process.send({ ok: j.dst, size: r.length }); return;
      }
      if (j.kind === 'nor') {            // Normalen: JPEG 4:4:4 in Quellqualitaet
        const b = fs.readFileSync(j.src), m = await sharp(b).metadata(); const r = m.width <= j.max && m.format === 'jpeg' ? b : await sharp(b).resize(Math.min(j.max, m.width)).jpeg({ quality: 92, chromaSubsampling: '4:4:4', mozjpeg: true }).toBuffer();
        fs.writeFileSync(j.dst, r); process.send({ ok: j.dst, size: r.length }); return;
      }
      const dec = async b => { const m = await sharp(b).metadata(); const s = Math.min(j.max, m.width); const { data, info } = await sharp(b).resize(s, Math.round(m.height * s / m.width / 4) * 4, { kernel: 'lanczos3' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), width: info.width, height: info.height }; };
      raw = new Uint8Array(fs.readFileSync(j.src));
      const o = { isUASTC: false, qualityLevel: j.kind === 'arm' ? 180 : 235, compressionLevel: j.max > 1024 ? 1 : 2 };
      const r = await encodeToKTX2(raw, { ...o, generateMipmap: true, isPerceptual: j.kind === 'map', isSetKTX2SRGBTransferFunc: j.kind === 'map', imageDecoder: dec });
      fs.writeFileSync(j.dst, r); process.send({ ok: j.dst, size: r.length });
    } catch (e) { process.send({ err: j.src + ' ' + (e.stack ?? e) }); }
  });
  process.send({ ready: 1 });
} else {
  await MeshoptEncoder.ready; fs.mkdirSync(DST + '/tex', { recursive: true }); const jobs = new Map();
  for (const id of process.argv.slice(2)) {
    const src = `${OUT}/${id}`, dst = `${DST}/maps/${id}`; fs.mkdirSync(dst, { recursive: true });
    const J = JSON.parse(fs.readFileSync(src + '/map.json')), size = {};
    // Texturgroesse nach Objektgroesse: grosse Objekte scharf, kleine sparsam
    const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
    const doc = await io.read(src + '/geo_raw.glb');
    for (const n of doc.getRoot().listNodes()) { const k = n.getName(); const a = k.startsWith('a:') ? J.assets.find(x => x.id === k.slice(2)) : null; const d = a ? Math.max(...a.size) : k.startsWith('s:') ? 3 : 0; for (const p of n.getMesh().listPrimitives()) { const m = p.getMaterial().getName(); size[m] = Math.max(size[m] ?? 0, d); } }
    const add = (p, kind, max, root) => { if (!p || p === 1) return null; const f = texId(p), key = f + (kind === 'map' ? '' : ''); const j = jobs.get(key); if (j) j.max = Math.max(j.max, max); else jobs.set(key, { src: `${WORK}/${root}/${p}`, dst: `${DST}/tex/${f}.${kind === 'nor' ? 'jpg' : 'ktx2'}`, kind, max }); return f; };
    for (const [n, m] of Object.entries(J.materials)) { const big = (size[n] ?? 0) > .75, tiny = (size[n] ?? 0) < .3; m.map = add(m.map, 'map', tiny ? 512 : 1024, 'ph'); m.nor = add(m.nor, 'nor', big ? 1024 : tiny ? 256 : 512, 'ph'); m.arm = add(m.arm, 'arm', big ? 1024 : 512, 'ph'); if (typeof m.emis === 'string') m.emis = add(m.emis, 'map', 512, 'ph'); for (const k in m) if (m[k] === null) delete m[k]; }
    for (const m of Object.values(J.arch)) if (m.tex) { add(m.tex + '_diff.jpg', 'map', 2048, 'tx'); add(m.tex + '_nor.jpg', 'nor', 1024, 'tx'); add(m.tex + '_arm.jpg', 'arm', 1024, 'tx'); }
    doc.setLogger({ debug() {}, info() {}, warn() {}, error: console.error }); await doc.transform(reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14, quantizationVolume: 'mesh' }));
    doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
    await io.write(dst + '/geo.glb', doc);
    for (const f of fs.readdirSync(src)) if (/^env\d\.hdr$/.test(f)) fs.copyFileSync(`${src}/${f}`, `${dst}/${f}`);
    fs.copyFileSync(src + '/probes.bin', dst + '/probes.bin');
    for (const n of ['light', 'sky']) if (fs.existsSync(`${src}/${n}.hdr`)) jobs.set(id + n, { hdr: 1, src: `${src}/${n}.hdr`, dst: `${dst}/${n}.ktx2` });
    fs.writeFileSync(dst + '/map.json', JSON.stringify(J)); console.log(id, 'geo', (fs.statSync(dst + '/geo.glb').size / 1e6).toFixed(1), 'MB');
  }
  if (process.env.AVATARS) {              // Figuren: Geometrie + Bewegungen verkleinern
    const src = OUT + '/avatars', dst = DST + '/avatars'; fs.mkdirSync(dst, { recursive: true }); const I = JSON.parse(fs.readFileSync(src + '/avatars_all.json'));
    for (const [av, d] of Object.entries(I)) {
      const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }), doc = await io.read(`${src}/${av}.glb`); doc.setLogger({ debug() {}, info() {}, warn() {}, error: console.error });
      for (const a of doc.getRoot().listAnimations()) for (const c of a.listChannels()) { const n = c.getTargetNode(), p = c.getTargetPath(); if (p === 'scale' || (p === 'translation' && n.getName() !== 'Bip01')) { c.getSampler().dispose(); c.dispose(); } }
      for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) p.setAttribute('COLOR_0', null); for (const m of doc.getRoot().listMaterials()) m.setBaseColorFactor([1, 1, 1, 1]);
      await doc.transform(resample({ tolerance: 2e-4 }), prune({ keepAttributes: true, keepLeaves: true }), dedup({ propertyTypes: ['Accessor'] }), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 13 })); doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER }); await io.write(`${dst}/${av}.glb`, doc); console.log(av, fs.statSync(`${dst}/${av}.glb`).size >> 10, 'KB');
      for (const m of Object.values(d.materials)) for (const k of ['map', 'nor', 'arm']) if (m[k]) { const f = texId(m[k]); jobs.set(f, { src: `${WORK}/ph/${m[k]}`, dst: `${DST}/tex/${f}.${k === 'nor' ? 'jpg' : 'ktx2'}`, kind: k, max: k === 'arm' ? 512 : 1024 }); m[k] = f; }
    }
    fs.writeFileSync(dst + '/avatars.json', JSON.stringify(I));
  }
  // parallele Texturkodierung, bereits vorhandene Groessen ueberspringen
  const idx = `${DST}/tex/index.json`, have = fs.existsSync(idx) ? JSON.parse(fs.readFileSync(idx)) : {};
  const fresh = j => fs.existsSync(j.dst) && fs.statSync(j.dst).mtimeMs > fs.statSync(j.src).mtimeMs; const todo = [...jobs.values()].filter(j => j.hdr ? !fresh(j) : !((have[path.basename(j.dst)] ?? 0) >= j.max && fs.existsSync(j.dst))).sort((a, b) => (b.max ?? 1e4) - (a.max ?? 1e4)); console.log('Texturen', jobs.size, 'neu', todo.length);
  let i = 0, bytes = 0; const t0 = Date.now(), errs = [];
  await Promise.all(Array.from({ length: +(process.env.JOBS ?? 4) }, () => new Promise(res => {
    const w = fork(process.argv[1], ['--worker'], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] }); let cur;
    w.on('message', m => { if (m.err) errs.push(m.err); if (m.size) { bytes += m.size; if (!cur.hdr) { have[path.basename(cur.dst)] = cur.max; fs.writeFileSync(idx, JSON.stringify(have)); } } if (Date.now() - t0 > (+(process.env.LIMIT ?? 540)) * 1e3) i = todo.length; cur = todo[i++]; w.send(cur ?? null); }); w.on('exit', res);
  })));
  fs.writeFileSync(idx, JSON.stringify(have)); console.log('fertig', (bytes / 1e6).toFixed(1), 'MB', ((Date.now() - t0) / 1e3 | 0) + 's', errs.length ? 'FEHLER ' + errs.join('\n') : '');
}
