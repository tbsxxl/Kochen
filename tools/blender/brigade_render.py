# Brigade – Kopfbild als Cycles-Render (Dez. 2026, Besitzer: „hochwertig, wie die Insel“). Ein Küchenpass im Service: Edelstahl-Ablage unter
# warmen Wärmelampen, Bonschiene mit Bestellzetteln, dahinter die Linie mit dampfenden Töpfen vor weißen Metro-Fliesen, vorn Mise en place in
# Deli-Bechern mit Malerband-Etiketten, Brett mit Zitrone/Limette/Zwiebel und Messer (frei nach einer Restaurantküche – keine Figuren, Namen, Logos).
# Fliesen „Long White Tiles“, Boden „Anti Skid Tiles“ (4K); Töpfe „Brass Pot 01“, „Pot Enamel 01“, Pfanne „Brass Pan 01“, Brett, Zitrone, Limette,
# Zwiebel, Ingwer, Holzlöffel, Messer, Ölkanister, Holzschale, Lampen „Hanging Industrial Lamp“ (Scans, 4K) – alles Poly Haven, CC0.
# Aufruf: python tools/blender/brigade_render.py <asset-ordner mit t/ und m/> <ausgabe.png> [breite höhe samples]
import bpy, bmesh, math, os, random, sys
from mathutils import Vector, noise

A = sys.argv[1]; OUT = sys.argv[2]; T = A + "/t"; M = A + "/m"
W = int(sys.argv[3]) if len(sys.argv) > 3 else 960; H = int(sys.argv[4]) if len(sys.argv) > 4 else 540
SAMPLES = int(sys.argv[5]) if len(sys.argv) > 5 else 64
random.seed(4)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

def mat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; return m, m.node_tree.nodes, m.node_tree.links
def bsdf(n): return n["Principled BSDF"]
def link(o): sc.collection.objects.link(o); return o
def img(n, path, cs="sRGB"):
    t = n.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(path); t.image.colorspace_settings.name = cs; t.projection = "BOX"; t.projection_blend = .15; return t
def texmat(name, prefix, scale, tint=(1, 1, 1), nstr=1.0, rough_mul=1.0):
    m, n, l = mat(name); b = bsdf(n)
    tc = n.new("ShaderNodeTexCoord"); mp = n.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (scale, scale, scale); l.new(tc.outputs["Object"], mp.inputs["Vector"])
    d = img(n, f"{T}/{prefix}_diff.jpg"); r = img(n, f"{T}/{prefix}_rough.jpg", "Non-Color"); nn = img(n, f"{T}/{prefix}_nor.jpg", "Non-Color")
    for t in (d, r, nn): l.new(mp.outputs["Vector"], t.inputs["Vector"])
    ti = n.new("ShaderNodeMix"); ti.data_type = "RGBA"; ti.blend_type = "MULTIPLY"; ti.inputs["Factor"].default_value = 1; ti.inputs["B"].default_value = tint + (1,)
    l.new(d.outputs["Color"], ti.inputs["A"]); l.new(ti.outputs["Result"], b.inputs["Base Color"])
    rm = n.new("ShaderNodeMath"); rm.operation = "MULTIPLY"; rm.inputs[1].default_value = rough_mul; l.new(r.outputs["Color"], rm.inputs[0]); l.new(rm.outputs["Value"], b.inputs["Roughness"])
    nm = n.new("ShaderNodeNormalMap"); nm.inputs["Strength"].default_value = nstr; l.new(nn.outputs["Color"], nm.inputs["Color"]); l.new(nm.outputs["Normal"], b.inputs["Normal"])
    return m
def box(loc, size, matl, bev=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc); o = bpy.context.object; o.scale = size; bpy.ops.object.transform_apply(scale=True)
    if bev: b_ = o.modifiers.new("b", "BEVEL"); b_.width = bev; b_.segments = 3
    o.data.materials.append(matl); return o
