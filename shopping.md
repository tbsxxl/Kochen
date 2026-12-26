---
layout: page
grouped: true
title: Einkaufsliste
permalink: /shopping/
---

<div class="section" style="margin-top:6px">
  <p class="householdNote" data-household-note hidden></p>
  <div class="searchRow searchRowCompact">
    <input id="addShopItem" type="search" placeholder="Artikel hinzufügen" autocomplete="off" maxlength="400" />
    <button class="btn brandBtn shopAddBtn" id="addShopBtn" type="button" aria-label="Hinzufügen"><svg class="ico icoPM" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
  </div>
  <div class="shopSuggest" id="shopSuggest" aria-label="Vorschläge" hidden></div>
</div>

<!-- Was fehlt? (Dez. 2026, 100er-Liste K99): Foto vom Kühlschrank → /api/ai/fridge vergleicht mit dem, was die geplanten Gerichte brauchen -->
<div class="section fridgeAi" id="fridgeAi" hidden>
  <label class="btn btnGhost fridgeAiBtn pressable" for="fridgeAiFile"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg><span>Was fehlt? Kühlschrank fotografieren</span></label>
  <input id="fridgeAiFile" type="file" accept="image/*" capture="environment" hidden>
</div>

<div class="shopToolbar" id="reweStartRow" hidden>
  <div class="shopProg" id="shopProg" aria-hidden="true"></div>
  <div class="shopToolbarInfo"><span id="shopOpenCount"></span><span class="shopFor" id="shopFor"></span><span class="shopPrice" id="shopPrice" hidden></span></div>
  <div class="shopToolbarBtns">
  <button class="reweChip pressable" id="shopShare" type="button" aria-label="Einkaufsliste teilen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7.5 7.5L12 3l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 11H6a2 2 0 00-2 2v6a2 2 0 002 2h12a2 2 0 002-2v-6a2 2 0 00-2-2h-2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>Teilen</button>
  <button class="reweChip pressable" id="shopShareLink" type="button" aria-label="Einkaufsliste als Link teilen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 005.66 0l3-3a4 4 0 00-5.66-5.66l-1 1M14 10a4 4 0 00-5.66 0l-3 3a4 4 0 005.66 5.66l1-1" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>Als Link</button>
  <button class="reweChip pressable" id="shopShareImg" type="button" aria-label="Einkaufsliste als Bild teilen"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="8.5" cy="9.5" r="1.6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M21 16l-5-5-8 8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>Als Bild</button>
  <button class="reweChip pressable shopModeBtn" id="shopModeBtn" type="button" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14v16H5z M9 9l2 2 4-4 M9 15h6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Einkaufen</span></button>
  <button class="reweChip pressable shopOrderBtn" id="shopOrderBtn" type="button" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4v16M8 20l-3-3M8 20l3-3M16 20V4M16 4l-3 3M16 4l3 3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Reihenfolge</span></button>
  <button class="reweChip pressable" id="shopByRecipe" type="button" aria-pressed="false" aria-label="Nach Rezept ordnen" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
  <button class="reweChip pressable" id="reweStart" type="button" aria-label="Bei REWE bestellen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l2.4 11.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L21 8H6.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="9.5" cy="20" r="1.4" fill="currentColor"/><circle cx="17" cy="20" r="1.4" fill="currentColor"/></svg>Bei REWE bestellen</button>
  </div>
</div>

<div class="section shopFilterRow" id="shopFilterRow" hidden>
  <input class="fieldInput" id="shopFilter" type="search" placeholder="In der Liste suchen" aria-label="In der Einkaufsliste suchen" autocomplete="off">
</div>

<div class="section">
  <div id="shopList"></div>
</div>

<!-- D31 (Dez. 2026): Siri-Kurzbefehl „Auf die Einkaufsliste“ – nutzt /shopping/?add=… (Planen & Einkaufen) -->
<details class="section siriBox" id="siriBox" hidden>
  <summary class="siriSum">Per Siri auf die Liste</summary>
  <ol class="siriSteps">
    <li>App „Kurzbefehle“ öffnen, neuen Kurzbefehl anlegen und „Auf die Einkaufsliste“ nennen.</li>
    <li>Aktion „Text diktieren“ hinzufügen.</li>
    <li>Aktion „URL“ hinzufügen, die Adresse unten einsetzen und dahinter „Diktierter Text“ wählen.</li>
    <li>Aktion „URLs öffnen“ hinzufügen. Dann: „Hey Siri, auf die Einkaufsliste“ – „Milch, Eier und Brot“.</li>
  </ol>
  <div class="siriRow"><code class="siriUrl" id="siriUrl"></code><button class="btn btnGhost siriCopy pressable" id="siriCopy" type="button">Kopieren</button></div>
</details>


<div class="sheetOverlay" id="fridgeSheetOverlay"></div>
<section class="sheet" id="fridgeSheet" aria-labelledby="fridgeSheetTitle" aria-hidden="true">
  <div class="sheetGrab"></div>
  <div class="sheetHead">
    <h2 class="sheetTitle" id="fridgeSheetTitle">Was fehlt</h2>
    <button class="navIconBtn pressable" id="fridgeSheetClose" aria-label="Schließen" type="button"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
  </div>
  <div class="sheetBody fridgeBody"><div class="fridgeScroll" id="fridgeOut" aria-live="polite"></div>
    <button class="btn action" id="fridgeAdd" type="button" hidden>Auf die Liste</button></div>
