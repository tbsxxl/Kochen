---
layout: page
title: Rezept hochladen
permalink: /neues-rezept/
---

<div class="section" style="margin-top:6px" id="uploadGate" hidden>
  <div class="uEmpty">
    <div class="uEmptyTitle">Bitte zuerst anmelden</div>
    <div class="uEmptyText">Melde dich mit Face ID an, um Rezepte hochzuladen oder vorzuschlagen.</div>
    <a class="btn action" href="{{ '/konto/' | relative_url }}" style="margin-top:12px">Zum Profil</a>
  </div>
</div>

<form id="uploadForm" class="uploadForm" hidden autocomplete="off" novalidate>
  <!-- Entwürfe (Dez. 2026, F60): abgelegte Rezepte auf diesem Gerät, `kochbuch.ui.uploadDrafts` -->
  <div class="section draftBox" id="draftBox" hidden>
    <h2 class="sheetGroupTitle">Entwürfe</h2>
    <div class="listGroup compactList" id="draftList"></div>
  </div>
  <div class="section card cardPad uploadCard importCard" id="importCard" style="margin-top:6px">
    <label class="fieldLabel" for="importUrl">Von einer Webseite übernehmen (optional)</label>
    <div class="searchRow searchRowCompact">
      <input id="importUrl" type="url" inputmode="url" placeholder="Link zum Rezept einfügen" autocomplete="off">
      <button class="btn secondary" id="importBtn" type="button">Übernehmen</button>
    </div>
    <div class="photoImportRow" id="photoImportRow" hidden>
      <button class="btn secondary photoImportBtn" id="photoImportBtn" type="button"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg><span>Aus Fotos übernehmen</span></button>
      <input id="photoImportIn" type="file" accept="image/*" multiple hidden>
    </div>
    <p class="sub importHint" id="importHint">Klappt bei den meisten großen Rezeptseiten. Danach alles prüfen und bei Bedarf anpassen.</p>
  </div>

  <div class="section">
    <label class="photoPick" id="photoPick">
      <input type="file" id="photoIn" accept="image/*" hidden>
      <img decoding="async" id="photoPreview" alt="" hidden>
      <span class="photoPickEmpty" id="photoEmpty"><svg class="uiIcon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4h-5L7 7H4a2 2 0 00-2 2v9a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2h-3z"/><circle cx="12" cy="13" r="3.5"/></svg>Foto auswählen</span>
    </label>
    <label class="checkRow"><input type="checkbox" id="cropIn" checked> Ränder links und rechts abschneiden (KI-Wasserzeichen)</label>
    <div class="cropRow"><label class="fieldLabel" for="cropFmt">Ausschnitt</label>
      <select class="fieldInput" id="cropFmt"><option value="">wie fotografiert</option><option value="16:9">16 : 9 (wie die Karten)</option><option value="4:3">4 : 3</option><option value="1:1">quadratisch</option></select></div>
    <div class="cropRow" id="cropPosRow" hidden><label class="fieldLabel" for="cropPos">Lage <span class="sub" id="cropPosLabel"></span></label>
      <input type="range" id="cropPos" min="0" max="100" value="50" class="cropRange"></div>
  </div>

  <div class="section card cardPad uploadCard">
    <label class="fieldLabel" for="titleIn">Titel</label>
    <input class="fieldInput" id="titleIn" maxlength="120" placeholder="z. B. Hähnchenbrust in Pfefferrahmsoße" required>
    <p class="fieldHint">Nur das Gericht, kurz (höchstens etwa 40 Zeichen). Beilagen kommen in die Unterzeile.</p>

    <label class="fieldLabel" for="subtitleIn">Unterzeile (optional)</label>
    <input class="fieldInput" id="subtitleIn" maxlength="120" placeholder="z. B. mit Romanesco und Kartoffelpüree">

    <label class="fieldLabel" for="catIn">Kategorie</label>
    <select class="fieldInput" id="catIn" required>
      <option value="">Bitte wählen …</option>
      {% for c in site.data.categories %}<option>{{ c }}</option>{% endfor %}
    </select>

    <div class="fieldLabel">Weitere Kategorien</div>
    <div class="chips" id="extraCats">
      {% for c in site.data.categories %}<button type="button" class="pillToggle" data-cat="{{ c | escape }}" aria-pressed="false">{{ c }}</button>{% endfor %}
    </div>

    <div class="fieldRow">
      <div style="flex:1">
        <label class="fieldLabel" for="timeIn">Zeit</label>
        <input class="fieldInput" id="timeIn" maxlength="160" placeholder="z. B. 30 Min">
      </div>
      <div style="flex:0 0 120px">
        <label class="fieldLabel" for="servIn">Portionen</label>
        <input class="fieldInput" id="servIn" inputmode="numeric" value="2">
      </div>
    </div>

    <label class="fieldLabel" for="formIn">Backform (optional, z. B. „26 cm“ rund oder „20x30 cm“)</label>
    <input class="fieldInput" id="formIn" maxlength="20" placeholder="nur bei Kuchen, Aufläufen …">

    <div class="fieldLabel" id="sidesLabel">Beilagen zur Auswahl (optional)</div>
    <div class="chips sidePicker" id="sidePicker" role="group" aria-labelledby="sidesLabel">
      {%- for s in site.data.sides %}<button type="button" class="pillToggle" data-side="{{ s[0] }}" aria-pressed="false">{{ s[1].name }}</button>{% endfor %}
    </div>

    <label class="fieldLabel" for="tagsIn">Stichwörter (antippen oder mit Komma getrennt eintragen)</label>
    <input class="fieldInput" id="tagsIn" placeholder="z. B. hähnchen, ofen">
    <div class="chips tagPicker" id="tagPicker">
      {%- for grp in site.data.tags %}{% for t in grp[1] %}<button type="button" class="pillToggle" data-tag="{{ t | escape }}" aria-pressed="false">{{ site.data.tag_labels[t] | default: t }}</button>{% endfor %}{% endfor %}
    </div>

    <label class="fieldLabel" for="sourceIn">Quelle (optional)</label>
    <input class="fieldInput" id="sourceIn" maxlength="60" placeholder="z. B. HelloFresh">
  </div>

  <div class="section card cardPad uploadCard">
    <label class="fieldLabel" for="ingIn">Zutaten – eine pro Zeile</label>
    <p class="fieldHint">Zwischenüberschrift: Zeile mit „## “ beginnen, z. B. „## Knusperpanade“.</p>
    <textarea class="codeArea uploadArea" id="ingIn" rows="8" placeholder="400 g Gnocchi&#10;1 Dose stückige Tomaten&#10;2 Zehen Knoblauch&#10;1 Prise Salz&#10;Parmesan nach Bedarf"></textarea>
    <div class="ingPreview" id="ingPreview"></div>
    <div class="ingRows" id="ingRows" hidden></div>
    <button class="btn accountBtn" id="ingRowAdd" type="button" hidden><svg class="ico icoPM" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>Zutat</button>
    <button class="btn accountBtn" id="ingSecAdd" type="button" hidden><svg class="ico icoPM" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>Zwischenüberschrift</button>
  </div>

  <div class="section card cardPad uploadCard">
    <label class="fieldLabel" for="stepsIn">Schritte – einer pro Zeile</label>
    <textarea class="codeArea uploadArea" id="stepsIn" rows="8" placeholder="Knoblauch hacken und in Olivenöl anschwitzen.&#10;Tomaten dazugeben und 10 Min köcheln lassen.&#10;…"></textarea>

    <label class="fieldLabel" for="prepIn">Vorbereiten (optional) – eine Aufgabe pro Zeile</label>
    <textarea class="codeArea uploadArea" id="prepIn" rows="4" placeholder="Zwiebel würfeln&#10;zuerst: Backofen auf 200 °C vorheizen&#10;später: Kartoffeln schälen, während das Fleisch schmort"></textarea>
    <div class="fieldHint">Erscheint im Kochmodus vor Schritt 1. Leer lassen: die App liest die Vorbereitung selbst aus den Schritten. „zuerst:“ = gleich anstellen, „später:“ = erst während des Kochens.</div>

    <label class="fieldLabel" for="notesIn">Tipps (optional)</label>
    <textarea class="codeArea uploadArea" id="notesIn" rows="3" placeholder="z. B. Schmeckt auch mit Mozzarella."></textarea>
  </div>

  <div class="section">
    <div class="uploadWarn" id="uploadWarn" role="status" aria-live="polite" hidden><p class="uploadWarnHead">Kurz prüfen</p><ul></ul></div>
    <p class="accountError" id="uploadErr" hidden></p>
    <button class="btn action" id="uploadBtn" type="submit" style="width:100%">Rezept veröffentlichen</button>
    <button class="btn btnGhost" id="draftPark" type="button" style="width:100%;margin-top:8px" hidden>Als Entwurf ablegen und neu anfangen</button>
    <p class="sub uploadHint" id="uploadHint">Das Rezept wird direkt ins Kochbuch übernommen und ist nach ca. 2 Minuten online. Dein Entwurf bleibt bis dahin auf diesem Gerät gespeichert.</p>
  </div>

  <div class="section" id="deleteSection" hidden>
    <button class="btn btnDangerOutline" id="deleteBtn" type="button" style="width:100%">Rezept löschen</button>
  </div>
</form>

<div class="section" id="uploadDone" hidden></div>

<script defer src="{{ '/assets/upload.js' | relative_url }}?v={{ site.time | date: '%s' }}"></script>