def gltf(path):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    for o in new: o.hide_render = True; o.hide_viewport = True
    return [o for o in new if o.type == "MESH"]
def put(objs, loc, rz=0.0, s=1.0, rx=0.0):
    root = link(bpy.data.objects.new("grp", None))
    for o in objs:
        c = o.copy(); c.hide_render = False; c.hide_viewport = False; c.parent = None; c.matrix_world = o.matrix_world.copy(); link(c); c.parent = root
    root.location = loc; root.rotation_euler = (rx, 0, rz); root.scale = (s, s, s); return root

# ---------- Edelstahl (gebürstet: Rauheit in Längsrichtung gestreckt, feine Kratzer) ----------
steel, ns, ls = mat("steel"); bs = bsdf(ns); bs.inputs["Metallic"].default_value = 1; bs.inputs["Base Color"].default_value = (.62, .63, .64, 1)
tcs = ns.new("ShaderNodeTexCoord"); mps = ns.new("ShaderNodeMapping"); mps.inputs["Scale"].default_value = (2, 260, 2); ls.new(tcs.outputs["Object"], mps.inputs["Vector"])
brn = ns.new("ShaderNodeTexNoise"); brn.inputs["Scale"].default_value = 3; brn.inputs["Detail"].default_value = 6; ls.new(mps.outputs["Vector"], brn.inputs["Vector"])
brr = ns.new("ShaderNodeMapRange"); brr.inputs["To Min"].default_value = .16; brr.inputs["To Max"].default_value = .32; ls.new(brn.outputs["Fac"], brr.inputs["Value"])
smd = ns.new("ShaderNodeTexNoise"); smd.inputs["Scale"].default_value = 2.5; smd.inputs["Detail"].default_value = 8; ls.new(tcs.outputs["Object"], smd.inputs["Vector"])
smr = ns.new("ShaderNodeMapRange"); smr.inputs["From Min"].default_value = .45; smr.inputs["From Max"].default_value = .7; smr.inputs["To Max"].default_value = .18; ls.new(smd.outputs["Fac"], smr.inputs["Value"])
rsum = ns.new("ShaderNodeMath"); rsum.operation = "ADD"; ls.new(brr.outputs["Result"], rsum.inputs[0]); ls.new(smr.outputs["Result"], rsum.inputs[1]); ls.new(rsum.outputs["Value"], bs.inputs["Roughness"])
bs.inputs["Anisotropic"].default_value = .6
sbp = ns.new("ShaderNodeBump"); sbp.inputs["Strength"].default_value = .08; sbp.inputs["Distance"].default_value = .0005; ls.new(brn.outputs["Fac"], sbp.inputs["Height"]); ls.new(sbp.outputs["Normal"], bs.inputs["Normal"])

# ---------- Raum ----------
tiles = texmat("tiles", "long_white_tiles", .9, (.92, .92, .9), 1.0, .6)
floorM = texmat("floor", "anti_skid_tiles", .7, (.5, .48, .46), 1.0)
box((0, 3.4, 1.6), (9, .1, 3.2), tiles)                                 # Fliesenwand hinter der Linie
box((-4.5, 1.6, 1.6), (.1, 4, 3.2), tiles); box((4.5, 1.6, 1.6), (.1, 4, 3.2), tiles)
box((0, 1.0, -.01), (9, 8, .02), floorM)
# Pass (vorn): Edelstahlplatte mit aufgekanteter Rückseite, Unterbau, Fach darunter
PZ = .95
box((0, 0, PZ - .02), (4.4, .75, .04), steel, .004)
box((0, .38, PZ + .03), (4.4, .03, .1), steel, .003)
box((0, 0, .46), (4.3, .72, .9), steel, .003)
box((0, -.37, .5), (4.3, .02, .02), steel)
# Bonschiene über der Vorderkante
box((0, -.32, 1.32), (4.2, .05, .03), steel, .004)
# Linie dahinter: Herdblock, Arbeitsplatte, Bord
box((0, 2.3, .45), (8, 1.1, .9), steel, .004)
box((0, 2.3, .92), (8, 1.12, .04), steel, .004)
grate, ng_, lg_ = mat("grate"); bsdf(ng_).inputs["Base Color"].default_value = (.02, .02, .02, 1); bsdf(ng_).inputs["Roughness"].default_value = .6; bsdf(ng_).inputs["Metallic"].default_value = .5
for k in range(6):
    x = -2.9 + k * 1.15
    bpy.ops.mesh.primitive_torus_add(major_radius=.14, minor_radius=.012, location=(x, 2.25, .955)); bpy.context.object.data.materials.append(grate)
    box((x, 2.25, .95), (.5, .5, .015), grate)
