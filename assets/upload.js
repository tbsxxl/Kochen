// Rezept hochladen: Formular → Worker (/api/recipes) → Commit ins Repository → Cloudflare baut neu.
(function(){
  const $ = (s)=>document.querySelector(s);
  const A = window.KOCHBUCH_ACCOUNT;
  const UI = window.KOCHBUCH_UI || {};
  const U = window.KOCHBUCH_UTILS || { sectionOf: (i)=> (i && i.section) || "" };
  const DRAFT_KEY = "kochbuch.ui.uploadDraft";
  const form = $("#uploadForm"), gate = $("#uploadGate"), done = $("#uploadDone");
  const esc = (s)=>String(s??"").replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
  if(!form || !A) return;
  const params = new URLSearchParams(location.search);
  const EDIT_PATH = params.get("bearbeiten") || "";        // z. B. _recipes/xyz.md
  const EDIT_PDF = params.get("pdf") || "";
  const BACK_URL = /^\/rezepte\//.test(params.get("zurueck") || "") ? params.get("zurueck") : "/";
  const editing = !!EDIT_PATH;
  let editSidesAt = 0;   // sides_at des bearbeiteten Rezepts bleibt erhalten
  let editSubs = null;   // eigene Ersatz-Tipps (subs:) bleiben beim Bearbeiten erhalten
  let editVar = null, editVarLabel = "", editVarBase = "";   // Varianten (z. B. Hähnchenbrust) bleiben beim Bearbeiten erhalten
  let editAf = null, editSidesAf = [], editActive = "", editNoVeg = false;   // airfryer-Variante und sides_airfryer bleiben beim Bearbeiten erhalten
  const SUG_ID = params.get("vorschlag") || "";               // Besitzer prüft einen Vorschlag
  const reviewing = !editing && !!SUG_ID;
  const rowsMode = editing || reviewing;                      // Zutaten als Zeilen statt Freitext
  let suggesting = false;                                     // Mitglied schlägt ein Rezept vor
  let editSha = null;

  // ---------- Zutaten erkennen ----------
  const UNITS = ["g","kg","mg","ml","l","cl","dl","el","tl","prise","prisen","stück","stk","stk.","dose","dosen","bund","zehe","zehen",
    "scheibe","scheiben","packung","packungen","pck","pck.","päckchen","becher","tasse","tassen","msp","msp.","handvoll","blatt","blätter",
    "zweig","zweige","glas","gläser","würfel","liter","gramm","cm","stange","stangen","knolle","knollen","kopf","köpfe","schuss","spritzer","tropfen","beutel","netz"];
  const UNIT_CASE = { el:"EL", tl:"TL", "stk":"Stk.", "stk.":"Stk.", pck:"Pck.", "pck.":"Pck.", msp:"Msp.", "msp.":"Msp.", liter:"l", gramm:"g" };
  const FRAC = { "½":0.5, "¼":0.25, "¾":0.75, "⅓":1/3, "⅔":2/3 };

  function parseQty(s){
    s = s.trim();
    if(FRAC[s] !== undefined) return FRAC[s];
    const mixed = s.match(/^(\d+)\s*([½¼¾⅓⅔])$/);
    if(mixed) return Number(mixed[1]) + FRAC[mixed[2]];
    const frac = s.match(/^(\d+)\/(\d+)$/);
    if(frac) return Number(frac[1]) / Number(frac[2]);
    if(/^\d+(?:[.,]\d+)?$/.test(s)) return Number(s.replace(",", "."));
    return s.replace(/\s*-\s*/, "–");
  }
  function unitLabel(u){
    const k = u.toLowerCase();
    if(UNIT_CASE[k]) return UNIT_CASE[k];
    if(["g","kg","mg","ml","l","cl","dl","cm"].includes(k)) return k;
    return u.charAt(0).toUpperCase() + u.slice(1);
  }
  // „## Knusperpanade“, „*Knusperpanade*“ oder „Knusperpanade:“ = Zwischenüberschrift
  function sectionLine(line){
    const t = line.trim();
    let m = t.match(/^#{1,3}\s+(.+)$/) || t.match(/^\*+([^*].*?)\*+:?$/) || t.match(/^([^\d:][^:]{0,40}):$/);
    return m ? m[1].trim() : "";
  }
  function parseIngredient(line){
    const sec = sectionLine(line);
    if(sec) return { section: sec };
    let s = line.replace(/^\s*[-•*–]\s*/, "").trim();
    if(!s) return null;
    let qty = "", unit = "";
    if(/\b(nach bedarf|n\.\s?b\.)\s*$/i.test(s)){ qty = "n. B."; s = s.replace(/[,\s]*(nach bedarf|n\.\s?b\.)\s*$/i, "").trim(); }
    const m = s.match(/^((?:\d+\s*[½¼¾⅓⅔]|\d+\/\d+|\d+(?:[.,]\d+)?(?:\s*[-–]\s*\d+(?:[.,]\d+)?)?|[½¼¾⅓⅔]))\s*(.*)$/);
    if(m && !qty){
      qty = parseQty(m[1]);
      s = m[2];
      const u = s.match(/^([A-Za-zÄÖÜäöüß]+\.?)(?=\s|$)/);
      if(u && UNITS.includes(u[1].toLowerCase())){ unit = unitLabel(u[1]); s = s.slice(u[1].length).trim(); }
    }
    s = s.replace(/^(von|vom)\s+/i, "");
    return { qty, unit, item: s };
  }
  const ingredients = ()=> rowsMode ? rowIngredients() : $("#ingIn").value.split(/\n+/).map(parseIngredient).filter(i=>i && (i.item || i.section));

  // ---------- Zutaten als Zeilen (Bearbeiten) ----------
  const rowsEl = $("#ingRows");
  function fmtQty(q){ return typeof q === "number" ? String(Math.round(q*1000)/1000).replace(".", ",") : String(q ?? ""); }
  function addRow(i = { qty:"", unit:"", item:"" }){
    const sec = U.sectionOf(i);
    if(sec || i.isSection){
      const row = document.createElement("div");
      row.className = "ingRow ingRowSection";
      row.innerHTML = `<input class="fieldInput ingItem" placeholder="Zwischenüberschrift, z. B. Knusperpanade" value="${esc(sec)}" aria-label="Zwischenüberschrift">
        <button type="button" class="ingRowDel" aria-label="Überschrift entfernen"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>`;
      row.querySelector(".ingRowDel").addEventListener("click", ()=> row.remove());
      rowsEl.appendChild(row);
      return row;
    }
    const row = document.createElement("div");
    row.className = "ingRow";
    row.innerHTML = `<input class="fieldInput ingQty" placeholder="Menge" value="${esc(fmtQty(i.qty))}" aria-label="Menge">
      <input class="fieldInput ingUnit" placeholder="Einheit" value="${esc(i.unit || "")}" aria-label="Einheit">
      <input class="fieldInput ingItem" placeholder="Zutat" value="${esc(i.item || "")}" aria-label="Zutat">
      <button type="button" class="ingRowDel" aria-label="Zutat entfernen"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>`;
    row.querySelector(".ingRowDel").addEventListener("click", ()=> row.remove());
    rowsEl.appendChild(row);
    return row;
  }
  function rowIngredients(){
    return Array.from(rowsEl.querySelectorAll(".ingRow")).map(r=>{
      if(r.classList.contains("ingRowSection")) return { section: r.querySelector(".ingItem").value.trim(), item: "" };
      const raw = r.querySelector(".ingQty").value.trim();
      const n = Number(raw.replace(",", "."));
      return { qty: raw !== "" && isFinite(n) ? n : raw, unit: r.querySelector(".ingUnit").value.trim(), item: r.querySelector(".ingItem").value.trim() };
    }).filter(i=>i.item || i.section).map(i=> i.section ? { section: i.section } : i);
  }
  $("#ingRowAdd").addEventListener("click", ()=> addRow().querySelector(".ingQty").focus());
  $("#ingSecAdd")?.addEventListener("click", ()=> addRow({ isSection: true }).querySelector(".ingItem").focus());
  // Nummern/Aufzählungszeichen am Zeilenanfang entfernen (aber **fett** am Anfang behalten)
  const steps = ()=> $("#stepsIn").value.split(/\n+/).map(s=>s.replace(/^\s*(?:\d+[.)]\s+|[-•*]\s+)/, "").trim()).filter(Boolean);

  function renderIngPreview(){
    const list = ingredients();
    $("#ingPreview").innerHTML = list.length ? list.map(i=>{
      if(i.section) return `<div class="ingPrevRow ingPrevSection">${esc(i.section)}</div>`;
      const q = typeof i.qty === "number" ? String(Math.round(i.qty*100)/100).replace(".", ",") : i.qty;
      return `<div class="ingPrevRow"><span class="ingPrevQty">${esc(`${q} ${i.unit}`.trim()) || "—"}</span><span>${esc(i.item)}</span></div>`;
    }).join("") : "";
  }

  // ---------- Foto ----------
  let photo = null; // { jpg, webp480, webp960 } als Base64
  let photoFile = null;
  function loadImage(file){
    return new Promise((resolve, reject)=>{
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = ()=>{ URL.revokeObjectURL(url); resolve(img); };
      img.onerror = ()=>{ URL.revokeObjectURL(url); reject(new Error("Das Foto konnte nicht gelesen werden.")); };
      img.src = url;
    });
  }
  function toB64(canvas, type, quality){
    return new Promise((resolve)=>{
      canvas.toBlob((blob)=>{
        if(!blob || blob.type !== type) return resolve(null);
        const r = new FileReader();
        r.onload = ()=> resolve(String(r.result).split(",")[1]);
        r.readAsDataURL(blob);
      }, type, quality);
    });
  }
  function draw(img, sx, sw, width, sy = 0, sh = img.naturalHeight){
    const h = sh;
    const w = Math.min(width, sw);
    const c = document.createElement("canvas");
    c.width = Math.round(w); c.height = Math.round(h * w / sw);
    const ctx = c.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, sx, sy, sw, h, 0, 0, c.width, c.height);
    return c;
  }
  // Bildausschnitt (Dez. 2026, 100er-Liste F61): Format (wie fotografiert · 16:9 · 4:3 · quadratisch) und Lage des Ausschnitts (Regler)
  function cropBox(img, edge){
    const fmt = $("#cropFmt")?.value || "", pos = Number($("#cropPos")?.value ?? 50) / 100;
    let sx = edge, sw = img.naturalWidth - 2 * edge, sy = 0, sh = img.naturalHeight;
    const ratio = { "16:9": 16 / 9, "4:3": 4 / 3, "1:1": 1 }[fmt];
    const posRow = $("#cropPosRow");
    if(!ratio){ if(posRow) posRow.hidden = true; return { sx, sw, sy, sh }; }
    if(sw / sh > ratio){ const nw = Math.round(sh * ratio); sx += Math.round((sw - nw) * pos); sw = nw; if(posRow){ posRow.hidden = false; $("#cropPosLabel").textContent = "links ↔ rechts"; } }
    else{ const nh = Math.round(sw / ratio); sy = Math.round((sh - nh) * pos); sh = nh; if(posRow){ posRow.hidden = false; $("#cropPosLabel").textContent = "oben ↔ unten"; } }
    return { sx, sw, sy, sh };
  }
  async function processPhoto(){
    if(!photoFile){ photo = null; return; }
    const img = await loadImage(photoFile);
    const crop = $("#cropIn").checked ? Math.round(img.naturalWidth * 0.07) : 0;
    const { sx, sw, sy, sh } = cropBox(img, crop);
    const main = draw(img, sx, sw, 1600, sy, sh);
    const jpg = await toB64(main, "image/jpeg", 0.82);
    if(!jpg) throw new Error("Das Foto konnte nicht umgewandelt werden.");
    const webp480 = await toB64(draw(img, sx, sw, 480, sy, sh), "image/webp", 0.78);
    const webp960 = webp480 ? await toB64(draw(img, sx, sw, 960, sy, sh), "image/webp", 0.78) : null;
    photo = { jpg, webp480, webp960 };
    const prev = $("#photoPreview");
    prev.src = main.toDataURL("image/jpeg", 0.7);
    prev.hidden = false;
    $("#photoEmpty").hidden = true;
  }
  $("#photoIn").addEventListener("change", async (e)=>{
    photoFile = e.target.files && e.target.files[0] || null;
    try{ await processPhoto(); }catch(err){ showErr(err); }
  });
  $("#cropIn").addEventListener("change", ()=>{ processPhoto().catch(showErr); });
  $("#cropFmt")?.addEventListener("change", ()=>{ processPhoto().catch(showErr); });
  let cropT = 0;
  $("#cropPos")?.addEventListener("input", ()=>{ clearTimeout(cropT); cropT = setTimeout(()=> processPhoto().catch(showErr), 120); });

  // ---------- Weitere Kategorien ----------
  const extra = new Set();
  $("#extraCats").addEventListener("click", (e)=>{
    const b = e.target.closest("[data-cat]"); if(!b) return;
    const c = b.dataset.cat;
    extra.has(c) ? extra.delete(c) : extra.add(c);
    b.setAttribute("aria-pressed", String(extra.has(c)));
    b.classList.toggle("pillToggleActive", extra.has(c));
    saveDraft();
  });

  // ---------- Entwurf ----------
  const FIELDS = ["titleIn","subtitleIn","sourceIn","catIn","timeIn","servIn","formIn","tagsIn","ingIn","stepsIn","prepIn","notesIn"];
  // Vorbereiten: eine Aufgabe pro Zeile; „zuerst:“ = gleich anstellen, „später:“ = erst während des Kochens
  const prepLines = ()=> ($("#prepIn")?.value || "").split(/\n+/).map((l)=> l.replace(/^\s*[-•*]\s+/, "").trim()).filter(Boolean).map((l)=>{
    const m = l.match(/^(zuerst|später|spaeter)\s*:\s*(.+)$/i);
    return m ? { kind: /^zuerst/i.test(m[1]) ? "start" : "later", text: m[2] } : { kind: "task", text: l };
  });
  const prepText = (list)=> (Array.isArray(list) ? list : []).map((p)=> typeof p === "string" ? p : p && p.start ? "zuerst: " + p.start : p && p.later ? "später: " + p.later : (p && p.text) || "").filter(Boolean).join("\n");

  // ---------- Stichwörter zum Antippen (Liste aus _data/tags.yml) ----------
  const tagList = ()=> $("#tagsIn").value.split(",").map(s=>s.trim()).filter(Boolean);
  function syncTagChips(){
    const cur = new Set(tagList().map(t=>t.toLowerCase()));
    document.querySelectorAll("#tagPicker [data-tag]").forEach(b=>{
      const on = cur.has(b.dataset.tag.toLowerCase());
      b.setAttribute("aria-pressed", String(on)); b.classList.toggle("pillToggleActive", on);
    });
  }
  // Beilagen zur Auswahl (Dez. 2026): Schlüssel aus _data/sides.yml
  $("#sidePicker")?.addEventListener("click", (e)=>{
    const b = e.target.closest("[data-side]"); if(!b) return;
    const on = b.getAttribute("aria-pressed") !== "true";
    b.setAttribute("aria-pressed", String(on)); b.classList.toggle("pillToggleActive", on);
  });
  $("#tagPicker")?.addEventListener("click", (e)=>{
    const b = e.target.closest("[data-tag]"); if(!b) return;
    const t = b.dataset.tag, cur = tagList();
    const i = cur.findIndex(x=>x.toLowerCase() === t.toLowerCase());
    if(i >= 0) cur.splice(i, 1); else cur.push(t);
    $("#tagsIn").value = cur.join(", ");
    syncTagChips(); saveDraft();
  });
  $("#tagsIn").addEventListener("input", syncTagChips);
  function saveDraft(){
    if(rowsMode) return;
    const d = { extra: [...extra] };
    FIELDS.forEach(id=> d[id] = $("#"+id).value);
    try{ localStorage.setItem(DRAFT_KEY, JSON.stringify(d)); }catch{}
  }
  function loadDraft(){
    let d = null;
    try{ d = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null"); }catch{}
    if(!d) return;
    FIELDS.forEach(id=>{ if(d[id] != null) $("#"+id).value = d[id]; });
    (d.extra || []).forEach(c=>{
      const b = document.querySelector(`#extraCats [data-cat="${CSS.escape(c)}"]`);
      if(b){ extra.add(c); b.setAttribute("aria-pressed","true"); b.classList.add("pillToggleActive"); }
    });
  }
  form.addEventListener("input", ()=>{ saveDraft(); renderIngPreview(); });

  // Entwürfe (Dez. 2026, 100er-Liste F60): mehrere halbfertige Rezepte ablegen (höchstens 10, nur dieses Gerät). Der gerade bearbeitete
  // bleibt wie bisher unter DRAFT_KEY; „Weiterarbeiten“ tauscht ihn mit dem gewählten (der offene wandert dabei in die Liste).
  const DRAFTS_KEY = "kochbuch.ui.uploadDrafts";
  const draftsGet = ()=>{ try{ const v = JSON.parse(localStorage.getItem(DRAFTS_KEY) || "[]"); return Array.isArray(v) ? v : []; }catch{ return []; } };
  const draftsSet = (v)=>{ try{ localStorage.setItem(DRAFTS_KEY, JSON.stringify(v.slice(0, 10))); }catch{} renderDrafts(); };
  const curDraft = ()=>{ try{ return JSON.parse(localStorage.getItem(DRAFT_KEY) || "null"); }catch{ return null; } };
  const hasContent = (d)=> d && (String(d.titleIn || "").trim() || String(d.ingIn || "").trim() || String(d.stepsIn || "").trim());
  function clearForm(){
    FIELDS.forEach((id)=>{ const el = $("#" + id); if(el) el.value = el.tagName === "SELECT" ? el.options[0]?.value ?? "" : ""; });
    if($("#servIn")) $("#servIn").value = "2";
    extra.clear(); document.querySelectorAll("#extraCats [data-cat]").forEach((b)=>{ b.setAttribute("aria-pressed", "false"); b.classList.remove("pillToggleActive"); });
    try{ localStorage.removeItem(DRAFT_KEY); }catch{}
    renderIngPreview(); checkWarnings?.();
  }
  function renderDrafts(){
    const box = $("#draftBox"), list = $("#draftList"), park = $("#draftPark");
    if(park) park.hidden = editing || rowsMode;
    if(!box || !list || editing) return;
    const ds = draftsGet();
    box.hidden = !ds.length;
    list.innerHTML = ds.map((x, i)=> `<div class="uRow draftRow"><div class="uMain"><div class="uTitle">${esc(x.d.titleIn || "Ohne Titel")}</div><div class="uSub">${esc(new Date(x.t).toLocaleDateString("de-DE", { day: "numeric", month: "long" }))}${x.d.ingIn ? ((n)=> ` · ${n} ${n === 1 ? "Zutat" : "Zutaten"}`)(String(x.d.ingIn).split("\n").filter(Boolean).length) : ""}</div></div><button type="button" class="btn btnGhost draftBtn" data-draft-use="${i}">Weiterarbeiten</button><button type="button" class="navIconBtn pressable" data-draft-del="${i}" aria-label="Entwurf ${esc(x.d.titleIn || "ohne Titel")} löschen"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button></div>`).join("");
  }
  $("#draftPark")?.addEventListener("click", ()=>{
    saveDraft(); const d = curDraft();
    if(!hasContent(d)){ UI.toast?.("Noch nichts eingetragen"); return; }
    draftsSet([{ t: Date.now(), d }, ...draftsGet()]); clearForm();
    UI.toast?.("Als Entwurf abgelegt"); window.scrollTo({ top: 0, behavior: "smooth" });
  });
  $("#draftList")?.addEventListener("click", (e)=>{
    const use = e.target.closest("[data-draft-use]"), del = e.target.closest("[data-draft-del]");
    const ds = draftsGet();
    if(del){ const i = Number(del.dataset.draftDel), x = ds.splice(i, 1)[0]; draftsSet(ds); UI.toast?.("Entwurf gelöscht", { label: "Rückgängig", run: ()=>{ const d2 = draftsGet(); d2.splice(i, 0, x); draftsSet(d2); } }); return; }
    if(!use) return;
    const i = Number(use.dataset.draftUse), x = ds.splice(i, 1)[0]; if(!x) return;
    saveDraft(); const cur = curDraft();
    if(hasContent(cur)) ds.unshift({ t: Date.now(), d: cur });
    clearForm();
    try{ localStorage.setItem(DRAFT_KEY, JSON.stringify(x.d)); }catch{}
    loadDraft(); renderIngPreview(); draftsSet(ds); checkWarnings?.();
    UI.toast?.(`„${x.d.titleIn || "Entwurf"}“ geöffnet`); $("#titleIn")?.focus();
  });

  // ---------- Absenden ----------
  function showErr(err){ const el = $("#uploadErr"); el.textContent = (err && err.message) || String(err); el.hidden = false; el.scrollIntoView({ block:"center", behavior:"smooth" }); }

  // Prüfung beim Hochladen (Dez. 2026): Hinweise wie tools/recipe-check.js, blockieren nichts – stehen über „Veröffentlichen“
  const warnBox = $("#uploadWarn");
  const WARN_UNITS = /^(|g|kg|ml|l|el|tl|prisen?|stück|stk\.?|zehen?|scheiben?|zweige?|stangen?|pck\.?|packung(en)?|kugeln?|bund|würfel|topf|msp\.?|leitern|handvoll|dosen?|blätter|blatt|becher|gläser|glas|spritzer|schuss|knollen?|köpfe|kopf)$/i;
  const okPart = (p)=> /^(ca\. )?(\d+–\d+|\d+) (Min|Std|Tage?)( \d+ Min)?( [a-zäöüß][a-zäöüß ]*)?$|^(über Nacht|\d+ Std)( [a-zäöüß][a-zäöüß ]*)?$/i.test(p.trim());
  function checkWarnings(){
    if(!warnBox) return;
    const w = [], title = $("#titleIn").value.trim(), time = $("#timeIn").value.trim();
    if(title.length > 42) w.push(`Titel ist lang (${title.length} Zeichen) – der echte, kurze Name des Gerichts reicht.`);
    if(title && !$("#subtitleIn").value.trim()) w.push("Untertitel fehlt – kurze deutsche Beschreibung, z. B. „mit Reis und Brokkoli“.");
    if(time && !time.split("+").every(okPart)) w.push(`Zeit „${time}“ – Vorbild: „ca. 45 Min“, „25–35 Min“, „ca. 1 Std 30 Min + über Nacht marinieren“.`);
    else if(/\d-\d/.test(time)) w.push("Zeitspanne mit „–“ statt Bindestrich schreiben (25–35 Min).");
    let ings = []; try{ ings = ingredients().filter((i)=> i && i.item); }catch{}
    const seen = new Set();
    for(const i of ings){
      const u = String(i.unit || "").trim(), it = String(i.item);
      if(!WARN_UNITS.test(u) && !seen.has(u)){ seen.add(u); w.push(`Einheit „${u}“ bei ${it} – besser in g, ml, EL oder TL umrechnen.`); }
      const foreign = it.match(/^(cups?|tbsp|tsp|lbs?|oz|ounces?|pounds?|tablespoons?|teaspoons?)\b/i);
      if(foreign && !seen.has(foreign[1].toLowerCase())){ seen.add(foreign[1].toLowerCase()); w.push(`Einheit „${foreign[1]}“ bei ${it} – besser in g, ml, EL oder TL umrechnen.`); }
      if(!u && /(zehen?|-stangen?|dosen?|packung(en)?|bund)$/i.test(it.split(",")[0].trim())) w.push(`Einheit im Namen: „${it}“ – besser „2 Zehen Knoblauch“.`);
    }
    const text = [title, $("#subtitleIn").value, ...ings.map((i)=> i.item), editing ? $("#stepsIn").value : steps().join("\n")].join("\n");
    const sauce = text.match(/\b[A-Za-zÄÖÜäöüß-]*[Ss]auce\b/g)?.filter((x)=> !/worcester|tabasco|sriracha|hoisin/i.test(x));
    if(sauce && sauce.length) w.push(`„Soße“ statt „Sauce“: ${[...new Set(sauce)].join(", ")}.`);
    if(/\[[^\]]*\|[^\]]*\]/.test(text)) w.push("Mengen für andere Portionen „[… | …]“ – nur die Menge für die angegebenen Portionen.");
    if(/[A-Za-zäöüß]\*/.test(text)) w.push("Sternchen hinter Zutaten weglassen.");
    if(!editing) steps().forEach((st, i)=>{
      if(/^(Heize|Gib|Schneide|Brate|Koche|Mische|Lass|Rühre|Füge|Nimm|Stelle|Gieße|Würze|Serviere)\b/.test(st)) w.push(`Schritt ${i + 1} im Infinitiv schreiben („Backofen vorheizen“ statt „Heize …“).`);
      if(/https?:\/\//.test(st)) w.push(`Schritt ${i + 1} enthält einen Link.`);
    });
    // Doppelt? (Dez. 2026, 100er-Liste F59): gleicher/fast gleicher Name oder sehr ähnliche Zutatenliste (≥ 70 % bei ≥ 6 Zutaten)
    if(dupData){
      const F = window.KOCHBUCH_UTILS?.fuzzy, ft = F ? F.fold(title) : title.toLowerCase(), own = editing ? "/rezepte/" + String(EDIT_PATH).replace(/^_recipes\//, "").replace(/\.md$/, "") + "/" : "";
      const myKeys = new Set(ings.map((i)=> (F ? F.fold(i.item) : String(i.item).toLowerCase()).split(/[ ,(]/).filter((x)=> x.length > 2).pop()).filter(Boolean));
      const hits = [];
      for(const [id, r] of Object.entries(dupData)){
        if(id === own) continue;
        const rt = F ? F.fold(r.t) : String(r.t).toLowerCase();
        let why = "";
        if(ft.length >= 4 && (rt === ft || (F && ft.length >= 6 && F.match(ft, rt, [rt])))) why = "gleicher Name";
        else if(myKeys.size >= 6){
          const theirs = new Set((r.i || []).map((x)=> (F ? F.fold(x) : String(x).toLowerCase()).split(/[ ,(]/).filter((y)=> y.length > 2).pop()).filter(Boolean));
          let inter = 0; myKeys.forEach((k)=>{ if(theirs.has(k)) inter++; });
          if(inter / new Set([...myKeys, ...theirs]).size >= 0.7) why = "fast gleiche Zutaten";
        }
        if(why) hits.push(`„${r.t}“ (${why})`);
      }
      if(hits.length) w.unshift(`Gibt es vielleicht schon: ${hits.slice(0, 3).join(", ")}.`);
    }
    warnBox.hidden = !w.length;
    warnBox.querySelector("ul").innerHTML = w.slice(0, 8).map((x)=> `<li>${x.replace(/[&<>]/g, (c)=> ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c])}</li>`).join("");
  }
  let dupData = null;
  fetch("/assets/recipes-min.json").then((r)=> r.json()).then((d)=>{ dupData = d; checkWarnings(); }).catch(()=>{});
  let warnT = 0;
  form.addEventListener("input", ()=>{ clearTimeout(warnT); warnT = setTimeout(checkWarnings, 400); });
  form.addEventListener("change", ()=> setTimeout(checkWarnings, 0));
  setTimeout(checkWarnings, 800);

  form.addEventListener("submit", async (e)=>{
    e.preventDefault();
    $("#uploadErr").hidden = true;
    const payload = {
      title: $("#titleIn").value.trim(),
      subtitle: $("#subtitleIn").value.trim(),
      source: $("#sourceIn").value.trim(),
      category: $("#catIn").value,
      categories: [...extra],
      time: $("#timeIn").value.trim(),
      servings: Number($("#servIn").value),
      form: ($("#formIn")?.value || "").trim(),
      sides: [...document.querySelectorAll('#sidePicker [aria-pressed="true"]')].map((b)=> b.dataset.side),
      sides_at: editing && editSidesAt ? editSidesAt : 0,
      sides_airfryer: editing ? editSidesAf : [],
      airfryer: editing ? editAf : null,
      active: editing ? editActive : "",
      vegetarian: editing && editNoVeg ? false : undefined,
      variants: editing ? editVar : null, subs: editing ? editSubs : null, variant_label: editing ? editVarLabel : "", variant_base: editing ? editVarBase : "",
      tags: $("#tagsIn").value.split(",").map(s=>s.trim()).filter(Boolean),
      ingredients: ingredients(),
      steps: editing ? [] : steps(),
      markdown: editing ? $("#stepsIn").value.trim() : undefined,
      notes: editing ? "" : $("#notesIn").value.trim(),
      prep: prepLines(),
      image: photo || undefined
    };
    if(!payload.title) return showErr("Bitte einen Titel angeben.");
    if(!payload.category) return showErr("Bitte eine Kategorie wählen.");
    if(!payload.ingredients.length) return showErr("Bitte Zutaten eintragen.");
    if(!payload.steps.length && !payload.markdown) return showErr("Bitte die Schritte eintragen.");
    if(!photo && !editing && !confirm(suggesting ? "Ohne Foto vorschlagen?" : "Ohne Foto hochladen?")) return;

    const btn = $("#uploadBtn");
    const label = btn.textContent;
    btn.disabled = true; btn.textContent = editing ? "Wird gespeichert …" : suggesting ? "Wird gesendet …" : "Wird hochgeladen …";
    try{
      if(suggesting){
        await A.api("/api/suggestions", { method: "POST", body: payload });
        try{ localStorage.removeItem(DRAFT_KEY); }catch{}
        showDone("Danke für deinen Vorschlag", "Er wird angeschaut und dann freigegeben. Den Stand siehst du unter „Vorschläge“.", "/vorschlaege/", "Meine Vorschläge");
        return;
      }
      if(reviewing) payload.suggestion = SUG_ID;
      if(editing){
        await A.api("/api/recipe", { method: "PUT", body: { ...payload, path: EDIT_PATH, sha: editSha, pdf: EDIT_PDF } });
        showDone(`„${payload.title}“ ist gespeichert`, "Cloudflare baut die Seite jetzt neu. In etwa 2 Minuten ist die Änderung online.", BACK_URL, "Zum Rezept");
        return;
      }
      payload.clientId = payload.clientId || (Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
      let res;
      try{ res = await A.api("/api/recipes", { method: "POST", body: payload }); }
      catch(err){
        // ohne Netz (F62): in die Warteschlange (IndexedDB), geht beim nächsten Öffnen/„online“ von selbst raus
        if(!err || !err.network) throw err;
        await queuePut(payload);
        try{ localStorage.removeItem(DRAFT_KEY); }catch{}
        showDone(`„${payload.title}“ wartet`, "Gerade ist keine Verbindung. Das Rezept ist auf diesem Gerät gespeichert und wird hochgeladen, sobald wieder Netz da ist – solange diese Seite offen ist oder beim nächsten Öffnen von „Hochladen“.", location.pathname, "Noch ein Rezept");
        return;
      }
      try{ localStorage.removeItem(DRAFT_KEY); }catch{}
      form.hidden = true;
      done.hidden = false;
      done.innerHTML = `<div class="card cardPad accountCard uploadSuccess">
        <div class="accountIcon" aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>
        <h2 class="h2 accountTitle">„${esc(payload.title)}“ ist hochgeladen</h2>
        <p class="sub">Cloudflare baut die Seite jetzt neu. In etwa 2 Minuten ist das Rezept online.</p>
        <a class="btn action accountBtn" href="${esc(res.url)}">Zum Rezept</a>
        <a class="btn accountBtn" href="${location.pathname}">Noch ein Rezept</a>
      </div>`;
      try{ UI.haptic?.("success"); }catch{}
    }catch(err){
      showErr(err);
    }finally{
      btn.disabled = false; btn.textContent = label;
    }
  });

  // ---------- Warteschlange ohne Netz (Dez. 2026, 100er-Liste F62): IndexedDB „kochbuch-queue“, Speicher „uploads“ ----------
  function qdb(){ return new Promise((ok, no)=>{ const r = indexedDB.open("kochbuch-queue", 1); r.onupgradeneeded = ()=> r.result.createObjectStore("uploads", { keyPath: "clientId" }); r.onsuccess = ()=> ok(r.result); r.onerror = ()=> no(r.error); }); }
  async function queuePut(p){ const db = await qdb(); await new Promise((ok, no)=>{ const t = db.transaction("uploads", "readwrite"); t.objectStore("uploads").put({ ...p, queued: Date.now() }); t.oncomplete = ok; t.onerror = ()=> no(t.error); }); }
  async function queueAll(){ const db = await qdb(); return new Promise((ok)=>{ const r = db.transaction("uploads").objectStore("uploads").getAll(); r.onsuccess = ()=> ok(r.result || []); r.onerror = ()=> ok([]); }); }
  async function queueDel(id){ const db = await qdb(); await new Promise((ok)=>{ const t = db.transaction("uploads", "readwrite"); t.objectStore("uploads").delete(id); t.oncomplete = ok; t.onerror = ok; }); }
  let flushing = false;
  async function flushQueue(){
    if(flushing || !navigator.onLine || !("indexedDB" in window)) return;
    flushing = true;
    try{
      for(const p of await queueAll()){
        try{ const { queued, ...body } = p; await A.api("/api/recipes", { method: "POST", body }); await queueDel(p.clientId); UI.toast?.(`„${p.title}“ ist jetzt hochgeladen`); }
        catch(e){ if(e && e.network) break; if(e && (e.status === 400 || e.status === 409)){ await queueDel(p.clientId); UI.toast?.(`„${p.title}“ ließ sich nicht hochladen: ${e.message}`); } }
      }
    }finally{ flushing = false; }
  }
  window.addEventListener("online", ()=> flushQueue());
  setTimeout(()=> flushQueue().catch(()=>{}), 1500);

  function showDone(title, text, href, label){
    form.hidden = true;
    $("#deleteSection").hidden = true;
    done.hidden = false;
    done.innerHTML = `<div class="card cardPad accountCard uploadSuccess">
      <div class="accountIcon" aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>
      <h2 class="h2 accountTitle">${esc(title)}</h2>
      <p class="sub">${esc(text)}</p>
      <a class="btn action accountBtn" href="${esc(href)}">${esc(label)}</a>
    </div>`;
    window.scrollTo({ top: 0 });
    try{ UI.haptic?.("success"); }catch{}
  }

  // ---------- Bearbeiten: vorhandenes Rezept laden ----------
  function loadScript(src){
    return new Promise((resolve, reject)=>{
      const s = document.createElement("script");
      s.src = src; s.onload = resolve; s.onerror = ()=>reject(new Error("Bibliothek konnte nicht geladen werden."));
      document.head.appendChild(s);
    });
  }
  async function loadForEdit(){
    document.querySelector(".pageTitleBlock .h1").textContent = "Rezept bearbeiten";
    $("#importCard").hidden = true;
    document.title = "Rezept bearbeiten · " + document.title.split("·").pop().trim();
    $("#uploadBtn").textContent = "Änderungen speichern";
    $("#uploadHint").textContent = "Die Änderung wird direkt übernommen und ist nach ca. 2 Minuten online.";
    $("#ingIn").hidden = true; $("#ingPreview").hidden = true;
    rowsEl.hidden = false; $("#ingRowAdd").hidden = false; $("#ingSecAdd").hidden = false;
    document.querySelector('label[for="ingIn"]').textContent = "Zutaten";
    document.querySelector('label[for="stepsIn"]').textContent = "Zubereitung (so wie im Rezept: „## Schritte“, dann 1., 2., …)";
    $("#stepsIn").rows = 16;
    $("#notesIn").hidden = true; document.querySelector('label[for="notesIn"]').hidden = true;
    $("#cropIn").checked = false;
    $("#photoEmpty").lastChild.textContent = "Foto ersetzen";

    const [res] = await Promise.all([
      A.api(`/api/recipe?path=${encodeURIComponent(EDIT_PATH)}`),
      window.jsyaml ? null : loadScript("/assets/vendor/js-yaml.min.js")
    ]);
    editSha = res.sha;
    const m = res.content.match(/^---\s*\n([\s\S]*?)\n---\s*\n?([\s\S]*)$/);
    if(!m) throw new Error("Das Rezept hat ein unbekanntes Format.");
    const fm = window.jsyaml.load(m[1]) || {};
    $("#titleIn").value = fm.title || "";
    $("#subtitleIn").value = fm.subtitle || "";
    $("#sourceIn").value = fm.source || "";
    const cat = $("#catIn");
    if(fm.category && !Array.from(cat.options).some(o=>o.value === fm.category)) cat.add(new Option(fm.category, fm.category));
    cat.value = fm.category || "";
    (fm.categories || []).forEach(c=>{
      const b = document.querySelector(`#extraCats [data-cat="${CSS.escape(c)}"]`);
      if(b){ extra.add(c); b.setAttribute("aria-pressed","true"); b.classList.add("pillToggleActive"); }
    });
    $("#timeIn").value = fm.time || "";
    $("#servIn").value = fm.servings || "";
    if($("#formIn")) $("#formIn").value = fm.form || "";
    editSidesAt = Number(fm.sides_at) || 0;
    editSubs = Array.isArray(fm.subs) ? fm.subs : null;
    editVar = Array.isArray(fm.variants) ? fm.variants : null; editVarLabel = fm.variant_label || ""; editVarBase = fm.variant_base || "";
    editNoVeg = fm.vegetarian === false;
    editActive = String(fm.active || ""); editAf = fm.airfryer || null; editSidesAf = Array.isArray(fm.sides_airfryer) ? fm.sides_airfryer : [];
    document.querySelectorAll("#sidePicker [data-side]").forEach((b)=>{ const on = (fm.sides || []).includes(b.dataset.side); b.setAttribute("aria-pressed", String(on)); b.classList.toggle("pillToggleActive", on); });
    $("#tagsIn").value = (fm.tags || []).join(", ");
    syncTagChips();
    (fm.ingredients || []).forEach(i=> addRow(i));
    $("#stepsIn").value = m[2].trim();
    if($("#prepIn")) $("#prepIn").value = prepText(fm.prep);
    if(fm.image){
      const prev = $("#photoPreview");
      prev.src = fm.image; prev.hidden = false;
      $("#photoEmpty").hidden = true;
    }
    $("#deleteSection").hidden = false;
    const hint = document.createElement("p");
    hint.className = "sub"; hint.style.margin = "8px 4px 0";
    hint.textContent = "Tippe aufs Foto, um es zu ersetzen.";
    $("#photoPick").after(hint);
  }

  $("#deleteBtn").addEventListener("click", async ()=>{
    if(!editing) return;
    const title = $("#titleIn").value.trim() || "dieses Rezept";
    if(!confirm(`„${title}“ wirklich löschen? Das lässt sich hier nicht rückgängig machen.`)) return;
    const btn = $("#deleteBtn");
    btn.disabled = true; btn.textContent = "Wird gelöscht …";
    try{
      await A.api("/api/recipe/delete", { method: "POST", body: { path: EDIT_PATH, sha: editSha, pdf: EDIT_PDF } });
      showDone(`„${title}“ ist gelöscht`, "In etwa 2 Minuten ist das Rezept aus dem Kochbuch verschwunden.", "/", "Zur Startseite");
    }catch(err){ showErr(err); btn.disabled = false; btn.textContent = "Rezept löschen"; }
  });

  // ---------- Von einer Webseite übernehmen ----------
  async function importFromUrl(){
    const url = $("#importUrl").value.trim();
    const hint = $("#importHint");
    if(!url){ $("#importUrl").focus(); return; }
    const btn = $("#importBtn");
    btn.disabled = true; btn.textContent = "Wird geladen …";
    hint.classList.remove("isError");
    try{
      const r = await A.api("/api/import", { method: "POST", body: { url } });
      if(r.title) $("#titleIn").value = r.title;
      if(r.subtitle && !$("#subtitleIn").value) $("#subtitleIn").value = r.subtitle;   // nur beim Lesen ohne schema.org (F57)
      if(r.time) $("#timeIn").value = r.time;
      if(r.servings) $("#servIn").value = r.servings;
      if(r.category) $("#catIn").value = r.category;
      (r.categories || []).forEach((c)=>{
        const b = document.querySelector(`#extraCats [data-cat="${CSS.escape(c)}"]`);
        if(b && !extra.has(c)){ extra.add(c); b.setAttribute("aria-pressed", "true"); b.classList.add("pillToggleActive"); }
      });
      if(r.tips && r.tips.length && !$("#notesIn").value) $("#notesIn").value = r.tips.join("\n");
      if(r.tags && r.tags.length && !$("#tagsIn").value) $("#tagsIn").value = r.tags.join(", ");
      if(r.ingredients && r.ingredients.length) $("#ingIn").value = r.ingredients.join("\n");
      if(r.steps && r.steps.length) $("#stepsIn").value = r.steps.join("\n");
      if(r.source && !$("#sourceIn").value) $("#sourceIn").value = r.sourceName || "";
      if(r.image && r.image.data){
        const bin = atob(r.image.data);
        photoFile = new Blob([Uint8Array.from(bin, c=>c.charCodeAt(0))], { type: r.image.type });
        $("#cropIn").checked = false;   // fremde Fotos haben kein KI-Wasserzeichen
        await processPhoto();
      }
      renderIngPreview(); saveDraft();
      hint.textContent = `Übernommen: ${r.ingredients.length} Zutaten, ${r.steps.length} Schritte${r.image ? ", Foto" : ""}.${r.viaText ? " Die Seite hatte keine Rezeptdaten – vom Text gelesen, bitte Mengen prüfen." : " Bitte noch Kategorie wählen und alles prüfen."}`;
      try{ UI.haptic?.("success"); }catch{}
      $("#catIn").focus();
    }catch(err){
      hint.textContent = (err && err.message) || String(err);
      hint.classList.add("isError");
    }finally{
      btn.disabled = false; btn.textContent = "Übernehmen";
    }
  }
  // ---------- Aus einem Foto übernehmen (Dez. 2026, /api/import-photo) ----------
  // Foto einer Kochbuchseite oder eines Zettels: auf höchstens 1600 px verkleinern, an den Worker schicken (liest es mit der
  // Claude API), Formular füllen wie beim Link. Das Foto selbst wird nicht als Rezeptbild übernommen.
  function shrink(file){
    return new Promise((ok, bad)=>{
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = ()=>{
        const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        ok(c.toDataURL("image/jpeg", 0.85).split(",")[1]);
      };
      img.onerror = ()=>{ URL.revokeObjectURL(url); bad(new Error("Das Foto ließ sich nicht öffnen.")); };
      img.src = url;
    });
  }
  async function importFromPhoto(files){
    files = (Array.isArray(files) ? files : [files]).slice(0, 3);
    const hint = $("#importHint"), btn = $("#photoImportBtn"), lbl = btn.querySelector("span");
    btn.disabled = true; lbl.textContent = "Foto wird gelesen …";
    hint.classList.remove("isError"); hint.textContent = files.length > 1 ? `${files.length} Fotos – das dauert etwa 30–60 Sekunden.` : "Das dauert etwa 20–40 Sekunden.";
    try{
      const images = []; for(const f of files) images.push({ image: await shrink(f), type: "image/jpeg" });
      const r = await A.api("/api/import-photo", { method: "POST", body: images.length > 1 ? { images } : images[0] });
      if(r.title) $("#titleIn").value = r.title;
      if(r.subtitle && !$("#subtitleIn").value) $("#subtitleIn").value = r.subtitle;
      if(r.time) $("#timeIn").value = r.time;
      if(r.servings) $("#servIn").value = r.servings;
      if(r.category) $("#catIn").value = r.category;
      (r.categories || []).forEach((c)=>{
        const b = document.querySelector(`#extraCats [data-cat="${CSS.escape(c)}"]`);
        if(b && !extra.has(c)){ extra.add(c); b.setAttribute("aria-pressed", "true"); b.classList.add("pillToggleActive"); }
      });
      if(r.ingredients && r.ingredients.length) $("#ingIn").value = r.ingredients.join("\n");
      if(r.steps && r.steps.length) $("#stepsIn").value = r.steps.join("\n");
      if(r.tips && r.tips.length && !$("#notesIn").value) $("#notesIn").value = r.tips.join("\n");
      renderIngPreview(); saveDraft();
      hint.textContent = `Übernommen: ${r.ingredients.length} Zutaten, ${r.steps.length} Schritte. Bitte alles prüfen – beim Lesen von Fotos können Mengen danebenliegen.`;
      try{ UI.haptic?.("success"); }catch{}
      $("#titleIn").focus();
    }catch(err){
      hint.textContent = (err && err.message) || String(err);
      hint.classList.add("isError");
    }finally{
      btn.disabled = false; lbl.textContent = "Aus Fotos übernehmen";
      $("#photoImportIn").value = "";
    }
  }
  $("#photoImportBtn").addEventListener("click", ()=> $("#photoImportIn").click());
  $("#photoImportIn").addEventListener("change", (e)=>{
    const fs = [...(e.target.files || [])];
    if(fs.length > 3) UI.toast?.("Höchstens drei Fotos – die ersten drei werden gelesen");
    if(fs.length) importFromPhoto(fs);
  });

  $("#importBtn").addEventListener("click", importFromUrl);
  $("#importUrl").addEventListener("keydown", (e)=>{ if(e.key === "Enter"){ e.preventDefault(); importFromUrl(); } });
  // Über das Teilen-Menü oder einen Link direkt mit Adresse geöffnet: /neues-rezept/?import=https://…
  // Teilen an die App (Dez. 2026, D38, manifest share_target – Android/Chrome; iOS kennt es nicht): Adresse steckt oft in `text`
  const shared = params.get("import") || ((params.get("text") || "").match(/https?:\/\/\S+/) || [""])[0];
  if(shared && !editing){
    $("#importUrl").value = shared;
    // gleich übernehmen, wenn ein Profil angemeldet ist (sonst zeigt der Knopf die Anmeldung)
    try{ if(localStorage.getItem("kochbuch.profile")) setTimeout(importFromUrl, 300); }catch{}
  }

  // ---------- Vorschlag prüfen (Besitzer) ----------
  function setupRowsUi(){
    $("#ingIn").hidden = true; $("#ingPreview").hidden = true;
    rowsEl.hidden = false; $("#ingRowAdd").hidden = false; $("#ingSecAdd").hidden = false;
    document.querySelector('label[for="ingIn"]').textContent = "Zutaten";
  }
  async function loadSuggestion(){
    const x = await A.api(`/api/suggestions/${encodeURIComponent(SUG_ID)}`);
    if(x.status !== "pending") throw new Error("Dieser Vorschlag wurde schon bearbeitet.");
    const r = x.recipe;
    document.querySelector(".pageTitleBlock .h1").textContent = "Vorschlag prüfen";
    $("#importCard").hidden = true;
    const who = document.createElement("div");
    who.className = "section reviewBanner";
    who.innerHTML = `<span class="authorAvatar" aria-hidden="true">${esc((()=>{ const t = String(x.name || "?").trim(); try{ return [...new Intl.Segmenter().segment(t)][0]?.segment || "?"; }catch{ return Array.from(t)[0] || "?"; } })().toUpperCase())}</span><span>Vorschlag von <b>${esc(x.name)}</b> · ${new Date(x.created).toLocaleDateString("de-DE", { day:"numeric", month:"long" })}. Du kannst alles anpassen, bevor du ihn freigibst.</span>`;
    form.prepend(who);
    setupRowsUi();
    $("#titleIn").value = r.title || "";
    $("#subtitleIn").value = r.subtitle || "";
    $("#sourceIn").value = r.source || "";
    $("#catIn").value = r.category || "";
    (r.categories || []).forEach(c=>{
      const b = document.querySelector(`#extraCats [data-cat="${CSS.escape(c)}"]`);
      if(b){ extra.add(c); b.setAttribute("aria-pressed","true"); b.classList.add("pillToggleActive"); }
    });
    $("#timeIn").value = r.time || "";
    $("#servIn").value = r.servings || "";
    if($("#formIn")) $("#formIn").value = r.form || "";
    $("#tagsIn").value = (r.tags || []).join(", ");
    syncTagChips();
    (r.ingredients || []).forEach(i=> addRow(i));
    $("#stepsIn").value = (r.steps || []).join("\n");
    $("#notesIn").value = r.notes || "";
    if(x.image && x.image.jpg){
      photo = x.image;                                    // schon aufbereitet → unverändert übernehmen
      const prev = $("#photoPreview");
      prev.src = `/api/suggestions/${encodeURIComponent(SUG_ID)}/image`; prev.hidden = false;
      $("#photoEmpty").hidden = true;
      $("#cropIn").checked = false;
    }
    $("#uploadBtn").textContent = "Freigeben & veröffentlichen";
    $("#uploadHint").textContent = `Das Rezept erscheint im Kochbuch mit „von ${x.name}“ und ist nach ca. 2 Minuten online.`;
    const del = $("#deleteBtn");
    del.textContent = "Vorschlag ablehnen";
    $("#deleteSection").hidden = false;
    del.onclick = async (ev)=>{
      ev.stopImmediatePropagation();
      const reason = prompt(`Vorschlag von ${x.name} ablehnen? Optional eine kurze Begründung:`, "");
      if(reason === null) return;
      try{
        await A.api(`/api/suggestions/${encodeURIComponent(SUG_ID)}/reject`, { method: "POST", body: { reason } });
        showDone("Vorschlag abgelehnt", `${x.name} sieht das unter „Vorschläge“.`, "/vorschlaege/", "Zu den Vorschlägen");
      }catch(err){ showErr(err); }
    };
  }

  function setupSuggesting(me){
    suggesting = true;
    document.querySelector(".pageTitleBlock .h1").textContent = "Rezept vorschlagen";
    document.title = "Rezept vorschlagen · " + document.title.split("·").pop().trim();
    $("#uploadBtn").textContent = "Vorschlag einreichen";
    $("#uploadHint").textContent = "Dein Vorschlag wird angeschaut und dann mit „von " + (me.name || "dir") + "“ ins Kochbuch übernommen. Dein Entwurf bleibt bis dahin auf diesem Gerät gespeichert.";
  }

  // ---------- Start ----------
  (async function(){
    try{
      const me = await A.me();
      $("#photoImportRow").hidden = !(me.loggedIn && me.photoImport && !editing);
      if(me.loggedIn && me.role !== "owner" && !rowsMode){
        setupSuggesting(me);
        form.hidden = false; loadDraft(); syncTagChips(); renderIngPreview(); renderDrafts(); return;
      }
      if(me.loggedIn && me.canUpload && reviewing){
        try{ await loadSuggestion(); form.hidden = false; }
        catch(err){ gate.hidden = false; gate.querySelector(".uEmptyTitle").textContent = "Vorschlag nicht verfügbar"; gate.querySelector(".uEmptyText").textContent = err.message || String(err); gate.querySelector("a.btn")?.remove(); }
        return;
      }
      if(me.loggedIn && me.canUpload){
        if(editing){
          try{ await loadForEdit(); form.hidden = false; }
          catch(err){ gate.hidden = false; gate.querySelector(".uEmptyTitle").textContent = "Rezept konnte nicht geladen werden"; gate.querySelector(".uEmptyText").textContent = err.message || String(err); gate.querySelector("a.btn")?.remove(); }
          return;
        }
        form.hidden = false; loadDraft(); syncTagChips(); renderIngPreview(); renderDrafts(); return;
      }
      gate.hidden = false;
      if(me.loggedIn && me.role !== "owner"){
        gate.querySelector(".uEmptyTitle").textContent = "Nur für den Besitzer";
        gate.querySelector(".uEmptyText").textContent = "Rezepte hochladen kann nur der Besitzer des Kochbuchs.";
        gate.querySelector("a.btn")?.remove();
      }else if(me.loggedIn && !me.canUpload){
        gate.querySelector(".uEmptyTitle").textContent = "Hochladen noch nicht eingerichtet";
        gate.querySelector(".uEmptyText").textContent = "In Cloudflare fehlt noch das Secret GITHUB_TOKEN.";
      }
    }catch(err){
      gate.hidden = false;
      gate.querySelector(".uEmptyTitle").textContent = "Gerade keine Verbindung";
      gate.querySelector(".uEmptyText").textContent = "Hochladen und Vorschlagen braucht Internet. Dein Entwurf bleibt auf diesem Gerät gespeichert.";
      const a = gate.querySelector("a.btn");
      if(a){ a.textContent = "Erneut versuchen"; a.setAttribute("href", location.href); }
    }
  })();
})();
