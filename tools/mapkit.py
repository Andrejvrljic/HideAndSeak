"""Map-Baukasten: Szene aus gescannten Modellen zusammensetzen, Licht mit Cycles
backen (Lightmap / Vertex-Licht / Lichtsonden / Reflexionspanoramen), exportieren.
Koordinaten hier: Blender (z oben). Export: glTF (y oben): (x, y, z) -> (x, z, -y)."""
import bpy, os, sys, json, math, hashlib, struct, time
import numpy as np
from mathutils import Vector, Matrix, Quaternion

WORK = os.environ.get('MAPWORK', os.getcwd())
CACHE = os.path.join(WORK, 'cache'); os.makedirs(CACHE, exist_ok=True)
OUT = os.environ.get('MAPOUT', os.path.join(WORK, 'build'))

def log(*a): print('##', *a, flush=True)

# ---------------------------------------------------------------- Modelle
def gltf_path(model): return f'{WORK}/ph/{model}/{model}_1k.gltf'

def gltf_materials(model):
    """Materialdaten (Texturen, Alpha, Glas, Leuchten) direkt aus der glTF-Datei."""
    d = json.load(open(gltf_path(model))); out = {}
    def tex(t):
        if not t: return None
        return f"{model}/" + d['images'][d['textures'][t['index']]['source']]['uri']
    for m in d.get('materials', []):
        p = m.get('pbrMetallicRoughness', {}); ex = m.get('extensions', {})
        r = dict(map=tex(p.get('baseColorTexture')), arm=tex(p.get('metallicRoughnessTexture')), nor=tex(m.get('normalTexture')))
        r['color'] = p.get('baseColorFactor', [1, 1, 1, 1])
        r['rough'] = p.get('roughnessFactor', 1.0); r['metal'] = p.get('metallicFactor', 1.0)
        if not r['arm']: r['metal'] = p.get('metallicFactor', 0.0) if 'metallicFactor' in p else 0.0
        if m.get('doubleSided'): r['ds'] = 1
        n = m['name'].lower(); am = m.get('alphaMode', 'OPAQUE')
        glass = ('glass' in n and 'KHR_materials_transmission' in ex) or ('glass' in n and am == 'BLEND') or 'wine_' in n and 'KHR_materials_transmission' in ex
        if glass and 'fluorescent' not in n: r['glass'] = 1
        elif am in ('MASK', 'BLEND'): r['mask'] = 1
        if 'flame' in n: r['flame'] = 1; r.pop('mask', None)
        if m.get('emissiveTexture') or any(m.get('emissiveFactor', [0])):
            r['emis'] = tex(m.get('emissiveTexture')) or 1
        out[m['name']] = {k: v for k, v in r.items() if v is not None}
    return out

def eval_mesh(o, dep):
    """Mesh -> {material: (pos, nrm, uv, idx)} mit eindeutigen Eckpunkten."""
    e = o.evaluated_get(dep); me = e.to_mesh(); me.calc_loop_triangles(); M = np.array(o.matrix_world)
    nl = len(me.loops); co = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    lv = np.empty(nl, 'i4'); me.loops.foreach_get('vertex_index', lv)
    no = np.empty(nl * 3, 'f4'); me.corner_normals.foreach_get('vector', no); no = no.reshape(-1, 3)
    uv = np.zeros(nl * 2, 'f4')
    if me.uv_layers: me.uv_layers[0].uv.foreach_get('vector', uv)
    uv = uv.reshape(-1, 2)
    nt = len(me.loop_triangles); tl = np.empty(nt * 3, 'i4'); me.loop_triangles.foreach_get('loops', tl); tl = tl.reshape(-1, 3)
    tm = np.empty(nt, 'i4'); me.loop_triangles.foreach_get('material_index', tm)
    co = co @ M[:3, :3].T + M[:3, 3]; N = np.linalg.inv(M[:3, :3]); no = no @ N; no /= np.linalg.norm(no, axis=1, keepdims=True) + 1e-12
    if np.linalg.det(M[:3, :3]) < 0: tl = tl[:, ::-1]
    res = {}
    for mi in np.unique(tm):
        if not o.material_slots or not o.material_slots[mi].material: log('ohne Material:', o.name); continue
        mat = o.material_slots[mi].material.name.split('.0')[0] if o.material_slots else 'none'
        L = tl[tm == mi].ravel()
        key = np.concatenate([np.round(co[lv[L]] * 2e4), np.round(no[L] * 60), np.round(uv[L] * 8192)], 1).astype('i8')
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        P, NN, U = co[lv[L]][first], no[L][first], uv[L][first]
        res[mat] = (P.astype('f4'), NN.astype('f4'), U.astype('f4'), inv.ravel().astype('u4'))
    e.to_mesh_clear(); return res

def merge(parts):
    out = {}
    for d in parts:
        for m, (p, n, u, i) in d.items(): out.setdefault(m, []).append((p, n, u, i))
    r = {}
    for m, l in out.items():
        off = 0; I = []
        for p, n, u, i in l: I.append(i + off); off += len(p)
        r[m] = (np.concatenate([x[0] for x in l]), np.concatenate([x[1] for x in l]), np.concatenate([x[2] for x in l]), np.concatenate(I))
    return r

