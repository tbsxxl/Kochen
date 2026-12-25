// Nordwall – 3D-Kopf (Dez. 2026, sechste Fassung, Besitzer: „Serien-Skins sehen billig aus – mit Blender hochwertiger“).
// Die Szene IST das Pergament der Startseite (D2 „Karte des Reichs“): eine gezeichnete Landkarte in den vier Tinten des Skins
// (Tinte, Waldgrün, Meerblau, Rot), im Norden die Eismauer, darüber schwebt eine Armillarsphäre aus Messing mit glühendem Kern.
// Burgen aus Messing und Bronze wachsen auf drehenden Zahnrädern aus der Karte – nacheinander, wie ein Uhrwerk, das ein Reich
// aufbaut. Vorher lag eine dunkle Szene unter einem 90-%-Pergament-Schleier und wirkte wie ein Fleck. Modelle aus Blender
// (tools/blender/nordwall.py → models/nordwall.glb, quantisiert), bis zum Laden einfache Formen. Als ES-Modul von cx-hero.js geladen.
import * as THREE from "../vendor/three/three.module.min.js";
import { RoomEnvironment } from "../vendor/three/RoomEnvironment.js";
import { GLTFLoader } from "../vendor/three/GLTFLoader.js";

const TAU = Math.PI * 2;
const PARCH = 0xE2D3B2;
const rng = (seed)=>{ let s = seed; return ()=>{ s = (s * 9301 + 49297) % 233280; return s / 233280; }; };

