#!/usr/bin/env node
// Ganzes Kochbuch als ein PDF (Dez. 2026, 50er-Liste 2, G50): /kochbuch-druck/ (kochbuch-druck.html) → assets/pdf/kochbuch.pdf.
//   node tools/cookbook-pdf.js [http://localhost:8411]
// Läuft in .github/workflows/pdfs.yml nach Rezeptänderungen auf main; die Datensicherung (/backup/) verlinkt das PDF.
const path = require("path");
const { chromium } = require("playwright");
const BASE = (process.argv[2] || "http://localhost:8411").replace(/\/$/, "");
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto(BASE + "/kochbuch-druck/", { waitUntil: "networkidle", timeout: 120000 });
  await p.evaluate(() => document.fonts.ready);
  // Fotos als kleine JPEGs einbetten (WebP würde Chromium unkomprimiert ins PDF schreiben: 18 MB statt ~3 MB)
  await p.evaluate(async () => {
    for (const img of document.querySelectorAll("article img")) {
      if (!img.complete) await new Promise((ok) => { img.onload = img.onerror = ok; });
      if (!img.naturalWidth) { img.remove(); continue; }
      const c = document.createElement("canvas"), k = Math.min(1, 520 / img.naturalWidth);
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      img.src = c.toDataURL("image/jpeg", 0.72);
      await img.decode().catch(() => {});
    }
  });
  const out = path.join(__dirname, "..", "assets", "pdf", "kochbuch.pdf");
  await p.pdf({ path: out, format: "A4", printBackground: true, preferCSSPageSize: true, tagged: true, outline: true,
    displayHeaderFooter: true, headerTemplate: "<span></span>",
    footerTemplate: '<div style="width:100%;font:8px sans-serif;color:#7A827B;text-align:center"><span class="pageNumber"></span></div>' });
  const n = (await p.evaluate(() => document.querySelectorAll("article").length));
  console.log(`kochbuch.pdf: ${n} Rezepte`);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
