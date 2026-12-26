---
layout: page
grouped: true
title: Wochenplan
permalink: /wochenplan/
---

<div class="section" style="margin-top:6px">
  <p class="householdNote" data-household-note hidden></p>
  <div class="weekNav">
    <button class="navIconBtn pressable" id="weekPrev" type="button" aria-label="Vorherige Woche"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
    <div class="weekNavLabel"><div id="weekTitle">Diese Woche</div><div class="weekNavRange" id="weekRange"></div></div>
    <button class="navIconBtn pressable" id="weekNext" type="button" aria-label="Nächste Woche"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
  </div>
  <button class="weekSum num" id="weekSum" type="button" aria-expanded="false" aria-controls="weekSumDetail" hidden></button>
  <ul class="weekSumDetail" id="weekSumDetail" hidden></ul>
  <script>/* Opt-50 Nr. 2: Platz für die Wochensumme gleich reservieren, wenn diese Woche schon etwas geplant ist (plan.js füllt sie danach) */
  (function(){ try{ var p = JSON.parse(localStorage.getItem("kochbuch.plan") || "{}"), d = new Date(), m = new Date(d.getFullYear(), d.getMonth(), d.getDate() - (d.getDay() + 6) % 7);
    for(var i = 0; i < 7; i++){ var x = new Date(m.getFullYear(), m.getMonth(), m.getDate() + i), k = x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0");
      if((p[k] || []).some(function(e){ return e && e.id && e.id !== "note"; })){ var s = document.getElementById("weekSum"); s.hidden = false; s.classList.add("isPending"); s.innerHTML = "&nbsp;"; break; } } }catch(e){} })();</script>
</div>

<div class="section freezerSuggest" id="freezerSuggest" hidden aria-labelledby="fsTitle">
  <div class="homeSectionHead"><h2 class="homeSectionTitle" id="fsTitle">Aus der Kühltruhe</h2><a class="homeAllLink" href="{{ '/kuehltruhe/' | relative_url }}">Kühltruhe</a></div>
  <div class="listGroup" id="fsList"></div>
</div>

<div class="section freezerSuggest wishSuggest" id="wishSuggest" hidden aria-labelledby="wsTitle">
  <div class="homeSectionHead"><h2 class="homeSectionTitle" id="wsTitle">Gewünscht</h2></div>
  <div class="listGroup" id="wsList"></div>
</div>

<div class="section weekFillRow" id="weekFillRow">
  <button class="btn weekFill pressable" id="weekFill" type="button"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 14h2M14 14h2M8 18h2"/></svg><span>Woche füllen</span></button>
  <span class="weekFillHint" id="weekFillHint"></span>
  <button class="btn weekOptsBtn pressable" id="weekOptsBtn" type="button" aria-haspopup="dialog" aria-label="Optionen für Woche füllen"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg><span>Optionen</span></button>
</div>

<!-- Woche per Satz (Dez. 2026, 100er-Liste K97): /api/ai/week, nur angemeldet und mit eingerichtetem Claude -->
<div class="section aiWeek" id="aiWeek" hidden>
  <label class="aiLbl" for="aiWeekIn">Woche per Satz planen</label>
  <div class="aiRow"><input class="fieldInput" id="aiWeekIn" type="text" placeholder="z. B. wenig Zeit, einmal Fisch, Samstag Gäste" enterkeyhint="send" autocomplete="off" maxlength="300"><button class="btn pressable" id="aiWeekGo" type="button">Planen</button></div>
  <p class="sub aiHint">Füllt die freien Tage der angezeigten Woche – für die nächste Woche erst weiterblättern.</p>
  <p class="sub aiOut" id="aiWeekOut" aria-live="polite"></p>
</div>

<div class="section nextWeekHint" id="nextWeekHint" hidden><span>Nächste Woche ist noch leer</span><button class="btn btnGhost pressable" id="nextWeekGo" type="button">Nächste Woche planen</button></div>

<div class="section">
  <div class="stack" id="weekDays"></div>
</div>

<div class="section">
  <button class="btn action" id="weekToShopping" type="button" style="width:100%">Zutaten auf die Einkaufsliste</button>
  <p class="sub weekHint" id="weekHint"></p>
  <div class="weekShareRow">
  <button class="btn btnGhost weekShareBtn" id="weekShare" type="button" aria-label="Woche als Bild teilen"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7.5 7.5L12 3l4.5 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 11H6a2 2 0 00-2 2v6a2 2 0 002 2h12a2 2 0 002-2v-6a2 2 0 00-2-2h-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>Als Bild</button>
  <button class="btn btnGhost weekShareBtn" id="weekShareText" type="button" hidden aria-label="Woche als Text teilen"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>Als Text</button>
  <button class="btn btnGhost weekShareBtn" id="weekIcs" type="button" hidden aria-label="Woche in den Kalender"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16 2v4M8 2v4M3 10h18M12 14v4M10 16h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>Kalender</button>
  </div>
</div>

