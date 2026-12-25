// Siebte Fassung (Dez. 2026, Besitzer: „Jahr 3000 ist Futurama – muss nach der Serie aussehen, hochwertig“): Cartoon-Look wie eine
// Zeichentrick-Zukunftsstadt: flache Farbstufen (MeshToonMaterial, 3 Stufen), dicke dunkle Konturen aus einem eigenen Nachbearbeitungs-
// Schritt (Kanten aus Tiefe und Farbe), knallblauer Himmel mit Comic-Wolken, dahinter eine Skyline aus Türmen mit Kuppeln, Kugeln und
// Antennen. Keine Figuren, Logos oder Schriften der Serie.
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
  const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, "#2F93E0"); gr.addColorStop(.45, "#5DB8EE"); gr.addColorStop(.72, "#9FDCF2"); gr.addColorStop(1, "#CDEFEF");
  g.fillStyle = gr; g.fillRect(0, 0, 8, 512); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// Boden: Creme mit Petrol-Straßenringen und orangen Punkten wie auf einem Stadtplan der Zukunft
function groundTexture(){
  const S = 1024, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d");
  g.fillStyle = "#CFC8B8"; g.fillRect(0, 0, S, S);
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
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(); scene.background = skyTexture(); scene.fog = new THREE.Fog(0xBDE6EE, 30, 70);
  const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(), .03).texture; scene.environmentIntensity = .7;
  const camera = new THREE.PerspectiveCamera(40, 1, .1, 120);
  scene.add(new THREE.HemisphereLight(0xFFFFFF, 0x8AA0B0, 1.1));
  const sun = new THREE.DirectionalLight(0xFFF4DC, 2.4); sun.position.set(-8, 12, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 }); sun.shadow.bias = -.0005; sun.shadow.radius = 3; scene.add(sun, sun.target);
  const r = rng(9);

  // drei harte Lichtstufen wie gezeichnet
  const steps = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]), 3, 1);
  steps.minFilter = steps.magFilter = THREE.NearestFilter; steps.needsUpdate = true;
  const toon = (c, o)=> new THREE.MeshToonMaterial(Object.assign({ color: c, gradientMap: steps }, o || {}));
  const M = {
    creme: toon(0xEFE8D6), petrol: toon(0x2FB3A2), orange: toon(0xF2703F), lilac: toon(0x9C86DA),
    chrome: toon(0xDDE6EE), dark: toon(0x3C4260),
    glass: new THREE.MeshBasicMaterial({ color: 0xBFF4FF, transparent: true, opacity: .38, depthWrite: false }),
    window: new THREE.MeshBasicMaterial({ color: 0xFFF1A6 }),
  };


  const ground = new THREE.Mesh(new THREE.CircleGeometry(90, 96), toon(0xffffff, { map: groundTexture() }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; ground.material.map.repeat.set(3, 3); ground.material.map.wrapS = ground.material.map.wrapT = THREE.RepeatWrapping; scene.add(ground);
  // Ringplanet am Himmel
  const planet = new THREE.Group(); planet.position.set(7, 9, -22); scene.add(planet);
  planet.add(new THREE.Mesh(new THREE.SphereGeometry(3.2, 48, 32), new THREE.MeshBasicMaterial({ color: 0xE8C9D6, fog: false })));
  const ringP = new THREE.Mesh(new THREE.RingGeometry(4.2, 6.2, 96), new THREE.MeshBasicMaterial({ color: 0xF0D8A8, side: THREE.DoubleSide, transparent: true, opacity: .8, fog: false }));
  ringP.rotation.x = 1.25; planet.add(ringP);

  // Skyline: viele hohe Türme mit Kuppeln, Kugeln, Scheiben und Antennen hinter der Stadt (wie eine gezeichnete Zukunftsstadt)
  const sky = new THREE.Group(); scene.add(sky);
  const TOWER = [M.petrol, M.orange, M.lilac, M.creme, toon(0xF5D24A), toon(0x7FC8F0), toon(0xE98FB0)];
  for(let i = 0; i < 46; i++){
    const a = -2.6 + (i / 45) * 2.1 + (r() - .5) * .06, rad = 17 + r() * 14, x = Math.cos(a) * rad, z = Math.sin(a) * rad - 3;
    const h = 2.5 + r() * 6.5 + (rad > 24 ? 3 : 0), w = .4 + r() * .7, m = TOWER[i % TOWER.length], t = new THREE.Group(); t.position.set(x, 0, z); sky.add(t);
    const round = r() > .45;
    const body = new THREE.Mesh(round ? new THREE.CylinderGeometry(w * .8, w, h, 20) : new THREE.BoxGeometry(w * 1.5, h, w * 1.5), m); body.position.y = h / 2; t.add(body);
    const top = r();
    if(top < .35){ const d = new THREE.Mesh(new THREE.SphereGeometry(w * 1.05, 20, 12, 0, TAU, 0, Math.PI / 2), M.chrome); d.position.y = h; t.add(d); }
    else if(top < .6){ const d = new THREE.Mesh(new THREE.SphereGeometry(w * .9, 20, 14), TOWER[(i + 3) % TOWER.length]); d.position.y = h + w * .6; t.add(d);
      const n = new THREE.Mesh(new THREE.CylinderGeometry(w * .25, w * .3, w * .8, 10), m); n.position.y = h + .1; t.add(n); }
    else if(top < .8){ const d = new THREE.Mesh(new THREE.CylinderGeometry(w * 1.9, w * 1.6, .25, 28), TOWER[(i + 2) % TOWER.length]); d.position.y = h - .2; t.add(d); }
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 1.2 + r() * 1.5, 6), M.dark); ant.position.y = h + 1.1; t.add(ant);
    if(r() > .5){ const ring = new THREE.Mesh(new THREE.TorusGeometry(w * 1.25, .06, 8, 32), M.chrome); ring.rotation.x = Math.PI / 2; ring.position.y = h * (.45 + r() * .3); t.add(ring); }
  }
  // Comic-Wolken: flache weiße Wülste
  const cloudM = toon(0xFFFFFF);
  for(let i = 0; i < 6; i++){ const cg = new THREE.Group(); cg.position.set(-16 + i * 7 + r() * 3, 11 + r() * 5, -30 - r() * 6); scene.add(cg);
    for(let k = 0; k < 5; k++){ const b = new THREE.Mesh(new THREE.SphereGeometry(1.2 + r() * 1.1, 16, 12), cloudM); b.position.set(k * 1.5 - 3, Math.sin(k * 1.7) * .4, 0); b.scale.y = .7; cg.add(b); } }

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

  // Konturen: Szene in ein Ziel mit Tiefe zeichnen, dann Kanten aus Tiefe (Umriss) und Farbe (Knicke) dunkel nachziehen
  const rt = new THREE.WebGLRenderTarget(2, 2, { depthTexture: new THREE.DepthTexture(2, 2), samples: 0 });
  const ink = new THREE.ShaderMaterial({
    uniforms: { tC: { value: rt.texture }, tD: { value: rt.depthTexture }, px: { value: new THREE.Vector2(1, 1) }, near: { value: .1 }, far: { value: 120 }, th: { value: 1.6 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `
      uniform sampler2D tC, tD; uniform vec2 px; uniform float near, far, th; varying vec2 vUv;
      float lin(vec2 uv){ float z = texture2D(tD, uv).x * 2.0 - 1.0; return 2.0 * near * far / (far + near - z * (far - near)); }
      float lum(vec2 uv){ return dot(texture2D(tC, uv).rgb, vec3(.3, .59, .11)); }
      void main(){
        vec2 o = px * th; float d = lin(vUv);
        float dd = abs(lin(vUv + vec2(o.x, 0.0)) - d) + abs(lin(vUv - vec2(o.x, 0.0)) - d) + abs(lin(vUv + vec2(0.0, o.y)) - d) + abs(lin(vUv - vec2(0.0, o.y)) - d);
        float edgeD = smoothstep(.04, .12, dd / max(d, .5));
        float l = lum(vUv);
        float dl = abs(lum(vUv + vec2(o.x, 0.0)) - l) + abs(lum(vUv - vec2(o.x, 0.0)) - l) + abs(lum(vUv + vec2(0.0, o.y)) - l) + abs(lum(vUv - vec2(0.0, o.y)) - l);
        float edgeC = smoothstep(.22, .45, dl) * step(d, 60.0);
        vec3 c = texture2D(tC, vUv).rgb;
        gl_FragColor = vec4(mix(c, vec3(.11, .1, .17), max(edgeD, edgeC * .8)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), ink), quadScene = new THREE.Scene(), quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quadScene.add(quad);
  let W = 1, H = 1, mx = 0, my = 0;
  const tmp = new THREE.Vector3(), tan = new THREE.Vector3();
  return {
    resize(w, h, dpr){
      W = w; H = h; const pr = Math.min(dpr, 1.75); renderer.setPixelRatio(pr); renderer.setSize(w, h, false); camera.aspect = w / h;
      rt.setSize(Math.round(w * pr), Math.round(h * pr)); ink.uniforms.px.value.set(1 / (w * pr), 1 / (h * pr)); ink.uniforms.th.value = Math.max(1.2, pr * 1.1);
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
      renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.render(quadScene, quadCam);
    },
    dispose(){ disposed = true; rt.dispose(); ink.dispose(); steps.dispose(); renderer.dispose(); pmrem.dispose(); scene.traverse((o)=>{ o.geometry?.dispose?.(); if(o.material?.map) o.material.map.dispose(); }); },
  };
}
