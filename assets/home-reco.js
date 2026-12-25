(function(){
  const forYouHost = document.querySelector("#forYouRow");
  const recentHost = document.querySelector("#recentRow");
  const recentSection = document.querySelector("#recentSection");
  const freezerHost = document.querySelector("#freezerList");
  const freezerSection = document.querySelector("#freezerSection");
  const dataEl = document.querySelector("#allRecipesJson");
  if(!forYouHost || !dataEl) return;

  let recipes = [];
  try{ recipes = (window.KOCHBUCH_RD || (window.KOCHBUCH_RD = JSON.parse(dataEl.textContent || "[]"))).slice(); /* Opt-50 Nr. 9: einmal lesen, Startseiten-Skripte teilen */ }catch{}
  if(!Array.isArray(recipes) || !recipes.length){
    forYouHost.innerHTML = '<div class="card cardPad sub">Keine Rezepte gefunden.</div>';
    return;
  }

  function getStats(){ try{ return JSON.parse(localStorage.getItem("kochbuch.stats") || "{}"); }catch{ return {}; } }
  function getFreezer(){ try{ return JSON.parse(localStorage.getItem("kochbuch.freezer") || "{}"); }catch{ return {}; } }
  function esc(s){ return String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m])); }

  const stats = getStats();
  const freezer = getFreezer();
  const now = Date.now();
  const DAY = 24*60*60*1000;

  const SVG_CLOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 15.5a6.5 6.5 0 0 0 13 0c0-4.5-3-9-6.5-9s-6.5 4.5-6.5 9z"/><path d="M12 6.5V4M10.5 4h3"/><path d="M12 15l2.5-2"/></svg>';
  const SVG_PEOPLE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>';
  const SVG_ICE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="2" x2="12" y2="22"/><line x1="2" y1="12" x2="22" y2="12"/><polyline points="6 6 12 2 18 6"/><polyline points="6 18 12 22 18 18"/><polyline points="2 8 6 12 2 16"/><polyline points="22 8 18 12 22 16"/></svg>';

  const enriched = recipes.map(r=>{
    const e = stats[r.id] || {};
    const last = e.lastCooked ? Date.parse(e.lastCooked) : null;
    const daysSince = (last && !isNaN(last)) ? Math.floor((now - last)/DAY) : null;
    return {
      ...r,
      cookedCount: Number(e.cookedCount || 0),
      favorite: !!e.favorite,
      lastCooked: e.lastCooked || null,
      lastCookedTs: last,
      daysSince,
      inFreezer: !!freezer[r.id],
      freezerPortions: freezer[r.id]?.portions || 0
    };
  });

  function score(r){
    const days = (r.daysSince === null) ? 3650 : r.daysSince;
    const recency = Math.min(days, 3650) * 2.5;
    const freq = Math.min(r.cookedCount || 0, 30) * 8;
    return recency + freq;
  }

  function metaLine(r){
    const parts = [];
    if(r.time) parts.push(`<span class="metaItem"><span class="metaIcon" aria-hidden="true">${SVG_CLOCK}</span><span>${esc(r.time)}</span></span>`);
    if(r.servings) parts.push(`<span class="metaItem"><span class="metaIcon" aria-hidden="true">${SVG_PEOPLE}</span><span>${esc(r.servings)}</span></span>`);
    return parts.join('');
  }

  const C = window.KOCHBUCH_CARDS;
  function miniCard(r, opts){
    const meta = (opts && opts.ago && r.daysSince !== null)
      ? `<span class="metaItem">${r.daysSince >= 60 ? `vor ${Math.round(r.daysSince/30)} Monaten` : `vor ${r.daysSince} Tagen`}</span>`
      : null;
    return C.recipeCard(r, { hCard: true, hLevel: 'h3', fav: !!(opts && opts.favState && r.favorite), meta });
  }

  function freezerRow(r){
    const meta = metaLine(r);
    const portions = Number(r.freezerPortions || 0);
    return `
      <a class="linkCard" href="${esc(r.id)}">
        <div class="card cardPad freezerRow cardHover">
          <div style="min-width:0;flex:1">
            <div class="freezerRowTitle">${esc(r.title)}</div>
            ${meta ? `<div class="recipeMeta" style="margin-top:4px">${meta}</div>` : ''}
          </div>
          <span class="freezerBadge">
            <span class="metaIcon" aria-hidden="true">${SVG_ICE}</span>
            <span>${portions}</span>
          </span>
        </div>
      </a>`;
  }

  // Für dich: keine Favoriten (haben eigene Zeile)
  const forYou = enriched
    .filter(r => !r.favorite)
    .sort((a,b) => score(b) - score(a))
    .slice(0, 6);

  forYouHost.innerHTML = forYou.length
    ? forYou.map(r => miniCard(r)).join("")
    : '<div class="sub" style="padding:8px 2px;font-size:14px">Koche mehr Rezepte, um Empfehlungen zu sehen.</div>';

  // Zuletzt gekocht: nach lastCooked absteigend
  if(recentHost && recentSection){
    const recent = enriched
      .filter(r => r.lastCookedTs)
      .sort((a,b) => b.lastCookedTs - a.lastCookedTs)
      .slice(0, 6);
    if(recent.length){
      recentSection.hidden = false;
      recentHost.innerHTML = recent.map(r => miniCard(r, {favState:true})).join("");
    } else {
      recentSection.hidden = true;
    }
  }

  // Lange nicht gekocht: schon mal gekocht, aber seit mindestens 30 Tagen nicht mehr
  const longAgoHost = document.querySelector("#longAgoRow");
  const longAgoSection = document.querySelector("#longAgoSection");
  if(longAgoHost && longAgoSection){
    const longAgo = enriched
      .filter(r => r.daysSince !== null && r.daysSince >= 30)
      .sort((a,b) => (b.cookedCount - a.cookedCount) || (b.daysSince - a.daysSince))
      .slice(0, 6);
    longAgoSection.hidden = !longAgo.length;
    if(longAgo.length){
      longAgoHost.innerHTML = longAgo.map(r => miniCard(r, {favState:true, ago:true})).join("");
    }
  }

  // Kühltruhe
  const freezerPicks = enriched.filter(x => x.inFreezer).slice(0, 6);
  if(freezerHost && freezerSection){
    if(freezerPicks.length){
      freezerSection.hidden = false;
      freezerHost.innerHTML = freezerPicks.map(freezerRow).join("");
    } else {
      freezerSection.hidden = true;
    }
  }

  if(typeof window.updateFavBadges === "function") window.updateFavBadges();
})();
