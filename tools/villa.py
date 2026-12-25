import sys, math; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from mapkit import *
import random
def make():
    M = Map('villa', 'Altbau-Villa', density=30); A = M.asset; P = M.put; R = random.Random(4)
    # ---------------------------------------------------------------- Oberflaechen
    M.mat('parkett', 'herringbone_parquet', 2.2, rough=.62, tint=(.92, .86, .8)); M.mat('dielen', 'oak_wood_planks', 2.4, rough=.75)
    M.mat('putz', 'white_stucco', 2.5, tint=(1, .985, .95), metal=0); M.mat('decke', 'white_stucco', 3, tint=(1.05, 1.05, 1.04), metal=0)
    M.mat('gruen', 'painted_plaster_wall', 2.5, tint=(.36, .46, .39), metal=0); M.mat('blau', 'painted_plaster_wall', 2.5, tint=(.45, .56, .66), metal=0)
    M.mat('aussen', 'white_bricks', 2.4); M.mat('fliesen', 'interior_tiles', 1.8, rough=.6); M.mat('kacheln', 'long_white_tiles', 1.5, rough=.5)
    M.mat('lack', None, tint=(.86, .85, .82), rough=.5); M.mat('front', 'oak_veneer_01', 1.4, rough=.9, tint=(.75, .7, .66)); M.mat('marmor', 'marble_01', 1.6, tint=(1.1, 1.12, 1.2), rough=.35, metal=0)
    M.mat('balken', 'rough_wood', 1.6, tint=(.6, .5, .42)); M.mat('teppich', 'floral_jacquard', .8, tint=(1.7, .8, .65), metal=0); M.mat('teppich2', 'floral_jacquard', .9, tint=(1.6, 1.45, 1.2), metal=0)
    M.mat('stoff', 'cotton_jersey', .5, tint=(.95, 1.12, .98), metal=0); M.mat('glas', glass=True, tint=(.9, .97, 1)); M.mat('metall', None, tint=(.05, .05, .055), rough=.35, metal=.6)
    H = 3.2; X = 14.0; Y1 = 6.6; Y2 = 11.2
    # Boeden / Decken
    M.box('parkett', (0, 0, -.1), (9.6, Y1, 0), '-z -x +x -y +y'); M.box('fliesen', (9.6, 0, -.1), (X, Y1, 0), '-z -x +x -y +y')
    M.box('dielen', (0, Y1, -.1), (X, Y2, 0), '-z -x +x -y +y'); M.quad('decke', (0, 0, H), (0, Y2, H), (X, Y2, H), (X, 0, H), lm=.7)
    M.quad('aussen', (-.3, -.3, H + .25), (X + .3, -.3, H + .25), (X + .3, Y2 + .3, H + .25), (-.3, Y2 + .3, H + .25), lm=.2)
    for x in (2.8, 5.6, 8.4, 11.2): M.box('balken', (x - .09, .1, H - .2), (x + .09, Y1 - .1, H), '+z', lm=.8)
    # Aussenwaende
    def fen(p0, p1, z0, z1, nx=2, nz=2): M.window('lack', p0, p1, z0, z1, 0, nx, nz)
    sued = [(1.0, 3.6, .25, 2.7), (4.6, 7.2, .25, 2.7), (8.2, 10.0, .0, 2.7), (11.0, 13.2, 1.05, 2.5)]
    M.wall('putz', 'aussen', (0, 0), (X, 0), -.35, H + .25, .3, [(a, b, max(c, 0), d) for a, b, c, d in sued])
    for a, b, c, d in sued: fen((a, 0), (b, 0), max(c, .02), d, 3 if b - a > 2.4 else 2, 3 if c < .5 else 2)
    ost = [(1.6, 3.8, 1.05, 2.5), (8.0, 10.0, .7, 2.6)]
    M.wall('putz', 'aussen', (X, 0), (X, Y2), -.35, H + .25, .3, ost)
    for a, b, c, d in ost: fen((X, a), (X, b), c, d)
    nord = [(1.6, 3.6, .8, 2.6), (6.2, 8.0, .8, 2.6), (10.6, 12.6, .8, 2.6)]
    M.wall('blau', 'aussen', (X, Y2), (0, Y2), -.35, H + .25, .3, [(X - b, X - a, c, d) for a, b, c, d in nord])
    for a, b, c, d in nord: fen((a, Y2), (b, Y2), c, d)
    west = [(2.0, 4.4, .6, 2.7), (8.2, 10.0, .8, 2.6)]
    M.wall('putz', 'aussen', (0, Y2), (0, 0), -.35, H + .25, .3, [(Y2 - b, Y2 - a, c, d) for a, b, c, d in west])
    for a, b, c, d in west: fen((0, a), (0, b), c, d, 3)
    # Innenwaende mit Durchgaengen (Rundlauf)
    tueren = [(2.2, 3.3, 0, 2.25), (6.4, 8.0, 0, 2.45), (11.2, 12.3, 0, 2.25)]
    M.wall('gruen', 'putz', (0, Y1), (X, Y1), 0, H, .18, tueren, reveal='lack', ends=False)
    M.wall('blau', 'gruen', (5.0, Y1), (5.0, Y2), 0, H, .16, [(2.4, 3.5, 0, 2.25)], reveal='lack', ends=False)
    M.wall('gruen', 'gruen', (9.2, Y1), (9.2, Y2), 0, H, .16, [(1.0, 2.1, 0, 2.25)], reveal='lack', ends=False)
    # Kuechen-Halbinsel-Trennpfeiler
    M.box('putz', (9.45, 4.9, 0), (9.75, Y1 - .09, H), '-z +z')
    # Tuerzargen + Sockelleisten
    def zarge_x(a, b, y, t, h):
        for yy in (y - t, y + t):
            s = .02; M.box('lack', (a - .1, min(yy, yy + (s if yy > y else -s)), 0), (a, max(yy, yy + (s if yy > y else -s)), h + .1), '-z'); M.box('lack', (b, min(yy, yy + (s if yy > y else -s)), 0), (b + .1, max(yy, yy + (s if yy > y else -s)), h + .1), '-z'); M.box('lack', (a, min(yy, yy + (s if yy > y else -s)), h), (b, max(yy, yy + (s if yy > y else -s)), h + .1))
    for a, b, _, h in tueren: zarge_x(a, b, Y1, .09, h)
    def leiste(x0, y0, x1, y1): M.box('lack', (min(x0, x1), min(y0, y1), 0), (max(x0, x1), max(y0, y1), .11), '-z', lm=1.4)
    d = .018
    for a, b in ((.15, 2.1), (3.4, 6.3), (8.1, 9.45), (9.75, 11.1), (12.4, X - .15)): leiste(a, Y1 - .09 - d, b, Y1 - .09)
    for a, b in ((.15, 2.1), (3.4, 4.92), (5.08, 6.3), (8.1, 9.12), (9.28, 11.1), (12.4, X - .15)): leiste(a, Y1 + .09, b, Y1 + .09 + d)
    for a, b in ((.15, 8.2), (10.0, X - .15)): leiste(a, .15, b, .15 + d)
    leiste(.15, .15, .15 + d, Y1 - .09); leiste(X - .15 - d, 4.0, X - .15, Y1 - .09)
    for a, b in ((.15, 4.92), (5.08, 9.12), (9.28, X - .15)): leiste(a, Y2 - .15 - d, b, Y2 - .15)
    leiste(.15, Y1 + .09, .15 + d, Y2 - .15); leiste(X - .15 - d, Y1 + .09, X - .15, Y2 - .15)
    # Vorhaenge
    def vorhang(x0, x1, y, z0, z1, nach=1, achse='x'):
        n = max(8, int(abs(x1 - x0) / .035)); pts = []
        for i in range(n + 1): s = i / n; pts.append((x0 + (x1 - x0) * s, y + nach * (.045 * math.sin(s * n * .75) + .015 * math.sin(s * n * 1.9 + 1))))
        for (a, b), (c, e) in zip(pts, pts[1:]):
            q = [(a, b, z0), (c, e, z0), (c, e, z1), (a, b, z1)] if achse == 'x' else [(b, a, z0), (e, c, z0), (e, c, z1), (b, a, z1)]
            M.quad('stoff', *q, lm=.8); q2 = [tuple(np.array(p) + np.array([0, .006, 0] if achse == 'x' else [-.006, 0, 0])) for p in q]; M.quad('stoff', *q2[::-1], lm=.8)
    for a, b in ((.55, 1.0), (3.6, 4.05), (4.15, 4.6), (7.2, 7.65)): vorhang(a, b, .26, .03, 2.92)
    for a, b in ((.35, 7.9),): M.box('metall', (a, .25, 2.92), (b, .275, 2.945))
    for a, b in ((1.25, 1.65), (3.55, 3.95)): vorhang(a, b, Y2 - .27, .03, 2.8, -1)
    M.box('metall', (1.1, Y2 - .28, 2.8), (4.1, Y2 - .255, 2.825))
    # Teppiche
    M.box('teppich', (1.3, 1.5, 0), (5.3, 4.4, .014), '-z', lm=1.2); M.box('teppich2', (1.0, 8.0, 0), (3.9, 10.2, .014), '-z'); M.box('teppich', (10.2, 7.9, 0), (13.0, 10.0, .014), '-z')
    # ---------------------------------------------------------------- Kueche (Ostseite)
    def schrank(x0, y0, x1, y1, z0, z1, seite):          # Korpus + Fronten mit Fugen
        M.box('metall', (x0 + .03, y0 + .03, z0), (x1 - .03, y1 - .03, z1), '-z' if z0 < .2 else '')
        L = (x1 - x0) if seite in ('-y', '+y') else (y1 - y0); n = max(1, round(L / .6)); g = .004
        for i in range(n):
            a, b = L * i / n + g, L * (i + 1) / n - g
            if seite == '+y': M.box('front', (x0 + a, y1 - .03, z0 + g), (x0 + b, y1, z1 - g)); M.box('metall', (x0 + b - .06, y1, z1 - .22), (x0 + b - .045, y1 + .025, z1 - .07), '-y')
            if seite == '-x': M.box('front', (x0, y0 + a, z0 + g), (x0 + .03, y0 + b, z1 - g)); M.box('metall', (x0 - .025, y0 + b - .06, z1 - .22), (x0, y0 + b - .045, z1 - .07), '+x')
    schrank(10.2, .16, 11.6, .76, .1, .88, '+y'); schrank(12.12, .16, 13.84, .76, .1, .88, '+y'); schrank(13.24, .76, 13.84, 4.0, .1, .88, '-x')
    M.box('marmor', (10.17, .15, .88), (11.61, .8, .92)); M.box('marmor', (12.11, .15, .88), (13.85, .8, .92), '+y'); M.box('marmor', (13.2, .8, .88), (13.85, 4.03, .92), '-y')
    M.box('kacheln', (10.17, .15, .92), (11.0, .165, 2.5), '-y'); M.box('kacheln', (13.2, .15, .92), (13.85, .165, 2.5), '-y'); M.box('kacheln', (13.835, .165, .92), (13.85, 1.6, 2.5), '+x'); M.box('kacheln', (13.835, 3.8, .92), (13.85, 4.03, 2.5), '+x'); M.box('kacheln', (11.0, .15, .92), (13.2, .165, 1.05), '-y')
    # Kuecheninsel
    M.box('front', (10.4, 2.5, .08), (12.0, 3.3, .9), '-z'); M.box('marmor', (10.3, 2.35, .9), (12.1, 3.45, .945))
    # ---------------------------------------------------------------- Modelle
    A('Sofa_01', name='Weißes Sofa'); A('sofa_02', name='Ledersofa'); A('sofa_03', name='Altes Polstersofa'); A('ArmChair_01', name='Weißer Sessel'); A('modern_arm_chair_01', name='Leder-Armlehnstuhl'); A('mid_century_lounge_chair', name='Lounge-Sessel')
    A('Ottoman_01', name='Leder-Hocker'); A('modern_coffee_table_01', name='Holz-Couchtisch'); A('coffee_table_round_01', name='Runder Couchtisch'); A('side_table_01', name='Beistelltisch'); A('side_table_tall_01', name='Hoher Beistelltisch')
    A('ClassicConsole_01', name='Konsole'); A('ClassicNightstand_01', name='Nachttisch'); A('GreenChair_01', name='Grüner Stuhl'); A('Rockingchair_01', name='Schaukelstuhl', tris=7000); A('dining_chair_02', name='Esszimmerstuhl', tris=4500)
    A('GothicBed_01', name='Gotisches Bett', morph=False, tris=9000, ctris=500); A('GothicCabinet_01', name='Gotischer Schrank', morph=False, tris=9000); A('GothicCommode_01', name='Kommode'); A('vintage_cabinet_01', name='Buffetschrank', morph=False, tris=14000, ctris=500)
    A('modern_wooden_cabinet', name='Sideboard', morph=False, tris=9000); A('drawer_cabinet', name='Schubladenregal', tris=6000); A('Shelf_01', name='Bücherregal', morph=False); A('wooden_bookshelf_worn', name='Altes Regal', morph=False)
    A('dining_table', name='Esstisch', morph=False); A('WoodenTable_01', name='Holzbank'); A('wooden_table_02', name='Schreibtisch', morph=False); A('side_table_01', name='Beistelltisch'); A('painted_wooden_stool', name='Holzhocker')
    A('potted_plant_01', name='Große Topfpflanze', tris=16000, coll='hull'); A('potted_plant_02', name='Topfpflanze', tris=14000, coll='hull'); A('potted_plant_04', name='Sukkulente', tris=3000, coll='hull')
    for i, n in ((1, 'Bauchige Vase'), (2, 'Weiße Vase'), (3, 'Eckige Vase'), (4, 'Krug-Vase')): A(f'ceramic_vase_0{i}', name=n, tris=1800, coll='hull')
    A('brass_vase_01', name='Messingvase', tris=3000, coll='hull'); A('brass_vase_02', name='Messingkanne', tris=3000, coll='hull'); A('antique_ceramic_vase_01', name='Chinesische Vase', tris=3000, coll='hull')
    A('book_encyclopedia_set_01', name='Lexikon-Reihe', tris=5000, coll='box'); A('desk_lamp_arm_01', name='Schreibtischlampe', tris=6000); A('mantel_clock_01', name='Kaminuhr', tris=4000, coll='hull'); A('vintage_grandfather_clock_01', name='Standuhr', tris=7000, coll='box')
    A('alarm_clock_01', name='Wecker', tris=3500, coll='hull'); A('chess_set', name='Schachspiel', tris=16000, coll='box'); A('boombox', name='Ghettoblaster', tris=4500, coll='box'); A('classic_laptop', name='Alter Laptop', tris=4500)
    A('Television_01', name='Röhrenfernseher', coll='box'); A('television_02', name='Kleiner Fernseher', coll='box'); A('gaming_console', name='Spielkonsole', tris=3000, coll='box'); A('gamepad', name='Gamepad', tris=4000, coll='box')
    A('wicker_basket_01', name='Weidenkorb', tris=6000, coll='hull'); A('wicker_basket_02', name='Korb mit Deckel', tris=6000, coll='hull'); A('wooden_bowl_01', name='Holzschale', tris=2500, coll='hull'); A('food_apple_01', name='Apfel', tris=1200, coll='hull')
    A('carrot_cake', name='Karottenkuchen', tris=4000, coll='hull'); A('strawberry_chocolate_cake', name='Erdbeertorte', tris=7000, coll='hull'); A('vintage_electric_kettle', name='Wasserkocher', tris=4000, coll='hull'); A('electric_stove', name='Herd', morph=False, tris=8000, coll='box')
    A('brass_pot_01', name='Kupfertopf', tris=2500, coll='hull'); A('brass_pan_01', name='Kupferpfanne', tris=2500); A('vintage_microwave', name='Mikrowelle', parts=None, tris=4500, coll='box'); A('jug_01', name='Porzellankrug', tris=2500, coll='hull')
    A('marble_bust_01', name='Marmorbüste', tris=6000, coll='hull'); A('horse_statue_01', name='Pferdefigur', tris=6000, coll='hull'); A('horse_head', name='Bronzepferd', tris=5000, coll='hull'); A('concrete_cat_statue', name='Katzenfigur', tris=4500, coll='hull')
    A('ornate_mirror_01', name='Spiegel', morph=False, tris=5000, coll='box'); A('hanging_picture_frame_03', name='Ovales Bild', morph=False, tris=4000, coll='none'); A('fancy_picture_frame_01', name='Gemälde', morph=False, coll='none'); A('fancy_picture_frame_02', name='Goldgemälde', morph=False, tris=6000, coll='none')
    A('modern_ceiling_lamp_01', name='Kugellampe', morph=False, tris=3000, coll='none'); A('Chandelier_03', name='Kronleuchter', morph=False, tris=14000, coll='none'); A('Chandelier_01', name='Kronleuchter', morph=False, tris=14000, coll='none'); A('ceiling_fan', name='Ventilator', morph=False, tris=5000, coll='none')
    A('scandinavian_masonry_heater', name='Kachelofen', morph=False, tris=9000, ctris=500); A('Ukulele_01', name='Ukulele', tris=4000); A('dirty_football', name='Fußball', tris=3000, coll='hull'); A('spinning_wheel_01', name='Spinnrad', tris=12000, ctris=500); A('vintage_oil_lamp', name='Öllampe', tris=4000, coll='hull')
    A('metal_stool_01', name='Barhocker', tris=4500); A('wooden_broom', name='Besen', tris=2500); A('globe' if False else 'bull_head', name='Stierkopf-Figur', tris=5000, coll='hull'); A('standing_picture_frame_02', name='Bilderrahmen', tris=1200, coll='box'); A('wooden_candlestick', name='Kerzenständer', tris=1800, coll='hull')
    A('garden_gnome', name='Gartenzwerg', tris=7000, coll='hull'); A('chinese_screen_panels', name='Paravent'); A('lion_head', name='Löwenkopf', tris=6000, coll='hull'); A('Barrel_dummy' if False else 'wine_barrel_01', name='Weinfass', tris=5000)
    # Wohnbereich
    P('sofa_03', 3.2, 4.62, 0, 0); P('Sofa_01', .95, 2.9, 0, 90); P('mid_century_lounge_chair', 5.75, 3.6, 0, -62); P('modern_arm_chair_01', 5.5, 1.75, 0, -118); P('coffee_table_round_01', 3.2, 2.95, .014, 20); P('Ottoman_01', 3.1, 1.5, .014, 8)
    P('chess_set', 3.12, 2.95, .505, 24); P('modern_wooden_cabinet', 5.2, 6.22, 0, 0); P('Television_01', 5.2, 6.2, .68, 4); P('gaming_console', 4.35, 6.12, .68, 8); P('gamepad', 4.75, 5.55, 0, 40); P('ceramic_vase_01', 6.1, 6.2, .68, 0); P('ceramic_vase_03', 6.28, 6.24, .68, 10)
    P('potted_plant_01', .62, 5.95, 0, 30); P('potted_plant_02', 7.9, .72, 0, 200); P('side_table_tall_01', 1.55, 6.15, 0, 0); P('horse_head', 1.55, 6.15, .76, 20); P('boombox', 3.95, 6.18, 0, 6); P('Ukulele_01', .42, 4.62, .0, 90, tilt=(1, 0, 0, -12)); P('side_table_01', .55, 4.05, 0, 90); P('vintage_oil_lamp', .5, 4.05, .55, 0)
    P('scandinavian_masonry_heater', 8.8, 5.85, 0, 0); P('wicker_basket_01', 8.95, 4.75, 0, 15); P('dirty_football', 6.6, .75, 0, 0); P('concrete_cat_statue', .5, .55, 0, 130); P('wicker_basket_02', 4.35, .55, 0, 0); P('fancy_picture_frame_02', 1.1, 6.46, 1.45, 0); P('hanging_picture_frame_03', 5.2, 6.48, 1.75, 0); P('fancy_picture_frame_01', 3.9 - .1, 6.47, 1.6, 0)
    P('modern_ceiling_lamp_01', 3.2, 2.9, H - 1.0, 0)
    # Essbereich
    P('dining_table', 7.55, 3.3, 0, 90)
    for x, y, r in ((6.75, 2.7, 90), (6.75, 3.85, 84), (8.4, 2.75, -92), (8.38, 3.9, -86), (7.6, 1.85, 184), (7.5, 4.8, 3)): P('dining_chair_02', x, y, 0, r)
    P('Chandelier_03', 7.55, 3.3, H - 1.12, 0); P('strawberry_chocolate_cake', 7.5, 3.1, .775, 0); P('brass_vase_02', 7.6, 3.75, .775, 40); P('wooden_bowl_01', 7.55, 2.6, .775, 0)
    # Kueche
    P('electric_stove', 11.86, .5, 0, 180); P('brass_pot_01', 11.75, .38, .865, 30); P('brass_pan_01', 11.98, .62, .865, -120); P('vintage_microwave', 13.42, 1.35, .92, -90); P('vintage_electric_kettle', 10.55, .45, .92, 50); P('jug_01', 10.95, .4, .92, 200); P('carrot_cake', 11.7, 2.75, .945, 0); P('wooden_bowl_01', 10.75, 2.95, .945, 30)
    for dx, dy, r in ((-.05, .03, 10), (.05, .02, 100), (0, -.05, 200)): P('food_apple_01', 10.75 + dx, 2.95 + dy, .975, r)
    P('ceramic_vase_04', 13.5, 3.7, .92, 0); P('potted_plant_04', 12.6, .42, .92, 0); P('television_02', 13.5, 2.75, .92, -80); P('brass_pot_01', 12.95, .42, .92, 80)
    for x in (10.75, 11.65): P('metal_stool_01', x, 3.85, 0, 180 + 9 * (x - 11))
    P('painted_wooden_stool', 13.3, 5.1, 0, 12); P('wine_barrel_01', 13.35, 6.0, 0, 0); P('drawer_cabinet', 10.45, 6.22, 0, 0); P('ceramic_vase_02', 10.2, 6.2, .885, 0) ; P('wooden_broom', 9.95, 5.2, 0, 90, tilt=(1, 0, 0, 0)); P('garden_gnome', 13.0, 4.5, 0, -100); P('modern_ceiling_lamp_01', 11.2, 2.9, H - 1.0, 0)
    # Schlafzimmer
    P('GothicBed_01', 2.45, 9.85, 0, 0); P('ClassicNightstand_01', 1.3, 10.72, 0, 0); P('ClassicNightstand_01', 3.62, 10.72, 0, 0); P('alarm_clock_01', 1.3, 10.68, .70, 10); P('vintage_oil_lamp', 3.62, 10.72, .70, 0); P('GothicCabinet_01', .85, 7.55, 0, 90); P('GothicCommode_01', 4.62, 10.0, 0, -90); P('horse_statue_01', 4.62, 9.7, 1.21, -60); P('mantel_clock_01', 4.62, 10.2, 1.21, -90)
    P('chinese_screen_panels', 4.2, 7.35, 0, -40); P('ArmChair_01', 3.95, 8.35, 0, -120); P('ornate_mirror_01', 4.88, 7.4, .75, -90); P('antique_ceramic_vase_01', .5, 8.75, 0, 0); P('Ottoman_01', 2.45, 8.4, .014, 0); P('fancy_picture_frame_01', .175, 10.55, 1.6, 90); P('Chandelier_01', 2.45, 8.9, H - .8, 0); P('standing_picture_frame_02', 1.12, 10.8, .70, -10)
    # Arbeitszimmer
    P('wooden_table_02', 7.1, 10.5, 0, 0); P('dining_chair_02', 7.1, 9.75, 0, 190); P('classic_laptop', 7.05, 10.45, .8, 180 + 180); P('desk_lamp_arm_01', 7.5, 10.62, .8, 30); P('Shelf_01', 5.55, 7.1, 0, 180); P('Shelf_01', 5.27, 10.5, 0, 90); P('spinning_wheel_01', 8.55, 10.4, 0, -40); P('wicker_basket_02', 6.3, 10.75, 0, 40); P('lion_head', 8.75, 7.2, 1.21, 180); P('GothicCommode_01', 8.55, 7.0, 0, 180) if False else P('side_table_01', 8.75, 7.05, 0, 180)
    M.items[-2]['p'] = (8.75, 7.05, .55); P('Rockingchair_01', 6.2, 8.7, 0, 60); P('potted_plant_04', 6.72, 10.68, .8, 0); P('fancy_picture_frame_02', 5.105, 8.25 - .55, 1.5, 90); P('ceiling_fan', 7.1, 8.9, H - .52, 20)
    # Bibliothek
    for x in (9.85, 10.88): P('Shelf_01', x, 10.92, 0, 0)
    P('vintage_cabinet_01', 13.45, 7.45 + .4, 0, -90) if False else P('vintage_cabinet_01', 9.68, 9.75, 0, 90); P('sofa_02', 11.7, 9.4, .014, 0); P('CoffeeTable_01' if False else 'modern_coffee_table_01', 11.7, 8.45, .014, 90); P('GreenChair_01', 13.3, 8.3, 0, -100); P('ClassicConsole_01', 13.0 - .3, 7.0, 0, 180); P('marble_bust_01', 12.75, 7.02, .95, 170); P('vintage_grandfather_clock_01', 13.4, 10.75, 0, -45); P('brass_vase_01', 13.35, 7.15, 0, 0); P('bull_head', 11.55, 8.5, .404, 200)
    P('potted_plant_02', 12.3, 10.72, 0, 50); P('Chandelier_01', 11.7, 8.9, H - .8, 45); P('ornate_mirror_01', 12.75, 6.72, 1.25, 180); P('mid_century_lounge_chair', 10.3, 7.35, 0, 150); P('wooden_candlestick', 12.35, 7.05, .95, 0)
    regale = [(5.55, 7.1, 180), (5.27, 10.5, 90), (9.85, 10.92, 0), (10.88, 10.92, 0)]       # Regalfuellung
    fach = [.07, .41, .75, 1.09, 1.43, 1.75]; klein = ['ceramic_vase_01', 'ceramic_vase_04', 'wooden_bowl_01', 'potted_plant_04', 'alarm_clock_01', 'horse_statue_01', 'brass_vase_02', 'standing_picture_frame_02', 'jug_01']
    M.regal = dict(regale=regale, fach=fach, klein=klein)
    for x, y, r in regale:
        c, s_ = math.cos(math.radians(r)), math.sin(math.radians(r))
        for k, z in enumerate(fach[:5]):
            o = R.uniform(-.12, .12) if R.random() < .72 else None
            if o is not None: P('book_encyclopedia_set_01', x + c * (o - .12) + s_ * .02, y + s_ * (o - .12), z, r)
            else: P(R.choice(klein[:6]), x - .2 * c, y - .2 * s_, z, r + R.uniform(-30, 30))
            if R.random() < .6: P(R.choice([k2 for k2 in klein if k2 not in ('brass_vase_02', 'wooden_bowl_01')]), x + c * .33, y + s_ * .33, z, r + R.uniform(-25, 25))
    # ---------------------------------------------------------------- Licht
    M.sky = prepare_sky('belfast_farmhouse', roll=ROLL, sun_clamp=40); M.sky['gain'] = 1.35; M.sun = dict(dir=M.sky['dir'], E=M.sky['E'] * .8 if max(M.sky['E']) > .5 else [5, 4.4, 3.6]); w = (1, .72, .45)
    M.lamp('point', (3.2, 2.9, 2.35), w, 56, r=.14); M.lamp('point', (11.2, 2.9, 2.35), w, 56, r=.14); M.lamp('point', (7.55, 3.3, 2.2), w, 60, r=.2); M.lamp('point', (2.45, 8.9, 2.35), w, 60, r=.2); M.lamp('point', (11.7, 8.9, 2.35), w, 68, r=.2); M.lamp('point', (7.1, 8.9, 2.55), w, 48, r=.1); M.lamp('point', (7.35, 10.4, 1.35), w, 16, r=.05)
    M.zone('Wohnen', (0, 0, 0), (9.6, Y1, H), (4.4, 2.6, 1.5)); M.zone('Kueche', (9.6, 0, 0), (X, Y1, H), (11.3, 4.4, 1.6)); M.zone('Schlafen', (0, Y1, 0), (5, Y2, H), (3.0, 8.0, 1.6)); M.zone('Arbeiten', (5, Y1, 0), (9.2, Y2, H), (7.3, 8.3, 1.6)); M.zone('Bibliothek', (9.2, Y1, 0), (X, Y2, H), (11.8, 7.8, 1.6))
    M.probe = dict(step=(.42, .42, .5), lo=(.05, .05, .08), hi=(X - .05, Y2 - .05, H - .08), inside=[(.14, .14, 0, X - .14, Y1 - .08, H), (.14, Y1 + .08, 0, 4.93, Y2 - .14, H), (5.07, Y1 + .08, 0, 9.13, Y2 - .14, H), (9.27, Y1 + .08, 0, X - .14, Y2 - .14, H)])
    M.spawn('hider', (6.3, 5.2, 0, 180), (2.2, 5.6, 0, 180), (9.6, 2.2, 0, 90), (12.6, 4.3, 0, 180), (7.2, 7.6, 0, 0), (3.2, 7.6, 0, 0), (10.6, 8.6, 0, 0), (6.1, .9, 0, 0)); M.spawn('seeker', (9.1, .8, 0, 0))
    M.extra = dict(exposure=2.3, ambience='haus', fog=0)
    return M
ROLL = 0
if __name__ == '__main__':
    M = make(); M.keep = 58; M.loose = {'modern_wooden_cabinet', 'dining_table', 'GothicBed_01', 'GothicCabinet_01', 'wooden_table_02', 'Shelf_01', 'vintage_cabinet_01'}; M.build(); q = float(sys.argv[2]) if len(sys.argv) > 2 else .2
    V = {'wohn': ((8.9, .9, 1.7), (2.5, 4.6, .9), 20), 'essen': ((.8, 5.6, 1.7), (9.5, 1.5, .9), 20), 'kueche': ((9.9, 5.9, 1.7), (12.8, .5, .9), 20), 'schlaf': ((4.5, 7.0, 1.7), (1.4, 10.8, .7), 18), 'arbeit': ((8.8, 7.4, 1.7), (5.8, 10.8, .9), 18), 'bib': ((13.4, 7.2, 1.7), (9.9, 10.4, .9), 18), 'plan': ((7, 5.6, 13), (7, 5.61, 0), 26)}
    if sys.argv[1] == 'prev': M.preview({k: v for k, v in V.items() if len(sys.argv) < 4 or k in sys.argv[3].split(',')}, 800, 450, int(q))
    else: M.bake(q)