box((0, 3.2, 1.75), (8, .4, .04), steel, .004)                          # Bord an der Wand
box((0, 3.25, 2.35), (8, .3, .04), steel, .004)

# ---------- Wärmelampen über dem Pass ----------
lamp = gltf(M + "/hanging_industrial_lamp/model.gltf")
bulbM, nb_, lb_ = mat("bulb"); nb_.remove(nb_["Principled BSDF"]); eb = nb_.new("ShaderNodeEmission"); eb.inputs["Color"].default_value = (1, .55, .22, 1); eb.inputs["Strength"].default_value = 40
lb_.new(eb.outputs[0], nb_["Material Output"].inputs["Surface"])
for k in range(4):
    x = -1.65 + k * 1.1
    put(lamp, (x, .05, 2.95), 0, .55)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.05, location=(x, .05, 2.95 - 1.3 * .55 + .04)); bpy.context.object.data.materials.append(bulbM)
    li = bpy.data.lights.new("heat", "SPOT"); li.energy = 320; li.color = (1, .55, .27); li.spot_size = math.radians(80); li.spot_blend = .8; li.shadow_soft_size = .1
    o = link(bpy.data.objects.new("heat", li)); o.location = (x, .05, 2.95 - 1.3 * .55); o.rotation_euler = (0, 0, 0)
# kühles Deckenlicht der Küche (Leuchtstoffröhren), weich von oben hinten
for x in (-2.5, 0, 2.5):
    li = bpy.data.lights.new("tube", "AREA"); li.shape = "RECTANGLE"; li.size = 1.4; li.size_y = .2; li.energy = 45; li.color = (.82, .9, 1.0)
    o = link(bpy.data.objects.new("tube", li)); o.location = (x, 2.2, 3.1)

# ---------- Töpfe auf dem Herd, Dampf ----------
pot = gltf(M + "/brass_pot_01/model.gltf"); enamel = gltf(M + "/pot_enamel_01/model.gltf"); pan = gltf(M + "/brass_pan_01/model.gltf")
put(enamel, (-1.75, 2.25, .965), .4, 1.25); put(pot, (-.6, 2.25, .965), 1.1, 1.3); put(pan, (.55, 2.2, .965), 2.3, 1.1); put(pot, (1.7, 2.25, .965), 2.9, 1.1)
put(pot, (-2.6, 3.2, 1.77), .3, 1.0); put(enamel, (2.4, 3.2, 1.77), 1.9, 1.0); put(pan, (-1.2, 3.25, 2.37), 0, .9)
steamM, nst, lst = mat("steam"); nst.remove(nst["Principled BSDF"]); vs = nst.new("ShaderNodeVolumePrincipled"); vs.inputs["Color"].default_value = (.95, .95, .95, 1)
tcv = nst.new("ShaderNodeTexCoord"); nv = nst.new("ShaderNodeTexNoise"); nv.inputs["Scale"].default_value = 4; nv.inputs["Detail"].default_value = 8; lst.new(tcv.outputs["Generated"], nv.inputs["Vector"])
sz = nst.new("ShaderNodeSeparateXYZ"); lst.new(tcv.outputs["Generated"], sz.inputs["Vector"])
fade = nst.new("ShaderNodeMapRange"); fade.inputs["From Min"].default_value = 0; fade.inputs["From Max"].default_value = 1; fade.inputs["To Min"].default_value = 1; fade.inputs["To Max"].default_value = 0; lst.new(sz.outputs["Z"], fade.inputs["Value"])
nr = nst.new("ShaderNodeMapRange"); nr.inputs["From Min"].default_value = .45; nr.inputs["From Max"].default_value = .7; lst.new(nv.outputs["Fac"], nr.inputs["Value"])
d1 = nst.new("ShaderNodeMath"); d1.operation = "MULTIPLY"; lst.new(fade.outputs["Result"], d1.inputs[0]); lst.new(nr.outputs["Result"], d1.inputs[1])
d2 = nst.new("ShaderNodeMath"); d2.operation = "MULTIPLY"; d2.inputs[1].default_value = 2.5; lst.new(d1.outputs["Value"], d2.inputs[0]); lst.new(d2.outputs["Value"], vs.inputs["Density"])
lst.new(vs.outputs[0], nst["Material Output"].inputs["Volume"])
for x in (-1.75, -.6, 1.7):
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=.22, depth=1.1, location=(x, 2.25, 1.85)); o = bpy.context.object; o.data.materials.append(steamM); o.visible_shadow = False

