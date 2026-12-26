# Jahr 3000 – Kopfbild als Cycles-Render im Cartoon-Stil (Dez. 2026, Besitzer: „ist Futurama – muss nach der Serie aussehen“).
# Eine Zukunftsstadt bei Tag: Türme mit Untertassen, Kuppeln und Ringen, runde Fenster, gläserne Röhrenbahnen mit Kapseln, fliegende Autos mit Flossen,
# Comic-Wolken vor knallblauem Himmel. Cartoon-Look: jede Fläche flach in drei harten Helligkeitsstufen (Normale gegen die Lichtrichtung, als Emission –
# unabhängig vom Rauschen der Lichtberechnung) und schwarze Konturen (Freestyle). Keine Figuren, Logos, Schriften oder Original-Gebäude.
# Aufruf: python tools/blender/jahr3000_render.py <ausgabe.png> [breite höhe samples]
import bpy, bmesh, math, os, random, sys
from mathutils import Vector

OUT = sys.argv[1]
W = int(sys.argv[2]) if len(sys.argv) > 2 else 960; H = int(sys.argv[3]) if len(sys.argv) > 3 else 540
SAMPLES = int(sys.argv[4]) if len(sys.argv) > 4 else 16
random.seed(30)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
LIGHT = Vector((-.45, -.6, .66)).normalized()      # Licht von links vorn oben

