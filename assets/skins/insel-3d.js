// Die Insel – 3D-Kopf, siebte Fassung (Dez. 2026, Besitzer: „so realistisch wie möglich, eigene 3D-Modelle oder Assets“): echte
// 360°-Aufnahme eines Strands bei Sonnenaufgang mit Dschungel-Landzunge und Palmen (Poly Haven „Ivy Beach Sunrise“, CC0), etwas wärmer
// gefärbt. Im Sand liegen echte, eingescannte Modelle mit Foto-Texturen (Poly Haven, CC0): zwei alte Koffer, eine Militärkiste und eine
// Machete – Strandgut eines Absturzes. Licht und Spiegelungen kommen aus demselben Foto, die tief stehende Sonne wirft lange Schatten.
// Die Kamera steht fest und atmet nur leicht (keine Parallaxe-Fehler). Three.js r170.
import * as THREE from "../vendor/three/three.module.min.js";
import { pano, aim, stage, dir, ground, models } from "./cx-pano.js";

const U = .43, V = .5, EYE = 1.6;

export function create(canvas, opts){
  const compact = !!(opts && opts.compact);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x9fb6c8);
  const camera = new THREE.PerspectiveCamera(45, 1, .05, 200); scene.add(camera);
  const base = new URL("./", import.meta.url).href;
  const ph = pano(scene, renderer, { crop: base + "pano/insel.jpg", round: base + "pano/insel-rund.jpg", u0: .14, u1: .62, v0: .32, v1: .72, env: true });
  scene.environmentIntensity = 1.35;

  // Sonne knapp über dem Horizont (Richtung wie im Foto), warm, mit weichem Schatten auf einem unsichtbaren Boden
  const sun = new THREE.DirectionalLight(0xffc89a, 3.2), sd = dir(.595, .515).multiplyScalar(30);
  sun.position.set(sd.x, sd.y + 9, sd.z); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 70 }); sun.shadow.bias = -.0005; sun.shadow.radius = 4;
  const props = new THREE.Group(); scene.add(props); scene.add(sun); sun.target = props;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: .42, color: 0x3a2412 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -EYE; floor.receiveShadow = true; props.add(floor);

  const put = (w, u, dist, rot, sink)=>{ if(!w) return; const p = ground(u, dist, EYE); w.position.set(p.x, p.y - (sink || 0), p.z); w.rotation.y = rot; };
  Promise.all([models(base + "models/ph-suitcase.glb", props), models(base + "models/ph-crate.glb", props), models(base + "models/ph-machete.glb", props)]).then(([cases, crate, mach])=>{
    put(cases, U + .04, 5.2, -.5, .03);
    put(crate, U - .09, 8, .9, .05);
    if(mach){ put(mach, U - .02, 4.4, 1.2); mach.children[0].rotation.set(Math.PI / 2, 0, .3); mach.position.y += .02; }
    opts?.redraw?.();
  });

  ph.ready.then(()=> opts?.redraw?.());
  let mx = 0, my = 0;
  return {
    resize(w, h, dpr){
      renderer.setPixelRatio(Math.min(dpr, 1.75)); renderer.setSize(w, h, false);
      stage(camera, w, h, compact, w < h ? 62 : 40);
    },
    render(t, dt, still, s){
      if(s.near){ mx += (s.px - mx) * .04; my += (s.py - my) * .04; }
      const T = still ? 0 : t;
      aim(camera, U + .01, V, Math.sin(T * .00009) * 2 + mx * 2.5, Math.sin(T * .00013) * .6 + s.scroll * 6 - my * 1.5);
      renderer.render(scene, camera);
    },
    dispose(){ ph.dispose(); renderer.dispose(); scene.traverse((o)=>{ o.geometry?.dispose?.(); if(o.material){ for(const k in o.material) o.material[k]?.isTexture && o.material[k].dispose(); o.material.dispose?.(); } }); }
  };
}
