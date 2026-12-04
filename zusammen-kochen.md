---
layout: page
title: Zusammen kochen
permalink: /zusammen-kochen/
---

<!-- Mehrere Rezepte gleichzeitig (Dez. 2026): ein gemeinsamer Ablauf, alles ist zur selben Zeit fertig. assets/together.js; ?prep=1 = Meal Prep -->
<div class="section tgTop">
  <div class="tgEat" id="tgEatRow">
    <label class="spLbl" for="tgEat">Essen um</label>
    <input class="spEat" id="tgEat" type="time" step="300">
  </div>
  <div class="tgChips" id="tgChips" aria-label="Rezepte"></div>
  <button class="btn tgAdd pressable" id="tgAdd" type="button"><svg class="ico icoPM" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg><span>Rezept dazu</span></button>
  <p class="tgSum num" id="tgSum" aria-live="polite"></p>
  <button class="tgModeBtn" id="tgMode" type="button" aria-pressed="false"></button>
</div>

<!-- Meal Prep (Dez. 2026): erst gemeinsam schneiden, am Ende einfrieren oder in den Kühlschrank -->
<div class="section tgPrepBox" id="tgPrepBox" hidden>
  <h2 class="homeSectionTitle">Zuerst alles vorbereiten</h2>
  <ul class="tgPrepList" id="tgPrepList"></ul>
</div>

<div class="section">
  <ol class="tgList" id="tgList"></ol>
</div>

<div class="section tgStore" id="tgStore" hidden>
  <h2 class="homeSectionTitle">Fertig – wohin damit?</h2>
  <div class="tgStoreList" id="tgStoreList"></div>
</div>

<!-- Rezept auswählen -->
<div class="sheetOverlay" id="tgPickOverlay"></div>
<section class="sheet" id="tgPickSheet" aria-label="Rezept dazunehmen" aria-hidden="true">
  <div class="sheetGrab"></div>
  <div class="sheetHead">
    <div class="sheetTitle">Was kochst du dazu?</div>
    <button class="navIconBtn pressable" id="tgPickClose" aria-label="Schließen" type="button"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
  </div>
  <div class="sheetBody">
    <div class="searchRow searchRowCompact" style="margin-bottom:8px"><input id="tgPickSearch" type="search" placeholder="Rezept suchen" autocomplete="off" /></div>
    <div id="tgPickList"></div>
  </div>
</section>

<script type="application/json" id="tgRecipes">[{% assign _s = site.recipes | sort: "title" %}{% for r in _s %}{"id":{{ r.url | relative_url | jsonify }},"t":{{ r.title | jsonify }},"z":{{ r.time | jsonify }},"c":{{ r.category | jsonify }},"cs":{{ r.categories | default: empty | jsonify }},"n":{{ r.servings | default: 2 | jsonify }},"p":{{ r.prep | default: nil | jsonify }},"i":"{% if r.image %}{{ r.image | relative_url }}?v={{ site.image_version }}{% endif %}"}{% unless forloop.last %},{% endunless %}{% endfor %}]</script>
<script defer src="{{ '/assets/prep.js' | relative_url }}?v={{ site.time | date: '%s' }}"></script>
<script defer src="{{ '/assets/together.js' | relative_url }}?v={{ site.time | date: '%s' }}"></script>
