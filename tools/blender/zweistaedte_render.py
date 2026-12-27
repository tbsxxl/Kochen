# Zwei Städte – Kopfbild als Cycles-Render im gemalten Stil (Dez. 2026, Besitzer: „ist Arcane – muss nach der Serie aussehen, kein Farbfilter über einem Foto“).
# Eine echte 3D-Szene: Blick aus der dunstigen Unterstadt (gestapelte Häuser, Rohre, durchhängende Kabel, Neonschilder ohne Schrift, Laternen) durch eine
# Häuserschlucht hinauf zur goldenen Oberstadt (Türme in Creme und Gold mit Kuppeln, Bogenbrücke, Lichtstrahlen) mit einem schwebenden blauen Kristall.
# Gemalt wirkt es durch Pinselstrich-Texturen in den Materialien (gestreckter Lärm je Fläche), harte Licht-Schatten-Kanten und den Kuwahara-Filter im
# Compositor (wie Ölfarbe). Keine Figuren, Logos, Namen oder Original-Gebäude. Alles im Skript modelliert, keine Fremd-Assets.
# Aufruf: python tools/blender/zweistaedte_render.py <ausgabe.png> [breite höhe samples]
import bpy, bmesh, math, os, random, sys
from mathutils import Vector, noise

OUT = sys.argv[1]
W = int(sys.argv[2]) if len(sys.argv) > 2 else 960; H = int(sys.argv[3]) if len(sys.argv) > 3 else 540
SAMPLES = int(sys.argv[4]) if len(sys.argv) > 4 else 48
random.seed(12)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

def mat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; return m, m.node_tree.nodes, m.node_tree.links
def bsdf(n): return n["Principled BSDF"]
def link(o): sc.collection.objects.link(o); return o
def painted(name, c1, c2, rough=.75, scale=6.0, emit=None, metal=0.0):
    """Gemalte Fläche: zwei Farbtöne in gestreckten Pinselstrichen (Lärm mit Verzerrung), leichtes Relief."""
    m, n, l = mat(name); b = bsdf(n); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    tc = n.new("ShaderNodeTexCoord"); mp = n.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (scale, scale * .25, scale); mp.inputs["Rotation"].default_value = (.3, .5, .7)
    l.new(tc.outputs["Object"], mp.inputs["Vector"])
    st = n.new("ShaderNodeTexNoise"); st.inputs["Scale"].default_value = 2.2; st.inputs["Detail"].default_value = 3; st.inputs["Distortion"].default_value = 1.4; l.new(mp.outputs["Vector"], st.inputs["Vector"])
    cr = n.new("ShaderNodeValToRGB"); cr.color_ramp.interpolation = "CONSTANT"
    cr.color_ramp.elements[0].color = c1 + (1,); cr.color_ramp.elements[1].position = .52; cr.color_ramp.elements[1].color = c2 + (1,)
    e3 = cr.color_ramp.elements.new(.36); e3.color = tuple((a + b_) / 2 for a, b_ in zip(c1, c2)) + (1,)
    l.new(st.outputs["Fac"], cr.inputs["Fac"]); l.new(cr.outputs["Color"], b.inputs["Base Color"])
    bp = n.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = .25; l.new(st.outputs["Fac"], bp.inputs["Height"]); l.new(bp.outputs["Normal"], b.inputs["Normal"])
    if emit:
        b.inputs["Emission Color"].default_value = emit[0] + (1,); b.inputs["Emission Strength"].default_value = emit[1]
    return m
def box(loc, size, matl, rz=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc); o = bpy.context.object; o.scale = size; o.rotation_euler = (0, 0, rz)
    bpy.ops.object.transform_apply(scale=True); bv = o.modifiers.new("b", "BEVEL"); bv.width = .04; bv.segments = 1
    o.data.materials.append(matl); return o
def emissive(name, col, s):
    m, n, l = mat(name); n.remove(n["Principled BSDF"]); e = n.new("ShaderNodeEmission"); e.inputs["Color"].default_value = col + (1,); e.inputs["Strength"].default_value = s
    l.new(e.outputs[0], n["Material Output"].inputs["Surface"]); return m

