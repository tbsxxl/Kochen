# Akte – Kopfbild als Cycles-Render (Dez. 2026, Besitzer: „hochwertig, wie die Insel“). Welt: eine Felseninsel im Sturm mit Leuchtturm und einer
# alten Backstein-Anstalt auf der Klippe (frei nach Shutter Island – keine Figuren, Namen oder Original-Bauten).
# Himmel: Poly Haven „Kloppenheim 07 (pure sky)“ (8K), dunkel und kalt gefärbt. Klippen: Scans „Coastal Cliff 01/04“, Felsen „Coast Rocks 02/03“ (4K).
# Gebäude: Backstein „Red Brick 03“, Dach „Roof Slates 02“, Leuchtturm „White Plaster Rough 01“, Hochebene „Aerial Grass Rock“ (alle 4K).
# Meer: Blenders Ozean mit Schaum, schwere Dünung. Leuchtfeuer: Lampe + Lichtkegel als leuchtendes Volumen. Regen: schräge Striche nahe der Kamera.
# Aufruf: python tools/blender/akte_render.py <asset-ordner mit t/ und m/> <ausgabe.png> [breite höhe samples]
import bpy, bmesh, math, os, random, sys
from mathutils import Vector, Matrix, noise

A = sys.argv[1]; OUT = sys.argv[2]; T = A + "/t"; M = A + "/m"
W = int(sys.argv[3]) if len(sys.argv) > 3 else 960; H = int(sys.argv[4]) if len(sys.argv) > 4 else 540
SAMPLES = int(sys.argv[5]) if len(sys.argv) > 5 else 64
random.seed(11)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

def mat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; return m, m.node_tree.nodes, m.node_tree.links
def bsdf(n): return n["Principled BSDF"]
def link(o): sc.collection.objects.link(o); return o
def img(n, path, cs="sRGB", box=False):
    t = n.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(path); t.image.colorspace_settings.name = cs
    if box: t.projection = "BOX"; t.projection_blend = .25
    return t
def texmat(name, prefix, scale, tint=(1, 1, 1), rough_mul=1.0, nstr=1.0, box=True, extra=None):
    """Material aus einem 4K-Satz (diff/rough/nor), über Objekt-Koordinaten als Würfelprojektion."""
    m, n, l = mat(name); b = bsdf(n)
    tc = n.new("ShaderNodeTexCoord"); mp = n.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (scale, scale, scale)
    l.new(tc.outputs["Object"], mp.inputs["Vector"])
    d = img(n, f"{T}/{prefix}_diff.jpg", box=box); r = img(n, f"{T}/{prefix}_rough.jpg", "Non-Color", box); nn = img(n, f"{T}/{prefix}_nor.jpg", "Non-Color", box)
    for t in (d, r, nn): l.new(mp.outputs["Vector"], t.inputs["Vector"])
    ti = n.new("ShaderNodeMix"); ti.data_type = "RGBA"; ti.blend_type = "MULTIPLY"; ti.inputs["Factor"].default_value = 1; ti.inputs["B"].default_value = tint + (1,)
    l.new(d.outputs["Color"], ti.inputs["A"]); l.new(ti.outputs["Result"], b.inputs["Base Color"])
    rm = n.new("ShaderNodeMath"); rm.operation = "MULTIPLY"; rm.inputs[1].default_value = rough_mul; l.new(r.outputs["Color"], rm.inputs[0]); l.new(rm.outputs["Value"], b.inputs["Roughness"])
    nm = n.new("ShaderNodeNormalMap"); nm.inputs["Strength"].default_value = nstr; l.new(nn.outputs["Color"], nm.inputs["Color"]); l.new(nm.outputs["Normal"], b.inputs["Normal"])
    if extra: extra(m, n, l, b, ti)
    return m

