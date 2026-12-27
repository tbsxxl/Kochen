# Zauberschule – Kopfbild als Cycles-Render (Dez. 2026, Besitzer: „hochwertig, wie die Insel“). Eine hohe Halle bei Nacht: Sternenhimmel als Decke,
# Hunderte schwebende Kerzen, vier lange Tafeln mit Messingkelchen, Holztellern und Obst, Spitzbogenfenster mit Bleiglas, ein erhöhter Tisch am Ende.
# Frei nach einer Zaubererschule – keine Figuren, Wappen, Namen oder Original-Bauten.
# Stein „Medieval Blocks 02“, Boden „Monastery Stone Floor“, Tafeln „Wood Table Large“, Bänke „Dark Wood“ (4K); Kelche „Brass Goblets“, Teller „Carved Wooden
# Plate“, Krug „Jug 01“, Äpfel/Granatäpfel, Kerzenleuchter „Brass Candleholders“ (Scans, 4K) – alles Poly Haven, CC0.
# Aufruf: python tools/blender/zauberschule_render.py <asset-ordner mit t/ und m/> <ausgabe.png> [breite höhe samples]
import bpy, bmesh, math, os, random, sys
from mathutils import Vector, Matrix, noise

A = sys.argv[1]; OUT = sys.argv[2]; T = A + "/t"; M = A + "/m"
W = int(sys.argv[3]) if len(sys.argv) > 3 else 960; H = int(sys.argv[4]) if len(sys.argv) > 4 else 540
SAMPLES = int(sys.argv[5]) if len(sys.argv) > 5 else 64
random.seed(5)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

def mat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; return m, m.node_tree.nodes, m.node_tree.links
def bsdf(n): return n["Principled BSDF"]
def link(o): sc.collection.objects.link(o); return o
def img(n, path, cs="sRGB"):
    t = n.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(path); t.image.colorspace_settings.name = cs; t.projection = "BOX"; t.projection_blend = .2; return t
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
def box(loc, size, matl, rz=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc); o = bpy.context.object; o.scale = size; o.rotation_euler = (0, 0, rz)
    bpy.ops.object.transform_apply(scale=True); o.data.materials.append(matl); return o
def gltf(path):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    for o in new: o.hide_render = True; o.hide_viewport = True
    return [o for o in new if o.type == "MESH"]
def put(objs, loc, rz=0.0, s=1.0):
    """Kopie eines Scans (alle Teile mit gemeinsamer Lage) an loc setzen."""
    root = link(bpy.data.objects.new("grp", None))
    for o in objs:
        c = o.copy(); c.hide_render = False; c.hide_viewport = False; c.parent = None; c.matrix_world = o.matrix_world.copy(); link(c); c.parent = root
    root.location = loc; root.rotation_euler = (0, 0, rz); root.scale = (s, s, s); return root