def link(o): sc.collection.objects.link(o); return o
CEL = {}
def cel(name, col, shade=.62, dark=.38, hi=1.12):
    """Flaches Cartoon-Material: Normale·Licht → drei Stufen (Schatten, Grund, Glanzkante), als Emission."""
    if name in CEL: return CEL[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links; n.remove(n["Principled BSDF"])
    geo = n.new("ShaderNodeNewGeometry"); dot = n.new("ShaderNodeVectorMath"); dot.operation = "DOT_PRODUCT"; dot.inputs[1].default_value = LIGHT
    l.new(geo.outputs["Normal"], dot.inputs[0])
    cr = n.new("ShaderNodeValToRGB"); cr.color_ramp.interpolation = "CONSTANT"
    c = lambda k: tuple(min(1, x * k) for x in col) + (1,)
    cr.color_ramp.elements[0].position = 0; cr.color_ramp.elements[0].color = c(dark)
    cr.color_ramp.elements[1].position = .35; cr.color_ramp.elements[1].color = c(shade + .2)
    e = cr.color_ramp.elements.new(.62); e.color = c(1.0); e2 = cr.color_ramp.elements.new(.9); e2.color = c(hi)
    mr = n.new("ShaderNodeMapRange"); mr.inputs["From Min"].default_value = -1; mr.inputs["From Max"].default_value = 1; l.new(dot.outputs["Value"], mr.inputs["Value"])
    l.new(mr.outputs["Result"], cr.inputs["Fac"])
    em = n.new("ShaderNodeEmission"); l.new(cr.outputs["Color"], em.inputs["Color"]); em.inputs["Strength"].default_value = 1
    l.new(em.outputs[0], n["Material Output"].inputs["Surface"]); CEL[name] = m; return m
def glassy(name, col, alpha=.35):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links; n.remove(n["Principled BSDF"])
    em = n.new("ShaderNodeEmission"); em.inputs["Color"].default_value = col + (1,); tr = n.new("ShaderNodeBsdfTransparent")
    fr = n.new("ShaderNodeLayerWeight"); fr.inputs["Blend"].default_value = .3
    mx = n.new("ShaderNodeMath"); mx.operation = "MAXIMUM"; mx.inputs[1].default_value = alpha; l.new(fr.outputs["Facing"], mx.inputs[0])
    ms = n.new("ShaderNodeMixShader"); l.new(mx.outputs["Value"], ms.inputs[0]); l.new(tr.outputs[0], ms.inputs[1]); l.new(em.outputs[0], ms.inputs[2])
    l.new(ms.outputs[0], n["Material Output"].inputs["Surface"]); return m
PAL = [(.52, .25, .85), (.05, .68, .72), (1, .48, .12), (.45, .85, .3), (.98, .35, .6), (1, .8, .2), (.3, .45, .98), (.92, .94, .97)]
def smooth(o):
    for p in o.data.polygons: p.use_smooth = True
def cyl(loc, r, h, matl, v=40):
    bpy.ops.mesh.primitive_cylinder_add(vertices=v, radius=r, depth=h, location=loc); o = bpy.context.object; o.data.materials.append(matl); smooth(o); return o
def sph(loc, r, matl, sz=1.0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=20, radius=r, location=loc); o = bpy.context.object; o.scale = (1, 1, sz); o.data.materials.append(matl); smooth(o); return o
def disc(loc, r, t, matl):
    o = cyl(loc, r, t, matl, 48); bv = o.modifiers.new("b", "BEVEL"); bv.width = t * .45; bv.segments = 4; return o
winM = cel("win", (.15, .2, .35), .8, .6, 1.3)
PORT = bmesh.new()                                           # alle Bullaugen in einem Netz (Einzelobjekte machen bpy.ops quadratisch langsam)
def portholes(x, y, z0, z1, r, n_ring=7):
    z = z0; rr = r * .09
    while z < z1:
        for k in range(n_ring):
            a = k / n_ring * math.tau
            if math.cos(a - math.radians(250)) < -.2: continue                          # nur zur Kamera hin
            c = Vector((x + math.cos(a) * (r + .02), y + math.sin(a) * (r + .02), z)); out = Vector((math.cos(a), math.sin(a), 0)); tan = Vector((-math.sin(a), math.cos(a), 0))
            ring = [PORT.verts.new(c + (tan * math.cos(t / 14 * math.tau) + Vector((0, 0, 1)) * math.sin(t / 14 * math.tau)) * rr) for t in range(14)]
            PORT.faces.new(ring)
        z += r * 1.1
# ---------- Türme ----------
def tower(x, y, h, r, kind, col):
    m = cel("t%s" % str(col), col); trim = cel("trim%s" % str(col), tuple(min(1, c * .6 + .35) for c in col))
    cyl((x, y, h / 2), r, h, m)
    portholes(x, y, h * .15, h * .85, r)
    for k in (.33, .66):
        disc((x, y, h * k), r * 1.15, .6, trim)
    if kind == 0:                                       # Untertasse oben
        cyl((x, y, h + 2), r * .45, 4, m); disc((x, y, h + 4.5), r * 2.2, 1.6, trim); sph((x, y, h + 5.6), r * .9, glassy("dome", (.7, .95, 1)), .55)
    elif kind == 1:                                     # Kugel mit Ring
        sph((x, y, h + r * 1.1), r * 1.25, trim)
        bpy.ops.mesh.primitive_torus_add(major_radius=r * 2.0, minor_radius=r * .12, location=(x, y, h + r * 1.1), rotation=(math.radians(18), 0, 0)); bpy.context.object.data.materials.append(m)
    elif kind == 2:                                     # Antennen-Spitze
        bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=r, radius2=0, depth=r * 3, location=(x, y, h + r * 1.5)); bpy.context.object.data.materials.append(trim)
        cyl((x, y, h + r * 3 + 3), .25, 6, m, 12); sph((x, y, h + r * 3 + 6.3), .7, cel("blink", (1, .3, .3)))
    else:                                               # gestufte Scheiben
        for k in range(4): disc((x, y, h + k * 2.2), r * (1.5 - k * .3), 1.2, trim if k % 2 else m)
SPOTS = []
for i in range(30):
    for _ in range(60):
        x = random.uniform(-190, 190); y = random.uniform(60, 360)
        if all((Vector((x, y)) - Vector(s_)).length > 30 for s_ in SPOTS): break
    SPOTS.append((x, y))
    h = random.uniform(30, 110) * (1 + y / 400); r = random.uniform(4, 9)
    tower(x, y, h, r, random.randint(0, 3), random.choice(PAL))

me = bpy.data.meshes.new("ports"); PORT.to_mesh(me); PORT.free(); po = link(bpy.data.objects.new("ports", me)); po.data.materials.append(winM)

# Niedrige Bauten am Boden: Kuppeln, abgerundete Blöcke, Landeplattformen
for i in range(34):
    x = random.uniform(-200, 200); y = random.uniform(10, 340); col = random.choice(PAL); m = cel("low%d" % (i % 8), col)
    k = random.random()
    if k < .4: sph((x, y, 0), random.uniform(6, 14), m, .6)
    elif k < .75:
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, 5)); o = bpy.context.object; o.scale = (random.uniform(10, 22), random.uniform(8, 16), random.uniform(6, 14)); bpy.ops.object.transform_apply(scale=True)
        bv = o.modifiers.new("b", "BEVEL"); bv.width = 2.5; bv.segments = 6; o.data.materials.append(m)
    else:
        cyl((x, y, 6), 1.2, 12, m, 16); disc((x, y, 12.5), random.uniform(7, 11), 1.2, cel("pad%d" % (i % 8), tuple(min(1, c * .6 + .35) for c in col)))