# ---------- Himmel: dunkel, kalt, schwer ----------
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; wn = w.node_tree.nodes; wl = w.node_tree.links
env = wn.new("ShaderNodeTexEnvironment"); env.image = bpy.data.images.load(T + "/kloppenheim_07_puresky_8k.hdr")
tc = wn.new("ShaderNodeTexCoord"); mp = wn.new("ShaderNodeMapping"); mp.inputs["Rotation"].default_value[2] = math.radians(float(os.environ.get("AKTE_SKYROT", "150")))
wl.new(tc.outputs["Generated"], mp.inputs["Vector"]); wl.new(mp.outputs["Vector"], env.inputs["Vector"])
hs = wn.new("ShaderNodeHueSaturation"); hs.inputs["Saturation"].default_value = .35; hs.inputs["Value"].default_value = .55
wl.new(env.outputs["Color"], hs.inputs["Color"])
cold = wn.new("ShaderNodeMix"); cold.data_type = "RGBA"; cold.blend_type = "MULTIPLY"; cold.inputs["Factor"].default_value = 1; cold.inputs["B"].default_value = (.62, .76, .9, 1)
wl.new(hs.outputs["Color"], cold.inputs["A"])
# Wolken unten dichter/dunkler (Sturmfront): Höhe aus der Richtung
sep = wn.new("ShaderNodeSeparateXYZ"); wl.new(tc.outputs["Generated"], sep.inputs["Vector"])
dk = wn.new("ShaderNodeMapRange"); dk.inputs["From Min"].default_value = .0; dk.inputs["From Max"].default_value = .55; dk.inputs["To Min"].default_value = .55; dk.inputs["To Max"].default_value = 1.0
wl.new(sep.outputs["Z"], dk.inputs["Value"])
dkc = wn.new("ShaderNodeCombineColor"); [wl.new(dk.outputs["Result"], dkc.inputs[i]) for i in range(3)]
dm = wn.new("ShaderNodeMix"); dm.data_type = "RGBA"; dm.blend_type = "MULTIPLY"; dm.inputs["Factor"].default_value = 1; wl.new(cold.outputs["Result"], dm.inputs["A"]); wl.new(dkc.outputs["Color"], dm.inputs["B"])
bg = wn["Background"]; bg.inputs["Strength"].default_value = 1.0; wl.new(dm.outputs["Result"], bg.inputs["Color"])

# ---------- Insel ----------
ISL = Vector((20, 230, 0))            # Inselmitte (Kamera schaut nach +Y)
def gltf(path):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path)
    return [o for o in bpy.data.objects if o not in before]
def place(objs, loc, rz, s, rx=0.0):
    root = link(bpy.data.objects.new("grp", None))
    for o in objs:
        if o.parent is None: o.parent = root
    root.location = loc; root.rotation_euler = (rx, 0, rz); root.scale = (s, s, s); return root
cliffA = gltf(M + "/coastal_cliff_04/model.gltf")
cliffB = gltf(M + "/coastal_cliff_01/model.gltf")
# Klippen bilden die Front der Insel; Rückseite (Klippe 01) gedreht dahinter
place(cliffA, ISL + Vector((0, -18, -1.5)), math.radians(float(os.environ.get("AKTE_CROT", "0"))), 2.6)
def dup(objs):
    out = []
    for o in objs:
        if o.type != "MESH": continue
        c = o.copy(); c.parent = None; c.matrix_world = o.matrix_world.copy(); link(c); out.append(c)
    return out
cliffC = dup(cliffB)
place(cliffB, ISL + Vector((-60, 25, -1.5)), math.radians(140), 2.3)
place(cliffC, ISL + Vector((80, 10, -1.5)), math.radians(215), 2.4)
# Hochebene: Gras/Fels, leicht gewellt, liegt auf Klippenhöhe (~26 m)
TOP = 25.5
bpy.ops.mesh.primitive_grid_add(x_subdivisions=160, y_subdivisions=110, size=1)
plat = bpy.context.object; plat.scale = (300, 170, 1); bpy.ops.object.transform_apply(scale=True)
bm = bmesh.new(); bm.from_mesh(plat.data)
for v in bm.verts:
    x, y = v.co.x, v.co.y
    edge = max(abs(x) / 150, abs(y) / 85)
    v.co.z = TOP + 3.5 * noise.noise(Vector((x * .012, y * .012, 2))) + 1.2 * noise.noise(Vector((x * .05, y * .05, 4))) - max(0, edge - .8) * 120
