#!/usr/bin/env node
// Vorschaubilder für geteilte Links (Dez. 2026, 100er-Liste G72): je Rezept assets/og/<name>.jpg (1200 × 630:
// Foto, Name, Untertitel, Zeit · Portionen, „Tobis Kochbuch“) und assets/og/site.jpg für alle anderen Seiten.
// _plugins/recipe_facts.rb setzt page.og_image, wenn die Datei existiert; sonst bleibt das Rezeptfoto.
//
//   LANG=C.UTF-8 bundle exec jekyll build
//   python3 -m http.server 8411 --directory _site &
//   node tools/og-images.js [http://localhost:8411] [--missing] [name …]
//
// Läuft auch in .github/workflows/pdfs.yml (--missing). Nach Änderungen an Titel/Untertitel/Foto die Datei löschen,
// dann entsteht sie neu.
const fs = require('fs');
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); }
catch { ({ chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright'))); }

const args = process.argv.slice(2);
const ONLY_MISSING = args.includes('--missing');
const BASE = args.find(a => /^https?:/.test(a)) || 'http://localhost:8411';
const NAMES = args.filter(a => !a.startsWith('--') && !/^https?:/.test(a));
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'assets', 'og');

const esc = s => String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CLOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12M6 21h12M7 3c0 5 10 5 10 9s-10 4-10 9M17 3c0 5-10 5-10 9"/></svg>';

function card({ image, title, subtitle, meta }) {
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><style>
@font-face{font-family:F;src:url(/assets/fonts/fraunces.woff2) format("woff2");font-weight:100 900}
@font-face{font-family:I;src:url(/assets/fonts/inter.woff2) format("woff2");font-weight:100 900}
*{margin:0;box-sizing:border-box}
html,body{width:1200px;height:630px;overflow:hidden;background:#123120}
.ph{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.sh{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,0) 34%,rgba(0,0,0,.28) 56%,rgba(0,0,0,.78) 100%)}
.tx{position:absolute;left:64px;right:64px;bottom:56px;color:#fff;font-family:I,system-ui,sans-serif}
h1{font-family:F,Georgia,serif;font-weight:600;font-size:${title.length > 28 ? 64 : 76}px;line-height:1.02;letter-spacing:-.01em;text-wrap:balance}
p{margin-top:14px;font-size:30px;line-height:1.25;opacity:.92;text-wrap:balance}
.mt{margin-top:22px;display:flex;align-items:center;gap:10px;font-size:24px;font-weight:500;opacity:.92}
.mt svg{width:26px;height:26px}
.br{position:absolute;top:40px;right:48px;padding:10px 20px;border-radius:999px;background:rgba(18,49,32,.88);color:#fff;
  font:600 22px I,system-ui,sans-serif}
</style></head><body>
${image ? `<img class="ph" src="${esc(image)}" alt="">` : ''}<div class="sh"></div>
<div class="br">Tobis Kochbuch</div>
<div class="tx"><h1>${esc(title)}</h1>${subtitle ? `<p>${esc(subtitle)}</p>` : ''}${meta ? `<div class="mt">${CLOCK}<span>${esc(meta)}</span></div>` : ''}</div>
</body></html>`;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  let slugs = fs.readdirSync(path.join(ROOT, '_site', 'rezepte')).filter(s => fs.existsSync(path.join(ROOT, '_site', 'rezepte', s, 'index.html')));
  if (NAMES.length) slugs = slugs.filter(s => NAMES.includes(s));
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const shoot = async (html, file) => {
    await page.goto(`${BASE}/offline.json`);              // gleiche Herkunft, damit Schriften und Fotos laden
    await page.setContent(html, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: file, type: 'jpeg', quality: 80 });
  };
  let n = 0;
  for (const slug of slugs) {
    const file = path.join(OUT, `${slug}.jpg`);
    if (ONLY_MISSING && fs.existsSync(file)) continue;
    await page.goto(`${BASE}/rezepte/${slug}/`, { waitUntil: 'domcontentloaded' });
    const d = await page.evaluate(() => {
      const r = window.RECIPE_DATA || {};
      return { image: r.image, title: r.title, subtitle: r.subtitle, time: r.time, n: r.baseServings };
    });
    if (!d.title) continue;
    const meta = [d.time, d.n ? `${d.n} Portionen` : ''].filter(Boolean).join(' · ');
    await shoot(card({ image: d.image ? d.image.replace(/\.jpg(\?|$)/, '-960.webp$1') : '', title: d.title, subtitle: d.subtitle, meta }), file);
    n++;
  }
  const site = path.join(OUT, 'site.jpg');
  if (!NAMES.length && (!ONLY_MISSING || !fs.existsSync(site))) {
    // Startseite: das Foto des ersten Rezepts mit Bild, Leitsatz statt Untertitel
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    const img = await page.evaluate(() => (document.querySelector('#todayImg')?.dataset.src || '').replace(/\.jpg(\?|$)/, '-960.webp$1'));
    await shoot(card({ image: img, title: 'Tobis Kochbuch', subtitle: 'Rezepte, Wochenplan und Einkaufsliste', meta: '' }), site);
    n++;
  }
  await browser.close();
  console.log(`${n} Vorschaubilder in assets/og/`);
})().catch(e => { console.error(e); process.exit(1); });
