#!/usr/bin/env node
// Layout-Prüfung (Dez. 2026): fängt die Fehler, die nur mit echtem langem Text oder auf kleinen Bildschirmen auftreten –
// z. B. eine Querkarte, die eine lange Infozeile breiter zieht, oder ein Blatt, dessen Hauptknopf unter dem Bildschirm liegt.
//
//   LANG=C.UTF-8 bundle exec jekyll build
//   python3 -m http.server 8411 --directory _site &
//   node tools/layout.js [http://localhost:8411]
//
// Zwei Größen: kleines iPhone (375 × 667) und dasselbe mit 200 % Schrift (alles ist in rem).
// Je Seite: kein waagrechtes Scrollen der ganzen Seite, Querkarten einer Reihe gleich breit, nichts ragt rechts aus dem Bild.
// Je Blatt: liegt ganz im Bild, Hauptknopf (`.btn.action`) ist ohne Scrollen sichtbar und nicht von der Tab-Leiste verdeckt.
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); }
catch { ({ chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright'))); }

const BASE = (process.argv[2] || 'http://localhost:8411').replace(/\/$/, '');
const RECIPE = '/rezepte/spareribs-spirale/';        // lange Zutatenliste mit Abschnitt
const LONG = '/rezepte/tiramisu/';                    // lange Infozeile („ca. 30 Min + 2 Std kühlen“)

const PAGES = ['/', '/rezeptindex/', '/kategorien/', '/wochenplan/', '/shopping/', '/kuehltruhe/', '/gewuerzschrank/', '/saison/', '/konto/', '/rueckblick/', '/zusammen-kochen/?r=/rezepte/spareribs-spirale/,/rezepte/tiramisu/', '/menues/', RECIPE];

// Blätter: Seite, Schritte zum Öffnen, Blatt
const SHEETS = [
  { page: RECIPE, open: ['#addToShopping'], sheet: '#pantrySheet', main: '#pantryAdd' },
  { page: RECIPE, open: ['#recipeSegWrap >> text=Zubereitung', '#twAdd'], sheet: '#twSheet', main: '#twSave' },
  { page: RECIPE, open: ['#nutriLine'], sheet: '#nutriSheet' },
  { page: RECIPE, open: ['#planQuick'], sheet: '#planSheet' },
  { page: RECIPE, open: ['#recipeMoreBtn'], sheet: '#recipeSheet' },
  { page: RECIPE, open: ['#recipeMoreBtn', '#sheetColBtn'], sheet: '#colSheet', main: '#colDone' },
  { page: RECIPE, open: ['#recipeMoreBtn', '#sheetFreezerBtn'], sheet: '#freezerSheet' },
  { page: '/', open: ['#moreBtn'], sheet: '#sheet' },
  { page: '/', open: ['#moreBtn', '#skinRow'], sheet: '#skinSheet' },
  { page: '/rezeptindex/', open: ['#catBtn'], sheet: '#catSheet' },
  { page: '/wochenplan/', open: ['[data-add]'], sheet: '#pickSheet' },
  { page: '/shopping/', open: ['@longpress #shopList .uRow'], sheet: '#shopItemSheet' },
  { page: '/shopping/', open: ['#shopModeBtn', '#shopOrderBtn'], sheet: '#shopOrderSheet', main: '#shopOrderDone' },
  { page: '/rezeptindex/', open: ['#avoidBtn'], sheet: '#avoidSheet', main: '#avoidDone' },
  { page: '/zusammen-kochen/?r=/rezepte/spareribs-spirale/,/rezepte/tiramisu/', open: ['#tgAdd'], sheet: '#tgPickSheet' },
  { page: '/menues/', open: ['#mnNew', '#mnAdd'], sheet: '#mnPickSheet' },
  { page: '/wochenplan/', open: ['#weekToShopping'], sheet: '#shopDaysSheet', main: '#shopDaysGo' },
  { page: '/wochenplan/', open: ['#weekNext', '#weekOptsBtn'], sheet: '#weekOptsSheet', main: '#weekOptsDone' },
  { page: '/', open: ['#moreBtn', '#quickTimerRow'], sheet: '#quickTimerSheet', main: '#quickTimerGo' },
  { page: '/', open: ['[data-quick-timer]'], sheet: '#quickTimerSheet', main: '#quickTimerGo' }
];

(async () => {
  const problems = [];
  const browser = await chromium.launch();
  for (const big of [false, true]) {
    const tag = big ? '200 %' : '100 %';
    const ctx = await browser.newContext({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    await ctx.addInitScript(([big, longId]) => {
      try{
        sessionStorage.setItem('kochbuch.ui.intro', '1');
        if (!localStorage.getItem('kochbuch.layoutTest')) {
          localStorage.setItem('kochbuch.layoutTest', '1');
          // Favoriten mit langer Infozeile neben kurzer, Einkaufsliste mit sehr langem Artikel
          localStorage.setItem('kochbuch.stats', JSON.stringify({ [longId]: { favorite: true, favoriteAt: '2026-12-02' }, '/rezepte/fish/': { favorite: true, favoriteAt: '2026-12-01' } }));
          localStorage.setItem('kochbuch.shopping', JSON.stringify([
            { id: 'l1', item: 'Neutrales hoch erhitzbares Pflanzenöl zum Frittieren (z. B. Erdnussöl oder Rapsöl)', qty: 1.5, unit: 'l', checked: false },
            { id: 'l2', item: 'Milch', qty: 1, unit: 'l', checked: false }]));
          { const k = (o) => { const d = new Date(Date.now() + o * 864e5); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
            localStorage.setItem('kochbuch.plan', JSON.stringify({ [k(0)]: [{ id: longId, servings: 2 }], [k(1)]: [{ id: '/rezepte/fish/', servings: 2 }] })); }
          localStorage.setItem('kochbuch.freezer', JSON.stringify({ [longId]: { count: 2, t: Date.now() } }));
        }
      }catch{}
      if (big) document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '200%'; });
    }, [big, LONG]);
    const page = await ctx.newPage();
    let current = '';
    const bad = (msg) => problems.push(`[${tag}] ${current}: ${msg}`);
    const go = async (p) => { current = p; await page.goto(BASE + p, { waitUntil: 'load' }); await page.waitForTimeout(400); };

    // ---------- Seiten ----------
    for (const p of PAGES) {
      await go(p);
      const r = await page.evaluate(() => {
        const vw = innerWidth, out = [];
        const doc = document.scrollingElement;
        if (doc.scrollWidth > vw + 1) out.push(`Seite scrollt waagrecht (${doc.scrollWidth} > ${vw})`);
        // Querkarten-Reihen: alle Karten gleich breit
        document.querySelectorAll('.hScroll').forEach((row, i) => {
          const w = [...row.children].filter(c => c.classList.contains('hCard') && c.offsetParent).map(c => Math.round(c.getBoundingClientRect().width));
          if (w.length > 1 && Math.max(...w) - Math.min(...w) > 2) out.push(`Querkarten ungleich breit in Reihe ${i + 1}: ${w.join(', ')} px`);
        });
        // sichtbarer Text, der rechts aus dem Bild ragt (außer in waagrecht scrollenden Reihen)
        const seen = new Set();
        for (const el of document.querySelectorAll('main *, .pageContent *')) {
          if (!el.childElementCount && el.textContent.trim() && el.offsetParent) {
            if (el.closest('.hScroll, .chipRow, .filterRow, [data-scroll-x], .tabBar, .sheet, .cookOverlay, .skinScene, .srOnly, [aria-hidden="true"]')) continue;
            const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.opacity === '0') continue;
            let sx = false; for (let a = el.parentElement; a; a = a.parentElement) { const o = getComputedStyle(a).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'clip') { sx = true; break; } }
            if (sx) continue;
            const b = el.getBoundingClientRect();
            if (b.width && b.right > vw + 2) { const t = el.textContent.trim().slice(0, 40); if (!seen.has(t)) { seen.add(t); out.push(`ragt rechts heraus (${Math.round(b.right)} px): „${t}“`); } }
          }
          if (seen.size > 4) break;
        }
        return out;
      });
      r.forEach(bad);
    }

    // ---------- Blätter ----------
    for (const s of SHEETS) {
      await go(s.page);
      try {
        for (const step of s.open) {
          if (step.startsWith('@longpress ')) {
            const el = page.locator(step.slice(11)).first();
            const b = await el.boundingBox(); if (!b) throw new Error('nicht gefunden: ' + step);
            await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
            await el.dispatchEvent('contextmenu');
          } else {
            const el = page.locator(step).first();
            await el.scrollIntoViewIfNeeded();
            await el.click({ timeout: 3000 });
          }
          await page.waitForTimeout(600);
        }
      } catch (e) { bad(`${s.sheet} ließ sich nicht öffnen (${e.message.split('\n')[0]})`); continue; }
      const r = await page.evaluate(([sel, mainSel]) => {
        const out = [], sh = document.querySelector(sel);
        if (!sh || !sh.classList.contains('open')) return [`${sel} ist nicht offen`];
        const vh = innerHeight, vw = innerWidth, b = sh.getBoundingClientRect();
        if (b.top < -1) out.push(`${sel} ragt oben aus dem Bild (top ${Math.round(b.top)})`);
        if (b.bottom > vh + 1) out.push(`${sel} ragt unten aus dem Bild (${Math.round(b.bottom)} > ${vh})`);
        if (b.right > vw + 1) out.push(`${sel} ragt rechts aus dem Bild`);
        const mains = mainSel ? [document.querySelector(mainSel)] : [...sh.querySelectorAll('.btn.action')].filter(x => x.offsetParent);
        mains.filter(Boolean).forEach(m => {
          const mb = m.getBoundingClientRect();
          const name = (m.textContent || m.getAttribute('aria-label') || '').trim().slice(0, 30);
          if (mb.bottom > Math.min(vh, b.bottom) + 1 || mb.top < b.top) out.push(`${sel}: Hauptknopf „${name}“ liegt außerhalb des sichtbaren Blatts (${Math.round(mb.top)}–${Math.round(mb.bottom)}, Blatt bis ${Math.round(Math.min(vh, b.bottom))})`);
          else {
            const hit = document.elementFromPoint(mb.left + mb.width / 2, mb.top + mb.height / 2);
            if (hit && !m.contains(hit)) out.push(`${sel}: Hauptknopf „${name}“ ist verdeckt von ${hit.className || hit.tagName}`);
          }
          if (mb.height < 43) out.push(`${sel}: Hauptknopf „${name}“ nur ${Math.round(mb.height)} px hoch`);
        });
        return out;
      }, [s.sheet, s.main]);
      r.forEach(bad);
    }
    await ctx.close();
  }
  await browser.close();
  if (problems.length) { console.log(problems.join('\n')); console.log(`\n${problems.length} Layout-Probleme.`); process.exit(1); }
  console.log(`OK: ${PAGES.length} Seiten und ${SHEETS.length} Blätter in 100 % und 200 % Schrift geprüft.`);
})();
