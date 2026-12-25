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
      <button class="filterChip" type="button" data-quick="vorrat" aria-pressed="false" hidden>Aus dem Vorrat</button>
      <button class="filterChip" type="button" data-quick="wenig" aria-pressed="false">Wenige Zutaten</button>
      <button class="filterChip" type="button" data-quick="top" aria-pressed="false">★ 4+</button>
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
        <button class="sortMenuItem" data-sort="time" type="button" role="menuitemradio" aria-checked="false">Nach Zeit</button>
        <button class="sortMenuItem" data-sort="random" type="button" role="menuitemradio" aria-checked="false">Zufällig</button>
      </div>
    </div>
  </div>
</div>

<!-- Kategorie-Auswahl -->
<div class="sheetOverlay" id="catSheetOverlay"></div>
<section class="sheet" id="catSheet" aria-label="Kategorie wählen" aria-hidden="true">
  <div class="sheetGrab"></div>
  <div class="sheetHead">
    <h2 class="sheetTitle">Kategorie</h2>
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
    <h2 class="sheetTitle">Rezepte von …</h2>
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
  <p class="resultCount" id="resultCount" role="status" aria-live="polite" aria-atomic="true"></p>
  <p class="parseHint" id="parseHint" hidden></p>
  <div id="emptyState" class="uEmpty" hidden>
    <div class="uEmptyTitle">Keine Rezepte gefunden</div>
    <div class="uEmptyText">Versuch einen anderen Suchbegriff oder setze die Filter zurück.</div>
    <div class="emptyFix" id="emptyFix" hidden></div>
    <button id="resetFilters" class="btn btnGhost" type="button" style="margin-top:12px">Filter zurücksetzen</button>
  </div>
  <div class="grid" id="recipeGrid">
  {% assign sorted = site.recipes | sort: "title" %}
  {% for r in sorted %}
    {%- if forloop.index <= 2 -%}{% include recipe-card.html r=r index=true eager=true %}{%- elsif forloop.index > 6 -%}{% include recipe-card.html r=r index=true lowprio=true %}{%- else -%}{% include recipe-card.html r=r index=true %}{%- endif %}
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
    if(k === 'vorrat' && !vorratSet){ loadVorrat().then(()=> b.click()); return; }
    if(k === 'wenig' && !fewSet){ loadVorrat().then(()=> b.click()); return; }
    quick.has(k) ? quick.delete(k) : quick.add(k);
    b.classList.toggle('active', quick.has(k));
    b.setAttribute('aria-pressed', String(quick.has(k)));
    apply();
  }));
  const emptyState = document.querySelector('#emptyState');
  const resetBtn = document.querySelector('#resetFilters');

  function getStats(){ try{ return JSON.parse(localStorage.getItem('kochbuch.stats')||'{}'); }catch{ return {}; } }
  const noteMap = ()=>{ try{ return JSON.parse(localStorage.getItem('kochbuch.notes')||'{}') || {}; }catch{ return {}; } };   // Nr. 39
  // 50er-Liste 3 Nr. 38: „Aus dem Vorrat“ – mindestens 60 % der Zutaten (ohne Salz, Pfeffer, Öl, Wasser) stehen im Vorrat oder im Gewürzschrank
  let vorratSet = null, fewSet = null;   // fewSet: 50er-Liste 4 Nr. 37 – höchstens 8 Zutaten (ohne Salz, Pfeffer, Öl, Wasser)
  const BASIC_ING = /^(salz|pfeffer|öl|wasser|olivenöl|pflanzenöl|rapsöl|sonnenblumenöl|zucker)$/;
  function loadVorrat(){
    const U2 = window.KOCHBUCH_UTILS; if(!U2 || !U2.pantry) return Promise.resolve();
    return (window.KOCHBUCH_MINP || (window.KOCHBUCH_MINP = fetch('/assets/recipes-min.json').then((r)=> r.ok ? r.json() : Promise.reject(r.status)))).then((all)=>{ /* Opt-50 Nr. 10: einmal je Seite laden */
      const pan = U2.pantry.get(), key = (n)=> U2.nameKey(U2.shopName(n));
      fewSet = new Set(Object.entries(all).filter(([, r])=> (r.i || []).filter(Boolean).filter((n)=> !BASIC_ING.test(key(n))).length <= 8).map(([id])=> id));
      vorratSet = new Set(Object.entries(all).filter(([, r])=>{
        const names = (r.i || []).filter(Boolean).filter((n)=> !BASIC_ING.test(key(n)));
        if(names.length < 3) return false;
        const have = names.filter((n)=> pan[key(n)] || (U2.spices && U2.spices.has(n))).length;
        return have / names.length >= .6;
      }).map(([id])=> id));
    }).catch(()=>{ vorratSet = new Set(); fewSet = new Set(); });
  }
  // Kapsel nur, wenn überhaupt etwas im Vorrat steht
  (function(){ const ch = document.querySelector('[data-quick="vorrat"]'); const go = ()=>{ const U2 = window.KOCHBUCH_UTILS; if(ch && U2 && U2.pantry) ch.hidden = !Object.keys(U2.pantry.get()).length; };
    if(window.KOCHBUCH_UTILS) go(); else document.addEventListener('DOMContentLoaded', go); })();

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
  // E33 (Dez. 2026): Suche als Satz – „schnell vegetarisch ohne pilze unter 30 min“ wird auf dem Gerät in Filter zerlegt
  // (nichts geht an einen Server). Erkannt: schnell, vegetarisch/veggie, vegan, mild/nicht scharf, viel eiweiß, nie gekocht, neu,
  // favoriten, „unter/bis/max. N Min/Std“, „ohne X“. Der Rest bleibt Suchtext.
  // Satzsuche steht seit der 50er-Liste 3 (Nr. 47) in utils.js (`U.parseQuery`, Tests in tools/unit.js); vor dem Laden von utils.js normale Suche
  const parseQuery = (raw)=> window.KOCHBUCH_UTILS?.parseQuery ? window.KOCHBUCH_UTILS.parseQuery(raw) : { text: norm(raw), quick: [], maxMin: 0, without: [], parts: [] };
  const NEW_DAYS = 14;
  const isNew = (c)=>{ const d = Date.parse(c.getAttribute('data-date') || ''); return isFinite(d) && Date.now() - d < NEW_DAYS * 864e5; };
  const minsOf = (c)=>{ if(c._min === undefined){ const U2 = window.KOCHBUCH_UTILS, tp = U2 && U2.timeParts ? U2.timeParts(c.getAttribute('data-time') || '') : null; c._min = tp ? { a: tp.active || 0, w: tp.wait || 0 } : null; } return c._min; };
  // E34: „Neu“ an Karten der letzten 14 Tage
  cards.forEach((c)=>{ if(!isNew(c)) return; c.setAttribute('data-flags', ((c.getAttribute('data-flags') || '') + ' neu').trim());
    const meta = c.querySelector('.recipeMeta'); if(meta && !meta.querySelector('.metaNew')){ const b = document.createElement('span'); b.className = 'metaItem metaNew'; b.textContent = 'Neu'; meta.prepend(b); } });
  let lastFail = null;
  function apply(){
    // Mehrere Wörter: alle müssen vorkommen (z. B. „feta tomate“)
    const P = parseQuery(q?.value);
    const terms = P.text.split(/\s+/).filter(Boolean);
    const pq = new Set(P.quick);
    if(pq.has('protein') && !factMap){ loadPrices().then(apply); }
    const hint = document.querySelector('#parseHint');
    if(hint){ hint.hidden = !P.parts.length; hint.innerHTML = P.parts.length ? 'Erkannt: ' + P.parts.map((p, i)=> `<button type="button" class="parseChip" data-part="${i}" aria-label="${p.label} entfernen">${p.label}<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>`).join('') : ''; hint._parts = P.parts; }
    const fails = new Map();   // E35: woran es je Karte scheitert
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
      const qOk = (k)=> k === 'protein' ? ((factMap || {})[id] || {}).protein >= PROTEIN_MIN : k === 'vorrat' ? !!(vorratSet && vorratSet.has(id)) : k === 'wenig' ? !!(fewSet && fewSet.has(id)) : k === 'top' ? (Number((noteMap()[id] || {}).rating) || 0) >= 4 : k === 'never' ? !Number((stats[id] || {}).cookedCount || 0)
        : k === 'new' ? flags.includes(' neu ') : k === 'fav' ? !!(stats[id] && stats[id].favorite) : flags.includes(' ' + k + ' ');
      const failed = [];
      quick.forEach((k)=>{ if(!qOk(k)) failed.push('q:' + k); });
      pq.forEach((k)=>{ if(k === 'protein' && !factMap) return; if(!qOk(k)) failed.push('p:' + k); });
      if(P.maxMin){ const m = minsOf(c); if(!m || m.w > 0 || m.a > P.maxMin) failed.push('p:max'); }
      P.without.forEach((w)=>{ const AVU = window.KOCHBUCH_UTILS?.avoid; const hit = AVU ? AVU.hits(hay, [w]).length : hay.includes(w); if(hit) failed.push('p:w:' + w); });
      const matchesQuick = !failed.length;
      const matchesCat = !activeCat || cats.includes('|' + activeCat + '|');
      const matchesFav = !favOnly || !!(stats[id] && stats[id].favorite);
      const matchesPerson = !activePerson || c.getAttribute('data-author') === activePerson;
      const matchesCol = !colSet || colSet.has(id);
      const alCard = c.getAttribute('data-allergens') || '', alAvoid = avoidList.filter((w)=> ALLERGENS.includes(w)), otherAvoid = avoidList.filter((w)=> !ALLERGENS.includes(w));
      const matchesAvoid = !avoidList.length || (!alAvoid.some((w)=> alCard.includes('|' + w + '|')) && !(otherAvoid.length && window.KOCHBUCH_UTILS?.avoid?.hits(hay, otherAvoid).length));
      if(!matchesTerm) failed.push('term');
      if(!matchesCat) failed.push('cat');
      if(!matchesFav) failed.push('fav');
      if(!matchesPerson) failed.push('person');
      if(!matchesCol) failed.push('col');
      if(!matchesAvoid) failed.push('avoid');
      if(failed.length === 1) fails.set(failed[0], (fails.get(failed[0]) || 0) + 1);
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
    lastFail = fails; paintFix(visibleCount, P);
    // E32: Zeit-Überschriften nur, wenn darunter etwas sichtbar ist
    grid.querySelectorAll('[data-time-head]').forEach((h)=>{ let n = h.nextElementSibling, any = false; while(n && !n.hasAttribute('data-time-head')){ if(n.style.display !== 'none'){ any = true; break; } n = n.nextElementSibling; } h.hidden = !any; });
    const rc = document.querySelector('#resultCount');
    if (rc) {
      const was = Number(rc.dataset.n || visibleCount); rc.dataset.n = String(visibleCount);
      rc.textContent = visibleCount === cards.length ? `${cards.length} Rezepte` : `${visibleCount} von ${cards.length} Rezepten`;
      if (was !== visibleCount) window.KOCHBUCH_UI?.roll?.(rc, visibleCount - was);
    }
    if (clearBtn) clearBtn.hidden = !(q && q.value);
    if (typeof window.updateFavBadges === "function") window.updateFavBadges();
    try{ paintAz(); }catch{}
  }

  // E35 (Dez. 2026): keine Treffer → je Filter, wie viele Rezepte es ohne ihn gäbe; Antippen nimmt ihn heraus
  const QLABEL = { wenig: 'Wenige Zutaten', top: '★ 4+', vorrat: 'Aus dem Vorrat', schnell: 'Schnell', veg: 'Vegetarisch', vegan: 'Vegan', saison: 'Saison', heissluft: 'Heißluftfritteuse', protein: 'Viel Eiweiß', mild: 'Mild', never: 'Nie gekocht', new: 'Neu', fav: 'Favoriten' };
  function paintFix(n, P){
    const box = document.querySelector('#emptyFix'); if(!box) return;
    if(n > 0 || !lastFail || !lastFail.size){ box.hidden = true; box.innerHTML = ''; return; }
    const name = (k)=> k === 'term' ? `Suche „${P.text}“` : k === 'cat' ? activeCat : k === 'fav' ? 'Favoriten' : k === 'person' ? `von ${activePerson}` : k === 'col' ? 'Sammlung'
      : k === 'avoid' ? '„Ohne …“' : k.startsWith('q:') ? QLABEL[k.slice(2)] || k.slice(2) : k === 'p:max' ? (P.parts.find((p)=> p.kind === 'max') || {}).label
      : k.startsWith('p:w:') ? `ohne ${k.slice(4)}` : QLABEL[k.slice(2)] || k;
    const rows = [...lastFail.entries()].sort((a, b)=> b[1] - a[1]).slice(0, 3);
    box.innerHTML = `<p class="emptyFixLead">Ohne einen Filter gäbe es Treffer:</p>` + rows.map(([k, c])=> `<button type="button" class="btn btnGhost emptyFixBtn" data-fix="${k.replace(/"/g, '')}">${String(name(k)).replace(/[&<>"]/g, '')} weglassen · ${c} ${c === 1 ? 'Rezept' : 'Rezepte'}</button>`).join('');
    box.hidden = false;
  }
  function dropFilter(k){
    if(k === 'term'){ const P = parseQuery(q.value); let v = q.value; P.text.split(/\s+/).filter(Boolean).forEach((w)=>{ v = v.replace(new RegExp('(^|\\s)' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=\\s|$)', 'i'), ' '); }); q.value = v.replace(/\s+/g, ' ').trim(); apply(); return; }
    if(k === 'cat') return setCat('');
    if(k === 'fav') return favToggle?.click();
    if(k === 'person') return setPerson('');
    if(k === 'col'){ activeColId = ''; paintColChips(); apply(); return; }
    if(k === 'avoid'){ document.querySelector('#avoidBtn')?.click(); return; }
    if(k.startsWith('q:')){ quickBtns.find((b)=> b.dataset.quick === k.slice(2))?.click(); return; }
    const P = parseQuery(q.value), part = P.parts.find((p)=> (p.kind === 'max' && k === 'p:max') || (p.kind === 'without' && k === 'p:w:' + p.w) || (p.kind === 'quick' && k === 'p:' + p.k));
    if(part){ q.value = (' ' + q.value + ' ').replace(new RegExp(part.src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), ' ').replace(/\s+/g, ' ').trim(); apply(); }
  }
  document.querySelector('#emptyFix')?.addEventListener('click', (e)=>{ const b = e.target.closest('[data-fix]'); if(b) dropFilter(b.dataset.fix); });
  document.querySelector('#parseHint')?.addEventListener('click', (e)=>{ const b = e.target.closest('[data-part]'); const h = e.currentTarget; if(!b || !h._parts) return; const p = h._parts[Number(b.dataset.part)]; if(!p) return;
    q.value = (' ' + q.value + ' ').replace(new RegExp(p.src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), ' ').replace(/\s+/g, ' ').trim(); apply(); q.focus(); });

  // E32 (Dez. 2026): „Nach Zeit“ – Gruppen mit Überschrift (bis 20 / 30 / 45 Min, bis 1 Std, länger, mit Wartezeit)
  const TIME_GROUPS = [[20, 'Bis 20 Min'], [30, 'Bis 30 Min'], [45, 'Bis 45 Min'], [60, 'Bis 1 Std'], [1e9, 'Länger']];
  const timeGroup = (c)=>{ const m = minsOf(c); if(!m) return 6; if(m.w > 0) return 5; return TIME_GROUPS.findIndex(([x])=> m.a <= x); };
  function clearTimeHeads(){ grid.querySelectorAll('[data-time-head]').forEach((h)=> h.remove()); }

  // „Günstig zuerst“, „Wenig Kalorien“, „Viel Eiweiß“ (Dez. 2026): je Portion aus /assets/recipes-min.json (`q`, `n`)
  // über KOCHBUCH_NUTRI.facts (nutrition.js: kcal/Eiweiß, utils.js: Preis)
  const PROTEIN_MIN = 50;   // g Eiweiß je Portion
  let priceMap = null, factMap = null;
  function loadPrices(){
    return (window.KOCHBUCH_MINP || (window.KOCHBUCH_MINP = fetch('/assets/recipes-min.json').then((r)=> r.ok ? r.json() : Promise.reject(r.status)))).then((all)=>{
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
      if(mode === 'random'){ return Math.random(); }   // 50er-Liste 4 Nr. 38
      if(mode === 'cheap'){ return priceMap && priceMap[id] != null ? priceMap[id] : 999; }
      if(mode === 'time'){ const m = minsOf(c); return timeGroup(c) * 100000 + (m ? m.a + m.w : 99999); }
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
    clearTimeHeads();
    let lastG = -1;
    sorted.forEach(c => {
      if(mode === 'time'){ const g = timeGroup(c); if(g !== lastG){ lastG = g; const h = document.createElement('h2'); h.className = 'timeHead'; h.setAttribute('data-time-head', ''); h.textContent = g < 5 ? TIME_GROUPS[g][1] : g === 5 ? 'Mit Wartezeit' : 'Ohne Zeitangabe'; grid.appendChild(h); } }
      grid.appendChild(c);
    });
    if(mode === 'time') apply();
    if (typeof window.updateFavBadges === "function") window.updateFavBadges();
  }

  // 50er-Liste 3 Nr. 42: A–Z-Sprungleiste rechts (nur bei Sortierung A–Z und ab 30 sichtbaren Rezepten)
  // Überarbeitet (Dez. 2026, Besitzer: „Usability vom Alphabet verbessern“): springt schon beim Aufsetzen, Buchstabe nach der Höhe des
  // Fingers (auch wenn er seitlich von der Leiste rutscht), große Blase mit dem Buchstaben, aktueller Buchstabe markiert (auch beim
  // normalen Scrollen), Leiste bleibt unter Suchfeld/Filtern und über der Tab-Leiste, Ziel landet unter der Titelkapsel.
  const azBar = document.createElement('nav'); azBar.className = 'azBar'; azBar.setAttribute('aria-label', 'Zu Buchstabe springen'); azBar.hidden = true;
  const azBubble = document.createElement('div'); azBubble.className = 'azBubble'; azBubble.setAttribute('aria-hidden', 'true');
  document.body.append(azBar, azBubble);
  const firstLetter = (c)=>{ const t = (c.getAttribute('data-title') || '').trim().toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); const ch = t.charAt(0); return /[A-Z]/.test(ch) ? ch : '#'; };
  let azBtns = [], azCur = '', azDrag = false, azLast = '', azHide = 0, azRaf = 0, azHold = 0;
  function paintAz(){
    const mode = (sortMenuItems.find((x)=> x.classList.contains('active')) || {}).dataset?.sort || 'title';
    const vis = cards.filter((c)=> c.style.display !== 'none');
    if(mode !== 'title' || vis.length < 30){ azBar.hidden = true; azBtns = []; return; }
    const letters = [...new Set(vis.map(firstLetter))];
    azBar.innerHTML = letters.map((l)=> `<button type="button" data-az="${l}" aria-label="${l === '#' ? 'Ziffern' : l}">${l}</button>`).join('');
    azBtns = [...azBar.querySelectorAll('[data-az]')]; azCur = '';
    azBar.hidden = false;
    azPlace();
  }
  // Lage: unter der Trefferzahl (am Anfang) bzw. unter der Titelkapsel, oberhalb der Tab-Leiste; wird es eng, rücken die Buchstaben zusammen
  const azTopMin = ()=> 72;
  function azPlace(keepMark){
    if(azBar.hidden || !azBtns.length || azDrag) return;
    const rc = document.getElementById('resultCount'), tb = document.getElementById('tabbar');
    // feste Lage (springt nicht beim Scrollen weg, sonst läge nach dem ersten Sprung ein anderer Buchstabe unter dem Finger):
    // so weit unten, wie die Trefferzahl ganz oben auf der Seite steht
    const top = Math.max(azTopMin(), rc ? rc.getBoundingClientRect().bottom + scrollY + 4 : 0);
    const bottom = (tb ? tb.getBoundingClientRect().top : innerHeight) - 8;
    const each = Math.max(12, Math.min(22, (bottom - top - 8) / azBtns.length));
    azBar.style.setProperty('--azH', each + 'px');
    const h = each * azBtns.length + 8;
    azBar.style.setProperty('--azY', Math.round(Math.max(azTopMin(), Math.min(top, bottom - h))) + 'px');
    azBar.classList.toggle('isTight', each < 18);
    if(!azDrag && !keepMark) azMark(azVisible());
  }
  // Buchstabe der obersten sichtbaren Karte
  const azVisible = ()=>{ const y = azTopMin(); let l = ''; for(const c of cards){ if(c.style.display === 'none') continue; const r = c.getBoundingClientRect(); if(r.bottom > y + 20){ l = firstLetter(c); break; } } return l; };
  const azMark = (l)=>{ if(l === azCur) return; azCur = l; azBtns.forEach((b)=> b.classList.toggle('cur', b.dataset.az === l)); };
  let azRevealed = false;
  const azJump = (l)=>{
    if(!l) return;
    // Karten, die sich beim Scrollen erst einblenden (SCROLL_FX), sofort zeigen – sonst landet der Sprung kurz auf einer leeren Seite
    if(!azRevealed){ azRevealed = true; document.querySelectorAll('.bxRv').forEach((el)=>{ el.classList.remove('bxRv', 'bxRvX', 'bxIn'); el.style.transitionDelay = ''; }); }
    const c = cards.find((x)=> x.style.display !== 'none' && firstLetter(x) === l); if(!c) return;
    const go = ()=> window.scrollTo({ top: Math.max(0, c.getBoundingClientRect().top + scrollY - azTopMin() - 4) });
    go(); azMark(l);
    // Karten ab der 7. werden erst beim Sichtbarwerden gemessen (content-visibility) – danach Lage einmal nachziehen
    requestAnimationFrame(()=> requestAnimationFrame(()=>{ if(Math.abs(c.getBoundingClientRect().top - azTopMin() - 4) > 8) go(); }));
  };
  // Buchstabe nach der Höhe – der Finger darf seitlich von der Leiste rutschen
  const azAt = (y)=>{ let best = null, d = Infinity; azBtns.forEach((b)=>{ const r = b.getBoundingClientRect(), m = Math.abs(r.top + r.height / 2 - y); if(m < d){ d = m; best = b; } }); return best; };
  azLast = ''; azHide = 0;
  const azShow = (b)=>{
    const l = b.dataset.az; if(l === azLast) return; azLast = l;
    azBubble.textContent = l === '#' ? '#' : l;
    const r = b.getBoundingClientRect(); azBubble.style.setProperty('--bY', Math.round(r.top + r.height / 2) + 'px');
    azBubble.classList.add('on'); clearTimeout(azHide);
    azJump(l); window.KOCHBUCH_UI?.haptic?.('light');
  };
  azBar.addEventListener('pointerdown', (e)=>{
    const b = azAt(e.clientY); if(!b) return;
    e.preventDefault(); azDrag = true; azLast = ''; azBar.classList.add('isDrag');
    // Finger bleibt ohnehin beim Element; nur die Maus braucht die Erfassung (auf dem iPhone verschwand die Leiste damit beim Springen)
    if(e.pointerType === 'mouse'){ try{ azBar.setPointerCapture(e.pointerId); }catch{} }
    azShow(b);
  });
  azBar.addEventListener('pointermove', (e)=>{ if(!azDrag) return; const b = azAt(e.clientY); if(b) azShow(b); });
  const azEnd = ()=>{
    if(!azDrag) return; azDrag = false; azHold = Date.now() + 700; azBar.classList.remove('isDrag'); azHide = setTimeout(()=> azBubble.classList.remove('on'), 300);
    // iOS malt feste Ebenen nach einem Sprung unter dem Finger manchmal nicht neu – einmal frisch aufbauen
    azBar.style.display = 'none'; void azBar.offsetWidth; azBar.style.display = ''; azPlace(true);
  };
  azBar.addEventListener('pointerup', azEnd); azBar.addEventListener('pointercancel', azEnd); azBar.addEventListener('lostpointercapture', azEnd);
  // Finger außerhalb der Leiste losgelassen (ohne Erfassung kommt pointerup dort an)
  document.addEventListener('pointerup', azEnd, true); document.addEventListener('pointercancel', azEnd, true);
  // Tastatur (Enter/Leertaste auf einem Buchstaben) – Klicks mit Finger/Maus erledigt schon pointerdown
  azBar.addEventListener('click', (e)=>{ const b = e.target.closest('[data-az]'); if(b && e.detail === 0) azJump(b.dataset.az); });

  addEventListener('scroll', ()=>{ if(azRaf || azBar.hidden || azDrag || Date.now() < azHold) return; azRaf = requestAnimationFrame(()=>{ azRaf = 0; azMark(azVisible()); }); }, { passive: true });
  addEventListener('resize', ()=>{ requestAnimationFrame(()=> azPlace()); });
  // Tastatur offen (Suche) → Leiste weg, sonst liegt sie über dem Feld
  document.addEventListener('focusin', (e)=>{ if(e.target.matches?.('input, textarea')) azBar.classList.add('isOff'); });
  document.addEventListener('focusout', ()=> azBar.classList.remove('isOff'));
  // Nr. 39: „3×“ (gekocht) an den Karten
  function paintCooked(){
    const st = getStats();
    cards.forEach((c)=>{
      const n = Number((st[c.getAttribute('data-recipe-id')] || {}).cookedCount || 0), meta = c.querySelector('.recipeMeta'); if(!meta) return;
      let el = meta.querySelector('.metaCooked');
      if(!n){ el?.remove(); return; }
      if(!el){ el = document.createElement('span'); el.className = 'metaItem metaCooked'; meta.appendChild(el); }
      el.innerHTML = `<span class="metaIcon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg></span><span>${n}×<span class="srOnly"> gekocht</span></span>`;
    });
  }
  paintCooked(); window.addEventListener('kochbuch:synced', paintCooked);
  // 50er-Liste 4 Nr. 42: „Mi“ an Karten, die in den nächsten 7 Tagen geplant sind
  function paintPlanned(){
    let pl = {}; try{ pl = JSON.parse(localStorage.getItem('kochbuch.plan') || '{}') || {}; }catch{}
    const WDS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'], when = new Map(), t0 = new Date(); t0.setHours(12, 0, 0, 0);
    for(let i = 0; i < 7; i++){ const d = new Date(t0.getTime() + i * 864e5), k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      (pl[k] || []).forEach((e)=>{ if(e && e.id && !e.leftover && !when.has(e.id)) when.set(e.id, i === 0 ? 'heute' : i === 1 ? 'morgen' : WDS[d.getDay()]); }); }
    cards.forEach((c)=>{ const meta = c.querySelector('.recipeMeta'); if(!meta) return; let el = meta.querySelector('.metaPlanned'); const w = when.get(c.getAttribute('data-recipe-id'));
      if(!w){ el?.remove(); return; } if(!el){ el = document.createElement('span'); el.className = 'metaItem metaPlanned'; meta.prepend(el); } el.textContent = w === 'heute' || w === 'morgen' ? `Geplant: ${w}` : `Geplant: ${w}`; });
  }
  paintPlanned(); window.addEventListener('kochbuch:synced', paintPlanned);
  // Nr. 40: Vorschläge aus den Rezeptnamen beim Tippen (native Liste des Browsers)
  if(q && !document.getElementById('titleList')){
    const dl = document.createElement('datalist'); dl.id = 'titleList';
    dl.innerHTML = [...new Set(cards.map((c)=> c.getAttribute('data-title') || '').filter(Boolean))].sort((a, b)=> a.localeCompare(b, 'de')).map((t)=> `<option value="${t.replace(/"/g, '&quot;')}"></option>`).join('');
    document.body.appendChild(dl); q.setAttribute('list', 'titleList'); q.setAttribute('autocomplete', 'off');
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
      try{ paintAz(); }catch{}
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
