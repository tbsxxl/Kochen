(function(){
  // Versionierte Speicherformate (Dez. 2026, 20er-Liste 18): jede synchronisierte Datenart hat eine erwartete Form (Liste oder Objekt) und eine
  // Versionsnummer in `kochbuch.schema`. Beim Laden jeder Seite (bevor irgendein Skript liest):
  //  1. Unlesbares oder ein Wert in falscher Form (z. B. Text statt Liste) wird nach `kochbuch.broken.<schlüssel>` kopiert (nichts geht verloren)
  //     und entfernt – die App startet mit leeren Daten statt abzustürzen; das Fehlerprotokoll bekommt eine Meldung.
  //  2. Ist die gespeicherte Version kleiner als die Zahl der Schritte in MIGRATIONS, laufen die fehlenden Schritte nacheinander.
  // Neue Formatänderung: Funktion hinten an die Liste des Schlüssels hängen (alte Daten rein, neue raus) und in tools/unit.js prüfen.
  // Nie einen Schritt ändern oder entfernen, der schon ausgeliefert ist – Geräte, die ihn schon hatten, laufen ihn nicht noch einmal.
  const STORE_SHAPES = { "kochbuch.shopping": "array", "kochbuch.avoid": "array" };
  ["stats", "freezer", "plan", "notes", "shopsections", "spices", "menus", "fridge", "wishes", "pantry", "collections", "hhnotes"].forEach((k)=> STORE_SHAPES["kochbuch." + k] = "object");
  const isObj = (v)=> !!v && typeof v === "object" && !Array.isArray(v);
  const MIGRATIONS = {
    // 1: nur Einträge, die Objekte sind (null/Text in der Liste warf beim Zeichnen)
    "kochbuch.shopping": [(v)=> v.filter(isObj)],
    // 1: Tage als Liste von Einträgen (ein einzelner Eintrag als Objekt wird zur Liste, Unlesbares fällt weg)
    "kochbuch.plan": [(v)=>{ const o = {}; for(const [d, x] of Object.entries(v)){ const a = Array.isArray(x) ? x.filter(isObj) : isObj(x) ? [x] : []; if(a.length) o[d] = a; } return o; }],
    // 1: nur Texte
    "kochbuch.avoid": [(v)=> v.filter((x)=> typeof x === "string" && x.trim())]
  };
  function checkStore(){
    let schema = {}; try{ schema = JSON.parse(localStorage.getItem("kochbuch.schema") || "{}") || {}; }catch{}
    let changed = false;
    for(const [key, shape] of Object.entries(STORE_SHAPES)){
      let raw; try{ raw = localStorage.getItem(key); }catch{ return; }
      if(raw == null) continue;
      let v, ok = true;
      try{ v = JSON.parse(raw); }catch{ ok = false; }
      if(ok) ok = shape === "array" ? Array.isArray(v) : isObj(v);
      if(!ok){
        try{ if(localStorage.getItem("kochbuch.broken." + key) == null) localStorage.setItem("kochbuch.broken." + key, raw); localStorage.removeItem(key); }catch{}
        try{ window.KOCHBUCH_LOG_ERROR?.(`Speicher: ${key} hatte ein unerwartetes Format und wurde beiseitegelegt`, "utils.js", 0, 0, ""); }catch{}
        continue;
      }
      const steps = MIGRATIONS[key] || [], from = Number(schema[key]) || 0;
      if(from >= steps.length) continue;
      let out = v;
      try{ for(let i = from; i < steps.length; i++) out = steps[i](out); }catch{ continue; }   // Schritt scheitert: Daten bleiben, nächstes Laden versucht es wieder
      if(JSON.stringify(out) !== raw){ try{ localStorage.setItem(key, JSON.stringify(out)); }catch{ continue; } }
      schema[key] = steps.length; changed = true;
    }
    if(changed){ try{ localStorage.setItem("kochbuch.schema", JSON.stringify(schema)); }catch{} }
  }
  checkStore();
  window.KOCHBUCH_STORE = { check: checkStore, shapes: STORE_SHAPES, migrations: MIGRATIONS };
  // Stress-Runde (Dez. 2026): Eingabefelder nehmen die Leserichtung aus dem Getippten (Arabisch/Hebräisch rechts, Deutsch links)
  document.addEventListener("focusin", (e)=>{ const t = e.target; if(t && (t.tagName === "TEXTAREA" || (t.tagName === "INPUT" && /^(text|search)$/.test(t.type))) && !t.hasAttribute("dir")) t.setAttribute("dir", "auto"); }, true);

  const UNIT_ALIASES = {
    "gramm":"g","gram":"g","g":"g",
    "kilogramm":"kg","kilogram":"kg","kg":"kg",
    "milliliter":"ml","ml":"ml",
    "liter":"l","l":"l",
    "el":"EL","esslöffel":"EL","essloeffel":"EL","tbsp":"EL",
    "tl":"TL","teelöffel":"TL","teeloeffel":"TL","tsp":"TL",
    "stk":"Stk","stück":"Stk","stueck":"Stk"
  };

  function normUnit(u){
    const s = String(u||"").trim().toLowerCase();
    return UNIT_ALIASES[s] || (u ? String(u).trim() : "");
  }

  function tryNum(x){
    if(typeof x === "number" && isFinite(x)) return x;
    const s = String(x ?? "").trim().replace(",", ".");
    if(s === "") return null;                      // leere Menge („Salz“) ist keine 0
    const fr = { "½": .5, "¼": .25, "¾": .75, "⅓": 1/3, "⅔": 2/3 };
    const m = s.match(/^(\d*)\s*([½¼¾⅓⅔])$/);      // „1½“, „½“
    if(m) return (m[1] ? Number(m[1]) : 0) + fr[m[2]];
    const n = Number(s);
    return (isFinite(n) ? n : null);
  }

  function autoConvert(qty, unit){
    const u = normUnit(unit);
    const q = tryNum(qty);
    if(q === null) return { qty, unit: u };

    if(u === "g" && q >= 1000) return { qty: q/1000, unit: "kg" };
    if(u === "kg" && q > 0 && q < 1) return { qty: q*1000, unit: "g" };

    if(u === "ml" && q >= 1000) return { qty: q/1000, unit: "l" };
    if(u === "l" && q > 0 && q < 1) return { qty: q*1000, unit: "ml" };

    return { qty: q, unit: u };
  }

  // Küchentaugliche Rundung mit deutschem Komma: 533,33 g → 535 g, 1,333 kg → 1,33 kg, 1,33 Stk → 1,5
  const FRACS = [[0, ""], [0.25, "¼"], [1/3, "⅓"], [0.5, "½"], [2/3, "⅔"], [0.75, "¾"], [1, ""]];
  function roundSmart(n, unit){
    if(typeof n !== "number" || !isFinite(n)) return "";
    const u = String(unit || "").toLowerCase();
    let r;
    if(u === "g" || u === "ml"){
      r = n >= 100 ? Math.round(n / 5) * 5 : n >= 10 ? Math.round(n) : Math.round(n * 10) / 10;
    }else if(u === "kg" || u === "l"){
      r = Math.round(n * 100) / 100;
    }else if(n >= 10){
      r = Math.round(n);
    }else{
      // Stück, EL, TL: nächster Bruch aus Vierteln und Dritteln („½ Zwiebel“, „1⅓ TL“) – liest sich beim Kochen schneller als
      // „0,33“. Vorher nur Viertel: aus ⅓ wurde „¼“ (25 % zu wenig, Dez. 2026 mit tools/unit.js gefunden).
      const whole = Math.floor(n), f = n - whole;
      const best = FRACS.reduce((a, c)=> Math.abs(c[0] - f) < Math.abs(a[0] - f) ? c : a);
      if(best[0] === 1) return String(whole + 1);
      if(!best[1]) return String(whole);
      return (whole ? String(whole) : "") + best[1];
    }
    if(Math.abs(r - Math.round(r)) < 1e-9) return String(Math.round(r));
    return String(r).replace(".", ",");
  }


  function renderToggleList(container, items, opts){
    if(!container) return;
    const {
      emptyText = "Keine Einträge.",
      getId = (_item, idx) => String(idx),
      getLabel = (item) => String(item?.label ?? item?.item ?? ""),
      getSub = (_item) => "",
      getRightText = (_item) => "",
      isChecked = (item) => !!item?.checked,
      onToggle = ()=>{},
      // UI options
      showStatus = true
    } = (opts || {});

    container.innerHTML = "";
    if(!items || !items.length){
      const empty = document.createElement("div");
      empty.className = "uEmpty";
      empty.textContent = emptyText;
      container.appendChild(empty);
      return;
    }

    items.forEach((item, idx)=>{
      const row = document.createElement("div");
      row.className = "uRow pressable";
      row.dataset.id = getId(item, idx);

      const checked = isChecked(item);
      if(checked) row.classList.add("checked");

      // Accessibility: behave like checkbox row
      row.setAttribute("role","checkbox");
      row.setAttribute("tabindex","0");
      row.setAttribute("aria-checked", checked ? "true" : "false");

      const left = document.createElement("div");
      left.className = "uLead";

      if(showStatus){
        const dot = document.createElement("span");
        dot.className = "";
        dot.innerHTML = checked ? '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>' : "";
        left.appendChild(dot);
      }

      const mid = document.createElement("div");
      mid.className = "uMid";

      const label = document.createElement("div");
      label.className = "uName";
      label.textContent = getLabel(item) || "";
      mid.appendChild(label);

      const sub = getSub(item);
      if(sub){
        const subEl = document.createElement("div");
        subEl.className = "uSub";
        subEl.textContent = sub;
        mid.appendChild(subEl);
      }

      const right = document.createElement("div");
      right.className = "uRight num";
      right.textContent = getRightText(item) || "";

      row.appendChild(left);
      row.appendChild(mid);
      row.appendChild(right);

      const toggle = ()=>{
        const now = !isChecked(item);
        if(now) try{ window.KOCHBUCH_UI?.haptic?.("light"); }catch{}   // F43: kurzes Antippen spürbar (Android vibriert, iOS tickt)
        onToggle(item, idx, now);
      };

      row.addEventListener("click", toggle);
      row.addEventListener("keydown", (e)=>{
        if(e.key === "Enter" || e.key === " "){
          e.preventDefault();
          toggle();
        }
      });

      container.appendChild(row);
    });
  }

  // Zutaten (bereits auf die Portionen umgerechnet) in die Einkaufsliste übernehmen.
  // Gleiche Zutat + Einheit wird zusammengezählt; „from“ sammelt die Rezeptnamen.
  // Zutaten, die nur einen Verwendungszweck nennen („Mehl für die Arbeitsfläche“, „Öl zum Braten“):
  // Grundzutat ohne den Zusatz, oder "" wenn sie gar nicht auf die Liste gehört (Fett für die Form).
  const USE_RE = /\s*(?:\(|,)?\s*(?:für\s+(?:die\s+|den\s+)?(?:arbeitsfläche|form|hände|backblech|blech)\b[^)]*|zum\s+(?:braten|frittieren|ausbacken|bestäuben|bestreuen|einfetten|ausrollen|anbraten)\b[^)]*)\)?.*$/i;
  function usageBase(item){
    const t = String(item || "").trim();
    if(!USE_RE.test(t)) return null;
    const base = t.replace(USE_RE, "").trim();
    if(!base || /^(fett|butter oder fett)$/i.test(base)) return "";
    return base;
  }
  // Name für die Einkaufsliste: Zubereitung und Hinweise weglassen, damit gleiche Zutaten zusammenkommen
  // („Knoblauch, fein gehackt“ + „Knoblauch, in Scheiben“ → „Knoblauch“; „Fond (ca.)“ → „Fond“).
  // Was beim Einkaufen zählt (gemahlen, getrocknet, frisch, festkochend, Bio …), bleibt stehen.
  const PREP = "(?:sehr |grob |fein |frisch |leicht |kurz |klein |dünn |sehr dünn |in feine |in feinen |und |oder |gut )*(?:gewürfelt|gerieben|gehackt|gestreift|geschnitten|zerkleinert|geschmolzen|geschält|halbiert|geviertelt|geschlagen|blanchiert|zerdrückt|gepresst|zerlassen|weich|kalt|warm|lauwarm|zimmerwarm|in (?:streifen|scheiben|ringen|würfeln|stiften|stücken|röschen|zwei zugaben)|in [a-zäöüß/]+|kleine röschen|für (?:die|den|das) [a-zäöüß-]+|halbe menge|trocken|ca\\.?)";
  const PREP_TAIL = new RegExp(`\\s*,\\s*${PREP}(?:\\s*(?:,|und|oder)\\s*${PREP})*\\s*(\\([^)]*\\))?\\s*$`, "i");
  const PREP_PAREN = new RegExp(`\\s*\\(\\s*${PREP}(?:\\s*[,;]?\\s*(?:${PREP}|je nach form))*\\s*\\)`, "gi");
  function shopName(item){
    let t = String(item || "").trim();
    t = t.replace(/\s*\(\s*alternativ[^)]*\)/gi, "").replace(PREP_PAREN, "").replace(PREP_TAIL, (_, p)=> p ? ` ${p}` : "").replace(/\s{2,}/g, " ").trim();
    return t || String(item || "").trim();
  }
  const mainWord = (s)=> String(s || "").toLowerCase().replace(/\(.*?\)/g, " ").split(/[^a-zäöüß]+/).filter(w=>w.length >= 2).pop() || "";

  // Gewürzschrank (Dez. 2026, /gewuerzschrank/): was immer da ist, kommt nicht auf die Einkaufsliste.
  // Schlüssel vereinheitlicht „Schwarzer Pfeffer, frisch gemahlen“ / „Pfeffer“ / „Feines Salz“ → „pfeffer“ / „salz“;
  // bei Zutaten, die es frisch und gemahlen gibt (Chili, Koriander, Ingwer, Knoblauch), bleibt „gemahlen“/„getrocknet“ erhalten.
  const SPICE_KEY = "kochbuch.spices";
  // Was im Schrank dasselbe ist (Dez. 2026, Besitzer: „Dopplung von Sachen“)
  const SPICE_ALIAS = [
    [/^(kumin|kreuzkümmelpulver)$/, "kreuzkümmel"], [/^muskatnuss$/, "muskat"], [/^sesamsamen$/, "sesam"],
    [/^(korianderpulver|koriander gemahlen)$/, "koriander gemahlen"], [/^(chilipulver|chili gemahlen)$/, "chili gemahlen"],
    [/^paprikapulver( edelsüß| mild| süß)?$/, "paprikapulver edelsüß"], [/^(knoblauchpulver|knoblauchgranulat)$/, "knoblauchpulver"],
    [/^(meersalz|meersalz|speisesalz|salz)$/, "salz"], [/^(pflanzenöl|bratöl|rapsöl|sonnenblumenöl|öl)$/, "öl"],
    [/^(currygewürzmischung|currypulver)$/, "currypulver"], [/^(reisweinessig|weißer reisessig|reisessig)$/, "reisessig"],
    [/^(weizenmehl|mehl|weizenmehl type 405|weizenmehl type 550)$/, "mehl"], [/^(maisstärke|kartoffelstärke|speisestärke|stärke)$/, "speisestärke"],
    [/^(brauner zucker|zucker braun|dunkler brauner zucker)$/, "brauner zucker"], [/^(mayo|mayonnaise)$/, "mayonnaise"],
    [/^sriracha( soße| chilisoße)?$/, "sriracha"], [/^worcester(shire)?sauce$/, "worcestersauce"], [/^(mittelscharfer )?senf$/, "senf"]
  ];
  function spiceKey(name){
    let t = shopName(name).toLowerCase().replace(/\(.*?\)/g, " ");
    const both = /chili|koriander|ingwer|knoblauch|petersilie|basilikum|thymian|rosmarin|dill|minze|salbei/.test(t)
      && !/pulver|granulat|flocken/.test(t);
    t = t.replace(/(\S+)-\s+(?:oder|und)\s+\S*?(brühe|fond|öl|essig|mehl|zucker|soße)\b/, "$1$2");   // „Hühner- oder Rinderfond“ → hühnerfond
    if(/,[^,]*\soder\s/.test(t)) t = t.split(",")[0];          // „Zimt, Kakaopulver oder Kokosraspeln“ → Zimt
    t = t.split(/\s(?:zum|zur|für|oder|und|aus der)\s/)[0].replace(/,?\s*aufgeteilt\b/, "");
    t = t.replace(/^[\d\s,.½¼¾–-]+/, "").replace(/(^|\s)(eine?|prise|etwas|esslöffel|teelöffel|el|tl|frisch(e[rsn]?)?|fein(e[rsn]?)?|grob(e[rsn]?)?|schwarze?[rsn]?|bunte[rsn]?|ganze[rsn]?|hochwertige[rsn]?|neutrale[rsn]?|hoch erhitzbare[rsn]?|native[rsn]?|extra (nativ|vergine)|nach (bedarf|geschmack))(?=\s|,|$)/g, " ");
    t = t.replace(/geräucherte[rsn]? paprikapulver/, "paprikapulver geräuchert").replace(/(^|\s)gerebelt(?=\s|,|$)/, " getrocknet");
    if(!both) t = t.replace(/(^|\s)(gemahlen(e[rsn]?)?|getrocknet(e[rsn]?)?|geröstet(e[rsn]?)?)(?=\s|,|$)/g, " ");
    t = t.replace(/[,;]+/g, " ").replace(/\s+/g, " ").trim();
    t = t.replace(/(\p{L})-(\p{L})/gu, "$1$2").replace(/^gewürzmischung (\S+)$/, "$1gewürzmischung").replace(/(^|\s)extra(?=\s|$)/g, " ").trim();
    for(const [re, to] of SPICE_ALIAS) if(re.test(t)){ t = to; break; }
    return t;
  }
  const spices = {
    key: spiceKey,
    get(){
      let v; try{ v = JSON.parse(localStorage.getItem(SPICE_KEY) || "{}"); }catch{ v = {}; }
      if(!v || typeof v !== "object" || Array.isArray(v)) return {};
      // ältere Schlüssel auf die heutigen Regeln umstellen (z. B. „paprikapulver“ → „paprikapulver edelsüß“)
      let moved = false; const out = {};
      Object.keys(v).forEach((k)=>{ const nk = (v[k] && v[k].n && spiceKey(v[k].n)) || k; if(nk !== k) moved = true; if(!out[nk] || (v[k].t || 0) > (out[nk].t || 0)) out[nk] = v[k]; });
      if(moved){ try{ localStorage.setItem(SPICE_KEY, JSON.stringify(out)); }catch{} }
      return out;
    },
    set(v){ try{ localStorage.setItem(SPICE_KEY, JSON.stringify(v)); }catch{} window.dispatchEvent(new Event("kochbuch:spices")); },
    has(name){ const k = spiceKey(name); return !!(k && spices.get()[k]); },
    // Gehört das in den Schrank? (Gewürze, Öle, Essig, Würzsoßen, Brühe, Backgrundzutaten – nichts Frisches)
    candidate(name){
      const t = shopName(name).toLowerCase();
      if(/frisch|zweig|bund\b|blätter\b|zehe|knolle|schote/.test(t) && !/gemahlen|getrocknet|pulver/.test(t)) return false;
      return /salz|pfeffer|pulver|gewürz|chiliflocken|gemahlen|getrocknet|gerebelt|zimt|muskat|kümmel|kumin|curry|oregano|majoran|lorbeer|nelke|kardamom|sternanis|fenchelsamen|senfsaat|sesam|garam masala|essig|(^|[a-zäöüß])öl$|sojasoße|sojasauce|honig|senf|ketchup|mayo|brühe|fond|zucker|mehl|stärke|backpulver|natron|vanill|hefe|sriracha|worcester|tabasco|sambal|gochujang|hoisin|fischsoße|austernsoße|ketjap|sirup/.test(t);
    },
    toggle(name, on){ const k = spiceKey(name); if(!k) return; const v = spices.get(); if(on) v[k] = { n: shopName(name), t: Date.now() }; else delete v[k]; spices.set(v); }
  };

  // „Knoblauchzehe(n)“ ohne Einheit = Knoblauch in Zehen – sonst stehen „Knoblauchzehe ½“ und „Knoblauch 2 Zehen“ getrennt auf der Liste
  function unitInName(e){
    if(/^(stk\.?|stück|stueck)$/i.test(String(e.unit || "").trim())) e = { ...e, unit: "" };   // „2 Stück Tomate“ = „2 Tomaten“
    if(String(e.unit || "").trim()) return e;
    const t = String(e.item || "").trim();
    if(/^(knoblauchzehen?|zehen? knoblauch)$/i.test(t)) return { ...e, item: "Knoblauch", unit: "Zehe" };
    const st = t.match(/^(.+?)-?stangen?$/i);                       // „Porree-Stangen“ → Porree in Stangen
    if(st && /^(porree|lauch|staudensellerie|sellerie|zimt|zitronengras|vanille)$/i.test(st[1])) return { ...e, item: st[1][0].toUpperCase() + st[1].slice(1), unit: "Stange" };
    return e;
  }
  function mergeIntoShopping(ings, from, opts){
    // „Zusätzlicher Schuss Milch – zum Fertigstellen“: Menge ist nur ein Verwendungszweck → wie „Öl zum Braten“
    ings = (ings || []).filter(i=> !sectionOf(i)).map(i=>{
      const q = String(i.qty ?? "").trim();
      const item = shopName(i.item);
      if(/^(zum|für)\s/i.test(q)) return { ...i, qty:"", usage:true, item: item.replace(/^(?:zusätzliche[rsn]?|etwas|ein|eine|einen|kalte[rsn]?)\s+(?:(?:schuss|prise|spritzer|handvoll)\s+)?/i, "") };
      return unitInName({ ...i, item });
    });
    // Gewürzschrank: was immer da ist, weglassen – außer jemand hat es im Vorratscheck ausdrücklich als „fehlt“ gelassen
    if(!(opts && opts.keepSpices)){ const sp = spices.get(); ings = ings.filter((i)=> !sp[spiceKey(i.item)]); }
    // Vorrat mit Mengen (D36): nur kaufen, was fehlt
    if(!(opts && opts.ignorePantry)) ings = ings.map((i)=>{
      const q = tryNum(i.qty); if(q === null || q <= 0) return i;
      const st = pantry.stockFor(i.item, i.unit); if(st === null) return i;
      const need = baseQty(q, i.unit).q - st;
      if(need <= 0) return null;
      const f = fromBase(need, baseQty(1, i.unit).fam);
      return { ...i, qty: Math.round(f.qty * 100) / 100, unit: f.unit };
    }).filter(Boolean);
    const key = "kochbuch.shopping";
    let list = [];
    try{ list = JSON.parse(localStorage.getItem(key) || "[]"); }catch{}
    const nk = (s)=>String(s||"").trim().toLowerCase();
    // „Mehl für die Arbeitsfläche“ weglassen, wenn schon Mehl gekauft wird (im Rezept oder auf der Liste)
    const others = [...ings.filter(i=> !i.usage && usageBase(i.item) === null).map(i=>i.item), ...list.filter(e=>!e.checked).map(e=>e.item)].map(nk);
    ings = ings.filter(i=>{
      if(i.usage){ const w = mainWord(i.item); return !(w && others.some(o=> o.includes(w))); }
      const base = usageBase(i.item);
      if(base === null) return true;
      if(base === "") return false;
      const w = mainWord(base);
      return !(w && others.some(o=> o.includes(w)));
    });
    const map = new Map();
    for(const e of compactShopping(list)) map.set(shopKey(e.item, e.unit), e);
    for(const i of ings || []){
      const item = String(i.item||"").trim(); if(!item) continue;
      const unit = normUnit(i.unit||"");
      const q0 = shopNum(i.qty);
      const conv = (q0!==null) ? autoConvert(q0, unit) : { qty:null, unit };
      const k = shopKey(item, conv.unit);
      // ohne Menge („n. B.“): zu einem vorhandenen Eintrag derselben Zutat legen, egal welche Einheit
      let ex = map.get(k) || (conv.qty === null && !String(i.qty ?? "").trim().match(/\d/) ? [...map.values()].find(e=> nameKey(e.item) === nameKey(item)) : undefined);
      // umgekehrt: Eintrag ohne Menge und Einheit bekommt jetzt eine Menge
      if(!ex && conv.qty !== null){
        const bare = [...map.entries()].find(([, e])=> nameKey(e.item) === nameKey(item) && e.qty == null && !e.unit);
        if(bare){ map.delete(bare[0]); ex = bare[1]; ex.unit = conv.unit; ex.qtyLabel = ""; map.set(k, ex); }
      }
      if(ex){
        if(map.get(k) === ex && famKey(item, ex.unit) === unitKey(ex.unit)) ex.unit = longerUnit(ex.unit, conv.unit);
        if(map.get(k) === ex) ex.item = longerUnit(ex.item, item);   // „Tomate“ + „Tomaten“ → „Tomaten“
        if(typeof ex.qty==="number" && typeof conv.qty==="number"){
          addQty(ex, conv.qty, conv.unit);
        }else if(ex.qty==null && typeof conv.qty==="number"){
          ex.qty = conv.qty; ex.unit = conv.unit;
        }
        if(from && ex.from && !ex.from.split(", ").includes(from)) ex.from = `${ex.from}, ${from}`;
        else if(from && !ex.from) ex.from = from;
        ex.checked = false;
      }else{
        const label = (q0===null && i.qty!=null && !/^n\.?\s*b\.?$|nach bedarf/i.test(String(i.qty).trim())) ? String(i.qty).trim() : "";
        map.set(k, { item, unit:conv.unit, qty:(typeof conv.qty==="number" ? conv.qty : null), qtyLabel:label, from:from||"", checked:false });
      }
    }
    const out = Array.from(map.values()).sort((a,b)=>String(a.item).localeCompare(String(b.item),"de"));
    try{ localStorage.setItem(key, JSON.stringify(out)); }catch{}
  }

  // Einheit für den Vergleich: Einzahl/Mehrzahl gleich behandeln (Zehe/Zehen, Dose/Dosen, Packung/Packungen)
  const unitKey = (u)=> String(u||"").trim().toLowerCase().replace(/^(.*ung)en$/, "$1").replace(/^(.*e)n$/, "$1");
  // Was sich zusammenzählen lässt (Dez. 2026): EL/TL (1 EL = 3 TL), g/kg, ml/l; bei Flüssigem und Cremigem auch g mit ml (1 g ≈ 1 ml)
  const LIQUID = /milch|sahne|buttermilch|joghurt|schmand|crème|creme|quark|senf|honig|sirup|essig|saft|soße|sauce|öl\b|öl$|wasser|wein|brühe|fond|ketchup|mayo|passata|passierte|kokosmilch|pesto|tahin|gochujang|paste/i;
  function famKey(item, unit){
    const u = normUnit(unit), lu = u.toLowerCase();
    if(lu === "el" || lu === "tl") return "löffel";
    if(lu === "stk" || lu === "stück") return "";
    if(/^(g|kg|ml|l)$/.test(lu)) return LIQUID.test(String(item || "")) ? "menge" : (lu === "g" || lu === "kg" ? "g" : "ml");
    return unitKey(u);
  }
  // Name für den Vergleich: letztes Wort in der Einzahl („Tomaten“ = „Tomate“, „Zwiebeln“ = „Zwiebel“, „Eier“ = „Ei“)
  function nameKey(item){
    const t = String(item || "").trim().toLowerCase().replace(/\s+/g, " ");
    return t.replace(/([a-zäöüß]+)$/, (w)=> w === "eier" ? "ei" : w.length > 4 && /eln$|ern$/.test(w) ? w.slice(0, -1) : w.length > 4 && /en$/.test(w) ? w.slice(0, -1) : w);
  }
  const shopKey = (item, unit)=> `${nameKey(item)}|${famKey(item, unit)}`;
  // Frisches bald verbrauchen (Dez. 2026, 100er-Liste D37): beim Abhaken (gekauft) auf der Einkaufsliste merkt sich das Gerät frische Zutaten
  // mit Datum (`kochbuch.ui.fresh`, nur dieses Gerät). Startseite zeigt sie ab ein paar Tagen („Bald verbrauchen“), „Woche füllen“ bevorzugt
  // Rezepte damit, „Gekocht“ mit der Zutat nimmt sie heraus. Nach 10 Tagen fallen sie weg.
  const FRESH_KEY = "kochbuch.ui.fresh";
  const FRESH_DAYS = [[/koriander|petersilie|basilikum|dill|schnittlauch|minze|rucola|salat|spinat|kresse|sprossen|pak choi|frühlingszwiebel|lauchzwiebel/, 3],
    [/sahne|crème fraîche|creme fraiche|schmand|joghurt|buttermilch|mascarpone|ricotta|mozzarella|burrata|hackfleisch|hack\b|hähnchen|fisch|lachs|garnele/, 4],
    [/champignon|pilz|zucchini|brokkoli|aubergine|paprika|tomate|porree|lauch\b|staudensellerie|ingwer|zitronengras|feta|halloumi|avocado|beeren/, 6]];
  const freshDays = (item)=>{ const t = String(item || "").toLowerCase(); const h = FRESH_DAYS.find(([re])=> re.test(t)); return h ? h[1] : 0; };
  const fresh = {
    days: freshDays,
    get(){ try{ const v = JSON.parse(localStorage.getItem(FRESH_KEY) || "{}"); return v && typeof v === "object" ? v : {}; }catch{ return {}; } },
    set(v){ try{ localStorage.setItem(FRESH_KEY, JSON.stringify(v)); }catch{} window.dispatchEvent(new Event("kochbuch:fresh")); },
    bought(item){ const d = freshDays(item); if(!d) return; const f = fresh.get(); f[nameKey(shopName(item))] = { item: shopName(item), t: Date.now(), d }; fresh.set(f); },
    remove(k){ const f = fresh.get(); delete f[k]; fresh.set(f); },
    // Einträge, die bald weg müssen: Alter ≥ Haltbarkeit − 1 Tag, höchstens 10 Tage alt
    soon(){ const f = fresh.get(), now = Date.now(); return Object.entries(f).map(([k, e])=> ({ k, ...e, age: Math.floor((now - e.t) / 864e5) })).filter((e)=> e.age <= 10 && e.age >= Math.max(1, (e.d || 3) - 1)).sort((a, b)=> (a.d - a.age) - (b.d - b.age)); },
    // alle gekauften (für „Woche füllen“)
    all(){ const f = fresh.get(), now = Date.now(); return Object.entries(f).filter(([, e])=> now - e.t < 10 * 864e5).map(([k, e])=> ({ k, ...e })); },
    used(ings){ const f = fresh.get(); let ch = false; (ings || []).forEach((i)=>{ const k = nameKey(shopName(i && i.item || "")); if(f[k]){ delete f[k]; ch = true; } }); if(ch) fresh.set(f); }
  };
  // Vorrat mit Mengen (Dez. 2026, 100er-Liste D36): `kochbuch.pantry` = { <nameKey>: { item, qty, unit, u } } (synchronisiert, Datensicherung).
  // „Zur Liste“ kauft nur, was über den Vorrat hinausgeht; „Gekocht“ zieht die verbrauchten Mengen ab. Nur gleiche Einheiten-Familie
  // (g/kg, ml/l, EL/TL, Stück, Dose …) wird verrechnet – sonst bleibt alles wie bisher.
  const PANTRY_KEY = "kochbuch.pantry";
  const BASEU = { g: ["g", 1], kg: ["g", 1000], ml: ["ml", 1], l: ["ml", 1000], el: ["tl", 3], tl: ["tl", 1] };
  function baseQty(q, unit){
    const u = normUnit(unit), lu = u.toLowerCase(), b = BASEU[lu];
    if(b) return { q: q * b[1], fam: b[0] };
    return { q, fam: lu === "stk" || lu === "stück" ? "" : unitKey(u) };
  }
  function fromBase(q, fam){
    if(fam === "g" || fam === "ml"){ const c = autoConvert(q, fam); return { qty: c.qty, unit: c.unit }; }
    if(fam === "tl") return Math.abs(q / 3 - Math.round(q / 3)) < 1e-9 ? { qty: q / 3, unit: "EL" } : { qty: q, unit: "TL" };
    return { qty: q, unit: fam ? fam[0].toUpperCase() + fam.slice(1) : "" };
  }
  const pantry = {
    key: PANTRY_KEY,
    get(){ try{ const v = JSON.parse(localStorage.getItem(PANTRY_KEY) || "{}"); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; }catch{ return {}; } },
    set(v){ try{ localStorage.setItem(PANTRY_KEY, JSON.stringify(v)); }catch{} window.dispatchEvent(new Event("kochbuch:pantry")); },
    // „Reis 2 kg“, „2 kg Reis“, „3 Dosen Tomaten“ → { item, qty, unit }
    parse(text){
      const t = String(text || "").trim().replace(/\s+/g, " ");
      let m = t.match(/^(\d+(?:[.,]\d+)?)\s*([a-zA-ZäöüÄÖÜ]+\.?)?\s+(.+)$/);
      if(m){ const u = normUnit(m[2] || ""); const known = !m[2] || BASEU[u.toLowerCase()] || /^(dose|dosen|packung|packungen|glas|gläser|bund|becher|flasche|flaschen|stück|stk|beutel|tüte|tüten)$/i.test(m[2]);
        if(known) return { item: m[3].trim(), qty: tryNum(m[1]), unit: u };
        return { item: `${m[2]} ${m[3]}`.trim(), qty: tryNum(m[1]), unit: "" }; }
      m = t.match(/^(.+?)\s+(\d+(?:[.,]\d+)?)\s*([a-zA-ZäöüÄÖÜ]+\.?)?$/);
      if(m) return { item: m[1].trim(), qty: tryNum(m[2]), unit: normUnit(m[3] || "") };
      return t ? { item: t, qty: null, unit: "" } : null;
    },
    add(item, qty, unit){
      const p = pantry.get(), k = nameKey(shopName(item));
      const e = p[k];
      if(e && qty != null && e.qty != null && baseQty(1, e.unit).fam === baseQty(1, unit).fam){
        const sum = baseQty(e.qty, e.unit).q + baseQty(qty, unit).q, f = fromBase(sum, baseQty(1, unit).fam);
        p[k] = { ...e, qty: f.qty, unit: f.unit, u: Date.now() };
      }else p[k] = { item: shopName(item), qty: qty == null ? null : Number(qty), unit: normUnit(unit || ""), u: Date.now() };
      pantry.set(p); return k;
    },
    remove(k){ const p = pantry.get(); delete p[k]; pantry.set(p); },
    // Vorrat für eine Zutat in derselben Einheit (Basis), sonst null
    stockFor(item, unit){
      const e = pantry.get()[nameKey(shopName(item))]; if(!e || e.qty == null) return null;
      const a = baseQty(Number(e.qty) || 0, e.unit), b = baseQty(1, unit);
      return a.fam === b.fam ? a.q : null;
    },
    // nach dem Kochen: verbrauchte Mengen abziehen → Liste der Änderungen [{ item, before, after }]
    take(ings){
      const p = pantry.get(), out = [];
      for(const i of ings || []){
        if(!i || sectionOf(i)) continue;
        const q = tryNum(i.qty); if(q === null || q <= 0) continue;
        const k = nameKey(shopName(i.item)), e = p[k]; if(!e || e.qty == null) continue;
        const a = baseQty(Number(e.qty) || 0, e.unit), b = baseQty(q, i.unit);
        if(a.fam !== b.fam) continue;
        const left = Math.max(0, a.q - b.q), f = fromBase(left, a.fam);
        out.push({ item: e.item, before: { qty: e.qty, unit: e.unit }, after: f });
        p[k] = { ...e, qty: Math.round(f.qty * 100) / 100, unit: f.unit, u: Date.now() };
      }
      if(out.length) pantry.set(p);
      return out;
    }
  };

  // b (Menge + Einheit) zu Eintrag ex addieren, in einer gemeinsamen Einheit
  function addQty(ex, q, unit){
    const a = normUnit(ex.unit), b = normUnit(unit), la = a.toLowerCase(), lb = b.toLowerCase();
    const spoon = { el: 3, tl: 1 }, base = { g: 1, kg: 1000, ml: 1, l: 1000 };
    if(spoon[la] && spoon[lb] && la !== lb){
      const tl = ex.qty * spoon[la] + q * spoon[lb];
      if(Math.abs(tl / 3 - Math.round(tl / 3)) < 1e-9){ ex.qty = tl / 3; ex.unit = "EL"; } else { ex.qty = tl; ex.unit = "TL"; }
      return;
    }
    if(base[la] && base[lb]){
      const fam = la === "kg" ? "g" : la === "l" ? "ml" : la;
      const c = autoConvert(ex.qty * base[la] + q * base[lb], fam);
      ex.qty = c.qty; ex.unit = c.unit; return;
    }
    const c = autoConvert(ex.qty + q, longerUnit(ex.unit, unit));
    ex.qty = c.qty; ex.unit = c.unit;
  }
  const longerUnit = (a, b)=> String(b||"").length > String(a||"").length ? b : a;
  // „1–2“ zählt beim Einkaufen als 2
  const shopNum = (q)=>{ if(q == null || String(q).trim() === "") return null; const n = tryNum(q); if(n !== null) return n; const m = String(q ?? "").trim().match(/^\d+(?:[.,]\d+)?\s*[–-]\s*(\d+(?:[.,]\d+)?)$/); return m ? tryNum(m[1]) : null; };

  // Vorhandene Liste aufräumen: Namen kürzen und gleiche Zutat + Einheit zusammenzählen.
  function compactShopping(list){
    const nk = (s)=>String(s||"").trim().toLowerCase();
    const map = new Map();
    for(const e0 of (list || [])){
      if(!e0 || !e0.item) continue;
      const e = unitInName({ ...e0, item: shopName(e0.item) });
      if(typeof e.qty !== "number" && shopNum(e.qtyLabel) !== null){ e.qty = shopNum(e.qtyLabel); e.qtyLabel = ""; }
      const k = shopKey(e.item, e.unit);
      const ex = map.get(k);
      if(!ex){ map.set(k, e); continue; }
      if(famKey(e.item, ex.unit) === unitKey(ex.unit)) ex.unit = longerUnit(ex.unit, e.unit);
      ex.item = longerUnit(ex.item, e.item);
      ex.checked = !!(ex.checked && e.checked);   // noch etwas offen → Eintrag bleibt offen
      if(typeof ex.qty === "number" && typeof e.qty === "number") addQty(ex, e.qty, e.unit);
      else if(ex.qty == null && typeof e.qty === "number"){ ex.qty = e.qty; ex.qtyLabel = ""; }
      if(e.qtyLabel && ex.qtyLabel && ex.qtyLabel !== e.qtyLabel && !ex.qtyLabel.includes(e.qtyLabel)) ex.qtyLabel = `${ex.qtyLabel} + ${e.qtyLabel}`;
      for(const f of String(e.from || "").split(", ").filter(Boolean)) if(!String(ex.from || "").split(", ").includes(f)) ex.from = ex.from ? `${ex.from}, ${f}` : f;
    }
    // Einträge ohne Menge („Muskatnuss +“) zu derselben Zutat mit Menge legen
    const all = Array.from(map.values());
    const out = all.filter(e=>{
      if(e.qty != null || e.unit || e.qtyLabel) return true;
      const host = all.find(o=> o !== e && nameKey(o.item) === nameKey(e.item) && (o.qty != null || o.qtyLabel));
      if(!host) return true;
      for(const f of String(e.from || "").split(", ").filter(Boolean)) if(!String(host.from || "").split(", ").includes(f)) host.from = host.from ? `${host.from}, ${f}` : f;
      host.checked = !!(host.checked && e.checked);
      return false;
    });
    // „Kalte Butter – zum Fertigstellen“: weg, wenn die Zutat ohnehin auf der Liste steht, sonst ohne den Zusatz
    return out.filter(e=>{
      if(!/^(zum|für)\s/i.test(String(e.qtyLabel || "").trim())) return true;
      const name = e.item.replace(/^(?:zusätzliche[rsn]?|etwas|ein|eine|einen|kalte[rsn]?)\s+(?:(?:schuss|prise|spritzer|handvoll)\s+)?/i, "");
      const w = mainWord(name);
      if(w && out.some(o=> o !== e && !/^(zum|für)\s/i.test(String(o.qtyLabel || "")) && nk(o.item).includes(w))) return false;
      e.item = name; e.qtyLabel = "";
      return true;
    });
  }

  // Wochenplan: { "YYYY-MM-DD": [{ id, servings }] }
  const PLAN_KEY = "kochbuch.plan";
  function dateKey(d){
    const x = d instanceof Date ? d : new Date(d);
    return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,"0")}-${String(x.getDate()).padStart(2,"0")}`;
  }
  const plan = {
    key: dateKey,
    get(){ try{ const v = JSON.parse(localStorage.getItem(PLAN_KEY) || "{}"); return (v && typeof v === "object") ? v : {}; }catch{ return {}; } },
    set(v){
      // Tage, die länger als 4 Wochen vorbei sind, aufräumen
      const cutoff = dateKey(new Date(Date.now() - 28*86400000));
      Object.keys(v).forEach(k=>{ if(k < cutoff || !Array.isArray(v[k]) || !v[k].length) delete v[k]; });
      try{ localStorage.setItem(PLAN_KEY, JSON.stringify(v)); }catch{}
      window.dispatchEvent(new Event("kochbuch:plan"));
    },
    add(day, id, servings){
      const v = plan.get();
      const k = dateKey(day);
      v[k] = Array.isArray(v[k]) ? v[k] : [];
      if(!v[k].some(e=>e.id === id)) v[k].push({ id, servings: Number(servings) || null });
      plan.set(v);
    },
    remove(dayKey, id){
      const v = plan.get();
      v[dayKey] = (v[dayKey] || []).filter(e=>e.id !== id);
      plan.set(v);
    }
  };

  // Zeitangabe eines Rezepts zerlegen: „25–35 Min“, „ca. 1 Std 30 Min“, „ca. 45 Min + über Nacht marinieren“,
  // „24 Std Teigreife + ca. 30 Min“, „ca. 20 Min aktiv + 1–2 Tage Vorlauf“ → { active, wait, waitLabel } in Minuten
  // (bei Spannen zählt der obere Wert – lieber zu früh anfangen)
  function timeParts(str){
    const out = { active: 0, wait: 0, waitLabel: "" };
    String(str || "").split("+").forEach((part)=>{
      const t = part.toLowerCase().replace(/\s+/g, " ").trim();
      if(!t) return;
      const up = (re)=>{ const m = t.match(re); if(!m) return 0; return Number(String(m[2] || m[1]).replace(",", ".")); };
      let min = 0;
      min += up(/(\d+(?:[.,]\d+)?)(?:\s*[–-]\s*(\d+(?:[.,]\d+)?))?\s*tag/) * 1440;
      min += up(/(\d+(?:[.,]\d+)?)(?:\s*[–-]\s*(\d+(?:[.,]\d+)?))?\s*std/) * 60;
      min += up(/(\d+)(?:\s*[–-]\s*(\d+))?\s*min/);
      if(/über nacht/.test(t)) min = Math.max(min, 20 * 60);   // über Nacht = am Vorabend anfangen
      const w = t.match(/marinieren|kühlen|ruhen|vorlauf|teigreife|gehen lassen|über nacht/);
      if(w){ out.wait += min; out.waitLabel = out.waitLabel || (w[0] === "über nacht" ? "marinieren" : w[0]); }
      else out.active += min;
    });
    return out;
  }

  // Zwischenüberschrift in der Zutatenliste: { section: "Knusperpanade" }
  // (ältere Einträge „*Knusperpanade*“ ohne Menge werden ebenfalls erkannt)
  function sectionOf(i){
    if(!i) return "";
    if(i.section) return String(i.section).trim();
    const t = String(i.item || "").trim();
    if(!String(i.qty ?? "").trim() && !String(i.unit || "").trim() && /^\*+[^*].*\*+$/.test(t)) return t.replace(/^\*+|\*+$/g, "").trim();
    return "";
  }
  // Minuten, die ein Schritt laut Text dauert („ca. 2 Std 30 Min schmoren“, „4½ Stunden“, „3–4 Minuten“ → obere Grenze); 0 = keine Angabe.
  // Für „Backofen an“ (start-plan.js) und die Restzeit im Kochmodus (recipe.js).
  function stepMinutes(text){
    let m = 0;
    const num = (x)=> Number(String(x).replace(",", ".").replace(/(\d)?([½¼¾])/, (_, d, f)=> (d || "0") + ({ "½": ".5", "¼": ".25", "¾": ".75" })[f]));
    String(text || "").toLowerCase().replace(/(\d*[½¼¾]|\d+(?:,\d+)?)(?:\s*(?:[–-]|bis)\s*(\d*[½¼¾]|\d+(?:,\d+)?))?\s*(std|stunden?|min)/g, (_, a, b, u)=>{ const v = num(b || a); m += /^s/.test(u) ? v * 60 : v; return _; });
    return m;
  }
  // Arbeitszeit (Dez. 2026, 100er-Liste C23): Gesamtzeit minus Schritte, in denen es von allein gart (schmoren, backen, köcheln …, je ≥ 10 Min).
  // Wartezeiten, die schon hinter „+“ in der Zeitangabe stehen, zählen nicht doppelt. Nur wenn sicher genug (≥ 45 Min von allein) → Minuten, sonst 0.
  // Front Matter `active: "ca. 40 Min"` geht vor.
  const SELF = /(schmor|im (?:vorgeheizten |heißen )?(?:back)?ofen|backen|köcheln|simmern|ziehen lassen|garen lassen|ruhen|marinier|kühl|kalt stellen|gehen lassen|einweichen|abkühlen|quellen)/i;
  const WAITW = /(ruhen|marinier|kühl|kalt stellen|gehen lassen|einweichen|quellen|trocknen|über nacht)/i;
  function activeMin(steps, time, fixed){
    if(fixed) return timeParts(fixed).active;
    // kurze Rezepte nicht: parallel laufende Garzeiten (Reis köchelt, während das Hähnchen im Ofen ist) würden doppelt abgezogen
    const tp = timeParts(time); if(tp.active < 75 || /aktiv/i.test(time || "")) return 0;
    let self = 0;
    (steps || []).forEach((t)=>{
      if(!SELF.test(t) || (tp.wait && WAITW.test(t))) return;
      const m = stepMinutes(t); if(m >= 10) self += m;
    });
    if(self < 45) return 0;
    const act = Math.max(10, Math.round((tp.active - self) / 5) * 5, Math.round(tp.active * 0.25 / 5) * 5);
    return act <= tp.active * 0.7 ? act : 0;
  }
  // Wartezeit in einem Schritt (ruhen, marinieren, ziehen, kühlen, gehen lassen) mit mindestens 15 Min → { min, what } oder null
  function stepWait(text){
    const t = String(text || "").toLowerCase();
    const w = t.match(/(ruhen|marinieren|ziehen|abkühlen|kühlen|kalt stellen|gehen|quellen|einweichen|trocknen)/);
    if(!w) return null;
    const m = stepMinutes(t), night = /über nacht/.test(t) && m < 15;   // „mind. 1 Std, besser über Nacht“ → 1 Std
    if(!night && m < 15) return null;
    return { min: night ? 8 * 60 : m, what: night ? `über Nacht ${w[1]}` : w[1] };
  }

  // Kühltruhe mit Datum je Portion (Dez. 2026): Eintrag { portions, added (älteste), batches: [{ n, added }] }. „+1“ legt eine Portion
  // mit heutigem Datum dazu, „−1“/Essen nimmt die älteste. Ältere Einträge ohne `batches` gelten als eine Gruppe mit `added`.
  const FREEZER_KEY = "kochbuch.freezer";
  // Ersatz für Zutaten: Tabelle und Suche liegen seit Dez. 2026 in assets/subs.js (nur auf der Rezeptseite geladen, ~19 KB)
  function subFor(item){ return window.KOCHBUCH_SUBS ? window.KOCHBUCH_SUBS(item) : ""; }
  // Kühlschrank-Reste (Dez. 2026): { <rezept-id>: { title, portions, added } } – halten FRIDGE_DAYS Tage; Startseite „Heute noch essen“
  const FRIDGE_KEY = "kochbuch.fridge", FRIDGE_DAYS = 3;
  const fridge = {
    get(){ try{ const v = JSON.parse(localStorage.getItem(FRIDGE_KEY) || "{}"); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; }catch{ return {}; } },
    set(v){ try{ localStorage.setItem(FRIDGE_KEY, JSON.stringify(v)); }catch{} window.dispatchEvent(new Event("kochbuch:fridge")); },
    add(id, title, n){ const f = fridge.get(); const e = f[id]; f[id] = { title: title || e?.title || "", portions: (Number(e?.portions) || 0) + n, added: new Date().toISOString() }; fridge.set(f); },
    remove(id){ const f = fridge.get(); delete f[id]; fridge.set(f); },
    // Tage, die es noch hält (0 = heute essen, < 0 = drüber)
    left(e){ const t = Date.parse(e?.added || ""); if(!t) return FRIDGE_DAYS; const d0 = new Date(t); d0.setHours(0, 0, 0, 0); const today = new Date(); today.setHours(0, 0, 0, 0); return FRIDGE_DAYS - Math.round((today - d0) / 864e5); },
    label(e){ const l = fridge.left(e); return l < 0 ? "lieber nicht mehr essen" : l === 0 ? "heute noch essen" : l === 1 ? "bis morgen essen" : `noch ${l} Tage gut`; }
  };
  // Haltbarkeit in der Kühltruhe (Dez. 2026), grob nach Art des Gerichts (Tage): Fisch kürzer, Suppen/Schmorgerichte/Soßen länger.
  // „bald essen“ ab drei Wochen vor dem Ende (`freezer.soon()`).
  const KEEP = [[/fisch/i, 60], [/suppen|eintöpfe|schmor|curry|saucen|basics|rind|schwein|ente/i, 120], [/pizza|brot|süßes|backen|knusprig|frittiert|burger|sandwich/i, 60]];
  function keepDays(r){ const cats = r ? [r.category, ...(r.categories || [])].filter(Boolean).join(" ") : ""; const hit = KEEP.find(([re])=> re.test(cats)); return hit ? hit[1] : 90; }
  // Aufbewahren (Dez. 2026, 100er-Liste C27/C28): Kühlschrank-Tage und Aufwärmen je Gerichtsart. Front Matter `fridge: 2` / `reheat: "…"` gehen vor.
  const REHEAT = [
    [/knusprig|frittiert/i, "Im Ofen oder in der Heißluftfritteuse bei 180 °C ca. 8 Min – in der Mikrowelle wird es weich."],
    [/pizza|brot/i, "Im Ofen bei 200 °C ca. 5 Min oder in der Pfanne ohne Fett mit Deckel."],
    [/burger|sandwich/i, "Fleisch und Brot getrennt: Fleisch kurz in der Pfanne, Brot toasten."],
    [/fisch/i, "Vorsichtig bei 150 °C im Ofen (ca. 10 Min) oder kalt – sonst wird er trocken."],
    [/pasta/i, "In der Pfanne mit einem Schluck Wasser bei mittlerer Hitze, bis die Soße wieder cremig ist."],
    [/suppen|eintöpfe|schmor|curry/i, "Im Topf bei mittlerer Hitze mit einem Schluck Wasser oder Brühe, bis es durch und durch heiß ist."],
    [/bowls|salate/i, "Salat kalt essen, warme Teile einzeln in der Pfanne oder Mikrowelle erwärmen."],
    [/süßes|backen|saucen|basics/i, ""]
  ];
  function storeInfo(r){
    const cats = r ? [r.category, ...(r.categories || [])].filter(Boolean).join(" ") : "";
    const ings = (r && r.ingredients || []).map((i)=> String(i && i.item || "")).join(" ").toLowerCase();
    if(/süßes|backen/i.test(cats) && !(r && (r.fridge || r.reheat))) return null;   // Kuchen, Kekse, Tiramisu: zu verschieden
    const fish = /fisch/i.test(cats) || /fisch|kabeljau|lachs|garnele|dorsch|seelachs/.test(ings), rice = /\breis\b|basmati|jasmin/.test(ings) || (r && (r.sides || []).some((x)=> /reis/.test(x.key || x)));
    // Brot gehört nicht in den Kühlschrank (wird altbacken) → Zeile fehlt, Kühltruhe/Aufbacken bleiben
    let days = Number(r && r.fridge) || (fish ? 2 : /pizza|brot/i.test(cats) ? 0 : /saucen|basics/i.test(cats) ? 5 : 3);
    const hit = REHEAT.find(([re])=> re.test(cats));
    const reheat = r && r.reheat != null ? String(r.reheat) : hit ? hit[1] : "In der Pfanne oder Mikrowelle mit einem Schluck Wasser, bis es überall heiß ist.";
    return { days, rice: !!rice, reheat, freezer: /süßes|backen|bowls|salate/i.test(cats) && !/brot/i.test(cats) ? "" : freezer.keepText(r) };
  }
  const freezer = {
    keep: keepDays,
    keepText(r){ const d = keepDays(r); return d % 30 === 0 ? `hält ca. ${d / 30} Monate` : `hält ca. ${Math.round(d / 7)} Wochen`; },
    soon(r, added){ return freezer.days(added) >= keepDays(r) - 21; },
    get(){ try{ const v = JSON.parse(localStorage.getItem(FREEZER_KEY) || "{}"); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; }catch{ return {}; } },
    set(v){ try{ localStorage.setItem(FREEZER_KEY, JSON.stringify(v)); }catch{} },
    batches(e){
      if(!e) return [];
      if(Array.isArray(e.batches) && e.batches.some((b)=> b && b.n > 0)) return e.batches.filter((b)=> b && b.n > 0).map((b)=> ({ n: Number(b.n), added: b.added || e.added || new Date().toISOString() }));
      const n = Number(e.portions) || 0;
      return n ? [{ n, added: e.added || new Date().toISOString() }] : [];
    },
    days(iso){ const t = Date.parse(iso || ""); return t ? Math.floor((Date.now() - t) / 86400000) : 0; },
    setCount(id, n, all){
      const f = all || freezer.get();
      n = Math.max(0, Math.min(999, Math.round(Number(n) || 0)));
      if(!n){ delete f[id]; if(!all) freezer.set(f); return f; }
      let bs = freezer.batches(f[id]).sort((a, b)=> String(a.added).localeCompare(String(b.added)));
      const cur = bs.reduce((s, b)=> s + b.n, 0);
      if(n > cur){
        const today = new Date().toISOString(), last = bs[bs.length - 1];
        if(last && String(last.added).slice(0, 10) === today.slice(0, 10)) last.n += n - cur; else bs.push({ n: n - cur, added: today });
      }else{
        let take = cur - n;
        while(take > 0 && bs.length){ const d = Math.min(bs[0].n, take); bs[0].n -= d; take -= d; if(!bs[0].n) bs.shift(); }
      }
      f[id] = { portions: n, added: bs[0].added, batches: bs };
      if(!all) freezer.set(f);
      return f;
    }
  };

  // Saison (Dez. 2026): nur Gemüse/Obst mit deutlicher Saison (Zwiebeln, Dosentomaten usw. gibt es immer). Monate 1–12.
  const SEASON = [
    ["Bärlauch", /bärlauch/, [3, 4]], ["Spargel", /spargel/, [4, 5, 6]], ["Rhabarber", /rhabarber/, [4, 5, 6]],
    ["Erdbeeren", /erdbeer/, [5, 6, 7]], ["Kirschen", /kirschen(?!tomate)|sauerkirsch/, [6, 7]], ["Spinat", /spinat/, [4, 5, 9, 10]],
    ["Zucchini", /zucchini/, [6, 7, 8, 9]], ["Fenchel", /fenchel(?!samen|saat)/, [6, 7, 8, 9, 10]], ["Blumenkohl", /blumenkohl/, [6, 7, 8, 9, 10]],
    ["Brokkoli", /brokkoli/, [6, 7, 8, 9, 10]], ["Romanesco", /romanesco/, [8, 9, 10]], ["Aubergine", /aubergin/, [7, 8, 9]],
    ["Paprika", /paprika(schoten?)?(?![a-zäöüß-])/, [7, 8, 9]], ["Grüne Bohnen", /grüne bohnen|buschbohnen|prinzessbohnen/, [7, 8, 9]],
    ["Pfifferlinge", /pfifferling/, [7, 8, 9]], ["Pilze", /champignon|steinpilz|kräuterseitling|waldpilz/, [9, 10, 11]],
    ["Zwetschgen", /zwetschg|pflaume/, [8, 9]], ["Kürbis", /kürbis(?!kern)/, [9, 10, 11, 12]], ["Äpfel", /äpfel|(^|[^a-zäöü])apfel(?!essig|saft|mus|schorle)/, [9, 10, 11, 12, 1]],
    ["Rote Bete", /rote bete/, [9, 10, 11, 12, 1, 2]], ["Rosenkohl", /rosenkohl/, [10, 11, 12, 1, 2]], ["Wirsing", /wirsing/, [10, 11, 12, 1, 2]],
    ["Rotkohl", /rotkohl/, [10, 11, 12, 1, 2]], ["Grünkohl", /grünkohl/, [11, 12, 1, 2]], ["Feldsalat", /feldsalat/, [10, 11, 12, 1, 2, 3]],
    ["Pastinaken", /pastinak/, [10, 11, 12, 1, 2, 3]], ["Maronen", /maronen|esskastanie/, [10, 11, 12]], ["Lauch", /(^|[^a-zäöüß])lauch(?!zwiebel)|porree/, [10, 11, 12, 1, 2, 3]], ["Schwarzwurzeln", /schwarzwurzel/, [11, 12, 1, 2]]
  ];
  // Ungefährer Preis (Dez. 2026, Einkaufsliste „ca. 34 €“, Rezeptseite „≈ 3,20 € pro Portion“, Sortierung „Günstig“): Supermarkt-Durchschnitt, € je kg/l (kg) und je Stück/Dose/Packung (st); nur grob, darum „ca.“
  // Salz, Pfeffer, Gewürze, Öl, Essig zählen nicht (Vorrat). Erst die ersten Treffer zählen – Speziellere stehen oben.
  const PRICES = [
    [/^(zimt|kreuzkümmel|koriander, gemahlen|kurkuma|oregano|muskat|lorbeer|chiliflocken|garam masala|paprika edelsüß)|salz\b|pfeffer\b|zucker\b|wasser\b|hefe\b|raucharoma|liquid smoke|würzmix|würzkraft|pulver|gewürz|essig|(^|[a-zäöü\s])öl(\s|,|$)/, 0, 0],
    [/tofu/, 9, 0], [/veganes hack|sojahack/, 12, 0],
    [/hähnchen(brust|filet)/, 13, 0], [/hähnchen(keule|schenkel)|hähnchenflügel|chicken wings/, 7, 0], [/hähnchen|huhn/, 10, 0],
    [/rinderhack|hackfleisch|hack/, 10, 0], [/short rib|rinderbrust|schmorfleisch|rindergulasch|gulasch/, 18, 0], [/steak|hüftsteak|entrecote|rumpsteak|filet/, 35, 0], [/rind/, 20, 0],
    [/kalbsschnitzel/, 35, 5.6], [/entenbrust|ente/, 22, 0], [/spareribs/, 9, 0], [/schwein|kotelett|bauch/, 10, 0], [/speck|bacon|pancetta|guanciale/, 18, 0], [/schinken|prosciutto|salami|chorizo/, 22, 0],
    [/lachs/, 28, 0], [/garnele|shrimp|scampi/, 25, 0], [/fisch|kabeljau|dorsch|thunfisch/, 20, 1.8],
    [/parmesan|pecorino|grana/, 25, 0], [/mozzarella|burrata/, 10, 1], [/feta|halloumi/, 12, 0], [/käse|cheddar|gouda|emmentaler/, 12, 0],
    [/sahne|schlagsahne|crème|creme fraiche|schmand|saure sahne/, 4.5, 0], [/mascarpone|frischkäse|ricotta/, 7, 0], [/joghurt|quark/, 3, 0],
    [/kokosmilch/, 4, 1.5], [/milch/, 1.2, 0], [/erdnussbutter/, 8, 0], [/butter/, 9, 0], [/\bei(er)?\b|^eier?$|eigelb|eiweiß/, 0, 0.3], [/cola|eistee/, 1.2, 0],
    [/tomaten.*(dose|gehackt|geschält|passiert)|passata|stückige tomaten/, 2.5, 1], [/tomatenmark/, 6, 0],
    [/brühe|fond|bouillon/, 2, 0.5], [/sojasoße|fischsoße|austernsoße|worcester|teriyaki|hoisin|sriracha|gochujang|sambal|scharfe soße/, 8, 0], [/konfitüre|marmelade/, 6, 0], [/honig|ahornsirup/, 12, 0], [/senf|ketchup|mayo|bbq/, 5, 0],
    [/nudel|pasta|spaghetti|penne|rigatoni|paccheri|tagliatelle|linguine|lasagne|gnocchi|fusilli|orzo/, 2.5, 0], [/reis|basmati|jasmin/, 3, 0], [/linsen|kichererbsen|bohnen/, 3.5, 1],
    [/mehl|grieß|stärke|paniermehl|semmelbrösel|panko/, 1.5, 0], [/brot|baguette|ciabatta|toast|bun|brötchen|tortilla|wrap|naan|bao/, 5, 0.6],
    [/löffelbiskuit|biskuit|keks/, 8, 0], [/schokolade|kakao/, 12, 0], [/espresso|kaffee/, 15, 0], [/nüsse|mandel|cashew|erdnuss|pinienkern|walnuss|sesam/, 18, 0], [/wein|marsala|amaretto|likör|rum|cognac|bourbon|whisk/, 8, 0],
    [/süßkartoffel/, 3, 0.8], [/pommes/, 3, 0], [/kartoffel|drilling/, 1.5, 0.15], [/lauchzwiebel|frühlingszwiebel/, 3, 0.8], [/zwiebel|schalotte/, 1.5, 0.15], [/knoblauch/, 8, 0.1], [/ingwer/, 6, 0.5],
    [/tomate|cherrytomate|kirschtomate/, 4, 0.4], [/paprika|spitzpaprika/, 5, 0.8], [/zucchini|aubergine/, 3, 0.8], [/karotte|möhre/, 1.5, 0.15], [/brokkoli|blumenkohl|romanesco/, 3.5, 1.8],
    [/spinat|rucola|salat|pak choi|mangold/, 10, 1.5], [/champignon|pilz/, 7, 0], [/porree|lauch/, 3, 0.8], [/sellerie|fenchel/, 3, 1],
    [/kürbis/, 2.5, 2.5], [/gurke/, 2, 0.7], [/avocado/, 6, 1.2], [/mais|erbsen/, 3, 1], [/chili|jalape|peperoni/, 15, 0.3],
    [/zitrone|limette|orange/, 3, 0.5], [/apfel|birne|banane|mango|ananas|beeren|aprikose/, 3, 0.6],
    [/petersilie|koriander|basilikum|schnittlauch|dill|minze|thymian|rosmarin|salbei|kräuter/, 60, 1.3]
  ];
  function priceOf(it, roundUp){
    const name = String(it.item || "").toLowerCase();
    const hit = PRICES.find(([re])=> re.test(name));
    if(!hit) return null;
    const [, kg, st] = hit;
    if(!kg && !st) return 0;
    const q = typeof it.qty === "number" && isFinite(it.qty) ? it.qty : null;
    const u = normUnit(it.unit || "").toLowerCase();
    if(q === null) return st || (kg ? kg * 0.2 : null);
    if(u === "g") return kg ? kg * q / 1000 : null;
    if(u === "kg") return kg ? kg * q : null;
    if(u === "ml") return kg ? kg * q / 1000 : null;
    if(u === "l") return kg ? kg * q : null;
    if(u === "el") return kg ? kg * q * 0.015 : null;
    if(u === "tl") return kg ? kg * q * 0.005 : null;
    if(/^zehen?$/.test(u)) return 0.1 * q;
    if(/^leitern?$/.test(u)) return kg ? kg * q : null;   // Spareribs: eine Leiter ≈ 1 kg
    if(u === "handvoll") return kg ? kg * 0.03 * q : null;
    const n = (roundUp && roundUp(it)) ?? q;
    if(!u || /^(stück|stk\.?|dosen?|bund|knollen?|köpfe|kopf|stangen?|scheiben?)$/.test(u)) return st ? st * (roundUp ? Math.ceil(n - 1e-9) : n) : (kg ? kg * 0.15 * n : null);
    if(/^(packung(en)?|pck\.?|becher|gläser|glas|beutel|flaschen?)$/.test(u)) return (st || kg * 0.25) * (roundUp ? Math.ceil(n - 1e-9) : n);
    return null;
  }
  function priceTotal(items, roundUp){
    let sum = 0, known = 0, counted = 0;
    for(const it of items || []){
      const p = priceOf(it, roundUp);
      if(p === 0) continue;
      counted++;
      if(p !== null){ sum += p; known++; }
    }
    if(!counted || known / counted < 0.6 || sum < 0.5) return 0;
    return sum;
  }

  const price = { of: priceOf, total: priceTotal };

  // Ausschließen (Dez. 2026): „Ohne: Pilze, Koriander“ – Liste in `kochbuch.avoid` (pro Profil synchronisiert). Rezeptliste blendet Rezepte aus,
  // deren Zutaten/Titel ein Wort enthalten; „Woche füllen“ nimmt sie nicht. Sammelbegriffe stehen für mehrere Zutaten (AVOID_ALIAS).
  const AVOID_KEY = "kochbuch.avoid";
  const AVOID_ALIAS = {
    pilz: "pilz|champignon|pfifferling|shiitake|kräuterseitling|morchel", nuss: "nuss|nüsse|mandel|cashew|erdnuss|walnuss|haselnuss|pinienkern|pistazie|pekan",
    meeresfrücht: "garnele|shrimp|scampi|muschel|tintenfisch|calamari|krabbe|hummer", fisch: "fisch|lachs|thunfisch|kabeljau|dorsch|sardelle|forelle",
    scharf: "chili|jalape|sambal|sriracha|gochujang|cayenne|habanero|piri", schwein: "schwein|speck|bacon|pancetta|guanciale|schinken|chorizo|salami|spareribs",
    milch: "milch|sahne|butter|käse|joghurt|quark|crème|creme|schmand|mascarpone|ricotta|mozzarella|parmesan|feta", alkohol: "wein|rum|likör|amaretto|marsala|cognac|bier|whisk",
    gluten: "mehl|nudel|pasta|spaghetti|brot|panko|paniermehl|bulgur|couscous|weizen|grieß|bun|tortilla|lasagne|biskuit"
  };
  // Ei: nur ganze Wörter (sonst träfe „ei“ auch Reis/Schwein), dazu Eigelb, Mayo, Eiernudeln
  const AVOID_EGG = "(^|[^a-zäöüß])eier?([^a-zäöüß]|$)|eigelb|eiweiß|eiklar|hühnerei|rührei|spiegelei|mayo|eiernudel";
  // Allergen-Gruppen (Dez. 2026, C30) – gleiche Wörter wie _plugins/recipe_facts.rb; die Rezeptliste nutzt dort die genauen data-allergens
  Object.assign(AVOID_ALIAS, { krebstier: "garnele|shrimp|scampi|krabbe|hummer|krebs|languste", erdnu: "erdnuss", soja: "soja|tofu|edamame|miso|tempeh|hoisin|teriyaki",
    schalenfrücht: "mandel|cashew|walnuss|haselnuss|pistazie|pekan|macadamia|paranuss", sellerie: "sellerie", senf: "senf|dijon", sesam: "sesam|tahin",
    sulfit: "wein|balsamico|rosine|trockenfrücht", lupin: "lupine", weichtier: "muschel|tintenfisch|calamari|oktopus|auster" });
  AVOID_ALIAS["nüss"] = AVOID_ALIAS.nuss; AVOID_ALIAS.laktos = AVOID_ALIAS.milch; AVOID_ALIAS.meeresfruecht = AVOID_ALIAS["meeresfrücht"];
  const avoidStem = (w)=> String(w || "").toLowerCase().trim().replace(/(e|en|n|s)$/, "") || String(w || "").toLowerCase().trim();
  const avoid = {
    key: AVOID_KEY,
    get(){ try{ const v = JSON.parse(localStorage.getItem(AVOID_KEY) || "[]"); return Array.isArray(v) ? v.filter((x)=> typeof x === "string" && x.trim()) : []; }catch{ return []; } },
    set(list){ try{ localStorage.setItem(AVOID_KEY, JSON.stringify([...new Set(list.map((x)=> String(x).trim()).filter(Boolean))])); }catch{} window.dispatchEvent(new CustomEvent("kochbuch:avoid")); },
    pattern(w){ const st = avoidStem(w); if(st === "ei" || st === "eier") return AVOID_EGG; const key = Object.keys(AVOID_ALIAS).find((k)=> st.startsWith(k) || k.startsWith(st) && st.length >= 4); return key ? AVOID_ALIAS[key] : st.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); },
    // Welche der gemiedenen Wörter kommen im Text vor?
    hits(text, list){ const t = String(text || "").toLowerCase(); return (list || avoid.get()).filter((w)=> new RegExp(avoid.pattern(w)).test(t)); }
  };
  const seasonList = (month)=> SEASON.filter(([, , ms])=> ms.includes(month || (new Date().getMonth() + 1))).map(([n])=> n);
  function seasonOf(text, month){
    const m = month || (new Date().getMonth() + 1), t = String(text || "").toLowerCase();
    return SEASON.filter(([, re, ms])=> ms.includes(m) && re.test(t)).map(([n])=> n);
  }

  // Eigene Sammlungen (Dez. 2026, 100er-Liste E51): `kochbuch.collections` = { <id>: { name, items: [rezept-id], u } } (synchronisiert,
  // Datensicherung). Rezept → Mehr → „In eine Sammlung“; Rezeptliste zeigt je Sammlung eine Filter-Kapsel.
  const COL_KEY = "kochbuch.collections";
  const collections = {
    key: COL_KEY,
    get(){ try{ const v = JSON.parse(localStorage.getItem(COL_KEY) || "{}"); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; }catch{ return {}; } },
    set(v){ try{ localStorage.setItem(COL_KEY, JSON.stringify(v)); }catch{} window.dispatchEvent(new Event("kochbuch:collections")); },
    list(){ const c = collections.get(); return Object.keys(c).filter((k)=> c[k] && c[k].name).map((k)=> ({ id: k, ...c[k], items: Array.isArray(c[k].items) ? c[k].items : [] })).sort((a, b)=> String(a.name).localeCompare(String(b.name), "de")); },
    create(name){ const c = collections.get(), id = "c" + Date.now().toString(36); c[id] = { name: String(name).trim().slice(0, 40), items: [], u: Date.now() }; collections.set(c); return id; },
    toggle(cid, rid, on){ const c = collections.get(), e = c[cid]; if(!e) return; const it = new Set(Array.isArray(e.items) ? e.items : []); (on ?? !it.has(rid)) ? it.add(rid) : it.delete(rid); c[cid] = { ...e, items: [...it], u: Date.now() }; collections.set(c); },
    remove(cid){ const c = collections.get(); delete c[cid]; collections.set(c); }
  };

  // Tippfehler-tolerante Suche (Dez. 2026, 100er-Liste E49): Umlaute/Akzente gefaltet („hahnchen“, „haehnchen“ = „Hähnchen“),
  // ab 4 Buchstaben 1 Fehler, ab 7 Buchstaben 2 Fehler (Vertauschen zählt als einer) gegen den Anfang jedes Worts.
  function fold(t){ return String(t || "").toLowerCase().replace(/ae/g, "a").replace(/oe/g, "o").replace(/ue/g, "u").replace(/ß/g, "ss").normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  function editDist(a, b, max){
    if(Math.abs(a.length - b.length) > max) return max + 1;
    let prev2 = null, prev = Array.from({ length: b.length + 1 }, (_, j)=> j);
    for(let i = 1; i <= a.length; i++){
      const cur = [i]; let best = i;
      for(let j = 1; j <= b.length; j++){
        let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if(prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
        cur[j] = v; if(v < best) best = v;
      }
      if(best > max) return max + 1;
      prev2 = prev; prev = cur;
    }
    return prev[b.length];
  }
  const fuzzy = {
    fold,
    // hay: bereits gefalteter Text; words: Wörter daraus (einmal berechnen und merken)
    words(hayFold){ return [...new Set(hayFold.split(/[^a-z0-9]+/).filter((w)=> w.length >= 3))]; },
    match(term, hayFold, words){
      const t = fold(term); if(!t) return true;
      if(hayFold.includes(t)) return true;
      if(t.length < 4) return false;
      const max = t.length >= 7 ? 2 : 1;
      return (words || fuzzy.words(hayFold)).some((w)=> editDist(t, w.slice(0, t.length + max), max) <= max || (w.length >= 4 && w.length < t.length && editDist(t, w, max) <= max));
    }
  };

  // Globale Suche (E53) – Skript lädt erst beim Öffnen. Auslöser: „/“ oder Strg/⌘+K (nicht in Eingabefeldern), „Mehr“ → Suchen,
  // langer Druck auf den Tab „Rezepte“ (H79, 500 ms; danach öffnet der Tab nicht zusätzlich die Liste).
  window.KOCHBUCH_GSEARCH = function(){
    if(window.KOCHBUCH_GSEARCH_OPEN) return window.KOCHBUCH_GSEARCH_OPEN();
    const sc = document.createElement("script"); sc.src = `/assets/gsearch.js?v=${window.KOCHBUCH_VER || ""}`;
    sc.onload = ()=> window.KOCHBUCH_GSEARCH_OPEN && window.KOCHBUCH_GSEARCH_OPEN();
    document.head.appendChild(sc);
  };
  document.addEventListener("keydown", (e)=>{
    const t = e.target, typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    if(((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey && !e.altKey)){
      if(document.querySelector(".cookOverlay.open")) return;
      e.preventDefault(); window.KOCHBUCH_GSEARCH();
    }
  });
  // Tastenkürzel am Mac/iPad (H82): R Rezepte · P Plan · L Liste · K Kochen (auf der Rezeptseite) · ? Übersicht.
  // Nicht beim Tippen, nicht mit Sondertasten, nicht bei offenem Blatt oder Kochmodus.
  document.addEventListener("keydown", (e)=>{
    const t = e.target, typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    if(typing || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    if(document.querySelector(".cookOverlay.open, .sheet.open, [role=dialog].open, .gsWrap:not([hidden])")) return;
    const go = { r: "/rezeptindex/", p: "/wochenplan/", l: "/shopping/" }[e.key.toLowerCase()];
    if(go){ if(location.pathname !== go){ e.preventDefault(); location.href = go; } return; }
    if((e.key === "k" || e.key === "K") && document.getElementById("cookingModeQuick")){ e.preventDefault(); document.getElementById("cookingModeQuick").click(); return; }
    if(e.key === "?"){ e.preventDefault(); window.KOCHBUCH_UI?.toast?.("Tasten: / Suchen · R Rezepte · P Plan · L Liste · K Kochen · im Kochmodus ← → und T für den Timer"); }
  });
  document.addEventListener("click", (e)=>{
    if(!e.target.closest("#moreSearch")) return;
    document.getElementById("sheetClose")?.click();
    setTimeout(()=> window.KOCHBUCH_GSEARCH(), 120);
  });
  // Langer Druck auf Tabs (H79): Rezepte = Suche, Liste = gleich etwas eintippen (?neu=1), Plan = heute ein Gericht wählen (?heute=1)
  (function(){
    let timer = null, fired = false;
    const TABS = ".tabItemBrand,#shopTab,.tabItem[href='/wochenplan/']";
    const act = (tab)=>{
      if(tab.classList.contains("tabItemBrand")) return window.KOCHBUCH_GSEARCH();
      const plan = tab.getAttribute("href") === "/wochenplan/";
      const here = location.pathname === (plan ? "/wochenplan/" : "/shopping/");
      if(here) return window.dispatchEvent(new CustomEvent(plan ? "kochbuch:planToday" : "kochbuch:shopNew"));
      location.href = plan ? "/wochenplan/?heute=1" : "/shopping/?neu=1";
    };
    document.addEventListener("pointerdown", (e)=>{
      const tab = e.target.closest(TABS); if(!tab || e.button > 0) return;
      fired = false; clearTimeout(timer);
      timer = setTimeout(()=>{ fired = true; try{ navigator.vibrate?.(10); }catch{} act(tab); }, 500);
    });
    ["pointerup", "pointercancel", "pointerleave"].forEach((ev)=> document.addEventListener(ev, ()=> clearTimeout(timer), true));
    document.addEventListener("click", (e)=>{ if(fired && e.target.closest(TABS)){ e.preventDefault(); e.stopPropagation(); fired = false; } }, true);
    document.addEventListener("contextmenu", (e)=>{ if(e.target.closest(TABS)) e.preventDefault(); });
  })();

  // Offene Einkaufsartikel (Dez. 2026, D40 + H78): Zahl am Tab „Liste“ und – in der Homescreen-App mit Mitteilungs-Erlaubnis – am App-Symbol
  // (Badging API). Jede Änderung an `kochbuch.shopping` (egal von welchem Skript) aktualisiert sie über einen Haken an setItem.
  let badgeT = 0;
  function paintBadge(){
    badgeT = 0;
    let n = 0; try{ const l = JSON.parse(localStorage.getItem("kochbuch.shopping") || "[]"); n = Array.isArray(l) ? l.filter((e)=> e && !e.checked).length : 0; }catch{}
    const b = document.getElementById("shopBadge"), tab = document.getElementById("shopTab");
    if(b){ b.hidden = !n; b.textContent = n > 99 ? "99+" : String(n); }
    if(tab) tab.setAttribute("aria-label", n ? `Liste, ${n} offen` : "Liste");
    try{ if(navigator.setAppBadge){ n ? navigator.setAppBadge(n).catch(()=>{}) : navigator.clearAppBadge?.().catch(()=>{}); } }catch{}
  }
  const queueBadge = ()=>{ if(!badgeT) badgeT = setTimeout(paintBadge, 60); };
  try{
    const prevSet = Storage.prototype.setItem, prevRemove = Storage.prototype.removeItem;
    Storage.prototype.setItem = function(k, v){ prevSet.call(this, k, v); if(k === "kochbuch.shopping" && this === window.localStorage) queueBadge(); };
    Storage.prototype.removeItem = function(k){ prevRemove.call(this, k); if(k === "kochbuch.shopping" && this === window.localStorage) queueBadge(); };
  }catch{}
  window.addEventListener("storage", (e)=>{ if(e.key === "kochbuch.shopping") queueBadge(); });
  window.addEventListener("kochbuch:synced", queueBadge);
  document.addEventListener("visibilitychange", ()=>{ if(!document.hidden) queueBadge(); });
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", paintBadge, { once: true }); else paintBadge();

  // D24 (Dez. 2026): Essenszeit je Tag – Sa/So mit eigener Zeit (`kochbuch.ui.eatTimeWe`, leer = wie unter der Woche)
  const EAT = "kochbuch.ui.eatTime", EAT_WE = "kochbuch.ui.eatTimeWe";
  const isWe = (d)=>{ const w = (d instanceof Date ? d : new Date(d || Date.now())).getDay(); return w === 0 || w === 6; };
  const readT = (k)=>{ try{ const v = JSON.parse(localStorage.getItem(k) || "null"); return /^\d{2}:\d{2}$/.test(v) ? v : ""; }catch{ return ""; } };
  const eatTime = (d)=> (isWe(d) && readT(EAT_WE)) || readT(EAT) || "19:00";
  eatTime.weekend = ()=> readT(EAT_WE);
  eatTime.set = (v, d)=>{ try{ localStorage.setItem(d && isWe(d) ? EAT_WE : EAT, JSON.stringify(v)); }catch{} };
  eatTime.setWeekend = (v)=>{ try{ v ? localStorage.setItem(EAT_WE, JSON.stringify(v)) : localStorage.removeItem(EAT_WE); }catch{} };
  eatTime.isWeekend = isWe;

  // Satzsuche der Rezeptliste (E33, seit der 50er-Liste 3 Nr. 47 hier): „schnell vegetarisch ohne pilze unter 30 min“ → Filter + Resttext
  const pqNorm = (x)=> String(x || "").toLowerCase().trim();
  const PQ = [[/\s(schnelle?s?|fix)(?=\s)/, 'schnell', 'Schnell'], [/\s(vegetarisch(e|es)?|veggie|fleischlos)(?=\s)/, 'veg', 'Vegetarisch'], [/\svegan(e|es)?(?=\s)/, 'vegan', 'Vegan'],
    [/\s(mild(e|es)?|nicht scharf)(?=\s)/, 'mild', 'Mild'], [/\s(viel eiwei(ß|ss)|proteinreich|high protein)(?=\s)/, 'protein', 'Viel Eiweiß'], [/\s(nie gekocht|noch nie)(?=\s)/, 'never', 'Nie gekocht'],
    [/\s(neue?s?)(?=\s)/, 'new', 'Neu'], [/\s(favoriten|lieblings\S*)(?=\s)/, 'fav', 'Favoriten']];
  function parseQuery(raw){
    let t = ' ' + pqNorm(raw) + ' ';
    const out = { quick: [], maxMin: 0, without: [], parts: [] };
    if(t.trim().split(/\s+/).length < 2) return { text: pqNorm(raw), ...out };   // ein Wort: normale Suche
    t = t.replace(/\s(unter|bis|max\.?|maximal|höchstens|in)\s+(\d+)\s*(min\.?|minuten|std\.?|stunden?|h)(?=\s)/, (m, a, n, u)=>{ out.maxMin = Number(n) * (/^(std|stunde|h)/.test(u) ? 60 : 1); out.parts.push({ label: `bis ${out.maxMin >= 60 && out.maxMin % 60 === 0 ? out.maxMin / 60 + ' Std' : out.maxMin + ' Min'}`, src: m.trim(), kind: 'max' }); return ' '; });
    t = t.replace(/\sohne\s+([a-zäöüß-]{3,})(?=\s)/g, (m, w)=>{ out.without.push(w); out.parts.push({ label: `ohne ${w}`, src: m.trim(), kind: 'without', w }); return ' '; });
    PQ.forEach(([re, k, label])=>{ const m = t.match(re); if(m){ out.quick.push(k); out.parts.push({ label, src: m[0].trim(), kind: 'quick', k }); t = t.replace(re, ' '); } });
    t = t.replace(/\s(rezepte?|gerichte?|etwas|was|mit|und|für|heute|ein|eine|einen|ich|will|möchte|gerne?)(?=\s)/g, ' ').replace(/\s(rezepte?|gerichte?|etwas|was|mit|und|für|heute|ein|eine|einen|ich|will|möchte|gerne?)(?=\s)/g, ' ');
    return { text: t.replace(/\s+/g, ' ').trim(), ...out };
  }
  window.KOCHBUCH_UTILS = { parseQuery, eatTime, normUnit, autoConvert, roundSmart, tryNum, renderToggleList, mergeIntoShopping, compactShopping, shopName, nameKey, plan, sectionOf, timeParts, activeMin, storeInfo, pantry, fresh, fuzzy, collections, spices, stepMinutes, stepWait, freezer, fridge, seasonOf, seasonList, subFor, avoid, price };
})();

// Favorite badge indicator on list cards (uses kochbuch.stats)
(function(){
  const statsKey = "kochbuch.stats";

  function getStats(){
    try { return JSON.parse(localStorage.getItem(statsKey) || "{}"); }
    catch { return {}; }
  }

  window.updateFavBadges = function updateFavBadges(){
    const stats = getStats();

    // Support multiple shapes that may exist across project versions:
    // A) stats[recipeId] = { favorite: true }
    // B) stats.favorites[recipeId] = true
    // Also tolerate baseurl changes by attempting a loose path match.
    function isFavById(id){
      if(!id) return false;

      // Normalize to path-only, tolerant to:
      // - trailing slash differences
      // - baseurl depth differences (GitHub Pages)
      // - accidentally stored absolute URLs
      function normPath(x){
        try{
          x = String(x || "");
          x = x.replace(/^https?:\/\/[^/]+/i, "");
          x = x.split('#')[0].split('?')[0];
          if(x && x[0] !== '/') x = '/' + x;
          x = x.replace(/\/+/g, '/');
          return x;
        }catch{ return String(x || ""); }
      }

      const raw = normPath(id);
      const withSlash = raw.endsWith('/') ? raw : raw + '/';
      const noSlash = raw.replace(/\/$/, '');

      const favMap = stats && stats.favorites;

      // Direct A/B checks (as-is)
      const a0 = stats && stats[id];
      if(a0 && typeof a0 === 'object' && 'favorite' in a0) return !!a0.favorite;
      if(favMap && typeof favMap === 'object' && id in favMap) return !!favMap[id];

      // Candidate list (raw + slash variants + progressively stripped baseurl segments)
      const candidates = [];
      const seen = new Set();
      function push(v){
        v = normPath(v);
        if(!v) return;
        const vs = v.endsWith('/') ? v : v + '/';
        const vn = v.replace(/\/$/, '');
        for(const t of [v, vs, vn]){
          if(!seen.has(t)){
            seen.add(t);
            candidates.push(t);
          }
        }
      }
      push(raw);
      push(withSlash);
      push(noSlash);

      try{
        let cur = withSlash;
        // strip '/a/b/c/' -> try '/b/c/', '/c/' etc.
        while(cur.split('/').filter(Boolean).length > 1){
          cur = '/' + cur.split('/').filter(Boolean).slice(1).join('/') + '/';
          push(cur);
        }
      }catch{}

      // Fast candidate checks
      for(const cid of candidates){
        const a = stats && stats[cid];
        if(a && typeof a === 'object' && 'favorite' in a) return !!a.favorite;
        if(favMap && typeof favMap === 'object' && cid in favMap) return !!favMap[cid];
      }

      // Loose match: compare normalized endings
      try{
        const keys = Object.keys(stats || {});
        for(const k of keys){
          if(k === 'favorites') continue;
          const nk = normPath(k);
          for(const cid of candidates){
            const nc = normPath(cid);
            if(nk && nc && (nk.endsWith(nc) || nc.endsWith(nk))){
              const e = stats[k];
              if(e && typeof e === 'object' && 'favorite' in e) return !!e.favorite;
            }
          }
        }
      }catch{}

      return false;
    }

    document.querySelectorAll('[data-fav-badge][data-recipe-id]').forEach(el=>{
      const id = el.getAttribute('data-recipe-id');
      el.classList.toggle('isFav', isFavById(id));
    });

    // Kühltruhe: Markierung auf Karten/Rezeptseite zeigen, sobald Portionen eingefroren sind
    let freezer = {};
    try { freezer = JSON.parse(localStorage.getItem("kochbuch.freezer") || "{}") || {}; } catch {}
    const trimPath = (x)=> String(x || "").replace(/^https?:\/\/[^/]+/i, "").replace(/^\/Kochen(?=\/)/i, "").replace(/\/+$/, "");
    const portionsById = {};
    Object.keys(freezer).forEach(k=>{
      const n = Number(freezer[k] && freezer[k].portions || 0);
      if(n > 0) portionsById[trimPath(k)] = (portionsById[trimPath(k)] || 0) + n;
    });
    document.querySelectorAll('[data-freezer-badge][data-recipe-id]').forEach(el=>{
      const n = portionsById[trimPath(el.getAttribute('data-recipe-id'))] || 0;
      el.hidden = !(n > 0);
      const c = el.querySelector('[data-count]');
      if(c) c.textContent = el.getAttribute('data-freezer-format') === 'long'
        ? `${n} ${n === 1 ? 'Portion' : 'Portionen'} eingefroren`
        : String(n);
    });

    // Eigene Bewertung (★ n) aus den Notizen
    let notes = {};
    try{ notes = JSON.parse(localStorage.getItem("kochbuch.notes") || "{}") || {}; }catch{}
    const ratingById = {};
    Object.keys(notes).forEach(k=>{ const r = Number(notes[k] && notes[k].rating || 0); if(r > 0) ratingById[trimPath(k)] = r; });
    // Im Haushalt (G67): bewerten mindestens zwei, steht der Durchschnitt auf der Karte („Ø 4,5“)
    const hhAvg = {};
    try{
      const prof = JSON.parse(localStorage.getItem("kochbuch.profile") || "null");
      if(prof && prof.household && (prof.household.members || []).length > 1){
        const hh = JSON.parse(localStorage.getItem("kochbuch.hhnotes") || "{}") || {};
        Object.keys(hh).forEach(k=>{
          const rs = Object.values(hh[k] || {}).map(v=> Number(v && v.r) || 0).filter(r=> r > 0);
          if(rs.length >= 2) hhAvg[trimPath(k)] = { avg: rs.reduce((a, b)=> a + b, 0) / rs.length, n: rs.length };
        });
      }
    }catch{}
    document.querySelectorAll('[data-rating-badge][data-recipe-id]').forEach(el=>{
      const key = trimPath(el.getAttribute('data-recipe-id')), r = ratingById[key] || 0, h = hhAvg[key];
      // Alle eigenen Bewertungen zeigen (1–5), damit „nicht bewertet“ und „schlecht bewertet“ unterscheidbar sind
      const shown = h ? `Ø ${(Math.round(h.avg * 10) / 10).toLocaleString("de-DE")}` : r ? String(r) : "";
      el.hidden = !shown;
      el.innerHTML = shown ? `<svg class="ico rateStar" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" fill="currentColor"/></svg><span>${shown}</span>` : "";
      el.setAttribute('aria-label', h ? `Im Haushalt im Schnitt ${shown.slice(2)} von 5 aus ${h.n} Bewertungen` : r ? `Deine Bewertung: ${r} von 5` : '');
    });
  };

  // initial
  if(document.readyState === "loading"){
    document.addEventListener("DOMContentLoaded", ()=> window.updateFavBadges());
  } else {
    window.updateFavBadges();
  }

  // update when navigating back/forward (bfcache on iOS Safari)
  window.addEventListener("pageshow", ()=> window.updateFavBadges());

  // update when another tab changes localStorage
  window.addEventListener("storage", (e)=>{
    if(!e.key || e.key === statsKey || e.key === "kochbuch.freezer") window.updateFavBadges();
  });
})();


