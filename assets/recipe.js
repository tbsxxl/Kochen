(function(){
  const data = window.RECIPE_DATA;
  // B11 (Dez. 2026): zuletzt angesehene Rezepte fürs Gerät merken (Startseite „Zuletzt angesehen“), höchstens 12
  try{ if(data && data.id){ const k = "kochbuch.ui.recent"; const a = JSON.parse(localStorage.getItem(k) || "[]"); localStorage.setItem(k, JSON.stringify([data.id, ...(Array.isArray(a) ? a : []).filter((x)=> x !== data.id)].slice(0, 12))); } }catch{}
  if(!data) return;
  const U = window.KOCHBUCH_UTILS;
  const UI = window.KOCHBUCH_UI || {};
  const T = window.KOCHBUCH_TIMER;
  const $ = (s)=>document.querySelector(s);
  const ls = {
    get(k, fb){ try{ const v = localStorage.getItem(k); return v?JSON.parse(v):fb; }catch{return fb;} },
    set(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch{} }
  };
  // Eigene Änderungen (Dez. 2026): kochbuch.notes[id].tw = { "i3": "30 g weniger Zucker", "s2": "20 Min länger" } (i = Zutat, s = Schritt)
  function tweaks(){ return (((ls.get("kochbuch.notes", {}) || {})[data.id] || {}).tw) || {}; }
  function tweakOf(k){ return tweaks()[k] || ""; }

  function lightTap(){ try{ UI.haptic?.('light'); }catch{} }
  function successTap(){ try{ UI.haptic?.('success'); }catch{} }
  function pop(el){ try{ UI.pop?.(el); }catch{} }
  function pulse(el){ try{ UI.pulse?.(el); }catch{} }
  function flash(el){ try{ UI.flash?.(el); }catch{} }
  const baseServings = Number(data.baseServings || 1);
  const servingsInput = $("#servingsInput");
  const servingsMinus = $("#servingsMinus");
  const servingsPlus = $("#servingsPlus");
  const baseServingsEl = $("#baseServings");
  const listEl = $("#ingredientsList");
  if(baseServingsEl) baseServingsEl.textContent = String(baseServings);
  // Zuletzt gewählte Portionen pro Rezept merken
  const SERV_KEY = "kochbuch.ui.servings";
  const savedServ = Number((ls.get(SERV_KEY, {}) || {})[data.id]) || 0;
  // ?portionen=8 (aus einem Menü für Gäste) gilt nur für diesen Besuch und wird nicht gemerkt
  const askedServ = Math.min(99, Math.max(0, Math.round(Number(new URLSearchParams(location.search).get("portionen")) || 0)));
  if(servingsInput) servingsInput.value = String(askedServ > 0 ? askedServ : savedServ > 0 ? savedServ : baseServings);
  function rememberServings(n){
    const all = ls.get(SERV_KEY, {}) || {};
    if(n === baseServings) delete all[data.id]; else all[data.id] = n;
    ls.set(SERV_KEY, all);
  }

  const num = (x)=>U.tryNum(x);
  function currentServings(){
    const v = num(servingsInput?.value);
    return (v && v>0) ? v : baseServings;
  }
  function parseIngredientsFromBody(){
    const body = document.querySelector('.recipeBody');
    if(!body) return [];

    // Find a heading that contains "Zutaten" and parse the first UL/OL after it.
    const headings = Array.from(body.querySelectorAll('h1,h2,h3,h4,h5,h6'));
    const h = headings.find(el => /zutaten/i.test(el.textContent||''));
    if(!h) return [];

    let n = h.nextElementSibling;
    while(n && !/^(UL|OL)$/i.test(n.tagName)) n = n.nextElementSibling;
    if(!n) return [];
    const lis = Array.from(n.querySelectorAll('li'));
    if(!lis.length) return [];

    return lis
      .map(li => (li.textContent||'').trim())
      .filter(Boolean)
      .map((t, idx) => ({ idx, item: t, unit: '', qty: null }));
  }

  // Backform umrechnen (Dez. 2026): Front Matter `form: "26 cm"` (rund) oder "20x30 cm" (eckig); andere Form = Mengen nach Fläche
  const formSel = $("#formSelect");
  const formArea = (f)=>{
    const m = String(f || "").replace(",", ".").match(/(\d+(?:\.\d+)?)\s*(?:[x×]\s*(\d+(?:\.\d+)?))?\s*cm/i);
    if(!m) return 0;
    return m[2] ? Number(m[1]) * Number(m[2]) : Math.PI * (Number(m[1]) / 2) ** 2;
  };
  const formName = (f)=> /[x×]/.test(f) ? f.replace(/\s*[x×]\s*/, " × ") : `${f.replace(/\s*cm/i, "")} cm rund`;
  const baseForm = String(data.form || "").trim(), baseArea = formArea(baseForm);
  if(formSel && baseArea){
    const opts = ["18 cm", "20 cm", "22 cm", "24 cm", "26 cm", "28 cm", "20x20 cm", "24x24 cm", "20x30 cm", "25x35 cm", "30x40 cm"];
    if(!opts.some((o)=> formArea(o) === baseArea && /[x×]/.test(o) === /[x×]/.test(baseForm))) opts.unshift(baseForm);
    formSel.innerHTML = opts.map((o)=> `<option value="${o}"${formArea(o) === baseArea && /[x×]/.test(o) === /[x×]/.test(baseForm) ? " selected" : ""}>${formName(o)}${formArea(o) === baseArea && /[x×]/.test(o) === /[x×]/.test(baseForm) ? " (Rezept)" : ""}</option>`).join("");
    formSel.addEventListener("change", ()=>{ renderIngredients(); showBase(); lightTap(); });
  }
  const formFactor = ()=> (formSel && baseArea) ? (formArea(formSel.value) / baseArea || 1) : 1;

  // Beilagen (Dez. 2026): Front Matter `sides:` (Schlüssel aus _data/sides.yml, Mengen je Portion). Die Wahl gilt je Rezept und Gerät
  // (kochbuch.ui.side); die Beilage hängt als Gruppe „Dazu: …“ an data.ingredients – so laufen Portionen, Zur Liste, Kochmodus, Nährwerte,
  // Preis und PDF mit. Ihre Schritte stehen unter der Zubereitung (#sideSteps) und im Kochmodus an Stelle `sidesAt` (collectSteps()).
  const SIDE_KEY = "kochbuch.ui.side";
  // Heißluftfritteuse (Dez. 2026): „Mehr“ → Einstellungen → Heißluftfritteuse (kochbuch.ui.airfryer = "1", pro Gerät). Rezepte mit Front Matter
  // `airfryer:` ({ note, drop, add, prep, steps: { "<Nr>": "Text" } }) bekommen die Wahl „Garen: Wie im Rezept · Heißluftfritteuse“ (#afChips,
  // kochbuch.ui.afUse je Rezept, Standard Heißluftfritteuse). Die Schritte werden im Text ersetzt (gleiche Nummern → Haken, eigene Änderungen,
  // Kochmodus und PDF laufen mit), `drop` streicht Zutaten (Frittieröl), `add` hängt welche an, `prep` ersetzt die Vorbereiten-Liste.
  // Beilagen nutzen dann ihre `airfryer`-Schritte (sides.yml) – außer das Rezept selbst belegt schon die Heißluftfritteuse.
  const AF_ON = (()=>{ try{ return localStorage.getItem("kochbuch.ui.airfryer") === "1"; }catch{ return false; } })();
  const AF_USE = "kochbuch.ui.afUse";
  const afVar = AF_ON && data.airfryer && data.airfryer.steps ? data.airfryer : null;
  let afActive = !!afVar && ((ls.get(AF_USE, {}) || {})[data.id] !== "0");
  const baseIngs0 = Array.isArray(data.ingredients) ? data.ingredients.slice() : [];
  const basePrep = data.prep;
  let baseIngs = baseIngs0.slice();
  // Varianten (Dez. 2026, z. B. Nashville „Hähnchen: Schenkel · Brust“): Front Matter `variants:` [{ name, note, swap: [{ from, qty, unit, item }],
  // steps: { "<Nr>": Text }, af_steps (gilt zusammen mit der Heißluftfritteuse), prep }], `variant_label`/`variant_base` für die Beschriftung.
  // Wahl je Rezept und Gerät (kochbuch.ui.variant, 0 = wie im Rezept). Tauscht Zutaten und Schritte wie die Heißluftfritteuse.
  // Vegetarische Fassung (Dez. 2026, 100er-Liste C31): Rezepte ohne eigene Varianten, deren Fleisch sich 1 : 1 tauschen lässt
  // (Hähnchen → Tofu, Hack → veganes Hack, Speck → Räuchertofu, Fleischbrühe → Gemüsebrühe …), bekommen „Fassung: Wie im Rezept · Vegetarisch“.
  // Die Schritte bleiben (der Hinweis sagt, was man anders macht); Liste, Nährwerte, Preis und Kochmodus nehmen die getauschten Zutaten.
  // Front Matter `vegetarian: false` schaltet sie ab (20er-Liste 9: wo das Fleisch das Gericht ist – Oyakodon heißt „Eltern und Kind“ = Huhn und Ei)
  if((!Array.isArray(data.variants) || !data.variants.length) && !data.noVeg){
    const cats = [data.category, ...(data.categories || [])].join("|");
    const VSWAP = [
      [/^(hähnchen|chicken|huhn|pute)(?!.*(flügel|wings|keule|schenkel|ganz))/i, "fester Tofu", "Tofu trocken tupfen, in Stücke schneiden und rundum 6–8 Min knusprig braten – kürzer als Hähnchen."],
      [/(rinder|schweine|gemischtes )?hack(fleisch)?\b/i, "veganes Hack", "Veganes Hack wie Hackfleisch krümelig anbraten, braucht nur 4–5 Min."],
      [/^(speck|bacon|pancetta|guanciale)/i, "Räuchertofu, gewürfelt", ""],
      [/(hühner|geflügel|rinder|kalbs)(brühe|fond)|^fond\b/i, "Gemüsebrühe", ""],
      [/worcester/i, "vegetarische Worcestersauce", ""],
      [/fischsoße|fischsauce/i, "Sojasoße", ""],
      [/austernsoße/i, "vegetarische Austernsoße (Pilz)", ""],
      [/brühe|bouillon/i, "Gemüsebrühe", ""]
    ];
    const MEAT = /(hähnchen|chicken|huhn|pute|rind|schwein|hack|speck|bacon|pancetta|guanciale|schinken|salami|chorizo|wurst|ente|lamm|kalb|fisch|lachs|thunfisch|garnele|shrimp|sardelle|steak|spareribs|bauch|brühe|fond\b|worcester|fischsoße|austernsoße|gelatine)/i;
    const ingsV = Array.isArray(data.ingredients) ? data.ingredients : [];
    if(!/Vegetarisch|Fisch|Schmorgerichte|Süßes & Backen|Saucen & Basics|Ente|Rind/.test(cats) && ingsV.some((i)=> i && !i.section && MEAT.test(i.item || ""))){
      const swap = [], notes = [];
      let ok = true;
      for(const i of ingsV){
        if(!i || i.section || !MEAT.test(i.item || "")) continue;
        const name = String(i.item).replace(/\s*\(.*\)\s*/g, " ").trim();
        if(/gemüsebrühe|gemüsefond/i.test(name)) continue;
        const hit = VSWAP.find(([re])=> re.test(name));
        if(!hit){ ok = false; break; }
        // Stück/Scheiben → Gramm (Tofu kauft man nach Gewicht): Filet ~150 g, Scheibe Speck ~15 g
        const q = Number(String(i.qty ?? "").replace(",", ".")), u = String(i.unit || "").toLowerCase();
        const byPiece = /tofu|hack/.test(hit[1]) && q > 0 && !/^(g|kg)$/.test(u);
        const per = /speck|bacon|pancetta/i.test(name) ? 15 : 150;
        swap.push(byPiece ? { from: i.item, item: hit[1], qty: Math.round(q * (u === "kg" ? 1000 : per) / 10) * 10, unit: "g" } : { from: i.item, item: hit[1] });
        if(hit[2] && !notes.includes(hit[2])) notes.push(hit[2]);
      }
      if(ingsV.some((i)=> /parmesan|pecorino|grana/i.test(i && i.item || ""))) notes.push("Parmesan wird mit Lab gemacht – streng vegetarisch: Hartkäse mit mikrobiellem Lab.");
      if(ok && swap.some((x)=> /tofu|hack/i.test(x.item))) data.variants = [{ name: "Vegetarisch", note: notes.join(" ") || "Fleisch ist durch Pflanzliches ersetzt.", swap, veg: true }];
    }
  }
  const VARS = Array.isArray(data.variants) ? data.variants.filter((v)=> v && v.name) : [];
  const VAR_KEY = "kochbuch.ui.variant";
  let varIdx = Math.max(0, Math.min(VARS.length, Number((ls.get(VAR_KEY, {}) || {})[data.id]) || 0));
  const curVar = ()=> varIdx ? VARS[varIdx - 1] : null;
  function applyAf(){
    const v = curVar(), low = (x)=> String(x || "").toLowerCase();
    let ings = baseIngs0.map((i)=>{
      if(!v || !i || i.section) return i;
      const w = (v.swap || []).find((s)=> s && s.from && low(i.item).includes(low(s.from)));
      return w ? { ...i, qty: w.qty ?? i.qty, unit: w.unit ?? i.unit, item: w.item ?? i.item } : i;
    });
    if(afActive){
      const drop = (afVar.drop || []).map(low);
      ings = ings.filter((i)=> (i && i.section) || !drop.some((d)=> low(i && i.item).includes(d)));
      if((afVar.add || []).length) ings = ings.concat([{ section: "Für die Heißluftfritteuse" }], afVar.add);
      data.prep = (v && v.af_prep) || afVar.prep || (v && v.prep) || basePrep;
    }else data.prep = (v && v.prep) || basePrep;
    baseIngs = ings;
    window.KOCHBUCH_AF = afActive ? "1" : "";
    window.KOCHBUCH_VAR = v ? String(varIdx) : "";
  }
  applyAf();
  const sideList = ()=> (Array.isArray(data.sides) ? data.sides : []).concat(AF_ON && Array.isArray(data.sidesAf) ? data.sidesAf : [])
    .filter((s)=> s && s.key)
    .map((s)=> AF_ON && !afActive && s.af && (s.af.steps || []).length ? { ...s, name: s.af.name || s.name, time: s.af.time || s.time, steps: s.af.steps } : s);
  let sides = sideList();
  let side = null;
  function applySide(key){
    sides = sideList();
    side = sides.find((s)=> s.key === key) || null;
    data.ingredients = side
      ? baseIngs.concat([{ section: `Dazu: ${side.name}` }], (side.items || []).map((i)=>{ const q = num(i.qty); return { ...i, qty: q === null ? i.qty : q * baseServings }; }))
      : baseIngs.slice();
    window.KOCHBUCH_SIDE = side ? side.key : "";
  }
  applySide(((ls.get(SIDE_KEY, {}) || {})[data.id]) || "");
  const escS = (x)=> String(x ?? "").replace(/[&<>"']/g, (m)=> ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const afLis = Array.from(document.querySelectorAll(".recipeBody > ol > li"));
  const afOrig = afLis.map((li)=> li.innerHTML);
  // Schritt-Texte: Fritteusen-Fassung der Variante → Fritteuse → Variante → Rezept
  function paintSteps(){
    const v = curVar();
    afLis.forEach((li, i)=>{
      const n = String(i + 1);
      const ta = afActive ? ((v && v.af_steps && v.af_steps[n]) || afVar.steps[n] || "") : "";
      const t = ta || (v && v.steps && v.steps[n]) || "";
      const key = t ? `${ta ? "a" : "v"}${varIdx}` : "";
      if((li.dataset.af || "") !== key){ li.querySelector(".twNote")?.remove(); li.innerHTML = t ? escS(t).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>") : afOrig[i]; li.dataset.af = key; }
      li.classList.toggle("afStep", !!ta);
      li.classList.toggle("varStep", !!t && !ta);
    });
    paintHeads();
    if(typeof paintParts === "function") try{ paintParts(); }catch{}
    try{ paintDur(); }catch{}
    try{ coreHints(); }catch{}   // Schritttexte neu (Fritteuse/Variante): Kerntemperatur neu setzen (beim ersten Aufruf noch nicht bereit)
  }
  // Kurze Überschrift über langen Schritten ohne eigene (Dez. 2026, Durchsicht U1): „Blumenkohl garen“ aus derselben Erkennung wie im Kochmodus.
  // Nur Anzeige (aria-hidden, Text steht im Schritt) – collectSteps(), PDF und Zusammen-kochen lassen .stepHead weg.
  // 50er-Liste 3 Nr. 6: „≈ 8 Min“ am Ende jedes Schritts mit Zeitangabe (alle Zeiten im Schritt zusammen; nur Anzeige –
  // collectSteps(), PDF und Video lassen .stepDur weg)
  function paintDur(){
    if(!U.stepMinutes) return;
    afLis.forEach((li)=>{
      li.querySelector(".stepDur")?.remove();
      const c = li.cloneNode(true); c.querySelectorAll(".twNote, .afHint, .stepHead, .coreHint, .partQty").forEach((n)=> n.remove());
      const m = U.stepMinutes(c.textContent); if(!m || m < 1) return;
      const h = Math.floor(m / 60), r = Math.round(m % 60);
      const sp = document.createElement("span"); sp.className = "stepDur"; sp.setAttribute("aria-hidden", "true");
      sp.textContent = `≈ ${h ? `${h} Std${r ? ` ${r} Min` : ""}` : `${r} Min`}`;
      li.appendChild(sp);
    });
  }
  function paintHeads(){
    const CSc = window.KOCHBUCH_COOKSCENE; if(!CSc) return;
    afLis.forEach((li)=>{
      li.querySelector(".stepHead")?.remove();
      const first = li.firstElementChild?.tagName === "P" ? li.firstElementChild : li;
      if(/^\s*<strong>/i.test(first.innerHTML)) return;
      const c = li.cloneNode(true); c.querySelectorAll(".twNote, .afHint, .coreHint, .stepDur").forEach((n)=> n.remove());
      const text = c.textContent.replace(/\s+/g, " ").trim();
      if(text.length < 160) return;
      const t = CSc.analyze(text).title;
      if(!t || t.length < 4 || /…$/.test(t)) return;
      const h = document.createElement("span"); h.className = "stepHead"; h.setAttribute("aria-hidden", "true"); h.textContent = t;
      first.prepend(h);
    });
    paintGear(CSc);
  }
  // C15 (Dez. 2026): „Du brauchst: Topf · Pfanne · Pürierstab“ über den Schritten – Geräte aus der Erkennung des Kochmodus + Werkzeuge aus dem Text
  const TOOLS = [[/pürierstab|stabmixer/, "Pürierstab"], [/handrührgerät|handmixer|rührgerät/, "Handrührgerät"], [/küchenmaschine/, "Küchenmaschine"],
    [/thermometer/, "Thermometer"], [/nudelholz|teigrolle/, "Nudelholz"], [/\breibe\b|\breiben\b|\braspeln\b/, "Reibe"], [/mörser/, "Mörser"], [/frischhaltefolie/, "Frischhaltefolie"], [/backpapier/, "Backpapier"]];
  function paintGear(CSc){
    const ol = document.querySelector(".recipeBody ol"); if(!ol || !CSc) return;
    const seen = new Map(), texts = afLis.map((li)=>{ const c = li.cloneNode(true); c.querySelectorAll(".twNote, .afHint, .coreHint, .stepHead, .stepDur").forEach((n)=> n.remove()); return c.textContent; });
    texts.forEach((t)=>{ const a = CSc.analyze(t); if(a.kind && a.kind !== "plate" && a.kind !== "board" && a.gear && !seen.has(a.kind)) seen.set(a.kind, a.gear); });
    const all = texts.join(" ").toLowerCase();
    TOOLS.forEach(([re, name])=>{ if(re.test(all) && ![...seen.values()].includes(name)) seen.set(name, name); });
    let el = document.getElementById("gearLine");
    if(seen.size < 2){ el?.remove(); return; }
    if(!el){ el = document.createElement("p"); el.id = "gearLine"; el.className = "gearLine"; ol.parentNode.insertBefore(el, ol); }
    el.textContent = "";
    const b = document.createElement("span"); b.className = "gearK"; b.textContent = "Du brauchst"; el.append(b, " " + [...seen.values()].join(" · "));
  }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", paintHeads, { once: true }); else setTimeout(paintHeads, 0);
  function paintVar(){
    const row = $("#varRow"); if(!row) return;
    row.hidden = !VARS.length;
    const chips = $("#varChips");
    if(chips) chips.innerHTML = [data.variantBase || "Wie im Rezept"].concat(VARS.map((v)=> v.name)).map((n, k)=>
      `<button type="button" class="sideChip pressable" role="radio" aria-checked="${k === varIdx}" tabindex="${k === varIdx ? 0 : -1}" data-var="${k}">${escS(n)}</button>`).join("");
    const note = $("#varNote"), v = curVar();
    if(note){ note.hidden = !(v && v.note); note.textContent = v && v.note ? v.note : ""; }
  }
  function paintAf(){
    const row = $("#afRow"), note = $("#afNote");
    if(!afVar){ if(row) row.hidden = true; paintSteps(); return; }
    if(row) row.hidden = false;
    const chips = $("#afChips");
    if(chips) chips.innerHTML = [["0", "Wie im Rezept"], ["1", "Heißluftfritteuse"]].map(([v, n])=>{
      const on = (afActive ? "1" : "0") === v;
      return `<button type="button" class="sideChip pressable" role="radio" aria-checked="${on}" tabindex="${on ? 0 : -1}" data-af="${v}">${n}</button>`;
    }).join("");
    if(note){ note.hidden = !(afActive && afVar.note); note.textContent = afActive && afVar.note ? afVar.note : ""; }
    paintSteps();
  }
  paintAf(); paintVar();
  // Faustregel für Rezepte ohne eigene Fritteusen-Fassung (Dez. 2026): unter Ofen-Schritten „Heißluftfritteuse: ca. 180 °C, 16–20 Min“
  // (20 °C weniger, Umluft 10 °C, gut 20 % kürzer). Nicht bei Schmorgerichten, Brot/Pizza, großen Formen oder Garzeiten über 60 Min.
  function afHints(){
    if(!AF_ON || afVar || (data.sidesAf || []).length) return;   // Fritteuse ist schon für die Beilage belegt
    const cats = [data.category, ...(data.categories || [])].join("|");
    if(/Schmorgerichte|Pizza & Brot/.test(cats)) return;
    const BIG = /(auflaufform|springform|kastenform|backform|tarteform|muffinform|form\b|bräter|schmortopf|dutch oven|gusseisen|lasagne|über nacht|ganze[ns]? (hähnchen|huhn|ente)|oberhitze|grillfunktion|\bStd\b|Stunde)/i;
    const OVEN = /(backofen|\bofen|vorheiz)/i, GO = /(im (back)?ofen|in den (back)?ofen|backen|rösten|überbacken|garen|knusprig)/i;
    let temp = 0, umluft = false, inForm = false;
    afLis.forEach((li)=>{
      const t = li.textContent;
      if(BIG.test(t)) inForm = true;   // was einmal in einer Form/einem Bräter ist, bleibt dort
      const tm = t.match(/(\d{3})\s*°\s*C/);
      if(tm && OVEN.test(t)){ temp = Number(tm[1]); umluft = /umluft/i.test(t) && !/unterhitze/i.test(t); }
      if(!temp || !GO.test(t) || inForm) return;
      if(/(topf|pfanne|\bwok)/i.test(t) && !/(ofen|blech)/i.test(t)) return;
      const m = t.match(/(\d{1,2})(?:\s*[–-]\s*(\d{1,2}))?\s*Min/); if(!m) return;
      const a = Number(m[1]), b = Number(m[2] || 0); if(a < 8) return;
      const f = (x)=> Math.max(3, Math.round(x * 0.78));
      const deg = Math.max(140, Math.min(200, Math.round((temp - (umluft ? 10 : 20)) / 10) * 10));
      const p = document.createElement("span"); p.className = "afHint";
      const turn = /(hähnchen|fleisch|keule|flügel|wings|kartoffel|spalten|würfel|gemüse|blumenkohl|brokkoli|karotte|kürbis)/i.test(t) ? ", zwischendurch wenden" : "";
      p.textContent = `Heißluftfritteuse: ca. ${deg} °C, ${b ? `${f(a)}–${f(b)}` : f(a)} Min${turn}`;
      li.appendChild(p);
    });
  }
  afHints();

  // Kerntemperatur (Dez. 2026, 100er-Liste C22): beim letzten Brat-/Grill-/Backschritt einer Fleisch- oder Fischsorte ein Richtwert.
  // Schmoren/Köcheln entscheidet die Zeit, dort kein Hinweis. coreAt: Original-Schrittnummer → Text (auch für den Kochmodus).
  const CORE = [
    { re: /(hähnchen|huhn|chicken|pute|geflügel|wings|tenders)/i, cat: /Hähnchen/, txt: "74 °C im Kern (Geflügel, ganz durchgegart)" },
    { re: /(entenbrust|\bente\b)/i, cat: /Ente/, txt: "56–58 °C im Kern (Entenbrust rosa)" },
    { re: /(burger|patt(y|ies)|frikadelle|köfte|bällchen|smash)/i, cat: null, txt: "71 °C im Kern (Hackfleisch, durchgegart)" },
    { re: /(schweinefilet|schweinelende|filet vom schwein|kotelett|lummer)/i, cat: null, txt: "63 °C im Kern (Schwein, zartrosa)" },
    { re: /(steak|entrec|rib-?eye|rinderfilet|hüftsteak|rumpsteak|flank)/i, cat: null, txt: "54–56 °C im Kern (Rind medium)" },
    { re: /\blachs/i, cat: null, txt: "45–50 °C im Kern (Lachs glasig)" },
    { re: /(kabeljau|seelachs|pangasius|fischfilet|dorsch|\bfisch\b)/i, cat: /Fisch/, txt: "55 °C im Kern (Fisch)" }
  ];
  const COOKV = /(anbraten|braten|brät|grillen|garen|gegart|backen|frittier|ausbacken|rösten|scharf an)/i;
  const NOCORE = /(schmor|köcheln|simmer|in die soße|in der soße|zurück in|marinier|einlegen|würzen und|kühl|ruhen lassen)/i;
  let coreAt = {};
  function coreHints(){
    coreAt = {};
    document.querySelectorAll(".recipeBody ol li .coreHint").forEach((n)=> n.parentNode.removeChild(n));
    if(curVar()?.veg) return;
    const cats = [data.category, ...(data.categories || [])].join("|");
    if(/Schmorgerichte|Suppen & Eintöpfe|Süßes & Backen|Saucen & Basics/.test(cats)) return;
    const lis = [...document.querySelectorAll(".recipeBody ol li")];
    for(const c of CORE){
      let last = -1, known = false;
      lis.forEach((li, i)=>{
        const c2 = li.cloneNode(true);
        c2.querySelectorAll(".twNote, .afHint, .stepHead, .coreHint, .stepDur").forEach((n)=> n.parentNode.removeChild(n));
        const t = c2.textContent;
        // Fleisch und Garen müssen im selben Satz stehen („Spinat garen. Hähnchen-Pfanne auf den Reis“ zählt nicht).
        const hit = t.split(/[.!?;:]\s+/).some((x)=>{
          const meat = c.re.test(x) || (c.cat && c.cat.test(data.category || "") && /\bfleisch\b/i.test(x));
          return meat && COOKV.test(x) && !NOCORE.test(x) && !/abtropfen/i.test(x);
        });
        if(hit) last = i;
        if(/kerntemperatur/i.test(t) && c.re.test(t)) known = true;
      });
      if(known || last < 0 || coreAt[last]) continue;
      coreAt[last] = c.txt;
      const sp = document.createElement("span"); sp.className = "coreHint"; sp.textContent = "Kerntemperatur: " + c.txt;
      lis[last].appendChild(sp);
    }
  }
  try{ coreHints(); }catch{}
  $("#afChips")?.addEventListener("click", (e)=>{
    const b = e.target.closest("[data-af]"); if(!b) return;
    afActive = b.dataset.af === "1";
    const all = { ...(ls.get(AF_USE, {}) || {}) };
    if(afActive) delete all[data.id]; else all[data.id] = "0";
    ls.set(AF_USE, all);
    applyAf(); applySide(side ? side.key : "");
    paintAf(); paintSide(); renderIngredients(); paintNutri();
    try{ paintStepTweaks(); renderSubs(); prepData = null; }catch{}
    $("#afChips")?.querySelector('[aria-checked="true"]')?.focus();
    lightTap();
  });
  $("#varChips")?.addEventListener("click", (e)=>{
    const b = e.target.closest("[data-var]"); if(!b) return;
    varIdx = Number(b.dataset.var) || 0;
    const all = { ...(ls.get(VAR_KEY, {}) || {}) };
    if(varIdx) all[data.id] = varIdx; else delete all[data.id];
    ls.set(VAR_KEY, all);
    applyAf(); applySide(side ? side.key : "");
    paintAf(); paintVar(); paintSide(); renderIngredients(); paintNutri();
    try{ paintStepTweaks(); renderSubs(); prepData = null; }catch{}
    $("#varChips")?.querySelector('[aria-checked="true"]')?.focus();
    lightTap();
  });
  $("#varChips")?.addEventListener("keydown", (e)=>{
    if(!/^Arrow(Left|Right|Up|Down)$/.test(e.key)) return;
    const bs = [...$("#varChips").querySelectorAll("[data-var]")], i = bs.indexOf(document.activeElement); if(i < 0) return;
    e.preventDefault(); bs[(i + (/Left|Up/.test(e.key) ? bs.length - 1 : 1)) % bs.length].click();
  });
  $("#afChips")?.addEventListener("keydown", (e)=>{
    if(!/^Arrow(Left|Right|Up|Down)$/.test(e.key)) return;
    const bs = [...$("#afChips").querySelectorAll("[data-af]")], i = bs.indexOf(document.activeElement); if(i < 0) return;
    e.preventDefault(); bs[(i + 1) % bs.length].click();
  });
  function paintSide(){
    const row = $("#sideRow"); if(row) row.hidden = !sides.length;
    const chips = $("#sideChips");
    if(chips) chips.innerHTML = [{ key: "", name: "Ohne" }].concat(sides).map((s)=>{
      const on = (side ? side.key : "") === s.key;
      return `<button type="button" class="sideChip pressable" role="radio" aria-checked="${on}" tabindex="${on ? 0 : -1}" data-side="${escS(s.key)}">${escS(s.name)}</button>`;
    }).join("");
    let box = $("#sideSteps");
    const ol = document.querySelector(".recipeBody > ol");
    if(!box && ol && sides.length){ box = document.createElement("section"); box.id = "sideSteps"; box.className = "sideSteps"; box.setAttribute("aria-labelledby", "sideStepsTitle"); ol.after(box); }
    if(box){
      box.hidden = !side;
      box.innerHTML = side ? `<h3 class="sideStepsTitle" id="sideStepsTitle">Dazu: ${escS(side.name)}${side.time ? ` <span class="sideStepsTime">${escS(side.time)}</span>` : ""}</h3>
        <div role="list">${(side.steps || []).map((t)=> `<p class="sideStep" role="listitem">${escS(t)}</p>`).join("")}</div>` : "";
    }
  }
  paintSide();
  $("#sideChips")?.addEventListener("click", (e)=>{
    const b = e.target.closest("[data-side]"); if(!b) return;
    const all = { ...(ls.get(SIDE_KEY, {}) || {}) };
    if(b.dataset.side) all[data.id] = b.dataset.side; else delete all[data.id];
    ls.set(SIDE_KEY, all);
    applySide(b.dataset.side);
    paintSide(); renderIngredients(); paintNutri();
    try{ renderSubs(); prepData = null; }catch{}
    $("#sideChips")?.querySelector('[aria-checked="true"]')?.focus();
    lightTap();
  });
  $("#sideChips")?.addEventListener("keydown", (e)=>{
    if(!/^Arrow(Left|Right|Up|Down)$/.test(e.key)) return;
    const bs = [...$("#sideChips").querySelectorAll("[data-side]")], i = bs.indexOf(document.activeElement); if(i < 0) return;
    e.preventDefault(); bs[(i + (/Right|Down/.test(e.key) ? 1 : bs.length - 1)) % bs.length].click();
  });
  function scaledIngredients(){
    const factor = currentServings() / baseServings * formFactor();
    let ings = Array.isArray(data.ingredients) ? data.ingredients : [];
    // Fallback: allow recipes that keep ingredients in markdown body.
    if(!ings.length) ings = parseIngredientsFromBody();

    return ings.map((i,idx)=>{
      const sec = U.sectionOf(i);
      if(sec) return { idx, section: sec };
      const q = num(i.qty);
      return {
        idx,
        item: String(i.item || '').trim(),
        unit: String(i.unit || ''),
        qty: (q === null ? i.qty : q * factor)
      };
    });
  }
  
const ingCheckKey = `kochbuch.ingchecks.${data.id}`;
function getIngChecks(){ return ls.get(ingCheckKey, {}); }
function setIngChecks(v){ ls.set(ingCheckKey, v); }


// Ohne Menge („Salz“) wie „n. B.“ anzeigen – außer der Name sagt es schon („nach Geschmack Salz“, „zum Garnieren“)
function noQty(it){ return /\b(nach|zum|zur|für)\b/i.test(String(it.item || "")) ? "" : "nach Bedarf"; }

// Ersatz (Dez. 2026): unter den Zutaten und im Zutaten-Reiter des Kochmodus „Fehlt etwas?“ – je Zutat ein Ersatz aus `U.subFor()`
function renderSubs(){
  if(!U.subFor) return;
  const seen = new Set(), rows = [];
  for(const it of scaledIngredients()){
    if(it.section) continue;
    // eigene Ersatz-Tipps des Rezepts (Front Matter `subs: [{ for, tip }]`, z. B. die HelloFresh-Zutaten) vor den allgemeinen
    const own = (Array.isArray(data.subs) ? data.subs : []).find((s)=> s && s.for && String(it.item).toLowerCase().includes(String(s.for).toLowerCase()));
    const tip = (own && own.tip) || U.subFor(it.item), k = U.shopName(it.item).toLowerCase();
    if(!tip || seen.has(k)) continue; seen.add(k);
    rows.push(`<li><span class="subName">${escH(U.shopName(it.item))}</span><span class="subTip">${escH(tip)}</span></li>`);
  }
  ["#subBox", "#cookSubBox"].forEach((sel)=>{
    const box = document.querySelector(sel); if(!box) return;
    box.hidden = !rows.length;
    box.querySelector(".subList").innerHTML = rows.join("");
    box.querySelector(".subCount").textContent = `Ersatz für ${rows.length} ${rows.length === 1 ? "Zutat" : "Zutaten"}`;
  });
}
const escH = (x)=> String(x ?? "").replace(/[&<>"']/g, (m)=> ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
// Teilmengen im Schritt (Dez. 2026, 100er-Liste C24): „die Hälfte der Butter“ → „die Hälfte der Butter (50 g)“, passend zu den Portionen.
// Nur wenn genau eine Zutat mit Zahl passt; „restlich“ bleibt ohne (hängt davon ab, was vorher verbraucht wurde).
const PART_FR = { "hälfte": 1 / 2, "drittel": 1 / 3, "zwei drittel": 2 / 3, "viertel": 1 / 4, "drei viertel": 3 / 4 };
const PART_RE = /((?:[Zz]wei |[Dd]rei )?(?:Hälfte|Drittel|Viertel))\s+(?:des|der|vom|von der|von dem)\s+((?:[a-zäöüß-]+\s+)?[A-ZÄÖÜ][\wäöüßÄÖÜ-]*)/g;
function partFor(frac, words){
  const all = scaledIngredients().filter((i)=> !i.section && typeof i.qty === "number" && i.qty > 0);
  const w = words.trim().split(/\s+/).pop().toLowerCase().replace(/-/g, " ");
  const stems = [w, w.replace(/es$/, ""), w.replace(/s$/, ""), w.replace(/n$/, "")].filter((x)=> x.length >= 3);
  const hits = all.filter((i)=>{ const n = i.item.toLowerCase().replace(/-/g, " "); return stems.some((st)=> new RegExp("(^|[\\s(-])" + st.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).test(n)); });
  if(hits.length !== 1) return "";
  const i = hits[0], unit = U.normUnit(i.unit || ""), conv = U.autoConvert(i.qty * frac, unit);
  const q = U.roundSmart(conv.qty, conv.unit); if(!q) return "";
  return `${q} ${conv.unit || "Stück"}`;
}
function paintParts(){
  document.querySelectorAll(".recipeBody > ol > li").forEach((li)=>{
    li.querySelectorAll(".partQty").forEach((n)=> n.remove());
    const walk = document.createTreeWalker(li, NodeFilter.SHOW_TEXT, { acceptNode: (n)=> n.parentElement.closest(".twNote, .afHint, .stepHead, .coreHint, .stepDur") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    const nodes = []; while(walk.nextNode()) nodes.push(walk.currentNode);
    nodes.forEach((t)=>{
      const txt = t.nodeValue; PART_RE.lastIndex = 0; let m, last = 0; const frag = document.createDocumentFragment(); let any = false;
      while((m = PART_RE.exec(txt))){
        const frac = PART_FR[m[1].toLowerCase()]; const q = frac ? partFor(frac, m[2]) : ""; if(!q) continue;
        if(/^\s*\(/.test(txt.slice(m.index + m[0].length))) continue;   // steht schon eine Angabe dahinter
        const end = m.index + m[0].length;
        frag.appendChild(document.createTextNode(txt.slice(last, end)));
        const sp = document.createElement("span"); sp.className = "partQty"; sp.textContent = ` (${q})`; frag.appendChild(sp);
        last = end; any = true;
      }
      if(!any) return;
      frag.appendChild(document.createTextNode(txt.slice(last)));
      t.parentNode.replaceChild(frag, t);
    });
  });
}
function renderIngredients(){
  try{ paintParts(); }catch{}
  if(!listEl) return;
  const all = scaledIngredients();
  const checks = getIngChecks(); // { [idx]: true }
  // Zwischenüberschriften: je Abschnitt eine eigene Gruppe mit Überschrift
  const groups = [];
  for(const it of all){
    if(it.section) groups.push({ title: it.section, items: [] });
    else { if(!groups.length) groups.push({ title: "", items: [] }); groups[groups.length-1].items.push(it); }
  }
  // 50er-Liste 3 Nr. 5: „Nach Laden sortieren“ – Abteilungen in der eigenen Laden-Reihenfolge (shopping.js, nur bei Bedarf geladen)
  const SH = window.KOCHBUCH_SHOP;
  if(ingByShop() && SH && SH.SECTIONS){
    let order = []; try{ order = JSON.parse(localStorage.getItem("kochbuch.ui.shopOrder") || "[]") || []; }catch{}
    order = [...order.filter((x)=> SH.SECTIONS.includes(x)), ...SH.SECTIONS.filter((x)=> !order.includes(x))];
    const by = new Map();
    for(const it of all){ if(it.section) continue; const sec = SH.sectionOf(U.shopName ? U.shopName(it.item || "") : it.item); if(!by.has(sec)) by.set(sec, []); by.get(sec).push(it); }
    groups.length = 0;
    for(const sec of [...order, ...[...by.keys()].filter((k)=> !order.includes(k))]) if(by.has(sec)) groups.push({ title: sec, items: by.get(sec) });
  }
  const sectioned = groups.some(g=>g.title);
  listEl.closest('#ingredientsGroup')?.classList.toggle('hasSections', sectioned);
  if(!sectioned){ renderGroup(listEl, groups[0] ? groups[0].items : [], checks); return; }
  listEl.innerHTML = "";
  for(const g of groups){
    if(g.title){
      const h = document.createElement('div');
      h.className = 'ingSection'; h.textContent = g.title;
      listEl.appendChild(h);
    }
    const box = document.createElement('div');
    box.className = 'listGroup ingSectionGroup';
    listEl.appendChild(box);
    renderGroup(box, g.items, checks);
  }
}
// C13/C14/C20 (Dez. 2026): leise Hinweise unter der Zutat – im Vorrat, im Gewürzschrank, schon auf der Einkaufsliste, Stückgewicht
function ingTags(it){
  const out = [];
  try{
    const k = U.nameKey(U.shopName(it.item));
    const qn = num(it.qty), unit = U.normUnit(it.unit || "");
    if(qn !== null && !unit && window.KOCHBUCH_NUTRI?.pieceGrams){ const g = window.KOCHBUCH_NUTRI.pieceGrams(it.item); if(g >= 20) out.push(`≈ ${Math.round(qn * g / 10) * 10} g`); }
    if(U.pantry && U.pantry.get()[k]) out.push("im Vorrat");
    else if(U.spices && U.spices.has(it.item)) out.push("im Gewürzschrank");
    const shop = JSON.parse(localStorage.getItem("kochbuch.shopping") || "[]");
    if(Array.isArray(shop) && shop.some((x)=> x && x.item && !x.checked && U.nameKey(U.shopName(x.item)) === k)) out.push("auf der Liste");
  }catch{}
  return out;
}
function ingByShop(){ try{ return localStorage.getItem("kochbuch.ui.ingByShop") === "1"; }catch{ return false; } }
function renderGroup(container, items, checks){
  U.renderToggleList(container, items, {
    emptyText: "Keine Zutaten.",
    getId: (it)=>String(it.idx),
    // Klammerzusatz am Ende („Currypulver (nach Geschmack mehr)“) leise in der zweiten Zeile statt mitten im Namen umbrochen (Dez. 2026)
    getLabel: (it)=> String(it.item).replace(/\s*\(([^()]+)\)\s*$/, "") || it.item,
    getSub: (it)=>{
      const t = tweakOf("i" + it.idx), m = String(it.item).match(/\s*\(([^()]+)\)\s*$/);
      return [m && String(it.item).replace(m[0], "") ? m[1] : "", ...ingTags(it), t ? `Bei mir: ${t}` : ""].filter(Boolean).join(" · ");
    },
    getRightText: (it)=>{
      const unit = U.normUnit(it.unit||"");
      const qn = num(it.qty);
      if(qn !== null){
        const conv = U.autoConvert(qn, unit);
        return `${U.roundSmart(conv.qty, conv.unit)} ${conv.unit}`.trim();
      }
      // „n. B.“ ausgeschrieben (wurde in der Kritik als unverständliche Abkürzung genannt)
      return `${String(it.qty||"").trim().replace(/^n\.?\s*b\.?$/i, "nach Bedarf")} ${unit}`.trim() || noQty(it);
    },
    isChecked: (it)=>!!checks[it.idx],
    onToggle: (it, _idx, now)=>{
      const c = getIngChecks();
      if(now) c[it.idx] = true; else delete c[it.idx];
      setIngChecks(c);
      lightTap();
      renderIngredients();
    }
  });
}


  const ingBase = $("#ingBase");
  function showBase(){
    if(!ingBase) return;
    const f = formFactor() !== 1;
    ingBase.hidden = currentServings() === baseServings && !f;
    ingBase.innerHTML = `Originalrezept: ${baseServings} Portionen${f ? `, Form ${escH(formName(baseForm))}` : ""}`;
    const h = scaleHint(currentServings() / baseServings);
    if(h){ const sp = document.createElement("span"); sp.className = "scaleHint"; sp.textContent = h; ingBase.appendChild(sp); }
  }
  // Hochrechnen (Dez. 2026, 100er-Liste C26): ab doppelter bzw. bis halber Menge ein Satz, was sich außer den Mengen ändert
  function scaleHint(k){
    if(data.form || (k < 1.75 && k > 0.6)) return "";
    const cats = [data.category, ...(data.categories || [])].join("|");
    const all = [...document.querySelectorAll(".recipeBody ol li")].map((li)=> li.textContent).join(" ").toLowerCase();
    const up = k >= 1.75;
    if(/Süßes & Backen|Pizza & Brot/.test(cats)) return up ? "Mehr Teig: auf mehrere Bleche oder nacheinander backen – Backzeit am Ende prüfen." : "Weniger Teig: Backzeit wird kürzer – etwas früher nachsehen.";
    if(/frittier/.test(all)) return up ? "Portionsweise frittieren, sonst kühlt das Öl ab und es wird nicht knusprig." : "Kleinerer Topf reicht – das Öl muss trotzdem tief genug sein.";
    if(/Schmorgerichte|Suppen & Eintöpfe/.test(cats) || (/schmor/.test(all) && U.timeParts(data.time).active >= 90)) return up ? "Größerer Topf/Bräter – die Schmorzeit bleibt etwa gleich, das Aufkochen dauert länger." : "Kleinerer Topf, sonst verkocht die Flüssigkeit zu schnell – Deckel drauf.";
    const cnt = (re)=> (all.match(re) || []).length;
    const oven = cnt(/\b(back)?ofen\b|\bblech/g), pan = cnt(/braten|pfanne|\bwok\b/g);
    if(oven && oven >= pan) return up ? "Auf zwei Bleche verteilen (Umluft) – im Ofen ca. 10–15 % länger." : "Garzeit im Ofen wird etwas kürzer – früher nachsehen.";
    if(pan) return up ? "In der Pfanne portionsweise anbraten – zu voll wird es gekocht statt gebraten. Gewürze erst ¾, dann abschmecken." : "Kleinere Pfanne nehmen, sonst verbrennt die Soße am Rand.";
    return up ? "Größeren Topf nehmen; Gewürze erst ¾, dann abschmecken." : "";
  }
  function setServings(v){
    const prev = currentServings();
    const n = Math.max(1, Math.min(999, Math.round(Number(v) || baseServings)));
    if(servingsInput) servingsInput.value = String(n);
    rememberServings(n);
    renderIngredients();
    showBase();
    if(n !== prev){
      lightTap();
      UI.roll?.(servingsInput, n - prev);
    }
  }

  servingsInput?.addEventListener("input", ()=>{ renderIngredients(); showBase(); });
  // Zahlenrad (Dez. 2026, 50er-Liste Nr. 18): auf Touch-Geräten liegt über der Zahl eine unsichtbare Auswahl – Antippen öffnet das
  // Rad des Systems (iOS), statt die Tastatur. Am Rechner bleibt das Eingabefeld.
  if(servingsInput && matchMedia("(pointer: coarse)").matches){
    const wheel = document.createElement("select");
    wheel.className = "servWheel"; wheel.setAttribute("aria-label", "Portionen wählen");
    const fill = ()=>{ const cur = currentServings(), max = Math.max(24, cur, baseServings * 3);
      wheel.innerHTML = Array.from({ length: max }, (_, i)=> `<option value="${i + 1}"${i + 1 === cur ? " selected" : ""}>${i + 1}</option>`).join(""); };
    fill();
    wheel.addEventListener("focus", fill);
    wheel.addEventListener("change", ()=> setServings(Number(wheel.value)));
    servingsInput.closest(".portionValue")?.append(wheel);
    servingsInput.tabIndex = -1; servingsInput.setAttribute("aria-hidden", "true");
  }
  servingsInput?.addEventListener("blur", ()=>{ setServings(currentServings()); });
  servingsPlus?.addEventListener("click", ()=> setServings(currentServings() + 1));
  servingsMinus?.addEventListener("click", ()=> setServings(currentServings() - 1));
  // 50er-Liste 3 Nr. 2: ½× · 1× · 2× neben den Portionen
  const servQuick = $("#servQuick");
  const paintServQ = ()=> servQuick?.querySelectorAll("[data-f]").forEach((b)=>{ const on = Math.max(1, Math.round(baseServings * Number(b.dataset.f))) === currentServings(); b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
  servQuick?.addEventListener("click", (e)=>{ const b = e.target.closest("[data-f]"); if(!b) return; setServings(Math.max(1, Math.round(baseServings * Number(b.dataset.f)))); paintServQ(); });
  servingsInput?.addEventListener("change", paintServQ); servingsPlus?.addEventListener("click", paintServQ); servingsMinus?.addEventListener("click", paintServQ);
  servingsInput?.addEventListener("input", paintServQ);
  paintServQ();
  // 50er-Liste 3 Nr. 5: Zutaten nach Laden sortieren (`kochbuch.ui.ingByShop`, pro Gerät)
  const ingSort = $("#ingSort");
  function loadShop(){
    if(window.KOCHBUCH_SHOP) return Promise.resolve();
    return new Promise((res)=>{ const sc = document.createElement("script"); sc.src = "/assets/shopping.js?v=" + (window.KOCHBUCH_VER || ""); sc.onload = sc.onerror = ()=> res(); document.head.appendChild(sc); });
  }
  const paintSort = ()=>{ if(!ingSort) return; const on = ingByShop(); ingSort.setAttribute("aria-pressed", String(on)); ingSort.textContent = on ? "Wie im Rezept ordnen" : "Nach Laden sortieren"; };
  ingSort?.addEventListener("click", ()=>{
    const on = !ingByShop();
    try{ on ? localStorage.setItem("kochbuch.ui.ingByShop", "1") : localStorage.removeItem("kochbuch.ui.ingByShop"); }catch{}
    (on ? loadShop() : Promise.resolve()).then(()=>{ renderIngredients(); paintSort(); lightTap(); });
  });
  paintSort();
  if(ingByShop()) loadShop().then(()=> renderIngredients());
  renderSubs();
  showBase();

  // „Ich habe noch …“ (Dez. 2026): Menge einer Zutat eingeben → Portionen so, dass sie reicht (z. B. 700 g Hack statt 500 g)
  const haveBox = $("#haveBox"), haveSel = $("#haveSel"), haveQty = $("#haveQty"), haveUnit = $("#haveUnit");
  const haveList = (Array.isArray(data.ingredients) ? data.ingredients : []).map((i, idx)=> ({ i, idx, q: num(i && i.qty) }))
    .filter((x)=> x.i && x.i.item && x.q > 0 && /^(|g|kg|ml|l|stück|stk\.?|zehen?|dosen?|becher|packung(en)?|bund)$/i.test(String(x.i.unit || "").trim()));
  if(haveBox && haveList.length){
    haveSel.innerHTML = haveList.map((x, n)=> `<option value="${n}">${escH(String(x.i.item).split(/,|\(/)[0].trim())}</option>`).join("");
    const showUnit = ()=>{ const x = haveList[Number(haveSel.value) || 0]; haveUnit.textContent = String(x.i.unit || "Stück"); };
    showUnit(); haveSel.addEventListener("change", showUnit);
    haveBox.hidden = false;
    const goHave = ()=>{
      const x = haveList[Number(haveSel.value) || 0], have = num(haveQty.value);
      if(!(have > 0)){ haveQty.focus(); return; }
      const n = Math.max(1, Math.floor(baseServings * have / x.q / formFactor() + 0.15));
      setServings(n);
      UI.toast?.(`${have} ${x.i.unit || ""} reichen für ${n} ${n === 1 ? "Portion" : "Portionen"}`.replace(/\s+/g, " "));
    };
    $("#haveGo")?.addEventListener("click", goHave);
    haveQty.addEventListener("keydown", (e)=>{ if(e.key === "Enter"){ e.preventDefault(); goHave(); } });
  }

  // Nährwerte ungefähr (nutrition.js): je Portion, aus den Originalmengen
  const nutriLine = $("#nutriLine");
  function paintNutri(){
    if(!nutriLine) return;
    // dazu der ungefähre Preis je Portion (KOCHBUCH_UTILS.price, Supermarkt-Durchschnitt)
    const nv = window.KOCHBUCH_NUTRI ? window.KOCHBUCH_NUTRI(data.ingredients, baseServings) : null;
    const items = (Array.isArray(data.ingredients) ? data.ingredients : []).filter((i)=> i && i.item).map((i)=> ({ qty: num(i.qty), unit: i.unit || "", item: i.item }));
    const sum = U.price ? U.price.total(items) : 0;
    const eur = sum ? (sum / baseServings).toFixed(2).replace(".", ",") : "";
    const parts = [nv ? `${nv.kcal}\u00a0kcal · ${nv.protein}\u00a0g Eiweiß` : "", eur ? `ca.\u00a0${eur}\u00a0€` : ""].filter(Boolean);
    // Standard-Look (Dez. 2026, 50er-Liste Nr. 1): drei Kacheln kcal · Eiweiß · Preis; Skins zeigen weiter die Textzeile (.ntText)
    const tile = (v, l)=> `<span class="ntTile"><b>${escS(v)}</b><small>${escS(l)}</small></span>`;
    const tiles = (nv ? tile(String(nv.kcal), "kcal") + tile(`${nv.protein}\u00a0g`, "Eiweiß") : "") + (eur ? tile(`${eur}\u00a0€`, "Preis") : "");
    nutriLine.innerHTML = parts.length ? `<span class="ntText">Pro Portion ungefähr ${escS(parts.join(" · "))}</span><span class="ntTiles" aria-hidden="true"><span class="ntHead">Pro Portion ungefähr</span><span class="ntRow">${tiles}</span></span><svg class="ico nutriChev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>` : ""; nutriLine.hidden = !parts.length;
    nutriLine.setAttribute("aria-label", parts.length ? `Pro Portion ungefähr ${parts.join(", ")} – aufschlüsseln` : "");
  }
  paintNutri();
  // Antippen: welche Zutaten tragen am meisten bei (KOCHBUCH_NUTRI mit why = true liefert [Zutat, g, kcal, Eiweiß] fürs ganze Rezept)
  const nSheet = $("#nutriSheet"), nOv = $("#nutriSheetOverlay");
  function openNutri(){
    if(!nSheet || !window.KOCHBUCH_NUTRI) return;
    const w = window.KOCHBUCH_NUTRI(data.ingredients, baseServings, true), n = baseServings || 1;
    const rows = w.rows.map(([item, g, kc, pr])=> ({ item, g: g / n, kc: kc / n, pr: (pr || 0) / n })).filter((r)=> r.kc >= 1).sort((a, b)=> b.kc - a.kc);
    const total = rows.reduce((a, r)=> a + r.kc, 0), prot = rows.reduce((a, r)=> a + r.pr, 0);
    const top = rows.slice(0, 7), rest = rows.slice(7), max = top[0] ? top[0].kc : 1;
    const short = (t)=> String(t).split(/,|\(/)[0].trim();
    const row = (name, g, kc, pr)=> `<li class="nutriRow"><span class="nutriName">${escS(name)}${g ? `<span class="nutriG"> · ${Math.round(g)} g</span>` : ""}</span><span class="nutriKc num">${Math.round(kc)} kcal</span><span class="nutriPr num">${Math.round(pr)} g Eiweiß</span><span class="nutriBar" style="--w:${Math.max(2, Math.round(kc / max * 100))}%;--s:${Math.max(2, Math.round(kc / max * 100)) / 100}" aria-hidden="true"></span></li>`;
    $("#nutriTotal").textContent = `ca. ${Math.round(total / 10) * 10} kcal · ${Math.round(prot)} g Eiweiß`;
    $("#nutriRows").innerHTML = top.map((r)=> row(short(r.item), r.g, r.kc, r.pr)).join("") + (rest.length ? row(`${rest.length} weitere Zutaten`, 0, rest.reduce((a, r)=> a + r.kc, 0), rest.reduce((a, r)=> a + r.pr, 0)) : "");
    $("#nutriRows").querySelectorAll(".nutriBar").forEach((b, i)=> b.style.setProperty("--i", i));
    nOv?.classList.add("open"); nSheet.classList.add("open"); nSheet.setAttribute("aria-hidden", "false");
  }
  function closeNutri(){ nOv?.classList.remove("open"); nSheet?.classList.remove("open"); nSheet?.setAttribute("aria-hidden", "true"); }
  nutriLine?.addEventListener("click", openNutri);
  $("#nutriSheetClose")?.addEventListener("click", closeNutri); nOv?.addEventListener("click", closeNutri);

  // 1) Schritte auf der Rezeptseite abhaken (antippen); gilt 12 Stunden
  const STEPS_KEY = "kochbuch.ui.stepsDone";
  const stepEls = Array.from(document.querySelectorAll(".recipeBody > ol > li"));
  function doneSteps(){
    const e = (ls.get(STEPS_KEY, {}) || {})[data.id];
    return e && Date.now() - e.t < 12 * 3600e3 ? e.done : [];
  }
  // 50er-Liste 3 Nr. 8: „3 von 7 Schritten“ über der Zubereitung, sobald etwas abgehakt ist
  let stepProg = null;
  if(stepEls.length > 1){ stepProg = document.createElement("p"); stepProg.className = "stepProg"; stepProg.hidden = true; stepEls[0].parentNode.before(stepProg); }
  function renderSteps(){
    const done = new Set(doneSteps());
    stepEls.forEach((li, i)=>{ li.classList.toggle("stepDone", done.has(i)); li.setAttribute("aria-checked", done.has(i) ? "true" : "false"); });
    if(stepProg){ const n = stepEls.filter((_, i)=> done.has(i)).length; stepProg.hidden = !n; stepProg.textContent = n >= stepEls.length ? `Alle ${stepEls.length} Schritte erledigt` : `${n} von ${stepEls.length} Schritten erledigt`; stepProg.style.setProperty("--p", String(n / stepEls.length)); }
  }
  stepEls.forEach((li, i)=>{
    li.setAttribute("role", "checkbox");
    li.tabIndex = 0;
    const toggle = (ev)=>{
      if(ev.target.closest("a, button")) return;
      const all = ls.get(STEPS_KEY, {}) || {};
      const set = new Set(doneSteps());
      set.has(i) ? set.delete(i) : set.add(i);
      if(set.size) all[data.id] = { t: Date.now(), done: [...set] }; else delete all[data.id];
      ls.set(STEPS_KEY, all);
      renderSteps(); lightTap();
    };
    li.addEventListener("click", toggle);
    li.addEventListener("keydown", (ev)=>{ if(ev.key === "Enter" || ev.key === " "){ ev.preventDefault(); toggle(ev); } });
  });
  renderSteps();
  // Eigene Änderungen unter den Schritten (auch im PDF, das den Text der Schritte liest)
  function paintStepTweaks(){
    stepEls.forEach((li, i)=>{
      li.querySelector(".twNote")?.remove();
      const t = tweakOf("s" + i); if(!t) return;
      const p = document.createElement("span"); p.className = "twNote"; p.textContent = ` Bei mir: ${t}`; li.appendChild(p);
    });
  }
  paintStepTweaks();

  // Wünsche (Dez. 2026): kochbuch.wishes = { <rezept>: { by, u } }, im Haushalt geteilt; „Woche füllen“ nimmt Gewünschtes bevorzugt
  const wishBtn = $("#sheetWishBtn");
  // Abstimmen (Dez. 2026, G70): ein Wunsch sammelt Stimmen (`votes`, Namen); wer schon gewünscht hat, nimmt nur die eigene Stimme zurück
  const myName = ()=>{ try{ return (JSON.parse(localStorage.getItem("kochbuch.profile") || "{}").name) || ""; }catch{ return ""; } };
  const voters = (w)=> [...new Set([w && w.by, ...((w && w.votes) || [])].filter(Boolean))];
  function paintWish(){
    if(!wishBtn) return;
    const w = (ls.get("kochbuch.wishes", {}) || {})[data.id], me = myName(), vs = voters(w), mine = !!w && (!me || vs.includes(me));
    wishBtn.setAttribute("aria-checked", mine ? "true" : "false");
    const l = wishBtn.querySelector("[data-label]");
    if(l) l.textContent = mine ? (vs.length > 1 ? `Gewünscht (${vs.length}) – zurücknehmen` : "Gewünscht – zurücknehmen") : w ? `Ich auch (${vs.length + 1})` : "Hätte ich gern";
  }
  wishBtn?.addEventListener("click", ()=>{
    const all = { ...(ls.get("kochbuch.wishes", {}) || {}) }, me = myName(), w = all[data.id];
    let msg;
    if(!w){ all[data.id] = { by: me, u: Date.now() }; msg = "Gewünscht – steht im Wochenplan"; }
    else{
      const vs = voters(w);
      if(!me || vs.includes(me)){
        const rest = vs.filter((x)=> x !== me);
        if(!me || !rest.length){ delete all[data.id]; msg = "Wunsch zurückgenommen"; }
        else { all[data.id] = { ...w, by: rest[0], votes: rest.slice(1) }; msg = "Deine Stimme ist zurückgenommen"; }
      }else{ all[data.id] = { ...w, votes: [...((w.votes) || []), me] }; msg = `Mitgewünscht – ${vs.length + 1} Stimmen`; }
    }
    ls.set("kochbuch.wishes", all); paintWish();
    window.KOCHBUCH_UI?.toast?.(msg);
  });
  paintWish();

  // Änderungsverlauf (Dez. 2026, F63): nur angemeldet; Commits aus /api/history
  const histBtn = $("#sheetHistBtn"), histSheet = $("#histSheet"), histOv = $("#histSheetOverlay"), histList = $("#histList");
  try{ if(histBtn && localStorage.getItem("kochbuch.profile")) histBtn.hidden = false; }catch{}
  function closeHist(){ histOv?.classList.remove("open"); histSheet?.classList.remove("open"); histSheet?.setAttribute("aria-hidden", "true"); }
  histBtn?.addEventListener("click", async ()=>{
    document.getElementById("recipeSheetOverlay")?.classList.remove("open"); const rs = document.getElementById("recipeSheet"); rs?.classList.remove("open"); rs?.setAttribute("aria-hidden", "true");
    histOv?.classList.add("open"); histSheet?.classList.add("open"); histSheet?.setAttribute("aria-hidden", "false");
    histList.innerHTML = `<li class="sub">Wird geladen …</li>`;
    const name = String(data.id || "").replace(/^\/rezepte\//, "").replace(/\/$/, "");
    try{
      const r = await fetch(`/api/history?r=${encodeURIComponent(name)}`, { credentials: "same-origin" });
      const d = await r.json().catch(()=> ({}));
      if(!r.ok) throw new Error(d.error || "Gerade nicht verfügbar");
      const items = d.items || [];
      histList.innerHTML = items.length ? items.map((c)=> `<li class="histRow"><a class="histLink" href="https://github.com/tbsxxl/Kochen/commit/${escS(c.sha)}" target="_blank" rel="noopener"><span class="histDate">${escS(new Date(c.date).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" }))}</span><span class="histMsg">${escS(c.msg)}</span>${c.by ? `<span class="histBy">${escS(c.by)}</span>` : ""}</a></li>`).join("") : `<li class="sub">Noch keine Änderungen gespeichert.</li>`;
    }catch(e){ histList.innerHTML = `<li class="sub">${escS(e.message || "Gerade nicht verfügbar")}</li>`; }
  });
  [$("#histSheetClose"), histOv].forEach((el)=> el?.addEventListener("click", closeHist));

  // Als Video teilen (Dez. 2026, G71): nur wo Canvas-Aufnahme geht; assets/share-video.js lädt erst beim Antippen
  const vidBtn = $("#shareVideoBtn");
  if(vidBtn && window.MediaRecorder && HTMLCanvasElement.prototype.captureStream){
    vidBtn.hidden = false;
    vidBtn.addEventListener("click", ()=>{
      if(window.KOCHBUCH_SHARE_VIDEO) return window.KOCHBUCH_SHARE_VIDEO(vidBtn);
      const sc = document.createElement("script"); sc.src = `/assets/share-video.js?v=${window.KOCHBUCH_VER || ""}`;
      sc.onload = ()=> window.KOCHBUCH_SHARE_VIDEO?.(vidBtn); document.head.appendChild(sc);
    });
  }

  // Sammlungen (Dez. 2026, E51)
  const colSheet = $("#colSheet"), colOv = $("#colSheetOverlay"), colList = $("#colList"), colNew = $("#colNew");
  function paintCols(){
    if(!colList || !U.collections) return;
    const l = U.collections.list();
    colList.innerHTML = l.length ? l.map((c)=>{ const on = c.items.includes(data.id); return `<button type="button" class="sheetRow colRow" role="checkbox" aria-checked="${on}" data-col="${escS(c.id)}"><span class="colBox" aria-hidden="true">${on ? '<svg class="ico" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>' : ""}</span><span>${escS(c.name)}</span><span class="colN">${c.items.length}</span></button>`; }).join("")
      : `<p class="sub">Noch keine Sammlung. Leg unten eine an – z. B. „Weihnachten“ oder „Für Gäste“.</p>`;
  }
  function openCols(){ if(!colSheet) return; document.getElementById("recipeSheetOverlay")?.classList.remove("open"); const rs = document.getElementById("recipeSheet"); rs?.classList.remove("open"); rs?.setAttribute("aria-hidden", "true"); paintCols(); colOv?.classList.add("open"); colSheet.classList.add("open"); colSheet.setAttribute("aria-hidden", "false"); }
  function closeCols(){ colOv?.classList.remove("open"); colSheet?.classList.remove("open"); colSheet?.setAttribute("aria-hidden", "true"); }
  $("#sheetColBtn")?.addEventListener("click", openCols);
  [$("#colSheetClose"), $("#colDone"), colOv].forEach((el)=> el?.addEventListener("click", closeCols));
  colList?.addEventListener("click", (e)=>{ const b = e.target.closest("[data-col]"); if(!b) return; U.collections.toggle(b.dataset.col, data.id); paintCols(); colList.querySelector(`[data-col="${b.dataset.col}"]`)?.focus(); lightTap(); });
  function addCol(){ const n = (colNew?.value || "").trim(); if(!n) return; const id = U.collections.create(n); U.collections.toggle(id, data.id, true); colNew.value = ""; paintCols(); UI.toast?.(`In „${n}“ gespeichert`); }
  $("#colNewBtn")?.addEventListener("click", addCol);
  colNew?.addEventListener("keydown", (e)=>{ if(e.key === "Enter"){ e.preventDefault(); addCol(); } });

  // Freezer
  const freezerKey = "kochbuch.freezer";
  const freezerBtn = null;
  const freezerSheetOpenBtn = $("#sheetFreezerBtn");
  const freezerOverlay = $("#freezerSheetOverlay");
  const freezerSheet = $("#freezerSheet");
  const freezerClose = $("#freezerSheetClose");
  const freezerMinus = $("#freezerMinus");
  const freezerPlus = $("#freezerPlus");
  const freezerCount = $("#freezerCount");
  const freezerHint = $("#freezerHint");
  const freezerRemove = $("#freezerRemove");
  function getFreezer(){ return ls.get(freezerKey, {}); }
  function setFreezer(v){ ls.set(freezerKey, v); if(typeof window.updateFavBadges === "function") window.updateFavBadges(); }
  function freezerEntry(){ const f=getFreezer(); return f[data.id] || null; }
  function renderFreezer(){
    const e = freezerEntry();
    // Update label inside the recipe "Mehr" sheet
    if(freezerSheetOpenBtn){
      freezerSheetOpenBtn.innerHTML = e?.portions
        ? `<span class="rowGlyph" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="width:18px;height:18px" aria-hidden="true"><path d="M12 2v20M3.3 7l17.4 10M20.7 7L3.3 17"/><path d="M9.5 3.5L12 6l2.5-2.5M9.5 20.5L12 18l2.5 2.5M4 10.3l3.4.9-.9-3.4M20 13.7l-3.4-.9.9 3.4M17.5 7.8l-.9 3.4 3.4-.9M6.5 16.2l.9-3.4-3.4.9"/></svg></span><span>Kühltruhe · ${e.portions} Portion${e.portions===1?"":"en"}</span>`
        : `<span class="rowGlyph" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="width:18px;height:18px" aria-hidden="true"><path d="M12 2v20M3.3 7l17.4 10M20.7 7L3.3 17"/><path d="M9.5 3.5L12 6l2.5-2.5M9.5 20.5L12 18l2.5 2.5M4 10.3l3.4.9-.9-3.4M20 13.7l-3.4-.9.9 3.4M17.5 7.8l-.9 3.4 3.4-.9M6.5 16.2l.9-3.4-3.4.9"/></svg></span><span>Kühltruhe</span>`;
    }
  }

  function openFreezerSheet(){
    if(!freezerOverlay || !freezerSheet) return;
    // close recipe sheet if open
    document.getElementById('recipeSheetOverlay')?.classList.remove('open');
    const rs = document.getElementById('recipeSheet');
    rs?.classList.remove('open');
    rs?.setAttribute('aria-hidden','true');
    freezerOverlay.classList.add('open');
    freezerSheet.classList.add('open');
    freezerSheet.setAttribute('aria-hidden','false');
    syncFreezerSheet();
  }
  function closeFreezerSheet(){
    freezerOverlay?.classList.remove('open');
    freezerSheet?.classList.remove('open');
    freezerSheet?.setAttribute('aria-hidden','true');
  }
  function syncFreezerSheet(){
    const e = freezerEntry();
    const p = e?.portions ? Number(e.portions) : 0;
    if(freezerCount) freezerCount.textContent = String(p);
    if(freezerHint) freezerHint.textContent = e ? 'In der Kühltruhe' : 'Nicht in der Kühltruhe';
    freezerMinus && (freezerMinus.disabled = p<=0);
    freezerRemove && (freezerRemove.disabled = !e);
  }
  function setPortions(p){
    const prev = Number(freezerEntry()?.portions || 0);
    const f = getFreezer();
    const n = Math.max(0, Math.min(999, Math.round(Number(p)||0)));
    U.freezer.setCount(data.id, n, f);   // Datum je Portion: neue mit heute, weniger = älteste zuerst
    setFreezer(f);
    renderFreezer();
    syncFreezerSheet();
    if(n !== prev){
      (n > prev ? lightTap : lightTap)();
      pulse(freezerCount);
      pulse(freezerSheetOpenBtn);
    }
  }

  freezerSheetOpenBtn?.addEventListener('click', ()=>{ openFreezerSheet(); });
  freezerOverlay?.addEventListener('click', closeFreezerSheet);
  freezerClose?.addEventListener('click', closeFreezerSheet);
  freezerPlus?.addEventListener('click', ()=>{
    const e=freezerEntry();
    const p = (e?.portions?Number(e.portions):0) + 1;
    setPortions(p);
  });
  freezerMinus?.addEventListener('click', ()=>{
    const e=freezerEntry();
    const p = (e?.portions?Number(e.portions):0) - 1;
    setPortions(p);
  });
  freezerRemove?.addEventListener('click', ()=> setPortions(0));

  // Stats
  const statsKey = "kochbuch.stats";
  const cookedBtn = $("#sheetCookedBtn");
  const undoBtn = $("#undoCookedBtn");
  const favBtn = $("#favQuick");
  const statsLine = $("#statsLine");
  const favPill = $("#favPill");

  function getStats(){ return ls.get(statsKey, {}); }
  function setStats(v){ ls.set(statsKey, v); }
  function getEntry(){
    const all = getStats();
    return all[data.id] || { cookedCount:0, lastCooked:null, history:[], favorite:false };
  }
  function setEntry(e){
    const all = getStats(); all[data.id]=e; setStats(all);
  }
  function fmt(iso){
    if(!iso) return "—";
    const d=new Date(iso);
    if(isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("de-DE");
  }
  function renderStats(){
    const e=getEntry();
    if(favBtn){
      favBtn.classList.toggle("isOn", !!e.favorite);
      favBtn.setAttribute("aria-pressed", String(!!e.favorite));
    }
    if(favPill){
      favPill.hidden = !e.favorite;
    }
    if(statsLine){
      const n = Number(e.cookedCount||0);
      // „n× gekocht“ rollt beim Ändern (Dez. 2026, 50er-Liste Nr. 36)
      const was = Number(statsLine.dataset.n || n); statsLine.dataset.n = String(n);
      if(was !== n) setTimeout(()=> UI.roll?.(statsLine, n - was), 0);
      // Oben in der Infozeile (H77): „3× gekocht · zuletzt am 20.11.2026“
      statsLine.textContent = n > 0
        ? `${Number(n).toLocaleString("de-DE")}× gekocht${e.lastCooked ? ` · zuletzt am ${fmt(e.lastCooked)}` : ''}`
        : '';
      const pill = statsLine.closest("#cookedPill"); if(pill) pill.hidden = n <= 0;
    }
    if(cookedBtn){
      cookedBtn.innerHTML = `<span class="rowGlyph" aria-hidden="true"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span><span>Gekocht${(e.cookedCount||0)>0 ? ` · ${e.cookedCount||0}×` : ''}</span>`;
      cookedBtn.classList.toggle('green', (e.cookedCount||0)>0);
    }
    if(undoBtn) undoBtn.style.opacity = (e.cookedCount||0)>0 ? "1" : ".55";
  }
  favBtn?.addEventListener("click", ()=>{
    const e=getEntry();
    e.favorite=!e.favorite;
    if(e.favorite) e.favoriteAt=new Date().toISOString();
    setEntry(e);
    renderStats(); successTap(); pop(favBtn); pop(favPill); favBtn.classList.toggle("heartPop", !!e.favorite);
    UI.toast?.(e.favorite ? "Zu Favoriten hinzugefügt" : "Aus Favoriten entfernt");
    if(typeof window.updateFavBadges === "function") window.updateFavBadges();
    window.dispatchEvent(new Event("kochbuch:stats"));
  });
  function markCooked(){
    const e=getEntry();
    const now=new Date().toISOString();
    e.cookedCount=(e.cookedCount||0)+1;
    e.lastCooked=now;
    e.history=Array.isArray(e.history)?e.history:[];
    e.history.unshift(now);
    e.history=e.history.slice(0,50);
    setEntry(e);
    try{ const ws = { ...(ls.get("kochbuch.wishes", {}) || {}) }; if(ws[data.id]){ delete ws[data.id]; ls.set("kochbuch.wishes", ws); paintWish(); } }catch{}   // Wunsch erfüllt
    try{ U.pantry?.take(scaledIngredients()); }catch{}   // Vorrat mit Mengen (D36): Verbrauchtes abziehen
    try{ U.fresh?.used(scaledIngredients()); }catch{}   // Frisches verbraucht (D37)
    renderStats();
    flash(statsLine);
    try{ window.KOCHBUCH_LEAVES?.(); }catch{}
  }
  cookedBtn?.addEventListener("click", ()=>{
    markCooked();
    successTap();
    pop(cookedBtn);
  });
  undoBtn?.addEventListener("click", ()=>{
    const e=getEntry();
    if((e.cookedCount||0)<=0) return;
    e.history=Array.isArray(e.history)?e.history:[];
    if(e.history.length) e.history.shift();
    e.cookedCount=Math.max(0,(e.cookedCount||0)-1);
    e.lastCooked=e.history.length?e.history[0]:null;
    setEntry(e);
    renderStats();
    lightTap();
    pop(undoBtn);
    flash(statsLine);
  });

  // Shopping add
  const addBtn = $("#addToShopping");
  // Vorratscheck (Dez. 2026): erst abhaken, was schon da ist – nur der Rest kommt auf die Liste. Grundzutaten (Salz, Pfeffer, Öl,
  // Wasser) und was auf diesem Gerät zweimal als „da“ abgehakt wurde, sind vorab abgehakt (`kochbuch.ui.pantry` = { name: Anzahl }).
  const pantryOverlay = $("#pantrySheetOverlay"), pantrySheet = $("#pantrySheet"), pantryList = $("#pantryList"), pantryAdd = $("#pantryAdd");
  const STAPLE = /^(salz|pfeffer|schwarzer pfeffer|salz und pfeffer|salz & pfeffer|öl|olivenöl|neutrales öl|pflanzenöl|sonnenblumenöl|rapsöl|wasser)$/i;
  const pKey = (i)=> U.shopName(i.item).toLowerCase();
  let pantryHave = new Set();
  function pantryItems(){ return scaledIngredients().filter((i)=> !i.section && String(i.item || "").trim()); }
  function renderPantry(){
    const items = pantryItems();
    U.renderToggleList(pantryList, items, {
      emptyText: "Keine Zutaten.",
      getId: (it)=> String(it.idx), getLabel: (it)=> it.item, getSub: ()=> "",
      getRightText: (it)=> fmtQty(it),
      isChecked: (it)=> pantryHave.has(it.idx),
      onToggle: (it, _i, now)=>{ if(now) pantryHave.add(it.idx); else pantryHave.delete(it.idx); lightTap(); renderPantry(); }
    });
    const need = items.length - items.filter((i)=> pantryHave.has(i.idx)).length;
    pantryAdd.textContent = need ? `${need} ${need === 1 ? "Zutat" : "Zutaten"} auf die Liste` : "Alles da";
  }
  function openPantry(){
    const mem = ls.get("kochbuch.ui.pantry", {});
    pantryHave = new Set(pantryItems().filter((i)=> STAPLE.test(pKey(i)) || (mem[pKey(i)] || 0) >= 2 || U.spices.has(i.item)).map((i)=> i.idx));
    renderPantry();
    pantryOverlay?.classList.add("open"); pantrySheet?.classList.add("open"); pantrySheet?.setAttribute("aria-hidden", "false");
  }
  function closePantry(){ pantryOverlay?.classList.remove("open"); pantrySheet?.classList.remove("open"); pantrySheet?.setAttribute("aria-hidden", "true"); }
  const flyImg = ()=> document.querySelector(".recipeHeroImg")?.currentSrc || data.image || "";
  addBtn?.addEventListener("click", ()=>{ if(pantrySheet) openPantry(); else { U.mergeIntoShopping(scaledIngredients(), data.title || ""); UI.toast?.("Zutaten auf der Einkaufsliste", { label: "Liste öffnen", run: ()=>{ location.href = "/shopping/"; } }); UI.swapIcon?.(addBtn, null, 1800); UI.flyTo?.(addBtn, "/shopping/", flyImg()); } });
  $("#pantrySheetClose")?.addEventListener("click", closePantry);
  pantryOverlay?.addEventListener("click", closePantry);
  pantryAdd?.addEventListener("click", ()=>{
    const items = pantryItems(), need = items.filter((i)=> !pantryHave.has(i.idx));
    const mem = ls.get("kochbuch.ui.pantry", {});
    items.forEach((i)=>{ const k = pKey(i); if(pantryHave.has(i.idx)) mem[k] = (mem[k] || 0) + 1; else if(mem[k]) mem[k] = Math.max(0, mem[k] - 1); });
    ls.set("kochbuch.ui.pantry", mem);
    closePantry();
    const done = need.length ? `${need.length} ${need.length === 1 ? "Zutat" : "Zutaten"} auf der Einkaufsliste` : "Alles da – nichts auf die Liste";
    if(need.length){ U.mergeIntoShopping(need, data.title || "", { keepSpices: true }); successTap(); UI.swapIcon?.(addBtn, null, 1800); setTimeout(()=> UI.flyTo?.(addBtn, "/shopping/", flyImg()), 260); }
    // Gewürzschrank lernt mit (Dez. 2026): Abgehaktes, das in den Schrank gehört, einmal anbieten – je Zutat nur einmal fragen
    const asked = ls.get("kochbuch.ui.spiceAsked", {});
    const cand = items.filter((i)=> pantryHave.has(i.idx) && U.spices.candidate(i.item) && !U.spices.has(i.item) && !asked[U.spices.key(i.item)]);
    if(cand.length){
      cand.forEach((i)=>{ asked[U.spices.key(i.item)] = 1; }); ls.set("kochbuch.ui.spiceAsked", asked);
      const what = cand.length === 1 ? `„${U.shopName(cand[0].item)}“` : `${cand.length} Gewürze & Vorräte`;
      UI.toast?.(`${done}. ${what} im Gewürzschrank merken?`, { label: "Merken", run: ()=>{
        cand.forEach((i)=> U.spices.toggle(i.item, true));
        UI.toast?.(cand.length === 1 ? `${U.shopName(cand[0].item)} ist im Gewürzschrank` : `${cand.length} im Gewürzschrank gemerkt`);
      } });
    }else UI.toast?.(done, need.length ? { label: "Liste öffnen", run: ()=>{ location.href = "/shopping/"; } } : null);
  });

  // Wochenplan: Tag wählen (nächste 10 Tage)
  const planOverlay = $("#planSheetOverlay");
  const planSheet = $("#planSheet");
  const planDays = $("#planDays");
  const WD = ["So","Mo","Di","Mi","Do","Fr","Sa"];
  function dayLabel(d, i){
    if(i === 0) return "Heute";
    if(i === 1) return "Morgen";
    return ["Sonntag","Montag","Dienstag","Mittwoch","Donnerstag","Freitag","Samstag"][d.getDay()];
  }
  // Planen über mehrere Tage: Tage antippen schaltet sie an/aus (Blatt bleibt offen).
  // „Einmal kochen, Reste essen“: der früheste geplante Tag wird gekocht (und eingekauft), die übrigen sind Reste.
  const planLeftover = $("#planLeftover");
  function myDays(plan){
    const todayKey = U.plan.key(new Date());
    return Object.keys(plan).filter(k=> k >= todayKey && (plan[k] || []).some(e=>e.id === data.id)).sort();
  }
  function applyLeftovers(on){
    const plan = U.plan.get();
    const days = myDays(plan);
    days.forEach((k, i)=> (plan[k] || []).forEach(e=>{ if(e.id === data.id){ if(on && i > 0) e.leftover = true; else delete e.leftover; } }));
    U.plan.set(plan);
  }
  function leftoverOn(){ return planLeftover?.getAttribute('aria-checked') === 'true'; }
  // Weiter im Voraus planen (Dez. 2026, Wunsch des Besitzers): erst 14 Tage, „Weitere 2 Wochen“ bis 8 Wochen; ab der zweiten Woche Zwischenzeilen je Woche
  const PLAN_STEP = 14, PLAN_MAX = 56;
  let planRange = PLAN_STEP;
  function renderPlanDays(){
    const plan = U.plan.get();
    const today = new Date(); today.setHours(12,0,0,0);
    const mine = myDays(plan);
    // schon geplante spätere Tage immer zeigen
    const far = mine.length ? Math.round((new Date(mine[mine.length - 1] + "T12:00:00") - today) / 86400000) + 1 : 0;
    if(far > planRange) planRange = Math.min(PLAN_MAX, Math.ceil(far / PLAN_STEP) * PLAN_STEP);
    let html = "";
    for(let i=0;i<planRange;i++){
      const d = new Date(today.getTime() + i*86400000);
      const k = U.plan.key(d);
      if(i >= 7 && d.getDay() === 1) html += `<div class="planWeekHead" aria-hidden="true">Woche ab ${d.getDate()}.${d.getMonth()+1}.</div>`;
      const entries = plan[k] || [];
      const own = entries.find(e=>e.id === data.id);
      const others = entries.length - (own ? 1 : 0);
      const info = own ? (own.leftover ? "Reste" : (mine.length > 1 && leftoverOn() ? "kochen" : "geplant")) : others ? `${others} Gericht${others>1?"e":""}` : "";
      html += `<button class="sheetRow planDay${own ? " isPlanned" : ""}" type="button" data-day="${k}" aria-pressed="${own ? "true" : "false"}">
        <span class="planDayDate"><b>${WD[d.getDay()]}</b>${d.getDate()}.${d.getMonth()+1}.</span>
        <span class="planDayName">${dayLabel(d, i)}</span>
        <span class="planDayInfo">${info}</span>
        <span class="planDayCheck" aria-hidden="true"></span>
      </button>`;
    }
    if(planRange < PLAN_MAX) html += `<button class="planMore pressable" type="button" data-plan-more>Weitere 2 Wochen</button>`;
    if(planDays) planDays.innerHTML = html;
    // Schalter immer sichtbar (kein Springen der Liste beim Antippen), erst ab zwei Tagen bedienbar
    if(planLeftover) planLeftover.disabled = mine.length < 2;
  }
  function openPlanSheet(){
    planRange = PLAN_STEP;
    document.getElementById('recipeSheetOverlay')?.classList.remove('open');
    const rs = document.getElementById('recipeSheet');
    rs?.classList.remove('open'); rs?.setAttribute('aria-hidden','true');
    const plan = U.plan.get();
    const hasLeftover = myDays(plan).some(k=> (plan[k] || []).some(e=>e.id === data.id && e.leftover));
    planLeftover?.setAttribute('aria-checked', String(hasLeftover || (!myDays(plan).length && !!data.mealPrep)));
    renderPlanDays();
    planOverlay?.classList.add('open');
    planSheet?.classList.add('open');
    planSheet?.setAttribute('aria-hidden','false');
  }
  function closePlanSheet(){
    planOverlay?.classList.remove('open');
    planSheet?.classList.remove('open');
    planSheet?.setAttribute('aria-hidden','true');
  }
  $("#planQuick")?.addEventListener('click', openPlanSheet);
  $("#planSheetClose")?.addEventListener('click', closePlanSheet);
  planOverlay?.addEventListener('click', closePlanSheet);
  $("#planDone")?.addEventListener('click', ()=>{
    const n = myDays(U.plan.get()).length;
    closePlanSheet();
    if(n){ UI.swapIcon?.($("#planQuick"), null, 1800); setTimeout(()=> UI.flyTo?.($("#planQuick"), "/wochenplan/", flyImg()), 260); }
    if(n) UI.toast?.(n === 1 ? "Eingeplant" : `An ${n} Tagen eingeplant${leftoverOn() ? " – einmal kochen" : ""}`);
  });
  planLeftover?.addEventListener('click', ()=>{
    planLeftover.setAttribute('aria-checked', String(!leftoverOn()));
    applyLeftovers(leftoverOn()); renderPlanDays(); lightTap();
  });
  planDays?.addEventListener('click', (e)=>{
    if(e.target.closest('[data-plan-more]')){
      const sc = planDays.closest('.planScroll') || planDays, y = sc.scrollTop; planRange = Math.min(PLAN_MAX, planRange + PLAN_STEP); renderPlanDays(); sc.scrollTop = y;
      planDays.querySelectorAll('.planDay')[planRange - PLAN_STEP]?.focus({ preventScroll: true }); lightTap(); return;
    }
    const b = e.target.closest('[data-day]'); if(!b) return;
    const k = b.dataset.day;
    if(b.classList.contains('isPlanned')) U.plan.remove(k, data.id);
    else {
      U.plan.add(k, data.id, currentServings());
      if(side){ const p = U.plan.get(); (p[k] || []).forEach((x)=>{ if(x.id === data.id) x.side = side.key; }); U.plan.set(p); }   // Beilage für den Einkauf aus dem Wochenplan
    }
    applyLeftovers(leftoverOn());
    renderPlanDays();
    successTap();
  });

  // Cooking mode
  const cookingQuick = $("#cookingModeQuick");


const cookOverlay = $("#cookOverlay");
  const cookClose = $("#cookClose");
  const cookTitle = $("#cookTitle");
  const cookStepPill = $("#cookStepPill");
  const cookStepText = $("#cookStepText");
  const cookPrev = $("#cookPrev");
  const cookNext = $("#cookNext");
  const cookTabSteps = $("#cookTabSteps");
  const cookTabIngs = $("#cookTabIngs");
  const cookPanelSteps = $("#cookPanelSteps");
  const cookPanelIngs = $("#cookPanelIngs");
  const cookIngredients = $("#cookIngredients");
  const cookProgressBar = $("#cookProgressBar");
  const cookStepIngs = $("#cookStepIngs");
  const cookStepIngsList = $("#cookStepIngsList");

  // Zutaten, die im aktuellen Schritt vorkommen (einfacher Wortabgleich)
  const STOP = new Set(("oder und mit ohne etwas sehr fein grob klein groß große frisch frische frischer "+
    "dann nach alles alle kurz lang gut bis zum zur vom beim dazu hitze topf pfanne ofen minuten minute "+
    "stunde stunden hälfte teil zugeben geben lassen rühren unter einer eine einen dem den der die das").split(" "));
  // Allgemeine Wörter zählen nur, wenn die Zutat kein eigenes hat – sonst passt „Sriracha Soße“ auf „Dalsoße“
  const GENERIC = new Set(["soße", "sauce", "paste", "pulver"]);
  function ingKeywords(item){
    const head = String(item||"").toLowerCase().replace(/\(.*?\)/g," ").split(",")[0];
    const ws = head.split(/[^a-zäöüß]+/).filter(w=>w.length>=4 && !STOP.has(w));
    const own = ws.filter(w=>!GENERIC.has(w));
    return own.length ? own : ws;
  }
  // „Wasser, für den Reis“ / „Wasser, für die Soße“: nennt der Schritt den Zweck, nur diese Zeile
  function forWhat(item){ const m = String(item||"").toLowerCase().match(/,\s*(?:für|zum|zur)\s+(?:den|die|das|dem)?\s*([a-zäöüß]{3,})/); return m ? m[1] : ""; }
  function ingredientsForStep(text){
    const lower = String(text||"").toLowerCase();
    const tokens = lower.split(/[^a-zäöüß]+/).filter(t=>t.length>=4 && !STOP.has(t));
    const all = scaledIngredients().filter((i)=> !i.section);
    const keysOf = new Map(all.map((i)=> [i, ingKeywords(i.item)]));
    // Ein Wort im Schritt, das eine andere Zutat genauer trifft, zählt nicht für die kürzere („Tomatenmark“ ≠ gehackte Tomaten,
    // „Zwiebelpulver“ ≠ Zwiebel; Dez. 2026, Currywurst)
    // (nur ein Pluralende mehr – „Karotten“ zu „Karotte“ – ist kein anderes Wort)
    const PLURAL = new Set(["n", "e", "en", "s", "er", "es"]);
    const longer = (i, k, t)=> all.some((j)=> j !== i && keysOf.get(j).some((kj)=> kj.length > k.length && kj.includes(k) && t.includes(kj) &&
      !(kj.startsWith(k) && PLURAL.has(kj.slice(k.length)))));
    // umgekehrt: „Zwiebel“ im Schritt ist die Zwiebel, nicht das Zwiebelpulver – wenn es eine Zutat genau dieses Namens gibt. Nur wenn das Wort
    // vorn steht (Zwiebel|pulver, Tomaten|mark); als Grundwort (Voll|milch, Weizen|mehl) bleibt es dieselbe Zutat
    const same = (a, b)=> a === b || (a.startsWith(b) && PLURAL.has(a.slice(b.length))) || (b.startsWith(a) && PLURAL.has(b.slice(a.length)));
    // Grundwort = letztes Wort des Namens („gehackte Tomaten“ → tomaten; „Sweet Chili Soße“ → soße, nicht chili)
    const headWord = (i)=> String(i.item).toLowerCase().replace(/\(.*?\)/g, " ").split(",")[0].split(/[^a-zäöüß]+/).filter(Boolean).pop() || "";
    const exact = (i, k, t)=> k.startsWith(t) && !same(k, t) && all.some((j)=> j !== i && same(headWord(j), t));
    const hits = all.filter(i=>{
      const keys = keysOf.get(i);
      return keys.some(k => tokens.some(t => (t.includes(k) && !longer(i, k, t)) || (k.includes(t) && !exact(i, k, t))));
    });
    const headOf = (i)=> String(i.item).toLowerCase().split(",")[0].trim();
    return hits.filter((i)=>{
      const twins = hits.filter((x)=> headOf(x) === headOf(i) && forWhat(x.item));
      if(twins.length < 2) return true;
      let named = twins.filter((x)=> lower.includes(forWhat(x.item)));
      if(!named.length) named = twins.filter((x)=> x.qty && new RegExp(`(^|[^0-9,])${String(x.qty).replace(".", ",")}\\s*${x.unit || ""}\\b`).test(lower));
      return !named.length || named.includes(i);
    });
  }
  // Grundzutaten, die im Schritt stehen, aber nicht in der Zutatenliste (HelloFresh setzt Salz, Pfeffer, Öl voraus):
  // im Kochmodus unter „Für diesen Schritt“ mit „nach Bedarf“ zeigen; negative idx, damit Durchstreichen auch hier geht
  const BASICS = [["Salz", /(^|[^a-zäöüß])(salz|salzen|salzwasser|gesalzen\w*)([^a-zäöüß]|$)/, (it)=> it.includes("salz")],
    ["Pfeffer", /(^|[^a-zäöüß])(pfeffer|pfeffern)([^a-zäöüß]|$)/, (it)=> it.includes("pfeffer")],
    ["Öl", /(^|[^a-zäöüß])öl([^a-zäöüß]|$)/, (it)=> /öl([^a-zäöüß]|$)/.test(it)]];
  function stepBasics(text){
    const low = String(text || "").toLowerCase();
    const items = scaledIngredients().filter((i)=> !i.section).map((i)=> String(i.item).toLowerCase());
    return BASICS.map(([name, re, has], k)=>{
      if(!re.test(low) || items.some(has)) return null;
      // „2 EL Öl“, „1 Prise Salz“, „eine Prise frisch gemahlenen Pfeffer“: Menge aus dem Schritt
      const w = name.toLowerCase();
      const m = low.match(new RegExp(`(\\d+(?:[.,]\\d+)?|½|eine?n?)\\s+(el|tl|prisen?|schuss|spritzer)\\s+(?:[a-zäöüß]+\\s+){0,2}${w}`));
      const amt = m ? `${/^ein/.test(m[1]) ? "1" : m[1].replace(".", ",")} ${{ el: "EL", tl: "TL", prise: "Prise", prisen: "Prisen", schuss: "Schuss", spritzer: "Spritzer" }[m[2]]}` : "";
      return { idx: -(k + 1), item: name, basic: true, amt };
    }).filter(Boolean);
  }
  const basicQty = (i)=> i.amt || "nach Bedarf";
  // Liegen unter der Leiste „Zurück / Weiter“ noch Zeilen, blendet der Rand weich aus (`.moreBelow`), damit man weiß: weiter scrollen
  function markMoreBelow(){
    const nav = cookOverlay?.querySelector(".cookNav"); if(!nav) return;
    let sc = nav.parentElement;
    while(sc && sc !== cookOverlay && !(sc.scrollHeight > sc.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement;
    const more = !!sc && sc !== cookOverlay && sc.scrollTop + sc.clientHeight < sc.scrollHeight - 12;
    cookOverlay.classList.toggle("moreBelow", more);
  }
  function fmtQty(i){
    const unit = U.normUnit(i.unit||"");
    const qn = num(i.qty);
    if(qn !== null){ const conv = U.autoConvert(qn, unit); return `${U.roundSmart(conv.qty, conv.unit)} ${conv.unit}`.trim(); }
    return `${String(i.qty||"").trim().replace(/^n\.?\s*b\.?$/i, "nach Bedarf")} ${unit}`.trim() || noQty(i);
  }
  const escHtml = (x)=>String(x??"").replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
  // Schon verwendete Zutaten (Dez. 2026, Wunsch des Besitzers): im Schritt („Für diesen Schritt“) und im Zutaten-Reiter antippen =
  // durchstreichen; beide zeigen denselben Stand. Gilt 12 Std je Rezept, nach „Fertig“ zurückgesetzt (`kochbuch.ui.ingUsed`).
  const USED_KEY = "kochbuch.ui.ingUsed";
  function usedSet(){ const e = (ls.get(USED_KEY, {}) || {})[data.id]; return e && Date.now() - e.t < 12 * 3600e3 ? new Set(e.idx || []) : new Set(); }
  function saveUsed(set){ const all = ls.get(USED_KEY, {}) || {}; if(set.size) all[data.id] = { t: Date.now(), idx: [...set] }; else delete all[data.id]; ls.set(USED_KEY, all); }
  function toggleUsed(idx){
    const u = usedSet(), on = !u.has(idx); on ? u.add(idx) : u.delete(idx); saveUsed(u); paintUsed(); lightTap();
    if(on) lastOne(idx);
    // Abschnitt 61: der Strich zeichnet sich von links nach rechts (nur einzeilige Namen, sonst sofort durchgestrichen)
    const h = document.documentElement;
    if(!on || h.classList.contains("skin") || h.classList.contains("retro") || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    document.querySelectorAll(`#cookOverlay [data-used-idx="${idx}"]`).forEach((el)=>{
      const name = el.querySelector(".cookIngName, span"); if(!name || name.getClientRects().length !== 1) return;
      el.classList.remove("strikeNow"); void el.offsetWidth; el.classList.add("strikeNow");
      setTimeout(()=> el.classList.remove("strikeNow"), 420);
    });
  }
  // D30 (Dez. 2026): Zutat aus Vorrat/Gewürzschrank verwendet → „War die letzte“ nimmt sie dort heraus und setzt sie auf die Liste
  function lastOne(idx){
    try{
      const el = document.querySelector(`#cookOverlay [data-used-idx="${idx}"]`); if(!el || !U) return;
      const name = U.shopName((el.querySelector(".cookIngName, span")?.textContent || "").trim()); if(!name) return;
      const pk = U.nameKey(name), inPantry = !!(U.pantry && U.pantry.get()[pk]), inCab = !!(U.spices && U.spices.has(name));
      if(!inPantry && !inCab) return;
      UI.toast?.(`${name} verwendet`, { label: "War die letzte", run: ()=>{
        if(inPantry) U.pantry.remove(pk);
        if(inCab) U.spices.toggle(name, false);
        const l = (()=>{ try{ return JSON.parse(localStorage.getItem("kochbuch.shopping") || "[]") || []; }catch{ return []; } })();
        if(!l.some((x)=> x && !x.checked && U.nameKey(U.shopName(x.item)) === pk)){ l.unshift({ item: name, qty: null, unit: "", checked: false, ...(inCab ? { spice: true } : {}) }); try{ localStorage.setItem("kochbuch.shopping", JSON.stringify(l)); }catch{} }
        UI.toast?.(`${name} steht auf der Einkaufsliste`);
      } });
    }catch{}
  }
  function paintUsed(){
    const u = usedSet();
    document.querySelectorAll("#cookOverlay [data-used-idx]").forEach((el)=>{
      const on = u.has(Number(el.dataset.usedIdx));
      el.classList.toggle("isUsed", on);
      if(el.matches("button")) el.setAttribute("aria-pressed", String(on));
      const cb = el.querySelector(".cookChk"); if(cb) cb.checked = on;
    });
    // 50er-Liste 3 Nr. 14: „3 von 12 verwendet“
    const un = document.getElementById("cookUsedN"), rows = document.querySelectorAll("#cookIngredients .cookIngRow");
    if(un){ const k = [...rows].filter((r)=> r.classList.contains("isUsed")).length; un.textContent = k && rows.length ? `· ${k} von ${rows.length} verwendet` : ""; }
  }

  let steps = [];
  let stepOrig = [];   // je Schritt im Kochmodus die Nummer im Rezept (−1 = Beilage)
  let stepIdx = 0;
  let ckSaid = -1;   // zuletzt angesagter Schritt (I85)
  let wakeLock = null;

  function collectSteps(){
    const body = document.querySelector('.recipeBody');
    if(!body) return [];
    const lis = Array.from(body.querySelectorAll('ol li'));
    // ohne eigene Änderungen (.twNote) – die zeigt der Kochmodus getrennt (#cookTweak)
    const out = lis.map(li=>{ const c = li.cloneNode(true); c.querySelectorAll(".twNote, .afHint, .stepHead, .coreHint, .stepDur").forEach((n)=> n.remove()); return c.textContent.trim(); }).filter(Boolean);
    stepOrig = out.map((_, i)=> i);
    if(out.length && side && (side.steps || []).length){
      // Beilage einreihen: an `sides_at`, sonst vor dem Anrichten, sonst ans Ende
      const at = data.sidesAt > 0 && !side.late ? Math.min(data.sidesAt - 1, out.length)
        : /servier|anricht|verteil|garnier|dazu passt/i.test(out[out.length - 1]) ? out.length - 1 : out.length;
      out.splice(at, 0, ...side.steps); stepOrig.splice(at, 0, ...side.steps.map(()=> -1));
    }
    if(out.length) return out;
    // fallback: paragraphs as steps
    return Array.from(body.querySelectorAll('p'))
      .map(p=>p.textContent.trim())
      .filter(t=>t.length>3)
      .slice(0, 30);
  }

  // Skin „Terminal“: Schritt erscheint Zeichen für Zeichen (Antippen zeigt sofort alles; nicht bei „Bewegung reduzieren“)
  let typeTimer = null;
  function typeStep(el){
    clearInterval(typeTimer);
    if(!document.documentElement.classList.contains('skin-terminal') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = []; for(let n; (n = walker.nextNode());) nodes.push([n, n.textContent]);
    nodes.forEach(([n])=> n.textContent = '');
    el.setAttribute('aria-busy', 'true'); el.classList.add('isTyping');
    let i = 0, pos = 0;
    const finish = ()=>{ clearInterval(typeTimer); nodes.forEach(([n, t])=> n.textContent = t); el.removeAttribute('aria-busy'); el.classList.remove('isTyping'); el.removeEventListener('click', finish, true); };
    el.addEventListener('click', finish, true);
    typeTimer = setInterval(()=>{
      for(let k = 0; k < 3; k++){
        if(i >= nodes.length) return finish();
        const [n, t] = nodes[i];
        n.textContent = t.slice(0, ++pos);
        if(pos >= t.length){ i++; pos = 0; }
      }
    }, 16);
  }

  // ---------- Vorbereiten (Mise en place): Seite vor Schritt 1 ----------
  // Zeigt, was sich vor dem Kochen erledigen lässt (schneiden, abwiegen, Ofen/Wasser anstellen) und was erst später dran ist.
  // Quelle: `prep:` im Front Matter, sonst erkannt aus Schritten und Zutaten (assets/prep.js). Haken gelten 12 Stunden.
  const cookPrep = $("#cookPrep");
  const PREP_KEY = "kochbuch.ui.prepDone";
  let prepMode = false, prepData = null;
  function prepGroups(){
    if(prepData) return prepData;
    const ings = (data.ingredients || []).filter((i)=> i && i.item);
    try{ prepData = window.KOCHBUCH_PREP ? window.KOCHBUCH_PREP.build({ steps, ingredients: ings, prep: data.prep }) : null; }catch{ prepData = null; }
    prepData = prepData || { start: [], tasks: [], later: [] };
    prepData.count = prepData.start.length + prepData.tasks.length + prepData.later.length;
    return prepData;
  }
  const hasPrep = ()=> prepGroups().count > 0;
  function prepDone(){ const e = (ls.get(PREP_KEY, {}) || {})[data.id]; return e && Date.now() - e.t < 12 * 3600e3 ? e.done : []; }
  function renderPrep(){
    if(!cookPrep) return;
    const g = prepGroups(), done = new Set(prepDone());
    const CHECK = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const row = (t, k)=> `<button type="button" class="prepRow${done.has(k) ? " isDone" : ""}" role="checkbox" aria-checked="${done.has(k)}" data-k="${k}"><span class="prepBox">${CHECK}</span><span class="prepText">${escHtml(t.text)}</span></button>`;
    const group = (title, list, pre)=> list.length ? `<div class="prepGroup prepGroup-${pre}"><div class="prepGroupTitle">${title}</div>${list.map((t, i)=> row(t, pre + i)).join("")}</div>` : "";
    const todo = g.start.length + g.tasks.length;
    // Kopf: Titel und Zähler in einer Zeile, kein Erklärtext (die Gruppen sagen, was zu tun ist)
    const nDone = [...done].filter((k)=> k[0] !== "l").length;
    cookPrep.innerHTML = `<div class="prepHead"><h2 class="prepTitle">${document.documentElement.classList.contains("skin-brigade") ? "Mise en place" : "Vorbereiten"}</h2>${todo ? `<span class="prepCount" aria-live="polite">${nDone} von ${todo}</span>` : ""}</div>
      ${group("Zuerst anstellen", g.start, "s")}${group("Schneiden und bereitstellen", g.tasks, "t")}${group("Später", g.later, "l")}
      ${todo && nDone < todo ? `<button type="button" class="prepAll pressable" data-prep-all>Alles schon erledigt</button>` : ""}`;
  }
  cookPrep?.addEventListener("click", (e)=>{
    // 50er-Liste 4 Nr. 11: „Alles schon erledigt“ hakt Zuerst/Schneiden auf einmal ab (Später bleibt)
    if(e.target.closest("[data-prep-all]")){
      const g = prepGroups(), all = ls.get(PREP_KEY, {}) || {}, set = new Set(prepDone());
      g.start.forEach((_, i)=> set.add("s" + i)); g.tasks.forEach((_, i)=> set.add("t" + i));
      all[data.id] = { t: Date.now(), done: [...set] }; ls.set(PREP_KEY, all); saveCookProgress(true); successTap(); renderPrep();
      cookNext?.focus({ preventScroll: true }); return;
    }
    const r = e.target.closest(".prepRow"); if(!r) return;
    const all = ls.get(PREP_KEY, {}) || {}, set = new Set(prepDone());
    const on = !set.has(r.dataset.k);
    on ? set.add(r.dataset.k) : set.delete(r.dataset.k);
    if(on && r.dataset.k[0] === "s" && PREHEAT.test(r.textContent)) preheatTimer();
    all[data.id] = { t: Date.now(), done: [...set] };
    // alte Einträge anderer Rezepte verfallen lassen
    for(const k of Object.keys(all)) if(Date.now() - all[k].t > 12 * 3600e3) delete all[k];
    ls.set(PREP_KEY, all);
    saveCookProgress(true);
    lightTap(); renderPrep();
    cookPrep.querySelector(`[data-k="${r.dataset.k}"]`)?.focus({ preventScroll: true });
  });
  function showPrep(on){
    prepMode = !!on && hasPrep();
    if(cookPrep) cookPrep.hidden = !prepMode;
    ckSyncBar();
    cookOverlay?.classList.toggle("isPrep", prepMode);
    if(prepMode) renderPrep();
    renderCookStep();
  }

  // ---------- Kochmodus im Standard-Look: Überschrift, Schritt-Punkte, großer Timer, Draufsicht, Bon „Jetzt“ ----------
  const ckHead = $("#ckHead"), ckTimer = $("#ckTimer"), ckStage = $("#ckStage"), ckBonWrap = $("#ckBonWrap"), ckBon = $("#ckBon");
  const CS = window.KOCHBUCH_COOKSCENE;
  const ckOn = ()=> !!CS && !document.documentElement.classList.contains("skin") && !document.documentElement.classList.contains("retro");
  let ckInfo = null;
  // Vorheizen (Dez. 2026, 100er-Liste C25): ein Ofen braucht ~12 Min. Im Schritt ohne eigene Zeit gibt es dafür den Timer; wer in
  // „Vorbereiten“ das Vorheizen abhakt, bekommt ihn gleich gestartet (mit „Rückgängig“).
  const PREHEAT = /(back)?ofen[^.]*vorheiz|vorheiz[^.]*(back)?ofen/i;
  function preheatTimer(){
    if(!T || T.list().some((t)=> t.title === (data.title || "") && /Ofen/.test(t.label) && !t.done)) return;
    const id = T.start(12 * 60, "Ofen vorheizen", { title: data.title, url: location.pathname + "?kochen=1", image: data.image });
    UI.toast?.("Timer: Ofen ist in ca. 12 Min heiß", { label: "Rückgängig", run: ()=>{ const t = T.list().find((x)=> x.label === "Ofen vorheizen" && x.title === (data.title || "")); if(t) T.remove(t.id); } });
    return id;
  }
  const mmss = (sec)=>{ sec = Math.max(0, Math.ceil(sec)); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s2 = sec % 60, p = (x)=> String(x).padStart(2, "0"); return h ? `${h}:${p(m)}:${p(s2)}` : `${p(m)}:${p(s2)}`; };
  function ckHide(){ [ckHead, ckTimer, ckStage, ckBonWrap].forEach((el)=>{ if(el) el.hidden = true; }); }
  // C19 (Dez. 2026): Timer tragen den Namen des Schritts („Schritt 4 · Nudeln kochen · 8 Min“) – „Schritt n ·“ bleibt vorn, daran erkennt
  // der Kochmodus seinen Timer (ckStepTimer, „Was jetzt?“)
  function stepTimerLabel(time){
    let head = "";
    try{ head = (ckInfo && ckInfo.title) || (CS ? CS.analyze(steps[stepIdx] || "").title : ""); }catch{}
    head = String(head || "").replace(/[.!]$/, "").trim();
    return head && head.length <= 40 ? `Schritt ${stepIdx + 1} · ${head} · ${time}` : `Schritt ${stepIdx + 1} · ${time}`;
  }
  function ckStepTimer(){
    if(!T) return null;
    const mine = T.list().filter((t)=> t.title === (data.title || ""));
    return mine.find((t)=> String(t.label).startsWith(`Schritt ${stepIdx + 1} ·`))
      || (ckInfo?.time?.label === "Ofen vorheizen" ? mine.find((t)=> t.label === "Ofen vorheizen") : null) || null;
  }
  // Der Timer dieses Schritts steht groß im Schritt – in der Leiste oben nicht noch einmal zeigen (A2, Screenshot des Besitzers)
  function ckSyncBar(){
    const bar = document.getElementById("cookTimers"); if(!bar) return;
    const id = ckTimer && !ckTimer.hidden && cookOverlay?.classList.contains("ckNew") && !prepMode && !cookPanelSteps?.hidden ? ckTimer.dataset.id : "";
    const items = [...bar.querySelectorAll(".cookTimer")];
    items.forEach((el)=> el.hidden = !!id && el.dataset.id === id);
    bar.hidden = !items.some((el)=> !el.hidden);
  }
  function ckRenderTimer(){ ckRenderTimer0(); ckSyncBar(); }
  function ckRenderTimer0(){
    if(!ckTimer) return;
    const tm = ckInfo && ckInfo.time, run = ckStepTimer();
    if(!tm && !run){ ckTimer.hidden = true; ckTimer.innerHTML = ""; delete ckTimer.dataset.state; return; }
    ckTimer.hidden = false;
    // Läuft derselbe Timer weiter, nur Zeit und Linie erneuern – die Knöpfe bleiben stehen, sonst verliert Tastatur/VoiceOver
    // alle 0,5 s den Fokus (cook-timer.js meldet jeden Takt)
    const state = run ? `${run.id}|${run.done ? 1 : 0}` : `go|${tm.secs}`;
    if(run && !run.done && ckTimer.dataset.state === state){
      const o = ckTimer.querySelector(".ckTime"), bar = ckTimer.querySelector(".ckTimerBar");
      if(o) o.textContent = mmss(run.left);
      if(bar) bar.style.transform = `scaleX(${Math.min(1, 1 - run.left / run.total).toFixed(3)})`;
      return;
    }
    if(ckTimer.dataset.state === state) return;   // nichts geändert (z. B. Schritt neu gezeichnet) → Knöpfe behalten
    const wasGo = (ckTimer.dataset.state || "").startsWith("go|");
    ckTimer.dataset.state = state;
    if(run){
      ckTimer.classList.toggle("isDone", !!run.done);
      ckTimer.innerHTML = `<output class="ckTime">${run.done ? "Fertig" : mmss(run.left)}</output>
        <div class="ckTimerBtns">${run.done ? "" : `<button type="button" class="ckTBtn" data-ck="plus">+1 Min</button>`}<button type="button" class="ckTBtn" data-ck="stop">${run.done ? "OK" : "Beenden"}</button></div>
        <span class="ckTimerBar" style="transform:scaleX(${run.done ? 1 : Math.min(1, 1 - run.left / run.total).toFixed(3)})"></span>`;
      // gerade gestartet: die Zahl kommt mit leichtem Heranzoomen herein (Abschnitt 60)
      if(wasGo && !run.done && !matchMedia("(prefers-reduced-motion: reduce)").matches) ckTimer.querySelector(".ckTime")?.animate?.([{ opacity: .3, transform: "scale(.92)" }, { opacity: 1, transform: "none" }], { duration: 320, easing: "cubic-bezier(.23,1,.32,1)" });
      ckTimer.dataset.id = run.id;
    }else{
      ckTimer.classList.remove("isDone");
      ckTimer.innerHTML = `<output class="ckTime">${mmss(tm.secs)}</output><div class="ckTimerBtns"><button type="button" class="ckTBtn primary" data-ck="go">Timer starten</button></div>`;
      delete ckTimer.dataset.id;
    }
  }
  // 50er-Liste 3 Nr. 15: zweimal auf die laufende Zahl tippen = +1 Min (eigenes Doppeltippen – iOS meldet dblclick bei Touch nicht verlässlich)
  let ckTapAt = 0;
  ckTimer?.addEventListener("click", (e)=>{
    if(!e.target.closest(".ckTime") || !ckTimer.dataset.id || ckTimer.classList.contains("isDone")) return;
    const now = Date.now();
    if(now - ckTapAt < 350){ ckTapAt = 0; T.addTime(ckTimer.dataset.id, 60); lightTap(); UI.say?.("Eine Minute mehr"); pop(e.target.closest(".ckTime")); }
    else ckTapAt = now;
  });
  ckTimer?.addEventListener("click", (e)=>{
    const b = e.target.closest("[data-ck]"); if(!b || !T) return;
    if(b.dataset.ck === "go" && ckInfo?.time){ T.start(ckInfo.time.secs, stepTimerLabel(ckInfo.time.label), { title: data.title, url: location.pathname + "?kochen=1", image: data.image }); successTap(); }
    if(b.dataset.ck === "plus" && ckTimer.dataset.id){ T.addTime(ckTimer.dataset.id, 60); lightTap(); }
    if(b.dataset.ck === "stop" && ckTimer.dataset.id){ T.remove(ckTimer.dataset.id); lightTap(); }
    ckRenderTimer();
    // Der gedrückte Knopf kann durch den neuen Zustand ersetzt sein → Fokus auf den neuen Knopf, nicht ins Leere
    if(!b.isConnected) requestAnimationFrame(()=>{ if(!ckTimer.contains(document.activeElement)) ckTimer.querySelector("button")?.focus({ preventScroll: true }); });
  });
  T?.onChange(()=>{ if(cookOverlay?.classList.contains("ckNew") && !prepMode) ckRenderTimer(); });
  // Zutaten eines Schritts ohne Doppelte: nennt der Schritt einen Abschnitt („Marinade“, „Soße“), nur dessen Zutaten
  function ckStepIngs(text){
    const all = scaledIngredients(), low = String(text || "").toLowerCase();
    let sec = "", secOf = new Map();
    all.forEach((i)=>{ if(i.section) sec = String(i.section); else secOf.set(i.idx, sec); });
    let hits = ingredientsForStep(text);
    // Abschnitt im Schritt genannt („Für die Panade …“): nur am Wortanfang – „Gewürze“ nennt nicht „Zum Würzen“
    const words = low.split(/[^a-zäöüß]+/);
    const named = [...new Set([...secOf.values()].filter(Boolean))].filter((n)=> { const w = n.toLowerCase().split(/[^a-zäöüß]+/).filter((x)=> x.length >= 4); return w.some((x)=> { const st = x.slice(0, Math.max(4, x.length - 2)); return words.some((t)=> t.startsWith(st)); }); });
    if(named.length){ const only = hits.filter((i)=> named.includes(secOf.get(i.idx))); if(only.length) hits = only; }
    // „Fleisch zurück in den Bräter“: allgemeines Wort → die Fleisch-Zutat des Rezepts
    if(CS && /\bfleisch\b/i.test(low) && !hits.some((i)=> /^(fleisch|hack|haehnchen|speck)$/.test(CS.iconOf(i.item)))){
      const meat = all.find((i)=> !i.section && /^(fleisch|hack|haehnchen)$/.test(CS.iconOf(i.item)) && !/brühe|fond/i.test(i.item));
      if(meat) hits = [meat, ...hits];
    }
    const seen = new Set();
    return hits.filter((i)=>{ const k = String(i.item).toLowerCase(); if(seen.has(k)) return false; seen.add(k); return true; });
  }
  function ckRender(){
    const text = steps[stepIdx] || "", total = steps.length || 1;
    ckInfo = CS.analyze(text);
    if(!ckInfo.time && PREHEAT.test(text)) ckInfo.time = { secs: 12 * 60, label: "Ofen vorheizen" };
    const hits = [...ckStepIngs(text), ...stepBasics(text)];
    // Gerät: nennt der Schritt keins, arbeitet man im vorigen weiter („in die Form legen“ → „darauf verteilen“ → „kühlen“).
    // Inhalt = was in diesem Gerät seit den letzten Schritten liegt (neueste zuerst), höchstens 7 Zutaten.
    const kinds = []; let lastK = null, lastL = "";
    for(let k = 0; k <= stepIdx; k++){
      const a = k === stepIdx ? ckInfo : CS.analyze(steps[k] || "");
      // schwache Angabe (rühren, erhitzen, braten ohne Gerät) → im vorigen Topf/der vorigen Pfanne weiter; „backen“ nach der Auflaufform bleibt die Form
      // „backen“ ohne Blech nach Pfanne/Topf/Form: dasselbe Gefäß wandert in den Ofen
      const keep = lastK && ((!a.strong && CS.STOVE.has(lastK)) || (a.kind === "tray" && !a.noun && lastK === "dish"));
      if(a.kind && !keep){ lastK = a.kind; lastL = a.gear; }
      kinds.push(lastK);
    }
    const kind = kinds[stepIdx], gearLabel = lastL;
    let shown = hits.slice();
    for(let k = stepIdx - 1; kind && k >= 0 && k >= stepIdx - 4 && kinds[k] === kind && shown.length < 7; k--){
      for(const i of ckStepIngs(steps[k] || "")) if(shown.length < 7 && !shown.some((x)=> x.item === i.item)) shown.push(i);
    }
    // „Soße: …“ – die Zwischenüberschrift steht schon groß darüber
    if(ckInfo.body && ckInfo.body !== text) cookStepText.innerHTML = T ? T.linkify(ckInfo.body) : escHtml(ckInfo.body);
    // A2: Nebensätze („, bis …“) und Klammern treten in Salbei zurück (nur Text außerhalb von Tags)
    cookStepText.innerHTML = cookStepText.innerHTML
      .replace(/(,\s(?:bis|sobald|damit|bevor|nachdem|während|sodass|so dass|ohne|aber nicht)\s[^.<;]*)/g, '<span class="ckSub">$1</span>')
      .replace(/(\([^)<]*\))/g, '<span class="ckSub">$1</span>')
      // C18 (Dez. 2026): Hitze zusätzlich als Herdstufe (von 9) – „mittlere Hitze (Stufe 5–6)“
      .replace(/((?:mittlere[rn]?|mittel)[- ]?bis[- ]?(?:hohe[rn]?|starke[rn]?) (?:Hitze|Temperatur)|(?:niedrige[rn]?|schwache[rn]?|kleine[rn]?|geringe[rn]?) (?:Hitze|Temperatur|Flamme)|(?:mittlere[rn]?|mittel)(?:hohe[rn]?)? (?:Hitze|Temperatur|Flamme)|(?:hohe[rn]?|starke[rn]?|großer?) (?:Hitze|Temperatur|Flamme))/gi, (m)=>{
        const t = m.toLowerCase();
        const st = /bis|mittelhoh/.test(t) ? "6–7" : /niedrig|schwach|klein|gering/.test(t) ? "2–3" : /mittel/.test(t) ? "5–6" : "8–9";
        return `${m} <span class="ckSub ckHeat">(Stufe ${st})</span>`;
      });
    const dots = steps.map((_, i)=> `<button type="button" class="ckDot${i < stepIdx ? " isDone" : ""}" data-step="${i}"${i === stepIdx ? ' aria-current="step"' : ""} aria-label="Schritt ${i + 1}">${i + 1}</button>`).join("");
    ckHead.hidden = false;
    ckHead.innerHTML = `<p class="ckEyebrow">Schritt ${stepIdx + 1} von ${total}</p><div class="ckDots" role="group" aria-label="Schritte">${dots}</div><h2 class="ckTitle" data-n="${stepIdx + 1}">${escHtml(ckInfo.title)}</h2>`;
    ckHead.querySelector('[aria-current="step"]')?.scrollIntoView({ block: "nearest", inline: "center" });
    ckRenderTimer();
    ckStage.hidden = !kind;
    // Zutatenbilder auf Wunsch des Besitzers weggelassen (Nov. 2026) – nur Gerät · Hitze als Zeile; CS.scene() bleibt für später
    ckStage.innerHTML = kind ? `<figcaption class="ckCap"><i aria-hidden="true"></i>${escHtml(gearLabel)}${ckInfo.heat && (CS.HEAT.has(kind) || kind === "dish") ? " · " + escHtml(ckInfo.heat) : ""}</figcaption>` : "";
    const sv = currentServings();
    // Zutaten dieses Schritts als ruhige Liste (wie die Zutatenliste der Rezeptseite); ohne Zutaten keine Karte
    ckBonWrap.hidden = !hits.length;
    ckBon.innerHTML = hits.length ? `<div class="ckBonHead"><span class="ckBonName">Für diesen Schritt</span><span class="ckBonMeta">${sv} ${sv === 1 ? "Portion" : "Portionen"}</span></div>
      <ul class="ckBonRows">${hits.map((i)=> `<li><button type="button" class="ckIngBtn" data-used-idx="${i.idx}" aria-pressed="false"><span>${escHtml(i.item)}</span><span>${escHtml(i.basic ? basicQty(i) : fmtQty(i) || "")}</span></button></li>`).join("")}</ul>` : "";
    paintUsed();
  }
  ckBon?.addEventListener("click", (e)=>{ const b = e.target.closest("[data-used-idx]"); if(b) toggleUsed(Number(b.dataset.usedIdx)); });
  ckHead?.addEventListener("click", (e)=>{
    const d = e.target.closest(".ckDot"); if(!d) return;
    stepIdx = Number(d.dataset.step); renderCookStep(); lightTap();
  });

  // Restzeit (Dez. 2026): aus den Zeiten in den Schritten („ca. 2 Std 30 Min schmoren“), Schritte ohne Angabe ~4 Min; ist die Summe
  // größer als die Zeit des Rezepts (Schritte laufen parallel), wird sie darauf gestaucht. Dazu die nächste Wartezeit (ruhen, marinieren …),
  // damit sie nicht überrascht. Wird alle 30 s neu gerechnet, solange der Kochmodus offen ist.
  const cookEta = $("#cookEta");
  function renderEta(){
    if(!cookEta) return;
    const mins = steps.map((t)=> U.stepMinutes(t));
    if(!steps.length || !mins.some((m)=> m > 0)){ cookEta.hidden = true; return; }
    const est = mins.map((m)=> m || 4), all = est.reduce((a, b)=> a + b, 0);
    const tp = U.timeParts(data.time || ""), cap = (tp.active || 0) + (tp.wait || 0);
    const scale = cap && all > cap ? cap / all : 1;
    const from = prepMode ? 0 : stepIdx;
    const rest = Math.max(1, Math.round(est.slice(from).reduce((a, b)=> a + b, 0) * scale / 5) * 5);
    const end = new Date(Date.now() + rest * 60000);
    const dur = (m)=>{ const h = Math.floor(m / 60), r = m % 60; return h ? `${h} Std${r ? ` ${r} Min` : ""}` : `${r} Min`; };
    const hm = `${String(end.getHours()).padStart(2, "0")}:${String(end.getMinutes()).padStart(2, "0")}`;
    // Teile bleiben beim Umbrechen zusammen (Durchsicht Dez. 2026: „fertig um | 19:15“ stand getrennt)
    const parts = [`Noch ca. ${dur(rest)}`, `fertig um ${hm}`];
    // 50er-Liste 3 Nr. 12: wie viele Schritte noch kommen
    if(!prepMode){ const left = steps.length - stepIdx - 1; parts.unshift(left <= 0 ? "Letzter Schritt" : left === 1 ? "Noch 1 Schritt" : `Noch ${left} Schritte`); }
    const wi = steps.findIndex((t, i)=> (prepMode ? i >= 0 : i > stepIdx) && U.stepWait(t));
    if(wi >= 0){ const w = U.stepWait(steps[wi]); parts.push(`Schritt ${wi + 1}: ${/nacht/i.test(w.what) ? w.what : `${dur(w.min)} ${w.what}`}`); }
    const escE = (x)=> String(x).replace(/[&<>"]/g, (c)=> ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    cookEta.innerHTML = parts.map((x, i)=> `<span class="etaPart">${escE(x)}${i < parts.length - 1 ? " ·" : ""}</span>`).join(" "); cookEta.hidden = false;
  }
  setInterval(()=>{ if(cookOverlay?.classList.contains("open")) renderEta(); }, 30000);

  // Währenddessen (Dez. 2026): hat ein Schritt eine längere Garzeit ohne Zutun (≥ 8 Min backen/köcheln/ziehen …), stehen die nächsten
  // ein bis zwei Schritte darunter, die man in der Zeit erledigen kann – bis zu einem Schritt, der das Ergebnis braucht (anrichten, nach der Garzeit …)
  const PASSIVE = /(backen|garen|rösten|köcheln|schmoren|ziehen lassen|ruhen|quellen|marinieren|abkühlen|kühlen|gehen lassen|im (?:vorgeheizten |heißen )?ofen|einkochen)/i;
  const NEEDS = /(nach (?:der|dem) (?:gar|back|koch|schmor)?zeit|aus dem ofen|herausnehmen|anrichten|servieren|toppen|auf teller)/i;
  function whileSteps(i){
    const t = steps[i] || "";
    if(U.stepMinutes(t) < 8 || !PASSIVE.test(t)) return [];
    const out = [];
    for(let j = i + 1; j < steps.length && out.length < 2; j++){
      if(NEEDS.test(steps[j])) break;
      out.push(j);
    }
    return out;
  }
  const ckWhile = $("#ckWhile");
  function renderWhile(){
    if(!ckWhile) return;
    const js = prepMode ? [] : whileSteps(stepIdx);
    ckWhile.hidden = !js.length;
    if(!js.length){ ckWhile.innerHTML = ""; return; }
    const name = (j)=>{ const a = CS ? CS.analyze(steps[j]).title : ""; return a || steps[j].split(/[.!?]/)[0].slice(0, 40); };
    ckWhile.innerHTML = `<p class="ckWhileHead">Währenddessen</p>` + js.map((j)=> `<button type="button" class="ckWhileBtn pressable" data-goto="${j}"><span class="ckWhileN">Schritt ${j + 1}</span><span class="ckWhileT">${escHtml(name(j))}</span><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`).join("");
  }
  // „Was jetzt?“ (Dez. 2026, C34): laufen zwei oder mehr Timer dieses Rezepts, stehen sie nach Restzeit geordnet im Schritt –
  // mit dem Schritt, der danach kommt (antippen springt hin). Zeiten werden nur erneuert, die Knöpfe bleiben stehen (Fokus).
  const ckNow = $("#ckNow");
  function renderNow(){
    if(!ckNow || !T) return;
    const run = prepMode ? [] : T.list().filter((t)=> t.title === (data.title || "") && !t.done).sort((a, b)=> a.end - b.end);
    if(run.length < 2){ ckNow.hidden = true; ckNow.innerHTML = ""; delete ckNow.dataset.k; return; }
    const k = run.map((t)=> t.id).join("|") + "|" + steps.length;
    const left = (t)=> mmss((t.end - Date.now()) / 1000);
    if(ckNow.dataset.k === k){ run.forEach((t)=>{ const o = ckNow.querySelector(`[data-tid="${t.id}"]`); if(o) o.textContent = left(t); }); return; }
    ckNow.dataset.k = k; ckNow.hidden = false;
    const name = (j)=>{ const a = CS ? CS.analyze(steps[j]).title : ""; return a || steps[j].split(/[.!?]/)[0].slice(0, 40); };
    ckNow.innerHTML = `<p class="ckWhileHead">Was jetzt?</p>` + run.map((t, i)=>{
      const m = String(t.label).match(/^Schritt (\d+) ·\s*(.*)$/), n = m ? Number(m[1]) : 0, what = m ? m[2] : t.label;
      const next = n && n < steps.length ? n : -1;   // Schritt n (1-basiert) → danach Index n
      const txt = `${escHtml(what)}${next >= 0 ? ` <span class="ckNowThen">→ danach Schritt ${next + 1}: ${escHtml(name(next))}</span>` : ""}`;
      const inner = `<span class="ckWhileN num" data-tid="${t.id}">${left(t)}</span><span class="ckWhileT">${i === 0 ? "<strong>Zuerst fertig:</strong> " : ""}${txt}</span>`;
      return next >= 0 ? `<button type="button" class="ckWhileBtn pressable" data-goto="${next}">${inner}<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>` : `<div class="ckWhileBtn">${inner}</div>`;
    }).join("");
  }
  ckNow?.addEventListener("click", (e)=>{ const b = e.target.closest("[data-goto]"); if(!b) return; stepIdx = Number(b.dataset.goto); renderCookStep(); lightTap(); });
  T?.onChange(()=>{ if(cookOverlay?.classList.contains("open")) renderNow(); });
  ckWhile?.addEventListener("click", (e)=>{ const b = e.target.closest("[data-goto]"); if(!b) return; stepIdx = Number(b.dataset.goto); renderCookStep(); lightTap(); });
  // Kochmodus über mehrere Tage (Dez. 2026): Schritt mit ≥ 4 Std Warten (über Nacht marinieren, 12 Std trocknen …) bietet „Pausieren“ an.
  // Der Fortschritt bleibt bis 12 Std nach der Startzeit von Teil 2 (`until`), der Worker erinnert per Mitteilung (`/api/reminders`, cook).
  const ckPause = $("#ckPause");
  const whenTxt = (ms)=>{ const d = new Date(ms), t = d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
    const day = new Date(); day.setHours(0, 0, 0, 0); const diff = Math.round((new Date(d).setHours(0, 0, 0, 0) - day) / 864e5);
    return `${diff === 0 ? "heute" : diff === 1 ? "morgen" : WD[d.getDay()]} um ${t}`; };
  function pauseAt(hm, wait){
    const [h, m] = hm.split(":").map(Number), d = new Date(); d.setHours(h, m, 0, 0);
    while(d.getTime() < Date.now() + wait * 60000 * 0.5) d.setDate(d.getDate() + 1);
    return d.getTime();
  }
  function renderPause(){
    if(!ckPause) return;
    const w = !prepMode && stepIdx < steps.length - 1 ? U.stepWait(steps[stepIdx]) : null;
    if(!w || w.min < 240){ ckPause.hidden = true; ckPause.innerHTML = ""; return; }
    let at = Math.ceil((Date.now() + w.min * 60000) / 900000) * 900000;
    const h0 = new Date(at).getHours(); if(h0 >= 22 || h0 < 7){ const x = new Date(at); if(h0 >= 22) x.setDate(x.getDate() + 1); x.setHours(8, 0, 0, 0); at = x.getTime(); }   // nachts → 8:00
    const d = new Date(at);
    const hm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    ckPause.hidden = false;
    ckPause.innerHTML = `<p class="ckPauseHead">Lange Pause</p><p class="ckPauseText">Nach diesem Schritt geht es erst ${escHtml(whenTxt(at))} weiter. Pausieren – der Kochmodus macht dann bei Schritt ${stepIdx + 2} weiter.</p>
      <div class="ckPauseRow"><label class="ckPauseLbl" for="ckPauseTime">Weiter um</label><input class="ckPauseTime" id="ckPauseTime" type="time" step="900" value="${hm}">
      <button type="button" class="ckPauseBtn pressable" id="ckPauseGo">Pausieren</button></div>`;
    ckPause.dataset.wait = w.min;
  }
  ckPause?.addEventListener("click", (e)=>{
    if(!e.target.closest("#ckPauseGo")) return;
    const v = $("#ckPauseTime")?.value || "", wait = Number(ckPause.dataset.wait) || 480;
    const at = /^\d{2}:\d{2}$/.test(v) ? pauseAt(v, wait) : Date.now() + wait * 60000;
    const step = Math.min(stepIdx + 1, steps.length - 1);
    ls.set(COOK_KEY, { id: data.id, url: data.id, title: data.title, image: data.image || "", step, total: steps.length, t: Date.now(), until: at });
    window.dispatchEvent(new Event("kochbuch:cooking"));
    fetch("/api/reminders", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ cook: { at, url: data.id, title: data.title, step } }) }).catch(()=>{});
    successTap(); closeCook();
    UI.toast?.(`Pausiert bis ${whenTxt(at)} – dann geht’s bei Schritt ${step + 1} weiter`);
  });
  // Schrittwechsel (Dez. 2026, Durchsicht A1): der neue Schritt gleitet aus der Richtung herein (vor = von rechts), 240 ms;
  // nicht beim Öffnen, nicht bei Pfeiltasten (ckKeyNav), bei „Bewegung reduzieren“ nur kurzes Einblenden
  let ckLast = null, ckKeyNav = false;
  function ckSlide(){
    const dir = ckLast === null || prepMode ? 0 : Math.sign(stepIdx - ckLast);
    ckLast = prepMode ? null : stepIdx;
    if(!dir || ckKeyNav || !cookPanelSteps?.animate || !cookOverlay?.classList.contains("open")) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    try{
      cookPanelSteps.getAnimations?.().forEach((a)=> a.cancel());
      cookPanelSteps.animate(calm ? [{ opacity: .4 }, { opacity: 1 }] : [{ opacity: 0, transform: `translate3d(${dir * 16}px,0,0)` }, { opacity: 1, transform: "none" }],
        { duration: calm ? 160 : 240, easing: "cubic-bezier(.23,1,.32,1)" });
    }catch{}
  }
  function renderCookStep(){
    if(!cookStepText || !cookStepPill) return;
    ckSlide();
    renderEta(); renderPause();
    cookOverlay?.classList.toggle("ckNew", ckOn());
    if(prepMode || !ckOn()) ckHide();
    if(prepMode){
      const ctw0 = document.getElementById("cookTweak"); if(ctw0) ctw0.hidden = true; const cc0 = document.getElementById("cookCore"); if(cc0) cc0.hidden = true;
      cookStepText.hidden = true;
      if(cookStepIngs) cookStepIngs.hidden = true;
      const np = $("#cookNextPreview"); if(np) np.hidden = true;
      // Zutaten rechts (iPad) ohne Hervorhebung: die gilt erst für Schritt 1
      cookOverlay?.querySelectorAll(".isStep").forEach((el)=> el.classList.remove("isStep"));
      if(ckWhile) ckWhile.hidden = true;
      if(ckPause) ckPause.hidden = true;
      cookStepPill.textContent = "Vorbereiten";
      cookStepPill.setAttribute("aria-label", "Vorbereiten, vor Schritt 1");
      if(cookProgressBar) cookProgressBar.style.transform = "scaleX(0)";
      if(cookPrev) cookPrev.disabled = true;
      if(cookNext){ cookNext.innerHTML = "Los geht’s" + '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'; cookNext.dataset.last = ""; }
      return;
    }
    cookStepText.hidden = false;
    const total = steps.length || 1;
    stepIdx = Math.max(0, Math.min(total-1, stepIdx));
    if(T) cookStepText.innerHTML = T.linkify(steps[stepIdx] || '—');
    else cookStepText.textContent = steps[stepIdx] || '—';
    // Vorlesen (I85): nur beim Schrittwechsel bzw. Öffnen „Schritt 3 von 6. …“ ansagen (vorher las aria-live jede Neuzeichnung)
    if(cookOverlay?.classList.contains('open') && ckSaid !== stepIdx){ ckSaid = stepIdx; UI.say?.(`Schritt ${stepIdx+1} von ${total}. ${cookStepText.textContent}`); }
    typeStep(cookStepText);
    // Schrittzahl rollt beim Weiterblättern (Dez. 2026, 50er-Liste Nr. 32)
    const pillWas = parseInt(cookStepPill.textContent, 10);
    cookStepPill.textContent = `${stepIdx+1}/${total}`;
    cookStepPill.setAttribute('aria-label', `Schritt ${stepIdx+1} von ${total}`);
    if(pillWas && pillWas !== stepIdx + 1) UI.roll?.(cookStepPill, stepIdx + 1 - pillWas);
    if(cookOverlay?.classList.contains('open')) saveCookProgress();
    if(cookProgressBar) cookProgressBar.style.transform = `scaleX(${(stepIdx+1)/total})`;
    if(cookStepIngs && cookStepIngsList){
      const hits = [...ingredientsForStep(steps[stepIdx]), ...stepBasics(steps[stepIdx])];
      cookStepIngs.hidden = !hits.length;
      cookStepIngsList.innerHTML = hits.map(i=>`<button type="button" class="cookStepIng" data-used-idx="${i.idx}" aria-pressed="false"><span>${escHtml(i.item)}</span><span class="num">${escHtml(i.basic ? basicQty(i) : fmtQty(i))}</span></button>`).join('');
      paintUsed();
    }
    markStepIngredients();
    if(ckOn()) ckRender();
    renderWhile(); try{ renderNow(); }catch{}
    requestAnimationFrame(markMoreBelow);
    const nextPrev = $("#cookNextPreview"), nextText = $("#cookNextText");
    if(nextPrev && nextText){
      const nx = steps[stepIdx + 1];
      nextPrev.hidden = !nx;
      nextText.textContent = nx || '';
    }
    // eigene Änderung zum Schritt unter dem Schritttext
    let ctw = document.getElementById("cookTweak");
    if(!ctw && cookStepText){ ctw = document.createElement("p"); ctw.id = "cookTweak"; ctw.className = "cookTweak"; cookStepText.after(ctw); }
    if(ctw){ const oi = stepOrig.length ? stepOrig[stepIdx] : stepIdx; const t = oi >= 0 ? tweakOf("s" + oi) : ""; ctw.hidden = !t; ctw.textContent = t ? `Bei mir: ${t}` : ""; }
    // Kerntemperatur zum Schritt (C22)
    let ckc = document.getElementById("cookCore");
    if(!ckc && ctw){ ckc = document.createElement("p"); ckc.id = "cookCore"; ckc.className = "cookCore"; ctw.after(ckc); }
    if(ckc){ const oi = stepOrig.length ? stepOrig[stepIdx] : stepIdx; const t = oi >= 0 ? coreAt[oi] : ""; ckc.hidden = !t; ckc.textContent = t ? `Kerntemperatur: ${t}` : ""; }
    // 50er-Liste 4 Nr. 15: Dauer dieses Schritts („Dieser Schritt ≈ 8 Min“)
    let cdur = document.getElementById("cookStepDur");
    if(!cdur && ckc){ cdur = document.createElement("p"); cdur.id = "cookStepDur"; cdur.className = "cookStepDur"; ckc.after(cdur); }
    if(cdur){ const m = U.stepMinutes ? U.stepMinutes(steps[stepIdx] || "") : 0; const h = Math.floor(m / 60), r = Math.round(m % 60); cdur.hidden = !(m >= 1); cdur.textContent = m >= 1 ? `Dieser Schritt ≈ ${h ? `${h} Std${r ? ` ${r} Min` : ""}` : `${r} Min`}` : ""; }
    // Nr. 12: im letzten Schritt – wer Zutaten als verwendet markiert, sieht, was noch fehlt
    let cun = document.getElementById("cookUnused");
    if(!cun && cdur){ cun = document.createElement("p"); cun.id = "cookUnused"; cun.className = "cookUnused"; cdur.after(cun); }
    if(cun){
      const u = usedSet(), last = stepIdx >= steps.length - 1;
      const rest = last && u.size ? scaledIngredients().filter((i)=> !i.section && i.item && !u.has(i.idx)).map((i)=> String(i.item).replace(/\s*\(.*\)\s*$/, "").split(",")[0]) : [];
      cun.hidden = !rest.length; cun.textContent = rest.length ? `Noch nicht verwendet: ${rest.slice(0, 6).join(", ")}${rest.length > 6 ? " …" : ""}` : "";
    }
    if(cookPrev) cookPrev.disabled = stepIdx===0 && !hasPrep();
    if(cookNext){
      const last = stepIdx>=total-1;
      cookNext.innerHTML = last ? 'Fertig<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>' : 'Weiter<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      cookNext.dataset.last = last ? '1' : '';
    }
  }

  function renderCookIngredients(){
    if(!cookIngredients) return;
    const ings = scaledIngredients();
    cookIngredients.innerHTML = '';
    for(const i of ings){
      if(i.section){
        const h = document.createElement('div');
        h.className = 'cookIngSection'; h.textContent = i.section;
        cookIngredients.appendChild(h);
        continue;
      }
      const qty = fmtQty(i);
      const row = document.createElement('label');
      row.className = 'cookIngRow';
      row.dataset.item = i.item || '';
      row.dataset.usedIdx = i.idx;
      const tw = tweakOf("i" + i.idx);
      row.innerHTML = `<input class="cookChk" type="checkbox" /><span class="cookIngName">${escHtml(i.item||'—')}${tw ? `<span class="cookTw">Bei mir: ${escHtml(tw)}</span>` : ""}</span><span class="cookIngQty">${escHtml(qty)}</span>`;
      cookIngredients.appendChild(row);
    }
    markStepIngredients();
    paintUsed();
  }
  cookIngredients?.addEventListener("change", (e)=>{ const r = e.target.closest("[data-used-idx]"); if(r && e.target.matches(".cookChk")) toggleUsed(Number(r.dataset.usedIdx)); });
  cookStepIngsList?.addEventListener("click", (e)=>{ const b = e.target.closest("[data-used-idx]"); if(b) toggleUsed(Number(b.dataset.usedIdx)); });

  // Zutaten des aktuellen Schritts in der Gesamtliste hervorheben (Tablet: Liste steht rechts daneben)
  function markStepIngredients(){
    if(!cookIngredients) return;
    const names = new Set(ingredientsForStep(steps[stepIdx] || '').map(i=>i.item));
    let first = null;
    cookIngredients.querySelectorAll('.cookIngRow').forEach(r=>{
      const on = names.has(r.dataset.item);
      r.classList.toggle('isStep', on);
      if(on && !first) first = r;
    });
    if(first && cookOverlay?.classList.contains('open') && cookPanelIngs?.offsetParent) first.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  async function requestWakeLock(){
    try{
      if('wakeLock' in navigator && navigator.wakeLock?.request){
        wakeLock = await navigator.wakeLock.request('screen');
        return;
      }
    }catch{ /* unten Hinweis */ }
    // 50er-Liste 3 Nr. 13: Display bleibt nicht von selbst an → einmal je Sitzung sagen (nur sichtbar, sonst lehnt iOS ohnehin ab)
    try{
      if(document.visibilityState !== "visible" || sessionStorage.getItem("kochbuch.ui.wakeHint")) return;
      sessionStorage.setItem("kochbuch.ui.wakeHint", "1");
      setTimeout(()=> UI.toast?.("Das Display bleibt hier nicht von selbst an – ggf. die Auto-Sperre verlängern"), 1200);
    }catch{}
  }
  async function releaseWakeLock(){
    try{ await wakeLock?.release(); }catch{}
    wakeLock = null;
  }
  // Display bleibt an (Dez. 2026, 50er-Liste Nr. 25): iOS gibt die Sperre frei, wenn die App kurz im Hintergrund war –
  // beim Zurückkommen mit offenem Kochmodus neu anfordern
  document.addEventListener("visibilitychange", ()=>{
    if(document.visibilityState === "visible" && cookOverlay?.classList.contains("open") && (!wakeLock || wakeLock.released)) requestWakeLock();
  });

  // 3) Fortschritt im Kochmodus merken → Startseite zeigt „Weiter kochen“
  const COOK_KEY = "kochbuch.ui.cooking";
  // gemerkt: 12 Std seit der letzten Änderung, pausiert bis 12 Std nach der Startzeit von Teil 2
  const cookAlive = (c)=> !!c && (Date.now() - c.t < 12 * 3600e3 || (c.until && Date.now() < c.until + 12 * 3600e3));
  // force: in der Vorbereitung wurde etwas abgehakt bzw. „Los geht’s“ gedrückt → ab jetzt merken
  function saveCookProgress(force){
    // Nur Reinschauen (Schritt 1, noch nichts gemerkt) startet keine „Kochen läuft“-Kapsel
    const cur = ls.get(COOK_KEY, null);
    if(stepIdx === 0 && !force && !(cur && cur.id === data.id)) return;
    // pausiert (`until`): bleibt, solange man noch beim Schritt nach der Pause steht
    const until = cur && cur.id === data.id && cur.until && stepIdx === cur.step ? cur.until : undefined;
    // prep: true = noch bei der Vorbereitung („Weiterkochen“ zeigt „Vorbereiten“ und öffnet wieder diese Seite)
    ls.set(COOK_KEY, { id: data.id, url: data.id, title: data.title, image: data.image || "", step: stepIdx, total: steps.length, prep: prepMode || undefined, t: Date.now(), until });
    window.dispatchEvent(new Event("kochbuch:cooking"));
  }
  function savedCookStep(){
    const c = ls.get(COOK_KEY, null);
    return c && c.id === data.id && cookAlive(c) ? c.step : 0;
  }

  // Kochmodus nach dem Sperren (Dez. 2026, C33): iOS lädt die Seite nach längerer Sperre oft neu – dann ist der Kochmodus wieder offen.
  // Merker in localStorage (gilt 3 Std); beim Wegnavigieren (pagehide) und beim Schließen gelöscht – Sperren löst kein pagehide aus.
  const OPEN_KEY = "kochbuch.ui.cookOpen";
  // C17 (Dez. 2026): Schritt auf Knopfdruck vorlesen (Sprachausgabe des Geräts); nochmal tippen = aufhören
  (function(){
    const b = $("#cookSpeak"); if(!b || !("speechSynthesis" in window)) return;
    b.hidden = false;
    b.addEventListener("click", ()=>{
      try{
        if(speechSynthesis.speaking){ speechSynthesis.cancel(); b.setAttribute("aria-pressed", "false"); return; }
        const prep = $("#cookPrep"), txt = prep && !prep.hidden ? prep.innerText : (steps[stepIdx] || "");
        const u = new SpeechSynthesisUtterance(String(txt).replace(/\s+/g, " ").slice(0, 1200)); u.lang = "de-DE";
        u.onend = u.onerror = ()=> b.setAttribute("aria-pressed", "false");
        b.setAttribute("aria-pressed", "true"); speechSynthesis.speak(u);
      }catch{}
    });
  })();
  // C22 (Dez. 2026): nach 2 Min ohne Berühren dunkelt der Kochmodus ab (Bildschirm bleibt an, spart Akku); jede Berührung hellt wieder auf
  let dimT = 0;
  function wake(){ clearTimeout(dimT); cookOverlay?.classList.remove("ckDim"); if(cookOverlay?.classList.contains("open")) dimT = setTimeout(()=> cookOverlay.classList.add("ckDim"), 120000); }
  ["pointerdown", "keydown", "wheel", "touchstart"].forEach((ev)=> cookOverlay?.addEventListener(ev, wake, { passive: true, capture: true }));
  window.addEventListener("kochbuch:cookmode", (e)=>{ if(e.detail && e.detail.open) wake(); else { clearTimeout(dimT); cookOverlay?.classList.remove("ckDim"); } });
  window.addEventListener("kochbuch:timer-done", wake);
  $("#cookNoteX")?.addEventListener("click", ()=>{ $("#cookNoteBox").hidden = true; try{ sessionStorage.setItem("kochbuch.ui.noteHide", data.id); }catch{} });
  function openCook(){
    if(!cookOverlay) return;
    try{ localStorage.setItem(OPEN_KEY, JSON.stringify({ id: data.id, t: Date.now() })); }catch{}
    // F42 (Dez. 2026): abends (19–7 Uhr) im hellen Modus das dunkle Feld-Grün – blendet in der dunklen Küche weniger
    { const h = new Date().getHours(); cookOverlay.classList.toggle('ckEvening', h >= 19 || h < 7); }
    hideDone();
    // close recipe sheet if open
    document.getElementById('recipeSheetOverlay')?.classList.remove('open');
    const rs = document.getElementById('recipeSheet');
    rs?.classList.remove('open');
    rs?.setAttribute('aria-hidden','true');
    steps = collectSteps();
    stepIdx = Math.min(savedCookStep(), Math.max(0, steps.length - 1));
    const sv = ls.get(COOK_KEY, null);
    if(stepIdx > 0) UI.toast?.(sv && sv.id === data.id && sv.until > Date.now() ? `Pausiert bis ${whenTxt(sv.until)} – weiter bei Schritt ${stepIdx + 1}` : `Weiter bei Schritt ${stepIdx + 1}`);
    if(cookTitle) cookTitle.textContent = data.title || 'Kochmodus';
    // wächst aus dem „Kochen“-Knopf heraus (Abschnitt 59 in styles.css), sonst von unten
    try{
      const r = cookingQuick?.getBoundingClientRect();
      cookOverlay.style.setProperty('--ckOrigin', r && r.width && r.bottom > 0 && r.top < innerHeight ? `${Math.round(r.left + r.width / 2)}px ${Math.round(r.top + r.height / 2)}px` : '50% 100%');
      void cookOverlay.offsetWidth;
    }catch{}
    cookOverlay.classList.add('open');
    cookOverlay.setAttribute('aria-hidden','false');
    document.body.classList.add('noScroll');
    renderCookIngredients();
    prepData = null;
    // Neu begonnen (kein gemerkter Fortschritt) → erst die Vorbereiten-Seite
    const saved = ls.get(COOK_KEY, null), mine = saved && saved.id === data.id && cookAlive(saved);
    showPrep(stepIdx === 0 && (!mine || saved.prep));
    // C16 (Dez. 2026): eigene Notiz zum Rezept oben im Kochmodus („Weniger Salz“), mit ✕ für diesen Durchgang ausblenden
    try{
      const nb = $("#cookNoteBox"), nt = $("#cookNoteText"), txt = String(((ls.get("kochbuch.notes", {}) || {})[data.id] || {}).text || "").trim();
      if(nb && nt){ nt.textContent = txt.length > 220 ? txt.slice(0, 217) + "…" : txt; nb.hidden = !txt || sessionStorage.getItem("kochbuch.ui.noteHide") === data.id; }
    }catch{}
    requestWakeLock();
    window.dispatchEvent(new CustomEvent("kochbuch:cookmode", { detail: { open: true } }));
  }
  window.KOCHBUCH_OPENCOOK = openCook;

  function closeCook(){
    // 50er-Liste 3 Nr. 16: beim Schließen mitten im Kochen steht die Rezeptseite beim aktuellen Schritt
    try{
      const open = cookOverlay?.classList.contains('open'), oi = stepOrig.length ? stepOrig[stepIdx] : stepIdx;
      if(open && !prepMode && stepIdx > 0 && (!cookDone || cookDone.hidden) && oi >= 0 && stepEls[oi]){
        const li = stepEls[oi];
        document.querySelector('#recipeSegWrap [data-pane="steps"]')?.click();
        requestAnimationFrame(()=> requestAnimationFrame(()=>{
          const wrap = document.getElementById("recipeSegWrap");
          const stick = wrap && getComputedStyle(wrap).display !== "none" ? (parseFloat(getComputedStyle(wrap).top) || 0) + wrap.offsetHeight : 0;
          window.scrollTo({ top: li.getBoundingClientRect().top + window.scrollY - stick - 24 });
          li.classList.add("stepHere"); setTimeout(()=> li.classList.remove("stepHere"), 2400);
        }));
      }
    }catch{}
    ckSaid = -1;
    try{ localStorage.removeItem(OPEN_KEY); }catch{}
    try{ voiceStop(); }catch{}
    try{ waveStop(); }catch{}
    ckLast = null;
    cookOverlay?.classList.remove('open');
    cookOverlay?.setAttribute('aria-hidden','true');
    document.body.classList.remove('noScroll');
    releaseWakeLock();
    window.dispatchEvent(new CustomEvent("kochbuch:cookmode", { detail: { open: false } }));
  }

  function setTab(which){
    const stepsOn = which==='steps';
    cookTabSteps?.classList.toggle('active', stepsOn);
    cookTabSteps?.setAttribute('aria-selected', stepsOn?'true':'false');
    cookTabIngs?.classList.toggle('active', !stepsOn);
    cookTabIngs?.setAttribute('aria-selected', stepsOn?'false':'true');
    if(cookPanelSteps) cookPanelSteps.hidden = !stepsOn;
    if(cookPanelIngs) cookPanelIngs.hidden = stepsOn;
    ckSyncBar();
  }

  // Abschluss (Dez. 2026): nach „Fertig“ bleibt der Kochmodus offen und zeigt Foto, „Guten Appetit“ und Sterne – bewerten,
  // solange es noch auf dem Teller ist. „Schließen“ geht zurück zur Rezeptseite.
  const cookDone = $("#cookDone");
  function paintDoneStars(){ const r = noteEntry().rating || 0; cookDone?.querySelectorAll(".cdStar").forEach((b)=>{ const n = Number(b.dataset.star); b.classList.toggle("on", n <= r); b.setAttribute("aria-checked", String(n === r)); }); }
  // Reste (Dez. 2026): Vorschlag = Hälfte der gekochten Portionen ab 4, sonst 1; „Einfrieren“ legt Portionen mit heutigem Datum in die
  // Kühltruhe, „Morgen essen“ plant das Gericht für morgen als Reste (nicht einkaufen). Steht morgen schon „Reste“ davon im Plan, fehlt die Frage.
  let leftN = 1;
  function renderLeft(){
    const box = $("#cdLeft"); if(!box) return;
    const tom = U.plan.key(new Date(Date.now() + 86400000)), p = U.plan.get();
    box.hidden = (p[tom] || []).some((e)=> e && e.id === data.id && e.leftover);
    $("#cdLeftN").textContent = String(leftN);
  }
  $("#cdLeft")?.addEventListener("click", (ev)=>{
    const b = ev.target.closest("[data-left]"); if(!b) return;
    const a = b.dataset.left;
    if(a === "minus" || a === "plus"){ const was = leftN; leftN = Math.max(1, Math.min(20, leftN + (a === "plus" ? 1 : -1))); lightTap(); renderLeft(); UI.roll?.($("#cdLeftN"), leftN - was); return; }
    if(a === "freeze"){
      const f = U.freezer.get(); U.freezer.setCount(data.id, (Number(f[data.id]?.portions) || 0) + leftN, f); U.freezer.set(f);
      if(typeof window.updateFavBadges === "function") window.updateFavBadges();
      renderFreezer?.(); successTap();
      UI.toast?.(`${leftN} ${leftN === 1 ? "Portion" : "Portionen"} in der Kühltruhe`, { label: "Rückgängig", run: ()=>{ const g = U.freezer.get(); U.freezer.setCount(data.id, Math.max(0, (Number(g[data.id]?.portions) || 0) - leftN), g); U.freezer.set(g); renderFreezer?.(); } });
    }
    if(a === "fridge" && U.fridge){
      U.fridge.add(data.id, data.title, leftN); successTap();
      UI.toast?.(`${leftN} ${leftN === 1 ? "Portion" : "Portionen"} im Kühlschrank – ${U.fridge.left({ added: new Date().toISOString() })} Tage gut`, { label: "Rückgängig", run: ()=>{ const f = U.fridge.get(); const e = f[data.id]; if(e){ e.portions -= leftN; if(e.portions <= 0) delete f[data.id]; U.fridge.set(f); } } });
    }
    if(a === "tomorrow"){
      const p = U.plan.get(), k = U.plan.key(new Date(Date.now() + 86400000));
      p[k] = Array.isArray(p[k]) ? p[k] : [];
      p[k].push({ id: data.id, servings: leftN, leftover: true });
      U.plan.set(p); successTap();
      UI.toast?.(`Für morgen eingeplant (${leftN} ${leftN === 1 ? "Portion" : "Portionen"})`, { label: "Rückgängig", run: ()=>{ const q = U.plan.get(); q[k] = (q[k] || []).filter((e)=> !(e.id === data.id && e.leftover)); U.plan.set(q); } });
    }
    $("#cdLeft").hidden = true;
  });
  function showDone(){
    paintDoneStars();
    const cs = currentServings(); leftN = cs >= 4 ? Math.floor(cs / 2) : 1; renderLeft();
    try{ const st = JSON.parse(sessionStorage.getItem("kochbuch.ui.cookStart") || "null"), k = cookDone.querySelector(".cdKick"); const m = st && st.id === data.id ? Math.round((Date.now() - st.t) / 60000) : 0;
      if(k) k.textContent = m >= 5 && m <= 600 ? `Fertig nach ${m >= 60 ? `${Math.floor(m / 60)} Std${m % 60 ? ` ${m % 60} Min` : ""}` : `${m} Min`}` : "Fertig"; sessionStorage.removeItem("kochbuch.ui.cookStart"); }catch{}   // 50er-Liste 4 Nr. 14
    cookDone.hidden = false; cookOverlay.classList.add("isDone");
    cookDone.classList.add("starsIn"); setTimeout(()=> cookDone.classList.remove("starsIn"), 1200);   // Sterne nacheinander (Abschnitt 59), danach frei fürs Antippen
    requestAnimationFrame(()=> requestAnimationFrame(()=> cookDone.classList.add("in")));
    setTimeout(()=> cookDone.querySelector(".cdTitle")?.focus({ preventScroll: true }), 60);
  }
  function hideDone(){ if(!cookDone) return; cookDone.hidden = true; cookDone.classList.remove("in"); cookOverlay?.classList.remove("isDone"); }
  cookDone?.addEventListener("click", (ev)=>{
    const b = ev.target.closest(".cdStar"); if(!b) return;
    const n = Number(b.dataset.star);
    const was = noteEntry().rating || 0, now = was === n ? 0 : n;
    saveNote({ rating: now }); renderNotes(); paintDoneStars(); lightTap();
    if(!(now > was && UI.starsFill?.(cookDone.querySelectorAll(".cdStar"), was, now))) pop(b);
  });
  // 50er-Liste 3 Nr. 11: „Fürs nächste Mal“ landet in den eigenen Notizen (mit Datum), steht dann oben im Kochmodus und unter „Letztes Mal“
  function saveNext(){
    const f = $("#cdNext"); const v = f ? f.value.trim() : ""; if(!v) return;
    const d = new Date().toLocaleDateString("de-DE", { day: "numeric", month: "numeric" });
    const old = String(noteEntry().text || "").trim();
    saveNote({ text: (old ? old + "\n" : "") + `Fürs nächste Mal (${d}): ${v}` });
    f.value = "";
    const nt = $("#notesText"); if(nt) nt.value = noteEntry().text || "";
    try{ paintLast(); }catch{}
  }
  $("#cdNext")?.addEventListener("blur", saveNext);
  $("#cookDoneClose")?.addEventListener("click", ()=>{ closeCook(); hideDone(); setTimeout(()=>{ pop(cookingQuick); flash(statsLine); }, 280); UI.toast?.("Als gekocht gespeichert"); });
  // Sprachsteuerung (Dez. 2026, „ohne Hände“): mit nassen Händen „weiter“, „zurück“, „Timer“ oder „vorlesen“ sagen.
  // Nur wo der Browser Spracherkennung hat; läuft nur bei offenem Kochmodus und eingeschaltetem Knopf.
  const voiceBtn = $("#cookVoice"), SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null, voiceOn = false;
  function speak(t){ try{ speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = "de-DE"; speechSynthesis.speak(u); }catch{} }
  function voiceCmd(raw){
    const t = raw.toLowerCase();
    if(!cookOverlay?.classList.contains("open")) return;
    if(/\b(weiter|nächste[rs]?|next)\b/.test(t)){ cookNext?.click(); }
    else if(/\b(zurück|vorherige[rs]?)\b/.test(t)){ cookPrev?.click(); }
    else if(/\btimer\b/.test(t)){ const go = document.querySelector('#ckTimer [data-ck="go"]') || cookStepText?.querySelector(".cookTime"); go ? go.click() : speak("Kein Timer in diesem Schritt"); }
    else if(/\b(vorlesen|wiederholen|nochmal|lies)\b/.test(t)){ speak(steps[stepIdx] || ""); }
    else return;
    lightTap();
  }
  function voiceStart(){
    if(!SR || rec) return;
    rec = new SR(); rec.lang = "de-DE"; rec.continuous = true; rec.interimResults = false;
    rec.onresult = (e)=>{ for(let i = e.resultIndex; i < e.results.length; i++) if(e.results[i].isFinal) voiceCmd(e.results[i][0].transcript); };
    rec.onend = ()=>{ rec = null; if(voiceOn && cookOverlay?.classList.contains("open")) setTimeout(voiceStart, 300); };
    rec.onerror = (e)=>{ if(e.error === "not-allowed" || e.error === "service-not-allowed"){ voiceOn = false; voiceBtn?.setAttribute("aria-pressed", "false"); UI.toast?.("Mikrofon ist nicht erlaubt"); } };
    try{ rec.start(); }catch{ rec = null; }
  }
  function voiceStop(){ voiceOn = false; voiceBtn?.setAttribute("aria-pressed", "false"); try{ rec?.stop(); }catch{} rec = null; }
  if(SR && voiceBtn){
    voiceBtn.hidden = false;
    voiceBtn.addEventListener("click", ()=>{
      if(voiceOn){ voiceStop(); UI.toast?.("Sprachsteuerung aus"); return; }
      voiceOn = true; voiceBtn.setAttribute("aria-pressed", "true"); voiceStart(); successTap();
      UI.toast?.("Sag „weiter“, „zurück“, „Timer“ oder „vorlesen“");
    });
  }
  // Weiter per Handbewegung (Dez. 2026, C32): Frontkamera, nur auf Knopfdruck (assets/cook-wave.js wird erst dann geladen)
  const waveBtn = $("#cookWave");
  let waveOn = false;
  function waveStop(){ waveOn = false; waveBtn?.setAttribute("aria-pressed", "false"); window.KOCHBUCH_WAVE?.stop(); }
  function waveLoad(){
    if(window.KOCHBUCH_WAVE) return Promise.resolve();
    return new Promise((ok, no)=>{ const sc = document.createElement("script"); sc.src = `/assets/cook-wave.js?v=${window.KOCHBUCH_VER || ""}`; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); });
  }
  if(waveBtn && navigator.mediaDevices?.getUserMedia){
    waveBtn.hidden = false;
    waveBtn.addEventListener("click", async ()=>{
      if(waveOn){ waveStop(); UI.toast?.("Handbewegung aus"); return; }
      waveOn = true; waveBtn.setAttribute("aria-pressed", "true");
      try{ await waveLoad(); }catch{ waveStop(); return; }
      const ok = await window.KOCHBUCH_WAVE.start((dir)=>{
        if(!waveOn || !cookOverlay?.classList.contains("open")) return;
        (dir === "next" ? cookNext : cookPrev)?.click();
      });
      if(!ok){ waveStop(); UI.toast?.("Kamera ist nicht erlaubt"); return; }
      if(!waveOn){ window.KOCHBUCH_WAVE.stop(); return; }
      successTap(); UI.toast?.("Hand vor der Kamera nach links wischen = weiter, nach rechts = zurück");
    });
    document.addEventListener("visibilitychange", ()=>{ if(document.hidden && waveOn) waveStop(); });
  }
  cookingQuick?.addEventListener('click', openCook);
  cookClose?.addEventListener('click', closeCook);
  cookOverlay?.addEventListener('click', (e)=>{ if(e.target === cookOverlay) closeCook(); });
  cookOverlay?.addEventListener('scroll', markMoreBelow, { capture: true, passive: true });
  cookOverlay?.addEventListener('click', ()=> requestAnimationFrame(markMoreBelow));
  window.addEventListener('resize', markMoreBelow, { passive: true });
  cookPrev?.addEventListener('click', ()=>{ if(stepIdx === 0){ showPrep(true); lightTap(); return; } stepIdx--; renderCookStep(); lightTap(); });
  cookNext?.addEventListener('click', ()=>{
    if(prepMode){ showPrep(false); saveCookProgress(true); lightTap(); return; }
    if(cookNext.dataset.last){ const wasPaused = !!(ls.get(COOK_KEY, null) || {}).until; try{ localStorage.removeItem(COOK_KEY); }catch{}
      if(wasPaused) fetch("/api/reminders", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ cook: null }) }).catch(()=>{}); saveUsed(new Set()); markCooked(); successTap(); window.dispatchEvent(new Event("kochbuch:cooking"));
      if(cookDone){ showDone(); return; }
      closeCook(); setTimeout(()=>{ pop(cookingQuick); flash(statsLine); }, 280);
      UI.toast?.('Als gekocht gespeichert', { label: 'Bewerten', run: ()=> document.getElementById('notesCard')?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }); return; }
    timerForgotten();
    stepIdx++; renderCookStep(); lightTap();
  });
  // 50er-Liste 3 Nr. 10: „Weiter“, ohne den Timer des Schritts gestartet zu haben → Hinweis mit „Starten“ (je Schritt einmal)
  const forgotSeen = new Set();
  function timerForgotten(){
    try{
      if(!T || !CS || forgotSeen.has(stepIdx)) return;
      const text = steps[stepIdx] || "", a = CS.analyze(text);
      const tm = a.time || (PREHEAT.test(text) ? { secs: 12 * 60, label: "Ofen vorheizen" } : null);
      if(!tm || tm.secs < 180 || ckStepTimer()) return;
      forgotSeen.add(stepIdx);
      const label = stepTimerLabel(tm.label), n = stepIdx + 1;
      UI.toast?.(`Timer für Schritt ${n} nicht gestartet`, { label: "Starten", run: ()=>{ T.start(tm.secs, label, { title: data.title, url: location.pathname + "?kochen=1", image: data.image }); successTap(); } });
    }catch{}
  }
  cookStepText?.addEventListener('click', (e)=>{
    const tb = e.target.closest('.cookTime');
    if(tb){ T?.start(Number(tb.dataset.secs), stepTimerLabel(tb.dataset.label), { title: data.title, url: location.pathname + '?kochen=1', image: data.image }); successTap(); pop(tb); return; }
    if(stepIdx < steps.length-1){ stepIdx++; renderCookStep(); lightTap(); } });
  // 2) Wischen: nach links = weiter, nach rechts = zurück
  let swipeX = null, swipeY = null, pinched = 0;
  cookPanelSteps?.addEventListener('touchstart', (e)=>{ if(e.touches.length > 1){ swipeX = null; return; } const t = e.touches[0]; swipeX = t.clientX; swipeY = t.clientY; }, { passive: true });
  // F41 (Dez. 2026): mit zwei Fingern die Schrift des Schritts größer/kleiner ziehen (85–160 %, gemerkt in `kochbuch.ui.ckZoom`)
  (function(){
    const KEY = 'kochbuch.ui.ckZoom';
    let z = 1; try{ z = Math.min(1.6, Math.max(.85, Number(localStorage.getItem(KEY)) || 1)); }catch{}
    const set = (v)=>{ z = Math.round(Math.min(1.6, Math.max(.85, v)) * 100) / 100; cookOverlay?.style.setProperty('--ckZoom', String(z)); };
    set(z);
    let d0 = 0, z0 = 1;
    const dist = (e)=> Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    cookPanelSteps?.addEventListener('touchstart', (e)=>{ if(e.touches.length === 2){ d0 = dist(e); z0 = z; } }, { passive: true });
    cookPanelSteps?.addEventListener('touchmove', (e)=>{ if(e.touches.length === 2 && d0){ e.preventDefault(); set(z0 * dist(e) / d0); pinched = Date.now(); } }, { passive: false });
    cookPanelSteps?.addEventListener('touchend', (e)=>{ if(d0 && e.touches.length < 2){ d0 = 0; try{ localStorage.setItem(KEY, String(z)); }catch{} } }, { passive: true });
    // 50er-Liste 4 Nr. 9: am Rechner/iPad mit Tastatur „+“ / „−“ für die Schrift im Kochmodus
    document.addEventListener('keydown', (e)=>{
      if(!cookOverlay?.classList.contains('open') || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target; if(t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if(e.key === '+' || e.key === '=' || e.key === '-' || e.key === '−'){ e.preventDefault(); set(z + (e.key === '-' || e.key === '−' ? -.1 : .1)); try{ localStorage.setItem(KEY, String(z)); }catch{} UI.say?.(`Schrift ${Math.round(z * 100)} Prozent`); }
    });
  })();
  cookPanelSteps?.addEventListener('touchend', (e)=>{
    if(swipeX === null || Date.now() - pinched < 400) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - swipeX, dy = t.clientY - swipeY;
    swipeX = null;
    if(Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if(prepMode){ if(dx < 0){ showPrep(false); lightTap(); } return; }
    if(dx < 0 && stepIdx < steps.length - 1){ stepIdx++; renderCookStep(); lightTap(); }
    else if(dx > 0 && stepIdx > 0){ stepIdx--; renderCookStep(); lightTap(); }
    else if(dx > 0 && stepIdx === 0 && hasPrep()){ showPrep(true); lightTap(); }
  }, { passive: true });

  cookTabSteps?.addEventListener('click', ()=>{ setTab('steps'); lightTap(); });
  cookTabIngs?.addEventListener('click', ()=>{ setTab('ings'); lightTap(); });

  document.addEventListener('keydown', (e)=>{
    if(!cookOverlay?.classList.contains('open')) return;
    if(e.key === 'Escape') closeCook();
    // Pfeiltasten und „T“ nicht beim Tippen und nicht mit Sondertasten (H82)
    const t = e.target, typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    if(typing || e.metaKey || e.ctrlKey || e.altKey) return;
    // 50er-Liste 3 Nr. 9: Leertaste = Weiter, Umschalt + Leertaste = Zurück – auch wenn der Fokus auf einem Knopf liegt (der Kochmodus
    // fokussiert beim Öffnen „Schließen“; Knöpfe gehen mit Enter). Nur Abhaken (Vorbereiten, Zutaten, Sterne) behält die Leertaste.
    if(e.key === ' ' && !(t && t.closest && cookOverlay.contains(t) && t.closest('label, summary, [role="radio"], [role="checkbox"], .prepRow, .cookStepIng, .ckDot'))){ e.preventDefault(); if(!cookDone || cookDone.hidden) (e.shiftKey ? cookPrev : cookNext)?.click(); return; }
    // 50er-Liste 4 Nr. 13: Ziffern 1–9 springen zum Schritt
    if(/^[1-9]$/.test(e.key) && !prepMode && Number(e.key) <= steps.length){ stepIdx = Number(e.key) - 1; ckKeyNav = true; renderCookStep(); ckKeyNav = false; return; }
    if(e.key === 'ArrowRight') { stepIdx++; ckKeyNav = true; renderCookStep(); ckKeyNav = false; }
    if(e.key === 'ArrowLeft') { stepIdx--; ckKeyNav = true; renderCookStep(); ckKeyNav = false; }
    if(e.key === 't' || e.key === 'T'){ const b = document.querySelector('#ckTimer [data-ck="go"]') || document.querySelector('#ckTimer [data-ck="stop"]') || cookStepText?.querySelector(".cookTime"); if(b){ e.preventDefault(); b.click(); } }
  });

  // Timer: Leiste im Kochmodus + kleiner Hinweis auf der Rezeptseite, solange einer läuft
  const cookTimers = $("#cookTimers");
  T?.bind(cookTimers);
  T?.onChange(()=>{ T.render(cookTimers); ckSyncBar(); });

  // Eigene Notizen & Bewertung (kochbuch.notes, wird mit dem Profil synchronisiert)
  const NOTES_KEY = "kochbuch.notes";
  const notesText = $("#notesText");
  const starsEl = $("#ratingStars");
  const ratingPill = $("#ratingPill");
  const notesHint = $("#notesHint");
  function noteEntry(){ return (ls.get(NOTES_KEY, {}) || {})[data.id] || {}; }
  function saveNote(patch){
    const all = ls.get(NOTES_KEY, {}) || {};
    const e = { ...(all[data.id] || {}), ...patch, t: Date.now() };
    if(e.tw && !Object.keys(e.tw).length) delete e.tw;
    if(!e.text && !e.rating && !e.tw) delete all[data.id]; else all[data.id] = e;
    ls.set(NOTES_KEY, all);
    saveHh(e);
  }
  // Haushalt (G67/G68): `kochbuch.hhnotes` = { <rezept>: { <name>: { r, n, u } } }, im Haushalt geteilt (ohne Haushalt nur eigene Daten)
  const HH_KEY = "kochbuch.hhnotes";
  const prof = ()=>{ try{ return JSON.parse(localStorage.getItem("kochbuch.profile") || "null"); }catch{ return null; } };
  const inHh = ()=>{ const p = prof(); return !!(p && p.household && (p.household.members || []).length > 1); };
  function saveHh(e){
    const p = prof(); if(!p || !p.name) return;
    const all = { ...(ls.get(HH_KEY, {}) || {}) }, cur = { ...(all[data.id] || {}) };
    const r = Number(e && e.rating) || 0, n = e && e.share ? String(e.text || "").slice(0, 400) : "";
    const old = cur[p.name];
    if(!r && !n){ if(!old) return; delete cur[p.name]; }
    else { if(old && old.r === r && (old.n || "") === n) return; cur[p.name] = { r, n, u: Date.now() }; }
    if(Object.keys(cur).length) all[data.id] = cur; else delete all[data.id];
    ls.set(HH_KEY, all);
  }
  function renderHh(){
    const box = $("#hhNotes"), row = $("#noteShareRow"), p = prof();
    if(row) row.hidden = !inHh();
    const share = $("#noteShare"); if(share) share.checked = !!noteEntry().share;
    if(!box) return;
    const cur = (ls.get(HH_KEY, {}) || {})[data.id] || {};
    const people = Object.entries(cur).filter(([, v])=> v && (v.r || v.n));
    const others = people.filter(([k])=> !p || k !== p.name);
    const rs = people.map(([, v])=> Number(v.r) || 0).filter(Boolean);
    if(!inHh() || (!others.length && rs.length < 2)){ box.hidden = true; box.innerHTML = ""; return; }
    const avg = rs.length ? (rs.reduce((a, b)=> a + b, 0) / rs.length).toLocaleString("de-DE", { maximumFractionDigits: 1 }) : "";
    const STAR = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" fill="currentColor"/></svg>';
    box.hidden = false;
    box.innerHTML = `<h3 class="hhNotesTitle">Im Haushalt${rs.length >= 2 ? ` <span class="hhAvg">${STAR} Ø ${avg} aus ${rs.length}</span>` : ""}</h3>`
      + others.map(([k, v])=> `<p class="hhNote"><span class="hhWho">${escS(k)}</span>${v.r ? ` <span class="hhStars" aria-label="${v.r} von 5">${STAR}${v.r}</span>` : ""}${v.n ? `<span class="hhText">${escS(v.n)}</span>` : ""}</p>`).join("");
  }
  $("#noteShare")?.addEventListener("change", (ev)=>{ saveNote({ share: ev.target.checked, text: (notesText?.value || "").trim() }); renderHh();
    if(notesHint) notesHint.textContent = ev.target.checked ? "Gespeichert · auch der Haushalt sieht die Notiz." : "Gespeichert · nur für dich sichtbar."; });
  function renderNotes(){
    const e = noteEntry();
    if(notesText && document.activeElement !== notesText) notesText.value = e.text || "";
    // Höhe nur bei Text messen und erst im nächsten Frame (beim Laden sonst eine zusätzliche, erzwungene Layout-Berechnung)
    if(notesText && notesText.value) requestAnimationFrame(autoGrow); else if(notesText) notesText.style.height = "";
    starsEl?.querySelectorAll(".star").forEach(b=>{
      const on = Number(b.dataset.star) <= (e.rating || 0);
      b.classList.toggle("on", on);
      b.setAttribute("aria-checked", Number(b.dataset.star) === e.rating ? "true" : "false");
    });
    if(ratingPill){
      ratingPill.hidden = !e.rating;
      ratingPill.innerHTML = e.rating ? `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" fill="currentColor"/></svg>${e.rating} von 5` : "";
      ratingPill.setAttribute("aria-label", e.rating ? `Deine Bewertung: ${e.rating} von 5` : "");
    }
  }
  function autoGrow(){
    if(!notesText) return;
    notesText.style.height = "auto";
    notesText.style.height = Math.max(56, notesText.scrollHeight) + "px";
  }
  starsEl?.addEventListener("click", (ev)=>{
    const b = ev.target.closest(".star"); if(!b) return;
    const n = Number(b.dataset.star);
    const was = noteEntry().rating || 0, now = was === n ? 0 : n;
    saveNote({ rating: now });   // gleicher Stern nochmal = Bewertung entfernen
    renderNotes(); renderHh(); lightTap();
    if(!(now > was && UI.starsFill?.(starsEl.querySelectorAll(".star"), was, now))) pop(b);
  });
  let noteTimer = null;
  notesText?.addEventListener("input", ()=>{
    autoGrow();
    clearTimeout(noteTimer);
    if(notesHint) notesHint.textContent = "Wird gespeichert …";
    noteTimer = setTimeout(()=>{
      saveNote({ text: notesText.value.trim() });
      if(notesHint) notesHint.textContent = noteEntry().share ? "Gespeichert · auch der Haushalt sieht die Notiz." : "Gespeichert · nur für dich sichtbar.";
    }, 600);
  });
  window.addEventListener("kochbuch:synced", ()=>{ renderNotes(); renderHh(); });
  renderNotes(); renderHh();
  // Bewertung im Haushalt einmal nachtragen (ältere Bewertungen von vor Dez. 2026)
  try{ const e0 = noteEntry(); if(e0.rating || e0.share) saveHh(e0); }catch{}

  if(new URLSearchParams(location.search).get('kochen') === '1'){
    history.replaceState(null, '', location.pathname);
    setTimeout(openCook, 50);
  }else{
    const o = ls.get(OPEN_KEY, null);
    if(o && o.id === data.id && Date.now() - (Number(o.t) || 0) < 3 * 3600e3) setTimeout(openCook, 50);
  }
  window.addEventListener("pagehide", ()=>{ try{ localStorage.removeItem(OPEN_KEY); }catch{} });

  // ---------- Eigene Änderungen bearbeiten (Dez. 2026) ----------
  // „Änderung an Zutat oder Schritt“ unter „Meine Notizen“: Blatt mit Auswahl (Zutaten, Schritte) und einer Zeile Text.
  // Liste der Änderungen darüber; Antippen öffnet sie wieder.
  const twSheet = $("#twSheet"), twOv = $("#twSheetOverlay"), twWhat = $("#twWhat"), twText = $("#twText");
  const short = (t, n)=>{ t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
  const twLabel = (k)=> k[0] === "i" ? (scaledIngredients().find((x)=> String(x.idx) === k.slice(1))?.item || "Zutat") : `Schritt ${Number(k.slice(1)) + 1}`;
  function renderTweakList(){
    const host = $("#twList"); if(!host) return;
    const tw = tweaks(), keys = Object.keys(tw).sort((a, b)=> a[0].localeCompare(b[0]) || Number(a.slice(1)) - Number(b.slice(1)));
    host.innerHTML = keys.map((k)=> `<button type="button" class="twItem pressable" data-tw="${k}"><span class="twWhere">${escHtml(twLabel(k))}</span><span class="twWhat">${escHtml(tw[k])}</span></button>`).join("");
  }
  function openTweak(k){
    if(!twSheet) return;
    const ings = scaledIngredients().filter((x)=> !x.section && x.item);
    twWhat.innerHTML = `<optgroup label="Zutaten">${ings.map((x)=> `<option value="i${x.idx}">${escHtml(short(x.item, 50))}</option>`).join("")}</optgroup>`
      + `<optgroup label="Schritte">${(steps.length ? steps : collectSteps()).map((t, i)=> `<option value="s${i}">${i + 1}. ${escHtml(short(t, 46))}</option>`).join("")}</optgroup>`;
    if(k) twWhat.value = k;
    twText.value = k ? tweakOf(k) : (tweakOf(twWhat.value) || "");
    $("#twDel").hidden = !(k && tweakOf(k));
    twOv?.classList.add("open"); twSheet.classList.add("open"); twSheet.setAttribute("aria-hidden", "false");
    setTimeout(()=> twText.focus(), 300);
  }
  function closeTweak(){ twOv?.classList.remove("open"); twSheet?.classList.remove("open"); twSheet?.setAttribute("aria-hidden", "true"); }
  function setTweak(k, t){
    const tw = { ...tweaks() };
    if(t) tw[k] = t.slice(0, 160); else delete tw[k];
    saveNote({ tw });
    renderIngredients(); paintStepTweaks(); renderCookIngredients(); renderTweakList();
  }
  twWhat?.addEventListener("change", ()=>{ twText.value = tweakOf(twWhat.value); $("#twDel").hidden = !tweakOf(twWhat.value); });
  $("#twAdd")?.addEventListener("click", ()=> openTweak(""));
  $("#twList")?.addEventListener("click", (e)=>{ const b = e.target.closest("[data-tw]"); if(b) openTweak(b.dataset.tw); });
  $("#twSave")?.addEventListener("click", ()=>{ const t = twText.value.trim(); setTweak(twWhat.value, t); closeTweak(); successTap(); UI.toast?.(t ? "Änderung gespeichert – steht jetzt direkt im Rezept" : "Änderung entfernt"); });
  twText?.addEventListener("keydown", (e)=>{ if(e.key === "Enter"){ e.preventDefault(); $("#twSave").click(); } });
  $("#twDel")?.addEventListener("click", ()=>{ const k = twWhat.value, old = tweakOf(k); setTweak(k, ""); closeTweak(); UI.toast?.("Änderung entfernt", { label: "Rückgängig", run: ()=> setTweak(k, old) }); });
  $("#twSheetClose")?.addEventListener("click", closeTweak); twOv?.addEventListener("click", closeTweak);
  window.addEventListener("kochbuch:synced", ()=>{ renderIngredients(); paintStepTweaks(); renderTweakList(); });

  // ---------- Rezept anpassen per Satz (K98): Vorschläge von /api/ai/adapt → eigene Änderungen (tw), Portionen optional ----------
  (async function(){
    const btn = $("#sheetAdaptBtn"), sh = $("#adaptSheet"), ov = $("#adaptSheetOverlay"), inp = $("#adaptIn"), go = $("#adaptGo"), out = $("#adaptOut"), save = $("#adaptSave");
    if(!btn || !sh) return;
    try{ if(!localStorage.getItem("kochbuch.profile")) return; const me = await window.KOCHBUCH_ACCOUNT?.me(); if(!(me && me.loggedIn && me.ai)) return; }catch{ return; }
    btn.hidden = false;
    let result = null;
    const close = ()=>{ ov?.classList.remove("open"); sh.classList.remove("open"); sh.setAttribute("aria-hidden", "true"); };
    btn.addEventListener("click", ()=>{
      document.getElementById("recipeSheetOverlay")?.classList.remove("open"); const rs = document.getElementById("recipeSheet"); rs?.classList.remove("open"); rs?.setAttribute("aria-hidden", "true");
      ov?.classList.add("open"); sh.classList.add("open"); sh.setAttribute("aria-hidden", "false");
      setTimeout(()=> inp.focus(), 300);
    });
    [$("#adaptSheetClose"), ov].forEach((el)=> el?.addEventListener("click", close));
    const run = async ()=>{
      const wish = inp.value.trim(); if(!wish){ inp.focus(); return; }
      const ings = scaledIngredients().filter((x)=> !x.section && x.item).map((x)=> ({ i: x.idx, text: `${fmtQty(x)} ${x.item}`.trim() }));
      const st = (steps.length ? steps : collectSteps()).map((t, i)=> ({ s: i, text: String(t).replace(/<[^>]+>/g, "") }));
      go.disabled = true; save.hidden = true; result = null; out.innerHTML = `<p class="sub">Der Koch überlegt …</p>`;
      try{
        const res = await fetch("/api/ai/adapt", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
          body: JSON.stringify({ wish, title: data.title, servings: Number(servingsInput?.value) || baseServings, ingredients: ings, steps: st }) });
        const d = await res.json().catch(()=> ({}));
        if(!res.ok) throw new Error(d.error || "Gerade keine Antwort");
        result = d;
        out.innerHTML = `<p class="aiWhy">${escHtml(d.summary || "")}</p>`
          + (d.servings ? `<p class="sub">Portionen: ${d.servings}</p>` : "")
          + (d.changes && d.changes.length ? `<ul class="aiList">${d.changes.map((c)=> `<li><span class="aiWhere">${escHtml(twLabel(c.kind + c.idx))}</span>${escHtml(c.text)}</li>`).join("")}</ul>` : "");
        save.hidden = !((d.changes && d.changes.length) || d.servings);
      }catch(e){ out.innerHTML = `<p class="sub aiErr">${escHtml(e.message || "Gerade keine Antwort")}</p>`; }
      finally{ go.disabled = false; }
    };
    go.addEventListener("click", run);
    inp.addEventListener("keydown", (e)=>{ if(e.key === "Enter"){ e.preventDefault(); run(); } });
    save.addEventListener("click", ()=>{
      if(!result) return;
      const old = { ...tweaks() }, oldServ = Number(servingsInput?.value) || baseServings, tw = { ...old };
      (result.changes || []).forEach((c)=>{ tw[c.kind + c.idx] = c.text; });
      saveNote({ tw }); if(result.servings) setServings(result.servings);
      renderIngredients(); paintStepTweaks(); renderCookIngredients(); renderTweakList();
      close(); successTap();
      UI.toast?.("Anpassung gespeichert – steht jetzt direkt im Rezept", { label: "Rückgängig", run: ()=>{ saveNote({ tw: old }); setServings(oldServ); renderIngredients(); paintStepTweaks(); renderCookIngredients(); renderTweakList(); } });
    });
  })();

  renderIngredients();
  renderFreezer();
  renderStats();
  renderTweakList();
  // Saison (Dez. 2026): „Saison: Kürbis“ in der Infozeile, wenn eine Zutat gerade Saison hat
  (function(){
    const pill = $("#seasonPill"); if(!pill || !U.seasonOf) return;
    const hit = U.seasonOf(scaledIngredients().map((i)=> i.item || "").join(" | "));
    if(!hit.length) return;
    pill.hidden = false; pill.textContent = `Saison: ${hit.slice(0, 2).join(", ")}`;
  })();
  // Gut zu wissen (Dez. 2026, 100er-Liste C27/C28/C30): Allergene (aus _plugins/recipe_facts.rb), Kühlschrank, Kühltruhe, Aufwärmen
  (function(){
    const box = $("#storeBox"), dl = $("#storeList"); if(!box || !dl || !U.storeInfo) return;
    const si = U.storeInfo({ ...data, sides: data.sides || [] });
    const al = Array.isArray(data.allergens) ? data.allergens : null;
    // C21 (Dez. 2026): scharfe Rezepte – was man für Kinder weglässt oder erst am Tisch dazugibt
    const heat = Number(document.querySelector(".kvHeat")?.dataset.heat || 0);
    const HOT = /chili|cayenne|sriracha|gochujang|gochugaru|jalape|habanero|harissa|sambal|peperoni|piment|tabasco|scharf|hot sauce|chipotle|nduja|wasabi/i;
    const hot = heat > 0 ? [...new Set((data.ingredients || []).filter((i)=> i && i.item && !i.section && HOT.test(i.item)).map((i)=> String(i.item).split(/[,(]/)[0].trim()))].slice(0, 4) : [];
    const kids = hot.length ? `${hot.join(", ")} weglassen oder erst am Tisch nachwürzen – oder die Kinderportion vorher abnehmen.` : "";
    if(!si && !al && !kids) return;
    const row = (k, v, note)=> v ? `<div class="storeRow"><dt>${k}</dt><dd>${escS(v)}${note ? `<span class="storeNote">${escS(note)}</span>` : ""}</dd></div>` : "";
    const alRow = al ? row("Allergene", al.length ? al.join(", ") : "keine der 14 Hauptallergene erkannt", "aus den Zutaten erkannt – bei Allergien die Packungen prüfen") : "";
    const kidRow = row("Für Kinder milder", kids);
    if(!si){ dl.innerHTML = alRow + kidRow; box.hidden = false; return; }
    dl.innerHTML = alRow + kidRow + row("Kühlschrank", si.days ? `${si.days} Tage, gut verschlossen${si.rice ? "; den Reis aber schnell abkühlen lassen und innerhalb eines Tages essen" : ""}` : "")
      + row("Kühltruhe", si.freezer ? si.freezer.replace(/^hält/, "Hält") : "") + row("Aufwärmen", si.reheat);
    box.hidden = false;
  })();
  // Arbeitszeit (Dez. 2026, 100er-Liste C23): „ca. 5 Std · davon ca. 40 Min Arbeit“, wenn der Großteil von allein gart
  (function(){
    const el = $("#activePill"); if(!el || !U.activeMin) return;
    const steps = [...document.querySelectorAll(".recipeBody ol li")].map((li)=>{ const c = li.cloneNode(true); c.querySelectorAll(".twNote, .afHint, .stepHead, .coreHint, .stepDur").forEach((n)=> n.remove()); return c.textContent; });
    const m = U.activeMin(steps, data.time, data.active);
    if(!m || m >= U.timeParts(data.time).active) return;
    const h = Math.floor(m / 60), r = m % 60;
    el.textContent = ` · davon ca. ${h ? h + " Std" + (r ? " " + r + " Min" : "") : r + " Min"} Arbeit`;
    el.hidden = false;
  })();

  // ---------- 50er-Liste 3, Rezeptseite (Dez. 2026) ----------
  // Nr. 1: „Letztes Mal ★★★★ · „Weniger Chili““ – eigene Bewertung und der Anfang der Notiz, nur wenn schon gekocht
  function paintLast(){
    const el = $("#lastTime"); if(!el) return;
    const e = getEntry(), n = noteEntry(), r = Number(n.rating) || 0;
    const txt = String(n.text || "").trim().split("\n").pop().replace(/^Fürs nächste Mal \([^)]*\):\s*/, "Fürs nächste Mal: ");
    if(!(e.cookedCount > 0) || (!r && !txt)){ el.hidden = true; return; }
    const short = txt.length > 70 ? txt.slice(0, 67).trim() + "…" : txt;
    el.innerHTML = `<span class="ltK">Letztes Mal</span>${r ? `<span class="ltStars" aria-label="${r} von 5 Sternen">${"★".repeat(r)}<span class="ltOff" aria-hidden="true">${"★".repeat(5 - r)}</span></span>` : ""}${short ? `<span class="ltNote">${escHtml(short)}</span>` : ""}`;
    el.hidden = false;
  }
  paintLast();
  window.addEventListener("storage", (ev)=>{ if(ev.key === NOTES_KEY || ev.key === statsKey) paintLast(); });
  window.addEventListener("kochbuch:synced", paintLast);
  $("#notesText")?.addEventListener("change", ()=> setTimeout(paintLast, 0));
  starsEl?.addEventListener("click", ()=> setTimeout(paintLast, 0));

  // Nr. 3: Zutaten kopieren (passend zu Portionen, Beilage und Fassung), z. B. für den Chat mit dem Partner
  $("#sheetCopyIngs")?.addEventListener("click", async ()=>{
    const lines = [`${data.title} – ${currentServings()} Portionen`];
    for(const i of scaledIngredients()){ if(i.section){ lines.push("", i.section + ":"); continue; } const q = fmtQty(i); lines.push(`• ${q && !/^nach Bedarf$/.test(q) ? q + " " : ""}${i.item || ""}${/^nach Bedarf$/.test(q) ? " (nach Bedarf)" : ""}`); }
    const text = lines.join("\n");
    let ok = false;
    try{ await navigator.clipboard.writeText(text); ok = true; }catch{}
    if(!ok){ try{ const ta = document.createElement("textarea"); ta.value = text; ta.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(ta); ta.select(); ok = document.execCommand("copy"); ta.remove(); }catch{} }
    document.getElementById("recipeSheetClose")?.click();
    UI.toast?.(ok ? "Zutaten kopiert" : "Kopieren ging nicht");
  });

  // Nr. 4: Ofen in der Infozeile („Ofen 200 °C“, mit Umluft/Ober-/Unterhitze, wenn das Rezept es sagt)
  (function(){
    const pill = $("#ovenPill"), out = $("#ovenText"); if(!pill || !out) return;
    const txt = stepEls.map((li)=> li.textContent).join(" \n ");
    const re = /(\d{2,3})\s*(?:–\s*\d{2,3}\s*)?°\s*C([^.\n]{0,40})/g; let m, hit = null;
    while((m = re.exec(txt))){
      const deg = Number(m[1]); if(deg < 100 || deg > 280) continue;
      const near = txt.slice(Math.max(0, m.index - 90), m.index + m[0].length + 10).toLowerCase();
      if(!/ofen|blech|backen|umluft|oberhitze|grill/.test(near) || /fritteuse|öl|fett|kerntemperatur/.test(near)) continue;
      const mode = /umluft/.test(near) ? " Umluft" : /ober-?\s*(?:und|\/)\s*unterhitze|ober-\s*\/?\s*unterhitze/.test(near) ? " Ober-/Unterhitze" : "";
      hit = `Ofen ${deg} °C${mode}`; break;
    }
    if(!hit) return;
    out.textContent = hit; pill.hidden = false;
  })();

  // Nr. 6: Dauer je Schritt – paintDur() steht bei paintSteps() (Varianten schreiben die Schritte neu)
  paintDur();
  cookedBtn?.addEventListener("click", ()=> setTimeout(paintLast, 0));

  // Nr. 7: Ähnliche Rezepte – „teilt 4 Zutaten“ (gleiche Hauptzutaten, ohne Salz/Öl/Gewürze)
  (function(){
    const cards = [...document.querySelectorAll(".similarSection a.linkCard")]; if(!cards.length || !U.nameKey) return;
    const BASIC = /^(salz|pfeffer|öl|olivenöl|wasser|zucker|butter|mehl|knoblauch|zwiebel|pflanzenöl|sonnenblumenöl|rapsöl|paprikapulver|chili)/;
    const key = (n)=> U.nameKey(U.shopName ? U.shopName(n) : n);
    const mine = new Set((data.ingredients || []).filter((i)=> i && i.item && !i.section).map((i)=> key(i.item)).filter((k)=> k && !BASIC.test(k)));
    if(!mine.size) return;
    fetch("/assets/recipes-min.json").then((r)=> r.json()).then((all)=>{
      for(const a of cards){
        const r = all[a.getAttribute("href")]; if(!r || !r.i) continue;
        const n = new Set(r.i.map(key).filter((k)=> mine.has(k))).size;
        if(n < 2) continue;
        const body = a.querySelector(".rcBody"); if(!body || body.querySelector(".simShare")) continue;
        const p = document.createElement("p"); p.className = "simShare"; p.textContent = `teilt ${n} Zutaten`; body.appendChild(p);
      }
    }).catch(()=>{});
  })();

  // ---------- 50er-Liste 4 (Dez. 2026), Rezeptseite ----------
  // Nr. 1: Zutat lange drücken (oder Rechtsklick) → nur diese Zutat auf die Einkaufsliste, mit Rückgängig
  (function(){
    if(!listEl) return;
    let hold = null, sx = 0, sy = 0, fired = false;
    const fire = (row)=>{
      const it = scaledIngredients().find((x)=> !x.section && String(x.idx) === row.dataset.id); if(!it) return;
      const before = localStorage.getItem("kochbuch.shopping");
      U.mergeIntoShopping([it], data.title || "");
      fired = true; successTap();
      UI.toast?.(`${String(it.item).replace(/\s*\(.*\)\s*$/, "")} auf der Liste`, [{ label: "Rückgängig", run: ()=>{ try{ before === null ? localStorage.removeItem("kochbuch.shopping") : localStorage.setItem("kochbuch.shopping", before); }catch{} } }, { label: "Liste öffnen", run: ()=>{ location.href = "/shopping/"; } }]);
    };
    listEl.addEventListener("pointerdown", (e)=>{ const row = e.target.closest(".uRow"); if(!row || e.button > 0) return; fired = false; sx = e.clientX; sy = e.clientY; hold = setTimeout(()=>{ hold = null; fire(row); }, 550); });
    listEl.addEventListener("pointermove", (e)=>{ if(hold && Math.hypot(e.clientX - sx, e.clientY - sy) > 8){ clearTimeout(hold); hold = null; } });
    ["pointerup", "pointercancel", "pointerleave"].forEach((t)=> listEl.addEventListener(t, ()=>{ if(hold){ clearTimeout(hold); hold = null; } }));
    listEl.addEventListener("click", (e)=>{ if(fired){ e.preventDefault(); e.stopPropagation(); fired = false; } }, true);
    listEl.addEventListener("contextmenu", (e)=>{ const row = e.target.closest(".uRow"); if(!row) return; e.preventDefault(); if(!fired) fire(row); fired = false; });
  })();

  // Nr. 2: „Display an lassen“ (Mehr-Menü) – Wake Lock auch ohne Kochmodus, bis zum Verlassen der Seite
  (function(){
    const b = $("#sheetAwake"); if(!b) return;
    if(!("wakeLock" in navigator)){ b.hidden = true; return; }
    let lock = null, want = false;
    const paint = ()=>{ b.setAttribute("aria-checked", String(want)); const l = b.querySelector("[data-label]"); if(l) l.textContent = want ? "Display bleibt an" : "Display an lassen"; };
    const take = async ()=>{ try{ if(want && !lock && document.visibilityState === "visible"){ lock = await navigator.wakeLock.request("screen"); lock.addEventListener?.("release", ()=>{ lock = null; }); } }catch{ want = false; paint(); UI.toast?.("Das Display bleibt hier nicht von selbst an"); } };
    b.addEventListener("click", async ()=>{ want = !want; paint(); if(want){ await take(); if(want) UI.toast?.("Display bleibt an, solange das Rezept offen ist"); } else { try{ await lock?.release(); }catch{} lock = null; } lightTap(); });
    document.addEventListener("visibilitychange", ()=>{ if(want && document.visibilityState === "visible") take(); });
    paint();
  })();

  // Nr. 3: „12 Zutaten · 5 Schritte“ in der Infozeile
  (function(){
    const el = $("#countPill"), out = $("#countText"); if(!el || !out) return;
    let n = 0; for(const i of data.ingredients || []){ if(i && i.section && /^Dazu:|^Für die Heißluftfritteuse/.test(i.section)) break; if(i && !i.section) n++; }   // ohne gewählte Beilage
    const k = stepEls.length; if(!n || !k) return;
    out.textContent = `${n} Zutaten · ${k} ${k === 1 ? "Schritt" : "Schritte"}`; el.hidden = false;
  })();

  // Nr. 4: Haken der Schritte zurücksetzen (am Fortschritt „2 von 5 Schritten erledigt“)
  if(stepProg){
    stepProg.addEventListener("click", (e)=>{
      if(!e.target.closest("[data-steps-reset]")) return;
      const all = ls.get(STEPS_KEY, {}) || {}, old = all[data.id]; delete all[data.id]; ls.set(STEPS_KEY, all); renderSteps(); paintProgReset(); lightTap();
      UI.toast?.("Haken entfernt", { label: "Rückgängig", run: ()=>{ const a2 = ls.get(STEPS_KEY, {}) || {}; a2[data.id] = old; ls.set(STEPS_KEY, a2); renderSteps(); paintProgReset(); } });
    });
  }
  function paintProgReset(){
    if(!stepProg || stepProg.hidden || stepProg.querySelector("[data-steps-reset]")) return;
    const b = document.createElement("button"); b.type = "button"; b.className = "stepReset pressable"; b.dataset.stepsReset = ""; b.textContent = "Zurücksetzen"; stepProg.appendChild(b);
  }
  paintProgReset();
  stepEls.forEach((li)=> li.addEventListener("click", ()=> setTimeout(paintProgReset, 0)));

  // Nr. 5: Schritt lange drücken → Kochmodus direkt bei diesem Schritt
  stepEls.forEach((li, i)=>{
    let hold = null, sx = 0, sy = 0, fired = false;
    li.addEventListener("pointerdown", (e)=>{ if(e.button > 0 || e.target.closest("a, button")) return; fired = false; sx = e.clientX; sy = e.clientY; hold = setTimeout(()=>{ hold = null; fired = true; openCookAt(i); }, 600); });
    li.addEventListener("pointermove", (e)=>{ if(hold && Math.hypot(e.clientX - sx, e.clientY - sy) > 8){ clearTimeout(hold); hold = null; } });
    ["pointerup", "pointercancel", "pointerleave"].forEach((t)=> li.addEventListener(t, ()=>{ if(hold){ clearTimeout(hold); hold = null; } }));
    li.addEventListener("click", (e)=>{ if(fired){ e.preventDefault(); e.stopImmediatePropagation(); fired = false; } }, true);
  });
  function openCookAt(i){
    openCook();
    const k = stepOrig.length ? stepOrig.indexOf(i) : i;
    if(k < 0 || k >= steps.length) return;
    if(prepMode) showPrep(false);
    stepIdx = k; renderCookStep(); successTap();
  }
  window.KOCHBUCH_OPENCOOK_AT = openCookAt;

  // Nr. 6: „Originalrezept: 4 Portionen · Zurücksetzen“
  if(ingBase){
    new MutationObserver(()=>{ if(!ingBase.hidden && currentServings() !== baseServings && !ingBase.querySelector(".baseReset")){ const b = document.createElement("button"); b.type = "button"; b.className = "baseReset pressable"; b.textContent = "Zurücksetzen"; b.addEventListener("click", ()=>{ setServings(baseServings); try{ paintServQ(); }catch{} }); ingBase.firstChild && ingBase.insertBefore(b, ingBase.querySelector(".scaleHint")); } }).observe(ingBase, { childList: true, attributes: true, attributeFilter: ["hidden"] });
  }

  // Nr. 7: Rezeptfoto antippen = groß ansehen (Escape/Antippen schließt)
  (function(){
    const img = document.querySelector(".recipeHeroImg"); if(!img) return;
    img.style.cursor = "zoom-in";
    img.addEventListener("click", ()=>{
      const box = document.createElement("div"); box.className = "photoBig"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Foto groß"); box.tabIndex = -1;
      box.innerHTML = `<img alt="${escHtml(data.title || "")}" src="${escHtml(img.currentSrc || img.src)}"><button type="button" class="photoBigX" aria-label="Schließen"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>`;
      const close = ()=>{ box.remove(); document.removeEventListener("keydown", esc); img.focus?.(); };
      const esc = (e)=>{ if(e.key === "Escape") close(); };
      box.addEventListener("click", close); document.addEventListener("keydown", esc);
      document.body.appendChild(box); requestAnimationFrame(()=> box.classList.add("in")); box.focus();
    });
  })();

  // Nr. 8: Tastenkürzel auf der Rezeptseite: F = Favorit, + / − = Portionen
  document.addEventListener("keydown", (e)=>{
    if(cookOverlay?.classList.contains("open") || e.metaKey || e.ctrlKey || e.altKey || document.querySelector(".sheet.open")) return;
    const t = e.target; if(t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if(e.key === "f" || e.key === "F"){ e.preventDefault(); favBtn?.click(); }
    else if(e.key === "+" || e.key === "="){ e.preventDefault(); setServings(currentServings() + 1); try{ paintServQ(); }catch{} }
    else if(e.key === "-"){ e.preventDefault(); setServings(currentServings() - 1); try{ paintServQ(); }catch{} }
  });

  // ---------- 50er-Liste 4, Kochmodus ----------
  // Nr. 10: Timer in der Leiste antippen (nicht auf seine Knöpfe) → zum Schritt des Timers
  $("#cookTimers")?.addEventListener("click", (e)=>{
    if(e.target.closest("button")) return;
    const el = e.target.closest("[data-id]"); if(!el || !T) return;
    const tm = T.list().find((x)=> String(x.id) === el.dataset.id && x.title === (data.title || "")); if(!tm) return;
    const m = String(tm.label || "").match(/^Schritt (\d+) ·/); if(!m) return;
    const k = Number(m[1]) - 1; if(k < 0 || k >= steps.length || k === stepIdx) return;
    if(prepMode) showPrep(false);
    setTab("steps"); stepIdx = k; renderCookStep(); lightTap();
  });
  // Nr. 14: Kochdauer merken (ab „Los geht’s“/erstem Öffnen dieses Rezepts in dieser Sitzung)
  const START_KEY = "kochbuch.ui.cookStart";
  cookingQuick?.addEventListener("click", ()=>{ try{ const s = JSON.parse(sessionStorage.getItem(START_KEY) || "null"); if(!s || s.id !== data.id) sessionStorage.setItem(START_KEY, JSON.stringify({ id: data.id, t: Date.now() })); }catch{} });
  // Nr. 16: Abschluss teilen („Heute gekocht: …“)
  $("#cdShare")?.addEventListener("click", async ()=>{
    const r = Number(noteEntry().rating) || 0;
    const text = `Heute gekocht: ${data.title}${r ? " " + "★".repeat(r) : ""}`;
    try{ if(navigator.share){ await navigator.share({ text, url: location.origin + location.pathname }); return; } }catch(err){ if(err && err.name === "AbortError") return; }
    try{ await navigator.clipboard.writeText(text + " – " + location.origin + location.pathname); UI.toast?.("Kopiert"); }catch{}
  });
})();
// Fotofarbe (Dez. 2026, Standard-Look): die kräftigste Farbe des Rezeptfotos färbt den Grund unter dem Foto ganz leicht
// (wie Apple Music unter einem Album). Antippbares bleibt grün; Text unverändert. Nur Standard-Look, Ergebnis je Rezept gemerkt.
(()=>{
  const root = document.documentElement;
  if(root.classList.contains("skin") || root.classList.contains("retro")) return;
  const img = document.querySelector(".recipeHeroImg"), D = window.RECIPE_DATA;
  if(!img || !D) return;
  const KEY = "kochbuch.ui.photoTint2";
  let memo = {}; try{ memo = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; }catch{}
  const apply = (c)=>{ if(!c) return; document.body.style.setProperty("--photo", c); document.body.classList.add("hasPhotoTint"); };
  if(memo[D.id]){ apply(memo[D.id]); return; }
  function pick(){
    try{
      const c = document.createElement("canvas"), n = 28; c.width = n; c.height = n;
      const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, n, n);
      const px = x.getImageData(0, 0, n, n).data;
      let r = 0, g = 0, b = 0, w = 0;
      for(let i = 0; i < px.length; i += 4){
        const R = px[i] / 255, G = px[i + 1] / 255, B = px[i + 2] / 255;
        const mx = Math.max(R, G, B), mn = Math.min(R, G, B), l = (mx + mn) / 2, d = mx - mn;
        if(l < .18 || l > .85 || d < .15) continue;                       // Teller, Tisch, Schatten zählen nicht
        const s = d / (1 - Math.abs(2 * l - 1)); if(s < .4) continue;
        const wt = s * s * s;
        r += R * wt; g += G * wt; b += B * wt; w += wt;
      }
      if(w < .5) return;
      // nur den Farbton übernehmen, Sättigung/Helligkeit fest – sonst wird aus jedem Foto ein blasses Beige
      const R = r / w, G = g / w, B = b / w, mx = Math.max(R, G, B), mn = Math.min(R, G, B), dd = mx - mn || 1e-6;
      let h = mx === R ? ((G - B) / dd) % 6 : mx === G ? (B - R) / dd + 2 : (R - G) / dd + 4; h = (h * 60 + 360) % 360;
      const hex = `hsl(${Math.round(h)} 62% 44%)`;
      memo[D.id] = hex; try{ localStorage.setItem(KEY, JSON.stringify(memo)); }catch{}
      apply(hex);
    }catch{}
  }
  // Erst wenn der Browser Luft hat (beim ersten Besuch eines Rezepts ~20–30 ms Bildauswertung), danach gemerkt
  const later = ()=> (window.requestIdleCallback ? requestIdleCallback(pick, { timeout: 1500 }) : setTimeout(pick, 300));
  if(img.complete && img.naturalWidth) later(); else img.addEventListener("load", later, { once: true });
})();

// Sprungmarken (Dez. 2026, H76): oben in der Zubereitung „Springen zu: Tipps · Notizen · Ähnliche“, scrollt unter den klebenden Umschalter
(()=>{
  const pane = document.getElementById("stepsPane"); if(!pane) return;
  const targets = [
    ["Tipps", document.getElementById("tipps")],
    ["Notizen", document.getElementById("notesTitle")],
    ["Ähnliche Rezepte", document.getElementById("similarTitle")],
  ].filter(([, el])=> el);
  if(targets.length < 2) return;
  const nav = document.createElement("nav");
  nav.className = "jumpRow"; nav.setAttribute("aria-label", "Springen zu");
  nav.innerHTML = targets.map(([t, el])=> `<a class="jumpLink pressable" href="#${el.id}">${t}</a>`).join("");
  const firstStepsHead = pane.querySelector("h2");
  (firstStepsHead && firstStepsHead.parentNode === pane ? firstStepsHead : pane.firstElementChild)?.insertAdjacentElement("beforebegin", nav);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  nav.addEventListener("click", (e)=>{
    const a = e.target.closest("a.jumpLink"); if(!a) return;
    const el = document.getElementById(a.getAttribute("href").slice(1)); if(!el) return;
    e.preventDefault();
    const wrap = document.getElementById("recipeSegWrap");
    const stick = wrap && getComputedStyle(wrap).display !== "none" ? (parseFloat(getComputedStyle(wrap).top) || 0) + wrap.offsetHeight : 0;
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - stick - 16, behavior: reduce.matches ? "auto" : "smooth" });
    if(!el.hasAttribute("tabindex")){ el.setAttribute("tabindex", "-1"); el.classList.add("jumpTarget"); }
    el.focus({ preventScroll: true });
  });
})();
