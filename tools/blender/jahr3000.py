# Jahr 3000 (Fünfziger-Zukunft) – 3D-Modelle für den Startseiten-Kopf (Dez. 2026, Verfeinerung „Serien-Skins sehen billig aus“), Blender ohne Bildschirm:
#   .bvenv/bin/python tools/blender/jahr3000.py assets/skins/models/jahr3000.glb
# Googie-Stadt in den Farben des Skins: needle (Nadelturm mit Untertasse), dome (Kuppelhalle mit Orbitring), discs (Scheibenturm),
# diner (Flachbau mit Bumerang-Dach), tube (Glasröhre 1 m, liegt entlang X), pylon (Y-Stütze), capsule (Kapsel, entlang X), car (Blasenauto
# mit Flossen, fährt in +X), rocket (Rakete mit Flossen). Fuß bei y=0 (außer tube/capsule/car: Mitte). Materialnamen: creme, petrol, orange,
# lilac, chrome, glass, window, dark – im Browser ersetzt.
import bpy, bmesh, math, sys

out = sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
TAU = math.tau

def mat(name, color, metal=0.0, rough=0.5, emit=None, strength=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1); b.inputs["Metallic"].default_value = metal; b.inputs["Roughness"].default_value = rough
    if emit: b.inputs["Emission Color"].default_value = (*emit, 1); b.inputs["Emission Strength"].default_value = strength
    return m

CREME = mat("creme", (0.93, 0.86, 0.72), 0.0, 0.45)
PETROL = mat("petrol", (0.12, 0.44, 0.41), 0.0, 0.4)
ORANGE = mat("orange", (0.75, 0.29, 0.16), 0.0, 0.4)
LILAC = mat("lilac", (0.42, 0.36, 0.65), 0.0, 0.4)
CHROME = mat("chrome", (0.85, 0.86, 0.88), 1.0, 0.18)
GLASS = mat("glass", (0.7, 0.85, 0.88), 0.0, 0.05)
WINDOW = mat("window", (1.0, 0.86, 0.6), 0.0, 0.3, (1.0, 0.8, 0.5), 1.5)
DARK = mat("dark", (0.18, 0.19, 0.28), 0.0, 0.5)

def sel(o):
    for x in bpy.context.selected_objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o

def finish(o, name, smooth=40, bevel=0.0):
    o.name = name; o.data.name = name; sel(o)
    if bevel:
        m = o.modifiers.new("b", "BEVEL"); m.width = bevel; m.segments = 1; m.limit_method = "ANGLE"; bpy.ops.object.modifier_apply(modifier="b")
    if smooth: bpy.ops.object.shade_smooth_by_angle(angle=math.radians(smooth))
    return o

def join(objs, name):
    sel(objs[0])
    for o in objs[1:]: o.select_set(True)
    bpy.ops.object.join(); o = bpy.context.active_object; o.name = name; o.data.name = name; return o

def lathe(name, prof, material, segs=40, caps=True):
    bm = bmesh.new(); rings = []
    for (r, z) in prof: rings.append([bm.verts.new((r * math.cos(i / segs * TAU), r * math.sin(i / segs * TAU), z)) for i in range(segs)])
    for a, b in zip(rings, rings[1:]):
        for i in range(segs):
            j = (i + 1) % segs; bm.faces.new((a[i], a[j], b[j], b[i]))
    if caps and prof[0][0] > 0: bm.faces.new(list(reversed(rings[0])))
    if caps and prof[-1][0] > 0: bm.faces.new(rings[-1])
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); o.data.materials.append(material); return o

def cyl(r, h, x=0, y=0, z=0, material=CREME, verts=24, rot=None, r2=None):
    if r2 is None: bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=(x, y, z))
    else: bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r2, depth=h, location=(x, y, z))
    o = bpy.context.active_object
    if rot: o.rotation_euler = rot; sel(o); bpy.ops.object.transform_apply(rotation=True)
    o.data.materials.append(material); return o

def sphere(r, x=0, y=0, z=0, material=CHROME, seg=24):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, radius=r, location=(x, y, z)); o = bpy.context.active_object
    o.data.materials.append(material); return o

def box(sx, sy, sz, x=0, y=0, z=0, material=CREME):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z)); o = bpy.context.active_object
    o.scale = (sx, sy, sz); sel(o); bpy.ops.object.transform_apply(scale=True); o.data.materials.append(material); return o

