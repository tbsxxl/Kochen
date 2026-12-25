// Brigade (The-Bear-Welt) – 3D-Kopf (Dez. 2026, sechste Fassung, Besitzer: „Serien-Skins sehen billig aus – mit Blender hochwertiger“).
// Vorher lag der Pass unter einem 90-%-Schleier und war kaum zu sehen. Jetzt hat er oben eine eigene Bühne: echter Küchenpass aus
// gebürstetem Edelstahl vor glasierten Metro-Fliesen, Wärmelampen mit glühender Birne, darunter die Bonschiene mit den echten Rezeptfotos
// als Bestellungen (blaues Malerband mit Namen), auf der Arbeitsfläche Deli-Becher mit beschrifteten Malerband-Etiketten, Quetschflaschen,
// Teller, ein Suppentopf mit Dampf, eine Kupferpfanne und ein Kochmesser. Physikalisch gerendert (Spiegelungen aus RoomEnvironment),
// Modelle aus Blender (tools/blender/brigade.py → models/brigade.glb, quantisiert). Die Bühne sitzt per View-Offset im oberen Teil
// der Leinwand, darunter steht die Karte (brigade.js). Three.js r170, als ES-Modul von cx-hero.js geladen.
import * as THREE from "../vendor/three/three.module.min.js";
import { RoomEnvironment } from "../vendor/three/RoomEnvironment.js";
import { GLTFLoader } from "../vendor/three/GLTFLoader.js";

const TAU = Math.PI * 2;
const rng = (seed)=>{ let s = seed; return ()=>{ s = (s * 9301 + 49297) % 233280; return s / 233280; }; };
const dotTex = (inner, outer)=>{ const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, inner); q.addColorStop(1, outer); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); };

