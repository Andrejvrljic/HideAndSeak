"""Lightmap + Himmel aus dem Bake in kompakte .hdr-Zwischendateien schreiben (fuer pack.mjs)."""
import sys, os, json, numpy as np, cv2
OUT = os.environ['MAPOUT']
for id in sys.argv[1:]:
    d = f'{OUT}/{id}'; L = np.load(d + '/lightmap.npy').clip(0, 200); cv2.imwrite(d + '/light.hdr', L[..., ::-1].astype('f4'))
    if os.path.exists(d + '/sky.json'):
        S = np.load(json.load(open(d + '/sky.json'))['full']).astype('f4'); w = min(4096, S.shape[1]); S = cv2.resize(S, (w, w // 2), interpolation=cv2.INTER_AREA) if w != S.shape[1] else S
        cv2.imwrite(d + '/sky.hdr', S[::-1, :, ::-1])
    import glob
    for f in glob.glob(d + '/env[0-9].hdr'):
        a = cv2.imread(f, -1)
        if a.shape[1] > 512: cv2.imwrite(f, cv2.resize(a, (512, 256), interpolation=cv2.INTER_AREA))
    print(id, L.shape, L.max(), L.mean())
