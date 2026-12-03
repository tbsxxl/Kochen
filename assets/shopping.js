(function(){
  const U = window.KOCHBUCH_UTILS;
  const UI = window.KOCHBUCH_UI || {};
  const listEl = document.querySelector("#shopList");
  const clearCheckedBtn = document.querySelector("#clearChecked");
  const clearAllBtn = document.querySelector("#clearAll");
  const addInput = document.querySelector("#addShopItem");
  const addBtn = document.querySelector("#addShopBtn");
  const key = "kochbuch.shopping";

  function getList(){ try{ return JSON.parse(localStorage.getItem(key) || "[]"); }catch{ return []; } }
  function setList(v){ try{ localStorage.setItem(key, JSON.stringify(v)); }catch{} }

  // Supermarkt-Abteilungen in Laufreihenfolge. Zuordnung per Stichwort; die Prüfreihenfolge
  // (MATCH_ORDER) ist wichtig, damit z. B. „Kokosmilch“ nicht im Kühlregal landet.
  // Präfixe: "=wort" ganzes Wort, "^wort" Wortanfang, "~wort" Wortende, sonst Teilstring.
  const SECTIONS = [
    "Obst & Gemüse", "Brot & Backwaren", "Fleisch & Fisch", "Kühlregal",
    "Nudeln, Reis & Getreide", "Konserven & Saucen", "Gewürze & Öle",
    "Backen & Süßes", "Tiefkühl", "Getränke", "Sonstiges"
  ];
  const EARLY_BAKING = ["backpulver", "kakaopulver", "vanillezucker", "puderzucker", "stärke", "starch", "natron",
    "sirup", "dicksaft", "kokosraspeln", "raspel"];
  const KEYWORDS = {
    "Konserven & Saucen": ["kokosmilch", "passata", "tomatenmark", "pelati", "san marzano", "brühe", "fond", "bouillon",
      "sojasauce", "sojasoße", "fischsauce", "austernsauce", "worcester", "ketchup", "mayonnaise", "=mayo", "senf",
      "honig", "erdnussbutter", "sambal", "sriracha", "gochujang", "hoisin", "tahini", "pesto", "=oliven", "kapern",
      "kichererbsen", "kidney", "schwarze bohnen", "weiße bohnen", "linsen", "=mais", "paste", "apfelmus", "konfitüre",
      "salsa", "miso", "ketjap", "sauce", "soße", "dose", "chutney", "butterbohnen", "cannellini"],
    "Gewürze & Öle": ["pulver", "=msg", "glutamat", "granulat", "chiliflocken", "garam masala", "kreuzkümmel", "kumin", "cumin", "kurkuma",
      "zimt", "muskat", "pfeffer", "pepper", "~salz", "=salt", "oregano", "majoran", "lorbeer", "gewürz", "würz",
      "essig", "~öl", "=öl", "gochugaru", "vanilleextrakt", "sesam", "samen", "körner", "nelke", "sternanis",
      "kardamom", "aroma"],
    "Kühlregal": ["milch", "sahne", "schmand", "crème", "creme", "joghurt", "quark", "butter", "käse", "cheese",
      "mozzarella", "parmesan", "pecorino", "grana", "feta", "halloumi", "cheddar", "provolone", "gouda", "leicester",
      "emmentaler", "mascarpone", "ricotta", "burrata", "=ei", "=eier", "eigelb", "eiweiß", "speck", "bacon", "pancetta",
      "guanciale", "schinken", "prosciutto", "frische hefe", "frischhefe", "gnocchi", "tofu", "margarine"],
    "Fleisch & Fisch": ["^hack", "rinderhack", "schweinehack", "rind", "schwein", "hähnchen", "huhn", "hühner",
      "chicken", "pute", "ente", "lamm", "steak", "filet", "bauch", "wurst", "chorizo", "lachs", "fisch", "kabeljau", "pangasius",
      "garnele", "shrimp", "short rib", "rippchen", "ribs", "wings", "keule", "entrecôte", "rib-eye", "ribeye",
      "roastbeef", "kotelett", "schnitzel", "gulasch", "nacken"],
    "Brot & Backwaren": ["brot", "brötchen", "=bun", "=buns", "toast", "baguette", "ciabatta", "tortilla", "wrap",
      "naan", "pita", "croissant", "tacoschale"],
    "Nudeln, Reis & Getreide": ["nudel", "pasta", "spaghetti", "penne", "rigatoni", "paccheri", "fettuccine", "fusilli",
      "tagliatelle", "linguine", "lasagne", "reis", "couscous", "bulgur", "quinoa", "haferflocken", "panko",
      "paniermehl", "semmelbrösel", "ramen", "udon", "glasnudel", "polenta"],
    "Backen & Süßes": ["mehl", "zucker", "vanille", "schokolade", "kakao", "hefe", "kekse", "löffelbiskuit",
      "gelatine", "rosinen", "mandel", "nüsse", "nuss", "cashew", "walnuss", "pinienkerne", "marmelade", "streusel"],
    "Getränke": ["wein", "wodka", "likör", "guinness", "=bier", "bier ", "=cola", "wasser", "saft", "sprite", "espresso", "kaffee", "sekt", "=tee",
      "eistee", "bourbon", "champagner", "amaretto", "rum", "whisky"],
    "Obst & Gemüse": ["zwiebel", "knoblauch", "romanesco", "karotte", "möhre", "sellerie", "paprika", "tomate", "kartoffel",
      "zucchini", "aubergine", "brokkoli", "blumenkohl", "spinat", "salat", "rucola", "gurke", "lauch", "porree",
      "pilz", "champignon", "ingwer", "chili", "jalapeño", "jalapeno", "limette", "zitrone", "orange", "apfel",
      "banane", "beere", "kiwi", "mango", "ananas", "pfirsich", "avocado", "schalotte", "koriander", "petersilie",
      "basilikum", "minze", "schnittlauch", "thymian", "rosmarin", "kräuter", "salbei", "dill", "kohl", "spargel",
      "fenchel", "radieschen", "rettich", "rote bete", "kürbis", "bohnen", "süßkartoffel", "zitronengras", "pak choi", "stir fry", "coleslaw", "peperoni", "trüffel"]
  };
  const MATCH_ORDER = ["Konserven & Saucen", "Gewürze & Öle", "Kühlregal", "Fleisch & Fisch",
    "Brot & Backwaren", "Nudeln, Reis & Getreide", "Backen & Süßes", "Getränke", "Obst & Gemüse"];

  function hit(k, s, words){
    const mode = k[0], w = k.slice(1);
    if(mode === "=") return words.includes(w);
    if(mode === "^") return words.some(x=>x.startsWith(w));
    if(mode === "~") return words.some(x=>x.endsWith(w));
    return s.includes(k);
  }
  function classify(s){
    const words = s.split(/[^a-zäöüßéèàçô]+/).filter(Boolean);
    if(EARLY_BAKING.some(k=>hit(k, s, words))) return "Backen & Süßes";
    for(const sec of MATCH_ORDER){
      if(KEYWORDS[sec].some(k=>hit(k, s, words))) return sec;
    }
    return "";
  }
  // Vom Nutzer korrigierte Abteilungen (werden gemerkt und synchronisiert)
  const SEC_KEY = "kochbuch.shopsections";
  const secKey = (name)=> String(name || "").trim().toLowerCase();
  function getOverrides(){ try{ return JSON.parse(localStorage.getItem(SEC_KEY) || "{}") || {}; }catch{ return {}; } }
  function sectionOf(name){
    const o = getOverrides()[secKey(name)];
    if(o && SECTIONS.includes(o)) return o;
    return autoSection(name);
  }
  function autoSection(name){
    const raw = String(name || "").toLowerCase().replace(/[“”"„]/g, "");
    if(/(^|[^a-z])tk([^a-z]|$)|tiefkühl/.test(raw)) return "Tiefkühl";
    if(/passiert|stückig|geschälte tomate|\(dose\)|aus der dose|in öl|essiggurke|gewürzgurke|dillgurke|cornichon|einlegegurke/.test(raw)) return "Konserven & Saucen";
    const noNotes = raw.replace(/\(.*?\)/g, " ");
    const head = noNotes.split(",")[0];
    const sec = classify(head) || classify(noNotes) || "Sonstiges";
    // „Chili, gemahlen“, „Koriander, gemahlen“, „Oregano, getrocknet“: Gewürz statt frischer Ware (nur außerhalb von Klammern;
    // „Spaghetti, getrocknet“ und gemahlene Nüsse bleiben, wo sie sind)
    if(sec === "Obst & Gemüse" && /\bgemahlen|granulat|getrocknet/.test(noNotes)) return "Gewürze & Öle";
    return sec;
  }

  // Auch auf anderen Seiten nutzbar (Gewürzschrank): Abteilung ermitteln, den Rest nur auf der Einkaufsliste
  window.KOCHBUCH_SHOP = { sectionOf, autoSection };
  if(!listEl) return;

  // ---------- Einkaufsmodus (Dez. 2026) ----------
  // „Einkaufen“: Bildschirm bleibt an (Wake Lock), große Zeilen, Abteilungen in der eigenen Laden-Reihenfolge
  // (kochbuch.ui.shopOrder, pro Gerät; Blatt „Reihenfolge“ mit Hoch/Runter). Abgehaktes rutscht wie immer nach „Erledigt“.
  const ORDER_KEY = "kochbuch.ui.shopOrder", MODE_KEY = "kochbuch.ui.shopMode";
  function shopOrder(){
    let o = []; try{ o = JSON.parse(localStorage.getItem(ORDER_KEY) || "[]"); }catch{}
    o = (Array.isArray(o) ? o : []).filter((x)=> SECTIONS.includes(x));
    return [...o, ...SECTIONS.filter((x)=> !o.includes(x))];
  }
  let lock = null;
  async function keepAwake(on){
    try{
      if(on && "wakeLock" in navigator && !lock){ lock = await navigator.wakeLock.request("screen"); lock.addEventListener?.("release", ()=>{ lock = null; }); }
      if(!on && lock){ await lock.release(); lock = null; }
    }catch{ lock = null; }
  }
  function setMode(on){
    document.documentElement.classList.toggle("shopMode", on);
    const b = document.querySelector("#shopModeBtn");
    if(b){ b.setAttribute("aria-pressed", String(on)); b.querySelector("span").textContent = on ? "Fertig" : "Einkaufen"; }
    const ob = document.querySelector("#shopOrderBtn"); if(ob) ob.hidden = !on;
    try{ if(on) sessionStorage.setItem(MODE_KEY, "1"); else sessionStorage.removeItem(MODE_KEY); }catch{}
    keepAwake(on);
  }
  document.querySelector("#shopModeBtn")?.addEventListener("click", ()=>{
    const on = !document.documentElement.classList.contains("shopMode");
    setMode(on); UI.haptic?.("light");
    if(on) UI.toast?.("Einkaufsmodus: Bildschirm bleibt an");
  });
  document.addEventListener("visibilitychange", ()=>{ if(document.visibilityState === "visible" && document.documentElement.classList.contains("shopMode")) keepAwake(true); });
  try{ if(sessionStorage.getItem(MODE_KEY)) setTimeout(()=> setMode(true), 0); }catch{}
  const oSheet = document.querySelector("#shopOrderSheet"), oOv = document.querySelector("#shopOrderOverlay"), oList = document.querySelector("#shopOrderList");
  const UP = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const DOWN = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function renderOrder(focus){
    const o = shopOrder();
    oList.innerHTML = o.map((sec, i)=> `<li class="shopOrderRow"><span class="shopOrderN num">${i + 1}</span><span class="shopOrderName">${sec}</span>
      <button type="button" class="shopOrderMove" data-mv="${i}" data-d="-1" aria-label="${sec} nach oben"${i === 0 ? " disabled" : ""}>${UP}</button>
      <button type="button" class="shopOrderMove" data-mv="${i}" data-d="1" aria-label="${sec} nach unten"${i === o.length - 1 ? " disabled" : ""}>${DOWN}</button></li>`).join("");
    if(focus) oList.querySelector(focus)?.focus();
  }
  oList?.addEventListener("click", (e)=>{
    const b = e.target.closest("[data-mv]"); if(!b) return;
    const o = shopOrder(), i = Number(b.dataset.mv), j = i + Number(b.dataset.d);
    if(j < 0 || j >= o.length) return;
    [o[i], o[j]] = [o[j], o[i]];
    try{ localStorage.setItem(ORDER_KEY, JSON.stringify(o)); }catch{}
    renderOrder(`[data-mv="${j}"][data-d="${b.dataset.d}"]`); render(); UI.haptic?.("light");
  });
  const openOrder = ()=>{ renderOrder(); oOv.classList.add("open"); oSheet.classList.add("open"); oSheet.setAttribute("aria-hidden", "false"); };
  const closeOrder = ()=>{ oOv.classList.remove("open"); oSheet.classList.remove("open"); oSheet.setAttribute("aria-hidden", "true"); };
  document.querySelector("#shopOrderBtn")?.addEventListener("click", openOrder);
  document.querySelector("#shopOrderClose")?.addEventListener("click", closeOrder);
  document.querySelector("#shopOrderDone")?.addEventListener("click", closeOrder);
  oOv?.addEventListener("click", closeOrder);

  // ---------- REWE: Suche öffnen (keine offizielle Schnittstelle für den Warenkorb) ----------
  const REWE_SEARCH = "https://www.rewe.de/shop/productList?search=";
  function reweTerm(name){
    return String(name || "").replace(/\(.*?\)/g, " ").replace(/[,;/]+/g, " ").replace(/\s+/g, " ").trim();
  }
  const reweUrl = (name)=> REWE_SEARCH + encodeURIComponent(reweTerm(name));

  // Einzahl/Mehrzahl passend zur Menge: „1 Dose“, „2 Dosen“, „1½ Zehen“ (zusammengezählte Einträge behalten sonst die längere Form)
  const UNIT_PL = { dose: "dosen", zehe: "zehen", packung: "packungen", scheibe: "scheiben", knolle: "knollen", stange: "stangen",
    flasche: "flaschen", tasse: "tassen", prise: "prisen", kugel: "kugeln", zweig: "zweige", schote: "schoten", tüte: "tüten", rolle: "rollen" };
  const UNIT_SG = Object.fromEntries(Object.entries(UNIT_PL).map(([a, b])=> [b, a]));
  function unitNumber(q, unit){
    const u = String(unit || ""), low = u.toLowerCase();
    const to = q > 1 ? (UNIT_SG[low] ? null : UNIT_PL[low]) : UNIT_SG[low];
    if(!to) return u;
    return u[0] === u[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to;
  }
  // Zum Kaufen aufrunden (Dez. 2026): „½ Zwiebel“, „½ Dose“ kauft niemand – angezeigt wird 1, die gebrauchte Menge steht darunter
  const WHOLE = /^(|dosen?|packung(en)?|pck\.?|bund|stangen?|knollen?|flaschen?|becher|gläser|glas|köpfe|kopf|netze?|beutel|tüten?|rollen?|schalen?)$/i;
  function buyQty(it){
    if(typeof it.qty !== "number" || !isFinite(it.qty) || !WHOLE.test(String(it.unit || "").trim())) return null;
    if(Math.abs(it.qty - Math.round(it.qty)) < 1e-9) return null;
    return Math.ceil(it.qty - 1e-9);
  }
  function shownQty(it){
    const b = buyQty(it);
    if(b === null) return qtyText(it);
    return `${b} ${unitNumber(b, U.normUnit(it.unit || ""))}`.trim();
  }
  function subText(it){
    const from = hideFrom ? "" : (it.from || "");
    return buyQty(it) !== null ? [from, `${qtyText(it)} gebraucht`].filter(Boolean).join(" · ") : from;
  }

  // Ungefährer Preis (Dez. 2026): Supermarkt-Durchschnitt, € je kg/l (kg) und je Stück/Dose/Packung (st); nur grob, darum „ca.“
  // Salz, Pfeffer, Gewürze, Öl, Essig zählen nicht (Vorrat). Erst die ersten Treffer zählen – Speziellere stehen oben.
  const PRICES = [
    [/^(salz|pfeffer|zucker|wasser|zimt|kreuzkümmel|kurkuma|oregano|muskat|lorbeer|chiliflocken|garam masala|paprika edelsüß)|pulver|gewürz|essig|(^|[a-zäöü])öl(\s|,|$)/, 0, 0],
    [/hähnchen(brust|filet)/, 13, 0], [/hähnchen(keule|schenkel)|hähnchenflügel|chicken wings/, 7, 0], [/hähnchen|huhn/, 10, 0],
    [/rinderhack|hackfleisch|hack/, 10, 0], [/short rib|rinderbrust|schmorfleisch|rindergulasch|gulasch/, 18, 0], [/steak|hüftsteak|entrecote|rumpsteak|filet/, 35, 0], [/rind/, 20, 0],
    [/entenbrust|ente/, 22, 0], [/schwein|kotelett|bauch/, 10, 0], [/speck|bacon|pancetta|guanciale/, 18, 0], [/schinken|prosciutto|salami|chorizo/, 22, 0],
    [/lachs/, 28, 0], [/garnele|shrimp|scampi/, 25, 0], [/fisch|kabeljau|dorsch|thunfisch/, 20, 1.8],
    [/parmesan|pecorino|grana/, 25, 0], [/mozzarella|burrata/, 10, 1], [/feta|halloumi/, 12, 0], [/käse|cheddar|gouda|emmentaler/, 12, 0],
    [/sahne|schlagsahne|crème|creme fraiche|schmand|saure sahne/, 4.5, 0], [/mascarpone|frischkäse|ricotta/, 7, 0], [/joghurt|quark/, 3, 0],
    [/kokosmilch/, 4, 1.5], [/milch/, 1.2, 0], [/erdnussbutter/, 8, 0], [/butter/, 9, 0], [/\bei(er)?\b|^eier?$/, 0, 0.3],
    [/tomaten.*(dose|gehackt|geschält|passiert)|passata|stückige tomaten/, 2.5, 1], [/tomatenmark/, 6, 0],
    [/brühe|fond|bouillon/, 2, 0.5], [/sojasoße|fischsoße|austernsoße|worcester|teriyaki|hoisin|sriracha|gochujang|sambal/, 8, 0], [/honig|ahornsirup/, 12, 0], [/senf|ketchup|mayo/, 5, 0],
    [/nudel|pasta|spaghetti|penne|rigatoni|paccheri|tagliatelle|linguine|lasagne|gnocchi|fusilli|orzo/, 2.5, 0], [/reis|basmati|jasmin/, 3, 0], [/linsen|kichererbsen|bohnen/, 3.5, 1],
    [/mehl|grieß|stärke|paniermehl|panko/, 1.5, 0], [/brot|baguette|ciabatta|toast|bun|brötchen|tortilla|wrap|naan|bao/, 5, 0.6],
    [/löffelbiskuit|biskuit|keks/, 8, 0], [/schokolade|kakao/, 12, 0], [/espresso|kaffee/, 15, 0], [/nüsse|mandel|cashew|erdnuss|pinienkern|walnuss|sesam/, 18, 0], [/wein|marsala|amaretto|likör|rum|cognac/, 8, 0],
    [/süßkartoffel/, 3, 0.8], [/kartoffel|drilling/, 1.5, 0.15], [/lauchzwiebel|frühlingszwiebel/, 3, 0.8], [/zwiebel|schalotte/, 1.5, 0.15], [/knoblauch/, 8, 0.1], [/ingwer/, 6, 0.5],
    [/tomate|cherrytomate|kirschtomate/, 4, 0.4], [/paprika|spitzpaprika/, 5, 0.8], [/zucchini|aubergine/, 3, 0.8], [/karotte|möhre/, 1.5, 0.15], [/brokkoli|blumenkohl|romanesco/, 3.5, 1.8],
    [/spinat|rucola|salat|pak choi|mangold/, 10, 1.5], [/champignon|pilz/, 7, 0], [/porree|lauch/, 3, 0.8], [/sellerie|fenchel/, 3, 1],
    [/kürbis/, 2.5, 2.5], [/gurke/, 2, 0.7], [/avocado/, 6, 1.2], [/mais|erbsen/, 3, 1], [/chili|jalape/, 15, 0.3],
    [/zitrone|limette|orange/, 3, 0.5], [/apfel|birne|banane|mango|ananas|beeren|aprikose/, 3, 0.6],
    [/petersilie|koriander|basilikum|schnittlauch|dill|minze|thymian|rosmarin|salbei|kräuter/, 0, 1.3]
  ];
  function priceOf(it){
    const name = String(it.item || "").toLowerCase();
    const hit = PRICES.find(([re])=> re.test(name));
    if(!hit) return null;
    const [, kg, st] = hit;
    if(!kg && !st) return 0;
    const q = typeof it.qty === "number" && isFinite(it.qty) ? it.qty : null;
    const u = U.normUnit(it.unit || "").toLowerCase();
    if(q === null) return st || (kg ? kg * 0.2 : null);
    if(u === "g") return kg ? kg * q / 1000 : null;
    if(u === "kg") return kg ? kg * q : null;
    if(u === "ml") return kg ? kg * q / 1000 : null;
    if(u === "l") return kg ? kg * q : null;
    if(u === "el") return kg ? kg * q * 0.015 : null;
    if(u === "tl") return kg ? kg * q * 0.005 : null;
    if(/^zehen?$/.test(u)) return 0.1 * q;
    const n = buyQty(it) ?? q;
    if(!u || /^(stück|stk\.?|dosen?|bund|knollen?|köpfe|kopf|stangen?|scheiben?)$/.test(u)) return st ? st * Math.ceil(n - 1e-9) : (kg ? kg * 0.15 * n : null);
    if(/^(packung(en)?|pck\.?|becher|gläser|glas|beutel|flaschen?)$/.test(u)) return (st || kg * 0.25) * Math.ceil(n - 1e-9);
    return null;
  }
  function priceText(open){
    let sum = 0, known = 0, counted = 0;
    for(const it of open){
      const p = priceOf(it);
      if(p === 0) continue;
      counted++;
      if(p !== null){ sum += p; known++; }
    }
    if(!counted || known / counted < 0.6 || sum < 1) return "";
    return `ca. ${Math.max(1, Math.round(sum))} €`;
  }

  function qtyText(it){
    const unit = U.normUnit(it.unit||"");
    if(typeof it.qty === "number" && isFinite(it.qty)){
      const conv = U.autoConvert(it.qty, unit);
      return `${U.roundSmart(conv.qty, conv.unit)} ${unitNumber(conv.qty, conv.unit)}`.trim();
    }
    return `${it.qtyLabel || ""} ${unit}`.trim();
  }

  let hideFrom = false;  // stammen alle offenen Artikel aus einem Rezept, steht es einmal oben statt in jeder Zeile
  function renderGroup(title, items, extraClass){
    const wrap = document.createElement("section");
    wrap.className = "shopSection" + (extraClass ? " " + extraClass : "");
    const head = document.createElement("div");
    head.className = "shopSectionHead";
    head.innerHTML = `<span></span><span class="shopSectionCount"></span>`;
    head.firstChild.textContent = title;
    head.lastChild.textContent = String(items.length);
    const group = document.createElement("div");
    group.className = "listGroup compactList";
    wrap.appendChild(head);
    wrap.appendChild(group);
    listEl.appendChild(wrap);

    U.renderToggleList(group, items, {
      getId: (it)=>String(it._i),
      getLabel: (it)=>it.item,
      getSub: subText,
      getRightText: shownQty,
      isChecked: (it)=>!!it.checked,
      onToggle: (it, _idx, now)=>{
        const l = getList();
        if(!l[it._i]) return;
        l[it._i].checked = now;
        setList(l);
        if(l[it._i].spice && U?.spices) U.spices.toggle(l[it._i].item, now);   // gekauft → wieder im Gewürzschrank
        // Haken erst kurz an Ort und Stelle zeigen, dann rutscht der Eintrag nach „Erledigt“ (sonst springt er ohne Rückmeldung weg)
        const row = group.querySelector(`.uRow[data-id="${it._i}"]`);
        if(row && !matchMedia('(prefers-reduced-motion: reduce)').matches){
          row.classList.toggle("checked", now);
          row.setAttribute("aria-checked", now ? "true" : "false");
          const lead = row.querySelector(".uLead > span");
          if(lead) lead.innerHTML = now ? '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>' : "";
          setTimeout(render, 220);
        } else render();
      },
    });
    group.querySelectorAll(".uRow").forEach((row, idx)=> enhanceRow(row, items[idx]));
  }

  // ---------- Gesten: nach links wischen = löschen, lange drücken / Menge antippen = bearbeiten ----------
  function removeItem(it){
    const l = getList();
    const idx = l.findIndex((x, i)=> i === it._i && x.item === it.item);
    if(idx < 0) return;
    const [gone] = l.splice(idx, 1);
    setList(l);
    render();
    UI.haptic?.("light");
    UI.toast?.(`„${gone.item}“ gelöscht`, { label: "Rückgängig", run: ()=>{
      const cur = getList();
      cur.splice(Math.min(idx, cur.length), 0, gone);
      setList(cur); render();
    }});
  }
  function enhanceRow(row, it){
    if(!it) return;
    let x0 = null, y0 = null, dx = 0, horizontal = false, suppress = false, pressTimer = null, t0 = 0;
    const right = row.querySelector(".uRight");
    if(right){ right.classList.add("shopQtyBtn"); right.setAttribute("aria-label", "Menge ändern"); }
    const cancelPress = ()=>{ clearTimeout(pressTimer); pressTimer = null; };
    row.addEventListener("touchstart", (e)=>{
      const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; dx = 0; horizontal = false; t0 = performance.now();
      cancelPress();
      pressTimer = setTimeout(()=>{ pressTimer = null; suppress = true; UI.haptic?.("medium"); openItemSheet(it); }, 550);
    }, { passive: true });
    row.addEventListener("touchmove", (e)=>{
      if(x0 === null) return;
      const t = e.touches[0];
      const mx = t.clientX - x0, my = t.clientY - y0;
      if(Math.abs(mx) > 8 || Math.abs(my) > 8) cancelPress();
      if(!horizontal && Math.abs(mx) > 12 && Math.abs(mx) > Math.abs(my) * 1.3) horizontal = true;
      if(!horizontal) return;
      // nach rechts mit Gummiband (je weiter, desto weniger folgt der Eintrag), nach links 1:1
      dx = mx < 0 ? mx : (mx * row.offsetWidth * 0.55) / (row.offsetWidth + 0.55 * mx) * 0.25;
      row.classList.add("swiping");
      row.style.transform = `translateX(${dx}px)`;
      row.parentElement?.classList.add("swipeHost");
      row.classList.toggle("swipeArmed", dx < -row.offsetWidth * 0.35);
    }, { passive: true });
    const end = ()=>{
      cancelPress();
      if(x0 === null) return;
      x0 = null;
      if(!horizontal) return;
      suppress = true;
      // Schnelles Wischen reicht auch ohne 35 % Weg (Tempo > 0,11 px/ms, wie Sonner/Vaul)
      const speed = Math.abs(dx) / Math.max(1, performance.now() - t0);
      const armed = dx < -row.offsetWidth * 0.35 || (dx < -24 && speed > 0.11);
      row.style.transition = "transform .2s var(--easeSheet)";
      row.style.transform = armed ? "translateX(-100%)" : "";
      setTimeout(()=>{
        row.classList.remove("swiping", "swipeArmed");
        row.parentElement?.classList.remove("swipeHost");
        if(armed) removeItem(it); else row.style.transition = "";
      }, 200);
    };
    row.addEventListener("touchend", end);
    row.addEventListener("touchcancel", end);
    row.addEventListener("contextmenu", (e)=>{ e.preventDefault(); suppress = false; openItemSheet(it); });
    // Klicks nach Wischen/langem Drücken nicht als Abhaken werten; Menge antippen öffnet das Bearbeiten
    row.addEventListener("click", (e)=>{
      if(suppress){ suppress = false; e.stopImmediatePropagation(); return; }
      if(e.target.closest(".uRight")){ e.stopImmediatePropagation(); openItemSheet(it, true); }
    }, true);
  }

  // ---------- Bearbeiten: Menge, Abteilung, Löschen ----------
  const sheet = document.querySelector("#shopItemSheet");
  const overlay = document.querySelector("#shopItemOverlay");
  const qtyIn = document.querySelector("#shopItemQty");
  const secBox = document.querySelector("#shopItemSections");
  let editing = null;
  function openItemSheet(it, focusQty){
    if(!sheet) return;
    editing = it;
    document.querySelector("#shopItemTitle").textContent = it.item;
    qtyIn.value = qtyText(it);
    const rl = document.querySelector("#shopItemRewe");
    if(rl) rl.href = reweUrl(it.item);
    const cur = sectionOf(it.item);
    secBox.innerHTML = "";
    SECTIONS.forEach(sec=>{
      const b = document.createElement("button");
      b.type = "button"; b.className = "filterChip" + (sec === cur ? " active" : "");
      b.textContent = sec;
      b.setAttribute("aria-pressed", String(sec === cur));
      b.addEventListener("click", ()=>{
        const o = getOverrides();
        if(sec === autoSection(editing.item)) delete o[secKey(editing.item)]; else o[secKey(editing.item)] = sec;
        try{ localStorage.setItem(SEC_KEY, JSON.stringify(o)); }catch{}
        secBox.querySelectorAll(".filterChip").forEach(x=>{ const on = x === b; x.classList.toggle("active", on); x.setAttribute("aria-pressed", String(on)); });
        UI.haptic?.("light");
      });
      secBox.appendChild(b);
    });
    renderItemFrom(it);
    overlay.classList.add("open"); sheet.classList.add("open"); sheet.setAttribute("aria-hidden", "false");
    document.body.classList.add("noScroll");
    if(focusQty) setTimeout(()=>{ qtyIn.focus(); qtyIn.select(); }, 250);
  }
  // Artikel-Blatt (Dez. 2026): Rezepte, aus denen der Artikel stammt, zum Antippen; bei aufgerundeter Menge Rezepte, in die der Rest passt
  let recipeIndex = null;
  function recipes(){
    if(!recipeIndex) recipeIndex = fetch("/assets/recipes-min.json").then((r)=> r.json()).catch(()=> ({}));
    return recipeIndex;
  }
  async function renderItemFrom(it){
    const box = document.querySelector("#shopItemFrom"), rest = document.querySelector("#shopItemRest");
    if(!box) return;
    box.hidden = true; if(rest) rest.hidden = true;
    const idx = await recipes(); if(editing !== it) return;
    const all = Object.entries(idx).map(([url, r])=> ({ url, t: r.t, i: (r.i || []).filter(Boolean) }));
    const from = String(it.from || "").split(", ").filter(Boolean);
    const link = (r)=> `<a class="filterChip shopFromLink" href="${r.url}">${esc(r.t)}<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></a>`;
    const own = from.map((t)=> all.find((r)=> r.t === t)).filter(Boolean);
    if(own.length){ box.querySelector(".shopItemLabel").textContent = own.length > 1 ? "Aus den Rezepten" : "Aus dem Rezept"; box.querySelector(".chips").innerHTML = own.map(link).join(""); box.hidden = false; }
    if(rest && buyQty(it) !== null && U.nameKey){
      const k = U.nameKey(U.shopName(it.item));
      const day = Math.floor(Date.now() / 864e5);
      const fits = all.filter((r)=> !from.includes(r.t) && r.i.some((x)=> U.nameKey(U.shopName(x)) === k))
        .sort((a, b)=> ((a.t.length * 7 + day) % 13) - ((b.t.length * 7 + day) % 13)).slice(0, 3);
      if(fits.length){
        rest.querySelector("p").textContent = `Gebraucht: ${qtyText(it)}. Der Rest passt zu:`;
        rest.querySelector(".chips").innerHTML = fits.map(link).join("");
        rest.hidden = false;
      }
    }
  }
  const esc = (x)=> String(x ?? "").replace(/[&<>"']/g, (m)=> ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  function parseQty(s){
    s = String(s || "").trim();
    const m = s.match(/^(\d*[½¼¾⅓⅔]|\d+(?:[.,]\d+)?)\s*(.*)$/);   // auch „1½ Zehen“, „½“
    if(m) return { qty: U.tryNum(m[1]), unit: m[2].trim(), qtyLabel: undefined };
    return { qty: null, unit: "", qtyLabel: s };
  }
  function closeItemSheet(save){
    if(!sheet || !editing) return;
    if(save){
      const l = getList();
      const e = l[editing._i];
      if(e && e.item === editing.item && qtyIn.value.trim() !== qtyText(editing)){
        const p = parseQty(qtyIn.value);
        e.qty = p.qty; e.unit = p.unit;
        if(p.qtyLabel) e.qtyLabel = p.qtyLabel; else delete e.qtyLabel;
        setList(l);
      }
    }
    editing = null;
    overlay.classList.remove("open"); sheet.classList.remove("open"); sheet.setAttribute("aria-hidden", "true");
    document.body.classList.remove("noScroll");
    render();
  }
  overlay?.addEventListener("click", ()=> closeItemSheet(true));
  document.querySelector("#shopItemDone")?.addEventListener("click", ()=> closeItemSheet(true));
  qtyIn?.addEventListener("keydown", (e)=>{ if(e.key === "Enter"){ e.preventDefault(); closeItemSheet(true); } });
  document.querySelector("#shopItemDelete")?.addEventListener("click", ()=>{
    const it = editing; closeItemSheet(false); if(it) removeItem(it);
  });

  // ---------- „Bei REWE bestellen“: offene Artikel nacheinander suchen und abhaken ----------
  const rSheet = document.querySelector("#reweSheet");
  const rOverlay = document.querySelector("#reweOverlay");
  const rStartRow = document.querySelector("#reweStartRow");
  let rQueue = [], rPos = 0;
  function reweOpen(){
    if(!rSheet) return;
    // Reihenfolge wie in der Liste: nach Abteilung, darin alphabetisch
    rQueue = getList().map((it, i)=>({ ...it, _i: i })).filter(it=>!it.checked)
      .sort((a,b)=> SECTIONS.indexOf(sectionOf(a.item)) - SECTIONS.indexOf(sectionOf(b.item)) || String(a.item).localeCompare(String(b.item), "de"));
    rPos = 0;
    if(!rQueue.length) return;
    reweShow();
    rOverlay.classList.add("open"); rSheet.classList.add("open"); rSheet.setAttribute("aria-hidden", "false");
    document.body.classList.add("noScroll");
  }
  function reweClose(){
    if(!rSheet) return;
    rOverlay.classList.remove("open"); rSheet.classList.remove("open"); rSheet.setAttribute("aria-hidden", "true");
    document.body.classList.remove("noScroll");
    render();
  }
  function reweShow(){
    const it = rQueue[rPos];
    if(!it){ reweClose(); UI.toast?.("Alle Artikel durchgegangen"); return; }
    document.querySelector("#reweProgress").textContent = `${rPos + 1} von ${rQueue.length}`;
    document.querySelector("#reweItem").textContent = it.item;
    document.querySelector("#reweQty").textContent = shownQty(it);
    document.querySelector("#reweSearch").href = reweUrl(it.item);
  }
  function reweNext(markInCart){
    const it = rQueue[rPos];
    if(it && markInCart){
      const l = getList();
      const e = l[it._i];
      if(e && e.item === it.item){ e.checked = true; setList(l); }
      UI.haptic?.("light");
    }
    rPos++;
    reweShow();
  }
  // Teilen (Dez. 2026): offene Artikel als Text nach Abteilung – für alle ohne eigenes Profil (WhatsApp, Nachrichten …)
  document.querySelector("#shopShare")?.addEventListener("click", async ()=>{
    const open = getList().filter((it)=> !it.checked);
    if(!open.length) return;
    const lines = [`Einkaufsliste (${open.length})`];
    SECTIONS.forEach((sec)=>{
      const its = open.filter((it)=> sectionOf(it.item) === sec).sort((a, b)=> String(a.item).localeCompare(String(b.item), "de"));
      if(!its.length) return;
      lines.push("", sec, ...its.map((it)=> `• ${[shownQty(it), it.item].filter(Boolean).join(" ")}`));
    });
    const text = lines.join("\n");
    try{
      if(navigator.share){ await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text); UI.toast?.("Liste kopiert – zum Einfügen bereit");
    }catch(e){ if(e && e.name !== "AbortError"){ try{ await navigator.clipboard.writeText(text); UI.toast?.("Liste kopiert"); }catch{} } }
  });
  document.querySelector("#reweStart")?.addEventListener("click", reweOpen);
  document.querySelector("#reweClose")?.addEventListener("click", reweClose);
  rOverlay?.addEventListener("click", reweClose);
  document.querySelector("#reweSkip")?.addEventListener("click", ()=> reweNext(false));
  document.querySelector("#reweInCart")?.addEventListener("click", ()=> reweNext(true));

  function render(){
    const list = getList().map((it, i)=>({ ...it, _i: i }));
    listEl.innerHTML = "";
    const openN = list.filter(it=>!it.checked).length;
    const froms = new Set(list.map(it=>it.from || ""));
    hideFrom = froms.size === 1 && !String([...froms][0]).includes(", ");
    if(rStartRow){
      rStartRow.hidden = !openN;
      document.querySelector("#shopOpenCount").textContent = openN === 1 ? "1 Artikel offen" : `${openN} Artikel offen`;
      document.querySelector("#shopFor").textContent = hideFrom && [...froms][0] ? `für ${[...froms][0]}` : "";
      const pr = document.querySelector("#shopPrice");
      if(pr){ const t = priceText(list.filter((it)=> !it.checked)); pr.textContent = t; pr.hidden = !t; pr.title = t ? "Ungefährer Preis der offenen Artikel im Supermarkt" : ""; }
    }
    // Löschen-Knöpfe nur, wenn sie etwas tun
    const actions = document.querySelector("#shopActions");
    if(actions) actions.hidden = !list.length;
    if(clearCheckedBtn) clearCheckedBtn.hidden = list.length === openN;
    if(!list.length){
      listEl.innerHTML = `<div class="uEmpty"><div class="uEmptyTitle">Die Liste ist leer</div><div class="uEmptyText">Füge oben etwas hinzu oder nimm die Zutaten eines Rezepts über das Listen-Symbol unter dem Foto mit.</div></div>`;
      return;
    }
    const open = list.filter(it=>!it.checked);
    const done = list.filter(it=>it.checked);
    const bySection = new Map(shopOrder().map(s=>[s, []]));
    open.forEach(it=> bySection.get(sectionOf(it.item)).push(it));
    bySection.forEach((items, sec)=>{
      if(!items.length) return;
      items.sort((a,b)=>String(a.item).localeCompare(String(b.item), "de"));
      renderGroup(sec, items);
    });
    if(done.length) renderGroup("Erledigt", done, "shopSectionDone");
  }

  // ---------- Vorschläge beim Tippen: häufig gekaufte Artikel (nur auf diesem Gerät) ----------
  const FREQ_KEY = "kochbuch.ui.shopfreq";
  const COMMON = ["Milch", "Eier", "Brot", "Butter", "Käse", "Joghurt", "Äpfel", "Bananen", "Tomaten", "Zwiebeln",
    "Knoblauch", "Kartoffeln", "Nudeln", "Reis", "Kaffee", "Wasser", "Toilettenpapier", "Küchenrolle", "Spülmittel", "Müllbeutel"];
  const suggestEl = document.querySelector("#shopSuggest");
  function getFreq(){ try{ return JSON.parse(localStorage.getItem(FREQ_KEY) || "{}") || {}; }catch{ return {}; } }
  function countItem(t){
    const f = getFreq(), k = secKey(t);
    f[k] = { n: ((f[k] && f[k].n) || 0) + 1, label: t, t: Date.now() };
    const keys = Object.keys(f);
    if(keys.length > 300) keys.sort((a,b)=>f[a].t - f[b].t).slice(0, keys.length - 300).forEach(k2=> delete f[k2]);
    try{ localStorage.setItem(FREQ_KEY, JSON.stringify(f)); }catch{}
  }
  function renderSuggest(){
    if(!suggestEl) return;
    const term = secKey(addInput?.value);
    const open = new Set(getList().filter(x=>!x.checked).map(x=>secKey(x.item)));
    const f = getFreq();
    const pool = new Map();
    Object.values(f).sort((a,b)=>b.n - a.n || b.t - a.t).forEach(e=> pool.set(secKey(e.label), e.label));
    if(term) COMMON.forEach(c=>{ if(!pool.has(secKey(c))) pool.set(secKey(c), c); });
    let list = Array.from(pool.entries()).filter(([k])=>!open.has(k) && k !== term);
    if(term){
      list = list.filter(([k])=>k.includes(term));
      list.sort((a,b)=> (b[0].startsWith(term) ? 1 : 0) - (a[0].startsWith(term) ? 1 : 0));
    }
    list = list.slice(0, 8);
    suggestEl.innerHTML = "";
    suggestEl.hidden = !list.length;
    list.forEach(([, label])=>{
      const b = document.createElement("button");
      b.type = "button"; b.className = "filterChip shopSuggestChip"; b.textContent = label;
      b.addEventListener("click", ()=>{ addItem(label); });
      suggestEl.appendChild(b);
    });
  }
  function addItem(text){
    const t = (typeof text === "string" ? text : (addInput?.value || "")).trim();
    if(!t) return;
    const l = getList();
    // Steht es im Gewürzschrank, ist es offenbar alle: aus dem Schrank nehmen; beim Abhaken (gekauft) kommt es zurück (`spice`)
    const fromCab = U?.spices?.has(t);
    l.unshift({ item: t, qty: null, unit: "", checked:false, ...(fromCab ? { spice: true } : {}) });
    setList(l);
    if(fromCab){
      U.spices.toggle(t, false);
      UI.toast?.(`${t} ist alle – kommt nach dem Einkauf wieder in den Gewürzschrank`, { label: "Rückgängig", run: ()=>{ U.spices.toggle(t, true); } });
    }
    countItem(t);
    addInput.value = "";
    render();
    renderSuggest();
    UI.haptic?.("light");
    addInput.focus();
  }

  // Löschen ohne Rückfrage, dafür mit „Rückgängig“ (wie in iOS: Rückgängig statt Bestätigungsdialog)
  function clearWithUndo(keep, text){
    const before = getList();
    const after = before.filter(keep);
    const n = before.length - after.length;
    if(!n) return;
    setList(after); render();
    UI.toast?.(text(n), { label: "Rückgängig", run: ()=>{ setList(before); render(); } });
  }
  clearCheckedBtn?.addEventListener("click", ()=> clearWithUndo(x=>!x.checked, n=> n === 1 ? "1 erledigter Artikel gelöscht" : `${n} erledigte Artikel gelöscht`));
  clearAllBtn?.addEventListener("click", ()=> clearWithUndo(()=>false, n=> n === 1 ? "1 Artikel gelöscht" : `Alle ${n} Artikel gelöscht`));

  addBtn?.addEventListener("click", ()=> addItem());
  addInput?.addEventListener("input", renderSuggest);
  addInput?.addEventListener("keydown", (ev)=>{ if(ev.key==="Enter") addItem(); });

  window.KOCHBUCH_SHOP = { sectionOf, autoSection };
  // Ältere Einträge („Knoblauch, gehackt“ neben „Knoblauch, in Scheiben“) einmal zusammenführen
  if(U?.compactShopping){
    const before = getList(), after = U.compactShopping(before);
    if(JSON.stringify(before) !== JSON.stringify(after)) setList(after.sort((a,b)=>String(a.item).localeCompare(String(b.item),"de")));
  }
  render();
  renderSuggest();

  // Sync: neue Einträge vom anderen Gerät bzw. aus der gemeinsamen Liste ohne Neuladen anzeigen.
  // Bei einer gemeinsamen Liste regelmäßig nachsehen, solange die Seite offen ist.
  window.KOCHBUCH_LIVE_REFRESH = true;
  window.addEventListener("kochbuch:synced", ()=>{ if(!editing && !rSheet?.classList.contains("open")) render(); });
  let lastOk = Date.now();
  function syncWarn(on){
    let el = document.getElementById("shopSyncWarn");
    if(!on){ lastOk = Date.now(); if(el) el.hidden = true; return; }
    if(!el){ el = document.createElement("p"); el.id = "shopSyncWarn"; el.className = "householdNote"; document.querySelector("[data-household-note]")?.after(el); }
    const t = new Date(lastOk).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
    el.textContent = `Nicht synchronisiert · zuletzt ${t}`; el.hidden = false;
  }
  setInterval(()=>{
    const A = window.KOCHBUCH_ACCOUNT;
    const p = A && A.profile && A.profile();
    if(!(p && p.household && document.visibilityState === "visible")) return;
    // Klappt der Abgleich nicht, still „Nicht synchronisiert · zuletzt hh:mm“ unter die Überschrift schreiben
    A.syncNow().then(()=>{ syncWarn(false); }).catch(()=>{ syncWarn(true); });
  }, 15000);
})();