# ---------- Materialien ----------
brickA = painted("brickA", (.12, .08, .07), (.24, .15, .11), scale=4)
brickB = painted("brickB", (.04, .09, .09), (.1, .2, .18), scale=4)
brickC = painted("brickC", (.22, .12, .1), (.12, .07, .06), scale=5)
rust = painted("rust", (.25, .12, .05), (.08, .05, .04), .6, 9, metal=.4)
pipeM = painted("pipe", (.18, .2, .18), (.42, .32, .18), .45, 7, metal=.6)
woodM = painted("wood", (.14, .09, .05), (.26, .17, .1), scale=8)
winWarm = painted("winWarm", (.9, .55, .2), (1, .75, .35), .4, 12, emit=((1, .6, .25), 6))
winDark = painted("winDark", (.02, .03, .04), (.05, .06, .07), .3, 12)
cream = painted("cream", (.85, .74, .55), (.98, .9, .72), .6, 3)
gold = painted("gold", (.75, .5, .15), (1, .78, .35), .3, 6, metal=.9)
neon = [emissive("neonP", (1, .1, .5), 60), emissive("neonT", (.05, .95, .85), 55), emissive("neonO", (1, .4, .06), 50)]
lampM = emissive("lamp", (1, .7, .35), 30)
crystal, ncr, lcr = mat("crystal"); bc = bsdf(ncr); bc.inputs["Base Color"].default_value = (.2, .6, 1, 1); bc.inputs["Transmission Weight"].default_value = .8; bc.inputs["Roughness"].default_value = .05
bc.inputs["Emission Color"].default_value = (.25, .7, 1, 1); bc.inputs["Emission Strength"].default_value = 8

# ---------- Unterstadt: Häuserschlucht entlang +Y, Kamera unten in der Gasse ----------
def tenement(x, y, w, d, floors, side):
    mats = [brickA, brickB, brickC]; z = 0
    for f in range(floors):
        h = random.uniform(2.6, 3.4); ww = w * random.uniform(.92, 1.12); dd = d * random.uniform(.9, 1.15); off = random.uniform(-.4, .4)
        box((x + side * off, y, z + h / 2), (ww, dd, h), random.choice(mats))
        for k in range(int(dd / 1.6)):                                                   # Fenster zur Gasse
            yy = y - dd / 2 + .9 + k * 1.6; lit = random.random() < .35
            box((x - side * ww / 2, yy, z + h * .55), (.08, .7, 1.1), winWarm if lit else winDark)
        if random.random() < .35:                                                         # Balkon
            box((x - side * (ww / 2 + .5), y + random.uniform(-dd / 3, dd / 3), z + .1), (1.0, 2.2, .12), rust)
        z += h
    # Dach mit Aufbau
    box((x, y, z + .6), (w * .6, d * .5, 1.2), random.choice(mats)); return z
heights = []
for side in (-1, 1):
    y = -6
    while y < 120:
        d = random.uniform(5, 9); w = random.uniform(6, 9)
        x = side * (5.5 + w / 2 + random.uniform(0, 1.5) + max(0, y - 40) * .03)
        heights.append(tenement(x, y + d / 2, w, d, random.randint(6, 11) + int(max(0, y) / 25), side))
        y += d + random.uniform(.2, 1.2)
# Boden der Gasse: nasses Pflaster
street = painted("street", (.02, .025, .025), (.05, .06, .06), .12, 3)
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 55, 0)); s_ = bpy.context.object; s_.scale = (40, 150, 1); s_.data.materials.append(street)
# Rohre an den Wänden und quer über die Gasse, durchhängende Kabel
def tube(pts, r, matl, sides=10):
    bm = bmesh.new(); rr = []
    for j, p in enumerate(pts):
        tn = (pts[min(len(pts) - 1, j + 1)] - pts[max(0, j - 1)]).normalized()
        ref = Vector((0, 0, 1)) if abs(tn.z) < .9 else Vector((1, 0, 0)); sd = tn.cross(ref).normalized(); up = sd.cross(tn)
        rr.append([bm.verts.new(p + (sd * math.cos(k / sides * math.tau) + up * math.sin(k / sides * math.tau)) * r) for k in range(sides)])
    for j in range(len(pts) - 1):
        for k in range(sides): bm.faces.new((rr[j][k], rr[j][(k + 1) % sides], rr[j + 1][(k + 1) % sides], rr[j + 1][k]))
    me = bpy.data.meshes.new("tube"); bm.to_mesh(me); bm.free(); o = link(bpy.data.objects.new("tube", me)); o.data.materials.append(matl)
    for p in o.data.polygons: p.use_smooth = True
    return o
