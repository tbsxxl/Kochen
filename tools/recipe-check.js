#!/usr/bin/env node
// Ein Befehl für neue oder geänderte Rezepte (Dez. 2026): prüft alles, was sonst an verschiedenen Stellen vergessen wird.
//
//   node tools/recipe-check.js [name-teil …]          nur Dateien prüfen (ohne Browser)
//   node tools/recipe-check.js [name-teil …] --site   zusätzlich im Browser (Seite bauen + python3 -m http.server 8411 --directory _site)
//
// Ohne Namen: alle Rezepte, dann nur Fehler und Warnungen. Mit Namen: auch die Vorbereiten-Liste zum Ansehen.
//   ✗ Fehler (muss behoben werden)   ! Warnung (ansehen)   · Hinweis
// Geprüft: Dateiname, Pflichtfelder, Kategorien/Tags aus _data, Zeitformat, Foto + WebP, PDF, Bordeaux-Teller (`CUT`), Bild-Prompt,
// Einheiten (fremde wie cup/lb, Einheit im Namen), „Sauce“/„[… | …]“/Sternchen/Infinitiv im Text, `prep:` bei Back-/Frittier-/Mehrtagesrezepten, vegan-Tag, Abteilung „Sonstiges“, Nährwerte/Preis
// in der Einkaufsliste (--site), Kochmodus-Schritte ohne Gerät (--site).
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..");
const yaml = require("../assets/vendor/js-yaml.min.js");
const PREP = require("../assets/prep.js");

const args = process.argv.slice(2), withSite = args.includes("--site"), names = args.filter((a)=> !a.startsWith("--"));
const BASE = (process.env.BASE || "http://localhost:8411").replace(/\/$/, "");
const read = (p)=> fs.readFileSync(path.join(ROOT, p), "utf8");
const loadYaml = (p)=> yaml.load(read(p));
const CATS = new Set(loadYaml("_data/categories.yml"));
const TAGS = new Set(Object.values(loadYaml("_data/tags.yml") || {}).flat());
const SIDES = loadYaml("_data/sides.yml") || {};
const BORDEAUX = read("assets/skins/bordeaux.js");
let PROMPTS = {}; try{ PROMPTS = JSON.parse(read("tools/image-prompts.json")); }catch{}
const promptKeys = new Set(Array.isArray(PROMPTS) ? PROMPTS.map((p)=> p.file || p.name || p.recipe || p.slug).filter(Boolean) : Object.keys(PROMPTS));

const files = fs.readdirSync(path.join(ROOT, "_recipes")).filter((f)=> f.endsWith(".md")).map((f)=> f.slice(0, -3))
  .filter((f)=> !names.length || names.some((n)=> f.includes(n)));
const report = new Map();   // name → [[level, text]]
const add = (name, level, text)=>{ if(!report.has(name)) report.set(name, []); report.get(name).push([level, text]); };

const MEAT = /hähnchen|rind|hack|schwein|ente|fisch|speck|bacon|schinken|salami|chorizo|garnelen|lachs|thunfisch|wurst|sardell|pancetta|guanciale|lamm|kalb|pute|gelatine|fond|fleisch|worcester/i;   // Worcestersauce enthält Sardellen
const ANIMAL = /ei(er)?\b|eigelb|eiweiß|milch|butter|käse|parmesan|mozzarella|sahne|joghurt|honig|quark|schmand|crème|creme fraîche|mascarpone|ricotta|feta|ghee|mayo/i;