<!-- Optionen für „Woche füllen“ (Dez. 2026): selten geändert, darum im Blatt statt vor dem Plan -->
<div class="sheetOverlay" id="weekOptsOverlay"></div>
<section class="sheet" id="weekOptsSheet" aria-labelledby="weekOptsTitle" aria-hidden="true">
  <div class="sheetGrab"></div>
  <div class="sheetHead">
    <h2 class="sheetTitle" id="weekOptsTitle">Woche füllen</h2>
    <button class="navIconBtn pressable" id="weekOptsClose" aria-label="Schließen" type="button"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
  </div>
  <div class="sheetBody weekOptsBody">
    <div class="weekOptsScroll">
    <div class="weekOpts">
    <label class="weekBudget"><span>Kochen</span>
      <select id="weekServ" aria-label="Portionen beim Kochen">
        <option value="1">1 Portion</option><option value="2">2 Portionen</option><option value="3">3 Portionen</option><option value="4">4 Portionen</option><option value="6">6 Portionen</option><option value="0">wie im Rezept</option>
      </select>
    </label>
    <label class="weekBudget"><span>Reste</span>
      <select id="weekMode" aria-label="Reste am nächsten Tag essen">
        <option value="rest">am nächsten Tag</option><option value="fresh">keine, jeden Tag frisch</option>
      </select>
    </label>
    <label class="weekBudget"><span>Frei lassen</span>
      <select id="weekSkip" aria-label="Tage frei lassen">
        <option value="">keinen Tag</option><option value="0">Sonntag</option><option value="6">Samstag</option><option value="6,0">Samstag und Sonntag</option><option value="5">Freitag</option>
      </select>
    </label>
    <label class="weekBudget"><span>Budget</span>
      <select id="weekBudget" aria-label="Budget für Woche füllen">
        <option value="">ohne</option><option value="25">höchstens 25 €</option><option value="35">höchstens 35 €</option><option value="45">höchstens 45 €</option><option value="60">höchstens 60 €</option><option value="80">höchstens 80 €</option>
      </select>
    </label>
    </div>
    <div class="weekTplBox">
    <!-- Vorlagen (Dez. 2026, D48): Woche speichern und später auf freie Tage einsetzen -->
    <h3 class="sheetGroupTitle">Vorlagen</h3>
    <div class="weekTpl" id="weekTpl"></div>
    <button class="btn btnGhost" id="weekTplSave" type="button" style="width:100%">Diese Woche als Vorlage speichern</button>
    <button class="btn btnGhost" id="weekRepeat" type="button" style="width:100%;margin-top:8px">Woche davor wiederholen</button>
    <button class="btn btnGhost" id="weekClear" type="button" style="width:100%;margin-top:8px">Diese Woche ab heute leeren</button>
    </div>
    </div>
    <button class="btn action" id="weekOptsDone" type="button">Fertig</button>
  </div>
</section>

<!-- Einkaufen: welche Tage? (Dez. 2026) -->
<div class="sheetOverlay" id="shopDaysOverlay"></div>
<section class="sheet" id="shopDaysSheet" aria-labelledby="shopDaysTitle" aria-hidden="true">
  <div class="sheetGrab"></div>
  <div class="sheetHead">
    <h2 class="sheetTitle" id="shopDaysTitle">Für welche Tage einkaufen?</h2>
    <button class="navIconBtn pressable" id="shopDaysClose" aria-label="Schließen" type="button"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
  </div>
  <div class="sheetBody shopDaysBody">
    <div class="shopDaysList" id="shopDaysList"></div>
    <button class="btn action" id="shopDaysGo" type="button">Auf die Liste</button>
  </div>
</section>

<!-- Rezept auswählen -->
<div class="sheetOverlay" id="pickSheetOverlay"></div>
<section class="sheet" id="pickSheet" aria-label="Rezept auswählen" aria-hidden="true">
  <div class="sheetGrab"></div>
  <div class="sheetHead">
    <h2 class="sheetTitle" id="pickTitle">Rezept auswählen</h2>
    <button class="navIconBtn pressable" id="pickClose" aria-label="Schließen" type="button"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
  </div>
  <div class="sheetBody">
    <div class="segmented pickMode" id="pickMode" role="radiogroup" aria-label="Eintragen als">
      <button type="button" class="segBtn active" role="radio" aria-checked="true" data-mode="cook">Kochen</button>
      <button type="button" class="segBtn" role="radio" aria-checked="false" data-mode="rest">Reste</button>
      <button type="button" class="segBtn" role="radio" aria-checked="false" data-mode="freezer">Kühltruhe</button>
    </div>
    <div class="searchRow searchRowCompact" style="margin-bottom:8px">
      <input id="pickSearch" type="search" placeholder="Rezept suchen" autocomplete="off" maxlength="80" />
    </div>
    <div id="pickList"></div>
  </div>
</section>

<script type="application/json" id="allRecipesJson">
[
{% assign sorted2 = site.recipes | sort: "title" %}
{% for r in sorted2 %}
  {
    "id": "{{ r.url | relative_url }}",
    "title": {{ r.title | jsonify }},
    "category": {{ r.category | jsonify }},
    "categories": {{ r.categories | jsonify }},
    "tags": {{ r.tags | jsonify }},
    "time": {{ r.time | jsonify }},
    "servings": {{ r.servings | default: 1 | jsonify }},
    "ingredients": {{ r.ingredients | jsonify }},
    "sides": {% if r.sides %}{% include sides-json.html keys=r.sides %}{% else %}[]{% endif %},
    "image": "{% if r.image %}{{ r.image | relative_url }}?v={{ site.image_version }}{% endif %}",
    "srcset": "{% if r.image %}{% include srcset.html src=r.image %}{% endif %}"
  }{% unless forloop.last %},{% endunless %}
{% endfor %}
]
</script>

<script defer src="{{ '/assets/nutrition.js' | relative_url }}?v={{ site.time | date: '%s' }}"></script>
<script defer src="{{ '/assets/plan.js' | relative_url }}?v={{ site.time | date: '%s' }}"></script>
