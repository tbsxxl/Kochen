#!/usr/bin/env node
// Stress-Prüfung (Dez. 2026, Besitzer: „Standard-Probleme von Apps – haben wir die auch?“): füttert die App mit Worst-Case-Daten
// und schaut, ob etwas bricht. Läuft gegen die gebaute Seite:
//
//   LANG=C.UTF-8 bundle exec jekyll build && python3 -m http.server 8411 --directory _site &
//   node tools/stress.js [http://localhost:8411]
//
// Daten: Emoji-Namen (Familien-Emoji = mehrere Zeichen), arabische Namen/Einträge (rechts nach links), ein Wort ohne Leerzeichen
// (300 Zeichen), Notizen und Listeneinträge mit 5.000 Wörtern. Größen: Falt-Handy außen (280 px), kleines iPhone, Querformat.
// Je Seite: keine JS-Fehler, kein waagrechtes Scrollen, kein Text rechts aus dem Bild. Dazu: Kochmodus im Querformat und nach
// dem Drehen, abgelehnte Kamera/Mikrofon/Mitteilungen.
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); }
catch { ({ chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright'))); }

const BASE = (process.argv[2] || 'http://localhost:8411').replace(/\/$/, '');
const RECIPE = '/rezepte/tiramisu/';
const WORDS = Array.from({ length: 5000 }, (_, i) => ['Sahne', 'vorsichtig', 'unterheben', 'und', 'kalt', 'stellen'][i % 6]).join(' ');
const EMOJI = '👨‍👩‍👧‍👦 Tobi 🍝🔥😀👩🏽‍🍳 der Große';
const ARAB = 'محمد عبد الرحمن';
const NOSPACE = 'Supercalifragilistic'.repeat(15);
const PAGES = process.env.ONLY ? [process.env.ONLY] : ['/', '/rezeptindex/', '/wochenplan/', '/shopping/', '/kuehltruhe/', '/gewuerzschrank/', '/konto/', '/menues/', '/rueckblick/', RECIPE];
const SIZES = [
  { name: 'Falt-Handy 280', viewport: { width: 280, height: 653 } },
  { name: 'iPhone SE', viewport: { width: 375, height: 667 } },
  { name: 'quer', viewport: { width: 844, height: 390 } }
];

function seed(d) {
  try {
    if (localStorage.getItem('kochbuch.stressTest')) return;
    localStorage.setItem('kochbuch.stressTest', '1');
    sessionStorage.setItem('kochbuch.ui.intro', '1');
    const k = (o) => { const t = new Date(Date.now() + o * 864e5); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); };
    localStorage.setItem('kochbuch.profile', JSON.stringify({ name: d.EMOJI, uid: 'stress', role: 'member', household: { id: 'h', members: [d.EMOJI, d.ARAB, d.NOSPACE] } }));
    localStorage.setItem('kochbuch.shopping', JSON.stringify([
      { id: 's1', item: d.WORDS, qty: 1, unit: '', checked: false },
      { id: 's2', item: d.NOSPACE, qty: 2, unit: 'Stück', checked: false, note: d.ARAB },
      { id: 's3', item: 'حليب', qty: 2, unit: 'l', checked: false },
      { id: 's4', item: d.EMOJI, qty: 1, unit: '', checked: true, doneAt: Date.now() }]));
    localStorage.setItem('kochbuch.plan', JSON.stringify({
      [k(0)]: [{ id: d.RECIPE, servings: 2, cook: d.EMOJI }, { id: 'note', note: d.WORDS }],
      [k(1)]: [{ id: 'note', note: d.ARAB + ' ' + d.NOSPACE }]
    }));
    localStorage.setItem('kochbuch.notes', JSON.stringify({ [d.RECIPE]: { n: d.WORDS + ' ' + d.NOSPACE + ' ' + d.ARAB, r: 5, u: Date.now(), tw: { i0: d.NOSPACE, s0: d.WORDS.slice(0, 4000) } } }));
    localStorage.setItem('kochbuch.hhnotes', JSON.stringify({ [d.RECIPE]: { [d.ARAB]: { r: 4, n: d.WORDS.slice(0, 3000), u: Date.now() }, [d.EMOJI]: { r: 5, n: d.NOSPACE, u: Date.now() } } }));
    localStorage.setItem('kochbuch.wishes', JSON.stringify({ [d.RECIPE]: { by: d.EMOJI, u: Date.now(), votes: [d.ARAB, d.NOSPACE] } }));
    localStorage.setItem('kochbuch.menus', JSON.stringify({ m1: { name: d.NOSPACE + ' ' + d.EMOJI, guests: 40, date: k(3), items: [{ id: d.RECIPE, course: 'Dessert' }], u: Date.now() } }));
    localStorage.setItem('kochbuch.pantry', JSON.stringify({ [d.NOSPACE.toLowerCase()]: { name: d.NOSPACE, qty: 99999, unit: 'g' }, ['حليب']: { name: 'حليب', qty: 2, unit: 'l' } }));
    localStorage.setItem('kochbuch.collections', JSON.stringify({ c1: { name: d.EMOJI + ' ' + d.NOSPACE, ids: [d.RECIPE] } }));
    localStorage.setItem('kochbuch.stats', JSON.stringify({ [d.RECIPE]: { favorite: true, favoriteAt: k(-1), cooked: 3, lastCooked: k(-2), history: [k(-2)] } }));
  } catch (e) { console.error(e); }
}

(async () => {
  const problems = [];
  const browser = await chromium.launch();
  for (const size of SIZES) {
    const ctx = await browser.newContext({ viewport: size.viewport, isMobile: size.viewport.width < 600, hasTouch: true, deviceScaleFactor: 1, permissions: [] });
    await ctx.addInitScript(seed, { WORDS, EMOJI, ARAB, NOSPACE, RECIPE });
    await ctx.route('**/api/**', (r) => r.fulfill({ status: 503, body: '{"ok":false}', contentType: 'application/json' }));
    const page = await ctx.newPage();
    let current = '';
    const bad = (m) => problems.push(`[${size.name}] ${current}: ${m}`);
    page.on('pageerror', (e) => bad('JS-Fehler: ' + String(e.message).slice(0, 160)));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|503|net::ERR/.test(m.text())) bad('Konsole: ' + m.text().slice(0, 160)); });
    const check = async () => {
      const r = await page.evaluate(() => {
        const vw = innerWidth, out = [];
        if (document.scrollingElement.scrollWidth > vw + 1) out.push(`Seite scrollt waagrecht (${document.scrollingElement.scrollWidth} > ${vw})`);
        const seen = new Set();
        for (const el of document.querySelectorAll('body *')) {
          if (el.childElementCount || !el.textContent.trim() || !el.offsetParent) continue;
          if (el.closest('.hScroll, .chipRow, .filterRow, [data-scroll-x], .azBar, .cookOverlay:not(.open), dialog:not([open]), .sheet:not(.open)')) continue;
          let p = el, clipped = false;
          while ((p = p.parentElement) && p !== document.body && p !== document.documentElement) { const cs = getComputedStyle(p); if (/(auto|scroll|hidden|clip)/.test(cs.overflowX)) { clipped = true; break; } }
          if (clipped) continue;
          const b = el.getBoundingClientRect();
          if (b.width && b.right > vw + 2) { const key = (el.className || el.tagName) + ''; if (!seen.has(key)) { seen.add(key); out.push(`ragt rechts heraus: ${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} in ${el.parentElement.className.split(' ')[0]}/${el.parentElement.parentElement.className.split(' ')[0]} „${el.textContent.trim().slice(0, 30)}“ (${Math.round(b.right)} > ${vw})`); } }
          if (out.length > 8) break;
        }
        return out;
      });
      r.forEach(bad);
    };
    for (const p of PAGES) {
      current = p;
      try { await page.goto(BASE + p, { waitUntil: 'load', timeout: 30000 }); await page.waitForTimeout(700); await check(); }
      catch (e) { bad('lädt nicht: ' + e.message.slice(0, 120)); }
    }
    // Kochmodus öffnen, drehen, Kamera/Mikrofon ablehnen
    current = RECIPE + ' Kochmodus';
    try {
      await page.goto(BASE + RECIPE, { waitUntil: 'load' }); await page.waitForTimeout(500);
      await page.click('#cookingModeQuick'); await page.waitForTimeout(700);
      const prep = await page.$('[data-prep-go], #prepGo'); if (prep) { await prep.click().catch(() => {}); await page.waitForTimeout(300); }
      await check();
      await page.setViewportSize({ width: size.viewport.height, height: size.viewport.width }); await page.waitForTimeout(500);
      current = RECIPE + ' Kochmodus gedreht'; await check();
      await page.setViewportSize(size.viewport); await page.waitForTimeout(300);
      for (const sel of ['#cookWave', '#cookVoice', '#cookSpeak']) {
        const b = await page.$(sel);
        if (b && await b.isVisible()) { current = RECIPE + ' ' + sel + ' (Recht abgelehnt)'; await b.click().catch(() => {}); await page.waitForTimeout(900); await check(); }
      }
    } catch (e) { bad('Kochmodus: ' + e.message.slice(0, 140)); }
    await ctx.close();
  }
  await browser.close();
  if (problems.length) { console.log(problems.join('\n')); console.log(`\n✗ ${problems.length} Funde`); process.exit(1); }
  console.log('OK: keine Funde');
})();