def needle():
    p = []
    for k in range(3):                                                    # drei schräge Beine
        a = k / 3 * TAU
        leg = cyl(0.05, 2.2, math.cos(a) * 0.32, math.sin(a) * 0.32, 1.05, CREME, 12, r2=0.03)
        leg.rotation_euler = (math.sin(a) * 0.22, -math.cos(a) * 0.22, 0); sel(leg); bpy.ops.object.transform_apply(rotation=True); p.append(leg)
    p.append(cyl(0.07, 2.6, z=1.3, material=CREME, verts=16))
    p.append(lathe("saucer", [(0.0, 2.45), (0.25, 2.47), (0.62, 2.6), (0.66, 2.66), (0.6, 2.72), (0.3, 2.86), (0.0, 2.9)], PETROL, 48))
    p.append(lathe("saucerWin", [(0.645, 2.62), (0.655, 2.66), (0.64, 2.69)], WINDOW, 48, caps=False))
    p.append(lathe("halo", [(0.82, 2.64), (0.86, 2.66), (0.82, 2.68), (0.78, 2.66), (0.82, 2.64)], ORANGE, 48, caps=False))
    for k in range(4):
        a = k / 4 * TAU + 0.4; p.append(cyl(0.008, 0.2, math.cos(a) * 0.72, math.sin(a) * 0.72, 2.66, CHROME, 6, rot=(0, math.pi / 2, a)))
    p.append(cyl(0.02, 0.7, z=3.2, material=CHROME, verts=8)); p.append(sphere(0.06, z=3.58, material=ORANGE, seg=16))
    return finish(join(p, "needle"), "needle")

def dome():
    p = [cyl(0.7, 0.35, z=0.175, material=CREME, verts=48)]
    p.append(lathe("domeBand", [(0.705, 0.12), (0.71, 0.24), (0.705, 0.3)], WINDOW, 48, caps=False))
    p.append(lathe("domeGlass", [(0.66, 0.35)] + [(0.66 * math.cos(t), 0.35 + 0.62 * math.sin(t)) for t in [i / 10 * (math.pi / 2) for i in range(1, 11)]], GLASS, 48, caps=False))
    for k in range(12):                                                   # Rippen der Kuppel
        a = k / 12 * TAU
        bm = bmesh.new(); pts = [(0.665 * math.cos(t), 0.35 + 0.625 * math.sin(t)) for t in [i / 12 * (math.pi / 2) for i in range(13)]]
        vs = [bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for (r, z) in pts]
        for v1, v2 in zip(vs, vs[1:]): bm.edges.new((v1, v2))
        me = bpy.data.meshes.new("rib"); bm.to_mesh(me); bm.free(); ob = bpy.data.objects.new("rib", me); bpy.context.collection.objects.link(ob)
        sel(ob); m = ob.modifiers.new("sk", "SKIN"); bpy.ops.object.modifier_apply(modifier="sk")
        for v in ob.data.skin_vertices[0].data if ob.data.skin_vertices else []: v.radius = (0.012, 0.012)
        ob.data.materials.append(PETROL); p.append(ob)
    ring = lathe("orbit", [(1.0, 0.62), (1.06, 0.64), (1.0, 0.66), (0.94, 0.64), (1.0, 0.62)], ORANGE, 64, caps=False); p.append(ring)
    for k in range(3):
        a = k / 3 * TAU; p.append(cyl(0.012, 0.36, math.cos(a) * 0.83, math.sin(a) * 0.83, 0.63, CHROME, 6, rot=(0, math.pi / 2, a)))
    p.append(cyl(0.015, 0.4, z=1.15, material=CHROME, verts=8)); p.append(sphere(0.045, z=1.36, material=ORANGE, seg=12))
    return finish(join(p, "dome"), "dome")

def discs():
    p = [cyl(0.12, 2.4, z=1.2, material=CREME, verts=20)]
    for i, (z, r, m) in enumerate([(0.5, 0.55, LILAC), (1.05, 0.48, CREME), (1.55, 0.42, PETROL), (2.0, 0.34, ORANGE)]):
        p.append(lathe(f"disc{i}", [(0.0, z - 0.06), (r * 0.8, z - 0.06), (r, z), (r * 0.8, z + 0.06), (0.0, z + 0.06)], m, 40))
        p.append(lathe(f"discWin{i}", [(r * 0.97, z - 0.012), (r * 1.004, z), (r * 0.97, z + 0.012)], WINDOW, 40, caps=False))
    p.append(sphere(0.16, z=2.5, material=CHROME, seg=20))
    return finish(join(p, "discs"), "discs")