cableM = painted("cable", (.02, .02, .02), (.05, .05, .05), .5, 20)
for i in range(26):
    y = random.uniform(2, 90); z = random.uniform(6, 30); sag = random.uniform(.8, 2.5); x0, x1 = -6.2 - y * .03, 6.2 + y * .03
    tube([Vector((x0 + (x1 - x0) * t, y + random.uniform(-.2, .2), z - sag * 4 * t * (1 - t))) for t in [k / 24 for k in range(25)]], random.uniform(.02, .05), cableM, 6)
for i in range(9):
    y = random.uniform(4, 70); z = random.uniform(4, 20)
    tube([Vector((-7 - y * .03, y, z)), Vector((-2, y + .5, z + .4)), Vector((2, y + .5, z + .4)), Vector((7 + y * .03, y, z))], random.uniform(.18, .35), pipeM, 14)
for side in (-1, 1):
    for i in range(8):
        y = random.uniform(0, 60); x = side * (5.6 + y * .03)
        tube([Vector((x, y, 0)), Vector((x, y, random.uniform(10, 30)))], random.uniform(.1, .22), pipeM, 12)
# Neonschilder (Ring, Balken, Raute) – ohne Schrift, an Auslegern
SIGNS = []
for i in range(30):
    side = random.choice((-1, 1)); y = random.uniform(3, 80); z = random.uniform(3.5, 16); x = side * (4.8 + y * .03)
    m_ = random.choice(neon); kind = random.random()
    if kind < .35:
        bpy.ops.mesh.primitive_torus_add(major_radius=random.uniform(.45, .8), minor_radius=.05, location=(x, y, z), rotation=(0, math.pi / 2, 0)); bpy.context.object.data.materials.append(m_)
    elif kind < .7:
        box((x, y, z), (.08, random.uniform(.12, .2), random.uniform(1.2, 2.6)), m_)
    else:
        box((x, y, z), (.08, .7, .7), m_, 0); bpy.context.object.rotation_euler = (math.radians(45), 0, 0)
    sign = bpy.context.object
    box((x + side * .6, y, z), (1.2, .06, .06), rust)
    li = bpy.data.lights.new("neon", "POINT"); li.energy = 380; li.color = m_.node_tree.nodes["Emission"].inputs["Color"].default_value[:3]; li.shadow_soft_size = .5
    link(bpy.data.objects.new("neon", li)).location = (x - side * .6, y, z); SIGNS.append((sign, m_, li))
# Laternen in der Gasse
for y in range(4, 60, 9):
    for side in (-1, 1):
        x = side * (5.2 + y * .03)
        tube([Vector((x, y, 0)), Vector((x, y, 4.2)), Vector((x - side * .7, y, 4.6))], .05, rust, 8)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=.16, location=(x - side * .7, y, 4.45)); bpy.context.object.data.materials.append(lampM)
        li = bpy.data.lights.new("lamp", "POINT"); li.energy = 80; li.color = (1, .62, .3); link(bpy.data.objects.new("lamp", li)).location = (x - side * .7, y, 4.3)

# ---------- Oberstadt: goldene Türme hoch oben am Ende der Schlucht ----------
TOPZ = max(heights) + 8
for i in range(22):
    x = random.uniform(-40, 40); y = random.uniform(110, 190); h = random.uniform(30, 80); r = random.uniform(3, 7)
    bpy.ops.mesh.primitive_cylinder_add(vertices=8 if random.random() < .5 else 24, radius=r, depth=h, location=(x, y, TOPZ + h / 2)); bpy.context.object.data.materials.append(cream)
    for k in range(3):
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=r * 1.08, depth=.6, location=(x, y, TOPZ + h * (.3 + .3 * k))); bpy.context.object.data.materials.append(gold)
    if random.random() < .6:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=r * .95, location=(x, y, TOPZ + h)); o = bpy.context.object; o.scale = (1, 1, .7); o.data.materials.append(gold)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=r * .8, radius2=0, depth=r * 2.6, location=(x, y, TOPZ + h + r * 1.3)); bpy.context.object.data.materials.append(gold)
# Bogenbrücke zwischen zwei Türmen
bz = TOPZ + 26
tube([Vector((-30 + 60 * t, 112, bz + 10 * math.sin(t * math.pi))) for t in [k / 40 for k in range(41)]], .9, gold, 12)
box((0, 112, bz - .4), (60, 4, .8), cream)
# Kristall in Messingringen über der Schlucht
CR = Vector((0, 70, TOPZ - 14))
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=2.2, location=CR); cry = bpy.context.object; cry.scale = (1, 1, 1.9); cry.data.materials.append(crystal)
for k, rot in enumerate(((0, 0, 0), (math.radians(60), 0, 0), (0, math.radians(60), .5))):
    bpy.ops.mesh.primitive_torus_add(major_radius=4.2 + k * .7, minor_radius=.14, location=CR, rotation=rot); bpy.context.object.data.materials.append(gold)
