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

  function scaled(r, servings){
    const factor = servings / (Number(r.servings) || 1);
    return (r.ingredients || []).filter(i=> !U.sectionOf(i)).map(i=>{
      const q = U.tryNum(i.qty);
      return { ...i, qty: q === null ? i.qty : q * factor };
    });
  }

  // Hauptzutat als Art (für Skins: Bauhaus-Farbcode im Plan), gleiche Regel wie _includes/recipe-card.html
  function kindOf(r){
    const cats = [r.category, ...(r.categories || [])];
    const tags = (r.tags || []).join(" ").toLowerCase();
    if (cats.includes("Fisch")) return "fisch";
    if (["Hähnchen","Rind","Hackfleisch","Schwein","Ente"].some(c => cats.includes(c))) return "fleisch";
    if (cats.includes("Vegetarisch") || /vegetarisch|vegan/.test(tags)) return "veg";
    return "";
  }

  function render(){
    renderFill();
    const plan = U.plan.get();
    const dates = weekDates();
    const thisWeek = monday(new Date()).getTime() === weekStart.getTime();
    const diff = Math.round((weekStart - monday(new Date())) / (7*DAY));
    $("#weekTitle").textContent = thisWeek ? "Diese Woche" : diff === 1 ? "Nächste Woche" : diff === -1 ? "Letzte Woche" : `KW ${kw(weekStart)}`;
    const a = dates[0], b = dates[6];
    $("#weekRange").textContent = `${a.getDate()}. ${a.getMonth() === b.getMonth() ? "" : MON[a.getMonth()] + " "}– ${b.getDate()}. ${MON[b.getMonth()]}`;

    $("#weekDays").innerHTML = dates.map(d=>{
      const k = U.plan.key(d);
      const entries = (plan[k] || []).filter(e=>byId.has(e.id));
      const past = k < todayKey;
      const rows = entries.map(e=>{
        const r = byId.get(e.id);
        const s = servingsOf(e, r);
        return `<div class="planEntry" data-day="${k}" data-id="${esc(e.id)}" data-kind="${kindOf(r)}" data-serv="${s}" data-base="${Number(r.servings) || 1}"${e.leftover ? ' data-leftover' : ''}>
          <a class="planEntryLink" href="${esc(r.id)}" draggable="false">
            ${r.image ? `<img class="planThumb" src="${esc(r.image)}" srcset="${esc(r.srcset||"")}" sizes="56px" alt="" loading="lazy" draggable="false">` : `<span class="planThumb"></span>`}
            <span class="planEntryTitle">${esc(r.title)}</span>
          </a>
          ${e.leftover ? `<span class="planLeftoverTag" title="${e.freezer ? "Aus der Kühltruhe – nur auftauen" : "Wird an einem früheren Tag gekocht"}">${e.freezer ? "Kühltruhe" : "Reste"}</span>` : `<div class="planServ" aria-label="Portionen">
            <button type="button" class="planServBtn" data-act="minus" aria-label="Weniger Portionen"><svg class="ico icoPM" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
            <span class="planServVal">${s}</span>
            <button type="button" class="planServBtn" data-act="plus" aria-label="Mehr Portionen"><svg class="ico icoPM" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
          </div>`}
          <button type="button" class="planRemove" data-act="remove" aria-label="${esc(r.title)} entfernen"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
        </div>`;
      }).join("");
      return `<section class="card planDayCard${k === todayKey ? " isToday" : ""}${past ? " isPast" : ""}" data-drop="${k}">
        <div class="planDayHead">
          <div><span class="planDayWd">${k === todayKey ? "Heute" : WD[d.getDay()]}</span> <span class="planDayNum">${d.getDate()}. ${MON[d.getMonth()]}</span></div>
          <button type="button" class="planAdd pressable" data-add="${k}" aria-label="Gericht für ${WD[d.getDay()]} hinzufügen"><svg class="ico icoPM" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>Gericht</button>
        </div>
        ${rows}
        ${!past && entries.filter((e)=> !e.leftover).length >= 2 ? `<a class="planTogether" href="/zusammen-kochen/?r=${encodeURIComponent(entries.filter((e)=> !e.leftover).map((e)=> e.id).join(","))}">Zusammen kochen<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></a>` : ""}
      </section>`;
    }).join("");

    const upcoming = dates.filter(d=>U.plan.key(d) >= todayKey)
      .flatMap(d=>(plan[U.plan.key(d)] || []).filter(e=>byId.has(e.id) && !e.leftover));   // Reste-Tage nicht einkaufen
    const btn = $("#weekToShopping");
    btn.disabled = !upcoming.length;
    btn.hidden = !upcoming.length;   // ohne geplante Gerichte kein halb durchsichtiger Knopf
    btn.textContent = upcoming.length
      ? `Zutaten für ${upcoming.length} Gericht${upcoming.length>1?"e":""} auf die Liste`
      : "Zutaten auf die Einkaufsliste";
    $("#weekHint").textContent = upcoming.length
      ? "Gleiche Zutaten werden zusammengezählt. Vergangene Tage zählen nicht mit."
      : "Plane Gerichte über „Gericht“ bei einem Tag oder auf einer Rezeptseite über das Kalender-Symbol unter dem Foto.";
  }

  function kw(d){
    const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const day = x.getUTCDay() || 7;
    x.setUTCDate(x.getUTCDate() + 4 - day);
    const y0 = new Date(Date.UTC(x.getUTCFullYear(), 0, 1));
    return Math.ceil(((x - y0) / DAY + 1) / 7);
  }

  $("#weekDays").addEventListener("click", (e)=>{
    const add = e.target.closest("[data-add]");
    if(add){ openPicker(add.dataset.add); return; }
    const btn = e.target.closest("[data-act]"); if(!btn) return;
    const row = btn.closest(".planEntry");
    const k = row.dataset.day, id = row.dataset.id;
    const plan = U.plan.get();
    const list = plan[k] || [];
    const entry = list.find(x=>x.id === id); if(!entry) return;
    if(btn.dataset.act === "remove"){ plan[k] = list.filter(x=>x !== entry); }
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
      if(!commit || !to || to === from) return;
      const plan = U.plan.get(), src = plan[from] || [], e = src.find((x)=> x.id === id); if(!e) return;
      plan[from] = src.filter((x)=> x !== e);
      plan[to] = Array.isArray(plan[to]) ? plan[to] : [];
      if(!plan[to].some((x)=> x.id === id)) plan[to].push(e);
      U.plan.set(plan); render();
      try{ UI.haptic?.("success"); }catch{}
      const d = new Date(to + "T12:00:00");
      UI.toast?.(`Verschoben auf ${to === todayKey ? "heute" : WD[d.getDay()]}`);
    }
    wrap.addEventListener("pointerdown", (e)=>{
      const row = e.target.closest(".planEntry"); if(!row || e.target.closest("button") || e.button > 0) return;
      sx = e.clientX; sy = e.clientY;
      hold = setTimeout(()=>{ hold = null; begin(row, sx, sy); }, 350);
    });
    window.addEventListener("pointermove", (e)=>{
      if(hold && Math.hypot(e.clientX - sx, e.clientY - sy) > 8){ clearTimeout(hold); hold = null; }
      if(drag){ e.preventDefault(); move(e.clientX, e.clientY); }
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
    box.hidden = !items.length; if(!items.length){ list.innerHTML = ""; return; }
    let free = null;
    for(let i = 0; i < 14 && !free; i++){ const d = new Date(Date.now() + i * DAY); if(!(plan[U.plan.key(d)] || []).length) free = d; }
    free = free || new Date(Date.now() + DAY);
    const fk = U.plan.key(free), label = fk === todayKey ? "Heute" : fk === U.plan.key(new Date(Date.now() + DAY)) ? "Morgen" : ["So","Mo","Di","Mi","Do","Fr","Sa"][free.getDay()];
    const since = (iso)=>{ const d = Math.floor((Date.now() - Date.parse(iso || "")) / DAY); return !isFinite(d) ? "" : d <= 0 ? "seit heute" : d < 14 ? `seit ${d} Tag${d === 1 ? "" : "en"}` : d < 60 ? `seit ${Math.round(d / 7)} Wochen` : `seit ${Math.round(d / 30)} Monaten`; };
    list.innerHTML = items.map(({ r, e })=> `<div class="fsRow">
      ${r.image ? `<img class="planThumb" src="${esc(r.image)}" srcset="${esc(r.srcset || "")}" sizes="56px" alt="" loading="lazy">` : `<span class="planThumb"></span>`}
      <span class="fsInfo"><span class="fsTitle">${esc(r.title)}</span><span class="fsMeta">${Number(e.portions)} ${Number(e.portions) === 1 ? "Portion" : "Portionen"}${e.added ? ` · ${since(e.added)}` : ""}${U.freezer.days(e.added) >= 90 ? " · bald essen" : ""}</span></span>
      <button type="button" class="fsPlan pressable" data-fs="${esc(r.id)}" data-day="${fk}" data-portions="${Number(e.portions)}">${label === "Heute" || label === "Morgen" ? label : "Für " + label}</button>
    </div>`).join("");
  }
  $("#fsList")?.addEventListener("click", (e)=>{
    const b = e.target.closest("[data-fs]"); if(!b) return;
    const plan = U.plan.get(), k = b.dataset.day, r = byId.get(b.dataset.fs); if(!r) return;
    plan[k] = Array.isArray(plan[k]) ? plan[k] : [];
    if(!plan[k].some((x)=> x.id === r.id)) plan[k].push({ id: r.id, servings: Math.min(Number(b.dataset.portions) || 1, Number(r.servings) || 2), leftover: true, freezer: true });
    U.plan.set(plan); render();
    const d = new Date(k + "T12:00:00");
    UI.toast?.(`${r.title} für ${k === todayKey ? "heute" : WD[d.getDay()]} eingeplant – denk ans Auftauen`);
    try{ UI.haptic?.("success"); }catch{}
  });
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
    return weekDates().map((d)=> ({ d, k: U.plan.key(d) })).filter(({ k })=> k >= todayKey && !(plan[k] || []).length);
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
    const pool = recipes.filter((r)=> r.category && !NOT_MAIN.test(r.category) && !recent.has(r.id) && !avoided(r));
    const score = (r)=>{
      const rating = Number(notes[r.id]?.rating) || 3;
      const last = Date.parse(stats[r.id]?.lastCooked || "") || 0;
      const since = last ? Math.min(120, (Date.now() - last) / DAY) : 60;   // nie gekocht zählt wie zwei Monate
      const season = U.seasonOf && U.seasonOf((r.ingredients || []).map((i)=> i && i.item || "").join(" | ")).length ? 12 : 0;   // Saison bevorzugen
      return rating * 10 + since / 6 + season + Math.random() * 12;
    };
    const filled = [];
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
    const rest = days.filter(({ k })=> !filled.includes(k));
    rest.forEach(({ d, k }, i)=>{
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
      let cand = pool.filter((r)=> fits(r, true));
      if(!cand.length) cand = pool.filter((r)=> fits(r, false));
      if(!cand.length) cand = pool.filter((r)=> !used.has(r.id));
      if(!cand.length) return;
      const r = cand.map((r)=> [r, score(r)]).sort((a, b)=> b[1] - a[1])[0][0];
      plan[k] = [{ id: r.id, servings: Number(r.servings) || 2 }];
      used.add(r.id); catCount[r.category] = (catCount[r.category] || 0) + 1; filled.push(k);
      if(isVeg(r)) hasVeg = true;
    });
    filling = true; U.plan.set(plan); filling = false;
    lastFill = { before, week: weekStart.getTime() }; render();
    try{ UI.haptic?.("success"); }catch{}
    UI.toast?.(`${filled.length} ${filled.length === 1 ? "Tag" : "Tage"} geplant – nochmal tippen mischt neu`, { label: "Rückgängig", run: ()=>{ U.plan.set(before); lastFill = null; render(); } });
  }
  $("#weekFill")?.addEventListener("click", fillWeek);
  function renderFill(){
    const row = $("#weekFillRow"); if(!row) return;
    const n = freeDays(U.plan.get()).length;
    row.hidden = !n && !(lastFill && lastFill.week === weekStart.getTime());
    const again = !!(lastFill && lastFill.week === weekStart.getTime());
    const lbl = $("#weekFill span"); if(lbl) lbl.textContent = again ? "Neu mischen" : "Woche füllen";
    const h = $("#weekFillHint"); if(h) h.textContent = again ? "" : n ? `${n} ${n === 1 ? "Tag" : "Tage"} frei` : "";
  }
  window.addEventListener("kochbuch:plan", ()=>{ if(!filling) lastFill = null; renderFill(); });

  $("#weekPrev").addEventListener("click", ()=>{ weekStart = new Date(weekStart.getTime() - 7*DAY); render(); });
  $("#weekNext").addEventListener("click", ()=>{ weekStart = new Date(weekStart.getTime() + 7*DAY); render(); });

  $("#weekToShopping").addEventListener("click", ()=>{
    const plan = U.plan.get();
    let n = 0;
    weekDates().forEach(d=>{
      const k = U.plan.key(d);
      if(k < todayKey) return;
      (plan[k] || []).forEach(e=>{
        const r = byId.get(e.id); if(!r || e.leftover) return;
        U.mergeIntoShopping(scaled(r, servingsOf(e, r)), r.title);
        n++;
      });
    });
    if(n){ UI.toast?.(`Zutaten für ${n} Gericht${n>1?"e":""} auf der Einkaufsliste`); try{ UI.haptic?.("success"); }catch{} }
  });

  // ---------- Rezept auswählen ----------
  const overlay = $("#pickSheetOverlay"), sheet = $("#pickSheet"), search = $("#pickSearch"), list = $("#pickList");
  let pickDay = null;
  const norm = (s)=>String(s||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"");
  function renderPick(){
    const q = norm(search.value).trim();
    const hits = recipes.filter(r=> !q || q.split(/\s+/).every(w=> norm(`${r.title} ${r.category}`).includes(w)));
    list.innerHTML = hits.map(r=>`<button type="button" class="sheetRow pickRow" data-pick="${esc(r.id)}">
      ${r.image ? `<img class="planThumb" src="${esc(r.image)}" srcset="${esc(r.srcset||"")}" sizes="56px" alt="" loading="lazy">` : `<span class="planThumb"></span>`}
      <span class="pickInfo"><span class="pickTitle">${esc(r.title)}</span>${r.time ? `<span class="pickMeta">${esc(r.time)}</span>` : ""}</span>
    </button>`).join("") || `<div class="sub" style="padding:12px">Nichts gefunden.</div>`;
  }
  function openPicker(k){
    pickDay = k;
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
    const b = e.target.closest("[data-pick]"); if(!b || !pickDay) return;
    const r = byId.get(b.dataset.pick);
    U.plan.add(pickDay, r.id, r.servings);
    closePicker(); render();
    try{ UI.haptic?.("success"); }catch{}
  });

  window.addEventListener("storage", (e)=>{ if(e.key === "kochbuch.plan") render(); });
  render(); renderFreezer();
})();
