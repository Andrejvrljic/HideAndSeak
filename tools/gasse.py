import sys, math; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from mapkit import *
import random
def make():
    M = Map('gasse', 'Hinterhof bei Dämmerung', density=16); A = M.asset; P = M.put; R = random.Random(5); X, Y = 24.0, 15.0; F = (0, 3.2, 6.2, 9.2); T = 12.2
    M.mat('pflaster', 'cobblestone_floor_08', 2.6, rough=.62, tint=(.8, .8, .84)); M.mat('gehweg', 'concrete_pavers_02', 2.0, rough=.8); M.mat('bord', 'concrete_floor_02', 2.0); M.mat('ziegel', 'red_brick_03', 2.0); M.mat('ziegel2', 'factory_brick', 2.0, tint=(.8, .8, .8)); M.mat('beton', 'concrete_wall_008', 2.5); M.mat('gboden', 'hangar_concrete_floor', 3.0, rough=.7); M.mat('gwand', 'white_bricks', 2.2, tint=(.85, .86, .8)); M.mat('gdecke', 'concrete_floor_worn_001', 2.5)
    M.mat('dunkel', None, tint=(.012, .013, .017), rough=.3, metal=0); M.mat('hell', None, tint=(.8, .6, .35), rough=1, metal=0, emis=(1, .5, .17, .95)); M.mat('hell2', None, tint=(.7, .7, .6), rough=1, metal=0, emis=(1, .72, .4, .7)); M.mat('kuehl', None, tint=(.5, .6, .8), rough=1, metal=0, emis=(.45, .7, 1, .4)); M.mat('stahl', None, tint=(.05, .055, .06), rough=.5, metal=.6); M.mat('holz', 'wooden_planks', 1.4); M.mat('schwarz', None, tint=(.03, .03, .03), rough=.9, metal=0)
    M.mat('neon', None, tint=(1, .2, .1), rough=1, metal=0, emis=(1, .12, .06, 14)); M.mat('neon2', None, tint=(.2, .8, 1), rough=1, metal=0, emis=(.1, .75, 1, 9))
    # Boden
    M.box('pflaster', (0, 0, -.2), (X + 9.4, Y - 1.9, 0), '-z -x +x -y +y'); M.box('gehweg', (0, Y - 1.9, -.2), (X + 9.4, Y, .13), '-z -x +x +y'); M.box('bord', (0, Y - 2.05, -.2), (X + 9.4, Y - 1.9, .135), '-z -x +x')
    # Baukasten: Wohnhaus (N, O) und Fabrik (S, W)
    U, Fk = 'modular_urban_apartments_facade', 'modular_factory_facade'; K = dict(origin='keep', morph=False, coll='none')
    W = [('centered_double_02', (-2.65, -.35)), ('centered_large_02', (-2.45, -.55)), ('centered_small_02', (-1.98, -1.02))]
    for n, _ in W: A('uw_' + n, U, parts=['wall_window_' + n], tris=700, **K); A('uf_' + n, U, parts=['window_' + n], tris=2200, **K)
    A('ud', U, parts=['wall_door_centered_small_01'], tris=700, **K); A('udt', U, parts=['door_centered_small_01'], tris=2600, **K); A('uc', U, parts=['cornice_standard_standard_01'], tris=500, **K); A('ucr', U, parts=['crown_standard_standard_01'], tris=900, **K); A('ups', U, parts=['wall_pier_standard_01'], tris=300, **K)
    A('fg', Fk, parts=['wall_window_centered_large_02'], tris=2200, **K); A('fm', Fk, parts=['wall_window_centered_medium_02'], tris=2200, **K); A('fgf', Fk, parts=['window_centered_large_02'], tris=1800, **K); A('fmf', Fk, parts=['window_centered_medium_02'], tris=1800, **K); A('fcr', Fk, parts=['crown_standard_standard_01'], tris=500, **K); A('fco', Fk, parts=['cornice01_standard_standard_01'], tris=400, **K); A('fd', Fk, parts=['door_centered_small_01'], tris=1800, **K); A('fdw', Fk, parts=['wall_door_centered_small_01'], tris=900, **K); A('fw', Fk, parts=['wall_standard_standard_01'], tris=400, **K)
    def seite(o, i):            # -> Position, Drehung, Welt-Fkt fuer (u nach rechts, Tiefe, Hoehe)
        if o == 'N': return (3 * (i + 1), Y, 0), lambda u, t, z: (3 * (i + 1) + u, Y + t, z)
        if o == 'S': return (3 * i, 0, 180), lambda u, t, z: (3 * i - u, -t, z)
        if o == 'O': return (X, 3 * i, -90), lambda u, t, z: (X + t, 3 * i - u, z)
        return (0, 3 * (i + 1), 90), lambda u, t, z: (-t, 3 * (i + 1) + u, z)
    def glas(q, u, z0, z1, f=None, t=.28):
        m = f or R.choices(['dunkel', 'hell', 'hell2', 'kuehl'], [6, 3, 2, .6])[0]; a, b = u; M.quad(m, q(a, t, z0), q(b, t, z0), q(b, t, z1), q(a, t, z1), lm=.3)
        if m != 'dunkel' and R.random() < .8: w = (b - a) * R.uniform(.12, .3); [M.quad('schwarz', q(s0, t - .02, z0), q(s1, t - .02, z0), q(s1, t - .02, z1), q(s0, t - .02, z1), lm=.3) for s0, s1 in ((a, a + w), (b - w, b))]
    def haus(o, i, eg=None):
        (x, y, r), q = seite(o, i)
        for k, z in enumerate(F):
            if k == 0 and eg == 'leer': continue
            if k == 0 and eg == 'tuer': P('ud', x, y, z, r); P('udt', x, y, z, r); M.quad('dunkel', q(-2.3, .3, 0), q(-.7, .3, 0), q(-.7, .3, 2.85), q(-2.3, .3, 2.85), lm=.3); continue
            n, u = W[(i * 2 + (0 if k == 0 else 1 + i % 2)) % 3]; P('uw_' + n, x, y, z, r); P('uf_' + n, x, y, z, r); glas(q, u, z + .34, z + 2.28)
        P('uc', x, y, 3.0, r); P('ucr', x, y, T, r); P('ups', x, y, 0, r) if eg != 'leer' else None; [P('ups', x, y, z, r) for z in F[1:]]
    def fabrik(o, i, eg=None):
        (x, y, r), q = seite(o, i)
        for k, z in enumerate(F):
            if k == 0 and eg == 'leer': continue
            if k == 0 and eg == 'tuer': P('fdw', x, y, z, r); P('fd', x, y, z, r); continue
            if k == 0 and eg == 'wand': P('fw', x, y, z, r); continue
            g = (i + k) % 2; P('fg' if g else 'fm', x, y, z, r); P('fgf' if g else 'fmf', x, y, z, r); glas(q, (-2.58, -.42) if g else (-2.24, -.76), z + .4, z + 2.2)
        P('fco', x, y, 3.05, r); P('fcr', x, y, T, r)
    for i in range(11): haus('N', i, 'tuer' if i in (2, 6, 9) else None)
    for i in range(3): haus('O', i, 'tuer' if i == 1 else None)
    for i in range(8): fabrik('S', i, 'leer' if i in (1, 2) else 'tuer' if i == 5 else 'wand' if i in (0, 3) else None)
    for i in range(5): fabrik('W', i, 'tuer' if i == 2 else 'wand' if i == 0 else None)
    # Baukoerper dahinter (Schatten und Lichtabschluss)
    M.box('schwarz', (-6, Y + .36, 0), (X + 12, Y + 6, T + .3), '-z', lm=.12); M.box('schwarz', (X + .36, -6, 0), (X + 12, 8.86, T + .3), '-z', lm=.12); M.box('schwarz', (-6, -6, 3.12), (X + .36, -.36, T + .3), '', lm=.12); M.box('schwarz', (-6, -.36, 0), (-.36, Y + .36, T + .3), '-z', lm=.12)
    M.box('schwarz', (-.36, -6, 0), (2.7, -.36, 3.12), '-z +z', lm=.12); M.box('schwarz', (9.3, -6, 0), (X + .36, -.36, 3.12), '-z +z', lm=.12)
    # Durchgang im Osten: Seitenwand + Abschluss mit Zaun
    M.box('ziegel', (X, 8.5, 0), (X + 9.4, 9.0, 7.5), '-z -y'); M.box('bord', (X - .06, 8.44, 7.5), (X + 9.4, 9.06, 7.64)); M.box('ziegel2', (X + 9.4, 8.5, 0), (X + 9.8, Y + .4, 8.8), '-z +x')
    A('zaunfeld', 'modular_chainlink_fence', parts=['double'], origin='keep', name='Zaun', morph=False, coll='box'); A('zaunpfosten', 'modular_chainlink_fence', parts=['post'], origin='keep', name='Pfosten', morph=False, coll='none')
    for k in range(3): P('zaunfeld', X + 8.2, 9.05 + 1.98 * (k), 0, -90) if k != 1 else None; P('zaunpfosten', X + 8.2, 9.05 + 1.98 * k, 0, 90)
    P('zaunpfosten', X + 8.2, 14.95, .0, 90)
    # Garage im Sueden (begehbar)
    g0, g1, gt = 3.0, 9.0, -5.6
    M.wall('gwand', 'ziegel', (g0, 0), (g1, 0), 0, 3.06, .34, [(.5, 5.5, 0, 2.6)], reveal='beton') if False else None
    for a, b in ((g0, g0 + .5), (g1 - .5, g1)): M.box('ziegel', (a, -.34, 0), (b, 0, 3.06), '-z')
    M.box('ziegel', (g0 + .5, -.34, 2.6), (g1 - .5, 0, 3.06)); M.box('stahl', (g0 + .45, -.02, 2.52), (g1 - .45, .02, 2.62)); M.box('gboden', (g0 - .3, gt, -.2), (g1 + .3, 0, .0), '-z -x +x -y +y')
    for i in range(6): M.box('stahl', (g0 + .5, -.4 - i * .02, 2.12 + i * .08), (g1 - .5, -.36 - i * .02, 2.19 + i * .08))
    q = lambda m, a, b, c, d: M.quad(m, d, c, b, a); q('gwand', (g0 - .3, gt, 0), (g0 - .3, gt, 3.06), (g0 - .3, -.34, 3.06), (g0 - .3, -.34, 0)); q('gwand', (g1 + .3, -.34, 0), (g1 + .3, -.34, 3.06), (g1 + .3, gt, 3.06), (g1 + .3, gt, 0)); q('gwand', (g1 + .3, gt, 0), (g1 + .3, gt, 3.06), (g0 - .3, gt, 3.06), (g0 - .3, gt, 0)); q('gdecke', (g0 - .3, gt, 3.06), (g1 + .3, gt, 3.06), (g1 + .3, -.34, 3.06), (g0 - .3, -.34, 3.06))
    q('gwand', (g0 - .3, -.34, 0), (g0 - .3, -.34, 3.06), (g0 + .5, -.34, 3.06), (g0 + .5, -.34, 0)); q('gwand', (g1 - .5, -.34, 0), (g1 - .5, -.34, 3.06), (g1 + .3, -.34, 3.06), (g1 + .3, -.34, 0))
    M.box('schwarz', (g0 - .4, gt - .3, 0), (g1 + .4, gt - .1, 3.1), '-z', lm=.12)
    M.box('holz', (3.1, gt + .08, .84), (6.2, gt + .74, .9)); [M.box('stahl', (x, y, 0), (x + .06, y + .06, .84), '-z') for x in (3.15, 6.08) for y in (gt + .12, gt + .62)]; M.box('holz', (3.15, gt + .14, .3), (6.1, gt + .66, .33))
    # Hoelzerne Lagerbucht im Westen
    for y in (9.2, 13.2): M.box('holz', (.12, y, 0), (.24, y + .12, 2.5), '-z'); M.box('holz', (2.5, y, 0), (2.62, y + .12, 2.25), '-z')
    M.box('holz', (.05, 9.1, 2.42), (2.75, 13.42, 2.5)); M.box('holz', (.1, 9.24, 0), (2.5, 9.3, 1.9), '-z'); 
    # Neon-Schild
    for z, a, b in ((2.95, 15.3, 17.7), (3.45, 15.3, 17.7)): M.box('neon', (a, .10, z), (b, .13, z + .03))
    for a in (15.3, 17.67): M.box('neon', (a, .10, 2.95), (a + .03, .13, 3.48))
    S = lambda x0, z0, x1, z1: M.box('neon2', (min(x0, x1), .10, z0), (max(x0, x1), .13, z1)); w_ = .024
    for c, seg in ((17.2, 'lrtmb'), (16.6, 'lrtm'), (16.0, 'lrtmq')):          # B A R (von Norden gelesen: x laeuft nach links)
        L, T0, B0, Q = c, 3.37, 3.07, .26
        for g in seg:
            if g == 'l': S(L, B0, L - w_, T0)
            if g == 'r': S(L - Q, B0 if c != 16.0 else 3.21, L - Q - w_, T0)
            if g == 't': S(L, T0 - w_, L - Q, T0)
            if g == 'm': S(L, 3.21, L - Q, 3.21 + w_)
            if g == 'b': S(L, B0, L - Q, B0 + w_)
            if g == 'q': [S(L - .08 - k * .045, 3.21 - (k + 1) * .035, L - .08 - (k + 1) * .045, 3.21 - k * .035 + w_) for k in range(4)]
    # Gegenstaende
    for a, n, k in (('covered_car', 'Abgedecktes Auto', dict(morph=False, tris=13000, ctris=700)), ('street_lamp_01', 'Straßenlaterne', dict(morph=False, tris=6000)), ('street_lamp_02', 'Kleine Laterne', dict(tris=6000)), ('fire_hydrant', 'Hydrant', dict(tris=8000)), ('korean_public_payphone_01', 'Telefon', dict(morph=False, tris=8000, coll='box')), ('metal_trash_can', 'Mülltonne', dict(parts=['metal_trash_can', 'handle_left', 'handle_right', 'lid'], tris=5000, coll='hull')), ('trashbag', 'Müllsack', dict(coll='hull')), ('concrete_road_barrier', 'Betonbarriere', dict(tris=6000)), ('concrete_road_barrier_02', 'Hohe Betonbarriere', dict(tris=6000)), ('painted_wooden_bench', 'Holzbank', dict(tris=5000)), ('wooden_picnic_table', 'Picknicktisch', dict(tris=6000)), ('planter_box_01', 'Blumenkasten', dict(tris=5000, coll='box')), ('planter_box_02', 'Langer Pflanzkübel', dict(tris=5000, coll='box')), ('planter_box_03', 'Hoher Pflanzkübel', dict(tris=6000, coll='box')), ('potted_plant_01', 'Zimmerpalme', dict(tris=14000, coll='hull')), ('potted_plant_02', 'Topfpflanze', dict(tris=14000, coll='hull')), ('cardboard_box_01', 'Karton', dict(tris=3000, coll='box')), ('plastic_crate_01', 'Milchkiste', dict(tris=7000, coll='box')), ('plastic_crate_02', 'Gelbe Kiste', dict(tris=5000, coll='box')), ('plastic_crate_03', 'Rote Klappbox', dict(tris=7000, coll='box')), ('old_tyre', 'Alter Reifen', {}), ('rusted_wheel_rim_01', 'Rostige Felge', dict(tris=5000)), ('exterior_aircon_unit', 'Klimagerät', dict(parts=['exterior_aircon_unit'], morph=False, tris=5000, coll='box')), ('utility_box_01', 'Stromkasten blau', {}), ('utility_box_02', 'Stromkasten grün', {}), ('WetFloorSign_01', 'Warnschild', {}), ('Barrel_01', 'Rotes Ölfass', {}), ('Barrel_02', 'Blaues Fass', {}), ('barrel_03', 'Stahlfass', {}), ('metal_jerrycan', 'Roter Kanister', dict(tris=4500, coll='hull')), ('plastic_jerrycan', 'Benzinkanister', dict(tris=3500, coll='hull')), ('propane_tank', 'Propangasflasche', dict(tris=3500, coll='hull')), ('CoffeeCart_01', 'Kaffeewagen', dict(tris=12000)), ('garden_hose_wall_mounted_01', 'Gartenschlauch', dict(morph=False, tris=7000, coll='none')), ('watering_can_metal_01', 'Gießkanne', dict(tris=4500)), ('garden_gnome', 'Gartenzwerg', dict(tris=7000, coll='hull')), ('dirty_football', 'Alter Fußball', dict(tris=2500, coll='hull')), ('wooden_ladder', 'Holzleiter', dict(tris=5000)), ('water_manhole_cover', 'Gullydeckel', dict(morph=False, tris=2500)), ('plastic_monobloc_chair_01', 'Plastikstuhl', {}), ('hand_truck', 'Sackkarre', dict(tris=6000)), ('wooden_crate_01', 'Holztruhe', dict(tris=5000, coll='box')), ('wooden_crate_02', 'Lange Holzkiste', dict(coll='box')), ('compost_bags', 'Erdsäcke', dict(tris=6000, coll='hull')), ('metal_tool_chest', 'Werkzeugkommode', {}), ('tool_cart', 'Werkzeugwagen', dict(tris=7000)), ('metal_toolbox', 'Werkzeugkasten', dict(tris=4500)), ('portable_generator', 'Stromerzeuger', dict(tris=9000)), ('metal_stool_02', 'Metallhocker', dict(tris=5000)), ('worn_metal_rack', 'Metallregal', dict(morph=False)), ('Drill_01', 'Akkuschrauber', dict(tris=2500, coll='hull')), ('boombox', 'Ghettoblaster', dict(tris=4500, coll='box')), ('Television_01', 'Röhrenfernseher', dict(tris=6000, coll='box')), ('industrial_wall_lamp', 'Wandlampe', dict(morph=False, tris=3500, coll='none')), ('caged_hanging_light', 'Gitterlampe', dict(morph=False, tris=5000, coll='none')), ('security_camera_01', 'Kamera', dict(morph=False, tris=3000, coll='none')), ('standing_chalkboard_01', 'Kreidetafel', {}), ('concrete_cat_statue', 'Steinkatze', dict(tris=5000, coll='hull')), ('wooden_barrels_01', 'Holzfass', dict(parts=['barrel01'], tris=5000, coll='hull')), ('Sofa_01', 'Altes Sofa', dict(tris=9000)), ('outdoor_table_chair_set_01', 'Bistrotisch', dict(tris=9000)), ('vintage_suitcase', 'Alter Koffer', dict(tris=6000, coll='box'))): k.setdefault('name', n); A(a, **k)
    pl = [('covered_car', 20.6, 4.4, 0, 3), ('street_lamp_01', 6.2, 12.7, 0, 0), ('street_lamp_01', 17.4, 12.7, 0, 0), ('korean_public_payphone_01', 10.6, 14.88, 1.15, 0), ('fire_hydrant', 12.6, 13.6, .13, 0), ('painted_wooden_bench', 4.4, 14.5, .13, 0), ('painted_wooden_bench', 14.9, 14.5, .13, 0), ('planter_box_03', 3.2, 14.55, .13, 0), ('planter_box_03', 16.2, 14.55, .13, 0), ('potted_plant_01', 9.3, 14.5, .13, 0), ('potted_plant_02', 18.2, 14.5, .13, 40), ('planter_box_01', 21.9, 14.7, .13, 0), ('metal_trash_can', 12.0, 14.55, .13, 20), ('utility_box_02', 23.3, 14.6, .13, 0), ('WetFloorSign_01', 8.4, 13.9, .13, 200),
      ('concrete_road_barrier', 10.8, 9.2, 0, 25), ('concrete_road_barrier_02', 13.6, 3.0, 0, 96), ('wooden_picnic_table', 7.9, 8.2, 0, 70), ('plastic_monobloc_chair_01', 6.0, 9.6, 0, 130), ('plastic_monobloc_chair_01', 9.7, 6.9, 0, -60), ('dirty_football', 11.8, 6.4, 0, 0), ('water_manhole_cover', 13.0, 8.0, -.035, 0), ('CoffeeCart_01', 15.4, 10.7, 0, 180), ('standing_chalkboard_01', 14.0, 10.9, 0, 15), ('metal_stool_02', 16.9, 10.5, 0, 0), ('metal_stool_02', 13.6, 9.9, 0, 40), ('garden_gnome', 5.3, 14.6, .13, 0),
      ('metal_trash_can', 11.6, .5, 0, 180), ('outdoor_table_chair_set_01', 18.6, 11.4, 0, 70), ('outdoor_table_chair_set_01', 12.2, 11.6, 0, 100), ('wooden_crate_02', 10.6, 4.4, 0, 30), ('wooden_crate_01', 9.9, 3.9, 0, 80), ('Barrel_01', 9.3, 4.6, 0, 0), ('Barrel_02', 9.0, 3.9, 0, 0), ('planter_box_02', 16.6, 7.4, 0, 12), ('potted_plant_01', 17.6, 7.0, 0, 0), ('cardboard_box_01', 16.0, 2.6, 0, 30), ('plastic_crate_02', 16.5, 2.2, 0, 70), ('old_tyre', 20.2, 8.0, 0, 0, (1, 0, 0, 90)), ('old_tyre', 20.24, 8.04, .16, 50, (1, 0, 0, 90)), ('trashbag', 12.2, .55, 0, 30), ('trashbag', 12.75, .5, 0, 160), ('trashbag', 12.45, 1.1, 0, 260), ('cardboard_box_01', 11.0, .55, 0, 10), ('cardboard_box_01', 10.95, .5, .34, -14), ('Television_01', 13.4, .55, 0, 170), ('old_tyre', 9.9, .5, 0, 160), ('utility_box_01', 18.4, .4, 0, 180), ('wooden_ladder', 19.9, .6, 0, 180), ('Barrel_01', 22.6, .6, 0, 0), ('Barrel_02', 23.3, .7, 0, 50), ('barrel_03', 23.2, 1.5, 0, 0), ('propane_tank', 21.9, .5, 0, 0), ('hand_truck', 18.0, 1.5, 0, 210), ('plastic_crate_02', 14.2, .5, 0, 180), ('Sofa_01', 1.0, 6.6, 0, 90), ('vintage_suitcase', 1.0, 5.2, 0, 70), ('trashbag', .55, 4.6, 0, 0), ('metal_trash_can', .6, 8.3, 0, 90), ('concrete_cat_statue', .5, 3.9, .0, 60), ('potted_plant_02', 23.4, 5.9, 0, 0), ('planter_box_02', 23.6, 7.6, 0, -90), ('exterior_aircon_unit', 23.75, 2.0, 2.3, -90),
      ('wooden_crate_01', .75, 9.75, 0, 90), ('wooden_crate_02', .9, 11.0, 0, 2), ('wooden_barrels_01', .7, 12.2, 0, 0), ('wooden_barrels_01', 1.5, 12.5, 0, 50), ('compost_bags', 1.9, 10.1, 0, 60), ('plastic_crate_01', .85, 11.0, .46, 20), ('watering_can_metal_01', 1.9, 11.4, 0, 30), ('plastic_crate_03', 2.0, 12.9, 0, 80),
      ('metal_toolbox', 3.6, -5.2, .9, 0), ('Drill_01', 4.3, -5.15, .9, 50), ('boombox', 5.4, -5.25, .9, 0), ('metal_tool_chest', 6.75, -5.3, 0, 0), ('tool_cart', 3.35, -3.4, 0, 88), ('worn_metal_rack', 8.7, -4.3, 0, -90), ('worn_metal_rack', 8.7, -3.3, 0, -90), ('old_tyre', 3.2, -1.5, 0, 90, (1, 0, 0, 90)), ('old_tyre', 3.22, -1.46, .16, 30, (1, 0, 0, 90)), ('old_tyre', 3.18, -1.5, .32, 0, (1, 0, 0, 90)), ('rusted_wheel_rim_01', 3.1, -2.4, 0, 70), ('portable_generator', 7.4, -1.6, 0, 20), ('metal_jerrycan', 8.8, -1.4, 0, 20), ('plastic_jerrycan', 8.4, -1.1, 0, -40), ('Barrel_01', 8.7, -2.3, 0, 0), ('metal_stool_02', 4.9, -4.3, 0, 0), ('cardboard_box_01', 7.7, -5.2, 0, 5),
      ('metal_trash_can', 25.2, 9.6, 0, 10), ('trashbag', 25.9, 9.5, 0, 40), ('trashbag', 26.4, 9.6, 0, 200), ('wooden_crate_02', 28.4, 9.6, 0, 90), ('cardboard_box_01', 29.6, 9.5, 0, 12), ('cardboard_box_01', 30.1, 9.55, 0, -10), ('cardboard_box_01', 29.85, 9.5, .34, 40), ('Barrel_02', 31.4, 9.7, 0, 0), ('plastic_crate_01', 30.8, 14.6, .13, 10), ('barrel_03', 31.5, 14.5, .13, 0), ('concrete_road_barrier', 29.5, 12.0, 0, 80), ('exterior_aircon_unit', 27.4, 9.2, 2.4, 180), ('utility_box_01', 25.1, 14.6, .13, 0), ('potted_plant_01', 28.4, 14.5, .13, 90), ('street_lamp_02', 11.4, 14.4, .13, 0)]
    for a, x, y, z, r, *t in pl: P(a, x, y, z, r, tilt=t[0] if t else None)
    for x0, y0 in ((8.72, -4.3), (8.72, -3.3)):
        for z in (.12, .72, 1.32): 
            for s in (-.22, .22): R.random() < .75 and P(R.choice(['cardboard_box_01', 'metal_toolbox', 'plastic_crate_01', 'metal_jerrycan', 'plastic_crate_03', 'plastic_jerrycan']), x0, y0 + s, z, -90 + R.uniform(-15, 15), scale=.92)
    for x, y, z, r in ((8.35, .14, 2.75, 180), (18.9, .14, 2.6, 180), (.14, 8.3, 2.6, 90), (23.86, 4.4, 3.35, -90), (26.0, 9.14, 2.9, 180), (31.0, 9.14, 2.9, 180)): P('industrial_wall_lamp', x, y, z - .3, r)
    P('caged_hanging_light', 6, -2.9, 2.32, 0); P('security_camera_01', 14.3, .3, 3.4, 180); P('garden_hose_wall_mounted_01', 2.6, 14.9, .9, 0)
    # Licht
    M.sky = prepare_sky('industrial_sunset_puresky', roll=0); M.sky['gain'] = .62; az, el = math.radians(-128), math.radians(16); M.sun = dict(dir=[math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)], E=np.array([3.4, 1.65, .72]))
    w, n = (1, .62, .3), (1, .7, .42)
    for x in (6.2, 17.4): M.lamp('spot', (x, 12.25, 3.62), w, 520, rt=True, r=.09, aim=(x, 11.4, 0), angle=150, blend=.7)
    M.lamp('spot', (6, -2.9, 2.27), n, 420, rt=True, r=.07, aim=(6, -2.9, 0), angle=158, blend=.6); M.lamp('spot', (28.5, 9.55, 2.6), w, 330, rt=True, r=.07, aim=(28.4, 11.2, 0), angle=150, blend=.8)
    for x, y, z in ((8.35, .4, 2.6), (18.9, .4, 2.45), (.4, 8.3, 2.45), (23.6, 4.4, 3.2)): M.lamp('point', (x, y, z), w, 34, r=.07)
    M.lamp('area', (16.5, .25, 3.2), (1, .15, .08), 26, size=(2.4, .5), aim=(16.5, 5, 2.4)); M.lamp('point', (11.4, 14.0, 1.55), n, 12, r=.06)
    M.zone('Garage', (g0 - .3, gt, 0), (g1 + .3, -.17, 3.06), (6, -2.6, 1.6)); M.zone('Gasse', (X, 9, 0), (X + 9.4, Y, 7.5), (28, 12, 2.2)); M.zone('Hof', (0, 0, 0), (X, Y, T), (11.5, 7.4, 2.6))
    M.probe = dict(step=(.7, .7, .75), lo=(.2, gt + .2, .1), hi=(X + 9.2, Y - .15, 5.6), inside=None); M.blockers += [(-1, Y, 0, X + 11, Y + 1, 14), (-1, -1, 0, 3.0, 0, 14), (9.0, -1, 0, X + 1, 0, 14), (3, -.34, 2.55, 9, 0, 14), (X, -1, 0, X + 1, 9, 14), (-1, -1, 0, 0, Y + 1, 14), (X + 8.1, 9, 0, X + 8.3, Y, 14)]
    M.spawn('hider', (12, 7.4, 0, 0), (9, 11.4, 0, 180), (18.5, 8.6, 0, 90), (4.4, 6, 0, -90), (26, 12, 0, 90), (6, -2.6, 0, 180), (16.6, 6.2, 0, 90), (3.8, 11.8, 0, 0)); M.spawn('seeker', (21.6, 11.4, 0, 90)); M.extra = dict(exposure=2.3, ambience='stadt', fog=.006, fogColor=[.17, .15, .18], shadowBox=[0, 0, -15, 33, 12.5, 5.6]); return M
if __name__ == '__main__':
    M = make(); M.keep = 52; M.loose = {'covered_car', 'worn_metal_rack'}; M.build(); q = float(sys.argv[2]) if len(sys.argv) > 2 else .2
    V = {'a': ((22.5, 10.8, 1.7), (4, 4, 2.2), 17), 'b': ((2.6, 2.6, 1.7), (20, 13, 2.6), 17), 'c': ((9.5, 5.5, 1.6), (5, -4, 1.2), 20), 'd': ((23, 12, 1.7), (33, 11, 2), 20), 'e': ((12, 2, 9), (12, 13, 1), 16)}
    if sys.argv[1] == 'prev': M.preview({k: v for k, v in V.items() if len(sys.argv) < 4 or k in sys.argv[3].split(',')}, 800, 450, int(q))
    else: M.bake(q)
