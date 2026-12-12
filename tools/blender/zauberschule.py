# Zauberschule – 3D-Modelle für den Startseiten-Kopf (Dez. 2026), gebaut mit Blender ohne Bildschirm:
#   python3 -m venv .bvenv && .bvenv/bin/pip install bpy==4.2.0
#   .bvenv/bin/python tools/blender/zauberschule.py assets/skins/models/zauberschule.glb
# Maße in Metern wie in assets/skins/zauberschule-3d.js. Jedes Teil ist ein eigenes Objekt (Name = Teil), das Skript dort
# setzt sie zusammen (Kerzen, Kelche und Teller als InstancedMesh). Keine Texturen – Stein bekommt im Browser eine Canvas-Textur.
import bpy, bmesh, math, sys, random
from mathutils import Vector

out = sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(7)

def mat(name, color, metal=0.0, rough=0.5, emit=None, emit_strength=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = emit_strength
    return m

GOLD = mat("gold", (0.80, 0.56, 0.20), 1.0, 0.22)
WAX = mat("wax", (0.92, 0.88, 0.78), 0.0, 0.55, (0.55, 0.32, 0.10), 0.35)
WICK = mat("wick", (0.05, 0.04, 0.03), 0.0, 0.9)
WOOD = mat("wood", (0.20, 0.10, 0.05), 0.0, 0.45)
STONE = mat("stone", (0.42, 0.38, 0.33), 0.0, 0.9)
GLASS = mat("glass", (0.18, 0.26, 0.62), 0.0, 0.3, (0.20, 0.30, 0.75), 1.6)
LEAD = mat("lead", (0.04, 0.04, 0.05), 0.6, 0.5)

def finish(obj, name, material, smooth=True, bevel=0.0, segs=2):
    obj.name = name; obj.data.name = name
    obj.data.materials.clear(); obj.data.materials.append(material)
    bpy.context.view_layer.objects.active = obj
    if bevel:
        mod = obj.modifiers.new("b", "BEVEL"); mod.width = bevel; mod.segments = segs; mod.limit_method = "ANGLE"
        bpy.ops.object.modifier_apply(modifier="b")
    if smooth:
        for o in bpy.context.selected_objects: o.select_set(False)
        obj.select_set(True); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
    return obj

def lathe(name, profile, material, segs=32):
    """profile: [(r, y)] von unten nach oben; dreht um die Y-Achse (glTF: Y oben)"""
    bm = bmesh.new()
    rings = []
    for (r, y) in profile:
        ring = [bm.verts.new((r * math.cos(a), r * math.sin(a), y)) for a in [i / segs * math.tau for i in range(segs)]]
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for i in range(segs):
            j = (i + 1) % segs
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    ob.rotation_euler = (math.radians(-90), 0, 0)   # Z (Blender) → Y (glTF) passiert beim Export, hier steht die Figur schon richtig
    ob.rotation_euler = (0, 0, 0)
    return finish(ob, name, material)

# ---------- Kerze: Wachskörper mit unregelmäßigem, abgeschmolzenem Rand und Tropfen ----------
def candle():
    bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=0.05, depth=0.5, location=(0, 0, -0.25))
    ob = bpy.context.active_object
    bm = bmesh.new(); bm.from_mesh(ob.data)
    for v in bm.verts:
        if v.co.z > -0.01:   # oberer Rand: wellig abgeschmolzen
            v.co.z -= random.uniform(0.0, 0.018)
    bm.to_mesh(ob.data); bm.free()
    finish(ob, "candle", WAX, bevel=0.006)
    drips = []
    for k in range(4):   # Tropfen am Rand
        a = random.uniform(0, math.tau); L = random.uniform(0.05, 0.16)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=0.012, location=(0.05 * math.cos(a), 0.05 * math.sin(a), -L / 2))
        d = bpy.context.active_object; d.scale = (1, 1, L / 0.024); bpy.ops.object.transform_apply(scale=True)
        d.data.materials.append(WAX); drips.append(d)
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.004, depth=0.04, location=(0, 0, 0.005))
    w = bpy.context.active_object; w.data.materials.append(WICK)
    for o in drips + [w]: o.select_set(True)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob; bpy.ops.object.join()
    ob.name = "candle"; return ob

candle()

# ---------- Kelch und Teller (Drehkörper) ----------
lathe("goblet", [(0.0, 0.0), (0.085, 0.0), (0.09, 0.008), (0.03, 0.02), (0.018, 0.05), (0.03, 0.075), (0.018, 0.1), (0.016, 0.14),
                 (0.06, 0.17), (0.095, 0.22), (0.108, 0.29), (0.11, 0.33), (0.1, 0.33), (0.098, 0.29), (0.085, 0.23), (0.0, 0.2)], GOLD, 28)
lathe("plate", [(0.0, 0.0), (0.14, 0.0), (0.18, 0.016), (0.185, 0.022), (0.175, 0.022), (0.135, 0.008), (0.0, 0.008)], GOLD, 32)

# ---------- Spitzbogenfenster: Rahmen mit zwei Lanzetten und Vierpass ----------
def arch_points(w, h, n=14):
    """Spitzbogen-Umriss (gleichseitig) von links unten über die Spitze nach rechts unten, Breite w, Kämpferhöhe h"""
    pts = [(-w / 2, 0), (-w / 2, h)]
    R = w
    for i in range(1, n + 1):   # linker Bogen: Mittelpunkt rechts unten
        a = math.pi - i / n * (math.pi / 3)
        pts.append((w / 2 + R * math.cos(a), h + R * math.sin(a)))
    for i in range(n - 1, -1, -1):
        a = i / n * (math.pi / 3)
        pts.append((-w / 2 + R * math.cos(a), h + R * math.sin(a)))
    pts.append((w / 2, 0))
    return pts