# ---------- Bestellzettel an der Schiene ----------
# Bonpapier als erzeugtes Bild: Kopfzeile, Zeilen mit Menge und Gericht (Striche statt Schrift), Trennlinie, unten Uhrzeit
import numpy as np
def ticket_img(seed):
    r = np.random.RandomState(seed); Wt, Ht = 256, 600
    a = np.ones((Ht, Wt, 4), np.float32); a[..., 0] *= .95; a[..., 1] *= .94; a[..., 2] *= .9
    def bar(y, x0, x1, h=7): a[Ht - y - h:Ht - y, x0:x1, :3] = .08
    bar(30, 30, 226, 14); y = 70
    for i in range(r.randint(4, 8)):
        bar(y, 24, 40); bar(y, 56, 56 + r.randint(60, 170)); y += 30
        if r.rand() < .4: bar(y, 70, 70 + r.randint(40, 110), 5); y += 24
    a[Ht - y - 3:Ht - y, 20:236, :3] = .2; bar(y + 22, 24, 120); bar(y + 22, 170, 230)
    im = bpy.data.images.new("ticket%d" % seed, Wt, Ht, alpha=True); im.pixels.foreach_set(a.ravel()); return im
TICKETS = []
for k in range(4):
    tm, ntk, ltk = mat("ticket%d" % k); btk = bsdf(ntk); btk.inputs["Roughness"].default_value = .7; btk.inputs["Subsurface Weight"].default_value = .1
    ti_ = ntk.new("ShaderNodeTexImage"); ti_.image = ticket_img(k + 1); ltk.new(ti_.outputs["Color"], btk.inputs["Base Color"]); TICKETS.append(tm)
for k in range(11):
    x = -1.9 + k * .37 + random.uniform(-.04, .04)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(x, -.315, 1.2)); o = bpy.context.object; o.scale = (.085, .2, 1); o.rotation_euler = (math.radians(90), random.uniform(-.06, .06), random.uniform(-.08, .08))
    sb = o.modifiers.new("b", "SIMPLE_DEFORM"); sb.deform_method = "BEND"; sb.angle = random.uniform(-.4, .4); sb.deform_axis = "X"
    o.data.materials.append(TICKETS[k % 4])

