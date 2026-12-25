// Rezeptkarten: Wischen und langer Druck (Dez. 2026, 50er-Liste Nr. 14 + 15; nur Standard-Look)
//   • Rezeptliste (#recipeGrid): nach rechts wischen = Favorit an/aus, nach links = Zutaten auf die Einkaufsliste (wie Mails in iOS).
//   • Überall, wo Rezeptkarten stehen: lange drücken = Schnellmenü mit großem Foto (Favorit, Heute/Morgen planen, Zur Liste, Teilen).
// Zutaten kommen aus /assets/recipes-min.json (q = [Menge, Einheit, Zutat]) in Originalportionen.
(()=>{
  "use strict";
  const U = window.KOCHBUCH_UTILS, UI = window.KOCHBUCH_UI || {};
  if(!U) return;
  const R = document.documentElement;
  const std = ()=> !R.classList.contains("skin") && !R.classList.contains("retro");
  const reduce = ()=> matchMedia("(prefers-reduced-motion: reduce)").matches;
  const esc = (t)=> String(t ?? "").replace(/[&<>"']/g, (c)=> ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const STATS = "kochbuch.stats";
  const getStats = ()=>{ try{ return JSON.parse(localStorage.getItem(STATS) || "{}") || {}; }catch{ return {}; } };
  const isFav = (id)=> !!(getStats()[id] || {}).favorite;
  function toggleFav(id){
    const all = getStats(), e = all[id] || { cookedCount: 0, lastCooked: null, history: [], favorite: false };
    e.favorite = !e.favorite; if(e.favorite) e.favoriteAt = new Date().toISOString();
    all[id] = e; try{ localStorage.setItem(STATS, JSON.stringify(all)); }catch{}
    window.updateFavBadges?.(); dispatchEvent(new Event("kochbuch:stats"));
    UI.haptic?.("light");
    // Herz füllt sich von unten (Dez. 2026, 50er-Liste Nr. 30)
    if(e.favorite && !reduce()) document.querySelectorAll(`[data-fav-badge][data-recipe-id="${CSS.escape(id)}"] svg`).forEach((s)=>{
      s.animate?.([{ clipPath: "inset(100% 0 0 0)", transform: "scale(.9)" }, { clipPath: "inset(0 0 0 0)", transform: "scale(1.08)", offset: .7 }, { clipPath: "inset(0 0 0 0)", transform: "none" }], { duration: 420, easing: "cubic-bezier(.23,1,.32,1)" });
    });
    return e.favorite;
  }
  let idx = null;
  const index = ()=> idx || (idx = (window.KOCHBUCH_MINP || (window.KOCHBUCH_MINP = fetch("/assets/recipes-min.json").then((r)=> r.ok ? r.json() : Promise.reject(r.status)))).catch(()=> ({})));
  async function toList(id, title){
    const m = (await index())[id];
    const ings = m && Array.isArray(m.q) ? m.q.filter((q)=> q && q[2]).map((q)=> ({ qty: q[0] ?? "", unit: q[1] || "", item: q[2] })) : [];
    if(!ings.length){ UI.toast?.("Zutaten gerade nicht verfügbar"); return; }
    U.mergeIntoShopping(ings, title || "");
    UI.toast?.(`${title || "Zutaten"} auf der Einkaufsliste`, { label: "Liste öffnen", run: ()=>{ location.href = "/shopping/"; } });
  }
  function planFor(id, offset, title){
    const k = U.plan.key(new Date(Date.now() + offset * 864e5));
    U.plan.add(k, id);
    UI.toast?.(`${title} ${offset ? "für morgen" : "für heute"} geplant`, { label: "Wochenplan", run: ()=>{ location.href = "/wochenplan/"; } });
  }
  function cardInfo(link){
    const url = new URL(link.href, location.href);
    const img = link.querySelector(".rcImg img");
    return { id: url.pathname, title: (link.querySelector(".recipeTitle")?.textContent || "").trim(), img: img ? (img.currentSrc || img.src) : "", sub: (link.querySelector(".recipeSubtitle, .rcSub")?.textContent || "").trim() };
  }

  // ---------- Schnellmenü ----------
  let menu = null, lastFocus = null;
  function closeMenu(){
    if(!menu) return;
    const m = menu; menu = null;
    m.classList.remove("open");
    setTimeout(()=> m.remove(), reduce() ? 0 : 220);
    lastFocus?.focus?.({ preventScroll: true });
  }
  function openMenu(link){
    const c = cardInfo(link); if(!c.id) return;
    lastFocus = link;
    const fav = isFav(c.id);
    const el = document.createElement("div");
    el.className = "cardMenu"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", c.title);
    el.innerHTML = `<div class="cmBack" data-cm="close"></div>
      <div class="cmPanel">
        ${c.img ? `<div class="cmPhoto"><img decoding="async" src="${esc(c.img)}" alt=""></div>` : ""}
        <div class="cmTitle">${esc(c.title)}</div>
        <div class="cmList" role="menu">
          <button type="button" role="menuitem" data-cm="fav">${fav ? "Aus Favoriten entfernen" : "Zu Favoriten"}</button>
          <button type="button" role="menuitem" data-cm="today">Für heute planen</button>
          <button type="button" role="menuitem" data-cm="tomorrow">Für morgen planen</button>
          <button type="button" role="menuitem" data-cm="list">Zutaten auf die Liste</button>
          ${navigator.share ? `<button type="button" role="menuitem" data-cm="share">Teilen</button>` : ""}
          <button type="button" role="menuitem" data-cm="open">Öffnen</button>
        </div>
      </div>`;
    document.body.append(el); menu = el;
    requestAnimationFrame(()=> requestAnimationFrame(()=> el.classList.add("open")));
    el.querySelector("[data-cm=fav]")?.focus({ preventScroll: true });
    el.addEventListener("click", (e)=>{
      const b = e.target.closest("[data-cm]"); if(!b) return;
      const a = b.dataset.cm;
      closeMenu();
      if(a === "fav"){ const on = toggleFav(c.id); UI.toast?.(on ? "Zu Favoriten hinzugefügt" : "Aus Favoriten entfernt"); }
      if(a === "today") planFor(c.id, 0, c.title);
      if(a === "tomorrow") planFor(c.id, 1, c.title);
      if(a === "list") toList(c.id, c.title);
      if(a === "share") navigator.share({ title: c.title, url: new URL(c.id, location.origin).href }).catch(()=>{});
      if(a === "open") location.href = c.id;
    });
    el.addEventListener("keydown", (e)=>{
      if(e.key === "Escape"){ e.preventDefault(); closeMenu(); return; }
      if(e.key === "Tab"){ const f = [...el.querySelectorAll("button")]; const i = f.indexOf(document.activeElement);
        if(e.shiftKey && i <= 0){ e.preventDefault(); f[f.length - 1].focus(); } else if(!e.shiftKey && i === f.length - 1){ e.preventDefault(); f[0].focus(); } }
    });
  }

  // ---------- Gesten ----------
  const CARD = "a.linkCard";
  let st = null;   // { link, x, y, t, hold, swipe, dx, mode }
  function reset(){ if(st){ clearTimeout(st.hold); if(st.swipe && st.inner){ st.inner.style.transition = reduce() ? "" : "transform .3s cubic-bezier(.32,.72,0,1)"; st.inner.style.transform = ""; } st.hint?.remove(); } st = null; }
  document.addEventListener("pointerdown", (e)=>{
    if(!std() || e.button > 0) return;
    const link = e.target.closest(CARD); if(!link || !link.querySelector(".recipeCard")) return;
    reset();
    st = { link, x: e.clientX, y: e.clientY, t: performance.now(), dx: 0, swipe: false, fired: false,
      canSwipe: e.pointerType !== "mouse" && !!link.closest("#recipeGrid"), inner: link.querySelector(".recipeCard") };
    st.hold = setTimeout(()=>{ if(!st || st.swipe) return; st.fired = true; UI.haptic?.("medium"); openMenu(link); }, 480);
  }, true);
  document.addEventListener("pointermove", (e)=>{
    if(!st) return;
    const dx = e.clientX - st.x, dy = e.clientY - st.y;
    if(!st.swipe){
      if(Math.hypot(dx, dy) > 8) clearTimeout(st.hold);
      if(st.canSwipe && Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.6){ st.swipe = true; st.inner.style.transition = "none"; }
      else if(Math.abs(dy) > 10){ st = null; return; }
      else return;
    }
    st.dx = dx;
    const lim = Math.min(Math.abs(dx), 140) * Math.sign(dx);
    if(!reduce()) st.inner.style.transform = `translate3d(${lim}px,0,0)`;
    const right = dx > 0, past = Math.abs(dx) > 90;
    if(!st.hint){ st.hint = document.createElement("span"); st.hint.className = "cardSwipeHint"; st.hint.setAttribute("aria-hidden", "true"); st.link.prepend(st.hint); }
    st.hint.dataset.side = right ? "fav" : "list";
    st.hint.textContent = right ? (isFav(cardInfo(st.link).id) ? "Aus Favoriten" : "Favorit") : "Zur Liste";
    st.hint.classList.toggle("go", past);
  }, { passive: true });
  document.addEventListener("pointerup", ()=>{
    if(!st) return;
    clearTimeout(st.hold);
    if(st.swipe){
      const c = cardInfo(st.link), dx = st.dx;
      st.fired = true; const keep = st; reset(); st = { fired: true, link: keep.link };
      if(Math.abs(dx) > 90){
        if(dx > 0){ const on = toggleFav(c.id); UI.toast?.(on ? `${c.title} ist Favorit` : `${c.title} aus Favoriten entfernt`); }
        else toList(c.id, c.title);
      }
      return;
    }
  }, true);
  document.addEventListener("pointercancel", reset, true);
  // nach Wischen/langem Druck nicht zusätzlich das Rezept öffnen
  document.addEventListener("click", (e)=>{
    if(st && st.fired && e.target.closest(CARD)){ e.preventDefault(); e.stopPropagation(); }
    st = null;
  }, true);
  document.addEventListener("contextmenu", (e)=>{ if(std() && e.target.closest(CARD) && e.target.closest(CARD).querySelector(".recipeCard")){ e.preventDefault(); } });
  // Rechtsklick am Rechner öffnet das Menü ebenfalls
  document.addEventListener("contextmenu", (e)=>{ const l = std() && e.target.closest(CARD); if(l && l.querySelector(".recipeCard") && !(st && st.fired)) openMenu(l); });
  // Tastatur: Kontextmenü-Taste bzw. Umschalt+F10 auf einer Karte
  document.addEventListener("keydown", (e)=>{ const l = std() && document.activeElement?.closest?.(CARD); if(l && (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10"))){ e.preventDefault(); openMenu(l); } });
})();
