#!/usr/bin/env node
// Kontrast aller Farbwelten (Dez. 2026, 100er-Liste I86): jede Farbwelt des Standard-Looks hell und dunkel, Seiten mit Feld
// (Start, Rezeptliste, Plan, Liste) und Rezeptseite; misst sichtbaren Text gegen den tatsächlichen Hintergrund (nächste deckende Fläche,
// halbtransparente Flächen darüber gemischt). Fotos/Verläufe werden übersprungen. Ziel 4,5 : 1 (große Schrift ab 24 px / 19 px fett 3 : 1).
//   python3 -m http.server 8411 --directory _site &   node tools/contrast.js [http://localhost:8411]
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); }
catch { ({ chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright'))); }
const BASE = process.argv[2] || 'http://localhost:8411';
const COLORS = ['basilikum', 'bordeaux', 'mokka', 'mitternacht', 'wada27', 'wada42', 'wada151', 'wada16'];
const PAGES = ['/', '/rezeptindex/', '/wochenplan/', '/shopping/', '/rezepte/tiramisu/'];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const bad = []; let total = 0;
  for (const c of COLORS) for (const theme of ['light', 'dark']) {
    await page.goto(BASE + '/offline.json');
    await page.evaluate(([c, t]) => { localStorage.clear(); localStorage.setItem('kochbuch.ui.stdColor', JSON.stringify(c)); localStorage.setItem('kochbuch.ui.theme', JSON.stringify(t)); }, [c, theme]);
    for (const p of PAGES) {
      await page.goto(BASE + p, { waitUntil: 'load' }); await page.waitForTimeout(250);
      const r = await page.evaluate(() => {
        const parse = (s) => {
          s = String(s);
          let m = s.match(/rgba?\(([^)]+)\)/); if (m) { const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [v[0], v[1], v[2], v[3] == null ? 1 : v[3]]; }
          m = s.match(/oklch\(([^)]+)\)/); if (m) { const v = m[1].split(/[ ,/]+/).filter(Boolean); let L = parseFloat(v[0]); if (/%/.test(v[0])) L /= 100; const C = parseFloat(v[1]) || 0, H = (parseFloat(v[2]) || 0) * Math.PI / 180, A = C * Math.cos(H), B = C * Math.sin(H); const l = (L + .3963377774 * A + .2158037573 * B) ** 3, q = (L - .1055613458 * A - .0638541728 * B) ** 3, z = (L - .0894841775 * A - 1.291485548 * B) ** 3; const enc = (x) => { x = Math.max(0, Math.min(1, x)); return 255 * (x <= .0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - .055); }; const al = v[3] == null ? 1 : parseFloat(v[3]) / (/%/.test(v[3]) ? 100 : 1); return [enc(4.0767416621 * l - 3.3077115913 * q + .2309699292 * z), enc(-1.2684380046 * l + 2.6097574011 * q - .3413193965 * z), enc(-.0041960863 * l - .7034186147 * q + 1.707614701 * z), al]; }   // oklch(…) aus color-mix(in oklch) (Abschnitt 67)
          m = s.match(/color\(srgb ([^)]+)\)/); if (m) { const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [v[0] * 255, v[1] * 255, v[2] * 255, v[3] == null ? 1 : v[3]]; }   // color-mix()
          return null;
        };
        const lum = ([r, g, b]) => { const f = (x) => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
        const mix = (top, under) => [0, 1, 2].map(i => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
        const bgOf = (el) => {
          const layers = [];
          for (let e = el; e; e = e.parentElement) {
            const cs = getComputedStyle(e);
            // Das Farbfeld oben malt <html> als Verlauf (erste Farbe = Feld): Text, der bis hierher keine deckende Fläche hat, steht darauf
            if (e === document.documentElement && /gradient/.test(cs.backgroundImage)) { const f = parse((cs.backgroundImage.match(/(rgba?\([^)]+\)|color\([^)]+\)|oklch\([^)]+\))/) || [])[1]); if (f) { layers.push(f); break; } }
            if (cs.backgroundImage !== 'none' || e.tagName === 'IMG' || e.tagName === 'PICTURE') return null;   // Foto/Verlauf: nicht messbar
            const b = parse(cs.backgroundColor); if (b && b[3] > 0) { layers.push(b); if (b[3] >= 1) break; }
          }
          let col = [255, 255, 255, 1]; for (let i = layers.length - 1; i >= 0; i--) col = mix(layers[i], col);
          return col;
        };
        const out = []; let measured = 0;
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        const seen = new Set();
        for (let n; (n = walker.nextNode());) {
          const el = n.parentElement; if (!el || seen.has(el) || !n.textContent.trim()) continue; seen.add(el);
          const rect = el.getBoundingClientRect(); if (!rect.width || !rect.height || rect.bottom < 0 || rect.top > innerHeight * 2) continue;
          const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || +cs.opacity === 0 || el.closest('[hidden],[aria-hidden="true"],.srOnly,.sheet:not(.open),.cookOverlay:not(.open)')) continue;
          // Text über einem Foto (Bild als Geschwister, z. B. Heute-Karte, Rezeptfoto): nicht messbar
          let overPhoto = false;
          for (let a = el, k = 0; a && k < 6 && !overPhoto; a = a.parentElement, k++) {
            for (const im of a.querySelectorAll('img,video,canvas')) { const b = im.getBoundingClientRect(); if (b.width && b.left < rect.right && b.right > rect.left && b.top < rect.bottom && b.bottom > rect.top) { overPhoto = true; break; } }
          }
          if (overPhoto) continue;
          const fg = parse(cs.color); const bg = bgOf(el); if (!fg || !bg) continue;
          measured++;
          const f = mix(fg, bg), L1 = lum(f), L2 = lum(bg), ratio = (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05);
          const size = parseFloat(cs.fontSize), bold = +cs.fontWeight >= 600, large = size >= 24 || (bold && size >= 18.66);
          if (ratio < (large ? 3 : 4.5)) out.push(`${ratio.toFixed(2)} „${n.textContent.trim().slice(0, 30)}“ ${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}`);
        }
        return { out, measured };
      });
      total += r.measured;
      r.out.forEach(x => bad.push(`${c}/${theme} ${p}: ${x}`));
    }
  }
  await browser.close();
  console.log(bad.length ? bad.join('\n') : 'OK');
  console.log(`${COLORS.length} Farbwelten × 2 × ${PAGES.length} Seiten geprüft (${total} Textstellen), ${bad.length} unter dem Ziel.`);
  process.exit(bad.length ? 1 : 0);
})();
