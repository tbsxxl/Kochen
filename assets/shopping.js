(function(){
  const U = window.KOCHBUCH_UTILS;
  const UI = window.KOCHBUCH_UI || {};
  const listEl = document.querySelector("#shopList");
  const clearCheckedBtn = document.querySelector("#clearChecked");
  const clearAllBtn = document.querySelector("#clearAll");
  const addInput = document.querySelector("#addShopItem");
  const addBtn = document.querySelector("#addShopBtn");
  const key = "kochbuch.shopping";

  const REG_KEY = "kochbuch.ui.shopRegular";
  function regGet(){ try{ const v = JSON.parse(localStorage.getItem(REG_KEY) || "[]"); return Array.isArray(v) ? v.filter((x)=> x && x.item) : []; }catch{ return []; } }
  function regSet(v){ try{ localStorage.setItem(REG_KEY, JSON.stringify(v.slice(0, 40))); }catch{} }
  function getList(){ try{ return JSON.parse(localStorage.getItem(key) || "[]"); }catch{ return []; } }
  // Verlauf (Dez. 2026, D46): was aus der Liste verschwindet (gelöscht, „Erledigte löschen“, „Alles löschen“), merkt sich das Gerät 24 Std
  // (`kochbuch.ui.shopGone`, höchstens 40) – unter „Zuletzt entfernt“ lässt es sich zurückholen, auch wenn der „Rückgängig“-Hinweis weg ist.
  const GONE_KEY = "kochbuch.ui.shopGone";
  const goneGet = ()=>{ try{ const v = JSON.parse(localStorage.getItem(GONE_KEY) || "[]"); return Array.isArray(v) ? v.filter((x)=> x && x.e && Date.now() - x.t < 864e5) : []; }catch{ return []; } };
  const goneKey = (e)=> `${String(e.item || "").toLowerCase()}|${String(e.unit || "").toLowerCase()}`;
  function setList(v){
    const before = getList(), keep = new Set((v || []).map(goneKey));
    const gone = before.filter((e)=> e && !keep.has(goneKey(e)));
    if(gone.length){ const g = goneGet(); gone.forEach((e)=> g.unshift({ e, t: Date.now() })); try{ localStorage.setItem(GONE_KEY, JSON.stringify(g.slice(0, 40))); }catch{} }
    try{ localStorage.setItem(key, JSON.stringify(v)); }catch{}
    // D27: Menge, die man bei einem eigenen Artikel einträgt, für den nächsten Vorschlag merken
    try{
      const f = JSON.parse(localStorage.getItem("kochbuch.ui.shopfreq") || "{}") || {}; let ch = false;
      (v || []).forEach((e)=>{ if(!e || !e.item || typeof e.qty !== "number" || !(e.qty > 0)) return; const k = secKey(e.item); if(f[k] && (!f[k].q || f[k].q[0] !== e.qty || f[k].q[1] !== (e.unit || ""))){ f[k].q = [e.qty, e.unit || ""]; ch = true; } });
      if(ch) localStorage.setItem("kochbuch.ui.shopfreq", JSON.stringify(f));
    }catch{}
  }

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
    "Fleisch & Fisch": ["^hack", "rinderhack", "bratwurst", "bratwürst", "würstchen", "schweinehack", "rind", "schwein", "hähnchen", "huhn", "hühner",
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
    "Getränke": ["wein", "wodka", "likör", "cognac", "brandy", "guinness", "=bier", "bier ", "=cola", "wasser", "saft", "sprite", "espresso", "kaffee", "sekt", "=tee",
      "eistee", "bourbon", "champagner", "amaretto", "rum", "whisky"],
    "Obst & Gemüse": ["zwiebel", "knoblauch", "romanesco", "karotte", "möhre", "sellerie", "paprika", "tomate", "kartoffel",
      "zucchini", "aubergine", "brokkoli", "blumenkohl", "spinat", "salat", "rucola", "gurke", "lauch", "porree",
      "pilz", "champignon", "ingwer", "chili", "jalapeño", "jalapeno", "limette", "zitrone", "orange", "apfel", "äpfel",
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
  window.KOCHBUCH_SHOP = { sectionOf, autoSection, SECTIONS };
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
  // Reihenfolge lernen (Dez. 2026, D41): im Einkaufsmodus merkt sich das Gerät, in welcher Folge Abteilungen abgehakt werden
  // (`kochbuch.ui.shopSeq`, je Einkauf). Bei „Fertig“ – mindestens 3 Abteilungen, über mindestens 3 Minuten verteilt (nicht alles
  // zu Hause auf einmal abgehakt) – werden die besuchten Abteilungen auf ihren bisherigen Plätzen in diese Folge gebracht; die übrigen
  // bleiben, wo sie sind. Mit „Rückgängig“.
  const SEQ_KEY = "kochbuch.ui.shopSeq";
  function seqAdd(sec){
    if(!document.documentElement.classList.contains("shopMode") || !sec) return;
    let q = []; try{ q = JSON.parse(sessionStorage.getItem(SEQ_KEY) || "[]"); }catch{}
    if(!q.some((x)=> x.s === sec)) q.push({ s: sec, t: Date.now() });
    try{ sessionStorage.setItem(SEQ_KEY, JSON.stringify(q)); }catch{}
  }
  function seqLearn(){
    let q = []; try{ q = JSON.parse(sessionStorage.getItem(SEQ_KEY) || "[]"); sessionStorage.removeItem(SEQ_KEY); }catch{}
    if(q.length < 3 || q[q.length - 1].t - q[0].t < 3 * 60e3) return;
    const before = shopOrder(), seen = q.map((x)=> x.s).filter((x)=> before.includes(x));
    const slots = before.map((x, i)=> seen.includes(x) ? i : -1).filter((i)=> i >= 0);
    const next = before.slice(); slots.forEach((slot, j)=>{ next[slot] = seen[j]; });
    if(next.join("|") === before.join("|")) return;
    try{ localStorage.setItem(ORDER_KEY, JSON.stringify(next)); }catch{}
    render();
    UI.toast?.(`Laden-Reihenfolge gelernt: ${seen.slice(0, 3).join(" → ")}${seen.length > 3 ? " …" : ""}`, { label: "Rückgängig", run: ()=>{ try{ localStorage.setItem(ORDER_KEY, JSON.stringify(before)); }catch{} render(); } });
  }
  function setMode(on){
    if(!on && document.documentElement.classList.contains("shopMode")) setTimeout(seqLearn, 0);
    if(on) try{ if(!sessionStorage.getItem(MODE_KEY)) sessionStorage.removeItem(SEQ_KEY); }catch{}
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
    // Haushalt (D43): die anderen bekommen „… ist gerade einkaufen“ (Worker drosselt auf einmal je 30 Min)
    if(on) try{ const pr = JSON.parse(localStorage.getItem("kochbuch.profile") || "null"); if(pr && pr.household && (pr.household.members || []).length > 1) fetch("/api/household/shopping", { method: "POST", credentials: "same-origin" }).catch(()=>{}); }catch{}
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
  // Packungsgrößen (Dez. 2026): „650 g Hackfleisch“ → darunter „2 Packungen à 400 g“ (übliche Supermarkt-Größen, Speziellere zuerst)
  const PACKS = [
    [/kokosmilch/, 400, "ml", "Dose", "Dosen"], [/schlagsahne|sahne|crème fraîche|creme fraiche|schmand|saure sahne/, 200, null, "Becher", "Becher"],
    [/hack/, 400, "g", "Packung", "Packungen"], [/mozzarella|burrata/, 125, "g", "Kugel", "Kugeln"], [/mascarpone|ricotta/, 250, "g", "Becher", "Becher"],
    [/frischkäse|feta|halloumi/, 200, "g", "Packung", "Packungen"], [/joghurt|quark/, 500, "g", "Becher", "Becher"], [/butter(?!milch)/, 250, "g", "Stück", "Stück"],
    [/buttermilch/, 500, "ml", "Becher", "Becher"], [/milch/, 1000, "ml", "Packung", "Packungen"], [/passata|passierte tomaten/, 500, "g", "Flasche", "Flaschen"],
    [/tomaten.*(dose|gehackt|geschält)|stückige tomaten/, 400, "g", "Dose", "Dosen"], [/kichererbsen|kidneybohnen|bohnen/, 400, "g", "Dose", "Dosen"],
    [/speck|bacon|pancetta/, 125, "g", "Packung", "Packungen"], [/nudel|pasta|spaghetti|penne|rigatoni|paccheri|tagliatelle|linguine|fusilli/, 500, "g", "Packung", "Packungen"],
    [/gnocchi/, 400, "g", "Packung", "Packungen"], [/basmati|reis/, 500, "g", "Packung", "Packungen"], [/mehl/, 1000, "g", "Packung", "Packungen"],
    [/zucker/, 1000, "g", "Packung", "Packungen"], [/parmesan|pecorino|grana/, 100, "g", "Stück", "Stück"], [/cheddar|gouda|emmentaler|käse/, 200, "g", "Packung", "Packungen"],
    [/brühe|fond/, 500, "ml", "Packung", "Packungen"], [/blätterteig|pizzateig/, 275, "g", "Rolle", "Rollen"], [/löffelbiskuit/, 200, "g", "Packung", "Packungen"],
    [/champignon/, 250, "g", "Schale", "Schalen"], [/spinat/, 250, "g", "Beutel", "Beutel"], [/rucola/, 125, "g", "Beutel", "Beutel"]
  ];
  // +1 Packung (D47): Menge um eine Packungsgröße (PACKS) erhöhen, sonst um 1 in der eigenen Einheit
  function plusOne(it){
    const l = getList(), e = l[it._i]; if(!e) return;
    const before = { qty: e.qty, unit: e.unit };
    const u = U.normUnit(e.unit || "").toLowerCase(), name = String(e.item || "").toLowerCase(), hit = PACKS.find(([re])=> re.test(name));
    const q = typeof e.qty === "number" ? e.qty : (U.tryNum(e.qty) || 0);
    let label = "";
    if(hit && /^(g|ml|kg|l)$/.test(u) && (!hit[2] || hit[2] === (u === "kg" ? "g" : u === "l" ? "ml" : u))){
      const add = u === "kg" || u === "l" ? hit[1] / 1000 : hit[1];
      e.qty = Math.round((q + add) * 1000) / 1000; label = `1 ${hit[3]} mehr`;
    }else if(!u || u === "stk" || u === "stück" || q){ e.qty = (q || (e.qty == null || e.qty === "" ? 1 : 0)) + 1; label = "1 mehr"; }
    else return;
    setList(l); render(); UI.haptic?.("light");
    UI.toast?.(`${e.item}: ${label}`, { label: "Rückgängig", run: ()=>{ const l2 = getList(), e2 = l2.find((x)=> x.item === e.item && !x.checked); if(e2){ e2.qty = before.qty; e2.unit = before.unit; setList(l2); render(); } } });
  }
  // D28 (Dez. 2026): was nach dem Kauf übrig bleibt (aufgerundete Stückzahl oder angebrochene Packung) → { qty, unit, text } oder null
  function restOf(it){
    const b = buyQty(it);
    if(b !== null){ const r = Math.round((b - it.qty) * 100) / 100; if(r <= 0) return null; const t = U.roundSmart ? U.roundSmart(r) : String(r).replace(".", ","); return { qty: r, unit: it.unit || "", text: `${t}${it.unit ? " " + unitNumber(r, it.unit) : ""}` }; }
    if(typeof it.qty !== "number" || !(it.qty > 0)) return null;
    const u = U.normUnit(it.unit || "").toLowerCase(), amt = u === "g" || u === "ml" ? it.qty : u === "kg" || u === "l" ? it.qty * 1000 : null;
    if(amt === null) return null;
    const hit = PACKS.find(([re])=> re.test(String(it.item || "").toLowerCase())); if(!hit) return null;
    const [, size, pu] = hit, bu = u === "kg" ? "g" : u === "l" ? "ml" : u;
    if(pu && pu !== bu) return null;
    const n = Math.ceil(amt / size - 0.1), r = Math.round(n * size - amt);
    if(r < size * 0.15) return null;
    return { qty: r, unit: pu || bu, text: `${r} ${pu || bu}` };
  }
  function packText(it){
    if(typeof it.qty !== "number" || !isFinite(it.qty) || it.qty <= 0) return "";
    const u = U.normUnit(it.unit || "").toLowerCase();
    const amt = u === "g" || u === "ml" ? it.qty : u === "kg" || u === "l" ? it.qty * 1000 : null;
    if(amt === null) return "";
    const name = String(it.item || "").toLowerCase(), hit = PACKS.find(([re])=> re.test(name));
    if(!hit) return "";
    const [, size, pu, one, many] = hit;
    if(pu && pu !== (u === "kg" ? "g" : u === "l" ? "ml" : u)) return "";
    const n = Math.ceil(amt / size - 0.1);
    if(n === 1 && Math.abs(amt - size) < 1) return "";
    return `${n} ${n === 1 ? one : many} à ${size >= 1000 ? size / 1000 + (pu === "ml" ? " l" : " kg") : size + " " + (pu || (u === "l" || u === "ml" ? "ml" : "g"))}`;
  }
  function subText(it){
    const from = hideFrom ? "" : (it.from || "");
    const pack = packText(it);
    // 50er-Liste 4 Nr. 33/36: „Wichtig“ und Vorrat („im Vorrat: 2 kg“)
    let have = ""; try{ const pe = U.pantry && U.pantry.get()[U.nameKey(U.shopName(it.item))]; if(pe) have = `im Vorrat${pe.qty != null ? ": " + pe.qty + (pe.unit ? " " + pe.unit : "") : ""}`; }catch{}
    return [it.star ? "Wichtig" : "", it.note || "", have, from, buyQty(it) !== null ? `${qtyText(it)} gebraucht` : "", pack].filter(Boolean).join(" · ");
  }

  // Ungefährer Preis: Tabelle und Rechnung in utils.js (`KOCHBUCH_UTILS.price`), hier mit aufgerundeten Mengen (man kauft ganze Packungen)
  function priceText(open){
    const r = U.price.total(open, buyQty);
    return r ? `ca. ${Math.max(1, Math.round(r))} €` : "";
  }

  function qtyText(it){
    const unit = U.normUnit(it.unit||"");
    if(typeof it.qty === "number" && isFinite(it.qty)){
      const conv = U.autoConvert(it.qty, unit);
      return `${U.roundSmart(conv.qty, conv.unit)} ${unitNumber(conv.qty, conv.unit)}`.trim();
    }
    return `${it.qtyLabel || ""} ${unit}`.trim();
  }

  let hideFrom = false;
  let shopOld = { n: 0, on: true };  // stammen alle offenen Artikel aus einem Rezept, steht es einmal oben statt in jeder Zeile
  function renderGroup(title, items, extraClass){
    const wrap = document.createElement("section");
    wrap.className = "shopSection" + (extraClass ? " " + extraClass : "");
    const head = document.createElement("div");
    head.className = "shopSectionHead";
    head.innerHTML = `<span></span><span class="shopSectionCount"></span>`;
    head.firstChild.textContent = title;
    head.lastChild.textContent = String(items.length);
    // 50er-Liste 3 Nr. 34: zweimal auf die Abteilung tippen = alles darin abhaken (mit Rückgängig)
    if(!extraClass || extraClass === "shopSectionMarket"){
      let at = 0;
      head.addEventListener("click", ()=>{
        const now = Date.now(); if(now - at > 350){ at = now; return; } at = 0;
        const l = getList(), before = JSON.parse(JSON.stringify(l)); let n = 0;
        items.forEach((it)=>{ const e = l[it._i]; if(e && !e.checked){ e.checked = true; e.doneAt = now; n++; try{ U?.fresh?.bought(e.item); }catch{} } });
        if(!n) return;
        setList(l); UI.haptic?.("success"); render();
        UI.toast?.(`${n} ${n === 1 ? "Artikel" : "Artikel"} in „${title}“ abgehakt`, { label: "Rückgängig", run: ()=>{ setList(before); render(); } });
      });
      head.title = "Zweimal tippen: alles abhaken";
    }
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
        if(now) l[it._i].doneAt = Date.now(); else delete l[it._i].doneAt;   // 50er-Liste 3 Nr. 35
        setList(l);
        if(l[it._i].spice && U?.spices) U.spices.toggle(l[it._i].item, now);   // gekauft → wieder im Gewürzschrank
        if(now) try{ U?.fresh?.bought(l[it._i].item); }catch{}   // frisch gekauft → „Bald verbrauchen“ (D37)
        if(now) seqAdd(sectionOf(l[it._i].item));   // Laden-Reihenfolge lernen (D41)
        if(now && U?.pantry && !document.documentElement.classList.contains("shopMode")){   // D28: Rest gleich in den Vorrat (nicht im Einkaufsmodus – da stört es)
          const rest = restOf(l[it._i]);
          if(rest){ const name = U.shopName ? U.shopName(l[it._i].item) : l[it._i].item; UI.toast?.(`Übrig bleiben ca. ${rest.text} ${name}`, { label: "In den Vorrat", run: ()=>{ U.pantry.add(name, rest.qty, rest.unit); UI.toast?.(`${name} im Vorrat`); } }); }
        }
        // Haken erst kurz an Ort und Stelle zeigen, dann rutscht der Eintrag nach „Erledigt“ (sonst springt er ohne Rückmeldung weg)
        const row = group.querySelector(`.uRow[data-id="${it._i}"]`);
        if(row && !matchMedia('(prefers-reduced-motion: reduce)').matches){
          row.classList.toggle("checked", now);
          row.setAttribute("aria-checked", now ? "true" : "false");
          const lead = row.querySelector(".uLead > span");
          if(lead) lead.innerHTML = now ? '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>' : "";
          setTimeout(flipRender, 240);
        } else render();
      },
    });
    group.querySelectorAll(".uRow").forEach((row, idx)=> enhanceRow(row, items[idx]));
  }

  // Nach dem Abhaken neu aufbauen und jede Zeile von ihrer alten an die neue Stelle gleiten lassen (Dez. 2026, Durchsicht A4, FLIP nur mit transform):
  // der abgehakte Artikel wandert sichtbar nach „Erledigt“, die Lücke schließt sich weich
  function flipRender(){
    const key = (el)=> el.classList.contains("uRow") ? "r" + (el.querySelector(".uName")?.textContent || el.dataset.id) : "h" + (el.firstChild?.textContent || "");
    const els = ()=> [...listEl.querySelectorAll(".uRow[data-id], .shopSectionHead")];
    const before = new Map(els().map((el)=> [key(el), el.getBoundingClientRect().top]));
    render();
    if(matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    els().forEach((el)=>{
      const top = before.get(key(el));
      if(top === undefined){ el.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease-out" }); return; }
      const dy = top - el.getBoundingClientRect().top;
      if(Math.abs(dy) > 1) el.animate?.([{ transform: `translate3d(0,${dy}px,0)` }, { transform: "none" }], { duration: 300, easing: "cubic-bezier(.32,.72,0,1)" });
    });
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
      // nach links 1:1 (löschen), nach rechts gedämpft (+1 Packung, Dez. 2026 D47; nur offene Artikel)
      dx = mx < 0 ? mx : it.checked ? (mx * row.offsetWidth * 0.55) / (row.offsetWidth + 0.55 * mx) * 0.25 : Math.min(mx * 0.5, row.offsetWidth * 0.3);
      row.classList.add("swiping");
      row.style.transform = `translateX(${dx}px)`;
      row.parentElement?.classList.add("swipeHost");
      row.classList.toggle("swipeArmed", dx < -row.offsetWidth * 0.35);
      row.classList.toggle("swipePlus", !it.checked && dx > row.offsetWidth * 0.18);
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
      const plus = !it.checked && dx > row.offsetWidth * 0.18;
      row.style.transition = "transform .2s var(--easeSheet)";
      row.style.transform = armed ? "translateX(-100%)" : "";
      setTimeout(()=>{
        row.classList.remove("swiping", "swipeArmed", "swipePlus");
        row.parentElement?.classList.remove("swipeHost");
        if(armed) removeItem(it); else row.style.transition = "";
        if(plus) plusOne(it);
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

  // D29 (Dez. 2026): zwei Läden – Artikel, die man auf dem Markt kauft, merkt sich das Gerät (`kochbuch.ui.shopMarket`, Namen);
  // sie stehen unter „Auf dem Markt“ am Ende der Liste und fehlen bei „Bei REWE bestellen“
  const MARKET_KEY = "kochbuch.ui.shopMarket";
  const marketSet = ()=>{ try{ return new Set(JSON.parse(localStorage.getItem(MARKET_KEY) || "[]")); }catch{ return new Set(); } };
  const marketToggle = (name, on)=>{ const s = marketSet(), k = secKey(name); if(on) s.add(k); else s.delete(k); try{ localStorage.setItem(MARKET_KEY, JSON.stringify([...s].slice(-200))); }catch{} };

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
    const nIn = document.querySelector("#shopItemName"), noteIn = document.querySelector("#shopItemNote"), wk = document.querySelector("#shopItemWeekly");
    if(nIn) nIn.value = it.item;
    if(noteIn) noteIn.value = it.note || "";
    if(wk){ const on = regGet().some((x)=> secKey(x.item) === secKey(it.item)); wk.checked = on; }
    const stIn = document.querySelector("#shopItemStar"); if(stIn) stIn.checked = !!it.star;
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
    const mBox = document.querySelector("#shopItemShop");
    if(mBox){
      const onM = marketSet().has(secKey(it.item));
      mBox.innerHTML = ["Supermarkt", "Markt"].map((n, i)=> `<button type="button" class="filterChip${(i === 1) === onM ? " active" : ""}" aria-pressed="${(i === 1) === onM}" data-market="${i}">${n}</button>`).join("");
      mBox.onclick = (ev)=>{ const b = ev.target.closest("[data-market]"); if(!b || !editing) return; marketToggle(editing.item, b.dataset.market === "1");
        mBox.querySelectorAll("[data-market]").forEach((x)=>{ const on = x === b; x.classList.toggle("active", on); x.setAttribute("aria-pressed", String(on)); }); UI.haptic?.("light"); };
    }
    renderItemFrom(it);
    overlay.classList.add("open"); sheet.classList.add("open"); sheet.setAttribute("aria-hidden", "false");
    document.body.classList.add("noScroll");
    if(focusQty) setTimeout(()=>{ qtyIn.focus(); qtyIn.select(); }, 250);
  }
  // Artikel-Blatt (Dez. 2026): Rezepte, aus denen der Artikel stammt, zum Antippen; bei aufgerundeter Menge Rezepte, in die der Rest passt
  let recipeIndex = null;
  function recipes(){
    if(!recipeIndex) recipeIndex = (window.KOCHBUCH_MINP || (window.KOCHBUCH_MINP = fetch("/assets/recipes-min.json").then((r)=> r.ok ? r.json() : Promise.reject(r.status)))).catch(()=> ({}));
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
      if(e && e.item === editing.item){
        let ch = false;
        if(qtyIn.value.trim() !== qtyText(editing)){
          const p = parseQty(qtyIn.value);
          e.qty = p.qty; e.unit = p.unit;
          if(p.qtyLabel) e.qtyLabel = p.qtyLabel; else delete e.qtyLabel;
          ch = true;
        }
        // 50er-Liste 3 Nr. 31/33: umbenennen und Notiz („Bio“, „die große Packung“)
        const nv = (document.querySelector("#shopItemName")?.value || "").trim().slice(0, 80);
        if(nv && nv !== e.item){ e.item = nv; ch = true; }
        const tv = (document.querySelector("#shopItemNote")?.value || "").trim().slice(0, 80);
        if(tv !== (e.note || "")){ if(tv) e.note = tv; else delete e.note; ch = true; }
        const sv = !!document.querySelector("#shopItemStar")?.checked; if(sv !== !!e.star){ if(sv) e.star = true; else delete e.star; ch = true; }
        if(ch) setList(l);
      }
    }
    editing = null;
    overlay.classList.remove("open"); sheet.classList.remove("open"); sheet.setAttribute("aria-hidden", "true");
    document.body.classList.remove("noScroll");
    render();
  }
  // 50er-Liste 3 Nr. 32: Menge mit − / + (Schritt passend zur Einheit)
  document.querySelector("#shopItemQtyRow")?.addEventListener("click", (ev)=>{
    const b = ev.target.closest("[data-qstep]"); if(!b || !editing) return;
    const p = parseQty(qtyIn.value), dir = Number(b.dataset.qstep);
    const unit = U.normUnit(p.unit || ""), q = typeof p.qty === "number" && isFinite(p.qty) ? p.qty : 0;
    const step = /^(g|ml)$/.test(unit) ? (q >= 500 ? 100 : 50) : /^(kg|l)$/.test(unit) ? .5 : 1;
    const nq = Math.max(0, Math.round((q + dir * step) * 100) / 100);
    qtyIn.value = nq ? qtyText({ qty: nq, unit: p.unit || "" }) : "";
    UI.haptic?.("light"); UI.roll?.(qtyIn, dir);
  });
  // Nr. 37: „Jede Woche“ – Stammartikel (`kochbuch.ui.shopRegular`, nur Gerät) kommen montags (bzw. beim ersten Öffnen der Woche) auf die Liste
  document.querySelector("#shopItemWeekly")?.addEventListener("change", (ev)=>{
    if(!editing) return;
    const r = regGet().filter((x)=> secKey(x.item) !== secKey(editing.item));
    if(ev.target.checked) r.push({ item: editing.item, qty: typeof editing.qty === "number" ? editing.qty : null, unit: editing.unit || "" });
    regSet(r); UI.haptic?.("light");
    UI.toast?.(ev.target.checked ? `${editing.item} kommt jeden Montag auf die Liste` : `${editing.item} nicht mehr jede Woche`);
  });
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
    const mk = marketSet();
    rQueue = getList().map((it, i)=>({ ...it, _i: i })).filter(it=>!it.checked && !mk.has(secKey(it.item)))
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
  // Einkaufsliste als Bild (Dez. 2026, Wunsch des Besitzers): 1080 × 1920 wie „Woche als Bild“ – offene Artikel nach Abteilung (Laden-Reihenfolge),
  // leere Kreise zum Abhaken, Mengen rechts; viele Artikel → zwei Spalten und kleinere Schrift, Rest als „+ n weitere“
  async function paintShop(){
    const W = 1080, H = 1920, PAD = 72, HEAD = 330, FOOT = 130;
    const css = (n, d)=> (getComputedStyle(document.documentElement).getPropertyValue(n) || "").trim() || d;
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const x = c.getContext("2d");
    const LK = await window.KOCHBUCH_IMGLOOK();
    const { bg, field, text, sub, leaf } = LK, serif = LK.serif, hw = LK.hw;
    const sans = "-apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif";
    const lum = (col)=>{ x.fillStyle = "#000"; x.fillStyle = col; const v = x.fillStyle, m = v.match(/^#(..)(..)(..)/), r = v.match(/\d+(\.\d+)?/g) || [];
      const [R, G, B] = m ? [1, 2, 3].map((i)=> parseInt(m[i], 16)) : r.slice(0, 3).map(Number); return (0.2126 * R + 0.7152 * G + 0.0722 * B) / 255; };
    const light = lum(field) > 0.6, headBg = light ? text : field, headFg = light ? bg : "#fff";
    const open = getList().filter((it)=> !it.checked);
    const groups = shopOrder().map((sec)=> ({ sec, its: open.filter((it)=> sectionOf(it.item) === sec).sort((a, b)=> String(a.item).localeCompare(String(b.item), "de")) })).filter((g)=> g.its.length);
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    x.fillStyle = headBg; x.fillRect(0, 0, W, HEAD);
    x.fillStyle = headFg; x.textBaseline = "alphabetic";
    const price = priceText(open);
    x.font = `600 38px ${sans}`; x.globalAlpha = .75; x.fillText([`${open.length} ${open.length === 1 ? "Artikel" : "Artikel"}`, price].filter(Boolean).join(" · "), PAD, 130); x.globalAlpha = 1;
    x.font = `${hw} 86px ${serif}`; x.fillText("Einkaufsliste", PAD, 240);
    // Zeilen: Abteilungs-Überschrift zählt wie 1,5 Zeilen
    const rows = []; groups.forEach((g, gi)=>{ rows.push({ head: g.sec, gap: gi > 0 }); g.its.forEach((it)=> rows.push({ it })); });
    const AREA = H - HEAD - FOOT - 100, units = rows.reduce((a, r)=> a + (r.head ? (r.gap ? 1.9 : 1.4) : 1), 0);
    let cols = units * 76 <= AREA ? 1 : 2, L = cols === 1 ? 76 : Math.max(46, Math.min(70, AREA * 2 / units));
    const colW = cols === 1 ? W - PAD * 2 : (W - PAD * 2 - 56) / 2, fs = Math.round(L * .5);
    const fit = (t, w)=>{ t = String(t); while(x.measureText(t).width > w && t.length > 3) t = t.slice(0, -2).trimEnd() + "…"; return t; };
    let col = 0, y = HEAD + 70, shown = 0;
    const left = ()=> PAD + col * (colW + 56);
    let curSec = "";
    for(const r of rows){
      const h = r.head ? L * (r.gap ? 1.9 : 1.4) : L;
      if(y + h > H - FOOT - 30){
        if(col + 1 < cols){ col++; y = HEAD + 70;
          // Abteilung läuft in der neuen Spalte weiter → Überschrift dort wiederholen
          if(!r.head && curSec){ x.fillStyle = leaf; x.font = `600 ${Math.round(fs * .82)}px ${sans}`; x.fillText(fit(curSec, colW), left(), y + L * .55); y += L * .9; }
        } else break;
      }
      if(r.head) curSec = r.head;
      if(r.head){
        if(r.gap && y > HEAD + 70) y += L * .5;
        x.fillStyle = leaf; x.font = `600 ${Math.round(fs * .82)}px ${sans}`; x.fillText(fit(r.head, colW), left(), y + L * .55); y += L * .9; continue;
      }
      const qty = shownQty(r.it) || "", cx = left() + fs * .55, cy = y + L * .5 - fs * .32;
      x.strokeStyle = sub; x.lineWidth = 3; x.beginPath(); x.arc(cx, cy, fs * .45, 0, Math.PI * 2); x.stroke();
      x.font = `500 ${fs}px ${sans}`; const qw = qty ? x.measureText(qty).width + 20 : 0;
      x.fillStyle = sub; x.textAlign = "right"; if(qty) x.fillText(qty, left() + colW, y + L * .5); x.textAlign = "left";
      x.fillStyle = text; x.fillText(fit(r.it.item, colW - fs * 1.6 - qw), left() + fs * 1.5, y + L * .5);
      y += L; shown++;
    }
    const rest = open.length - shown;
    if(rest > 0){ x.fillStyle = sub; x.font = `600 ${fs}px ${sans}`; x.fillText(`+ ${rest} weitere`, left(), Math.min(y + L * .5, H - FOOT - 24)); }
    x.fillStyle = headBg; x.fillRect(0, H - FOOT, W, FOOT);
    x.fillStyle = headFg; x.font = `${hw} 40px ${serif}`; x.fillText("Tobis Kochbuch", PAD, H - FOOT / 2 + 14);
    return new Promise((ok)=> c.toBlob(ok, "image/png"));
  }
  window.KOCHBUCH_SHOP_IMAGE = paintShop;   // für Tests
  document.querySelector("#shopShareImg")?.addEventListener("click", async (ev)=>{
    const btn = ev.currentTarget; if(!getList().some((it)=> !it.checked)) return;
    btn.disabled = true;
    try{
      const blob = await paintShop(), file = new File([blob], "einkaufsliste.png", { type: "image/png" });
      if(navigator.canShare && navigator.canShare({ files: [file] })){
        try{ await navigator.share({ files: [file], title: "Einkaufsliste" }); }catch(e){ if(e && e.name !== "AbortError") throw e; }
      }else{
        const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name;
        document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 1000);
        UI.toast?.("Bild gespeichert");
      }
    }catch(e){ console.error(e); UI.toast?.("Das Bild ließ sich gerade nicht malen."); }
    finally{ btn.disabled = false; }
  });
  const GROUP_KEY = "kochbuch.ui.shopGroup";
  document.querySelector("#shopByRecipe")?.addEventListener("click", ()=>{
    let on = false; try{ on = localStorage.getItem(GROUP_KEY) === "recipe"; localStorage.setItem(GROUP_KEY, on ? "" : "recipe"); }catch{}
    render(); UI.haptic?.("light"); UI.toast?.(on ? "Nach Abteilung geordnet" : "Nach Rezept geordnet");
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
      const doneN = list.length - openN;   // 50er-Liste 4 Nr. 32
      document.querySelector("#shopOpenCount").textContent = (openN === 1 ? "1 Artikel offen" : `${openN} Artikel offen`) + (doneN ? ` · ${doneN} erledigt` : "");
      const pb = document.querySelector("#shopProg"); if(pb) pb.style.setProperty("--p", String(list.length ? doneN / list.length : 0));   // Nr. 34
      document.querySelector("#shopFor").textContent = hideFrom && [...froms][0] ? `für ${[...froms][0]}` : "";
      const pr = document.querySelector("#shopPrice");
      if(pr){ const t = priceText(list.filter((it)=> !it.checked)); pr.textContent = t; pr.hidden = !t; pr.title = t ? "Ungefährer Preis der offenen Artikel im Supermarkt" : ""; }
    }
    // Löschen-Knöpfe nur, wenn sie etwas tun
    const actions = document.querySelector("#shopActions");
    if(actions) actions.hidden = !list.length;
    // Opt-50 Nr. 4: „Per Siri“ erst nach der Liste zeigen (stand sonst kurz oben und sprang dann ans Ende)
    const siri = document.querySelector("#siriBox"); if(siri) siri.hidden = false;
    if(clearCheckedBtn) clearCheckedBtn.hidden = list.length === openN;
    if(!list.length){
      // 50er-Liste 4 Nr. 31: oft Gekauftes als Kapseln zum Antippen
      const oft = Object.entries(getFreq()).filter(([, v])=> v && v.n >= 2 && v.label).sort((a, b)=> b[1].n - a[1].n).slice(0, 8);
      setTimeout(()=>{ const box = listEl.querySelector(".uEmpty"); if(!box || !oft.length || box.querySelector(".oftChips")) return;
        const w = document.createElement("div"); w.className = "oftChips"; w.setAttribute("aria-label", "Oft gekauft");
        w.innerHTML = `<p class="oftLabel">Oft gekauft</p>` + oft.map(([, v])=> `<button type="button" class="filterChip oftChip pressable" data-oft="${esc(v.label)}">${esc(v.label)}</button>`).join("");
        w.addEventListener("click", (e)=>{ const b = e.target.closest("[data-oft]"); if(b){ addItem(b.dataset.oft, suggestQty ? suggestQty(getFreq()[secKey(b.dataset.oft)], b.dataset.oft) : null); UI.haptic?.("light"); } });
        box.appendChild(w); }, 0);
      listEl.innerHTML = `<div class="uEmpty"><div class="uEmptyTitle">Die Liste ist leer</div><div class="uEmptyText">Oben eintippen oder Zutaten aus dem Wochenplan holen.</div><div class="uEmptyActs"><a class="btn uEmptyBtn" href="/wochenplan/">Aus dem Wochenplan</a><a class="btn btnGhost uEmptyBtn" href="/rezeptindex/">Rezepte ansehen</a></div></div>`;
      renderGone();
      return;
    }
    // 50er-Liste 3 Nr. 36: ab 20 Artikeln ein Filterfeld über der Liste
    const fBox = document.querySelector("#shopFilterRow"), fIn = document.querySelector("#shopFilter");
    if(fBox){ fBox.hidden = list.length < 20; if(fBox.hidden && fIn) fIn.value = ""; }
    const fq = fIn && !fBox.hidden ? fIn.value.trim() : "";
    const pass = (it)=>{ if(!fq) return true; const hay = `${it.item} ${it.note || ""}`; return U.fuzzy ? U.fuzzy.match(fq, U.fuzzy.fold(hay)) : hay.toLowerCase().includes(fq.toLowerCase()); };
    const open = list.filter(it=>!it.checked && pass(it));
    // Nr. 35: Erledigtes, das älter als 24 Std ist, ausblenden (Schalter `kochbuch.ui.shopHideOld`, Standard an)
    const hideOld = (()=>{ try{ return localStorage.getItem("kochbuch.ui.shopHideOld") !== "0"; }catch{ return true; } })();
    const doneAll = list.filter(it=>it.checked && pass(it));
    const old = doneAll.filter((it)=> it.doneAt && Date.now() - it.doneAt > 24 * 3600e3);
    const done = hideOld ? doneAll.filter((it)=> !old.includes(it)) : doneAll;
    shopOld = { n: old.length, on: hideOld };
    // Nach Rezept ordnen (Dez. 2026, D44): Umschalter erscheint ab zwei Rezepten; Artikel aus mehreren Rezepten unter „Für mehrere Rezepte“
    const recipesN = new Set(open.flatMap((it)=> String(it.from || "").split(", ").filter(Boolean))).size;
    const byRecipe = recipesN > 1 && (()=>{ try{ return localStorage.getItem(GROUP_KEY) === "recipe"; }catch{ return false; } })();
    const grpBtn = document.querySelector("#shopByRecipe");
    if(grpBtn){ grpBtn.hidden = recipesN < 2; grpBtn.setAttribute("aria-pressed", String(byRecipe)); }
    if(byRecipe){
      const groups = new Map();
      open.forEach((it)=>{ const f = String(it.from || "").split(", ").filter(Boolean); const g = f.length > 1 ? "Für mehrere Rezepte" : f[0] || "Eigene Artikel"; if(!groups.has(g)) groups.set(g, []); groups.get(g).push(it); });
      const order = [...groups.keys()].sort((a, b)=> (a === "Eigene Artikel") - (b === "Eigene Artikel") || (a === "Für mehrere Rezepte") - (b === "Für mehrere Rezepte") || a.localeCompare(b, "de"));
      order.forEach((g)=>{ const items = groups.get(g); items.sort((a, b)=> shopOrder().indexOf(sectionOf(a.item)) - shopOrder().indexOf(sectionOf(b.item)) || String(a.item).localeCompare(String(b.item), "de")); hideFrom = g !== "Für mehrere Rezepte"; renderGroup(g, items); });
      hideFrom = false;
      if(done.length) renderGroup("Erledigt", done, "shopSectionDone");
      oldToggle();
      return;
    }
    const bySection = new Map(shopOrder().map(s=>[s, []]));
    const mk = marketSet(), market = open.filter((it)=> mk.has(secKey(it.item)));
    open.filter((it)=> !mk.has(secKey(it.item))).forEach(it=> bySection.get(sectionOf(it.item)).push(it));
    bySection.forEach((items, sec)=>{
      if(!items.length) return;
      items.sort((a,b)=> (!!b.star - !!a.star) || String(a.item).localeCompare(String(b.item), "de"));   // Wichtiges zuerst (Nr. 33)
      renderGroup(sec, items);
    });
    if(market.length){ market.sort((a, b)=> String(a.item).localeCompare(String(b.item), "de")); renderGroup("Auf dem Markt", market, "shopSectionMarket"); }
    if(done.length) renderGroup("Erledigt", done, "shopSectionDone");
    oldToggle();
    if(fq && !open.length && !done.length) listEl.insertAdjacentHTML("beforeend", `<p class="sub shopNoHit">Nichts passt zu „${esc(fIn.value.trim())}“.</p>`);
    renderGone();
  }
  function oldToggle(){
    if(!shopOld.n) return;
    const b = document.createElement("button"); b.type = "button"; b.className = "shopOldBtn pressable";
    b.textContent = shopOld.on ? `${shopOld.n} ${shopOld.n === 1 ? "älterer erledigter Artikel" : "ältere erledigte Artikel"} ausgeblendet · zeigen` : "Erledigtes älter als 24 Std ausblenden";
    b.addEventListener("click", ()=>{ try{ localStorage.setItem("kochbuch.ui.shopHideOld", shopOld.on ? "0" : "1"); }catch{} render(); });
    listEl.appendChild(b);
  }
  function renderGone(){
    let box = document.querySelector("#shopGone");
    const open = new Set(getList().map(goneKey));
    const g = goneGet().filter((x)=> !open.has(goneKey(x.e)));
    const seen = new Set(), items = g.filter((x)=>{ const k = goneKey(x.e); if(seen.has(k)) return false; seen.add(k); return true; }).slice(0, 15);
    if(!items.length){ if(box) box.hidden = true; return; }
    if(!box){ box = document.createElement("details"); box.id = "shopGone"; box.className = "shopGone"; listEl.after(box); }
    box.hidden = false;
    const esc = (t)=> String(t ?? "").replace(/[&<>"]/g, (c)=> ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    const wasOpen = box.open;
    box.innerHTML = `<summary class="shopGoneSum">Zuletzt entfernt (${items.length})</summary><ul class="shopGoneList">${items.map((x, i)=> `<li class="shopGoneRow"><span>${esc(x.e.item)}${x.e.qty != null && x.e.qty !== "" ? ` <span class="shopGoneQ">${esc(x.e.qty)} ${esc(x.e.unit || "")}</span>` : ""}</span><button type="button" class="btn btnGhost shopGoneBtn" data-back="${i}">Zurückholen</button></li>`).join("")}</ul>`;
    box.open = wasOpen;
    box.onclick = (ev)=>{
      const b = ev.target.closest("[data-back]"); if(!b) return;
      const x = items[Number(b.dataset.back)]; if(!x) return;
      const l = getList(); l.unshift({ ...x.e, checked: false }); setList(l);
      try{ localStorage.setItem(GONE_KEY, JSON.stringify(goneGet().filter((y)=> goneKey(y.e) !== goneKey(x.e)))); }catch{}
      render(); UI.haptic?.("light"); UI.toast?.(`${x.e.item} ist wieder auf der Liste`);
    };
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
    // D27 (Dez. 2026): mit Mengenvorschlag – zuletzt selbst eingetragene Menge, sonst eine Packung (PACKS)
    const fmt = (n)=> String(n).replace(".", ",");
    list.forEach(([k, label])=>{
      const q = suggestQty(f[k], label);
      const b = document.createElement("button");
      b.type = "button"; b.className = "filterChip shopSuggestChip"; b.textContent = label;
      if(q){ const s = document.createElement("span"); s.className = "shopSuggestQ"; s.textContent = ` ${fmt(q[0])}${q[1] ? " " + q[1] : ""}`; b.appendChild(s); }
      b.addEventListener("click", ()=>{ addItem(label, q); });
      suggestEl.appendChild(b);
    });
  }
  function suggestQty(fe, label){
    if(fe && Array.isArray(fe.q) && fe.q[0] > 0) return fe.q;
    const hit = PACKS.find(([re])=> re.test(String(label).toLowerCase()));
    if(!hit) return null;
    return hit[2] === "ml" && hit[1] >= 1000 ? [hit[1] / 1000, "l"] : hit[2] === "g" && hit[1] >= 1000 ? [hit[1] / 1000, "kg"] : hit[2] ? [hit[1], hit[2]] : [1, hit[3]];
  }
  function addItem(text, q){
    const t = (typeof text === "string" ? text : (addInput?.value || "")).trim();
    if(!t) return;
    // Mehrere auf einmal (Dez. 2026, 50er-Liste Nr. 16): „Milch, Eier, Brot“ oder je Zeile – Komma vor einer Ziffer bleibt („1,5 kg Mehl“)
    const parts = t.split(/\s*\n\s*|\s*;\s*|,\s*(?=[^\d\s])|,\s+/).map((x)=> x.trim()).filter(Boolean);
    if(parts.length > 1 && typeof text !== "string"){ parts.forEach((p)=> addItem(p)); addInput.value = ""; renderSuggest(); return; }
    const l = getList();
    // Steht es im Gewürzschrank, ist es offenbar alle: aus dem Schrank nehmen; beim Abhaken (gekauft) kommt es zurück (`spice`)
    const fromCab = U?.spices?.has(t);
    l.unshift({ item: t, qty: q ? q[0] : null, unit: q ? q[1] : "", checked:false, ...(fromCab ? { spice: true } : {}) });
    setList(l);
    if(fromCab){
      U.spices.toggle(t, false);
      UI.toast?.(`${t} ist alle – kommt nach dem Einkauf wieder in den Gewürzschrank`, { label: "Rückgängig", run: ()=>{ U.spices.toggle(t, true); } });
    }
    countItem(t);
    addInput.value = "";
    flipRender();   // neuer Artikel blendet an seinem Platz ein, die anderen machen weich Platz (Abschnitt 60)
    renderSuggest();
    UI.haptic?.("light");
    addInput.focus();
  }

  // D31: Adresse für den Siri-Kurzbefehl
  (function(){
    const u = document.getElementById("siriUrl"), b = document.getElementById("siriCopy"); if(!u || !b) return;
    const link = `${location.origin}/shopping/?add=`; u.textContent = link;
    b.addEventListener("click", async ()=>{ try{ await navigator.clipboard.writeText(link); UI.toast?.("Adresse kopiert"); }catch{ const r = document.createRange(); r.selectNodeContents(u); const s = getSelection(); s.removeAllRanges(); s.addRange(r); UI.toast?.("Adresse markiert – jetzt kopieren"); } });
  })();

  // Langer Druck auf den Tab „Liste“ (H79): Eingabefeld gleich bereit
  const focusAdd = ()=>{ const i = document.getElementById("addShopItem"); if(!i) return; i.scrollIntoView({ block: "center" }); i.focus(); };
  window.addEventListener("kochbuch:shopNew", focusAdd);
  if(new URLSearchParams(location.search).get("neu")){ history.replaceState(null, "", location.pathname); setTimeout(focusAdd, 50); }

  // Was fehlt? (K99): Kühlschrank-Foto + was die geplanten Gerichte der nächsten 7 Tage brauchen (ohne Gewürzschrank, Vorrat und was schon auf
  // der Liste steht) → /api/ai/fridge; was nicht zu sehen ist, steht zum Abhaken im Blatt und kommt auf Wunsch auf die Liste.
  (async function(){
    const box = document.getElementById("fridgeAi"), file = document.getElementById("fridgeAiFile");
    const sh = document.getElementById("fridgeSheet"), ov = document.getElementById("fridgeSheetOverlay"), out = document.getElementById("fridgeOut"), addBtn = document.getElementById("fridgeAdd");
    if(!box || !file || !sh || !U) return;
    try{ if(!localStorage.getItem("kochbuch.profile")) return; const me = await window.KOCHBUCH_ACCOUNT?.me(); if(!(me && me.loggedIn && me.ai)) return; }catch{ return; }
    const esc = (t)=> String(t ?? "").replace(/[&<>"']/g, (c)=> ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
    const plannedIds = ()=>{ const p = U.plan.get(), ids = new Set(); for(let i = 0; i < 7; i++){ (p[U.plan.key(new Date(Date.now() + i * 864e5))] || []).forEach((e)=>{ if(e && e.id && !e.leftover) ids.add(e.id); }); } return [...ids]; };
    const refresh = ()=>{ box.hidden = !plannedIds().length; };
    refresh(); window.addEventListener("kochbuch:plan", refresh); window.addEventListener("kochbuch:synced", refresh);
    const open = ()=>{ ov?.classList.add("open"); sh.classList.add("open"); sh.setAttribute("aria-hidden", "false"); };
    const close = ()=>{ ov?.classList.remove("open"); sh.classList.remove("open"); sh.setAttribute("aria-hidden", "true"); };
    [document.getElementById("fridgeSheetClose"), ov].forEach((el)=> el?.addEventListener("click", close));
    const shrink = (f)=> new Promise((ok, no)=>{ const img = new Image(); img.onload = ()=>{ const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src); ok(c.toDataURL("image/jpeg", .85)); }; img.onerror = ()=> no(new Error("Das Foto ließ sich nicht lesen.")); img.src = URL.createObjectURL(f); });
    file.addEventListener("change", async ()=>{
      const f = file.files && file.files[0]; file.value = ""; if(!f) return;
      addBtn.hidden = true; out.innerHTML = `<p class="sub">Der Koch schaut nach …</p>`; open();
      try{
        const idx = await (recipeIndex || (recipeIndex = (window.KOCHBUCH_MINP || (window.KOCHBUCH_MINP = fetch("/assets/recipes-min.json").then((r)=> r.ok ? r.json() : Promise.reject(r.status)))).catch(()=> ({}))));
        const pantryNow = U.pantry.get(), onList = new Set(getList().filter((e)=> !e.checked).map((e)=> U.nameKey(e.item))), seen = new Set(), needed = [];
        plannedIds().forEach((id)=> ((idx[id] || {}).i || []).forEach((n)=>{
          const name = U.shopName(n), k = U.nameKey(name);
          if(!name || seen.has(k) || onList.has(k) || pantryNow[k] || U.spices.has(name)) return;
          seen.add(k); needed.push(name);
        }));
        if(!needed.length){ out.innerHTML = `<p class="sub">Für die geplanten Gerichte ist alles da oder steht schon auf der Liste.</p>`; return; }
        const image = await shrink(f);
        const res = await fetch("/api/ai/fridge", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ image, type: "image/jpeg", needed: needed.slice(0, 120) }) });
        const d = await res.json().catch(()=> ({}));
        if(!res.ok) throw new Error(d.error || "Gerade keine Antwort");
        const miss = d.missing || [];
        out.innerHTML = (d.present && d.present.length ? `<p class="sub">Gesehen: ${esc(d.present.join(", "))}</p>` : "")
          + (miss.length ? `<ul class="aiList fridgeList">${miss.map((m, i)=> `<li><label class="fridgeRow"><input type="checkbox" checked data-fm="${i}"><span>${esc(m)}</span></label></li>`).join("")}</ul>` : `<p class="sub">Es scheint alles da zu sein.</p>`);
        addBtn.hidden = !miss.length;
        addBtn.onclick = ()=>{
          const pick = miss.filter((m, i)=> out.querySelector(`[data-fm="${i}"]`)?.checked); if(!pick.length){ close(); return; }
          const before = getList(), l = before.slice(), have = new Set(l.filter((e)=> !e.checked).map((e)=> U.nameKey(e.item)));
          const added = pick.filter((m)=> !have.has(U.nameKey(m)));
          added.forEach((m)=> l.unshift({ item: m, qty: null, unit: "", checked: false }));
          setList(l); added.forEach(countItem); render(); close();
          UI.toast?.(`${added.length} ${added.length === 1 ? "Artikel" : "Artikel"} hinzugefügt`, { label: "Rückgängig", run: ()=>{ setList(before); render(); } });
        };
      }catch(e){ out.innerHTML = `<p class="sub aiErr">${esc(e.message || "Gerade keine Antwort")}</p>`; }
    });
  })();

  // Per Link hinzufügen (Dez. 2026, D39): /shopping/?add=Milch, Eier und Brot – für einen Siri-Kurzbefehl („Diktieren“ → „URL öffnen“).
  // Schon offene gleiche Artikel kommen nicht doppelt; danach verschwindet der Parameter aus der Adresse.
  setTimeout(function(){   // erst nach dem ganzen Skript (render() braucht spätere Konstanten)
    const raw = new URLSearchParams(location.search).get("add"); if(!raw) return;
    history.replaceState(null, "", location.pathname);
    const parts = raw.split(/\s*\n\s*|\s*;\s*|,\s*(?=[^\d\s])|,\s+|\s+und\s+/i).map((x)=> x.trim().replace(/^\w/, (c)=> c.toUpperCase())).filter(Boolean).slice(0, 30);
    const l = getList(), open = new Set(l.filter((e)=> !e.checked).map((e)=> U?.nameKey ? U.nameKey(e.item) : String(e.item).toLowerCase()));
    const added = [];
    parts.forEach((t)=>{ const k = U?.nameKey ? U.nameKey(t) : t.toLowerCase(); if(open.has(k)) return; open.add(k); l.unshift({ item: t, qty: null, unit: "", checked: false }); added.push(t); });
    if(!added.length){ UI.toast?.("Steht schon auf der Liste"); return; }
    setList(l); added.forEach(countItem); render();
    UI.toast?.(added.length === 1 ? `${added[0]} hinzugefügt` : `${added.length} Artikel hinzugefügt`, { label: "Rückgängig", run: ()=>{ setList(getList().filter((e)=> !added.includes(e.item) || e.checked)); render(); } });
  }, 0);

  // Löschen ohne Rückfrage, dafür mit „Rückgängig“ (wie in iOS: Rückgängig statt Bestätigungsdialog)
  function clearWithUndo(keep, text){
    const before = getList();
    const after = before.filter(keep);
    const n = before.length - after.length;
    if(!n) return;
    const done = ()=>{ setList(after); render(); };
    // Abschnitt 61: die gelöschten Zeilen gleiten nacheinander hinaus, dann wird die Liste neu aufgebaut
    const h = document.documentElement;
    const gone = [...listEl.querySelectorAll(".uRow[data-id]")].filter((r)=> keep === undefined || !keep({ checked: r.classList.contains("checked") }));
    if(!gone.length || !gone[0].animate || h.classList.contains("skin") || h.classList.contains("retro") || matchMedia("(prefers-reduced-motion: reduce)").matches) done();
    else {
      const vis = gone.filter((r)=>{ const b = r.getBoundingClientRect(); return b.bottom > 0 && b.top < innerHeight; }).slice(0, 14);
      vis.forEach((r, i)=> r.animate([{ transform: "none", opacity: 1 }, { transform: "translate3d(32px,0,0)", opacity: 0 }], { duration: 200, delay: i * 35, easing: "cubic-bezier(.23,1,.32,1)", fill: "forwards" }));
      setTimeout(done, 200 + Math.max(0, vis.length - 1) * 35);
    }
    UI.toast?.(text(n), { label: "Rückgängig", run: ()=>{ setList(before); render(); } });
  }
  clearCheckedBtn?.addEventListener("click", ()=> clearWithUndo(x=>!x.checked, n=> n === 1 ? "1 erledigter Artikel gelöscht" : `${n} erledigte Artikel gelöscht`));
  clearAllBtn?.addEventListener("click", ()=> clearWithUndo(()=>false, n=> n === 1 ? "1 Artikel gelöscht" : `Alle ${n} Artikel gelöscht`));

  addBtn?.addEventListener("click", ()=> addItem());
  addInput?.addEventListener("input", renderSuggest);
  addInput?.addEventListener("keydown", (ev)=>{ if(ev.key==="Enter") addItem(); });

  window.KOCHBUCH_SHOP = { sectionOf, autoSection, SECTIONS };
  // Ältere Einträge („Knoblauch, gehackt“ neben „Knoblauch, in Scheiben“) einmal zusammenführen
  if(U?.compactShopping){
    const before = getList(), after = U.compactShopping(before);
    if(JSON.stringify(before) !== JSON.stringify(after)) setList(after.sort((a,b)=>String(a.item).localeCompare(String(b.item),"de")));
  }
  // Nr. 37: Stammartikel einmal je Woche (ab Montag) ergänzen, was nicht schon offen auf der Liste steht
  (function(){
    const r = regGet(); if(!r.length) return;
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const wk = d.toISOString().slice(0, 10);
    let last = ""; try{ last = localStorage.getItem("kochbuch.ui.shopRegularWeek") || ""; }catch{}
    if(last === wk) return;
    try{ localStorage.setItem("kochbuch.ui.shopRegularWeek", wk); }catch{}
    const l = getList(), have = new Set(l.filter((e)=> e && !e.checked).map((e)=> secKey(e.item)));
    const add = r.filter((x)=> !have.has(secKey(x.item)));
    if(!add.length) return;
    add.forEach((x)=> l.unshift({ item: x.item, qty: x.qty, unit: x.unit || "", checked: false, from: "Jede Woche" }));
    setList(l);
    setTimeout(()=> UI.toast?.(`${add.length} ${add.length === 1 ? "Stammartikel" : "Stammartikel"} für diese Woche ergänzt`), 600);
  })();
  document.querySelector("#shopFilter")?.addEventListener("input", ()=> render());
  // 50er-Liste 4 Nr. 35: Liste als Link – wer ihn öffnet, bekommt die offenen Artikel auf seine eigene Liste (über /shopping/?add=…)
  document.querySelector("#shopShareLink")?.addEventListener("click", async ()=>{
    const open = getList().filter((e)=> e && !e.checked).map((e)=>{ const q = qtyText(e); return `${q ? q + " " : ""}${U.shopName ? U.shopName(e.item) : e.item}`.replace(/,/g, " "); });
    if(!open.length){ UI.toast?.("Keine offenen Artikel"); return; }
    const url = `${location.origin}/shopping/?add=${encodeURIComponent(open.join(", "))}`;
    try{ if(navigator.share){ await navigator.share({ title: "Einkaufsliste", url }); return; } }catch(err){ if(err && err.name === "AbortError") return; }
    try{ await navigator.clipboard.writeText(url); UI.toast?.("Link kopiert"); }catch{ UI.toast?.("Teilen ging nicht"); }
  });
  render();
  renderSuggest();

  // Sync: neue Einträge vom anderen Gerät bzw. aus der gemeinsamen Liste ohne Neuladen anzeigen.
  // Bei einer gemeinsamen Liste regelmäßig nachsehen, solange die Seite offen ist.
  window.KOCHBUCH_LIVE_REFRESH = true;
  window.addEventListener("kochbuch:synced", ()=>{
    if(editing || rSheet?.classList.contains("open")) return;
    // Abschnitt 61: was ein anderes Haushaltsmitglied neu eingetragen hat, leuchtet kurz auf
    const names = ()=> [...listEl.querySelectorAll(".uRow[data-id]:not(.checked)")].map((r)=> [r, r.querySelector(".uName")?.textContent || ""]);
    const had = new Set(names().map((x)=> x[1]));
    render();
    if(!had.size) return;
    names().forEach(([r, n])=>{ if(n && !had.has(n)){ r.classList.remove("syncNew"); void r.offsetWidth; r.classList.add("syncNew"); setTimeout(()=> r.classList.remove("syncNew"), 1900); } });
  });
  // Ziehen zum Aktualisieren (Homescreen-App, Dez. 2026): Abgleich mit dem Konto bzw. dem Haushalt
  UI.pullRefresh?.(()=>{ const A = window.KOCHBUCH_ACCOUNT; return (A && A.profile && A.profile() ? A.syncNow().then(()=> syncWarn(false)).catch((e)=> syncWarn(e || true)) : Promise.resolve()).then(()=> render()); });
  let lastOk = Date.now();
  function syncWarn(on){
    let el = document.getElementById("shopSyncWarn");
    if(!on){ lastOk = Date.now(); if(el) el.hidden = true; return; }
    if(!el){ el = document.createElement("p"); el.id = "shopSyncWarn"; el.className = "householdNote"; document.querySelector("[data-household-note]")?.after(el); }
    const t = new Date(lastOk).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
    // Grund + „Erneut versuchen“ (Dez. 2026, 50er-Liste Nr. 26)
    const why = !navigator.onLine ? "Kein Internet" : (on && on.status === 401) ? "Abgemeldet – bitte unter Konto neu anmelden" : "Nicht synchronisiert";
    el.innerHTML = "";
    el.append(`${why} · zuletzt ${t} `);
    const b = document.createElement("button"); b.type = "button"; b.className = "syncRetry"; b.textContent = "Erneut versuchen";
    b.addEventListener("click", ()=>{ b.disabled = true; b.textContent = "Wird abgeglichen …"; window.KOCHBUCH_ACCOUNT?.syncNow().then(()=>{ syncWarn(false); render(); UI.toast?.("Abgeglichen"); }).catch((e)=> syncWarn(e || true)); });
    el.append(b); el.hidden = false;
  }
  setInterval(()=>{
    const A = window.KOCHBUCH_ACCOUNT;
    const p = A && A.profile && A.profile();
    if(!(p && p.household && document.visibilityState === "visible")) return;
    // Klappt der Abgleich nicht, still „Nicht synchronisiert · zuletzt hh:mm“ unter die Überschrift schreiben
    A.syncNow().then(()=>{ syncWarn(false); }).catch((e)=>{ syncWarn(e || true); });
  }, 15000);
})();
