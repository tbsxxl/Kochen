#!/usr/bin/env node
// Ein Bauteil in allen Skins ansehen (Dez. 2026, 100er-Liste J94): öffnet <seite> in jedem der 23 Skins, fotografiert das erste sichtbare
// Element zu <selektor> (mit etwas Rand) und legt alle Aufnahmen beschriftet auf einen Kontaktbogen.
//   python3 -m http.server 8411 --directory _site &
//   node tools/skin-shot.js /rezepte/tiramisu/ ".jumpRow" [ausgabe.png] [--url http://localhost:8411] [--dark] [--click "#knopf"]
// --click tippt vorher etwas an (z. B. einen Reiter), --dark gilt für Standard. Fehlt das Element in einem Skin, steht dort „fehlt“.
const fs = require('fs');
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); }
catch { ({ chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright'))); }
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : null; };
const BASE = opt('--url') || 'http://localhost:8411';
const CLICK = opt('--click');
const DARK = args.includes('--dark') && args.splice(args.indexOf('--dark'), 1);
const [PAGE, SEL, OUT = 'skin-shot.png'] = args;
if (!PAGE || !SEL) { console.log('node tools/skin-shot.js <seite> <selektor> [ausgabe.png] [--url …] [--dark] [--click …]'); process.exit(2); }
const SKINS = ['standard', 'retro', 'terminal', 'diner', 'bauhaus', 'nordwall', 'zauberschule', 'jahr3000', 'zweistaedte', 'insel', 'akte', 'brigade',
  'boxengasse', 'bildband', 'wortwelt', 'blauraum', 'glasklar', 'tiefsee', 'formlabor', 'galerie', 'brandbrief', 'farbenlehre', 'bordeaux'];

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const shots = [];
  for (const sk of SKINS) {
    await page.goto(BASE + '/offline.json');
    await page.evaluate(([k, d]) => { localStorage.clear(); sessionStorage.setItem('kochbuch.ui.intro', '1'); if (k !== 'standard') localStorage.setItem('kochbuch.ui.skin', JSON.stringify(k)); if (d) localStorage.setItem('kochbuch.ui.theme', '"dark"'); }, [sk, !!DARK]);
    await page.goto(BASE + PAGE, { waitUntil: 'load' }); await page.waitForTimeout(1200);
    if (CLICK) { try { await page.click(CLICK, { timeout: 3000 }); await page.waitForTimeout(500); } catch { } }
    const el = await page.evaluateHandle((s) => [...document.querySelectorAll(s)].find((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden') || null, SEL);
    let png = null;
    if (await el.evaluate((e) => !!e)) {
      await el.evaluate((e) => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(250);
      const b = await el.evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
      const pad = 12, x = Math.max(0, b.x - pad), y = Math.max(0, b.y - pad);
      png = (await page.screenshot({ clip: { x, y, width: Math.min(390 - x, b.w + pad * 2), height: Math.min(844 - y, b.h + pad * 2) } })).toString('base64');
    }
    shots.push({ sk, png });
  }
  // Kontaktbogen im Browser zusammensetzen
  const html = `<body style="margin:0;background:#888;font:600 13px system-ui"><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;padding:10px">${shots.map((s) =>
    `<figure style="margin:0;background:#fff;border-radius:8px;overflow:hidden"><figcaption style="padding:6px 8px">${s.sk}</figcaption>${s.png ? `<img style="display:block;width:100%" src="data:image/png;base64,${s.png}">` : '<div style="padding:20px;color:#B3261E">fehlt</div>'}</figure>`).join('')}</div></body>`;
  const sheet = await browser.newPage({ viewport: { width: 1600, height: 800 } });
  await sheet.setContent(html, { waitUntil: 'load' });
  await sheet.screenshot({ path: OUT, fullPage: true });
  await browser.close();
  console.log(`${OUT}: ${shots.filter((s) => s.png).length} von ${SKINS.length} Skins, fehlt in: ${shots.filter((s) => !s.png).map((s) => s.sk).join(', ') || '–'}`);
})().catch((e) => { console.error(e); process.exit(1); });
