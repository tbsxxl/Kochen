// Schnell-Timer ohne Rezept (Dez. 2026): „Mehr“ → Küche → „Timer“ und Eieruhr-Knopf auf der Startseite ([data-quick-timer]).
// Vorlagen antippen = sofort starten; eigener Timer mit Name + Minuten, auf Wunsch als Vorlage gemerkt (kochbuch.ui.quickTimers, pro Gerät).
// Läuft über KOCHBUCH_TIMER.start() wie jeder Kochtimer: Hinweis, Mitteilung, Abgleich mit den anderen Geräten.
(()=>{
  "use strict";
  const $ = (s)=> document.getElementById(s);
  const sheet = $("quickTimerSheet"), overlay = $("quickTimerOverlay"), grid = $("quickTimerPresets");
  if(!sheet || !grid) return;
  const KEY = "kochbuch.ui.quickTimers";
  const BASE0 = [["Eier weich", 6], ["Eier wachsweich", 8], ["Eier hart", 10], ["Nudeln", 10], ["Reis", 15], ["Kartoffeln", 20], ["Ofen", 25], ["Teig ruhen", 30]];
  // mit Heißluftfritteuse (Mehr → Einstellungen) zusätzlich ihre häufigsten Zeiten
  const AF = [["Pommes (Heißluft)", 18], ["Brötchen aufbacken (Heißluft)", 4]];
  const afOn = ()=>{ try{ return localStorage.getItem("kochbuch.ui.airfryer") === "1"; }catch{ return false; } };
  const esc = (t)=> String(t).replace(/[&<>"]/g, (c)=> ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const own = ()=>{ try{ const v = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(v) ? v.filter((x)=> Array.isArray(x) && x[0] && x[1] > 0) : []; }catch{ return []; } };
  function render(){
    const mine = own();
    grid.innerHTML = [...mine.map((x)=> [...x, 1]), ...BASE0, ...(afOn() ? AF : [])].map(([name, min, isOwn])=>
      `<span class="qtCell"><button type="button" class="qtPreset pressable" data-min="${min}" data-name="${esc(name)}"><span class="qtMinBig">${min}</span><span class="qtUnit">Min</span><span class="qtLabel">${esc(name)}</span></button>${isOwn ? `<button type="button" class="qtDel" data-del="${esc(name)}" aria-label="Vorlage ${esc(name)} löschen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>` : ""}</span>`).join("");
  }
  function open(){
    document.getElementById("sheetOverlay")?.classList.contains("open") && document.getElementById("sheetOverlay").click();   // „Mehr“ schließen
    render();
    overlay.classList.add("open"); sheet.classList.add("open"); sheet.setAttribute("aria-hidden", "false"); document.body.classList.add("noScroll");
  }
  function close(){ overlay.classList.remove("open"); sheet.classList.remove("open"); sheet.setAttribute("aria-hidden", "true"); if(!document.querySelector(".sheet.open")) document.body.classList.remove("noScroll"); }
  function go(name, min){
    const T = window.KOCHBUCH_TIMER;
    if(!T || !(min > 0)) return;
    T.start(Math.round(min * 60), name, { title: name, url: "", image: "" });
    close();
    window.KOCHBUCH_UI?.toast?.(`${name}: ${min} Min laufen`);
    try{ window.KOCHBUCH_UI?.haptic?.("success"); }catch{}
  }
  document.addEventListener("click", (e)=>{ if(e.target.closest("[data-quick-timer], #quickTimerRow")) open(); });
  overlay?.addEventListener("click", close);
  $("quickTimerClose")?.addEventListener("click", close);
  grid.addEventListener("click", (e)=>{
    const d = e.target.closest("[data-del]");
    if(d){ try{ localStorage.setItem(KEY, JSON.stringify(own().filter((x)=> x[0] !== d.dataset.del))); }catch{} render(); return; }
    const b = e.target.closest("[data-min]"); if(b) go(b.dataset.name, Number(b.dataset.min));
  });
  $("quickTimerGo")?.addEventListener("click", ()=>{
    const min = Number(String($("quickTimerMin").value).replace(",", "."));
    if(!(min > 0 && min <= 600)){ $("quickTimerMin").focus(); window.KOCHBUCH_UI?.toast?.("Bitte die Minuten eintragen."); return; }
    const name = $("quickTimerName").value.trim() || `${min} Min`;
    if($("quickTimerKeep").checked){ try{ localStorage.setItem(KEY, JSON.stringify([[name, min], ...own().filter((x)=> x[0] !== name)].slice(0, 8))); }catch{} }
    $("quickTimerName").value = ""; $("quickTimerMin").value = ""; $("quickTimerKeep").checked = false;
    go(name, min);
  });
})();
