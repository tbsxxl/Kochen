# Brigade (Küchenpass) – 3D-Modelle für den Startseiten-Kopf (Dez. 2026, Verfeinerung „Serien-Skins sehen billig aus“), Blender ohne Bildschirm:
#   .bvenv/bin/python tools/blender/brigade.py assets/skins/models/brigade.glb
# Teile (Name = Objekt, Fuß/Mitte wie angegeben): lamp (Wärmelampe, Aufhängung oben bei y=0), rail (Bonschiene, 1 m, Mitte),
# clip (Klammer), deli (Deli-Becher mit Deckel, Fuß y=0), squeeze (Quetschflasche), stockpot (Suppentopf mit Griffen), pan (Kupferpfanne mit Stiel),
# plate (Teller mit Fahne), knife (Kochmesser, liegt flach), shelf (Pass-Ablage 1 m mit Aufkantung), tray (GN-Behälter).
# Materialnamen: steel, darksteel, copper, plastic, lid, white, sauce, black, bulb – das Skript im Browser ersetzt sie durch eigene.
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

STEEL = mat("steel", (0.78, 0.8, 0.82), 1.0, 0.3)
DARK = mat("darksteel", (0.25, 0.27, 0.3), 0.9, 0.4)
COPPER = mat("copper", (0.85, 0.45, 0.28), 1.0, 0.28)
PLASTIC = mat("plastic", (0.92, 0.93, 0.92), 0.0, 0.25)
LID = mat("lid", (0.95, 0.95, 0.94), 0.0, 0.4)
WHITE = mat("white", (0.96, 0.96, 0.95), 0.0, 0.18)
SAUCE = mat("sauce", (0.75, 0.2, 0.1), 0.0, 0.35)
BLACK = mat("black", (0.04, 0.04, 0.05), 0.0, 0.45)
BULB = mat("bulb", (1.0, 0.75, 0.4), 0.0, 0.4, (1.0, 0.62, 0.25), 8.0)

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

def lathe(name, prof, material, segs=40, cap_top=True, cap_bottom=True):
    """prof: [(r, z)] von unten nach oben, dreht um Z (Blender) = Y (glTF)"""
    bm = bmesh.new(); rings = []
    for (r, z) in prof:
        rings.append([bm.verts.new((r * math.cos(i / segs * TAU), r * math.sin(i / segs * TAU), z)) for i in range(segs)])
    for a, b in zip(rings, rings[1:]):
        for i in range(segs):
            j = (i + 1) % segs; bm.faces.new((a[i], a[j], b[j], b[i]))
    if cap_bottom and prof[0][0] > 0: bm.faces.new(list(reversed(rings[0])))
    if cap_top and prof[-1][0] > 0: bm.faces.new(rings[-1])
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); o.data.materials.append(material); return o

def box(sx, sy, sz, x=0, y=0, z=0, material=STEEL):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z)); o = bpy.context.active_object
    o.scale = (sx, sy, sz); sel(o); bpy.ops.object.transform_apply(scale=True); o.data.materials.append(material); return o

def cyl(r, h, x=0, y=0, z=0, material=STEEL, verts=24, rot=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=(x, y, z)); o = bpy.context.active_object
    if rot: o.rotation_euler = rot; sel(o); bpy.ops.object.transform_apply(rotation=True)
    o.data.materials.append(material); return o

def solidify(o, t):
    sel(o); m = o.modifiers.new("s", "SOLIDIFY"); m.thickness = t; m.offset = 0; bpy.ops.object.modifier_apply(modifier="s"); return o

# Wärmelampe: Aufhängung bei z=0, Schirm darunter (Glocke mit Rollrand), Fassung, Glühbirne
def lamp():
    shade = lathe("lampShade", [(0.36, -0.62), (0.34, -0.56), (0.28, -0.42), (0.18, -0.3), (0.1, -0.24), (0.06, -0.2)], DARK, 48, False, False)
    solidify(shade, 0.012)
    rim = cyl(0.365, 0.03, z=-0.62, material=DARK, verts=48)
    sock = cyl(0.05, 0.12, z=-0.26, material=BLACK, verts=20)
    bulb = lathe("lampBulb", [(0.0, -0.5), (0.08, -0.47), (0.11, -0.42), (0.1, -0.36), (0.05, -0.31), (0.04, -0.27)], BULB, 24)
    cord = cyl(0.01, 0.2, z=-0.1, material=BLACK, verts=8)
    ring = cyl(0.03, 0.02, z=0, material=STEEL, verts=12)
    return finish(join([shade, rim, sock, bulb, cord, ring], "lamp"), "lamp")

def rail():
    p = [box(1.0, 0.07, 0.035, z=0.0, material=STEEL), box(1.0, 0.012, 0.06, y=0.03, z=-0.03, material=STEEL), box(1.0, 0.012, 0.06, y=-0.03, z=-0.03, material=STEEL)]
    for i in range(6): p.append(cyl(0.016, 0.05, -0.42 + i * 0.17, 0, -0.04, BLACK, 12, rot=(math.pi / 2, 0, 0)))   # Laufkugeln in der Nut
    return finish(join(p, "rail"), "rail", bevel=0.003)

def clip():
    p = [box(0.09, 0.05, 0.05, material=DARK), cyl(0.018, 0.06, 0, 0, -0.04, BLACK, 12, rot=(math.pi / 2, 0, 0))]
    return finish(join(p, "clip"), "clip", bevel=0.004)

