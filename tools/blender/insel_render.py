# Die Insel – Kopfbild als Cycles-Render (Dez. 2026, Besitzer: „wie GTA 6 von der Optik, gib dir Mühe wie ein Profi“).
# Statt Live-3D im Browser wird die Szene in Blender mit Raytracing gerechnet und als Bild ausgeliefert (assets/skins/render/insel*.jpg).
# Licht: echtes Himmelspanorama „Belfast Sunset (pure sky)“ von Poly Haven (CC0) + Sonnenlampe in derselben Richtung.
# Strand: Poly-Haven-Texturen „Aerial Beach 01“ (trocken, 4K) und „Damp Beach Sand“ (4K, nass, glänzend am Saum), Dünen per Verschiebung.
# Meer: Blenders Ozean-Simulation mit Schaum. Koffer/Kiste/Farne/Calathea/Pachira: eingescannte Modelle (Poly Haven, CC0, 4K-Texturen).
# Wrack und Kokospalmen sind hier modelliert (Stamm mit Rinde „Palm Tree Bark“ 4K, Wedel mit ~70 gefalzten Fiedern je Seite, vertrocknete Wedel).
# Ein Lauf schreibt eine ~200-MB-.blend neben die Ausgabe (zum Nachsehen in Blender). INSEL_CAM=palm = Prüfansicht der Kronen.
# Aufruf: python tools/blender/insel_render.py <asset-ordner mit t/ (Texturen, sky8k.hdr) und m/ (Modelle)> <ausgabe.png> [breite höhe samples]
import bpy, bmesh, math, os, random, sys
from mathutils import Vector, Matrix, noise

A = sys.argv[1]; OUT = sys.argv[2]; T = A + "/t"; M = A + "/m"
W = int(sys.argv[3]) if len(sys.argv) > 3 else 960; H = int(sys.argv[4]) if len(sys.argv) > 4 else 540
SAMPLES = int(sys.argv[5]) if len(sys.argv) > 5 else 64
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

# ---------- Hilfen ----------
def mat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; return m, m.node_tree.nodes, m.node_tree.links
def bsdf(nodes): return nodes["Principled BSDF"]
def img(nodes, path, colorspace="sRGB", proj_scale=None):
    t = nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(path); t.image.colorspace_settings.name = colorspace; return t
def link_obj(o):
    sc.collection.objects.link(o); return o

# ---------- Welt und Sonne ----------
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; wn = w.node_tree.nodes; wl = w.node_tree.links
env = wn.new("ShaderNodeTexEnvironment"); env.image = bpy.data.images.load(T + "/sky8k.hdr")
mp = wn.new("ShaderNodeMapping"); tc = wn.new("ShaderNodeTexCoord")
ROT = math.radians(246.4)         # Sonne steht damit vor der Kamera (+Y), ~29° rechts (per Probe-Render ermittelt)
mp.inputs["Rotation"].default_value[2] = ROT
wl.new(tc.outputs["Generated"], mp.inputs["Vector"]); wl.new(mp.outputs["Vector"], env.inputs["Vector"])
bg = wn["Background"]; bg.inputs["Strength"].default_value = 1.0; wl.new(env.outputs["Color"], bg.inputs["Color"])
az = math.radians(29); el = math.radians(3.5)
sun_dir = Vector((math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el)))
sun = bpy.data.lights.new("sun", "SUN"); sun.energy = 2.6; sun.angle = math.radians(1.2); sun.color = (1.0, .72, .46)
so = link_obj(bpy.data.objects.new("sun", sun)); so.rotation_euler = (-sun_dir).to_track_quat("-Z", "Y").to_euler()

# ---------- Strand ----------
bpy.ops.mesh.primitive_grid_add(x_subdivisions=260, y_subdivisions=260, size=1)
beach = bpy.context.object; beach.name = "beach"; beach.scale = (120, 90, 1); bpy.ops.object.transform_apply(scale=True)
beach.location = (0, 20, 0)
bm = bmesh.new(); bm.from_mesh(beach.data)
for v in bm.verts:
    x, y = v.co.x, v.co.y + 20
    shore = 21 + math.sin(x * .06) * 2.0 - x * .18          # Wasserlinie läuft schräg (rechts näher)
    d = shore - y                                          # > 0 = Land
    land = .03 * d if d > 0 else d * .09                    # sanft ansteigend zur Kamera, unter Wasser schneller abfallend
    left = max(0, min(1, (-x - 8) * .08))                  # links zum Dschungel hin Dünen
    dunes = (noise.noise(Vector((x * .07, y * .07, 0))) + .4) * .9 * left * max(0, min(1, d * .1))
    ripples = noise.noise(Vector((x * .7, y * 2.2, 3))) * .012
    v.co.z = min(2.2, land + dunes + ripples)
bm.to_mesh(beach.data); bm.free()
for p in beach.data.polygons: p.use_smooth = True
m, n, l = mat("sand"); b = bsdf(n)
tco = n.new("ShaderNodeTexCoord"); mapp = n.new("ShaderNodeMapping"); mapp.inputs["Scale"].default_value = (.55, .55, .55)
l.new(tco.outputs["Object"], mapp.inputs["Vector"])
def tex4(prefix, scale):
    mp_ = n.new("ShaderNodeMapping"); mp_.inputs["Scale"].default_value = (scale, scale, scale); l.new(tco.outputs["Object"], mp_.inputs["Vector"])
    d = img(n, T + f"/{prefix}_diff.jpg"); r = img(n, T + f"/{prefix}_rough.jpg", "Non-Color"); nn = img(n, T + f"/{prefix}_nor.jpg", "Non-Color")
    for t in (d, r, nn): l.new(mp_.outputs["Vector"], t.inputs["Vector"])
    return d, r, nn
