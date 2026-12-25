# Die Insel – 3D-Modelle für den Startseiten-Kopf (Dez. 2026, Verfeinerung „Serien-Skins sehen billig aus“), Blender ohne Bildschirm:
#   .bvenv/bin/python tools/blender/insel.py assets/skins/models/insel.glb
# Teile: fuselage (Rumpfstück eines Verkehrsflugzeugs entlang X, Mitte bei 0, Bug bei -X, Abrisskante bei +X, Radius 1,9),
# wing (Tragfläche mit Pfeilung, Wurzel bei 0, zeigt in -Z), engine (Triebwerk mit Fan-Schaufeln, Achse X), palm (Palme, Fuß bei 0, ~9 m),
# suitcase (Koffer), hatch (runde Luke mit Handrad, liegt flach). Materialnamen: hull, stripe, dark, glass, trunk, leaf, case, rust, metal.
import bpy, bmesh, math, sys, random

out = sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
TAU = math.tau
random.seed(5)

def mat(name, color, metal=0.0, rough=0.5):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1); b.inputs["Metallic"].default_value = metal; b.inputs["Roughness"].default_value = rough
    return m

HULL = mat("hull", (0.86, 0.86, 0.83), 0.55, 0.42)
STRIPE = mat("stripe", (0.16, 0.33, 0.6), 0.3, 0.45)
DARK = mat("dark", (0.04, 0.04, 0.05), 0.0, 0.6)
GLASS = mat("glass", (0.08, 0.1, 0.12), 0.0, 0.15)
TRUNK = mat("trunk", (0.33, 0.25, 0.17), 0.0, 0.95)
LEAF = mat("leaf", (0.12, 0.24, 0.12), 0.0, 0.75)
CASE = mat("case", (0.45, 0.16, 0.1), 0.0, 0.6)
RUST = mat("rust", (0.35, 0.2, 0.12), 0.6, 0.7)
METAL = mat("metal", (0.55, 0.56, 0.58), 0.9, 0.4)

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

def box(sx, sy, sz, x=0, y=0, z=0, material=HULL, rot=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z)); o = bpy.context.active_object
    o.scale = (sx, sy, sz)
    if rot: o.rotation_euler = rot
    sel(o); bpy.ops.object.transform_apply(scale=True, rotation=True); o.data.materials.append(material); return o

def cyl(r, h, x=0, y=0, z=0, material=HULL, verts=32, rot=None, r2=None):
    if r2 is None: bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=(x, y, z))
    else: bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r2, depth=h, location=(x, y, z))
    o = bpy.context.active_object
    if rot: o.rotation_euler = rot; sel(o); bpy.ops.object.transform_apply(rotation=True)
    o.data.materials.append(material); return o

def fuselage():
    """Rohr mit gezackter Abrisskante: Ringe entlang X, der letzte Ring unregelmäßig zurückgesetzt; Bug als Halbkugel-Ellipsoid"""
    R, L, segs, nx = 1.9, 12.0, 48, 24
    bm = bmesh.new(); rings = []
    for k in range(nx + 1):
        x = -L / 2 + k / nx * L; ring = []
        for i in range(segs):
            a = i / segs * TAU
            xx = x if k < nx else x - random.random() * 1.3 - (0.6 if i % 7 == 0 else 0)
            ring.append(bm.verts.new((xx, math.sin(a) * R, math.cos(a) * R)))
        rings.append(ring)
    for a_, b_ in zip(rings, rings[1:]):
        for i in range(segs):
            j = (i + 1) % segs; bm.faces.new((a_[i], a_[j], b_[j], b_[i]))
    me = bpy.data.meshes.new("tube"); bm.to_mesh(me); bm.free()
    tube = bpy.data.objects.new("tube", me); bpy.context.collection.objects.link(tube); tube.data.materials.append(HULL)
    sel(tube); m = tube.modifiers.new("s", "SOLIDIFY"); m.thickness = 0.06; bpy.ops.object.modifier_apply(modifier="s")
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=R, location=(-L / 2, 0, 0)); nose = bpy.context.active_object
    nose.scale = (1.9, 1, 1); sel(nose); bpy.ops.object.transform_apply(scale=True)
    bm = bmesh.new(); bm.from_mesh(nose.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.x > -L / 2 + 0.001], context="VERTS"); bm.to_mesh(nose.data); bm.free()
    nose.data.materials.append(HULL)
    p = [tube, nose]
    for i in range(16):                                                     # Fensterreihe (beide Seiten)
        for s in (-1, 1):
            p.append(box(0.26, 0.05, 0.36, -4.8 + i * 0.62, s * 1.89, 0.45, GLASS))
    for s in (-1, 1):                                                       # Cockpitfenster
        for k in range(3): p.append(box(0.3, 0.05, 0.24, -L / 2 - 1.9 + 0.7 + k * 0.32, s * 1.25, 0.95, GLASS, rot=(s * 0.6, 0, 0)))
    p.append(box(0.9, 0.05, 1.5, -3.6, 1.9, 0.05, DARK))                     # Tür (Umriss als dunkle Fläche)
    p.append(box(0.8, 0.06, 1.4, -3.6, 1.91, 0.05, HULL))
    # Zierstreifen unter den Fenstern
    st = cyl(R + 0.01, L * 0.93, -0.3, 0, 0, STRIPE, 48, rot=(0, math.pi / 2, 0))
    bm = bmesh.new(); bm.from_mesh(st.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not (-0.05 < f.calc_center_median().z < 0.18)], context="FACES"); bm.to_mesh(st.data); bm.free()
    p.append(st)
    return finish(join(p, "fuselage"), "fuselage", smooth=35)