bm.to_mesh(plat.data); bm.free(); plat.location = ISL + Vector((0, 70, 0))
for p in plat.data.polygons: p.use_smooth = True
plat.data.materials.append(texmat("grass", "aerial_grass_rock", .03, (.55, .62, .55), 1.0, .6))
# Gras/Fels der Klippen-Scans bleibt wie gescannt, nur etwas nasser/dunkler im Sturm
for o in cliffA + cliffB:
    if o.type == "MESH":
        for s_ in o.material_slots:
            if s_.material and s_.material.node_tree:
                b_ = s_.material.node_tree.nodes.get("Principled BSDF")
                if b_: b_.inputs["Specular IOR Level"].default_value = .7

# ---------- Anstalt: langer Backsteinbau mit Mittelturm, Schieferdächern, Schornsteinen ----------
brick = texmat("brick", "red_brick_03", .35, (.62, .5, .45), 1.0, 1.0)
slate = texmat("slate", "roof_slates_02", .4, (.5, .55, .6), .8, 1.0)
trim = texmat("trim", "grey_plaster_02", .5, (.55, .55, .55), 1.0, .6)
winDark, nwd, lwd = mat("winDark"); bsdf(nwd).inputs["Base Color"].default_value = (.01, .012, .015, 1); bsdf(nwd).inputs["Roughness"].default_value = .1
winLit, nwl, lwl = mat("winLit"); bw = bsdf(nwl); bw.inputs["Base Color"].default_value = (.02, .015, .01, 1)
bw.inputs["Emission Color"].default_value = (1.0, .62, .3, 1); bw.inputs["Emission Strength"].default_value = 6
def box(loc, size, matl, rz=0.0, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc); o = bpy.context.object; o.scale = size; o.rotation_euler = (0, 0, rz)
    o.data.materials.append(matl); bpy.ops.object.transform_apply(scale=True)
    if parent: o.parent = parent
    return o
def roof(loc, lx, ly, h, matl, parent):
    bm = bmesh.new(); hx, hy = lx / 2, ly / 2
    v = [bm.verts.new(c) for c in ((-hx, -hy, 0), (hx, -hy, 0), (hx, hy, 0), (-hx, hy, 0), (-hx + .01, 0, h), (hx - .01, 0, h))]
    for f in ((0, 1, 5, 4), (2, 3, 4, 5), (1, 2, 5), (3, 0, 4)): bm.faces.new([v[i] for i in f])
    me = bpy.data.meshes.new("roof"); bm.to_mesh(me); bm.free(); o = link(bpy.data.objects.new("roof", me)); o.location = loc; o.data.materials.append(matl); o.parent = parent; return o
asy = link(bpy.data.objects.new("asylum", None)); asy.location = ISL + Vector((-28, 30, TOP - 1)); asy.rotation_euler = (0, 0, math.radians(-8))
rnd = random.Random(3)
def wing(cx, length, floors, depth=14):
    hgt = floors * 4.2 + 1.5
    box((cx, 0, hgt / 2), (length, depth, hgt), brick, parent=asy)
    box((cx, 0, 1.4 + 4.2 - .2), (length + .3, depth + .3, .35), trim, parent=asy)          # Gesims
    box((cx, 0, hgt + .2), (length + .5, depth + .5, .45), trim, parent=asy)
    roof((cx, 0, hgt + .4), length + .6, depth + .8, 6.5, slate, asy)
    nwin = int(length / 3.1)
    for f_ in range(floors):
        for i in range(nwin):
            x = cx - length / 2 + 1.6 + i * (length - 3.2) / max(1, nwin - 1)
            lit = rnd.random() < .09
            box((x, -depth / 2 - .02, 1.5 + f_ * 4.2 + 1.6), (1.2, .12, 2.3), winLit if lit else winDark, parent=asy)
            box((x, -depth / 2 - .06, 1.5 + f_ * 4.2 + 2.9), (1.5, .18, .3), trim, parent=asy)      # Sturz
    for k in range(int(length / 14) + 1):
        box((cx - length / 2 + 4 + k * 14, 3, hgt + 6), (1.4, 1.4, 5), brick, parent=asy)        # Schornsteine
