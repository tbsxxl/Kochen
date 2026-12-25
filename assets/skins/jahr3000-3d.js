// Jahr 3000 – 3D-Kopf (Dez. 2026, sechste Fassung, Besitzer: „Serien-Skins sehen billig aus – mit Blender hochwertiger“).
// Vorher: Comic-Stadt in der Dämmerung unter einem 95-%-Creme-Schleier – unsichtbar. Jetzt passt die Szene zur Fünfziger-Zukunft der
// Startseite (Richtung D): Googie-Stadt bei Tageslicht in Creme, Petrol, Orange und Lila – Nadelturm mit Untertasse, Kuppelhalle mit
// Orbitring, Scheibenturm, ein Diner mit Bumerang-Dach, eine Rakete auf der Rampe; durch eine gläserne Röhrenbahn sausen Kapseln,
// Blasenautos mit Flossen ziehen Kreise, am Himmel steht ein blasser Ringplanet. Modelle aus Blender (tools/blender/jahr3000.py →
// models/jahr3000.glb, quantisiert). Eigene Bühne oben (Kamera per View-Offset), darunter steht der Block (jahr3000.js).
import * as THREE from "../vendor/three/three.module.min.js";
import { RoomEnvironment } from "../vendor/three/RoomEnvironment.js";
import { GLTFLoader } from "../vendor/three/GLTFLoader.js";

const TAU = Math.PI * 2;
const rng = (seed)=>{ let s = seed; return ()=>{ s = (s * 9301 + 49297) % 233280; return s / 233280; }; };

function skyTexture(){
  const c = document.createElement("canvas"); c.width = 8; c.height = 512; const g = c.getContext("2d");
  const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, "#F4E1BE"); gr.addColorStop(.55, "#FBEBD1"); gr.addColorStop(.8, "#F9D9B8"); gr.addColorStop(1, "#F3C9A6");
  g.fillStyle = gr; g.fillRect(0, 0, 8, 512); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// Boden: Creme mit Petrol-Straßenringen und orangen Punkten wie auf einem Stadtplan der Zukunft
