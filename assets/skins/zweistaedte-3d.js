// Zwei Städte – 3D-Kopf, siebte Fassung (Dez. 2026, Besitzer: „Zwei Städte ist Arcane – muss nach der Serie aussehen, hochwertig, nicht
// einfach ein Farbfilter drüber“). Eigene Szene statt Foto: Blick aus der Unterstadt nach oben. Unten enge Häuserschluchten aus gestapelten
// Bauten mit warm erleuchteten Fenstern, Balkonen und Stegen, Rohre und durchhängende Kabel quer über die Gasse, Neonschilder in Pink und
// Türkis, Laternen, türkiser Dunst in Schichten. Oben die goldene Stadt im Abendlicht: schlanke Türme mit Kuppeln und Spitzen in Creme und
// Gold, eine Bogenbrücke, Lichtstrahlen. Dazwischen schwebt ein blau leuchtender Kristall in Messingringen. Alle Flächen tragen gemalte
// Texturen (Pinselstriche in den Farben der Welt, beim Start auf Leinwand erzeugt) – der Malstil steckt im Material, nicht in einem Filter.
// Keine Figuren, Logos oder Schriften der Serie. Kamera schwenkt leise, Scrollen hebt den Blick zur oberen Stadt. Three.js r170.
import * as THREE from "../vendor/three/three.module.min.js";

const TAU = Math.PI * 2;
const rng = (seed)=>{ let s = seed; return ()=>{ s = (s * 9301 + 49297) % 233280; return s / 233280; }; };