# ---------- Verzauberte Decke: Nachthimmel mit Sternen und Schleierwolken ----------
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; wn = w.node_tree.nodes; wl = w.node_tree.links
tc = wn.new("ShaderNodeTexCoord"); sep = wn.new("ShaderNodeSeparateXYZ"); wl.new(tc.outputs["Generated"], sep.inputs["Vector"])
grad = wn.new("ShaderNodeValToRGB"); grad.color_ramp.elements[0].color = (.006, .012, .04, 1); grad.color_ramp.elements[1].color = (.0015, .003, .012, 1)
wl.new(sep.outputs["Z"], grad.inputs["Fac"])
vor = wn.new("ShaderNodeTexVoronoi"); vor.inputs["Scale"].default_value = 420; vor.feature = "F1"; wl.new(tc.outputs["Generated"], vor.inputs["Vector"])
st = wn.new("ShaderNodeMapRange"); st.inputs["From Min"].default_value = .06; st.inputs["From Max"].default_value = .0; wl.new(vor.outputs["Distance"], st.inputs["Value"])
bri = wn.new("ShaderNodeMath"); bri.operation = "POWER"; bri.inputs[1].default_value = 6; wl.new(st.outputs["Result"], bri.inputs[0])
rnd_ = wn.new("ShaderNodeMath"); rnd_.operation = "MULTIPLY"; wl.new(bri.outputs["Value"], rnd_.inputs[0]); wl.new(vor.outputs["Color"], rnd_.inputs[1])   # nicht jeder Punkt ist ein heller Stern
s3 = wn.new("ShaderNodeMath"); s3.operation = "MULTIPLY"; s3.inputs[1].default_value = 9; wl.new(rnd_.outputs["Value"], s3.inputs[0])
cl = wn.new("ShaderNodeTexNoise"); cl.inputs["Scale"].default_value = 3; cl.inputs["Detail"].default_value = 10; cl.inputs["Roughness"].default_value = .62; wl.new(tc.outputs["Generated"], cl.inputs["Vector"])
clr = wn.new("ShaderNodeMapRange"); clr.inputs["From Min"].default_value = .5; clr.inputs["From Max"].default_value = .75; clr.inputs["To Max"].default_value = .05; wl.new(cl.outputs["Fac"], clr.inputs["Value"])
cc = wn.new("ShaderNodeCombineColor"); wl.new(clr.outputs["Result"], cc.inputs[0]); wl.new(clr.outputs["Result"], cc.inputs[1]); cc2 = wn.new("ShaderNodeMath"); cc2.operation = "MULTIPLY"; cc2.inputs[1].default_value = 1.6; wl.new(clr.outputs["Result"], cc2.inputs[0]); wl.new(cc2.outputs["Value"], cc.inputs[2])
a1 = wn.new("ShaderNodeMix"); a1.data_type = "RGBA"; a1.blend_type = "ADD"; a1.inputs["Factor"].default_value = 1; wl.new(grad.outputs["Color"], a1.inputs["A"]); wl.new(cc.outputs["Color"], a1.inputs["B"])
scol = wn.new("ShaderNodeCombineColor"); [wl.new(s3.outputs["Value"], scol.inputs[i]) for i in range(3)]
a2 = wn.new("ShaderNodeMix"); a2.data_type = "RGBA"; a2.blend_type = "ADD"; a2.inputs["Factor"].default_value = 1; wl.new(a1.outputs["Result"], a2.inputs["A"]); wl.new(scol.outputs["Color"], a2.inputs["B"])
wl.new(a2.outputs["Result"], wn["Background"].inputs["Color"]); wn["Background"].inputs["Strength"].default_value = 1

# ---------- Halle ----------
HW, HL, WH = 13.0, 70.0, 20.0           # halbe Breite, Länge, Wandhöhe
stone = texmat("stone", "medieval_blocks_02", .42, (.74, .69, .62), 1.2)
floorM = texmat("floor", "monastery_stone_floor", .22, (.7, .66, .6), 1.0, .8)
tableM = texmat("table", "wood_table_large", .5, (.75, .6, .48), .8, .7)
benchM = texmat("bench", "dark_wood", .6, (.8, .7, .6), .8)
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, HL / 2 - 4, 0)); fl = bpy.context.object; fl.scale = (HW * 2, HL + 8, 1); bpy.ops.object.transform_apply(scale=True); fl.data.materials.append(floorM)
# Spitzbogen-Umriss (Fenster) als Punktliste in der Wandebene: Breite w, Höhe h bis zur Spitze
def arch(wd, ht, n=24):
    """Spitzbogen als Umriss (gegen den Uhrzeigersinn): Fuß links, Fuß rechts, rechter Bogen hoch zur Spitze, linker Bogen hinunter."""
    r = wd * .8; c = wd / 2 - r; pm = math.acos(-c / r); sp = ht - r * math.sin(pm)
    right = [(c + r * math.cos(pm * k / n), sp + r * math.sin(pm * k / n)) for k in range(n + 1)]
    left = [(-x, z) for x, z in reversed(right[:-1])]
    return [(-wd / 2, 0), (wd / 2, 0)] + right + left