_last = [None]
def load_asset(model, parts=None, tris=6000, origin='bottom', coll='mesh', scale=1.0, ctris=260):
    """Importiert (gecacht) ein Modell, dezimiert es und erzeugt eine Kollisionsform."""
    key = hashlib.md5(json.dumps([model, parts, tris, origin, coll, scale, ctris, 5]).encode()).hexdigest()[:16]
    f = f'{CACHE}/{key}.npz'
    if os.path.exists(f):
        z = np.load(f, allow_pickle=True); return z['a'].item()
    if _last[0] != model:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=gltf_path(model)); _last[0] = model
    bpy.context.view_layer.update()
    obs = [o for o in bpy.data.objects if o.type == 'MESH' and (parts is None or any(o.name.replace(model + '_', '') == p or o.name == p for p in parts))]
    if not obs: raise Exception(f'{model}: keine Teile {parts}; vorhanden: ' + ' '.join(o.name for o in bpy.data.objects if o.type == 'MESH')[:3000])
    if parts and len(obs) == 1 and origin == 'keep':   # Baukastenteil: eigener Nullpunkt
        obs[0].matrix_world = Matrix.LocRotScale(None, *obs[0].matrix_world.decompose()[1:])
    import bmesh
    for o in obs:
        if o.data.get('welded'): continue
        if o.data.users > 1: o.data = o.data.copy()
        bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(o.data); bm.free(); o.data['welded'] = 1
    total = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in obs)
    def get(ratio):
        for o in obs:
            o.modifiers.clear()
            if ratio < 1: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = ratio; m.use_collapse_triangulate = True
        bpy.context.view_layer.update(); dep = bpy.context.evaluated_depsgraph_get()
        r = merge([eval_mesh(o, dep) for o in obs])
        for o in obs: o.modifiers.clear()
        return r
    vis = get(min(1, tris / total)); P = np.concatenate([v[0] for v in vis.values()])
    mn, mx = P.min(0), P.max(0)
    off = np.array([(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, mn[2]]) if origin == 'bottom' else np.zeros(3)
    vis = {m: (((v[0] - off) * scale).astype('f4'), *v[1:]) for m, v in vis.items()}
    mn, mx = (mn - off) * scale, (mx - off) * scale
    if coll == 'box':
        c = np.array([[x, y, z] for x in (mn[0], mx[0]) for y in (mn[1], mx[1]) for z in (mn[2], mx[2])], 'f4')
        ci = np.array([0,1,3,0,3,2, 4,6,7,4,7,5, 0,4,5,0,5,1, 2,3,7,2,7,6, 0,2,6,0,6,4, 1,5,7,1,7,3], 'u4')
    elif coll == 'hull':
        bm = bmesh.new()
        Q = np.concatenate([v[0] for v in vis.values()]); Q = Q[np.random.default_rng(1).permutation(len(Q))[:3000]]
        for q in Q: bm.verts.new(q)
        r = bmesh.ops.convex_hull(bm, input=bm.verts); bmesh.ops.triangulate(bm, faces=bm.faces)
        me = bpy.data.meshes.new('h'); bm.to_mesh(me); bm.free(); ob = bpy.data.objects.new('h', me); bpy.context.scene.collection.objects.link(ob)
        m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, 90 / max(1, len(me.polygons))); bpy.context.view_layer.update()
        e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); me2 = e.to_mesh(); me2.calc_loop_triangles()
        c = np.array([v.co for v in me2.vertices], 'f4'); ci = np.array([t.vertices for t in me2.loop_triangles], 'u4').ravel()
        e.to_mesh_clear(); bpy.data.objects.remove(ob)
    elif coll == 'none': c = np.zeros((0, 3), 'f4'); ci = np.zeros(0, 'u4')
    else:
        cm = get(min(1, ctris / total)); c = (np.concatenate([v[0] for v in cm.values()]) - off) * scale
        o2 = 0; ii = []
        for v in cm.values(): ii.append(v[3] + o2); o2 += len(v[0])
        ci = np.concatenate(ii); q, inv = np.unique(np.round(c * 1e4).astype('i8'), axis=0, return_inverse=True); c = (q / 1e4).astype('f4'); ci = inv.ravel()[ci].astype('u4')
    a = dict(vis=vis, col=(c, ci), mn=mn, mx=mx, model=model); np.savez_compressed(f, a=np.array(a, dtype=object)); return a

# ---------------------------------------------------------------- Himmel
def prepare_sky(name, roll=0.0, clampmul=None, sun_clamp=30.0):
    """HDRI drehen, Sonne herausloesen (wird Echtzeit-Lampe). Liefert Pfade + Sonnendaten."""
    import cv2
    f = f'{WORK}/hdri/{name}_4k.hdr'
    img = cv2.imread(f if os.path.exists(f) else f'{WORK}/hdri/{name}_1k.hdr', -1)[..., ::-1].astype('f4')
    h, w = img.shape[:2]; img = np.roll(img, int(roll / 360 * w), 1)
    lum = img @ np.array([.2126, .7152, .0722], 'f4')
    th = (np.arange(h) + .5) / h * math.pi; dO = (np.sin(th) * (math.pi / h) * (2 * math.pi / w))[:, None]
    small = cv2.GaussianBlur(lum, (0, 0), w / 700); iy, ix = np.unravel_index(np.argmax(small[:int(h * .53)]), small[:int(h * .53)].shape)
    cl = np.minimum(1, sun_clamp / np.maximum(lum, 1e-6))[..., None]; ex = img * (1 - cl); E = (ex * dO[..., None]).sum((0, 1))
    u, v = (ix + .5) / w, (iy + .5) / h; phi = -(u - .5) * 2 * math.pi; el = math.pi / 2 - v * math.pi
    d = np.array([math.cos(el) * math.cos(phi), math.cos(el) * math.sin(phi), math.sin(el)])
    img *= cl; amb = (img * dO[..., None])[:h // 2].sum((0, 1)) / (2 * math.pi)
    p = f'{CACHE}/sky_{name}_{int(roll)}.hdr'; cv2.imwrite(p, cv2.resize(img, (2048, 1024), interpolation=cv2.INTER_AREA)[..., ::-1])
    np.save(p[:-4] + '.npy', img.astype('f2'))
    log('Himmel', name, 'Sonne az/el', round(math.degrees(phi)), round(math.degrees(el)), 'E', E.round(2), 'Mittel', amb.round(3))
    return dict(path=p, full=p[:-4] + '.npy', dir=d, E=E, amb=amb)

def quat_g(q): return [q[1], q[3], -q[2], q[0]]            # Blender wxyz -> glTF xyzw
def vec_g(v): return [round(float(v[0]), 4), round(float(v[2]), 4), round(float(-v[1]), 4)]
def pos_g(P): return np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1).astype('f4')