# ---------- Mise en place vorn auf dem Pass ----------
tub, ntb, ltb = mat("tub"); btb = bsdf(ntb); btb.inputs["Base Color"].default_value = (.95, .95, .95, 1); btb.inputs["Transmission Weight"].default_value = .9; btb.inputs["Roughness"].default_value = .25; btb.inputs["IOR"].default_value = 1.45
tape, ntp, ltp = mat("tape"); btp = bsdf(ntp); btp.inputs["Base Color"].default_value = (.12, .32, .7, 1); btp.inputs["Roughness"].default_value = .6
fillcols = [(.55, .08, .04), (.15, .35, .06), (.85, .62, .12), (.6, .2, .05), (.9, .85, .7)]
for k, x in enumerate((-1.15, -.97, -.79, .72, .9, 1.08)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=.075, depth=.1, location=(x, .2, PZ + .05)); t_ = bpy.context.object; t_.data.materials.append(tub)
    sol = t_.modifiers.new("s", "SOLIDIFY"); sol.thickness = .002
    fm, nfm, lfm = mat("fill%d" % k); bf = bsdf(nfm); bf.inputs["Base Color"].default_value = fillcols[k % len(fillcols)] + (1,); bf.inputs["Roughness"].default_value = .5
    fz_ = nfm.new("ShaderNodeTexNoise"); fz_.inputs["Scale"].default_value = 60; fbp = nfm.new("ShaderNodeBump"); fbp.inputs["Strength"].default_value = .6; lfm.new(fz_.outputs["Fac"], fbp.inputs["Height"]); lfm.new(fbp.outputs["Normal"], bf.inputs["Normal"])
    bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=.071, depth=.07, location=(x, .2, PZ + .04)); bpy.context.object.data.materials.append(fm)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, .2 - .076, PZ + .075)); tp = bpy.context.object; tp.scale = (.07, .002, .022); tp.data.materials.append(tape)
board = gltf(M + "/wooden_cutting_board/model.gltf"); lemon = gltf(M + "/lemon/model.gltf"); lime = gltf(M + "/food_lime_01/model.gltf"); onion = gltf(M + "/yellow_onion/model.gltf")
ginger = gltf(M + "/food_ginger_01/model.gltf"); spoon = gltf(M + "/wooden_spoon/model.gltf"); knife = gltf(M + "/fish_knife/model.gltf"); oil = gltf(M + "/oil_tin/model.gltf"); bowl = gltf(M + "/wooden_bowl_01/model.gltf")
put(board, (-.1, .02, PZ), .12, 1.6)
put(lemon, (-.35, .05, PZ + .055), .3, 1, math.pi / 2); put(lemon, (-.22, -.06, PZ + .055), 1.4, 1, math.pi / 2); put(lime, (.12, .08, PZ + .025), .8); put(lime, (.22, -.02, PZ + .025), 2.0)
put(onion, (.42, .1, PZ + .02), .5); put(knife, (.05, -.12, PZ + .03), .2, 1.0, math.pi / 2)
put(ginger, (.75, .05, PZ + .03), 1.1, .22, math.pi / 2); put(oil, (-.8, .22, PZ), .4); put(bowl, (.95, .2, PZ), 0)
put(spoon, (-.6, -.05, PZ + .01), 2.5)
# Tuch über der Vorderkante (Küchenhandtuch, weiß mit blauem Streifen)
towel, ntw, ltw = mat("towel"); btw = bsdf(ntw); btw.inputs["Roughness"].default_value = .9; btw.inputs["Sheen Weight"].default_value = .5
tcw = ntw.new("ShaderNodeTexCoord"); sw = ntw.new("ShaderNodeSeparateXYZ"); ltw.new(tcw.outputs["UV"], sw.inputs["Vector"])
st1 = ntw.new("ShaderNodeMath"); st1.operation = "PINGPONG"; st1.inputs[1].default_value = .5; ltw.new(sw.outputs["X"], st1.inputs[0])
st2 = ntw.new("ShaderNodeMath"); st2.operation = "GREATER_THAN"; st2.inputs[1].default_value = .42; ltw.new(st1.outputs["Value"], st2.inputs[0])
twc = ntw.new("ShaderNodeMix"); twc.data_type = "RGBA"; twc.inputs["A"].default_value = (.9, .9, .88, 1); twc.inputs["B"].default_value = (.1, .2, .5, 1); ltw.new(st2.outputs["Value"], twc.inputs["Factor"]); ltw.new(twc.outputs["Result"], btw.inputs["Base Color"])
bpy.ops.mesh.primitive_grid_add(x_subdivisions=30, y_subdivisions=40, size=1, location=(1.55, -.3, PZ)); tw = bpy.context.object; tw.scale = (.32, .55, 1); bpy.ops.object.transform_apply(scale=True)
bm = bmesh.new(); bm.from_mesh(tw.data)
for v in bm.verts:
    y = v.co.y
    if y < 0: v.co.z = y * 1.4; v.co.y = -.02 + .02 * math.sin(v.co.x * 30)        # hängt über die Kante
    v.co.z += .006 * noise.noise(v.co * 25)