dD, dR, dN = tex4("aerial_beach_01", .035); wD, wR, wN = tex4("damp_beach_sand", .5)
# Maske nass: unterhalb von z ≈ .05 und nahe der Wasserlinie (über Höhe)
sep = n.new("ShaderNodeSeparateXYZ"); l.new(tco.outputs["Object"], sep.inputs["Vector"])
mr = n.new("ShaderNodeMapRange"); mr.inputs["From Min"].default_value = .06; mr.inputs["From Max"].default_value = -.04
l.new(sep.outputs["Z"], mr.inputs["Value"])
mixC = n.new("ShaderNodeMix"); mixC.data_type = "RGBA"; l.new(mr.outputs["Result"], mixC.inputs["Factor"]); l.new(dD.outputs["Color"], mixC.inputs["A"]); l.new(wD.outputs["Color"], mixC.inputs["B"])
dark = n.new("ShaderNodeHueSaturation"); dark.inputs["Value"].default_value = 1.18; dark.inputs["Saturation"].default_value = 1.15; l.new(mixC.outputs["Result"], dark.inputs["Color"])
warm = n.new("ShaderNodeMix"); warm.data_type = "RGBA"; warm.blend_type = "MULTIPLY"; warm.inputs["Factor"].default_value = 1; warm.inputs["B"].default_value = (1.0, .9, .76, 1)
l.new(dark.outputs["Color"], warm.inputs["A"]); l.new(warm.outputs["Result"], b.inputs["Base Color"])
mixR = n.new("ShaderNodeMix"); mixR.data_type = "FLOAT"; l.new(mr.outputs["Result"], mixR.inputs["Factor"]); l.new(dR.outputs["Color"], mixR.inputs["A"])
wetR = n.new("ShaderNodeMath"); wetR.operation = "MULTIPLY"; wetR.inputs[1].default_value = .18; l.new(wR.outputs["Color"], wetR.inputs[0]); l.new(wetR.outputs["Value"], mixR.inputs["B"])
l.new(mixR.outputs["Result"], b.inputs["Roughness"])
mixN = n.new("ShaderNodeMix"); mixN.data_type = "RGBA"; l.new(mr.outputs["Result"], mixN.inputs["Factor"]); l.new(dN.outputs["Color"], mixN.inputs["A"]); l.new(wN.outputs["Color"], mixN.inputs["B"])
nm = n.new("ShaderNodeNormalMap"); nm.inputs["Strength"].default_value = .3; l.new(mixN.outputs["Result"], nm.inputs["Color"])
rmp = n.new("ShaderNodeMapping"); rmp.inputs["Scale"].default_value = (5, 1.2, 1); rmp.inputs["Rotation"].default_value[2] = .5; l.new(tco.outputs["Object"], rmp.inputs["Vector"])
rip = n.new("ShaderNodeTexNoise"); rip.inputs["Scale"].default_value = 3; rip.inputs["Detail"].default_value = 6; rip.inputs["Roughness"].default_value = .55; l.new(rmp.outputs["Vector"], rip.inputs["Vector"])
grain = n.new("ShaderNodeTexNoise"); grain.inputs["Scale"].default_value = 260; grain.inputs["Detail"].default_value = 2; l.new(tco.outputs["Object"], grain.inputs["Vector"])
gb = n.new("ShaderNodeBump"); gb.inputs["Strength"].default_value = .25; gb.inputs["Distance"].default_value = .004; l.new(grain.outputs["Fac"], gb.inputs["Height"]); l.new(nm.outputs["Normal"], gb.inputs["Normal"])
rb = n.new("ShaderNodeBump"); rb.inputs["Strength"].default_value = .12; rb.inputs["Distance"].default_value = .02; l.new(rip.outputs["Fac"], rb.inputs["Height"]); l.new(gb.outputs["Normal"], rb.inputs["Normal"])
l.new(rb.outputs["Normal"], b.inputs["Normal"])
beach.data.materials.append(m)

# ---------- Meer ----------
bpy.ops.mesh.primitive_plane_add(size=2, location=(0, 0, -.02)); sea = bpy.context.object; sea.name = "sea"
om = sea.modifiers.new("ocean", "OCEAN"); om.geometry_mode = "GENERATE"; om.resolution = 14; om.spatial_size = 80; om.repeat_x = 4; om.repeat_y = 4
om.wave_scale = 1.1; om.choppiness = 1.1; om.wind_velocity = 9; om.wave_alignment = .4; om.wave_direction = math.radians(-80); om.use_foam = True; om.foam_layer_name = "foam"; om.foam_coverage = .12
om.time = 12
sea.location = (-160, 52, -.12)
m, n, l = mat("water"); b = bsdf(n)
b.inputs["Base Color"].default_value = (.008, .05, .06, 1); b.inputs["Roughness"].default_value = .06; b.inputs["IOR"].default_value = 1.333
b.inputs["Transmission Weight"].default_value = .0; b.inputs["Specular IOR Level"].default_value = .6
attr = n.new("ShaderNodeAttribute"); attr.attribute_name = "foam"
fr = n.new("ShaderNodeMapRange"); fr.inputs["From Min"].default_value = .75; fr.inputs["From Max"].default_value = 1.0; l.new(attr.outputs["Fac"], fr.inputs["Value"])
foamB = n.new("ShaderNodeBsdfPrincipled"); foamB.inputs["Base Color"].default_value = (.85, .85, .82, 1); foamB.inputs["Roughness"].default_value = .7
mix = n.new("ShaderNodeMixShader"); l.new(fr.outputs["Result"], mix.inputs[0]); l.new(b.outputs[0], mix.inputs[1]); l.new(foamB.outputs[0], mix.inputs[2])
l.new(mix.outputs[0], n["Material Output"].inputs["Surface"])
sea.data.materials.append(m)

# Schaumsaum entlang der Wasserlinie (auslaufende Welle)
bm = bmesh.new(); rows = []
for i in range(241):
    x = -60 + i * .5; sh = 21 + math.sin(x * .06) * 2.0 - x * .18 - 20
    rows.append([bm.verts.new((x, sh + k, .0 + .01 * k)) for k in (-1.8, -.6, .4, 1.6)])
for i in range(240):
    for k in range(3): bm.faces.new((rows[i][k], rows[i + 1][k], rows[i + 1][k + 1], rows[i][k + 1]))
me = bpy.data.meshes.new("surf"); bm.to_mesh(me); bm.free(); surf = link_obj(bpy.data.objects.new("surf", me)); surf.location = (0, 20, .02)
m, n, l = mat("foam"); b = bsdf(n); b.inputs["Base Color"].default_value = (.9, .9, .88, 1); b.inputs["Roughness"].default_value = .6
tco = n.new("ShaderNodeTexCoord"); fn = n.new("ShaderNodeTexNoise"); fn.inputs["Scale"].default_value = 1.6; fn.inputs["Detail"].default_value = 10; fn.inputs["Roughness"].default_value = .65
l.new(tco.outputs["Object"], fn.inputs["Vector"])
fv = n.new("ShaderNodeTexVoronoi"); fv.inputs["Scale"].default_value = 3; l.new(tco.outputs["Object"], fv.inputs["Vector"])
mm = n.new("ShaderNodeMath"); mm.operation = "MULTIPLY"; l.new(fn.outputs["Fac"], mm.inputs[0]); l.new(fv.outputs["Distance"], mm.inputs[1])
cr = n.new("ShaderNodeMapRange"); cr.inputs["From Min"].default_value = .12; cr.inputs["From Max"].default_value = .32; l.new(mm.outputs["Value"], cr.inputs["Value"])
tr = n.new("ShaderNodeBsdfTransparent"); ms = n.new("ShaderNodeMixShader"); l.new(cr.outputs["Result"], ms.inputs[0]); l.new(tr.outputs[0], ms.inputs[1]); l.new(b.outputs[0], ms.inputs[2])
l.new(ms.outputs[0], n["Material Output"].inputs["Surface"]); surf.data.materials.append(m)

