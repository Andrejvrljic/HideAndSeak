// Texturen einzeln laden oder - falls vorhanden - aus wenigen grossen Paketen (tools/bundle.mjs).
const meta = document.querySelector('meta[name="vv-pack"]')?.content, open = new Map();
const index = meta ? fetch(meta).then(r => r.json()) : null, ok = r => { if (!r.ok) throw new Error(`${r.status} ${r.url}`); return r.arrayBuffer(); };
/** Inhalt von assets/tex/<name> als ArrayBuffer */
export async function tex(name) {
  const I = await index, e = I?.files[name]; if (!e) return ok(await fetch('assets/tex/' + name));
  const [p, off, len] = e; if (!open.has(p)) open.set(p, fetch(new URL(I.packs[p], new URL(meta, document.baseURI))).then(ok)); return (await open.get(p)).slice(off, off + len);
}
/** Pakete nach dem Laden einer Map aus dem Speicher nehmen */
export const release = () => open.clear();
