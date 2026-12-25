// Akte – 3D-Kopf, siebte Fassung (Dez. 2026, Besitzer: „fotorealistisch statt Fake“): echte 360°-Aufnahme einer Felsküste mit Leuchtturm
// (Poly Haven „Seal Point Lighthouse“, CC0), beim Vorbereiten kalt und dunkel wie ein aufziehender Sturm gefärbt. Darüber nur, was das Foto
// nicht kann: das kreisende Leuchtfeuer, schräger Regen und Wetterleuchten. Die Kamera steht fest und schwenkt nur leicht. Three.js r170.
import * as THREE from "../vendor/three/three.module.min.js";
import { pano, aim, glow, stage, dir } from "./cx-pano.js";

const U = .616, V_LAMP = .614, V_VIEW = .55;

export function create(canvas, opts){
  const compact = !!(opts && opts.compact);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x1a2128);
  const camera = new THREE.PerspectiveCamera(40, 1, .1, 200);
  const base = new URL("./pano/", import.meta.url).href;
  const ph = pano(scene, renderer, { crop: base + "akte.jpg", round: base + "akte-rund.jpg", u0: .446, u1: .786, v0: .30, v1: .72 });

  // Leuchtfeuer: Glühen in der Laterne und ein Lichtkegel, der um den Turm kreist
  const lampPos = dir(U, V_LAMP).multiplyScalar(52);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow("rgba(255,244,214,1)", "rgba(255,230,180,0)"), blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true }));
  halo.position.copy(lampPos); halo.scale.set(3.2, 3.2, 1); halo.renderOrder = 5; scene.add(halo);
  // Kegel als zwei gekreuzte Fächer: quer weich ausgeblendet, nach außen breiter und schwächer
  const beamTex = (()=>{ const c = document.createElement("canvas"); c.width = 64; c.height = 128; const g = c.getContext("2d"), d = g.createImageData(64, 128);
    for(let y = 0; y < 128; y++) for(let x = 0; x < 64; x++){ const a = 1 - y / 127, q = (x - 31.5) / 32, v = Math.exp(-q * q * 5) * Math.pow(a, 1.6) * (y < 3 ? y / 3 : 1), o = (y * 64 + x) * 4;
      d.data[o] = d.data[o + 1] = d.data[o + 2] = 255; d.data[o + 3] = v * 255; }
    g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); return t; })();
  const fan = ()=>{ const g = new THREE.BufferGeometry(), L = 48, w0 = .25, w1 = 5.5;
    g.setAttribute("position", new THREE.Float32BufferAttribute([0, -w0, 0, 0, w0, 0, L, -w1, 0, L, w1, 0], 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 1, 1, 1, 0, 0, 1, 0], 2)); g.setIndex([0, 2, 1, 1, 2, 3]); return g; };
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xfff1d2, map: beamTex, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthTest: false, depthWrite: false, fog: false });
  const spin = new THREE.Group(); spin.position.copy(lampPos); scene.add(spin);
  const fg = fan();
  for(const s of [0, Math.PI]) for(const r of [0, Math.PI / 2]){
    const m = new THREE.Mesh(fg, beamMat); m.rotation.set(r, s, 0, "YXZ"); m.renderOrder = 4; spin.add(m);
  }

  // Regen: schräge Striche in einem Kasten vor der Kamera
  const N = 900, rp = new Float32Array(N * 6), seed = new Float32Array(N * 3);
  for(let i = 0; i < N; i++){ seed[i * 3] = Math.random() * 24 - 12; seed[i * 3 + 1] = Math.random() * 16 - 8; seed[i * 3 + 2] = -2 - Math.random() * 16; }
  const rg = new THREE.BufferGeometry(); rg.setAttribute("position", new THREE.BufferAttribute(rp, 3));
  const rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xc9d6e2, transparent: true, opacity: .32, depthTest: false, depthWrite: false }));
  rain.renderOrder = 6; rain.frustumCulled = false; camera.add(rain); scene.add(camera);

  // Wetterleuchten: kurze Aufhellung des Fotos, unregelmäßig
  const tint = new THREE.Color(1, 1, 1); let flashAt = 4000 + Math.random() * 5000, flash = 0;
  let W = 1, H = 1, mx = 0, my = 0, disposed = false;
  ph.ready.then(()=>{ if(!disposed) opts?.redraw?.(); });

  return {
    resize(w, h, dpr){
      W = w; H = h; renderer.setPixelRatio(Math.min(dpr, 1.75)); renderer.setSize(w, h, false);
      stage(camera, w, h, compact, w < h ? 44 : 30);
    },
    render(t, dt, still, s){
      if(s.near){ mx += (s.px - mx) * .04; my += (s.py - my) * .04; }
      const T = still ? 0 : t, k = Math.min(3, (dt || 16) / 16);
      aim(camera, U - (W < H ? 0 : .02), V_VIEW, Math.sin(T * .00011) * 2.5 + mx * 3, s.scroll * 7 - my * 2);
      spin.rotation.y = still ? .9 : T * .0011;
      // Halo pulsiert, wenn der Kegel zur Kamera zeigt
      const face = Math.max(0, Math.cos(spin.rotation.y - Math.PI / 2));
      halo.scale.setScalar(2.6 + face * 4.5); halo.material.opacity = .65 + face * .35;
      if(!still){
        for(let i = 0; i < N; i++){
          const j = i * 3; seed[j + 1] -= .55 * k; seed[j] -= .12 * k;
          if(seed[j + 1] < -8){ seed[j + 1] += 16; seed[j] = Math.random() * 24 - 10; }
          const x = seed[j], y = seed[j + 1], z = seed[j + 2], o = i * 6;
          rp[o] = x; rp[o + 1] = y; rp[o + 2] = z; rp[o + 3] = x + .1; rp[o + 4] = y + .55; rp[o + 5] = z;
        }
        rg.attributes.position.needsUpdate = true;
        if(t > flashAt){ flash = 1; flashAt = t + 5000 + Math.random() * 9000; }
        flash *= Math.pow(.9, k);
        const f = flash > .02 ? flash * (.7 + .3 * Math.sin(t * .09)) : 0;
        tint.setScalar(1 + f * .9); ph.tint(tint);
      }
      rain.visible = !still;
      renderer.render(scene, camera);
    },
    dispose(){ disposed = true; ph.dispose(); renderer.dispose(); scene.traverse((o)=>{ o.geometry?.dispose?.(); o.material?.dispose?.(); }); beamTex.dispose(); }
  };
}
