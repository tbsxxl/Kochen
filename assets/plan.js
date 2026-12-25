// Wochenplan: Rezepte auf Tage verteilen und die Zutaten gesammelt auf die Einkaufsliste setzen.
(function(){
  const U = window.KOCHBUCH_UTILS;
  const UI = window.KOCHBUCH_UI || {};
  const dataEl = document.getElementById("allRecipesJson");
  if(!U || !dataEl) return;
  let recipes = [];
  try{ recipes = JSON.parse(dataEl.textContent || "[]"); }catch{ return; }
  const byId = new Map(recipes.map(r=>[r.id, r]));

  const $ = (s)=>document.querySelector(s);
  const esc = (s)=>String(s??"").replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
  const DAY = 86400000;
  const WD = ["Sonntag","Montag","Dienstag","Mittwoch","Donnerstag","Freitag","Samstag"];
  const MON = ["Jan.","Feb.","März","Apr.","Mai","Juni","Juli","Aug.","Sep.","Okt.","Nov.","Dez."];

  function monday(d){
    const x = new Date(d); x.setHours(12,0,0,0);
    const wd = (x.getDay() + 6) % 7;
    return new Date(x.getTime() - wd*DAY);
  }
  let weekStart = monday(new Date());
  const todayKey = U.plan.key(new Date());

  function weekDates(){ return Array.from({length:7}, (_, i)=> new Date(weekStart.getTime() + i*DAY)); }

  function servingsOf(entry, r){ return Number(entry.servings) || Number(r?.servings) || 1; }

  function scaled(r, servings, entry){
    const factor = servings / (Number(r.servings) || 1);
    const out = (r.ingredients || []).filter(i=> !U.sectionOf(i)).map(i=>{
      const q = U.tryNum(i.qty);
      return { ...i, qty: q === null ? i.qty : q * factor };
    });
    // Beilage, die beim Planen auf der Rezeptseite gewählt war (Mengen je Portion)
    const sd = entry && entry.side && (r.sides || []).find((s)=> s.key === entry.side);
    if(sd) (sd.items || []).forEach((i)=>{ const q = U.tryNum(i.qty); out.push({ ...i, qty: q === null ? i.qty : q * servings }); });
    return out;
  }
  // Kosten und Nährwerte (Dez. 2026): je Rezept einmal gerechnet (nutrition.js + utils.js)
  const factCache = new Map();
  const facts = (r)=>{ if(!factCache.has(r.id)) factCache.set(r.id, window.KOCHBUCH_NUTRI?.facts ? window.KOCHBUCH_NUTRI.facts(r.ingredients, r.servings) : {}); return factCache.get(r.id); };
  // Einkaufskosten eines Plan-Eintrags (Reste/Kühltruhe kosten nichts mehr)
  const costOf = (e, r)=>{ if(e.leftover || !U.price) return 0; const items = scaled(r, servingsOf(e, r), e).filter((i)=> i && i.item); return U.price.total(items) || (facts(r).eur || 0) * servingsOf(e, r); };
  function renderSum(plan){
    const el = $("#weekSum"); if(!el) return;
    let eur = 0, kc = 0, nk = 0, pr = 0, n = 0, stove = 0;
    const rows = [];   // F44: je Tag und Gericht für die aufklappbare Aufstellung
    const euro = (x)=> x.toFixed(2).replace(".", ",") + " €";
    weekDates().forEach((d)=> (plan[U.plan.key(d)] || []).forEach((e)=>{
      const r = byId.get(e.id); if(!r) return; n++;
      const c = costOf(e, r); eur += c;
      if(!e.leftover) stove += U.timeParts(r.time || "").active || 0;   // 50er-Liste 3 Nr. 25: Zeit am Herd (ohne Wartezeit)
      const f = facts(r); if(f.kcal){ kc += f.kcal; pr += f.protein || 0; nk++; }
      rows.push(`<li><span class="wsdDay">${WD[d.getDay()].slice(0, 2)}</span><span class="wsdName">${esc(r.title)}</span><span class="wsdVal num">${[e.leftover ? (e.freezer ? "Kühltruhe" : "Reste") : c >= .5 ? "ca. " + euro(c) : "", f.kcal ? Math.round(f.kcal / 10) * 10 + " kcal" : ""].filter(Boolean).join(" · ")}</span></li>`);
    }));
    const det = $("#weekSumDetail"); if(det){ det.innerHTML = rows.join(""); if(!rows.length){ det.hidden = true; el.setAttribute("aria-expanded", "false"); } }
    const parts = [];
    if(eur >= 1) parts.push(`ca. ${Math.round(eur)} €`);
    if(nk) parts.push(`Ø ${Math.round(kc / nk / 10) * 10} kcal`, `Ø ${Math.round(pr / nk)} g Eiweiß`);
    // 50er-Liste 4 Nr. 26: vegetarische Tage
    { const vd = new Set(); weekDates().forEach((d)=> (plan[U.plan.key(d)] || []).forEach((e)=>{ const r = byId.get(e.id); if(r && kindOf(r) === "veg") vd.add(U.plan.key(d)); })); if(vd.size) parts.push(`${vd.size}× vegetarisch`); }
    if(stove >= 30){ const h = Math.floor(stove / 60), m = Math.round(stove % 60 / 15) * 15; parts.push(`≈ ${h ? `${h} Std${m ? ` ${m} Min` : ""}` : `${m} Min`} am Herd`); }
    el.hidden = !n || !parts.length;
    el.innerHTML = parts.map((x)=> `<span class="etaPart">${esc(x)}</span>`).join(" · ");
    el.setAttribute("aria-label", parts.length ? `Woche: ${parts.join(", ").replace(/Ø/g, "im Schnitt")}` : "");
  }
  $("#weekSum")?.addEventListener("click", ()=>{ const el = $("#weekSum"), det = $("#weekSumDetail"); if(!det) return; const open = det.hidden; det.hidden = !open; el.setAttribute("aria-expanded", String(open)); try{ UI.haptic?.("light"); }catch{} });
  const sideName = (e, r)=>{ const sd = e && e.side && (r.sides || []).find((s)=> s.key === e.side); return sd ? sd.name : ""; };

  // Hauptzutat als Art (für Skins: Bauhaus-Farbcode im Plan), gleiche Regel wie _includes/recipe-card.html
  function kindOf(r){
    const cats = [r.category, ...(r.categories || [])];
    const tags = (r.tags || []).join(" ").toLowerCase();
    if (cats.includes("Fisch")) return "fisch";
    if (["Hähnchen","Rind","Hackfleisch","Schwein","Ente"].some(c => cats.includes(c))) return "fleisch";
    if (cats.includes("Vegetarisch") || /vegetarisch|vegan/.test(tags)) return "veg";
    return "";
  }

  // 50er-Liste 4 Nr. 27/29: vergangene Tage (je Besuch), „gekocht“ direkt aus dem Plan (schreibt kochbuch.stats wie die Rezeptseite)
  let showPast = false;
  const statsGet = ()=>{ try{ return JSON.parse(localStorage.getItem("kochbuch.stats") || "{}") || {}; }catch{ return {}; } };
  function cookedOn(id, k){ const e = statsGet()[id]; return !!(e && (e.history || []).some((h)=> U.plan.key(new Date(h)) === k)); }
  function toggleCooked(id, k){
    const all = statsGet(), e = all[id] || { cookedCount: 0, lastCooked: null, history: [], favorite: false };
    e.history = Array.isArray(e.history) ? e.history : [];
    if(cookedOn(id, k)){ const i = e.history.findIndex((h)=> U.plan.key(new Date(h)) === k); e.history.splice(i, 1); e.cookedCount = Math.max(0, (e.cookedCount || 0) - 1); }
    else{ const t = k === todayKey ? new Date() : new Date(k + "T19:00:00"); e.history.unshift(t.toISOString()); e.history.sort((a, b)=> Date.parse(b) - Date.parse(a)); e.history = e.history.slice(0, 50); e.cookedCount = (e.cookedCount || 0) + 1; UI.toast?.("Als gekocht gemerkt"); }
    e.lastCooked = e.history[0] || null;
    all[id] = e; try{ localStorage.setItem("kochbuch.stats", JSON.stringify(all)); }catch{}
  }
  let cooks = [];
  function householdNames(){
    try{ const p = JSON.parse(localStorage.getItem("kochbuch.profile") || "null"); const m = p && p.household && Array.isArray(p.household.members) ? p.household.members : []; return m.length > 1 ? m.filter(Boolean) : []; }catch{ return []; }
  }
  function render(){
    renderFill();
    const plan = U.plan.get();
    const dates = weekDates();
    const thisWeek = monday(new Date()).getTime() === weekStart.getTime();
    const diff = Math.round((weekStart - monday(new Date())) / (7*DAY));
    $("#weekTitle").textContent = thisWeek ? "Diese Woche" : diff === 1 ? "Nächste Woche" : diff === -1 ? "Letzte Woche" : `KW ${kw(weekStart)}`;
    const a = dates[0], b = dates[6];
    $("#weekRange").textContent = `${a.getDate()}. ${a.getMonth() === b.getMonth() ? "" : MON[a.getMonth()] + " "}– ${b.getDate()}. ${MON[b.getMonth()]} · KW ${kw(weekStart)}`;   // 50er-Liste 4 Nr. 28

    // Wer kocht? (Dez. 2026, D42): im gemeinsamen Haushalt je Gericht ein Name (`cook` im Plan-Eintrag, wird mit dem Plan geteilt);
    // Antippen geht der Reihe nach durch die Mitglieder und zurück auf „offen“
    cooks = householdNames();
    // 50er-Liste 4 Nr. 30: dasselbe Gericht zweimal frisch gekocht in einer Woche
    const cnt = new Map(); dates.forEach((d)=> (plan[U.plan.key(d)] || []).forEach((e)=>{ if(byId.has(e.id) && !e.leftover) cnt.set(e.id, (cnt.get(e.id) || 0) + 1); }));
    const dupIds = new Set([...cnt].filter(([, n])=> n > 1).map(([id])=> id));
    const pastN = thisWeek ? dates.filter((d)=> U.plan.key(d) < todayKey).length : 0;
    $("#weekDays").innerHTML = (pastN && !showPast ? `<button type="button" class="planPastBtn pressable" data-show-past>${pastN === 1 ? "Gestern" : `${pastN} vergangene Tage`} zeigen</button>` : "") + dates.map(d=>{
      const k = U.plan.key(d);
      const entries = (plan[k] || []).filter(e=>byId.has(e.id));
      const past = k < todayKey;
      if(past && thisWeek && !showPast) return "";   // 50er-Liste 4 Nr. 27: vergangene Tage der laufenden Woche eingeklappt
      // 50er-Liste 3 Nr. 23: Tag ohne Rezept („Auswärts essen“), als Eintrag `{ id: "note", note }` im Plan (Worker/Widget überspringen unbekannte ids)
      const dayNote = (plan[k] || []).find((e)=> e && e.id === "note" && e.note);
      // Nr. 26/30: was am Vortag zu tun ist (Kühltruhe auftauen, über Nacht marinieren/Teig)
      const nd = new Date(d.getTime() + DAY), nk = U.plan.key(nd);
      const ahead = past ? [] : (plan[nk] || []).filter((e)=> byId.has(e.id)).map((e)=>{
        const r = byId.get(e.id);
        if(e.freezer) return `Abends auftauen: ${r.title}`;
        if(e.leftover) return "";
        const tp = U.timeParts(r.time || "");
        return tp.wait >= 360 ? `Für morgen ${tp.waitLabel === "teigreife" || tp.waitLabel === "gehen lassen" ? "den Teig ansetzen" : tp.waitLabel === "marinieren" ? "marinieren" : "vorbereiten"}: ${r.title}` : "";
      }).filter(Boolean);
      const rows = entries.map(e=>{
        const r = byId.get(e.id);
        const s = servingsOf(e, r);
        return `<div class="planEntry" data-day="${k}" data-id="${esc(e.id)}" data-kind="${kindOf(r)}" data-serv="${s}" data-base="${Number(r.servings) || 1}"${e.leftover ? ' data-leftover' : ''}>
          <a class="planEntryLink" href="${esc(r.id)}" draggable="false">
            ${r.image ? `<img decoding="async" class="planThumb" src="${esc(r.image)}" srcset="${esc(r.srcset||"")}" sizes="56px" alt="" loading="lazy" draggable="false">` : `<span class="planThumb"></span>`}
            <span class="planEntryTitle">${esc(r.title)}${sideName(e, r) ? `<span class="planSide"> mit ${esc(sideName(e, r))}</span>` : ""}</span>
          </a>
          ${cooks.length > 1 && !e.leftover ? `<button type="button" class="planCook pressable${e.cook ? " isSet" : ""}" data-act="cook" aria-label="Wer kocht ${esc(r.title)}? ${e.cook ? esc(e.cook) : "noch offen"}">${e.cook ? esc(e.cook.split(" ")[0]) : "Wer?"}</button>` : ""}
          ${e.leftover ? `<span class="planLeftoverTag" title="${e.freezer ? "Aus der Kühltruhe – nur auftauen" : "Wird an einem früheren Tag gekocht"}">${e.freezer ? "Kühltruhe" : "Reste"}</span>` : `<div class="planServ" aria-label="Portionen">
            <button type="button" class="planServBtn" data-act="minus" aria-label="Weniger Portionen"><svg class="ico icoPM" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
            <span class="planServVal">${s}</span>
            <button type="button" class="planServBtn" data-act="plus" aria-label="Mehr Portionen"><svg class="ico icoPM" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
          </div>`}
          ${dupIds.has(e.id) && !e.leftover ? `<span class="planDup">2× diese Woche</span>` : ""}
          ${k <= todayKey && !e.leftover ? `<button type="button" class="planCooked pressable${cookedOn(e.id, k) ? " isOn" : ""}" data-act="cooked" aria-pressed="${cookedOn(e.id, k)}" aria-label="${esc(r.title)} als gekocht markieren"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>` : ""}
          <button type="button" class="planRemove" data-act="remove" aria-label="${esc(r.title)} entfernen"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
        </div>`;
      }).join("");
      return `<section class="card planDayCard${k === todayKey ? " isToday" : ""}${past ? " isPast" : ""}${entries.length || dayNote ? "" : " isFree"}" data-drop="${k}">
        <div class="planDayHead">
          <div><span class="planDayWd">${k === todayKey ? "Heute" : WD[d.getDay()]}</span> <span class="planDayNum">${d.getDate()}. ${MON[d.getMonth()]}</span></div>
          <button type="button" class="planAdd pressable" data-add="${k}" aria-label="Gericht für ${WD[d.getDay()]} hinzufügen"><svg class="ico icoPM" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>Gericht</button>
        </div>
        ${dayNote ? `<div class="planNote"><span class="planNoteT">${esc(dayNote.note)}</span><button type="button" class="planNoteX pressable" data-note-del="${k}" aria-label="Notiz „${esc(dayNote.note)}“ entfernen"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button></div>` : ""}
        ${rows}
        ${ahead.map((t)=> `<p class="planAhead">${esc(t)}</p>`).join("")}
        ${!past && entries.filter((e)=> !e.leftover).length >= 2 ? `<a class="planTogether" href="/zusammen-kochen/?r=${encodeURIComponent(entries.filter((e)=> !e.leftover).map((e)=> e.id).join(","))}">Zusammen kochen<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></a>` : ""}
      </section>`;
    }).join("");

    const upcoming = dates.filter(d=>U.plan.key(d) >= todayKey)
      .flatMap(d=>(plan[U.plan.key(d)] || []).filter(e=>byId.has(e.id) && !e.leftover));   // Reste-Tage nicht einkaufen
    const btn = $("#weekToShopping");
    btn.disabled = !upcoming.length;
    btn.hidden = !upcoming.length;   // ohne geplante Gerichte kein halb durchsichtiger Knopf
    const anyPlanned = dates.some((d)=> (plan[U.plan.key(d)] || []).some((e)=> byId.has(e.id)));
    const share = $("#weekShare"); if(share) share.hidden = !anyPlanned;
    const shareT = $("#weekShareText"); if(shareT) shareT.hidden = !anyPlanned;
    // 50er-Liste 3 Nr. 27: ab Samstagabend/Sonntag – ist die nächste Woche leer, ein Hinweis mit „Nächste Woche planen“
    const nx = $("#nextWeekHint");
    if(nx){
      const now = new Date(), wd = now.getDay(), late = wd === 0 || (wd === 6 && now.getHours() >= 17);
      const nm = monday(new Date(now.getTime() + 7 * DAY));
      const empty = Array.from({ length: 7 }, (_, i)=> U.plan.key(new Date(nm.getTime() + i * DAY))).every((k)=> !(plan[k] || []).length);
      nx.hidden = !(late && thisWeek && empty);
    }
    const ics = $("#weekIcs"); if(ics) ics.hidden = !dates.some((d)=> U.plan.key(d) >= todayKey && (plan[U.plan.key(d)] || []).some((e)=> byId.has(e.id)));
    renderSum(plan);
    btn.textContent = upcoming.length
      ? `Zutaten für ${upcoming.length} Gericht${upcoming.length>1?"e":""} auf die Liste`
      : "Zutaten auf die Einkaufsliste";
    $("#weekHint").textContent = upcoming.length
      ? "Du wählst danach die Tage. Gleiche Zutaten werden zusammengezählt."
      : "Bei einem Tag auf „Gericht“ tippen.";
  }

  function kw(d){
    const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const day = x.getUTCDay() || 7;
    x.setUTCDate(x.getUTCDate() + 4 - day);
    const y0 = new Date(Date.UTC(x.getUTCFullYear(), 0, 1));
    return Math.ceil(((x - y0) / DAY + 1) / 7);
  }

  $("#weekDays").addEventListener("click", (e)=>{
    if(e.target.closest("[data-show-past]")){ showPast = true; render(); return; }
    const nd = e.target.closest("[data-note-del]");
    if(nd){ const k = nd.dataset.noteDel, plan = U.plan.get(), old = (plan[k] || []).find((x)=> x.id === "note"); plan[k] = (plan[k] || []).filter((x)=> x.id !== "note"); U.plan.set(plan); render();
      if(old) UI.toast?.("Notiz entfernt", { label: "Rückgängig", run: ()=>{ const p2 = U.plan.get(); p2[k] = [...(p2[k] || []).filter((x)=> x.id !== "note"), old]; U.plan.set(p2); render(); } }); return; }
    const add = e.target.closest("[data-add]");
    if(add){ openPicker(add.dataset.add); return; }
    // Ganze Kopfzeile eines Tages antippbar (Dez. 2026, 50er-Liste Nr. 17) – wie „+ Gericht“ (nicht bei vergangenen Tagen)
    const head = e.target.closest(".planDayHead");
    if(head && !e.target.closest("a, button")){ const b = head.querySelector("[data-add]"); if(b && !head.closest(".isPast")){ UI.pop?.(b); openPicker(b.dataset.add); } return; }
    const btn = e.target.closest("[data-act]"); if(!btn) return;
    const row = btn.closest(".planEntry");
    const k = row.dataset.day, id = row.dataset.id;
    const plan = U.plan.get();
    const list = plan[k] || [];
    const entry = list.find(x=>x.id === id); if(!entry) return;
    if(btn.dataset.act === "cooked"){ toggleCooked(id, k); render(); try{ UI.haptic?.("success"); }catch{} return; }
    if(btn.dataset.act === "cook"){
      const i = cooks.indexOf(entry.cook || ""), nx = cooks[i + 1];
      if(nx) entry.cook = nx; else delete entry.cook;
    }
    else if(btn.dataset.act === "remove"){ plan[k] = list.filter(x=>x !== entry); }
    else{
      const s = servingsOf(entry, byId.get(id)) + (btn.dataset.act === "plus" ? 1 : -1);
      entry.servings = Math.max(1, Math.min(20, s));
    }
    U.plan.set(plan);
    try{ UI.haptic?.("light"); }catch{}
    render();
  });

  // Ziehen (Dez. 2026): Gericht lange drücken (350 ms), auf einen anderen Tag ziehen, loslassen. Kurzes Wischen scrollt wie
  // gewohnt; nach dem Ziehen öffnet der Klick nicht das Rezept. Nur transform/opacity, Fortschritt folgt dem Finger.
  (function(){
    const wrap = $("#weekDays"); let hold = null, drag = null, sx = 0, sy = 0, lastY = 0, raf = 0, justDragged = false;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    function dropAt(x, y){ const el = document.elementFromPoint(x, y); return el?.closest("[data-drop]"); }
    function begin(row, x, y){
      const r = row.getBoundingClientRect();
      const ghost = row.cloneNode(true); ghost.classList.add("planGhost"); ghost.setAttribute("aria-hidden", "true");
      ghost.style.width = `${r.width}px`; ghost.style.left = `${r.left}px`; ghost.style.top = `${r.top}px`;
      document.body.appendChild(ghost); row.classList.add("isDragging"); document.body.classList.add("planDragging");
      drag = { row, ghost, dx: x - r.left, dy: y - r.top, left: r.left, top: r.top, over: null };
      move(x, y); try{ UI.haptic?.("medium"); }catch{}
      if(!reduce) requestAnimationFrame(()=> ghost.classList.add("lift"));
    }
    function move(x, y){
      if(!drag) return;
      lastY = y;
      drag.ghost.style.transform = `translate3d(${x - drag.dx - drag.left}px,${y - drag.dy - drag.top}px,0)`;
      const over = dropAt(x, y);
      if(over !== drag.over){ drag.over?.classList.remove("isDrop"); over?.classList.add("isDrop"); drag.over = over; if(over) try{ UI.haptic?.("light"); }catch{} }
      if(!raf) raf = requestAnimationFrame(autoScroll);
    }
    function autoScroll(){
      raf = 0; if(!drag) return;
      const edge = 90, h = innerHeight; let v = 0;
      if(lastY < edge) v = -Math.ceil((edge - lastY) / 6); else if(lastY > h - edge - 80) v = Math.ceil((lastY - (h - edge - 80)) / 6);
      if(v){ scrollBy(0, v); raf = requestAnimationFrame(autoScroll); }
    }
    function end(commit){
      clearTimeout(hold); hold = null;
      if(!drag) return;
      const { row, ghost, over } = drag; drag = null;
      ghost.remove(); row.classList.remove("isDragging"); document.body.classList.remove("planDragging"); over?.classList.remove("isDrop");
      justDragged = true; setTimeout(()=> justDragged = false, 50);
      const from = row.dataset.day, to = over?.dataset.drop, id = row.dataset.id;
      // D25 (Dez. 2026): lange gedrückt und losgelassen, ohne zu ziehen → Menü „Verschieben auf …“
      if(commit && moved < 14 && (!to || to === from)){ moveMenu(row, from, id); return; }
      if(!commit || !to || to === from) return;
      moveEntry(from, to, id);
    }
    function moveEntry(from, to, id){
      const plan = U.plan.get(), src = plan[from] || [], e = src.find((x)=> x.id === id); if(!e) return;
      plan[from] = src.filter((x)=> x !== e);
      plan[to] = Array.isArray(plan[to]) ? plan[to] : [];
      if(!plan[to].some((x)=> x.id === id)) plan[to].push(e);
      U.plan.set(plan); render();
      try{ UI.haptic?.("success"); }catch{}
      const d = new Date(to + "T12:00:00");
      UI.toast?.(`Verschoben auf ${to === todayKey ? "heute" : WD[d.getDay()]}`, { label: "Rückgängig", run: ()=> moveEntry(to, from, id) });
    }
    // 50er-Liste 4 Nr. 25: gleiche Hauptkategorie (sonst ähnliche Zeit), nicht schon in dieser Woche, nicht in den letzten 14 Tagen gekocht
    function swapEntry(day, id){
      const plan = U.plan.get(), list = plan[day] || [], e = list.find((x)=> x.id === id), r = byId.get(id); if(!e || !r) return;
      const inWeek = new Set(weekDates().flatMap((d)=> (plan[U.plan.key(d)] || []).map((x)=> x.id))), st = statsGet();
      const avoidL = U.avoid ? U.avoid.get() : [];
      const ok = (x)=> x.id !== id && !inWeek.has(x.id) && !(st[x.id] && st[x.id].lastCooked && Date.now() - Date.parse(st[x.id].lastCooked) < 14 * DAY) && !/Süßes|Saucen/.test(x.category || "") && (!avoidL.length || !U.avoid.hits([x.title, ...(x.ingredients || []).map((i)=> i && i.item)].join(" "), avoidL).length);
      let pool = recipes.filter((x)=> ok(x) && x.category === r.category);
      if(pool.length < 2){ const t0 = U.timeParts(r.time || "").active; pool = recipes.filter((x)=> ok(x) && Math.abs(U.timeParts(x.time || "").active - t0) <= 15); }
      if(!pool.length){ UI.toast?.("Kein passendes anderes Gericht gefunden"); return; }
      const nx = pool[Math.floor(Math.random() * pool.length)], before = JSON.parse(JSON.stringify(plan));
      plan[day] = list.map((x)=> x === e ? { ...x, id: nx.id, servings: x.servings || Number(nx.servings) || null } : x);
      U.plan.set(plan); render(); try{ UI.haptic?.("success"); }catch{}
      UI.toast?.(`Stattdessen: ${nx.title}`, { label: "Rückgängig", run: ()=>{ U.plan.set(before); render(); } });
    }
    function moveMenu(row, from, id){
      document.querySelector(".planMoveMenu")?.remove();
      const m = document.createElement("div"); m.className = "planMoveMenu"; m.setAttribute("role", "menu"); m.setAttribute("aria-label", "Verschieben oder kopieren");
      const base = new Date(); base.setHours(12, 0, 0, 0);
      const days = []; for(let i = 0; i < 8; i++){ const d = new Date(base.getTime() + i * DAY), k = U.plan.key(d); if(k !== from) days.push([k, i === 0 ? "Heute" : i === 1 ? "Morgen" : `${WD[d.getDay()]} ${d.getDate()}.`]); }
      // 50er-Liste 3 Nr. 29: auch „Kopieren auf …“ (z. B. dasselbe Gericht am Mittwoch noch einmal frisch)
      m.innerHTML = `<p class="planMoveHead">Verschieben auf</p>` + days.map(([k, t])=> `<button type="button" role="menuitem" data-to="${k}">${t}</button>`).join("")
        + `<p class="planMoveHead">Kopieren auf</p>` + days.map(([k, t])=> `<button type="button" role="menuitem" data-copy="${k}">${t}</button>`).join("")
        + `<p class="planMoveHead">Oder</p><button type="button" role="menuitem" data-swap class="planSwap">Anderes Gericht vorschlagen</button>`;   // 50er-Liste 4 Nr. 25
      document.body.appendChild(m);
      const r = row.getBoundingClientRect(), h = m.offsetHeight;
      m.style.top = `${Math.max(12, Math.min(innerHeight - h - 100, r.bottom + 6))}px`;
      const close = ()=>{ m.remove(); document.removeEventListener("pointerdown", out, true); document.removeEventListener("keydown", esc2, true); row.querySelector(".planEntryLink")?.focus(); };
      const out = (e)=>{ if(!m.contains(e.target)) close(); };
      const esc2 = (e)=>{ if(e.key === "Escape"){ e.preventDefault(); close(); } };
      setTimeout(()=>{ document.addEventListener("pointerdown", out, true); document.addEventListener("keydown", esc2, true); }, 0);
      m.addEventListener("click", (e)=>{
        if(e.target.closest("[data-swap]")){ close(); swapEntry(from, id); return; }
        const c = e.target.closest("[data-copy]");
        if(c){ close(); const plan = U.plan.get(), src = (plan[from] || []).find((x)=> x.id === id), to = c.dataset.copy; if(!src) return;
          plan[to] = Array.isArray(plan[to]) ? plan[to] : [];
          if(plan[to].some((x)=> x.id === id)){ UI.toast?.("Steht dort schon"); return; }
          const copy = { ...src }; delete copy.cook; plan[to].push(copy); U.plan.set(plan); render(); try{ UI.haptic?.("success"); }catch{}
          const d = new Date(to + "T12:00:00");
          UI.toast?.(`Kopiert auf ${to === todayKey ? "heute" : WD[d.getDay()]}`, { label: "Rückgängig", run: ()=>{ const p2 = U.plan.get(); p2[to] = (p2[to] || []).filter((x)=> x.id !== id); U.plan.set(p2); render(); } }); return; }
        const b = e.target.closest("[data-to]"); if(!b) return; close(); moveEntry(from, b.dataset.to, id); });
      m.querySelector("button")?.focus();
    }
    let moved = 0;
    wrap.addEventListener("pointerdown", (e)=>{
      const row = e.target.closest(".planEntry"); if(!row || e.target.closest("button") || e.button > 0) return;
      sx = e.clientX; sy = e.clientY; moved = 0;
      hold = setTimeout(()=>{ hold = null; begin(row, sx, sy); }, 350);
    });
    window.addEventListener("pointermove", (e)=>{
      if(hold && Math.hypot(e.clientX - sx, e.clientY - sy) > 8){ clearTimeout(hold); hold = null; }
      if(drag){ e.preventDefault(); moved = Math.max(moved, Math.hypot(e.clientX - sx, e.clientY - sy)); move(e.clientX, e.clientY); }
    }, { passive: false });
    window.addEventListener("pointerup", ()=> end(true));
    window.addEventListener("pointercancel", ()=> end(false));
    // iOS: während des Ziehens nicht scrollen, langes Drücken öffnet kein Bild-Menü
    window.addEventListener("touchmove", (e)=>{ if(drag) e.preventDefault(); }, { passive: false });
    wrap.addEventListener("contextmenu", (e)=>{ if(e.target.closest(".planEntry")) e.preventDefault(); });
    wrap.addEventListener("click", (e)=>{ if(justDragged && e.target.closest(".planEntryLink")){ e.preventDefault(); e.stopPropagation(); } }, true);
  })();

  // Resteverwertung (Dez. 2026): Gerichte aus der Kühltruhe, die noch nicht geplant sind, mit „Für Mi einplanen“ (nächster
  // freie Tag ab heute). Eingeplant wird als Reste (`leftover` + `freezer`): nicht einkaufen, im Plan als „Kühltruhe“ markiert.
  const trimId = (x)=> String(x || "").replace(/^https?:\/\/[^/]+/i, "").replace(/\/+$/, "") + "/";
  function renderFreezer(){
    const box = $("#freezerSuggest"), list = $("#fsList"); if(!box || !list) return;
    let fz = {}; try{ fz = JSON.parse(localStorage.getItem("kochbuch.freezer") || "{}") || {}; }catch{}
    const plan = U.plan.get();
    const plannedIds = new Set(Object.keys(plan).filter((k)=> k >= todayKey).flatMap((k)=> (plan[k] || []).map((e)=> e && e.id)));
    const items = Object.entries(fz).map(([id, e])=> ({ id: trimId(id), e, r: byId.get(trimId(id)) }))
      .filter((x)=> x.r && Number(x.e?.portions) > 0 && !plannedIds.has(x.r.id))
      .sort((a, b)=> String(a.e.added || "").localeCompare(String(b.e.added || ""))).slice(0, 3);
    // D26 (Dez. 2026): Reste aus dem Kühlschrank zuerst – für den nächsten freien Tag, solange sie noch gut sind
    const fr = U.fridge ? Object.entries(U.fridge.get()).map(([id, e])=> ({ id: trimId(id), e, r: byId.get(trimId(id)) }))
      .filter((x)=> x.r && Number(x.e?.portions) > 0 && !plannedIds.has(x.r.id) && U.fridge.left(x.e) >= 0)
      .sort((a, b)=> U.fridge.left(a.e) - U.fridge.left(b.e)).slice(0, 2) : [];
    const title = $("#fsTitle"); if(title) title.textContent = fr.length && items.length ? "Reste und Kühltruhe" : fr.length ? "Reste im Kühlschrank" : "Aus der Kühltruhe";
    box.hidden = !items.length && !fr.length; if(box.hidden){ list.innerHTML = ""; return; }
    const frRows = fr.map(({ r, e })=>{
      let d = null; for(let i = 0; i <= U.fridge.left(e) && !d; i++){ const x = new Date(Date.now() + i * DAY); if(!(plan[U.plan.key(x)] || []).length) d = x; }
      if(!d) return "";
      const k = U.plan.key(d), lb = k === todayKey ? "Heute" : k === U.plan.key(new Date(Date.now() + DAY)) ? "Morgen" : "Für " + ["So","Mo","Di","Mi","Do","Fr","Sa"][d.getDay()];
      return `<div class="fsRow">
      ${r.image ? `<img decoding="async" class="planThumb" src="${esc(r.image)}" srcset="${esc(r.srcset || "")}" sizes="56px" alt="" loading="lazy">` : `<span class="planThumb"></span>`}
      <span class="fsInfo"><span class="fsTitle">${esc(r.title)}</span><span class="fsMeta">${Number(e.portions)} ${Number(e.portions) === 1 ? "Portion" : "Portionen"} im Kühlschrank · ${esc(U.fridge.label(e))}</span></span>
      <button type="button" class="fsPlan pressable" data-fs="${esc(r.id)}" data-kind="fridge" data-day="${k}" data-portions="${Number(e.portions)}">${lb}</button>
    </div>`;
    }).join("");
    if(!items.length){ list.innerHTML = frRows; return; }
    let free = null;
    for(let i = 0; i < 14 && !free; i++){ const d = new Date(Date.now() + i * DAY); if(!(plan[U.plan.key(d)] || []).length) free = d; }
    free = free || new Date(Date.now() + DAY);
    const fk = U.plan.key(free), label = fk === todayKey ? "Heute" : fk === U.plan.key(new Date(Date.now() + DAY)) ? "Morgen" : ["So","Mo","Di","Mi","Do","Fr","Sa"][free.getDay()];
    const since = (iso)=>{ const d = Math.floor((Date.now() - Date.parse(iso || "")) / DAY); return !isFinite(d) ? "" : d <= 0 ? "seit heute" : d < 14 ? `seit ${d} Tag${d === 1 ? "" : "en"}` : d < 60 ? `seit ${Math.round(d / 7)} Wochen` : `seit ${Math.round(d / 30)} Monaten`; };
    list.innerHTML = frRows + items.map(({ r, e })=> `<div class="fsRow">
      ${r.image ? `<img decoding="async" class="planThumb" src="${esc(r.image)}" srcset="${esc(r.srcset || "")}" sizes="56px" alt="" loading="lazy">` : `<span class="planThumb"></span>`}
      <span class="fsInfo"><span class="fsTitle">${esc(r.title)}</span><span class="fsMeta">${Number(e.portions)} ${Number(e.portions) === 1 ? "Portion" : "Portionen"}${e.added ? ` · ${since(e.added)}` : ""}${(U.freezer.soon ? U.freezer.soon(r, e.added) : U.freezer.days(e.added) >= 90) ? " · bald essen" : ""}</span></span>
      <button type="button" class="fsPlan pressable" data-fs="${esc(r.id)}" data-day="${fk}" data-portions="${Number(e.portions)}">${label === "Heute" || label === "Morgen" ? label : "Für " + label}</button>
    </div>`).join("");
  }
  $("#fsList")?.addEventListener("click", (e)=>{
    const b = e.target.closest("[data-fs]"); if(!b) return;
    const plan = U.plan.get(), k = b.dataset.day, r = byId.get(b.dataset.fs); if(!r) return;
    plan[k] = Array.isArray(plan[k]) ? plan[k] : [];
    const fridgeKind = b.dataset.kind === "fridge";
    if(!plan[k].some((x)=> x.id === r.id)) plan[k].push(Object.assign({ id: r.id, servings: Math.min(Number(b.dataset.portions) || 1, Number(r.servings) || 2), leftover: true }, fridgeKind ? {} : { freezer: true }));
    U.plan.set(plan); render();
    const d = new Date(k + "T12:00:00");
    UI.toast?.(`${r.title} für ${k === todayKey ? "heute" : WD[d.getDay()]} eingeplant${fridgeKind ? "" : " – denk ans Auftauen"}`);
    try{ UI.haptic?.("success"); }catch{}
  });
  // Wünsche (Dez. 2026): „Hätte ich gern“ auf der Rezeptseite (kochbuch.wishes, im Haushalt geteilt); ungeplante hier mit „Für Mi“
  function freeDay(plan){
    for(let i = 0; i < 14; i++){ const d = new Date(Date.now() + i * DAY); if(!(plan[U.plan.key(d)] || []).length) return d; }
    return new Date(Date.now() + DAY);
  }
  const wishVoters = (w)=> [...new Set([w && w.by, ...((w && w.votes) || [])].filter(Boolean))];
  function renderWishes(){
    const box = $("#wishSuggest"), list = $("#wsList"); if(!box || !list) return;
    let ws = {}; try{ ws = JSON.parse(localStorage.getItem("kochbuch.wishes") || "{}") || {}; }catch{}
    const plan = U.plan.get();
    const plannedIds = new Set(Object.keys(plan).filter((k)=> k >= todayKey).flatMap((k)=> (plan[k] || []).map((e)=> e && e.id)));
    // Stimmen (G70): mehr Stimmen zuerst, dann der ältere Wunsch
    const items = Object.entries(ws).map(([id, w])=> ({ w: w || {}, r: byId.get(trimId(id)), v: wishVoters(w) }))
      .filter((x)=> x.r && !plannedIds.has(x.r.id)).sort((a, b)=> (b.v.length - a.v.length) || ((Number(a.w.u) || 0) - (Number(b.w.u) || 0))).slice(0, 6);
    box.hidden = !items.length; if(!items.length){ list.innerHTML = ""; return; }
    const free = freeDay(plan), fk = U.plan.key(free);
    const label = fk === todayKey ? "Heute" : fk === U.plan.key(new Date(Date.now() + DAY)) ? "Morgen" : "Für " + ["So","Mo","Di","Mi","Do","Fr","Sa"][free.getDay()];
    list.innerHTML = items.map(({ r, w })=> `<div class="fsRow">
      ${r.image ? `<img decoding="async" class="planThumb" src="${esc(r.image)}" srcset="${esc(r.srcset || "")}" sizes="56px" alt="" loading="lazy">` : `<span class="planThumb"></span>`}
      <span class="fsInfo"><a class="fsTitle" href="${esc(r.url || r.id)}">${esc(r.title)}</a><span class="fsMeta">${wishVoters(w).length ? `Wunsch von ${esc(wishVoters(w).join(", "))}` : "Gewünscht"}${r.time ? ` · ${esc(r.time)}` : ""}</span></span>
      <button type="button" class="fsPlan pressable" data-ws="${esc(r.id)}" data-day="${fk}">${label}</button>
    </div>`).join("");
  }
  $("#wsList")?.addEventListener("click", (e)=>{
    const b = e.target.closest("[data-ws]"); if(!b) return;
    const plan = U.plan.get(), k = b.dataset.day, r = byId.get(b.dataset.ws); if(!r) return;
    plan[k] = Array.isArray(plan[k]) ? plan[k] : [];
    if(!plan[k].some((x)=> x.id === r.id)) plan[k].push({ id: r.id, servings: Number(r.servings) || 2 });
    U.plan.set(plan); render(); renderWishes();
    const d = new Date(k + "T12:00:00");
    UI.toast?.(`${r.title} für ${k === todayKey ? "heute" : WD[d.getDay()]} eingeplant`);
    try{ UI.haptic?.("success"); }catch{}
  });
  window.addEventListener("kochbuch:plan", renderWishes);
  window.addEventListener("kochbuch:synced", renderWishes);
  window.addEventListener("kochbuch:plan", renderFreezer);
  window.addEventListener("kochbuch:synced", ()=>{ render(); renderFreezer(); });
  // Haushalt (Dez. 2026: Wochenplan gemeinsam): bei offener Seite alle 15 s abgleichen, wie die Einkaufsliste
  setInterval(()=>{
    const A = window.KOCHBUCH_ACCOUNT, p = A && A.profile && A.profile();
    if(p && p.household && document.visibilityState === "visible") A.syncNow().catch(()=>{});
  }, 15000);

  // ---------- Woche füllen (Dez. 2026) ----------
  // Plant die freien Tage ab heute (in der angezeigten Woche) nach festen Regeln:
  //  – zuerst ein Gericht aus der Kühltruhe (das älteste, als „Kühltruhe“ = nur auftauen, nicht einkaufen)
  //  – Mo–Fr schnell (höchstens ~35 Min aktiv, keine Wartezeit), Sa gern ein Wochenendprojekt, So frei
  //  – keine Hauptkategorie zweimal hintereinander, höchstens zweimal pro Woche, kein Rezept doppelt (auch nicht aus den letzten 14 Tagen)
  //  – mindestens ein vegetarischer Tag
  //  – gut bewertet (★ in kochbuch.notes) und lange nicht gekocht (kochbuch.stats) kommen eher dran; etwas Zufall für Abwechslung
  // Danach „Rückgängig“ im Hinweis; nochmal tippen = neu würfeln (nur die eben gefüllten Tage).
  const NOT_MAIN = /Süßes & Backen|Saucen & Basics/;
  const readLS = (k, d)=>{ try{ return JSON.parse(localStorage.getItem(k) || "null") ?? d; }catch{ return d; } };
  const isVeg = (r)=> [r.category, ...(r.categories || [])].includes("Vegetarisch") || (r.tags || []).some((t)=> t === "vegetarisch" || t === "vegan");
  let lastFill = null, filling = false;   // lastFill = { before, week }: nur bis zur nächsten eigenen Änderung neu würfelbar
  function freeDays(plan){
    // „Frei lassen“ (kochbuch.ui.weekSkip, z. B. "0" = Sonntag, "6,0" = Wochenende): diese Tage füllt „Woche füllen“ nicht
    const skip = String(readLS("kochbuch.ui.weekSkip", "") || "").split(",").filter(Boolean).map(Number);
    return weekDates().map((d)=> ({ d, k: U.plan.key(d) })).filter(({ d, k })=> k >= todayKey && !(plan[k] || []).length && !skip.includes(d.getDay()));
  }
  function fillWeek(){
    let plan = U.plan.get();
    // erneut tippen direkt danach: die eben gefüllten Tage neu würfeln
    if(lastFill && lastFill.week === weekStart.getTime()){ plan = JSON.parse(JSON.stringify(lastFill.before)); }
    const before = JSON.parse(JSON.stringify(plan));
    const days = freeDays(plan);
    if(!days.length){ UI.toast?.("Diese Woche ist schon voll"); return; }
    const notes = readLS("kochbuch.notes", {}) || {}, stats = readLS("kochbuch.stats", {}) || {};
    const used = new Set(), recent = new Set();
    Object.keys(plan).forEach((k)=>{ if(k >= U.plan.key(new Date(Date.now() - 14 * DAY))) (plan[k] || []).forEach((e)=> e && recent.add(e.id)); });
    const catCount = {};
    weekDates().forEach((d)=> (plan[U.plan.key(d)] || []).forEach((e)=>{ const r = byId.get(e.id); if(r) catCount[r.category] = (catCount[r.category] || 0) + 1; }));
    // „Ohne …“ aus der Rezeptliste (kochbuch.avoid): solche Rezepte nie automatisch einplanen
    const avoidList = U.avoid ? U.avoid.get() : [];
    const avoided = (r)=> avoidList.length && U.avoid.hits([r.title, ...(r.ingredients || []).map((i)=> i && i.item || "")].join(" | "), avoidList).length;
    const sideOnly = (r)=> r.category === "Pizza & Brot" && !/pizza|flammkuchen/i.test(r.title || "");   // Naan, Burger-Buns: kein Abendessen
    const pool = recipes.filter((r)=> r.category && !NOT_MAIN.test(r.category) && !sideOnly(r) && !recent.has(r.id) && !avoided(r));
    let wishes = {}; try{ wishes = JSON.parse(localStorage.getItem("kochbuch.wishes") || "{}") || {}; }catch{}
    // Gemeinsame frische Zutaten (Dez. 2026, 100er-Liste D35): was nur in Bund/Becher/Packung zu kaufen ist und schnell verdirbt,
    // soll in der Woche zweimal vorkommen – je gemeinsamer Zutat +5 Punkte (höchstens +15, sonst leidet die Abwechslung)
    const FRESH = /(koriander|petersilie|basilikum|dill|schnittlauch|minze|thai-basilikum|frühlingszwiebel|lauchzwiebel|porree|lauch\b|staudensellerie|spinat|rucola|pak choi|sahne|crème fraîche|creme fraiche|schmand|saure sahne|joghurt|buttermilch|mascarpone|ricotta|mozzarella|burrata|feta|halloumi|ingwer|zitronengras|champignon|zucchini|brokkoli|aubergine)/i;
    const freshOf = (r)=> new Set((r.ingredients || []).map((i)=> String(i && i.item || "").toLowerCase().match(FRESH)?.[1]).filter(Boolean));
    const freshWeek = new Set();
    weekDates().forEach((d)=> (plan[U.plan.key(d)] || []).forEach((e)=>{ const r = byId.get(e.id); if(r && !e.leftover) freshOf(r).forEach((x)=> freshWeek.add(x)); }));
    // gekaufte frische Zutaten aufbrauchen (D37): +10 je Zutat, die zu Hause liegt
    const freshHome = new Set((U.fresh ? U.fresh.all() : []).map((e)=> String(e.item).toLowerCase()));
    const homeBonus = (r)=>{ let n = 0; (r.ingredients || []).forEach((i)=>{ const t = String(i && i.item || "").toLowerCase(); for(const x of freshHome) if(t.includes(x)){ n++; break; } }); return Math.min(20, n * 10); };
    const shareBonus = (r)=>{ let n = 0; freshOf(r).forEach((x)=>{ if(freshWeek.has(x)) n++; }); return Math.min(15, n * 5); };
    const score = (r)=>{
      const rating = Number(notes[r.id]?.rating) || 3;
      const last = Date.parse(stats[r.id]?.lastCooked || "") || 0;
      const since = last ? Math.min(120, (Date.now() - last) / DAY) : 60;   // nie gekocht zählt wie zwei Monate
      const season = U.seasonOf && U.seasonOf((r.ingredients || []).map((i)=> i && i.item || "").join(" | ")).length ? 12 : 0;   // Saison bevorzugen
      const ww = wishes[r.id] || wishes[r.id.replace(/\/$/, "")];
      const wish = ww ? 45 + 15 * Math.max(0, wishVoters(ww).length - 1) : 0;   // im Haushalt gewünscht, je weitere Stimme +15 (G70)
      return rating * 10 + since / 6 + season + wish + shareBonus(r) + homeBonus(r) + Math.random() * 12;
    };
    const filled = [];
    // Budget (Dez. 2026, kochbuch.ui.weekBudget): je freiem Tag gleich viel vom Rest; teurere Gerichte verlieren Punkte
    const budget = Number(readLS("kochbuch.ui.weekBudget", "")) || 0;
    let spent = 0;
    weekDates().forEach((d)=> (plan[U.plan.key(d)] || []).forEach((e)=>{ const r = byId.get(e.id); if(r) spent += costOf(e, r); }));
    // Portionen und Reste (Dez. 2026, Wunsch des Besitzers: „immer 2 Portionen, 1 Tag frisch, 1 Tag Reste“)
    const servPref = Number(readLS("kochbuch.ui.weekServ", "2")), restMode = readLS("kochbuch.ui.weekMode", "rest") !== "fresh";
    const servOf = (r)=> servPref > 0 ? servPref : (Number(r.servings) || 2);
    const costNew = (r)=> costOf({ id: r.id, servings: servOf(r) }, r);
    // 1) Kühltruhe: ältestes ungeplantes Gericht auf den ersten freien Werktag
    const fz = U.freezer.get();
    const plannedIds = new Set(Object.values(plan).flat().map((e)=> e && e.id));
    const fzPick = Object.entries(fz).map(([id, e])=> ({ r: byId.get(trimId(id)), e })).filter((x)=> x.r && Number(x.e.portions) > 0 && !plannedIds.has(x.r.id))
      .sort((a, b)=> String(a.e.added || "").localeCompare(String(b.e.added || "")))[0];
    if(fzPick){
      const day = days.find(({ d })=> d.getDay() >= 1 && d.getDay() <= 5) || days[0];
      plan[day.k] = [{ id: fzPick.r.id, servings: Math.min(Number(fzPick.e.portions) || 1, Number(fzPick.r.servings) || 2), leftover: true, freezer: true }];
      used.add(fzPick.r.id); catCount[fzPick.r.category] = (catCount[fzPick.r.category] || 0) + 1; filled.push(day.k);
    }
    // 2) restliche Tage
    let hasVeg = weekDates().some((d)=> (plan[U.plan.key(d)] || []).some((e)=> byId.get(e.id) && isVeg(byId.get(e.id))));
    const free = days.filter(({ k })=> !filled.includes(k));
    // Kochtage: mit Resten je zwei aufeinanderfolgende freie Tage = einmal kochen, am zweiten die Reste
    const rest = [];
    for(let x = 0; x < free.length; x++){
      const nx = free[x + 1], pair = restMode && nx && nx.d.getTime() - free[x].d.getTime() < 1.5 * DAY;
      rest.push({ ...free[x], next: pair ? nx : null }); if(pair) x++;
    }
    rest.forEach(({ d, k, next }, i)=>{
      const wd = d.getDay();
      const prev = plan[U.plan.key(new Date(d.getTime() - DAY))]?.[0], prevCat = prev && byId.get(prev.id)?.category;
      const needVeg = !hasVeg && i === rest.length - 1;
      const fits = (r, strict)=>{
        if(used.has(r.id)) return false;
        if(r.category === prevCat || (catCount[r.category] || 0) >= 2) return false;
        if(needVeg && !isVeg(r)) return false;
        const tp = U.timeParts(r.time || ""), cats = [r.category, ...(r.categories || [])];
        if(wd >= 1 && wd <= 5){ if(tp.wait > 0 || tp.active > (strict ? 35 : 50)) return false; }
        if(strict && wd === 6 && !cats.includes("Wochenendprojekt") && tp.active < 60) return false;
        // Vorlauf (Teig, Marinade) muss noch zu schaffen sein: Essen 19:00 − Kochzeit − Wartezeit liegt nach jetzt
        if(tp.wait && (new Date(d).setHours(19, 0, 0, 0) - (tp.active + tp.wait) * 60000) < Date.now()) return false;
        return true;
      };
      const left = rest.length - i, target = budget ? Math.max(0, budget - spent) / left : 0;
      const fitsB = (r, strict)=> fits(r, strict) && (!budget || costNew(r) <= target * 1.15);
      let cand = pool.filter((r)=> fitsB(r, true));
      if(!cand.length) cand = pool.filter((r)=> fitsB(r, false));
      if(!cand.length && !budget) cand = pool.filter((r)=> fits(r, true));
      if(!cand.length) cand = pool.filter((r)=> fits(r, false));
      if(!cand.length) cand = pool.filter((r)=> !used.has(r.id));
      if(!cand.length) return;
      const r = cand.map((r)=> [r, score(r) - (budget ? Math.max(0, costNew(r) - target * 0.8) * 4 : 0)]).sort((a, b)=> b[1] - a[1])[0][0];
      plan[k] = [{ id: r.id, servings: servOf(r) }];
      spent += costNew(r);
      used.add(r.id); catCount[r.category] = (catCount[r.category] || 0) + 1; filled.push(k);
      freshOf(r).forEach((x)=> freshWeek.add(x));
      if(next){ plan[next.k] = [{ id: r.id, servings: servOf(r), leftover: true }]; filled.push(next.k); }
      if(isVeg(r)) hasVeg = true;
    });
    filling = true; U.plan.set(plan); filling = false;
    lastFill = { before, week: weekStart.getTime() }; render();
    // die eben gefüllten Tage nacheinander einblenden (Abschnitt 60), 50 ms Abstand
    if(!document.documentElement.matches(".skin, .retro") && !matchMedia("(prefers-reduced-motion: reduce)").matches){
      const order = [...new Set(filled)].sort();
      order.forEach((k, i)=> document.querySelectorAll(`.planEntry[data-day="${k}"]`).forEach((el)=>{
        el.animate?.([{ opacity: 0, transform: "translate3d(0,8px,0)" }, { opacity: 1, transform: "none" }], { duration: 280, delay: i * 50, easing: "cubic-bezier(.23,1,.32,1)", fill: "backwards" });
        // Foto des Gerichts kommt kurz danach (Dez. 2026, 50er-Liste Nr. 33)
        el.querySelector("img")?.animate?.([{ opacity: 0, transform: "scale(.82)" }, { opacity: 1, transform: "none" }], { duration: 320, delay: i * 50 + 90, easing: "cubic-bezier(.23,1,.32,1)", fill: "backwards" });
      }));
    }
    try{ UI.haptic?.("success"); }catch{}
    const over = budget && spent > budget + 0.5 ? ` · ca. ${Math.round(spent)} €, etwas über dem Budget` : budget ? ` · ca. ${Math.round(spent)} €` : "";
    UI.toast?.(`${filled.length} ${filled.length === 1 ? "Tag" : "Tage"} geplant${over} – nochmal tippen mischt neu`, { label: "Rückgängig", run: ()=>{ U.plan.set(before); lastFill = null; render(); } });
  }
  // Vorlagen (Dez. 2026, D48): `kochbuch.ui.planTpl` = [{ name, days: [[Einträge] × 7 ab Montag], t }] (nur dieses Gerät, höchstens 8).
  // „Einsetzen“ füllt in der angezeigten Woche nur freie Tage ab heute, gleicher Wochentag wie in der Vorlage; mit „Rückgängig“.
  const TPL_KEY = "kochbuch.ui.planTpl";
  const tplGet = ()=>{ const v = readLS(TPL_KEY, []); return Array.isArray(v) ? v.filter((x)=> x && Array.isArray(x.days)) : []; };
  const tplSet = (v)=>{ try{ localStorage.setItem(TPL_KEY, JSON.stringify(v.slice(0, 8))); }catch{} };
  function renderTpl(){
    const box = $("#weekTpl"); if(!box) return;
    const t = tplGet();
    box.innerHTML = t.length ? t.map((x, i)=>{
      const n = x.days.reduce((a, d)=> a + (d || []).filter((e)=> byId.has(e.id)).length, 0);
      return `<div class="weekTplRow"><span class="weekTplName">${esc(x.name)}<span class="weekTplSub"> · ${n} ${n === 1 ? "Gericht" : "Gerichte"}</span></span><button type="button" class="btn btnGhost weekTplBtn" data-tpl-use="${i}">Einsetzen</button><button type="button" class="navIconBtn pressable" data-tpl-del="${i}" aria-label="Vorlage ${esc(x.name)} löschen"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button></div>`;
    }).join("") : `<p class="sub">Noch keine Vorlage. Plane eine Woche, die gut lief, und speichere sie hier.</p>`;
  }
  $("#weekTplSave")?.addEventListener("click", ()=>{
    const plan = U.plan.get(), days = weekDates().map((d)=> (plan[U.plan.key(d)] || []).filter((e)=> byId.has(e.id)).map((e)=> ({ ...e })));
    if(!days.some((d)=> d.length)){ UI.toast?.("Diese Woche ist noch leer"); return; }
    const name = (prompt("Name der Vorlage", `Woche ${kw(weekStart)}`) || "").trim(); if(!name) return;
    const t = tplGet(); t.unshift({ name: name.slice(0, 40), days, t: Date.now() }); tplSet(t); renderTpl();
    UI.toast?.(`Vorlage „${name.slice(0, 40)}“ gespeichert`);
  });
  $("#weekTpl")?.addEventListener("click", (ev)=>{
    const del = ev.target.closest("[data-tpl-del]"), use = ev.target.closest("[data-tpl-use]");
    if(del){ const t = tplGet(), x = t.splice(Number(del.dataset.tplDel), 1)[0]; tplSet(t); renderTpl(); UI.toast?.("Vorlage gelöscht", { label: "Rückgängig", run: ()=>{ const t2 = tplGet(); t2.splice(Number(del.dataset.tplDel), 0, x); tplSet(t2); renderTpl(); } }); return; }
    if(!use) return;
    const x = tplGet()[Number(use.dataset.tplUse)]; if(!x) return;
    const plan = U.plan.get(), before = JSON.parse(JSON.stringify(plan));
    let n = 0;
    weekDates().forEach((d, i)=>{ const k = U.plan.key(d); if(k < todayKey || (plan[k] || []).length) return; const es = (x.days[i] || []).filter((e)=> byId.has(e.id)); if(es.length){ plan[k] = es.map((e)=> ({ ...e })); n++; } });
    if(!n){ UI.toast?.("Keine freien Tage für diese Vorlage"); return; }
    U.plan.set(plan); lastFill = null; render();
    UI.toast?.(`${n} ${n === 1 ? "Tag" : "Tage"} aus „${x.name}“ geplant`, { label: "Rückgängig", run: ()=>{ U.plan.set(before); render(); } });
  });
  renderTpl();
  // 50er-Liste 3 Nr. 24: die Woche davor auf die freien Tage ab heute legen (gleicher Wochentag; Kühltruhen-Einträge nicht – die sind gegessen)
  $("#weekRepeat")?.addEventListener("click", ()=>{
    const plan = U.plan.get(), before = JSON.parse(JSON.stringify(plan));
    let n = 0;
    weekDates().forEach((d)=>{
      const k = U.plan.key(d); if(k < todayKey || (plan[k] || []).length) return;
      const prev = (plan[U.plan.key(new Date(d.getTime() - 7 * DAY))] || []).filter((e)=> byId.has(e.id) && !e.freezer);
      if(prev.length){ plan[k] = prev.map((e)=>{ const c = { ...e }; delete c.cook; return c; }); n++; }
    });
    if(!n){ UI.toast?.("Die Woche davor hat nichts für die freien Tage"); return; }
    U.plan.set(plan); lastFill = null; render();
    document.getElementById("weekOptsDone")?.click();
    UI.toast?.(`${n} ${n === 1 ? "Tag" : "Tage"} wie in der Woche davor geplant`, { label: "Rückgängig", run: ()=>{ U.plan.set(before); render(); } });
  });
  $("#weekFill")?.addEventListener("click", fillWeek);
  [["#weekServ", "kochbuch.ui.weekServ", "2"], ["#weekMode", "kochbuch.ui.weekMode", "rest"], ["#weekSkip", "kochbuch.ui.weekSkip", ""]].forEach(([sel, key, def])=>{
    const el = $(sel); if(!el) return;
    el.value = String(readLS(key, def) ?? def);
    el.addEventListener("change", ()=>{ try{ localStorage.setItem(key, JSON.stringify(el.value)); }catch{} lastFill = null; renderFill(); });
  });
  const budgetSel = $("#weekBudget");
  if(budgetSel){
    budgetSel.value = String(readLS("kochbuch.ui.weekBudget", "") || "");
    budgetSel.addEventListener("change", ()=>{ try{ localStorage.setItem("kochbuch.ui.weekBudget", JSON.stringify(budgetSel.value)); }catch{} lastFill = null; renderFill(); });
  }
  function renderFill(){
    const row = $("#weekFillRow"); if(!row) return;
    const n = freeDays(U.plan.get()).length;
    row.hidden = !n && !(lastFill && lastFill.week === weekStart.getTime());
    const again = !!(lastFill && lastFill.week === weekStart.getTime());
    const lbl = $("#weekFill span"); if(lbl) lbl.textContent = again ? "Neu mischen" : "Woche füllen";
    const h = $("#weekFillHint"); if(h) h.textContent = again ? "" : n ? `${n} ${n === 1 ? "Tag" : "Tage"} frei` : "";
  }
  window.addEventListener("kochbuch:plan", ()=>{ if(!filling) lastFill = null; renderFill(); });

  // ---------- Woche per Satz (K97): freie Tage der angezeigten Woche + Rezepte → /api/ai/week; Ergebnis mit „Rückgängig“ ----------
  (async function(){
    const box = $("#aiWeek"), inp = $("#aiWeekIn"), go = $("#aiWeekGo"), out = $("#aiWeekOut");
    if(!box) return;
    try{ if(!localStorage.getItem("kochbuch.profile")) return; const me = await window.KOCHBUCH_ACCOUNT?.me(); if(!(me && me.loggedIn && me.ai)) return; }catch{ return; }
    box.hidden = false;
    const run = async ()=>{
      const text = inp.value.trim(); if(!text){ inp.focus(); return; }
      const plan = U.plan.get(), days = freeDays(plan);
      if(!days.length){ out.textContent = "Diese Woche ist schon voll."; return; }
      const recent = new Set(); Object.keys(plan).forEach((k)=>{ if(k >= U.plan.key(new Date(Date.now() - 14 * DAY)) && k < todayKey) (plan[k] || []).forEach((e)=> e && recent.add(e.id)); });
      const avoidList = U.avoid ? U.avoid.get() : [];
      const avoided = (r)=> avoidList.length && U.avoid.hits([r.title, ...(r.ingredients || []).map((i)=> i && i.item || "")].join(" | "), avoidList).length;
      const pool = recipes.filter((r)=> r.category && !NOT_MAIN.test(r.category) && !avoided(r));
      go.disabled = true; out.textContent = "Der Koch plant …";
      try{
        const res = await fetch("/api/ai/week", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
          body: JSON.stringify({ text, days: days.map(({ d, k })=> ({ d: k, w: WD[d.getDay()] })), recent: [...recent], avoid: avoidList,
            recipes: pool.map((r)=> ({ id: r.id, t: r.title, c: r.category, z: r.time || "" })) }) });
        const d = await res.json().catch(()=> ({}));
        if(!res.ok) throw new Error(d.error || "Gerade keine Antwort");
        const entries = (d.plan || []).filter((e)=> byId.has(e.id) && days.some((x)=> x.k === e.day));
        if(!entries.length){ out.textContent = d.note || "Dazu fiel dem Koch nichts Passendes ein."; return; }
        const before = JSON.parse(JSON.stringify(U.plan.get())), next = JSON.parse(JSON.stringify(before));
        const servPref = Number(readLS("kochbuch.ui.weekServ", "2"));
        entries.forEach((e)=>{ const r = byId.get(e.id); next[e.day] = [{ id: e.id, servings: e.guests || (servPref > 0 ? servPref : (Number(r.servings) || 2)), ...(e.leftover ? { leftover: true } : {}) }]; });
        U.plan.set(next); lastFill = null; render();
        out.textContent = d.note || "";
        UI.toast?.(`${entries.length} ${entries.length === 1 ? "Tag" : "Tage"} geplant`, { label: "Rückgängig", run: ()=>{ U.plan.set(before); render(); out.textContent = ""; } });
      }catch(e){ out.textContent = e.message || "Gerade keine Antwort"; }
      finally{ go.disabled = false; }
    };
    go.addEventListener("click", run);
    inp.addEventListener("keydown", (e)=>{ if(e.key === "Enter"){ e.preventDefault(); run(); } });
  })();

  // Woche wechseln (Dez. 2026, Wunsch des Besitzers): Pfeile oder auf den Tagen nach links/rechts wischen. Die Liste folgt dem
  // Finger, die neue Woche gleitet von der anderen Seite herein. Nur transform/opacity; bei „Bewegung reduzieren“ sofort.
  const calmMotion = ()=> matchMedia("(prefers-reduced-motion: reduce)").matches;
  function goWeek(dir, fromX){
    weekStart = new Date(weekStart.getTime() + dir*7*DAY); render();
    const days = $("#weekDays"); if(calmMotion() || !days.animate) return;
    const w = days.offsetWidth || innerWidth, from = fromX != null ? fromX + dir*w : dir*w*.35;
    days.animate([{ transform: `translate3d(${from}px,0,0)`, opacity: fromX != null ? 1 : 0 }, { transform: "translate3d(0,0,0)", opacity: 1 }],
      { duration: 280, easing: "cubic-bezier(.23,1,.32,1)" });
  }
  $("#weekPrev").addEventListener("click", ()=> goWeek(-1));
  $("#weekNext").addEventListener("click", ()=> goWeek(1));
  (function(){
    const days = $("#weekDays"); let on = false, decided = false, sx = 0, sy = 0, t0 = 0, dx = 0;
    const reset = (anim)=>{ days.style.transition = anim ? "transform .3s cubic-bezier(.32,.72,0,1)" : ""; days.style.transform = "";
      if(anim) setTimeout(()=>{ days.style.transition = ""; }, 320); };
    days.addEventListener("touchstart", (e)=>{
      const p = e.touches[0];
      // Rand links gehört der Zurück-Geste der Homescreen-App, ein laufendes Ziehen eines Gerichts geht vor
      if(e.touches.length !== 1 || p.clientX < 24 || document.body.classList.contains("planDragging")){ on = false; return; }
      on = true; decided = false; sx = p.clientX; sy = p.clientY; t0 = performance.now(); dx = 0;
    }, { passive: true });
    days.addEventListener("touchmove", (e)=>{
      if(!on) return;
      if(document.body.classList.contains("planDragging")){ on = false; reset(false); return; }
      const p = e.touches[0]; dx = p.clientX - sx; const dy = Math.abs(p.clientY - sy);
      if(!decided){ if(Math.abs(dx) < 10 && dy < 10) return; decided = true; if(dy > Math.abs(dx) * .8){ on = false; return; } }
      e.preventDefault();
      if(!calmMotion()){ days.style.transition = "none"; days.style.transform = `translate3d(${dx * .9}px,0,0)`; }
    }, { passive: false });
    const done = ()=>{
      if(!on) return; on = false; if(!decided) return;
      const fast = Math.abs(dx) > 40 && Math.abs(dx) / Math.max(1, performance.now() - t0) > .4;
      if(Math.abs(dx) > innerWidth / 4 || fast){
        days.style.transition = ""; days.style.transform = "";
        goWeek(dx < 0 ? 1 : -1, dx * .9); try{ UI.haptic?.("light"); }catch{}
      }else reset(!calmMotion());
    };
    days.addEventListener("touchend", done);
    days.addEventListener("touchcancel", ()=>{ on = false; reset(!calmMotion()); });
  })();

  // Optionen für „Woche füllen“ im Blatt (Dez. 2026, Durchsicht: vorher standen vier Auswahlfelder vor dem Plan)
  const woOverlay = $("#weekOptsOverlay"), woSheet = $("#weekOptsSheet");
  const closeWeekOpts = ()=>{ woOverlay?.classList.remove("open"); woSheet?.classList.remove("open"); woSheet?.setAttribute("aria-hidden", "true"); document.body.classList.remove("noScroll"); };
  $("#weekOptsBtn")?.addEventListener("click", ()=>{ woOverlay.classList.add("open"); woSheet.classList.add("open"); woSheet.setAttribute("aria-hidden", "false"); document.body.classList.add("noScroll"); });
  woOverlay?.addEventListener("click", closeWeekOpts);
  $("#weekOptsClose")?.addEventListener("click", closeWeekOpts);
  $("#weekOptsDone")?.addEventListener("click", closeWeekOpts);

  // Einkaufen (Dez. 2026): erst wählen, für welche Tage – z. B. nur Mo–Mi, der Rest wird später gekauft
  const sdOverlay = $("#shopDaysOverlay"), sdSheet = $("#shopDaysSheet"), sdList = $("#shopDaysList"), sdGo = $("#shopDaysGo");
  let sdPick = new Set();
  function shopDays(){
    const plan = U.plan.get();
    return weekDates().map((d)=>{ const k = U.plan.key(d); return { k, d, items: k < todayKey ? [] : (plan[k] || []).filter((e)=> byId.has(e.id) && !e.leftover) }; }).filter((x)=> x.items.length);
  }
  function renderShopDays(){
    const days = shopDays(), n = days.filter((x)=> sdPick.has(x.k)).reduce((a, x)=> a + x.items.length, 0);
    sdList.innerHTML = days.map(({ k, d, items })=>{
      const on = sdPick.has(k), label = `${k === todayKey ? "Heute" : WD[d.getDay()]}, ${d.getDate()}. ${MON[d.getMonth()]}`;
      return `<button type="button" class="sheetRow shopDayRow pressable" data-day="${k}" role="checkbox" aria-checked="${on}"><span class="shopDayCheck" aria-hidden="true">${on ? '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' : ""}</span><span class="shopDayText"><span class="shopDayName">${esc(label)}</span><span class="shopDayMeals">${esc(items.map((e)=> byId.get(e.id).title).join(", "))}</span></span></button>`;
    }).join("");
    sdGo.textContent = n ? `${n} ${n === 1 ? "Gericht" : "Gerichte"} auf die Liste` : "Keine Tage gewählt";
    sdGo.disabled = !n;
  }
  function closeShopDays(){ sdOverlay.classList.remove("open"); sdSheet.classList.remove("open"); sdSheet.setAttribute("aria-hidden", "true"); document.body.classList.remove("noScroll"); }
  $("#weekToShopping").addEventListener("click", ()=>{
    const days = shopDays();
    if(!days.length) return;
    sdPick = new Set(days.map((x)=> x.k));
    renderShopDays();
    sdOverlay.classList.add("open"); sdSheet.classList.add("open"); sdSheet.setAttribute("aria-hidden", "false"); document.body.classList.add("noScroll");
  });
  sdList?.addEventListener("click", (e)=>{ const b = e.target.closest("[data-day]"); if(!b) return; const k = b.dataset.day; sdPick.has(k) ? sdPick.delete(k) : sdPick.add(k); renderShopDays(); try{ UI.haptic?.("light"); }catch{} });
  sdOverlay?.addEventListener("click", closeShopDays);
  $("#shopDaysClose")?.addEventListener("click", closeShopDays);
  sdGo?.addEventListener("click", ()=>{
    let n = 0;
    shopDays().filter((x)=> sdPick.has(x.k)).forEach(({ items })=> items.forEach((e)=>{ const r = byId.get(e.id); U.mergeIntoShopping(scaled(r, servingsOf(e, r), e), r.title); n++; }));
    closeShopDays();
    if(n){ UI.toast?.(`Zutaten für ${n} Gericht${n>1?"e":""} auf der Einkaufsliste`); try{ UI.haptic?.("success"); }catch{} }
  });

  // ---------- Woche als Bild teilen (Dez. 2026): Story-Format 1080 × 1920, je Tag Foto + Gericht, Farben aus dem aktiven Look ----------
  async function paintWeek(){
    const W = 1080, H = 1920, PAD = 72, HEAD = 330, FOOT = 130;
    const css = (n, d)=> (getComputedStyle(document.documentElement).getPropertyValue(n) || "").trim() || d;
    const loadImg = (src)=> new Promise((ok)=>{ if(!src) return ok(null); const i = new Image(); i.onload = ()=> ok(i); i.onerror = ()=> ok(null); i.src = src; });
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const x = c.getContext("2d");
    const bg = css("--bg", "#F3F4F2"), field = css("--field", "#1D4A33"), text = css("--text", "#1A1C1A"), sub = css("--sub2", "#5C625E"), leaf = css("--leaf", "#1D4A33");
    try{ await document.fonts?.load?.("700 80px Fraunces"); }catch{}
    const serif = document.fonts?.check?.("700 80px Fraunces") ? "Fraunces, Georgia, serif" : "Georgia, serif";
    const sans = "-apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif";
    const lum = (col)=>{ x.fillStyle = "#000"; x.fillStyle = col; const v = x.fillStyle, m = v.match(/^#(..)(..)(..)/), r = v.match(/\d+(\.\d+)?/g) || [];
      const [R, G, B] = m ? [1, 2, 3].map((i)=> parseInt(m[i], 16)) : r.slice(0, 3).map(Number); return (0.2126 * R + 0.7152 * G + 0.0722 * B) / 255; };
    const light = lum(field) > 0.6, headBg = light ? text : field, headFg = light ? bg : "#fff";
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    x.fillStyle = headBg; x.fillRect(0, 0, W, HEAD);
    const dates = weekDates(), d0 = dates[0], d6 = dates[6];
    x.fillStyle = headFg; x.textBaseline = "alphabetic";
    x.font = `600 38px ${sans}`; x.globalAlpha = .75; x.fillText("Unsere Woche", PAD, 130); x.globalAlpha = 1;
    x.font = `700 86px ${serif}`; x.fillText(`${d0.getDate()}.${d0.getMonth() !== d6.getMonth() ? " " + MON[d0.getMonth()] : ""} – ${d6.getDate()}. ${MON[d6.getMonth()]}`, PAD, 240);
    const plan = U.plan.get(), rowH = (H - HEAD - FOOT - 40) / 7, IMG = Math.min(rowH - 28, 190);
    for(let i = 0; i < 7; i++){
      const d = dates[i], k = U.plan.key(d), es = (plan[k] || []).filter((e)=> byId.has(e.id)), top = HEAD + 20 + i * rowH;
      const r = es[0] && byId.get(es[0].id);
      const img = r && r.image ? await loadImg(r.image) : null;
      const ix = PAD, iy = top + (rowH - IMG) / 2;
      x.save(); x.beginPath(); x.roundRect ? x.roundRect(ix, iy, IMG, IMG, 28) : x.rect(ix, iy, IMG, IMG); x.clip();
      if(img){ const s2 = Math.max(IMG / img.naturalWidth, IMG / img.naturalHeight), w = img.naturalWidth * s2, h = img.naturalHeight * s2; x.drawImage(img, ix + (IMG - w) / 2, iy + (IMG - h) / 2, w, h); }
      else{ x.fillStyle = r ? field : css("--fill", "rgba(0,0,0,.06)"); x.fillRect(ix, iy, IMG, IMG); }
      x.restore();
      const tx = ix + IMG + 40, tw = W - tx - PAD;
      x.fillStyle = leaf; x.font = `600 34px ${sans}`; x.fillText(WD[d.getDay()], tx, iy + 52);
      x.fillStyle = r ? text : sub; x.font = r ? `700 52px ${serif}` : `500 44px ${sans}`;
      let t = r ? r.title : "–";
      while(x.measureText(t).width > tw && t.length > 4) t = t.slice(0, -2).trimEnd() + "…";
      x.fillText(t, tx, iy + 120);
      const more = [es[0] && es[0].leftover ? "Reste" : "", es[0] && es[0].freezer ? "aus der Kühltruhe" : "", es.length > 1 ? `+ ${es.slice(1).map((e)=> byId.get(e.id).title).join(", ")}` : ""].filter(Boolean).join(" · ");
      if(more){ x.fillStyle = sub; x.font = `500 32px ${sans}`; let m = more; while(x.measureText(m).width > tw && m.length > 4) m = m.slice(0, -2).trimEnd() + "…"; x.fillText(m, tx, iy + 170); }
    }
    x.fillStyle = headBg; x.fillRect(0, H - FOOT, W, FOOT);
    x.fillStyle = headFg; x.font = `700 40px ${serif}`; x.fillText("Tobis Kochbuch", PAD, H - FOOT / 2 + 14);
    // (Dez. 2026, Wunsch des Besitzers: keine Adresse unten rechts im Bild)
    return new Promise((ok)=> c.toBlob(ok, "image/png"));
  }
  // Woche in den Kalender (Dez. 2026, D45): je geplantem Gericht ab heute ein Termin „Kochen: …“ von „anfangen“ (Essenszeit minus aktive
  // Zeit; Vorlauf wie Marinieren als eigener Termin) bis zur Essenszeit (`kochbuch.ui.eatTime`), mit Erinnerung. Reste: kurzer Termin
  // zur Essenszeit. Teilen-Menü (iPhone: „Zum Kalender hinzufügen“), sonst Download. Das Abo unter Konto bleibt der Weg für laufende Änderungen.
  $("#weekIcs")?.addEventListener("click", ()=>{
    const plan = U.plan.get(), z = (d)=> d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const esc = (t)=> String(t).replace(/[\\;,]/g, (c)=> "\\" + c).replace(/\n/g, "\\n");
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Tobis Kochbuch//DE", "CALSCALE:GREGORIAN"];
    let n = 0;
    weekDates().forEach((d)=>{
      const k = U.plan.key(d); if(k < todayKey) return;
      (plan[k] || []).forEach((e, i)=>{
        const r = byId.get(e.id); if(!r) return;
        const [eh, em] = U.eatTime(d).split(":").map(Number); const end = new Date(d); end.setHours(eh || 19, em || 0, 0, 0);
        const tp = U.timeParts(r.time || ""), act = e.leftover ? 15 : Math.max(15, tp.active || 30);
        const start = new Date(end.getTime() - act * 60000);
        const ev = (s, t, title, alarm)=>{ n++; lines.push("BEGIN:VEVENT", `UID:${k}-${i}-${n}-${r.id.replace(/\W+/g, "")}@kochbuch`, `DTSTAMP:${z(new Date())}`, `DTSTART:${z(s)}`, `DTEND:${z(t)}`,
          `SUMMARY:${esc(title)}`, `URL:${location.origin}${r.id}`, ...(alarm ? ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(title)}`, "TRIGGER:PT0M", "END:VALARM"] : []), "END:VEVENT"); };
        if(!e.leftover && tp.wait){ const w = new Date(start.getTime() - tp.wait * 60000); ev(w, new Date(w.getTime() + 15 * 60000), `Vorbereiten: ${r.title} (${tp.waitLabel || "Vorlauf"})`, true); }
        ev(start, end, e.leftover ? `Reste: ${r.title}${e.freezer ? " (vorher auftauen)" : ""}` : `Kochen: ${r.title}`, true);
      });
    });
    if(!n){ UI.toast?.("Ab heute ist in dieser Woche nichts geplant"); return; }
    lines.push("END:VCALENDAR");
    const file = new File([lines.join("\r\n")], `wochenplan-${U.plan.key(weekStart)}.ics`, { type: "text/calendar" });
    if(navigator.canShare && navigator.canShare({ files: [file] })){ navigator.share({ files: [file], title: "Wochenplan" }).catch(()=>{}); return; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name;
    document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    UI.toast?.(`${n} ${n === 1 ? "Termin" : "Termine"} gespeichert`);
  });
  // 50er-Liste 3 Nr. 28: Woche als Text (Teilen-Menü, sonst Zwischenablage) – z. B. für den Familien-Chat
  $("#weekShareText")?.addEventListener("click", async ()=>{
    const plan = U.plan.get(), a = weekDates()[0], b = weekDates()[6];
    const lines = [`Wochenplan ${a.getDate()}. – ${b.getDate()}. ${MON[b.getMonth()]}`];
    weekDates().forEach((d)=>{
      const es = plan[U.plan.key(d)] || [];
      const t = es.map((e)=> e.id === "note" ? e.note : byId.has(e.id) ? `${byId.get(e.id).title}${e.freezer ? " (Kühltruhe)" : e.leftover ? " (Reste)" : ""}` : "").filter(Boolean);
      lines.push(`${WD[d.getDay()].slice(0, 2)}: ${t.length ? t.join(", ") : "–"}`);
    });
    const text = lines.join("\n");
    try{ if(navigator.share){ await navigator.share({ text }); return; } }catch(err){ if(err && err.name === "AbortError") return; }
    try{ await navigator.clipboard.writeText(text); UI.toast?.("Wochenplan kopiert"); }catch{ UI.toast?.("Teilen ging nicht"); }
  });
  $("#weekShare")?.addEventListener("click", async ()=>{
    const btn = $("#weekShare"); btn.disabled = true;
    try{
      const blob = await paintWeek(), file = new File([blob], `woche-${U.plan.key(weekStart)}.png`, { type: "image/png" });
      if(navigator.canShare && navigator.canShare({ files: [file] })){
        try{ await navigator.share({ files: [file], title: "Unsere Woche" }); }catch(e){ if(e && e.name !== "AbortError") throw e; }
      }else{
        const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name;
        document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 1000);
        UI.toast?.("Bild gespeichert");
      }
    }catch(e){ console.error(e); UI.toast?.("Das Bild ließ sich gerade nicht malen."); }
    finally{ btn.disabled = false; }
  });
  window.KOCHBUCH_WEEK_IMAGE = paintWeek;   // für Tests

  // ---------- Rezept auswählen ----------
  const overlay = $("#pickSheetOverlay"), sheet = $("#pickSheet"), search = $("#pickSearch"), list = $("#pickList");
  let pickDay = null;
  const norm = (s)=>String(s||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"");
  // Eintragen als (Dez. 2026, Wunsch des Besitzers): Kochen · Reste (`leftover`) · Kühltruhe (`leftover` + `freezer`).
  // Ohne Suche stehen oben, was gerade in der Kühltruhe bzw. im Kühlschrank liegt (antippen trägt es passend ein).
  let pickMode = "cook";
  const pickRow = (r, kind, meta)=> `<button type="button" class="sheetRow pickRow" data-pick="${esc(r.id)}"${kind ? ` data-kind="${kind}"` : ""}>
      ${r.image ? `<img decoding="async" class="planThumb" src="${esc(r.image)}" srcset="${esc(r.srcset||"")}" sizes="56px" alt="" loading="lazy">` : `<span class="planThumb"></span>`}
      <span class="pickInfo"><span class="pickTitle">${esc(r.title)}</span>${meta ? `<span class="pickMeta">${esc(meta)}</span>` : ""}</span>
    </button>`;
  const portions = (n)=> `${n} ${n === 1 ? "Portion" : "Portionen"}`;
  function stock(){
    let fz = {}; try{ fz = JSON.parse(localStorage.getItem("kochbuch.freezer") || "{}") || {}; }catch{}
    const fr = U.fridge ? U.fridge.get() : {};
    const freezer = Object.entries(fz).map(([id, e])=> ({ r: byId.get(trimId(id)), n: Number(e?.portions) || 0 })).filter((x)=> x.r && x.n > 0);
    const fridge = Object.entries(fr).map(([id, e])=> ({ r: byId.get(trimId(id)), n: Number(e?.portions) || 0, e })).filter((x)=> x.r && x.n > 0 && U.fridge.left(x.e) >= 0);
    return { freezer, fridge };
  }
  // Reste/Kühltruhe (Dez. 2026, Besitzer: „mach alles“): ohne Suche zuerst, was da ist, dann „Zuletzt gekocht“ (14 Tage, „vor n Tagen“),
  // alle Rezepte nur auf Wunsch (`pickAll`) – Reste kocht man nicht neu, die Kochzeit steht dort darum nicht dabei
  let pickAll = false;
  const agoText = (iso)=>{ const d = Math.floor((Date.now() - Date.parse(iso || "")) / DAY); return !isFinite(d) ? "" : d <= 0 ? "heute gekocht" : d === 1 ? "gestern gekocht" : `vor ${d} Tagen gekocht`; };
  function recentCooked(){
    let st = {}; try{ st = JSON.parse(localStorage.getItem("kochbuch.stats") || "{}") || {}; }catch{}
    return Object.entries(st).map(([id, e])=> ({ r: byId.get(trimId(id)), at: e && e.lastCooked }))
      .filter((x)=> x.r && x.at && Date.now() - Date.parse(x.at) < 14 * DAY).sort((a, b)=> Date.parse(b.at) - Date.parse(a.at)).slice(0, 8);
  }
  function renderPick(){
    const q = norm(search.value).trim();
    const hits = recipes.filter(r=> !q || q.split(/\s+/).every(w=> norm(`${r.title} ${r.category}`).includes(w)));
    const { freezer, fridge } = stock();
    if(q || pickMode === "cook"){
      const kindNow = pickMode === "cook" ? "" : pickMode;
      // 50er-Liste 3 Nr. 23: Tag ohne Rezept – feste Vorschläge, oder der gesuchte Text als Notiz
      const raw = search.value.trim().slice(0, 40);
      const notes = pickMode !== "cook" ? "" : q
        ? `<button type="button" class="pickNoteRow pressable" data-note="${esc(raw)}">„${esc(raw)}“ als Notiz eintragen</button>`
        : `<div class="pickNotes" role="group" aria-label="Ohne Rezept">${["Auswärts essen", "Bestellen", "Gäste kommen", "Bei Freunden"].map((t)=> `<button type="button" class="pickNote pressable" data-note="${t}">${t}</button>`).join("")}</div>`;
      list.innerHTML = (q ? "" : notes) + (hits.map((r)=> pickRow(r, kindNow, pickMode === "cook" ? r.time : "")).join("") || `<div class="sub" style="padding:12px">Kein Rezept gefunden.</div>`) + (q ? notes : "");
      return;
    }
    const kind = pickMode, have = kind === "freezer" ? freezer : fridge, seen = new Set(have.map((x)=> x.r.id));
    let html = "";
    if(have.length) html += `<h3 class="pickGroup">${kind === "freezer" ? "In der Kühltruhe" : "Im Kühlschrank"}</h3>` + have.map((x)=> pickRow(x.r, kind, kind === "freezer" ? portions(x.n) : `${portions(x.n)} · ${U.fridge.label(x.e)}`)).join("");
    const rec = recentCooked().filter((x)=> !seen.has(x.r.id));
    if(rec.length) html += `<h3 class="pickGroup">Zuletzt gekocht</h3>` + rec.map((x)=> pickRow(x.r, kind, agoText(x.at))).join("");
    if(!html) html = `<p class="pickEmpty">${kind === "freezer" ? "In der Kühltruhe liegt gerade nichts." : "Im Kühlschrank liegt gerade nichts."} Oben suchen oder aus allen Rezepten wählen.</p>`;
    if(pickAll) html += `<h3 class="pickGroup">Alle Rezepte</h3>` + recipes.map((r)=> pickRow(r, kind, "")).join("");
    else html += `<button type="button" class="pickAllBtn pressable" data-all>Alle Rezepte zeigen <span class="pickAllN">${recipes.length}</span></button>`;
    list.innerHTML = html;
  }
  $("#pickMode")?.addEventListener("click", (e)=>{
    const b = e.target.closest("[data-mode]"); if(!b) return;
    pickMode = b.dataset.mode; pickAll = false;
    $("#pickMode").querySelectorAll("[data-mode]").forEach((x)=>{ const on = x === b; x.classList.toggle("active", on); x.setAttribute("aria-checked", String(on)); });
    renderPick();
  });
  function openPicker(k){
    pickDay = k;
    // liegt etwas in der Kühltruhe oder im Kühlschrank, beginnt der Umschalter trotzdem bei „Kochen“
    $("#pickMode")?.querySelector('[data-mode="cook"]')?.click();
    const d = new Date(k + "T12:00:00");
    $("#pickTitle").textContent = `${k === todayKey ? "Heute" : WD[d.getDay()]}, ${d.getDate()}. ${MON[d.getMonth()]}`;
    search.value = "";
    renderPick();
    overlay.classList.add("open"); sheet.classList.add("open","full"); sheet.setAttribute("aria-hidden","false");
    document.body.classList.add("noScroll");
  }
  function closePicker(){
    overlay.classList.remove("open"); sheet.classList.remove("open"); sheet.setAttribute("aria-hidden","true");
    document.body.classList.remove("noScroll");
  }
  $("#pickClose").addEventListener("click", closePicker);
  overlay.addEventListener("click", closePicker);
  search.addEventListener("input", renderPick);
  list.addEventListener("click", (e)=>{
    if(e.target.closest("[data-all]")){ pickAll = true; renderPick(); list.querySelector(".pickGroup:last-of-type")?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); return; }
    const nb = e.target.closest("[data-note]");
    if(nb && pickDay){ const plan = U.plan.get(); plan[pickDay] = [...(plan[pickDay] || []).filter((x)=> x.id !== "note"), { id: "note", note: nb.dataset.note }]; U.plan.set(plan); closePicker(); render(); try{ UI.haptic?.("success"); }catch{} return; }
    const b = e.target.closest("[data-pick]"); if(!b || !pickDay) return;
    const r = byId.get(b.dataset.pick); if(!r) return;
    const kind = b.dataset.kind || pickMode;
    if(kind === "cook") U.plan.add(pickDay, r.id, r.servings);
    else{
      const plan = U.plan.get(), { freezer, fridge } = stock();
      const have = (kind === "freezer" ? freezer : fridge).find((x)=> x.r.id === r.id);
      plan[pickDay] = Array.isArray(plan[pickDay]) ? plan[pickDay] : [];
      const serv = have ? Math.min(have.n, Number(r.servings) || 2) : (Number(readLS("kochbuch.ui.weekServ", "2")) || Number(r.servings) || 2);
      if(!plan[pickDay].some((x)=> x.id === r.id)) plan[pickDay].push(kind === "freezer" ? { id: r.id, servings: serv, leftover: true, freezer: true } : { id: r.id, servings: serv, leftover: true });
      U.plan.set(plan);
    }
    closePicker(); render();
    try{ UI.haptic?.("success"); }catch{}
  });

  $("#nextWeekGo")?.addEventListener("click", ()=> goWeek(1));
  // 50er-Liste 4 Nr. 24: angezeigte Woche ab heute leeren (mit Rückgängig)
  $("#weekClear")?.addEventListener("click", ()=>{
    const plan = U.plan.get(), before = JSON.parse(JSON.stringify(plan)); let n = 0;
    weekDates().forEach((d)=>{ const k = U.plan.key(d); if(k >= todayKey && (plan[k] || []).length){ n += plan[k].length; delete plan[k]; } });
    if(!n){ UI.toast?.("Ab heute ist diese Woche schon leer"); return; }
    U.plan.set(plan); lastFill = null; render(); document.getElementById("weekOptsDone")?.click();
    UI.toast?.(`${n} ${n === 1 ? "Eintrag" : "Einträge"} entfernt`, { label: "Rückgängig", run: ()=>{ U.plan.set(before); render(); } });
  });
  // Nr. 23: /wochenplan/?tag=JJJJ-MM-TT (Wochenleiste der Startseite) → diese Woche, zum Tag scrollen, kurz hervorheben
  { const tg = new URLSearchParams(location.search).get("tag");
    if(tg && /^\d{4}-\d{2}-\d{2}$/.test(tg)){
      history.replaceState(null, "", location.pathname);
      weekStart = monday(new Date(tg + "T12:00:00")); if(tg < todayKey) showPast = true; render();
      requestAnimationFrame(()=>{ const c = document.querySelector(`#weekDays [data-drop="${tg}"]`); if(!c) return; c.scrollIntoView({ block: "center" }); c.classList.add("planHere"); setTimeout(()=> c.classList.remove("planHere"), 2000); });
    } }
  window.addEventListener("storage", (e)=>{ if(e.key === "kochbuch.plan") render(); });
  render(); renderFreezer(); renderWishes();
  // Ziehen zum Aktualisieren (Homescreen-App, Dez. 2026): gemeinsamen Wochenplan abgleichen
  UI.pullRefresh?.(()=>{ const A = window.KOCHBUCH_ACCOUNT; return (A && A.profile && A.profile() ? A.syncNow().catch(()=>{}) : Promise.resolve()).then(()=>{ render(); renderFreezer(); renderWishes(); }); });
  // Langer Druck auf den Tab „Plan“ (H79): gleich ein Gericht für heute wählen
  window.addEventListener("kochbuch:planToday", ()=> openPicker(todayKey));
  if(new URLSearchParams(location.search).get("heute")){ history.replaceState(null, "", location.pathname); setTimeout(()=> openPicker(todayKey), 80); }
  // Heute in den Blick (Dez. 2026, 50er-Liste Nr. 5): steht der heutige Tag beim Öffnen unterhalb der Bildmitte, sanft dorthin scrollen
  requestAnimationFrame(()=>{
    const t = document.querySelector("#weekDays .planDayCard.isToday"); if(!t) return;
    const r = t.getBoundingClientRect(); if(r.top < innerHeight * .55) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    scrollTo({ top: scrollY + r.top - innerHeight * .3, behavior: reduce ? "auto" : "smooth" });
  });
})();
