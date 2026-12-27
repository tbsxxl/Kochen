// Nährwerte ungefähr (Dez. 2026): kcal und Eiweiß je Portion aus einer kleinen Tabelle (je 100 g roh; Stückgewicht in g).
// Nur eine Schätzung – angezeigt wird sie erst, wenn fast alle Zutaten bekannt sind (`KOCHBUCH_NUTRI(ingredients, servings)`).
(()=>{
  "use strict";
  // [Muster, kcal, Eiweiß g, Stück g] – Speziellere zuerst
  const T = [
    [/salz|pfeffer|backpulver|natron|hefe|essig|wasser|zitronenschale|lorbeer|raucharoma|liquid smoke|msg|glutamat|würzmix|würzkraft|kumin|nelke|vanille|chiliflocken|gewürz|pulver|kreuzkümmel|kurkuma|zimt|oregano|thymian|rosmarin|muskat|garam|kardamom|koriander(saat|samen)/, 0, 0, 0],
    [/brühe|fond\b|bouillon/, 5, 0.5, 0], [/scharfe soße|hot sauce|tabasco|redhot/, 20, 1, 0], [/eistee/, 25, 0, 0],
    [/blätterteig|pizzateig/, 400, 6, 0], [/öl\b|öl$|ghee|schmalz/, 884, 0, 0], [/erdnussbutter/, 590, 25, 0], [/butter(?!milch)/, 740, 0.7, 0], [/margarine/, 720, 0, 0],
    [/hähnchen(brust|filet)|putenbrust|pute/, 110, 23, 150], [/hähnchen(keule|schenkel)|hähnchenflügel|chicken wings|wings/, 190, 18, 200], [/hähnchen|huhn|chicken/, 150, 20, 150],
    [/rinderhack|hackfleisch|hack/, 250, 18, 0], [/short.?rib|rippe|rinderbrust/, 180, 12, 400], [/steak|hüftsteak|filet|entrecote|rumpsteak|rib.?eye|roastbeef|rind/, 170, 21, 200],
    [/kalbsschnitzel/, 110, 21, 160], [/entenbrust|ente/, 200, 19, 300], [/speck|bacon|pancetta|guanciale/, 450, 14, 0], [/spareribs/, 150, 9, 1000], [/schweinebauch|bauch/, 290, 16, 1000], [/schwein|kotelett|nacken|pulled pork/, 180, 20, 0],
    [/schinken|prosciutto/, 250, 25, 15], [/chorizo|salami/, 450, 22, 0],
    [/lachs/, 200, 20, 125], [/garnele|shrimp|scampi/, 80, 18, 15], [/thunfisch/, 120, 26, 150], [/fisch|kabeljau|dorsch|pangasius|seelachs|tilapia/, 85, 17, 150],
    [/parmesan|pecorino|grana/, 400, 35, 0], [/mozzarella|burrata/, 250, 18, 125], [/feta|halloumi/, 270, 17, 200], [/cheddar|gouda|emmentaler|provolone|käse/, 380, 25, 0],
    [/mascarpone/, 430, 5, 0], [/frischkäse|ricotta/, 250, 7, 0], [/kokosmilch/, 190, 2, 400], [/schlagsahne|sahne|crème|creme fraiche|schmand/, 300, 2.5, 200],
    [/saure sahne|joghurt/, 70, 4, 150], [/quark/, 80, 12, 250], [/buttermilch|milch/, 60, 3.4, 0], [/eigelb/, 330, 16, 18], [/eiweiß/, 50, 11, 33], [/\bei(er)?\b|^eier?$/, 150, 13, 60],
    [/tomaten.*(dose|gehackt|geschält|passiert)|passata|stückige tomaten/, 25, 1.2, 400], [/tomatenmark/, 90, 4.5, 0],
    [/sojasoße|fischsoße|worcester/, 60, 6, 0], [/austernsoße|hoisin|teriyaki|sriracha|ketchup|bbq|sweet chili|gochujang/, 150, 2, 0], [/mayonnaise|mayo/, 680, 1, 0], [/senf/, 100, 6, 0],
    [/honig|ahornsirup|sirup|agave/, 310, 0.3, 0], [/zucker/, 400, 0, 0], [/cola/, 42, 0, 330], [/wein|marsala/, 85, 0, 0], [/amaretto|likör|rum|cognac|bourbon|whisk/, 250, 0, 0], [/konfitüre|marmelade/, 250, 0.5, 0],
    [/pesto/, 450, 5, 0], [/tofu/, 150, 16, 200], [/miso/, 200, 12, 0], [/currypaste/, 110, 2, 0], [/dalsoße/, 100, 3, 0], [/kochcreme/, 150, 1, 0], [/salsa/, 35, 1.5, 0], [/trüffel/, 30, 6, 0],
    [/pommes/, 150, 2.5, 0], [/taco/, 470, 7, 12], [/stir fry|wokgemüse|gemüsemischung/, 30, 1.5, 0],
    [/nudel|pasta|spaghetti|penne|rigatoni|paccheri|tagliatelle|linguine|lasagne|fusilli|orzo|makkaroni|mie/, 355, 12, 0], [/gnocchi/, 150, 4, 0], [/reis|basmati|jasmin/, 350, 7, 0],
    [/rote linsen|linsen/, 340, 24, 0], [/(kichererbsen|bohnen)[^,]*,?\s*(getrocknet|trocken)|getrocknete (kichererbsen|bohnen)/, 360, 20, 0], [/kichererbsen|bohnen/, 120, 7, 400], [/mehl|grieß/, 350, 10, 0], [/stärke/, 350, 0.5, 0], [/paniermehl|semmelbrösel|panko/, 370, 11, 0],
    [/brioche|bun|brötchen/, 280, 9, 70], [/baguette|ciabatta|brot|toast/, 260, 8.5, 40], [/tortilla|wrap/, 300, 8, 60], [/naan/, 290, 9, 90], [/bao/, 230, 7, 40],
    [/löffelbiskuit|biskuit/, 390, 8, 7], [/keks|cookie/, 480, 6, 0], [/schokolade/, 540, 6, 0], [/kakao/, 230, 20, 0], [/espresso|kaffee/, 2, 0.1, 0],
    [/cashew|mandel|erdnuss|walnuss|haselnuss|pinienkern|pistazie|nüsse/, 600, 20, 0], [/sesam/, 570, 18, 0], [/kokosraspel/, 660, 7, 0], [/rosinen|cranberr/, 300, 3, 0],
    [/süßkartoffel/, 86, 1.6, 250], [/kartoffel|drilling/, 77, 2, 100], [/lauchzwiebel|frühlingszwiebel/, 32, 1.8, 15], [/zwiebel|schalotte/, 40, 1.2, 100], [/knoblauch/, 150, 6, 4], [/ingwer/, 80, 1.8, 20],
    [/cherrytomate|kirschtomate|tomate/, 18, 0.9, 80], [/paprika/, 30, 1, 160], [/zucchini/, 17, 1.2, 250], [/aubergine/, 25, 1, 300], [/karotte|möhre/, 41, 0.9, 80],
    [/brokkoli/, 34, 2.8, 400], [/blumenkohl|romanesco/, 25, 2, 700], [/spinat|rucola|salat|pak choi|mangold|kohl/, 25, 2.5, 200], [/champignon|pilz/, 22, 3, 0],
    [/porree|lauch/, 30, 1.5, 200], [/sellerie|fenchel/, 20, 1, 250], [/kürbis/, 30, 1, 1000], [/gurke/, 15, 0.6, 400], [/avocado/, 160, 2, 170], [/mais/, 90, 3, 140], [/erbsen/, 80, 5, 0],
    [/chili|jalape/, 40, 2, 10], [/zitrone|limette/, 30, 1, 80], [/orange/, 47, 1, 180], [/apfel|birne/, 52, 0.3, 150], [/banane/, 90, 1, 120], [/mango|ananas|aprikose|beeren/, 55, 0.8, 200],
    [/petersilie|basilikum|schnittlauch|dill|minze|koriander|salbei|kräuter/, 40, 3, 0], [/oliven/, 145, 1, 4], [/kapern/, 25, 2, 0]
  ];
  const PIECE = { bund: 30, dose: 400, dosen: 400, packung: 200, pck: 200, becher: 200, glas: 300, zehe: 4, zehen: 4, scheibe: 25, scheiben: 25, stange: 200, stangen: 200, knolle: 50, knollen: 50, kopf: 600, köpfe: 600, handvoll: 30, beutel: 125, leiter: 1000, leitern: 1000, blatt: 15, blätter: 15, kugel: 125, kugeln: 125 };
  function grams(q, unit, name, piece){
    const u = String(unit || "").toLowerCase().replace(/\.$/, "");
    const oil = /öl\b|öl$/.test(name);
    if(u === "g") return q; if(u === "kg") return q * 1000; if(u === "ml") return q; if(u === "l") return q * 1000; if(u === "cl") return q * 10;
    if(u === "el") return q * (oil ? 10 : 12); if(u === "tl") return q * (oil ? 4 : 4); if(u === "prise" || u === "prisen" || u === "msp") return 0;
    if(/^stange/.test(u) && /sellerie/.test(name)) return q * 40;   // eine Stange Staudensellerie, nicht die ganze Staude
    if(PIECE[u] !== undefined) return q * (u.startsWith("zehe") ? 4 : u === "bund" || u === "handvoll" ? PIECE[u] : piece || PIECE[u]);
    if(!u || u === "stück" || u === "stk") return piece ? q * piece : null;
    return null;
  }
  window.KOCHBUCH_NUTRI = function(ings, servings, why){
    let kcal = 0, prot = 0, known = 0, all = 0; const miss = [], rows = [];
    let part = 1;   // Marinade/Panade: das meiste bleibt in der Schüssel
    for(const i of ings || []){
      if(i && i.section){ part = /^(\S*marinade|\S*panade|(flüssige|trockene|knusprige) panade|panier|mehlmischung|zum wenden)/i.test(i.section) ? 0.35
        : /dip|ranch|hot.?honey|zum (dippen|tunken)/i.test(i.section) ? 0.5 : 1; continue; }   // Dips: etwa die Hälfte wird gegessen
      if(!i || !i.item) continue;
      const name = String(i.item).toLowerCase().split(/\s(?:oder|zum|für)\s|\(/)[0];
      const q = typeof i.qty === "number" ? i.qty : Number(String(i.qty ?? "").replace(",", "."));
      const hit = T.find(([re])=> re.test(name));
      if(hit && hit[1] === 0){ continue; }
      // Öl zum Ausbacken/Frittieren ohne Menge: etwa 10 g je Portion bleiben im Essen (Dez. 2026, vorher zählte es gar nicht)
      if(hit && /öl\b|öl$/.test(name) && /frittier|ausback/.test(String(i.item).toLowerCase()) && String(i.qty ?? "").trim() === "" && servings > 0){
        const gg = 10 * servings * part; kcal += hit[1] * gg / 100; prot += hit[2] * gg / 100; if(why) rows.push([i.item, Math.round(gg), Math.round(hit[1] * gg / 100), 0]); continue;
      }
      if(!isFinite(q) || q <= 0 || String(i.qty ?? "").trim() === "") continue;   // „n. B.“ zählt nicht
      all++;
      if(!hit){ miss.push(i.item); continue; }
      const g = grams(q, i.unit, name, hit[3]);
      if(g === null){ miss.push(`${i.item} [${i.unit || "ohne Einheit"}]`); continue; }
      const gg = (/frittier/.test(String(i.item).toLowerCase()) ? g * 0.05 : /öl\b|öl$/.test(name) && g > 150 ? g * 0.1 : g) * part;   // Frittieröl: nur ein Teil bleibt im Essen
      known++; kcal += hit[1] * gg / 100; prot += hit[2] * gg / 100; if(why) rows.push([i.item, Math.round(gg), Math.round(hit[1] * gg / 100), Math.round(hit[2] * gg / 100)]);
    }
    const k = kcal / servings;
    if(why) return { rows, miss, share: all ? known / all : 0, kcal: Math.round(k) };   // für tools/nutri-check (welche Zutaten fehlen)
    if(!all || known / all < 0.85 || !(servings > 0)) return null;
    if(k < 40 || k > 3000) return null;   // eher eine Lücke in der Tabelle
    return { kcal: Math.round(k / 10) * 10, protein: Math.round(prot / servings) };
  };
  // Stückgewicht einer Zutat in g (für „≈ 150 g“ in der Zutatenliste, Dez. 2026), sonst 0
  window.KOCHBUCH_NUTRI.pieceGrams = (item)=>{ const name = String(item || "").toLowerCase().split(/\s(?:oder|zum|für)\s|\(/)[0]; const hit = T.find(([re])=> re.test(name)); return hit && hit[1] > 0 ? hit[3] || 0 : 0; };
  // Kurzform aus /assets/recipes-min.json: q = [[Menge, Einheit, Zutat], [null, null, null, "Abschnitt"], …]
  window.KOCHBUCH_NUTRI.fromQ = (q)=> (q || []).map((x)=> x && x[2] ? { qty: x[0], unit: x[1] || "", item: x[2] } : x && x[3] ? { section: x[3] } : null).filter(Boolean);
  // Je Portion: { kcal, protein, eur } (jeweils null, wenn unbekannt) – für Wochenplan, Budget und Rezeptliste
  window.KOCHBUCH_NUTRI.facts = (ings, servings)=>{
    const n = Number(servings) || 1, U = window.KOCHBUCH_UTILS;
    const nv = window.KOCHBUCH_NUTRI(ings, n);
    let eur = null;
    if(U && U.price){
      const items = (ings || []).filter((i)=> i && i.item).map((i)=> ({ qty: U.tryNum ? U.tryNum(i.qty) : Number(i.qty), unit: i.unit || "", item: i.item }));
      const sum = U.price.total(items); if(sum) eur = sum / n;
    }
    return { kcal: nv ? nv.kcal : null, protein: nv ? nv.protein : null, eur };
  };
})();