RINGS = list(sc.collection.objects)[-3:]
li = bpy.data.lights.new("crystal", "POINT"); li.energy = 4000; li.color = (.3, .7, 1); link(bpy.data.objects.new("crystal", li)).location = CR

# ---------- Licht, Dunst, Welt ----------
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; wn = w.node_tree.nodes; wl = w.node_tree.links
sky = wn.new("ShaderNodeTexGradient"); sky.gradient_type = "LINEAR"; tc = wn.new("ShaderNodeTexCoord"); sp = wn.new("ShaderNodeSeparateXYZ"); wl.new(tc.outputs["Generated"], sp.inputs["Vector"])
cr_ = wn.new("ShaderNodeValToRGB"); cr_.color_ramp.elements[0].position = .5; cr_.color_ramp.elements[0].color = (1, .5, .18, 1); cr_.color_ramp.elements[1].color = (1, .78, .45, 1)
wl.new(sp.outputs["Z"], cr_.inputs["Fac"]); wl.new(cr_.outputs["Color"], wn["Background"].inputs["Color"]); wn["Background"].inputs["Strength"].default_value = .7
sun = bpy.data.lights.new("sun", "SUN"); sun.energy = 9; sun.color = (1, .7, .35); sun.angle = math.radians(2)
so = link(bpy.data.objects.new("sun", sun)); so.rotation_euler = (math.radians(35), 0, math.radians(185))      # von vorn oben in die Schlucht
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 60, 25)); fog = bpy.context.object; fog.scale = (40, 140, 50)
fm, nf, lf = mat("smog"); nf.remove(nf["Principled BSDF"]); pv = nf.new("ShaderNodeVolumePrincipled"); pv.inputs["Color"].default_value = (.16, .55, .5, 1)
tcf = nf.new("ShaderNodeTexCoord"); sz = nf.new("ShaderNodeSeparateXYZ"); lf.new(tcf.outputs["Generated"], sz.inputs["Vector"])
dz = nf.new("ShaderNodeMapRange"); dz.inputs["From Min"].default_value = 0; dz.inputs["From Max"].default_value = .55; dz.inputs["To Min"].default_value = .022; dz.inputs["To Max"].default_value = .0015
lf.new(sz.outputs["Z"], dz.inputs["Value"]); lf.new(dz.outputs["Result"], pv.inputs["Density"]); pv.inputs["Anisotropy"].default_value = .5
lf.new(pv.outputs[0], nf["Material Output"].inputs["Volume"]); fog.data.materials.append(fm); fog.visible_shadow = False

# Petrolfarbenes Leuchten des Smogs von unten (Unterstadt) – kalte Schatten gegen das warme Gold oben
for y in (10, 35, 60):
    li = bpy.data.lights.new("smogglow", "AREA"); li.size = 10; li.size_y = 20; li.energy = 2500; li.color = (.1, .8, .7); li.shape = "RECTANGLE"
    o = link(bpy.data.objects.new("smogglow", li)); o.location = (0, y, .4); o.rotation_euler = (math.pi, 0, 0); o.visible_camera = False
