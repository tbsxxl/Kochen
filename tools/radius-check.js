#!/usr/bin/env node
// Verschachtelte Rundungen (Dez. 2026, Reel-Detail 1): liegt eine gerundete Fläche nahe in der Ecke einer gerundeten Fläche, soll
// innerer Radius = äußerer Radius − Abstand sein – sonst wirkt der Rand ungleichmäßig (innen zu rund oder zu eckig).
// Kapseln (Radius = halbe Höhe) sind ausgenommen, ebenso Symbol-Kacheln in Listen (ALLOW). Standard-Look, Seiten + offene Blätter.
//   python3 -m http.server 8411 --directory _site &   node tools/radius-check.js [http://localhost:8411]
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); }
catch { ({ chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright'))); }
const BASE = process.argv[2] || 'http://localhost:8411';
const PAGES = ['/', '/rezeptindex/', '/wochenplan/', '/shopping/', '/kategorien/', '/rezepte/tiramisu/', '/kuehltruhe/', '/gewuerzschrank/', '/menues/', '/was-koche-ich/',
  '/kategorien/#moreBtn', '/rezepte/tiramisu/#planQuick', '/rezepte/tiramisu/#recipeMoreBtn', '/wochenplan/#weekOptsBtn', '/rezepte/tiramisu/#cookingModeQuick'];
const ALLOW = ['.uLead'];
const TOL = 4;   // px

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const bad = new Map();
  for (const u of PAGES) {
    const [p, btn] = u.split('#');
    await page.goto(BASE + p); await page.waitForTimeout(400);
    if (btn) { await page.click('#' + btn).catch(() => {}); await page.waitForTimeout(600); }
    const r = await page.evaluate(([ALLOW, TOL]) => {
      const res = [], rad = (e) => parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0;
      const name = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + ((e.getAttribute('class') || '').trim() ? '.' + e.getAttribute('class').trim().split(/\s+/).slice(0, 2).join('.') : '');
      const shows = (e) => { const c = getComputedStyle(e); return c.backgroundColor !== 'rgba(0, 0, 0, 0)' || c.backgroundImage !== 'none' || parseFloat(c.borderTopWidth) > 0 || c.boxShadow !== 'none'; };
      for (const e of document.querySelectorAll('body *')) {
        if (ALLOW.some((a) => e.matches(a))) continue;
        const rc = rad(e); if (rc < 2) continue;
        const br = e.getBoundingClientRect(); if (br.width < 20 || br.height < 20) continue;
        if (!shows(e) && e.tagName !== 'IMG') continue;
        const rcEff = Math.min(rc, br.height / 2, br.width / 2); if (rcEff >= br.height / 2 - 1) continue;   // Kapsel
        for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) {
          const ra = rad(a); if (ra < 2 || !shows(a)) continue;
          const bb = a.getBoundingClientRect(), dx = br.left - bb.left, dy = br.top - bb.top, gap = Math.min(dx, dy);
          if (gap < 0 || gap > 24 || Math.abs(dx - dy) > 12) break;   // nur wirklich in der Ecke
          const want = Math.max(0, Math.min(ra, bb.height / 2, bb.width / 2) - gap);
          if (Math.abs(rcEff - want) > TOL) res.push(`${name(a)} r${Math.round(ra)} ⊃ ${name(e)} r${Math.round(rcEff)}: Abstand ${Math.round(gap)} → innen ${Math.round(want)}`);
          break;
        }
      }
      return res;
    }, [ALLOW, TOL]);
    for (const x of r) { if (!bad.has(x)) bad.set(x, []); bad.get(x).push(u); }
  }
  await browser.close();
  if (bad.size) { for (const [k, v] of bad) console.error('✗ ' + k + ' – ' + v.join(', ')); process.exit(1); }
  console.log(`OK: ${PAGES.length} Ansichten, verschachtelte Rundungen passen (innen = außen − Abstand).`);
})().catch((e) => { console.error(e); process.exit(1); });
