# Die Insel – Kopfbild als Cycles-Render (Dez. 2026, Besitzer: „wie GTA 6 von der Optik, gib dir Mühe wie ein Profi“).
# Statt Live-3D im Browser wird die Szene in Blender mit Raytracing gerechnet und als Bild ausgeliefert (assets/skins/render/insel*.jpg).
# Licht: echtes Himmelspanorama „Belfast Sunset (pure sky)“ von Poly Haven (CC0) + Sonnenlampe in derselben Richtung.
# Strand: Poly-Haven-Texturen „Aerial Beach 01“ (trocken, 4K) und „Damp Beach Sand“ (4K, nass, glänzend am Saum), Dünen per Verschiebung.
# Meer: Blenders Ozean-Simulation mit Schaum. Koffer/Kiste/Farne/Calathea/Pachira: eingescannte Modelle (Poly Haven, CC0, 4K-Texturen).
# Wrack und Kokospalmen sind hier modelliert (Stamm mit Rinde „Palm Tree Bark“ 4K, Wedel mit ~70 gefalzten Fiedern je Seite, vertrocknete Wedel).
# INSEL_BLEND=1 schreibt zusätzlich die .blend neben die Ausgabe (~350 MB). INSEL_CAM=palm = Prüfansicht der Kronen.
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
# Echte Verschiebung (Cycles, adaptive Unterteilung): feiner Sand „Coast Sand 01“ (4K, 2 m Kachel) + Windrippel aus „Aerial Sand“ (4K),
# Farbe groß aus dem Luftbild „Aerial Beach 01“, am Wasser „Damp Beach Sand 02“ (4K) mit Gezeitenschlieren und spiegelnden Pfützen.
# Um Rumpf, Tragfläche und Triebwerk ist Sand angeweht (Hügel im Gelände).
WRECK_POS = Vector((-1.0, 19.5, .62)); WRECK_ROT = (math.radians(5), math.radians(-7), math.radians(-28))
HULL_DIR = Vector((math.cos(WRECK_ROT[2]), math.sin(WRECK_ROT[2]), 0)); HULL_R = 1.85; HULL_L = 15
WING_ROOT = Vector((4.4, 10.4, 0)); WING_DIR = Vector((math.cos(math.radians(24)), math.sin(math.radians(24)), 0))
ENG_POS = Vector((8.0, 15.2, 0))
def shore(x): return 21 + math.sin(x * .06) * 2.0 - x * .18
def smooth(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t)
def mound(x, y):
    p = Vector((x, y, 0)); h = 0.0
    q = p - Vector((WRECK_POS.x, WRECK_POS.y, 0)); t = q.dot(HULL_DIR); t = max(-HULL_L / 2 - 1.5, min(HULL_L / 2 - 1.2, t))
    d = (q - HULL_DIR * t).length
    h += .38 * (1 - smooth(HULL_R * .7, HULL_R + 2.4, d)) * (.75 + .25 * noise.noise(p * .5))
    q = p - WING_ROOT; t = max(0, min(8.5, q.dot(WING_DIR))); d = (q - WING_DIR * t).length
    h += .22 * (1 - smooth(.4, 2.2, d)) * (1 - t / 11)
    d = (p - ENG_POS).length; h += .18 * (1 - smooth(.8, 2.6, d))
    return h
def ground(x, y):
    d = shore(x) - y
    land = .03 * d if d > 0 else d * .09
    left = max(0, min(1, (-x - 8) * .08))
    dunes = (noise.noise(Vector((x * .07, y * .07, 0))) + .4) * .9 * left * max(0, min(1, d * .1))
    return min(2.2, land + dunes) + (mound(x, y) if d > -1 else 0)
def at(x, y, sink=0.0): return Vector((x, y, ground(x, y) - sink))

bpy.ops.mesh.primitive_grid_add(x_subdivisions=300, y_subdivisions=300, size=1)
beach = bpy.context.object; beach.name = "beach"; beach.scale = (120, 90, 1); bpy.ops.object.transform_apply(scale=True)
beach.location = (0, 20, 0)
bm = bmesh.new(); bm.from_mesh(beach.data)
for v in bm.verts: v.co.z = ground(v.co.x, v.co.y + 20)
bm.to_mesh(beach.data); bm.free()
for p in beach.data.polygons: p.use_smooth = True
beach.cycles.use_adaptive_subdivision = True
sub = beach.modifiers.new("sub", "SUBSURF"); sub.subdivision_type = "SIMPLE"; sub.levels = 0; sub.render_levels = 1

m, n, l = mat("sand"); b = bsdf(n); m.cycles.displacement_method = "BOTH"
tco = n.new("ShaderNodeTexCoord")
def tset(prefix, scale, rot=0.0):
    mp_ = n.new("ShaderNodeMapping"); mp_.inputs["Scale"].default_value = (scale, scale, scale); mp_.inputs["Rotation"].default_value[2] = rot
    l.new(tco.outputs["Object"], mp_.inputs["Vector"])
    out = {}
    for k, cs in (("diff", "sRGB"), ("rough", "Non-Color"), ("nor", "Non-Color"), ("disp", "Non-Color")):
        pth = T + f"/{prefix}_{k}.jpg"
        if os.path.exists(pth): out[k] = img(n, pth, cs); l.new(mp_.outputs["Vector"], out[k].inputs["Vector"])
    return out
