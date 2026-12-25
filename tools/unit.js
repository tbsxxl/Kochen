// Unit-Tests der Kernlogik im echten Browser (Dez. 2026, 100er-Liste A5/A6): Mengen, Einkaufsliste, Zeiten, Ersatz, 3-Wege-Merge.
// Seite bauen, ausliefern (python3 -m http.server 8411 --directory _site), dann: node tools/unit.js [http://localhost:8411]
const { chromium } = require("playwright");
const BASE = process.argv[2] || "http://localhost:8411";

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(BASE + "/shopping/");
  await page.waitForFunction(() => window.KOCHBUCH_UTILS && window.KOCHBUCH_ACCOUNT);
  await page.addScriptTag({ url: BASE + "/assets/subs.js" });
  const fails = await page.evaluate(() => {
    const U = window.KOCHBUCH_UTILS, M = window.KOCHBUCH_ACCOUNT._merge3, out = [];
    const eq = (name, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g !== w) out.push(`${name}: erwartet ${w}, bekommen ${g}`); };
    const ok = (name, cond) => { if (!cond) out.push(name); };

    // --- Mengen ---
    eq("roundSmart Drittel", [1/3, 2/3, 1 + 1/3, 0.5, 0.25, 0.75, 1.5].map((n) => U.roundSmart(n, "EL")), ["⅓", "⅔", "1⅓", "½", "¼", "¾", "1½"]);
    eq("roundSmart ganz", [0.98, 2, 10.4, 12.6].map((n) => U.roundSmart(n, "")), ["1", "2", "10", "13"]);
    eq("roundSmart Gramm", [[333, "g"], [12.4, "g"], [2.25, "ml"], [1.234, "kg"]].map(([n, u]) => U.roundSmart(n, u)), ["335", "12", "2,3", "1,23"]);
    eq("roundSmart ohne Zahl", U.roundSmart(NaN, "g"), "");
    // D24: Essenszeit am Wochenende
    { const a = localStorage.getItem("kochbuch.ui.eatTime"), b = localStorage.getItem("kochbuch.ui.eatTimeWe");
      localStorage.setItem("kochbuch.ui.eatTime", JSON.stringify("18:30")); localStorage.removeItem("kochbuch.ui.eatTimeWe");
      const sat = new Date(2026, 11, 26, 12), wed = new Date(2026, 11, 23, 12);
      const r1 = [U.eatTime(sat), U.eatTime(wed)];
      U.eatTime.set("13:00", sat); const r2 = [U.eatTime(sat), U.eatTime(wed)];
      U.eatTime.setWeekend(""); const r3 = U.eatTime(sat);
      eq("eatTime Wochenende", [r1, r2, r3], [["18:30", "18:30"], ["13:00", "18:30"], "18:30"]);
      a === null ? localStorage.removeItem("kochbuch.ui.eatTime") : localStorage.setItem("kochbuch.ui.eatTime", a);
      b === null ? localStorage.removeItem("kochbuch.ui.eatTimeWe") : localStorage.setItem("kochbuch.ui.eatTimeWe", b); }
    // Satzsuche (50er-Liste 3 Nr. 47): parseQuery zerlegt Sätze in Filter, ein Wort bleibt Suche
    { const P = U.parseQuery;
      const a1 = P("schnell vegetarisch ohne pilze unter 30 min");
      eq("parseQuery Satz", [a1.quick.sort(), a1.maxMin, a1.without, a1.text], [["schnell", "veg"], 30, ["pilze"], ""]);
      const a2 = P("Pasta mit Feta bis 1 Std");
      eq("parseQuery Stunde + Rest", [a2.maxMin, a2.text], [60, "pasta feta"]);
      eq("parseQuery ein Wort", [P("Curry").text, P("Curry").quick.length], ["curry", 0]);
      const a3 = P("vegan nicht scharf");
      eq("parseQuery vegan mild", a3.quick.sort(), ["mild", "vegan"]);
      eq("parseQuery leer", P("").text, ""); }
    eq("tryNum", ["1,5", "", null, "½", "1½", "⅓", 3].map(U.tryNum), [1.5, null, null, 0.5, 1.5, 1/3, 3]);
    eq("normUnit", ["Esslöffel", "tsp", "Gramm", "Stück", "Dose"].map(U.normUnit), ["EL", "TL", "g", "Stk", "Dose"]);

    // --- Namen für die Einkaufsliste ---
    eq("shopName", ["Knoblauch, fein gehackt", "Butter, weich", "Tomaten aus der Dose", "Zwiebel, in Streifen"].map(U.shopName), ["Knoblauch", "Butter", "Tomaten aus der Dose", "Zwiebel"]);
    eq("nameKey", ["Tomaten", "Eier", "Zwiebeln", "Karotten"].map(U.nameKey), ["tomate", "ei", "zwiebel", "karotte"]);

    // --- Einkaufsliste zusammenzählen ---
    const keep = localStorage.getItem("kochbuch.shopping"), keepSp = localStorage.getItem("kochbuch.spices");
    localStorage.setItem("kochbuch.shopping", "[]"); localStorage.setItem("kochbuch.spices", "{}");
    U.mergeIntoShopping([{ qty: 1, unit: "EL", item: "Sojasoße" }, { qty: 3, unit: "TL", item: "Sojasoße" }, { qty: 200, unit: "g", item: "Mehl" }, { qty: 0.3, unit: "kg", item: "Mehl" },
      { qty: 2, unit: "Zehen", item: "Knoblauch" }, { qty: 1, unit: "Zehe", item: "Knoblauch, gehackt" }, { qty: 2, unit: "", item: "Tomaten" }, { qty: 1, unit: "", item: "Tomate" },
      { qty: "n. B.", unit: "", item: "Salz" }, { qty: "", unit: "", item: "Mehl für die Arbeitsfläche" }], "Test");
    const list = JSON.parse(localStorage.getItem("kochbuch.shopping"));
    const get = (w) => list.find((e) => U.nameKey(e.item) === U.nameKey(w));
    eq("Sojasoße EL+TL", [get("Sojasoße").qty, get("Sojasoße").unit], [2, "EL"]);
    eq("Mehl g+kg", [get("Mehl").qty, get("Mehl").unit], [500, "g"]);
    eq("Knoblauch Zehen", get("Knoblauch").qty, 3);
    eq("Tomaten Einzahl/Mehrzahl", [get("Tomaten").qty, get("Tomaten").item], [3, "Tomaten"]);
    ok("Salz ohne Menge steht drauf", !!get("Salz"));
    ok("Mehl für die Arbeitsfläche fällt weg", list.filter((e) => /mehl/i.test(e.item)).length === 1);
    if (keep === null) localStorage.removeItem("kochbuch.shopping"); else localStorage.setItem("kochbuch.shopping", keep);
    if (keepSp === null) localStorage.removeItem("kochbuch.spices"); else localStorage.setItem("kochbuch.spices", keepSp);

    // --- Zeiten ---
    eq("stepMinutes", ["ca. 20 Min köcheln", "1 Std 30 Min schmoren", "25–35 Min backen", "Kurz anbraten", "4½ Stunden garen"].map(U.stepMinutes), [20, 90, 35, 0, 270]);
    eq("stepWait Nacht", U.stepWait("über Nacht marinieren").min, 480);
    eq("stepWait ruhen", U.stepWait("30 Min ruhen lassen").min, 30);
    eq("activeMin", [
      U.activeMin(["Zwiebeln anbraten.", "Im Ofen ca. 3 Std schmoren.", "Püree zubereiten."], "ca. 4 Std"),
      U.activeMin(["Reis 10 Min köcheln.", "Hähnchen braten."], "ca. 30 Min"),
      U.activeMin(["2 Std schmoren."], "ca. 20 Min aktiv + 1–2 Tage Vorlauf"),
      U.activeMin([], "ca. 5 Std", "ca. 40 Min")
    ], [60, 0, 0, 40]);
    { const F = U.fuzzy, h = F.fold("Hähnchenbrust in Pfefferrahmsoße mit Spaghetti Bolognese");
      eq("fuzzy", ["haehnchen", "hahnchen", "spagetti", "bolognsee", "pfeferrahm", "reis", "lachs"].map((t) => F.match(t, h)), [true, true, true, true, true, false, false]); }
    eq("timeParts", ["ca. 1 Std 30 Min", "25–35 Min", "ca. 45 Min + über Nacht marinieren"].map((t) => { const p = U.timeParts(t); return [p.active, p.wait]; }), [[90, 0], [35, 0], [45, 1200]]);

    // --- Ersatz (assets/subs.js lädt nur auf der Rezeptseite – hier eigens nachgeladen) ---
    const sub = (x) => window.KOCHBUCH_SUBS(x);
    ok("Ersatz Brühe → Pulver", /Brühpulver/.test(sub("Gemüsebrühe")));
    ok("Ersatz Pulver → Brühe", /Brühe/.test(sub("Gemüsebrühpulver")));
    ok("Rucola nicht Cola", !/Malzbier/.test(sub("Rucola")));
    ok("Knoblauch nicht Lauch", /Knoblauchpulver/.test(sub("Knoblauch")));
    ok("Dillgurken nicht Dill", /Gurken|Cornichon/.test(sub("Dillgurken")));
    ok("jede Zutat hat einen Tipp", ["Salz", "Pfeffer", "Öl", "Wasser", "Zwiebel", "Hefe", "Currypaste"].every((x) => sub(x)));

    // --- Versionierte Speicherformate (20er-Liste 18) ---
    {
      const keep = {}; ["kochbuch.shopping", "kochbuch.plan", "kochbuch.notes", "kochbuch.schema", "kochbuch.broken.kochbuch.notes", "kochbuch.avoid"].forEach((k) => keep[k] = localStorage.getItem(k));
      localStorage.removeItem("kochbuch.schema"); localStorage.removeItem("kochbuch.broken.kochbuch.notes");
      localStorage.setItem("kochbuch.shopping", JSON.stringify([{ item: "Milch" }, null, "Text", { item: "Brot", qty: 1 }]));
      localStorage.setItem("kochbuch.plan", JSON.stringify({ "2026-12-20": { id: "/rezepte/a/" }, "2026-12-21": [{ id: "/rezepte/b/" }, 5], "2026-12-22": "x" }));
      localStorage.setItem("kochbuch.notes", "{kaputt");
      localStorage.setItem("kochbuch.avoid", JSON.stringify(["Pilze", 3, ""]));
      window.KOCHBUCH_STORE.check();
      eq("Speicher: Einkaufsliste nur Objekte", JSON.parse(localStorage.getItem("kochbuch.shopping")).map((e) => e.item), ["Milch", "Brot"]);
      eq("Speicher: Plan-Tage als Listen", JSON.parse(localStorage.getItem("kochbuch.plan")), { "2026-12-20": [{ id: "/rezepte/a/" }], "2026-12-21": [{ id: "/rezepte/b/" }] });
      eq("Speicher: Unlesbares beiseitegelegt", [localStorage.getItem("kochbuch.notes"), localStorage.getItem("kochbuch.broken.kochbuch.notes")], [null, "{kaputt"]);
      eq("Speicher: Gemieden nur Texte", JSON.parse(localStorage.getItem("kochbuch.avoid")), ["Pilze"]);
      eq("Speicher: Version gemerkt", JSON.parse(localStorage.getItem("kochbuch.schema"))["kochbuch.plan"], 1);
      // Zweiter Lauf ändert nichts mehr (Schritte laufen nur einmal)
      localStorage.setItem("kochbuch.shopping", JSON.stringify([null])); window.KOCHBUCH_STORE.check();
      eq("Speicher: Schritt läuft nur einmal", JSON.parse(localStorage.getItem("kochbuch.shopping")), [null]);
      Object.entries(keep).forEach(([k, v]) => v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v));
    }

    // --- Funktions-Inventur (20er-Liste 10): Kennung statt Inhalt, Rezeptseiten zusammengefasst ---
    window.KOCHBUCH_USAGE.reset();
    const ub = document.createElement("button"); ub.id = "unitUseBtn"; ub.setAttribute("aria-label", "Testknopf"); document.body.appendChild(ub);
    const ua = document.createElement("a"); ua.href = "/rezepte/irgendwas/"; ua.textContent = "Geheimes Rezept"; ua.addEventListener("click", (e) => e.preventDefault()); document.body.appendChild(ua);
    ub.click(); ub.click(); ua.click();
    const uc = window.KOCHBUCH_USAGE.get().c;
    eq("Nutzung zählt Knöpfe", uc.unitUseBtn && [uc.unitUseBtn[0], uc.unitUseBtn[2]], [2, "Testknopf"]);
    ok("Nutzung fasst Rezeptseiten zusammen, ohne Namen", uc["link /rezepte/*"] && uc["link /rezepte/*"][2] === "" && !JSON.stringify(uc).includes("Geheim"));
    ub.remove(); ua.remove(); window.KOCHBUCH_USAGE.reset();

    // --- 3-Wege-Merge ---
    const base = { a: 1, b: 1, c: 1 }, local = { a: 2, b: 1 }, remote = { a: 1, b: 3, c: 1, d: 4 };
    eq("merge3 Objekt", M("kochbuch.freezer", base, local, remote), { a: 2, b: 3, d: 4 });
    const sb = [{ item: "Milch", unit: "l", qty: 1 }], sl = [{ item: "Milch", unit: "l", qty: 1, checked: true }, { item: "Brot", unit: "", qty: 1 }], sr = [{ item: "Milch", unit: "l", qty: 1 }, { item: "Eier", unit: "", qty: 6 }];
    eq("merge3 Einkaufsliste", M("kochbuch.shopping", sb, sl, sr).map((e) => e.item + (e.checked ? "✓" : "")), ["Brot", "Eier", "Milch✓"]);
    eq("merge3 Löschen hier", M("kochbuch.freezer", { x: 1 }, {}, { x: 1 }), {});
    eq("merge3 Notizen neuer gewinnt", M("kochbuch.notes", { r: { t: 1, text: "a" } }, { r: { t: 3, text: "lokal" } }, { r: { t: 2, text: "server" } }).r.text, "lokal");
    const st = M("kochbuch.stats", { r: { cookedCount: 1, history: ["2026-12-01"] } }, { r: { cookedCount: 2, history: ["2026-12-05", "2026-12-01"] } }, { r: { cookedCount: 2, history: ["2026-12-03", "2026-12-01"] } }).r;
    eq("merge3 Gekocht beide Seiten", [st.cookedCount, st.history], [3, ["2026-12-05", "2026-12-03", "2026-12-01"]]);
    // Härtetest (A6): 500 zufällige Fälle mit zwei Geräten. Regeln: nur eine Seite geändert → diese gewinnt; beide gleich →
    // gleich; Schlüssel, die nur eine Seite angefasst hat, gehen nie verloren; Ergebnis unabhängig von der Reihenfolge der Schlüssel.
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let n = 0; n < 500; n++) {
      const b = {}, keys = ["a", "b", "c", "d", "e", "f"];
      keys.forEach((k) => { if (rnd() < 0.6) b[k] = Math.floor(rnd() * 5); });
      const edit = (o) => { const c = { ...o }; keys.forEach((k) => { const r = rnd(); if (r < 0.15) delete c[k]; else if (r < 0.35) c[k] = 10 + Math.floor(rnd() * 5); }); return c; };
      const l = edit(b), r = edit(b), m = M("kochbuch.freezer", b, l, r);
      for (const k of keys) {
        const lc = JSON.stringify(l[k]) !== JSON.stringify(b[k]), rc = JSON.stringify(r[k]) !== JSON.stringify(b[k]);
        if (lc && !rc && JSON.stringify(m[k]) !== JSON.stringify(l[k])) { out.push(`merge3 Fall ${n}: nur hier geändert (${k}) ging verloren`); break; }
        if (rc && !lc && JSON.stringify(m[k]) !== JSON.stringify(r[k])) { out.push(`merge3 Fall ${n}: nur am Server geändert (${k}) ging verloren`); break; }
        if (!lc && !rc && JSON.stringify(m[k]) !== JSON.stringify(b[k])) { out.push(`merge3 Fall ${n}: unveränderter Schlüssel ${k} verändert`); break; }
      }
      if (JSON.stringify(M("kochbuch.freezer", b, l, b)) !== JSON.stringify(l)) out.push(`merge3 Fall ${n}: Server unverändert → muss lokal sein`);
      if (JSON.stringify(M("kochbuch.freezer", b, b, r)) !== JSON.stringify(r)) out.push(`merge3 Fall ${n}: lokal unverändert → muss Server sein`);
      if (out.length > 5) break;
    }
    return out;
  });
  await browser.close();
  if (fails.length) { console.error("✗ " + fails.join("\n✗ ")); process.exit(1); }
  console.log("unit: alle Prüfungen bestanden");
})().catch((e) => { console.error(e); process.exit(1); });