def wing():
    bm = bmesh.new(); prof = [(0, 0), (0.25, 0.09), (0.6, 0.11), (1.0, 0.0), (0.6, -0.03), (0.25, -0.04)]
    def sect(z, chord, sweep, thick):
        return [bm.verts.new((sweep + x * chord, y * chord * thick * 4, z)) for (x, y) in prof]
    a_ = sect(0, 3.4, 0, 0.12); b_ = sect(-10.0, 1.2, 3.8, 0.1)
    n = len(prof)
    for i in range(n):
        j = (i + 1) % n; bm.faces.new((a_[i], a_[j], b_[j], b_[i]))
    bm.faces.new(list(reversed(a_))); bm.faces.new(b_)
    me = bpy.data.meshes.new("wing"); bm.to_mesh(me); bm.free()
    w = bpy.data.objects.new("wing", me); bpy.context.collection.objects.link(w); w.data.materials.append(HULL)
    flap = box(0.08, 0.06, 4.0, 3.25, -0.02, -2.4, STRIPE, rot=(0, 0.15, 0))
    return finish(join([w, flap], "wing"), "wing", smooth=30)

def engine():
    bm = bmesh.new(); segs = 40; prof = [(0.82, -1.4), (0.9, -1.2), (0.92, -0.6), (0.86, 0.6), (0.72, 1.2), (0.6, 1.4)]
    rings = [[bm.verts.new((x, math.sin(i / segs * TAU) * r, math.cos(i / segs * TAU) * r)) for i in range(segs)] for (r, x) in prof]
    for a_, b_ in zip(rings, rings[1:]):
        for i in range(segs):
            j = (i + 1) % segs; bm.faces.new((a_[i], a_[j], b_[j], b_[i]))
    me = bpy.data.meshes.new("nac"); bm.to_mesh(me); bm.free()
    nac = bpy.data.objects.new("nac", me); bpy.context.collection.objects.link(nac); nac.data.materials.append(HULL)
    sel(nac); m = nac.modifiers.new("s", "SOLIDIFY"); m.thickness = 0.04; bpy.ops.object.modifier_apply(modifier="s")
    p = [nac, cyl(0.16, 0.5, -1.15, 0, 0, METAL, 24, rot=(0, math.pi / 2, 0), r2=0.02)]
    for k in range(18):                                                      # Fan-Schaufeln
        a = k / 18 * TAU
        p.append(box(0.04, 0.6, 0.12, -1.25, math.sin(a) * 0.45, math.cos(a) * 0.45, METAL, rot=(a + 0.4, 0, 0)))
    p.append(cyl(0.78, 0.05, -1.3, 0, 0, DARK, 40, rot=(0, math.pi / 2, 0)))
    p.append(cyl(0.45, 0.6, 1.55, 0, 0, DARK, 24, rot=(0, math.pi / 2, 0), r2=0.3))
    return finish(join(p, "engine"), "engine", smooth=35)

