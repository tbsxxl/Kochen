# Akte (Insel im Sturm) – 3D-Modelle für den Startseiten-Kopf (Dez. 2026, Verfeinerung „Serien-Skins sehen billig aus“), Blender ohne Bildschirm:
#   .bvenv/bin/python tools/blender/akte.py assets/skins/models/akte.glb
# Teile: lighthouse (Leuchtturm, Fuß bei 0, Laterne bei y≈15,3), asylum (langer Backsteinbau mit Mittelturm, Fuß bei 0, Front zeigt +Z, 26 m breit),
# fence (Zaunfeld 4 m entlang X). Materialnamen: stone, darkstone, iron, glass, lamp, brick, roof, window, litwindow – im Browser ersetzt.
import bpy, bmesh, math, sys, random

out = sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
TAU = math.tau
random.seed(11)

def mat(name, color, metal=0.0, rough=0.5, emit=None, strength=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1); b.inputs["Metallic"].default_value = metal; b.inputs["Roughness"].default_value = rough
    if emit: b.inputs["Emission Color"].default_value = (*emit, 1); b.inputs["Emission Strength"].default_value = strength
    return m

STONE = mat("stone", (0.55, 0.55, 0.52), 0.0, 0.9)
DSTONE = mat("darkstone", (0.32, 0.32, 0.31), 0.0, 0.9)
IRON = mat("iron", (0.08, 0.08, 0.09), 0.8, 0.5)
GLASS = mat("glass", (0.9, 0.85, 0.7), 0.0, 0.1)
LAMP = mat("lamp", (1.0, 0.95, 0.8), 0.0, 0.3, (1.0, 0.92, 0.7), 10.0)
BRICK = mat("brick", (0.42, 0.22, 0.16), 0.0, 0.9)
ROOF = mat("roof", (0.1, 0.11, 0.12), 0.2, 0.7)
WIN = mat("window", (0.03, 0.035, 0.04), 0.0, 0.3)
LIT = mat("litwindow", (1.0, 0.78, 0.45), 0.0, 0.4, (1.0, 0.7, 0.35), 4.0)

def sel(o):
    for x in bpy.context.selected_objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o

def finish(o, name, smooth=35, bevel=0.0):
    o.name = name; o.data.name = name; sel(o)
    if bevel:
        m = o.modifiers.new("b", "BEVEL"); m.width = bevel; m.segments = 1; m.limit_method = "ANGLE"; bpy.ops.object.modifier_apply(modifier="b")
    if smooth: bpy.ops.object.shade_smooth_by_angle(angle=math.radians(smooth))
    return o

def join(objs, name):
    sel(objs[0])
    for o in objs[1:]: o.select_set(True)
    bpy.ops.object.join(); o = bpy.context.active_object; o.name = name; o.data.name = name; return o

def box(sx, sy, sz, x=0, y=0, z=0, material=BRICK, rz=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z)); o = bpy.context.active_object
    o.scale = (sx, sy, sz); o.rotation_euler = (0, 0, rz); sel(o); bpy.ops.object.transform_apply(scale=True, rotation=True); o.data.materials.append(material); return o

def cyl(r, h, x=0, y=0, z=0, material=STONE, verts=24, r2=None):
    if r2 is None: bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=(x, y, z))
    else: bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r2, depth=h, location=(x, y, z))
    o = bpy.context.active_object; o.data.materials.append(material); return o

def lighthouse():
    p = [cyl(2.4, 0.8, z=0.4, material=DSTONE, verts=24)]
    H = 13.0
    for k in range(8):                                                     # Mauerwerk in Schichten (leicht versetzte Ringe)
        z0 = 0.8 + k * H / 8; r0 = 2.1 - k * 0.1; r1 = 2.1 - (k + 1) * 0.1
        p.append(cyl(r0, H / 8 - 0.04, z=z0 + H / 16, material=STONE if k % 2 == 0 else DSTONE, verts=24, r2=r1))
        p.append(cyl(r0 + 0.02, 0.08, z=z0, material=DSTONE, verts=24))
    p.append(box(0.9, 0.3, 1.8, 0, 2.05, 1.7, IRON))                          # Tür
    for k, z in enumerate((4.5, 8.0, 11.2)):                                  # kleine Fenster
        a = k * 2.1; r = 2.0 - z / H * 0.8
        p.append(box(0.35, 0.2, 0.7, math.cos(a) * r, math.sin(a) * r, z, LIT if k == 1 else WIN, rz=a + math.pi / 2))
    p.append(cyl(1.9, 0.35, z=14.0, material=DSTONE, verts=28))              # Galerie
    for k in range(24):
        a = k / 24 * TAU; p.append(cyl(0.025, 0.9, math.cos(a) * 1.8, math.sin(a) * 1.8, 14.6, IRON, 6))
    bpy.ops.mesh.primitive_torus_add(major_radius=1.8, minor_radius=0.04, major_segments=48, minor_segments=6, location=(0, 0, 15.05)); rail = bpy.context.active_object; rail.data.materials.append(IRON); p.append(rail)
    p.append(cyl(1.05, 0.5, z=14.4, material=IRON, verts=16))
    p.append(cyl(0.95, 1.7, z=15.3, material=GLASS, verts=16))               # Laternenhaus mit Sprossen
    for k in range(8):
        a = k / 8 * TAU; p.append(box(0.06, 0.06, 1.75, math.cos(a) * 0.97, math.sin(a) * 0.97, 15.3, IRON, rz=a))
    p.append(cyl(0.45, 0.9, z=15.3, material=LAMP, verts=16))
    p.append(cyl(1.15, 0.9, z=16.6, material=ROOF, verts=16, r2=0.2))          # Kuppel + Lüfter
    p.append(cyl(0.22, 0.35, z=17.2, material=ROOF, verts=12)); p.append(cyl(0.04, 0.8, z=17.7, material=IRON, verts=6))
    return finish(join(p, "lighthouse"), "lighthouse")

