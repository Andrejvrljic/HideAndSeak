// Grafikstufen. "auto" waehlt nach Geraet und passt die Aufloesung laufend an.
export const LEVELS = {
  niedrig: { shadow: 1024, spots: 0, msaa: 0, ao: false, bloom: false, hq: false, aniso: 2, scale: .75, grain: .02, shadowEvery: 4, norMax: 256 },
  mittel: { shadow: 2048, spots: 1, msaa: 0, ao: true, aoHalf: true, aoSamples: 8, bloom: true, hq: false, aniso: 4, scale: 1, grain: .025, shadowEvery: 3, norMax: 512 },
  hoch: { shadow: 4096, spots: 3, msaa: 4, ao: true, aoHalf: true, aoSamples: 16, bloom: true, hq: true, aniso: 8, scale: 1, grain: .028, shadowEvery: 2 },
  ultra: { shadow: 4096, spots: 4, msaa: 4, ao: true, aoHalf: false, aoSamples: 16, bloom: true, hq: true, aniso: 16, scale: 1.5, grain: .028, shadowEvery: 1 },
};
export const isTouch = () => matchMedia('(pointer: coarse)').matches;
export function autoLevel(gl) {
  const d = gl.getExtension('WEBGL_debug_renderer_info'), n = (d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : '') + '';
  if (/swiftshader|llvmpipe|software/i.test(n)) return 'niedrig';
  if (isTouch()) return /apple/i.test(n) ? 'mittel' : 'niedrig';
  if (/rtx|radeon rx|apple m\d|arc\(?tm/i.test(n)) return 'hoch';
  return 'mittel';
}