# ---------- Röhrenbahn mit Kapseln ----------
def tube_path(pts, r, matl, sides=24):
    bm = bmesh.new(); rr = []
    for j, p in enumerate(pts):
        tn = (pts[min(len(pts) - 1, j + 1)] - pts[max(0, j - 1)]).normalized()
        ref = Vector((0, 0, 1)) if abs(tn.z) < .9 else Vector((1, 0, 0)); sd = tn.cross(ref).normalized(); up = sd.cross(tn)
        rr.append([bm.verts.new(p + (sd * math.cos(k / sides * math.tau) + up * math.sin(k / sides * math.tau)) * r) for k in range(sides)])
    for j in range(len(pts) - 1):
        for k in range(sides): bm.faces.new((rr[j][k], rr[j][(k + 1) % sides], rr[j + 1][(k + 1) % sides], rr[j + 1][k]))
    me = bpy.data.meshes.new("tube"); bm.to_mesh(me); bm.free(); o = link(bpy.data.objects.new("tube", me)); o.data.materials.append(matl); smooth(o); return o
tglass = glassy("tubeglass", (.6, 1, .95), .18)
capM = cel("capsule", (1, .5, .2)); CAPS = []; CARS = []
for (y0, z0, amp) in ((60, 38, 10), (120, 62, 16), (200, 50, 12)):
    pts = [Vector((-170 + 340 * t, y0 + 30 * math.sin(t * 5), z0 + amp * math.sin(t * 3.3))) for t in [k / 120 for k in range(121)]]
    tube_path(pts, 2.2, tglass)
    for c_ in range(6):
        p = pts[10 + c_ * 18]; q = pts[11 + c_ * 18]; d = (q - p).normalized()
        o = sph(p, 1.5, capM, 1); o.scale = (2.2, 1, 1); o.rotation_euler = d.to_track_quat("X", "Z").to_euler(); CAPS.append((o, pts, 10 + c_ * 18))
# ---------- Fliegende Autos ----------
for i in range(14):
    p = Vector((random.uniform(-60, 60), random.uniform(30, 160), random.uniform(18, 70)))
    col = random.choice(PAL); body = cel("car%d" % i, col)
    n0 = len(sc.collection.objects)
    b = sph(p, 2.2, body, .45); b.scale = (2.0, 1.0, .45)
    sph(p + Vector((0, 0, .9)), 1.2, glassy("bubble", (.75, .95, 1), .3), .7)
    for sgn in (-1, 1):
        bpy.ops.mesh.primitive_cube_add(size=1, location=p + Vector((-3.2, sgn * .9, .8))); f = bpy.context.object; f.scale = (1.4, .12, 1.0); f.rotation_euler = (sgn * .3, -.5, 0); f.data.materials.append(body)
    fl = cel("flame", (1, .8, .3)); bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=.7, radius2=0, depth=2.5, location=p + Vector((-5.4, 0, 0)), rotation=(0, -math.pi / 2, 0)); bpy.context.object.data.materials.append(fl)
    parts = list(sc.collection.objects)[n0:]; hub = link(bpy.data.objects.new("car%d" % i, None)); hub.location = p
    for o in parts: o.parent = hub; o.location = o.location - p
    CARS.append((hub, p.copy(), random.uniform(0, math.tau), random.uniform(6, 14) * random.choice((-1, 1))))

# ---------- Comic-Wolken ----------
cloudM = cel("cloud", (1, 1, 1), .85, .72, 1.0)
for i in range(16):
    c = Vector((random.uniform(-220, 220), random.uniform(260, 420), random.uniform(60, 150)))
    for k in range(random.randint(4, 7)):
        sph(c + Vector((random.uniform(-14, 14), random.uniform(-4, 4), random.uniform(-3, 4))), random.uniform(6, 12), cloudM, .7)

