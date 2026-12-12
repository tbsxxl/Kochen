// Bleiglas-Fenster für die Zauberschule-Halle (Dez. 2026): Lanzettfenster und Rosette als Canvas-Texturen, gezeichnet mit dem
// Glasmaler-Kern aus Lemo-Opuscar (stained-glass.js, MIT): Glasstücke mit Schlieren und dunkleren Rändern, Bleiruten, Lötpunkte,
// Rundbilder mit goldenem Stern. Motive bewusst neutral (Sterne, Ranken, Kelch) – keine Figuren aus Büchern oder Filmen.
import { COL, Pass, smooth, circle, voronoi, seedsIn, softPoly, mulberry, hash } from "./stained-glass.js";

const canvas = (w, h)=>{ const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };

// Spitzbogen (gleichseitig) in Pixeln: Breite w, unten bei h, Spitze oben
function lancet(w, h, inset = 0){
  const x0 = inset, x1 = w - inset, R = w - inset * 2, spr = w * Math.sqrt(3) / 2;
  const p = new Path2D(); p.moveTo(x0, h - inset); p.lineTo(x0, spr);
  const th = Math.acos(((x1 - x0) / 2) / R);
  p.arc(x1, spr, R, Math.PI, Math.PI + th); p.arc(x0, spr, R, -th, 0);
  p.lineTo(x1, h - inset); p.closePath(); return p;
}
function star(P, x, y, r, id, rays = 8){
  for(let k = 0; k < rays; k++){
    const a = k / rays * Math.PI * 2 - Math.PI / 2, a0 = a - Math.PI / rays * .8, a1 = a + Math.PI / rays * .8, r1 = r * (k % 2 ? 1.55 : 1.95);
    P.piece(smooth([[x + Math.cos(a0) * r, y + Math.sin(a0) * r, 1], [x + Math.cos(a) * r1, y + Math.sin(a) * r1, 1], [x + Math.cos(a1) * r, y + Math.sin(a1) * r, 1]]), k % 2 ? COL.gold2 : COL.gold, { id: id + k, lead: 3, mat: false, edge: 4 });
  }
  P.piece(circle(x, y, r), COL.amber, { id: id + 20, lead: 4, matW: 6, edge: 5 });
}
function goblet(P, x, y, s, id){   // kleiner goldener Kelch im unteren Rundbild
  P.piece(smooth([[x - 22 * s, y - 26 * s, 1], [x + 22 * s, y - 26 * s, 1], [x + 16 * s, y - 2 * s], [x + 4 * s, y + 6 * s, 1], [x - 4 * s, y + 6 * s, 1], [x - 16 * s, y - 2 * s]]), COL.gold2, { id, lead: 3.5, matW: 6, edge: 4 });
  P.piece(smooth([[x - 3 * s, y + 6 * s, 1], [x + 3 * s, y + 6 * s, 1], [x + 3 * s, y + 20 * s, 1], [x + 14 * s, y + 26 * s, 1], [x - 14 * s, y + 26 * s, 1], [x - 3 * s, y + 20 * s, 1]]), COL.gold, { id: id + 1, lead: 3.5, mat: false, edge: 4 });
}
function roundel(P, cx, cy, r, sky, id){
  P.piece(circle(cx, cy, r + 10), COL.ruby, { id, lead: 5, mat: false, edge: 5 });
  for(let k = 0; k < 14; k++){ const a = k / 14 * Math.PI * 2; P.piece(circle(cx + Math.cos(a) * (r + 5), cy + Math.sin(a) * (r + 5), 3.4), COL.white, { id: id + 1 + k, lead: 2.2, mat: false, edge: 2 }); }
  P.piece(circle(cx, cy, r), sky, { id: id + 20, lead: 5, matW: 12 });
}

