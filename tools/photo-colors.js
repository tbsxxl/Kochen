// Fotofarben (Dez. 2026, Performance): mittlere Farbe je Rezeptfoto → _data/photo_colors.yml.
// Karten und Rezeptseite malen die Bildfläche vorab in dieser Farbe, bis das Foto geladen ist (kein graues Aufblitzen).
//   python3 -m http.server 8412 --directory . &   (Repo-Wurzel ausliefern)
//   node tools/photo-colors.js [http://localhost:8412]
// Neue Fotos: erneut ausführen; fehlt eine Farbe, bleibt die normale Fläche.
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const base = process.argv[2] || "http://localhost:8412";
(async () => {
  const dir = path.join(__dirname, "..", "recipes", "images");
  const files = fs.readdirSync(dir).filter((f) => /\.(jpe?g|png)$/i.test(f)).sort();
  const b = await chromium.launch(), p = await b.newPage();
  await p.goto(base + "/");
  const out = [];
  for (const f of files) {
    const stem = f.replace(/\.(jpe?g|png)$/i, ""), small = fs.existsSync(path.join(dir, stem + "-480.webp")) ? stem + "-480.webp" : f;
    const c = await p.evaluate(async (u) => {
      const img = new Image(); img.src = u; await img.decode();
      const cv = document.createElement("canvas"); cv.width = cv.height = 16; const x = cv.getContext("2d");
      x.drawImage(img, 0, 0, 16, 16); const d = x.getImageData(0, 0, 16, 16).data; let r = 0, g = 0, bl = 0;
      for (let i = 0; i < d.length; i += 4){ r += d[i]; g += d[i + 1]; bl += d[i + 2]; }
      const n = d.length / 4, h = (v) => Math.round(v / n).toString(16).padStart(2, "0");
      return "#" + h(r) + h(g) + h(bl);
    }, `${base}/recipes/images/${small}`).catch(() => null);
    if (c) out.push(`"/recipes/images/${f}": "${c}"`);
  }
  fs.writeFileSync(path.join(__dirname, "..", "_data", "photo_colors.yml"), "# Erzeugt von tools/photo-colors.js – mittlere Farbe je Rezeptfoto (Platzhalter beim Laden)\n" + out.join("\n") + "\n");
  console.log(out.length + " Farben");
  await b.close();
})();
