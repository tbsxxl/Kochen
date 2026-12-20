---
layout: page
grouped: true
title: Menüs
permalink: /menues/
---

<!-- Menüs und Anlässe (Dez. 2026): mehrere Gerichte für einen Anlass, Gästezahl gilt für alle – auf einmal planen,
     einkaufen und zusammen kochen. assets/menus.js, gespeichert in kochbuch.menus (synchronisiert). -->
<div class="section mnTop" id="mnTop">
  <p class="sub">Mehrere Gerichte für einen Anlass – für alle Gäste auf einmal planen, einkaufen und zusammen kochen.</p>
  <button class="btn action pressable" id="mnNew" type="button">Neues Menü</button>
</div>
<div class="section" id="mnList"></div>
<div class="section mnDetail" id="mnDetail" hidden></div>

<!-- Gericht auswählen -->
<div class="sheetOverlay" id="mnPickOverlay"></div>
<section class="sheet" id="mnPickSheet" aria-label="Gericht dazunehmen" aria-hidden="true">
  <div class="sheetGrab"></div>
  <div class="sheetHead">
    <div class="sheetTitle">Gericht dazu</div>
    <button class="navIconBtn pressable" id="mnPickClose" aria-label="Schließen" type="button"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
  </div>
  <div class="sheetBody">
    <div class="searchRow searchRowCompact" style="margin-bottom:8px"><input id="mnPickSearch" type="search" placeholder="Rezept suchen" autocomplete="off" aria-label="Rezept suchen" /></div>
    <div id="mnPickList"></div>
  </div>
</section>

<!-- Rezept zu einem Menü hinzufügen (/menues/?add=<rezept>) -->
<div class="sheetOverlay" id="mnAddOverlay"></div>
<section class="sheet" id="mnAddSheet" aria-label="Zu welchem Menü?" aria-hidden="true">
  <div class="sheetGrab"></div>
  <div class="sheetHead">
    <div class="sheetTitle">Zu welchem Menü?</div>
    <button class="navIconBtn pressable" id="mnAddClose" aria-label="Schließen" type="button"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
  </div>
  <div class="sheetBody"><div id="mnAddList"></div></div>
</section>

<script type="application/json" id="allRecipesJson">
[
{% assign sorted2 = site.recipes | sort: "title" %}
{% for r in sorted2 %}
  {
    "id": "{{ r.url | relative_url }}",
    "title": {{ r.title | jsonify }},
    "lang": {{ r.title_lang | default: "" | jsonify }},
    "subtitle": {{ r.subtitle | jsonify }},
    "category": {{ r.category | jsonify }},
    "time": {{ r.time | jsonify }},
    "servings": {{ r.servings | default: 1 | jsonify }},
    "allergens": {{ r.allergens | default: nil | jsonify }},
    "heat": {{ r.heat | default: 0 | jsonify }},
    "ingredients": {{ r.ingredients | jsonify }},
    "image": "{% if r.image %}{{ r.image | relative_url }}?v={{ site.image_version }}{% endif %}"
  }{% unless forloop.last %},{% endunless %}
{% endfor %}
]
</script>
<script defer src="{{ '/assets/menus.js' | relative_url }}?v={{ site.time | date: '%s' }}"></script>