wing(-34, 46, 3); wing(34, 46, 3); wing(0, 22, 4, 18)
# Mittelturm mit Zeltdach
box((0, -4, 15), (8, 8, 30), brick, parent=asy)
bm = bmesh.new(); vv = [bm.verts.new(c) for c in ((-4.4, -4.4, 0), (4.4, -4.4, 0), (4.4, 4.4, 0), (-4.4, 4.4, 0), (0, 0, 8))]
for f in ((0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)): bm.faces.new([vv[i] for i in f])
me = bpy.data.meshes.new("spire"); bm.to_mesh(me); bm.free(); sp = link(bpy.data.objects.new("spire", me)); sp.location = (0, -4, 30.2); sp.parent = asy; sp.data.materials.append(slate)
for zf in (8, 14, 20, 26):
    box((0, -8.06, zf), (1.4, .12, 2.6), winLit if zf == 20 else winDark, parent=asy)
# Mauer mit Zaun an der Klippenkante
fenceM, nf_, lf_ = mat("fence"); bsdf(nf_).inputs["Base Color"].default_value = (.05, .05, .05, 1); bsdf(nf_).inputs["Metallic"].default_value = .8; bsdf(nf_).inputs["Roughness"].default_value = .5
for i in range(70):
    x = -95 + i * 2.6
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=.05, depth=2.6, location=ISL + Vector((x, 6 + .02 * x, TOP + 1.2))); o = bpy.context.object; o.data.materials.append(fenceM)
box(ISL + Vector((-4, 6.5, TOP + .5)), (185, .6, 1.2), trim, math.radians(1.1))

# ---------- Leuchtturm auf der rechten Landzunge ----------
LH = ISL + Vector((92, 2, TOP + 2))
plaster = texmat("plaster", "white_plaster_rough_01", .8, (.82, .84, .86), 1.0, .8)
ironM, ni_, li_ = mat("iron"); bsdf(ni_).inputs["Base Color"].default_value = (.03, .035, .035, 1); bsdf(ni_).inputs["Metallic"].default_value = .9; bsdf(ni_).inputs["Roughness"].default_value = .45
glassL, ngl, lgl = mat("lamp_glass"); bg_ = bsdf(ngl); bg_.inputs["Base Color"].default_value = (1, .95, .8, 1); bg_.inputs["Transmission Weight"].default_value = .7; bg_.inputs["Roughness"].default_value = .05
bg_.inputs["Emission Color"].default_value = (1, .86, .6, 1); bg_.inputs["Emission Strength"].default_value = 18
bpy.ops.mesh.primitive_cone_add(vertices=64, radius1=3.6, radius2=2.3, depth=24, location=LH + Vector((0, 0, 12))); tower = bpy.context.object; tower.data.materials.append(plaster)
for p in tower.data.polygons: p.use_smooth = True
bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=3.3, depth=.4, location=LH + Vector((0, 0, 24.2))); bpy.context.object.data.materials.append(ironM)   # Galerie
for k in range(32):
    a = k / 32 * math.tau; bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=.04, depth=1.1, location=LH + Vector((math.cos(a) * 3.2, math.sin(a) * 3.2, 24.95))); bpy.context.object.data.materials.append(ironM)
bpy.ops.mesh.primitive_torus_add(major_radius=3.2, minor_radius=.05, location=LH + Vector((0, 0, 25.5))); bpy.context.object.data.materials.append(ironM)
bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=1.9, depth=3.0, location=LH + Vector((0, 0, 26.0))); bpy.context.object.data.materials.append(glassL)
for k in range(12):
    a = k / 12 * math.tau; bpy.ops.mesh.primitive_cube_add(size=1, location=LH + Vector((math.cos(a) * 1.92, math.sin(a) * 1.92, 26))); o = bpy.context.object; o.scale = (.08, .08, 3.0); o.rotation_euler = (0, 0, a); o.data.materials.append(ironM)
bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=16, radius=2.1, location=LH + Vector((0, 0, 27.5))); dome = bpy.context.object; dome.scale = (1, 1, .55); dome.data.materials.append(ironM)
lamp = bpy.data.lights.new("lamp", "POINT"); lamp.energy = 60000; lamp.color = (1, .85, .6); lamp.shadow_soft_size = .8
link(bpy.data.objects.new("lamp", lamp)).location = LH + Vector((0, 0, 26))
# Lichtkegel: leuchtendes Volumen, schwächer nach außen; zeigt nach links vorn über das Wasser
BEAM_DIR = Vector((-1, -.55, -.06)).normalized(); BL = 260
bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=0.0, radius2=13, depth=BL, location=(0, 0, 0)); beam = bpy.context.object
bm = bmesh.new(); bm.from_mesh(beam.data)
for v in bm.verts: v.co.z += BL / 2                         # Spitze im Ursprung, öffnet sich nach +Z
bm.to_mesh(beam.data); bm.free()
beam.location = LH + Vector((0, 0, 26)); beam.rotation_euler = BEAM_DIR.to_track_quat("Z", "Y").to_euler()
bmM, nbm, lbm = mat("beam"); out = nbm["Material Output"]; nbm.remove(nbm["Principled BSDF"])
em = nbm.new("ShaderNodeEmission"); em.inputs["Color"].default_value = (1, .9, .72, 1)
tcb = nbm.new("ShaderNodeTexCoord"); sb = nbm.new("ShaderNodeSeparateXYZ"); lbm.new(tcb.outputs["Object"], sb.inputs["Vector"])
fall = nbm.new("ShaderNodeMapRange"); fall.inputs["From Min"].default_value = 0; fall.inputs["From Max"].default_value = BL; fall.inputs["To Min"].default_value = .05; fall.inputs["To Max"].default_value = 0
lbm.new(sb.outputs["Z"], fall.inputs["Value"])
rn = nbm.new("ShaderNodeTexNoise"); rn.inputs["Scale"].default_value = .05; rn.inputs["Detail"].default_value = 4; lbm.new(tcb.outputs["Object"], rn.inputs["Vector"])
mul = nbm.new("ShaderNodeMath"); mul.operation = "MULTIPLY"; lbm.new(fall.outputs["Result"], mul.inputs[0]); lbm.new(rn.outputs["Fac"], mul.inputs[1])
lbm.new(mul.outputs["Value"], em.inputs["Strength"]); lbm.new(em.outputs[0], out.inputs["Volume"])
beam.data.materials.append(bmM)

# ---------- Bäume: dunkle Nadelbäume als Silhouetten hinter der Anstalt ----------
treeM, nt_, lt_ = mat("tree"); bt = bsdf(nt_); bt.inputs["Base Color"].default_value = (.01, .018, .014, 1); bt.inputs["Roughness"].default_value = .9
for i in range(140):
    x = random.uniform(-130, 120); y = random.uniform(48, 120)
    if abs(x - 92) < 14 and y < 60: continue
    h = random.uniform(9, 18)
    bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=h * .22, radius2=0, depth=h, location=ISL + Vector((x, y, TOP + h / 2 + 2)))
    o = bpy.context.object; o.data.materials.append(treeM)
    dsp = o.modifiers.new("d", "DISPLACE"); tx = bpy.data.textures.new("t%d" % i, "CLOUDS"); tx.noise_scale = .9; dsp.texture = tx; dsp.strength = 1.2
    sub = o.modifiers.new("s", "SUBSURF"); sub.levels = 2; sub.render_levels = 2; o.modifiers.move(1, 0)