glassM, ng, lg = mat("glass"); ng.remove(ng["Principled BSDF"])
tcg = ng.new("ShaderNodeTexCoord"); vg = ng.new("ShaderNodeTexVoronoi"); vg.inputs["Scale"].default_value = 2.2; lg.new(tcg.outputs["Object"], vg.inputs["Vector"])
vge = ng.new("ShaderNodeTexVoronoi"); vge.feature = "DISTANCE_TO_EDGE"; vge.inputs["Scale"].default_value = 2.2; lg.new(tcg.outputs["Object"], vge.inputs["Vector"])
lead = ng.new("ShaderNodeMapRange"); lead.inputs["From Min"].default_value = .02; lead.inputs["From Max"].default_value = .05; lg.new(vge.outputs["Distance"], lead.inputs["Value"])
pal = ng.new("ShaderNodeValToRGB"); e = pal.color_ramp.elements; e[0].color = (.02, .06, .55, 1); e[1].color = (.6, .03, .05, 1)
e.new(.35).color = (.03, .25, .6, 1); e.new(.6).color = (.75, .45, .04, 1); e.new(.8).color = (.04, .38, .12, 1)
lg.new(vg.outputs["Color"], pal.inputs["Fac"])
emg = ng.new("ShaderNodeEmission"); emg.inputs["Strength"].default_value = 3.5; mul = ng.new("ShaderNodeMix"); mul.data_type = "RGBA"; mul.blend_type = "MULTIPLY"; mul.inputs["Factor"].default_value = 1
lg.new(pal.outputs["Color"], mul.inputs["A"]); lcol = ng.new("ShaderNodeCombineColor"); [lg.new(lead.outputs["Result"], lcol.inputs[i]) for i in range(3)]; lg.new(lcol.outputs["Color"], mul.inputs["B"])
lg.new(mul.outputs["Result"], emg.inputs["Color"]); lg.new(emg.outputs[0], ng["Material Output"].inputs["Surface"])
def wall(side):
    """Längswand mit Fensternischen: Wand als Netz mit Löchern, Fenster als Bleiglas dahinter."""
    xw = side * HW
    bm = bmesh.new()
    # Wand aus Streifen zwischen den Fenstern, Brüstung unten, Feld oben
    for i in range(9):
        y0 = -2 + i * 8
        for (ya, yb, za, zb) in ((y0, y0 + 2.6, 0, WH), (y0 + 2.6, y0 + 5.4, 0, 6.5), (y0 + 2.6, y0 + 5.4, 15.5, WH), (y0 + 5.4, y0 + 8, 0, WH)):
            vv = [bm.verts.new((xw, ya, za)), bm.verts.new((xw, yb, za)), bm.verts.new((xw, yb, zb)), bm.verts.new((xw, ya, zb))]
            bm.faces.new(vv if side < 0 else vv[::-1])
        # Spitzbogen: oberes Feld der Fensternische mit ausgeschnittenem Bogen (Füllung über dem Bogen)
        pts = arch(2.8, 9.0)
        top = [bm.verts.new((xw, y0 + 4.0 + px, 6.5 + pz)) for px, pz in pts[2:]]
        for k in range(len(top) - 1):
            a_, b_ = top[k], top[k + 1]
            c_ = bm.verts.new((xw, a_.co.y, 15.5)); d_ = bm.verts.new((xw, b_.co.y, 15.5))
            bm.faces.new((a_, b_, d_, c_) if side < 0 else (c_, d_, b_, a_))
        # Bleiglas
        g = bmesh.new()
        gv = [g.verts.new((xw + side * .35, y0 + 4.0 + px, 6.5 + pz)) for px, pz in pts]
        g.faces.new(gv); me = bpy.data.meshes.new("win"); g.to_mesh(me); g.free(); o = link(bpy.data.objects.new("win", me)); o.data.materials.append(glassM)
        # Laibung (Tiefe der Nische)
        box((xw + side * .18, y0 + 4.0 - 1.45, 9), (.36, .1, 5.2), stone); box((xw + side * .18, y0 + 4.0 + 1.45, 9), (.36, .1, 5.2), stone)
    me = bpy.data.meshes.new("wall"); bm.to_mesh(me); bm.free(); o = link(bpy.data.objects.new("wall", me)); o.data.materials.append(stone)
    sol = o.modifiers.new("s", "SOLIDIFY"); sol.thickness = .9; sol.offset = 1
    # Pfeiler zwischen den Fenstern mit Bündeldiensten
    for i in range(10):
        y = -2 + i * 8 - .0
        box((xw - side * .45, y, WH / 2), (.9, 1.4, WH), stone)
        for dx in (-.35, .35):
            bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=.16, depth=WH, location=(xw - side * .95, y + dx, WH / 2)); bpy.context.object.data.materials.append(stone)
    # Gesims oben
    box((xw - side * .6, HL / 2 - 4, WH + .3), (1.4, HL + 8, .6), stone)
