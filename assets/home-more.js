// Startseite (Dez. 2026, in allen Skins, unter „Weiterkochen“):
//  (steht nach den Kategorien, vor den Favoriten)
//  – Kühlschrank-Reste (`KOCHBUCH_UTILS.fridge`): „Heute noch essen: Dal · 2 Portionen“, Antippen öffnet das Rezept, „Gegessen“ nimmt es heraus
//  – „Nochmal kochen?“: bis zu drei Rezepte mit ★ 4–5, zuletzt vor mehr als 60 Tagen gekocht (kochbuch.notes + kochbuch.stats)
(()=>{
  "use strict";
  const U = window.KOCHBUCH_UTILS, host = document.getElementById("homeMore"), dataEl = document.getElementById("allRecipesJson");
  if(!U || !host || !dataEl) return;
  let recipes = []; try{ recipes = JSON.parse(dataEl.textContent || "[]"); }catch{ return; }
  const byId = new Map(recipes.map((r)=> [r.id, r]));
  const read = (k, d)=>{ try{ return JSON.parse(localStorage.getItem(k) || "null") ?? d; }catch{ return d; } };
  const esc = (t)=> String(t ?? "").replace(/[&<>"]/g, (c)=> ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const ago = (iso)=>{ const d = Math.round((Date.now() - Date.parse(iso)) / 864e5); return d >= 60 ? `vor ${Math.round(d / 30)} Monaten` : `vor ${d} Tagen`; };
  const CHEV = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const STAR = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" fill="currentColor"/></svg>';

  function row(r, sub, extra){
    const img = r && r.image ? `<img class="hmImg" src="${esc(r.image)}" alt="" loading="lazy">` : `<span class="hmImg" aria-hidden="true"></span>`;
    return `<li class="hmRow"><a class="hmLink pressable" href="${esc(r.id)}">${img}<span class="hmText"><span class="hmTitle">${esc(r.title)}</span><span class="hmSub">${sub}</span></span>${extra ? "" : CHEV}</a>${extra || ""}</li>`;
  }
  function render(){
    const fr = U.fridge ? U.fridge.get() : {};
    const fItems = Object.entries(fr).filter(([, e])=> e && e.portions > 0).sort((a, b)=> U.fridge.left(a[1]) - U.fridge.left(b[1]));
    const notes = read("kochbuch.notes", {}) || {}, stats = read("kochbuch.stats", {}) || {};
    const again = Object.keys(notes).filter((id)=> byId.has(id) && (notes[id]?.rating || 0) >= 4 && stats[id]?.lastCooked && Date.now() - Date.parse(stats[id].lastCooked) > 60 * 864e5 && !fr[id])
      .sort((a, b)=> (notes[b].rating - notes[a].rating) || (Date.parse(stats[a].lastCooked) - Date.parse(stats[b].lastCooked))).slice(0, 3);
    let html = "";
    if(fItems.length){
      const urgent = fItems.some(([, e])=> U.fridge.left(e) <= 0);
      html += `<div class="homeSectionHead"><h2 class="homeSectionTitle">${urgent ? "Heute noch essen" : "Im Kühlschrank"}</h2></div><ul class="hmList">` + fItems.map(([id, e])=>{
        const r = byId.get(id) || { id, title: e.title || "Reste" };
        const n = Number(e.portions) || 1;
        const sub = `${n} ${n === 1 ? "Portion" : "Portionen"} · ${esc(U.fridge.label(e))}`;
        return row(r, sub, `<button class="hmEat pressable" type="button" data-eat="${esc(id)}">Gegessen</button>`);
      }).join("") + `</ul>`;
    }
    if(again.length){
      html += `<div class="homeSectionHead"><h2 class="homeSectionTitle">Nochmal kochen?</h2></div><ul class="hmList">` + again.map((id)=> row(byId.get(id), `${STAR} ${notes[id].rating} · zuletzt ${ago(stats[id].lastCooked)}`)).join("") + `</ul>`;
    }
    host.innerHTML = html; host.hidden = !html;
  }
  host.addEventListener("click", (ev)=>{
    const b = ev.target.closest("[data-eat]"); if(!b) return;
    const id = b.dataset.eat, before = U.fridge.get()[id];
    U.fridge.remove(id);
    window.KOCHBUCH_UI?.toast?.("Aus dem Kühlschrank genommen", { label: "Rückgängig", run: ()=>{ const f = U.fridge.get(); f[id] = before; U.fridge.set(f); } });
  });
  render();
  window.addEventListener("kochbuch:fridge", render);
  window.addEventListener("kochbuch:synced", render);
  document.addEventListener("visibilitychange", ()=>{ if(!document.hidden) render(); });
})();