def outline_mesh(name, outer, inner_list, depth, material):
    """Fläche mit Löchern, extrudiert (Rahmen); Kurve mit Füllung"""
    cu = bpy.data.curves.new(name, "CURVE"); cu.dimensions = "2D"; cu.fill_mode = "BOTH"; cu.extrude = depth / 2
    for pts in [outer] + inner_list:
        sp = cu.splines.new("POLY"); sp.points.add(len(pts) - 1)
        for p, (x, y) in zip(sp.points, pts): p.co = (x, y, 0, 1)
        sp.use_cyclic_u = True
    ob = bpy.data.objects.new(name, cu); bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    bpy.ops.object.convert(target="MESH")
    ob = bpy.context.active_object
    return finish(ob, name, material, smooth=False)

def scale_pts(pts, k, dy=0.0):
    return [(x * k, (y - dy) * k + dy) for (x, y) in pts]

W, H = 1.6, 3.6
outer = arch_points(W + 0.36, H)
outer = [(x, y - 0.0) for (x, y) in outer]
hole = arch_points(W, H)
win = outline_mesh("windowFrame", outer, [hole], 0.22, STONE)
# Lanzetten-Mittelpfosten + Maßwerk als dünne Bleiruten/Stäbe
def bar(name, a, b, t, d, material):
    (x1, y1), (x2, y2) = a, b
    L = math.hypot(x2 - x1, y2 - y1)
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x1 + x2) / 2, (y1 + y2) / 2, 0))
    o = bpy.context.active_object; o.scale = (L, t, d); o.rotation_euler = (0, 0, math.atan2(y2 - y1, x2 - x1))
    bpy.ops.object.transform_apply(scale=True, rotation=True); o.data.materials.append(material); return o
parts = [bar("m", (0, 0), (0, H + 0.2), 0.09, 0.16, STONE)]
for k in range(1, 6): parts.append(bar("h", (-W / 2, k * 0.62), (W / 2, k * 0.62), 0.025, 0.05, LEAD))
# Vierpass oben
bpy.ops.mesh.primitive_torus_add(major_radius=0.28, minor_radius=0.035, major_segments=36, minor_segments=8, location=(0, H + 0.62, 0), rotation=(math.pi / 2, 0, 0))
t = bpy.context.active_object; t.data.materials.append(STONE); parts.append(t)
for o in parts: o.select_set(True)
win.select_set(True); bpy.context.view_layer.objects.active = win; bpy.ops.object.join(); win.name = "windowFrame"
# Glas als eigene Fläche (leuchtet)
cu_pts = hole
glass = outline_mesh("windowGlass", cu_pts, [], 0.01, GLASS)
# Fenster aufrichten: gebaut in der XY-Ebene, stehen soll es senkrecht (Blender-Z = oben)
for o in (bpy.data.objects["windowFrame"], glass):
    for x in bpy.context.selected_objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o
    o.rotation_euler = (math.pi / 2, 0, 0); bpy.ops.object.transform_apply(rotation=True)

# ---------- Bündelpfeiler: vier Dienste um einen Kern, Sockel und Kapitell ----------
def pillar(Ht=13.0):
    objs = []
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.26, depth=Ht, location=(0, 0, Ht / 2)); objs.append(bpy.context.active_object)
    for k in range(4):
        a = k / 4 * math.tau + math.pi / 4
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.1, depth=Ht, location=(0.27 * math.cos(a), 0.27 * math.sin(a), Ht / 2)); objs.append(bpy.context.active_object)
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.52, depth=0.5, location=(0, 0, 0.25)); objs.append(bpy.context.active_object)
    bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.5, radius2=0.36, depth=0.25, location=(0, 0, 0.62)); objs.append(bpy.context.active_object)
    bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.36, radius2=0.56, depth=0.5, location=(0, 0, 7.4)); objs.append(bpy.context.active_object)
    for o in objs: o.data.materials.append(STONE); o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join()
    ob = bpy.context.active_object; return finish(ob, "pillar", STONE, smooth=True)
pillar()

# ---------- Tafel (1 m lang, wird im Browser gestreckt) und Bank ----------
def table():
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.8)); top = bpy.context.active_object; top.scale = (1.2, 1.0, 0.1)
    bpy.ops.object.transform_apply(scale=True); finish(top, "tableTop", WOOD, smooth=False, bevel=0.02, segs=3)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.4)); leg = bpy.context.active_object; leg.scale = (0.9, 0.12, 0.72)
    bpy.ops.object.transform_apply(scale=True); finish(leg, "tableLeg", WOOD, smooth=False, bevel=0.015)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.45)); b = bpy.context.active_object; b.scale = (0.38, 1.0, 0.07)
    bpy.ops.object.transform_apply(scale=True); finish(b, "bench", WOOD, smooth=False, bevel=0.012)
table()

# glTF: Y nach oben (der Exporter dreht Z→Y)
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_apply=True, export_yup=True, export_normals=True,
                          export_materials="EXPORT", export_cameras=False, export_lights=False)
print("geschrieben:", out)