def asylum():
    p = [box(26, 6, 6, z=3, material=BRICK), box(26.3, 6.3, 0.35, z=6.1, material=DSTONE), box(26.2, 6.2, 0.4, z=0.2, material=DSTONE)]
    # Satteldach als Prisma
    bm = bmesh.new(); L, W, Hh = 26.4, 6.6, 2.6
    v = [bm.verts.new(c) for c in [(-L / 2, -W / 2, 6.3), (L / 2, -W / 2, 6.3), (L / 2, W / 2, 6.3), (-L / 2, W / 2, 6.3), (-L / 2, 0, 6.3 + Hh), (L / 2, 0, 6.3 + Hh)]]
    for f in [(v[0], v[1], v[5], v[4]), (v[3], v[4], v[5], v[2]), (v[0], v[4], v[3]), (v[1], v[2], v[5])]: bm.faces.new(f)
    me = bpy.data.meshes.new("roof"); bm.to_mesh(me); bm.free(); roof = bpy.data.objects.new("roof", me); bpy.context.collection.objects.link(roof); roof.data.materials.append(ROOF); p.append(roof)
    for row in range(2):                                                    # Fensterreihen mit Stürzen
        for i in range(18):
            x = -12 + i * 1.41
            if abs(x) < 2.8: continue
            lit = random.random() > 0.84
            p.append(box(0.62, 0.12, 1.25, x, 3.02, 1.7 + row * 2.5, LIT if lit else WIN))
            p.append(box(0.82, 0.18, 0.14, x, 3.05, 2.42 + row * 2.5, DSTONE))
            p.append(box(0.74, 0.22, 0.1, x, 3.06, 1.04 + row * 2.5, DSTONE))
    p += [box(5, 5, 11, 0, 0.5, 5.5, BRICK), box(5.3, 5.3, 0.35, 0, 0.5, 11.1, DSTONE)]   # Mittelturm
    bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=3.9, radius2=0.1, depth=3.2, location=(0, 0.5, 12.9)); tr = bpy.context.active_object
    tr.rotation_euler = (0, 0, math.pi / 4); sel(tr); bpy.ops.object.transform_apply(rotation=True); tr.data.materials.append(ROOF); p.append(tr)
    for k in range(3): p.append(box(0.85, 0.12, 1.7, 0, 3.02, 3.9 + k * 2.5, LIT if k == 1 else WIN))
    p.append(box(1.6, 0.3, 2.4, 0, 3.05, 1.2, IRON))                          # Portal
    for x in (-9, -4.5, 4.5, 9): p.append(box(0.7, 0.7, 2.4, x, -1.2, 8.6, BRICK)); p.append(box(0.85, 0.85, 0.2, x, -1.2, 9.85, DSTONE))   # Schornsteine
    for x in (-12.5, 12.5):                                                    # Giebelflügel an den Enden
        p.append(box(3.2, 7.2, 6.6, x, 0.4, 3.3, BRICK))
        bm = bmesh.new(); v = [bm.verts.new(c) for c in [(x - 1.7, 4.0, 6.6), (x + 1.7, 4.0, 6.6), (x, 4.0, 8.8), (x - 1.7, -3.2, 6.6), (x + 1.7, -3.2, 6.6), (x, -3.2, 8.8)]]
        for f in [(v[0], v[1], v[2]), (v[3], v[5], v[4]), (v[0], v[2], v[5], v[3]), (v[1], v[4], v[5], v[2])]: bm.faces.new(f)
        me = bpy.data.meshes.new("gable"); bm.to_mesh(me); bm.free(); g = bpy.data.objects.new("gable", me); bpy.context.collection.objects.link(g); g.data.materials.append(ROOF); p.append(g)
        p.append(box(0.9, 0.12, 1.5, x, 4.02, 4.2, WIN))
    return finish(join(p, "asylum"), "asylum", smooth=0, bevel=0.03)

def fence():
    p = []
    for i in range(5): p.append(box(0.1, 0.1, 2.0, -2 + i, 0, 1.0, IRON)); p.append(box(0.16, 0.16, 0.12, -2 + i, 0, 2.05, IRON))
    for z in (0.5, 1.2, 1.8): p.append(box(4.0, 0.03, 0.03, 0, 0, z, IRON))
    for i in range(5):                                                         # Stacheldraht-Andeutung oben
        p.append(box(0.04, 0.3, 0.04, -2 + i, 0.12, 2.2, IRON))
    return finish(join(p, "fence"), "fence", smooth=0)

lighthouse(); asylum(); fence()
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_apply=True, export_yup=True, export_materials="EXPORT", export_texcoords=False)
print("ok", out, sorted(o.name for o in bpy.data.objects))
