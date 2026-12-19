---
layout: page
title: Alle Rezepte
permalink: /rezeptindex/
field_include: recipe-search.html
---

<div class="section" style="margin-top:6px">


  {%- assign cat_names = site.data.categories -%}
  {%- assign primaries = site.recipes | map: "category" | uniq -%}
  {%- for c in primaries -%}{%- if c -%}{%- unless cat_names contains c -%}{%- assign cat_names = cat_names | push: c -%}{%- endunless -%}{%- endif -%}{%- endfor -%}

  {%- assign authors = "" | split: "" -%}
  {%- for r in site.recipes -%}{%- assign a = r.author | default: site.owner_name -%}{%- unless authors contains a -%}{%- assign authors = authors | push: a -%}{%- endunless -%}{%- endfor -%}


  <div class="filterBar">
    <div class="filterBarLeft" role="group" aria-label="Filter">
      <button id="catBtn" class="pillToggle" type="button" aria-haspopup="dialog" aria-controls="catSheet">
        <span id="catBtnLabel">Kategorie</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="15" height="15" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
      </button>
      {%- if authors.size > 1 %}
      <button id="personBtn" class="pillToggle" type="button" aria-haspopup="dialog" aria-controls="personSheet">
        <span id="personBtnLabel">Person</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="15" height="15" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
      </button>
      {%- endif %}
      <button id="favToggle" class="pillToggle" type="button" aria-pressed="false" aria-label="Nur Favoriten anzeigen">
        <svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 00-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 00-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 000-7.8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg> <span class="favLabel">Favoriten</span>
      </button>
      <span class="colChips" id="colChips"></span>
      <button class="filterChip" type="button" data-quick="schnell" aria-pressed="false">Schnell</button>
      <button class="filterChip" type="button" data-quick="veg" aria-pressed="false">Vegetarisch</button>
      <button class="filterChip" type="button" data-quick="vegan" aria-pressed="false">Vegan</button>
      <button class="filterChip" type="button" data-quick="saison" aria-pressed="false" hidden>Saison</button>
      <button class="filterChip" type="button" data-quick="heissluft" aria-pressed="false" hidden>Heißluftfritteuse</button>
      <button class="filterChip" type="button" data-quick="protein" aria-pressed="false">Viel Eiweiß</button>
      <button class="filterChip" type="button" data-quick="mild" aria-pressed="false">Mild</button>
      <button class="filterChip" type="button" data-quick="never" aria-pressed="false">Nie gekocht</button>
      <button class="filterChip avoidChip" id="avoidBtn" type="button" aria-haspopup="dialog" aria-controls="avoidSheet"><span id="avoidLabel">Ohne …</span></button>
    </div>
    <div class="sortMenuWrap">
      <button id="sortBtn" class="pillToggle sortToggle" type="button" aria-haspopup="true" aria-expanded="false" aria-label="Sortieren">
        <span class="sortLabel">Sortieren</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="15" height="15"><path d="M8 9l4-4 4 4M8 15l4 4 4-4"/></svg>
      </button>
      <div id="sortMenu" class="sortMenu sortMenuRight" hidden role="menu">
        <button class="sortMenuItem active" data-sort="title" type="button" role="menuitemradio" aria-checked="true">A–Z</button>
        <button class="sortMenuItem" data-sort="recent" type="button" role="menuitemradio" aria-checked="false">Zuletzt gekocht</button>
        <button class="sortMenuItem" data-sort="often" type="button" role="menuitemradio" aria-checked="false">Am häufigsten</button>
        <button class="sortMenuItem" data-sort="fav" type="button" role="menuitemradio" aria-checked="false">Favoriten zuerst</button>
        <button class="sortMenuItem" data-sort="rating" type="button" role="menuitemradio" aria-checked="false">Beste Bewertung</button>
        <button class="sortMenuItem" data-sort="cheap" type="button" role="menuitemradio" aria-checked="false">Günstig zuerst</button>
        <button class="sortMenuItem" data-sort="light" type="button" role="menuitemradio" aria-checked="false">Wenig Kalorien</button>
      </div>
    </div>
  </div>
</div>