# ---------- Wrack ----------
def aluminium(name, dirt=.6, stripe_on=1.0):
    m, n, l = mat(name); b = bsdf(n)
    b.inputs["Metallic"].default_value = .1
    tco = n.new("ShaderNodeTexCoord")
    ns = n.new("ShaderNodeTexNoise"); ns.inputs["Scale"].default_value = 3.0; ns.inputs["Detail"].default_value = 12; l.new(tco.outputs["Object"], ns.inputs["Vector"])
    rr = n.new("ShaderNodeMapRange"); rr.inputs["To Min"].default_value = .3; rr.inputs["To Max"].default_value = .7; l.new(ns.outputs["Fac"], rr.inputs["Value"]); l.new(rr.outputs["Result"], b.inputs["Roughness"])
    # Grundfarbe: weißer Lack, blauer Streifen in Fensterhöhe, Rost/Schmutz unten
    sep = n.new("ShaderNodeSeparateXYZ"); l.new(tco.outputs["Object"], sep.inputs["Vector"])
    # weißer Lack, blauer Streifen knapp unter der Fensterreihe (z −0,15 … 0,12), Rest bleibt weiß
    lo = n.new("ShaderNodeMath"); lo.operation = "GREATER_THAN"; lo.inputs[1].default_value = -.15; l.new(sep.outputs["Z"], lo.inputs[0])
    hi = n.new("ShaderNodeMath"); hi.operation = "LESS_THAN"; hi.inputs[1].default_value = .12; l.new(sep.outputs["Z"], hi.inputs[0])
    st = n.new("ShaderNodeMath"); st.operation = "MULTIPLY"; l.new(lo.outputs["Value"], st.inputs[0]); l.new(hi.outputs["Value"], st.inputs[1])
    stripe = n.new("ShaderNodeMath"); stripe.operation = "MULTIPLY"; stripe.inputs[1].default_value = stripe_on; l.new(st.outputs["Value"], stripe.inputs[0])
    c = n.new("ShaderNodeMix"); c.data_type = "RGBA"; c.inputs["A"].default_value = (.9, .9, .88, 1); c.inputs["B"].default_value = (.06, .14, .32, 1)
    l.new(stripe.outputs["Value"], c.inputs["Factor"])
    dn = n.new("ShaderNodeTexNoise"); dn.inputs["Scale"].default_value = 1.4; dn.inputs["Detail"].default_value = 8; l.new(tco.outputs["Object"], dn.inputs["Vector"])
    low = n.new("ShaderNodeMapRange"); low.inputs["From Min"].default_value = .4; low.inputs["From Max"].default_value = -1.4; l.new(sep.outputs["Z"], low.inputs["Value"])
    dm = n.new("ShaderNodeMath"); dm.operation = "MULTIPLY"; l.new(low.outputs["Result"], dm.inputs[0]); l.new(dn.outputs["Fac"], dm.inputs[1])
    dm2 = n.new("ShaderNodeMath"); dm2.operation = "MULTIPLY"; dm2.inputs[1].default_value = dirt * 1.6; l.new(dm.outputs["Value"], dm2.inputs[0])
    d = n.new("ShaderNodeMix"); d.data_type = "RGBA"; d.clamp_factor = True; d.inputs["B"].default_value = (.28, .18, .1, 1)
    l.new(dm2.outputs["Value"], d.inputs["Factor"]); l.new(c.outputs["Result"], d.inputs["A"])
    # Schlieren: senkrecht gestreckter Lärm, dunkelt den Lack in Bahnen ab (Regen, Salz, Rauch)
    smp = n.new("ShaderNodeMapping"); smp.inputs["Scale"].default_value = (.9, .9, .12); l.new(tco.outputs["Object"], smp.inputs["Vector"])
    sk = n.new("ShaderNodeTexNoise"); sk.inputs["Scale"].default_value = 2.2; sk.inputs["Detail"].default_value = 4; l.new(smp.outputs["Vector"], sk.inputs["Vector"])
    skr = n.new("ShaderNodeMapRange"); skr.inputs["From Min"].default_value = .45; skr.inputs["From Max"].default_value = .75; skr.inputs["To Max"].default_value = .55; l.new(sk.outputs["Fac"], skr.inputs["Value"])
    g1 = n.new("ShaderNodeMix"); g1.data_type = "RGBA"; g1.blend_type = "MULTIPLY"; g1.inputs["B"].default_value = (.42, .38, .33, 1)
    l.new(skr.outputs["Result"], g1.inputs["Factor"]); l.new(d.outputs["Result"], g1.inputs["A"])
    # Sandstaub unten und in Mulden
    sd_ = n.new("ShaderNodeMapRange"); sd_.inputs["From Min"].default_value = -.4; sd_.inputs["From Max"].default_value = -1.3; l.new(sep.outputs["Z"], sd_.inputs["Value"])
    sdn = n.new("ShaderNodeTexNoise"); sdn.inputs["Scale"].default_value = 9; sdn.inputs["Detail"].default_value = 8; l.new(tco.outputs["Object"], sdn.inputs["Vector"])
    sdm = n.new("ShaderNodeMath"); sdm.operation = "MULTIPLY"; sdm.inputs[1].default_value = 1.6; l.new(sd_.outputs["Result"], sdm.inputs[0])
    sdm2 = n.new("ShaderNodeMath"); sdm2.operation = "MULTIPLY"; l.new(sdm.outputs["Value"], sdm2.inputs[0]); l.new(sdn.outputs["Fac"], sdm2.inputs[1])
    g2 = n.new("ShaderNodeMix"); g2.data_type = "RGBA"; g2.clamp_factor = True; g2.inputs["B"].default_value = (.72, .6, .45, 1)
    l.new(sdm2.outputs["Value"], g2.inputs["Factor"]); l.new(g1.outputs["Result"], g2.inputs["A"]); l.new(g2.outputs["Result"], b.inputs["Base Color"])
    # Kratzer: feine helle Linien (gestreckte Voronoi-Kanten) als Rauheit/Bump
    kmp = n.new("ShaderNodeMapping"); kmp.inputs["Scale"].default_value = (14, 2, 14); l.new(tco.outputs["Object"], kmp.inputs["Vector"])
    kv = n.new("ShaderNodeTexVoronoi"); kv.feature = "DISTANCE_TO_EDGE"; kv.inputs["Scale"].default_value = 3; l.new(kmp.outputs["Vector"], kv.inputs["Vector"])
    kr = n.new("ShaderNodeMapRange"); kr.inputs["From Min"].default_value = .0; kr.inputs["From Max"].default_value = .02; l.new(kv.outputs["Distance"], kr.inputs["Value"])
    b.inputs["Coat Weight"].default_value = .25
    bmp = n.new("ShaderNodeBump"); bmp.inputs["Strength"].default_value = .15; l.new(dn.outputs["Fac"], bmp.inputs["Height"])
    bk = n.new("ShaderNodeBump"); bk.inputs["Strength"].default_value = .25; bk.inputs["Distance"].default_value = .002; l.new(kr.outputs["Result"], bk.inputs["Height"]); l.new(bmp.outputs["Normal"], bk.inputs["Normal"])
    l.new(bk.outputs["Normal"], b.inputs["Normal"])
    return m
