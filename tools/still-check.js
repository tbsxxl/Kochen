#!/usr/bin/env node
// „Bewegung reduzieren“ auch für 3D und Leinwände (Dez. 2026, 100er-Liste I90): öffnet die Startseite jedes Skins mit reducedMotion
// und echter (Software-)Grafik, wartet bis alles gezeichnet ist und vergleicht jede sichtbare Leinwand zweimal im Abstand von 1,5 s.
// Ändert sich ein Bild, bewegt sich dort noch etwas.
//   python3 -m http.server 8411 --directory _site &   node tools/still-check.js [http://localhost:8411] [skin,skin]
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); }
catch { ({ chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright'))); }
const BASE = process.argv.slice(2).find(a => /^https?:/.test(a)) || 'http://localhost:8411';
const ONLY = (process.argv.slice(2).find(a => !/^https?:/.test(a)) || '').split(',').filter(Boolean);
const SKINS = ['standard', 'retro', 'terminal', 'diner', 'bauhaus', 'nordwall', 'zauberschule', 'jahr3000', 'zweistaedte', 'insel', 'akte', 'brigade',
  'boxengasse', 'bildband', 'wortwelt', 'blauraum', 'glasklar', 'tiefsee', 'formlabor', 'galerie', 'brandbrief', 'farbenlehre', 'bordeaux'].filter(s => !ONLY.length || ONLY.includes(s));
const PAGES = ['/', '/rezeptindex/'];

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const bad = []; let checked = 0;
  for (const sk of SKINS) for (const p of PAGES) {
    await page.goto(BASE + '/offline.json');
    await page.evaluate((k) => { localStorage.clear(); sessionStorage.setItem('kochbuch.ui.intro', '1'); if (k !== 'standard') localStorage.setItem('kochbuch.ui.skin', JSON.stringify(k)); localStorage.setItem('kochbuch.ui.cineForce', '1'); }, sk);
    await page.goto(BASE + p, { waitUntil: 'load' });
    await page.waitForTimeout(4000);                                     // Modelle/Texturen laden, erstes Bild
    // auch die Schlussseite (Blätter) ansehen: einmal ganz nach unten und zurück
    const shots = async () => {
      const boxes = await page.evaluate(() => [...document.querySelectorAll('canvas')].map((c) => { const r = c.getBoundingClientRect(); const cs = getComputedStyle(c);
        return r.width > 20 && r.height > 20 && r.bottom > 0 && r.top < innerHeight && cs.visibility !== 'hidden' && +cs.opacity > 0 ? { x: Math.max(0, r.left), y: Math.max(0, r.top), w: Math.min(innerWidth, r.right) - Math.max(0, r.left), h: Math.min(innerHeight, r.bottom) - Math.max(0, r.top), id: c.className || c.id || 'canvas' } : null; }).filter(Boolean));
      const out = [];
      for (const b of boxes) out.push([b.id, await page.screenshot({ clip: { x: b.x, y: b.y, width: b.w, height: b.h } })]);
      return out;
    };
    for (const pos of ['top', 'bottom']) {
      if (pos === 'bottom') { await page.evaluate(() => scrollTo(0, document.body.scrollHeight)); await page.waitForTimeout(1500); }
      const a = await shots(); await page.waitForTimeout(1500); const b = await shots();
      a.forEach(([id, buf], i) => { checked++; if (!b[i] || !buf.equals(b[i][1])) bad.push(`${sk} ${p} (${pos}): Leinwand „${id}“ bewegt sich bei „Bewegung reduzieren“`); });
    }
  }
  await browser.close();
  console.log(bad.length ? bad.join('\n') : 'OK');
  console.log(`${SKINS.length} Skins × ${PAGES.length} Seiten, ${checked} Leinwand-Ansichten verglichen, ${bad.length} in Bewegung.`);
  process.exit(bad.length ? 1 : 0);
})();