function groundTexture(){
  const S = 1024, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d");
  g.fillStyle = "#F1DFBE"; g.fillRect(0, 0, S, S);
  g.strokeStyle = "rgba(31,112,104,.55)"; g.lineWidth = 14;
  [[.5, .5, .34], [.5, .5, .2], [.2, .78, .12], [.82, .25, .1]].forEach(([x, y, r])=>{ g.beginPath(); g.arc(x * S, y * S, r * S, 0, TAU); g.stroke(); });
  g.lineWidth = 10; g.beginPath(); g.moveTo(0, S * .62); g.bezierCurveTo(S * .3, S * .5, S * .6, S * .9, S, S * .7); g.stroke();
  g.fillStyle = "rgba(192,74,40,.6)"; for(let i = 0; i < 40; i++){ const a = i / 40 * TAU; g.beginPath(); g.arc(S / 2 + Math.cos(a) * S * .34, S / 2 + Math.sin(a) * S * .34, 5, 0, TAU); g.fill(); }
  g.fillStyle = "rgba(107,92,165,.25)"; for(let i = 0; i < 18; i++){ g.fillRect((i * 151) % S, (i * 263) % S, 60, 60); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function create(canvas, opts){
  const compact = !!(opts && opts.compact);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(); scene.background = skyTexture(); scene.fog = new THREE.Fog(0xF8E4C6, 18, 44);
  const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(), .03).texture; scene.environmentIntensity = .7;
  const camera = new THREE.PerspectiveCamera(40, 1, .1, 120);
  scene.add(new THREE.HemisphereLight(0xFFF1DA, 0xB08A62, .85));
  const sun = new THREE.DirectionalLight(0xFFE4BC, 2.2); sun.position.set(-8, 12, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 }); sun.shadow.bias = -.0005; sun.shadow.radius = 3; scene.add(sun, sun.target);
  const r = rng(9);

  const M = {
    creme: new THREE.MeshStandardMaterial({ color: 0xF2E2C4, roughness: .5 }),
    petrol: new THREE.MeshStandardMaterial({ color: 0x1F7068, roughness: .42 }),
    orange: new THREE.MeshStandardMaterial({ color: 0xD0562E, roughness: .42 }),
    lilac: new THREE.MeshStandardMaterial({ color: 0x7A6BB8, roughness: .42 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xE6E4E0, metalness: 1, roughness: .16 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xBFE6E4, roughness: .05, transmission: .7, thickness: .05, transparent: true, opacity: .55 }),
    window: new THREE.MeshStandardMaterial({ color: 0xFFE2A8, emissive: 0xFFC27A, emissiveIntensity: .7 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2D3047, roughness: .5 }),
  };

  const ground = new THREE.Mesh(new THREE.CircleGeometry(30, 64), new THREE.MeshStandardMaterial({ map: groundTexture(), roughness: .9 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; ground.material.map.repeat.set(1, 1); scene.add(ground);
  // Ringplanet am Himmel
  const planet = new THREE.Group(); planet.position.set(7, 9, -22); scene.add(planet);
  planet.add(new THREE.Mesh(new THREE.SphereGeometry(3.2, 48, 32), new THREE.MeshBasicMaterial({ color: 0xE8C9D6, fog: false })));
  const ringP = new THREE.Mesh(new THREE.RingGeometry(4.2, 6.2, 96), new THREE.MeshBasicMaterial({ color: 0xF0D8A8, side: THREE.DoubleSide, transparent: true, opacity: .8, fog: false }));
  ringP.rotation.x = 1.25; planet.add(ringP);

  // Bauten: Plätze (bis das Modell da ist, schlichte Säulen)
  const city = new THREE.Group(); scene.add(city);
  const LOTS = [["needle", -1.6, -1.0, 1.25, 0], ["dome", 2.1, -.6, 1.15, .4], ["discs", .5, -3.2, 1.1, 0], ["diner", -.2, 1.6, 1.0, -.25], ["rocket", 3.4, 1.2, .9, 0],
    ["needle", -4.6, -4.2, .9, 1], ["discs", -3.4, .9, .8, 0], ["dome", 5.2, -3.6, .9, 0], ["discs", 4.4, -1.2, .7, 0], ["rocket", -3.6, 2.8, .6, 0]];
  const slots = LOTS.map(([kind, x, z, s, ry])=>{ const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); g.rotation.y = ry; const ph = new THREE.Mesh(new THREE.CylinderGeometry(.25, .3, 1.5, 12), M.creme); ph.position.y = .75; ph.castShadow = true; g.add(ph); city.add(g); return { g, kind }; });

  // Röhrenbahn: geschwungene Strecke durch die Stadt, Kapseln darin
  const path = new THREE.CatmullRomCurve3([[-7, 1.5, 2.5], [-3.5, 1.7, 3.0], [-1, 1.9, -.2], [1.2, 2.0, -1.8], [3.6, 1.8, .2], [6.5, 1.6, 2.6]].map((p)=> new THREE.Vector3(...p)));
  const tubeMesh = new THREE.Mesh(new THREE.TubeGeometry(path, 160, .13, 20, false), M.glass); scene.add(tubeMesh);
  const caps = []; for(let i = 0; i < 4; i++){ const c = new THREE.Group(); scene.add(c); caps.push({ c, off: i / 4 }); }
  // fliegende Autos auf Ellipsen
  const cars = []; for(let i = 0; i < 4; i++){ const c = new THREE.Group(); scene.add(c); cars.push({ c, rx: 3.5 + i * 1.2, rz: 2 + i * .7, y: 2.6 + i * .5, sp: (i % 2 ? -1 : 1) * (.00012 + i * .00002), ph: r() * TAU }); }

  let disposed = false;
  new GLTFLoader().load(new URL("./models/jahr3000.glb", import.meta.url).href, (gl)=>{ setTimeout(()=> opts?.redraw?.(), 0);
    if(disposed) return;
    const get = (n)=> gl.scene.getObjectByName(n);
    // Klon in eine eigene Gruppe (Quantisierung steckt Größe/Versatz in die Transformation des Teils)
    const inst = (n)=>{ const s = get(n); if(!s) return null; const o = s.clone(true); o.traverse((c)=>{ if(c.isMesh){ c.castShadow = true; c.receiveShadow = true; const k = c.material && c.material.name; if(M[k]) c.material = M[k]; } }); const w = new THREE.Group(); w.add(o); return w; };
    slots.forEach((sl)=>{ const m = inst(sl.kind); if(m){ sl.g.clear(); sl.g.add(m); } });
    // Stützen der Röhrenbahn
    for(let i = 1; i < 6; i++){ const p = path.getPoint(i / 6), py = inst("pylon"); if(!py) break; py.position.set(p.x, 0, p.z); py.scale.set(1, (p.y - .14) / 1.32, 1); scene.add(py); }
    caps.forEach((o)=>{ const m = inst("capsule"); if(m){ m.scale.setScalar(1.3); o.c.add(m); } });
    cars.forEach((o)=>{ const m = inst("car"); if(m){ m.scale.setScalar(1.6); o.c.add(m); } });
  });

  let W = 1, H = 1, mx = 0, my = 0;
  const tmp = new THREE.Vector3(), tan = new THREE.Vector3();
  return {
    resize(w, h, dpr){
      W = w; H = h; renderer.setPixelRatio(Math.min(dpr, 1.75)); renderer.setSize(w, h, false); camera.aspect = w / h;
      const stageTop = compact ? 0 : 240, stageH = compact ? h : Math.min(innerHeight * .46, 400);
      const port = w < h, sceneFov = compact ? 46 : port ? 44 : 34;               // Blickwinkel innerhalb der Bühne
      const fullTan = Math.tan(sceneFov * Math.PI / 360) * h / stageH;
      camera.fov = 2 * Math.atan(fullTan) * 180 / Math.PI;
      camera.setViewOffset(w, h, 0, h / 2 - (stageTop + stageH / 2), w, h);
      camera.updateProjectionMatrix();
    },
    render(t, dt, still, s){
      if(s.near){ mx += (s.px - mx) * .04; my += (s.py - my) * .04; }
      const T = still ? 0 : t, port = W < H, sc = s.scroll;
      const ang = -.25 + (still ? 0 : Math.sin(T * .00005) * .18) + mx * .12;
      const dist = compact ? 10 : port ? 9.5 : 10;
      camera.position.set(Math.sin(ang) * dist, (port ? 4.4 : 3.8) - sc * 1.5 + my * .3, Math.cos(ang) * dist);
      camera.lookAt(.3, port ? 1.5 : 1.3, -.9);
      caps.forEach((o)=>{ const u = ((T * .00006 + o.off) % 1); path.getPoint(u, tmp); path.getTangent(u, tan); o.c.position.copy(tmp); o.c.lookAt(tmp.x + tan.x, tmp.y + tan.y, tmp.z + tan.z); o.c.rotateY(-Math.PI / 2); });
      cars.forEach((o)=>{ const a = o.ph + T * o.sp; o.c.position.set(Math.cos(a) * o.rx + .4, o.y + Math.sin(a * 2) * .2, Math.sin(a) * o.rz - .8); o.c.rotation.y = -a + (o.sp > 0 ? -Math.PI / 2 : Math.PI / 2); o.c.rotation.z = Math.sin(a) * .1; });
      planet.rotation.y = T * .00002;
      renderer.render(scene, camera);
    },
    dispose(){ disposed = true; renderer.dispose(); pmrem.dispose(); scene.traverse((o)=>{ o.geometry?.dispose?.(); if(o.material?.map) o.material.map.dispose(); }); },
  };
}