macro = tset("aerial_beach_01", .035)
micro = tset("coast_sand_01", .5, .3)
ripl = tset("aerial_sand", .16, 1.1)
wet = tset("damp_beach_sand_02", .4, .2)
sep = n.new("ShaderNodeSeparateXYZ"); l.new(tco.outputs["Object"], sep.inputs["Vector"])
# nass: unterhalb von z ≈ .08, weicher Übergang mit Rauschen
wn_ = n.new("ShaderNodeTexNoise"); wn_.inputs["Scale"].default_value = .6; wn_.inputs["Detail"].default_value = 6; l.new(tco.outputs["Object"], wn_.inputs["Vector"])
wz = n.new("ShaderNodeMath"); wz.operation = "MULTIPLY_ADD"; wz.inputs[1].default_value = .12; wz.inputs[2].default_value = -.06
l.new(wn_.outputs["Fac"], wz.inputs[0])
wz2 = n.new("ShaderNodeMath"); wz2.operation = "ADD"; l.new(sep.outputs["Z"], wz2.inputs[0]); l.new(wz.outputs["Value"], wz2.inputs[1])
mr = n.new("ShaderNodeMapRange"); mr.inputs["From Min"].default_value = .09; mr.inputs["From Max"].default_value = -.03; l.new(wz2.outputs["Value"], mr.inputs["Value"])
# trockene Farbe: feiner Sand, mit dem Luftbild großflächig getönt
ov = n.new("ShaderNodeMix"); ov.data_type = "RGBA"; ov.blend_type = "OVERLAY"; ov.inputs["Factor"].default_value = .55
l.new(micro["diff"].outputs["Color"], ov.inputs["A"]); l.new(macro["diff"].outputs["Color"], ov.inputs["B"])
hs = n.new("ShaderNodeHueSaturation"); hs.inputs["Value"].default_value = 1.55; hs.inputs["Saturation"].default_value = .78; l.new(ov.outputs["Result"], hs.inputs["Color"])
wd = n.new("ShaderNodeHueSaturation"); wd.inputs["Value"].default_value = .72; wd.inputs["Saturation"].default_value = 1.1; l.new(wet["diff"].outputs["Color"], wd.inputs["Color"])
mixC = n.new("ShaderNodeMix"); mixC.data_type = "RGBA"; l.new(mr.outputs["Result"], mixC.inputs["Factor"]); l.new(hs.outputs["Color"], mixC.inputs["A"]); l.new(wd.outputs["Color"], mixC.inputs["B"])
warm = n.new("ShaderNodeMix"); warm.data_type = "RGBA"; warm.blend_type = "MULTIPLY"; warm.inputs["Factor"].default_value = 1; warm.inputs["B"].default_value = (1.0, .95, .86, 1)
l.new(mixC.outputs["Result"], warm.inputs["A"])
# Pfützen im nassen Teil: spiegelglatt, etwas dunkler
pn = n.new("ShaderNodeTexNoise"); pn.inputs["Scale"].default_value = .9; pn.inputs["Detail"].default_value = 4; l.new(tco.outputs["Object"], pn.inputs["Vector"])
pr = n.new("ShaderNodeMapRange"); pr.inputs["From Min"].default_value = .56; pr.inputs["From Max"].default_value = .62; l.new(pn.outputs["Fac"], pr.inputs["Value"])
pud = n.new("ShaderNodeMath"); pud.operation = "MULTIPLY"; l.new(pr.outputs["Result"], pud.inputs[0]); l.new(mr.outputs["Result"], pud.inputs[1])
pc = n.new("ShaderNodeMix"); pc.data_type = "RGBA"; pc.blend_type = "MULTIPLY"; pc.inputs["B"].default_value = (.6, .62, .64, 1)
l.new(pud.outputs["Value"], pc.inputs["Factor"]); l.new(warm.outputs["Result"], pc.inputs["A"]); l.new(pc.outputs["Result"], b.inputs["Base Color"])
mixR = n.new("ShaderNodeMix"); mixR.data_type = "FLOAT"; l.new(mr.outputs["Result"], mixR.inputs["Factor"]); l.new(micro["rough"].outputs["Color"], mixR.inputs["A"])
wetR = n.new("ShaderNodeMath"); wetR.operation = "MULTIPLY"; wetR.inputs[1].default_value = .22; l.new(wet["rough"].outputs["Color"], wetR.inputs[0]); l.new(wetR.outputs["Value"], mixR.inputs["B"])
pR = n.new("ShaderNodeMix"); pR.data_type = "FLOAT"; pR.inputs["B"].default_value = .02; l.new(pud.outputs["Value"], pR.inputs["Factor"]); l.new(mixR.outputs["Result"], pR.inputs["A"])
l.new(pR.outputs["Result"], b.inputs["Roughness"])
mixN = n.new("ShaderNodeMix"); mixN.data_type = "RGBA"; l.new(mr.outputs["Result"], mixN.inputs["Factor"]); l.new(micro["nor"].outputs["Color"], mixN.inputs["A"]); l.new(wet["nor"].outputs["Color"], mixN.inputs["B"])
nm = n.new("ShaderNodeNormalMap"); l.new(mixN.outputs["Result"], nm.inputs["Color"])
nst = n.new("ShaderNodeMath"); nst.operation = "MULTIPLY_ADD"; nst.inputs[1].default_value = -1; nst.inputs[2].default_value = 1; l.new(pud.outputs["Value"], nst.inputs[0])
l.new(nst.outputs["Value"], nm.inputs["Strength"]); l.new(nm.outputs["Normal"], b.inputs["Normal"])
# Verschiebung: Rippel (nur trocken) + Korn; am Wasser die Schlieren des nassen Sands
dry = n.new("ShaderNodeMath"); dry.operation = "SUBTRACT"; dry.inputs[0].default_value = 1; l.new(mr.outputs["Result"], dry.inputs[1])
rh = n.new("ShaderNodeMath"); rh.operation = "MULTIPLY"; l.new(ripl["disp"].outputs["Color"], rh.inputs[0]); l.new(dry.outputs["Value"], rh.inputs[1])
rh2 = n.new("ShaderNodeMath"); rh2.operation = "MULTIPLY"; rh2.inputs[1].default_value = .045; l.new(rh.outputs["Value"], rh2.inputs[0])
mh = n.new("ShaderNodeMath"); mh.operation = "MULTIPLY"; mh.inputs[1].default_value = .012; l.new(micro["disp"].outputs["Color"], mh.inputs[0])
wh = n.new("ShaderNodeMath"); wh.operation = "MULTIPLY"; l.new(wet["disp"].outputs["Color"], wh.inputs[0]); l.new(mr.outputs["Result"], wh.inputs[1])
wh2 = n.new("ShaderNodeMath"); wh2.operation = "MULTIPLY"; wh2.inputs[1].default_value = .012; l.new(wh.outputs["Value"], wh2.inputs[0])
s1 = n.new("ShaderNodeMath"); s1.operation = "ADD"; l.new(rh2.outputs["Value"], s1.inputs[0]); l.new(mh.outputs["Value"], s1.inputs[1])
s2 = n.new("ShaderNodeMath"); s2.operation = "ADD"; l.new(s1.outputs["Value"], s2.inputs[0]); l.new(wh2.outputs["Value"], s2.inputs[1])
pf = n.new("ShaderNodeMath"); pf.operation = "MULTIPLY_ADD"; pf.inputs[1].default_value = -1; pf.inputs[2].default_value = 1; l.new(pud.outputs["Value"], pf.inputs[0])
s3 = n.new("ShaderNodeMath"); s3.operation = "MULTIPLY"; l.new(s2.outputs["Value"], s3.inputs[0]); l.new(pf.outputs["Value"], s3.inputs[1])
dsp = n.new("ShaderNodeDisplacement"); dsp.inputs["Midlevel"].default_value = 0; dsp.inputs["Scale"].default_value = 1
l.new(s3.outputs["Value"], dsp.inputs["Height"]); l.new(dsp.outputs["Displacement"], n["Material Output"].inputs["Displacement"])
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
# Rumpf als eigenes Netz mit UV (u = Länge, v = Umfang). Lackierung, Blechstöße, Nietreihen, Türen und Schmutzfahnen unter den
# Fenstern stehen in zwei erzeugten 8K-Bildern (numpy); dazu die 4K-Textur „Blue Metal Plate“ für Mikro-Unebenheiten/Rauheit,
# abgeplatzter Lack (Alu darunter), Salz- und Sandstaub. Abrisskante folgt einer gezackten Linie, Blech biegt sich dort auf,
# dahinter Isolierung, Spanten, Kabinenboden, Sitze und heraushängende Kabel. Tragfläche mit NACA-Profil, Klappen und gebrochener
# Wurzel, Triebwerk mit Gondel, Fan-Schaufeln, Spinner und verrußter Düse. Keine Airline-Namen oder Logos.
import numpy as np
R, L = HULL_R, HULL_L
WIN_A = .2                                                  # Fensterhöhe (Winkel über der Seitenmitte)
DOORS = [(-L / 2 + 1.9, .45, .95, .18), (-.6, .26, .46, .12)]  # (x, halbe Breite, halbe Höhe, Eckradius) – je Seite
def cut_x(a):
    c, s = math.cos(a), math.sin(a)
    return (L / 2 - .7 - 1.4 * (.5 + .5 * noise.noise(Vector((c * 1.1, s * 1.1, 1.0)))) - .5 * abs(noise.noise(Vector((c * 5, s * 5, 2.0))))
            - .08 * abs(noise.noise(Vector((c * 13, s * 13, 5.0)))))