bm.to_mesh(tw.data); bm.free(); tw.data.materials.append(towel); [setattr(p, "use_smooth", True) for p in tw.data.polygons]
tw.modifiers.new("s", "SOLIDIFY").thickness = .004

# Teller-Stapel und Quetschflaschen auf dem Bord, Hotelpfannen auf der Linie
plateM, npl, lpl = mat("plate"); bpl = bsdf(npl); bpl.inputs["Base Color"].default_value = (.92, .92, .9, 1); bpl.inputs["Roughness"].default_value = .08; bpl.inputs["Coat Weight"].default_value = .5
for k, x in enumerate((-3.2, -1.9, -.4, 1.1, 3.0)):
    for j in range(random.randint(6, 12)):
        bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=.14, depth=.018, location=(x, 3.2, 1.78 + j * .02)); bpy.context.object.data.materials.append(plateM)
sq, nsq, lsq = mat("squeeze"); bsq = bsdf(nsq); bsq.inputs["Base Color"].default_value = (.95, .95, .92, 1); bsq.inputs["Transmission Weight"].default_value = .5; bsq.inputs["Roughness"].default_value = .3
for k in range(9):
    x = -2.6 + k * .62
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=.03, depth=.2, location=(x, 1.85, 1.05)); bpy.context.object.data.materials.append(sq)
    bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=.03, radius2=.004, depth=.06, location=(x, 1.85, 1.18)); bpy.context.object.data.materials.append(sq)
for x in (-2.2, -1.5, 2.6, 3.3):
    box((x, 1.95, .96), (.5, .3, .1), steel, .004)
# weiches Licht von vorn (Raum hinter der Kamera), damit Zettel und Brett nicht absaufen
li = bpy.data.lights.new("front", "AREA"); li.shape = "RECTANGLE"; li.size = 3; li.size_y = 1.2; li.energy = 22; li.color = (1, .92, .85)
o = link(bpy.data.objects.new("front", li)); o.location = (0, -2.6, 2.2); o.rotation_euler = (math.radians(65), 0, 0)

# ---------- Welt, Kamera, Rendern ----------
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs["Color"].default_value = (.02, .022, .025, 1)
cam = bpy.data.cameras.new("cam"); cam.lens = float(os.environ.get("BG_LENS", "35")); cam.dof.use_dof = True; cam.dof.aperture_fstop = float(os.environ.get("BG_F", "2.8"))
co = link(bpy.data.objects.new("cam", cam)); sc.camera = co
co.location = Vector((1.35, -1.25, 1.42)); tgt = Vector((-.7, 2.2, 1.0)); co.rotation_euler = (tgt - co.location).to_track_quat("-Z", "Y").to_euler()
cam.dof.focus_distance = 1.75
if os.environ.get("BG_BORDER"):
    bx = [float(v) for v in os.environ["BG_BORDER"].split(",")]; sc.render.use_border = True; sc.render.use_crop_to_border = True
    sc.render.border_min_x, sc.render.border_max_x, sc.render.border_min_y, sc.render.border_max_y = bx
sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True; sc.cycles.denoiser = "OPENIMAGEDENOISE"
sc.cycles.max_bounces = 8; sc.cycles.transmission_bounces = 8; sc.cycles.volume_bounces = 1; sc.cycles.use_adaptive_sampling = True; sc.cycles.use_auto_tile = True; sc.cycles.tile_size = 1024
sc.render.resolution_x = W; sc.render.resolution_y = H; sc.render.resolution_percentage = 100
sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - Medium High Contrast"; sc.view_settings.exposure = float(os.environ.get("BG_EXP", "-0.2"))
sc.use_nodes = True; nt = sc.node_tree; rl = nt.nodes["Render Layers"]; comp = nt.nodes["Composite"]
gl_ = nt.nodes.new("CompositorNodeGlare"); gl_.glare_type = "FOG_GLOW"; gl_.quality = "HIGH"; gl_.threshold = 1.5; gl_.size = 7; gl_.mix = -.4
nt.links.new(rl.outputs["Image"], gl_.inputs["Image"]); nt.links.new(gl_.outputs["Image"], comp.inputs["Image"])
sc.render.filepath = OUT; sc.render.image_settings.file_format = "PNG"
ANIM = int(os.environ.get("BG_ANIM", "0"))   # > 0: Einzelbilder; Dampf steigt auf – zwei Rauschschichten, um eine Periode versetzt und überblendet (nahtlos)
if ANIM:
    V = Vector((0, 0, -.7))                                   # Rauschen wandert nach unten = Dampf steigt
    m1 = nst.new("ShaderNodeMapping"); m2 = nst.new("ShaderNodeMapping"); n2 = nst.new("ShaderNodeTexNoise")
    for k_ in ("Scale", "Detail"): n2.inputs[k_].default_value = nv.inputs[k_].default_value
    lst.new(tcv.outputs["Generated"], m1.inputs["Vector"]); lst.new(tcv.outputs["Generated"], m2.inputs["Vector"])
    lst.new(m1.outputs["Vector"], nv.inputs["Vector"]); lst.new(m2.outputs["Vector"], n2.inputs["Vector"])
    mix = nst.new("ShaderNodeMix"); mix.data_type = "FLOAT"
    lst.new(nv.outputs["Fac"], mix.inputs[2]); lst.new(n2.outputs["Fac"], mix.inputs[3]); ctr = nst.new("ShaderNodeMapRange"); ctr.clamp = False; ctr.inputs["From Min"].default_value = .5; ctr.inputs["To Min"].default_value = .5   # Kontrast ausgleichen, sonst wird der Dampf in der Mitte dünner
    lst.new(mix.outputs[0], ctr.inputs["Value"]); lst.new(ctr.outputs["Result"], nr.inputs["Value"]); ctr.inputs["To Max"].default_value = 1
    for f in range(1, ANIM + 2):
        k = (f - 1) / ANIM
        m1.inputs["Location"].default_value = V * k; m2.inputs["Location"].default_value = V * (k - 1); mix.inputs[0].default_value = k
        ctr.inputs["From Max"].default_value = .5 + .5 * math.sqrt((1 - k) ** 2 + k ** 2)      # Mischung zweier Rauschen hat um diesen Faktor weniger Streuung
        for sock in (m1.inputs["Location"], m2.inputs["Location"], mix.inputs[0], ctr.inputs["From Max"]): sock.keyframe_insert("default_value", frame=f)
    for fc in steamM.node_tree.animation_data.action.fcurves:
        for kp in fc.keyframe_points: kp.interpolation = "LINEAR"
    sc.render.fps = 24; sc.frame_start = int(os.environ.get("BG_ANIM_FROM", "1")); sc.frame_end = int(os.environ.get("BG_ANIM_TO", ANIM))
    sc.render.use_persistent_data = True; sc.render.filepath = OUT.replace(".png", "_"); bpy.ops.render.render(animation=True)
else:
    bpy.ops.render.render(write_still=True)
print("FERTIG", OUT)
