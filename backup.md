---
layout: page
grouped: true
title: Datensicherung
permalink: /backup/
---

<div class="section" style="margin-top:6px">
  <p class="sub" style="margin:0">Alle Daten dieses Geräts in einer Datei: Favoriten, Notizen, Kühltruhe, Liste und Plan. Mit Profil liegen sie zusätzlich auf dem Server.</p>
</div>

<div class="section">
  <div class="card cardPad accountCard">
    <h2 class="h2 accountTitle">Sichern</h2>
    <button class="btn action accountBtn" id="saveFile" type="button">Als Datei sichern</button>
    <p class="sub storeSize" id="storeSize" aria-live="polite">&nbsp;</p>
    <button class="btn btnGhost accountBtn" id="doExport" type="button">Als Text anzeigen</button>
    <div id="exportBox" hidden>
      <textarea id="exportOut" class="codeArea" readonly></textarea>
      <button class="btn accountBtn" id="copyExport" type="button" style="margin-top:8px">Kopieren</button>
    </div>
  </div>
</div>

{%- assign kbPdf = site.static_files | where: "path", "/assets/pdf/kochbuch.pdf" | first -%}
{%- if kbPdf %}
<!-- G50 (Dez. 2026): alle Rezepte als ein PDF (tools/cookbook-pdf.js, aktualisiert von pdfs.yml) -->
<div class="section">
  <div class="card cardPad accountCard">
    <h2 class="h2 accountTitle">Ganzes Kochbuch</h2>
    <p class="sub">Alle {{ site.recipes | size }} Rezepte mit Inhaltsverzeichnis in einem PDF – zum Ausdrucken oder Aufheben.</p>
    <a class="btn btnGhost accountBtn" href="{{ '/assets/pdf/kochbuch.pdf' | relative_url }}?v={{ kbPdf.modified_time | date: '%s' }}" download="Tobis-Kochbuch.pdf">Als PDF herunterladen</a>
  </div>
</div>
{%- endif %}

<div class="section">
  <div class="card cardPad accountCard">
    <h2 class="h2 accountTitle">Wiederherstellen</h2>
    <label class="btn accountBtn" for="importFile">Sicherungsdatei auswählen</label>
    <input id="importFile" type="file" accept="application/json,.json" hidden>
    <textarea id="importIn" class="codeArea" placeholder="… oder den Text einer Sicherung hier einfügen"></textarea>
    <p class="sub">„Zusammenführen“ behält deine jetzigen Daten und ergänzt sie. „Ersetzen“ überschreibt sie.</p>
    <div class="fieldRow">
      <button class="btn action accountBtn" id="mergeImport" type="button">Zusammenführen</button>
      <button class="btn btnDangerOutline accountBtn" id="doImport" type="button">Ersetzen</button>
    </div>
  </div>
</div>

<script defer src="{{ '/assets/backup.js' | relative_url }}?v={{ site.time | date: '%s' }}"></script>
