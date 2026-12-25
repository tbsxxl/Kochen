# Nordwall – 3D-Modelle für den Startseiten-Kopf (Dez. 2026, Verfeinerung „Serien-Skins sehen billig aus“), Blender ohne Bildschirm:
#   python3 -m venv .bvenv && .bvenv/bin/pip install bpy==4.2.0
#   .bvenv/bin/python tools/blender/nordwall.py assets/skins/models/nordwall.glb
# Teile (Name = Objekt): keep, round, gate (Burgen aus Messing/Bronze, Fuß bei y=0), gearA, gearB (Zahnräder mit Speichen, liegen flach),
# armRing0..3, armBand, armCore, armStand (Armillarsphäre, Mittelpunkt bei 0), wall (Eismauer-Abschnitt, 1 m lang, wird gereiht).
# Maße in Metern wie in assets/skins/nordwall-3d.js. Keine Texturen.
import bpy, bmesh, math, sys
from mathutils import Matrix

out = sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
TAU = math.tau

def mat(name, color, metal=0.0, rough=0.5, emit=None, strength=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = strength
    return m

BRASS = mat("brass", (0.78, 0.55, 0.24), 1.0, 0.3)
BRONZE = mat("bronze", (0.48, 0.30, 0.14), 1.0, 0.42)
IRON = mat("iron", (0.16, 0.17, 0.19), 0.85, 0.5)
RED = mat("banner", (0.50, 0.07, 0.06), 0.0, 0.8)
ICE = mat("ice", (0.78, 0.88, 0.96), 0.0, 0.18)
CORE = mat("core", (1.0, 0.62, 0.22), 0.0, 0.4, (1.0, 0.5, 0.12), 6.0)

def sel(o):
    for x in bpy.context.selected_objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o

def finish(o, name, material=None, bevel=0.0, smooth=40):
    o.name = name; o.data.name = name
    if material is not None:
        o.data.materials.clear(); o.data.materials.append(material)
    sel(o)
    if bevel:
        m = o.modifiers.new("b", "BEVEL"); m.width = bevel; m.segments = 1; m.limit_method = "ANGLE"
        bpy.ops.object.modifier_apply(modifier="b")
    if smooth: bpy.ops.object.shade_smooth_by_angle(angle=math.radians(smooth))
    return o

def join(objs, name):
    sel(objs[0])
    for o in objs[1:]: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join(); o = bpy.context.active_object; o.name = name; o.data.name = name
    return o

def box(sx, sy, sz, x=0, y=0, z=0, material=BRONZE, rz=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z)); o = bpy.context.active_object
    o.scale = (sx, sy, sz); o.rotation_euler = (0, 0, rz); sel(o); bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    o.data.materials.append(material); return o

def cyl(r, h, x=0, y=0, z=0, material=BRONZE, verts=32, r2=None):
    if r2 is None: bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=(x, y, z))
    else: bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r2, depth=h, location=(x, y, z))
    o = bpy.context.active_object; o.data.materials.append(material); return o

def crenels(r_or_w, z, n, round_=True, depth=0.06, h=0.07, material=BRASS):
    """Zinnen: rund (Kreis mit Radius) oder eckig (Quadrat mit halber Breite)"""
    parts = []
    if round_:
        for i in range(n):
            a = i / n * TAU
            parts.append(box(0.07, depth, h, math.cos(a) * r_or_w, math.sin(a) * r_or_w, z, material, rz=a + math.pi / 2))
    else:
        w = r_or_w; k = n // 4
        for s in range(4):
            for i in range(k):
                t = -w + (i + 0.5) * (2 * w / k)
                x, y = [(t, -w), (w, t), (-t, w), (-w, -t)][s]
                parts.append(box(0.07 if s % 2 == 0 else depth, depth if s % 2 == 0 else 0.07, h, x, y, z, material))
    return parts

def slits(r, z, n, material=IRON, round_=True, w=None):
    parts = []
    for i in range(n):
        a = i / n * TAU + 0.3
        if round_: parts.append(box(0.025, 0.02, 0.1, math.cos(a) * (r + 0.004), math.sin(a) * (r + 0.004), z, material, rz=a + math.pi / 2))
    return parts