// Landkarte in den Tinten der Startseite: Küsten mit Schraffur, Gebirge, Wälder, Flüsse, Straßen, Mauer im Norden, Kompassrose
function mapTexture(){
  const W = 2048, H = 1536, c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d"), r = rng(7);
  const INK = "#2B241B", GREEN = "#3B5536", BLUE = "#2E5468", RED = "#8E2219";
  let gr = g.createRadialGradient(W / 2, H / 2, H * .25, W / 2, H / 2, W * .72); gr.addColorStop(0, "#E8DBBD"); gr.addColorStop(1, "#D3C095");
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  for(let i = 0; i < 16000; i++){ g.fillStyle = `rgba(${r() < .5 ? "110,80,40" : "255,248,230"},${r() * .05})`; g.fillRect(r() * W, r() * H, 2 + r() * 7, 1 + r() * 3); }
  // Meer: feine Wellenlinien in Meerblau
  g.strokeStyle = "rgba(46,84,104,.16)"; g.lineWidth = 1.4;
  for(let y = 30; y < H; y += 26){ g.beginPath(); for(let x = 0; x <= W; x += 16){ const yy = y + Math.sin(x * .02 + y) * 3; x ? g.lineTo(x, yy) : g.moveTo(x, yy); } g.stroke(); }
  const land = (cx, cy, rx, ry, seed)=>{
    const q = rng(seed), pts = [];
    for(let i = 0; i < 180; i++){ const a = i / 180 * TAU, k = 1 + (q() - .5) * .16 + Math.sin(a * 5 + seed) * .12 + Math.sin(a * 13 + seed) * .05; pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]); }
    const path = ()=>{ g.beginPath(); pts.forEach(([x, y], i)=> i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); };
    // Küstenschraffur nach außen (wie auf alten Karten)
    for(let j = 1; j < 6; j++){ g.strokeStyle = `rgba(46,84,104,${.26 - j * .04})`; g.lineWidth = 1.3; g.beginPath(); pts.forEach(([x, y], i)=>{ const f = 1 + j * .018, X = cx + (x - cx) * f, Y = cy + (y - cy) * f; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.closePath(); g.stroke(); }
    path(); g.fillStyle = "#E6D6B2"; g.fill(); g.strokeStyle = INK; g.lineWidth = 3.2; g.stroke();
    return pts;
  };
  land(W * .36, H * .58, W * .3, H * .36, 3); land(W * .82, H * .44, W * .13, H * .3, 11);
  // Gebirge (Tinte), Wälder (Waldgrün)
  for(let i = 0; i < 150; i++){ const x = W * (.16 + r() * .22), y = H * (.38 + r() * .42), s = 7 + r() * 9;
    g.fillStyle = "rgba(43,36,27,.22)"; g.beginPath(); g.moveTo(x, y - s * 1.4); g.lineTo(x + s, y); g.lineTo(x + s * .15, y); g.closePath(); g.fill();
    g.strokeStyle = INK; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x - s, y); g.lineTo(x, y - s * 1.4); g.lineTo(x + s, y); g.stroke(); }
  g.fillStyle = GREEN; for(let i = 0; i < 360; i++){ const x = W * (.42 + r() * .22), y = H * (.4 + r() * .36); g.beginPath(); g.moveTo(x, y - 9); g.lineTo(x + 5, y + 3); g.lineTo(x - 5, y + 3); g.closePath(); g.fill(); g.fillRect(x - 1, y + 3, 2, 4); }
  // Flüsse (Meerblau), Straßen (Rot, gestrichelt) zwischen Burgorten
  g.strokeStyle = "rgba(46,84,104,.75)"; g.lineWidth = 2.6; for(let k = 0; k < 5; k++){ let x = W * (.2 + r() * .3), y = H * (.36 + r() * .1); g.beginPath(); g.moveTo(x, y); for(let i = 0; i < 22; i++){ x += (r() - .45) * 38; y += 16 + r() * 10; g.lineTo(x, y); } g.stroke(); }
  g.strokeStyle = RED; g.lineWidth = 2.2; g.setLineDash([10, 9]);
  [[.2, .5, .38, .72], [.38, .72, .58, .55], [.58, .55, .3, .4], [.3, .4, .2, .5]].forEach(([a, b, c2, d])=>{ g.beginPath(); g.moveTo(W * a, H * b); g.quadraticCurveTo(W * ((a + c2) / 2 + .03), H * ((b + d) / 2 - .04), W * c2, H * d); g.stroke(); });
  g.setLineDash([]);
  // Mauer quer über den Norden (weiß mit Tintenkontur), Beschriftungsbalken als leise Linien
  g.lineCap = "round"; g.strokeStyle = INK; g.lineWidth = 14; g.beginPath(); g.moveTo(W * .1, H * .21); g.lineTo(W * .64, H * .19); g.stroke();
  g.strokeStyle = "#F7F3EA"; g.lineWidth = 9; g.stroke(); g.lineCap = "butt";
  // Gitter
  g.strokeStyle = "rgba(43,36,27,.1)"; g.lineWidth = 1.2; for(let x = 0; x < W; x += 128){ g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for(let y = 0; y < H; y += 128){ g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  // Kompassrose (Tinte + Rot), unten rechts
  const cx = W * .86, cy = H * .84, R = 120; g.strokeStyle = INK; g.lineWidth = 2;
  g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.stroke(); g.beginPath(); g.arc(cx, cy, R * .82, 0, TAU); g.stroke();
  for(let i = 0; i < 16; i++){ const a = i / 16 * TAU - Math.PI / 2, L = i % 4 === 0 ? R * 1.08 : i % 2 ? R * .45 : R * .7;
    g.fillStyle = i === 0 ? RED : INK; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a + .14) * L * .22, cy + Math.sin(a + .14) * L * .22); g.lineTo(cx + Math.cos(a) * L, cy + Math.sin(a) * L); g.lineTo(cx + Math.cos(a - .14) * L * .22, cy + Math.sin(a - .14) * L * .22); g.closePath(); i % 2 ? g.stroke() : g.fill(); }
  // gealterter, aber heller Rand – die Karte läuft ins Pergament der Seite aus
  gr = g.createRadialGradient(W / 2, H / 2, H * .5, W / 2, H / 2, W * .66); gr.addColorStop(0, "rgba(226,211,178,0)"); gr.addColorStop(1, "rgba(226,211,178,.9)"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function create(canvas, opts){
  let disposed = false;
  const compact = !!(opts && opts.compact);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(PARCH); scene.fog = new THREE.Fog(PARCH, 12, 26);
  const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .9;
  const camera = new THREE.PerspectiveCamera(38, 1, .1, 60);
  scene.add(new THREE.HemisphereLight(0xfff4dc, 0x8a7350, 1.1));
  const key = new THREE.DirectionalLight(0xffe2b0, 2.4); key.position.set(-6, 10, 5); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 30 }); key.shadow.bias = -.0004; key.shadow.radius = 4;
  scene.add(key, key.target);

  const map = new THREE.Mesh(new THREE.PlaneGeometry(24, 18), new THREE.MeshStandardMaterial({ map: mapTexture(), roughness: .92, metalness: 0 }));
  map.rotation.x = -Math.PI / 2; map.receiveShadow = true; scene.add(map);
  const M = {
    brass: new THREE.MeshStandardMaterial({ color: 0xC79A4E, metalness: 1, roughness: .28, envMapIntensity: 1.2 }),
    bronze: new THREE.MeshStandardMaterial({ color: 0x8C5F31, metalness: 1, roughness: .38, envMapIntensity: 1.1 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x34363A, metalness: .85, roughness: .45 }),
    banner: new THREE.MeshStandardMaterial({ color: 0x8E2219, roughness: .8, side: THREE.DoubleSide }),
    ice: new THREE.MeshStandardMaterial({ color: 0xF2F6F8, roughness: .3, metalness: 0, envMapIntensity: .8 }),
    core: new THREE.MeshStandardMaterial({ color: 0xffb54a, emissive: 0xff8a20, emissiveIntensity: 2.4, roughness: .4 }),
  };

  // Armillarsphäre im Norden über der Karte (einfache Ringe, bis das Modell geladen ist)
  const armil = new THREE.Group(); armil.position.set(0, 3.1, -2.2); scene.add(armil);
  const rings = [];
  [[1.15, .045], [1.02, .04], [.9, .035], [.78, .03]].forEach(([R, tube], i)=>{ const h = new THREE.Group(); const m = new THREE.Mesh(new THREE.TorusGeometry(R, tube, 8, 72), i % 2 ? M.bronze : M.brass); m.castShadow = true; h.add(m); armil.add(h); rings.push(h); });
  rings[1].children[0].rotation.y = Math.PI / 2; rings[2].children[0].rotation.x = Math.PI / 2;
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(.26, 2), M.core); armil.add(core);
  const coreLight = new THREE.PointLight(0xffa040, 6, 7, 1.6); armil.add(coreLight);

  // Burgorte rund um die Mitte (die Mitte bleibt für das Gericht des Tages frei), je ein Zahnrad darunter
  // Orte je Format: im Hochformat sieht die Kamera nur einen schmalen Streifen – Burgen oben neben der Sphäre und unten
  // zwischen Hauptstadt und Kategorien, nie hinter den seitlichen Beschriftungen
  const KINDS = ["keep", "round", "gate", "keep", "round", "gate", "round", "keep"];
  const SITES = {
    land: [[-5.2, 1.6, 1.15], [5.0, 1.2, 1.1], [-3.4, 4.4, 1.0], [3.6, 4.6, .9], [-6.3, -2.2, .85], [6.4, -2.6, .85], [-1.9, -3.6, .7], [2.2, -3.8, .7]],
    port: [[-2.1, 2.4, .5], [2.2, 2.6, .5], [-2.6, 3.8, .42], [2.7, 4.0, .42], [-2.6, -4.8, .78], [2.7, -5.0, .78], [-2.4, -2.7, .55], [2.5, -2.9, .55]],
    head: [[-3.6, -2.8, 1.0], [3.4, -3.2, 1.0], [-6.0, -1.0, .9], [6.0, -1.4, .9], [-1.9, -4.8, .7], [2.0, -5.2, .7], [-8, 1, .8], [8, 1, .8]],
  };
  let siteMode = "";
  // Siebte Fassung (Besitzer: „so realistisch wie möglich“): Spiegelungen auf Messing und Stein aus einem echten Foto (Kreuzgang, das Panorama
  // der Zauberschule, Poly Haven CC0) statt aus einem gerechneten Raum
  const base = new URL("./", import.meta.url).href;
  new THREE.TextureLoader().load(base + "pano/zauberschule-rund.jpg", (t)=>{ if(disposed) return; t.colorSpace = THREE.SRGBColorSpace; const old = scene.environment; scene.environment = pmrem.fromEquirectangular(t).texture; old?.dispose(); t.dispose(); opts?.redraw?.(); });
  const place = (mode)=>{ if(mode === siteMode) return; siteMode = mode; SITES[mode].forEach(([x, z, sc], i)=>{ const o = towers[i]; o.t.position.set(x, 0, z); o.t.scale.setScalar(sc); }); armil.position.set(0, mode === "port" ? 1.35 : mode === "land" ? 1.05 : 3.1, mode === "port" ? -3.0 : mode === "land" ? -1.5 : -2.2); armil.scale.setScalar(mode === "port" ? .56 : mode === "land" ? .42 : 1); scene.fog.near = mode === "land" ? 12 : 19; scene.fog.far = mode === "land" ? 26 : 36; };
  const towers = KINDS.map((kind, i)=>{
    const t = new THREE.Group(); t.rotation.y = (i * 1.7) % TAU; scene.add(t);
    const body = new THREE.Group(); t.add(body);
    const gearRing = new THREE.Group(); t.add(gearRing);
    const stub = new THREE.Mesh(new THREE.CylinderGeometry(.3, .34, 1.2, 12), M.bronze); stub.position.y = .6; stub.castShadow = true; body.add(stub);
    return { t, body, gearRing, kind, phase: i * .125 };
  });
  place("land");

  // Eismauer an der Nordkante der Karte
  const wallG = new THREE.Group(); wallG.position.set(0, 0, -6.6); scene.add(wallG);

  new GLTFLoader().load(new URL("./models/nordwall.glb", import.meta.url).href, (g)=>{ setTimeout(()=> opts?.redraw?.(), 0);
    if(disposed) return;
    const byName = (n)=> g.scene.getObjectByName(n);
    // Klon in eine eigene Gruppe: die Quantisierung steckt Größe/Versatz in die Transformation des Teils – nur die Gruppe wird bewegt
    const skin = (o)=>{ o.traverse((c)=>{ if(c.isMesh){ c.castShadow = true; c.receiveShadow = true; const n = c.material && c.material.name; if(M[n]) c.material = M[n]; } }); const w = new THREE.Group(); w.add(o); return w; };
    towers.forEach((o, i)=>{
      const src = byName(o.kind); if(!src) return;
      o.body.clear(); o.body.add(skin(src.clone(true)));
      const ga = byName(i % 2 ? "gearB" : "gearA"); if(ga){ const gm = skin(ga.clone(true)); gm.position.y = .02; o.gearRing.add(gm); const g2 = skin(byName(i % 2 ? "gearA" : "gearB").clone(true)); g2.position.set(.62, .015, .2); g2.scale.setScalar(.8); g2.userData.rev = true; o.gearRing.add(g2); }
    });
    rings.forEach((h, i)=>{ const src = byName("armRing" + i); if(src){ h.clear(); h.add(skin(src.clone(true))); } });
    rings[1].rotation.y = Math.PI / 2; rings[2].rotation.x = Math.PI / 2;
    const band = byName("armBand"); if(band){ const b = skin(band.clone(true)); b.rotation.x = -.42; armil.add(b); }
    const st = byName("armStand"); if(st){ const s = skin(st.clone(true)); armil.add(s); }
    const cs = byName("armCore"); if(cs){ armil.remove(core); armil.add(skin(cs.clone(true))); }
    const w = byName("wall"); if(w) for(let i = -8; i <= 8; i++){ const s = skin(w.clone(true)); s.position.x = i * 1.0; s.position.y = (Math.sin(i * 1.3) * .5 + .5) * .05; s.scale.set(1.01, 1, 1 + (i % 3) * .04); wallG.add(s); }
  });

  let W = 1, H = 1, mx = 0, my = 0;
  return {
    resize(w, h, dpr){ W = w; H = h; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 54 : 36; camera.updateProjectionMatrix(); place(compact ? "head" : w < h ? "port" : "land"); },
    render(t, dt, still, s){
      const k = Math.min(3, dt / 16);
      if(s.near){ mx += (s.px - mx) * .04; my += (s.py - my) * .04; }
      const port = W < H, sc = s.scroll;
      // Blick von Süden schräg auf die Karte; Scrollen senkt die Kamera Richtung Mauer
      const sway = still ? 0 : Math.sin(t * .00006) * .5;
      camera.position.set(sway + mx * .5, (compact ? 7.5 : port ? 12.5 : 9) - sc * 3 + my * .3, (compact ? 7.5 : port ? 9.5 : 9.5) - sc * 2);
      camera.lookAt(0, compact ? 1.5 : .6, compact ? -2.5 : -.6);
      armil.rotation.y = still ? .6 : t * .00022;
      if(!still){ rings[0].rotation.z = t * .0003; rings[2].rotation.y = -t * .00035; rings[3].rotation.x = t * .0005; }
      coreLight.intensity = 6 + (still ? 0 : Math.sin(t * .003) * 1);
      towers.forEach((o)=>{
        // nacheinander aus der Karte wachsen, lange stehen, kurz versinken – Zahnräder drehen sich, solange sich etwas bewegt
        const cyc = still ? .5 : ((t * .00005 + o.phase) % 1);
        const up = cyc < .12 ? cyc / .12 : cyc < .9 ? 1 : 1 - (cyc - .9) / .1, e = up * up * (3 - 2 * up);
        o.body.position.y = (e - 1) * 1.9; o.body.visible = e > .01;
        const moving = cyc < .12 || cyc > .9;
        if(!still) o.gearRing.children.forEach((c)=>{ c.rotation.y += (c.userData.rev ? -1 : 1) * .012 * k * (moving ? 4 : .4); });
      });
      renderer.render(scene, camera);
    },
    dispose(){ disposed = true; renderer.dispose(); pmrem.dispose(); scene.traverse((o)=>{ o.geometry?.dispose?.(); }); },
  };
}
