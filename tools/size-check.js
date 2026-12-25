#!/usr/bin/env node
// Größenbudget (Dez. 2026, 50er-Liste 2, G48): vergleicht die komprimierte Größe (gzip) jeder CSS-/JS-Datei in _site/assets
// (ohne vendor/) mit tools/size-budget.json. Wächst eine Datei um mehr als 10 % (und mindestens 1 KB), gibt es eine Warnung –
// im GitHub-Check als ::warning:: (blockiert nicht). Neue Dateien werden nur gemeldet.
//   node tools/size-check.js            prüfen (nach dem Bauen)
//   node tools/size-check.js --update   Stand als neues Budget speichern (nach bewusstem Wachstum)
const fs = require("fs"), path = require("path"), zlib = require("zlib");
const ROOT = path.join(__dirname, ".."), SITE = path.join(ROOT, "_site", "assets"), BUDGET = path.join(__dirname, "size-budget.json");
if(!fs.existsSync(SITE)){ console.error("Erst bauen: _site/assets fehlt."); process.exit(1); }
const files = {};
(function walk(dir){
  for(const f of fs.readdirSync(dir, { withFileTypes: true })){
    const p = path.join(dir, f.name), rel = path.relative(SITE, p).split(path.sep).join("/");
    if(f.isDirectory()){ if(f.name !== "vendor") walk(p); continue; }
    if(!/\.(css|js)$/.test(f.name)) continue;
    files[rel] = zlib.gzipSync(fs.readFileSync(p), { level: 9 }).length;
  }
})(SITE);
if(process.argv.includes("--update")){
  fs.writeFileSync(BUDGET, JSON.stringify(Object.fromEntries(Object.entries(files).sort()), null, 1) + "\n");
  console.log(`Budget gespeichert: ${Object.keys(files).length} Dateien, zusammen ${(Object.values(files).reduce((a, b)=> a + b, 0) / 1024).toFixed(0)} KB (gzip).`);
  process.exit(0);
}
const base = fs.existsSync(BUDGET) ? JSON.parse(fs.readFileSync(BUDGET, "utf8")) : {};
const gh = !!process.env.GITHUB_ACTIONS, warn = [], fresh = [];
for(const [f, n] of Object.entries(files)){
  const b = base[f];
  if(b === undefined){ fresh.push(`${f} ${(n / 1024).toFixed(1)} KB`); continue; }
  if(n > b * 1.10 && n - b >= 1024) warn.push(`${f}: ${(b / 1024).toFixed(1)} → ${(n / 1024).toFixed(1)} KB (+${Math.round((n / b - 1) * 100)} %)`);
}
const sum = (o)=> Object.values(o).reduce((a, b)=> a + b, 0);
if(fresh.length) console.log("Neu: " + fresh.join(", "));
warn.forEach((w)=> console.log(gh ? `::warning title=Größenbudget::${w}` : "⚠ " + w));
console.log(`${warn.length ? "Hinweis" : "OK"}: ${Object.keys(files).length} Dateien, zusammen ${(sum(files) / 1024).toFixed(0)} KB gzip (Budget ${(sum(base) / 1024).toFixed(0)} KB)${warn.length ? `, ${warn.length} über +10 %` : ""}.`);