# ---------- Burgen (Fuß bei z=0; im Export wird Blender-Z zu glTF-Y) ----------
def keep():
    p = [box(0.62, 0.62, 0.16, z=0.08, material=IRON)]                     # Sockel
    p.append(box(0.5, 0.5, 1.0, z=0.66, material=BRONZE))                  # Turmkörper
    for z in (0.32, 0.62, 0.92):                                            # Gesimsbänder
        p.append(box(0.54, 0.54, 0.035, z=z, material=BRASS))
    p.append(box(0.6, 0.6, 0.05, z=1.18, material=BRASS))                  # Wehrgang
    p += crenels(0.29, 1.245, 16, round_=False)
    for s in range(4):                                                      # Schießscharten
        a = s * math.pi / 2
        for z in (0.47, 0.77):
            p.append(box(0.025, 0.02, 0.11, math.cos(a) * 0.252, math.sin(a) * 0.252, z, IRON, rz=a + math.pi / 2))
    for cx in (-0.25, 0.25):                                                # Ecktürmchen
        for cy in (-0.25, 0.25):
            p.append(cyl(0.08, 0.3, cx, cy, 1.34, BRONZE, 16))
            p.append(cyl(0.1, 0.22, cx, cy, 1.6, IRON, 16, r2=0.0))
    p.append(cyl(0.012, 0.5, 0, 0, 1.45, IRON, 8))                         # Fahnenstange
    flag = box(0.22, 0.008, 0.12, 0.11, 0, 1.62, RED); p.append(flag)
    return finish(join(p, "keep"), "keep", None, bevel=0.006)

def round_tower():
    p = [cyl(0.36, 0.14, z=0.07, material=IRON, verts=28)]
    p.append(cyl(0.3, 1.25, z=0.765, material=BRONZE, verts=28, r2=0.26))  # leicht konisch
    for z in (0.4, 0.8, 1.2): p.append(cyl(0.31 - z * 0.03, 0.03, z=z, material=BRASS, verts=28))
    p.append(cyl(0.34, 0.06, z=1.42, material=BRASS, verts=28))
    p += crenels(0.32, 1.49, 14)
    p += slits(0.285, 0.6, 5) + slits(0.27, 1.0, 5)
    p.append(cyl(0.3, 0.55, z=1.8, material=IRON, verts=28, r2=0.0))       # Kegeldach
    p.append(cyl(0.012, 0.32, z=2.2, material=IRON, verts=8))
    p.append(box(0.18, 0.008, 0.1, 0.09, 0, 2.28, RED))
    return finish(join(p, "round"), "round", None, bevel=0.004)

def gate():
    p = []
    for x in (-0.36, 0.36):
        p.append(cyl(0.2, 0.12, x, 0, 0.06, IRON, 24))
        p.append(cyl(0.17, 0.95, x, 0, 0.6, BRONZE, 24))
        p.append(cyl(0.19, 0.05, x, 0, 1.1, BRASS, 24))
        p += [o for o in crenels(0.18, 1.16, 8)]
        for o in p[-8:]: o.location.x += x
        p.append(cyl(0.18, 0.36, x, 0, 1.36, IRON, 24, r2=0.0))
    wall = box(0.56, 0.22, 0.7, 0, 0, 0.35, BRONZE)                       # Mauer zwischen den Türmen …
    arch = cyl(0.14, 0.4, 0, 0, 0.3, BRONZE, 24); arch.rotation_euler = (math.pi / 2, 0, 0)
    sel(arch); bpy.ops.object.transform_apply(rotation=True)
    hole = box(0.28, 0.4, 0.3, 0, 0, 0.15, BRONZE)                        # … mit Torbogen (Boolean)
    for cutter in (arch, hole):
        m = wall.modifiers.new("cut", "BOOLEAN"); m.object = cutter; m.operation = "DIFFERENCE"
        sel(wall); bpy.ops.object.modifier_apply(modifier="cut")
        bpy.data.objects.remove(cutter, do_unlink=True)
    p.append(wall)
    p.append(box(0.6, 0.26, 0.04, 0, 0, 0.72, BRASS))
    for i in range(5): p.append(box(0.06, 0.24, 0.06, -0.2 + i * 0.1, 0, 0.77, BRASS))
    p.append(box(0.24, 0.02, 0.26, 0, 0.115, 0.14, IRON))                  # Fallgitter
    return finish(join(p, "gate"), "gate", None, bevel=0.004)

# ---------- Zahnräder mit Speichen und Nabe ----------
def gear(name, R, teeth, depth, material):
    bm = bmesh.new()
    n = teeth * 4; outer = []
    for i in range(n):
        a = i / n * TAU; tip = (i % 4) in (1, 2)
        r = R if tip else R * 0.86
        outer.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, 0)))
    ring = [bm.verts.new((math.cos(i / n * TAU) * R * 0.72, math.sin(i / n * TAU) * R * 0.72, 0)) for i in range(n)]
    for i in range(n):
        j = (i + 1) % n; bm.faces.new((outer[i], outer[j], ring[j], ring[i]))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    sel(o); m = o.modifiers.new("s", "SOLIDIFY"); m.thickness = depth; bpy.ops.object.modifier_apply(modifier="s")
    o.data.materials.append(material)
    parts = [o, cyl(R * 0.2, depth * 1.6, z=-depth / 2, material=material, verts=24), cyl(R * 0.08, depth * 2.2, z=-depth / 2, material=IRON, verts=16)]
    for k in range(5):                                                       # Speichen
        a = k / 5 * TAU
        parts.append(box(R * 0.56, R * 0.09, depth * 0.8, math.cos(a) * R * 0.45, math.sin(a) * R * 0.45, -depth / 2, material, rz=a))
    return finish(join(parts, name), name, None, bevel=depth * 0.12, smooth=30)