# ---------- Kamera, Rendern, gemalter Look ----------
cam = bpy.data.cameras.new("cam"); cam.lens = float(os.environ.get("ZW_LENS", "20")); co = link(bpy.data.objects.new("cam", cam)); sc.camera = co
co.location = Vector((.4, -3, 1.7)); tgt = Vector((0, 60, float(os.environ.get("ZW_TZ", "24")))); co.rotation_euler = (tgt - co.location).to_track_quat("-Z", "Y").to_euler()
sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True; sc.cycles.denoiser = "OPENIMAGEDENOISE"
sc.cycles.max_bounces = 5; sc.cycles.volume_bounces = 1; sc.cycles.volume_step_rate = 3; sc.cycles.use_adaptive_sampling = True; sc.cycles.use_auto_tile = True; sc.cycles.tile_size = 1024
sc.render.resolution_x = W; sc.render.resolution_y = H; sc.render.resolution_percentage = 100
sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - Punchy"; sc.view_settings.exposure = float(os.environ.get("ZW_EXP", "-0.2"))
sc.use_nodes = True; nt = sc.node_tree; rl = nt.nodes["Render Layers"]; comp = nt.nodes["Composite"]
kw = nt.nodes.new("CompositorNodeKuwahara"); kw.variation = "ANISOTROPIC"; kw.inputs["Size"].default_value = int(os.environ.get("ZW_KW", str(max(4, W // 220)))) if "Size" in kw.inputs else 0
if "Size" not in kw.inputs: kw.size = max(4, W // 220)
gl_ = nt.nodes.new("CompositorNodeGlare"); gl_.glare_type = "FOG_GLOW"; gl_.quality = "HIGH"; gl_.threshold = 1.0; gl_.size = 8; gl_.mix = -.2
nt.links.new(rl.outputs["Image"], kw.inputs["Image"]); nt.links.new(kw.outputs["Image"], gl_.inputs["Image"]); nt.links.new(gl_.outputs["Image"], comp.inputs["Image"])
sc.render.filepath = OUT; sc.render.image_settings.file_format = "PNG"
ANIM = int(os.environ.get("ZW_ANIM", "0"))   # > 0: Einzelbilder; Kristall dreht und schwebt, Ringe kreisen, Smog zieht im Kreis, einige Schilder flackern (alles nahtlos)
if ANIM:
    rr = random.Random(5); keys = []
    mpf = nf.new("ShaderNodeMapping"); nzf = nf.new("ShaderNodeTexNoise"); nzf.inputs["Scale"].default_value = 3.5; nzf.inputs["Detail"].default_value = 3
    lf.new(tcf.outputs["Generated"], mpf.inputs["Vector"]); lf.new(mpf.outputs["Vector"], nzf.inputs["Vector"])
    mul = nf.new("ShaderNodeMath"); mul.operation = "MULTIPLY"; rng = nf.new("ShaderNodeMapRange"); rng.inputs["To Min"].default_value = .45; rng.inputs["To Max"].default_value = 1.55
    lf.new(nzf.outputs["Fac"], rng.inputs["Value"]); lf.new(dz.outputs["Result"], mul.inputs[0]); lf.new(rng.outputs["Result"], mul.inputs[1]); lf.new(mul.outputs["Value"], pv.inputs["Density"])
    flick = []
    for sign, m_, li_ in rr.sample(SIGNS, 7):
        mc = m_.copy(); sign.data.materials[0] = mc; base = li_.energy
        offs = set(); f = rr.randint(1, ANIM)
        for _ in range(rr.randint(2, 4)):
            f = rr.randint(1, ANIM); offs.update(range(f, f + rr.randint(1, 4)))
        flick.append((mc.node_tree.nodes["Emission"].inputs["Strength"], mc.node_tree.nodes["Emission"].inputs["Strength"].default_value, li_, base, offs))
    for f in range(1, ANIM + 2):
        k = (f - 1) / ANIM; a = k * math.tau
        cry.rotation_euler = (0, 0, a); cry.location = CR + Vector((0, 0, math.sin(a) * .6)); cry.keyframe_insert("rotation_euler", frame=f); cry.keyframe_insert("location", frame=f)
        for j, rg in enumerate(RINGS):
            rg.rotation_euler[2] = a * (1 if j % 2 == 0 else -1); rg.keyframe_insert("rotation_euler", index=2, frame=f)
        mpf.inputs["Location"].default_value = (math.cos(a) * .12, math.sin(a) * .12, k * 0); mpf.inputs["Location"].keyframe_insert("default_value", frame=f)
        ff = (f - 1) % ANIM + 1
        for inp, s0, li_, e0, offs in flick:
            on = ff not in offs; inp.default_value = s0 if on else s0 * .04; inp.keyframe_insert("default_value", frame=f)
            li_.energy = e0 if on else e0 * .04; li_.keyframe_insert("energy", frame=f)
    for idb in [cry] + RINGS + [fm.node_tree] + [inp.node.id_data for inp, *_ in flick] + [li_ for _, _, li_, _, _ in flick]:
        ad = idb.animation_data
        for fc in (ad.action.fcurves if ad and ad.action else []):
            for kp in fc.keyframe_points: kp.interpolation = "CONSTANT" if fc.data_path.endswith("energy") or "Emission" in fc.data_path else "LINEAR"
    sc.render.fps = 24; sc.frame_start = int(os.environ.get("ZW_ANIM_FROM", "1")); sc.frame_end = int(os.environ.get("ZW_ANIM_TO", ANIM))
    sc.render.use_persistent_data = True; sc.render.filepath = OUT.replace(".png", "_"); bpy.ops.render.render(animation=True)
else:
    bpy.ops.render.render(write_still=True)
print("FERTIG", OUT)
