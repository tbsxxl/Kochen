---
layout: page
grouped: true
title: Gewürzschrank
permalink: /gewuerzschrank/
---

<!-- Vorrat mit Mengen (Dez. 2026, D36): assets/pantry.js -->
<section class="section pantryBox" aria-labelledby="pantryTitle">
  <h2 class="h2" id="pantryTitle">Vorrat mit Mengen</h2>
  <p class="sub" id="pantrySum">Reis, Nudeln, Dosen … mit Menge: „Zur Liste“ kauft nur, was fehlt, „Gekocht“ zieht ab.</p>
  <div class="searchRow searchRowCompact">
    <input id="pantryInput" type="text" placeholder="z. B. Reis 2 kg" autocomplete="off" enterkeyhint="done" aria-label="Vorrat mit Menge hinzufügen" />
    <button class="btn brandBtn shopAddBtn" id="pantryAddBtn" type="button" aria-label="Zum Vorrat hinzufügen"><svg class="ico icoPM" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
  </div>
  <div class="listGroup compactList" id="pantryList"></div>
</section>

<div class="section" style="margin-top:6px">
  <h2 class="h2">Immer da</h2>
  <p class="sub" id="spiceSummary">Was du immer da hast, kommt nicht auf die Einkaufsliste.</p>
  <div class="searchRow searchRowCompact spiceAdd">
    <input id="spiceInput" type="text" placeholder="Gewürz suchen oder hinzufügen" autocomplete="off" enterkeyhint="done" aria-label="Gewürz suchen oder hinzufügen" />
    <button class="btn brandBtn shopAddBtn" id="spiceAddBtn" type="button" aria-label="Hinzufügen"><svg class="ico icoPM" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
  </div>
</div>

<div class="section" id="spiceGroups"></div>

<script type="application/json" id="spiceRecipes">[{% for r in site.recipes %}[{% for i in r.ingredients %}{% if i.item %}{{ i.item | jsonify }}{% unless forloop.last %},{% endunless %}{% endif %}{% endfor %}]{% unless forloop.last %},{% endunless %}{% endfor %}]</script>
<script defer src="{{ '/assets/shopping.js' | relative_url }}?v={{ site.time | date: '%s' }}"></script>
<script defer src="{{ '/assets/spices.js' | relative_url }}?v={{ site.time | date: '%s' }}"></script>
<script defer src="{{ '/assets/pantry.js' | relative_url }}?v={{ site.time | date: '%s' }}"></script>