def disp(x, a):
    c, s = math.cos(a), math.sin(a); p = Vector((x, c * R, s * R))
    d = .045 * noise.noise(p * .32) + .012 * noise.noise(p * 1.3)
    w = max(0.0, 1 - (cut_x(a) - x) / 1.6)
    d += w * w * (.07 * noise.noise(p * 3.1) + .25 * max(0, noise.noise(Vector((c * 4, s * 4, 9.0)))) * w ** 3)   # Knicke, aufgebogene Lappen
    return d
def rad(x, a): return R * (1 - .035 * max(0, -math.sin(a))) + disp(x, a)
def hull_pt(x, a, off=0.0):
    r = rad(x, a) + off; return Vector((x, math.cos(a) * r, math.sin(a) * r))
WINS = []
xw = -L / 2 + 3.0
while xw < L / 2 - 2.0:
    if all(abs(xw - dx) > hw + .35 for dx, hw, hh, rr in DOORS): WINS.append(xw)
    xw += .53

# --- Lackierung und Masken als Bilder ---
TW, TH = 8192, 4096
uu = ((np.arange(TW, dtype=np.float32) + .5) / TW - .5) * L          # x in Metern
aa = (np.arange(TH, dtype=np.float32) + .5) / TH * 2 * np.pi         # Winkel
X = uu[None, :]; A = aa[:, None]; Sarc = A * R
def sdbox(px, py, hx, hy, r):
    qx = np.abs(px) - hx + r; qy = np.abs(py) - hy + r
    return np.sqrt(np.maximum(qx, 0) ** 2 + np.maximum(qy, 0) ** 2) + np.minimum(np.maximum(qx, qy), 0) - r
def arcdist(a0):
    d = np.abs(((A - a0 + np.pi) % (2 * np.pi)) - np.pi); return d * R
groove = np.zeros((TH, TW), np.float32); rivet = np.zeros((TH, TW), np.float32)
# Rundnähte (Spantabstand), Längsnähte
dxs = np.abs(((X / 1.59) + .5) % 1 - .5) * 1.59
groove = np.maximum(groove, np.clip(1 - dxs / .003, 0, 1))
for off in (-.014, .014):
    along = (Sarc % .028) - .014
    rivet = np.maximum(rivet, np.exp(-((dxs - abs(off)) ** 2 + along ** 2) / (2 * .0022 ** 2)))
for a0 in (.62, 1.25, 1.9, 2.52, -.55, -1.3, -1.85, -2.6, np.pi / 2 + .02):
    ds = arcdist(a0)
    groove = np.maximum(groove, np.clip(1 - ds / .0025, 0, 1))
    alongx = (X % .028) - .014
    rivet = np.maximum(rivet, np.exp(-((ds - .013) ** 2 + alongx ** 2) / (2 * .0022 ** 2)))
for side_a in (0.04, np.pi - .04):
    sc_ = side_a * R
    for dx, hw, hh, rr in DOORS:
        sd = sdbox(X - dx, Sarc - sc_, hw, hh, rr)
        groove = np.maximum(groove, np.clip(1 - np.abs(sd) / .004, 0, 1))
        sd2 = sdbox(X - dx, Sarc - sc_, hw + .05, hh + .05, rr + .05)                 # Nietreihe um die Tür
        ring = np.exp(-(sd2 ** 2) / (2 * .0022 ** 2)) * (np.abs(((X + Sarc) % .03) - .015) < .004)
        rivet = np.maximum(rivet, ring.astype(np.float32))
# Farben: weiß, Bauch hellgrau, dunkelblaue Zierlinie + dünne petrolfarbene Linie unter den Fenstern
sA = np.sin(A); cA = np.cos(A); side = np.abs(np.arcsin(np.clip(sA, -1, 1)))   # Höhe über Seitenmitte (−π/2 … π/2)
elev = np.arcsin(np.clip(sA, -1, 1))
col = np.empty((TH, TW, 4), np.float32); col[..., 3] = 1
base = np.array([.84, .84, .82], np.float32); belly = np.array([.55, .57, .58], np.float32)
navy = np.array([.035, .07, .2], np.float32); teal = np.array([.03, .3, .33], np.float32)
bel = np.clip((-elev - .55) / .06, 0, 1)
nav = ((elev > -.13) & (elev < -.03)).astype(np.float32); tea = ((elev > -.19) & (elev < -.165)).astype(np.float32)
for c in range(3):
    col[..., c] = base[c] * (1 - bel) + belly[c] * bel
    col[..., c] = col[..., c] * (1 - nav) + navy[c] * nav
    col[..., c] = col[..., c] * (1 - tea) + teal[c] * tea
# Schmutzfahnen unter Fenstern und Türen (Regen läuft herab), je Fenster etwas anders
streak = np.zeros((TH, TW), np.float32); rs = np.random.RandomState(4)
for xw_ in WINS:
    for side_a in (WIN_A, np.pi - WIN_A):
        below = (np.sin(side_a) * 0 + side_a)
        dsy = (Sarc - side_a * R) * (1 if side_a < 1 else -1)       # positiv = über dem Fenster (zur Oberseite)
        dist_below = -dsy - .19
        m_ = (np.abs(X - xw_) < .09 + .02 * rs.rand()) & (dist_below > 0) & (dist_below < .9 + .8 * rs.rand())
        streak = np.maximum(streak, m_ * np.exp(-np.maximum(dist_below, 0) / (.35 + .3 * rs.rand())) * (.35 + .45 * rs.rand()))
gr = np.clip(streak, 0, 1)[..., None]
col[..., :3] = col[..., :3] * (1 - gr * .55) + np.array([.3, .24, .17], np.float32) * gr * .55
def to_image(name, arr):
    im = bpy.data.images.new(name, TW, TH, alpha=True, float_buffer=False); im.colorspace_settings.name = "sRGB" if name.endswith("col") else "Non-Color"
    im.pixels.foreach_set(arr.ravel()); return im
liv_col = to_image("hull_col", col); del col
mask = np.zeros((TH, TW, 4), np.float32); mask[..., 0] = streak; mask[..., 1] = groove; mask[..., 2] = rivet; mask[..., 3] = 1
liv_mask = to_image("hull_mask", mask); del mask, groove, rivet, streak

