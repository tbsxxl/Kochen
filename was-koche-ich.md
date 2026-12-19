---
layout: page
title: Was koche ich?
permalink: /was-koche-ich/
---

<div class="section" style="margin-top:6px">
  <div class="segmented" role="tablist" aria-label="Modus">
    <button class="segBtn active" id="modePantry" type="button" role="tab" aria-selected="true">Was habe ich da?</button>
    <button class="segBtn" id="modeRandom" type="button" role="tab" aria-selected="false">Überrasch mich</button>
  </div>
</div>

<!-- Zutatensuche -->
<div id="pantryPanel">
  <div class="section">
    <p class="sub" style="margin:0 0 12px">Gib ein, was im Kühlschrank ist. Salz, Pfeffer, Öl und Wasser zählen als vorhanden.</p>
    <div class="searchRow searchRowCompact">
      <input id="pantryInput" type="text" placeholder="z. B. Hähnchen, Paprika, Reis" autocomplete="off" enterkeyhint="done" list="pantrySuggest" />
      <button id="pantryAdd" class="btn action" type="button" aria-label="Zutat hinzufügen"><svg class="ico icoPM" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
    </div>
    <datalist id="pantrySuggest"></datalist>
    <div class="chips pantryChips" id="pantryChips"></div>
  </div>
  <div class="section aiBox" id="ideasBox" hidden>
    <button class="btn btnGhost aiBtn" id="ideasBtn" type="button"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4z M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg><span>Den Koch fragen, was am besten passt</span></button>
    <div class="aiOut" id="ideasOut" aria-live="polite"></div>
  </div>
  <div class="section">
    <div class="stack" id="pantryResults"></div>
  </div>
</div>

<!-- Zufall -->
<div id="randomPanel" hidden>
  <div class="section">
    <div class="chips" id="randomFilters">
      <button class="pillToggle" type="button" data-filter="Schnell" aria-pressed="false">Schnell</button>
      <button class="pillToggle" type="button" data-filter="Vegetarisch" aria-pressed="false">Vegetarisch</button>
      <button class="pillToggle" type="button" data-filter="fav" aria-pressed="false"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 00-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 00-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 000-7.8z" fill="none" stroke="currentColor" stroke-width="2"/></svg>Nur Favoriten</button>
    </div>
  </div>
  <div class="section" id="randomHost"></div>
  <div class="section">
    <button class="btn action" id="randomAgain" type="button" style="width:100%"><svg class="uiIcon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01" stroke-width="2.6"/></svg> Noch mal würfeln</button>
  </div>
</div>

<script type="application/json" id="allRecipesJson">
[
{% assign sorted2 = site.recipes | sort: "title" %}
{% for r in sorted2 %}
  {
    "id": "{{ r.url | relative_url }}",
    "vt": "{{ r.url | slugify }}",
    "title": {{ r.title | jsonify }},
    "lang": {{ r.title_lang | default: "" | jsonify }},
    "category": {{ r.category | jsonify }},
    "categories": {{ r.categories | jsonify }},
    "time": {{ r.time | jsonify }},
    "servings": {{ r.servings | jsonify }},
    "ings": {{ r.ingredients | map: "item" | compact | jsonify }},
    "image": "{% if r.image %}{{ r.image | relative_url }}?v={{ site.image_version }}{% endif %}",
    "srcset": "{% if r.image %}{% include srcset.html src=r.image %}{% endif %}"
  }{% unless forloop.last %},{% endunless %}
{% endfor %}
]
</script>

<script defer src="{{ '/assets/what-to-cook.js' | relative_url }}?v={{ site.time | date: '%s' }}"></script>
