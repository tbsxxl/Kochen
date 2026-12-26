# Die Insel – Kopfbild als Cycles-Render (Dez. 2026, Besitzer: „wie GTA 6 von der Optik, gib dir Mühe wie ein Profi“).
# Statt Live-3D im Browser wird die Szene in Blender mit Raytracing gerechnet und als Bild ausgeliefert (assets/skins/render/insel*.jpg).
# Licht: echtes Himmelspanorama „Belfast Sunset (pure sky)“ von Poly Haven (CC0) + Sonnenlampe in derselben Richtung.
# Strand: Poly-Haven-Texturen „Coast Sand 01“ (trocken) und „Damp Beach Sand“ (nass, glänzend am Saum), Dünen per Verschiebung.
# Meer: Blenders Ozean-Simulation mit Schaum. Koffer/Kiste: eingescannte Modelle (Poly Haven, CC0).
# Wrack und Palmen sind hier modelliert (Palmwedel aus einzelnen Fiederblättern, Rumpf mit Fensterreihe, Abrisskante, Innenraum).
# Aufruf: python tools/blender/insel_render.py <asset-ordner> <ausgabe.png> [breite höhe samples]
import bpy, bmesh, math, random, sys
from mathutils import Vector, Matrix, noise

A = sys.argv[1]; OUT = sys.argv[2]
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
env = wn.new("ShaderNodeTexEnvironment"); env.image = bpy.data.images.load(A + "/sky.hdr")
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
    d = img(n, A + f"/{prefix}_diff.jpg"); r = img(n, A + f"/{prefix}_rough.jpg", "Non-Color"); nn = img(n, A + f"/{prefix}_nor.jpg", "Non-Color")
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

# ---------- Palmen ----------
leafM, nl, ll = mat("leaf"); bl = bsdf(nl)
bl.inputs["Base Color"].default_value = (.06, .13, .03, 1); bl.inputs["Roughness"].default_value = .55
bl.inputs["Subsurface Weight"].default_value = .15; bl.inputs["Transmission Weight"].default_value = .25
barkM, nb, lb = mat("bark"); bb = bsdf(nb)
wv = nb.new("ShaderNodeTexWave"); wv.wave_profile = "SAW"; wv.inputs["Scale"].default_value = 6; wv.inputs["Distortion"].default_value = 2; wv.bands_direction = "Z"
cr = nb.new("ShaderNodeValToRGB"); cr.color_ramp.elements[0].color = (.09, .07, .05, 1); cr.color_ramp.elements[1].color = (.33, .27, .2, 1)
lb.new(wv.outputs["Fac"], cr.inputs["Fac"]); lb.new(cr.outputs["Color"], bb.inputs["Base Color"]); bb.inputs["Roughness"].default_value = .85
bp = nb.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = .6; lb.new(wv.outputs["Fac"], bp.inputs["Height"]); lb.new(bp.outputs["Normal"], bb.inputs["Normal"])

def palm(base, height, lean_dir, lean, seed, fs=1.0, coco=True):
    rnd = random.Random(seed)
    pts = []
    for i in range(9):
        t = i / 8; pts.append(base + Vector((lean_dir.x * lean * t ** 1.6, lean_dir.y * lean * t ** 1.6, height * t)))
    cu = bpy.data.curves.new("trunk", "CURVE"); cu.dimensions = "3D"; sp = cu.splines.new("NURBS"); sp.points.add(len(pts) - 1)
    for p, q in zip(sp.points, pts): p.co = (q.x, q.y, q.z, 1)
    sp.use_endpoint_u = True; sp.order_u = 4
    cu.bevel_depth = .28 * max(.35, fs); cu.bevel_resolution = 4; cu.resolution_u = 24
    tp = bpy.data.curves.new("taper", "CURVE"); ts = tp.splines.new("BEZIER"); ts.bezier_points.add(1)
    ts.bezier_points[0].co = (0, 1, 0); ts.bezier_points[1].co = (1, .55, 0)
    for bp_ in ts.bezier_points: bp_.handle_left_type = bp_.handle_right_type = "AUTO"
    tpo = bpy.data.objects.new("taperO", tp); link_obj(tpo); tpo.hide_render = True; cu.taper_object = tpo
    trunk = link_obj(bpy.data.objects.new("trunk", cu)); trunk.data.materials.append(barkM)
    top = pts[-1]
    # Wedel: Rhachis als Kurve, Fiederblätter als schmale gebogene Streifen
    bm = bmesh.new()
    nf = rnd.randint(11, 14)
    for f in range(nf):
        a = f / nf * math.tau + rnd.uniform(-.15, .15); up = rnd.uniform(.25, .75) if f % 3 else rnd.uniform(-.1, .3)
        Lf = rnd.uniform(3.2, 4.4) * fs; dirv = Vector((math.cos(a), math.sin(a), 0))
        def along(t): return top + dirv * (Lf * t) + Vector((0, 0, up * Lf * t - 1.9 * (t ** 2) * Lf * .55))
        for k in range(1, 34):
            t = k / 34; p = along(t); nxt = along(min(1, t + .03)); tan = (nxt - p).normalized()
            side = tan.cross(Vector((0, 0, 1))).normalized()
            for s_ in (-1, 1):
                ll_ = (1.05 * math.sin(math.pi * min(1, t * 1.15)) + .15) * rnd.uniform(.8, 1.05) * fs
                droop = Vector((0, 0, -.35 * ll_))
                tip = p + side * s_ * ll_ + tan * .35 * ll_ + droop
                wdt = .07
                v1 = bm.verts.new(p - tan * wdt); v2 = bm.verts.new(p + tan * wdt); v3 = bm.verts.new(tip + tan * .02); v4 = bm.verts.new(tip - tan * .02)
                mid = (p + tip) * .5 + Vector((0, 0, .1 * ll_))
                v5 = bm.verts.new(mid + tan * wdt * .9); v6 = bm.verts.new(mid - tan * wdt * .9)
                bm.faces.new((v1, v2, v5, v6)); bm.faces.new((v6, v5, v3, v4))
        # Mittelrippe
        for k in range(16):
            t0, t1 = k / 16, (k + 1) / 16; p0, p1 = along(t0), along(t1)
            sd = (p1 - p0).normalized().cross(Vector((0, 0, 1))).normalized() * .03
            bm.faces.new((bm.verts.new(p0 - sd), bm.verts.new(p0 + sd), bm.verts.new(p1 + sd), bm.verts.new(p1 - sd)))
    me = bpy.data.meshes.new("crown"); bm.to_mesh(me); bm.free()
    crown = link_obj(bpy.data.objects.new("crown", me)); crown.data.materials.append(leafM)
    so_ = crown.modifiers.new("s", "SOLIDIFY"); so_.thickness = .006
    # Kokosnüsse
    for c in range(rnd.randint(3, 6) if coco else 0):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=.16, location=top + Vector((rnd.uniform(-.25, .25), rnd.uniform(-.25, .25), -.25)))
        bpy.context.object.data.materials.append(barkM)