def paint_mat(name, col_img=None, mask_img=None, color=(.84, .84, .82), uvs=(1, 1), chip=.5):
    m, n, l = mat(name); b = bsdf(n)
    uv = n.new("ShaderNodeUVMap"); tco = n.new("ShaderNodeTexCoord"); geo = n.new("ShaderNodeNewGeometry")
    if col_img:
        ci = n.new("ShaderNodeTexImage"); ci.image = col_img; l.new(uv.outputs["UV"], ci.inputs["Vector"]); colsock = ci.outputs["Color"]
    else:
        rgb = n.new("ShaderNodeRGB"); rgb.outputs[0].default_value = color + (1,) if len(color) == 3 else color; colsock = rgb.outputs[0]
    pm = n.new("ShaderNodeMapping"); pm.inputs["Scale"].default_value = (uvs[0], uvs[1], 1); l.new(uv.outputs["UV"], pm.inputs["Vector"])
    pd = img(n, T + "/blue_metal_plate_diff.jpg"); pr = img(n, T + "/blue_metal_plate_rough.jpg", "Non-Color"); pn = img(n, T + "/blue_metal_plate_nor.jpg", "Non-Color")
    for t_ in (pd, pr, pn): l.new(pm.outputs["Vector"], t_.inputs["Vector"])
    # Schmutz aus der echten Textur (Helligkeit, mit Kontrast)
    bw = n.new("ShaderNodeRGBToBW"); l.new(pd.outputs["Color"], bw.inputs["Color"])
    dm = n.new("ShaderNodeMapRange"); dm.inputs["From Min"].default_value = .05; dm.inputs["From Max"].default_value = .35; dm.inputs["To Min"].default_value = .5; dm.inputs["To Max"].default_value = 1.04
    l.new(bw.outputs["Val"], dm.inputs["Value"])
    dc = n.new("ShaderNodeCombineColor"); [l.new(dm.outputs["Result"], dc.inputs[i]) for i in range(3)]
    c1 = n.new("ShaderNodeMix"); c1.data_type = "RGBA"; c1.blend_type = "MULTIPLY"; c1.inputs["Factor"].default_value = .8
    l.new(colsock, c1.inputs["A"]); l.new(dc.outputs["Color"], c1.inputs["B"])
    # Laufspuren (senkrecht gestreckt) und Sandstaub oben/unten
    sm = n.new("ShaderNodeMapping"); sm.inputs["Scale"].default_value = (1.4, 1.4, .1); l.new(tco.outputs["Object"], sm.inputs["Vector"])
    sk = n.new("ShaderNodeTexNoise"); sk.inputs["Scale"].default_value = 3; sk.inputs["Detail"].default_value = 8; l.new(sm.outputs["Vector"], sk.inputs["Vector"])
    skr = n.new("ShaderNodeMapRange"); skr.inputs["From Min"].default_value = .45; skr.inputs["From Max"].default_value = .75; skr.inputs["To Max"].default_value = .6; l.new(sk.outputs["Fac"], skr.inputs["Value"])
    c2 = n.new("ShaderNodeMix"); c2.data_type = "RGBA"; c2.blend_type = "MULTIPLY"; c2.inputs["B"].default_value = (.55, .48, .4, 1)
    l.new(skr.outputs["Result"], c2.inputs["Factor"]); l.new(c1.outputs["Result"], c2.inputs["A"])
    nz = n.new("ShaderNodeSeparateXYZ"); l.new(geo.outputs["Normal"], nz.inputs["Vector"])
    up = n.new("ShaderNodeMapRange"); up.inputs["From Min"].default_value = .55; up.inputs["From Max"].default_value = .95; l.new(nz.outputs["Z"], up.inputs["Value"])
    sn = n.new("ShaderNodeTexNoise"); sn.inputs["Scale"].default_value = 7; sn.inputs["Detail"].default_value = 10; l.new(tco.outputs["Object"], sn.inputs["Vector"])
    snr = n.new("ShaderNodeMapRange"); snr.inputs["From Min"].default_value = .4; snr.inputs["From Max"].default_value = .7; l.new(sn.outputs["Fac"], snr.inputs["Value"])
    wz = n.new("ShaderNodeSeparateXYZ"); l.new(geo.outputs["Position"], wz.inputs["Vector"])
    low = n.new("ShaderNodeMapRange"); low.inputs["From Min"].default_value = .9; low.inputs["From Max"].default_value = .25; l.new(wz.outputs["Z"], low.inputs["Value"])
    dust = n.new("ShaderNodeMath"); dust.operation = "MAXIMUM"; l.new(up.outputs["Result"], dust.inputs[0]); l.new(low.outputs["Result"], dust.inputs[1])
    dust2 = n.new("ShaderNodeMath"); dust2.operation = "MULTIPLY"; l.new(dust.outputs["Value"], dust2.inputs[0]); l.new(snr.outputs["Result"], dust2.inputs[1])
    c3 = n.new("ShaderNodeMix"); c3.data_type = "RGBA"; c3.clamp_factor = True; c3.inputs["B"].default_value = (.66, .55, .41, 1)
    l.new(dust2.outputs["Value"], c3.inputs["Factor"]); l.new(c2.outputs["Result"], c3.inputs["A"])
    # abgeplatzter Lack: Rauschen-Schwelle, an Nähten wahrscheinlicher
    cn = n.new("ShaderNodeTexNoise"); cn.inputs["Scale"].default_value = 22; cn.inputs["Detail"].default_value = 12; cn.inputs["Roughness"].default_value = .7; l.new(tco.outputs["Object"], cn.inputs["Vector"])
    chipv = n.new("ShaderNodeMath"); chipv.operation = "ADD"; l.new(cn.outputs["Fac"], chipv.inputs[0]); chipv.inputs[1].default_value = 0
    if mask_img:
        mi = n.new("ShaderNodeTexImage"); mi.image = mask_img; l.new(uv.outputs["UV"], mi.inputs["Vector"]); ms_ = n.new("ShaderNodeSeparateColor"); l.new(mi.outputs["Color"], ms_.inputs["Color"])
        gb = n.new("ShaderNodeMath"); gb.operation = "MULTIPLY"; gb.inputs[1].default_value = .12; l.new(ms_.outputs["Green"], gb.inputs[0]); l.new(gb.outputs["Value"], chipv.inputs[1])
    ch = n.new("ShaderNodeMapRange"); ch.inputs["From Min"].default_value = .69 - .05 * chip; ch.inputs["From Max"].default_value = .7 - .05 * chip; l.new(chipv.outputs["Value"], ch.inputs["Value"])
    c4 = n.new("ShaderNodeMix"); c4.data_type = "RGBA"; c4.inputs["B"].default_value = (.58, .6, .62, 1); l.new(ch.outputs["Result"], c4.inputs["Factor"]); l.new(c3.outputs["Result"], c4.inputs["A"])
    l.new(c4.outputs["Result"], b.inputs["Base Color"]); l.new(ch.outputs["Result"], b.inputs["Metallic"])
    rr = n.new("ShaderNodeMapRange"); rr.inputs["To Min"].default_value = .28; rr.inputs["To Max"].default_value = .62; l.new(pr.outputs["Color"], rr.inputs["Value"])
    rr2 = n.new("ShaderNodeMath"); rr2.operation = "ADD"; l.new(rr.outputs["Result"], rr2.inputs[0]); l.new(dust2.outputs["Value"], rr2.inputs[1])
    l.new(rr2.outputs["Value"], b.inputs["Roughness"])
    b.inputs["Coat Weight"].default_value = .2; b.inputs["Coat Roughness"].default_value = .25
    nmp = n.new("ShaderNodeNormalMap"); nmp.inputs["Strength"].default_value = .35; l.new(pn.outputs["Color"], nmp.inputs["Color"])
    last = nmp.outputs["Normal"]
    if mask_img:
        h1 = n.new("ShaderNodeMath"); h1.operation = "MULTIPLY_ADD"; h1.inputs[1].default_value = .6; l.new(ms_.outputs["Blue"], h1.inputs[0])
        h0 = n.new("ShaderNodeMath"); h0.operation = "MULTIPLY"; h0.inputs[1].default_value = -1; l.new(ms_.outputs["Green"], h0.inputs[0]); l.new(h0.outputs["Value"], h1.inputs[2])
        bp = n.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = 1; bp.inputs["Distance"].default_value = .0015
        l.new(h1.outputs["Value"], bp.inputs["Height"]); l.new(last, bp.inputs["Normal"]); last = bp.outputs["Normal"]
        gd = n.new("ShaderNodeMix"); gd.data_type = "RGBA"; gd.blend_type = "MULTIPLY"; gd.inputs["B"].default_value = (.35, .32, .28, 1)
        l.new(ms_.outputs["Green"], gd.inputs["Factor"]); l.new(c4.outputs["Result"], gd.inputs["A"]); l.new(gd.outputs["Result"], b.inputs["Base Color"])
    cb = n.new("ShaderNodeBump"); cb.inputs["Strength"].default_value = .4; cb.inputs["Distance"].default_value = .0008; l.new(ch.outputs["Result"], cb.inputs["Height"]); l.new(last, cb.inputs["Normal"])
    l.new(cb.outputs["Normal"], b.inputs["Normal"])
    return m