wall(-1); wall(1)
# Stirnwand hinten mit großem Rundfenster (Rosette) und erhöhtem Podest
BACK = HL - 6
box((0, BACK + .5, WH / 2), (HW * 2 + 2, 1, WH), stone)
bpy.ops.mesh.primitive_circle_add(vertices=64, radius=4.2, fill_type="NGON", location=(0, BACK - .02, 13.5), rotation=(math.pi / 2, 0, 0)); ro = bpy.context.object; ro.data.materials.append(glassM)
bpy.ops.mesh.primitive_torus_add(major_radius=4.35, minor_radius=.28, location=(0, BACK - .1, 13.5), rotation=(math.pi / 2, 0, 0)); bpy.context.object.data.materials.append(stone)
box((0, BACK - 4, .45), (HW * 2, 8, .9), stone)                     # Podest

# ---------- Tafeln, Bänke, Gedeck ----------
gob = gltf(M + "/brass_goblets/model.gltf"); plate = gltf(M + "/carved_wooden_plate/model.gltf"); apple = gltf(M + "/food_apple_01/model.gltf")
jug = gltf(M + "/jug_01/model.gltf"); pome = gltf(M + "/food_pomegranate_01/model.gltf"); holder = gltf(M + "/brass_candleholders/model.gltf")
gob1 = [o for o in gob][:1] or gob
rr = random.Random(2)
TAB_Z = .78
for tx in (-7.6, -2.6, 2.6, 7.6):
    box((tx, 24, TAB_Z - .04), (1.6, 52, .08), tableM)
    for ly in range(6): box((tx, 0 + ly * 9.6, TAB_Z / 2 - .04), (1.3, .14, TAB_Z - .08), tableM)
    for bx_ in (-1.25, 1.25): box((tx + bx_, 24, .45), (.45, 52, .07), benchM); [box((tx + bx_, 0 + k * 8.6, .22), (.38, .12, .44), benchM) for k in range(7)]
    for k in range(40):
        y = -.5 + k * 1.25
        for sd in (-.45, .45):
            if rr.random() < .12: continue
            put(plate, (tx + sd, y + rr.uniform(-.05, .05), TAB_Z), rr.uniform(0, 6.3))
            put(gob1, (tx + sd * 1.35, y + .3, TAB_Z), rr.uniform(0, 6.3))
        if k % 3 == 1: put(jug, (tx + rr.uniform(-.1, .1), y + .6, TAB_Z), rr.uniform(0, 6.3))
        if k % 2 == 0:
            for j in range(rr.randint(2, 4)): put(rr.choice([apple, pome]), (tx + rr.uniform(-.18, .18), y + rr.uniform(-.3, .3), TAB_Z + .03), rr.uniform(0, 6.3))
        if k % 5 == 2: put(holder, (tx, y, TAB_Z), rr.uniform(0, 6.3), 1.0)
# Hoher Tisch auf dem Podest, quer
box((0, BACK - 4.5, .9 + TAB_Z - .04), (16, 1.6, .08), tableM)
for k in range(22):
    put(plate, (-7.5 + k * .72, BACK - 4.9, .9 + TAB_Z), rr.uniform(0, 6.3)); put(gob1, (-7.5 + k * .72, BACK - 4.3, .9 + TAB_Z), rr.uniform(0, 6.3))