# ---------- Boden: Park mit Wegen ----------
grass = cel("grass", (.45, .78, .35)); path = cel("path", (.85, .82, .75))
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 200, 0)); g = bpy.context.object; g.scale = (700, 600, 1); g.data.materials.append(grass)
for k in range(5):
    bpy.ops.mesh.primitive_plane_add(size=1, location=(random.uniform(-80, 80), 130, .05)); pth = bpy.context.object; pth.scale = (5, 300, 1); pth.rotation_euler = (0, 0, random.uniform(-.4, .4)); pth.data.materials.append(path)

# ---------- Himmel ----------
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; wn = w.node_tree.nodes; wl = w.node_tree.links
tc = wn.new("ShaderNodeTexCoord"); sp = wn.new("ShaderNodeSeparateXYZ"); wl.new(tc.outputs["Generated"], sp.inputs["Vector"])
cr = wn.new("ShaderNodeValToRGB"); cr.color_ramp.elements[0].position = .5; cr.color_ramp.elements[0].color = (.55, .82, 1, 1); cr.color_ramp.elements[1].position = .75; cr.color_ramp.elements[1].color = (.12, .45, .95, 1)
wl.new(sp.outputs["Z"], cr.inputs["Fac"]); wl.new(cr.outputs["Color"], wn["Background"].inputs["Color"])

# ---------- Kamera, Konturen, Rendern ----------
cam = bpy.data.cameras.new("cam"); cam.lens = float(os.environ.get("J3_LENS", "24")); co = link(bpy.data.objects.new("cam", cam)); sc.camera = co
co.location = Vector((6, -95, 22)); tgt = Vector((-4, 140, 60)); co.rotation_euler = (tgt - co.location).to_track_quat("-Z", "Y").to_euler()
sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 2
sc.render.resolution_x = W; sc.render.resolution_y = H; sc.render.resolution_percentage = 100
sc.view_settings.view_transform = "Standard"; sc.view_settings.look = "None"
sc.render.use_freestyle = True; sc.render.line_thickness_mode = "RELATIVE"; sc.render.line_thickness = float(os.environ.get("J3_LINE", "1.4"))
vl = sc.view_layers[0]; fs = vl.freestyle_settings; ls = fs.linesets[0] if fs.linesets else fs.linesets.new("lines")
ls.select_by_visibility = True; ls.select_silhouette = True; ls.select_border = True; ls.select_crease = True; fs.crease_angle = math.radians(140)
if ls.linestyle is None: ls.linestyle = bpy.data.linestyles.new("ink")
ls.linestyle.color = (.06, .04, .1); ls.linestyle.thickness = 2.2
sc.render.filepath = OUT; sc.render.image_settings.file_format = "PNG"
ANIM = int(os.environ.get("J3_ANIM", "0"))   # > 0: Einzelbilder; Kapseln rücken genau einen Abstand weiter, Autos fliegen eine Runde (nahtlos)
if ANIM:
    bpy.context.view_layer.update()
    for f in range(1, ANIM + 2):
        k = (f - 1) / ANIM
        for o, pts, j0 in CAPS:
            x = j0 + 18 * k; j = min(int(x), len(pts) - 2); u = x - j
            o.location = pts[j].lerp(pts[j + 1], u); d = (pts[j + 1] - pts[j]).normalized()
            o.rotation_euler = d.to_track_quat("X", "Z").to_euler(); o.keyframe_insert("location", frame=f); o.keyframe_insert("rotation_euler", frame=f)
        for hub, p0, ph, r in CARS:
            a = ph + k * math.tau * (1 if r > 0 else -1); r_ = abs(r)
            hub.location = p0 + Vector((math.cos(a) * r_, math.sin(a) * r_ * .6, math.sin(2 * a) * 1.5))
            hub.rotation_euler = (0, 0, a + math.pi / 2 * (1 if r > 0 else -1)); hub.keyframe_insert("location", frame=f); hub.keyframe_insert("rotation_euler", frame=f)
    for o in [c[0] for c in CAPS] + [c[0] for c in CARS]:
        for fc in o.animation_data.action.fcurves:
            for kp in fc.keyframe_points: kp.interpolation = "LINEAR"
    sc.render.fps = 24; sc.frame_start = int(os.environ.get("J3_ANIM_FROM", "1")); sc.frame_end = int(os.environ.get("J3_ANIM_TO", ANIM))
    sc.render.filepath = OUT.replace(".png", "_"); bpy.ops.render.render(animation=True)
else:
    bpy.ops.render.render(write_still=True)
print("FERTIG", OUT)
