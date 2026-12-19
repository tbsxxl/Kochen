// Vorrat mit Mengen (Dez. 2026, 100er-Liste D36) auf /gewuerzschrank/: „Reis 2 kg“ eintragen, Menge ändern, entfernen.
// Daten und Verrechnung in KOCHBUCH_UTILS.pantry (utils.js): „Zur Liste“ kauft nur, was fehlt; „Gekocht“ zieht ab.
(()=>{
  "use strict";
  const U = window.KOCHBUCH_UTILS, UI = window.KOCHBUCH_UI || {};
  const list = document.getElementById("pantryList"), input = document.getElementById("pantryInput"), addBtn = document.getElementById("pantryAddBtn");
  if(!U || !U.pantry || !list) return;
  const esc = (t)=> String(t ?? "").replace(/[&<>"]/g, (c)=> ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const fmt = (e)=> e.qty == null ? "da" : `${U.roundSmart(Number(e.qty), e.unit)} ${e.unit || ""}`.trim();

  function render(){
    const p = U.pantry.get(), keys = Object.keys(p).sort((a, b)=> String(p[a].item).localeCompare(String(p[b].item), "de"));
    list.hidden = !keys.length;
    list.innerHTML = keys.map((k)=>{
      const e = p[k], empty = e.qty != null && Number(e.qty) <= 0;
      return `<div class="uRow pantryRow${empty ? " isEmpty" : ""}" data-k="${esc(k)}">
        <div class="uMain"><div class="uTitle">${esc(e.item)}</div>${empty ? `<div class="uSub">aufgebraucht</div>` : ""}</div>
        <button type="button" class="pantryQty pressable" data-edit aria-label="Menge von ${esc(e.item)} ändern, jetzt ${esc(fmt(e))}">${esc(fmt(e))}</button>
        <button type="button" class="navIconBtn pressable pantryDel" data-del aria-label="${esc(e.item)} aus dem Vorrat nehmen"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
      </div>`;
    }).join("");
  }
  function add(){
    const r = U.pantry.parse(input?.value || ""); if(!r || !r.item) return;
    U.pantry.add(r.item, r.qty, r.unit); input.value = ""; render();
    try{ UI.haptic?.("light"); }catch{}
  }
  list.addEventListener("click", (e)=>{
    const row = e.target.closest(".pantryRow"); if(!row) return;
    const k = row.dataset.k, p = U.pantry.get(), cur = p[k]; if(!cur) return;
    if(e.target.closest("[data-del]")){
      U.pantry.remove(k); render();
      UI.toast?.(`${cur.item} entfernt`, { label: "Rückgängig", run: ()=>{ const q = U.pantry.get(); q[k] = cur; U.pantry.set(q); render(); } });
      return;
    }
    if(e.target.closest("[data-edit]")){
      const v = prompt(`Wie viel ${cur.item} hast du?`, cur.qty == null ? "" : `${U.roundSmart(Number(cur.qty), cur.unit)} ${cur.unit || ""}`.trim());
      if(v == null) return;
      const r = U.pantry.parse(`${v} ${cur.item}`);
      const q = U.pantry.get(); q[k] = { ...cur, qty: r && r.qty != null ? r.qty : null, unit: r && r.qty != null ? (r.unit || cur.unit) : cur.unit, u: Date.now() };
      U.pantry.set(q); render();
    }
  });
  input?.addEventListener("keydown", (e)=>{ if(e.key === "Enter") add(); });
  addBtn?.addEventListener("click", add);
  window.addEventListener("kochbuch:synced", render);
  window.addEventListener("kochbuch:pantry", render);
  render();
})();