alu = aluminium("alu")
alu_plain = aluminium("alu_plain", 1.6, 0.0)
inner, ni, li = mat("inner"); bsdf(ni).inputs["Base Color"].default_value = (.035, .032, .03, 1); bsdf(ni).inputs["Roughness"].default_value = .85
glassM, ng, lg = mat("win"); bsdf(ng).inputs["Base Color"].default_value = (.02, .025, .03, 1); bsdf(ng).inputs["Roughness"].default_value = .08; bsdf(ng).inputs["Metallic"].default_value = .2

R = 1.85; L = 15
bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=R, depth=L, end_fill_type="NOTHING", rotation=(0, math.pi / 2, 0))
hull = bpy.context.object; hull.name = "hull"; bpy.ops.object.transform_apply(rotation=True)
bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.mesh.subdivide(number_cuts=40); bpy.ops.object.mode_set(mode="OBJECT")
bm = bmesh.new(); bm.from_mesh(hull.data)
for v in bm.verts:                          # gezackte Abrisskante am hinteren Ende + Beulen
    if v.co.x > L / 2 - 2.2:
        ang = math.atan2(v.co.z, v.co.y)
        cut = L / 2 - .6 - 1.5 * (.5 + .5 * noise.noise(Vector((ang * 1.7, 0, 1)))) - .45 * abs(noise.noise(Vector((ang * 9, 2, 0)))) - .2 * abs(noise.noise(Vector((ang * 31, 5, 0))))
        if v.co.x > cut: v.co.x = cut + (v.co.x - cut) * .05
    dn = noise.noise(v.co * .45) * .09; v.co += v.co.normalized() * 0 + Vector((0, v.co.y, v.co.z)).normalized() * dn
bm.to_mesh(hull.data); bm.free()
# Spanten innen, an der Abrisskante sichtbar
for k in range(7):
    bpy.ops.mesh.primitive_torus_add(major_radius=R - .3, minor_radius=.06, major_segments=64, minor_segments=8, location=(L / 2 - 1.2 - k * .9, 0, 0), rotation=(0, math.pi / 2, 0))
    rib = bpy.context.object; rib.data.materials.append(inner); rib.parent = None; rib.name = "rib%d" % k; RIBS = globals().setdefault("RIBS", []); RIBS.append(rib)
sol = hull.modifiers.new("s", "SOLIDIFY"); sol.thickness = .06; sol.material_offset = 1
hull.data.materials.append(alu); hull.data.materials.append(inner)
for p in hull.data.polygons: p.use_smooth = True
# Nase
bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=R, location=(-L / 2, 0, 0)); nose = bpy.context.object
nose.scale = (2.2, 1, 1); bm = bmesh.new(); bm.from_mesh(nose.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.x > .01], context="VERTS"); bm.to_mesh(nose.data); bm.free()
nose.data.materials.append(alu); [setattr(p, "use_smooth", True) for p in nose.data.polygons]
# Fensterreihe (beide Seiten), Cockpitfenster
wins = []
for side in (-1, 1):
    for i in range(22):
        x = -L / 2 + 1.6 + i * .58
        if x > L / 2 - 2.6: break
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x, side * (R - .01), .35)); wv = bpy.context.object; wv.scale = (.13, .05, .19)
        bev = wv.modifiers.new("b", "BEVEL"); bev.width = .06; bev.segments = 4; wv.data.materials.append(glassM); wins.append(wv)
wreck = bpy.data.objects.new("wreck", None); link_obj(wreck)
for o in [hull, nose] + wins + RIBS: o.parent = wreck
wreck.location = (-1.0, 19.5, .65); wreck.rotation_euler = (math.radians(5), math.radians(-7), math.radians(-28))
# Tragfläche halb im Sand
bpy.ops.mesh.primitive_cube_add(size=1); wing = bpy.context.object; wing.scale = (5.5, 2.2, .14)
bm = bmesh.new(); bm.from_mesh(wing.data)
for v in bm.verts:
    if v.co.x > 0: v.co.y *= .45; v.co.z *= .6
bm.to_mesh(wing.data); bm.free(); bev = wing.modifiers.new("b", "BEVEL"); bev.width = .03; bev.segments = 2
wing.data.materials.append(alu_plain); wing.location = (4.5, 13.5, .05); wing.rotation_euler = (math.radians(16), math.radians(-9), math.radians(38))
# Triebwerk
bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=.95, depth=3.2, end_fill_type="NOTHING", rotation=(0, math.pi / 2, 0)); eng = bpy.context.object; bpy.ops.object.transform_apply(rotation=True)
s2 = eng.modifiers.new("s", "SOLIDIFY"); s2.thickness = .05; s2.material_offset = 1; eng.data.materials.append(alu_plain); eng.data.materials.append(inner)
eng.location = (7.2, 18.5, .7); eng.rotation_euler = (0, math.radians(8), math.radians(55)); [setattr(p, "use_smooth", True) for p in eng.data.polygons]
# Trümmer: kleine, verbeulte, schmutzige Blechstücke, halb im Sand
scrap, nsc, lsc = mat("scrap"); bsc = bsdf(nsc); bsc.inputs["Metallic"].default_value = .75
scn = nsc.new("ShaderNodeTexNoise"); scn.inputs["Scale"].default_value = 6; scn.inputs["Detail"].default_value = 10
scr = nsc.new("ShaderNodeValToRGB"); scr.color_ramp.elements[0].color = (.18, .14, .1, 1); scr.color_ramp.elements[1].color = (.62, .62, .6, 1)
lsc.new(scn.outputs["Fac"], scr.inputs["Fac"]); lsc.new(scr.outputs["Color"], bsc.inputs["Base Color"]); bsc.inputs["Roughness"].default_value = .45
for i in range(12):
    bpy.ops.mesh.primitive_plane_add(size=1); d = bpy.context.object
    d.scale = (.25 + random.random() * .6, .15 + random.random() * .4, 1); sd = d.modifiers.new("s", "SOLIDIFY"); sd.thickness = .015
    sb = d.modifiers.new("d", "SIMPLE_DEFORM"); sb.deform_method = "BEND"; sb.angle = random.uniform(-1.2, 1.2)
    sub = d.modifiers.new("sub", "SUBSURF"); sub.levels = 2
    dsp = d.modifiers.new("dsp", "DISPLACE"); tx = bpy.data.textures.new("sc%d" % i, "CLOUDS"); tx.noise_scale = .3; dsp.texture = tx; dsp.strength = .06
    d.data.materials.append(scrap); d.location = (random.uniform(-2, 8), random.uniform(9, 18), .2); d.rotation_euler = (random.uniform(-.9, .9), random.uniform(-.9, .9), random.uniform(0, 6.3))

