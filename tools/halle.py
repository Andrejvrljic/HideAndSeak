import sys, math; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from mapkit import *
import random
def make():
    M = Map('halle', 'Alte Lagerhalle', density=20); A = M.asset; P = M.put; R = random.Random(11); X, Y, H = 24.0, 13.0, 6.6
    M.mat('boden', 'garage_floor', 3.2, rough=.55, tint=(.72, .72, .74)); M.mat('ziegel', 'factory_brick', 1.7, tint=(.86, .8, .78)); M.mat('ziegelw', 'white_bricks', 2.2, tint=(.95, .95, .92)); M.mat('dach', 'worn_corrugated_iron', 2.2, tint=(.75, .75, .75), metal=.3)
    M.mat('stahl', 'metal_plate_02', 1.5, tint=(.55, .7, .62), metal=.35); M.mat('orange', 'rusty_painted_metal', 2.5, tint=(1.5, 1.35, .7), metal=.1); M.mat('blau', 'blue_metal_plate', 1.8, metal=.25); M.mat('contain', 'blue_metal_plate', 2.6, tint=(.9, 1.9, 2.1), metal=.05); M.mat('holz', 'wood_planks', 1.6, tint=(1.15, 1.05, .9)); M.mat('palette', 'rough_wood', 1.2, tint=(1.7, 1.4, 1.05))
    M.mat('beton', 'concrete_wall_008', 2.5); M.mat('pvc', 'concrete_floor_worn_001', 2, rough=.6, tint=(1.0, .95, .85)); M.mat('putz', 'painted_plaster_wall', 2.5, tint=(.75, .8, .74), metal=0); M.mat('decke', 'white_plaster_02', 2.5); M.mat('gelb', None, tint=(.72, .46, .03), rough=.6); M.mat('rahmen', None, tint=(.06, .075, .07), rough=.45, metal=.5); M.mat('glas', glass=True, tint=(.82, .95, .9)); M.mat('gummi', None, tint=(.02, .02, .02), rough=.8)
    M.box('boden', (0, 0, -.2), (X, Y, 0), '-z -x +x -y +y')
    # Fahrwegmarkierung (leicht abgenutzt)
    for y in (6.05, 7.75): M.box('gelb', (6.3, y - .05, 0), (X - .6, y + .05, .003), '-z -x +x -y +y')
    # Aussenwaende: unten Ziegel, oben Fensterband
    S = [(1.2 + i * 3.75, 1.2 + i * 3.75 + 2.7, 3.3, 5.5) for i in range(6)]
    M.wall('ziegel', 'ziegel', (0, 0), (X, 0), 0, H, .35, S, reveal='beton'); N = [(X - b, X - a, c, d) for a, b, c, d in S[2:5]]
    M.wall('ziegelw', 'ziegel', (X, Y), (0, Y), 0, H, .35, N, reveal='beton')
    for a, b, c, d in S: M.window('rahmen', (a, 0), (b, 0), c, d, 0, 5, 4, .06, .03, .06)
    for a, b, c, d in S[2:5]: M.window('rahmen', (a, Y), (b, Y), c, d, 0, 5, 4, .06, .03, .06)
    M.wall('ziegelw', 'ziegel', (X, 0), (X, Y), 0, H, .35, []); M.wall('ziegel', 'ziegel', (0, Y), (0, 0), 0, H, .35, [])
    # Dach mit Oberlichtern
    ol = [(4.0, 6.4), (11.0, 13.4), (18.0, 20.4)]; ys = (3.6, 9.4); xs = [0] + [v for o in ol for v in o] + [X]
    for i in range(0, len(xs), 2): M.box('dach', (xs[i], 0, H), (xs[i + 1], Y, H + .12))
    for a, b in ol:
        M.box('dach', (a, 0, H), (b, ys[0], H + .12)); M.box('dach', (a, ys[1], H), (b, Y, H + .12))
        for k in range(6): y = ys[0] + (ys[1] - ys[0]) * k / 5; M.box('rahmen', (a, y - .03, H - .02), (b, y + .03, H + .14))
        for k in range(4): x = a + (b - a) * k / 3; M.box('rahmen', (x - .03, ys[0], H - .02), (x + .03, ys[1], H + .14))
        M.quad('glas', (a, ys[0], H + .1), (b, ys[0], H + .1), (b, ys[1], H + .1), (a, ys[1], H + .1))
    # Stahltraeger
    for x in (.35, 7.6, 15.2, 23.65):
        for y in (.33, Y - .33): M.box('stahl', (x - .1, y - .13, 0), (x + .1, y + .13, H - .55), '-z +z'); M.box('gelb', (x - .11, y - .14, 0), (x + .11, y + .14, 1.1), '-z')
    for x in (3.7, 7.6, 11.4 - .8, 15.2, 17.5, 21.5):
        M.box('stahl', (x - .08, .18, H - .3), (x + .08, Y - .18, H - .12)); M.box('stahl', (x - .06, .18, H - .85), (x + .06, Y - .18, H - .75))
        for k in range(8):
            a, b = .3 + k * 1.55, .3 + (k + 1) * 1.55; z0, z1 = (H - .8, H - .22) if k % 2 else (H - .22, H - .8); w = .035
            M.quad('stahl', (x - w, a, z0 - w), (x - w, a, z0 + w), (x - w, b, z1 + w), (x - w, b, z1 - w)); M.quad('stahl', (x + w, a, z0 + w), (x + w, a, z0 - w), (x + w, b, z1 - w), (x + w, b, z1 + w))
    # Palettenregale
    def regal(x0, y0, n, lv=(1.25, 2.55)):
        for i in range(n + 1):
            for y in (y0, y0 + .95): x = x0 + i * 2.7; M.box('blau', (x - .045, y - .04, 0), (x + .045, y + .04, 3.35), '-z')
            for z in (.35, 1.5, 2.6): M.box('blau', (x0 + i * 2.7 - .02, y0, z), (x0 + i * 2.7 + .02, y0 + .95, z + .04))
        for z in lv:
            for y in (y0 - .02, y0 + .97): M.box('orange', (x0, y - .025, z - .13), (x0 + n * 2.7, y + .025, z))
            M.box('holz', (x0 + .05, y0 + .01, z), (x0 + n * 2.7 - .05, y0 + .94, z + .025))
    def palette(x, y, z=0, r=False):
        for k in range(6): a = -.6 + k * .216; M.box('palette', (x + a, y - .4, z + .122), (x + a + .11, y + .4, z + .144))
        for b in (-.4, -.05, .3): M.box('palette', (x - .6, y + b, z), (x + .6, y + b + .1, z + .122), '-z')
    regal(8.2, 3.6, 3); regal(8.2, 9.2, 3)
    # Schiffscontainer, begehbar
    cx, cy, cl, cw, ch = 17.6, 9.9, 6.0, 2.44, 2.55
    M.box('holz', (cx, cy, 0), (cx + cl, cy + cw, .12), '-z')
    for y0, y1, n in ((cy, cy + .05, 1), (cy + cw - .05, cy + cw, -1)):
        k = 0; x = cx + .1
        while x < cx + cl - .15:            # Trapezblech
            o = .03 if k % 2 else 0; M.box('contain', (x, y0 + (o if n > 0 else 0), .12), (x + .14, y1 + (o if n > 0 else -o) * 1, ch), '-z +z', lm=.7); x += .14; k += 1
    M.box('contain', (cx + cl - .06, cy, .12), (cx + cl, cy + cw, ch)); M.box('contain', (cx, cy, ch), (cx + cl, cy + cw, ch + .06))
    for y in (cy - .01, cy + cw - .1): M.box('contain', (cx - .02, y, 0), (cx + .12, y + .11, ch + .08)); 
    M.box('contain', (cx - .02, cy, ch - .06), (cx + .12, cy + cw, ch + .09)); M.box('contain', (cx - 1.16, cy - .09, .15), (cx - .0, cy - .04, ch)); M.box('rahmen', (cx - .8, cy - .12, .2), (cx - .77, cy - .09, ch - .1)); M.box('rahmen', (cx - .4, cy - .12, .2), (cx - .37, cy - .09, ch - .1))
    # Buero
    bx, by, bh = 5.4, 8.6, 2.85
    M.wall('putz', 'beton', (0, by), (bx, by), 0, bh, .14, [(.6, 2.8, .95, 2.1), (3.9, 4.9, 0, 2.15)], reveal='rahmen'); M.window('rahmen', (.6, by), (2.8, by), .95, 2.1, 0, 3, 1)
    M.wall('putz', 'beton', (bx, by), (bx, Y), 0, bh, .14, [(1.2, 3.2, .95, 2.1)], reveal='rahmen'); M.window('rahmen', (bx, by + 1.2), (bx, by + 3.2), .95, 2.1, 0, 3, 1)
    M.box('pvc', (.17, by + .07, 0), (bx - .07, Y - .17, .012), '-z'); M.quad('decke', (.17, by, bh), (.17, Y, bh), (bx, Y, bh), (bx, by, bh)); M.box('dach', (0, by - .1, bh + .005), (bx + .1, Y, bh + .12), '-z')
    # Rampe/Podest an der Ostwand
    M.box('beton', (21.2, 5.2, 0), (X - .17, 8.6, .55), '-z'); 
    for i in range(3): M.box('beton', (20.3 + i * .3, 5.9, 0), (20.6 + i * .3, 7.1, .1375 * (i + 1)), '-z')
    M.box('gelb', (21.2, 5.2, .55), (21.28, 8.6, .555), '-z')
    # Werkbank
    M.box('holz', (1.0, .22, .86), (4.6, .98, .92)); M.box('stahl', (1.05, .3, .25), (4.55, .9, .28))
    for x in (1.05, 2.8, 4.5): M.box('stahl', (x, .27, 0), (x + .06, .33, .86), '-z'); M.box('stahl', (x, .87, 0), (x + .06, .93, .86), '-z')
    M.box('holz', (1.0, .18, 1.35), (4.6, .2, 2.3))
    # Modelle
    A('Barrel_01', name='Rotes Ölfass'); A('Barrel_02', name='Blaues Kunststofffass'); A('barrel_03', name='Blaues Stahlfass'); A('steel_frame_shelves_01', name='Stahlregal', morph=False, scale=.1); A('worn_metal_rack', name='Metallregal', morph=False)
    A('metal_office_desk', name='Metallschreibtisch', morph=False); A('metal_tool_chest', name='Werkzeugkommode'); A('metal_toolbox', name='Werkzeugkasten', tris=4500); A('tool_cart', name='Werkzeugwagen', tris=7000); A('industrial_storage_cart', name='Transportwagen', tris=7000); A('hand_truck', name='Sackkarre', tris=6000)
    A('drill_press_01', name='Tischbohrmaschine', tris=9000); A('old_drill_press', name='Ständerbohrmaschine', tris=9000); A('old_military_compressor', name='Kompressor', tris=14000); A('portable_generator', name='Stromerzeuger', tris=9000); A('portable_welding_cart', name='Schweißwagen', tris=9000); A('propane_tank', name='Propangasflasche', tris=3500, coll='hull'); A('small_lpg_tank', name='Kleine Gasflasche', tris=4000, coll='hull')
    A('metal_jerrycan', name='Roter Kanister', tris=4500, coll='hull'); A('metal_jerrycan_green', name='Grüner Kanister', tris=4500, coll='hull'); A('plastic_jerrycan', name='Benzinkanister', tris=3500, coll='hull'); A('cardboard_box_01', name='Karton', tris=3000, coll='box'); A('wooden_crate_01', name='Holztruhe', tris=5000, coll='box'); A('wooden_crate_02', name='Lange Holzkiste', coll='box'); A('plastic_crate_01', name='Milchkiste', tris=7000, coll='box'); A('plastic_crate_02', name='Gelbe Kiste', tris=5000, coll='box'); A('plastic_crate_03', name='Rote Klappbox', tris=7000, coll='box')
    A('wooden_military_crate', name='Militärkiste', tris=8000, coll='box'); A('ammo_box', name='Munitionskiste', tris=3000, coll='box'); A('plastic_container', name='Aufbewahrungsbox', tris=3500, coll='box'); A('industrial_pastic_container', name='Blaue Lagerbox', tris=5000, coll='box'); A('cement_bag', name='Zementsack', coll='hull'); A('WetFloorSign_01', name='Warnschild'); A('korean_fire_extinguisher_01', name='Feuerlöscher', tris=5000, coll='hull')
    A('metal_trash_can', parts=['metal_trash_can', 'handle_left', 'handle_right', 'lid'], name='Mülltonne', tris=5000, coll='hull'); A('trash_rust', 'metal_trash_can', parts=['rust', 'rust_handle_left', 'rust_handle_right'], name='Rostige Tonne', tris=4500, coll='hull'); A('trashbag', name='Müllsack', coll='hull'); A('old_tyre', name='Alter Reifen'); A('rusted_wheel_rim_01', name='Rostige Felge', tris=5000)
    A('wooden_ladder', name='Holzleiter', tris=5000); A('ladder_sectioned_01', parts=['ladder_section_01'], name='Aluleiter', tris=5000); A('metal_stool_02', name='Metallhocker', tris=5000); A('metal_stool_03', name='Werkstattstuhl', tris=5000); A('SchoolChair_01', name='Blauer Stuhl'); A('plastic_monobloc_chair_01', name='Plastikstuhl'); A('wooden_stool_01', name='Holzhocker', tris=5000)
    A('standing_chalkboard_01', name='Kreidetafel'); A('plastic_broom', name='Besen', tris=5000); A('kran', 'overhead_crane', parts=['overhead_crane', 'winch'], name='Kran', morph=False, tris=26000, coll='none'); A('kranbahn', 'overhead_crane', parts=['rails'], name='Schiene', morph=False, coll='none'); A('tor', 'rollershutter_door', parts=['rollershutter_door'], name='Rolltor', morph=False, coll='box'); A('torg', 'rollershutter_window_01', parts=['graffiti'], name='Rolltor', morph=False, coll='box')
    A('rohr', 'modular_airduct_circular_01', parts=['modular_airduct_circular_triple'], name='Rohr', morph=False, origin='keep', coll='none', tris=500); A('rohrb', 'modular_airduct_circular_01', parts=['modular_airduct_circular_brace'], name='Schelle', morph=False, origin='keep', coll='none', tris=700); A('hanging_industrial_lamp', name='Hallenlampe', morph=False, tris=5000, coll='none'); A('leuchte', 'mounted_fluorescent_lights', parts=['b'], name='Neonröhre', morph=False, tris=1500, coll='none')
    A('power_box_01', name='Sicherungskasten', morph=False, tris=6000, coll='box'); A('utility_box_01', name='Schaltschrank blau'); A('utility_box_02', name='Schaltschrank grün'); A('security_camera_01', name='Kamera', morph=False, tris=3000, coll='none'); A('fire_alarm', name='Feuermelder', morph=False, tris=1500, coll='none'); A('concrete_road_barrier', name='Betonbarriere', tris=6000); A('covered_car', name='Abgedecktes Auto', morph=False, tris=13000, ctris=700)
    A('funk', 'vintage_radio_transceiver', name='Funkgerät', tris=9000, coll='box'); A('multi_cleaner_5_litre', name='Reinigerkanister', tris=2500, coll='hull'); A('classic_laptop', name='Alter Laptop', tris=4500); A('television_02', name='Kleiner Fernseher', coll='box'); A('boombox', name='Ghettoblaster', tris=4500, coll='box'); A('Drill_01', name='Akkuschrauber', tris=2500, coll='hull'); A('bench_vice_01', name='Schraubstock', tris=3000); A('wooden_bucket_02', name='Holzbottich', tris=4000, coll='hull'); A('desk_lamp_arm_01', name='Schreibtischlampe', tris=6000); A('drawer_cabinet', name='Schubladenregal', tris=6000); A('potted_plant_02', name='Topfpflanze', tris=14000, coll='hull'); A('wall_clock' if False else 'alarm_clock_01', name='Wecker', tris=3500, coll='hull'); A('garden_gnome', name='Gartenzwerg', tris=7000, coll='hull')
    A('flut', 'flood_lights', parts=None, name='Strahler', morph=False) if False else None
    # Kran + Technik
    P('kran', 9.1, Y / 2, 1.55, 90); M.box('stahl', (.4, .5, 4.5), (X - .4, .72, 4.85)); M.box('stahl', (.4, Y - .72, 4.5), (X - .4, Y - .5, 4.85))
    P('tor', X - .32, 6.9, .55, -90, scale=1.0); P('tor', X - .32, 5.8 + 2.25, .55, -90); P('torg', X - .32, 3.0, 0, -90, scale=1.25)
    for i in range(12): P('rohr', 6.6 + 1.42 * i, Y - .75, 5.9, 90); (i % 2) and P('rohrb', 6.6 + 1.42 * i, Y - .75, 5.9, 90)
    for x, y in ((4.2, 4.2), (9.5, 6.9), (14.8, 6.9), (20.1, 4.2)): P('hanging_industrial_lamp', x, y, H - 1.9, 0)
    for x in (1.7, 3.5): P('leuchte', x, 10.8, bh - .045, 0)
    P('leuchte', 2.8, .3, 2.45, 0, tilt=(1, 0, 0, 0)); P('power_box_01', .42, 5.4, 1.25, 90); P('utility_box_01', .48, 6.3, 0, 90); P('utility_box_02', .48, 7.2, 0, 90); P('security_camera_01', 23.5, 12.4, 4.2, -135); P('fire_alarm', 6.9, 12.8, 1.4, 0); P('korean_fire_extinguisher_01', 6.6, 12.5, 0, 10); P('korean_fire_extinguisher_01', 20.6, 8.9, 0, 160)
    # Werkstatt
    P('bench_vice_01', 1.35, .72, .92, 180); P('drill_press_01', 3.9, .58, .92, 180); P('Drill_01', 2.3, .62, .92, 60); P('metal_toolbox', 2.95, .6, .92, 170); P('multi_cleaner_5_litre', 1.8, .48, .92, 120); P('old_drill_press', 5.4, .65, 0, 180); P('metal_tool_chest', .55, 2.0, 0, 90); P('tool_cart', 2.0, 2.7, 0, 25); P('portable_welding_cart', .75, 3.2, 0, 70); P('old_military_compressor', 4.6, 3.6, 0, 40); P('metal_stool_02', 2.9, 1.5, 0, 0); P('small_lpg_tank', .5, 3.95, 0, 0); P('propane_tank', .52, 4.5, 0, 0); P('ammo_box', 4.35, .58, .92, 60)
    P('wooden_ladder', 6.6, 1.0, 0, 150); P('old_tyre', 6.0, .62, 0, 0); P('old_tyre', 6.05, 2.0, .0, 0, tilt=(1, 0, 0, 90)); P('old_tyre', 6.07, 2.04, .16, 40, tilt=(1, 0, 0, 90)); P('old_tyre', 6.02, 2.0, .32, 80, tilt=(1, 0, 0, 90)); P('rusted_wheel_rim_01', 5.5, 2.3, 0, 30); P('metal_jerrycan_green', 1.3, 4.6, 0, 20); P('metal_jerrycan', 1.75, 4.75, 0, -15); P('plastic_jerrycan', 2.4, .55, .0, 30); P('wooden_bucket_02', 3.4, .6, .0, 0); P('plastic_broom', .45, 7.9, 0, 90)
    # Paletten + Stapel
    def stapel(x, y, z, art):
        palette(x, y, z); z += .144
        if art == 'karton':
            for i in range(3):
                for j in range(2): 
                    for k in range(R.choice([1, 2, 2])): P('cardboard_box_01', x - .4 + i * .4 + R.uniform(-.01, .01), y - .2 + j * .42 * .9 + R.uniform(-.01, .01), z + k * .34, R.choice([0, 180]) + R.uniform(-2, 2), scale=.95)
        if art == 'zement':
            for k in range(4):
                for i in range(2): P('cement_bag', x - .27 + i * .54, y + R.uniform(-.02, .02), z + k * .165, R.choice([0, 180]) + R.uniform(-3, 3))
        if art == 'fass':
            for i, a in enumerate(R.sample(['Barrel_01', 'Barrel_02', 'barrel_03', 'Barrel_01'], 2)): P(a, x - .32 + i * .64, y, z, R.uniform(0, 360))
        if art == 'kiste': P('wooden_military_crate', x, y - .02, z, R.uniform(-4, 4)); P('wooden_crate_01', x + .05, y, z + .465, R.uniform(-9, 9))
        if art == 'box':
            for i in range(2): P('industrial_pastic_container', x - .3 + i * .6, y, z, 90 * 0 + R.uniform(-3, 3)); 
            P('plastic_container', x, y, z + .42, R.uniform(-5, 5))
    arts = ['karton', 'zement', 'box', 'fass', 'kiste', 'karton']
    for y0 in (3.6, 9.2):
        for i in range(6):
            x = 8.2 + .72 + i * 1.35
            if R.random() < .86: stapel(x, y0 + .475, 0, R.choice(arts))
            if R.random() < .8: stapel(x, y0 + .475, 1.275, R.choice(['karton', 'box', 'kiste', 'karton']))
            if R.random() < .55: stapel(x, y0 + .475, 2.575, R.choice(['karton', 'box']))
    # freie Flaeche
    for x, y, a in ((7.2, 11.6, 'fass'), (17.1, 1.3, 'zement'), (15.6, 11.5, 'kiste'), (12.2, 1.3, 'karton'), (22.3, 1.2, 'fass')): stapel(x, y, 0, a)
    P('industrial_storage_cart', 15.2, 6.9 - .8, 0, 12); P('hand_truck', 7.35, 5.5, 0, -50); P('portable_generator', 17.4, 7.0, 0, 200); P('covered_car', 19.6, 3.0, 0, 82); P('concrete_road_barrier', 20.9, 9.2, 0, 4) if False else None
    for x, y, a, r in ((16.9, 9.0, 'Barrel_01', 20), (17.3, 8.45, 'Barrel_02', 0), (6.9, 9.4, 'trash_rust', 0), (6.4, 10.0, 'trashbag', 40), (6.95, 10.35, 'trashbag', 200), (6.2, 7.9, 'metal_trash_can', 0), (14.1, 7.9, 'WetFloorSign_01', 30), (9.4, 1.0, 'barrel_03', 0), (10.1, 1.2, 'Barrel_02', 0), (9.75, 1.8, 'Barrel_01', 90), (14.6, .9, 'wooden_crate_02', 88), (14.4, 2.0, 'plastic_crate_02', 15), (7.8, 1.2, 'standing_chalkboard_01', 160), (22.6, 6.0, 'cardboard_box_01', 20), (22.9, 8.2, 'plastic_container', -70), (21.8, 8.2, 'plastic_crate_03', 30), (12.1, 6.9, 'plastic_crate_01', 40), (16.5, 4.9, 'concrete_road_barrier', 90), (3.1, 6.6, 'wooden_military_crate', 95), (3.0, 7.45, 'cardboard_box_01', 10), (2.2, 7.8, 'metal_stool_03', -20), (11.6, 11.7, 'worn_metal_rack', 0), (12.9, 11.9, 'worn_metal_rack', 0), (9.6, 12.0, 'ladder_sectioned_01', 0)): P(a, x, y, .55 if x > 21.4 and 5.2 < y < 8.6 else 0, r)
    for i in range(3): P('steel_frame_shelves_01', 13.3 + i * 1.12, .55, 0, 180) if i else None
    klein = ['cardboard_box_01', 'metal_toolbox', 'plastic_crate_01', 'ammo_box', 'metal_jerrycan', 'plastic_jerrycan', 'multi_cleaner_5_litre', 'boombox', 'funk', 'plastic_crate_03', 'metal_jerrycan_green']
    for x0, y0, zs, w in ((14.42, .55, (.075, .56, 1.05, 1.54), .33), (15.54, .55, (.075, .56, 1.05, 1.54), .33)):
        for z in zs:
            for s in (-1, 1):
                if R.random() < .75: P(R.choice([k for k in klein if k != 'funk']), x0 + s * w * .75, y0, z, 180 + R.uniform(-20, 20))
    # Container-Inhalt
    for x, y, a, r in ((22.9, 10.5, 'wooden_military_crate', 90), (22.85, 11.7, 'Barrel_01', 0), (21.9, 10.4, 'cardboard_box_01', 10), (20.4, 11.85, 'wooden_crate_02', 88), (19.0, 10.4, 'plastic_monobloc_chair_01', 200), (21.4, 11.8, 'garden_gnome', -60), (18.6, 11.9, 'plastic_crate_02', 3)): P(a, x, y, .12, r)
    P('cardboard_box_01', 21.9, 10.42, .46, 25)
    # Buero-Einrichtung
    P('metal_office_desk', 1.6, 11.9, .012, 0); P('metal_stool_03', 1.7, 11.0, .012, 170); P('classic_laptop', 1.4, 11.95, .80, 0); P('desk_lamp_arm_01', 2.25, 12.15, .80, 20); P('SchoolChair_01', 3.3, 9.5, .012, -160); P('drawer_cabinet', 4.4, 12.45, .012, 0); P('television_02', 4.95, 9.25, .012, -120); P('potted_plant_02', 3.35, 12.35, .012, 0); P('utility_box_01', .55, 10.2, .012, 90); P('trashbag', 4.95, 10.0, .012, 0); P('funk', .75, 11.95, .80, 10); P('plastic_monobloc_chair_01', 4.75, 11.2, .012, -100); P('cardboard_box_01', .55, 9.15, .012, 80); P('alarm_clock_01', 4.3, 12.4, .9, 0)
    # Licht
    M.sky = prepare_sky('qwantani_late_afternoon_puresky', roll=ROLL, sun_clamp=60); M.sky['gain'] = 2.6; E = M.sky['E']; M.sun = dict(dir=M.sky['dir'], E=E / max(E) * 14); c = (1, .78, .5); k = (.8, .92, 1)
    for x, y in ((4.2, 4.2), (9.5, 6.9), (14.8, 6.9), (20.1, 4.2)): M.lamp('spot', (x, y, H - 1.86), c, 340, rt=True, r=.12, aim=(x, y, 0), angle=135, blend=.8)
    for x in (1.7, 3.5): M.lamp('area', (x, 10.8, bh - .07), k, 26, size=(.9, .1))
    M.lamp('area', (2.8, .34, 2.4), k, 22, size=(.9, .08)); M.lamp('point', (20.8, 11.1, 2.3), c, 16, r=.06); M.lamp('point', (2.4, 12.05, 1.35), c, 6, r=.05)
    M.zone('Halle', (0, 0, 0), (X, Y, H), (12, 6.9, 2.6)); M.zone('Buero', (0, by, 0), (bx, Y, bh), (3, 10.6, 1.6)); M.zone('Container', (cx, cy, 0), (cx + cl, cy + cw, ch), (20.3, 11.1, 1.5))
    M.zones = [M.zones[1], M.zones[2], M.zones[0]]
    M.probe = dict(step=(.55, .55, .62), lo=(.2, .2, .1), hi=(X - .2, Y - .2, H - .1), inside=None); M.spawn('hider', (7.4, 6.9, 0, -90), (12, 6.9, 0, 90), (16.4, 6.9, 0, -90), (18.6, 5.9, 0, 180), (3.4, 5.2, 0, 0), (4.4, 9.6, .02, 0), (12.5, 2.6, 0, 90), (13.2, 8.4, 0, 90)); M.spawn('seeker', (19.0, 7.6, 0, 90))
    M.extra = dict(exposure=2.6, ambience='halle', fog=.0035, fogColor=[.5, .47, .42]); return M
ROLL = 0
if __name__ == '__main__':
    M = make(); M.keep = 75; M.loose = {'covered_car', 'worn_metal_rack', 'steel_frame_shelves_01', 'metal_office_desk'}; M.build(); q = float(sys.argv[2]) if len(sys.argv) > 2 else .2
    V = {'a': ((1.0, 5.6, 1.7), (15, 7.2, 1.6), 18), 'b': ((22.9, 4.6, 2.2), (6, 8.5, 1.4), 18), 'c': ((6.6, 5.4, 1.7), (1.5, .8, 1.0), 20), 'd': ((5.0, 9.0, 1.7), (1.0, 12.4, .9), 18), 'plan': ((12, 6.5, 21), (12, 6.51, 0), 26)}
    if sys.argv[1] == 'prev': M.preview({k: v for k, v in V.items() if len(sys.argv) < 4 or k in sys.argv[3].split(',')}, 800, 450, int(q))
    else: M.bake(q)