</section>

<div class="sheetOverlay" id="shopItemOverlay"></div>
<section class="sheet" id="shopItemSheet" aria-labelledby="shopItemTitle" aria-hidden="true">
  <div class="sheetGrab"></div>
  <div class="sheetHead">
    <h2 class="sheetTitle" id="shopItemTitle">Artikel</h2>
    <button class="navIconBtn pressable" id="shopItemDone" aria-label="Fertig" type="button"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
  </div>
  <div class="sheetBody shopItemBody">
    <label class="shopItemLabel" for="shopItemName">Name</label>
    <input class="shopItemQty" id="shopItemName" type="text" autocomplete="off" maxlength="80">
    <label class="shopItemLabel" for="shopItemQty">Menge</label>
    <div class="shopItemQtyRow" id="shopItemQtyRow">
      <button class="stepBtn pressable" type="button" data-qstep="-1" aria-label="Weniger"><svg class="ico icoPM" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
      <input class="shopItemQty" id="shopItemQty" type="text" inputmode="text" placeholder="z. B. 500 g" autocomplete="off">
      <button class="stepBtn pressable" type="button" data-qstep="1" aria-label="Mehr"><svg class="ico icoPM" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
    </div>
    <label class="shopItemLabel" for="shopItemNote">Notiz</label>
    <input class="shopItemQty" id="shopItemNote" type="text" placeholder="z. B. Bio, die große Packung" autocomplete="off" maxlength="80">
    <label class="shopWeekly"><input type="checkbox" id="shopItemWeekly"><span>Jede Woche auf die Liste</span></label>
    <label class="shopWeekly"><input type="checkbox" id="shopItemStar"><span>Wichtig – oben in der Abteilung</span></label>
    <div class="shopItemLabel">Abteilung</div>
    <div class="chips" id="shopItemSections"></div>
    <div class="shopItemLabel">Kaufen im</div>
    <div class="chips" id="shopItemShop"></div>
    <div id="shopItemFrom" hidden><div class="shopItemLabel">Aus dem Rezept</div><div class="chips"></div></div>
    <div id="shopItemRest" class="shopItemRest" hidden><p class="shopItemLabel"></p><div class="chips"></div></div>
    <a class="btn btnGhost" id="shopItemRewe" href="#" target="_blank" rel="noopener">Bei REWE suchen</a>
    <button class="btn btnDangerOutline" id="shopItemDelete" type="button">Löschen</button>
  </div>
</section>

<div class="sheetOverlay" id="reweOverlay"></div>
<section class="sheet" id="reweSheet" aria-labelledby="reweTitle" aria-hidden="true">
  <div class="sheetGrab"></div>
  <div class="sheetHead">
    <h2 class="sheetTitle" id="reweTitle">Bei REWE bestellen</h2>
    <button class="navIconBtn pressable" id="reweClose" aria-label="Schließen" type="button"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
  </div>
  <div class="sheetBody reweBody">
    <div class="reweProgress" id="reweProgress"></div>
    <div class="reweItem" id="reweItem"></div>
    <div class="reweQty" id="reweQty"></div>
    <a class="btn brandBtn" id="reweSearch" href="#" target="_blank" rel="noopener">Bei REWE suchen</a>
    <div class="reweNav">
      <button class="btn btnGhost" id="reweSkip" type="button">Überspringen</button>
      <button class="btn btnGhost" id="reweInCart" type="button"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>Im Warenkorb</button>
    </div>
    <p class="reweHint">Öffnet die REWE-Suche (App oder Website). Produkt in den Warenkorb legen, zurückkommen und „Im Warenkorb“ tippen.</p>
  </div>
</section>

<!-- Einkaufsmodus: Abteilungen in der Reihenfolge des eigenen Ladens (pro Gerät, kochbuch.ui.shopOrder) -->
<div class="sheetOverlay" id="shopOrderOverlay"></div>
<section class="sheet" id="shopOrderSheet" aria-label="Reihenfolge im Laden" aria-hidden="true">
  <div class="sheetGrab"></div>
  <div class="sheetHead">
    <h2 class="sheetTitle">So läufst du durch den Laden</h2>
    <button class="navIconBtn pressable" id="shopOrderClose" aria-label="Schließen" type="button"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
  </div>
  <div class="sheetBody shopOrderBody">
    <ol class="shopOrderList" id="shopOrderList"></ol>
    <button class="btn action" id="shopOrderDone" type="button">Fertig</button>
  </div>
</section>

<div class="section" id="shopActions" hidden>
  <div style="display:flex;gap:10px">
    <button class="btn btnGhost" id="clearChecked" style="flex:1" type="button">Erledigte löschen</button>
    <button class="btn btnDangerOutline" id="clearAll" style="flex:1" type="button">Alles löschen</button>
  </div>
</div>

<script defer src="{{ '/assets/shopping.js' | relative_url }}?v={{ site.time | date: '%s' }}"></script>