# ---------------------------------------------------------------- Map
class Map:
    def __init__(s, id, title, density=28, bounds=None):
        s.id, s.title, s.density = id, title, density
        s.assets, s.items, s.quads, s.archmats, s.lamps, s.zones, s.spawns = {}, [], [], {}, [], [], dict(hider=[], seeker=[])
        s.sun = None; s.sky = None; s.extra = {}; s.blockers = []; s.glow = []
        s.probe = dict(step=.6, lo=None, hi=None, inside=None)

    # -- Bausteine
    def asset(s, id, model=None, parts=None, name=None, morph=True, tint=None, **k):
        if isinstance(parts, str): parts = [parts]
        s.assets[id] = dict(model=model or id, parts=parts, name=name or id, morph=morph, tint=tint, k=k); return id
    def put(s, aid, x, y, z=0, rot=0, static=None, scale=1, tilt=None, morph=None):
        a = s.assets[aid]; q = Quaternion((0, 0, 1), math.radians(rot))
        if tilt: q = q @ Quaternion(tilt[:3], math.radians(tilt[3]))
        s.items.append(dict(a=aid, p=(x, y, z), q=q, s=scale, static=(not a['morph']) if static is None else static)); return s.items[-1]
    def mat(s, id, tex=None, size=2.0, tint=(1, 1, 1), rough=1.0, metal=None, glass=False, emis=None, nor=1.0, rot=False, **x):
        s.archmats[id] = dict(tex=tex, size=size, tint=tint, rough=rough, metal=metal, glass=glass, emis=emis, nor=nor, rot=rot, **x); return id
    def terrain(s, m, x0, y0, x1, y1, step, h, lm=.35):
        """weich schattiertes Gelaende; h(x, y) -> Hoehe"""
        nx, ny = max(1, round((x1 - x0) / step)), max(1, round((y1 - y0) / step)); e = .05
        def N(x, y): v = np.array([h(x - e, y) - h(x + e, y), h(x, y - e) - h(x, y + e), 2 * e]); return v / np.linalg.norm(v)
        for i in range(nx):
            for j in range(ny):
                a, b, c, d = x0 + (x1 - x0) * i / nx, x0 + (x1 - x0) * (i + 1) / nx, y0 + (y1 - y0) * j / ny, y0 + (y1 - y0) * (j + 1) / ny; k = [(a, c), (b, c), (b, d), (a, d)]
                s.quad(m, *[(u, v, h(u, v)) for u, v in k], lm=lm, uv=[(u / s.archmats[m]['size'], v / s.archmats[m]['size']) for u, v in k]); s.quads[-1]['vn'] = np.array([N(u, v) for u, v in k])
    def quad(s, m, a, b, c, d, uv=None, lm=1.0):
        a, b, c, d = [np.array(x, 'f8') for x in (a, b, c, d)]; n = np.cross(b - a, d - a); L = np.linalg.norm(n)
        if L < 1e-7: return
        n /= L; sz = s.archmats[m]['size']
        if uv is None:
            ax = int(np.argmax(np.abs(n)))
            if ax == 2: f = lambda p: (p[0] / sz, p[1] / sz)
            else:
                t = np.array([-n[1], n[0], 0]); t /= np.linalg.norm(t); f = lambda p: (p @ t / sz, p[2] / sz)
            uv = [f(p) for p in (a, b, c, d)]
            if s.archmats[m]['rot']: uv = [(v, -u) for u, v in uv]
        s.quads.append(dict(m=m, p=np.array([a, b, c, d]), n=n, uv=np.array(uv), lm=lm))
    def box(s, m, lo, hi, skip='', mats={}, lm=1.0):
        x0, y0, z0 = lo; x1, y1, z1 = hi; g = lambda f: mats.get(f, m)
        F = {'-x': [(x0,y1,z0),(x0,y0,z0),(x0,y0,z1),(x0,y1,z1)], '+x': [(x1,y0,z0),(x1,y1,z0),(x1,y1,z1),(x1,y0,z1)],
             '-y': [(x0,y0,z0),(x1,y0,z0),(x1,y0,z1),(x0,y0,z1)], '+y': [(x1,y1,z0),(x0,y1,z0),(x0,y1,z1),(x1,y1,z1)],
             '-z': [(x0,y1,z0),(x1,y1,z0),(x1,y0,z0),(x0,y0,z0)], '+z': [(x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1)]}
        for f, q in F.items():
            if f not in skip.split(): s.quad(g(f), *q, lm=lm)
    def wall(s, inner, outer, p0, p1, z0, z1, t=.2, holes=(), reveal=None, ends=True):
        """Wand von p0 nach p1; 'inner' liegt links der Laufrichtung. holes: (s0,s1,z0,z1)."""
        p0, p1 = np.array(p0, 'f8'), np.array(p1, 'f8'); L = np.linalg.norm(p1 - p0); d = (p1 - p0) / L; n = np.array([-d[1], d[0]])
        P = lambda a, o, z: (*(p0 + d * a + n * o), z); rv = reveal or inner
        S = sorted({0, L, *[h[0] for h in holes], *[h[1] for h in holes]}); Z = sorted({z0, z1, *[h[2] for h in holes], *[h[3] for h in holes]})
        solid = lambda a, z: not any(h[0] < a < h[1] and h[2] < z < h[3] for h in holes)
        for a0, a1 in zip(S, S[1:]):          # senkrechte Streifen zusammenfassen
            run = None
            for zb, zt in list(zip(Z, Z[1:])) + [(None, None)]:
                if zb is not None and solid((a0 + a1) / 2, (zb + zt) / 2): run = (run[0] if run else zb, zt); continue
                if run:
                    b, c = run; s.quad(inner, P(a1, t/2, b), P(a0, t/2, b), P(a0, t/2, c), P(a1, t/2, c)); s.quad(outer, P(a0, -t/2, b), P(a1, -t/2, b), P(a1, -t/2, c), P(a0, -t/2, c)); run = None
        for h0, h1, b, c in holes:
            s.quad(rv, P(h0, t/2, b), P(h0, t/2, c), P(h0, -t/2, c), P(h0, -t/2, b)); s.quad(rv, P(h1, -t/2, b), P(h1, -t/2, c), P(h1, t/2, c), P(h1, t/2, b))
            if c < z1 - 1e-6: s.quad(rv, P(h1, t/2, c), P(h1, -t/2, c), P(h0, -t/2, c), P(h0, t/2, c))
            if b > z0 + 1e-6: s.quad(rv, P(h1, -t/2, b), P(h1, t/2, b), P(h0, t/2, b), P(h0, -t/2, b))
        if ends:
            s.quad(outer, P(0, t/2, z0), P(0, -t/2, z0), P(0, -t/2, z1), P(0, t/2, z1)); s.quad(outer, P(L, -t/2, z0), P(L, t/2, z0), P(L, t/2, z1), P(L, -t/2, z1))
        s.quad(outer, P(0, -t/2, z1), P(L, -t/2, z1), P(L, t/2, z1), P(0, t/2, z1), lm=.4)
    def window(s, m, p0, p1, z0, z1, off=0, nx=2, nz=2, fr=.06, bar=.035, dep=.07, glass='glas'):
        """Fensterrahmen mit Sprossen + Scheibe zwischen p0 und p1."""
        p0, p1 = np.array(p0, 'f8'), np.array(p1, 'f8'); L = np.linalg.norm(p1 - p0); d = (p1 - p0) / L; n = np.array([-d[1], d[0]]); c = p0 + n * off
        def bx(a0, a1, b0, b1, dp):
            P = lambda a, o, z: (*(c + d * a + n * o), z); o = dp / 2
            for q in ([P(a1,o,b0),P(a0,o,b0),P(a0,o,b1),P(a1,o,b1)], [P(a0,-o,b0),P(a1,-o,b0),P(a1,-o,b1),P(a0,-o,b1)], [P(a0,o,b0),P(a0,-o,b0),P(a0,-o,b1),P(a0,o,b1)],
                      [P(a1,-o,b0),P(a1,o,b0),P(a1,o,b1),P(a1,-o,b1)], [P(a0,-o,b1),P(a1,-o,b1),P(a1,o,b1),P(a0,o,b1)], [P(a0,o,b0),P(a1,o,b0),P(a1,-o,b0),P(a0,-o,b0)]): s.quad(m, *q, lm=1.3)
        bx(0, fr, z0, z1, dep); bx(L - fr, L, z0, z1, dep); bx(fr, L - fr, z0, z0 + fr, dep); bx(fr, L - fr, z1 - fr, z1, dep)
        for i in range(1, nx): a = L * i / nx; bx(a - bar / 2, a + bar / 2, z0 + fr, z1 - fr, dep * .8)
        for j in range(1, nz): z = z0 + (z1 - z0) * j / nz; bx(fr, L - fr, z - bar / 2, z + bar / 2, dep * .75)
        P = lambda a, z: (*(c + d * a), z); s.quad(glass, P(0, z0), P(L, z0), P(L, z1), P(0, z1))
        s.blockers.append((min(p0[0], p1[0]) - .04, min(p0[1], p1[1]) - .04, z0, max(p0[0], p1[0]) + .04, max(p0[1], p1[1]) + .04, z1))
    def lamp(s, kind, p, color, watt, rt=False, r=.06, aim=None, angle=120, blend=.6, size=None, shadow=True):
        s.lamps.append(dict(kind=kind, p=p, color=color, W=watt, rt=rt, r=r, aim=aim, angle=angle, blend=blend, size=size, shadow=shadow))
    def zone(s, name, lo, hi, cap=None):
        s.zones.append(dict(name=name, lo=lo, hi=hi, cap=cap or tuple((a + b) / 2 for a, b in zip(lo, hi))))
    def spawn(s, who, *pts): s.spawns[who] += [tuple(p) for p in pts]

    # -- Zusammenbau
    def zone_of(s, p):
        best, bd = 0, 1e9
        for i, z in enumerate(s.zones):
            d = sum(max(a - q, 0, q - b) ** 2 for a, q, b in zip(z['lo'], p, z['hi']))
            if d < bd - 1e-9: best, bd = i, d
        return best

    def thin(s, keep):
        """Bewegliche Sachen auf 'keep' Stueck ausduennen: zuerst Kleinkram, Stapel und dichte Haufen. Von groesseren Dingen bleiben 2 bis 4 gleiche, damit eine Verwandlung nicht sofort auffaellt. Nichts bleibt in der Luft haengen."""
        rnd = np.random.default_rng(7); L = [i for i in s.items if not i['static']]; before = len(L)
        for it in L:
            P = np.concatenate([v[0] for v in s.data[it['a']]['vis'].values()]) * it['s']; w, x, y, z = it['q']
            R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)], [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)], [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]])
            Q = P @ R.T + np.array(it['p']); it['lo'], it['hi'] = Q.min(0), Q.max(0); it['rnd'] = rnd.random()
        def auf(b, a): return b is not a and a['lo'][2] + .02 < b['lo'][2] < a['hi'][2] + .06 and all(b['lo'][k] < a['hi'][k] - .02 and b['hi'][k] > a['lo'][k] + .02 for k in (0, 1))
        while len(L) > keep:
            n = {}
            for i in L: n[i['a']] = n.get(i['a'], 0) + 1
            C = np.array([(i['lo'] + i['hi']) / 2 for i in L]); best = None
            for k, i in enumerate(L):
                if any(auf(b, i) for b in L): continue
                g = max(i['hi'] - i['lo']); v = 1.3 * max(0, min(n[i['a']] - 4, 6)) + .35 * min(8, (np.linalg.norm(C - C[k], axis=1) < 1.3).sum() - 1) + (3.5 if g < .3 else 2 if g < .45 else .6 if g < .6 else 0) + (1 if i['lo'][2] > .25 else 0) - (1.2 if 2 <= n[i['a']] <= 3 and g > .45 else 1.4 if n[i['a']] == 1 and g > .7 else 0) + i['rnd']
                if best is None or v > best[0]: best = (v, k)
            L.pop(best[1])
        ids = {id(i) for i in L}; s.items = [i for i in s.items if i['static'] or id(i) in ids]; used = {i['a'] for i in s.items}; s.data = {k: v for k, v in s.data.items() if k in used}
        for i in s.items: [i.pop(k, None) for k in ('lo', 'hi', 'rnd')]
        log('Ausgeduennt', before, '->', len(L))
    def build(s):
        t0 = time.time(); s.data = {}
        for aid in sorted({i['a'] for i in s.items}, key=lambda a: s.assets[a]['model']):
            a = s.assets[aid]; s.data[aid] = load_asset(a['model'], a['parts'], **a['k'])
        if getattr(s, 'keep', None): s.thin(s.keep)
        for i in s.items:                          # grosse Moebel, die jede Runde woanders stehen: nicht ins Licht einbacken
            if i['a'] in getattr(s, 'loose', ()): i['static'] = False
        s.gmats = {}
        for aid in s.data:
            for m, d in gltf_materials(s.assets[aid]['model']).items():
                if s.assets[aid]['tint']: d = dict(d, tint=s.assets[aid]['tint'])
                s.gmats.setdefault(m, d)
        for it in s.items: it['zone'] = s.zone_of(it['p'])
        log('Modelle', len(s.data), 'Objekte', len(s.items), round(time.time() - t0, 1), 's')
        bpy.ops.wm.read_factory_settings(use_empty=True); _last[0] = None
        sc = s.sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.use_persistent_data = True
        sc.view_settings.view_transform = 'Standard'; sc.cycles.max_bounces = 8; sc.cycles.diffuse_bounces = 6; sc.cycles.caustics_reflective = sc.cycles.caustics_refractive = False
        sc.cycles.sample_clamp_indirect = 8
        w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes['Background']
        if s.sky:
            e = nt.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(s.sky['path']); nt.links.new(e.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = s.sky.get('gain', 1)
            w.cycles.sampling_method = 'MANUAL'; w.cycles.sample_map_resolution = 1024
        else: bg.inputs[0].default_value = (0, 0, 0, 1)
        s.imgs = {}; s.bmats = {}
        s.make_arch(); s.make_static(); s.make_props(); s.make_lamps()
        log('Szene', round(time.time() - t0, 1), 's; Lightmap', s.lm, 'Quads', len(s.quads), 'statische Ecken', sum(len(x['P']) for x in s.st.values()))

    def image(s, path, data=False):
        if path not in s.imgs:
            im = s.imgs[path] = bpy.data.images.load(path)
            if data: im.colorspace_settings.name = 'Non-Color'
        return s.imgs[path]
    def bmat(s, name):
        """Cycles-Material passend zum Spielmaterial."""
        if name in s.bmats: return s.bmats[name]
        m = s.bmats[name] = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
        mix = lambda src, c: _mul(nt, src, c)
        if name in s.archmats:
            a = s.archmats[name]; b.inputs['Roughness'].default_value = min(1, .7 * a['rough'])
            if a['tex']:
                t = nt.nodes.new('ShaderNodeTexImage'); t.image = s.image(f"{WORK}/tx/{a['tex']}_diff.jpg"); nt.links.new(mix(t.outputs[0], a['tint']), b.inputs['Base Color'])
                r = nt.nodes.new('ShaderNodeTexImage'); r.image = s.image(f"{WORK}/tx/{a['tex']}_arm.jpg", True); sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(r.outputs[0], sp.inputs[0])
                mu = nt.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = a['rough']; mu.use_clamp = True; nt.links.new(sp.outputs[1], mu.inputs[0]); nt.links.new(mu.outputs[0], b.inputs['Roughness'])
                if a['metal'] is None: nt.links.new(sp.outputs[2], b.inputs['Metallic'])
                else: b.inputs['Metallic'].default_value = a['metal']
            else: b.inputs['Base Color'].default_value = (*a['tint'], 1); b.inputs['Metallic'].default_value = a['metal'] or 0
            if a['emis']: b.inputs['Emission Color'].default_value = (*a['emis'][:3], 1); b.inputs['Emission Strength'].default_value = a['emis'][3]
        else:
            g = s.gmats.get(name, {}); c = g.get('color', [.8] * 4); tint = g.get('tint') or (1, 1, 1)
            if g.get('map'):
                t = nt.nodes.new('ShaderNodeTexImage'); t.image = s.image(f"{WORK}/ph/{g['map']}"); nt.links.new(mix(t.outputs[0], [x * y for x, y in zip(c[:3], tint)]), b.inputs['Base Color'])
                if g.get('mask'): nt.links.new(t.outputs[1], b.inputs['Alpha'])
            else: b.inputs['Base Color'].default_value = (*c[:3], 1)
            if g.get('arm'):
                r = nt.nodes.new('ShaderNodeTexImage'); r.image = s.image(f"{WORK}/ph/{g['arm']}", True); sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(r.outputs[0], sp.inputs[0]); nt.links.new(sp.outputs[1], b.inputs['Roughness']); nt.links.new(sp.outputs[2], b.inputs['Metallic'])
            else: b.inputs['Roughness'].default_value = g.get('rough', .6)
        return m

    def make_water(s):
        q = [x for x in s.quads if s.archmats[x['m']].get('water')]
        if not q: return
        me = bpy.data.meshes.new('wasser'); me.from_pydata([tuple(p) for x in q for p in x['p']], [], [[4 * i + k for k in range(4)] for i in range(len(q))]); m = bpy.data.materials.new('wasserB'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.012, .06, .065, 1); b.inputs['Roughness'].default_value = .22; me.materials.append(m); s.sc.collection.objects.link(bpy.data.objects.new('wasser', me))
    def make_arch(s):
        s.make_water()
        q = [x for x in s.quads if not s.archmats[x['m']]['glass'] and not s.archmats[x['m']].get('nolm')]; s.solid = q
        for x in q:
            p = x['p']; x['w'] = max(2, math.ceil(max(np.linalg.norm(p[1] - p[0]), np.linalg.norm(p[2] - p[3])) * s.density * x['lm'])); x['h'] = max(2, math.ceil(max(np.linalg.norm(p[3] - p[0]), np.linalg.norm(p[2] - p[1])) * s.density * x['lm']))
            x['flip'] = x['h'] > x['w']; x['bw'], x['bh'] = (x['h'], x['w']) if x['flip'] else (x['w'], x['h'])
        o = sorted(q, key=lambda x: -x['bh'])
        for W, H in ((512, 512), (1024, 512), (1024, 1024), (2048, 1024), (2048, 2048), (4096, 2048), (4096, 4096)):
            X = Y = R = 0; ok = True
            for x in o:
                if x['bw'] + 4 > W: ok = False; break
                if X + x['bw'] + 4 > W: X = 0; Y += R; R = 0
                x['x'], x['y'] = X + 2, Y + 2; X += x['bw'] + 4; R = max(R, x['bh'] + 4)
                if Y + R > H: ok = False; break
            if ok: break
        assert ok, 'Lightmap zu gross'
        s.lm = (W, H)
        ms = sorted({x['m'] for x in q}); me = bpy.data.meshes.new('arch'); V = np.concatenate([x['p'] for x in q]); me.from_pydata(V.tolist(), [], [[4 * i + k for k in range(4)] for i in range(len(q))])
        u0 = me.uv_layers.new(name='uv'); u1 = me.uv_layers.new(name='lm'); U0 = []; U1 = []
        for x in q:
            U0 += x['uv'].tolist(); a, b, w, h = x['x'], x['y'], x['bw'], x['bh']
            c = [(a, b), (a + w, b), (a + w, b + h), (a, b + h)]
            if x['flip']: c = [c[0], c[3], c[2], c[1]]
            x['uv1'] = np.array([(cx / W, cy / H) for cx, cy in c]); U1 += x['uv1'].tolist()
        u0.uv.foreach_set('vector', np.array(U0, 'f4').ravel()); u1.uv.foreach_set('vector', np.array(U1, 'f4').ravel()); u0.active_render = True
        for m in ms: me.materials.append(s.bmat(m))
        me.polygons.foreach_set('material_index', [ms.index(x['m']) for x in q]); s.arch = bpy.data.objects.new('arch', me); s.sc.collection.objects.link(s.arch)

    def add_mesh(s, name, prims, light=False):
        """prims: [(mat, P, N, U, I)] -> Objekt"""
        off = 0; V = []; F = []; MI = []; UU = []; NN = []; ms = []
        for m, P, N, U, I in prims:
            V.append(P); UU.append(U); NN.append(N); F.append(I + off); off += len(P); MI.append(np.full(len(I) // 3, len(ms))); ms.append(m)
        V = np.concatenate(V); F = np.concatenate(F).astype('i4'); U = np.concatenate(UU); me = bpy.data.meshes.new(name); nf = len(F) // 3
        me.vertices.add(len(V)); me.vertices.foreach_set('co', V.astype('f4').ravel()); me.loops.add(len(F)); me.loops.foreach_set('vertex_index', F); me.polygons.add(nf)
        me.polygons.foreach_set('loop_start', np.arange(0, nf * 3, 3)); me.polygons.foreach_set('material_index', np.concatenate(MI).astype('i4')); me.polygons.foreach_set('use_smooth', np.ones(nf, bool))
        me.uv_layers.new(name='uv').uv.foreach_set('vector', U[F].astype('f4').ravel())
        if light: a = me.color_attributes.new('light', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color = a
        me.update(calc_edges=True); me.normals_split_custom_set_from_vertices(np.concatenate(NN).astype('f4'))
        for m in ms: me.materials.append(s.bmat(m))
        o = bpy.data.objects.new(name, me); s.sc.collection.objects.link(o); return o

    def make_static(s):
        """Alle festen Objekte je Zone+Material verschmelzen."""
        s.st = {}
        for it in s.items:
            if not it['static']: continue
            R = np.array(it['q'].to_matrix()) * it['s']; T = np.array(it['p'])
            for m, (P, N, U, I) in s.data[it['a']]['vis'].items(): s.st.setdefault((it['zone'], m), []).append((P @ R.T + T, N @ R.T / it['s'], U, I))
        for k, l in s.st.items():
            o = 0; I = []
            for p in l: I.append(p[3] + o); o += len(p[0])
            s.st[k] = dict(P=np.concatenate([p[0] for p in l]), N=np.concatenate([p[1] for p in l]), U=np.concatenate([p[2] for p in l]), I=np.concatenate(I))
        op = [(k[1], v['P'], v['N'], v['U'], v['I']) for k, v in s.st.items() if not s.gmats[k[1]].get('glass') and not s.gmats[k[1]].get('flame')]
        s.stkeys = [k for k in s.st if not s.gmats[k[1]].get('glass') and not s.gmats[k[1]].get('flame')]
        s.static = s.add_mesh('static', op, True) if op else None

    def make_props(s):
        s.props = []
        meshes = {}
        for it in s.items:
            if it['static']: continue
            if it['a'] not in meshes:
                pr = [(m, *v) for m, v in s.data[it['a']]['vis'].items() if not s.gmats[m].get('glass')]
                if not pr: continue
                o = s.add_mesh(it['a'], pr); meshes[it['a']] = o.data; bpy.data.objects.remove(o)
            o = bpy.data.objects.new(it['a'], meshes[it['a']]); o.matrix_world = Matrix.LocRotScale(Vector(it['p']), it['q'], Vector((it['s'],) * 3)); s.sc.collection.objects.link(o); s.props.append(o)

    def make_lamps(s):
        s.rt = []; s.bk = []
        def add(name, L, rt): o = bpy.data.objects.new(name, L); s.sc.collection.objects.link(o); (s.rt if rt else s.bk).append(o); return o
        if s.sun:
            L = bpy.data.lights.new('sun', 'SUN'); E = max(s.sun['E']); L.color = [c / E for c in s.sun['E']]; L.energy = E; L.angle = math.radians(1.2); o = add('sun', L, True); o.rotation_euler = Vector(s.sun['dir']).to_track_quat('Z', 'Y').to_euler()
        for l in s.lamps:
            L = bpy.data.lights.new('l', dict(spot='SPOT', point='POINT', area='AREA')[l['kind']]); L.color = l['color']; L.energy = l['W']
            if l['kind'] == 'area': L.shape = 'RECTANGLE'; L.size, L.size_y = l['size']
            else: L.shadow_soft_size = l['r']
            if l['kind'] == 'spot': L.spot_size = math.radians(l['angle']); L.spot_blend = l['blend']
            o = add('l', L, l['rt']); o.location = l['p']
            if l['aim']: o.rotation_euler = (Vector(l['p']) - Vector(l['aim'])).to_track_quat('Z', 'Y').to_euler()

    # -- Backen
    def _bake(s, ob, target, samples, spatial=False):
        """liefert indirektes Licht (alle Lampen) + direktes Licht (nur gebackene Lampen + Himmel)."""
        sc = s.sc
        for o in bpy.data.objects: o.select_set(False)
        ob.select_set(True); bpy.context.view_layer.objects.active = ob; sc.cycles.samples = samples; sc.cycles.use_adaptive_sampling = False; res = []
        for flt in ({'INDIRECT'}, {'DIRECT'}):
            for o in s.rt: o.hide_render = flt == {'DIRECT'}
            bpy.ops.object.bake(type='DIFFUSE', pass_filter=flt, target=target, margin=0, use_clear=True); res.append(s._read(ob, target))
        for o in s.rt: o.hide_render = False
        return res[0] + res[1]
    def _read(s, ob, target):
        if target == 'VERTEX_COLORS':
            a = np.empty(len(ob.data.vertices) * 4, 'f4'); ob.data.color_attributes['light'].data.foreach_get('color', a); return a.reshape(-1, 4)[:, :3]
        im = s.timg; a = np.empty(im.size[0] * im.size[1] * 4, 'f4'); im.pixels.foreach_get(a); return a.reshape(im.size[1], im.size[0], 4)[..., :3]
    def _target(s, ob, w, h, uvname=None):
        s.timg = bpy.data.images.new('t', w, h, float_buffer=True, alpha=False); s.timg.colorspace_settings.name = 'Non-Color'
        for m in ob.data.materials:
            nt = m.node_tree; n = nt.nodes.get('BAKE') or nt.nodes.new('ShaderNodeTexImage'); n.name = 'BAKE'; n.image = s.timg; nt.nodes.active = n
        if uvname: ob.data.uv_layers.active = ob.data.uv_layers[uvname]

    def bake(s, q=1.0):
        t = time.time(); od = f'{OUT}/{s.id}'; os.makedirs(od, exist_ok=True)
        for o in s.props: o.hide_render = True
        # Lightmap
        s._target(s.arch, *s.lm, 'lm'); L = s._bake(s.arch, 'IMAGE_TEXTURES', max(8, int(160 * q))); log('Lightmap', round(time.time() - t), 's')
        L = denoise(L); s.L = s._pad(L)
        # Vertexlicht
        if s.static:
            V = s._bake(s.static, 'VERTEX_COLORS', max(16, int(256 * q))); o = 0
            for k in s.stkeys: n = len(s.st[k]['P']); s.st[k]['L'] = V[o:o + n]; o += n
            log('Vertexlicht', len(V), round(time.time() - t), 's')
        s.bake_probes(q); log('Sonden', round(time.time() - t), 's')
        for o in s.props: o.hide_render = False
        s.bake_env(q); log('Reflexion', round(time.time() - t), 's')
        s.export()
    def _pad(s, L):
        for x in s.solid:
            a, b, w, h = x['x'], x['y'], x['bw'], x['bh']; r = np.pad(L[b:b + h, a:a + w], ((2, 2), (2, 2), (0, 0)), 'edge'); L[b - 2:b + h + 2, a - 2:a + w + 2] = r
        return L

    def bake_probes(s, q):
        P = s.probe; lo, hi, st = np.array(P['lo'], 'f8'), np.array(P['hi'], 'f8'), P['step']; st = np.array(st if hasattr(st, '__len__') else [st] * 3, 'f8')
        n = np.maximum(2, np.round((hi - lo) / st).astype(int) + 1); st = (hi - lo) / (n - 1); N = int(n.prod())
        G = np.stack(np.meshgrid(*[lo[i] + np.arange(n[i]) * st[i] for i in range(3)], indexing='ij'), -1).reshape(-1, 3)
        # Gueltigkeit: innerhalb der Raeume und nicht in Geometrie
        from mathutils.bvhtree import BVHTree
        vs = [tuple(v) for x in s.solid for v in x['p']]; fs = [[4 * i + k for k in range(4)] for i in range(len(s.solid))]
        for it in s.items:
            if it['static']:
                c, ci = s.data[it['a']]['col']; R = np.array(it['q'].to_matrix()) * it['s']; b = len(vs); vs += [tuple(v) for v in c @ R.T + np.array(it['p'])]; fs += (ci.reshape(-1, 3) + b).tolist()
        T = BVHTree.FromPolygons(vs, fs); ok = np.ones(N, bool); dirs = [Vector(d) for d in ((1,0,0),(-1,0,0),(0,1,0),(0,-1,0),(0,0,1),(0,0,-1))]
        for i, g in enumerate(G):
            if P['inside'] and not any(all(a - .01 <= c <= b + .01 for a, c, b in zip(z[:3], g, z[3:])) for z in P['inside']): ok[i] = False; continue
            back = 0; v = Vector(g)
            for d in dirs:
                loc, nn, _, dist = T.ray_cast(v, d, 60)
                if loc is not None and nn.dot(d) > .02: back += 1
            if back >= 3: ok[i] = False
        idx = np.nonzero(ok)[0]; nn = len(idx); W = 1536; H = math.ceil(nn * 6 / W); r = .004
        F = np.array([[(1,-1,-1),(1,1,-1),(1,1,1),(1,-1,1)], [(-1,1,-1),(-1,-1,-1),(-1,-1,1),(-1,1,1)], [(1,1,-1),(-1,1,-1),(-1,1,1),(1,1,1)], [(-1,-1,-1),(1,-1,-1),(1,-1,1),(-1,-1,1)], [(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)], [(-1,1,-1),(1,1,-1),(1,-1,-1),(-1,-1,-1)]], 'f4') * r
        V = (G[idx][:, None, None] + F[None]).reshape(-1, 3); me = bpy.data.meshes.new('pr'); nf = nn * 6
        me.vertices.add(len(V)); me.vertices.foreach_set('co', V.astype('f4').ravel()); me.loops.add(nf * 4); me.loops.foreach_set('vertex_index', np.arange(nf * 4)); me.polygons.add(nf); me.polygons.foreach_set('loop_start', np.arange(0, nf * 4, 4))
        k = np.arange(nf); X, Y = k % W, k // W; u = np.stack([np.stack([X, Y], 1), np.stack([X + 1, Y], 1), np.stack([X + 1, Y + 1], 1), np.stack([X, Y + 1], 1)], 1) / np.array([W, H])
        me.uv_layers.new(name='lm').uv.foreach_set('vector', u.astype('f4').ravel()); me.update(calc_edges=True); m = bpy.data.materials.new('pr'); m.use_nodes = True; me.materials.append(m)
        ob = bpy.data.objects.new('pr', me); s.sc.collection.objects.link(ob)
        for a in ('visible_diffuse', 'visible_glossy', 'visible_shadow', 'visible_transmission', 'visible_camera', 'visible_volume_scatter'): setattr(ob, a, False)
        s._target(ob, W, H, 'lm'); R = s._bake(ob, 'IMAGE_TEXTURES', max(32, int(384 * q))).reshape(-1, 3)[:nf].reshape(nn, 6, 3); bpy.data.objects.remove(ob)
        A = np.zeros((N, 6, 3), 'f4'); A[idx] = R; bad = np.zeros(N, bool); bad[idx] = R.max((1, 2)) < 1e-5; ok &= ~bad
        A = A.reshape(*n, 6, 3); K = ok.reshape(n)
        for _ in range(64):                        # ungueltige Sonden aus Nachbarn fuellen
            if K.all(): break
            S = np.zeros_like(A); C = np.zeros(K.shape, 'f4')
            for ax in range(3):
                for d in (1, -1):
                    B = np.roll(A, d, ax); k2 = np.roll(K, d, ax).copy(); sl = [slice(None)] * 3; sl[ax] = 0 if d == 1 else -1; k2[tuple(sl)] = False
                    S += B * k2[..., None, None]; C += k2
            new = ~K & (C > 0); A[new] = S[new] / C[new][:, None, None]; K = K | new
        # Achsen nach glTF: x->x, z->y, -y->z ; Seiten: +x -x +y(=+z) -y(=-z) +z(=-y) -z(=+y)
        A = A[:, ::-1].transpose(0, 2, 1, 3, 4)[..., [0, 1, 4, 5, 3, 2], :]   # [x, y, z, face]
        s.pr = dict(n=[A.shape[0], A.shape[1], A.shape[2]], lo=[lo[0], lo[2], -hi[1]], hi=[hi[0], hi[2], -lo[1]], A=A); log('Sonden', n.tolist(), 'gueltig', nn, '/', N)

    def bake_env(s, q):
        cam = bpy.data.cameras.new('p'); o = bpy.data.objects.new('p', cam); s.sc.collection.objects.link(o); s.sc.camera = o; cam.type = 'PANO'; cam.panorama_type = 'EQUIRECTANGULAR'; cam.clip_start = .02; cam.clip_end = 5000
        r = s.sc.render; r.resolution_x, r.resolution_y = 512, 256; r.resolution_percentage = 100; r.image_settings.file_format = 'HDR'; s.sc.cycles.samples = max(16, int(160 * q)); s.sc.cycles.use_denoising = True; r.film_transparent = False
        s.sc.view_settings.view_transform = 'Raw' if False else 'Standard'
        for i, z in enumerate(s.zones):
            o.location = z['cap']; o.rotation_euler = (math.pi / 2, 0, -math.pi / 2); r.filepath = f'{OUT}/{s.id}/env{i}.hdr'; bpy.ops.render.render(write_still=True)
        s.sc.cycles.use_denoising = False

    def preview(s, views, w=960, h=540, samples=48):
        """Cycles-Kontrollbilder: views {name: (pos, ziel, brennweite)}"""
        cam = bpy.data.cameras.new('v'); o = bpy.data.objects.new('v', cam); s.sc.collection.objects.link(o); s.sc.camera = o; r = s.sc.render; cam.clip_end = 3000; cam.clip_start = .03
        r.resolution_x, r.resolution_y = w, h; r.image_settings.file_format = 'JPEG'; s.sc.cycles.samples = samples; s.sc.cycles.use_denoising = True; s.sc.view_settings.view_transform = 'AgX'; s.sc.view_settings.look = 'AgX - Medium High Contrast'; s.sc.view_settings.exposure = math.log2(s.extra.get('exposure', 1))
        for n, (p, t, f) in views.items():
            o.location = p; o.rotation_euler = (Vector(p) - Vector(t)).to_track_quat('Z', 'Y').to_euler(); cam.lens = f; r.filepath = f'{WORK}/prev/{s.id}_{n}.jpg'; bpy.ops.render.render(write_still=True)
        s.sc.view_settings.view_transform = 'Standard'; s.sc.view_settings.look = 'None'; s.sc.view_settings.exposure = 0; s.sc.cycles.use_denoising = False

    # -- Export
    def export(s):
        od = f'{OUT}/{s.id}'; os.makedirs(od, exist_ok=True); g = GLB(); lin = [v['L'] for v in s.st.values() if 'L' in v]
        top = float(np.percentile(np.concatenate(lin).max(1), 99.9)) if lin else 1.0
        for aid, d in s.data.items():
            if any(i['a'] == aid and not i['static'] for i in s.items): g.mesh('a:' + aid, [(m, dict(POSITION=pos_g(P), NORMAL=pos_g(N), TEXCOORD_0=flip(U)), I) for m, (P, N, U, I) in d['vis'].items()])
            c, ci = d['col']
            if len(ci): g.mesh('c:' + aid, [('col', dict(POSITION=pos_g(c)), ci)])
        for (z, m), v in s.st.items():
            at = dict(POSITION=pos_g(v['P']), NORMAL=pos_g(v['N']), TEXCOORD_0=flip(v['U']))
            if 'L' in v: at['COLOR_0'] = np.concatenate([np.clip(np.sqrt(v['L'].clip(0) / top), 0, 1), np.ones((len(v['L']), 1))], 1)
            g.mesh(f's:{z}:{m}', [(m, at, v['I'])])
        by = {}
        for x in s.quads: by.setdefault((s.zone_of(x['p'].mean(0) + x['n'] * .15), x['m']), []).append(x)
        for (z, m), l in by.items():
            at = dict(POSITION=pos_g(np.concatenate([x['p'] for x in l])), NORMAL=pos_g(np.concatenate([x['vn'] if 'vn' in x else np.tile(x['n'], (4, 1)) for x in l])), TEXCOORD_0=flip(np.concatenate([x['uv'] for x in l])))
            if 'uv1' in l[0]: at['TEXCOORD_1'] = np.concatenate([x['uv1'] for x in l]).astype('f4')
            g.mesh(f'w:{z}:{m}', [(m, at, np.concatenate([np.array([0, 1, 2, 0, 2, 3]) + 4 * i for i in range(len(l))]))])
        g.save(od + '/geo_raw.glb')
        if hasattr(s, 'L'): np.save(od + '/lightmap.npy', s.L.astype('f4'))
        ids = sorted({i['a'] for i in s.items}); J = dict(id=s.id, title=s.title, lightMax=top, assets=[dict(id=a, name=s.assets[a]['name'], morph=bool(s.assets[a]['morph']), size=[round(float(v), 3) for v in (s.data[a]['mx'] - s.data[a]['mn'])[[0, 2, 1]]], lo=vec_g([0, 0, s.data[a]['mn'][2]])[1]) for a in ids])
        J['items'] = [[ids.index(i['a']), *vec_g(i['p']), *[round(v, 5) for v in quat_g(i['q'])], i['s'], int(i['static']), i['zone']] for i in s.items]
        used = {m for d in s.data.values() for m in d['vis']}; J['materials'] = {m: d for m, d in s.gmats.items() if m in used}; J['arch'] = {m: s.archmats[m] for m in {x['m'] for x in s.quads}}
        J['zones'] = [dict(name=z['name'], lo=[z['lo'][0], z['lo'][2], -z['hi'][1]], hi=[z['hi'][0], z['hi'][2], -z['lo'][1]], cap=vec_g(z['cap'])) for z in s.zones]
        if hasattr(s, 'pr'):
            J['probe'] = {k: s.pr[k] for k in ('n', 'lo', 'hi')}; A = s.pr['A']; nx, ny, nz = s.pr['n']
            B = np.ones((6, nz, ny, nx, 4), 'f2'); B[..., :3] = A.transpose(3, 2, 1, 0, 4); B.tofile(od + '/probes.bin')
            J['envLum'] = [float((s.sample_probe(z['cap']) @ np.array([.2126, .7152, .0722])).mean()) for z in s.zones]
        if s.sun: J['sun'] = dict(dir=vec_g(s.sun['dir']), E=[float(c) for c in s.sun['E']], **s.sun.get('shadow', {}))
        J['lamps'] = [dict(p=vec_g(l['p']), aim=vec_g(l['aim']) if l['aim'] else None, I=[c * l['W'] / (4 * math.pi) for c in l['color']], angle=l['angle'], blend=l['blend'], shadow=l['shadow'], kind=l['kind']) for l in s.lamps if l['rt']]
        J['blockers'] = [[b[0], b[2], -b[4], b[3], b[5], -b[1]] for b in s.blockers]; J['glow'] = s.glow
        J['spawns'] = {k: [[*vec_g(p[:3]), p[3] if len(p) > 3 else 0] for p in v] for k, v in s.spawns.items()}; J['sky'] = bool(s.sky); J['skyGain'] = s.sky.get('gain', 1) if s.sky else 1; J.update(s.extra)
        json.dump(J, open(od + '/map.json', 'w'), separators=(',', ':'), default=float, ensure_ascii=False); 
        if s.sky: json.dump(dict(full=s.sky['full']), open(od + '/sky.json', 'w'))
        log('Export', od, os.path.getsize(od + '/geo_raw.glb') // 1024, 'KB; morphbar', sum(not i['static'] for i in s.items))
    def sample_probe(s, p):
        n, lo, hi = [np.array(s.pr[k], 'f8') for k in ('n', 'lo', 'hi')]; g = np.array(vec_g(p)); i = np.clip(np.round((g - lo) / (hi - lo) * (n - 1)), 0, n - 1).astype(int); return s.pr['A'][i[0], i[1], i[2]]

def _mul(nt, src, c):
    if all(abs(x - 1) < 1e-4 for x in c[:3]): return src
    n = nt.nodes.new('ShaderNodeVectorMath'); n.operation = 'MULTIPLY'; n.inputs[1].default_value = c[:3]; nt.links.new(src, n.inputs[0]); return n.outputs[0]
def flip(u): return np.stack([u[:, 0], 1 - u[:, 1]], 1).astype('f4')

def denoise(img):
    try:
        import pyoidn
        return pyoidn.denoise(np.ascontiguousarray(img, 'f4'), filter_type='RTLightmap')
    except Exception as e: log('Entrauscher nicht nutzbar:', e); return img

class GLB:
    def __init__(s): s.b = bytearray(); s.j = dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[], buffers=[{}]); s.m = {}
    def acc(s, a, t, target, norm=False):
        while len(s.b) % 4: s.b.append(0)
        o = len(s.b); s.b += a.tobytes(); s.j['bufferViews'].append(dict(buffer=0, byteOffset=o, byteLength=a.nbytes, target=target)); ct = {'f': 5126, 'I': 5125, 'H': 5123}[a.dtype.char if a.dtype.char != 'L' else 'I']
        r = dict(bufferView=len(s.j['bufferViews']) - 1, componentType=ct, count=len(a), type=t)
        if norm: r['normalized'] = True
        if t == 'VEC3': r['min'] = [float(x) for x in a.min(0)]; r['max'] = [float(x) for x in a.max(0)]
        s.j['accessors'].append(r); return len(s.j['accessors']) - 1
    def mesh(s, name, prims):
        ps = []
        for m, at, idx in prims:
            if m not in s.m: s.m[m] = len(s.m); s.j['materials'].append(dict(name=m))
            A = {k: s.acc((v * 65535).round().astype('u2'), 'VEC4', 34962, True) if k == 'COLOR_0' else s.acc(np.ascontiguousarray(v, 'f4'), 'VEC3' if v.shape[1] == 3 else 'VEC2', 34962) for k, v in at.items()}
            ps.append(dict(attributes=A, indices=s.acc(np.ascontiguousarray(idx).astype('u4').ravel(), 'SCALAR', 34963), material=s.m[m]))
        s.j['meshes'].append(dict(name=name, primitives=ps)); s.j['nodes'].append(dict(name=name, mesh=len(s.j['meshes']) - 1)); s.j['scenes'][0]['nodes'].append(len(s.j['nodes']) - 1)
    def save(s, f):
        while len(s.b) % 4: s.b.append(0)
        s.j['buffers'][0]['byteLength'] = len(s.b); j = json.dumps(s.j, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
        open(f, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(s.b)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(s.b), b'BIN\0') + s.b)