// gemalte Fläche: Grundton + viele kurze Pinselstriche in Nachbartönen; optional Fensterraster mit warmen und dunklen Scheiben
function painted(base, spread, seed, windows){
  const S = 256, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d"), r = rng(seed);
  const col = new THREE.Color(base), hsl = {}; col.getHSL(hsl);
  g.fillStyle = col.getStyle(); g.fillRect(0, 0, S, S);
  for(let i = 0; i < 900; i++){
    const k = new THREE.Color().setHSL(hsl.h + (r() - .5) * .04, Math.min(1, hsl.s * (.8 + r() * .4)), Math.max(0, Math.min(1, hsl.l + (r() - .5) * spread)));
    g.save(); g.translate(r() * S, r() * S); g.rotate((r() - .5) * .9 + (r() > .7 ? Math.PI / 2 : 0)); g.globalAlpha = .18 + r() * .3; g.fillStyle = k.getStyle();
    g.beginPath(); g.ellipse(0, 0, 6 + r() * 22, 1.5 + r() * 4, 0, 0, TAU); g.fill(); g.restore();
  }
  if(windows){
    for(let y = 18; y < S - 12; y += 34) for(let x = 12; x < S - 10; x += 30){
      const lit = r() < windows; g.globalAlpha = 1;
      g.fillStyle = lit ? (r() > .3 ? "#FFC46B" : "#FF9E5A") : "#1A2427"; g.fillRect(x, y, 14, 18);
      if(lit){ g.globalAlpha = .35; g.fillStyle = "#FFE2A0"; g.fillRect(x - 3, y - 3, 20, 24); }
      g.globalAlpha = .9; g.fillStyle = "#11191B"; g.fillRect(x - 2, y + 18, 18, 3);
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
const glowTex = (inner, outer)=>{ const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, inner); q.addColorStop(1, outer); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); };

function skyTexture(){
  const c = document.createElement("canvas"); c.width = 16; c.height = 512; const g = c.getContext("2d"), q = g.createLinearGradient(0, 0, 0, 512);
  q.addColorStop(0, "#F7D9A0"); q.addColorStop(.28, "#E9B27A"); q.addColorStop(.5, "#9C8E86"); q.addColorStop(.68, "#3F6A6A"); q.addColorStop(1, "#14262A");
  g.fillStyle = q; g.fillRect(0, 0, 16, 512); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function create(canvas, opts){
  const compact = !!(opts && opts.compact);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  const scene = new THREE.Scene(); scene.background = skyTexture(); scene.fog = new THREE.FogExp2(0x2f5a5a, .028);
  const camera = new THREE.PerspectiveCamera(60, 1, .1, 200);
  const r = rng(17);

  scene.add(new THREE.HemisphereLight(0xffd9a6, 0x1c3a3c, 1.05));
  const sun = new THREE.DirectionalLight(0xffc27a, 2.6); sun.position.set(-6, 30, -10); scene.add(sun);
  const P = (c, i, d, x, y, z)=>{ const l = new THREE.PointLight(c, i, d, 1.6); l.position.set(x, y, z); scene.add(l); return l; };
  P(0xff3fa4, 5, 9, -2.6, 3.2, -2); P(0x3ff0e0, 4, 9, 2.8, 2.4, -6); P(0xffa64a, 3, 7, 0, 1.2, 1);

  // Materialien mit gemalten Texturen
  const T = {
    wallA: painted(0x2F4A4A, .14, 3, .32), wallB: painted(0x4A3B36, .14, 5, .26), wallC: painted(0x3A4F3C, .12, 7, .3),
    metal: painted(0x5E5248, .16, 9), rust: painted(0x7A4A2C, .18, 11), stone: painted(0xE8D6B4, .1, 13, 0), gold: painted(0xC9A04A, .16, 15),
    pipe: painted(0x6C5A3E, .2, 19), dark: painted(0x1B2426, .08, 21),
  };
  const mat = (t, o)=> new THREE.MeshStandardMaterial(Object.assign({ map: t, roughness: .85, metalness: 0 }, o || {}));
  const M = { walls: [mat(T.wallA), mat(T.wallB), mat(T.wallC)], metal: mat(T.metal, { metalness: .4, roughness: .6 }), rust: mat(T.rust),
    stone: mat(T.stone, { roughness: .7 }), gold: mat(T.gold, { metalness: .8, roughness: .35 }), pipe: mat(T.pipe, { metalness: .5, roughness: .5 }), dark: mat(T.dark) };

  // Unterstadt: Häuser links und rechts der Gasse, gestapelt und leicht verdreht
  const city = new THREE.Group(); scene.add(city);
  const box = (w, h, d, m, x, y, z, ry)=>{ const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv; for(let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(w / 1.6)), uv.getY(i) * Math.max(1, Math.round(h / 1.6))); const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry || 0; city.add(o); return o; };
  for(const side of [-1, 1]){
    for(let z = 4; z > -34; z -= 2.6 + r() * 1.8){
      let y = 0; const lanes = 2 + Math.floor(r() * 3);
      for(let k = 0; k < lanes; k++){
        const w = 2 + r() * 2.2, h = 2.4 + r() * 3.6, d = 2.2 + r() * 1.6, x = side * (2.6 + w / 2 + r() * .8 + k * .3);
        box(w, h, d, M.walls[Math.floor(r() * 3)], x, y + h / 2, z, (r() - .5) * .12);
        if(r() > .4) box(w * .9, .12, .8, M.metal, x - side * (w / 2 + .1), y + h * (.35 + r() * .4), z, 0);
        if(r() > .6) box(.15, h * .9, .15, M.pipe, x - side * (w / 2 + .05), y + h / 2, z + d * .3, 0);
        y += h + (r() > .7 ? .6 : 0);
      }
      if(r() > .5){ const roof = new THREE.Mesh(new THREE.ConeGeometry(1.4, 1.2, 4), M.rust); roof.position.set(side * 4.2, y + .6, z); roof.rotation.y = Math.PI / 4; city.add(roof); }
    }
  }
  // Rohre und durchhängende Kabel quer über die Gasse
  for(let i = 0; i < 9; i++){
    const z = 2 - i * 3.8 - r() * 1.5, y = 2.8 + r() * 6;
    if(r() > .45){ const p = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, 7, 12), M.pipe); p.rotation.z = Math.PI / 2; p.position.set(0, y, z); city.add(p); }
    const pts = [new THREE.Vector3(-3.2, y + .6, z), new THREE.Vector3(0, y - .6 - r() * .5, z + (r() - .5)), new THREE.Vector3(3.2, y + .4, z)];
    city.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, .02, 5), M.dark));
  }
  // Neonschilder (ohne Schrift: Ringe, Balken, Rauten) und Laternen
  const neonCols = [0xff3fa4, 0x3ff0e0, 0xff7a3f], glows = [];
  const gl = glowTex("rgba(255,255,255,.7)", "rgba(255,255,255,0)");
  for(let i = 0; i < 12; i++){
    const side = i % 2 ? 1 : -1, z = 1 - i * 2.8 - r(), y = 1.6 + r() * 5, c = neonCols[i % 3], g = new THREE.Group(); g.position.set(side * (2.75 + r() * .3), y, z); g.rotation.y = -side * Math.PI / 2; city.add(g);
    const neon = new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
    const kind = i % 3;
    if(kind === 0){ g.add(new THREE.Mesh(new THREE.TorusGeometry(.35, .035, 8, 32), neon)); }
    else if(kind === 1){ [-.3, 0, .3].forEach((yy)=>{ const b = new THREE.Mesh(new THREE.BoxGeometry(.9 - Math.abs(yy), .05, .05), neon); b.position.y = yy; g.add(b); }); }
    else { const fr = new THREE.Mesh(new THREE.TorusGeometry(.5, .03, 6, 4), neon); fr.rotation.z = Math.PI / 4; g.add(fr); }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: gl, color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .55 })); s.scale.set(2.2, 2.2, 1); g.add(s);
    glows.push({ s, ph: r() * TAU, flick: r() > .75 });
  }
  const lanterns = [];
  for(let i = 0; i < 18; i++){ const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: gl, color: 0xffb860, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .8 }));
    s.position.set((r() - .5) * 5, 2 + r() * 7, 2 - r() * 30); s.scale.setScalar(.35 + r() * .3); scene.add(s); lanterns.push({ s, ph: r() * TAU }); }

  // Obere Stadt: Türme in Creme und Gold, Kuppeln und Spitzen, eine Bogenbrücke
  const top = new THREE.Group(); scene.add(top);
  for(let i = 0; i < 22; i++){
    const x = (r() - .5) * 34, z = -16 - r() * 28, h = 10 + r() * 18, w = .8 + r() * 1.4, y0 = 11 + r() * 3;
    const t = new THREE.Mesh(new THREE.CylinderGeometry(w * .8, w, h, 8), M.stone); t.position.set(x, y0 + h / 2, z); top.add(t);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(w * .86, w * .86, .4, 8), M.gold); band.position.set(x, y0 + h * (.55 + r() * .3), z); top.add(band);
    const cone = r() > .5, cap = cone ? new THREE.Mesh(new THREE.ConeGeometry(w * .8, w * 3.2, 8), M.gold) : new THREE.Mesh(new THREE.SphereGeometry(w * .85, 16, 10, 0, TAU, 0, Math.PI / 2), M.gold);
    cap.position.set(x, y0 + h + (cone ? w * 1.6 : 0), z); top.add(cap);
  }
  const deck = new THREE.Mesh(new THREE.BoxGeometry(40, .8, 4), M.stone); deck.position.set(0, 12.5, -14); top.add(deck);
  for(let i = -4; i <= 4; i++){ const arch = new THREE.Mesh(new THREE.TorusGeometry(2.1, .25, 8, 24, Math.PI), M.gold); arch.position.set(i * 4.4, 12.1, -12); arch.rotation.z = Math.PI; top.add(arch); }
  // Lichtstrahlen von oben in die Schlucht
  const rayMat = new THREE.MeshBasicMaterial({ color: 0xffd08a, transparent: true, opacity: .07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for(let i = 0; i < 4; i++){ const ray = new THREE.Mesh(new THREE.PlaneGeometry(1.4 + r() * 1.6, 22), rayMat); ray.position.set(-3 + i * 2.2, 8, -8 - i * 3); ray.rotation.z = .22; scene.add(ray); }
  // Dunst in Schichten (türkis), langsam treibend
  const haze = [], hz = glowTex("rgba(90,170,160,.45)", "rgba(90,170,160,0)");
  for(let i = 0; i < 14; i++){ const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: hz, transparent: true, depthWrite: false, opacity: .5 })); s.position.set((r() - .5) * 10, .6 + r() * 3, -2 - r() * 26); s.scale.set(9, 4, 1); scene.add(s); haze.push({ s, x: s.position.x, sp: .2 + r() * .4 }); }

  // Kristall in Messingringen
  const rig = new THREE.Group(); rig.position.set(0, 4.6, -3); scene.add(rig);
  const hexa = (rr, h)=> new THREE.LatheGeometry([new THREE.Vector2(0, -h), new THREE.Vector2(rr * .8, -h * .42), new THREE.Vector2(rr, -h * .1), new THREE.Vector2(rr * .92, h * .35), new THREE.Vector2(0, h)], 6);
  const crystal = new THREE.Mesh(hexa(.34, .72), new THREE.MeshStandardMaterial({ color: 0x5cc4ff, emissive: 0x2a8cff, emissiveIntensity: .9, roughness: .15, flatShading: true, transparent: true, opacity: .85 }));
  const core = new THREE.Mesh(hexa(.13, .42), new THREE.MeshBasicMaterial({ color: 0xe0faff, toneMapped: false }));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex("rgba(120,210,255,.8)", "rgba(60,140,255,0)"), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .55 })); halo.scale.set(2.6, 2.6, 1);
  const brass = new THREE.MeshStandardMaterial({ map: T.gold, metalness: .9, roughness: .3 });
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(.78, .03, 12, 96), brass), ringB = new THREE.Mesh(new THREE.TorusGeometry(.62, .022, 12, 96), brass);
  rig.add(core, crystal, halo, ringA, ringB); P(0x6cc8ff, 6, 7, 0, 4.6, -3);

  // Funken und Staub im Licht
  const N = 120, dust = new Float32Array(N * 3); for(let i = 0; i < N; i++){ dust[i * 3] = (r() - .5) * 6; dust[i * 3 + 1] = r() * 10; dust[i * 3 + 2] = 2 - r() * 16; }
  const dg = new THREE.BufferGeometry(); dg.setAttribute("position", new THREE.BufferAttribute(dust, 3));
  const motes = new THREE.Points(dg, new THREE.PointsMaterial({ map: gl, color: 0xffd9a0, size: .09, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); scene.add(motes);

  setTimeout(()=> opts?.redraw?.(), 0);
  let mx = 0, my = 0;
  return {
    resize(w, h, dpr){
      renderer.setPixelRatio(Math.min(dpr, 1.75)); renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.fov = w < h ? 66 : 52; camera.updateProjectionMatrix();
    },
    render(t, dt, still, s){
      if(s.near){ mx += (s.px - mx) * .04; my += (s.py - my) * .04; }
      const Tm = still ? 0 : t, sc = s.scroll;
      camera.position.set(Math.sin(Tm * .00009) * .4 + mx * .5, 1.6 - my * .2, 8);
      camera.lookAt(mx * .8, 5.2 + sc * 9 + (compact ? 3 : 0), -6);
      rig.position.y = 4.6 + Math.sin(Tm * .001) * .12;
      crystal.rotation.y = .6 + Tm * .0005; core.rotation.y = -Tm * .0009;
      ringA.rotation.set(1.15 + Tm * .0004, .5 + Tm * .0007, 0); ringB.rotation.set(-.8 - Tm * .0006, .3, Tm * .0005);
      glows.forEach((g)=>{ g.s.material.opacity = g.flick && !still ? (Math.sin(Tm * .02 + g.ph) > -.6 ? .55 : .15) : .55; });
      lanterns.forEach((l)=>{ l.s.material.opacity = .65 + Math.sin(Tm * .004 + l.ph) * .15; });
      haze.forEach((h)=>{ h.s.position.x = h.x + Math.sin(Tm * .00012 * h.sp + h.x) * 1.5; });
      if(!still){ for(let i = 0; i < N; i++){ dust[i * 3 + 1] += .004; if(dust[i * 3 + 1] > 10) dust[i * 3 + 1] = 0; } dg.attributes.position.needsUpdate = true; }
      renderer.render(scene, camera);
    },
    dispose(){ renderer.dispose(); for(const k in T) T[k].dispose(); gl.dispose(); hz.dispose(); scene.traverse((o)=>{ o.geometry?.dispose?.(); o.material?.dispose?.(); }); }
  };
}