# ---------- Schwebende Kerzen ----------
wax, nwx, lwx = mat("wax"); bwx = bsdf(nwx); bwx.inputs["Base Color"].default_value = (.92, .86, .72, 1); bwx.inputs["Subsurface Weight"].default_value = .6; bwx.inputs["Subsurface Radius"].default_value = (.4, .2, .1)
bwx.inputs["Roughness"].default_value = .4
flame, nfl, lfl = mat("flame"); nfl.remove(nfl["Principled BSDF"]); efl = nfl.new("ShaderNodeEmission"); efl.inputs["Color"].default_value = (1, .62, .25, 1); efl.inputs["Strength"].default_value = 60
lfl.new(efl.outputs[0], nfl["Material Output"].inputs["Surface"])
bmw = bmesh.new(); bmf = bmesh.new(); rk = random.Random(8)
N = int(os.environ.get("ZS_CANDLES", "420"))
for i in range(N):
    x = rk.uniform(-HW + 1.5, HW - 1.5); y = rk.uniform(-1, BACK - 3); z = rk.uniform(5.5, 15.5)
    hgt = rk.uniform(.22, .42); r = .028
    ring_b = [bmw.verts.new((x + math.cos(a / 8 * math.tau) * r, y + math.sin(a / 8 * math.tau) * r, z)) for a in range(8)]
    ring_t = [bmw.verts.new((x + math.cos(a / 8 * math.tau) * r, y + math.sin(a / 8 * math.tau) * r, z + hgt - (.012 if a % 3 == 0 else 0))) for a in range(8)]
    for a in range(8): bmw.faces.new((ring_b[a], ring_b[(a + 1) % 8], ring_t[(a + 1) % 8], ring_t[a]))
    bmw.faces.new(ring_t); bmw.faces.new(ring_b[::-1])
    # Flamme: kleiner Tropfen über dem Docht
    fz = z + hgt + .012; fr = .011; fh = .045
    tip = bmf.verts.new((x, y, fz + fh)); base = bmf.verts.new((x, y, fz - .004))
    mid = [bmf.verts.new((x + math.cos(a / 6 * math.tau) * fr, y + math.sin(a / 6 * math.tau) * fr, fz + fh * .25)) for a in range(6)]
    for a in range(6): bmf.faces.new((mid[a], mid[(a + 1) % 6], tip)); bmf.faces.new((mid[(a + 1) % 6], mid[a], base))
me = bpy.data.meshes.new("candles"); bmw.to_mesh(me); bmw.free(); cand = link(bpy.data.objects.new("candles", me)); cand.data.materials.append(wax)
me = bpy.data.meshes.new("flames"); bmf.to_mesh(me); bmf.free(); fla = link(bpy.data.objects.new("flames", me)); fla.data.materials.append(flame)
# Wärme der vielen Kerzen auf Tafeln und Wänden: breite, weiche Flächenlichter knapp unter der Kerzenwolke
for yy in range(0, int(BACK), 10):
    li = bpy.data.lights.new("warm", "AREA"); li.shape = "RECTANGLE"; li.size = HW * 1.8; li.size_y = 9; li.energy = float(os.environ.get("ZS_WARM", "450")); li.color = (1, .66, .36)
    o = link(bpy.data.objects.new("warm", li)); o.location = (0, yy + 4, 5.0); o.rotation_euler = (0, 0, 0)
    o.visible_camera = False
# Mondlicht durch die Fenster (kalt), von links oben
moon = bpy.data.lights.new("moon", "SUN"); moon.energy = .6; moon.color = (.55, .68, 1.0); moon.angle = math.radians(2)
mo = link(bpy.data.objects.new("moon", moon)); mo.rotation_euler = (math.radians(48), math.radians(-35), 0)