hullM = paint_mat("hull", liv_col, liv_mask, uvs=(L / 2.2, 2 * math.pi * R / 2.2), chip=1.6)
inner, ni, li = mat("inner"); bsdf(ni).inputs["Base Color"].default_value = (.32, .33, .32, 1); bsdf(ni).inputs["Roughness"].default_value = .5; bsdf(ni).inputs["Metallic"].default_value = .7
def simple(name, colr, rough=.6, metal=0.0, bumpscale=0.0):
    m, n, l = mat(name); b = bsdf(n); b.inputs["Base Color"].default_value = colr + (1,); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    if bumpscale:
        tc_ = n.new("ShaderNodeTexCoord"); nz_ = n.new("ShaderNodeTexNoise"); nz_.inputs["Scale"].default_value = bumpscale; nz_.inputs["Detail"].default_value = 10
        l.new(tc_.outputs["Object"], nz_.inputs["Vector"]); bp_ = n.new("ShaderNodeBump"); bp_.inputs["Strength"].default_value = .7; l.new(nz_.outputs["Fac"], bp_.inputs["Height"]); l.new(bp_.outputs["Normal"], b.inputs["Normal"])
        cr_ = n.new("ShaderNodeMix"); cr_.data_type = "RGBA"; cr_.blend_type = "MULTIPLY"; cr_.inputs["Factor"].default_value = .5
        cr_.inputs["A"].default_value = colr + (1,); l.new(nz_.outputs["Color"], cr_.inputs["B"]); l.new(cr_.outputs["Result"], b.inputs["Base Color"])
    return m
insul = simple("insulation", (.78, .7, .32), .95, 0, 25)
lining = simple("lining", (.62, .6, .55), .7, 0, 8)
carpet = simple("carpet", (.06, .08, .14), .95, 0, 140)
seatM = simple("seat", (.05, .1, .24), .85, 0, 90)
cableM = [simple("cable%d" % i, c_, .4) for i, c_ in enumerate([(.02, .02, .02), (.6, .6, .58), (.5, .38, .05), (.15, .25, .45)])]
glassM = simple("winglass", (.012, .016, .02), .05, .2); holeM = simple("winhole", (.004, .004, .004), 1.0)
gasket = simple("gasket", (.08, .08, .085), .5)

def grid_surface(name, xs_fn, ang, cut_fn, off_fn, matl, nx=220):
    """Zylinderfläche um die x-Achse bis zur gezackten Kante cut_fn(a)."""
    bm = bmesh.new(); uvl_ = bm.loops.layers.uv.new("UVMap")
    NA = len(ang); cuts = [cut_fn(a) for a in ang]
    x0, x1 = xs_fn
    rows = []
    for i in range(nx + 1):
        xi = x0 + (x1 - x0) * i / nx
        rows.append([bm.verts.new(hull_pt(min(xi, cuts[j]), ang[j], off_fn(min(xi, cuts[j]), ang[j]))) for j in range(NA)])
    for i in range(nx):
        xa = x0 + (x1 - x0) * i / nx
        for j in range(NA):
            j2 = (j + 1) % NA
            if xa >= cuts[j] and xa >= cuts[j2]: continue
            f = bm.faces.new((rows[i][j], rows[i][j2], rows[i + 1][j2], rows[i + 1][j]))
            a0 = ang[j] / (2 * math.pi); a1 = a0 + 1 / NA
            for lp, (u, v) in zip(f.loops, ((rows[i][j].co.x, a0), (rows[i][j2].co.x, a1), (rows[i + 1][j2].co.x, a1), (rows[i + 1][j].co.x, a0))):
                lp[uvl_].uv = (u / L + .5, v)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0005)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=.0005)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for pg in me.polygons: pg.use_smooth = True
    o = link_obj(bpy.data.objects.new(name, me)); o.data.materials.append(matl); return o

ANG = [j / 256 * 2 * math.pi for j in range(256)]
hull = grid_surface("hull", (-L / 2, L / 2), ANG, cut_x, lambda x, a: 0.0, hullM, nx=520)
hull.data.materials.append(inner)
sol = hull.modifiers.new("s", "SOLIDIFY"); sol.thickness = .035; sol.material_offset = 1; sol.offset = -1
# Innen: Isolierung (etwas hinter der Kante ausgefranst), Verkleidung, Spanten, Längsstringer
ins = grid_surface("insul", (L / 2 - 4.5, L / 2), ANG[::2], lambda a: cut_x(a) - .07 - .14 * abs(noise.noise(Vector((math.cos(a) * 9, math.sin(a) * 9, 3)))),
                   lambda x, a: -.09, insul, nx=60)
lin = grid_surface("lining", (L / 2 - 6, L / 2), ANG[::3], lambda a: cut_x(a) - .32 - .2 * abs(noise.noise(Vector((math.cos(a) * 4, math.sin(a) * 4, 7)))),
                   lambda x, a: -.2, lining, nx=40)
frames = []
def tube(pts, r, matl, sides=8):
    bm = bmesh.new(); rr_ = []
    for j, p in enumerate(pts):
        tn = (pts[min(len(pts) - 1, j + 1)] - pts[max(0, j - 1)]).normalized()
        ref = Vector((0, 0, 1)) if abs(tn.z) < .9 else Vector((1, 0, 0)); sd = tn.cross(ref).normalized(); upv = sd.cross(tn)
        rr_.append([bm.verts.new(p + (sd * math.cos(k / sides * math.tau) + upv * math.sin(k / sides * math.tau)) * r) for k in range(sides)])
    for j in range(len(pts) - 1):
        for k in range(sides): bm.faces.new((rr_[j][k], rr_[j][(k + 1) % sides], rr_[j + 1][(k + 1) % sides], rr_[j + 1][k]))
    me = bpy.data.meshes.new("tube"); bm.to_mesh(me); bm.free()
    for pg in me.polygons: pg.use_smooth = True
    o = link_obj(bpy.data.objects.new("tube", me)); o.data.materials.append(matl); return o
for k in range(9):
    xf = L / 2 - .4 - k * .53
    seg = []
    for a in [j / 96 * 2 * math.pi for j in range(97)]:
        if xf < cut_x(a) - .02: seg.append(hull_pt(xf, a, -.1))
        elif len(seg) > 2: frames.append(tube(seg, .035, inner, 6)); seg = []
        else: seg = []
    if len(seg) > 2: frames.append(tube(seg, .035, inner, 6))
for a in [j / 28 * 2 * math.pi for j in range(28)]:
    xe = cut_x(a) - .03
    frames.append(tube([hull_pt(x_, a, -.06) for x_ in np.linspace(L / 2 - 6, xe, 12)], .014, inner, 5))
# Kabinenboden und Sitzreihen, an der Kante teils verrutscht
zf = -.55; hwf = math.sqrt(R * R - zf * zf) - .05
bpy.ops.mesh.primitive_plane_add(size=1, location=((L / 2 - 6 + L / 2 - 2.4) / 2, 0, zf)); floor_ = bpy.context.object; floor_.scale = ((6 - 2.4), hwf * 2, 1); floor_.data.materials.append(carpet); frames.append(floor_)
rnd_s = random.Random(21)
def seat(loc, rz, tilt=0.0):
    parts = []
    for (sx, sy, sz, ox, oz) in ((.46, .44, .13, 0, .28), (.1, .44, .72, -.22, .68), (.42, .06, .05, 0, .5)):
        bpy.ops.mesh.primitive_cube_add(size=1); c = bpy.context.object; c.scale = (sx, sy, sz); c.location = (ox, 0, oz)
        bv = c.modifiers.new("b", "BEVEL"); bv.width = .03; bv.segments = 3; c.data.materials.append(seatM); parts.append(c)
    root = bpy.data.objects.new("seat", None); link_obj(root)
    for c in parts: c.parent = root
    root.location = loc; root.rotation_euler = (tilt, rnd_s.uniform(-.15, .15), rz); return root
