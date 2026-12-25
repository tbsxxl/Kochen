// Fotopanoramen für die Serien-Köpfe (Dez. 2026, Besitzer: „Foto-realistisch statt Fake“). Grundlage sind echte 360°-Aufnahmen von
// Poly Haven (CC0, Nachweis in assets/skins/pano/quellen.txt), beim Vorbereiten farblich auf den Skin abgestimmt (tools/pano.sh).
// Der sichtbare Ausschnitt kommt scharf als eigenes Bild (`crop`), der Rest der Kugel klein (`round`) – so bleibt die Datei klein.
// Die Kamera steht fest und dreht sich nur: dann gibt es keine Parallaxe-Fehler, und Effekte (Regen, Kerzen, Licht) können frei im Raum liegen.
// Richtung wie im Equirect-Shader von three.js: u = atan(z, x) / 2π + .5, v = asin(y) / π + .5 (v = 1 oben im Bild).
import * as THREE from "../vendor/three/three.module.min.js";

export function dir(u, v){
  const lon = (u - .5) * Math.PI * 2, lat = (v - .5) * Math.PI;
  return new THREE.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon));
}

const load = (src)=> new Promise((ok)=>{ new THREE.TextureLoader().load(src, (t)=>{ t.colorSpace = THREE.SRGBColorSpace; ok(t); }, undefined, ()=> ok(null)); });

// o = { crop, round, u0, u1, v0, v1, r, env } → { group, ready (Promise), tint(c), dispose() }
export function pano(scene, renderer, o){
  const r = o.r || 60, group = new THREE.Group(); scene.add(group);
  const mats = []; let pm = null;
  const gridMesh = (tex, u0, u1, v0, v1, rad, order)=>{
    const nx = 64, ny = 32, pos = [], uv = [], idx = [];
    for(let j = 0; j <= ny; j++) for(let i = 0; i <= nx; i++){
      const a = i / nx, b = j / ny, d = dir(u0 + (u1 - u0) * a, v0 + (v1 - v0) * b).multiplyScalar(rad);
      pos.push(d.x, d.y, d.z); uv.push(a, b);
    }
    for(let j = 0; j < ny; j++) for(let i = 0; i < nx; i++){ const p = j * (nx + 1) + i; idx.push(p, p + 1, p + nx + 1, p + 1, p + nx + 2, p + nx + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, depthWrite: false, depthTest: false, fog: false, toneMapped: false });
    mats.push(m); const mesh = new THREE.Mesh(g, m); mesh.renderOrder = order; mesh.frustumCulled = false; group.add(mesh); return mesh;
  };
  const ready = Promise.all([load(o.round), load(o.crop)]).then(([round, crop])=>{
    if(round){ round.minFilter = THREE.LinearFilter; round.generateMipmaps = false; gridMesh(round, 0, 1, 0, 1, r * 1.2, -20);
      // Licht für echte Modelle aus demselben Foto (Spiegelungen, Grundhelligkeit)
      if(o.env){ pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(round).texture; } }
    if(crop){ crop.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy()); gridMesh(crop, o.u0, o.u1, o.v0, o.v1, r, -19); }
    return !!crop;
  });
  return {
    group, ready,
    // Helligkeit/Farbe des Fotos (z. B. Blitz): Werte über 1 hellen auf
    tint(c){ for(const m of mats) m.color.copy(c); },
    dispose(){ pm?.dispose(); scene.environment?.dispose?.(); for(const m of mats){ m.map?.dispose(); m.dispose(); } group.traverse((x)=> x.geometry?.dispose()); }
  };
}

// Kamera auf eine Bildstelle richten, mit kleiner Drehung (Grad) nach links/rechts (yaw) und oben/unten (pitch)
export function aim(camera, u, v, yaw, pitch){
  const d = dir(u, v), up = new THREE.Vector3(0, 1, 0);
  d.applyAxisAngle(up, -(yaw || 0) * Math.PI / 180);
  const side = new THREE.Vector3().crossVectors(d, up).normalize(); d.applyAxisAngle(side, (pitch || 0) * Math.PI / 180);
  camera.position.set(0, 0, 0); camera.lookAt(d);
}

// weicher runder Punkt als Textur (Glühen, Tropfen, Funken)
export function glow(inner, outer, size){
  const n = size || 64, c = document.createElement("canvas"); c.width = c.height = n; const g = c.getContext("2d"), q = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  q.addColorStop(0, inner); q.addColorStop(1, outer); g.fillStyle = q; g.fillRect(0, 0, n, n); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// gemeinsame Bühne wie bisher: Startseite oben eine Bühne (CSS rückt den Text darunter), Seitenköpfe = ganze Leinwand
export function stage(camera, w, h, compact, fov0){
  const stageTop = compact ? 0 : 240, stageH = compact ? h : Math.min(innerHeight * .46, 400);
  camera.aspect = w / h; camera.fov = 2 * Math.atan(Math.tan(fov0 * Math.PI / 360) * h / stageH) * 180 / Math.PI;
  camera.setViewOffset(w, h, 0, h / 2 - (stageTop + stageH / 2), w, h); camera.updateProjectionMatrix();
}

// Punkt auf dem Boden des Fotos: Richtung (u) und Abstand (m); `eye` = Kamerahöhe über dem Boden bei der Aufnahme
export function ground(u, dist, eye){ const d = dir(u, .5); d.y = 0; d.normalize().multiplyScalar(dist); d.y = -(eye || 1.6); return d; }

// Modelle laden (echte Scans, PBR-Texturen); jedes Teil steckt in einer eigenen Gruppe, nur die Gruppe bewegen (quantisierte Modelle)
export function models(src, parent){
  return import("../vendor/three/GLTFLoader.js").then(({ GLTFLoader })=> new Promise((ok)=>{
    new GLTFLoader().load(src, (g)=>{ const w = new THREE.Group(); w.add(g.scene); g.scene.traverse((o)=>{ if(o.isMesh){ o.castShadow = true; o.receiveShadow = true; } }); parent.add(w); ok(w); }, undefined, ()=> ok(null));
  }));
}