<!-- Kategorie-Auswahl -->
<div class="sheetOverlay" id="catSheetOverlay"></div>
<section class="sheet" id="catSheet" aria-label="Kategorie wählen" aria-hidden="true">
  <div class="sheetGrab"></div>
  <div class="sheetHead">
    <div class="sheetTitle">Kategorie</div>
    <button class="navIconBtn pressable" id="catSheetClose" aria-label="Schließen" type="button"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
  </div>
  <div class="sheetBody">
    <button class="sheetRow catOption active" data-cat="" type="button" aria-pressed="true"><span>Alle Rezepte</span><span class="catOptCount">{{ site.recipes | size }}</span></button>
    {%- for c in cat_names %}
    {%- assign hits = site.recipes | where_exp: "r", "r.category == c or r.categories contains c" -%}
    {%- if hits.size > 0 %}
    {%- assign grp = site.data.category_groups[c] -%}{%- if grp %}
    <div class="catGroupTitle">{{ grp }}</div>{% endif -%}
    <button class="sheetRow catOption" data-cat="{{ c | escape }}" type="button" aria-pressed="false"><span>{{ c }}</span><span class="catOptCount">{{ hits.size }}</span></button>
    {%- endif -%}
    {%- endfor %}
  </div>
</section>

<!-- Personen-Auswahl -->
<div class="sheetOverlay" id="avoidSheetOverlay"></div>
<section class="sheet" id="avoidSheet" aria-labelledby="avoidTitle" aria-hidden="true">
  <div class="sheetGrab"></div>
  <div class="sheetHead">
    <h2 class="sheetTitle" id="avoidTitle">Rezepte ohne …</h2>
    <button class="navIconBtn pressable" id="avoidClose" aria-label="Schließen" type="button"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
  </div>
  <div class="sheetBody avoidSheetBody">
    <div class="avoidScroll">
    <p class="sub avoidHint">Gilt für die Rezeptliste und „Woche füllen“, auf allen deinen Geräten.</p>
    <div class="searchRow searchRowCompact">
      <input id="avoidInput" type="text" placeholder="Zutat, z. B. Oliven" autocomplete="off" enterkeyhint="done" aria-label="Zutat ausschließen" />
      <button class="btn brandBtn shopAddBtn" id="avoidAdd" type="button" aria-label="Hinzufügen"><svg class="ico icoPM" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
    </div>
    <div class="chips avoidChips" id="avoidChips"></div>
    <h3 class="sheetGroupTitle avoidAlTitle">Allergene</h3>
    <div class="chips avoidChips" id="avoidAlChips"></div>
    <p class="sub avoidHint">Aus den Zutaten erkannt – bei Allergien bitte die Packungen prüfen.</p>
    </div>
    <button class="btn action" id="avoidDone" type="button">Fertig</button>
  </div>
</section>

<div class="sheetOverlay" id="personSheetOverlay"></div>
<section class="sheet" id="personSheet" aria-label="Person wählen" aria-hidden="true">
  <div class="sheetGrab"></div>
  <div class="sheetHead">
    <div class="sheetTitle">Rezepte von …</div>
    <button class="navIconBtn pressable" id="personSheetClose" aria-label="Schließen" type="button"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
  </div>
  <div class="sheetBody">
    <button class="sheetRow catOption personOption active" data-person="" type="button" aria-pressed="true"><span>Alle</span><span class="catOptCount">{{ site.recipes | size }}</span></button>
    {%- for a in authors %}
    {%- assign n = 0 -%}{%- for r in site.recipes -%}{%- assign ra = r.author | default: site.owner_name -%}{%- if ra == a -%}{%- assign n = n | plus: 1 -%}{%- endif -%}{%- endfor %}
    <button class="sheetRow catOption personOption" data-person="{{ a | escape }}" type="button" aria-pressed="false"><span class="personOptName"><span class="authorAvatar" aria-hidden="true">{{ a | slice: 0 | upcase }}</span>{{ a }}</span><span class="catOptCount">{{ n }}</span></button>
    {%- endfor %}
  </div>
</section>

<div class="section">
  <p class="resultCount" id="resultCount" aria-live="polite"></p>
  <div id="emptyState" class="uEmpty" hidden>
    <div class="uEmptyTitle">Keine Rezepte gefunden</div>
    <div class="uEmptyText">Versuch einen anderen Suchbegriff oder setze die Filter zurück.</div>
    <button id="resetFilters" class="btn btnGhost" type="button" style="margin-top:12px">Filter zurücksetzen</button>
  </div>
  <div class="grid" id="recipeGrid">
  {% assign sorted = site.recipes | sort: "title" %}
  {% for r in sorted %}
    {%- if forloop.index <= 2 -%}{% include recipe-card.html r=r index=true eager=true %}{%- else -%}{% include recipe-card.html r=r index=true %}{%- endif %}
  {% endfor %}
  </div>
</div>

