// Zauberschule – 3D-Kopf, siebte Fassung (Dez. 2026, Besitzer: „fotorealistisch statt Fake“): echte 360°-Aufnahme eines gotischen
// Kreuzgangs mit Rippengewölbe und Maßwerkfenstern (Poly Haven „Historic Cloister Passage“, CC0), beim Vorbereiten zur Nacht gefärbt:
// Stein im Kerzenlicht, Fenster mondblau. Darüber schweben Kerzen durch den Gang und wippen leise. Die Kamera schwenkt nur. Three.js r170.
import * as THREE from "../vendor/three/three.module.min.js";
import { pano, aim, glow, stage, dir } from "./cx-pano.js";

const U = .368, V = .575;

export function create(canvas, opts){
  const compact = !!(opts && opts.compact);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0d1530);
  const camera = new THREE.PerspectiveCamera(60, 1, .05, 200); scene.add(camera);
  const base = new URL("./pano/", import.meta.url).href;
  const ph = pano(scene, renderer, { crop: base + "zauberschule.jpg", round: base + "zauberschule-rund.jpg", u0: .24, u1: .56, v0: .40, v1: .92 });

  // schwebende Kerzen: Wachs, Docht-Flamme, warmer Schein
  const rnd = ((s)=> ()=>{ s = (s * 9301 + 49297) % 233280; return s / 233280; })(7);
  const waxTex = (()=>{ const c = document.createElement("canvas"); c.width = 8; c.height = 128; const g = c.getContext("2d"), q = g.createLinearGradient(0, 0, 0, 128);
    q.addColorStop(0, "#FFF4D6"); q.addColorStop(.12, "#F2DDAE"); q.addColorStop(.5, "#B89A6C"); q.addColorStop(1, "#5E4A32"); g.fillStyle = q; g.fillRect(0, 0, 8, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const N = 64, wax = new THREE.MeshBasicMaterial({ map: waxTex }), body = new THREE.InstancedMesh(new THREE.CylinderGeometry(.035, .035, .34, 10), wax, N);
  body.frustumCulled = false; scene.add(body);
  const flameMat = new THREE.SpriteMaterial({ map: glow("rgba(255,250,220,1)", "rgba(255,170,60,0)"), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  const haloMat = new THREE.SpriteMaterial({ map: glow("rgba(255,190,100,.5)", "rgba(255,150,60,0)"), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  const candles = [];
  for(let i = 0; i < N; i++){
    const d = 5 + Math.pow(rnd(), 1.3) * 22, p = dir(U + .025 + (rnd() - .5) * .16 * Math.min(1.6, 9 / d + .5), V + .03 + rnd() * .14).multiplyScalar(d);
    const f = new THREE.Sprite(flameMat), h = new THREE.Sprite(haloMat);
    f.scale.set(.09, .2, 1); h.scale.set(1.1, 1.1, 1); scene.add(f, h);
    candles.push({ p, f, h, ph: rnd() * 6.28, sp: .5 + rnd() * .6, s: .85 + rnd() * .3 });
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3();
  ph.ready.then(()=> opts?.redraw?.());
  let W = 1, H = 1, mx = 0, my = 0;
  const place = (T)=>{
    candles.forEach((c, i)=>{
      const y = Math.sin(T * .0007 * c.sp + c.ph) * .08;
      pv.set(c.p.x, c.p.y + y, c.p.z); sv.setScalar(c.s); m4.compose(pv, q, sv); body.setMatrixAt(i, m4);
      const fl = 1 + Math.sin(T * .02 * c.sp + c.ph * 3) * .12;
      c.f.position.set(pv.x, pv.y + .25 * c.s, pv.z); c.f.scale.set(.09 * c.s, .2 * c.s * fl, 1);
      c.h.position.copy(c.f.position); c.h.scale.setScalar(1.1 * c.s * fl);
    });
    body.instanceMatrix.needsUpdate = true;
  };

  return {
    resize(w, h, dpr){
      W = w; H = h; renderer.setPixelRatio(Math.min(dpr, 1.75)); renderer.setSize(w, h, false);
      stage(camera, w, h, true, w < h ? 66 : 50);
    },
    render(t, dt, still, s){
      if(s.near){ mx += (s.px - mx) * .04; my += (s.py - my) * .04; }
      const T = still ? 0 : t;
      aim(camera, U, V, Math.sin(T * .0001) * 3 + mx * 3, s.scroll * 12 - my * 2 + (compact ? 4 : 0));
      place(T);
      renderer.render(scene, camera);
    },
    dispose(){ ph.dispose(); renderer.dispose(); scene.traverse((o)=>{ o.geometry?.dispose?.(); }); wax.dispose(); waxTex.dispose(); flameMat.map.dispose(); haloMat.map.dispose(); }
  };
}
