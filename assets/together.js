// Zusammen kochen (Dez. 2026): mehrere Rezepte, ein Ablauf. Die Schritte jedes Rezepts werden mit ihren Zeiten von hinten geplant,
// sodass alles zur „Essen um“-Zeit fertig ist; danach als eine Liste nach Uhrzeit. Schritte, in denen nur etwas gart (schmoren,
// im Ofen, ruhen …), sind als „nebenbei“ markiert – in der Zeit lässt sich das andere Rezept machen. Antippen = erledigt (12 Std),
// Zeitangaben starten Timer (cook-timer.js). Adresse: /zusammen-kochen/?r=/rezepte/a/,/rezepte/b/ (Wochenplan, Rezept → Mehr).
(()=>{
  "use strict";
  const U = window.KOCHBUCH_UTILS, T = window.KOCHBUCH_TIMER, UI = window.KOCHBUCH_UI || {};
  const list = document.getElementById("tgList"), dataEl = document.getElementById("tgRecipes");
  if(!U || !list || !dataEl) return;
  let all = []; try{ all = JSON.parse(dataEl.textContent || "[]"); }catch{}
  const byId = new Map(all.map((r)=> [r.id, r]));
  const $ = (s)=> document.querySelector(s);
  const esc = (t)=> String(t ?? "").replace(/[&<>"]/g, (c)=> ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const pad = (n)=> String(n).padStart(2, "0"), hm = (d)=> `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const dur = (m)=>{ m = Math.max(1, Math.round(m)); const h = Math.floor(m / 60), r = m % 60; return h ? `${h} Std${r ? ` ${r} Min` : ""}` : `${r} Min`; };
  const KEY = "kochbuch.ui.together", EAT = "kochbuch.ui.eatTime";
  const read = (k, d)=>{ try{ return JSON.parse(localStorage.getItem(k) || "null") ?? d; }catch{ return d; } };
  const write = (k, v)=>{ try{ localStorage.setItem(k, JSON.stringify(v)); }catch{} };
  const PASSIVE = /(schmor|im (back)?ofen|backen|köcheln|ziehen lassen|ruhen|marinier|kühl|kalt stellen|gehen lassen|garen lassen|einweichen|abkühlen|quellen)/i;

  // Zustand: Rezepte aus der Adresse, sonst vom letzten Mal (12 Std)
  let st = read(KEY, null);
  if(!st || Date.now() - (st.t || 0) > 12 * 3600e3) st = { ids: [], done: {}, t: Date.now() };
  const q = new URLSearchParams(location.search).get("r"), wantPick = !!new URLSearchParams(location.search).get("pick");
  if(q){
    const ids = q.split(",").map((x)=> x.trim()).filter((x)=> byId.has(x));
    if(ids.join() !== st.ids.join()) st = { ids, done: {}, t: Date.now() };
  }
  // Meal Prep (Dez. 2026): ?prep=1 – alles ab jetzt kochen, erst gemeinsam schneiden, Ofen nur einmal heizen,
  // am Ende Portionen in die Kühltruhe oder den Kühlschrank (`st.prep`, `st.stored`)
  const pq = new URLSearchParams(location.search).get("prep");
  if(pq === "1") st.prep = true; else if(pq === "0") delete st.prep;
  // aus einem Menü für Gäste: &n=8 → Rezepte öffnen sich mit 8 Portionen
  const nq = Math.round(Number(new URLSearchParams(location.search).get("n")) || 0);
  if(nq > 0 && nq < 100) st.n = nq;
  const save = ()=>{ st.t = Date.now(); write(KEY, st); const u = new URL(location.href); u.searchParams.set("r", st.ids.join(",")); u.searchParams.delete("pick"); if(st.n) u.searchParams.set("n", st.n); if(st.prep) u.searchParams.set("prep", "1"); else u.searchParams.delete("prep"); history.replaceState(null, "", u); };

  // Schritte je Rezept von der Rezeptseite holen (offline aus dem Cache des Service Workers)
  const cache = new Map();
  let current = 0;   // Essenszeit des aktuellen Ablaufs (ms)
  async function steps(id){
    if(cache.has(id)) return cache.get(id);
    const p = fetch(id).then((r)=> r.text()).then((html)=>{
      const doc = new DOMParser().parseFromString(html, "text/html");
      return [...doc.querySelectorAll(".recipeBody > ol > li")].map((li)=> li.textContent.replace(/\s+/g, " ").trim()).filter(Boolean);
    }).catch(()=> []);
    cache.set(id, p); return p;
  }

  function eatTime(){
    const v = window.KOCHBUCH_UTILS?.eatTime ? window.KOCHBUCH_UTILS.eatTime(new Date()) : read(EAT, "19:00"); const [h, m] = (/^\d{2}:\d{2}$/.test(v) ? v : "19:00").split(":").map(Number);
    const d = new Date(); d.setHours(h, m, 0, 0); return d;
  }

  async function render(){
    $("#tgEat").value = hm(st.eat ? new Date(st.eat) : eatTime());
    renderChips(); renderMode();
    if(!st.ids.length){
      $("#tgPrepBox").hidden = true; $("#tgStore").hidden = true;
      list.innerHTML = `<li class="uEmpty"><div class="uEmptyTitle">Noch kein Rezept</div><div class="uEmptyText">Nimm zwei oder mehr Rezepte dazu – der Ablauf sorgt dafür, dass alles gleichzeitig fertig ist.</div></li>`;
      $("#tgSum").textContent = ""; return;
    }
    const recs = await Promise.all(st.ids.map(async (id, n)=>{
      const r = byId.get(id), ss = await steps(id);
      const tp = U.timeParts(r.z || ""), cap = (tp.active || 0) + (tp.wait || 0);
      let mins = ss.map((s)=> U.stepMinutes(s) || 4);
      const sum = mins.reduce((a, b)=> a + b, 0);
      if(cap && sum > cap) mins = mins.map((m)=> m * cap / sum);          // Schritte laufen teils parallel → auf die Rezeptzeit stauchen
      return { id, n, r, ss, mins, total: mins.reduce((a, b)=> a + b, 0) };
    }));
    // Zeitpunkt: „Essen um“, oder – falls nicht mehr zu schaffen – so früh wie möglich ab jetzt
    // Ist schon etwas abgehakt, bleibt die Zeit stehen, mit der angefangen wurde (`st.eat`)
    let eat = st.eat ? new Date(st.eat) : eatTime();
    const longest = Math.max(...recs.map((x)=> x.total));
    let late = false;
    if(!st.eat && st.prep){ eat = new Date(Math.ceil((Date.now() + longest * 60000) / 300000) * 300000); }
    else if(!st.eat && eat.getTime() - longest * 60000 < Date.now() - 60000){ eat = new Date(Math.ceil((Date.now() + longest * 60000) / 300000) * 300000); late = true; }
    current = eat.getTime();
    const rows = [];
    recs.forEach((x)=>{
      let t = eat.getTime() - x.total * 60000;
      x.ss.forEach((s, i)=>{
        const m = x.mins[i], passive = PASSIVE.test(s) && U.stepMinutes(s) >= 10;
        rows.push({ key: `${x.id}#${i}`, at: new Date(Math.round(t / 60000) * 60000), x, i, text: s, m, passive });
        t += m * 60000;
      });
    });
    rows.sort((a, b)=> a.at - b.at || a.x.n - b.x.n);
    if(st.prep) mergeOven(rows);
    const start = rows[0].at;
    const open = rows.filter((r)=> !st.done[r.key]);
    const next = open[0];
    const sumHtml = st.prep ? `Anfangen um <b>${hm(start)}</b> · alles fertig um <b>${hm(eat)}</b>${open.length && open.length < rows.length ? ` · noch ${open.length} von ${rows.length} Schritten` : ""}` : `${st.n ? `Für ${st.n} Personen · ` : ""}Anfangen um <b>${hm(start)}</b> · Essen um <b>${hm(eat)}</b>${late ? " (früher nicht zu schaffen)" : ""}${open.length && open.length < rows.length ? ` · noch ${open.length} von ${rows.length} Schritten` : ""}`;
    if($("#tgSum").innerHTML !== sumHtml) $("#tgSum").innerHTML = sumHtml;   // Live-Region: nur bei echter Änderung neu (I85)
    list.innerHTML = rows.map((r)=>{
      const done = !!st.done[r.key], same = rows.filter((o)=> o !== r && o.x !== r.x && Math.abs(o.at - r.at) < 60000).length;
      const head = r.text.match(/^([^:]{2,40}):\s+(.*)$/);
      const body = T ? T.linkify(head ? head[2] : r.text) : esc(head ? head[2] : r.text);
      return `<li class="tgStep${done ? " isDone" : ""}${r === next ? " isNext" : ""}" data-key="${esc(r.key)}" data-n="${r.x.n}" role="button" tabindex="0" aria-pressed="${done}">
        <span class="tgTime num">${hm(r.at)}</span>
        <span class="tgMain">
          <span class="tgWho"><span class="tgNum" aria-hidden="true">${r.x.n + 1}</span>${esc(r.x.r.t)} · Schritt ${r.i + 1}${r.passive ? ` · <span class="tgPassive">${dur(U.stepMinutes(r.text))} nebenbei</span>` : ""}${same ? " · gleichzeitig" : ""}</span>
          ${head ? `<span class="tgHead">${esc(head[1].replace(/\*/g, ""))}</span>` : ""}
          <span class="tgText">${body}</span>${r.note ? `<span class="tgNote">${esc(r.note)}</span>` : ""}
        </span>
      </li>`;
    }).join("");
    renderPrep(recs); renderStore(recs);
  }

  // Ofen nur einmal heizen: je Rezept der erste Ofen-Schritt mit Temperatur; reine Vorheiz-Schritte der späteren Rezepte fallen weg,
  // der erste Ofen-Schritt nennt die anderen, die späteren sagen „Der Ofen läuft schon“
  const DEG = /(\d{3})\s*°\s*C/, OVEN_AT = /(back)?ofen|vorheiz|backen/i, ONLY_PREHEAT = /^\s*(den )?(back)?ofen[^.]*vorheizen\.?\s*$/i;
  const degOf = (t)=> (t.match(DEG) || [])[1] || "";
  function mergeOven(rows){
    const firstBy = new Map();
    rows.forEach((r)=>{ if(!firstBy.has(r.x.id) && DEG.test(r.text) && OVEN_AT.test(r.text)) firstBy.set(r.x.id, r); });
    const heat = [...firstBy.values()].sort((a, b)=> a.at - b.at);
    if(heat.length < 2) return;
    const [first, ...others] = heat;
    first.note = `Ofen nur einmal heizen – brauchen auch ${others.map((r)=> `Rezept ${r.x.n + 1}${degOf(r.text) !== degOf(first.text) ? ` (${degOf(r.text)} °C)` : ""}`).join(" und ")}.`;
    others.forEach((r)=>{
      if(ONLY_PREHEAT.test(r.text)){ rows.splice(rows.indexOf(r), 1); return; }
      r.note = degOf(r.text) !== degOf(first.text) ? `Der Ofen läuft schon mit ${degOf(first.text)} °C für Rezept ${first.x.n + 1} – ist der noch drin, danach backen.` : "Der Ofen läuft schon.";
    });
  }

  // Gemeinsam vorbereiten: Aufgaben aus prep.js je Rezept, gleiche zusammengefasst (Nummern der Rezepte dahinter)
  let minIdx = null;
  async function ingredientsOf(id){
    if(!minIdx) minIdx = fetch("/assets/recipes-min.json").then((r)=> r.json()).catch(()=> ({}));
    const q = ((await minIdx)[id] || {}).q || [];
    return q.map((x)=> x && x[2] ? { qty: x[0], unit: x[1] || "", item: x[2] } : x && x[3] ? { section: x[3] } : null).filter(Boolean);
  }
  async function renderPrep(recs){
    const box = $("#tgPrepBox"), ul = $("#tgPrepList");
    if(!st.prep || !window.KOCHBUCH_PREP){ box.hidden = true; return; }
    const tasks = new Map();
    for(const x of recs){
      let g = null; try{ g = window.KOCHBUCH_PREP.build({ steps: x.ss, ingredients: await ingredientsOf(x.id), prep: x.r.p }); }catch{}
      if(!g) continue;
      [...g.start, ...g.tasks].forEach((t)=>{
        const oven = /ofen/i.test(t.text) && /vorheiz|°\s*C/i.test(t.text);
        const k = oven ? "ofen" : t.text.toLowerCase().replace(/[^a-zäöüß0-9]+/g, " ").trim();
        const e = tasks.get(k) || { text: oven ? "Backofen einmal für alle vorheizen" : t.text, ns: new Set(), start: oven || g.start.includes(t) };
        e.ns.add(x.n); tasks.set(k, e);
      });
    }
    const list = [...tasks.entries()].sort((a, b)=> (b[1].start - a[1].start) || a[1].text.localeCompare(b[1].text, "de"));
    box.hidden = !list.length;
    ul.innerHTML = list.map(([k, t])=>{
      const key = `prep#${k}`, done = !!st.done[key];
      return `<li class="tgPrep${done ? " isDone" : ""}" data-key="${esc(key)}" role="button" tabindex="0" aria-pressed="${done}"><span class="tgCheck" aria-hidden="true"></span><span class="tgPrepText">${esc(t.text)}</span><span class="tgPrepNs">${[...t.ns].sort().map((n)=> `<span class="tgNum" aria-label="Rezept ${n + 1}">${n + 1}</span>`).join("")}</span></li>`;
    }).join("");
  }

  // Am Ende: Portionen einfrieren oder in den Kühlschrank (Kühltruhe mit Datum, KOCHBUCH_UTILS.freezer/fridge)
  function renderStore(recs){
    const box = $("#tgStore"), el = $("#tgStoreList");
    if(!st.prep){ box.hidden = true; return; }
    box.hidden = false;
    st.portions = st.portions || {}; st.stored = st.stored || {};
    el.innerHTML = recs.map((x)=>{
      const n = st.portions[x.id] || Number(x.r.n) || 2, where = st.stored[x.id];
      const keep = U.freezer.keepText ? U.freezer.keepText({ category: x.r.c, categories: x.r.cs }) : "";
      return `<div class="tgStoreRow" data-id="${esc(x.id)}">
        <div class="tgStoreHead"><span class="tgNum" aria-hidden="true">${x.n + 1}</span><span class="tgStoreTitle">${esc(x.r.t)}</span></div>
        ${where ? `<p class="tgStored">${n} ${n === 1 ? "Portion" : "Portionen"} ${where === "freezer" ? "in der Kühltruhe" : "im Kühlschrank"}</p>` : `<div class="tgStoreCtl">
          <div class="planServ" aria-label="Portionen"><button type="button" class="planServBtn" data-st="minus" aria-label="Weniger Portionen"><svg class="ico icoPM" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button><span class="planServVal num">${n}</span><button type="button" class="planServBtn" data-st="plus" aria-label="Mehr Portionen"><svg class="ico icoPM" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button></div>
          <button type="button" class="btn tgStoreBtn pressable" data-st="freezer">Einfrieren</button>
          <button type="button" class="btn btnGhost tgStoreBtn pressable" data-st="fridge">Kühlschrank</button>
        </div>${keep ? `<p class="tgKeep">Eingefroren ${esc(keep)}, im Kühlschrank 3 Tage</p>` : ""}`}
      </div>`;
    }).join("");
  }
  $("#tgStoreList")?.addEventListener("click", (e)=>{
    const b = e.target.closest("[data-st]"), row = e.target.closest(".tgStoreRow"); if(!b || !row) return;
    const id = row.dataset.id, r = byId.get(id), act = b.dataset.st;
    st.portions = st.portions || {}; st.stored = st.stored || {};
    const n = st.portions[id] || Number(r.n) || 2;
    if(act === "plus" || act === "minus"){ st.portions[id] = Math.max(1, Math.min(40, n + (act === "plus" ? 1 : -1))); save(); render(); return; }
    if(act === "freezer"){ const f = U.freezer.get(); U.freezer.setCount(id, (Number(f[id]?.portions) || 0) + n, f); U.freezer.set(f); }
    else U.fridge.add(id, r.t, n);
    st.stored[id] = act; save(); render();
    try{ UI.haptic?.("success"); }catch{}
    UI.toast?.(`${n} ${n === 1 ? "Portion" : "Portionen"} ${act === "freezer" ? "in der Kühltruhe" : "im Kühlschrank"}`, { label: "Rückgängig", run: ()=>{
      if(act === "freezer"){ const g = U.freezer.get(); U.freezer.setCount(id, Math.max(0, (Number(g[id]?.portions) || 0) - n), g); U.freezer.set(g); }
      else { const g = U.fridge.get(); const left = (Number(g[id]?.portions) || 0) - n; if(left > 0){ g[id].portions = left; U.fridge.set(g); } else U.fridge.remove(id); }
      delete st.stored[id]; save(); render();
    } });
  });

  function renderMode(){
    const b = $("#tgMode"); if(!b) return;
    b.textContent = st.prep ? "Lieber zu einer Essenszeit fertig ›" : "Meal Prep: jetzt kochen, danach einfrieren ›";
    b.setAttribute("aria-pressed", String(!!st.prep));
    $("#tgEatRow").hidden = !!st.prep;
    const h = document.querySelector("h1.h1"); if(h) h.textContent = st.prep ? "Meal Prep" : "Zusammen kochen";
    document.title = document.title.replace(/^(Zusammen kochen|Meal Prep)/, st.prep ? "Meal Prep" : "Zusammen kochen");
  }
  $("#tgMode")?.addEventListener("click", ()=>{ st.prep = !st.prep; if(!st.prep) delete st.prep; delete st.eat; st.done = {}; save(); render(); });
  $("#tgPrepList")?.addEventListener("click", (e)=>{
    const li = e.target.closest(".tgPrep"); if(!li) return;
    const k = li.dataset.key; if(st.done[k]) delete st.done[k]; else st.done[k] = 1;
    if(!st.eat) st.eat = current;
    save(); try{ UI.haptic?.("light"); }catch{} render();
  });
  $("#tgPrepList")?.addEventListener("keydown", (e)=>{ if((e.key === "Enter" || e.key === " ") && e.target.classList.contains("tgPrep")){ e.preventDefault(); e.target.click(); } });

  function renderChips(){
    $("#tgChips").innerHTML = st.ids.map((id, n)=> `<span class="tgChip"><span class="tgNum" aria-hidden="true">${n + 1}</span><a href="${esc(id)}${st.n ? `?portionen=${st.n}` : ""}">${esc(byId.get(id)?.t || id)}</a><button type="button" class="tgRemove" data-rm="${esc(id)}" aria-label="${esc(byId.get(id)?.t || "")} entfernen"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button></span>`).join("");
  }

  list.addEventListener("click", (e)=>{
    const tb = e.target.closest(".cookTime");
    const li = e.target.closest(".tgStep"); if(!li) return;
    if(tb){
      const [id, i] = li.dataset.key.split("#"), r = byId.get(id);
      T?.start(Number(tb.dataset.secs), `${r.t.split(/\s+/).slice(0, 2).join(" ")} · ${tb.dataset.label}`, { title: r.t, url: "/zusammen-kochen/", image: r.i });
      try{ UI.haptic?.("success"); }catch{}
      return;
    }
    const k = li.dataset.key;
    if(st.done[k]) delete st.done[k]; else st.done[k] = 1;
    if(!Object.keys(st.done).length) delete st.eat; else if(!st.eat) st.eat = current;
    save(); try{ UI.haptic?.("light"); }catch{} render();
  });
  list.addEventListener("keydown", (e)=>{ if((e.key === "Enter" || e.key === " ") && e.target.classList.contains("tgStep")){ e.preventDefault(); e.target.click(); } });
  $("#tgChips").addEventListener("click", (e)=>{
    const b = e.target.closest("[data-rm]"); if(!b) return;
    st.ids = st.ids.filter((x)=> x !== b.dataset.rm); st.done = {}; save(); render();
  });
  $("#tgEat").addEventListener("change", (e)=>{ if(/^\d{2}:\d{2}$/.test(e.target.value)){ write(EAT, e.target.value); delete st.eat; save(); render(); } });

  // Auswahl
  const ov = $("#tgPickOverlay"), sh = $("#tgPickSheet"), search = $("#tgPickSearch"), pl = $("#tgPickList");
  const norm = (s)=> String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  function renderPick(){
    const qq = norm(search.value).trim();
    let hits = all.filter((r)=> !st.ids.includes(r.id) && (!qq || qq.split(/\s+/).every((w)=> norm(`${r.t} ${r.c}`).includes(w))));
    const mp = (r)=> r.c === "Meal Prep" || (r.cs || []).includes("Meal Prep");
    if(st.prep) hits = hits.filter(mp).concat(hits.filter((r)=> !mp(r)));   // Meal Prep: geeignete zuerst
    pl.innerHTML = hits.map((r)=> `<button type="button" class="sheetRow pickRow" data-pick="${esc(r.id)}">${r.i ? `<img decoding="async" class="planThumb" src="${esc(r.i)}" alt="" loading="lazy">` : `<span class="planThumb"></span>`}<span class="pickInfo"><span class="pickTitle">${esc(r.t)}</span>${r.z ? `<span class="pickMeta">${esc(r.z)}${st.prep && (r.c === "Meal Prep" || (r.cs || []).includes("Meal Prep")) ? " · gut vorzukochen" : ""}</span>` : ""}</span></button>`).join("") || `<div class="sub" style="padding:12px">Nichts gefunden.</div>`;
  }
  const openPick = ()=>{ search.value = ""; renderPick(); ov.classList.add("open"); sh.classList.add("open"); sh.setAttribute("aria-hidden", "false"); };
  const closePick = ()=>{ ov.classList.remove("open"); sh.classList.remove("open"); sh.setAttribute("aria-hidden", "true"); };
  $("#tgAdd").addEventListener("click", openPick);
  $("#tgPickClose").addEventListener("click", closePick); ov.addEventListener("click", closePick);
  search.addEventListener("input", renderPick);
  pl.addEventListener("click", (e)=>{
    const b = e.target.closest("[data-pick]"); if(!b) return;
    if(st.ids.length >= 4){ UI.toast?.("Höchstens vier Rezepte auf einmal"); return; }
    st.ids.push(b.dataset.pick); st.done = {}; delete st.eat; save(); closePick(); render();
  });

  save(); render();
  if(wantPick || (q && st.ids.length === 1)) setTimeout(openPick, 300);
  // Uhrzeiten laufen mit, wenn „Essen um“ nicht mehr zu schaffen ist
  setInterval(()=>{ if(document.visibilityState === "visible") render(); }, 60000);
})();