(function(){
  // Android: navigator.vibrate. iPhone (Safari ab iOS 18) kennt kein vibrate, gibt aber beim Umlegen eines
  // <input type="checkbox" switch> ein spürbares Tippen ab – ein unsichtbarer Schalter wird dafür angeklickt.
  let hapLabel = null;
  function iosTick(){
    if(!hapLabel){
      hapLabel = document.createElement("label");
      hapLabel.setAttribute("aria-hidden", "true");
      hapLabel.style.cssText = "position:fixed;left:-200px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none";
      const i = document.createElement("input");
      i.type = "checkbox"; i.setAttribute("switch", ""); i.tabIndex = -1;
      hapLabel.appendChild(i); document.body.appendChild(hapLabel);
    }
    const prev = document.activeElement;
    hapLabel.click();
    if(prev && prev !== document.activeElement) try{ prev.focus({ preventScroll:true }); }catch{}
  }
  const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  function haptic(kind){
    try{
      if(navigator.vibrate){
        const map = { light:[8], medium:[14], success:[10,22,10], warning:[18,24,18] };
        navigator.vibrate(map[kind] || map.light);
        return;
      }
      if(!isIOS) return;
      iosTick();
      if(kind === "success" || kind === "warning") setTimeout(iosTick, 110);
    }catch{}
  }

  function replayClass(el, cls){
    if(!el || !cls) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    const clear = ()=> el.classList.remove(cls);
    el.addEventListener('animationend', clear, { once:true });
  }

  // Druck-Effekt wie bei nativen Apps: erst nach kurzer Verzögerung (bei Touch), damit beim Scrollen
  // nichts zuckt; bewegt sich der Finger, wird abgebrochen. Kurzes Antippen zeigt den Effekt kurz nach.
  function bindPressables(root){
    const scope = root || document;
    const sel = '.pressable, .btn, .sheetRow, .tabItem, .recipePortionStep, .stepBtn, .counterBtn, .favBadge, .cookTab, .cookNavBtn, .uRow, .linkCard, .prepRow';
    let active = null, timer = null, x0 = 0, y0 = 0, shown = false;

    function clear(){
      clearTimeout(timer); timer = null;
      if(active) active.classList.remove('isPressed');
      active = null; shown = false;
    }
    function show(){ if(active){ active.classList.add('isPressed'); shown = true; } }

    scope.addEventListener('pointerdown', (e)=>{
      clear();
      const el = e.target.closest(sel);
      if(!el || el.disabled) return;
      active = el; x0 = e.clientX; y0 = e.clientY;
      if(e.pointerType === 'mouse') show(); else timer = setTimeout(show, 70);
    }, true);
    scope.addEventListener('pointermove', (e)=>{
      if(active && (Math.abs(e.clientX - x0) > 8 || Math.abs(e.clientY - y0) > 8)) clear();
    }, true);
    scope.addEventListener('pointerup', ()=>{
      if(!active) return;
      if(!shown){               // schnelles Antippen: Effekt kurz zeigen
        clearTimeout(timer); timer = null;
        const el = active; active = null;
        el.classList.add('isPressed');
        setTimeout(()=> el.classList.remove('isPressed'), 110);
        return;
      }
      clear();
    }, true);
    ['pointercancel','dragstart','scroll'].forEach(name=> scope.addEventListener(name, clear, true));
  }

  // Ansage fürs Vorlesen (I85): unsichtbare Live-Regionen, „assertive“ für Timer-Ende. Gleicher Text zweimal wird trotzdem angesagt.
  function say(text, assertive){
    try{
      const id = assertive ? "a11yAlert" : "a11yStatus";
      let el = document.getElementById(id);
      if(!el){
        el = document.createElement("div"); el.id = id; el.className = "srOnly";
        el.setAttribute("aria-live", assertive ? "assertive" : "polite"); el.setAttribute("aria-atomic", "true");
        document.body.appendChild(el);
      }
      el.textContent = "";
      setTimeout(()=>{ el.textContent = String(text || ""); }, 60);
    }catch{}
  }

  // Symbolwechsel mit kurzer Unschärfe (Reel-Detail 6, Dez. 2026): das alte Symbol verschwimmt und schrumpft, das neue schärft sich auf
  // (140 + 220 ms) – das Auge liest es als Verwandlung, nicht als Sprung. ms > 0: danach wieder zurück. Ohne Bewegung/in Skins: sofort.
  // Der kleine Weichzeichner gilt nur fürs Symbol (≤ 24 px) und nur kurz – sonst bleibt es bei transform/opacity.
  const CHECK_SVG = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';
  function swapIcon(btn, html, ms){
    const old = btn && btn.querySelector(":scope > svg"); if(!old || btn.dataset.swapping) return;
    const tmp = document.createElement("div"); tmp.innerHTML = String(html || CHECK_SVG).trim();
    const neu = tmp.firstElementChild; if(!neu) return;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || document.documentElement.matches(".skin, .retro") || !old.animate;
    const OUT = [{ opacity: 1, filter: "blur(0px)", transform: "scale(1)" }, { opacity: 0, filter: "blur(4px)", transform: "scale(.6)" }];
    const put = (from, to, done)=>{
      if(still){ from.replaceWith(to); done && done(); return; }
      from.animate(OUT, { duration: 140, easing: "cubic-bezier(.4,0,1,1)" }).onfinish = ()=>{
        from.replaceWith(to);
        to.animate(OUT.slice().reverse(), { duration: 220, easing: "cubic-bezier(.23,1,.32,1)" }).onfinish = ()=> done && done();
      };
    };
    btn.dataset.swapping = "1";
    put(old, neu, ()=>{ if(!ms) delete btn.dataset.swapping; });
    if(ms) setTimeout(()=> put(neu, old, ()=>{ delete btn.dataset.swapping; }), ms);
  }

  // Kurze Meldung unten am Bildschirm
  let toastTimer = null;
  // action (optional): { label, run } → Knopf in der Meldung, z. B. „Rückgängig“
  function toast(text, action){
    let el = document.getElementById('uiToast');
    if(!el){
      el = document.createElement('div');
      el.id = 'uiToast'; el.className = 'uiToast'; el.setAttribute('role','status');
      document.body.appendChild(el);
    }
    el.textContent = text;
    // action: { label, run } oder (Dez. 2026) eine Liste davon, z. B. „Liste öffnen“ + „Rückgängig“
    const acts = Array.isArray(action) ? action.filter(Boolean) : (action ? [action] : []);
    action = acts.length ? acts : null;
    el.classList.toggle('hasAction', !!action);
    acts.forEach((a)=>{
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'uiToastBtn'; b.textContent = a.label;
      b.addEventListener('click', ()=>{ el.classList.remove('show'); try{ a.run(); }catch{} });
      el.appendChild(b);
    });
    // Ablauf-Linie (Abschnitt 61): zeigt, wie lange „Rückgängig“ noch geht
    if(action){ const t = document.createElement('span'); t.className = 'uiToastTime'; t.setAttribute('aria-hidden','true'); el.appendChild(t); }
    el.classList.add('show');
    clearTimeout(toastTimer);
    // Eine Dauer für alle (H84): mit Knopf 5 s, sonst 2,4 s – lange Texte (Fehlermeldungen) bleiben länger lesbar, höchstens 6 s
    toastTimer = setTimeout(()=> el.classList.remove('show'), action ? 5000 : Math.min(6000, Math.max(2400, String(text).length * 55)));
  }

  // Datei speichern: iPhone → Teilen-Menü („In Dateien sichern“), sonst normaler Download
  async function saveFile(name, content, type){
    const file = new File([content], name, { type: type || "application/json" });
    if(navigator.canShare && navigator.canShare({ files: [file] })){
      try{ await navigator.share({ files: [file], title: name }); return; }
      catch(e){ if(e && e.name === "AbortError") return; }
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url), 60000);
  }

  // Etwas fliegt zum Tab (Dez. 2026, Abschnitt 60): kleines Rezeptfoto im Bogen vom Knopf zu „Liste“/„Plan“, dort nickt das Symbol.
  // Nur Standard-Look, nicht bei „Bewegung reduzieren“, nur wenn der Tab sichtbar ist.
  function flyTo(fromEl, href, img){
    try{
      if(!fromEl || document.documentElement.matches('.skin, .retro') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const tab = [...document.querySelectorAll('.tabbar a.tabItem')].find((a)=> new URL(a.href, location.href).pathname === href);
      if(!tab) return;
      const a = fromEl.getBoundingClientRect(), b = (tab.querySelector('.tabIcon') || tab).getBoundingClientRect();
      if(!b.width || b.top > innerHeight) return;
      const S = 44, x0 = a.left + a.width / 2 - S / 2, y0 = a.top + a.height / 2 - S / 2;
      const dx = b.left + b.width / 2 - S / 2 - x0, dy = b.top + b.height / 2 - S / 2 - y0, lift = Math.min(120, Math.abs(dy) * .35 + 40);
      const d = document.createElement('div'); d.className = 'flyDot'; d.setAttribute('aria-hidden', 'true');
      d.style.left = x0 + 'px'; d.style.top = y0 + 'px';
      if(img) d.style.backgroundImage = `url("${img}")`;
      document.body.append(d);
      const run = d.animate([
        { transform: 'translate3d(0,0,0) scale(.6)', opacity: 0 },
        { transform: 'translate3d(0,0,0) scale(1)', opacity: 1, offset: .12 },
        { transform: `translate3d(${dx * .5}px,${dy * .5 - lift}px,0) scale(.85)`, opacity: 1, offset: .5 },
        { transform: `translate3d(${dx}px,${dy}px,0) scale(.3)`, opacity: .4 }
      ], { duration: 560, easing: 'cubic-bezier(.65,0,.35,1)' });
      run.onfinish = ()=>{ d.remove(); (tab.querySelector('.tabIcon') || tab).animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'cubic-bezier(.23,1,.32,1)' }); };
      run.oncancel = ()=> d.remove();
    }catch{}
  }
  // Ziehen zum Aktualisieren (Dez. 2026, 50er-Liste Nr. 34): nur in der Homescreen-App (Safari hat dort keins), ganz oben nach unten
  // ziehen → Eieruhr dreht sich mit, ab 70 px loslassen = run() (Promise, z. B. Abgleich), danach federt alles zurück.
  function pullRefresh(run){
    const standalone = navigator.standalone || matchMedia("(display-mode: standalone)").matches;
    const main = document.querySelector(".appMain");
    if(!standalone || !main || typeof run !== "function") return;
    const ind = document.createElement("div"); ind.className = "ptr"; ind.setAttribute("aria-hidden", "true");
    ind.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 15.5a6.5 6.5 0 0 0 13 0c0-4.5-3-9-6.5-9s-6.5 4.5-6.5 9z"/><path d="M12 6.5V4M10.5 4h3"/><path d="M12 15l2.5-2"/></svg>';
    document.body.append(ind);
    let y0 = null, d = 0, busy = false;
    const set = (px, t)=>{ main.style.transition = t || "none"; ind.style.transition = t || "none"; main.style.transform = px ? `translate3d(0,${px}px,0)` : ""; ind.style.transform = `translate3d(-50%,${px - 44}px,0) rotate(${px * 3}deg)`; ind.style.opacity = String(Math.min(1, px / 50)); };
    addEventListener("touchstart", (e)=>{ if(busy || scrollY > 0 || e.touches.length !== 1 || document.querySelector(".sheet.open")) { y0 = null; return; } y0 = e.touches[0].clientY; d = 0; }, { passive: true });
    addEventListener("touchmove", (e)=>{ if(y0 === null) return; const dy = e.touches[0].clientY - y0; if(dy <= 0 || scrollY > 0){ if(d) set(0); y0 = dy <= 0 ? y0 : null; d = 0; return; } d = Math.min(110, dy * .5); set(d); }, { passive: true });
    addEventListener("touchend", async ()=>{
      if(y0 === null) return; y0 = null;
      const back = "transform .34s cubic-bezier(.32,.72,0,1), opacity .2s ease-out";
      if(d < 70){ set(0, back); return; }
      busy = true; haptic("light"); set(56, back); ind.classList.add("spin");
      try{ await run(); }catch{}
      ind.classList.remove("spin"); set(0, back); busy = false;
    });
  }
  // Abschnitt 61 (Dez. 2026): nur Standard-Look und ohne „Bewegung reduzieren“
  const calm = ()=>{ const h = document.documentElement; return h.classList.contains('skin') || h.classList.contains('retro') || matchMedia('(prefers-reduced-motion: reduce)').matches; };
  // Zahl rollt: dir > 0 = neue Zahl kommt von unten (mehr), < 0 von oben (weniger)
  function roll(el, dir){
    if(!el || !dir || calm() || !el.animate) return;
    el.animate([{ transform: `translate3d(0,${dir > 0 ? '.5em' : '-.5em'},0)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.23,1,.32,1)' });
  }
  // Sterne füllen sich nacheinander bis zum gewählten (nur beim Erhöhen)
  function starsFill(stars, from, to){
    if(calm()) return false;
    let any = false;
    stars.forEach((b)=>{ const n = Number(b.dataset.star); if(n > from && n <= to && b.animate){ any = true;
      b.animate([{ transform: 'scale(.82)' }, { transform: 'scale(1.14)', offset: .55 }, { transform: 'scale(1)' }], { duration: 300, delay: (n - from - 1) * 45, easing: 'cubic-bezier(.23,1,.32,1)', fill: 'backwards' }); } });
    return any;
  }
  // Farben und Schrift für die geteilten Bilder (Woche, Liste, Menü, Kochjahr, Rezept): einheitlich aus dem aktiven Look (Dez. 2026 –
  // vorher fiel „--field“ in Skins ohne eigenes Feld (Retro) auf Basilikum zurück, Grund und Tage kamen aber aus dem Skin; Schrift immer Fraunces).
  window.KOCHBUCH_IMGLOOK = async function(){
    const root = document.documentElement, st = getComputedStyle(root);
    const css = (n, d)=> (st.getPropertyValue(n) || "").trim() || d;
    const skin = root.classList.contains("skin") || root.classList.contains("retro");
    const clear = (c)=> !c || /transparent|rgba\(\s*0,\s*0,\s*0,\s*0\s*\)/.test(c);
    const leaf = css("--leaf", "#1D4A33");
    let bg = css("--bg", "");
    if(clear(bg)) bg = getComputedStyle(document.body).backgroundColor;
    if(clear(bg)) bg = "#F3F4F2";
    const sans = "-apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif";
    let serif, hw;
    if(!skin){
      try{ await document.fonts?.load?.("700 80px Fraunces"); }catch{}
      serif = document.fonts?.check?.("700 80px Fraunces") ? "Fraunces, Georgia, serif" : "Georgia, serif"; hw = "700";
    } else {
      serif = css("--fontHead", sans); hw = css("--headWeight", "700");
      try{ await document.fonts?.load?.(`${hw} 80px ${serif}`); }catch{}
    }
    return { bg, field: css("--field", skin ? leaf : "#1D4A33"), text: css("--text", "#1A1C1A"), sub: css("--sub2", css("--sub", "#5C625E")),
      leaf, fill: css("--fill", "rgba(0,0,0,.06)"), serif, sans, hw };
  };
  window.KOCHBUCH_UI = {
    say,
    haptic,
    roll,
    starsFill,
    pullRefresh,
    toast,
    flyTo,
    swapIcon,
    saveFile,
    pop(el){ replayClass(el, 'uiPop'); },
    pulse(el){ replayClass(el, 'uiPulse'); },
    flash(el){ replayClass(el, 'uiFlash'); },
    bindPressables
  };

  // Großer Titel → kompakte Glas-Leiste oben, sobald er aus dem Bild gescrollt ist (wie in iOS)
  function bindCompactTitle(){
    const big = document.querySelector('.pageTitleBlock .h1, .recipeName, .homeGreetingTitle');
    if(!big || !('IntersectionObserver' in window)) return;
    const bar = document.createElement('div');
    bar.className = 'navCompact';
    bar.setAttribute('aria-hidden', 'true');
    bar.textContent = big.classList.contains('homeGreetingTitle') ? (document.querySelector('.brandWordmark')?.textContent || '') : big.textContent.trim();
    document.body.appendChild(bar);
    // 20er-Liste 4: ruhige Fläche hinter Zurück-Taste und Titel (sonst lief Text halb durchsichtig dahinter durch; nur Standard-Look, CSS)
    const shade = document.createElement('div');
    shade.className = 'navShade';
    shade.setAttribute('aria-hidden', 'true');
    document.body.appendChild(shade);
    new IntersectionObserver(([e])=>{
      const show = !e.isIntersecting && e.boundingClientRect.top < 0;
      bar.classList.toggle('show', show);
      shade.classList.toggle('show', show);
    }, { rootMargin: '-40px 0px 0px 0px' }).observe(
      // Seiten mit grünem Feld: die kleine Leiste erst zeigen, wenn das ganze Feld (inkl. Suche/Schnellknöpfe) weggescrollt ist
      document.body.classList.contains('fieldPage') ? (document.querySelector('.homeQuick, .pageTitleBlock') || big) : big);
  }

  // Blätter wie in iOS mit dem Finger nach unten wegziehen (Skill apple-design-web):
  // folgt 1:1, nach oben mit Gummiband-Widerstand; schließt bei > 30 % Weg oder schnellem Wischen (> 0,5 px/ms),
  // sonst federt es zurück. Die CSS-Übergänge laufen dabei vom aktuellen Stand aus weiter (unterbrechbar).
  function bindSheetDrag(){
    const rubber = (d, dim)=> (d * dim * 0.55) / (dim + 0.55 * Math.abs(d));
    document.querySelectorAll('.sheet').forEach(sheet=>{
      const overlay = sheet.previousElementSibling?.classList.contains('sheetOverlay') ? sheet.previousElementSibling : null;
      if(!overlay) return;
      let y0 = null, x0 = 0, dy = 0, dragging = false, hist = [];
      const reset = ()=>{ sheet.style.transition = ''; sheet.style.transform = ''; overlay.style.transition = ''; overlay.style.opacity = ''; };
      sheet.addEventListener('touchstart', (e)=>{
        y0 = null;
        if(!sheet.classList.contains('open') || e.touches.length > 1) return;
        if(e.target.closest('input,textarea,select,[contenteditable],.hScroll')) return;
        const body = e.target.closest('.sheetBody');
        if(body && body.scrollTop > 0) return;
        const t = e.touches[0]; y0 = t.clientY; x0 = t.clientX; dy = 0; dragging = false; hist = [{ y: y0, t: performance.now() }];
      }, { passive: true });
      sheet.addEventListener('touchmove', (e)=>{
        if(y0 === null) return;
        const t = e.touches[0], d = t.clientY - y0;
        if(!dragging){
          if(Math.abs(t.clientX - x0) > Math.abs(d) || d < -4){ y0 = null; return; }
          if(d < 10) return;
          dragging = true; y0 += 10;               // ab hier 1:1, ohne Sprung um die Schwelle
          sheet.style.transition = 'none'; overlay.style.transition = 'none';
        }
        const raw = t.clientY - y0, h = sheet.offsetHeight || 1;
        dy = raw >= 0 ? raw : rubber(raw, h);
        sheet.style.transform = `translate3d(0,${dy}px,0)`;
        overlay.style.opacity = String(Math.max(0, 1 - Math.max(0, dy) / h));
        const now = performance.now(); hist.push({ y: t.clientY, t: now }); while(hist.length > 2 && now - hist[0].t > 100) hist.shift();
        e.preventDefault();
      }, { passive: false });
      const end = ()=>{
        if(y0 === null) return; y0 = null;
        if(!dragging) return; dragging = false;
        const a = hist[0], b = hist[hist.length - 1];
        const v = b && a && b.t > a.t ? (b.y - a.y) / (b.t - a.t) : 0;
        const close = dy > sheet.offsetHeight * 0.3 || (v > 0.5 && dy > 0);
        // Schwung mitnehmen (Dez. 2026, 50er-Liste Nr. 31): schließen ab der aktuellen Lage, je schneller, desto kürzer;
        // sonst mit leichtem Nachfedern zurück. Ohne „Bewegung reduzieren“.
        const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
        if(close && !calm){
          const rest = Math.max(0, sheet.offsetHeight - dy), dur = Math.round(Math.max(140, Math.min(320, rest / Math.max(v, 0.9))));
          sheet.style.transition = `transform ${dur}ms cubic-bezier(.2,.7,.3,1)`; sheet.style.transform = 'translate3d(0,100%,0)';
          overlay.style.transition = `opacity ${dur}ms ease-out`; overlay.style.opacity = '0';
          haptic('light');
          setTimeout(()=>{ overlay.click(); requestAnimationFrame(reset); }, dur);
          return;
        }
        if(!close && !calm && dy > 4){
          sheet.style.transition = 'transform .42s cubic-bezier(.34,1.26,.64,1)'; sheet.style.transform = '';
          overlay.style.transition = 'opacity .3s ease-out'; overlay.style.opacity = '';
          setTimeout(reset, 440);
          return;
        }
        reset();
        if(close){ overlay.click(); haptic('light'); }
      };
      sheet.addEventListener('touchend', end);
      sheet.addEventListener('touchcancel', end);
    });
  }

  // Blätter und Kochmodus als echte Dialoge (VoiceOver/Tastatur): Fokus hinein, Hintergrund gesperrt,
  // Escape schließt, danach Fokus zurück auf den Knopf, der geöffnet hat. Beobachtet nur die Klasse „open“.
  function bindDialogs(){
    const dialogs = [...document.querySelectorAll('.sheet, #cookOverlay')];
    dialogs.forEach((dlg, i)=>{
      dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true');
      const title = dlg.querySelector('.sheetTitle, #cookTitle');
      if(title){ if(!title.id) title.id = `dlgTitle${i}`; dlg.setAttribute('aria-labelledby', title.id); }
      let opener = null, locked = [];
      const close = ()=>{
        const btn = dlg.id === 'cookOverlay' ? document.getElementById('cookClose') : null;
        if(btn) btn.click(); else dlg.previousElementSibling?.classList.contains('sheetOverlay') && dlg.previousElementSibling.click();
      };
      new MutationObserver(()=>{
        const open = dlg.classList.contains('open');
        // Blätter (nicht der Kochmodus): Seite dahinter rückt leicht zurück wie in iOS (Abschnitt 59 in styles.css)
        if(dlg.classList.contains('sheet')){
          const root = document.documentElement;
          if(open && !root.classList.contains('sheetOpen')){ root.style.setProperty('--sheetY', (window.scrollY || 0) + 'px'); root.classList.add('sheetOpen'); }
          else if(!open && !document.querySelector('.sheet.open')) root.classList.remove('sheetOpen');
        }
        if(open && !locked.length){
          opener = document.activeElement;
          for(let el = dlg; el && el !== document.body; el = el.parentElement){
            [...(el.parentElement?.children || [])].forEach(sib=>{
              if(sib !== el && !sib.inert && !sib.classList.contains('sheetOverlay') && !/^(SCRIPT|STYLE)$/.test(sib.tagName) && !sib.classList.contains('uiToast') && !sib.classList.contains('timerAlert')){ sib.inert = true; locked.push(sib); }
            });
          }
          const f = dlg.querySelector('.sheetHead button, #cookClose, button, [href], input');
          setTimeout(()=>{ try{ f?.focus({ preventScroll: true }); }catch{} }, 50);
        }else if(!open && locked.length){
          locked.forEach(el=> el.inert = false); locked = [];
          try{ if(opener && document.contains(opener)) opener.focus({ preventScroll: true }); }catch{}
          opener = null;
        }
      }).observe(dlg, { attributes: true, attributeFilter: ['class'] });
      dlg.addEventListener('keydown', (e)=>{ if(e.key === 'Escape' && dlg.classList.contains('open')){ e.preventDefault(); close(); } });
    });
    document.getElementById('moreBtn')?.setAttribute('aria-haspopup', 'dialog');
  }

  // Fotos der geplanten Gerichte (heute + 7 Tage) dem Service Worker melden, damit sie offline da sind (sw.js, „planned“)
  function syncPlannedPhotos(){
    try{
      const sw = navigator.serviceWorker && navigator.serviceWorker.controller; if(!sw) return;
      const p = window.KOCHBUCH_UTILS.plan, all = p.get(), today = p.key(new Date()), end = p.key(new Date(Date.now() + 7 * 86400000));
      const ids = [...new Set(Object.keys(all).filter((k)=> k >= today && k <= end).flatMap((k)=> (all[k] || []).map((e)=> e && e.id)).filter(Boolean))].sort();
      const sig = ids.join("|") + "@" + today;
      if(sessionStorage.getItem("kochbuch.plannedPhotos") === sig) return;
      sessionStorage.setItem("kochbuch.plannedPhotos", sig);
      sw.postMessage({ type: "planned", ids });
    }catch{}
  }
  // Blätter aus dem Seiteninhalt ans Ende von <body> (Dez. 2026): auf Feld-Seiten ist .pageContent eine eigene Ebene (z-index 1),
  // darin lagen Blätter trotz z-index 2100 unter der Tab-Leiste (1300). Das Overlay davor wandert mit (bindDialogs braucht es als Vorgänger).
  function liftSheets(){
    document.querySelectorAll('.pageContent .sheet, .appMain .sheet').forEach((sh)=>{   // seit Dez. 2026 auch aus <main> (Seite dahinter rückt zurück, Abschnitt 59)
      const ov = sh.previousElementSibling && sh.previousElementSibling.classList.contains('sheetOverlay') ? sh.previousElementSibling : null;
      if(ov) document.body.append(ov);
      document.body.append(sh);
    });
  }
  // Umschalter mit gleitender Markierung (Dez. 2026, Durchsicht A2; nur Standard-Look): eine Fläche .segThumb hinter den Knöpfen übernimmt
  // Farbe/Schatten/Rundung des aktiven Knopfs und gleitet per transform zum neuen (260 ms, --easeSheet). Der aktive Knopf selbst wird dann durchsichtig.
  function bindSegGlide(){
    const std = ()=> !document.documentElement.matches(".skin, .retro");
    document.querySelectorAll(".segmented, .cookTabs").forEach((box)=>{
      if(box.dataset.glide) return; box.dataset.glide = "1";
      const thumb = document.createElement("span"); thumb.className = "segThumb"; thumb.setAttribute("aria-hidden", "true");
      box.prepend(thumb);
      let shown = false;
      const place = (animate)=>{
        const act = box.querySelector(".segBtn.active, .cookTab.active");
        if(!std() || !act || !box.offsetWidth){ box.classList.remove("segGlide"); thumb.style.opacity = "0"; shown = false; return; }
        box.classList.remove("segGlide");
        act.style.transition = "none";   // sonst liest man mitten im Farbübergang des Knopfs (durchsichtig)
        const cs = getComputedStyle(act);
        thumb.style.backgroundColor = cs.backgroundColor; thumb.style.backgroundImage = cs.backgroundImage; thumb.style.boxShadow = cs.boxShadow; thumb.style.borderRadius = cs.borderRadius;
        act.style.transition = "";
        thumb.style.width = act.offsetWidth + "px"; thumb.style.height = act.offsetHeight + "px"; thumb.style.top = act.offsetTop + "px";
        thumb.style.transition = animate && shown ? "" : "none";
        thumb.style.transform = `translate3d(${act.offsetLeft}px,0,0)`; thumb.style.opacity = "1";
        box.classList.add("segGlide"); shown = true;
        if(thumb.style.transition === "none"){ void thumb.offsetWidth; thumb.style.transition = ""; }
      };
      new MutationObserver((ms)=>{ if(ms.some((m)=> m.target !== box && m.target !== thumb)) place(true); }).observe(box, { subtree: true, attributes: true, attributeFilter: ["class"] });
      try{ new ResizeObserver(()=> place(false)).observe(box); }catch{}
      matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", ()=> place(false));
      requestAnimationFrame(()=> place(false));   // im nächsten Frame: beim Laden keine zusätzliche, erzwungene Layout-Berechnung
    });
  }
  // Zurück per Wischen vom linken Rand (Dez. 2026, 50er-Liste Nr. 21): nur in der Homescreen-App (dort fehlt die Geste von Safari),
  // nicht auf der Startseite. Die Seite folgt dem Finger; über ein Drittel der Breite (oder schnell) → zurück, sonst federt sie zurück.
  function bindEdgeBack(){
    const standalone = navigator.standalone || matchMedia("(display-mode: standalone)").matches;
    if(!standalone || location.pathname === "/") return;
    const main = document.querySelector(".appMain"); if(!main) return;
    let sx = 0, sy = 0, t0 = 0, dx = 0, on = false, decided = false;
    const reduce = ()=> matchMedia("(prefers-reduced-motion: reduce)").matches;
    addEventListener("touchstart", (e)=>{
      const p = e.touches[0]; if(e.touches.length !== 1 || p.clientX > 22 || document.querySelector(".sheet.open, .cookOverlay.open")) return;
      on = true; decided = false; sx = p.clientX; sy = p.clientY; t0 = performance.now(); dx = 0;
    }, { passive: true });
    addEventListener("touchmove", (e)=>{
      if(!on) return; const p = e.touches[0]; dx = Math.max(0, p.clientX - sx); const dy = Math.abs(p.clientY - sy);
      if(!decided){ if(dx < 10 && dy < 10) return; decided = true; if(dy > dx){ on = false; return; } }
      if(!reduce()){ main.style.transition = "none"; main.style.transform = `translate3d(${dx}px,0,0)`; }
    }, { passive: true });
    addEventListener("touchend", ()=>{
      if(!on) return; on = false;
      const fast = dx > 60 && dx / Math.max(1, performance.now() - t0) > .5;
      if(decided && (dx > innerWidth / 3 || fast)){
        if(!reduce()){ main.style.transition = "transform .18s cubic-bezier(.23,1,.32,1)"; main.style.transform = `translate3d(${innerWidth}px,0,0)`; }
        const same = document.referrer && new URL(document.referrer).origin === location.origin;
        setTimeout(()=>{ if(same && history.length > 1) history.back(); else location.href = "/"; }, reduce() ? 0 : 160);
        addEventListener("pageshow", ()=>{ main.style.transition = ""; main.style.transform = ""; }, { once: true });
      }else{ main.style.transition = "transform .3s cubic-bezier(.32,.72,0,1)"; main.style.transform = ""; setTimeout(()=>{ main.style.transition = ""; }, 320); }
    });
  }
  // Funktions-Inventur (20er-Liste 10): zählt nur auf diesem Gerät, welche Seiten und Bedienelemente benutzt werden – Kennungen (id/data-use,
  // Seitentyp), keine Inhalte, nichts geht an den Server. Konto → „Nutzung auf diesem Gerät“ zeigt und kopiert die Liste.
  const USE_KEY = "kochbuch.ui.usage";
  const usePath = (p)=> p.replace(/^\/rezepte\/[^/]+\/?$/, "/rezepte/*").replace(/\/+$/, "/") || "/";
  function useCount(k, label){
    if(!k) return;
    try{
      const u = JSON.parse(localStorage.getItem(USE_KEY) || "null") || { since: Date.now(), c: {} };
      if(!u.c[k] && Object.keys(u.c).length >= 500) return;
      const e = u.c[k] || (u.c[k] = [0, 0, ""]);
      e[0]++; e[1] = Date.now(); if(label && !e[2]) e[2] = label;
      localStorage.setItem(USE_KEY, JSON.stringify(u));
    }catch{}
  }
  function bindUsage(){
    useCount("seite " + usePath(location.pathname));
    document.addEventListener("click", (ev)=>{
      const el = ev.target.closest?.("button, a, summary, [role=button], [role=switch], [role=tab], [role=radio], [role=menuitem]");
      if(!el || el.closest(".skinPv")) return;
      let k = el.dataset.use || el.id || "";
      if(!k && el.tagName === "A" && el.origin === location.origin) k = "link " + usePath(el.pathname) + (el.closest(".bottomRail") ? " (Tab)" : "");
      if(!k){ const c = (el.getAttribute("class") || "").split(/\s+/).find((x)=> x && !/^(pressable|active|is[A-Z]|btn$|chip$)/.test(x)); if(c) k = "." + c; }
      if(!k) return;
      // Beschriftung nur bei Elementen mit fester Kennung (deren Text ist eine Beschriftung, kein Inhalt wie ein Rezeptname)
      const label = el.id || el.dataset.use ? (el.getAttribute("aria-label") || (el.children.length ? "" : el.textContent) || "").replace(/\s+/g, " ").trim().slice(0, 40) : "";
      useCount(k, label);
    }, { capture: true, passive: true });
  }
  // Leistung echter Besuche (20er-Liste 14): je Seitentyp die letzten 40 Messungen auf dem Gerät (kochbuch.ui.vitals) – erstes Bild (FCP),
  // größtes Bild (LCP), langsamste Reaktion auf Antippen/Tasten (INP), Verrutschen (CLS), Serverantwort (TTFB). Was der Browser nicht kennt
  // (ältere Safari: LCP/INP), bleibt leer. Gespeichert beim Verlassen der Seite; Konto → „Leistung auf diesem Gerät“ zeigt das 75. Perzentil.
  const VIT_KEY = "kochbuch.ui.vitals";
  function bindVitals(){
    if(!("PerformanceObserver" in window)) return;
    const v = { fcp: null, lcp: null, inp: null, cls: 0 };
    const watch = (type, fn, extra)=>{ try{ new PerformanceObserver((l)=> l.getEntries().forEach(fn)).observe({ type, buffered: true, ...extra }); }catch{} };
    watch("paint", (e)=>{ if(e.name === "first-contentful-paint") v.fcp = e.startTime; });
    watch("largest-contentful-paint", (e)=>{ v.lcp = e.startTime; });
    watch("layout-shift", (e)=>{ if(!e.hadRecentInput) v.cls += e.value; });
    watch("event", (e)=>{ if(e.interactionId) v.inp = Math.max(v.inp || 0, e.duration); }, { durationThreshold: 16 });
    let saved = false;
    const save = ()=>{
      if(saved) return; saved = true;
      try{
        const nav = performance.getEntriesByType("navigation")[0];
        if(nav && nav.type === "back_forward") return;   // aus dem Zwischenspeicher: misst nichts Echtes
        const all = JSON.parse(localStorage.getItem(VIT_KEY) || "null") || {};
        const k = usePath(location.pathname), r = (x)=> x == null ? null : Math.round(x);
        (all[k] = all[k] || []).push([r(v.fcp), r(v.lcp), r(v.inp), Math.round(v.cls * 1000) / 1000, r(nav && nav.responseStart), Date.now()]);
        if(all[k].length > 40) all[k] = all[k].slice(-40);
        localStorage.setItem(VIT_KEY, JSON.stringify(all));
      }catch{}
    };
    addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", ()=>{ if(document.visibilityState === "hidden") save(); });
  }
  window.KOCHBUCH_VITALS = {
    get(){ try{ return JSON.parse(localStorage.getItem(VIT_KEY) || "null") || {}; }catch{ return {}; } },
    reset(){ try{ localStorage.removeItem(VIT_KEY); }catch{} },
    // 75. Perzentil je Spalte (0 FCP, 1 LCP, 2 INP, 3 CLS, 4 TTFB), nur vorhandene Werte
    p75(rows, i){ const a = rows.map((x)=> x[i]).filter((x)=> x != null).sort((a, b)=> a - b); return a.length ? a[Math.min(a.length - 1, Math.ceil(a.length * 0.75) - 1)] : null; }
  };
  window.KOCHBUCH_USAGE = {
    get(){ try{ return JSON.parse(localStorage.getItem(USE_KEY) || "null") || { since: Date.now(), c: {} }; }catch{ return { since: Date.now(), c: {} }; } },
    reset(){ try{ localStorage.removeItem(USE_KEY); }catch{} }
  };
  function init(){ liftSheets(); bindPressables(document); bindCompactTitle(); bindSheetDrag(); bindDialogs(); bindSegGlide(); bindEdgeBack(); bindUsage(); bindVitals();
    syncPlannedPhotos(); window.addEventListener("kochbuch:plan", syncPlannedPhotos); window.addEventListener("kochbuch:synced", syncPlannedPhotos);
    navigator.serviceWorker?.addEventListener?.("controllerchange", ()=>{ try{ sessionStorage.removeItem("kochbuch.plannedPhotos"); }catch{} syncPlannedPhotos(); });
    bindUpdateNotice(); bindOffline(); askPersist(); }
  // 50er-Liste 4 Nr. 46: Daten dauerhaft behalten lassen (iOS/Safari löscht sonst nach Wochen ohne Besuch) – einmal, wenn es Daten gibt
  function askPersist(){
    try{
      if(!navigator.storage?.persist || localStorage.getItem("kochbuch.ui.persistAsked")) return;
      const has = ["kochbuch.stats", "kochbuch.plan", "kochbuch.notes"].some((k)=> (localStorage.getItem(k) || "{}").length > 2);
      if(!has) return;
      localStorage.setItem("kochbuch.ui.persistAsked", "1");
      navigator.storage.persisted().then((p)=>{ if(!p) navigator.storage.persist().catch(()=>{}); }).catch(()=>{});
    }catch{}
  }
  // 50er-Liste 3 Nr. 43: ohne Netz eine leise Kapsel oben („Offline – gespeicherter Stand“); wieder online kurz „Wieder online“
  function bindOffline(){
    let bar = null;
    const show = (on)=>{
      if(on){
        if(!bar){ bar = document.createElement("div"); bar.className = "offlineBar"; bar.setAttribute("role", "status"); document.body.appendChild(bar); }
        bar.textContent = "Offline – du siehst den gespeicherten Stand"; bar.hidden = false; document.documentElement.classList.add("isOffline");
      }else if(bar && !bar.hidden){
        bar.textContent = "Wieder online"; document.documentElement.classList.remove("isOffline");
        setTimeout(()=>{ if(navigator.onLine && bar) bar.hidden = true; }, 1800);
      }
    };
    if(navigator.onLine === false) show(true);
    window.addEventListener("offline", ()=> show(true));
    window.addEventListener("online", ()=> show(false));
  }
  // Neue Version (20er-Liste 19): sw.js übernimmt sofort (skipWaiting + clients.claim). Eine offene Seite hätte dann altes HTML mit neuen
  // Skripten/Styles gemischt. Hatte die Seite schon einen Service Worker und kommt ein neuer, bietet ein Hinweis „Neu laden“ an –
  // nicht automatisch neu laden (Kochmodus, halb getippte Einträge). Einmal je Seite.
  function bindUpdateNotice(){
    const sw = navigator.serviceWorker; if(!sw || !sw.addEventListener) return;
    const had = !!sw.controller; let shown = false;
    sw.addEventListener("controllerchange", ()=>{
      if(!had || shown) return; shown = true;
      setTimeout(()=> window.KOCHBUCH_UI?.toast?.("Neue Version der App ist da", [{ label: "Neu laden", run: ()=> location.reload() }]), 400);
    });
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