for row in range(4):
    xr = L / 2 - 5.4 + row * .8
    for yy in (-1.25, -.78, -.31, .31, .78, 1.25):
        if rnd_s.random() < .18: continue
        frames.append(seat(Vector((xr, yy, zf)), rnd_s.uniform(-.1, .1) + math.pi, rnd_s.uniform(-.12, .12)))
# Heraushängende Kabel: kurze Bündel, die aus dem oberen Teil der Öffnung durchhängen
for i in range(6):
    a = rnd_s.uniform(1.0, 2.2); x0 = cut_x(a) - .35; p0 = hull_pt(x0, a, -.2)
    reach = rnd_s.uniform(.35, .8); seed_ = rnd_s.uniform(0, 50); drop = rnd_s.uniform(1.2, 2.4)
    pts = []
    for t in np.linspace(0, 1, 40):
        p = p0 + Vector((t * reach, .1 * noise.noise(Vector((t * 2, seed_, 1))), -drop * math.sin(t * math.pi / 2) ** 1.5))
        pts.append(p)
    frames.append(tube(pts, rnd_s.uniform(.012, .022), cableM[i % 4], 8))
# Nase: gleiche Lackierung über eigenes kleines UV (Kugelhälfte)
bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=R, location=(-L / 2, 0, 0)); nose = bpy.context.object
nose.scale = (2.3, 1, .985); bm = bmesh.new(); bm.from_mesh(nose.data)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.x > .001], context="VERTS")
for v in bm.verts: v.co += Vector((0, v.co.y, v.co.z)).normalized() * (.03 * noise.noise(v.co * .5))
bm.to_mesh(nose.data); bm.free()
nose.data.materials.append(paint_mat("nose", None, None, (.84, .84, .82), uvs=(3, 3))); [setattr(p, "use_smooth", True) for p in nose.data.polygons]
# Fenster: Dichtungsrahmen + Scheibe (manche zerbrochen = schwarzes Loch), sitzen auf der verbeulten Haut
def rr_pts(hx, hy, r, n=40):
    pts = []
    for k in range(n):
        t = k / n * math.tau; c, s = math.cos(t), math.sin(t)
        pts.append((math.copysign(hx - r, c) + r * c if abs(c) > 1e-6 else r * c, math.copysign(hy - r, s) + r * s if abs(s) > 1e-6 else r * s))
    return pts
OUT_, IN_ = rr_pts(.15, .21, .12), rr_pts(.118, .178, .095)
wbm = bmesh.new(); wglass = bmesh.new(); whole = bmesh.new()
def on_hull(xc, ac, px, py, lift):
    return hull_pt(xc + px, ac + py / R, lift)
rnd_w = random.Random(5)
for xw_ in WINS:
    for ac in (WIN_A, math.pi - WIN_A):
        if xw_ + .2 > min(cut_x(ac + d_) for d_ in (-.08, 0, .08)) - .1: continue
        sgn = 1 if ac < 1 else -1
        o_ = [wbm.verts.new(on_hull(xw_, ac, px, sgn * py, .006)) for px, py in OUT_]
        i_ = [wbm.verts.new(on_hull(xw_, ac, px, sgn * py, .012)) for px, py in IN_]
        for k in range(len(OUT_)): wbm.faces.new((o_[k], o_[(k + 1) % len(OUT_)], i_[(k + 1) % len(IN_)], i_[k]))
        tgt = whole if rnd_w.random() < .22 else wglass
        g_ = [tgt.verts.new(on_hull(xw_, ac, px, sgn * py, .009)) for px, py in IN_]; tgt.faces.new(g_ if sgn > 0 else g_[::-1])
for bm_, nm_, mt_ in ((wbm, "winframe", gasket), (wglass, "winglass", glassM), (whole, "winhole", holeM)):
    me = bpy.data.meshes.new(nm_); bm_.to_mesh(me); bm_.free(); o = link_obj(bpy.data.objects.new(nm_, me)); o.data.materials.append(mt_); frames.append(o)
wreck = bpy.data.objects.new("wreck", None); link_obj(wreck)
for o in [hull, ins, lin, nose] + frames:
    if o.parent is None: o.parent = wreck
wreck.location = WRECK_POS; wreck.rotation_euler = WRECK_ROT

# --- Tragfläche: NACA-2412-Profil, Pfeilung, Klappenfugen, gebrochene Wurzel ---
def naca(xc, t=.12, m=.02, p=.4):
    yt = 5 * t * (.2969 * math.sqrt(xc) - .126 * xc - .3516 * xc ** 2 + .2843 * xc ** 3 - .1015 * xc ** 4)
    yc = m / p ** 2 * (2 * p * xc - xc * xc) if xc < p else m / (1 - p) ** 2 * ((1 - 2 * p) + 2 * p * xc - xc * xc)
    return yc + yt, yc - yt
NP, NS, SPAN = 48, 40, 5.8
WW, WH = 2048, 1024
uw = (np.arange(WW, dtype=np.float32) + .5) / WW; vw = (np.arange(WH, dtype=np.float32) + .5) / WH
U_ = uw[None, :]; V_ = vw[:, None] * SPAN
wg = np.zeros((WH, WW), np.float32); wr = np.zeros((WH, WW), np.float32)
for uc in (.13, .25, .46, .7, .8, .92):         # Holme/Klappen (Sehnenlage, oben und unten gespiegelt: u 0….5 oben, .5…1 unten)
    for uu_ in (uc / 2, 1 - uc / 2):
        d_ = np.abs(U_ - uu_) * 3.2
        wg = np.maximum(wg, np.clip(1 - d_ / .004, 0, 1) * (1 if uc not in (.7, .8) else ((V_ > .6) & (V_ < 7.6)).astype(np.float32)))
        wr = np.maximum(wr, np.exp(-((d_ - .012) ** 2 + ((V_ % .03) - .015) ** 2) / (2 * .0024 ** 2)))
for vs in np.arange(.9, SPAN, 1.05):
    d_ = np.abs(V_ - vs); wg = np.maximum(wg, np.clip(1 - d_ / .004, 0, 1))
    wr = np.maximum(wr, np.exp(-((d_ - .012) ** 2 + (((U_ * 3.2) % .03) - .015) ** 2) / (2 * .0024 ** 2)))