<script>
(function(){
  const q = document.querySelector('#searchInput');
  const clearBtn = document.querySelector('#clearSearch');
  const grid = document.querySelector('#recipeGrid');
  const cards = Array.from(document.querySelectorAll('[data-recipe-card]'));
  // Heißluftfritteuse (Dez. 2026): Filter nur, wenn sie unter „Mehr“ → Einstellungen eingeschaltet ist
  try{ if(localStorage.getItem('kochbuch.ui.airfryer') === '1'){ const c = document.querySelector('[data-quick="heissluft"]'); if(c) c.hidden = false; } }catch(e){}
  // Saison (Dez. 2026): Rezepte mit Gemüse/Obst, das gerade Saison hat, bekommen „saison“ in data-flags und ein Blatt-Etikett
  const markSeason = (function(){
    const SU = window.KOCHBUCH_UTILS; if(!SU || !SU.seasonOf) return;
    let n = 0;
    cards.forEach((c)=>{
      const hit = SU.seasonOf(c.getAttribute('data-haystack'));
      if(!hit.length) return;
      n++; c.setAttribute('data-flags', ((c.getAttribute('data-flags') || '') + ' saison').trim());
      const meta = c.querySelector('.recipeMeta');
      if(meta && !meta.querySelector('.metaSeason')){ const b = document.createElement('span'); b.className = 'metaItem metaSeason'; b.title = 'Saison: ' + hit.join(', '); b.textContent = 'Saison'; meta.appendChild(b); }
    });
    const chip = document.querySelector('[data-quick="saison"]'); if(chip) chip.hidden = !n;
  });
  // utils.js wird mit defer geladen – erst danach ist seasonOf da
  if(window.KOCHBUCH_UTILS) markSeason(); else document.addEventListener('DOMContentLoaded', markSeason);
  const catOptions = Array.from(document.querySelectorAll('#catSheet .catOption'));
  const catBtn = document.querySelector('#catBtn');
  const catBtnLabel = document.querySelector('#catBtnLabel');
  // Filterreihe: an angeschnittenen Rändern weich ausblenden statt hart abschneiden
  const fbar = document.querySelector('.filterBarLeft');
  const fadeEdges = ()=>{
    if(!fbar) return;
    fbar.classList.toggle('fadeL', fbar.scrollLeft > 2);
    fbar.classList.toggle('fadeR', fbar.scrollLeft + fbar.clientWidth < fbar.scrollWidth - 2);
  };
  fbar?.addEventListener('scroll', fadeEdges, { passive:true });
  window.addEventListener('resize', fadeEdges);
  fadeEdges();
  // Kurzbefehl am App-Symbol („Rezept suchen“, manifest.json): Suchfeld gleich aktiv
  if(new URLSearchParams(location.search).get('fokus') === 'suche' && q) setTimeout(()=> q.focus(), 60);
  const catSheet = document.querySelector('#catSheet');
  const catOverlay = document.querySelector('#catSheetOverlay');
  function openCatSheet(){ catOverlay.classList.add('open'); catSheet.classList.add('open','half'); catSheet.setAttribute('aria-hidden','false'); document.body.classList.add('noScroll'); }
  function closeCatSheet(){ catOverlay.classList.remove('open'); catSheet.classList.remove('open'); catSheet.setAttribute('aria-hidden','true'); document.body.classList.remove('noScroll'); }
  catBtn?.addEventListener('click', openCatSheet);
  catOverlay?.addEventListener('click', closeCatSheet);
  document.querySelector('#catSheetClose')?.addEventListener('click', closeCatSheet);
  const favToggle = document.querySelector('#favToggle');
  const sortBtn = document.querySelector('#sortBtn');
  const sortMenu = document.querySelector('#sortMenu');
  const sortMenuItems = Array.from(sortMenu.querySelectorAll('.sortMenuItem'));
  const norm = (s)=> (s||"").toLowerCase().trim();

  let activeCat = "";
  let activePerson = "";
  let favOnly = false;
  const quick = new Set();
  const quickBtns = Array.from(document.querySelectorAll('[data-quick]'));
  quickBtns.forEach(b=> b.addEventListener('click', ()=>{
    const k = b.dataset.quick;
    if(k === 'protein' && !priceMap){ loadPrices().then(()=> b.click()); return; }   // Nährwerte erst laden
    quick.has(k) ? quick.delete(k) : quick.add(k);
    b.classList.toggle('active', quick.has(k));
    b.setAttribute('aria-pressed', String(quick.has(k)));
    apply();
  }));
  const emptyState = document.querySelector('#emptyState');
  const resetBtn = document.querySelector('#resetFilters');

  function getStats(){ try{ return JSON.parse(localStorage.getItem('kochbuch.stats')||'{}'); }catch{ return {}; } }

  // (steht vor apply(), weil apply() schon beim Laden läuft)
  const ALLERGENS = ['Gluten', 'Milch', 'Ei', 'Schalenfrüchte', 'Erdnüsse', 'Soja', 'Sesam', 'Sellerie', 'Senf', 'Fisch', 'Krebstiere', 'Weichtiere', 'Sulfite', 'Lupinen'];
  // Sammlungen (Dez. 2026, E51): je Sammlung eine Kapsel; eine aktiv (nur diese Sitzung)
  let activeColId = "", colSet = null;
  function paintColChips(){
    const host = document.querySelector('#colChips'), C = window.KOCHBUCH_UTILS?.collections; if(!host || !C) return;
    const l = C.list().filter((c)=> c.items.length);
    if(activeColId && !l.some((c)=> c.id === activeColId)) activeColId = "";
    const cur = l.find((c)=> c.id === activeColId); colSet = cur ? new Set(cur.items) : null;
    host.innerHTML = l.map((c)=> `<button class="filterChip colChip" type="button" data-col="${c.id}" aria-pressed="${c.id === activeColId}">${String(c.name).replace(/[&<>"]/g, (x)=> ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[x])}</button>`).join('');
  }
  document.querySelector('#colChips')?.addEventListener('click', (e)=>{ const b = e.target.closest('[data-col]'); if(!b) return; activeColId = activeColId === b.dataset.col ? "" : b.dataset.col; paintColChips(); apply(); });
  window.addEventListener('kochbuch:collections', ()=>{ paintColChips(); apply(); });
  window.addEventListener('kochbuch:synced', ()=>{ paintColChips(); apply(); });
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ()=>{ paintColChips(); apply(); }); else paintColChips();
  function apply(){
    // Mehrere Wörter: alle müssen vorkommen (z. B. „feta tomate“)
    const terms = norm(q?.value).split(/\s+/).filter(Boolean);
    const stats = getStats();
    const avoidList = window.KOCHBUCH_UTILS?.avoid?.get() || [];
    let visibleCount = 0;
    const shownNow = [];
    cards.forEach(c=>{
      const hay = norm(c.getAttribute('data-haystack'));
      const cats = c.getAttribute('data-categories') || '';
      const id = c.getAttribute('data-recipe-id');
      // Tippfehler verzeihen (E49): erst exakt, dann gefaltet/unscharf (Wörter je Karte einmal berechnet)
      const FZ = window.KOCHBUCH_UTILS?.fuzzy;
      const matchesTerm = terms.every((t)=>{
        if(hay.includes(t)) return true;
        if(!FZ) return false;
        if(!c._fz){ const f = FZ.fold(hay); c._fz = { f, w: FZ.words(f) }; }
        return FZ.match(t, c._fz.f, c._fz.w);
      });
      const flags = ' ' + (c.getAttribute('data-flags') || '') + ' ';
      const matchesQuick = (!quick.has('schnell') || flags.includes(' schnell '))
        && (!quick.has('veg') || flags.includes(' veg '))
        && (!quick.has('vegan') || flags.includes(' vegan '))
        && (!quick.has('saison') || flags.includes(' saison '))
        && (!quick.has('heissluft') || flags.includes(' heissluft '))
        && (!quick.has('mild') || flags.includes(' mild '))
        && (!quick.has('protein') || ((factMap || {})[id] || {}).protein >= PROTEIN_MIN)
        && (!quick.has('never') || !Number((stats[id] || {}).cookedCount || 0));
      const matchesCat = !activeCat || cats.includes('|' + activeCat + '|');
      const matchesFav = !favOnly || !!(stats[id] && stats[id].favorite);
      const matchesPerson = !activePerson || c.getAttribute('data-author') === activePerson;
      const matchesCol = !colSet || colSet.has(id);
      const alCard = c.getAttribute('data-allergens') || '', alAvoid = avoidList.filter((w)=> ALLERGENS.includes(w)), otherAvoid = avoidList.filter((w)=> !ALLERGENS.includes(w));
      const matchesAvoid = !avoidList.length || (!alAvoid.some((w)=> alCard.includes('|' + w + '|')) && !(otherAvoid.length && window.KOCHBUCH_UTILS?.avoid?.hits(hay, otherAvoid).length));
      const visible = matchesTerm && matchesQuick && matchesCat && matchesFav && matchesPerson && matchesAvoid && matchesCol;
      if (visible && c.style.display === 'none') shownNow.push(c);
      c.style.display = visible ? '' : 'none';
      if (visible) visibleCount++;
    });
    // Neu sichtbare Karten blenden weich ein, nacheinander (Dez. 2026, 50er-Liste Nr. 35/37; nur Standard-Look)
    const calm = document.documentElement.matches('.skin, .retro') || matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!calm && shownNow.length && shownNow.length < cards.length) {
      let i = 0;
      shownNow.forEach((c)=>{ const r = c.getBoundingClientRect(); if (r.top > innerHeight || r.bottom < 0) return;
        c.animate?.([{ opacity: 0, transform: 'translate3d(0,6px,0)' }, { opacity: 1, transform: 'none' }], { duration: 220, delay: Math.min(i++, 10) * 20, easing: 'cubic-bezier(.23,1,.32,1)', fill: 'backwards' }); });
    }
    if (emptyState) emptyState.hidden = visibleCount > 0;
    const rc = document.querySelector('#resultCount');
    if (rc) {
      const was = Number(rc.dataset.n || visibleCount); rc.dataset.n = String(visibleCount);
      rc.textContent = visibleCount === cards.length ? `${cards.length} Rezepte` : `${visibleCount} von ${cards.length} Rezepten`;
      if (was !== visibleCount) window.KOCHBUCH_UI?.roll?.(rc, visibleCount - was);
    }
    if (clearBtn) clearBtn.hidden = !(q && q.value);
    if (typeof window.updateFavBadges === "function") window.updateFavBadges();
  }

  // „Günstig zuerst“, „Wenig Kalorien“, „Viel Eiweiß“ (Dez. 2026): je Portion aus /assets/recipes-min.json (`q`, `n`)
  // über KOCHBUCH_NUTRI.facts (nutrition.js: kcal/Eiweiß, utils.js: Preis)
  const PROTEIN_MIN = 50;   // g Eiweiß je Portion
  let priceMap = null, factMap = null;
  function loadPrices(){
    return fetch('/assets/recipes-min.json').then((r)=> r.json()).then((all)=>{
      const N = window.KOCHBUCH_NUTRI;
      priceMap = {}; factMap = {};
      if(!N || !N.facts) return;
      for(const [id, r] of Object.entries(all)){
        const f = N.facts(N.fromQ(r.q), r.n);
        factMap[id] = f;
        if(f.eur) priceMap[id] = f.eur;
      }
    }).catch(()=>{ priceMap = {}; factMap = {}; });
  }
  function sortBy(mode){
    if((mode === 'cheap' || mode === 'light') && !priceMap){ loadPrices().then(()=> sortBy(mode)); return; }
    const stats = getStats();
    let notes = {};
    try{ notes = JSON.parse(localStorage.getItem('kochbuch.notes') || '{}') || {}; }catch{}
    const val = (c) => {
      const id = c.getAttribute('data-recipe-id');
      const e = stats[id] || {};
      if(mode === 'recent'){ const t = e.lastCooked ? Date.parse(e.lastCooked) : 0; return -t; }
      if(mode === 'often'){ return -(Number(e.cookedCount||0)); }
      if(mode === 'fav'){ return e.favorite ? 0 : 1; }
      if(mode === 'rating'){ return -(Number((notes[id] || {}).rating) || 0); }
      if(mode === 'cheap'){ return priceMap && priceMap[id] != null ? priceMap[id] : 999; }
      if(mode === 'light'){   // Hauptgerichte: Soßen, Süßes und Brot stehen hinten
        const f = (factMap || {})[id], mc = c.getAttribute('data-category') || '';
        const side = /^(Saucen & Basics|Süßes & Backen)$/.test(mc) || (mc === 'Pizza & Brot' && !/pizza|flammkuchen/i.test(c.getAttribute('data-title') || ''));
        return (f && f.kcal ? f.kcal : 99999) + (side ? 100000 : 0); }
      return 0;
    };
    const sorted = cards.slice().sort((a,b)=>{
      const va = val(a), vb = val(b);
      if(va !== vb) return va - vb;
      return (a.getAttribute('data-title')||'').localeCompare(b.getAttribute('data-title')||'','de');
    });
    sorted.forEach(c => grid.appendChild(c));
    if (typeof window.updateFavBadges === "function") window.updateFavBadges();
  }

  function closeMenu(menu, btn){ menu.hidden = true; btn?.setAttribute('aria-expanded','false'); }
  function openMenu(menu, btn){ menu.hidden = false; btn?.setAttribute('aria-expanded','true'); }

  sortBtn?.addEventListener('click', (e)=>{ e.stopPropagation(); sortMenu.hidden ? openMenu(sortMenu, sortBtn) : closeMenu(sortMenu, sortBtn); });
  document.addEventListener('click', (e)=>{
    if (!sortMenu.hidden && !sortMenu.contains(e.target) && e.target !== sortBtn) closeMenu(sortMenu, sortBtn);
  });

  sortMenuItems.forEach(item=>{
    item.addEventListener('click', ()=>{
      sortMenuItems.forEach(x=>{ x.classList.remove('active'); x.setAttribute('aria-checked','false'); });
      item.classList.add('active');
      item.setAttribute('aria-checked','true');
      sortBy(item.getAttribute('data-sort'));
      closeMenu(sortMenu, sortBtn);
    });
  });

  function setCat(cat){
    activeCat = cat || '';
    catOptions.forEach(x=>{
      const on = (x.getAttribute('data-cat') || '') === activeCat;
      x.classList.toggle('active', on);
      x.setAttribute('aria-pressed', String(on));
    });
    if(catBtnLabel) catBtnLabel.textContent = activeCat || 'Kategorie';
    catBtn?.classList.toggle('pillToggleActive', !!activeCat);
    apply();
  }
  catOptions.forEach(opt=> opt.addEventListener('click', ()=>{ setCat(opt.getAttribute('data-cat')); closeCatSheet(); }));
  // Personen-Filter (nur sichtbar, wenn es Rezepte von mehreren Personen gibt)
  const personBtn = document.querySelector('#personBtn');
  const personSheet = document.querySelector('#personSheet');
  const personOverlay = document.querySelector('#personSheetOverlay');
  const personOptions = Array.from(document.querySelectorAll('#personSheet .personOption'));
  function openPersonSheet(){ personOverlay.classList.add('open'); personSheet.classList.add('open','half'); personSheet.setAttribute('aria-hidden','false'); document.body.classList.add('noScroll'); }
  function closePersonSheet(){ personOverlay.classList.remove('open'); personSheet.classList.remove('open'); personSheet.setAttribute('aria-hidden','true'); document.body.classList.remove('noScroll'); }
  function setPerson(name){
    activePerson = name || '';
    personOptions.forEach(x=>{ const on = (x.getAttribute('data-person') || '') === activePerson; x.classList.toggle('active', on); x.setAttribute('aria-pressed', String(on)); });
    const lbl = document.querySelector('#personBtnLabel');
    if(lbl) lbl.textContent = activePerson ? `von ${activePerson}` : 'Person';
    personBtn?.classList.toggle('pillToggleActive', !!activePerson);
    apply();
  }
  personBtn?.addEventListener('click', openPersonSheet);
  personOverlay?.addEventListener('click', closePersonSheet);
  document.querySelector('#personSheetClose')?.addEventListener('click', closePersonSheet);
  personOptions.forEach(o=> o.addEventListener('click', ()=>{ setPerson(o.getAttribute('data-person')); closePersonSheet(); }));
  const urlPerson = new URLSearchParams(location.search).get('person');
  if(urlPerson && personOptions.some(x=>x.getAttribute('data-person') === urlPerson)) setPerson(urlPerson);

  // Direktlink auf eine Suche (Tags auf der Rezeptseite): /rezeptindex/?q=scharf
  const urlQ = new URLSearchParams(location.search).get('q');
  if(urlQ && q){ q.value = urlQ; apply(); }

  // Direktlink auf eine Kategorie: /rezeptindex/?kategorie=Pasta
  const urlCat = new URLSearchParams(location.search).get('kategorie');
  if(urlCat && catOptions.some(x=>x.getAttribute('data-cat') === urlCat)) setCat(urlCat);

  favToggle?.addEventListener('click', ()=>{
    favOnly = !favOnly;
    favToggle.setAttribute('aria-pressed', String(favOnly));
    favToggle.classList.toggle('pillToggleActive', favOnly);
    favToggle.innerHTML = (favOnly ? '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 00-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 00-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 000-7.8z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>' : '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 00-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 00-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 000-7.8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>') + ' <span class="favLabel">Favoriten</span>';
    apply();
  });

  q?.addEventListener('input', apply);
  // Letzte Suchen (Dez. 2026, 50er-Liste Nr. 11): die letzten drei Suchbegriffe mit Treffern als Kapseln unter dem Feld, solange es leer und aktiv ist
  (function(){
    const box = document.getElementById('recentSearch'); if(!box || !q) return;
    const KEY = 'kochbuch.ui.recentSearch';
    const get = ()=>{ try{ return JSON.parse(localStorage.getItem(KEY)) || []; }catch{ return []; } };
    const esc = (t)=> String(t).replace(/[&<>"]/g, (c)=> ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' })[c]);
    const paint = ()=>{ const l = get(); box.innerHTML = l.map((t)=> `<button type="button" class="recentChip" data-q="${esc(t)}">${esc(t)}</button>`).join(''); box.hidden = !(l.length && !q.value && document.activeElement === q); };
    const remember = ()=>{
      const t = (q.value || '').trim(); if(t.length < 2) return;
      if(!cards.some((c)=> c.style.display !== 'none')) return;
      const l = [t, ...get().filter((x)=> x.toLowerCase() !== t.toLowerCase())].slice(0, 3);
      try{ localStorage.setItem(KEY, JSON.stringify(l)); }catch{}
    };
    q.addEventListener('focus', paint); q.addEventListener('input', paint);
    q.addEventListener('blur', ()=>{ remember(); setTimeout(paint, 150); });
    q.addEventListener('keydown', (e)=>{ if(e.key === 'Enter'){ remember(); q.blur(); } });
    box.addEventListener('pointerdown', (e)=> e.preventDefault());   // Feld behält den Fokus
    box.addEventListener('click', (e)=>{ const b = e.target.closest('[data-q]'); if(!b) return; q.value = b.dataset.q; apply(); paint(); });
  })();
  clearBtn?.addEventListener('click', ()=>{ if(!q) return; q.value=''; q.focus(); apply(); });
  // Sprachsuche (Dez. 2026, E52): Mikrofon im Suchfeld, nur wo der Browser Spracherkennung hat; ein Satz, dann sucht die Liste
  (function(){
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition, mic = document.querySelector('#searchMic');
    if(!SR || !mic || !q) return;
    mic.hidden = false;
    let rec = null;
    mic.addEventListener('click', ()=>{
      if(rec){ try{ rec.stop(); }catch{} return; }
      rec = new SR(); rec.lang = 'de-DE'; rec.interimResults = true; rec.maxAlternatives = 1;
      mic.setAttribute('aria-pressed', 'true'); mic.classList.add('isOn');
      rec.onresult = (e)=>{ const t = [...e.results].map((r)=> r[0].transcript).join(' ').replace(/[.!?]$/, '').trim(); q.value = t; apply(); };
      rec.onerror = (e)=>{ if(e.error === 'not-allowed' || e.error === 'service-not-allowed') window.KOCHBUCH_UI?.toast?.('Mikrofon ist nicht erlaubt'); };
      rec.onend = ()=>{ rec = null; mic.setAttribute('aria-pressed', 'false'); mic.classList.remove('isOn'); };
      try{ rec.start(); }catch{ rec = null; mic.setAttribute('aria-pressed', 'false'); mic.classList.remove('isOn'); }
    });
  })();

  resetBtn?.addEventListener('click', ()=>{
    if(q) q.value = '';
    favOnly = false;
    favToggle.setAttribute('aria-pressed','false');
    favToggle.classList.remove('pillToggleActive');
    favToggle.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 00-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 00-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 000-7.8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg> <span class="favLabel">Favoriten</span>';
    quick.clear(); quickBtns.forEach(b=>{ b.classList.remove('active'); b.setAttribute('aria-pressed','false'); });
    activePerson = ''; if(personOptions.length) setPerson('');
    setCat('');
  });

  // „Ohne …“ (Dez. 2026): gemiedene Zutaten, gespeichert in kochbuch.avoid (synchronisiert), gilt bis zum Entfernen
  let AV = null;   // utils.js lädt erst nach diesem Skript (defer) – darum nach DOMContentLoaded
  const avoidBtn = document.querySelector('#avoidBtn'), avoidSheet = document.querySelector('#avoidSheet'), avoidOverlay = document.querySelector('#avoidSheetOverlay');
  const avoidInput = document.querySelector('#avoidInput'), avoidChips = document.querySelector('#avoidChips');
  const AVOID_SUGGEST = ['Pilze', 'Koriander', 'Nüsse', 'Meeresfrüchte', 'Schwein', 'Scharf', 'Oliven', 'Kapern', 'Rosinen', 'Alkohol'];
  // EU-14 (Dez. 2026, C30): genaue Zuordnung aus _plugins/recipe_facts.rb (data-allergens der Karte)
  const avoidAlChips = document.querySelector('#avoidAlChips');
  const escA = (t)=> String(t).replace(/[&<>"]/g, (c)=> ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  function paintAvoid(){
    if(!AV || !avoidBtn) return;
    const list = AV.get();
    document.querySelector('#avoidLabel').textContent = list.length ? `Ohne: ${list.join(', ')}` : 'Ohne …';
    avoidBtn.classList.toggle('active', !!list.length);
    const chip = (w)=>{ const on = list.includes(w); return `<button type="button" class="pillToggle${on ? ' pillToggleActive' : ''}" data-avoid="${escA(w)}" aria-pressed="${on}">${escA(w)}</button>`; };
    if(avoidAlChips) avoidAlChips.innerHTML = ALLERGENS.map(chip).join('');
    const all = [...list.filter((w)=> !ALLERGENS.includes(w)), ...AVOID_SUGGEST.filter((w)=> !list.some((x)=> x.toLowerCase() === w.toLowerCase()))];
    if(avoidChips) avoidChips.innerHTML = all.map((w)=>{ const on = list.includes(w); return `<button type="button" class="pillToggle${on ? ' pillToggleActive' : ''}" data-avoid="${escA(w)}" aria-pressed="${on}">${escA(w)}</button>`; }).join('');
  }
  function openAvoid(){ avoidOverlay.classList.add('open'); avoidSheet.classList.add('open'); avoidSheet.setAttribute('aria-hidden','false'); document.body.classList.add('noScroll'); }
  function closeAvoid(){ avoidOverlay.classList.remove('open'); avoidSheet.classList.remove('open'); avoidSheet.setAttribute('aria-hidden','true'); document.body.classList.remove('noScroll'); }
  function addAvoid(){ const w = (avoidInput?.value || '').trim(); if(!w || !AV) return; AV.set([...AV.get(), w[0].toUpperCase() + w.slice(1)]); avoidInput.value = ''; }
  function initAvoid(){
  AV = window.KOCHBUCH_UTILS?.avoid || null;
  if(AV && avoidBtn){
    avoidBtn.addEventListener('click', openAvoid);
    avoidOverlay?.addEventListener('click', closeAvoid);
    document.querySelector('#avoidClose')?.addEventListener('click', closeAvoid);
    document.querySelector('#avoidDone')?.addEventListener('click', closeAvoid);
    document.querySelector('#avoidAdd')?.addEventListener('click', addAvoid);
    avoidInput?.addEventListener('keydown', (e)=>{ if(e.key === 'Enter'){ e.preventDefault(); addAvoid(); } });
    [avoidChips, avoidAlChips].forEach((box)=> box?.addEventListener('click', (e)=>{
      const b = e.target.closest('[data-avoid]'); if(!b) return;
      const w = b.dataset.avoid, list = AV.get();
      AV.set(list.includes(w) ? list.filter((x)=> x !== w) : [...list, w]);
    }));
    window.addEventListener('kochbuch:avoid', ()=>{ paintAvoid(); apply(); });
    window.addEventListener('kochbuch:synced', ()=>{ paintAvoid(); apply(); });
    paintAvoid();
  }else if(avoidBtn) avoidBtn.hidden = true;
  apply();
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initAvoid); else initAvoid();
  apply();

  // Liste merkt sich ihre Lage (Dez. 2026, 50er-Liste Nr. 22): Suche, Kategorie, Favoriten, Schnellfilter, Sortierung und Scrollstelle
  // für diese Sitzung – beim Zurückkommen über den Tab ist alles wie verlassen. Mit Adress-Parametern (?kategorie=, ?q=) gilt die Adresse.
  (function(){
    const KEY = 'kochbuch.ui.listState';
    addEventListener('pagehide', ()=>{
      try{ sessionStorage.setItem(KEY, JSON.stringify({ q: q?.value || '', cat: activeCat, fav: favOnly, quick: [...quick],
        sort: (sortMenuItems.find((x)=> x.classList.contains('active')) || {}).dataset?.sort || '', y: Math.round(scrollY), t: Date.now() })); }catch{}
    });
    if(location.search) return;
    let st = null; try{ st = JSON.parse(sessionStorage.getItem(KEY) || 'null'); }catch{}
    if(!st || Date.now() - (st.t || 0) > 6 * 3600e3) return;
    if(st.q && q) q.value = st.q;
    if(st.cat) setCat(st.cat);
    if(st.fav && !favOnly) favToggle?.click();
    (st.quick || []).forEach((k)=>{ const b = quickBtns.find((x)=> x.dataset.quick === k && !x.hidden); if(b && !quick.has(k)) b.click(); });
    const sm = st.sort && sortMenuItems.find((x)=> x.dataset.sort === st.sort && !x.classList.contains('active'));
    if(sm){ sm.click(); closeMenu(sortMenu, sortBtn); }
    apply();
    const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    if(st.y > 0 && !(nav && nav.type === 'back_forward')) requestAnimationFrame(()=> requestAnimationFrame(()=> scrollTo(0, st.y)));
  })();
})();
</script>

<script defer src="{{ '/assets/nutrition.js' | relative_url }}?v={{ site.time | date: '%s' }}"></script>