PALMS = [((-6.5, 7, 0), 9.5, (.6, .3), 2.6), ((-9.5, 12, 0), 11.5, (.8, .1), 3.4), ((-4.8, 15.5, 0), 8.2, (.2, .6), 1.6),
         ((-13, 9, 0), 10.5, (.9, -.2), 3.0), ((-12, 18, 0), 12.5, (.5, .4), 2.4), ((-17, 14, 0), 11, (.7, .2), 2.2), ((-8, 22, 0), 9.6, (.3, .5), 1.8),
         ((-20, 21, 0), 13, (.6, .1), 2.8), ((-15.5, 26, 0), 10.5, (.4, .4), 1.5),
         ((-4.0, 4.5, 0), 8.8, (.8, .4), 2.4), ((-6.0, 27, 0), 10, (.5, .3), 2.0), ((-10.5, 30, 0), 12, (.6, .2), 2.6), ((-3.0, 31, -.4), 8.5, (.7, .1), 1.6)]
for i, (b_, h_, d_, l_) in enumerate(PALMS): palm(Vector(b_) + Vector((0, 0, .15)), h_, Vector((d_[0], d_[1], 0)).normalized(), l_, 100 + i)

# Unterholz: bodennahe Palmstauden (kurzer Stamm, kleinere Wedel) als dichter Dschungelsaum links
for i in range(34):
    x = random.uniform(-26, -3.5); y = random.uniform(5, 40)
    if x > -6 and y < 14: continue
    palm(Vector((x, y, .1)), random.uniform(.3, 1.4), Vector((random.uniform(-1, 1), random.uniform(-1, 1), 0)).normalized(), .2, 500 + i, fs=random.uniform(.45, .7), coco=False)

# ---------- Echte Scans: Koffer, Kiste (der Felsen-Scan „Coast Rocks“ bringt 150 m Küste mit Sandboden mit – passt nicht) ----------
def gl(path, loc, rot, scale):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path); new = [o for o in bpy.data.objects if o not in before]
    root = bpy.data.objects.new("grp", None); link_obj(root)
    for o in new:
        if o.parent is None: o.parent = root
    root.location = loc; root.rotation_euler = rot; root.scale = (scale, scale, scale); return root
PM = A + "/../../ph/m/"
gl(PM + "vintage_suitcase/model.gltf", (2.4, 6.2, .2), (math.radians(4), 0, math.radians(-30)), 1.0)
gl(PM + "vintage_suitcase/model.gltf", (3.4, 9.5, .3), (math.radians(78), 0, math.radians(20)), 1.0)
gl(PM + "old_military_crate/model.gltf", (-3.2, 10.5, .3), (0, math.radians(-6), math.radians(15)), 1.0)

# ---------- Kamera ----------
cam = bpy.data.cameras.new("cam"); cam.lens = 28; cam.dof.use_dof = True; cam.dof.aperture_fstop = 11
co = link_obj(bpy.data.objects.new("cam", cam)); sc.camera = co
co.location = (.8, 1.0, 3.3)
target = Vector((2.4, 26, .9)); co.rotation_euler = (target - co.location).to_track_quat("-Z", "Y").to_euler()
cam.dof.focus_distance = (Vector(wreck.location) - co.location).length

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