# ---------- Meer ----------
bpy.ops.mesh.primitive_plane_add(size=2, location=(0, 0, 0)); sea = bpy.context.object
om = sea.modifiers.new("ocean", "OCEAN"); om.geometry_mode = "GENERATE"; om.resolution = 15; om.spatial_size = 70; om.repeat_x = 11; om.repeat_y = 6
om.wave_scale = 3.4; om.choppiness = 2.0; om.wind_velocity = 26; om.wave_alignment = .6; om.wave_direction = math.radians(70); om.use_foam = True; om.foam_layer_name = "foam"; om.foam_coverage = .5
om.time = 20; sea.location = (-380, -20, 0)
m, n, l = mat("water"); b = bsdf(n)
b.inputs["Base Color"].default_value = (.01, .03, .036, 1); b.inputs["Roughness"].default_value = .14; b.inputs["IOR"].default_value = 1.333; b.inputs["Specular IOR Level"].default_value = .55
attr = n.new("ShaderNodeAttribute"); attr.attribute_name = "foam"
fr = n.new("ShaderNodeMapRange"); fr.inputs["From Min"].default_value = .3; fr.inputs["From Max"].default_value = .85; l.new(attr.outputs["Fac"], fr.inputs["Value"])
fnz = n.new("ShaderNodeTexNoise"); fnz.inputs["Scale"].default_value = 2.5; fnz.inputs["Detail"].default_value = 10; tcw = n.new("ShaderNodeTexCoord"); l.new(tcw.outputs["Object"], fnz.inputs["Vector"])
fm = n.new("ShaderNodeMath"); fm.operation = "MULTIPLY"; l.new(fr.outputs["Result"], fm.inputs[0]); l.new(fnz.outputs["Fac"], fm.inputs[1])
fm2 = n.new("ShaderNodeMath"); fm2.operation = "MULTIPLY"; fm2.inputs[1].default_value = 1.8; fm2.use_clamp = True; l.new(fm.outputs["Value"], fm2.inputs[0])
foamB = n.new("ShaderNodeBsdfPrincipled"); foamB.inputs["Base Color"].default_value = (.55, .6, .62, 1); foamB.inputs["Roughness"].default_value = .8
mx = n.new("ShaderNodeMixShader"); l.new(fm2.outputs["Value"], mx.inputs[0]); l.new(b.outputs[0], mx.inputs[1]); l.new(foamB.outputs[0], mx.inputs[2])
l.new(mx.outputs[0], n["Material Output"].inputs["Surface"]); sea.data.materials.append(m)
# Brandung am Klippenfuß: weißer, ausgefranster Schaumgürtel
foamM, nfm, lfm = mat("surf"); bfm = bsdf(nfm); bfm.inputs["Base Color"].default_value = (.6, .65, .68, 1); bfm.inputs["Roughness"].default_value = .8
tcf = nfm.new("ShaderNodeTexCoord"); fn2 = nfm.new("ShaderNodeTexNoise"); fn2.inputs["Scale"].default_value = .25; fn2.inputs["Detail"].default_value = 12; lfm.new(tcf.outputs["Object"], fn2.inputs["Vector"])
cr = nfm.new("ShaderNodeMapRange"); cr.inputs["From Min"].default_value = .5; cr.inputs["From Max"].default_value = .62; lfm.new(fn2.outputs["Fac"], cr.inputs["Value"])
tr = nfm.new("ShaderNodeBsdfTransparent"); ms = nfm.new("ShaderNodeMixShader"); lfm.new(cr.outputs["Result"], ms.inputs[0]); lfm.new(tr.outputs[0], ms.inputs[1]); lfm.new(bfm.outputs[0], ms.inputs[2])
lfm.new(ms.outputs[0], nfm["Material Output"].inputs["Surface"])
bpy.ops.mesh.primitive_plane_add(size=1, location=ISL + Vector((10, -34, .9))); sf = bpy.context.object; sf.scale = (260, 16, 1); sf.data.materials.append(foamM)
# Gischt: weißer Nebel, wo die Brandung an die Klippe schlägt (Volumen mit Rauschen, unten dicht)
bpy.ops.mesh.primitive_cube_add(size=1, location=ISL + Vector((5, -26, 5))); spray = bpy.context.object; spray.scale = (300, 16, 12)
spM, nsp, lsp = mat("spray"); nsp.remove(nsp["Principled BSDF"]); vs = nsp.new("ShaderNodeVolumePrincipled"); vs.inputs["Color"].default_value = (.85, .9, .95, 1)
tcs = nsp.new("ShaderNodeTexCoord"); ns_ = nsp.new("ShaderNodeTexNoise"); ns_.inputs["Scale"].default_value = 3; ns_.inputs["Detail"].default_value = 8; lsp.new(tcs.outputs["Generated"], ns_.inputs["Vector"])
sz = nsp.new("ShaderNodeSeparateXYZ"); lsp.new(tcs.outputs["Generated"], sz.inputs["Vector"])
low_ = nsp.new("ShaderNodeMapRange"); low_.inputs["From Min"].default_value = 0; low_.inputs["From Max"].default_value = .8; low_.inputs["To Min"].default_value = 1; low_.inputs["To Max"].default_value = 0; lsp.new(sz.outputs["Z"], low_.inputs["Value"])
nr2 = nsp.new("ShaderNodeMapRange"); nr2.inputs["From Min"].default_value = .45; nr2.inputs["From Max"].default_value = .75; lsp.new(ns_.outputs["Fac"], nr2.inputs["Value"])
d1 = nsp.new("ShaderNodeMath"); d1.operation = "MULTIPLY"; lsp.new(low_.outputs["Result"], d1.inputs[0]); lsp.new(nr2.outputs["Result"], d1.inputs[1])
d2 = nsp.new("ShaderNodeMath"); d2.operation = "MULTIPLY"; d2.inputs[1].default_value = .06; lsp.new(d1.outputs["Value"], d2.inputs[0]); lsp.new(d2.outputs["Value"], vs.inputs["Density"])
lsp.new(vs.outputs[0], nsp["Material Output"].inputs["Volume"]); spray.data.materials.append(spM); spray.visible_shadow = False
# Felsen im Vordergrund links, von Wellen umspült
rocks = gltf(M + "/coast_rocks_03/model.gltf"); place(rocks, Vector((-26, 34, -1.2)), math.radians(30), 1.0)