# ---------- Armillarsphäre ----------
def torus(name, R, r, material, maj=72, minr=6):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=maj, minor_segments=minr)
    o = bpy.context.active_object; o.data.materials.append(material); return o

def arm_ring(name, R, w, material, ticks=0, numerals=False):
    """flacher Ring (Band) mit eingravierten Teilstrichen"""
    o = torus(name, R, w, material); o.scale = (1, 1, 0.38); sel(o); bpy.ops.object.transform_apply(scale=True)
    parts = [o]
    for k in range(ticks):
        a = k / ticks * TAU; L = 0.075 if k % 6 == 0 else 0.04
        parts.append(box(0.008, L, w * 0.9, math.cos(a) * (R + w * 0.9), math.sin(a) * (R + w * 0.9), 0, BRONZE, rz=a + math.pi / 2))
    if numerals:
        for k in range(12):                                                  # kleine erhabene Plättchen statt Zahlen
            a = k / 12 * TAU + TAU / 24
            parts.append(box(0.05, 0.022, w * 1.1, math.cos(a) * (R - w * 0.2), math.sin(a) * (R - w * 0.2), 0, BRASS, rz=a + math.pi / 2))
    j = join(parts, name); j.rotation_euler = (math.pi / 2, 0, 0); sel(j); bpy.ops.object.transform_apply(rotation=True)
    return finish(j, name, None, smooth=30)

def armillary():
    arm_ring("armRing0", 1.15, 0.05, BRASS, ticks=48, numerals=True)
    arm_ring("armRing1", 1.02, 0.04, BRONZE, ticks=24)
    arm_ring("armRing2", 0.9, 0.035, BRASS)
    arm_ring("armRing3", 0.78, 0.03, BRONZE)
    band = torus("armBand", 1.08, 0.1, BRONZE, 96, 6); band.scale = (1, 1, 0.22); sel(band); bpy.ops.object.transform_apply(scale=True)
    parts = [band]
    for k in range(12):                                                      # Tierkreis-Felder als erhabene Blöcke auf dem Band
        a = k / 12 * TAU
        parts.append(box(0.12, 0.02, 0.05, math.cos(a) * 1.18, math.sin(a) * 1.18, 0, BRASS, rz=a + math.pi / 2))
    finish(join(parts, "armBand"), "armBand", None, smooth=30)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=0.26); core = bpy.context.active_object
    core.data.materials.append(CORE); finish(core, "armCore", None, smooth=0)
    st = [cyl(0.02, 2.9, material=BRASS, verts=12)]                          # Achse (liegt hier entlang Z = später Y)
    st.append(cyl(0.035, 1.2, z=-1.75, material=BRASS, verts=20, r2=0.06))
    st.append(cyl(0.2, 0.08, z=-2.35, material=BRONZE, verts=28))
    for k in range(3):                                                       # Klauenfüße
        a = k / 3 * TAU
        f = box(0.06, 0.28, 0.05, math.cos(a) * 0.22, math.sin(a) * 0.22, -2.38, BRONZE, rz=a + math.pi / 2); st.append(f)
    for o in st: pass
    finish(join(st, "armStand"), "armStand", None, smooth=30)

# ---------- Eismauer (1 m langer Abschnitt, wird im Browser gereiht) ----------
def wall():
    p = [box(1.0, 0.5, 0.9, z=0.45, material=ICE)]
    for i in range(5):                                                       # unregelmäßige Blöcke an der Front
        p.append(box(0.18, 0.06, 0.12 + (i % 3) * 0.05, -0.4 + i * 0.2, -0.27, 0.12 + (i % 2) * 0.35, ICE))
    p.append(box(1.0, 0.56, 0.05, z=0.92, material=ICE))
    for i in range(6): p.append(box(0.08, 0.1, 0.07, -0.42 + i * 0.17, -0.24, 0.98, ICE))
    return finish(join(p, "wall"), "wall", None, bevel=0.01, smooth=0)

keep(); round_tower(); gate()
gear("gearA", 0.46, 14, 0.1, BRASS); gear("gearB", 0.34, 10, 0.09, BRONZE)
armillary(); wall()

bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_apply=True, export_yup=True, export_materials="EXPORT", export_texcoords=False)
print("ok", out, [o.name for o in bpy.data.objects])
