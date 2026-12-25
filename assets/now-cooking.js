// „Kochen läuft“-Kapsel über der unteren Leiste (wie der Mini-Player in Apple Music).
// Erscheint auf jeder Seite, solange ein Kochmodus-Fortschritt (kochbuch.ui.cooking, 12 Std) oder ein Timer läuft.
// Antippen öffnet den Kochmodus beim gespeicherten Schritt; ✕ blendet den Fortschritt aus (Timer laufen weiter).
(function(){
  const COOK_KEY = "kochbuch.ui.cooking";
  const T = window.KOCHBUCH_TIMER;
  const esc = (x)=>String(x ?? "").replace(/[&<>"']/g, m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]));
  let cookOpen = false;
  const CLOCK = '<svg class="ico nowCookingClock" viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 15.5a6.5 6.5 0 0 0 13 0c0-4.5-3-9-6.5-9s-6.5 4.5-6.5 9z"/><path d="M12 6.5V4M10.5 4h3"/><path d="M12 15l2.5-2"/></g></svg>';

  function cooking(){
    try{
      const c = JSON.parse(localStorage.getItem(COOK_KEY) || "null");
      // pausiert (Kochmodus über mehrere Tage): bis zur Startzeit von Teil 2 keine Kapsel – die Startseite zeigt „Teil 2 …“
      if(c && c.until && Date.now() < c.until) return null;
      return c && c.id && c.total && (Date.now() - c.t < 12 * 3600e3 || (c.until && Date.now() < c.until + 12 * 3600e3)) ? c : null;
    }catch{ return null; }
  }

  const bar = document.createElement("div");
  bar.className = "nowCooking";
  bar.hidden = true;
  bar.innerHTML = `
    <a class="nowCookingMain pressable" href="#">
      <img decoding="async" class="nowCookingImg" alt="" hidden>
      <span class="nowCookingEgg" aria-hidden="true" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 15.5a6.5 6.5 0 0 0 13 0c0-4.5-3-9-6.5-9s-6.5 4.5-6.5 9z"/><path d="M12 6.5V4M10.5 4h3"/><path d="M12 15l2.5-2"/></svg></span>
      <span class="nowCookingText"><span class="nowCookingTitle"></span><span class="nowCookingSub"></span></span>
    </a>
    <a class="nowCookingPlay pressable" href="#" aria-label="Kochmodus öffnen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13a1 1 0 001.5.9l10-6.5a1 1 0 000-1.7l-10-6.5A1 1 0 008 5.5z" fill="currentColor"/></svg></a>
    <button class="nowCookingClose pressable" type="button" aria-label="Ausblenden"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
    <span class="nowCookingBar"><span></span></span>`;
  const $ = (s)=>bar.querySelector(s);
  // Foto lädt nicht (gelöscht, offline) → Eieruhr-Kachel statt des Symbols für ein kaputtes Bild
  $(".nowCookingImg").addEventListener("error", ()=>{ $(".nowCookingImg").hidden = true; $(".nowCookingEgg").hidden = false; });

  let target = "";
  // Abschnitt 61 (Dez. 2026): Kapsel gleitet von unten herein und beim Ausblenden wieder hinunter (Standard-Look)
  let outTimer = 0;
  function slide(show){
    const h = document.documentElement;
    const calm = h.classList.contains("skin") || h.classList.contains("retro") || matchMedia("(prefers-reduced-motion: reduce)").matches;
    const visible = !bar.hidden && !bar.classList.contains("ncOut");
    if(show === visible) return;
    clearTimeout(outTimer);
    if(show){ bar.classList.remove("ncOut"); bar.hidden = false; if(!calm && seen){ bar.classList.remove("ncIn"); void bar.offsetWidth; bar.classList.add("ncIn"); } return; }
    if(calm || bar.hidden || !seen){ bar.hidden = true; return; }   // beim Seitenaufbau nicht sichtbar hinausgleiten
    bar.classList.remove("ncIn"); bar.classList.add("ncOut");
    outTimer = setTimeout(()=>{ bar.hidden = true; bar.classList.remove("ncOut"); }, 220);
  }
  let seen = false; setTimeout(()=>{ seen = true; }, 600);   // beim Seitenaufbau steht sie einfach da
  function render(){
    const c = cooking();
    const timers = T ? T.list() : [];
    // Auf der Seite des Rezepts selbst steht „Kochen“ direkt unter dem Foto – dort verdeckt die Kapsel nur Inhalt
    // (außer es läuft ein Timer, dessen Restzeit sie zeigt).
    const here = c && !timers.length && (window.RECIPE_DATA && window.RECIPE_DATA.id === c.id);
    const show = !cookOpen && !here && (c || timers.length);
    // „Weiterkochen“ bzw. Timer-Karte der Startseite im Bild → Kapsel gleitet hinaus (vorher display:none, sprang weg)
    slide(!!show && !away());
    document.body.classList.toggle("hasNowCooking", !!show);
    if(!show) return;

    const next = timers.slice().sort((a,b)=>a.left - b.left)[0];
    const done = timers.some(t=>t.done);
    const title = c ? c.title : (next.title || next.label);
    target = c ? c.id + "?kochen=1" : (next.url || "");
    const parts = [];
    // Restzeit und Uhrzeit, zu der der Timer fertig ist (gleiche Schreibweise wie die Timer-Karte auf der Startseite)
    const endAt = next ? new Date(next.end).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) : "";
    // Restzeit wird nie gekürzt (.ncTime), Endzeit und „(+n)“ weichen zuerst, wenn es eng wird (.ncRest)
    if(next) parts.push(done ? "Timer abgelaufen" : `<span class="ncTime">${CLOCK}${esc(T.fmt(next.left))}</span><span class="ncRest"> · bis ${endAt}${timers.length > 1 ? ` (+${timers.length - 1})` : ""}</span>`);
    if(c) parts.push(c.prep ? "Vorbereiten" : `Schritt ${c.step + 1} von ${c.total}`);

    $(".nowCookingTitle").textContent = title || "Kochen";
    $(".nowCookingSub").innerHTML = parts.map((x, i)=> i ? `<span class="ncRest"> · ${x}</span>` : (x.startsWith("<span") ? x : `<span class="ncTime">${x}</span>`)).join("");
    bar.classList.toggle("isDone", done);
    const img = $(".nowCookingImg");
    // Foto: Kochmodus, sonst das des Timers; fehlt beides, eine Kachel mit Eieruhr statt einer Lücke
    const pic = (c && c.image) || (next && next.image) || "";
    if(pic){ if(img.getAttribute("src") !== pic) img.src = pic; img.hidden = false; }
    else img.hidden = true;
    $(".nowCookingEgg").hidden = !!pic;
    $(".nowCookingBar span").style.transform = `scaleX(${c ? (c.step + 1) / c.total : 0})`;
    $(".nowCookingClose").hidden = !c;
    bar.querySelectorAll("a").forEach(a=> a.href = target || "#");
  }

  function open(e){
    // Auf der Seite des Rezepts direkt den Kochmodus öffnen statt neu zu laden
    const here = target && target.split("?")[0] === location.pathname;
    if(here && typeof window.KOCHBUCH_OPENCOOK === "function"){ e.preventDefault(); window.KOCHBUCH_OPENCOOK(); }
    else if(!target){ e.preventDefault(); }
  }
  bar.querySelectorAll("a").forEach(a=> a.addEventListener("click", open));
  // Langer Druck auf die Kapsel = laufender Timer +1 Min (Dez. 2026, 50er-Liste Nr. 20); der nächste ablaufende zuerst
  (function(){
    let hold = 0, sx = 0, sy = 0, fired = false;
    const cancel = ()=>{ clearTimeout(hold); hold = 0; };
    bar.addEventListener("pointerdown", (e)=>{
      if(e.target.closest(".nowCookingClose")) return;
      fired = false; sx = e.clientX; sy = e.clientY; cancel();
      hold = setTimeout(()=>{
        const next = (T ? T.list() : []).filter((t)=> !t.done).sort((a, b)=> a.left - b.left)[0]; if(!next) return;
        fired = true; T.addTime(next.id, 60);
        window.KOCHBUCH_UI?.haptic?.("light"); window.KOCHBUCH_UI?.pop?.(bar.querySelector(".nowCookingSub") || bar);
        window.KOCHBUCH_UI?.toast?.(`${next.label || "Timer"} +1 Min`);
      }, 550);
    });
    bar.addEventListener("pointermove", (e)=>{ if(Math.hypot(e.clientX - sx, e.clientY - sy) > 8) cancel(); });
    ["pointerup", "pointercancel", "pointerleave"].forEach((n)=> bar.addEventListener(n, cancel));
    bar.addEventListener("click", (e)=>{ if(fired){ e.preventDefault(); e.stopPropagation(); fired = false; } }, true);
    bar.addEventListener("contextmenu", (e)=>{ if(fired || hold) e.preventDefault(); });
  })();
  // F40 (Dez. 2026): Kapsel nach oben wischen = Kochmodus öffnen (wie der Mini-Player in Apple Music)
  (function(){
    let sy = 0, sx = 0, on = false;
    bar.addEventListener("touchstart", (e)=>{ if(e.target.closest(".nowCookingClose") || e.touches.length !== 1) return; on = true; sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    bar.addEventListener("touchend", (e)=>{
      if(!on) return; on = false;
      const t = e.changedTouches[0], dy = t.clientY - sy, dx = t.clientX - sx;
      if(dy > -36 || Math.abs(dx) > Math.abs(dy)) return;
      const a = bar.querySelector("a[href]"); if(!a || !target) return;
      window.KOCHBUCH_UI?.haptic?.("light");
      const ev = new MouseEvent("click", { bubbles: true, cancelable: true }); if(a.dispatchEvent(ev)) location.href = a.href;
    }, { passive: true });
  })();
  $(".nowCookingClose").addEventListener("click", ()=>{
    try{ const c = JSON.parse(localStorage.getItem(COOK_KEY) || "null"); if(c && c.until) fetch("/api/reminders", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ cook: null }) }).catch(()=>{}); }catch{}
    try{ localStorage.removeItem(COOK_KEY); }catch{}
    render();
  });

  const away = ()=>{ const b = document.body.classList; return b.contains("continueVisible") || b.contains("homeTimerVisible"); };
  let wasAway = false;
  new MutationObserver(()=>{ const a = away(); if(a !== wasAway){ wasAway = a; render(); } })
    .observe(document.body, { attributes: true, attributeFilter: ["class"] });
  window.addEventListener("kochbuch:cookmode", (e)=>{ cookOpen = !!(e.detail && e.detail.open); render(); });
  window.addEventListener("kochbuch:cooking", render);
  window.addEventListener("storage", (e)=>{ if(e.key === COOK_KEY) render(); });
  window.addEventListener("pageshow", render);

  function init(){
    document.body.appendChild(bar);
    if(T) T.onChange(render); else render();
  }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