# ---------- Regen: schräge Striche zwischen 3 und 60 m vor der Kamera ----------
rainM, nr_, lr_ = mat("rain"); nr_.remove(nr_["Principled BSDF"])
tri = nr_.new("ShaderNodeBsdfTransparent"); emr = nr_.new("ShaderNodeEmission"); emr.inputs["Color"].default_value = (.7, .78, .85, 1); emr.inputs["Strength"].default_value = .05
add = nr_.new("ShaderNodeAddShader"); lr_.new(tri.outputs[0], add.inputs[0]); lr_.new(emr.outputs[0], add.inputs[1]); lr_.new(add.outputs[0], nr_["Material Output"].inputs["Surface"])
CAM = Vector((0, 0, 5.5)); TARGET = Vector((26, 230, 22))
fwd = (TARGET - CAM).normalized(); right = fwd.cross(Vector((0, 0, 1))).normalized(); upv = right.cross(fwd)
bm = bmesh.new(); rr = random.Random(9); tilt = Vector((.22, 0, -1)).normalized()
for i in range(int(os.environ.get("AKTE_RAIN", "2600"))):
    d = 4 + (rr.random() ** 1.4) * 60
    c = CAM + fwd * d + right * rr.uniform(-.75, .75) * d * .7 + upv * rr.uniform(-.45, .5) * d * .45
    ln = rr.uniform(.25, .6) * (1 + d * .02); wd = .0018 * (1 + d * .03)
    a_, b_ = c - tilt * ln / 2, c + tilt * ln / 2; sd = right * wd
    bm.faces.new((bm.verts.new(a_ - sd), bm.verts.new(a_ + sd), bm.verts.new(b_ + sd), bm.verts.new(b_ - sd)))
me = bpy.data.meshes.new("rain"); bm.to_mesh(me); bm.free(); rain = link(bpy.data.objects.new("rain", me)); rain.data.materials.append(rainM)
rain.visible_shadow = False

# ---------- Dunst zwischen Kamera und Insel ----------
bpy.ops.mesh.primitive_cube_add(size=1, location=(10, 160, 40)); fog = bpy.context.object; fog.scale = (900, 360, 90)
fgM, nfg, lfg = mat("fog"); nfg.remove(nfg["Principled BSDF"]); pv = nfg.new("ShaderNodeVolumePrincipled"); pv.inputs["Density"].default_value = .0008
pv.inputs["Color"].default_value = (.62, .7, .78, 1); lfg.new(pv.outputs[0], nfg["Material Output"].inputs["Volume"]); fog.data.materials.append(fgM)
fog.visible_shadow = False

# ---------- Kamera, Licht, Rendern ----------
cam = bpy.data.cameras.new("cam"); cam.lens = 32; co = link(bpy.data.objects.new("cam", cam)); sc.camera = co
co.location = CAM; co.rotation_euler = (TARGET - CAM).to_track_quat("-Z", "Y").to_euler()
moon = bpy.data.lights.new("fill", "SUN"); moon.energy = float(os.environ.get("AKTE_FILL", "1.2")); moon.color = (.62, .74, .9); moon.angle = math.radians(8)
mo = link(bpy.data.objects.new("fill", moon)); mo.rotation_euler = (math.radians(62), 0, math.radians(-25))
if os.environ.get("AKTE_BORDER"):
    bx = [float(v) for v in os.environ["AKTE_BORDER"].split(",")]; sc.render.use_border = True; sc.render.use_crop_to_border = True
    sc.render.border_min_x, sc.render.border_max_x, sc.render.border_min_y, sc.render.border_max_y = bx
sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True; sc.cycles.denoiser = "OPENIMAGEDENOISE"
sc.cycles.max_bounces = 6; sc.cycles.volume_bounces = 1; sc.cycles.volume_step_rate = 4; sc.cycles.use_adaptive_sampling = True
sc.cycles.use_auto_tile = True; sc.cycles.tile_size = 1024
sc.render.resolution_x = W; sc.render.resolution_y = H; sc.render.resolution_percentage = 100
sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - High Contrast"; sc.view_settings.exposure = float(os.environ.get("AKTE_EXP", "0"))
sc.use_nodes = True; nt = sc.node_tree; rl = nt.nodes["Render Layers"]; comp = nt.nodes["Composite"]
gl_ = nt.nodes.new("CompositorNodeGlare"); gl_.glare_type = "FOG_GLOW"; gl_.quality = "HIGH"; gl_.threshold = .9; gl_.size = 8; gl_.mix = -.2
nt.links.new(rl.outputs["Image"], gl_.inputs["Image"]); nt.links.new(gl_.outputs["Image"], comp.inputs["Image"])
sc.render.filepath = OUT; sc.render.image_settings.file_format = "PNG"
ANIM = int(os.environ.get("AKTE_ANIM", "0"))   # > 0: so viele Einzelbilder; Strahl dreht genau einmal herum (nahtlos), Meer läuft (Übergang per Überblenden)
if ANIM:
    piv = link(bpy.data.objects.new("beam_pivot", None)); piv.location = beam.location
    beam.parent = piv; beam.location = (0, 0, 0)
    # Meer nahtlos: zweites Meer (gleiche Wellen, um eine Periode versetzt) als Verschiebung obendrauf; beide blenden über die Wellenhöhe ineinander
    ob = sea.modifiers.new("ocean2", "OCEAN"); ob.geometry_mode = "DISPLACE"
    for a_ in ("resolution", "spatial_size", "wind_velocity", "wave_alignment", "wave_direction", "random_seed", "depth", "damping"): setattr(ob, a_, getattr(om, a_))
    ob.use_foam = True; ob.foam_layer_name = "foam2"; ob.foam_coverage = om.foam_coverage   # Schaum beider Meere, sonst springt er am Schleifenende
    at2 = n.new("ShaderNodeAttribute"); at2.attribute_name = "foam2"; fmax = n.new("ShaderNodeMath"); fmax.operation = "MAXIMUM"
    l.new(attr.outputs["Fac"], fmax.inputs[0]); l.new(at2.outputs["Fac"], fmax.inputs[1]); l.new(fmax.outputs[0], fr.inputs["Value"])
    WS, CH = om.wave_scale, om.choppiness
    for f in range(1, ANIM + 2):
        k = (f - 1) / ANIM; nrm = math.sqrt((1 - k) ** 2 + k ** 2)
        piv.rotation_euler = (0, 0, -k * math.tau); piv.keyframe_insert("rotation_euler", frame=f)
        om.time = 20 + k * 6; ob.time = 14 + k * 6
        om.wave_scale = WS * (1 - k) / nrm; ob.wave_scale = WS * k / nrm; om.choppiness = CH * (1 - k) / nrm; ob.choppiness = CH * k / nrm
        for m_ in (om, ob):
            for a_ in ("time", "wave_scale", "choppiness"): m_.keyframe_insert(a_, frame=f)
    for o in (piv, sea):
        ad = o.animation_data
        for fc in (ad.action.fcurves if ad and ad.action else []):
            for kp in fc.keyframe_points: kp.interpolation = "LINEAR"
    sc.render.fps = 12; sc.frame_start = int(os.environ.get("AKTE_ANIM_FROM", "1")); sc.frame_end = int(os.environ.get("AKTE_ANIM_TO", ANIM))
    sc.render.use_persistent_data = True; sc.render.filepath = OUT.replace(".png", "_")
    bpy.ops.render.render(animation=True)
else:
    bpy.ops.render.render(write_still=True)
print("FERTIG", OUT)