def deli():
    body = lathe("deliBody", [(0.0, 0.0), (0.105, 0.0), (0.112, 0.02), (0.125, 0.22), (0.128, 0.235)], PLASTIC, 40, False, True)
    solidify(body, 0.004)
    content = lathe("deliContent", [(0.0, 0.006), (0.104, 0.006), (0.118, 0.16), (0.0, 0.16)], SAUCE, 32)
    lid = lathe("deliLid", [(0.132, 0.228), (0.136, 0.24), (0.134, 0.255), (0.118, 0.262), (0.0, 0.262)], LID, 40, False, False)
    return finish(join([body, content, lid], "deli"), "deli")

def squeeze():
    b = lathe("sq", [(0.0, 0.0), (0.055, 0.0), (0.06, 0.02), (0.06, 0.2), (0.05, 0.23), (0.03, 0.245), (0.03, 0.26), (0.012, 0.32), (0.004, 0.345), (0.0, 0.345)], PLASTIC, 28)
    cap = lathe("sqCap", [(0.032, 0.24), (0.034, 0.27), (0.0, 0.27)], SAUCE, 20, False, False)
    return finish(join([b, cap], "squeeze"), "squeeze")

def stockpot():
    pot = lathe("pot", [(0.0, 0.0), (0.26, 0.0), (0.275, 0.015), (0.28, 0.4), (0.29, 0.41)], STEEL, 56, False, True)
    solidify(pot, 0.008)
    hs = []
    for s in (-1, 1):
        h = cyl(0.016, 0.16, s * 0.33, 0, 0.34, STEEL, 12, rot=(0, math.pi / 2, 0)); hs.append(h)
        hs.append(box(0.04, 0.16, 0.02, s * 0.4, 0, 0.34, STEEL))
        for k in (-1, 1): hs.append(cyl(0.012, 0.01, s * 0.283, k * 0.06, 0.34, STEEL, 10, rot=(0, math.pi / 2, 0)))  # Nieten
    lid = lathe("potLid", [(0.29, 0.405), (0.27, 0.43), (0.12, 0.47), (0.0, 0.475)], STEEL, 56, False, False)
    knob = cyl(0.03, 0.03, 0, 0, 0.49, BLACK, 16)
    return finish(join([pot, lid, knob] + hs, "stockpot"), "stockpot", bevel=0.002)

def pan():
    body = lathe("panBody", [(0.0, 0.0), (0.16, 0.0), (0.19, 0.03), (0.21, 0.08), (0.215, 0.085)], COPPER, 48, False, True)
    solidify(body, 0.006)
    handle = box(0.36, 0.035, 0.022, 0.38, 0, 0.075, STEEL); handle.rotation_euler = (0, -0.18, 0); sel(handle); bpy.ops.object.transform_apply(rotation=True)
    hole = cyl(0.01, 0.04, 0.53, 0, 0.1, BLACK, 10)
    rivs = [cyl(0.012, 0.02, 0.22, k * 0.02, 0.06, STEEL, 10, rot=(0, math.pi / 2, 0)) for k in (-1, 1)]
    return finish(join([body, handle, hole] + rivs, "pan"), "pan", bevel=0.002)

def plate():
    p = lathe("plate", [(0.0, 0.0), (0.08, 0.0), (0.09, 0.008), (0.17, 0.014), (0.22, 0.03), (0.225, 0.034), (0.2, 0.026), (0.14, 0.018), (0.0, 0.018)], WHITE, 56, False, False)
    return finish(p, "plate", smooth=60)

def knife():
    blade = bmesh.new()
    pts = [(0, -0.02), (0.2, -0.022), (0.27, 0.0), (0.2, 0.022), (0, 0.022)]
    vs = [blade.verts.new((x, y, 0)) for (x, y) in pts]; blade.faces.new(vs)
    me = bpy.data.meshes.new("blade"); blade.to_mesh(me); blade.free()
    b = bpy.data.objects.new("blade", me); bpy.context.collection.objects.link(b); b.data.materials.append(STEEL); solidify(b, 0.004)
    h = box(0.13, 0.03, 0.022, -0.07, 0, 0, BLACK); bol = box(0.012, 0.034, 0.03, 0.0, 0, 0, STEEL)
    rivs = [cyl(0.005, 0.024, x, 0, 0, STEEL, 8) for x in (-0.11, -0.07, -0.03)]
    return finish(join([b, h, bol] + rivs, "knife"), "knife", bevel=0.002)

def shelf():
    p = [box(1.0, 0.6, 0.03, z=0.0, material=STEEL), box(1.0, 0.03, 0.06, y=-0.3, z=0.02, material=STEEL), box(1.0, 0.02, 0.04, y=0.3, z=-0.02, material=STEEL)]
    return finish(join(p, "shelf"), "shelf", bevel=0.004)

def tray():
    t = lathe("trayBody", [(0.0, 0.0), (0.12, 0.0), (0.13, 0.06), (0.135, 0.065)], STEEL, 4, False, True)  # 4 Segmente = eckige Schale
    t.rotation_euler = (0, 0, math.pi / 4); t.scale = (1.4, 1.0, 1.0); sel(t); bpy.ops.object.transform_apply(rotation=True, scale=True)
    solidify(t, 0.004)
    fill = box(0.3, 0.2, 0.01, z=0.045, material=SAUCE)
    return finish(join([t, fill], "tray"), "tray", smooth=0)

lamp(); rail(); clip(); deli(); squeeze(); stockpot(); pan(); plate(); knife(); shelf(); tray()
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_apply=True, export_yup=True, export_materials="EXPORT", export_texcoords=False)
print("ok", out, sorted(o.name for o in bpy.data.objects))