for(const name of files){
  const src = read(`_recipes/${name}.md`);
  const m = src.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if(!m){ add(name, "✗", "kein Front Matter"); continue; }
  let fm; try{ fm = yaml.load(m[1]) || {}; }catch(e){ add(name, "✗", `Front Matter nicht lesbar: ${e.message.split("\n")[0]}`); continue; }
  const body = m[2];
  const steps = body.split("\n").filter((l)=> /^\d+\.\s/.test(l)).map((l)=> l.replace(/^\d+\.\s+/, ""));
  const ings = (fm.ingredients || []).filter((i)=> i && i.item);
  const cats = [fm.category, ...(fm.categories || [])].filter(Boolean);

  // Datei und Pflichtfelder
  if(!/^[a-z0-9-]+$/.test(name)) add(name, "✗", "Dateiname nur a–z, 0–9 und Bindestrich");
  for(const k of ["title", "subtitle", "category", "time", "servings"]) if(!fm[k]) add(name, k === "subtitle" ? "!" : "✗", `${k}: fehlt`);
  if(fm.title && fm.title.length > 42) add(name, "!", `Titel lang (${fm.title.length} Zeichen)`);
  if(!ings.length) add(name, "✗", "keine Zutaten");
  if(!steps.length) add(name, "✗", "keine Schritte");

  // Einheiten (Dez. 2026): Einheit im Namen („Knoblauchzehen“, „Porree-Stangen“) und fremde Einheiten (cup, lb, oz) stören die Einkaufsliste
  const UNITS = /^(|g|kg|ml|l|EL|TL|Prisen?|Stück|Stk\.|Zehen?|Scheiben?|Zweige?|Stangen?|Pck\.|Packung(en)?|Kugeln?|Bund|Würfel|Topf|Msp\.|Leitern|Handvoll|Dosen?|Blätter|Blatt|Becher|Gläser|Glas|Spritzer|Schuss|Knollen?|Köpfe|Kopf)$/;
  ings.forEach((i)=>{
    const u = String(i.unit || "").trim(), it = String(i.item);
    if(!UNITS.test(u)) add(name, "!", `Einheit „${u}“ bei ${it} – in g/ml/EL/TL umrechnen`);
    if(!u && /^(esslöffel|teelöffel)\s/i.test(it)) add(name, "!", `Einheit im Namen: „${it}“ – unit: "EL"/"TL"`);
    if(!u && /(zehen?|-stangen?|dosen?|packung(en)?|bund)$/i.test(it.split(",")[0].trim())) add(name, "!", `Einheit im Namen: „${it}“ – z. B. { qty: 2, unit: "Zehen", item: "Knoblauch" }`);
  });

  // Kategorien, Tags
  cats.forEach((c)=>{ if(!CATS.has(c)) add(name, "✗", `Kategorie „${c}“ nicht in _data/categories.yml`); });
  // Beilagen (Dez. 2026): Schlüssel aus _data/sides.yml, sides_at = Schritt-Nummer
  (fm.sides || []).forEach((k)=>{ if(!SIDES[k]) add(name, "✗", `Beilage „${k}“ nicht in _data/sides.yml`); });
  if(fm.sides_at && !(fm.sides || []).length) add(name, "!", "sides_at ohne sides");
  (fm.sides_airfryer || []).forEach((k)=>{ if(!SIDES[k]) add(name, "✗", `Beilage „${k}“ (sides_airfryer) nicht in _data/sides.yml`); });
  // Heißluftfritteuse (Dez. 2026): airfryer.steps = { "<Nr>": Text } – die Nummern müssen Schritte des Rezepts sein
  if(fm.airfryer){
    const st = fm.airfryer.steps || {};
    if(!Object.keys(st).length) add(name, "✗", "airfryer ohne steps");
    Object.keys(st).forEach((k)=>{ if(!(Number(k) >= 1 && Number(k) <= steps.length)) add(name, "✗", `airfryer: Schritt ${k} gibt es nicht (${steps.length} Schritte)`); });
    (fm.airfryer.drop || []).forEach((d)=>{ if(!ings.some((i)=> String(i.item).toLowerCase().includes(String(d).toLowerCase()))) add(name, "!", `airfryer.drop „${d}“ passt zu keiner Zutat`); });
  }
  (fm.tags || []).forEach((t)=>{ if(!TAGS.has(t)) add(name, "✗", `Tag „${t}“ nicht in _data/tags.yml`); if(CATS.has(t) || cats.some((c)=> c.toLowerCase() === String(t).toLowerCase())) add(name, "!", `Tag „${t}“ doppelt zur Kategorie`); });
  const allText = ings.map((i)=> i.item).join(" ");
  const meatFree = !cats.some((c)=> /Hähnchen|Rind|Hackfleisch|Schwein|Ente|Fisch/.test(c)) && !MEAT.test(allText);
  if(meatFree && !ANIMAL.test(allText) && !(fm.tags || []).includes("vegan")) add(name, "!", "sieht rein pflanzlich aus – Tag „vegan“?");
  if(meatFree && !cats.includes("Vegetarisch") && !(fm.tags || []).includes("vegetarisch") && !(fm.tags || []).includes("vegan")) add(name, "!", "ohne Fleisch/Fisch – Kategorie „Vegetarisch“ oder Tag „vegetarisch“?");
  if(cats.includes("Schnell") && /std|\+/i.test(String(fm.time || ""))) add(name, "!", `„Schnell“, aber Zeit „${fm.time}“`);

  // Zeitformat: „ca. 55 Min“, „ca. 1 Std 30 Min“, „25–35 Min“, Wartezeit dahinter „+ …“
  // jeder Teil: „ca. 55 Min“, „ca. 1 Std 30 Min“, „25–35 Min“, „1–2 Tage“, danach höchstens ein Wort wie „aktiv“/„marinieren“
  const okPart = (p)=> /^(ca\. )?(\d+–\d+|\d+) (Min|Std|Tage?)( \d+ Min)?( [a-zäöüß][a-zäöüß ]*)?$|^(über Nacht|\d+ Std)( [a-zäöüß][a-zäöüß ]*)?$/i.test(p.trim());
  if(fm.time && !String(fm.time).split("+").every(okPart)) add(name, "!", `Zeitformat „${fm.time}“ (Vorbild: „ca. 1 Std 30 Min“, „25–35 Min“, „ca. 45 Min + über Nacht marinieren“)`);
  if(fm.active && !/^(ca\. )?\d{1,3} (Min|Std)( \d{1,2} Min)?$/.test(String(fm.active))) add(name, "!", `Arbeitszeit „${fm.active}“ (Vorbild: „ca. 40 Min“)`);
  if(/\d-\d/.test(String(fm.time || ""))) add(name, "!", `Zeitspanne mit Bindestrich statt „–“: „${fm.time}“`);

  // Foto, WebP, Bordeaux, PDF, Prompt
  if(!fm.image) add(name, "·", "kein Foto (Platzhalter-Kachel)");
  else{
    const img = fm.image.replace(/^\//, "");
    if(!fs.existsSync(path.join(ROOT, img))) add(name, "✗", `Foto fehlt: ${fm.image}`);
    const stem = img.replace(/\.(jpe?g|png)$/i, "");
    if(!fs.existsSync(path.join(ROOT, stem + "-480.webp"))) add(name, "!", "WebP fehlt – python3 tools/optimize-images.py " + img);
    if(!BORDEAUX.includes(`"${name}"`)) add(name, "!", "Bordeaux: kein Eintrag in CUT (assets/skins/bordeaux.js) – Rezeptseite ohne Teller-Sequenz");
  }
  if(!fs.existsSync(path.join(ROOT, `assets/pdf/${name}.pdf`))) add(name, "!", "PDF fehlt – node tools/build-pdfs.js (oder pdfs.yml nach dem Merge)");
  else if(fs.statSync(path.join(ROOT, `assets/pdf/${name}.pdf`)).mtimeMs + 60e3 < fs.statSync(path.join(ROOT, `_recipes/${name}.md`)).mtimeMs) add(name, "·", "Rezept neuer als das PDF – nach Änderungen neu erzeugen");
  if(promptKeys.size && !promptKeys.has(name) && !JSON.stringify(PROMPTS).includes(name)) add(name, "·", "kein Bild-Prompt in tools/image-prompts.json");

  // Text: Stil
  const text = (steps.join("\n") + "\n" + ings.map((i)=> i.item).join("\n")).replace(/\*\*[^*]+\*\*/g, "");
  if(/\[[^\]]*\|[^\]]*\]/.test(text)) add(name, "✗", "Mengen für andere Portionen „[… | …]“");
  if(/[A-Za-zäöüß]\*/.test(text)) add(name, "✗", "Sternchen hinter Zutaten");
  const sauce = text.match(/\b\w*[Ss]auce\b/g)?.filter((w)=> !/worcester|worcestershire|sriracha|hoisin|tabasco|sauce hollandaise/i.test(w));
  if(sauce && sauce.length) add(name, "!", `„Sauce“ statt „Soße“: ${[...new Set(sauce)].join(", ")}`);
  steps.forEach((s, i)=>{
    const head = s.replace(/^\*\*[^*]+\*\*\s*/, "").replace(/^[^:]{1,30}:\s+/, "");
    if(/^(Heize|Gib|Schneide|Brate|Koche|Mische|Lass|Rühre|Füge|Nimm|Stelle|Gieße|Würze|Serviere)\b/.test(head)) add(name, "!", `Schritt ${i + 1} nicht im Infinitiv: „${head.slice(0, 40)}…“`);
    if(/https?:\/\//.test(s)) add(name, "!", `Schritt ${i + 1} enthält einen Link`);
  });
  if(/^\s*\d+\.\s*(Tipp|Hinweis)/im.test(body)) add(name, "!", "Tipp als Schritt – besser unter „## Tipps“");
  // Strengere Prüfungen (Dez. 2026, 100er-Liste F66)
  if(!fm.date) add(name, "!", "date: fehlt (für „Neu für dich“ und die Sortierung)");
  if(steps.length === 1) add(name, "!", "nur ein Schritt – in einzelne Arbeitsschritte aufteilen");
  if(!/^## Tipps/m.test(body)) add(name, "·", "keine „## Tipps“");
  { const seenI = new Map();
    (fm.ingredients || []).forEach((i)=>{ if(i && (i.section || (!i.qty && !i.unit && /^\*.*\*$/.test(String(i.item || ""))))){ seenI.clear(); return; } if(!i) return; const k = `${String(i.item || "").toLowerCase().replace(/\s*\(.*?\)\s*/g, "").trim()}|${String(i.unit || "").toLowerCase()}`; if(!i.item) return; if(seenI.has(k) && !/zum|für|aufgeteilt|garnier/i.test(i.item)) add(name, "!", `Zutat doppelt: ${i.item} – zusammenfassen oder Zweck nennen („für die Soße“)`); seenI.set(k, 1); }); }
  ings.forEach((i)=>{ if(i.item && (i.qty === "" || i.qty == null) && String(i.unit || "").trim()) add(name, "!", `Einheit ohne Menge: ${i.unit} ${i.item}`); });
  if(fm.heat != null && !(Number.isInteger(fm.heat) && fm.heat >= 0 && fm.heat <= 3)) add(name, "✗", `heat: ${fm.heat} – nur 0 bis 3`);
  if(fm.fridge != null && !(Number.isInteger(fm.fridge) && fm.fridge >= 1 && fm.fridge <= 14)) add(name, "!", `fridge: ${fm.fridge} – Tage als ganze Zahl (1–14)`);
  if(fm.allergens != null && !Array.isArray(fm.allergens)) add(name, "✗", "allergens: muss eine Liste sein");
  { const STARCH = /reis|nudel|pasta|spaghetti|kartoffel|drilling|gnocchi|tortilla|naan|brot|bun|bao|pita|wrap|taco|rigatoni|paccheri|fettuccine|pommes|püree|couscous|bulgur|baguette|ciabatta|spätzle|blätterteig/i;
    const mainDish = !/Süßes & Backen|Saucen & Basics|Pizza & Brot|Burger & Sandwiches|Pasta/.test(String(fm.category || ""));
    if(mainDish && !(fm.sides || []).length && !(fm.sides_airfryer || []).length && !ings.some((i)=> STARCH.test(String(i.item || ""))) && !(fm.tags || []).some((t)=> /keto|low-carb/i.test(t)))
      add(name, "·", "keine Sättigungsbeilage – `sides:` aus _data/sides.yml setzen?"); }

  // Vorbereiten (Mise en place)
  const g = PREP.build({ steps, ingredients: ings, prep: fm.prep });
  const special = cats.some((c)=> /Süßes & Backen|Wochenendprojekt|Pizza & Brot/.test(c)) || (cats.includes("Knusprig & Frittiert") && /frittier/i.test(steps.join(" ")));
  if(special && !fm.prep) add(name, "!", "Back-/Frittier-/Mehrtagesrezept ohne `prep:` – Vorbereiten von Hand festlegen (node tools/prep-check.js " + name + ")");
  if(!g.start.length && !g.tasks.length) add(name, "·", "Vorbereiten: nichts erkannt");
  if(names.length){
    const lines = [...g.start.map((t)=> "▶ " + t.text), ...g.tasks.map((t)=> "• " + t.text), ...g.later.map((t)=> "⏳ " + t.text)];
    if(lines.length) add(name, "·", "Vorbereiten" + (g.manual ? " (von Hand)" : "") + ":\n      " + lines.join("\n      "));
  }
}

// Sprache der Rezeptnamen (I89): Schlüssel in _data/title_lang.yml müssen Rezepte sein, Werte kurze Sprachcodes
{
  const TL = loadYaml("_data/title_lang.yml") || {}, all = new Set(fs.readdirSync(path.join(ROOT, "_recipes")).filter((f)=> f.endsWith(".md")).map((f)=> f.slice(0, -3)));
  Object.entries(TL).forEach(([k, v])=>{
    if(!all.has(k)) add(k, "✗", "steht in _data/title_lang.yml, das Rezept gibt es nicht (umbenannt?)");
    else if(!/^[a-z]{2}$/.test(String(v))) add(k, "✗", `title_lang „${v}“ ist kein Sprachcode wie it/en/fr`);
  });
}

(async ()=>{
  if(withSite){
    let chromium;
    try{ ({ chromium } = require("playwright")); }
    catch{ ({ chromium } = require(path.join(require("child_process").execSync("npm root -g").toString().trim(), "playwright"))); }
    const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 430, height: 900 } });
    try{ await p.goto(BASE + "/gewuerzschrank/", { waitUntil: "load" }); }
    catch{ console.error(`Seite nicht erreichbar (${BASE}) – bauen und python3 -m http.server 8411 --directory _site starten.`); process.exit(2); }
    for(const name of files){
      // Einkaufsliste: Zutaten, die unter „Sonstiges“ landen
      const src = read(`_recipes/${name}.md`), fm = yaml.load(src.match(/^---\n([\s\S]*?)\n---/)[1]) || {};
      // Verwendungszeilen („Fett für die Form“, „Öl zum Braten“) kommen nicht auf die Liste
      const items = (fm.ingredients || []).filter((i)=> i && i.item && !/\b(für die form|zum braten|zum frittieren|für die arbeitsfläche)\b/i.test(i.item)).map((i)=> i.item);
      const other = await p.evaluate((items)=> items.filter((it)=> window.KOCHBUCH_SHOP.autoSection(window.KOCHBUCH_UTILS.shopName(it)) === "Sonstiges"), items);
      if(other.length) add(name, "!", `Einkaufsliste „Sonstiges“: ${other.join(", ")} – Stichwort in KEYWORDS (assets/shopping.js) ergänzen`);
    }
    // Kochmodus: Seite öffnet ohne Fehler, Restzeit, Zahl der Schritte
    const errs = [];
    p.on("pageerror", (e)=> errs.push(e.message));
    for(const name of files){
      errs.length = 0;
      await p.goto(`${BASE}/rezepte/${name}/`, { waitUntil: "load" }); await p.waitForTimeout(200);
      if(!(await p.$("#cookingModeQuick"))){ add(name, "✗", "Rezeptseite ohne Kochen-Knopf (nicht gebaut?)"); continue; }
      // Nährwerte/Preis (nutrition.js, U.price): welche Zutaten die Tabellen nicht kennen
      const nu = await p.evaluate(()=> ({ line: document.getElementById("nutriLine")?.textContent || "", why: window.KOCHBUCH_NUTRI ? window.KOCHBUCH_NUTRI(RECIPE_DATA.ingredients, RECIPE_DATA.baseServings, true) : null,
        price: (RECIPE_DATA.ingredients || []).filter((i)=> i && i.item && window.KOCHBUCH_UTILS.price.of({ qty: Number(i.qty) || null, unit: i.unit || "", item: i.item }) === null).map((i)=> i.item) }));
      if(!/kcal/.test(nu.line)) add(name, "!", `keine Nährwerte – unbekannt: ${(nu.why && nu.why.miss || []).join(", ") || "Wert außerhalb 40–3000 kcal"} (assets/nutrition.js)`);
      if(!/€/.test(nu.line)) add(name, "!", `kein Preis – unbekannt: ${nu.price.join(", ")} (PRICES in assets/utils.js)`);
      await p.click("#cookingModeQuick"); await p.waitForTimeout(250);
      if(errs.length) add(name, "✗", "JS-Fehler im Kochmodus: " + errs[0]);
      await p.evaluate(()=> localStorage.clear());
    }
    await b.close();
  }

  let errors = 0, warns = 0;
  for(const name of files){
    const r = (report.get(name) || []).filter(([lv])=> names.length || lv !== "·");
    if(!r.length) continue;
    console.log(`\n${name}`);
    r.forEach(([lv, t])=>{ console.log(`  ${lv} ${t}`); if(lv === "✗") errors++; if(lv === "!") warns++; });
  }
  console.log(`\n${files.length} Rezepte geprüft: ${errors} Fehler, ${warns} Warnungen.${withSite ? "" : " (Mit --site auch Einkaufsliste und Kochmodus.)"}`);
  process.exit(errors ? 1 : 0);
})();
