#!/usr/bin/env node
// Nährwerte plausibel? (Dez. 2026, 50er-Liste 2 Nr. 45) – rechnet für jedes Rezept kcal/Eiweiß je Portion mit assets/nutrition.js
// (ohne Browser) und meldet Hauptgerichte außerhalb von 200–1500 kcal. Fand so die Falafel mit 110 kcal
// (getrocknete Kichererbsen wurden wie gekochte gerechnet).
//
//   node tools/nutri-check.js          → Auffälligkeiten (✗ = außerhalb 150–2000 kcal, lässt den Check scheitern; ! = Hinweis)
//   node tools/nutri-check.js --all    → alle Rezepte mit Werten
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const ctx = { window: {}, console };
ctx.self = ctx.window;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'assets/vendor/js-yaml.min.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'assets/nutrition.js'), 'utf8'), ctx);
const yaml = ctx.jsyaml || ctx.window.jsyaml;
const NUTRI = ctx.window.KOCHBUCH_NUTRI;
if (!yaml || !NUTRI) { console.error('js-yaml oder nutrition.js nicht geladen'); process.exit(2); }

// Nicht als Hauptgericht prüfen: Süßes, Soßen/Basics, Brot (Brot hat oft viele Portionen = Scheiben)
const NOT_MAIN = /Süßes|Saucen|Basics|Pizza & Brot/;
const all = process.argv.includes('--all');
let bad = 0, warn = 0;
const rows = [];
for (const f of fs.readdirSync(path.join(ROOT, '_recipes')).filter((x) => x.endsWith('.md')).sort()) {
  const src = fs.readFileSync(path.join(ROOT, '_recipes', f), 'utf8');
  const m = src.match(/^---\n([\s\S]*?)\n---/);
  if (!m) continue;
  const fm = yaml.load(m[1]);
  const n = Number(fm.servings) || 1;
  const r = NUTRI(fm.ingredients || [], n);
  const why = NUTRI(fm.ingredients || [], n, true);
  const main = !NOT_MAIN.test([fm.category, ...(fm.categories || [])].join(' '));
  const name = f.replace(/\.md$/, '');
  if (!r) { rows.push(['·', name, `keine Werte (bekannt ${Math.round(why.share * 100)} %, fehlt: ${why.miss.join(', ') || '–'})`]); continue; }
  const line = `${r.kcal} kcal · ${r.protein} g Eiweiß je Portion (${n} Portionen)`;
  if (main && (r.kcal < 150 || r.kcal > 2000)) { bad++; rows.push(['✗', name, line]); }
  else if (main && (r.kcal < 200 || r.kcal > 1500)) { warn++; rows.push(['!', name, line]); }
  else if (all) rows.push([' ', name, line]);
}
for (const [s, n, t] of rows) if (s !== '·' || all) console.log(`${s} ${n}: ${t}`);
console.log(`\n${bad} unplausibel, ${warn} Hinweise.`);
process.exit(bad ? 1 : 0);
