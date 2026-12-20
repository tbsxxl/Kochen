#!/usr/bin/env node
// Feste Basilikum-Farben in anderen Farbwelten finden (Dez. 2026, 20er-Liste 12): Der Standard-Look färbt sich über --sF/--sFD/--sA/--sLD
// (bzw. --field/--leaf) um. Wer neue Teile mit festem Grün schreibt, sieht das in Basilikum nicht – in Bordeaux & Co. steht dann ein grüner
// Fleck (so war es bei der Hauptkategorie „Schnell“). Das Skript öffnet jede andere Farbwelt hell und dunkel und meldet sichtbare Elemente,
// deren Schrift-, Flächen-, Rand-, fill- oder stroke-Farbe eine Basilikum-Farbe ist. Bewusst feste Farben stehen in ALLOW.
//   python3 -m http.server 8411 --directory _site &   node tools/color-lint.js [http://localhost:8411]
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); }
catch { ({ chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright'))); }
const BASE = process.argv[2] || 'http://localhost:8411';
const COLORS = ['bordeaux', 'mokka', 'mitternacht', 'wada27', 'wada42', 'wada151', 'wada16'];
const PAGES = ['/', '/rezeptindex/', '/wochenplan/', '/shopping/', '/kategorien/', '/rezepte/tiramisu/', '/rezepte/oyakodon-japanische-haehnchen-bowl-mit-ei-auf-reis-in-wuerzi/'];
// Basilikum (Abschnitt 51) und das Kräutergrün aus Abschnitt 35
const GREENS = ['#1D4A33', '#123120', '#BFE8CB', '#7EC48A', '#187A41', '#34B864', '#1E3B2A', '#DDF3E4', '#5CD685'];
// Absichtlich fest: Logo (Terrakotta/Kräutergrün), Kategoriefarben aus _data/category_colors.yml (Kacheln), Vorschau-Kreise der Farbwelten
const ALLOW = ['.homeBrand', '.brandLogo', '.catTile', '.stdSw', '.logoLight', '.logoDark'];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const hits = new Map();
  for (const c of COLORS) for (const theme of ['light', 'dark']) {
    await page.goto(BASE + '/offline.json');
    await page.evaluate(([c, t]) => { localStorage.clear(); localStorage.setItem('kochbuch.ui.stdColor', JSON.stringify(c)); localStorage.setItem('kochbuch.ui.theme', JSON.stringify(t)); }, [c, theme]);
    for (const p of PAGES) {
      await page.goto(BASE + p, { waitUntil: 'load' }); await page.waitForTimeout(250);
      const r = await page.evaluate(([GREENS, ALLOW]) => {
        const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
        const G = GREENS.map(hex);
        const parse = (s) => {
          let m = String(s).match(/rgba?\(([^)]+)\)/); if (m) { const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return (v[3] ?? 1) > 0.05 ? v.slice(0, 3) : null; }
          m = String(s).match(/oklch\(([^)]+)\)/); if (m) { const v = m[1].split(/[ ,/]+/).filter(Boolean); let L = parseFloat(v[0]); if (/%/.test(v[0])) L /= 100; const C = parseFloat(v[1]) || 0, H = (parseFloat(v[2]) || 0) * Math.PI / 180, A = C * Math.cos(H), B = C * Math.sin(H); const l = (L + .3963377774 * A + .2158037573 * B) ** 3, q = (L - .1055613458 * A - .0638541728 * B) ** 3, z = (L - .0894841775 * A - 1.291485548 * B) ** 3; const enc = (x) => { x = Math.max(0, Math.min(1, x)); return 255 * (x <= .0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - .055); }; const al = v[3] == null ? 1 : parseFloat(v[3]) / (/%/.test(v[3]) ? 100 : 1); return al > 0.05 ? [enc(4.0767416621 * l - 3.3077115913 * q + .2309699292 * z), enc(-1.2684380046 * l + 2.6097574011 * q - .3413193965 * z), enc(-.0041960863 * l - .7034186147 * q + 1.707614701 * z)] : null; }   // oklch(…) aus color-mix(in oklch) (Abschnitt 67)
          m = String(s).match(/color\(srgb ([^)]+)\)/); if (m) { const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return (v[3] ?? 1) > 0.05 ? v.slice(0, 3).map((x) => x * 255) : null; }
          return null;
        };
        const near = (rgb) => rgb && G.some((g) => Math.abs(g[0] - rgb[0]) + Math.abs(g[1] - rgb[1]) + Math.abs(g[2] - rgb[2]) <= 9);
        const name = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + ((e.getAttribute('class') || '').trim() ? '.' + e.getAttribute('class').trim().split(/\s+/).slice(0, 2).join('.') : '');
        const out = [];
        for (const e of document.querySelectorAll('body *')) {
          if (e.closest(ALLOW.join(','))) continue;
          const rect = e.getBoundingClientRect(); if (!rect.width || !rect.height) continue;
          const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || +cs.opacity === 0) continue;
          const props = [['color', e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) ? cs.color : null],
            ['background', cs.backgroundColor], ['border', parseFloat(cs.borderTopWidth) || parseFloat(cs.borderLeftWidth) ? cs.borderTopColor : null],
            ['fill', e instanceof SVGElement && cs.fill !== 'none' ? cs.fill : null], ['stroke', e instanceof SVGElement && cs.stroke !== 'none' ? cs.stroke : null]];
          for (const [k, v] of props) if (v && near(parse(v))) { let a = e; while (a.parentElement && a.parentElement !== document.body && !(a.id || a.getAttribute('class'))) a = a.parentElement; out.push(name(a) + ' (' + k + ')'); }
        }
        return [...new Set(out)];
      }, [GREENS, ALLOW]);
      for (const x of r) { const k = p + ' ' + x; if (!hits.has(k)) hits.set(k, new Set()); hits.get(k).add(c + '/' + theme); }
    }
  }
  await browser.close();
  if (hits.size) {
    for (const [k, v] of hits) console.error('✗ ' + k + ' – in ' + [...v].slice(0, 4).join(', ') + (v.size > 4 ? ' …' : ''));
    console.error(`\n${hits.size} Stellen mit festem Basilikum-Grün in anderen Farbwelten. Farbe über var(--sF,…)/--leaf/--field schreiben oder in ALLOW begründen.`);
    process.exit(1);
  }
  console.log(`OK: ${COLORS.length} Farbwelten × hell/dunkel × ${PAGES.length} Seiten ohne festes Basilikum-Grün.`);
})().catch((e) => { console.error(e); process.exit(1); });
