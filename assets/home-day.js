// Startseite nach Tageszeit (Dez. 2026, Standard-Look, unter dem Satz im Feld): eine Zeile, die zur Uhrzeit passt.
//  – Marinieren/Teig/Vorlauf steht an (auch für morgen): „Denk dran: ab 13:55 marinieren.“
//  – vor dem Kochen: „In 1 Std 20 Min anfangen (17:25).“ / „Um 17:25 anfangen.“
//  – Kochzeit: „Jetzt anfangen – Essen um 19:00.“ mit „Kochen“
//  – nach dem Essen (oder heute gekocht, noch ohne Sterne): „Wie war’s?“ mit Sternen (kochbuch.notes)
// Essenszeit wie auf der Rezeptseite (`kochbuch.ui.eatTime`, start-plan.js), Zeiten aus `timeParts()` in utils.js.
(()=>{
  "use strict";
  const U = window.KOCHBUCH_UTILS, host = document.getElementById("stdDay"), dataEl = document.getElementById("allRecipesJson");
  if(!U || !host || !dataEl) return;
  let recipes = []; try{ recipes = (window.KOCHBUCH_RD || (window.KOCHBUCH_RD = JSON.parse(dataEl.textContent || "[]"))).slice(); /* Opt-50 Nr. 9: einmal lesen, Startseiten-Skripte teilen */ }catch{ return; }
  const byId = new Map(recipes.map((r)=> [r.id, r]));
  const read = (k, d)=>{ try{ return JSON.parse(localStorage.getItem(k) || "null") ?? d; }catch{ return d; } };
  const pad = (n)=> String(n).padStart(2, "0"), hm = (d)=> `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const esc = (t)=> String(t ?? "").replace(/[&<>"]/g, (c)=> ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const dur = (m)=>{ m = Math.max(1, Math.round(m)); const h = Math.floor(m / 60), r = m % 60; return h ? `${h} Std${r ? ` ${r} Min` : ""}` : `${r} Min`; };
  const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" fill="currentColor"/></svg>';

  // Zeitplan eines Gerichts für einen Tag (gleiche Regeln wie start-plan.js)
  function times(r, day){
    const tp = U.timeParts(r.time); if(!tp.active && !tp.wait) return null;
    const [h, m] = String(U.eatTime ? U.eatTime(day) : read("kochbuch.ui.eatTime", "19:00")).split(":").map(Number);
    const eat = new Date(day); eat.setHours(h || 19, m || 0, 0, 0);
    const after = tp.waitLabel === "kühlen";
    const start = new Date(eat - (tp.active + (after ? tp.wait : 0)) * 60000);
    const wait = tp.wait && !after ? { at: new Date(start - tp.wait * 60000), what: tp.waitLabel === "vorlauf" ? "Vorlauf beginnen" : tp.waitLabel === "teigreife" ? "Teig ansetzen" : tp.waitLabel } : null;
    return { eat, start, wait };
  }
  function plannedOn(d){
    const p = U.plan.get(), k = U.plan.key(d);
    const e = (p[k] || []).find((x)=> x && !x.leftover && byId.has(x.id));
    return e ? byId.get(e.id) : null;
  }

  function render(){
    const now = new Date(), tomorrow = new Date(now.getTime() + 86400000);
    const today = plannedOn(now), next = plannedOn(tomorrow);
    const notes = read("kochbuch.notes", {}) || {}, stats = read("kochbuch.stats", {}) || {};
    const cookedToday = Object.keys(stats).find((id)=> stats[id]?.lastCooked && new Date(stats[id].lastCooked).toDateString() === now.toDateString() && byId.has(id));
    let html = "";

    const rateId = cookedToday || (today && (()=>{ const t = times(today, now); return t && now > new Date(t.eat.getTime() + 20 * 60000) ? today.id : null; })());
    if(rateId && !(notes[rateId] && notes[rateId].rating)){
      const r = byId.get(rateId);
      html = `<span class="sdText">Wie war ${esc(r.title)}?</span><span class="sdStars" role="group" aria-label="Bewerten">${[1, 2, 3, 4, 5].map((n)=> `<button type="button" class="sdStar" data-star="${n}" data-id="${esc(r.id)}" aria-label="${n} von 5">${STAR}</button>`).join("")}</span>`;
    }else if(today){
      const t = times(today, now);
      if(t){
        if(t.wait && now < t.wait.at && sameDay(t.wait.at, now)) html = `<span class="sdText">Denk dran: ab <b>${hm(t.wait.at)}</b> ${esc(t.wait.what)}.</span>`;
        else if(now < t.start){ const m = (t.start - now) / 60000; html = `<span class="sdText">${m <= 240 ? `In <b>${dur(m)}</b> anfangen (${hm(t.start)}).` : `Um <b>${hm(t.start)}</b> anfangen – Essen um ${hm(t.eat)}.`}</span>`; }
        else if(now < t.eat) html = `<span class="sdText">Jetzt anfangen – Essen um ${hm(t.eat)}.</span><a class="sdGo" href="${esc(today.url)}?kochen=1">Kochen</a>`;
      }
    }
    // B9 (Dez. 2026): Gericht aus der Kühltruhe heute → tagsüber an das Auftauen erinnern
    const pl = U.plan.get(), entries = (d)=> (pl[U.plan.key(d)] || []).filter((x)=> x && byId.has(x.id));
    const [eh, em] = String(U.eatTime ? U.eatTime(now) : read("kochbuch.ui.eatTime", "19:00")).split(":").map(Number);
    const eatToday = new Date(now); eatToday.setHours(eh || 19, em || 0, 0, 0);
    if(!html){
      const fz = entries(now).find((x)=> x.freezer);
      if(fz && now < new Date(eatToday - 30 * 60000)) html = `<span class="sdText">Heute aus der Kühltruhe: <b>${esc(byId.get(fz.id).title)}</b> – rechtzeitig auftauen.</span>`;
    }
    // B12: abends, wenn morgen Reste geplant sind – „Morgen gibt’s Reste von …“
    if(!html && now > eatToday){
      const lo = entries(tomorrow).find((x)=> x.leftover && !x.freezer);
      if(lo) html = `<span class="sdText">Morgen gibt’s Reste von <b>${esc(byId.get(lo.id).title)}</b>.</span>`;
    }
    if(!html && next){
      const t = times(next, tomorrow);
      if(t && t.wait && sameDay(t.wait.at, now) && now < t.wait.at) html = `<span class="sdText">Für morgen: heute ab <b>${hm(t.wait.at)}</b> ${esc(t.wait.what)}.</span>`;
    }
    if(host.dataset.html !== html){ host.dataset.html = html; host.innerHTML = html; }   // Live-Region: nur bei echter Änderung neu (I85)
    host.hidden = !html;
    // Opt-50 Nr. 1: für den nächsten Aufruf merken – das Inline-Skript in home.html zeigt die Zeile dann sofort (sonst sprangen die Plan-Zeilen nach unten)
    try{ localStorage.setItem("kochbuch.ui.dayLine", JSON.stringify({ t: Date.now(), h: html })); }catch{}
  }
  function sameDay(a, b){ return a.toDateString() === b.toDateString(); }

  host.addEventListener("click", (e)=>{
    const b = e.target.closest(".sdStar"); if(!b) return;
    const all = read("kochbuch.notes", {}) || {}, id = b.dataset.id;
    all[id] = { ...(all[id] || {}), rating: Number(b.dataset.star), t: Date.now() };
    try{ localStorage.setItem("kochbuch.notes", JSON.stringify(all)); }catch{}
    window.KOCHBUCH_UI?.toast?.(`${b.dataset.star} von 5 Sternen gespeichert`);
    window.dispatchEvent(new Event("kochbuch:stats"));
    render();
  });
  render();
  setInterval(render, 60000);

  window.addEventListener("kochbuch:plan", render);
  window.addEventListener("kochbuch:synced", render);
})();