def diner():
    p = [box(1.4, 0.7, 0.42, z=0.21, material=CREME), box(1.3, 0.02, 0.22, y=-0.355, z=0.24, material=WINDOW)]
    for i in range(7): p.append(box(0.03, 0.03, 0.24, -0.6 + i * 0.2, -0.36, 0.24, CHROME))
    # Bumerang-Dach: V-förmige, schräg aufsteigende Platte
    bm = bmesh.new(); pts = [(-0.85, -0.5, 0.48), (0.0, -0.42, 0.62), (0.85, -0.5, 0.82), (0.85, 0.48, 0.82), (0.0, 0.42, 0.62), (-0.85, 0.48, 0.48)]
    vs = [bm.verts.new(v) for v in pts]; bm.faces.new((vs[0], vs[1], vs[4], vs[5])); bm.faces.new((vs[1], vs[2], vs[3], vs[4]))
    me = bpy.data.meshes.new("roof"); bm.to_mesh(me); bm.free(); roof = bpy.data.objects.new("roof", me); bpy.context.collection.objects.link(roof)
    sel(roof); m = roof.modifiers.new("s", "SOLIDIFY"); m.thickness = 0.04; bpy.ops.object.modifier_apply(modifier="s"); roof.data.materials.append(ORANGE); p.append(roof)
    p.append(cyl(0.025, 0.9, 0.55, -0.2, 0.9, CHROME, 8))                 # Schildmast mit Stern
    star = bmesh.new(); vs = []
    for i in range(10):
        a = i / 10 * TAU; rr = 0.14 if i % 2 == 0 else 0.06; vs.append(star.verts.new((math.cos(a) * rr, 0, math.sin(a) * rr)))
    star.faces.new(vs); me = bpy.data.meshes.new("star"); star.to_mesh(me); star.free(); st = bpy.data.objects.new("star", me); bpy.context.collection.objects.link(st)
    st.location = (0.55, -0.2, 1.42); sel(st); m = st.modifiers.new("s", "SOLIDIFY"); m.thickness = 0.02; bpy.ops.object.modifier_apply(modifier="s"); bpy.ops.object.transform_apply(location=True)
    st.data.materials.append(PETROL); p.append(st)
    return finish(join(p, "diner"), "diner", smooth=0, bevel=0.006)

def tube():
    t = cyl(0.11, 1.0, rot=(0, math.pi / 2, 0), material=GLASS, verts=28)
    ring = cyl(0.12, 0.03, 0.48, 0, 0, CHROME, 28, rot=(0, math.pi / 2, 0))
    return finish(join([t, ring], "tube"), "tube")

def pylon():
    p = [cyl(0.05, 1.0, z=0.5, material=CREME, verts=12, r2=0.035)]
    for s in (-1, 1):
        a = cyl(0.03, 0.4, s * 0.12, 0, 1.12, CREME, 10); a.rotation_euler = (0, s * 0.55, 0); sel(a); bpy.ops.object.transform_apply(rotation=True); p.append(a)
    p.append(cyl(0.14, 0.04, z=1.32, material=PETROL, verts=24))
    return finish(join(p, "pylon"), "pylon")

def capsule():
    body = lathe("cap", [(0.0, -0.16), (0.05, -0.15), (0.08, -0.1), (0.085, 0.0), (0.08, 0.1), (0.05, 0.15), (0.0, 0.16)], ORANGE, 24)
    body.rotation_euler = (0, math.pi / 2, 0); sel(body); bpy.ops.object.transform_apply(rotation=True)
    win = box(0.12, 0.172, 0.04, 0, 0, 0.03, WINDOW)
    return finish(join([body, win], "capsule"), "capsule")

def car():
    body = lathe("carBody", [(0.0, -0.3), (0.06, -0.28), (0.11, -0.15), (0.12, 0.0), (0.1, 0.18), (0.05, 0.28), (0.0, 0.32)], LILAC, 28)
    body.rotation_euler = (0, math.pi / 2, 0); body.scale = (1, 1.1, 0.6); sel(body); bpy.ops.object.transform_apply(rotation=True, scale=True)
    canopy = sphere(0.09, 0.04, 0, 0.06, GLASS, 20); canopy.scale = (1.3, 1, 0.8); sel(canopy); bpy.ops.object.transform_apply(scale=True)
    fins = [box(0.12, 0.012, 0.09, -0.24, s * 0.08, 0.06, CHROME) for s in (-1, 1)]
    jet = cyl(0.04, 0.06, -0.31, 0, 0, ORANGE, 16, rot=(0, math.pi / 2, 0))
    glow = cyl(0.03, 0.01, -0.345, 0, 0, WINDOW, 16, rot=(0, math.pi / 2, 0))
    return finish(join([body, canopy, jet, glow] + fins, "car"), "car")

def rocket():
    body = lathe("rk", [(0.0, 0.1), (0.09, 0.12), (0.12, 0.4), (0.1, 0.7), (0.05, 0.9), (0.0, 1.0)], CREME, 28)
    band = lathe("rkb", [(0.121, 0.36), (0.123, 0.44), (0.118, 0.48)], ORANGE, 28, caps=False)
    fins = []
    for k in range(3):
        a = k / 3 * TAU; f = box(0.02, 0.18, 0.28, math.cos(a) * 0.15, math.sin(a) * 0.15, 0.22, PETROL); f.rotation_euler = (0, 0, a); sel(f); bpy.ops.object.transform_apply(rotation=True); fins.append(f)
    win = sphere(0.04, 0.11, 0, 0.6, WINDOW, 12)
    return finish(join([body, band, win] + fins, "rocket"), "rocket")

needle(); dome(); discs(); diner(); tube(); pylon(); capsule(); car(); rocket()
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_apply=True, export_yup=True, export_materials="EXPORT", export_texcoords=False)
print("ok", out, sorted(o.name for o in bpy.data.objects))