# ---------- Dunst (Lichthof um Kerzen, Strahlen der Fenster) ----------
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, HL / 2 - 4, WH / 2)); fog = bpy.context.object; fog.scale = (HW * 2, HL, WH)
fm, nfg, lfg = mat("haze"); nfg.remove(nfg["Principled BSDF"]); pv = nfg.new("ShaderNodeVolumePrincipled"); pv.inputs["Density"].default_value = float(os.environ.get("ZS_HAZE", ".0045"))
pv.inputs["Color"].default_value = (.9, .85, .8, 1); pv.inputs["Anisotropy"].default_value = .45; lfg.new(pv.outputs[0], nfg["Material Output"].inputs["Volume"]); fog.data.materials.append(fm)

# ---------- Kamera, Rendern ----------
cam = bpy.data.cameras.new("cam"); cam.lens = float(os.environ.get("ZS_LENS", "22")); cam.dof.use_dof = True; cam.dof.aperture_fstop = 5.6; cam.dof.focus_distance = 14
co = link(bpy.data.objects.new("cam", cam)); sc.camera = co
co.location = Vector((0.6, -6.5, 2.4)); tgt = Vector((0, BACK - 8, 7.5)); co.rotation_euler = (tgt - co.location).to_track_quat("-Z", "Y").to_euler()
if os.environ.get("ZS_BORDER"):
    bx = [float(v) for v in os.environ["ZS_BORDER"].split(",")]; sc.render.use_border = True; sc.render.use_crop_to_border = True
    sc.render.border_min_x, sc.render.border_max_x, sc.render.border_min_y, sc.render.border_max_y = bx
sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True; sc.cycles.denoiser = "OPENIMAGEDENOISE"
sc.cycles.max_bounces = 6; sc.cycles.volume_bounces = 1; sc.cycles.volume_step_rate = 3; sc.cycles.use_adaptive_sampling = True; sc.cycles.use_light_tree = True
sc.cycles.use_auto_tile = True; sc.cycles.tile_size = 1024
sc.render.resolution_x = W; sc.render.resolution_y = H; sc.render.resolution_percentage = 100
sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - Medium High Contrast"; sc.view_settings.exposure = float(os.environ.get("ZS_EXP", "-0.3"))
sc.use_nodes = True; nt = sc.node_tree; rl = nt.nodes["Render Layers"]; comp = nt.nodes["Composite"]
gl_ = nt.nodes.new("CompositorNodeGlare"); gl_.glare_type = "FOG_GLOW"; gl_.quality = "HIGH"; gl_.threshold = 1.2; gl_.size = 7; gl_.mix = -.3
nt.links.new(rl.outputs["Image"], gl_.inputs["Image"]); nt.links.new(gl_.outputs["Image"], comp.inputs["Image"])
sc.render.filepath = OUT; sc.render.image_settings.file_format = "PNG"
ANIM = int(os.environ.get("ZS_ANIM", "0"))   # > 0: Einzelbilder; jede Kerze schwebt sanft auf und ab, Flammen flackern (Geometry Nodes je Kerze, nahtlos)
if ANIM:
    def bobber(name, flick):
        ng = bpy.data.node_groups.new(name, "GeometryNodeTree")
        ng.interface.new_socket("Geometry", in_out="INPUT", socket_type="NodeSocketGeometry"); ng.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
        N_ = ng.nodes; L_ = ng.links; gi = N_.new("NodeGroupInput"); go = N_.new("NodeGroupOutput")
        isl = N_.new("GeometryNodeInputMeshIsland"); rnd = N_.new("FunctionNodeRandomValue"); rnd.data_type = "FLOAT"
        L_.new(isl.outputs["Island Index"], rnd.inputs["ID"])
        tv = N_.new("ShaderNodeValue"); tv.name = "T"
        ph = N_.new("ShaderNodeMath"); ph.operation = "ADD"; L_.new(tv.outputs[0], ph.inputs[0]); L_.new(rnd.outputs["Value"], ph.inputs[1])
        ang = N_.new("ShaderNodeMath"); ang.operation = "MULTIPLY"; ang.inputs[1].default_value = math.tau; L_.new(ph.outputs[0], ang.inputs[0])
        sn = N_.new("ShaderNodeMath"); sn.operation = "SINE"; L_.new(ang.outputs[0], sn.inputs[0])
        amp = N_.new("ShaderNodeMath"); amp.operation = "MULTIPLY"; amp.inputs[1].default_value = .07; L_.new(sn.outputs[0], amp.inputs[0])
        cz = N_.new("ShaderNodeCombineXYZ"); L_.new(amp.outputs[0], cz.inputs["Z"])
        sp_ = N_.new("GeometryNodeSetPosition"); L_.new(gi.outputs[0], sp_.inputs["Geometry"]); L_.new(cz.outputs[0], sp_.inputs["Offset"])
        last = sp_
        if flick:   # Flackern: zwei schnelle Sinus mit eigener Phase je Flamme, als Attribut fürs Material
            f1 = N_.new("ShaderNodeMath"); f1.operation = "MULTIPLY"; f1.inputs[1].default_value = 7 * math.tau; L_.new(ph.outputs[0], f1.inputs[0])
            f2 = N_.new("ShaderNodeMath"); f2.operation = "MULTIPLY"; f2.inputs[1].default_value = 13 * math.tau; L_.new(ph.outputs[0], f2.inputs[0])
            s1 = N_.new("ShaderNodeMath"); s1.operation = "SINE"; L_.new(f1.outputs[0], s1.inputs[0])
            s2 = N_.new("ShaderNodeMath"); s2.operation = "SINE"; L_.new(f2.outputs[0], s2.inputs[0])
            ad_ = N_.new("ShaderNodeMath"); ad_.operation = "ADD"; L_.new(s1.outputs[0], ad_.inputs[0]); L_.new(s2.outputs[0], ad_.inputs[1])
            mr = N_.new("ShaderNodeMapRange"); mr.inputs["From Min"].default_value = -2; mr.inputs["From Max"].default_value = 2; mr.inputs["To Min"].default_value = .7; mr.inputs["To Max"].default_value = 1.15
            L_.new(ad_.outputs[0], mr.inputs["Value"])
            st = N_.new("GeometryNodeStoreNamedAttribute"); st.data_type = "FLOAT"; st.domain = "POINT"; st.inputs["Name"].default_value = "flick"
            L_.new(sp_.outputs[0], st.inputs["Geometry"]); L_.new(mr.outputs["Result"], st.inputs["Value"]); last = st
        L_.new(last.outputs[0], go.inputs[0]); return ng, tv
    ngc, tc_ = bobber("bobC", False); ngf, tf_ = bobber("bobF", True)
    cand.modifiers.new("bob", "NODES").node_group = ngc; fla.modifiers.new("bob", "NODES").node_group = ngf
    at = nfl.new("ShaderNodeAttribute"); at.attribute_name = "flick"; mm = nfl.new("ShaderNodeMath"); mm.operation = "MULTIPLY"; mm.inputs[1].default_value = efl.inputs["Strength"].default_value
    lfl.new(at.outputs["Fac"], mm.inputs[0]); lfl.new(mm.outputs[0], efl.inputs["Strength"])
    for f in range(1, ANIM + 2):
        k = (f - 1) / ANIM
        for tv in (tc_, tf_): tv.outputs[0].default_value = k; tv.outputs[0].keyframe_insert("default_value", frame=f)
    for ng in (ngc, ngf):
        for fc in ng.animation_data.action.fcurves:
            for kp in fc.keyframe_points: kp.interpolation = "LINEAR"
    sc.render.fps = 24; sc.frame_start = int(os.environ.get("ZS_ANIM_FROM", "1")); sc.frame_end = int(os.environ.get("ZS_ANIM_TO", ANIM))
    sc.render.use_persistent_data = True; sc.render.filepath = OUT.replace(".png", "_"); bpy.ops.render.render(animation=True)
else:
    bpy.ops.render.render(write_still=True)
print("FERTIG", OUT)