# ---------- Palmen (Kokospalmen) ----------
# Stamm: eigenes Netz mit UV, Rinde = Poly-Haven-Textur „Palm Tree Bark“ (4K). Wedel: Mittelrippe als sich verjüngende Röhre,
# rund 70 Fiederblätter je Seite, jedes mit V-Falz, hängt nach Länge durch, Spitzen teils braun, Lücken wie vom Wind gerissen.
# Krone als Spirale (Goldener Winkel): junge Wedel steil, ältere waagrecht bis hängend, unten 2–3 vertrocknete Wedel am Stamm.
GOLD = math.pi * (3 - math.sqrt(5)); WIND = Vector((.55, .35, 0)).normalized()

def tex_img(nodes, links, path, cs, vec):
    t = nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(path); t.image.colorspace_settings.name = cs; links.new(vec, t.inputs["Vector"]); return t

barkM, nb, lb = mat("bark"); bb = bsdf(nb)
uvn = nb.new("ShaderNodeUVMap"); bmap = nb.new("ShaderNodeMapping"); lb.new(uvn.outputs["UV"], bmap.inputs["Vector"])
bD = tex_img(nb, lb, T + "/palm_tree_bark_diff.jpg", "sRGB", bmap.outputs["Vector"])
bR = tex_img(nb, lb, T + "/palm_tree_bark_rough.jpg", "Non-Color", bmap.outputs["Vector"])
bN = tex_img(nb, lb, T + "/palm_tree_bark_nor.jpg", "Non-Color", bmap.outputs["Vector"])
bH = tex_img(nb, lb, T + "/palm_tree_bark_disp.jpg", "Non-Color", bmap.outputs["Vector"])
# Stamm unten etwas dunkler/feuchter, oben grauer: Höhe kommt als Attribut „h“ (0 … 1)
ha = nb.new("ShaderNodeAttribute"); ha.attribute_name = "h"
gr = nb.new("ShaderNodeMix"); gr.data_type = "RGBA"; gr.blend_type = "MIX"; gr.inputs["B"].default_value = (.42, .4, .36, 1)
hr = nb.new("ShaderNodeMapRange"); hr.inputs["From Min"].default_value = .3; hr.inputs["From Max"].default_value = 1.0; hr.inputs["To Max"].default_value = .2
lb.new(ha.outputs["Fac"], hr.inputs["Value"]); lb.new(hr.outputs["Result"], gr.inputs["Factor"]); lb.new(bD.outputs["Color"], gr.inputs["A"]); lb.new(gr.outputs["Result"], bb.inputs["Base Color"])
lb.new(bR.outputs["Color"], bb.inputs["Roughness"])
bnm = nb.new("ShaderNodeNormalMap"); bnm.inputs["Strength"].default_value = 1.0; lb.new(bN.outputs["Color"], bnm.inputs["Color"])
bbp = nb.new("ShaderNodeBump"); bbp.inputs["Strength"].default_value = .5; bbp.inputs["Distance"].default_value = .02
lb.new(bH.outputs["Color"], bbp.inputs["Height"]); lb.new(bnm.outputs["Normal"], bbp.inputs["Normal"]); lb.new(bbp.outputs["Normal"], bb.inputs["Normal"])

# Blattmaterial: Farbe je Fieder aus Attribut „col“, feine Längsadern, Durchscheinen im Gegenlicht
leafM, nl, ll = mat("frond"); bl = bsdf(nl)
ca = nl.new("ShaderNodeAttribute"); ca.attribute_name = "col"
uvl = nl.new("ShaderNodeUVMap"); vm = nl.new("ShaderNodeMapping"); vm.inputs["Scale"].default_value = (1, 1, 1); ll.new(uvl.outputs["UV"], vm.inputs["Vector"])
vein = nl.new("ShaderNodeTexWave"); vein.wave_type = "BANDS"; vein.bands_direction = "Y"; vein.inputs["Scale"].default_value = 9; vein.inputs["Distortion"].default_value = .4
vein.inputs["Detail"].default_value = 2; ll.new(vm.outputs["Vector"], vein.inputs["Vector"])
vr = nl.new("ShaderNodeMapRange"); vr.inputs["To Min"].default_value = .82; vr.inputs["To Max"].default_value = 1.0; ll.new(vein.outputs["Fac"], vr.inputs["Value"])
blot = nl.new("ShaderNodeTexNoise"); blot.inputs["Scale"].default_value = 14; blot.inputs["Detail"].default_value = 6; ll.new(vm.outputs["Vector"], blot.inputs["Vector"])
br_ = nl.new("ShaderNodeMapRange"); br_.inputs["To Min"].default_value = .8; br_.inputs["To Max"].default_value = 1.12; ll.new(blot.outputs["Fac"], br_.inputs["Value"])
m1 = nl.new("ShaderNodeMath"); m1.operation = "MULTIPLY"; ll.new(vr.outputs["Result"], m1.inputs[0]); ll.new(br_.outputs["Result"], m1.inputs[1])
cm = nl.new("ShaderNodeMix"); cm.data_type = "RGBA"; cm.blend_type = "MULTIPLY"; cm.inputs["Factor"].default_value = 1
ll.new(ca.outputs["Color"], cm.inputs["A"]); ll.new(m1.outputs["Value"], cm.inputs["B"])
for c_ in (cm.inputs["B"],): pass
mcol = nl.new("ShaderNodeCombineColor")  # Wert → Grau für den Multiplikator
ll.new(m1.outputs["Value"], mcol.inputs[0]); ll.new(m1.outputs["Value"], mcol.inputs[1]); ll.new(m1.outputs["Value"], mcol.inputs[2]); ll.new(mcol.outputs["Color"], cm.inputs["B"])
ll.new(cm.outputs["Result"], bl.inputs["Base Color"])
bl.inputs["Roughness"].default_value = .42; bl.inputs["Specular IOR Level"].default_value = .55; bl.inputs["Coat Weight"].default_value = .12
trl = nl.new("ShaderNodeBsdfTranslucent"); tint = nl.new("ShaderNodeMix"); tint.data_type = "RGBA"; tint.blend_type = "MULTIPLY"; tint.inputs["Factor"].default_value = 1
tint.inputs["B"].default_value = (1.5, 1.45, .7, 1); ll.new(cm.outputs["Result"], tint.inputs["A"]); ll.new(tint.outputs["Result"], trl.inputs["Color"])
ms_ = nl.new("ShaderNodeMixShader"); ms_.inputs[0].default_value = .32; ll.new(bl.outputs[0], ms_.inputs[1]); ll.new(trl.outputs[0], ms_.inputs[2])
ll.new(ms_.outputs[0], nl["Material Output"].inputs["Surface"])