wmask = np.zeros((WH, WW, 4), np.float32); wmask[..., 1] = wg; wmask[..., 2] = wr; wmask[..., 3] = 1
TW_, TH_ = TW, TH; TW, TH = WW, WH; wing_mask = to_image("wing_mask", wmask); TW, TH = TW_, TH_; del wmask
wingM = paint_mat("wing", None, wing_mask, (.6, .61, .62), uvs=(3, 2.5), chip=1.2)
bm = bmesh.new(); uvl_ = bm.loops.layers.uv.new("UVMap"); rowsW = []
for si in range(NS + 1):
    s = si / NS; y = s * SPAN; ch = 3.6 - 1.4 * s; le = y * math.tan(math.radians(27)); zd = y * math.tan(math.radians(5))
    ring_ = []
    for k in range(NP):
        tt = k / NP
        xc = (1 - math.cos(math.pi * (1 - 2 * tt))) / 2 if tt < .5 else (1 - math.cos(math.pi * (2 * tt - 1))) / 2
        yu, yl = naca(max(1e-4, xc)); zz = (yu if tt < .5 else yl) * ch
        jag = 0.0
        if si == 0: jag = .25 * abs(noise.noise(Vector((k * .37, 0, 4)))) + .12 * abs(noise.noise(Vector((k * 1.3, 0, 2))))
        ring_.append(bm.verts.new(Vector((le + xc * ch, y + jag, zd + zz))))
    rowsW.append(ring_)
for si in range(NS):
    for k in range(NP):
        k2 = (k + 1) % NP
        f = bm.faces.new((rowsW[si][k], rowsW[si][k2], rowsW[si + 1][k2], rowsW[si + 1][k]))
        for lp, (u, v) in zip(f.loops, ((k / NP, si / NS), ((k + 1) / NP, si / NS), ((k + 1) / NP, (si + 1) / NS), (k / NP, (si + 1) / NS))): lp[uvl_].uv = (u, v)
bm.faces.new(rowsW[-1])
me = bpy.data.meshes.new("wing"); bm.to_mesh(me); bm.free()
for pg in me.polygons: pg.use_smooth = True
wing = link_obj(bpy.data.objects.new("wing", me)); wing.data.materials.append(wingM)
ws = wing.modifiers.new("s", "SOLIDIFY"); ws.thickness = .02
# Holmstümpfe an der Bruchstelle
wing.location = (WING_ROOT.x, WING_ROOT.y, ground(WING_ROOT.x, WING_ROOT.y) - .2)
wing.rotation_euler = (math.radians(3), math.radians(-5), math.atan2(WING_DIR.y, WING_DIR.x) - math.pi / 2)

# --- Triebwerk ---
def lathe(name, prof, matl, segs=96, uvs=True):
    bm = bmesh.new(); uvl_ = bm.loops.layers.uv.new("UVMap"); rr_ = []
    for (x_, r_) in prof: rr_.append([bm.verts.new(Vector((x_, math.cos(k / segs * math.tau) * r_, math.sin(k / segs * math.tau) * r_))) for k in range(segs)])
    for i in range(len(prof) - 1):
        for k in range(segs):
            f = bm.faces.new((rr_[i][k], rr_[i][(k + 1) % segs], rr_[i + 1][(k + 1) % segs], rr_[i + 1][k]))
            for lp, (u, v) in zip(f.loops, ((i / len(prof), k / segs), (i / len(prof), (k + 1) / segs), ((i + 1) / len(prof), (k + 1) / segs), ((i + 1) / len(prof), k / segs))): lp[uvl_].uv = (u, v)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for pg in me.polygons: pg.use_smooth = True
    o = link_obj(bpy.data.objects.new(name, me)); o.data.materials.append(matl); return o
nacM = paint_mat("nacelle", None, None, (.8, .8, .79), uvs=(2, 4), chip=1.0)
ductM = simple("duct", (.42, .43, .44), .4, .85, 30); bladeM = simple("blade", (.5, .5, .52), .3, 1.0)
sootM = simple("soot", (.05, .045, .04), .7, .5, 25)
eng_parts = []
outer = [(0.0, .96), (.04, 1.0), (.15, 1.05), (.6, 1.1), (1.6, 1.06), (2.6, .92), (3.0, .82)]
inner_ = [(3.0, .78), (2.6, .82), (1.6, .88), (.6, .9), (.15, .9), (.04, .92), (0.0, .96)]
eng_parts.append(lathe("nac", outer + inner_, nacM))
spin = [(.25, .001), (.38, .12), (.55, .24), (.7, .3)]; eng_parts.append(lathe("spinner", spin, sootM if False else bladeM, 48))
eng_parts.append(lathe("hub", [(.7, .3), (.72, .3), (.74, .0)], ductM, 48))
eng_parts.append(lathe("core", [(2.7, .55), (3.3, .5), (3.7, .32), (3.95, .18), (3.96, .001)], sootM, 64))
bmB = bmesh.new()
for k in range(30):
    a0 = k / 30 * math.tau; quads = []
    for j in range(9):
        r_ = .3 + .58 * j / 8; tw = math.radians(55 - 35 * j / 8); chd = .3 - .08 * j / 8
        c_, s_ = math.cos(a0), math.sin(a0); radial = Vector((0, c_, s_)); tang = Vector((0, -s_, c_))
        d_ = Vector((math.cos(tw), 0, 0)) * chd + tang * (math.sin(tw) * chd)
        p_ = Vector((.68, 0, 0)) + radial * r_
        quads.append((bmB.verts.new(p_ - d_ * .5), bmB.verts.new(p_ + d_ * .5)))
    for j in range(8): bmB.faces.new((quads[j][0], quads[j][1], quads[j + 1][1], quads[j + 1][0]))
me = bpy.data.meshes.new("fan"); bmB.to_mesh(me); bmB.free(); fan = link_obj(bpy.data.objects.new("fan", me)); fan.data.materials.append(bladeM)
fan.modifiers.new("s", "SOLIDIFY").thickness = .008; eng_parts.append(fan)
bpy.ops.mesh.primitive_cube_add(size=1, location=(1.4, 0, 1.25)); py_ = bpy.context.object; py_.scale = (2.2, .22, .5); py_.data.materials.append(nacM); eng_parts.append(py_)
dp = py_.modifiers.new("d", "DISPLACE"); txp = bpy.data.textures.new("pyl", "CLOUDS"); txp.noise_scale = .25; dp.texture = txp; dp.strength = .08
sp_ = py_.modifiers.new("sub", "SUBSURF"); sp_.levels = 2; sp_.render_levels = 2; py_.modifiers.move(1, 0)
eng = bpy.data.objects.new("engine", None); link_obj(eng)
for o in eng_parts: o.parent = eng
eng.location = (ENG_POS.x, ENG_POS.y, ground(ENG_POS.x, ENG_POS.y) + .62); eng.rotation_euler = (math.radians(6), math.radians(5), math.radians(70))

# Blechstücke vom Rumpf, verbogen, halb im Sand
scrapM = paint_mat("scrap", None, None, (.62, .62, .6), uvs=(1, 1), chip=5.0)
for i in range(6):
    bpy.ops.mesh.primitive_plane_add(size=1); d = bpy.context.object
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.subdivide(number_cuts=10); bpy.ops.object.mode_set(mode="OBJECT")
    bm = bmesh.new(); bm.from_mesh(d.data)
    for v in bm.verts:
        a_ = math.atan2(v.co.y, v.co.x); rr0 = .5 * (.75 + .35 * noise.noise(Vector((math.cos(a_) * 3, math.sin(a_) * 3, i))))
        if v.co.length > rr0: v.co *= rr0 / max(1e-4, v.co.length)
    bm.to_mesh(d.data); bm.free()
    d.scale = (.4 + random.random() * .9, .3 + random.random() * .6, 1); sd = d.modifiers.new("s", "SOLIDIFY"); sd.thickness = .03
    sb = d.modifiers.new("d", "SIMPLE_DEFORM"); sb.deform_method = "BEND"; sb.angle = random.uniform(-1.4, 1.4)
    dsp_ = d.modifiers.new("dsp", "DISPLACE"); tx = bpy.data.textures.new("sc%d" % i, "CLOUDS"); tx.noise_scale = .25; dsp_.texture = tx; dsp_.strength = .07
    d.modifiers.move(2, 0)
    d.data.materials.append(scrapM)
    x_ = random.uniform(2, 12); y_ = random.uniform(14, 19); d.location = (x_, y_, ground(x_, y_) + .02)
    d.rotation_euler = (random.uniform(-.5, .5), random.uniform(-.5, .5), random.uniform(0, 6.3))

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

