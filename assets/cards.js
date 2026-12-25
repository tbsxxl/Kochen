// Rezeptkarten, die per JavaScript entstehen (Startseite). Gleiches Markup wie _includes/recipe-card.html,
// inkl. Kühltruhen-Markierung, Bewertung und Favoriten-Herz (befüllt von updateFavBadges in utils.js).
(function(){
  const esc = (s)=>String(s??"").replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
  const SVG_CLOCK = '<svg viewBox="0 0 24 24"><use href="#i-egg"/></svg>';
  const SVG_PEOPLE = '<svg viewBox="0 0 24 24"><use href="#i-people"/></svg>';
  const SVG_ICE = '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-ice"/></svg>';

  function metaLine(r){
    return (r.time ? `<span class="metaItem"><span class="metaIcon" aria-hidden="true">${SVG_CLOCK}</span><span>${esc(String(r.time).replace(/über Nacht (marinieren|einweichen)/, "über Nacht"))}</span></span>` : "")
      + (r.servings ? `<span class="metaItem"><span class="metaIcon" aria-hidden="true">${SVG_PEOPLE}</span><span>${esc(r.servings)}<span class="srOnly"> Portionen</span></span></span>` : "");
  }

  // Hauptzutat als Art (Skin „Bauhaus“: Kantinen-Farbcode), gleiche Regel wie _includes/recipe-card.html
  function kindOf(r){
    const cats = [r.category, ...(r.categories || [])];
    const tags = (r.tags || []).join(" ").toLowerCase();
    if (cats.includes("Fisch")) return "fisch";
    if (["Hähnchen","Rind","Hackfleisch","Schwein","Ente"].some(c => cats.includes(c))) return "fleisch";
    if (cats.includes("Vegetarisch") || /vegetarisch|vegan/.test(tags)) return "veg";
    return "";
  }

  // Ernährung: vegan (Tag) / vegetarisch – gleiche Regel wie _includes/recipe-card.html
  const SVG_LEAF = '<svg viewBox="0 0 24 24"><use href="#i-leaf"/></svg>';
  function dietOf(r){ if(kindOf(r) !== "veg") return ""; return /\bvegan\b/.test((r.tags || []).join(" ").toLowerCase()) ? "vegan" : "vegetarisch"; }
  function dietBadge(r){ const d = dietOf(r); return d ? `<span class="metaItem metaDiet" data-diet="${d}"><span class="metaIcon" aria-hidden="true">${SVG_LEAF}</span><span>${d === "vegan" ? "Vegan" : "Vegetarisch"}</span></span>` : ""; }

  // Hauptzutat genauer (Skin „Nordwall“: Wappen je Zutat), gleiche Regel wie _includes/recipe-card.html
  function proteinOf(r){
    const cats = [r.category, ...(r.categories || [])];
    const map = [["Fisch","fisch"],["Rind","rind"],["Hackfleisch","hack"],["Schwein","schwein"],["Hähnchen","haehnchen"],["Ente","ente"]];
    for (const [c, v] of map) if (cats.includes(c)) return v;
    return kindOf(r) === "veg" ? "veg" : "";
  }

  // Aufwand (Skin „Zwei Städte“: Aufkleber „oben“ = Wochenendprojekt, „unten“ = schnell), gleiche Regel wie recipe-card.html
  function levelOf(r){
    const cats = [r.category, ...(r.categories || [])];
    return cats.includes("Wochenendprojekt") ? "oben" : cats.includes("Schnell") ? "unten" : "";
  }

  // opts: { hCard: Karte in waagerechter Leiste, fav: Herz gleich gefüllt zeigen, meta: eigener Metatext (HTML) }
  function recipeCard(r, opts = {}){
    const id = r.id || r.url || "";
    const img = r.image ? `
      <div class="rcImg"${r.ph ? ` style="--ph:${esc(r.ph)}"` : ""}>
        <picture>${r.avif ? `<source type="image/avif" srcset="${esc(r.avif)}" sizes="(min-width:900px) 300px, (min-width:640px) 44vw, 78vw">` : ""}<img src="${esc(r.image)}" srcset="${esc(r.srcset||"")}" sizes="(min-width:900px) 300px, (min-width:640px) 44vw, 78vw" alt="" loading="lazy" decoding="async"></picture>
        <span class="freezerFlag" data-freezer-badge data-recipe-id="${esc(id)}" hidden title="In der Kühltruhe">${SVG_ICE}<span data-count></span></span>
      </div>` : `
      <div class="rcImg rcImgEmpty" aria-hidden="true"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-pot"/></svg><span class="freezerFlag" data-freezer-badge data-recipe-id="${esc(id)}" hidden title="In der Kühltruhe">${SVG_ICE}<span data-count></span></span></div>`;
    return `
      <a class="linkCard${opts.hCard ? " hCard homeFavCard" : ""}" href="${esc(r.url || id)}">
        <div class="card recipeCard cardHover"${kindOf(r) ? ` data-kind="${kindOf(r)}"` : ""}${proteinOf(r) ? ` data-protein="${proteinOf(r)}"` : ""}${levelOf(r) ? ` data-level="${levelOf(r)}"` : ""}>
          ${img}
          <div class="rcBody">
            <${opts.hLevel || "h2"} class="recipeTitle"${r.lang ? ` lang="${esc(r.lang)}"` : ""}>${esc(r.title)}</${opts.hLevel || "h2"}>
            <div class="recipeMeta">${opts.meta != null ? opts.meta : metaLine(r) + dietBadge(r)}<span class="metaRating" data-rating-badge data-recipe-id="${esc(id)}" hidden></span><span class="favBadge rcFavBadge metaFav${opts.fav ? " isFav" : ""}" data-fav-badge data-recipe-id="${esc(id)}" aria-label="Favorit"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-heart"/></svg></span></div>
          </div>
        </div>
      </a>`;
  }

  window.KOCHBUCH_CARDS = { recipeCard, metaLine, esc, SVG_ICE };
})();