nutM, nn_, ln_ = mat("coconut"); bnu = bsdf(nn_)
oi = nn_.new("ShaderNodeObjectInfo"); cr_ = nn_.new("ShaderNodeValToRGB")
cr_.color_ramp.elements[0].color = (.16, .22, .04, 1); cr_.color_ramp.elements[1].color = (.36, .22, .07, 1); cr_.color_ramp.elements.new(.55).color = (.42, .38, .08, 1)
ln_.new(oi.outputs["Random"], cr_.inputs["Fac"]); ln_.new(cr_.outputs["Color"], bnu.inputs["Base Color"]); bnu.inputs["Roughness"].default_value = .45
fibM, nfb, lfb = mat("fibre"); bfb = bsdf(nfb); bfb.inputs["Base Color"].default_value = (.16, .11, .07, 1); bfb.inputs["Roughness"].default_value = .9
fnz = nfb.new("ShaderNodeTexNoise"); fnz.inputs["Scale"].default_value = 60; fnz.inputs["Detail"].default_value = 8
fmp = nfb.new("ShaderNodeMapping"); fmp.inputs["Scale"].default_value = (1, 1, .08); tcf = nfb.new("ShaderNodeTexCoord"); lfb.new(tcf.outputs["Object"], fmp.inputs["Vector"]); lfb.new(fmp.outputs["Vector"], fnz.inputs["Vector"])
fbp = nfb.new("ShaderNodeBump"); fbp.inputs["Strength"].default_value = .8; lfb.new(fnz.outputs["Fac"], fbp.inputs["Height"]); lfb.new(fbp.outputs["Normal"], bfb.inputs["Normal"])

def frame(tan):
    ref = Vector((0, 0, 1)) if abs(tan.z) < .95 else Vector((1, 0, 0))
    side = tan.cross(ref).normalized(); up = side.cross(tan).normalized(); return side, up

def mix3(a, b, t): return tuple(a[i] + (b[i] - a[i]) * t for i in range(3)) + (1,)

