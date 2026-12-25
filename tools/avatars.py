"""Microsoft-Rocketbox-Figuren (MIT) + Bewegungsdaten -> GLB mit Animationen + Texturen."""
import bpy, sys, os, json, math, glob
from mathutils import Matrix, Quaternion, Vector
from PIL import Image, ImageOps
R = os.environ['ROCKETBOX'] + '/Assets/'; OUT = os.environ['MAPOUT'] + '/avatars'; TX = os.environ['MAPWORK'] + '/ph/avatars'; os.makedirs(OUT, exist_ok=True); os.makedirs(TX, exist_ok=True)
AV = {'Male_Adult_01': 'Adults', 'Male_Adult_08': 'Adults', 'Male_Adult_14': 'Adults', 'Female_Adult_01': 'Adults', 'Female_Adult_05': 'Adults', 'Female_Adult_08': 'Adults', 'Construction_Male_01': 'Professions', 'Security_Male_01': 'Professions'}
CL = {'idle': 'static/{}_idle_breathe_01', 'walk': 'xy/{}_walk_neutral', 'run': 'xy/{}_run_neutral', 'cheer': 'static/{}_cheer_01'}
def sample(g):
    """absolute lokale Knochenmatrizen je Bild"""
    res = {}
    for k, f in CL.items():
        bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=f"{R}Animations/all_animations_max_motextr_{f.format(g)}.max.fbx")
        a = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]; sc = bpy.context.scene; n0, n1 = [int(x) for x in a.animation_data.action.frame_range]; step = 1 if n1 - n0 < 60 else 3; fr = []
        for i in range(n0, n1 + 1, step):
            sc.frame_set(i); d = {}
            for b in a.pose.bones: d[b.name] = (b.parent.matrix.inverted() @ b.matrix if b.parent else b.matrix.copy()).to_quaternion()
            d['_loc'], d['_rot'] = a.matrix_world.to_translation(), a.matrix_world.to_quaternion(); fr.append(d)
        res[k] = (fr, step)
        print('##', g, k, len(fr), 'Bilder')
    return res
info = {}
for g in ('m', 'f'):
    S = None
    for av, grp in AV.items():
        if ('Female' in av) != (g == 'f') or (len(sys.argv) > 1 and av not in sys.argv[1:]): continue
        S = S or sample(g); d = f'{R}Avatars/{grp}/{av}'
        bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=f'{d}/Export/{av}.fbx'); sc = bpy.context.scene; sc.render.fps = 30
        a = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]; a.animation_data_clear(); a.rotation_mode = 'QUATERNION'; a.name = 'Bip01'
        me = [o for o in bpy.data.objects if o.type == 'MESH']; rest = {b.name: (b.parent.matrix_local.inverted() @ b.matrix_local if b.parent else b.matrix_local.copy()) for b in a.data.bones}; base = a.location.copy()
        for o in list(bpy.data.objects):
            if o.type == 'EMPTY': bpy.data.objects.remove(o)
        for k, (fr, step) in S.items():
            ac = bpy.data.actions.new(k); a.animation_data_create(); a.animation_data.action = ac; z0 = sum(f['_loc'].z for f in S['idle'][0]) / len(S['idle'][0]); prev = {}
            for i, f in enumerate(fr):
                t = i * step + 1; a.location = (f['_loc'].x if k in ('idle', 'cheer') else 0, f['_loc'].y if k in ('idle', 'cheer') else 0, base.z + (f['_loc'].z - z0)); a.rotation_quaternion = f['_rot']
                a.keyframe_insert('location', frame=t); a.keyframe_insert('rotation_quaternion', frame=t)
                for b in a.pose.bones:
                    if b.name not in f or any(s in b.name for s in ('Eye', 'Mouth', 'Lip', 'Cheek', 'Mass', 'Canin', 'Jaw', 'Tongue', 'brow')): continue
                    b.rotation_mode = 'QUATERNION'; q = rest[b.name].to_quaternion().inverted() @ f[b.name]
                    if b.name in prev and prev[b.name].dot(q) < 0: q.negate()
                    prev[b.name] = q.copy(); b.rotation_quaternion = q; b.keyframe_insert('rotation_quaternion', frame=t)
            tr = a.animation_data.nla_tracks.new(); tr.name = k; tr.strips.new(k, 1, ac); a.animation_data.action = None; tr.mute = False
        mats = {}
        for m in me[0].data.materials:
            pre, kind = m.name.rsplit('_', 1); e = {}
            for t, s in (('color', 'map'), ('normal', 'nor'), ('specular', 'arm')):
                f = f'{d}/Textures/{pre}_{kind}_{t}.tga'
                if not os.path.exists(f): continue
                im = Image.open(f); out = f'{pre}_{kind}_{t}.' + ('png' if im.mode == 'RGBA' and t == 'color' and kind == 'opacity' else 'jpg')
                if s == 'arm': sp = ImageOps.grayscale(im.convert('RGB')); rg = sp.point(lambda v: int(max(90, 225 - v * .75))); im = Image.merge('RGB', (Image.new('L', im.size, 255), rg, Image.new('L', im.size, 0)))
                elif out.endswith('jpg'): im = im.convert('RGB')
                im.save(f'{TX}/{out}', quality=93); e[s] = 'avatars/' + out
            if kind == 'opacity': e['mask'] = 1
            e['kind'] = kind; mats[m.name] = e; m.use_nodes = False
        bpy.ops.export_scene.gltf(filepath=f'{OUT}/{av}.glb', export_format='GLB', export_image_format='NONE', export_materials='EXPORT', export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_optimize_animation_size=True, export_yup=True, export_skins=True, export_morph=False, export_all_influences=False)
        info[av] = dict(materials=mats); print('##', av, list(mats), os.path.getsize(f'{OUT}/{av}.glb') // 1024, 'KB')
json.dump(info, open(f'{OUT}/avatars_{sys.argv[1] if len(sys.argv) > 1 else "all"}.json', 'w'))