// Lanzettfenster: Rand (Rubin + weißer Streifen), Mosaik aus Glasstücken, zwei Rundbilder, Windeisen
export function lancetTexture(seed = 1){
  const W = 256, H = 800, g = canvas(W, H), s = canvas(W, H), P = new Pass(g.getContext("2d"), s.getContext("2d"));
  const outer = lancet(W, H, 4), mid = lancet(W, H, 18), inner = lancet(W, H, 28);
  const gc = g.getContext("2d"), sc = s.getContext("2d");
  gc.save(); sc.save(); gc.clip(outer); sc.clip(outer);
  P.piece(outer, COL.ruby, { id: 900 + seed, lead: 6, mat: false, edge: 5 });
  P.piece(mid, COL.white, { id: 910 + seed, lead: 5, mat: false, edge: 4 });
  P.save(); gc.clip(inner); sc.clip(inner);
  const rnd = mulberry(seed * 7919), box = [28, 28, W - 28, H - 28];
  const cells = voronoi(seedsIn(box, 46, rnd), box);
  const pal = [COL.cobalt, COL.deepblue, COL.blue2, COL.cobalt, COL.purple2, COL.teal, COL.deepblue, COL.green2];
  cells.forEach((c, k)=> P.piece(softPoly(c.pts, .2), pal[Math.floor(hash(seed * 31 + k) * pal.length)], { id: 1000 + seed * 100 + k, lead: 4, mat: false, edge: 6 }));
  roundel(P, W / 2, 300, 58, COL.deepblue, 3000 + seed * 50); star(P, W / 2, 300, 18, 3030 + seed * 50);
  roundel(P, W / 2, 580, 50, COL.purple, 3100 + seed * 50); goblet(P, W / 2, 576, 1.1, 3130 + seed * 50);
  P.restore();
  P.lead(inner, 6);
  [460, 700, 180].forEach((y)=> P.surf(smooth([[0, y - 3, 1], [W, y - 3, 1], [W, y + 3, 1], [0, y + 3, 1]]), "#18191c"));
  gc.restore(); sc.restore();
  gc.drawImage(s, 0, 0);
  return g;
}

// Rosette: zwölf Blütenblätter (Rubin/Kobalt), innerer Goldkranz, Stern in der Mitte, Bleiruten und Maßwerk-Speichen
export function roseTexture(){
  const N = 512, g = canvas(N, N), s = canvas(N, N), P = new Pass(g.getContext("2d"), s.getContext("2d")), c = N / 2, R = N / 2 - 6;
  const gc = g.getContext("2d"), sc = s.getContext("2d");
  gc.save(); sc.save(); const disc = circle(c, c, R); gc.clip(disc); sc.clip(disc);
  P.piece(disc, COL.deepblue, { id: 5000, lead: 8, matW: 18 });
  for(let k = 0; k < 12; k++){
    const a = k / 12 * Math.PI * 2, a0 = a - .2, a1 = a + .2, r0 = R * .34, r1 = R * .96;
    const petal = smooth([[c + Math.cos(a0) * r0, c + Math.sin(a0) * r0, 1], [c + Math.cos(a - .24) * R * .7, c + Math.sin(a - .24) * R * .7], [c + Math.cos(a) * r1, c + Math.sin(a) * r1, 1], [c + Math.cos(a + .24) * R * .7, c + Math.sin(a + .24) * R * .7], [c + Math.cos(a1) * r0, c + Math.sin(a1) * r0, 1]]);
    P.piece(petal, k % 2 ? COL.ruby : COL.cobalt, { id: 5010 + k, lead: 6, matW: 10 });
    P.piece(circle(c + Math.cos(a) * R * .64, c + Math.sin(a) * R * .64, R * .07), COL.gold, { id: 5040 + k, lead: 4, mat: false, edge: 4 });
    const b = a + Math.PI / 12; P.piece(circle(c + Math.cos(b) * R * .86, c + Math.sin(b) * R * .86, R * .05), COL.white, { id: 5060 + k, lead: 3, mat: false, edge: 3 });
  }
  P.piece(circle(c, c, R * .33), COL.purple2, { id: 5100, lead: 6, matW: 10 });
  star(P, c, c, R * .12, 5110, 12);
  sc.fillStyle = "#1a1612";
  for(let k = 0; k < 12; k++){ const a = k / 12 * Math.PI * 2 + Math.PI / 12; sc.save(); sc.translate(c, c); sc.rotate(a); sc.fillRect(R * .34, -4, R * .62, 8); sc.restore(); }
  P.lead(circle(c, c, R * .34), 9); P.lead(circle(c, c, R - 2), 12);
  gc.restore(); sc.restore();
  gc.drawImage(s, 0, 0);
  return g;
}

// Lichtstrahl durch ein Fenster: weicher Verlauf (oben hell, unten aus, Ränder weich) für additive Flächen
export function shaftTexture(){
  const W = 64, H = 256, g = canvas(W, H), x = g.getContext("2d");
  const v = x.createLinearGradient(0, 0, 0, H); v.addColorStop(0, "rgba(255,255,255,.9)"); v.addColorStop(.6, "rgba(255,255,255,.35)"); v.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = v; x.fillRect(0, 0, W, H);
  x.globalCompositeOperation = "destination-in";
  const h = x.createLinearGradient(0, 0, W, 0); h.addColorStop(0, "rgba(0,0,0,0)"); h.addColorStop(.3, "rgba(0,0,0,1)"); h.addColorStop(.7, "rgba(0,0,0,1)"); h.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = h; x.fillRect(0, 0, W, H);
  return g;
}