def palm(base, height, lean_dir, lean, seed, fs=1.0, coco=True, dead=True):
    rnd = random.Random(seed)
    sway = Vector((-lean_dir.y, lean_dir.x, 0)) * rnd.uniform(-.25, .25)
    def axis(t):   # leichte S-Kurve: unten schräg, oben wieder aufgerichtet
        h = lean * (t ** 1.5) - lean * .18 * (t ** 4)
        return base + lean_dir * h + sway * math.sin(t * math.pi) * lean + Vector((0, 0, height * t))
    # --- Stamm ---
    r0 = (.17 + .03 * rnd.random()) * max(.55, fs)
    seg, ring = 110, 28
    bm = bmesh.new(); uvl_ = bm.loops.layers.uv.new("UVMap"); hl = bm.verts.layers.float.new("h")
    rows = []; Ltot = 0; prev = None; vs = []
    for i in range(seg + 1):
        t = i / seg; p = axis(t)
        if prev is not None: Ltot += (p - prev).length
        prev = p
        tan = (axis(min(1, t + .005)) - axis(max(0, t - .005))).normalized(); side, up = frame(tan)
        rad = r0 * (1 + .55 * max(0, 1 - t * 9) ** 2) * (1 - .12 * t) * (1 + .02 * math.sin(Ltot / .09 * math.tau) ** 6)
        if t > .97: rad *= 1 + (t - .97) * 4
        row = []
        for k in range(ring):
            a = k / ring * math.tau
            v = bm.verts.new(p + (side * math.cos(a) + up * math.sin(a)) * rad * (1 + .03 * noise.noise(Vector((a * 2, t * 30, seed))))); v[hl] = t; row.append(v)
        rows.append((row, Ltot))
    circ = math.tau * r0 * 1.1
    for i in range(seg):
        (ra, la), (rb, lb_) = rows[i], rows[i + 1]
        for k in range(ring):
            k2 = (k + 1) % ring
            f = bm.faces.new((ra[k], ra[k2], rb[k2], rb[k]))
            u0, u1 = k / ring, (k + 1) / ring
            for lp, (u, v) in zip(f.loops, ((u0, la / circ), (u1, la / circ), (u1, lb_ / circ), (u0, lb_ / circ))): lp[uvl_].uv = (u, v)
    me = bpy.data.meshes.new("trunk"); bm.to_mesh(me); bm.free()
    for pg in me.polygons: pg.use_smooth = True
    trunk = link_obj(bpy.data.objects.new("trunk", me)); trunk.data.materials.append(barkM)
    top = axis(1.0); ttan = (axis(1) - axis(.98)).normalized()
    # --- Faserkragen an der Krone ---
    bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=r0 * 1.05, radius2=r0 * 1.9, depth=.55 * max(.6, fs), location=top + ttan * .1)
    col_ = bpy.context.object; col_.rotation_euler = ttan.to_track_quat("Z", "Y").to_euler(); col_.data.materials.append(fibM)
    for pg in col_.data.polygons: pg.use_smooth = True
    crown_at = top + ttan * .3
    # --- Wedel ---
    bm = bmesh.new(); uvl_ = bm.loops.layers.uv.new("UVMap"); colL = bm.loops.layers.float_color.new("col")
    def quad(a, b, c, d, uvs, col):
        f = bm.faces.new((a, b, c, d))
        for lp, uv in zip(f.loops, uvs): lp[uvl_].uv = uv; lp[colL] = col
    def tube(pts, radii, col):
        rr = []
        for j, p in enumerate(pts):
            tn = (pts[min(len(pts) - 1, j + 1)] - pts[max(0, j - 1)]).normalized(); sd, upv = frame(tn)
            rr.append([bm.verts.new(p + (sd * math.cos(k / 6 * math.tau) + upv * math.sin(k / 6 * math.tau)) * radii[j]) for k in range(6)])
        for j in range(len(pts) - 1):
            for k in range(6):
                quad(rr[j][k], rr[j][(k + 1) % 6], rr[j + 1][(k + 1) % 6], rr[j + 1][k], ((0, 0), (1, 0), (1, 1), (0, 1)), col)
    nf = rnd.randint(17, 22) if fs > .8 else rnd.randint(10, 14)
    fronds = [(i, False) for i in range(nf)] + ([(nf + i, True) for i in range(rnd.randint(2, 3))] if dead else [])
    for fi, is_dead in fronds:
        age = fi / max(1, nf - 1) if not is_dead else 1.25         # 0 = jung (steil), 1 = alt (hängt)
        az = fi * GOLD + rnd.uniform(-.2, .2)
        el = math.radians(62 - 85 * age + rnd.uniform(-8, 8)) if not is_dead else math.radians(rnd.uniform(-82, -70))
        Lf = rnd.uniform(3.4, 4.4) * fs * (.75 + .25 * min(1, age * 1.5 + .3)) * (.7 if is_dead else 1)
        dh = Vector((math.cos(az), math.sin(az), 0))
        droop = (.25 + .75 * age) * (1.4 if is_dead else 1)
        def along(t, dh=dh, el=el, Lf=Lf, droop=droop):
            return crown_at + dh * (math.cos(el) * Lf * t) + Vector((0, 0, math.sin(el) * Lf * t - droop * Lf * .45 * t * t)) + WIND * (.35 * Lf * t * t)
        green = (rnd.uniform(.05, .08), rnd.uniform(.13, .19), rnd.uniform(.02, .04))
        if age > .85 and not is_dead: green = mix3(green, (.2, .19, .05), (age - .85) * 2)[:3]
        if is_dead: green = (rnd.uniform(.2, .26), rnd.uniform(.14, .18), rnd.uniform(.07, .1))
        brown = (.26, .17, .07)
        # Mittelrippe (Blattstiel unten gelblich)
        rp = [along(j / 24) for j in range(25)]
        tube(rp, [.055 * fs * (1 - .85 * (j / 24)) + .004 for j in range(25)], mix3(green, (.3, .32, .08), .6))
        nl_ = 70 if fs > .8 else 44
        for side_ in (-1, 1):
            for j in range(nl_):
                if rnd.random() < (.05 if not is_dead else .35): continue                     # Lücke (gerissen)
                t = .1 + .88 * (j + rnd.uniform(-.3, .3)) / nl_
                p = along(t); tn = (along(min(1, t + .01)) - along(max(0, t - .01))).normalized()
                sd, upv = frame(tn)
                prof = math.sin(math.pi * min(1, max(0, (t - .1) / .88) ** .75)) * .85 + .15
                lln = (1.05 * fs) * prof * rnd.uniform(.82, 1.08) * (.6 if rnd.random() < .07 else 1)
                beta = math.radians(28 + 18 * age + rnd.uniform(-8, 8)) if not is_dead else math.radians(70)
                d = (sd * side_ * math.cos(beta) - upv * math.sin(beta) + tn * .55).normalized()
                wmax = .036 * fs * rnd.uniform(.85, 1.1)
                wv = (tn - d * d.dot(tn)).normalized(); nv = d.cross(wv).normalized()
                if nv.z < 0: nv = -nv
                tipb = rnd.random() ** 3 * (.9 if age > .5 else .5)
                SEG = 7; prevr = None
                for s in range(SEG + 1):
                    u = s / SEG
                    q = p + d * (lln * u) + Vector((0, 0, -(.22 + .3 * age + (.8 if is_dead else 0)) * lln * u * u)) + WIND * (.08 * lln * u * u)
                    w = wmax * (1 - u ** 2.4) * min(1, u * 9 + .25)
                    fold = .3 * w
                    row = [bm.verts.new(q - wv * w + nv * fold), bm.verts.new(q - nv * fold * .3), bm.verts.new(q + wv * w + nv * fold)]
                    if prevr is not None:
                        c0 = mix3(green, brown, max(0, (u - .7) / .3) * tipb)
                        u0 = (s - 1) / SEG
                        quad(prevr[0], prevr[1], row[1], row[0], ((u0, 0), (u0, .5), (u, .5), (u, 0)), c0)
                        quad(prevr[1], prevr[2], row[2], row[1], ((u0, .5), (u0, 1), (u, 1), (u, .5)), c0)
                    prevr = row
    # Junge, noch geschlossene Speerblätter in der Mitte
    for k in range(2):
        sp = [crown_at + Vector((0, 0, j * .25 * fs)) + WIND * (.05 * j * j) for j in range(8)]
        tube(sp, [.05 * fs * (1 - j / 8) + .003 for j in range(8)], (.16, .24, .05, 1))
    me = bpy.data.meshes.new("crown"); bm.to_mesh(me); bm.free()
    for pg in me.polygons: pg.use_smooth = True
    crown = link_obj(bpy.data.objects.new("crown", me)); crown.data.materials.append(leafM)
    # Kokosnüsse in einer Traube unter der Krone
    if coco:
        for c in range(rnd.randint(4, 8)):
            a = rnd.uniform(0, math.tau); off = Vector((math.cos(a), math.sin(a), 0)) * rnd.uniform(.18, .32) * max(.6, fs)
            bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=.13, location=crown_at + off + Vector((0, 0, rnd.uniform(-.45, -.15))))
            o = bpy.context.object; o.scale = (1, 1, 1.18); o.rotation_euler = (rnd.uniform(-.5, .5), rnd.uniform(-.5, .5), 0); o.data.materials.append(nutM)
            for pg in o.data.polygons: pg.use_smooth = True

PALMS = [((-6.5, 7, 0), 9.5, (.6, .3), 2.6), ((-9.5, 12, 0), 11.5, (.8, .1), 3.4), ((-4.8, 15.5, 0), 8.2, (.2, .6), 1.6),
         ((-13, 9, 0), 10.5, (.9, -.2), 3.0), ((-12, 18, 0), 12.5, (.5, .4), 2.4), ((-17, 14, 0), 11, (.7, .2), 2.2), ((-8, 22, 0), 9.6, (.3, .5), 1.8),
         ((-20, 21, 0), 13, (.6, .1), 2.8), ((-15.5, 26, 0), 10.5, (.4, .4), 1.5),
         ((-4.0, 4.5, 0), 8.8, (.8, .4), 2.4), ((-6.0, 27, 0), 10, (.5, .3), 2.0), ((-10.5, 30, 0), 12, (.6, .2), 2.6), ((-3.0, 31, -.4), 8.5, (.7, .1), 1.6)]
