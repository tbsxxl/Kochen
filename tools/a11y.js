#!/usr/bin/env node
// Barrierefreiheits-Prüfung (Dez. 2026) – was sich ohne Bildschirmleser automatisch prüfen lässt:
//   LANG=C.UTF-8 bundle exec jekyll build
//   python3 -m http.server 8411 --directory _site &
//   node tools/a11y.js [http://localhost:8411]
// Je Seite/Blatt: jedes Bedienelement hat einen Namen fürs Vorlesen (Text, aria-label, Beschriftung), Tippflächen mind. 44 × 44
// (Links im Fließtext ausgenommen), selbst gebaute Knöpfe (role="button") sind per Tastatur erreichbar, Bilder haben alt,
// keine doppelten ids, nichts Bedienbares in aria-hidden, Schalter tragen aria-checked/aria-pressed.
// Blätter: nach dem Öffnen liegt der Fokus im Blatt, Escape schließt es, danach steht der Fokus wieder auf dem Auslöser.
// Nicht prüfbar (bitte von Hand mit VoiceOver): Reihenfolge beim Vorlesen, Sinn der Namen, Ansagen bei Änderungen.
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); }
catch { ({ chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright'))); }

const BASE = (process.argv[2] || 'http://localhost:8411').replace(/\/$/, '');
const R = '/rezepte/dal-curry-geroesteter-blumenkohl/', R2 = '/rezepte/spareribs-spirale/';
const TG = `/zusammen-kochen/?r=${R},${R2}`;

const PAGES = ['/', '/rezeptindex/', '/kategorien/', '/wochenplan/', '/shopping/', '/kuehltruhe/', '/gewuerzschrank/', '/saison/', '/rueckblick/', TG, '/konto/', '/backup/', '/was-koche-ich/', '/menues/', '/menues/?m=qa', R, '/zusammen-kochen/?prep=1&r=/rezepte/haehnchenkeule-vom-blech-mit-blumenkohl-karotte-und-kartoffe/,/rezepte/hackbaellchen-toscana/'];
// Blätter/Überlagerungen: Seite, Auslöser (Klicks nacheinander), was offen sein soll
const SHEETS = [
  { page: '/', open: ['#moreBtn'], sheet: '#sheet' },
  { page: '/', open: ['#moreBtn', '#skinRow'], sheet: '#skinSheet' },
  { page: R, open: ['#addToShopping'], sheet: '#pantrySheet' },
  { page: R, open: ['#nutriLine'], sheet: '#nutriSheet' },
  { page: R, open: ['#planQuick'], sheet: '#planSheet' },
  { page: R, open: ['#recipeMoreBtn'], sheet: '#recipeSheet' },
  { page: R, open: ['#recipeMoreBtn', '#sheetColBtn'], sheet: '#colSheet' },
  { page: R, open: ['#recipeSegWrap >> text=Zubereitung', '#twAdd'], sheet: '#twSheet' },
  { page: R, open: ['#cookingModeQuick'], sheet: '#cookOverlay', noEscape: false },
  { page: '/shopping/', open: ['#shopModeBtn', '#shopOrderBtn'], sheet: '#shopOrderSheet' },
  { page: '/rezeptindex/', open: ['#avoidBtn'], sheet: '#avoidSheet' },
  { page: '/wochenplan/', open: ['[data-add]'], sheet: '#pickSheet' },
  { page: TG, open: ['#tgAdd'], sheet: '#tgPickSheet' },
  { page: '/menues/?m=qa', open: ['#mnAdd'], sheet: '#mnPickSheet' },
  { page: '/menues/?add=' + R, open: [], sheet: '#mnAddSheet' },
  { page: '/wochenplan/', open: ['#weekToShopping'], sheet: '#shopDaysSheet' },
  { page: '/wochenplan/', open: ['#weekNext', '#weekOptsBtn'], sheet: '#weekOptsSheet' },
  { page: '/', open: ['#moreBtn', '#quickTimerRow'], sheet: '#quickTimerSheet' }
];

function audit(scopeSel) {
  const out = [];
  const scope = scopeSel ? document.querySelector(scopeSel) : document.body;
  if (!scope) return ['Bereich fehlt: ' + scopeSel];
  const vis = (el) => { if (!el.getClientRects().length) return false; const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || +cs.opacity === 0) return false; for (let a = el; a; a = a.parentElement) if (a.hidden || a.inert) return false; return true; };
  const inSheetClosed = (el) => { const s = el.closest('.sheet, .cookOverlay'); return s && !s.classList.contains('open'); };
  const label = (el) => {
    const t = (s) => (s || '').replace(/\s+/g, ' ').trim();
    if (el.getAttribute('aria-labelledby')) return t(el.getAttribute('aria-labelledby').split(/\s+/).map((id) => document.getElementById(id)?.textContent).join(' '));
    if (el.getAttribute('aria-label')) return t(el.getAttribute('aria-label'));
    if (el.id) { const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`); if (l) return t(l.textContent); }
    if (el.closest('label')) return t(el.closest('label').textContent) || 'label';
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return t(el.getAttribute('title') || el.getAttribute('placeholder'));
    let s = '';
    const walk = (n) => { for (const c of n.childNodes) { if (c.nodeType === 3) s += c.textContent; else if (c.nodeType === 1 && c.getAttribute('aria-hidden') !== 'true') { if (c.tagName === 'IMG') s += c.alt || ''; else if (c.tagName === 'svg' && c.querySelector('title')) s += c.querySelector('title').textContent; else walk(c); } } };
    walk(el); return t(s) || t(el.getAttribute('title'));
  };
  const name = (el) => `<${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''}>`;
  const ctl = 'a[href], button, input:not([type=hidden]), select, textarea, [role=button], [role=switch], [role=radio], [role=checkbox], [role=tab], [tabindex]:not([tabindex="-1"])';
  const seen = new Set();
  for (const el of scope.querySelectorAll(ctl)) {
    if (!vis(el) || (!scopeSel && inSheetClosed(el))) continue;
    const id = name(el);
    if (el.closest('[aria-hidden="true"]') && !el.closest('[inert]')) { if (el.tabIndex >= 0) out.push(`bedienbar, aber vor dem Vorlesen versteckt: ${id}`); continue; }
    const l = label(el);
    if (!l) out.push(`ohne Namen fürs Vorlesen: ${id}`);
    const role = el.getAttribute('role');
    if (role && /^(button|switch|radio|checkbox|tab)$/.test(role) && !/^(BUTTON|A|INPUT)$/.test(el.tagName) && el.tabIndex < 0) out.push(`role="${role}" ohne Tastatur-Fokus: ${id} „${l.slice(0, 30)}“`);
    if (role === 'switch' && !el.hasAttribute('aria-checked')) out.push(`Schalter ohne aria-checked: ${id}`);
    if (role === 'radio' && !el.hasAttribute('aria-checked')) out.push(`Auswahl ohne aria-checked: ${id}`);
    // Tippfläche: Fließtext-Links ausgenommen; kleine Elemente zählen, wenn ein Elternteil mit gleichem Ziel groß genug ist
    const cs = getComputedStyle(el);
    if (cs.display === 'inline' && el.tagName === 'A' && el.closest('p, li, .uEmptyText, .sub, .tgText, .cookStepText')) continue;
    if (el.tagName === 'INPUT' && /checkbox|radio/.test(el.type) && el.closest('label')) continue;
    const b = el.getBoundingClientRect();
    const min = Math.min(b.width, b.height);
    if (min < 43.5 && !el.closest('.hScroll .hCard')) {
      // ein unsichtbar vergrößerter Bereich (::before/::after mit inset negativ) zählt mit
      const ext = ['::before', '::after'].some((p) => { const ps = getComputedStyle(el, p); return ps.content !== 'none' && ps.position === 'absolute' && (parseFloat(ps.top) < 0 || parseFloat(ps.left) < 0 || Math.min(parseFloat(ps.height) || 0, Math.max(b.width, parseFloat(ps.width) || 0)) >= 43.5); });
      const k = `${id} ${Math.round(b.width)}×${Math.round(b.height)}`;
      if (!ext && !seen.has(k)) { seen.add(k); out.push(`Tippfläche zu klein (${Math.round(b.width)} × ${Math.round(b.height)}): ${id} „${l.slice(0, 30)}“`); }
    }
  }
  for (const img of scope.querySelectorAll('img')) if (vis(img) && !img.hasAttribute('alt')) out.push(`Bild ohne alt: ${img.getAttribute('src')?.slice(0, 60)}`);
  if (!scopeSel) {
    const ids = {}; document.querySelectorAll('[id]').forEach((e) => { ids[e.id] = (ids[e.id] || 0) + 1; });
    Object.entries(ids).filter(([, n]) => n > 1).forEach(([k, n]) => out.push(`id doppelt (${n}×): #${k}`));
    const h1 = [...document.querySelectorAll('h1')].filter(vis).length + [...document.querySelectorAll('h1.srOnly, h1.visuallyHidden')].length;
    if (!document.querySelector('h1')) out.push('keine Überschrift h1');
    if (!document.documentElement.lang) out.push('<html> ohne lang');
  }
  return out;
}

(async () => {
  const problems = [];
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  await ctx.addInitScript(([R, R2]) => {
    try {
      sessionStorage.setItem('kochbuch.ui.intro', '1');
      if (!localStorage.getItem('kochbuch.a11yTest')) {
        localStorage.setItem('kochbuch.a11yTest', '1');
        const d = (o) => { const x = new Date(); x.setDate(x.getDate() + o); return x.toISOString().slice(0, 10); };
        localStorage.setItem('kochbuch.plan', JSON.stringify({ [d(0)]: [{ id: R, title: 'Dal', servings: 2 }, { id: R2, title: 'Spareribs', servings: 2 }] }));
        localStorage.setItem('kochbuch.freezer', JSON.stringify({ [R2]: { portions: 2, added: Date.now(), batches: [{ n: 2, added: Date.now() }] } }));
        localStorage.setItem('kochbuch.stats', JSON.stringify({ [R]: { favorite: true, count: 2, history: [Date.now() - 864e5 * 9, Date.now() - 864e5] } }));
        localStorage.setItem('kochbuch.notes', JSON.stringify({ [R]: { text: 'Mehr Chili', rating: 4, tw: { i0: 'Rote Linsen' } } }));
        localStorage.setItem('kochbuch.menus', JSON.stringify({ qa: { name: 'Weihnachten', guests: 8, date: d(20), items: [{ id: R, course: 'Vorspeise' }, { id: R2, course: 'Hauptgang' }], u: 1 } }));
        localStorage.setItem('kochbuch.shopping', JSON.stringify([{ id: 'a', item: 'Milch', qty: 1, unit: 'l', checked: false }, { id: 'b', item: 'Zwiebeln', qty: 3, unit: '', checked: true }]));
      }
    } catch { }
  }, [R, R2]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(`JS-Fehler: ${e.message}`));
  const go = async (p) => { await page.goto(BASE + p, { waitUntil: 'load' }); await page.waitForTimeout(500); };

  for (const p of PAGES) {
    await go(p);
    (await page.evaluate(audit, null)).forEach((x) => problems.push(`${p}: ${x}`));
  }
  for (const s of SHEETS) {
    await go(s.page);
    let trigger = null;
    try {
      for (const step of s.open) { const el = page.locator(step).first(); await el.scrollIntoViewIfNeeded(); await el.click({ timeout: 3000 }); trigger = step; await page.waitForTimeout(500); }
    } catch (e) { problems.push(`${s.sheet}: ließ sich nicht öffnen (${e.message.split('\n')[0]})`); continue; }
    const where = `${s.page} ${s.sheet}`;
    const st = await page.evaluate((sel) => {
      const sh = document.querySelector(sel); if (!sh) return { missing: true };
      const open = sh.classList.contains('open') || (!sh.hidden && sh.getClientRects().length > 0);
      return { open, focusIn: sh.contains(document.activeElement), name: sh.getAttribute('aria-label') || sh.getAttribute('aria-labelledby'), role: sh.getAttribute('role') || sh.tagName.toLowerCase(), modal: sh.getAttribute('aria-modal') };
    }, s.sheet);
    if (st.missing || !st.open) { problems.push(`${where}: nicht offen`); continue; }
    if (!st.name) problems.push(`${where}: Blatt ohne Namen (aria-label)`);
    if (!st.focusIn) problems.push(`${where}: Fokus springt beim Öffnen nicht ins Blatt`);
    (await page.evaluate(audit, s.sheet)).forEach((x) => problems.push(`${where}: ${x}`));
    // Escape schließt, Fokus zurück
    await page.keyboard.press('Escape'); await page.waitForTimeout(500);
    const after = await page.evaluate(([sel, trig]) => {
      const sh = document.querySelector(sel);
      const open = sh.classList.contains('open') || (!sh.hidden && sh.getClientRects().length > 0 && getComputedStyle(sh).visibility !== 'hidden' && !sh.classList.contains('closing') && sh.getAttribute('aria-hidden') !== 'true');
      return { open, focus: document.activeElement && document.activeElement !== document.body ? (document.activeElement.id || document.activeElement.className) : 'body' };
    }, [s.sheet, trigger]);
    if (after.open) problems.push(`${where}: Escape schließt das Blatt nicht`);
    else if (after.focus === 'body') problems.push(`${where}: nach dem Schließen ist der Fokus verloren (sollte auf dem Auslöser stehen)`);
  }
  // Alle Skins (I88, `--skins`): Namen, Tippflächen und Tastatur auf den Hauptseiten jedes Skins (dauert ~4 Min; im Check eigener Schritt)
  if (process.argv.includes('--skins')) {
    const SK = ['retro', 'terminal', 'diner', 'bauhaus', 'nordwall', 'zauberschule', 'jahr3000', 'zweistaedte', 'insel', 'akte', 'brigade', 'boxengasse', 'bildband',
      'wortwelt', 'blauraum', 'glasklar', 'tiefsee', 'formlabor', 'galerie', 'brandbrief', 'farbenlehre', 'bordeaux'];
    for (const sk of SK) {
      await page.evaluate((k) => localStorage.setItem('kochbuch.ui.skin', JSON.stringify(k)), sk);
      for (const p of ['/', '/rezeptindex/', '/rezepte/tiramisu/', '/shopping/', '/wochenplan/']) {
        await go(p); await page.waitForTimeout(300);
        (await page.evaluate(audit, null)).forEach((x) => problems.push(`[${sk}] ${p}: ${x}`));
      }
    }
    await page.evaluate(() => localStorage.removeItem('kochbuch.ui.skin'));
  }

  // Fokus nicht verdeckt (I87, WCAG 2.4.11): mit Tab durch die Rezeptseite, kein Ziel unter der Tab-Leiste oder dem angehefteten Umschalter
  await page.goto(BASE + '/rezepte/tiramisu/', { waitUntil: 'load' }); await page.waitForTimeout(400);
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press('Tab'); await page.waitForTimeout(20);
    const r = await page.evaluate(() => {
      const a = document.activeElement; if (!a || a === document.body || a.closest('.bottomRail,.nowCooking,#recipeSegWrap,.recipeBack,.navCompact')) return null;
      const rc = a.getBoundingClientRect(), bar = document.querySelector('.bottomRail')?.getBoundingClientRect(), wrap = document.getElementById('recipeSegWrap');
      const seg = wrap && wrap.classList.contains('isStuck') ? wrap.getBoundingClientRect() : null;
      if ((bar && rc.top >= bar.top - 1) || (seg && rc.bottom <= seg.bottom + 1)) return (a.textContent || a.getAttribute('aria-label') || a.id).trim().slice(0, 40);
      return null;
    });
    if (r) problems.push(`/rezepte/tiramisu/: Fokus verdeckt bei „${r}“`);
  }
  await browser.close();
  if (problems.length) { console.log(problems.join('\n')); console.log(`\n${problems.length} Fundstellen.`); process.exit(1); }
  console.log(`OK: ${PAGES.length} Seiten und ${SHEETS.length} Blätter geprüft (Namen, Tippflächen, Tastatur, Fokus)${process.argv.includes('--skins') ? ', dazu 22 Skins × 5 Seiten' : ''}.`);
})();
