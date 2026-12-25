// Gemalte Texturen für die selbst gebauten 3D-Köpfe der Serien-Skins (Dez. 2026, Besitzer: „ganz in 3D, keine Fotos“). Statt Fotos oder
// Filtern bekommt jede Fläche beim Start eine auf Leinwand gemalte Textur: Grundton + viele kurze Pinselstriche in Nachbartönen.
import * as THREE from "../vendor/three/three.module.min.js";

export const TAU = Math.PI * 2;
export const rng = (seed)=>{ let s = seed; return ()=>{ s = (s * 9301 + 49297) % 233280; return s / 233280; }; };

// base: Farbe, spread: Helligkeitsstreuung der Striche, seed, o: { size, strokes, len, wide, extra(g, S, r) }
export function painted(base, spread, seed, o){
  o = o || {};
  const S = o.size || 256, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d"), r = rng(seed);
  const col = new THREE.Color(base), hsl = {}; col.getHSL(hsl);
  g.fillStyle = col.getStyle(); g.fillRect(0, 0, S, S);
  const n = o.strokes || 900, len = o.len || 22, wide = o.wide || 4;
  for(let i = 0; i < n; i++){
    const k = new THREE.Color().setHSL(hsl.h + (r() - .5) * .05, Math.min(1, hsl.s * (.75 + r() * .5)), Math.max(0, Math.min(1, hsl.l + (r() - .5) * spread)));
    g.save(); g.translate(r() * S, r() * S); g.rotate(o.angle != null ? o.angle + (r() - .5) * .5 : (r() - .5) * 1.2); g.globalAlpha = .16 + r() * .32; g.fillStyle = k.getStyle();
    g.beginPath(); g.ellipse(0, 0, 4 + r() * len, 1 + r() * wide, 0, 0, TAU); g.fill(); g.restore();
  }
  g.globalAlpha = 1;
  if(o.extra) o.extra(g, S, r);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}

export function glowTex(inner, outer, n){
  const S = n || 64, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d"), q = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  q.addColorStop(0, inner); q.addColorStop(1, outer); g.fillStyle = q; g.fillRect(0, 0, S, S); return new THREE.CanvasTexture(c);
}

// senkrechter Farbverlauf (Himmel); stops = [[0, "#..."], [1, "#..."]]
export function gradient(stops, extra){
  const c = document.createElement("canvas"); c.width = 16; c.height = 512; const g = c.getContext("2d"), q = g.createLinearGradient(0, 0, 0, 512);
  stops.forEach(([p, col])=> q.addColorStop(p, col)); g.fillStyle = q; g.fillRect(0, 0, 16, 512);
  if(extra) extra(g);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// gemalte Wolke: weiche Wülste mit hellem Saum oben (für Sprites)
export function cloudTex(body, rim, seed){
  const W = 512, H = 256, c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d"), r = rng(seed || 3);
  for(let i = 0; i < 26; i++){
    const x = 70 + r() * 370, y = 120 + (r() - .5) * 50, rad = 30 + r() * 60, q = g.createRadialGradient(x, y - rad * .3, rad * .1, x, y, rad);
    q.addColorStop(0, rim); q.addColorStop(.55, body); q.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = q; g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// gemeinsame Bühne: Startseite oben eine Bühne (CSS rückt den Text darunter), Seitenköpfe = ganze Leinwand
export function stage(camera, w, h, compact, fov0){
  const stageTop = compact ? 0 : 240, stageH = compact ? h : Math.min(innerHeight * .46, 400);
  camera.aspect = w / h; camera.fov = 2 * Math.atan(Math.tan(fov0 * Math.PI / 360) * h / stageH) * 180 / Math.PI;
  camera.setViewOffset(w, h, 0, h / 2 - (stageTop + stageH / 2), w, h); camera.updateProjectionMatrix();
}