for i, (b_, h_, d_, l_) in enumerate(PALMS): palm(Vector(b_) + Vector((0, 0, .1)), h_, Vector((d_[0], d_[1], 0)).normalized(), l_, 100 + i)
# Junge Palmen (kurzer Stamm) am Dschungelsaum
for i in range(9):
    x = random.uniform(-24, -5); y = random.uniform(10, 38)
    palm(Vector((x, y, .05)), random.uniform(.6, 2.0), Vector((random.uniform(-1, 1), random.uniform(-1, 1), 0)).normalized(), .3, 500 + i, fs=random.uniform(.55, .75), coco=False, dead=False)

# ---------- Unterholz: eingescannte Tropenpflanzen (Poly Haven, 4K) ----------
def lib(name):
    with bpy.data.libraries.load(M + f"/{name}/{name}.blend") as (src, dst): dst.objects = list(src.objects)
    return [o for o in dst.objects if o.type == "MESH"]
def scatter(objs, n, area, smin, smax, seed, avoid=None):
    rnd = random.Random(seed)
    for i in range(n):
        for _ in range(20):
            x = rnd.uniform(*area[0]); y = rnd.uniform(*area[1])
            if not (avoid and avoid(x, y)): break
        src = rnd.choice(objs); o = src.copy(); link_obj(o)
        o.location = (x, y, -.02); o.rotation_euler = (0, 0, rnd.uniform(0, math.tau)); s = rnd.uniform(smin, smax); o.scale = (s, s, s)
near = lambda x, y: x > -5.5 and y < 13          # vorn rechts bleibt Strand frei
scatter(lib("fern_02"), 110, ((-26, -3.5), (4, 40)), 1.6, 2.6, 11, near)
scatter(lib("calathea_orbifolia_01"), 60, ((-26, -4.5), (5, 40)), 2.2, 3.4, 12, near)
pach = lib("pachira_aquatica_01")
# Pachira: Blätter und Rinde eines Exemplars gehören zusammen (gleicher Buchstabe) – als Paar setzen
pairs = {}
for o in pach: pairs.setdefault(o.name[-1], []).append(o)
rnd_p = random.Random(13)
for i in range(26):
    x = rnd_p.uniform(-26, -7); y = rnd_p.uniform(12, 40); grp = pairs[rnd_p.choice(sorted(pairs))]; s = rnd_p.uniform(1.6, 2.6); rz = rnd_p.uniform(0, math.tau)
    for src in grp:
        o = src.copy(); link_obj(o); o.location = (x, y, -.02); o.rotation_euler = (0, 0, rz); o.scale = (s, s, s)

# ---------- Echte Scans: Koffer, Kiste (der Felsen-Scan „Coast Rocks“ bringt 150 m Küste mit Sandboden mit – passt nicht) ----------
def gl(path, loc, rot, scale):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path); new = [o for o in bpy.data.objects if o not in before]
    root = bpy.data.objects.new("grp", None); link_obj(root)
    for o in new:
        if o.parent is None: o.parent = root
    root.location = loc; root.rotation_euler = rot; root.scale = (scale, scale, scale); return root
def place(objs, loc, rot, scale=1.0):
    root = bpy.data.objects.new("grp", None); link_obj(root)
    for o in objs:
        o2 = o.copy(); link_obj(o2); o2.parent = root
    root.location = loc; root.rotation_euler = rot; root.scale = (scale, scale, scale); return root
suit = lib("vintage_suitcase")
place([o for o in suit if o.name.startswith("vintage_suitcase_01")], (2.4, 6.2, .2), (math.radians(4), 0, math.radians(-30)))
place([o for o in suit if o.name.startswith("vintage_suitcase_02")], (3.4, 9.5, .3), (math.radians(78), 0, math.radians(20)))
gl(M + "/crate_gltf/model.gltf", (-3.2, 10.5, .3), (0, math.radians(-6), math.radians(15)), 1.0)

# ---------- Kamera ----------
cam = bpy.data.cameras.new("cam"); cam.lens = 28; cam.dof.use_dof = True; cam.dof.aperture_fstop = 11
co = link_obj(bpy.data.objects.new("cam", cam)); sc.camera = co
co.location = (.8, 1.0, 3.3)
target = Vector((2.4, 26, .9)); co.rotation_euler = (target - co.location).to_track_quat("-Z", "Y").to_euler()
cam.dof.focus_distance = (Vector(wreck.location) - co.location).length
if os.environ.get("INSEL_CAM") == "palm":   # Prüfansicht: Kronen von nah
    co.location = (4, -2, 4.5); t2 = Vector((-9, 14, 8.5)); co.rotation_euler = (t2 - co.location).to_track_quat("-Z", "Y").to_euler(); cam.dof.use_dof = False

# ---------- Rendern ----------
sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True; sc.cycles.denoiser = "OPENIMAGEDENOISE"
sc.cycles.max_bounces = 6; sc.cycles.transmission_bounces = 4; sc.cycles.use_adaptive_sampling = True
sc.render.resolution_x = W; sc.render.resolution_y = H; sc.render.resolution_percentage = 100
sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - High Contrast"; sc.view_settings.exposure = -.7
sc.render.film_transparent = False
# Nachbearbeitung: Leuchten um die Sonne, leichte Vignette
sc.use_nodes = True; nt = sc.node_tree; rl = nt.nodes["Render Layers"]; comp = nt.nodes["Composite"]
gl_ = nt.nodes.new("CompositorNodeGlare"); gl_.glare_type = "FOG_GLOW"; gl_.quality = "HIGH"; gl_.threshold = 1.0; gl_.size = 9; gl_.mix = -.35
lens = nt.nodes.new("CompositorNodeLensdist"); lens.inputs[2].default_value = .008
nt.links.new(rl.outputs["Image"], gl_.inputs["Image"]); nt.links.new(gl_.outputs["Image"], lens.inputs["Image"]); nt.links.new(lens.outputs["Image"], comp.inputs["Image"])
sc.render.filepath = OUT; sc.render.image_settings.file_format = "PNG"
bpy.ops.wm.save_as_mainfile(filepath=OUT.replace(".png", ".blend"))
bpy.ops.render.render(write_still=True)
print("FERTIG", OUT)