def palm():
    pts = []; H = 9.0; lean = 1.6
    for k in range(17):
        u = k / 16; pts.append((math.sin(u * 1.3) * lean, 0, u * H))
    parts = []
    for k in range(16):                                                      # Stamm aus Ringen (Blattnarben)
        (x0, _, z0), (x1, _, z1) = pts[k], pts[k + 1]
        r0 = 0.26 - k * 0.006
        c = cyl(r0, (z1 - z0) * 1.02, (x0 + x1) / 2, 0, (z0 + z1) / 2, TRUNK, 10, r2=r0 * 0.88)
        c.rotation_euler = (0, math.atan2(x1 - x0, z1 - z0), 0); sel(c); bpy.ops.object.transform_apply(rotation=True); parts.append(c)
    tx, _, tz = pts[-1]
    for k in range(12):                                                      # Wedel: gebogene, gefiederte Bänder
        a = k / 12 * TAU + random.random() * 0.3; L = 3.6 + random.random() * 1.0; droop = 0.5 + random.random() * 0.5
        bm = bmesh.new(); prev = None
        for i in range(13):
            u = i / 12; d = u * L; w = math.sin(u * math.pi) * (0.55 - 0.25 * u)
            cx = tx + math.cos(a) * d; cy = math.sin(a) * d; cz = tz + 0.6 * u - droop * u * u * 2.6
            nx, ny = -math.sin(a), math.cos(a)
            l = bm.verts.new((cx + nx * w, cy + ny * w, cz - w * 0.25)); m_ = bm.verts.new((cx, cy, cz + 0.05)); rr = bm.verts.new((cx - nx * w, cy - ny * w, cz - w * 0.25))
            if prev: bm.faces.new((prev[0], prev[1], m_, l)); bm.faces.new((prev[1], prev[2], rr, m_))
            prev = (l, m_, rr)
        me = bpy.data.meshes.new("frond"); bm.to_mesh(me); bm.free()
        f = bpy.data.objects.new("frond", me); bpy.context.collection.objects.link(f); f.data.materials.append(LEAF); parts.append(f)
    for k in range(5): parts.append(bpy.data.objects.new("x", None)) if False else None
    for k in range(4):                                                       # Kokosnüsse
        a = k / 4 * TAU; bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=0.16, location=(tx + math.cos(a) * 0.25, math.sin(a) * 0.25, tz - 0.25))
        c = bpy.context.active_object; c.data.materials.append(TRUNK); parts.append(c)
    parts = [p for p in parts if p is not None]
    return finish(join(parts, "palm"), "palm", smooth=50)

def suitcase():
    p = [box(0.7, 0.24, 0.5, z=0.25, material=CASE), box(0.72, 0.02, 0.52, y=0.0, z=0.25, material=METAL)]
    p.append(box(0.22, 0.04, 0.04, z=0.53, material=DARK)); p += [box(0.04, 0.04, 0.06, x=s * 0.1, z=0.5, material=DARK) for s in (-1, 1)]
    return finish(join(p, "suitcase"), "suitcase", smooth=0, bevel=0.02)

def hatch():
    p = [cyl(0.9, 0.12, z=0.06, material=RUST, verts=48), cyl(0.75, 0.04, z=0.14, material=METAL, verts=48)]
    for k in range(12):
        a = k / 12 * TAU; p.append(cyl(0.035, 0.03, math.cos(a) * 0.82, math.sin(a) * 0.82, 0.13, METAL, 10))
    bpy.ops.mesh.primitive_torus_add(major_radius=0.32, minor_radius=0.035, major_segments=40, minor_segments=8, location=(0, 0, 0.26)); wheel = bpy.context.active_object
    wheel.data.materials.append(METAL); p.append(wheel)
    for k in range(4):
        a = k / 4 * TAU; p.append(box(0.62, 0.04, 0.03, 0, 0, 0.26, METAL, rot=(0, 0, a)))
    p.append(cyl(0.06, 0.14, z=0.2, material=METAL, verts=16))
    return finish(join(p, "hatch"), "hatch", smooth=35)

fuselage(); wing(); engine(); palm(); suitcase(); hatch()
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_apply=True, export_yup=True, export_materials="EXPORT", export_texcoords=False)
print("ok", out, sorted(o.name for o in bpy.data.objects))