// gebürstet: waagrechte Schliffspuren als Rauheitskarte
function brushed(){
  const c = document.createElement("canvas"); c.width = 1024; c.height = 128; const g = c.getContext("2d"), r = rng(3);
  g.fillStyle = "#6e6e6e"; g.fillRect(0, 0, 1024, 128);
  for(let i = 0; i < 2600; i++){ const v = 70 + r() * 110; g.fillStyle = `rgba(${v},${v},${v},.5)`; g.fillRect(r() * 1024, r() * 128, 60 + r() * 380, 1); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// glasierte Metro-Fliesen mit Fugen
function tiles(){
  const c = document.createElement("canvas"); c.width = 512; c.height = 512; const g = c.getContext("2d");
  g.fillStyle = "#B9BEC1"; g.fillRect(0, 0, 512, 512);
  for(let y = 0; y < 512; y += 64) for(let x = (y / 64) % 2 ? -64 : 0; x < 512; x += 128){
    const q = g.createLinearGradient(0, y, 0, y + 60); q.addColorStop(0, "#FFFFFF"); q.addColorStop(.55, "#F3F5F6"); q.addColorStop(1, "#E2E6E8");
    g.fillStyle = q; g.beginPath(); g.roundRect(x + 3, y + 3, 122, 58, 6); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
function tapeTex(text, w = 512, h = 96, size = 46){
  const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d");
  g.fillStyle = "#2E62A8"; g.fillRect(0, 0, w, h);
  g.fillStyle = "rgba(255,255,255,.07)"; for(let i = 0; i < 50; i++) g.fillRect((i * 97) % w, 0, 2, h);
  g.fillStyle = "#FFFFFF"; g.font = `700 ${size}px "Permanent Marker", "Marker Felt", Archivo, sans-serif`; g.textBaseline = "middle";
  let s = text.toUpperCase(); while(g.measureText(s).width > w - 40 && s.length > 4) s = s.slice(0, -2);
  if(s !== text.toUpperCase()) s = s.trim() + "…";
  g.fillText(s, 18, h / 2 + 3);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function create(canvas, opts){
  let disposed = false;
  const compact = !!(opts && opts.compact);
  const recipes = (opts && opts.recipes || []).slice(0, 10);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xECEEEF);
  const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(), .02).texture; scene.environmentIntensity = 1.0;
  const camera = new THREE.PerspectiveCamera(40, 1, .05, 40);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x9aa0a6, .9));
  const fill = new THREE.DirectionalLight(0xdfe8ff, 1.2); fill.position.set(1.5, 2.5, 3); fill.castShadow = true; fill.shadow.mapSize.set(1024, 1024);
  Object.assign(fill.shadow.camera, { left: -2, right: 2, top: 2, bottom: -1, near: .5, far: 8 }); fill.shadow.bias = -.0005; fill.shadow.radius = 3; scene.add(fill);
  const r = rng(41);

  const rough = brushed(); rough.repeat.set(3, 1);
  const M = {
    steel: new THREE.MeshStandardMaterial({ color: 0xC9CED2, metalness: 1, roughness: .38, roughnessMap: rough, envMapIntensity: 1.15 }),
    darksteel: new THREE.MeshStandardMaterial({ color: 0x3A3F45, metalness: .85, roughness: .38 }),
    copper: new THREE.MeshStandardMaterial({ color: 0xD9825A, metalness: 1, roughness: .26 }),
    plastic: new THREE.MeshPhysicalMaterial({ color: 0xF2F4F3, roughness: .2, transmission: .35, thickness: .01, transparent: true, opacity: .92 }),
    lid: new THREE.MeshStandardMaterial({ color: 0xF6F6F4, roughness: .35 }),
    white: new THREE.MeshStandardMaterial({ color: 0xFBFBF9, roughness: .16 }),
    sauce: new THREE.MeshStandardMaterial({ color: 0xA8361E, roughness: .4 }),
    black: new THREE.MeshStandardMaterial({ color: 0x111214, roughness: .45 }),
    bulb: new THREE.MeshStandardMaterial({ color: 0xFFD08A, emissive: 0xFFA448, emissiveIntensity: 3.2 }),
  };
  const FILLS = [0x3E7A3A, 0xE0C25A, 0xA8361E, 0xD9D2C0, 0x6B3B1E];

  // Fliesenwand, Arbeitsfläche (Front mit Kante), Ablage
  const tt = tiles(); tt.repeat.set(6, 3);
  const wallM = new THREE.MeshStandardMaterial({ map: tt, roughness: .14, metalness: 0 });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(8, 3), wallM); wall.position.set(0, .9, -.62); wall.receiveShadow = true; scene.add(wall);
  const top = new THREE.Mesh(new THREE.BoxGeometry(8, .04, 1.0), M.steel); top.position.set(0, -.02, -.12); top.receiveShadow = true; scene.add(top);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(8, .08, .03), M.steel); edge.position.set(0, -.05, .38); scene.add(edge);
  const shelfS = new THREE.Mesh(new THREE.BoxGeometry(8, .03, .5), M.steel); shelfS.position.set(0, .66, -.35); shelfS.castShadow = true; scene.add(shelfS);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(8, .035, .07), M.steel); rail.position.set(0, .62, -.08); scene.add(rail);

  // Siebte Fassung (Besitzer: „so realistisch wie möglich“): echte Fliesen (Poly Haven „Long White Tiles“, Farbe/Normalen/Rauheit) und Licht
  // aus einem echten Fotostudio-Panorama („Studio Small 08“) – Edelstahl spiegelt dann echte Softboxen statt einer gerechneten Box
  const base = new URL("./", import.meta.url).href, tl = new THREE.TextureLoader();
  const tex = (n, srgb)=> new Promise((ok)=> tl.load(base + "pano/" + n, (t)=>{ if(srgb) t.colorSpace = THREE.SRGBColorSpace; ok(t); }, undefined, ()=> ok(null)));
  Promise.all([tex("brigade-fliese-diff.jpg", true), tex("brigade-fliese-nor_gl.jpg"), tex("brigade-fliese-rough.jpg"), tex("brigade-licht.jpg", true)]).then(([d, n, ro, env])=>{
    if(disposed) return;
    for(const t of [d, n, ro]) if(t){ t.wrapS = t.wrapT = THREE.RepeatWrapping; t.center.set(.5, .5); t.rotation = Math.PI / 2; t.repeat.set(1.9, 5); t.anisotropy = 4; }
    if(d){ wallM.map = d; wallM.normalMap = n; wallM.roughnessMap = ro; wallM.roughness = 1; wallM.color.set(0xffffff); wallM.needsUpdate = true; tt.dispose(); }
    if(env){ const old = scene.environment; scene.environment = pmrem.fromEquirectangular(env).texture; scene.environmentIntensity = 1.5; old?.dispose(); env.dispose(); }
    opts?.redraw?.();
  });
  const real = (name)=> new Promise((ok)=> new GLTFLoader().load(base + "models/ph-" + name + ".glb", (g)=>{ g.scene.traverse((c)=>{ if(c.isMesh){ c.castShadow = c.receiveShadow = true; } }); const w = new THREE.Group(); w.add(g.scene); ok(w); }, undefined, ()=> ok(null)));

  // Wärmelampen über der Ablage (einfache Schirme, bis das Modell da ist)
  const lamps = new THREE.Group(); scene.add(lamps);
  const LAMP_X = [-1.2, -.4, .4, 1.2];
  LAMP_X.forEach((x)=>{ const g = new THREE.Group(); g.position.set(x, 1.32, .02); const sh = new THREE.Mesh(new THREE.ConeGeometry(.36 * .5, .32 * .5, 24, 1, true), M.darksteel); sh.position.y = -.12; g.add(sh); const b = new THREE.Mesh(new THREE.SphereGeometry(.05, 16, 10), M.bulb); b.position.y = -.2; g.add(b); lamps.add(g); });
  const glowT = dotTex("rgba(255,180,90,.6)", "rgba(255,150,60,0)");
  LAMP_X.forEach((x)=>{ const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, blending: THREE.AdditiveBlending, depthWrite: false })); s.position.set(x, 1.08, .06); s.scale.set(.5, .5, 1); scene.add(s); });
  [-.8, .8].forEach((x)=>{ const l = new THREE.SpotLight(0xffb060, 3.2, 3.2, .95, .75, 1.4); l.position.set(x, 1.1, .1); l.target.position.set(x, 0, .1); l.castShadow = true; l.shadow.mapSize.set(512, 512); scene.add(l, l.target); });

  // Bestellungen: echte Rezeptfotos an der Schiene, blaues Malerband mit Namen
  const loader = new THREE.TextureLoader(), orders = [];
  const W0 = .3, H0 = .22, GAP = .4;
  const paper = new THREE.MeshStandardMaterial({ color: 0xFAFAF6, roughness: .85 });
  recipes.forEach((rc, i)=>{
    const g = new THREE.Group(); scene.add(g);
    const card = new THREE.Mesh(new THREE.BoxGeometry(W0 + .02, H0 + .07, .002), paper); card.position.y = -H0 / 2 - .03; card.castShadow = true; g.add(card);
    const mat = new THREE.MeshStandardMaterial({ color: 0xcccccc, roughness: .55 });
    if(rc.i) loader.load(rc.i, (t)=>{ t.colorSpace = THREE.SRGBColorSpace; const ia = t.image.width / t.image.height, ca = W0 / H0; if(ia > ca){ t.repeat.set(ca / ia, 1); t.offset.set((1 - ca / ia) / 2, 0); } else { t.repeat.set(1, ia / ca); t.offset.set(0, (1 - ia / ca) / 2); } mat.map = t; mat.color.set(0xffffff); mat.needsUpdate = true; });
    const photo = new THREE.Mesh(new THREE.PlaneGeometry(W0, H0), mat); photo.position.set(0, -H0 / 2 - .015, .0015); g.add(photo);
    const tape = new THREE.Mesh(new THREE.PlaneGeometry(W0 * .9, .045), new THREE.MeshStandardMaterial({ map: tapeTex(rc.t || ""), roughness: .7 })); tape.position.set(0, -H0 - .045, .0025); tape.rotation.z = (r() - .5) * .06; g.add(tape);
    orders.push({ g, i, sw: r() * TAU, tilt: (r() - .5) * .05 });
  });

  // Arbeitsfläche: Platzhalter, die das Modell ersetzt
  const props = new THREE.Group(); scene.add(props);
  const LABELS = ["Petersilie", "Schalotten", "Zitrone", "Fond", "Kräuterbutter"];

  // Dampf über dem Topf
  const steamT = dotTex("rgba(255,255,255,.5)", "rgba(255,255,255,0)"), steam = [];
  for(let i = 0; i < 16; i++){ const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamT, transparent: true, depthWrite: false })); scene.add(s); steam.push({ s, y: r(), sp: .6 + r() * .8, ph: r() * TAU }); }
  const potPos = new THREE.Vector3(-.5, 0, -.32);

  new GLTFLoader().load(new URL("./models/brigade.glb", import.meta.url).href, (gl)=>{ setTimeout(()=> opts?.redraw?.(), 0);
    if(disposed) return;
    const get = (n)=> gl.scene.getObjectByName(n);
    // Klon in eine eigene Gruppe: die Quantisierung steckt Größe/Versatz in die Transformation des Teils – nur die Gruppe wird bewegt
    const skin = (o, override)=>{ o.traverse((c)=>{ if(c.isMesh){ c.castShadow = true; c.receiveShadow = true; const n = c.material && c.material.name; c.material = override && override[n] ? override[n] : (M[n] || c.material); } }); const w = new THREE.Group(); w.add(o); return w; };
    const put = (name, x, y, z, ry = 0, s = 1, override)=>{ const src = get(name); if(!src) return null; const o = skin(src.clone(true), override); o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(s); props.add(o); return o; };
    // Lampen tauschen
    const lampSrc = get("lamp");
    if(lampSrc){ lamps.children.forEach((g)=>{ g.clear(); const m = skin(lampSrc.clone(true)); m.scale.setScalar(.5); g.add(m); const cord = new THREE.Mesh(new THREE.CylinderGeometry(.004, .004, 1), M.black); cord.position.y = .5; g.add(cord); }); }
    // Klammern an jeder Bestellung
    const clipSrc = get("clip"); if(clipSrc) orders.forEach((o)=>{ const c = skin(clipSrc.clone(true)); c.position.set(0, .005, .02); o.g.add(c); });
    // Arbeitsfläche einrichten
    // echte Scans (Poly Haven, CC0): Emailletopf mit Dampf, Messingtopf, Messingpfanne, Holzbrett mit Limetten
    Promise.all(["enamel", "pot", "pan", "board", "lime"].map(real)).then(([en, po, pa, bo, li])=>{
      if(disposed) return;
      const at = (o, x, y, z, ry, sc)=>{ if(!o) return null; o.position.set(x, y, z); o.rotation.y = ry || 0; if(sc) o.scale.setScalar(sc); props.add(o); return o; };
      at(en, potPos.x, 0, potPos.z, .4, 1.6);
      at(po, -1.05, 0, -.3, .8, 1.1);
      at(pa, .5, 0, -.26, -2.2, 1.1);
      at(bo, .1, 0, .12, .12, 1.25);
      if(li){ at(li, .02, .028, .14, 0, 1.1); [[.12, .2, 1.3], [.2, .1, 2.4]].forEach(([x, z, r])=>{ const c = li.clone(true); at(c, x, .028, z, r, 1.05); }); }
      opts?.redraw?.();
    });
    [-.95, .5].forEach((x, i)=> put("plate", x, 0, .14 + i * .04, 0, 1.0));
    LABELS.forEach((lab, i)=>{
      const fillM = new THREE.MeshStandardMaterial({ color: FILLS[i % FILLS.length], roughness: .5 });
      const d = put("deli", -.5 + i * .23, .66 + .015, -.42, 0, .8, { sauce: fillM }); if(!d) return;
      const tag = new THREE.Mesh(new THREE.PlaneGeometry(.16, .036), new THREE.MeshStandardMaterial({ map: tapeTex(lab, 512, 110, 54), roughness: .7 }));
      tag.position.set(0, .14, .118); tag.rotation.z = (r() - .5) * .08; d.add(tag);
    });
    put("squeeze", .82, 0, .02, 0, .9, { sauce: M.sauce });
    put("squeeze", .9, 0, -.1, .5, .9, { sauce: new THREE.MeshStandardMaterial({ color: 0xE0C25A, roughness: .4 }) });
  });

  let W = 1, H = 1, mx = 0, my = 0, stageTop = 0, stageH = 1;
  return {
    resize(w, h, dpr){
      W = w; H = h; renderer.setPixelRatio(Math.min(dpr, 1.75)); renderer.setSize(w, h, false); camera.aspect = w / h;
      // Bühne: Startseite oben (unter Name und Datum), Seitenköpfe = ganze Leinwand
      stageTop = compact ? 0 : 240; stageH = compact ? h : Math.min(innerHeight * .46, 400);
      const sceneH = w < h ? 1.32 : 1.5, d = 3.2;                          // sichtbare Höhe der Bühne in Metern, Abstand der Kamera
      const fullH = sceneH * h / stageH;
      camera.fov = 2 * Math.atan(fullH / 2 / d) * 180 / Math.PI;
      camera.position.z = d;
      const centerPx = stageTop + stageH / 2;
      camera.setViewOffset(w, h, 0, h / 2 - centerPx, w, h);              // Bildmitte der Kamera auf die Bühnenmitte schieben
      camera.updateProjectionMatrix();
    },
    render(t, dt, still, s){
      if(s.near){ mx += (s.px - mx) * .05; my += (s.py - my) * .05; }
      const T = still ? 0 : t, sc = s.scroll;
      const span = Math.max(1, orders.length) * GAP, shift = (T * .00004) % span;
      orders.forEach((o)=>{
        let x = o.i * GAP - shift; x = ((x + span / 2) % span + span) % span - span / 2;
        o.g.position.set(x, .6, -.06);
        o.g.rotation.z = o.tilt + Math.sin(T * .0012 + o.sw) * .012; o.g.rotation.x = .05 + Math.sin(T * .0009 + o.sw) * .02;
      });
      steam.forEach((p)=>{ const y = (p.y + T * .0001 * p.sp) % 1; p.s.position.set(potPos.x + Math.sin(T * .0008 + p.ph) * .06 * (1 + y), .34 + y * .55, potPos.z + .02); const sz = .12 + y * .35; p.s.scale.set(sz, sz, 1); p.s.material.opacity = Math.sin(y * Math.PI) * .5; });
      camera.position.x = mx * .12 + (still ? 0 : Math.sin(T * .00008) * .05);
      camera.position.y = .95 - sc * .25 - my * .04;
      camera.lookAt(camera.position.x * .4, .4 - sc * .2, 0);
      renderer.render(scene, camera);
    },
    dispose(){ disposed = true; renderer.dispose(); pmrem.dispose(); scene.traverse((o)=>{ o.geometry?.dispose?.(); if(o.material?.map) o.material.map.dispose(); }); },
  };
}
