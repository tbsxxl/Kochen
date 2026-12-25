// Menüs und Anlässe (Dez. 2026): mehrere Gerichte für einen Anlass (Weihnachten, Geburtstag …) mit einer Gästezahl für alle.
// Ein Tippen plant alles an einem Tag (Portionen = Gäste), setzt alle Zutaten hochgerechnet auf die Einkaufsliste oder öffnet
// „Zusammen kochen“. Rezepte öffnen sich mit ?portionen=<Gäste>. Gespeichert in kochbuch.menus (synchronisiert):
//   { "<id>": { name, guests, date: "YYYY-MM-DD" | "", items: [{ id, course }], u: <zuletzt geändert, ms> } }
// Adressen: /menues/ (Übersicht), /menues/?m=<id> (ein Menü), /menues/?add=<rezept> (Rezept → Mehr → „Zu einem Menü“),
// /menues/?gast=<kodiert> (Ansicht für Gäste, Dez. 2026 G73: Name, Datum, Gänge mit Foto, Untertitel und Allergenen; ohne Anmeldung,
// alles steckt im Link – nichts wird gespeichert, bis jemand „In meine Menüs“ antippt).
(()=>{
  "use strict";
  const U = window.KOCHBUCH_UTILS, UI = window.KOCHBUCH_UI || {};
  const dataEl = document.getElementById("allRecipesJson");
  if(!U || !dataEl) return;
  let recipes = []; try{ recipes = JSON.parse(dataEl.textContent || "[]"); }catch{ return; }
  const byId = new Map(recipes.map((r)=> [r.id, r]));
  const $ = (s)=> document.querySelector(s);
  const esc = (t)=> String(t ?? "").replace(/[&<>"']/g, (c)=> ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const KEY = "kochbuch.menus";
  const COURSES = ["Vorspeise", "Hauptgang", "Beilage", "Dessert"];
  const IDEAS = ["Weihnachten", "Silvester", "Geburtstag", "Brunch", "Grillabend", "Sonntagsessen"];
  const MON = ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sep.", "Okt.", "Nov.", "Dez."];
  const WD = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

  const get = ()=>{ try{ const v = JSON.parse(localStorage.getItem(KEY) || "{}"); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; }catch{ return {}; } };
  const put = (all)=>{ try{ localStorage.setItem(KEY, JSON.stringify(all)); }catch{} };
  const save = (id, m)=>{ const all = get(); m.u = Date.now(); all[id] = m; put(all); };
  const newId = ()=> Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const params = new URLSearchParams(location.search);
  const icon = (d, w = 2)=> `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const X = icon("M6 6l12 12M18 6L6 18", 2.2), PLUS = icon("M12 5v14M5 12h14", 2.2), MINUS = icon("M5 12h14", 2.2), CHEV = icon("M9 5l7 7-7 7", 2.2), BACK = icon("M15 5l-7 7 7 7", 2.2);
  const SHARE = `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7.5 7.5L12 3l4.5 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 11H6a2 2 0 00-2 2v6a2 2 0 002 2h12a2 2 0 002-2v-6a2 2 0 00-2-2h-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

  // Gang aus der Kategorie raten (lässt sich im Menü ändern)
  function guessCourse(r){
    const c = String(r?.category || "");
    if(/Süßes/.test(c)) return "Dessert";
    if(/Suppen|Bowls|Salat/.test(c)) return "Vorspeise";
    if(/Saucen|Basics|Brot/.test(c)) return "Beilage";
    return "Hauptgang";
  }
  const fmtDate = (k)=>{ if(!/^\d{4}-\d{2}-\d{2}$/.test(k || "")) return ""; const d = new Date(k + "T12:00:00"); return `${WD[d.getDay()]}, ${d.getDate()}. ${MON[d.getMonth()]}`; };
  const persons = (n)=> `${n} ${n === 1 ? "Person" : "Personen"}`;
  const dishes = (n)=> `${n} ${n === 1 ? "Gericht" : "Gerichte"}`;

  function scaled(r, servings){
    const f = servings / (Number(r.servings) || 1);
    return (r.ingredients || []).filter((i)=> !U.sectionOf(i)).map((i)=>{ const q = U.tryNum(i.qty); return { ...i, qty: q === null ? i.qty : q * f }; });
  }

  // ---------- Übersicht ----------
  function renderList(){
    $("#mnTop").hidden = false; $("#mnDetail").hidden = true;
    const list = Object.entries(get()).sort((a, b)=> (a[1].date || "9999").localeCompare(b[1].date || "9999") || (b[1].u || 0) - (a[1].u || 0));
    $("#mnList").hidden = false;
    $("#mnList").innerHTML = list.length ? `<div class="mnCards">${list.map(([id, m])=>{
      const items = (m.items || []).filter((i)=> byId.has(i.id));
      const pics = items.map((i)=> byId.get(i.id).image).filter(Boolean).slice(0, 4);
      return `<a class="mnCard pressable" href="?m=${encodeURIComponent(id)}">
        <span class="mnPics" aria-hidden="true">${pics.map((p)=> `<img decoding="async" src="${esc(p)}" alt="" loading="lazy">`).join("") || `<span class="mnPicEmpty"></span>`}</span>
        <span class="mnCardText"><span class="mnCardName">${esc(m.name || "Ohne Namen")}</span>
        <span class="mnCardMeta">${[fmtDate(m.date), persons(m.guests || 4), dishes(items.length)].filter(Boolean).join(" · ")}</span></span>${CHEV}</a>`;
    }).join("")}</div>` : `<div class="uEmpty"><div class="uEmptyTitle">Noch kein Menü</div><div class="uEmptyText">Stell Vorspeise, Hauptgang und Dessert für einen Anlass zusammen – Mengen für alle Gäste rechnen sich von selbst.</div></div>`;
  }

  // ---------- Ein Menü ----------
  let curId = null;
  function renderDetail(id){
    const m = get()[id];
    if(!m){ history.replaceState(null, "", location.pathname); renderList(); return; }
    curId = id;
    $("#mnTop").hidden = true; $("#mnList").hidden = true;
    const box = $("#mnDetail"); box.hidden = false;
    const g = Math.max(1, Number(m.guests) || 4);
    const items = (m.items || []).filter((i)=> byId.has(i.id));
    const groups = COURSES.concat(items.some((i)=> !COURSES.includes(i.course)) ? ["Weiteres"] : []).map((c)=> [c, items.filter((i)=> c === "Weiteres" ? !COURSES.includes(i.course) : i.course === c)]).filter(([, l])=> l.length);
    const row = (i)=>{
      const r = byId.get(i.id);
      return `<li class="mnItem" data-id="${esc(i.id)}">
        <a class="mnItemLink" href="${esc(i.id)}?portionen=${g}">${r.image ? `<img decoding="async" class="planThumb" src="${esc(r.image)}" alt="" loading="lazy">` : `<span class="planThumb"></span>`}
          <span class="mnItemText"><span class="mnItemName">${esc(r.title)}</span><span class="mnItemMeta">${esc(r.time || "")}</span></span></a>
        <label class="mnCourse"><span class="srOnly">Gang für ${esc(r.title)}</span><select data-course>${COURSES.map((c)=> `<option${c === i.course ? " selected" : ""}>${c}</option>`).join("")}</select></label>
        <button class="navIconBtn mnRemove pressable" type="button" data-rm aria-label="${esc(r.title)} entfernen">${X}</button>
      </li>`;
    };
    box.innerHTML = `
      <a class="mnBack" href="${location.pathname}">${BACK}<span>Alle Menüs</span></a>
      <label class="srOnly" for="mnName">Name des Menüs</label>
      <input class="mnName" id="mnName" type="text" value="${esc(m.name || "")}" placeholder="Name, z. B. Weihnachten" autocomplete="off" enterkeyhint="done">
      ${m.name ? "" : `<div class="mnIdeas" role="group" aria-label="Vorschläge für den Namen">${IDEAS.map((t)=> `<button type="button" class="chip pressable" data-idea="${esc(t)}">${esc(t)}</button>`).join("")}</div>`}
      <div class="mnFacts">
        <div class="mnFact"><span class="mnFactLbl" id="mnGuestsLbl">Gäste</span>
          <span class="mnStep" role="group" aria-labelledby="mnGuestsLbl">
            <button class="mnStepBtn pressable" type="button" data-guests="-1" aria-label="Eine Person weniger"${g <= 1 ? " disabled" : ""}>${MINUS}</button>
            <output class="mnGuests num" id="mnGuests" aria-live="polite">${persons(g)}</output>
            <button class="mnStepBtn pressable" type="button" data-guests="1" aria-label="Eine Person mehr"${g >= 40 ? " disabled" : ""}>${PLUS}</button>
          </span></div>
        <div class="mnFact"><label class="mnFactLbl" for="mnDate">Wann</label><input class="spEat mnDate" id="mnDate" type="date" value="${esc(m.date || "")}"></div>
      </div>
      ${items.length ? groups.map(([c, l])=> `<h2 class="mnCourseHead">${c}</h2><ul class="mnItems">${l.map(row).join("")}</ul>`).join("") : `<div class="uEmpty"><div class="uEmptyTitle">Noch keine Gerichte</div><div class="uEmptyText">Nimm dazu, was es geben soll – die Mengen rechnen sich auf ${persons(g)} hoch.</div></div>`}
      <button class="btn tgAdd pressable mnAdd" id="mnAdd" type="button">${PLUS}<span>Gericht dazu</span></button>
      ${items.length ? `<div class="mnActions">
        <button class="btn action pressable" id="mnShop" type="button">Zutaten für ${persons(g)} auf die Liste</button>
        <button class="btn pressable" id="mnPlan" type="button">${m.date ? `Am ${fmtDate(m.date)} einplanen` : "In den Wochenplan"}</button>
        ${items.length >= 2 ? `<a class="btn pressable" id="mnTogether" href="/zusammen-kochen/?r=${encodeURIComponent(items.slice(0, 4).map((i)=> i.id).join(","))}&n=${g}">Zusammen kochen</a>` : ""}
        <button class="btn btnGhost weekShareBtn pressable" id="mnShare" type="button">${SHARE}Menü als Bild teilen</button>
        <button class="btn btnGhost weekShareBtn pressable" id="mnGuestLink" type="button">${SHARE}Link für die Gäste</button>
      </div>` : ""}
      <button class="mnDelete pressable" id="mnDelete" type="button">Menü löschen</button>`;
  }

  // ---------- Menü als Bild teilen (Dez. 2026, wie „Woche als Bild“: 1080 × 1920, Kopf in der Feld-Farbe, Gänge mit Fotos) ----------
  async function paintMenu(id){
    const m = get()[id]; if(!m) return null;
    const g = Math.max(1, Number(m.guests) || 4);
    const items = (m.items || []).filter((i)=> byId.has(i.id));
    const groups = COURSES.concat(["Weiteres"]).map((c)=> [c, items.filter((i)=> c === "Weiteres" ? !COURSES.includes(i.course) : i.course === c)]).filter(([, l])=> l.length);
    const W = 1080, H = 1920, PAD = 72, HEAD = 380, FOOT = 130;
    const css = (n, d)=> (getComputedStyle(document.documentElement).getPropertyValue(n) || "").trim() || d;
    const loadImg = (src)=> new Promise((ok)=>{ if(!src) return ok(null); const i = new Image(); i.onload = ()=> ok(i); i.onerror = ()=> ok(null); i.src = src; });
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const x = c.getContext("2d");
    const bg = css("--bg", "#F3F4F2"), field = css("--field", "#1D4A33"), text = css("--text", "#1A1C1A"), sub = css("--sub2", "#5C625E"), leaf = css("--leaf", "#1D4A33");
    try{ await document.fonts?.load?.("700 80px Fraunces"); }catch{}
    const serif = document.fonts?.check?.("700 80px Fraunces") ? "Fraunces, Georgia, serif" : "Georgia, serif";
    const sans = "-apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif";
    const lum = (col)=>{ x.fillStyle = "#000"; x.fillStyle = col; const v = x.fillStyle, mm = v.match(/^#(..)(..)(..)/), r = v.match(/\d+(\.\d+)?/g) || [];
      const [R, G, B] = mm ? [1, 2, 3].map((i)=> parseInt(mm[i], 16)) : r.slice(0, 3).map(Number); return (0.2126 * R + 0.7152 * G + 0.0722 * B) / 255; };
    const light = lum(field) > 0.6, headBg = light ? text : field, headFg = light ? bg : "#fff";
    const fit = (t, w)=>{ while(x.measureText(t).width > w && t.length > 4) t = t.slice(0, -2).trimEnd() + "…"; return t; };
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    x.fillStyle = headBg; x.fillRect(0, 0, W, HEAD);
    x.fillStyle = headFg; x.textBaseline = "alphabetic";
    x.font = `600 38px ${sans}`; x.globalAlpha = .75; x.fillText("Menü", PAD, 130); x.globalAlpha = 1;
    x.font = `700 92px ${serif}`; x.fillText(fit(m.name || "Unser Menü", W - 2 * PAD), PAD, 245);
    x.font = `500 38px ${sans}`; x.globalAlpha = .85; x.fillText([fmtDate(m.date), persons(g)].filter(Boolean).join(" · "), PAD, 315); x.globalAlpha = 1;
    // Platz je Gericht: Gänge-Überschriften + Zeilen auf die Fläche verteilen
    const n = items.length, avail = H - HEAD - FOOT - 60, HH = 80;
    const rowH = Math.min(230, (avail - groups.length * HH) / Math.max(1, n)), IMG = Math.max(60, Math.min(rowH - 26, 180));
    let y = HEAD + 50;
    for(const [course, list] of groups){
      x.fillStyle = leaf; x.font = `600 36px ${sans}`; x.fillText(course, PAD, y + 48); y += HH;
      for(const it of list){
        const r = byId.get(it.id), img = r.image ? await loadImg(r.image) : null, iy = y + (rowH - IMG) / 2;
        x.save(); x.beginPath(); x.roundRect ? x.roundRect(PAD, iy, IMG, IMG, Math.round(IMG * .15)) : x.rect(PAD, iy, IMG, IMG); x.clip();
        if(img){ const s2 = Math.max(IMG / img.naturalWidth, IMG / img.naturalHeight), w = img.naturalWidth * s2, h = img.naturalHeight * s2; x.drawImage(img, PAD + (IMG - w) / 2, iy + (IMG - h) / 2, w, h); }
        else{ x.fillStyle = field; x.fillRect(PAD, iy, IMG, IMG); }
        x.restore();
        const tx = PAD + IMG + 40, tw = W - tx - PAD, big = Math.round(Math.min(52, Math.max(34, IMG * .3))), two = r.subtitle && IMG >= 110;
        x.fillStyle = text; x.font = `700 ${big}px ${serif}`; x.fillText(fit(r.title, tw), tx, iy + IMG / 2 + (two ? -6 : big * .35));
        if(two){ x.fillStyle = sub; x.font = `500 30px ${sans}`; x.fillText(fit(r.subtitle, tw), tx, iy + IMG / 2 + 42); }
        y += rowH;
      }
    }
    x.fillStyle = headBg; x.fillRect(0, H - FOOT, W, FOOT);
    x.fillStyle = headFg; x.font = `700 40px ${serif}`; x.fillText("Tobis Kochbuch", PAD, H - FOOT / 2 + 14);
    // (Dez. 2026, Wunsch des Besitzers: keine Adresse unten rechts im Bild)
    return new Promise((ok)=> c.toBlob(ok, "image/png"));
  }
  async function shareMenu(btn){
    btn.disabled = true;
    try{
      const m = get()[curId], blob = await paintMenu(curId);
      const slug = String(m?.name || "menue").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "menue";
      const file = new File([blob], `menue-${slug}.png`, { type: "image/png" });
      if(navigator.canShare && navigator.canShare({ files: [file] })){
        try{ await navigator.share({ files: [file], title: m?.name || "Unser Menü" }); }catch(e){ if(e && e.name !== "AbortError") throw e; }
      }else{
        const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name;
        document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 1000);
        UI.toast?.("Bild gespeichert");
      }
    }catch(e){ console.error(e); UI.toast?.("Das Bild ließ sich gerade nicht malen."); }
    finally{ btn.disabled = false; }
  }
  window.KOCHBUCH_MENU_IMAGE = paintMenu;   // für Tests

  // ---------- Ansicht für Gäste (G73): Link mit allem Nötigen, base64url aus JSON { n, d, g, i: [[name, gang]] } ----------
  const slugOf = (id)=> String(id).replace(/^\/rezepte\//, "").replace(/\/$/, "");
  const b64u = (t)=> btoa(unescape(encodeURIComponent(t))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const unb64u = (t)=> decodeURIComponent(escape(atob(String(t).replace(/-/g, "+").replace(/_/g, "/"))));
  function guestUrl(m){
    const i = (m.items || []).filter((x)=> byId.has(x.id)).map((x)=> [slugOf(x.id), Math.max(0, COURSES.indexOf(x.course))]);
    return `${location.origin}/menues/?gast=${b64u(JSON.stringify({ n: m.name || "", d: m.date || "", g: Number(m.guests) || 4, i }))}`;
  }
  function readGuest(code){
    try{
      const o = JSON.parse(unb64u(code));
      const items = (Array.isArray(o.i) ? o.i : []).slice(0, 20).map(([s, c])=> ({ id: `/rezepte/${String(s).replace(/[^a-z0-9-]/g, "")}/`, course: COURSES[c] || COURSES[1] })).filter((x)=> byId.has(x.id));
      return { name: String(o.n || "").slice(0, 60), date: /^\d{4}-\d{2}-\d{2}$/.test(o.d || "") ? o.d : "", guests: Math.min(40, Math.max(1, Number(o.g) || 4)), items };
    }catch{ return null; }
  }
  async function shareGuest(btn){
    const m = get()[curId]; if(!m) return;
    const url = guestUrl(m), title = m.name || "Unser Menü";
    if(navigator.share){
      try{ await navigator.share({ title, text: `${title}${m.date ? ` · ${fmtDate(m.date)}` : ""}`, url }); return; }catch(e){ if(e && e.name === "AbortError") return; }
    }
    try{ await navigator.clipboard.writeText(url); UI.toast?.("Link kopiert"); }
    catch{ window.prompt("Link für die Gäste", url); }
    btn?.focus();
  }
  let guestMenu = null;
  function renderGuest(m){
    guestMenu = m; curId = null;
    $("#mnTop").hidden = true; $("#mnList").hidden = true;
    const box = $("#mnDetail"); box.hidden = false; box.classList.add("mnGuest");
    const heatTxt = ["", "leicht scharf", "scharf", "sehr scharf"];
    const groups = COURSES.map((c)=> [c, m.items.filter((i)=> i.course === c)]).filter(([, l])=> l.length);
    const row = (i)=>{
      const r = byId.get(i.id), al = Array.isArray(r.allergens) ? r.allergens : [];
      const notes = [r.heat ? heatTxt[r.heat] : "", al.length ? `Enthält ${al.join(", ")}` : "Ohne die 14 Hauptallergene"].filter(Boolean).join(" · ");
      return `<li class="mnGItem">${r.image ? `<img decoding="async" class="mnGImg" src="${esc(r.image)}" alt="" loading="lazy">` : ""}
        <div class="mnGText"><h4 class="mnGName">${esc(r.title)}</h4>${r.subtitle ? `<p class="mnGSub">${esc(r.subtitle)}</p>` : ""}<p class="mnGNote">${esc(notes)}</p></div></li>`;
    };
    box.innerHTML = `
      <p class="mnGKick">${m.date ? esc(fmtDate(m.date)) + " · " : ""}${persons(m.guests)}</p>
      <h2 class="mnGTitle">${esc(m.name || "Unser Menü")}</h2>
      ${m.items.length ? groups.map(([c, l])=> `<h3 class="mnCourseHead">${c}</h3><ul class="mnGItems">${l.map(row).join("")}</ul>`).join("") : `<div class="uEmpty"><div class="uEmptyTitle">Dieser Link ist leer</div></div>`}
      <p class="mnGFoot">Allergene werden aus den Zutaten ermittelt – bei Unverträglichkeiten lieber kurz nachfragen.</p>
      ${m.items.length ? `<button class="btn pressable" id="mnGuestSave" type="button">In meine Menüs übernehmen</button>` : ""}`;
  }

  // Änderungen im Menü
  const mut = (fn)=>{ const all = get(), m = all[curId]; if(!m) return; fn(m); save(curId, m); renderDetail(curId); };
  $("#mnDetail").addEventListener("click", (e)=>{
    const t = e.target;
    const idea = t.closest("[data-idea]"); if(idea){ mut((m)=>{ m.name = idea.dataset.idea; }); return; }
    const gb = t.closest("[data-guests]"); if(gb){ mut((m)=>{ m.guests = Math.min(40, Math.max(1, (Number(m.guests) || 4) + Number(gb.dataset.guests))); }); try{ UI.haptic?.("light"); }catch{} $(`[data-guests="${gb.dataset.guests}"]`)?.focus(); return; }
    const rm = t.closest("[data-rm]");
    if(rm){
      const id = rm.closest(".mnItem").dataset.id, before = JSON.parse(JSON.stringify(get()[curId]));
      mut((m)=>{ m.items = (m.items || []).filter((i)=> i.id !== id); });
      UI.toast?.(`${byId.get(id)?.title || "Gericht"} entfernt`, { label: "Rückgängig", run: ()=>{ save(curId, before); renderDetail(curId); } });
      return;
    }
    if(t.closest("#mnAdd")){ openPick(); return; }
    if(t.closest("#mnShop")){ toShopping(); return; }
    if(t.closest("#mnPlan")){ toPlan(); return; }
    if(t.closest("#mnShare")){ shareMenu(t.closest("#mnShare")); return; }
    if(t.closest("#mnGuestLink")){ shareGuest(t.closest("#mnGuestLink")); return; }
    if(t.closest("#mnGuestSave") && guestMenu){
      const id = newId(); save(id, { name: guestMenu.name, guests: guestMenu.guests, date: guestMenu.date, items: guestMenu.items });
      $("#mnDetail").classList.remove("mnGuest"); guestMenu = null;
      history.replaceState(null, "", `?m=${encodeURIComponent(id)}`); renderDetail(id); UI.toast?.("In deinen Menüs gespeichert");
      return;
    }
    if(t.closest("#mnDelete")){
      const all = get(), m = all[curId], id = curId; delete all[id]; put(all);
      history.pushState(null, "", location.pathname); renderList();
      UI.toast?.(`„${m.name || "Menü"}“ gelöscht`, { label: "Rückgängig", run: ()=>{ save(id, m); history.pushState(null, "", `?m=${encodeURIComponent(id)}`); renderDetail(id); } });
    }
  });
  $("#mnDetail").addEventListener("change", (e)=>{
    if(e.target.id === "mnName") mut((m)=>{ m.name = e.target.value.trim().slice(0, 60); });
    else if(e.target.id === "mnDate") mut((m)=>{ m.date = /^\d{4}-\d{2}-\d{2}$/.test(e.target.value) ? e.target.value : ""; });
    else if(e.target.matches("[data-course]")){ const id = e.target.closest(".mnItem").dataset.id; mut((m)=>{ const it = (m.items || []).find((i)=> i.id === id); if(it) it.course = e.target.value; }); }
  });
  $("#mnDetail").addEventListener("keydown", (e)=>{ if(e.target.id === "mnName" && e.key === "Enter") e.target.blur(); });

  function toShopping(){
    const m = get()[curId]; if(!m) return;
    const g = Math.max(1, Number(m.guests) || 4); let n = 0;
    (m.items || []).forEach((i)=>{ const r = byId.get(i.id); if(!r) return; U.mergeIntoShopping(scaled(r, g), r.title); n++; });
    if(n){ UI.toast?.(`Zutaten für ${dishes(n)} auf der Einkaufsliste`, { label: "Ansehen", run: ()=>{ location.href = "/shopping/"; } }); try{ UI.haptic?.("success"); }catch{} }
  }
  function toPlan(){
    const m = get()[curId]; if(!m) return;
    if(!m.date){ const d = $("#mnDate"); d?.focus(); try{ d?.showPicker?.(); }catch{} UI.toast?.("Erst ein Datum wählen"); return; }
    const g = Math.max(1, Number(m.guests) || 4), plan = U.plan.get(), k = m.date;
    plan[k] = Array.isArray(plan[k]) ? plan[k] : [];
    let n = 0;
    (m.items || []).forEach((i)=>{
      if(!byId.has(i.id)) return;
      const e = plan[k].find((x)=> x.id === i.id);
      if(e){ e.servings = g; delete e.leftover; } else plan[k].push({ id: i.id, servings: g });
      n++;
    });
    U.plan.set(plan);
    UI.toast?.(`${dishes(n)} am ${fmtDate(k)} eingeplant`, { label: "Ansehen", run: ()=>{ location.href = "/wochenplan/"; } });
    try{ UI.haptic?.("success"); }catch{}
  }

  // ---------- Gericht auswählen ----------
  const ov = $("#mnPickOverlay"), sh = $("#mnPickSheet"), search = $("#mnPickSearch"), pl = $("#mnPickList");
  const norm = (s)=> String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  function renderPick(){
    const have = new Set((get()[curId]?.items || []).map((i)=> i.id));
    const q = norm(search.value).trim();
    const hits = recipes.filter((r)=> !have.has(r.id) && (!q || q.split(/\s+/).every((w)=> norm(`${r.title} ${r.category}`).includes(w))));
    pl.innerHTML = hits.map((r)=> `<button type="button" class="sheetRow pickRow" data-pick="${esc(r.id)}">${r.image ? `<img decoding="async" class="planThumb" src="${esc(r.image)}" alt="" loading="lazy">` : `<span class="planThumb"></span>`}<span class="pickInfo"><span class="pickTitle">${esc(r.title)}</span><span class="pickMeta">${esc([guessCourse(r), r.time].filter(Boolean).join(" · "))}</span></span></button>`).join("") || `<div class="sub" style="padding:12px">Nichts gefunden.</div>`;
  }
  const show = (o, s, on)=>{ o.classList.toggle("open", on); s.classList.toggle("open", on); s.setAttribute("aria-hidden", on ? "false" : "true"); };
  function openPick(){ search.value = ""; renderPick(); show(ov, sh, true); }
  $("#mnPickClose").addEventListener("click", ()=> show(ov, sh, false)); ov.addEventListener("click", ()=> show(ov, sh, false));
  search.addEventListener("input", renderPick);
  pl.addEventListener("click", (e)=>{
    const b = e.target.closest("[data-pick]"); if(!b) return;
    const r = byId.get(b.dataset.pick);
    mut((m)=>{ m.items = (m.items || []).concat({ id: r.id, course: guessCourse(r) }); });
    show(ov, sh, false); try{ UI.haptic?.("light"); }catch{}
    UI.toast?.(`${r.title} als ${guessCourse(r)} dazu`);
  });

  // ---------- Neues Menü / Rezept zu einem Menü ----------
  function create(first){
    const id = newId(), d = new Date(); d.setDate(d.getDate() + 7);
    save(id, { name: "", guests: 4, date: "", items: first ? [{ id: first, course: guessCourse(byId.get(first)) }] : [] });
    history.pushState(null, "", `?m=${encodeURIComponent(id)}`);
    renderDetail(id);
    setTimeout(()=> $("#mnName")?.focus(), 60);
  }
  $("#mnNew").addEventListener("click", ()=> create(null));

  const aov = $("#mnAddOverlay"), ash = $("#mnAddSheet"), al = $("#mnAddList");
  $("#mnAddClose").addEventListener("click", ()=> show(aov, ash, false)); aov.addEventListener("click", ()=> show(aov, ash, false));
  function askAdd(rid){
    const r = byId.get(rid); if(!r) return;
    const list = Object.entries(get());
    if(!list.length){ create(rid); return; }
    al.innerHTML = list.map(([id, m])=>{
      const has = (m.items || []).some((i)=> i.id === rid);
      return `<button type="button" class="sheetRow" data-to="${esc(id)}"${has ? " disabled" : ""}><span>${esc(m.name || "Ohne Namen")}</span><span class="mnAddVal">${has ? "schon drin" : dishes((m.items || []).length)}</span></button>`;
    }).join("") + `<button type="button" class="sheetRow" data-to=""><span class="rowGlyph" aria-hidden="true">${PLUS}</span><span>Neues Menü</span></button>`;
    try{ $("#mnNew").focus({ preventScroll: true }); }catch{}   // nach dem Schließen landet der Fokus hier
    show(aov, ash, true);
    al.onclick = (e)=>{
      const b = e.target.closest("[data-to]"); if(!b || b.disabled) return;
      show(aov, ash, false);
      if(!b.dataset.to){ create(rid); return; }
      curId = b.dataset.to;
      mut((m)=>{ m.items = (m.items || []).concat({ id: rid, course: guessCourse(r) }); });
      history.replaceState(null, "", `?m=${encodeURIComponent(curId)}`);
      UI.toast?.(`${r.title} ist im Menü`);
    };
  }

  function route(){
    const q = new URLSearchParams(location.search), m = q.get("m"), gast = q.get("gast");
    if(gast){ const gm = readGuest(gast); if(gm){ renderGuest(gm); return; } }
    $("#mnDetail").classList.remove("mnGuest"); guestMenu = null;
    if(m) renderDetail(m); else renderList();
  }
  window.addEventListener("popstate", route);
  window.addEventListener("kochbuch:synced", ()=>{ if(!guestMenu && !document.activeElement?.closest?.("#mnDetail")) route(); });
  route();
  const add = params.get("add");
  if(add){ history.replaceState(null, "", location.pathname); setTimeout(()=> askAdd(add), 250); }
})();