SWAY = []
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
    nuts = []
    if coco:
        for c in range(rnd.randint(4, 8)):
            a = rnd.uniform(0, math.tau); off = Vector((math.cos(a), math.sin(a), 0)) * rnd.uniform(.18, .32) * max(.6, fs)
            bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=.13, location=crown_at + off + Vector((0, 0, rnd.uniform(-.45, -.15))))
            o = bpy.context.object; o.scale = (1, 1, 1.18); o.rotation_euler = (rnd.uniform(-.5, .5), rnd.uniform(-.5, .5), 0); o.data.materials.append(nutM)
            for pg in o.data.polygons: pg.use_smooth = True
            nuts.append(o)
    # Drehpunkt für den Wind (Animation): Krone, Faserkragen und Nüsse schwingen um den Kronenansatz
    piv = link_obj(bpy.data.objects.new("sway", None)); piv.location = crown_at
    for o in [crown, col_] + nuts:
        o.parent = piv; o.matrix_parent_inverse = Matrix.Translation(-crown_at)
    SWAY.append((piv, rnd.uniform(0, math.tau), (1.6 if fs > .8 else 2.4) * rnd.uniform(.8, 1.2)))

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
place([o for o in suit if o.name.startswith("vintage_suitcase_01")], at(2.4, 6.2, .05), (math.radians(4), 0, math.radians(-30)))
place([o for o in suit if o.name.startswith("vintage_suitcase_02")], at(3.4, 9.5, .05), (math.radians(78), 0, math.radians(20)))
gl(M + "/crate_gltf/model.gltf", at(-3.2, 10.5, .06), (0, math.radians(-6), math.radians(15)), 1.0)
# Treibgut und Absturzspuren: Steine, Muscheln, Äste an der Flutlinie, Treibholz, Schwimmwesten und Kanister beim Wrack
rnd_d = random.Random(31)
rocks = [o for o in lib("stone_01") if o.name.endswith("LOD0")]   # „Sand Rocks Small“ bringt eine eigene Bodenscheibe mit – nicht verwenden
shell = lib("lambis_shell"); branches = lib("dry_branches_medium_01"); trunkD = lib("dead_tree_trunk")
for i in range(26):
    x = rnd_d.uniform(-6, 26); y = shore(x) - rnd_d.uniform(1.2, 3.6)
    if abs(x - WRECK_POS.x) < 8 and y > 16: continue
    src = rnd_d.choice(rocks if rnd_d.random() < .6 else (shell if rnd_d.random() < .45 else branches))
    o = src.copy(); link_obj(o); o.location = at(x, y, .03); o.rotation_euler = (rnd_d.uniform(-.3, .3), rnd_d.uniform(-.3, .3), rnd_d.uniform(0, 6.3))
    s = rnd_d.uniform(.35, .7) if src in rocks else rnd_d.uniform(.8, 1.2); o.scale = (s, s, s)
for i in range(7):                                    # vereinzelt auch im Vordergrund
    x = rnd_d.uniform(-3, 12); y = rnd_d.uniform(5, 12)
    src = rnd_d.choice(shell + rocks[:1]); o = src.copy(); link_obj(o); o.location = at(x, y, .02); o.rotation_euler = (0, 0, rnd_d.uniform(0, 6.3)); o.scale = (.6, .6, .6)
o = trunkD[0].copy(); link_obj(o); o.location = at(-2.2, 8.2, .12); o.rotation_euler = (math.radians(88), 0, math.radians(-60)); o.scale = (.55, .55, .55)
gl(M + "/life_jacket_gltf/model.gltf", at(5.4, 12.2, -.02), (math.radians(90), 0, math.radians(40)), 1.0)
gl(M + "/life_jacket_gltf/model.gltf", at(-1.4, 14.6, -.02), (math.radians(-88), 0, math.radians(-75)), 1.0)
gl(M + "/plastic_jerrycan_gltf/model.gltf", at(7.6, 15.4, .05), (math.radians(80), 0, math.radians(15)), 1.0)
gl(M + "/metal_jerrycan_gltf/model.gltf", at(1.2, 11.6, .06), (0, math.radians(12), math.radians(-25)), 1.0)

# ---------- Kamera ----------
cam = bpy.data.cameras.new("cam"); cam.lens = 28; cam.dof.use_dof = True; cam.dof.aperture_fstop = 11
co = link_obj(bpy.data.objects.new("cam", cam)); sc.camera = co
co.location = (.8, 1.0, 3.3)
target = Vector((2.4, 26, .9)); co.rotation_euler = (target - co.location).to_track_quat("-Z", "Y").to_euler()
cam.dof.focus_distance = (WRECK_POS - co.location).length
if os.environ.get("INSEL_BORDER"):         # Prüfausschnitt: x0,x1,y0,y1 (0…1)
    bx = [float(v) for v in os.environ["INSEL_BORDER"].split(",")]; sc.render.use_border = True; sc.render.use_crop_to_border = True
    sc.render.border_min_x, sc.render.border_max_x, sc.render.border_min_y, sc.render.border_max_y = bx
if os.environ.get("INSEL_CAM") == "palm":   # Prüfansicht: Kronen von nah
    co.location = (4, -2, 4.5); t2 = Vector((-9, 14, 8.5)); co.rotation_euler = (t2 - co.location).to_track_quat("-Z", "Y").to_euler(); cam.dof.use_dof = False

# ---------- Rendern ----------
sc.render.engine = "CYCLES"; sc.cycles.feature_set = "EXPERIMENTAL"; sc.cycles.dicing_rate = 2.5; sc.cycles.use_auto_tile = True; sc.cycles.tile_size = 1024; sc.cycles.device = "CPU"; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True; sc.cycles.denoiser = "OPENIMAGEDENOISE"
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
if os.environ.get("INSEL_BLEND"): bpy.ops.wm.save_as_mainfile(filepath=OUT.replace(".png", ".blend"))
ANIM = int(os.environ.get("INSEL_ANIM", "0"))   # > 0: so viele Einzelbilder (24/s) nach OUT-Ordner, Wellen + Wind in den Kronen
if ANIM:
    sc.render.fps = 24; sc.frame_start = int(os.environ.get("INSEL_ANIM_FROM", "1")); sc.frame_end = int(os.environ.get("INSEL_ANIM_TO", ANIM)); sc.render.use_persistent_data = True   # FROM/TO: Teilstück (z. B. je Rechner in GitHub Actions)
    for f in range(1, ANIM + 1):
        t = (f - 1) / 24
        om.time = 12 + t * .9; om.keyframe_insert("time", frame=f)
        for piv, ph, amp in SWAY:
            g = math.sin(t * 2.1 + ph) * .65 + math.sin(t * 3.7 + ph * 1.7) * .35       # Böen aus zwei Frequenzen
            piv.rotation_euler = (math.radians(amp * g * WIND.y), math.radians(-amp * g * WIND.x), math.radians(amp * .4 * g))
            piv.keyframe_insert("rotation_euler", frame=f)
    sc.render.filepath = OUT.replace(".png", "_")
    bpy.ops.render.render(animation=True)
else:
    bpy.ops.render.render(write_still=True)
print("FERTIG", OUT)
