# Tobis Kochbuch

Statische Jekyll-Seite, gehostet auf Cloudflare Workers (Static Assets), Adresse:
https://kochbuch.tobis.workers.dev/ — Cloudflare baut jeden Push auf `main` automatisch.

## Arbeitsweise

- Änderungen auf einem eigenen Branch machen, Pull Request erstellen und ihn **selbst mergen**,
  sobald alles lokal geprüft ist (ausdrücklicher Wunsch des Besitzers).
- **Seit Dez. 2026 gibt es den Check „live“ (Action Live-Check)**: er prüft auf der echten Seite (`/version.json`), ob der Commit ausgeliefert ist.
- Der Cloudflare-Check auf Nicht-`main`-Branches („Workers Builds: kochbuch“) schlägt ohne Log sofort
  fehl; maßgeblich ist der Build nach dem Merge auf `main`. **Nach jedem Merge prüfen**, ob er grün ist:
  `curl -s https://api.github.com/repos/tbsxxl/Kochen/commits/<sha>/check-runs` (Eintrag „Workers Builds: kochbuch“;
  „build“/„deploy“ gehören zu GitHub Pages und sind egal). Rot = nichts geht live.
  Gelegentlich scheitert ein Build auch bei harmlosen Commits (z. B. reine Rezeptänderung); dann behebt der nächste
  Push auf `main` es meist. Lokal bauen + grüner GitHub-Check sprechen gegen einen echten Fehler.
  Ende Oktober 2026 meldete Cloudflare „failure“, obwohl die Änderungen live waren (Screenshot vom Besitzer) – bei Rot
  also erst auf der Seite nachsehen (aus dem Container nicht erreichbar, ggf. den Besitzer fragen).
  Im November 2026 meldete Cloudflare viermal hintereinander „failure“ (PR #105–#108), alles war trotzdem live.
  Im Dezember 2026 meldete Cloudflare neunmal hintereinander sofort „failure“ ohne Log (PR #217–#225) – laut Screenshot des Besitzers war alles live.
  **Seit 18.12.2026 abends** meldet Cloudflare bei jedem Commit (auch Branches) nach ~5 Min „failure“. `npx wrangler deploy --dry-run` läuft fehlerfrei
  (906 Dateien, Worker 94 KiB, alle Bindungen) – die Ursache steht nur im Build-Log im Cloudflare-Dashboard (Link im Check-Run unter `details_url`).
  Einen API-Token zum Lesen hat der Besitzer abgelehnt; bei Bedarf ihn um einen Screenshot des Logs bitten.

## Zuverlässigkeit (Dez. 2026, 100er-Liste A)

- **Fehlerprotokoll:** Inline-Skript ganz oben im Kopf von `_layouts/default.html` sammelt JS-Fehler (nur eigene Skripte, höchstens 5 je Seite/15 je
  Sitzung, gleiche Meldung einmal; `window.KOCHBUCH_LOG_ERROR(msg, src, line, col, stack)` für eigene Meldungen) und schickt sie an `POST /api/log`
  (KV `log:errors`, 200 Einträge, gleiche Meldung wird gezählt `n`). Besitzer: Konto → „Fehlerprotokoll“ (Kopieren/Leeren, `GET /api/log`,
  `POST /api/log/clear`). Bei Fehlermeldungen vom iPhone zuerst dort nachsehen lassen.
- **Ratenbegrenzung** im Worker (`RATE`/`rateLimit()`): je Isolat im Speicher (keine KV-Schreibvorgänge), nur POST auf Anmeldung, Einladungen,
  Haushalt, Import, Foto-Import, Fehlerprotokoll, Vorschläge; 429 mit `Retry-After`.
- **Wöchentliche Sicherung:** Cron → `weeklyBackup()` sonntags ab 3 Uhr (Berlin) `backup:<JJJJ-MM-TT>` (= Komplettsicherung `buildExport()`),
  die letzten 4 (`backup:index`); Konto → Datensicherung listet sie zum Herunterladen (`GET /api/backups`, `/api/backup?tag=`). Nicht nach GitHub:
  das Repo ist öffentlich.
- **Tests:** `tools/worker-check.mjs` (Fehlerprotokoll, Ratenbegrenzung, Sicherung; wie plan-public-check mit `--import ./tools/cf-workers-stub.mjs`),
  `tools/unit.js` (im Browser: Mengen/Brüche, Einkaufsliste zusammenzählen, Zeiten, Ersatz, `merge3` + 500 Zufallsfälle) – beide im GitHub-Check.
  Neue Kernlogik dort mit Erwartungswerten aufnehmen. `BROWSER=webkit node tools/smoke.js|flows.js` = Safari-Engine (eigener Job `webkit` im Check;
  im Container ist WebKit nicht installiert und darf nicht nachinstalliert werden). Job `visual` baut `main` und den PR, fotografiert 6 Skins × 13 Seiten
  und hängt abweichende Aufnahmen als Anhang „bildvergleich“ an (blockiert nicht; `VIS_OUT=<ordner> node tools/visual.js diff …`).
- **Prüfwerte statt Bauzeit:** `_plugins/asset_hash.rb` ersetzt nach dem Bauen (zuletzt, Priorität 1) in allen HTML-Dateien `/assets/….css|js?v=<Bauzeit>`
  durch den SHA-1 des fertigen Inhalts – Unverändertes bleibt über Deploys gleich und kommt sofort aus dem Speicher. Was Skripte selbst zusammensetzen
  (Skin-CSS/JS, `KOCHBUCH_LOAD_EXTRAS`) nutzt weiter die Bauzeit `window.KOCHBUCH_VER` (skins.js liest sie von dort, nicht mehr aus der eigenen Adresse).
  Neue statische Einbindungen weiter mit `?v={{ site.time | date: '%s' }}` schreiben – der Prüfwert kommt von selbst.
- **Fremdbibliotheken:** `node tools/vendor-check.js` vergleicht jsPDF, js-yaml (Version 4, steht nicht in der Datei) und three.js (r170) mit npm.
- `_headers`: `Permissions-Policy` erlaubt Kamera/Mikrofon für die eigene Seite (`(self)`) – vorher sperrte `microphone=()` die Sprachsteuerung im Kochmodus.
- Brüche (`roundSmart()`): nächster Bruch aus Vierteln **und Dritteln** (vorher wurde ⅓ zu „¼“).

## Bauen und prüfen

```sh
bundle install
LANG=C.UTF-8 bundle exec jekyll build   # ohne UTF-8-Locale bricht der Build ab
npx wrangler dev                        # lokal wie auf Cloudflare ausliefern
```

Beim Bauen verkleinert `_plugins/minify_css.rb` alle CSS-Dateien in `_site/assets` (Kommentare/Leerzeichen raus; Zeichenketten und
`url()` bleiben, um „:“ wird nie gekürzt). Die Quellen bleiben lesbar. Geprüft mit `tools/visual.js` (299 Aufnahmen gleich).
Startseite: Rezeptdaten nur einmal und kompakt in `#homeData`; ein Inline-Skript in `_layouts/home.html` baut daraus `#allRecipesJson`
und `#homeRecipes` (gleiche Inhalte wie früher, ~43 KB weniger HTML).

## Performance (Dez. 2026, 50er-Liste Nr. 39–50)

- **CSS:** `_plugins/minify_css.rb` entfernt Kommentare jetzt zeichenweise (vorher blieben ab einem Apostroph im Kommentar alle Kommentare stehen).
  `_plugins/split_cook_css.rb` verschiebt beim Bauen alle Regeln, deren Selektoren **nur** Kochmodus-Teile treffen (`.cook…`/`#cook…` außer
  `.cookTime…`, `.ck…`, `.cd…`, `.prepRow…`), nach `_site/assets/cook.css`; nur die Rezeptseite lädt sie (`#cookCss`, vor der Skin-CSS).
  Die Quelle bleibt `assets/styles.css`. **Neue Klassen, die auch außerhalb der Rezeptseite gebraucht werden, nicht mit `cook`/`ck`/`cd`
  beginnen lassen** (oder in `COOK` ausnehmen).
- **Skripte:** `skins.js` lädt im Standard-Look erst nach dem Seitenaufbau (`KOCHBUCH_LOAD_SKINS()` im Kopf von `_layouts/default.html`,
  beim Skin-Wechsel sofort). Auf der Rezeptseite laden `recipe-pdf.js`, `share-image.js`, `my-photos.js` nach dem Aufbau oder beim Antippen
  von „Mehr“ (`KOCHBUCH_LOAD_EXTRAS()`). Die nicht mehr gezeigten Zutaten-Zeichnungen liegen in `assets/cook-scene-draw.js` (nicht eingebunden;
  `KOCHBUCH_COOKSCENE.scene()` liefert ohne sie ""). `recipe.js` blieb ganz (Messung: ~13 ms beim Öffnen, Aufteilen lohnt das Risiko nicht).
- **Symbole auf Karten** einmal als `<symbol>` in `_includes/icon-sprite.html` (`#i-egg`, `#i-people`, `#i-leaf`, `#i-heart`, `#i-ice`, `#i-pot`),
  Karten nutzen `<svg><use href="#i-…"/></svg>` (Rezeptliste −45 KB HTML).
- **Bilder:** AVIF zusätzlich (`tools/make-avif.sh`, ffmpeg/libaom, ~50 % kleiner als WebP) über `<picture>` + `_includes/avif-source.html`
  (Karten, Rezeptfoto, `cards.js` über `"a":1` in `#homeData`). `picture{display:contents}`. Nicht bei Bildern, die ein Skript austauscht
  (Heute-Karte). Fotofarbe als Platzhalter: `_data/photo_colors.yml` aus `tools/photo-colors.js`, `--ph` auf `.rcImg`. Beides erzeugt
  `pdfs.yml` nach Rezept-/Bildänderungen auf `main` automatisch.
- **Liste:** Rezeptkarten ab der 7. mit `content-visibility:auto` (nur Standard-Look). Nicht bei Einkaufsliste/Wochenplan (FLIP/Ziehen würde abgeschnitten).
- **Service Worker:** `/` und `/rezeptindex/` (ohne Suchparameter) sofort aus dem Speicher, im Hintergrund aktualisiert. Speculation Rules
  holen Rezeptseiten bei Berührung vorab (`prefetch`, kein Vorab-Ausführen). „Koch Inter“ lädt beim Antippen von „Kochen“.

## Performance, zweite Runde (Dez. 2026, 100er-Liste B)

Gemessen mit 4-facher CPU-Drosselung (Profiler: `Profiler.start` über CDP, eigene Zeit je Funktion): Rezeptliste blockierte 249 ms → 10 ms,
Rezeptseite 260 → 69 ms, Heute-Foto 776 → 432 ms. Ursachen und Regeln:
- **Nie abwechselnd lesen und schreiben** (`getBoundingClientRect`/`offsetWidth` nach `classList.add`): jede Runde erzwingt eine neue Layout-
  Berechnung. `bxWatch()` in skins.js liest erst alle Lagen, dann setzt es Klassen (war 244 ms). Messungen beim Laden in `requestAnimationFrame`
  schieben (`place()` in `bindSegGlide()`, `autoGrow()` nur mit Text), Lagen nur lesen, wenn sie gebraucht werden (`show()` in recipe.html).
- **Fotofarbe** (`pick()` in recipe.js) erst in `requestIdleCallback`.
- **Heute-Foto:** `#todayImg` hat kein `src` mehr im HTML (nur `data-src` als Rückfall), das Skript direkt danach setzt das Foto des Tages –
  vorher lud der Browser erst das beim Bauen gewählte und dann das richtige.
- **Skin-Vorschaubilder** (23 Stück, ~530 KB) mit `data-src`, geladen erst beim Öffnen der Skin-Auswahl – `loading="lazy"` half nicht, weil das
  Blatt unsichtbar direkt unter dem Bildschirm liegt.
- **Ersatz-Tabelle** in `assets/subs.js` (nur Rezeptseite, nach utils.js; `KOCHBUCH_UTILS.subFor()` ruft `window.KOCHBUCH_SUBS`).
- **3D/Canvas sparsam:** `api.loop()` (skins.js) zeichnet nur jedes zweite Bild, wenn das Gerät über 90 Bilder keine 28/s schafft (dt zählt dann
  doppelt); `mount3d()` (cx-hero.js) senkt unter 40/s die Auflösung auf 1×; mit „Datensparmodus“ kein 3D.
- Bewusst **nicht** gemacht: Rezeptliste aus JSON (komprimiert nur 35 KB, Blockierzeit war die Skriptarbeit), CSS je Seitentyp (nur ~4 KB
  komprimiert, `styles.css` bleibt dank Prüfwerten ohnehin im Speicher), `prerender` (Safari kennt Speculation Rules nicht), Schriften kürzen
  (schon auf ~230 Zeichen). Die Schriften haben kein ⅓/⅔ – das Zeichen kommt aus der Systemschrift.

## Kochen (Dez. 2026, 100er-Liste C)

- **Kerntemperatur** (`CORE`/`coreHints()` in recipe.js): `.coreHint` beim letzten Brat-/Back-Schritt je Fleischsorte (Fleisch und Garen im selben
  Satz), `#cookCore` im Kochmodus. Nicht bei Schmor-/Suppen-/Süß-/Soßen-Kategorien, nicht wenn das Rezept selbst eine Kerntemperatur nennt,
  nicht in der vegetarischen Fassung. Hack nur bei Patties/Bällchen (krümeliges Hack im Ragù braucht keine).
- **Arbeitszeit** (`U.activeMin()`): „ca. 5 Std · davon ca. 1 Std 15 Min Arbeit“ (`#activePill`) – Gesamtzeit minus Schritte, die von allein garen;
  nur ab 75 Min und ≥ 45 Min von allein. Front Matter `active: "ca. 40 Min"` geht vor (Worker/upload.js reichen es beim Bearbeiten durch).
- **Teilmengen** (`paintParts()`): „die Hälfte der Butter (50 g)“ im Schritt (`.partQty`), passend zu Portionen; nur bei genau einer passenden Zutat.
- **Vorheizen**: Schritt ohne Zeit mit „vorheizen“ bietet 12 Min an; in „Vorbereiten“ abgehakt → Timer „Ofen vorheizen“ startet (mit Rückgängig).
- **Hochrechnen**: ab doppelter/bis halber Menge ein Satz unter „Originalrezept“ (`scaleHint()`: Backen, Frittieren, Schmoren, Ofen, Pfanne).
- **Gut zu wissen** (`#storeBox`, `U.storeInfo()`): Allergene, Kühlschrank-Tage (Fisch 2, Soßen 5, Brot keine Zeile, Reis-Hinweis), Kühltruhe
  (`freezer.keepText`), Aufwärmen je Gerichtsart. Front Matter `fridge: 2`, `reheat: "…"`. Süßes nur mit Front Matter.
- **Schärfe und Allergene** (`_plugins/recipe_facts.rb`, beim Bauen): `page.heat` 0–3 (Infozeile „Leicht scharf/Scharf/Sehr scharf“, Karten-Flag
  `mild`/`scharf`, Filter „Mild“) und `page.allergens` (EU-14, Karte `data-allergens`, „Ohne …“-Blatt → Allergene). „Milder Chili-Mix“, Kokosmilch,
  Haferkochcreme, Schweinelachs zählen nicht. Front Matter `heat:`/`allergens:` gehen vor. Wörter dort und in `AVOID_ALIAS` (utils.js) gleich halten.
- **Vegetarische Fassung**: Rezepte ohne eigene `variants`, deren Fleisch sich tauschen lässt (Hähnchen ohne Knochen → fester Tofu, Hack → veganes Hack,
  Speck → Räuchertofu, Fleischbrühe → Gemüsebrühe …), bekommen „Fassung: Wie im Rezept · Vegetarisch“ (synthetische Variante mit `veg: true`).
  Schritte bleiben, der Hinweis sagt, was anders ist. Nicht bei Fisch/Rind/Ente/Schmorgerichten.
- **Handbewegung** (`assets/cook-wave.js`, nur auf Knopfdruck geladen, `#cookWave`): Frontkamera 64 × 48, Hand nach links = weiter, nach rechts = zurück;
  aus beim Schließen und wenn die Seite verschwindet. Nichts wird gespeichert.
- **Nach dem Sperren**: `kochbuch.ui.cookOpen` (3 Std) öffnet den Kochmodus nach einem Neuladen wieder; `pagehide`/Schließen löschen ihn.
- **Was jetzt?** (`#ckNow`): ab zwei laufenden Timern des Rezepts nach Restzeit, mit „→ danach Schritt n“ zum Springen.

## Planen & Einkaufen (Dez. 2026, 100er-Liste D)

- **Woche füllen** bevorzugt gemeinsame frische Zutaten (`FRESH`/`shareBonus()` in plan.js, +5 je Zutat, höchstens +15) und gekaufte Frischware,
  die zu Hause liegt (`homeBonus()`, +10).
- **Vorrat mit Mengen** (`U.pantry`, `kochbuch.pantry`, synchronisiert + Datensicherung; Seite `/gewuerzschrank/` oben, `assets/pantry.js`):
  „Reis 2 kg“ eintragen; `mergeIntoShopping` kauft nur, was fehlt (`{ ignorePantry: true }` schaltet ab), `markCooked()` zieht ab (`pantry.take()`).
  Nur gleiche Einheiten-Familie (g/kg, ml/l, EL/TL, Dose …) wird verrechnet.
- **Bald verbrauchen** (`U.fresh`, `kochbuch.ui.fresh`, nur Gerät): Abhaken frischer Artikel auf der Einkaufsliste merkt Kaufdatum (Kräuter 3, Sahne/
  Fleisch 4, Gemüse 6 Tage); Startseite „Bald verbrauchen“ (home-more.js) mit Suche nach Rezepten und „Verbraucht“; „Gekocht“ nimmt verwendete heraus.
- **Teilen an die App**: `share_target` im Manifest → `/neues-rezept/?import=…` (bzw. Adresse aus `text`), angemeldet startet der Import gleich
  (Android/Chrome; iOS kennt Share Target nicht).
- **Per Link auf die Liste**: `/shopping/?add=Milch, Eier und Brot` (für einen Siri-Kurzbefehl „Diktieren“ → „URL öffnen“), Gleiches nicht doppelt.
- **Zahl offener Artikel** am Tab „Liste“ (`#shopBadge`) und am App-Symbol (`navigator.setAppBadge`, iOS-Homescreen-App mit Mitteilungs-Erlaubnis);
  `paintBadge()` in utils.js hängt sich an `Storage.setItem` für `kochbuch.shopping`.
- **Laden-Reihenfolge lernen**: im Einkaufsmodus Abhak-Folge je Abteilung (`kochbuch.ui.shopSeq`, Sitzung); bei „Fertig“ (≥ 3 Abteilungen über ≥ 3 Min)
  werden die besuchten Abteilungen auf ihren Plätzen umsortiert (`seqLearn()`), mit „Rückgängig“.
- **Wer kocht?**: im Haushalt (≥ 2 Mitglieder aus `kochbuch.profile.household.members`) je Plan-Eintrag `cook` (Knopf `.planCook` reihum).
- **Ich bin einkaufen**: Einkaufsmodus im Haushalt → `POST /api/household/shopping` → Push an die anderen („… ist gerade einkaufen“), je 30 Min einmal.
- **Nach Rezept ordnen** (`#shopByRecipe`, `kochbuch.ui.shopGroup`): ab zwei Rezepten; mehrfach Gebrauchtes unter „Für mehrere Rezepte“.
- **Woche in den Kalender** (`#weekIcs`): .ics mit „Kochen: …“ von anfangen bis Essenszeit, Vorlauf als eigener Termin, Reste kurz vorm Essen.
- **Zuletzt entfernt** (`kochbuch.ui.shopGone`, 24 Std, 40): `setList()` merkt Verschwundenes, unter der Liste zum Zurückholen.
- **Wischen nach rechts** auf offenen Artikeln = +1 Packung (`plusOne()`, Größe aus `PACKS`) bzw. +1, mit Rückgängig.
- **Woche wischen** (Dez. 2026, Wunsch des Besitzers): auf `#weekDays` nach links/rechts wischen = nächste/vorige Woche (`goWeek()` in plan.js, auch
  für die Pfeile; Liste folgt dem Finger, neue Woche gleitet herein). Nicht ab dem linken Rand (24 px, Zurück-Geste) und nicht beim Ziehen eines Gerichts.
- **Plan-Vorlagen** (`kochbuch.ui.planTpl`, im Blatt „Woche füllen“): Woche speichern, „Einsetzen“ füllt nur freie Tage ab heute nach Wochentag.

## Finden (Dez. 2026, 100er-Liste E)

- **Tippfehler-tolerante Suche** (`U.fuzzy` in utils.js: `fold()` faltet Umlaute/Akzente, ab 4 Buchstaben 1 Fehler, ab 7 zwei; Wortanfänge) in der
  Rezeptliste (`c._fz` je Karte) und der globalen Suche; Test in `tools/unit.js`.
- **„Den Koch fragen“ auf /was-koche-ich/** (`POST /api/ideas`, `cookIdeas()`): vorhandene Zutaten + Rezeptliste (Titel, Zutatennamen) → bis zu drei
  Rezepte mit Begründung/Fehlendem (ids gegen die Liste geprüft) und eine schnelle eigene Idee. Gemeinsamer Helfer für alle KI-Funktionen:
  `claudeJson()` (json_schema, effort low, `fallbacks: "default"`) + `aiBudget()` (`ai:<uid>:<datum>`, 40 am Tag; auch für die Helfer aus K). `/api/me` meldet `ai`.
- **Sammlungen** (`U.collections`, `kochbuch.collections`, synchronisiert + Datensicherung): Rezept → Mehr → „In eine Sammlung“ (`#colSheet`),
  Rezeptliste zeigt je nicht leerer Sammlung eine Filter-Kapsel (`#colChips`).
- **Sprachsuche** (`#searchMic` im Suchfeld der Rezeptliste, nur mit SpeechRecognition).
- **Globale Suche** (`assets/gsearch.js`, erst beim Öffnen geladen über `KOCHBUCH_GSEARCH()`): „/“ oder Strg/⌘+K, „Mehr“ → Suchen, langer Druck auf
  den Tab „Rezepte“; Rezepte (aus `recipes-min.json`), Bereiche, Artikel auf der Liste, Geplantes; Pfeiltasten/Enter/Escape.
- **Ähnliche Rezepte** beim Bauen (`page.similar` aus `_plugins/recipe_facts.rb`: gemeinsame Hauptzutaten ohne Grundzutaten + Kategorie-Bonus).
- **Startseite** (home-more.js): „Neu für dich“ (Front Matter `date` der letzten 45 Tage, noch nie gekocht; `d` in `#homeData`) und ein Monatsthema
  (`THEME`, z. B. „Festlich im Dezember“: Schmorgerichte, Wochenendprojekte, Süßes, Ente; täglich andere drei).

## Hochladen & Pflege (Dez. 2026, 100er-Liste F)

- **Import ohne schema.org**: findet `/api/import` keine JSON-LD-Daten, geht der sichtbare Seitentext (`pageText()`, ohne Skripte/Navigation, 40 000 Zeichen)
  an Claude (`importFromText()`, `PAGE_PROMPT` = Foto-Hausstil, Schritte in eigenen Worten), Foto aus `og:image`; Antwort trägt `viaText: true`
  und füllt auch Untertitel, Kategorien, Tipps. Zählt zum KI-Tageskontingent.
- **Mehrere Fotos** beim Foto-Import (`images: [{ image, type }]`, höchstens 3, zusammen ≤ 15 MB; Knopf „Aus Fotos übernehmen“).
- **Doppelt?** Das Formular warnt bei gleichem/fast gleichem Namen oder ≥ 70 % gleichen Zutaten (`dupData` aus `recipes-min.json`, `U.fuzzy`).
- **Entwürfe** (`kochbuch.ui.uploadDrafts`, höchstens 10, nur Gerät): „Als Entwurf ablegen und neu anfangen“, oben „Entwürfe“ mit Weiterarbeiten/Löschen.
- **Bildausschnitt** beim Foto: Format (wie fotografiert · 16:9 · 4:3 · quadratisch) + Regler für die Lage (`cropBox()` in upload.js).
- **Ohne Netz**: Hochladen landet in IndexedDB `kochbuch-queue` und geht beim nächsten Öffnen von „Hochladen“ bzw. bei `online` raus (`flushQueue()`);
  `clientId` verhindert doppelte Commits (`upl:<id>` im Worker, 3 Tage).
- **Änderungsverlauf** (Rezept → Mehr, nur angemeldet): `GET /api/history?r=<name>` → Commits aus der GitHub-API, 6 Std im KV (`hist:<name>`).
- **Tipps** für alle Rezepte (Dez. 2026 bei 62 nachgetragen, gegen die Schritte geprüft); Quellen wurden nicht erfunden. Karibischer Hähnchensalat hat jetzt Beilagen.
- **recipe-check.js** prüft zusätzlich: `date`, nur ein Schritt, doppelte Zutat im selben Abschnitt, Einheit ohne Menge, `heat`/`fridge`/`allergens`,
  „keine Tipps“ und „keine Sättigungsbeilage“ (·, außer Keto/Low-Carb).

## Haushalt & Teilen (Dez. 2026, 100er-Liste G)

- **Notizen/Bewertung im Haushalt** (`kochbuch.hhnotes`, synchronisiert und im Haushalt geteilt über `SHARED`; Datensicherung): Schalter „Mit dem Haushalt
  teilen“ unter „Meine Notizen“ (`#noteShare`) schreibt `{ <rezept>: { <name>: { r, n, u } } }`; `renderHh()` in recipe.js zeigt „Im Haushalt ★ Ø … aus n“
  und die Notizen der anderen (`#hhNotes`). Bestehende Haushalte bringen den Schlüssel einmal ein (`meta.hhNotes` in account.js).
- **Willkommen** für neue Profile (home-more.js, ohne Statistik/Plan, bis „Alles klar“ → `kochbuch.ui.onboarded`): drei Schritte Profil · Haushalt · Mitteilungen mit Haken.
- **Durchschnitt auf der Karte**: bewerten im Haushalt mindestens zwei ein Rezept, zeigt `data-rating-badge` „Ø 4,5“ statt der eigenen Zahl (`updateFavBadges()` in utils.js).
- **Wünsche mit Stimmen**: `kochbuch.wishes[id].votes` (Namen), Rezept „Ich auch (n)“, Wochenplan sortiert nach Stimmen, „Woche füllen“ +15 je weitere Stimme.
- **Als Video teilen** (`assets/share-video.js`, erst beim Antippen geladen; Knopf `#shareVideoBtn` nur mit MediaRecorder + `captureStream`): ~15 s 1080 × 1920
  (Foto + Titel, Zutaten, bis zu 5 Schritt-Überschriften, Abspann), MP4 wenn möglich, sonst WebM. `KOCHBUCH_MAKE_VIDEO()` für Tests. **iPhone (Dez. 2026):** Teilen-Menü nur direkt nach einem Antippen – nach der Aufnahme darum Hinweis „Video ist fertig · Teilen“ bzw. Knopf
  „Video teilen“ (zweites Antippen); die Leinwand hängt winzig im Dokument (sonst nimmt Safari nichts auf); Fehler gehen ins Fehlerprotokoll.
- **Vorschaubilder für Links** (`tools/og-images.js` → `assets/og/<name>.jpg` 1200 × 630 + `site.jpg`; `recipe_facts.rb` setzt `page.og_image`, wenn die Datei
  existiert). `pdfs.yml` erzeugt fehlende nach Rezeptänderungen; bei geändertem Titel/Foto die Datei löschen.
- **Menü für Gäste**: im Menü „Link für die Gäste“ → `/menues/?gast=<base64url>` (`{ n, d, g, i: [[name, gang]] }`, nichts auf dem Server), nur lesen mit Foto,
  Untertitel, Schärfe und Allergenen (`allergens`/`heat` in `#allRecipesJson` von `menues.md`), „In meine Menüs übernehmen“ legt eine Kopie an.

## Bedienung (Dez. 2026, 100er-Liste H)

- **Textgröße des iPhones** (74) galt schon seit Okt. 2026 (`html{font:-apple-system-body}`, Abschnitt 11).
- **„Transparenz reduzieren“** (75): am Ende von `styles.css` ohne Glas (auch Dunkelmodus/Skins, `!important`); der Schalter „Hoher Kontrast“
  (`body.highContrast`) tut dasselbe, weil Safari die Abfrage nicht überall kennt.
- **Sprungmarken** (76): `.jumpRow` oben in der Zubereitung (Tipps · Notizen · Ähnliche Rezepte, ab zwei Zielen), scrollt unter den klebenden
  Umschalter und setzt den Fokus (`.jumpTarget`).
- **„n× gekocht · zuletzt am …“** (77) steht als `#cookedPill` in der Infozeile oben (enthält `#statsLine`).
- **Langer Druck auf Tabs** (79, utils.js): Rezepte = Suche, Liste = `/shopping/?neu=1` (Eingabefeld bereit), Plan = `/wochenplan/?heute=1` (Auswahl für
  heute); auf der eigenen Seite per Ereignis `kochbuch:shopNew`/`kochbuch:planToday`.
- **Zurück wischen im Browser** (80) bewusst nicht: Safari und Android haben die Geste selbst, eine eigene würde doppelt zurückgehen
  (`bindEdgeBack()` nur in der Homescreen-App).
- **iPad quer** (81): laufen Timer, stehen sie im Kochmodus (Standard-Look, ≥ 1024 px quer) als dritte Spalte rechts („Timer“), Labels umbrechen.
- **Tastenkürzel** (82): `/` bzw. ⌘K Suche, R/P/L Rezepte/Plan/Liste, K Kochen (Rezeptseite), `?` Übersicht; im Kochmodus ← → und T (Timer des Schritts).
  Nie beim Tippen, mit Sondertasten oder bei offenem Blatt.
- **Leere Zustände** (83): Favoriten (Start), „Was koche ich?“ (Alle Rezepte / Filter zurücksetzen), Vorschläge haben jetzt einen Knopf.
- **Hinweise** (84): `alert()` in Datensicherung/PDF → `UI.toast`; Ersetzen/Zusammenführen der Sicherung ohne Rückfrage, mit „Rückgängig“.
  Dauer: mit Knopf 5 s, sonst 2,4 s, lange Texte bis 6 s. `confirm()` bleibt nur, wo nichts rückgängig zu machen ist (Konto, Rezept löschen).

## Barrierefreiheit (Dez. 2026, 100er-Liste I)

- **Ansagen** (85): `UI.say(text, assertive)` (utils.js, unsichtbare Live-Regionen `#a11yStatus`/`#a11yAlert`). Kochmodus sagt beim Schrittwechsel
  „Schritt n von m. …“ (`ckSaid`), Timer-Ende assertiv (cook-timer.js). `#cookTimers` und `#cookStepText` sind **keine** Live-Regionen mehr – die Timer-Leiste
  wird alle 0,5 s neu gezeichnet und wurde sonst ständig vorgelesen. Minütlich neu gezeichnete Live-Regionen (`#tgSum`, `#stdDay`) nur bei echter Änderung schreiben.
- **Kontrast** (86): `node tools/contrast.js` – 8 Farbwelten × hell/dunkel × 5 Seiten, Text gegen den echten Grund (auch das Feld, das `<html>` als Verlauf
  malt; `color(srgb …)` aus color-mix wird gelesen; Text über Fotos wird übersprungen). Im GitHub-Check. Stand Dez. 2026: alles ≥ 4,5 : 1.
- **Fokus nicht verdeckt** (87, WCAG 2.4.11): `html{scroll-padding-bottom}` (Tab-Leiste) und auf der Rezeptseite beim ersten Tab `scrollPaddingTop` = angehefteter
  Umschalter; `tools/a11y.js` geht die Rezeptseite mit Tab durch.
- **Alle Skins** (88): `node tools/a11y.js <url> --skins` prüft zusätzlich 22 Skins × 5 Seiten (im Check). Kleine Links in Skins unsichtbar vergrößern
  (`::after` mit negativem `top`/`left`), nicht die Zeilen höher machen.
- **Sprache der Namen** (89): `_data/title_lang.yml` (Rezept → it/en/fr/tr) → `page.title_lang` (recipe_facts.rb) → `lang` an Rezeptname, Karten (`l` in
  `#homeData`, `lang` in `#allRecipesJson`), Heute-Karte. Bei neuen Rezepten mit fremdem Namen eintragen, bei Umbenennungen mitziehen (`recipe-check.js` prüft).
- **Stillstand** (90): `node tools/still-check.js [url] [skin,…]` – jede Leinwand (auch 3D, Software-WebGL + `kochbuch.ui.cineForce = "1"`) zweimal im
  Abstand von 1,5 s, oben und unten; mit „Bewegung reduzieren“ darf sich nichts ändern (Dez. 2026: 23 Skins in Ordnung). Dauert ~5 Min, nicht im Check.

## Skins und Gestaltung (Dez. 2026, 100er-Liste J)

- **Pixel-Auflösen beim Skin-Wechsel** (91, `pixelSwap()` in `_layouts/default.html`): View Transition hält den alten Look, bis die neue Skin-CSS geladen
  ist (höchstens 2,5 s), dann zerfällt er in 10 × 20 Blöcken (8 Masken-Stufen als SVG, `@keyframes pxOut`, 0,56 s, `html.pixelSwap`). Ohne Unterstützung oder
  bei „Bewegung reduzieren“ sofort.
- **Live-Vorschau** (92): langer Druck (oder Rechtsklick) auf eine Skin-Kachel öffnet `#skinPv` mit der echten Startseite im iframe (`/?skinPreview=<skin>`,
  gilt nur im iframe, speichert nichts; Links/Knöpfe darin tun nichts), „Übernehmen“/„Zurück“/Escape. Antippen wählt weiter sofort. Dafür `_headers`
  `X-Frame-Options: SAMEORIGIN` (vorher DENY – das hätte auch das eigene iframe gesperrt).
- **Token-Schicht** (93): Farben neuer Bauteile aus `--bg/--surface/--text/--sub/--sub2/--leaf/--line/--fill/--onLeaf` (setzen alle Skins), Überschriften aus
  `--fontHead/--headWeight/--headCase` (Standard in `styles.css`, je Skin ein Block „Token-Schicht“ am Ende der Datei, Werte aus den gerenderten Abschnittstiteln).
  Neue Überschriften: Klasse `.skHead` oder in die `:where(…)`-Liste am Ende von `styles.css` – dann **keine** eigene `font-weight` setzen. Die alten
  Überschreibe-Ketten der Skins bleiben (Umbau wäre reines Risiko).
- **Ein Bauteil in allen Skins** (94): `node tools/skin-shot.js <seite> <selektor> [ausgabe.png] [--click …] [--dark]` → Kontaktbogen der 23 Skins.
- **Lemo-Opuscar-Regeln für drei 3D-Köpfe** (95, `/home/user/lemomo-ai/lemo-opuscar`, MIT): Insel = „lowpoly-island“ (alles `flatShading`, Facetten-Meer ohne
  `computeVertexNormals()` je Bild, Ikosaeder-Dschungel), Akte = „dark-documentary“ (`scan()` in akte-3d.js: der Leuchtturmstrahl tastet die Insel ab – Front,
  Nachglühen, Höhenlinien-Echo in Kaltblau, kalter Saum; warm nur Lampe/Fenster), Brigade = „precise-mechanism“ (`cel()` MeshToonMaterial mit 3 Stufen,
  `outline()` = Kanten in der eigenen Farbe × 0,52 + 28 % Tinte; Fotos unverändert).
- **Farbwelt „Nach Jahreszeit“** (96, `kochbuch.ui.stdColor = "saison"`): `KOCHBUCH_SEASON_STD()` – Dez–Feb Mokka, Mär–Mai Basilikum, Jun–Aug Petrol & Schwefel,
  Sep–Nov Bordeaux; `KOCHBUCH_STD_PICK()` = gespeicherte Wahl, `KOCHBUCH_STD()` = aufgelöste Farbwelt.

## Claude in der App (Dez. 2026, 100er-Liste K)

Alle vier unter `/api/ai/…` (Ratenbegrenzung `"/api/ai/"`), über `claudeJson()` + `aiBudget()` (gemeinsames Tageskontingent 40), nur angemeldet; das Gerät
zeigt sie nur mit `me.ai` (Secret `ANTHROPIC_API_KEY` gesetzt). Antworten werden gegen die Eingaben geprüft (nur geschickte ids/Tage/Indizes); Tests in `worker-check.mjs`.
- **Woche per Satz** (97, `aiWeek()`/`WEEK_PROMPT`, `#aiWeek` auf /wochenplan/): Satz + freie Tage der angezeigten Woche (`freeDays()`) + Hauptgerichte (ohne „Ohne …“)
  + zuletzt Geplantes → `{ plan: [{ day, id, why, leftover, guests }], note }`; Einträge mit Portionen (`guests` bzw. `weekServ`), „Rückgängig“.
- **Rezept anpassen** (98, `aiAdapt()`/`ADAPT_PROMPT`, Rezept → Mehr → „Rezept anpassen lassen“, `#adaptSheet`): Wunsch + Zutaten `i<idx>` + Schritte `s<i>` →
  Notizen, die als **eigene Änderungen** (`notes.tw`) gespeichert werden; `servings` > 0 stellt die Portionen um. Mit „Rückgängig“.
- **Was fehlt? Kühlschrank-Foto** (99, `aiFridge()`/`FRIDGE_PROMPT`, `#fridgeAi` auf /shopping/, nur mit geplanten Gerichten der nächsten 7 Tage): gebraucht =
  Zutatennamen der geplanten Rezepte (`recipes-min.json`, `shopName()`), ohne Gewürzschrank, Vorrat und offene Listeneinträge; Foto auf 1600 px → `present`
  (nur Wörter aus „gebraucht“) und `missing`; Blatt `#fridgeSheet` mit Häkchen → „Auf die Liste“ (mit Rückgängig).
- **Kochjahr in einem Absatz** (100, `aiYear()`/`YEAR_PROMPT`, Karte `.yrAi` in year.js): nur die Zahlen der Seite gehen hin, Text gemerkt in `kochbuch.ui.yearText` (je Jahr + Anzahl).

## 20er-Liste (Dez. 2026, Besitzer: „Alle“; Abschnitt 66 in `styles.css`)

- **Rezeptseite kürzer bis zu den Zutaten** (1): Zeitplan zugeklappt als ein Satz „Anfangen um 18:45 · Essen um 19:00“ (`<details class="spBox">`,
  start-plan.js; offen/zu in `kochbuch.ui.spOpen`), „Ich habe noch …“ steht unter der Zutatenliste.
- **Kapsel „Kochen läuft“** (3): `.nowCookingSub` war ein Scroll-Container mit `min-width:auto` (= 0) und schrumpfte bis auf nichts. Jetzt ist der
  erste Teil (Restzeit bzw. „Schritt n von m“) die Mindestbreite, `.ncRest` hat `contain:inline-size` und füllt nur freien Platz, der Name weicht.
- **Kapsel und „Weiterkochen“** (Dez. 2026, nach einem Bildschirmvideo): „Weiterkochen“ gilt erst als sichtbar, wenn die Hälfte der Karte unterhalb
  von 60 px und oberhalb der Tab-Leiste steht (IntersectionObserver in home.html) – vorher reichte ein Rest hinter der Statusleiste, und die Kapsel
  verschwand beim Hochscrollen. Ausblenden über `continueVisible`/`homeTimerVisible` macht now-cooking.js mit `slide()` (kein `display:none` mehr),
  die Leiste ist im Standard-Look 35 px rund (nicht 999 px), damit ihre Ecken mitgleiten.
- **Titel-Fläche** (4): `.navShade` (utils.js `bindCompactTitle()`, nur Standard-Look) liegt hinter Zurück-Taste und Titelkapsel, sobald der große Titel weg ist –
  **nur auf der Rezeptseite** und als weicher Auslauf ohne Kante (Besitzer: „weißer Balken oben ist hässlich“, auf der Startseite lag er hart über Fotos).
- **Ein Grund** (8): `--pageBg` auf `body.layout-recipe` (mit Fotofarbe); Kopf-Verlauf läuft in sie aus, Umschalter-Fläche, `.navShade` und Karten richten sich
  danach. Zutaten-Teil ohne Karte in der Karte (6), Umschalter grauer Kanal + weiße Markierung (7).
- **Kapsel und Tab-Leiste als ein Block** (2, nur Standard-Look): `.nowCooking` sitzt ohne Lücke auf der Leiste (oben rund, Leiste unten rund), schrumpft beim
  Runterscrollen mit (`translate 14,2 px + scale .88`, Ursprung unten = Oberkante der verkleinerten Leiste). Leistenhöhe 70 px ist dabei fest eingerechnet.
- **Funktions-Inventur** (10): `bindUsage()` in utils.js zählt je Gerät Seiten (`seite /rezepte/*`) und Klicks auf Bedienelemente (id, `data-use`, Link-Ziel
  oder erste Klasse) in `kochbuch.ui.usage` (`{ since, c: { key: [n, zuletzt, Beschriftung] } }`, höchstens 500 Kennungen, Beschriftung nur bei id/`data-use`).
  Konto → „Nutzung auf diesem Gerät“ (Besitzer) mit Kopieren/Neu anfangen. Nach ein paar Wochen die Liste vom Besitzer holen und Unbenutztes vorschlagen.
- **Vegetarische Fassung abschalten** (9): Front Matter `vegetarian: false` (Worker/upload.js reichen es beim Bearbeiten durch) – gesetzt bei Oyakodon,
  Chipotle-Honig-Hähnchen, Hähnchenbrust in Pfefferrahmsoße, beiden Marry Me Chicken und Aprikosen-Hähnchen (ganzes Fleisch ist das Gericht).

### 20er-Liste, Technik (11–20)

- **Kaskadenebenen (`@layer`, 11) bewusst nicht eingeführt:** unlayered Regeln schlagen alle Ebenen, `!important` kehrt sich in Ebenen um, und
  `split_cook_css.rb` liest nur Regeln auf oberster Ebene. Ein Umbau der ~5000 Zeilen + 23 Skin-Dateien wäre reines Risiko. Absicherung stattdessen über 12/13.
- **Feste Farben finden** (12): `node tools/color-lint.js` öffnet jede andere Farbwelt hell/dunkel (7 Seiten) und meldet sichtbare Elemente in Basilikum-Grün
  (Schrift, Fläche, Rand, fill, stroke); Ausnahmen in `ALLOW` (Logo, Kategorie-Kacheln, Farbmuster). Im GitHub-Check. Fand das grüne Etikett auf dem Heute-Foto.
- **Bildvergleich der Farbwelten** (13): `tools/visual.js shoot <ordner> <url> std-bordeaux,std-mokka-dunkel` bzw. `farben` (alle 16); der Job `visual`
  fotografiert zusätzlich 9 Farbwelt-Fassungen.
- **Leistung echter Besuche** (14): `bindVitals()` in utils.js misst FCP, LCP, INP, CLS, TTFB je Seitentyp und speichert die letzten 40 auf dem Gerät
  (`kochbuch.ui.vitals`, keine Server-Schreibvorgänge); Konto → „Leistung auf diesem Gerät“ (Besitzer, 75. Perzentil, Kopieren). Erster Befund: Wochenplan
  verrutschte beim Laden (CLS 0,30 → 0,04: `#weekDays:empty{min-height}`, Platz für den Zeitraum).
- **Live-Check** (15): `_plugins/version_json.rb` schreibt `_site/version.json` (`sha` aus `WORKERS_CI_COMMIT_SHA`, sonst git). Die Action „Live-Check“
  (`.github/workflows/live.yml`) wartet nach jedem Push auf main bis 25 Min, bis die echte Seite diesen Commit (oder einen späteren) ausliefert.
  **Nach einem Merge diesen Check ansehen** (Check-Run „live“) – er sagt verlässlicher als „Workers Builds: kochbuch“, ob etwas live ist.
- **Typprüfung** (16): `npx tsc -p tsconfig.json` prüft den Worker (`checkJs`, Cloudflare-Typen in `types/cloudflare.d.ts`); im Check. Der Browser-Code
  ist nicht typgeprüft (~400 Funde, fast nur DOM-Typen) – dort fängt ESLint nicht definierte Namen.
- **ESLint** (17): `eslint.config.mjs` (no-undef, doppelte Schlüssel, unerreichbarer Code, **Lookbehind verboten**); im Check mit `eslint@9.17.0`/`globals@15.14.0`.
  Fand einen echten Lookbehind in `prep.js` (`sentences()`: iOS vor 16.4 hätte die Datei nicht geladen) – ersetzt, `prep-check` unverändert.
- **Speicherformate** (18): `checkStore()` ganz oben in utils.js – erwartete Form je synchronisiertem Schlüssel (`STORE_SHAPES`), Versionen in
  `kochbuch.schema`, Umwandlungsschritte in `MIGRATIONS` (nur anhängen, nie ändern). Unlesbares/falsche Form → Kopie `kochbuch.broken.<schlüssel>`,
  Meldung im Fehlerprotokoll, App startet leer statt abzustürzen. Leser bleiben trotzdem tolerant (vom Server kann ein älterer Stand kommen). Tests in unit.js.
- **Neue Version** (19): übernimmt ein neuer Service Worker eine offene Seite, Hinweis „Neue Version der App ist da · Neu laden“ (`bindUpdateNotice()`).
- **Content-Security-Policy** (20): `_plugins/csp.rb` (nach asset_hash, Priorität 0) setzt je Seite `<meta http-equiv="Content-Security-Policy">` mit
  SHA-256 jedes Inline-Skripts; Skripte nur von der eigenen Adresse, Bilder/Medien auch `data:`/`blob:`, `object-src 'none'`. **Keine Inline-Handler**
  (`onclick=`, `onerror=`) mehr – per addEventListener; Bild-Ersatz über `data-fallback` (Listener im Kopf von default.html). Neue Inline-Skripte sind
  automatisch erlaubt. Styles weiter `unsafe-inline`. smoke.js/flows.js werten CSP-Meldungen als Fehler.

### Sechs Design-Details (Dez. 2026, nach einem Reel des Besitzers; Abschnitt 67 in `styles.css`, nur Standard-Look)

- **Innerer Radius = äußerer − Abstand**: `node tools/radius-check.js` (im Check; 10 Seiten + 5 offene Blätter/Kochmodus, Kapseln ausgenommen, `.uLead` erlaubt) –
  war schon erfüllt, bleibt jetzt so.
- **Halbtransparente Linien**: `--line`/`--lineStrong` = Tinte mit Deckkraft (hell `rgba(16,21,17,.11/.21)`, dunkel Weiß `.17/.25`) statt fester, leicht
  grünlicher Farben; nicht bei „Hoher Kontrast“.
- **OKLCH**: Mischfarben (`color-mix(in oklch, …)`: Fotofarbe/`--pageBg`, `--sSoft`/`--sSoftD` der Farbwelten, Umschalter, Karten) und der Kopf-Verlauf
  (`linear-gradient(in oklch …)`) – die sRGB-Fassung davor bleibt als Rückfall. `contrast.js`/`color-lint.js` rechnen `oklch(…)` nach sRGB um.
- **Strichstärke = Schriftgewicht**: kleine Symbole neben halbfetter Schrift 2,3–2,6, neben normaler Schrift 1,9 (sichtbarer Strich ≈ Buchstabenstrich).
- **Symbolwechsel mit Unschärfe**: `UI.swapIcon(knopf, svg?, ms?)` (utils.js; ohne svg = Haken, mit ms = danach zurück): „Zur Liste“ und „Planen“ zeigen
  1,8 s einen Haken. Kurzer Weichzeichner nur am Symbol; ohne Bewegung/in Skins sofort.
- Nicht übernommen: Produktbild-Mischung (`mix-blend-mode: multiply`) – die Rezeptfotos sind keine freigestellten Produkte. 100dvh, Ränder an
  wischbaren Reihen (`fadeL`/`fadeR`) und leise Schatten gab es schon.

## 50er-Liste 2 (Dez. 2026, Besitzer: „Mach alles“)

- **Nährwerte** (A1, G45): getrocknete Hülsenfrüchte 360 kcal/100 g (vorher wie gekochte → Falafel 110 statt 300 kcal), Stange Staudensellerie 40 g, Öl zum
  Ausbacken ohne Menge = 10 g je Portion, Dip-Abschnitte (Dip/Ranch/Hot Honey) zählen zur Hälfte. `node tools/nutri-check.js [--all]` (ohne Browser, im Check):
  Hauptgerichte außerhalb 150–2000 kcal = ✗, außerhalb 200–1500 = Hinweis.
- **Zutaten** (A4): Klammerzusatz am Ende steht klein in der zweiten Zeile (`getLabel`/`getSub` in recipe.js), keine Silbentrennung in Zutatennamen.
- **Leere Zustände** (A5) mit einem kurzen Satz statt Wegbeschreibung; **Kategorien** (A6): ungerade Anzahl in einer Gruppe → letzte Kachel volle Breite
  (`.catWide`, Skript in kategorien.md, nur Standard-Look unter 640 px). **Konto offline** (A3): bekanntes Profil mit „zuletzt abgeglichen“ statt nur Fehler.

- **Startseite** (B7–B12): ist heute geplant, unter der Heute-Karte „Oder lieber …“ (`.homeAlt`, Standard-Look); Morgen frei → Vorschlag „Wie wär’s mit …?“ +
  Knopf „Für morgen einplanen“ (`#stdTmAdd`, mit Rückgängig); Zeile „Liste · n Artikel offen“ (`#stdShop`); home-day.js: „Heute aus der Kühltruhe: … –
  rechtzeitig auftauen“ (bis 30 Min vor dem Essen) und abends „Morgen gibt’s Reste von …“; home-more.js „Zuletzt angesehen“ (ab zwei, `kochbuch.ui.recent`,
  recipe.js merkt die letzten 12).

- **Rezeptseite/Kochmodus** (C13–C22): unter Zutaten leise „≈ 150 g“ (Stückgewicht aus nutrition.js `pieceGrams()`), „im Vorrat“/„im Gewürzschrank“/„auf der
  Liste“ (`ingTags()`); über den Schritten „Du brauchst: Topf · Pfanne · …“ (`#gearLine`, `paintGear()`: Geräte aus `CS.analyze()` + `TOOLS`); im Kochmodus
  eigene Notiz oben (`#cookNoteBox`, ✕ je Sitzung), Knopf „Schritt vorlesen“ (`#cookSpeak`), Herdstufe hinter Hitzeangaben („(Stufe 5–6)“, `.ckHeat`),
  Timer „Schritt 4 · Nudeln kochen · 8 Min“ (`stepTimerLabel()`, „Schritt n ·“ bleibt vorn – daran erkennt der Kochmodus seinen Timer), nach 2 Min ohne
  Berühren abgedunkelt (`.ckDim`); „Gut zu wissen“ bei scharfen Rezepten „Für Kinder milder“.
- **Planen & Einkaufen** (D23–D31): freie Tage im Wochenplan leiser (`.isFree`); lange drücken und loslassen ohne Ziehen = Menü „Verschieben auf …“
  (`moveMenu()`/`moveEntry()` in plan.js, mit Rückgängig); **Essenszeit am Wochenende** (`U.eatTime(datum)`, `kochbuch.ui.eatTimeWe` – wird gesetzt,
  wenn man auf der Rezeptseite für einen Sa/So eine Zeit wählt, „Wie unter der Woche“ löscht sie; Worker `eatOf(set, tag)` mit `eatWe` aus
  `POST /api/reminders`); Wochenplan schlägt Kühlschrank-Reste für den nächsten freien Tag vor (in `#freezerSuggest`, `data-kind="fridge"`, nur solange
  gut); Einkaufsliste: Vorschläge mit Menge (zuletzt eingetragene `shopfreq[k].q`, sonst eine Packung aus `PACKS`), beim Abhaken „Übrig bleiben ca. …“ →
  „In den Vorrat“ (`restOf()`, nicht im Einkaufsmodus), Laden „Supermarkt · Markt“ im Artikel-Blatt (`kochbuch.ui.shopMarket`, Gruppe „Auf dem Markt“,
  nicht bei REWE), Anleitung „Per Siri auf die Liste“ (`#siriBox`); Kochmodus: verwendete Zutat aus Vorrat/Gewürzschrank → „War die letzte“ (`lastOne()`).
- **Finden** (E32–E37): Rezeptliste-Sortierung „Nach Zeit“ mit Überschriften (bis 20/30/45 Min, bis 1 Std, länger, mit Wartezeit; `timeGroup()`, `.timeHead`
  im Raster, leere Gruppen versteckt); **Satzsuche** (`parseQuery()` in rezeptindex.md, nur auf dem Gerät): „schnell vegetarisch ohne pilze unter 30 min“ →
  Filter, erkannte Teile als Kapseln `#parseHint` (✕ nimmt sie aus dem Text); ein einzelnes Wort bleibt normale Suche. „Neu“ an Karten der letzten 14 Tage
  (`data-date` an der Karte, Flag `neu`); keine Treffer → `#emptyFix` „… weglassen · n Rezepte“ (zählt Karten, die nur an einem Filter scheitern);
  „Überrasch mich“ beachtet „Ohne …“ und merkt die Filter (`kochbuch.ui.randomFilters`); Kategorie-Kacheln „· vor 5 Tagen“ (`data-ids`, aus `kochbuch.stats`).
- **Bedienung** (F38–F44): Rezeptliste untereinander mit 3:2-Fotos (Standard-Look, Handy); auf der Rezeptseite waagrecht wischen = Zutaten ↔ Zubereitung
  (`_layouts/recipe.html`, nicht vom linken Rand, nicht in scrollbaren Reihen/Feldern); „Kochen läuft“-Kapsel nach oben wischen öffnet den Kochmodus
  (`touch-action:pan-x`); im Kochmodus mit zwei Fingern die Schrift ziehen (`--ckZoom` 0,85–1,6, `zoom` auf `#ckHead`/`#cookStepText`, `kochbuch.ui.ckZoom`;
  danach kein Schritt-Wischen); abends 19–7 Uhr dunkles Feld-Grün (`.ckEvening`); `renderToggleList()` gibt beim Abhaken `haptic("light")`; Wochensumme
  ist ein Knopf → `#weekSumDetail` je Tag und Gericht (Preis/Reste, kcal).
- **Technik** (G46–G50): neue Meldung im Fehlerprotokoll → Mitteilung an den Besitzer, höchstens einmal am Tag (`logpush:<tag>` in `logAdd()`);
  Fotos ab 1300 px Breite haben `name-1400.avif` (`tools/make-avif.sh` erzeugt sie, ohne Argumente nur Fehlendes), `srcset.html`/`avif-source.html` und das
  Preload im Kopf nehmen es als `1376w` (WebP-Fassung: das JPG); **Größenbudget** `node tools/size-check.js` (gzip je CSS/JS gegen `tools/size-budget.json`,
  Warnung ab +10 % und 1 KB, im Check, blockiert nicht; nach bewusstem Wachstum `--update`); Service Worker lädt `cook.css` (mit „Koch Inter“), cook-scene/prep/
  subs/nutrition vorab (VERSION v206, seit 50er-Liste 3 v207); **ganzes Kochbuch als PDF**: `/kochbuch-druck/` (kochbuch-druck.html, Druck-Layout, nicht verlinkt) →
  `node tools/cookbook-pdf.js` → `assets/pdf/kochbuch.pdf` (Fotos als kleine JPEGs, ~3 MB, Seitenzahlen, Lesezeichen), pdfs.yml erneuert es nach
  Rezeptänderungen, Datensicherung „Ganzes Kochbuch“ verlinkt es.
- **unslop-Durchsicht** (Dez. 2026, Besitzer: alle 7 Funde; Abschnitt 68 in `styles.css`, nur Standard-Look): Gerichtsname im Tagessatz nie getrennt
  und als Link (`.stdSayLink`), ohne Plan keine zweite Zeile „Vorschlag“ mit demselben Gericht (`#stdToday` versteckt); heutiger Tag im Wochenplan ohne
  Seitenbalken (nur „Heute“ grün); Wochensumme mit leisem Pfeil statt gepunkteter Unterstreichung; Fließtext ohne negative Laufweite; Überschriften 600;
  „Guten Appetit“ ohne Ausrufezeichen.
- **Blatt „Gericht hinzufügen“** (Dez. 2026, Besitzer: „mach alles“; Abschnitt 69): Reste/Kühltruhe ohne Suche = „Im Kühlschrank“/„In der Kühltruhe“, dann
  „Zuletzt gekocht“ (14 Tage, „vor n Tagen gekocht“), alle Rezepte nur über „Alle Rezepte zeigen“ (`pickAll`); flacher Umschalter, Wahl in Akzentfarbe,
  ✕ nur als Symbol, Suchfeld mit Haarlinie, weicher Auslauf unten; hinter offenen Blättern Feldfarbe statt grauer Kante (`html.sheetOpen`).
  Getönte Flächen jetzt `color-mix(in oklch, var(--leaf) 7 %, rgba(118,118,128,.09))` (dunkel 12 %/.2) – sonst wurde Bordeaux rosa.
- **Tab-Leiste steht im Dokument vor `<main>`** (`#tabbar`, + `<link rel="expect" href="#tabbar" blocking="render">`, aktiver Tab per Inline-Skript direkt
  dahinter): auf langen Seiten (Rezeptliste) war sie beim ersten Bild noch nicht gelesen, die Kapsel „tabpill“ fehlte und glitt nicht zu „Rezepte“.
- **50er-Liste 3 (Dez. 2026, Besitzer: „Mache noch mal 50 Vorschläge und setz sie um“; Abschnitt 70 in `styles.css`)**, A+B Rezeptseite/Kochmodus:
  „Letztes Mal ★★★★ · Notiz“ unter der Infozeile (`#lastTime`, `paintLast()`, nur wenn schon gekocht); ½× · 1× · 2× über den Zutaten (`#servQuick`);
  Mehr → „Zutaten kopieren“ (`#sheetCopyIngs`, passend zu Portionen); „Ofen 220 °C Umluft“ in der Infozeile (`#ovenPill`, aus den Schritten, nicht Fritteuse/
  Kerntemperatur); „Nach Laden sortieren“ (`#ingSort`, `kochbuch.ui.ingByShop`, lädt shopping.js nach – das exportiert dafür `KOCHBUCH_SHOP.SECTIONS`);
  „≈ 35 Min“ am Ende jedes Schritts (`.stepDur`, `paintDur()`, auch nach Varianten – **in alle Ausschluss-Listen neben `.stepHead` aufnehmen**, PDF/Video/
  collectSteps lassen es weg); „teilt 3 Zutaten“ an ähnlichen Rezepten (`.simShare`, ohne Grundzutaten); „2 von 5 Schritten erledigt“ (`.stepProg`).
  Kochmodus: Leertaste = Weiter, Umschalt+Leertaste = Zurück (auch auf Knöpfen – der Kochmodus fokussiert beim Öffnen „Schließen“; nur Abhak-Zeilen behalten
  sie); „Weiter“ ohne gestarteten Timer (≥ 3 Min) → Hinweis mit „Starten“ (`timerForgotten()`, je Schritt einmal); Abschluss „Fürs nächste Mal“ (`#cdNext`,
  hängt „Fürs nächste Mal (25.12.): …“ an die eigene Notiz); `#cookEta` beginnt mit „Noch 3 Schritte“/„Letzter Schritt“; ohne Wake Lock einmal je Sitzung
  ein Hinweis; Zutaten-Reiter „· 3 von 12 verwendet“ (`#cookUsedN`); zweimal auf die laufende Timer-Zahl tippen = +1 Min; Schließen mitten im Kochen
  springt auf der Rezeptseite zum aktuellen Schritt (`.stepHere`).
- **50er-Liste 3, C+D Startseite/Planen** (Abschnitt 70b): home-more.js oben eine Wochenleiste Mo–So (`.wkStrip`, Punkt = geplant, „3 von 7 Tagen geplant ·
  diese Woche 2× gekocht“ aus `stats.history`), „Heute vor einem Jahr“, abends 16–22 Uhr ohne Plan „Schnell was für heute Abend“ (≤ 30 Min ohne Wartezeit,
  „Ohne …“ beachtet), Fr/Sa „Projekt fürs Wochenende“, Saison-Zeile → /saison/. Wochenplan: **Tag ohne Rezept** als Plan-Eintrag `{ id: "note", note }`
  (Blatt „Gericht hinzufügen“: Kapseln Auswärts essen · Bestellen · Gäste kommen · Bei Freunden bzw. Suchtext „als Notiz eintragen“; Worker/Widget/Kalender
  überspringen die unbekannte id, alle Leser filtern über `byId`; der Tagessatz der Startseite zeigt „Heute: Auswärts essen“; ein Tag mit Notiz gilt für
  „Woche füllen“ als belegt); Optionen → „Woche davor wiederholen“ (`#weekRepeat`, nur freie Tage, ohne Kühltruhe); Wochensumme „≈ 2 Std am Herd“;
  am Vortag „Abends auftauen: …“ bzw. „Für morgen marinieren: …“ (`.planAhead`, Vorlauf ≥ 6 Std); Sa ab 17 Uhr/So „Nächste Woche ist noch leer“
  (`#nextWeekHint`); „Woche als Text teilen“ (`#weekShareText`); Langdruck-Menü auch „Kopieren auf …“.
- **50er-Liste 3, E+F Einkaufen/Finden** (Abschnitt 70c): Artikel-Blatt mit Name (umbenennen), Menge − / + (Schritt je Einheit: g/ml 50/100, kg/l 0,5,
  sonst 1), Notiz (`note`, steht vorn in der Unterzeile) und „Jede Woche auf die Liste“ (`kochbuch.ui.shopRegular`, nur Gerät; beim ersten Öffnen einer
  neuen Woche ab Montag ergänzt, `from: "Jede Woche"`, `kochbuch.ui.shopRegularWeek`); zweimal auf eine Abteilung tippen = alles darin abhaken (mit
  Rückgängig); Abhaken setzt `doneAt`, Erledigtes älter als 24 Std ist ausgeblendet (`kochbuch.ui.shopHideOld`, Knopf unter der Liste); ab 20 Artikeln
  Filterfeld `#shopFilter` (unscharf über `U.fuzzy`). Rezeptliste: Kapsel „Aus dem Vorrat“ (≥ 60 % der Zutaten ohne Salz/Öl/Wasser im Vorrat oder
  Gewürzschrank, nur wenn der Vorrat nicht leer ist), „3×“ gekocht an den Karten (`.metaCooked`), Namensvorschläge per `<datalist id="titleList">`,
  A–Z-Leiste rechts (`.azBar`, nur Sortierung A–Z und ab 30 Treffern; seit Dez. 2026 überarbeitet: springt beim Aufsetzen, Buchstabe nach
  Fingerhöhe, Blase `.azBubble`, aktueller Buchstabe `.cur` auch beim Scrollen, feste Lage unter der Trefferzahl und über der Tab-Leiste – bewegt sich nie unter
  dem Finger –, rückt auf kleinen Handys zusammen (12–22 px je Buchstabe), weg bei offener Tastatur; nach einem iPhone-Video: Lage über `top`, nicht `transform`, keine Pointer-Erfassung bei Touch – sonst verschwand die Leiste
  beim Springen; der erste Sprung nimmt allen Karten das Einblenden (`.bxRv`), sonst landete man auf einer leeren Seite; nach dem Sprung wird die Lage
  einmal nachgezogen, weil Karten ab der 7. erst sichtbar gemessen werden). Kategorien: Suchfeld `#catFilter`.
- **50er-Liste 3, G Technik** (Abschnitt 70d): ohne Netz Kapsel „Offline – du siehst den gespeicherten Stand“ (`bindOffline()` in utils.js, `.offlineBar`,
  `html.isOffline`); Fehlerprotokoll mit `v` = Bauzeit der Seite (Konto zeigt „Stand …“); ohne Profil und mit ≥ 3 gekochten Rezepten erinnert die Startseite
  alle 30 Tage an die Datensicherung (`kochbuch.ui.lastBackup` setzt backup.js beim Sichern, `kochbuch.ui.backupAsk` = „Später“); **„Neu in der App“**
  (`NEWS` in home-more.js, einmal je `NEWS.id`, `kochbuch.ui.newsSeen` – **bei sichtbaren Neuerungen `id` und Punkte anpassen**); Satzsuche `parseQuery`
  steht jetzt in utils.js (`U.parseQuery`, Tests in unit.js; rezeptindex.md ruft sie, vor dem Laden normale Suche); Service Worker (v207) holt bei Planänderungen
  auch die Rezeptseiten der geplanten Gerichte frisch in den Seiten-Speicher; `decoding="async"` an allen Foto-`<img>` in Vorlagen/Skripten; flows.js prüft
  ½×/2×, Schrittfortschritt, Leertaste, Plan-Notiz, Umbenennen/Notiz, A–Z-Leiste.
- **50er-Liste 4 (Dez. 2026, Besitzer: „Mache noch mal 50 Vorschläge und setz sie um“; Abschnitt 72 in `styles.css`):**
  **Rezeptseite:** Zutat lange drücken/Rechtsklick = nur diese Zutat auf die Liste (nicht abhaken, Rückgängig/Liste öffnen); Mehr → „Display an lassen“
  (`#sheetAwake`, Wake Lock bis zum Verlassen); Infozeile „12 Zutaten · 5 Schritte“ (`#countPill`, ohne gewählte Beilage); „Zurücksetzen“ an „n von m Schritten
  erledigt“ (`.stepReset`) und an „Originalrezept: …“ (`.baseReset`); Schritt lange drücken = Kochmodus ab dort (`openCookAt()`/`KOCHBUCH_OPENCOOK_AT(i)`,
  Rezept-Schritt → Kochmodus-Schritt über `stepOrig`); Rezeptfoto antippen = groß (`.photoBig`); Tasten F = Favorit, +/− = Portionen.
  **Kochmodus:** +/− = Schrift (`--ckZoom`), Ziffern 1–9 = Schritt; Timer in der Leiste antippen springt zu seinem Schritt („Schritt n ·“ im Namen);
  Vorbereiten „Alles schon erledigt“ (`[data-prep-all]`, ohne „Später“); im letzten Schritt „Noch nicht verwendet: …“ (`#cookUnused`, nur wenn Zutaten als
  verwendet markiert wurden); „Dieser Schritt ≈ 8 Min“ (`#cookStepDur`); Abschluss „Fertig nach 52 Min“ (`kochbuch.ui.cookStart` in sessionStorage beim
  Antippen von „Kochen“) und „Erzählen, was es gab“ (`#cdShare`).
  **Startseite (home-more.js):** Kochserie „n Tage in Folge“ (ab 3) in der Wochenleiste, Tage der Leiste → `/wochenplan/?tag=JJJJ-MM-TT`; „Dein Gericht im
  Dezember“ (≥ 2× im Monat), „Aus deinen Favoriten“ (täglich einer, > 14 Tage nicht gekocht), Zeilen „In der Kühltruhe: n Portionen“ und „Gewünscht“.
  **Wochenplan:** `?tag=` springt zur Woche/zum Tag (`.planHere`); vergangene Tage der laufenden Woche eingeklappt (`[data-show-past]`, je Besuch); Haken
  „gekocht“ an heutigen/vergangenen Einträgen (`.planDone`, schreibt `kochbuch.stats` wie die Rezeptseite, nochmal = zurück); „2× diese Woche“ (`.planDup`);
  Langdruck-Menü „Anderes Gericht vorschlagen“ (`swapEntry()`: gleiche Hauptkategorie, sonst ähnliche Zeit; nicht in der Woche, nicht 14 Tage gekocht, „Ohne …“);
  Optionen „Diese Woche ab heute leeren“ (`#weekClear`); Zeitraum mit „KW 52“; Wochensumme „2× vegetarisch“.
  **Einkaufsliste:** leere Liste zeigt „Oft gekauft“ (`shopfreq` ab 2×); „3 erledigt“ neben den offenen; Fortschrittslinie im Einkaufsmodus (`#shopProg`);
  „Wichtig“ im Artikel-Blatt (`star`, oben in der Abteilung); Unterzeile „im Vorrat: 2 kg“; „Als Link“ (`#shopShareLink` → `/shopping/?add=…`).
  **Finden:** Filter „Wenige Zutaten“ (≤ 8 ohne Grundzutaten, aus `recipes-min.json`) und „★ 4+“, Sortierung „Zufällig“, „Geplant: Mi“ an Karten (nächste 7 Tage,
  `.metaPlanned`); Kategorie-Kachel lange drücken = Zufallsrezept daraus (`data-ids`); globale Suche findet eigene Notizen.
  **Technik:** Datensicherung zeigt Datenmenge und ob der Browser sie dauerhaft behält (`#storeSize`); `navigator.storage.persist()` einmal, sobald es Daten gibt
  (`askPersist()`, `kochbuch.ui.persistAsked`); Rezeptliste-Fotos ab Karte 7 `fetchpriority="low"` (`lowprio` an recipe-card); `#resultCount` `role="status"`;
  flows.js prüft die neuen Abläufe; `NEWS.id` = „2026-12-25b“.
- **Graue Flächen in der Farbwelt** (Besitzer): `--fill` im Standard-Look getönt. Die gedämpfte Fassung aus Abschnitt 69 (Grau-Anteil) ist zurückgenommen
  (Besitzer: „Akzentfarbe nicht angepasst, z. B. Reste – überall anpassen“): **Abschnitt 71** – `--fill` wieder rein aus `--leaf`, Status-Etiketten und kleine
  Flächen („Reste“/„Kühltruhe“ `.planLeftoverTag`, Plan-Notiz, „Nächste Woche ist noch leer“, heutiger Tag der Wochenleiste, ½×/2×, Notiz-Kapseln,
  Saison-Zeile, „Neu in der App“, Sicherungs-Erinnerung) wie die Portionen im Wochenplan: Grund `--leafSoft`, Schrift `--leaf`. Neue Etiketten so färben, nicht grau.
- **Durchsicht Standard-Look (Dez. 2026, Abschnitt 73):** gruppierte Seiten (Plan, Liste, Kühltruhe, Konto, Kochmodus hell) nehmen `--gBg` – in Basilikum `#F2F4F2`,
  in den anderen Farbwelten deren getöntes Grau (vorher überall grünlich). Der Haken „gekocht“ im Wochenplan heißt `.planCooked` (`.planDone` ist der „Fertig“-Knopf im
  Planen-/Vorratsblatt – der Name war doppelt und machte ihn zum 32-px-Kreis). Mit Haken steht die Bedienung eines Plan-Eintrags in einer zweiten Zeile; Wochensumme
  bricht nur zwischen ganzen Teilen; „Als Link“ auf der Liste ist ein runder Symbolknopf (Leiste bleibt einzeilig); „Vergangene Tage zeigen“ leiser Textknopf;
  Schrift-Ausreißer (15/17/20 px, 650/700) auf die Skala gezogen. **Neue Klassen vorher per grep auf Doppelbelegung prüfen.**
  **Durchsicht über alle Skins** (Kontaktbögen der neuen Bauteile in 23 Skins): „2× diese Woche“ steht als eigene Zeile unter dem Namen (sonst rutschte das ✕
  in eine dritte Zeile), „Vergangene Tage zeigen“ ist in allen Skins ein leiser Textknopf, „Als Link“ hat wieder eine Beschriftung (in den Skins sichtbar,
  im Standard-Look per `font-size:0` versteckt), die A–Z-Blase nimmt die Überschriften-Schrift des Skins (`--fontHead`), Bauhaus-Zeichen am Plan-Eintrag neben dem Foto.
  **Geteilte Bilder** (Woche, Liste, Menü, Kochjahr, Rezept als Bild) holen Farben und Schrift über `window.KOCHBUCH_IMGLOOK()` (utils.js): Grund `--bg`
  (sonst Hintergrund von `body`), Kopf/Fuß `--field` (in Skins ohne Feld wie Retro `--leaf`), Schrift im Standard-Look Fraunces, in Skins `--fontHead`/`--headWeight`.
  Vorher fiel der Kopf in Retro auf Basilikum-Grün zurück, Grund und Tage kamen aber aus dem Skin. Neue Bild-Funktionen nur über diesen Helfer.
- **Optimierungsrunde (Dez. 2026, Besitzer: „50 Optimierungen, keine neuen Sachen“, „konsistent und konsequent“; Abschnitt 74 in `styles.css`):**
  **Laden:** Tageszeile der Startseite aus dem letzten Aufruf (`kochbuch.ui.dayLine`, ≤ 20 Min, Inline-Skript in home.html); Platzhalter gegen Springen für
  Wochensumme (`.weekSum.isPending`), Datenmenge der Sicherung, „Per Siri“/Löschen-Knöpfe der Liste (erst nach `render()` sichtbar); `srcset` an Zeilen-
  und Menü-Vorschaubildern; die ersten 4 Kategorie-Kacheln `eager`. **Rezeptdaten auf der Startseite einmal lesen:** `window.KOCHBUCH_RD` (home-day/-more/
  -reco, skins.js `allRecipes()`, jeweils `.slice()`); **`recipes-min.json` einmal je Seite:** `window.KOCHBUCH_MINP` (Promise; rezeptindex, card-actions,
  shopping, Heute-Preis) – neue Leser bitte darüber. **Konsistenz:** Blatt-Titel sind überall `<h2 class="sheetTitle">`, Schließen-✕ im Standard-Look überall
  leise (wie „Gericht hinzufügen“), der Fertig-Haken im Artikel-Blatt in der Akzentfarbe; Mengen-Zähler (Rezept-Portionen, Kühltruhe) als `--leafSoft`-Kapsel
  wie im Wochenplan; große Knöpfe 50 px; „Ich habe noch …“-Feld wie alle Felder (`fieldInput`); „Per Siri …“ klappt wie „Ich habe noch …“; Kühltruhe-Entfernen
  leise; Radien 12 (kleine Fotos)/22 (Kochjahr-Karten); Schrift auf der Skala (Heute-Titel 28, „Gut zu wissen“ 18, „Meine Notizen“ 22, Kochjahr-Knöpfe 600,
  Zweitknopf getönt). „Erneut versuchen“ überall `btn action`. Wochenplan: Hinweis direkt unter dem Hauptknopf, Teilen als Reihe `.weekShareRow`
  („Als Bild · Als Text · Kalender“, 44 px). Startseite: ein Abstand für alle Abschnitte (28/12), Kühltruhe nicht doppelt (Zeile entfällt, wenn
  `#freezerSection` sichtbar), Zeilen-Name/-Unterzeile bis 2 Zeilen. Karten: „+ über Nacht marinieren/einweichen“ → „+ über Nacht“ (beide Kartenvorlagen).
  Kategorien: „vor 3 Tagen“ als eigene Zeile (`.catTileLast`, Trenner per CSS). Liste: offene Artikel + Preis in einer Zeile, „+“ nur an offenen Artikeln.
  Gewürzschrank: Gruppen über 14 zuerst kurz (12 häufigste + Abgehaktes, `.spiceMore` „Alle n zeigen“). 10 doppelte CSS-Regeln entfernt (jeweils die frühere).
  Bewusst nicht: alle Plan-Einträge zweizeilig (künftige passen in eine Zeile), ½× · 1× · 2× neben die Portionen (Umbau statt Optimierung).
- **Verfeinerung aller Skins (Dez. 2026, Besitzer: „im Vergleich zum Standard sehen einige sehr billig aus“; Abschnitt 75 in `styles.css`):**
  Bestandsaufnahme mit Bildschirmfotos aller 23 Skins × Start/Rezeptliste/Rezept/Plan/Liste. Rohe Bauteile bekommen die ruhige Standard-Form in Farben
  und Schrift des Skins (Selektoren `html.skin…:not(#_a#_b#_c)`, schlagen die Skin-Dateien): Einkaufsliste in **einer** Reihe („Einkaufen“ + runde
  Symbolknöpfe, nicht Terminal) und „offen · Preis“ in einer Zeile; Startseiten-Schnellknöpfe als leise Textknöpfe (nicht Terminal/Bauhaus/Boxengasse;
  Retro ist ohnehin kein `.skin`); Wochensumme ohne Unterstreichung; Rezeptseite mit weicher Fläche hinter Zurück-Taste/kleinem Titel (`.navShade` jetzt
  auch in Skins), kleiner Titel höchstens 66vw. **Große Titel nie mitten im Wort** (`fitWords()` in skins.js, nach `fxRun`, Schriften und Größenwechsel):
  Titel ≥ 30 px, deren längstes Wort nicht passt, werden bis 58 % kleiner; passt es auch dann nicht, bleibt die Trennung des Skins. Ausgenommen
  `.fxDrawn`, `[data-nofit]` (Brandbrief-Tagesgericht läuft absichtlich aus dem Bild), Karten. Einzelfehler: Brigade-Rezeptname weiß auf hell,
  Brigade-`.navCompact` mit `transform:none` (saß rechts außerhalb), Formlabor-Rezepttitel ohne Rand, Galerie-Initiale klein („m it …“ → „Mit …“),
  Bordeaux-Eingabefelder auf dem Creme-Blatt unsichtbar. Werkzeug für die Übersicht: je Skin Seitenfotos 390 × 844 und Raster per ffmpeg `xstack`.

## Stress-Runde (Dez. 2026, Besitzer: „Standard-Probleme von Apps – haben wir die auch?“)

- `node tools/stress.js [url]` (im GitHub-Check): Emoji-Namen (Familien-Emoji), Arabisch, ein Wort ohne Leerzeichen (300 Zeichen), Notizen/Listeneinträge mit
  5.000 Wörtern; 280 px (Falt-Handy außen), 375 px, quer; Kochmodus gedreht; Kamera/Mikrofon abgelehnt (`permissions: []`). Fehler = JS-Fehler oder Text rechts
  aus dem Bild. `ONLY=/seite/` prüft nur eine Seite.
- Gefunden und behoben: Profilknopf zeigte bei Emoji-Namen „�“ (`firstChar()` in account.js, `Intl.Segmenter`); Namen im Worker nach Code-Punkten gekürzt;
  lange Einträge sprengten Liste/Plan/Startseite → **Abschnitt 76 in `styles.css`**: Eingegebenes umbricht notfalls mitten im Wort (`overflow-wrap:anywhere`),
  wird nach 3 (Name) bzw. 2 Zeilen (Unterzeile) gekürzt, Leserichtung aus dem Text (`unicode-bidi:plaintext`); Eingabefelder bekommen beim Fokus `dir="auto"`
  (utils.js); Längen: Liste 400, Plan-Notiz 80, Notiz 4000 Zeichen; Kartenzeile schneidet am Kartenrand ab; Kochmodus-Kopf passt auf 280 px.
  **Neue Stellen mit eingegebenem Text in die Liste in Abschnitt 76 aufnehmen.**
- **Zeitzone:** das Gerät schickt `tz` (IANA) mit `/api/reminders`; Erinnerungen, Kalender-Abo und „Auftauen um 20 Uhr“ rechnen in dieser Zone (`validTz()`,
  `berlinMs(day, min, tz)`, `dayKey(ms, tz)`; ohne Angabe Europe/Berlin). Wöchentliche Sicherung bleibt Berlin.
- Mitglied entfernen löscht jetzt auch `remind:`, `icaltok:` und das Kalender-Geheimnis. Ein eigenes „Konto löschen“ für Mitglieder gibt es nicht (nur der Besitzer
  entfernt); das Gerät des Entfernten meldet sich beim nächsten 401 ab und behält seine lokalen Daten.
- Trifft nicht zu: Bezahlen, E-Mail/Passwort (nur Passkeys). Abgedeckt war schon: Offline-Hochladen (Warteschlange), 200 % Schrift, Dunkelmodus (Kontrast), langsames Netz.

## Worker (`worker/`): Anmeldung, Sync, Rezept-Upload

Nur `/api/*` läuft durch den Worker (`run_worker_first`), alles andere sind statische Dateien. Keine npm-Abhängigkeiten
(Passkey-Prüfung selbst geschrieben in `worker/webauthn.js`, nur WebCrypto).
- Anmeldung per Passkey (Face ID). Ein Besitzer (erste Einrichtung nur mit Secret `SETUP_CODE`; darf hochladen,
  einladen, Mitglieder entfernen) und Mitglieder, die nur per Einladungslink (7 Tage, einmalig) ein Profil anlegen und
  nur ihre eigenen Daten synchronisieren. KV-Schlüssel stehen oben in `worker/index.js` (`user:`, `creds:`, `credmap:`,
  `sync:<uid>`, `invite:`); alte Einzelprofil-Daten werden per `migrate()` übernommen.
  Sitzung = signiertes Cookie mit uid (Schlüssel im KV), „Überall abmelden“ erhöht `epoch:<uid>`.
  Menüpunkte nur für den Besitzer tragen `data-owner-only` (von `assets/account.js` ein-/ausgeblendet).
- Sync (`assets/account.js`): `kochbuch.stats/freezer/shopping/plan/notes/shopsections/spices/fridge/avoid/wishes/pantry/collections/hhnotes` (und menus) pro Profil (Liste `SYNC_KEYS` im Worker und in account.js). Versionsnummer pro Schlüssel; das Gerät
  merkt sich den zuletzt abgeglichenen Stand („base“) und führt bei Änderungen auf beiden Seiten Eintrag für Eintrag zusammen
  (3-Wege-Merge, `merge3`). Der Server lehnt veraltete Stände ab (`conflicts`), das Gerät führt dann erneut zusammen.
  Meldet sich auf einem Gerät ein anderes Profil an, werden dessen lokale Daten ersetzt.
- Gemeinsamer Haushalt: `hh:<id>`, Einkaufsliste unter `hhsync:<id>`, seit Dez. 2026 auch der Wochenplan unter `hhsync:<id>:kochbuch.plan`
  und die Wünsche (`kochbuch.wishes`) (`SHARED`/`sharedKey()` im Worker; bestehende Haushalte bringen Plan/Wünsche einmal ein, `meta.hhPlan`/`meta.hhWish` in account.js). Laufende Timer der
  anderen Mitglieder liefert `GET /api/timers` mit `o` (Profil) und `by` (Name); `+1`/Beenden gehen mit `o` an deren Durable Object
  (`timerOwner()` prüft den Haushalt). Wochenplan gleicht bei offener Seite alle 15 s ab. Beitritt per Link `/konto/?haushalt=…`
  (nur angemeldet). Die Einkaufsliste aktualisiert sich live (`kochbuch:synced`, alle 15 s bei geteilter Liste).
- Notizen & Bewertung pro Rezept (`kochbuch.notes`, Abschnitt „Meine Notizen“ auf der Rezeptseite, ★ auf Karten über
  `data-rating-badge`, Sortierung „Beste Bewertung“).
- Vorschläge: Mitglieder reichen über `/neues-rezept/` Rezepte ein (`/api/suggestions`, KV `sug:<id>` inkl. Foto).
  Der Besitzer sieht sie unter `/vorschlaege/` (Zähler im Menü), prüft sie im Formular (`?vorschlag=<id>`) und gibt frei
  (Commit mit `author:`) oder lehnt ab. Entschiedene Vorschläge verfallen nach 30 Tagen.
- Autor: Front Matter `author:` (fehlt er, gilt `owner_name` aus `_config.yml`). Rezeptseite zeigt „von …“,
  die Rezeptliste hat einen Personen-Filter (`?person=Name`), sobald es mehr als eine Person gibt.
- Import per Link (`/api/import`, alle Angemeldeten): liest schema.org/Recipe (JSON-LD) und das Foto, füllt das Upload-Formular.
- **Import aus einem Foto (Dez. 2026, `/api/import-photo`, `recipePhotoImport()`):** Foto einer Kochbuchseite/eines Zettels → Claude API
  (`claude-opus-5-5`, Bild als base64, `output_config.format` json_schema, effort low, `fallbacks: "default"` + Beta-Header
  `server-side-fallback-2026-07-01`, Hausstil im System-Prompt `PHOTO_PROMPT`, Kategorien `PHOTO_CATS` = `_data/categories.yml`). Braucht das
  Secret `ANTHROPIC_API_KEY` (`npx wrangler secret put ANTHROPIC_API_KEY`); ohne Secret 412 und der Knopf bleibt verborgen (`photoImport` in
  `/api/me`). 20 Fotos pro Profil und Tag (`photoimp:<uid>:<datum>`). Fehler des Lesedienstes mit 424, nicht ≥ 500 (sonst überschreibt der
  Fehler-Handler den Text). Das Gerät verkleinert auf 1600 px (upload.js `shrink()`); „Sauce“ → „Soße“ (`sosse()`).
- Upload (`/neues-rezept/`, `assets/upload.js`): Worker committet Markdown + Bild (JPG, WebP 480/960) per GitHub-API
  (Secret `GITHUB_TOKEN`, fine-grained, nur dieses Repo, Contents read/write) direkt auf `main`. Danach Branch neu holen!
- Bearbeiten/Löschen (nur Besitzer): Schalter „Bearbeiten-Modus“ unter Profil & Sync (`kochbuch.ui.editMode`, pro Gerät)
  blendet auf Rezeptseiten „Rezept bearbeiten“ ein (`data-edit-only`). Formular `/neues-rezept/?bearbeiten=<page.path>`,
  Front Matter per `assets/vendor/js-yaml.min.js`, Zutaten als Zeilen, Zubereitung als Markdown 1:1. Der Worker
  (`/api/recipe`) prüft den sha (409 bei gleichzeitiger Änderung), ersetzt Bilder unter neuem Namen und löscht das
  veraltete vorab erzeugte PDF.
- Sicherheit: `clean()` im Worker entschärft alle Texte vor dem Commit (Liquid, `<`/`>` → ‹/›, `javascript:`-Links);
  Import nur an öffentliche Adressen (lokal testen mit `ALLOW_LOCAL_IMPORT=1` in `.dev.vars`). Security-Header in `_headers`.
- Datensicherung: `/backup/` (Datei sichern/wiederherstellen, lokale Daten), Besitzer: Komplettsicherung `/api/export`.
- Mitteilungen (Web Push, `worker/push.js`, ohne Abhängigkeiten): VAPID-Schlüssel erzeugt der Worker selbst (`push:vapid`),
  Abos unter `push:<uid>`. Auslöser: neuer Vorschlag → Besitzer; freigegeben/abgelehnt → Mitglied; neue Einträge in der
  gemeinsamen Einkaufsliste → andere Haushaltsmitglieder (höchstens alle 10 Min). Anzeige/Klick in `sw.js`.
  Timer im Kochmodus: `assets/cook-timer.js` (auf jeder Seite geladen) zeigt beim Ablauf einen Hinweis mit Ton
  (bis „OK“) und meldet Timer an `/api/timers` (nur mit Profil + Push-Abo). Durable Object `TimerAlarms`
  (Binding `TIMERS`, eins pro Profil) schickt 4 s nach Ablauf die Mitteilung, außer das Gerät hat den Ablauf bei
  sichtbarer Seite schon selbst bemerkt (`/api/timers/cancel`). Die Klasse erbt von `DurableObject`
  (`cloudflare:workers`, Pflicht für `new_sqlite_classes`); Node lädt den Worker nur mit
  `node --import ./tools/cf-workers-stub.mjs` (so auch im GitHub-Check). Ohne Binding antwortet `/api/timers` mit `{ ok: false }`.
  **Timer-Abgleich (Dez. 2026):** angemeldet (ohne Push-Abo) gehen Timer an `/api/timers`; jedes Gerät holt `GET /api/timers` beim Öffnen
  und alle 10 s bei offener App (`pull()` in cook-timer.js, `dirty`/`synced` je Timer) und zeigt fremde Timer wie eigene. „+1 Min“ setzt das
  neue Ende überall, Beenden/„Ton aus“ → `/api/timers/cancel` (bleibt 2 Std als `removed` stehen, dann verschwindet er überall). Wer den Ablauf
  bei offener Seite bemerkt, meldet `/api/timers/seen` (kein Push mehr, Timer bleibt bis „OK“). Seit Dez. 2026 auch die Timer der anderen
  Haushaltsmitglieder (siehe „Gemeinsamer Haushalt“).
  iPhone: nur in der Homescreen-App. Lokal testen: Push-Mock mit `http_ece` entschlüsseln (`ALLOW_LOCAL_IMPORT` erlaubt
  http://127.0.0.1-Endpunkte); headless Chromium blockiert Mitteilungen immer.
- **Erinnerungen aus dem Wochenplan (Dez. 2026):** Cron alle 15 Min (`triggers.crons` in `wrangler.jsonc`, `scheduled()` → `planReminders()`):
  je Profil mit Push-Abo den Plan (Haushalt: gemeinsamer) für heute/morgen lesen; Kühltruhe-Gericht morgen → Vorabend 20:00 „Auftauen“, Vorlauf
  (marinieren/Teig/über Nacht) → zur Startzeit (nachts → Vorabend 21:00), 30 Min vor dem Anfangen. Zeiten in Europe/Berlin (`berlinMs()`), Rezeptzeiten
  aus `/assets/recipes-min.json` (über `env.ASSETS`), Essenszeit + Ein/Aus in `remind:<uid>` (`POST /api/reminders`; account.js schickt `eatTime` nach dem
  Sync, Schalter unter Konto → Mitteilungen), jede Erinnerung einmal (`remsent:<uid>:<tag>:<id>:<art>`, 3 Tage).
- **Wochenplan fürs Home-Bildschirm-Widget (Dez. 2026):** `GET /api/plan-public` ohne Anmeldung, nur wenn der Besitzer unter Konto →
  „Wochenplan im Widget“ freigibt (KV `planpublic` = uid, Standard aus; `POST` nur Besitzer). Antwort `{ on, days: { "JJJJ-MM-TT": [{ id, t, leftover?, freezer? }] } }`
  für heute + 6 Tage. Öffentlich lesbar: keine weiteren Felder (Namen, Portionen, Essenszeit) ergänzen. Test: `tools/plan-public-check.mjs`.
- Speicher: KV-Binding `KV` (ohne id, Wrangler legt es beim Deploy an).
- Lokal testen: `.dev.vars` mit `SETUP_CODE`, `GITHUB_TOKEN`, optional `GITHUB_API` (Mock), dann `npx wrangler dev`
  und in Playwright einen virtuellen Authenticator (CDP `WebAuthn.addVirtualAuthenticator`) nutzen; Adresse `localhost`, nicht 127.0.0.1.

## Design (aktueller Stand; Geschichte und Begründungen in `docs/design-verlauf.md`)

**Vor Design-Arbeit `docs/design-verlauf.md` lesen** – dort steht, was der Besitzer gewählt und was er verworfen hat.

- **Skills für Reviews:** `apple-design` (HIG), `impeccable`, Emil Kowalskis Paket (`emil-design-eng`, `animate`, `review-animations`,
  `mobile-native`, `break-ui`; sein `apple-design` heißt hier `apple-design-web`), `design-taste-frontend`, `unslop`.
  Dazu (Nov. 2026, vom Besitzer installiert, MIT, github.com/bencium/bencium-claude-code-design-skill): `bencium-controlled-ux-designer`
  (fragt vor Design-Entscheidungen, Barrierefreiheit/Bewegung/Responsive) und `bencium-innovative-ux-designer` (eigene Bildsprache über
  zehn Typo-Richtungen – nur für Neues, nicht für kleine Korrekturen). Im Original-Repo liegt die `SKILL.md` in `<name>/skills/<name>/`;
  kopiert ist nur dieser innere Ordner.
  Außerdem (Nov. 2026, vom Besitzer gewünscht; `/plugin` gibt es in der Cloud-Sitzung nicht, darum per git geholt): `ui-ux-pro-max` (MIT,
  nextlevelbuilder; Suche in mitgelieferten Tabellen: `python3 .agents/skills/ui-ux-pro-max/scripts/search.py "<begriffe>" --domain style`,
  englische Begriffe) und accesslint (MIT): `accessibility-scan/-audit/-inspect/-fix/-diff` + gemeinsamer Ordner `shared/`. Die accesslint-Skills
  rufen `npx @accesslint/cli`/`@accesslint/chrome` auf – das Ausführen dieser npm-Pakete hat die Sitzungs-Prüfung gesperrt; ohne Freigabe
  stattdessen mit Playwright prüfen. Vercels `web-design-guidelines` ohne Lizenzangabe → nicht im Repo (nur je Sitzung nach `~/.claude/skills`).
  `frontend-design` aus dem Anthropic-Marktplatz ist schon eingebaut; dessen übrige Plugins sind Entwickler-Werkzeuge.
  `swiftui-expert-skill` und `shadcn` passen nicht zu dieser Web-App. Dateien in `.agents/skills/`, Verweise in `.claude/skills/`;
  ein beim Installieren angelegter Ordner `agent/` muss gelöscht werden (Jekyll bricht sonst ab).
- **Standard-Look „Markthalle“** (Grundfarbe Basilikum; weitere Farbwelten siehe „Farbwelten“ unten): Feld-Seiten (`body.fieldPage`: Start, Listen) haben oben ein Basilikum-Farbfeld `--field`
  (hell `#1D4A33`, dunkel `#123120`), der Inhalt liegt auf einem Blatt `--bg`. Ein Grün für alles Antippbare
  (hell Feld-Grün, dunkel `#7EC48A`), dunkel Apples neutrales Schwarz/Grau. Titel in Systemschrift (SF, sonst Inter), 600, normal
  geschrieben. **Nicht:** Creme/Sand, Terrakotta/Orange als Akzent, Versal-Etiketten, schmale Schrift, Linien im Feld.
  Das Logo „Zwei Seiten“ behält Terrakotta/Kräutergrün; bei Logo-Änderungen Icon-Dateinamen und `?v=` hochzählen.
- **Regeln:** Tippflächen ≥ 44 pt, Text ≥ 4,5 : 1, Textfelder ≥ 16 px, alles in `rem` (bis 200 % Schrift prüfen). Symbole nur als
  Linien-SVG (`.ico`, Stärke 2), keine Schriftzeichen als Knopf-Symbol; Kochzeiten überall mit der Eieruhr. Hover nur mit
  `(hover:hover) and (pointer:fine)`. Bewegung nur über `transform`/`opacity` mit den Kurven-Tokens; „Bewegung reduzieren“ lässt
  Bewegung weg. Rezeptkarten gibt es zweimal (`_includes/recipe-card.html`, `assets/cards.js`) – Änderungen in beiden.
  Blätter sind echte Dialoge (`bindDialogs()`), lassen sich wegziehen (`bindSheetDrag()`).
- **Skins:** „Mehr“ → „Skin“ (`kochbuch.ui.skin`, pro Gerät). 23 Stück (dazu Brandbrief, Farbenlehre, Bordeaux, Boxengasse, Bildband und die sechs Effekt-Skins, siehe unten): Standard, Retro (`html.retro`, bleibt in `styles.css`),
  Terminal, Diner, Bauhaus (diese fünf „sollen gleich bleiben“) und sieben Serien-Welten mit eigenen Namen: Nordwall, Zauberschule,
  Jahr 3000, Zwei Städte, Die Insel, Akte, Brigade. **Keine Logos, Figuren, Namen, Zitate oder Original-Schriften der Serien;
  Fotos unverfälscht; Tab-Symbole überall gleich; jedes Detail soll beim Kochen nützen.**
  - **Dateien:** Jeder Skin hat `assets/skins/<skin>.css`; geladen wird nur die des aktiven Skins, direkt nach `styles.css`
    (`KOCHBUCH_SKIN_CSS()` im Kopf von `_layouts/default.html`). In den Dateien stehen die Regeln in der Reihenfolge ihrer
    Entstehung, spätere überschreiben frühere über längere Selektoren (`html.skin-x:not(._a)…`, zuletzt `:not(#_x#_y)`).
    Neue Regeln ans Ende der Skin-Datei; was für alle Skins gilt, nach `styles.css`.
  - **Verhalten:** `assets/skins.js` (Szenen `.skinScene`, eingefügte Elemente `.skinBit` + `data-for`, Uhr je Welt `worldClock()`,
    Timer-Karte `homeTimer()`, Vorspann `playIntro()`, Klänge nur mit Schalter „Klänge der Welten“, Stimme `VOICE`).
  - **Vorschaubilder** der Skin-Auswahl: `assets/skins/<skin>.jpg` aus `tools/skin-previews.js` (mit WebGL/SwiftShader, auch einzeln:
    `node tools/skin-previews.js <url> nordwall,akte`) – nach sichtbaren Änderungen neu erzeugen **und `?v=` an den Bildern in
    `_layouts/default.html` hochzählen** (sonst bleiben auf den Geräten die alten Bilder; Dez. 2026 auf `?v=2`).
  - **Boxengasse** (Nov. 2026, Wunsch des Besitzers: Aufbau, UI und Scroll-Bewegung wie landonorris.com, nicht der Inhalt): dunkles Oliv
    `#282C20`, Limette `#D2FF00` als einzige Signalfarbe, fette Versal-Titel mit einem Wort in dünner Serifenschrift (`em.bxSerif`),
    Karten mit ausgeklinkter Ecke. Bewegung in `boxengasse()` (`skins.js`): Einblenden beim Scrollen (`.bxRv`, nur was beim Aufbau
    außerhalb des Bildschirms lag), Foto-Parallaxe in Karten, Fortschrittslinie oben, Laufband mit den Kategorien (antippbar, Daten
    aus `#homeCats` in `home.html`), Limetten-Vorhang als Vorspann. Selektoren dort: `html.skin-boxengasse:not(#_x#_y)`.
    Ansehen der Vorlage braucht `landonorris.com` + `cdn.prod.website-files.com` in den Netzwerk-Freigaben; ihr Skript-Server
    (`lando.itsoffbrand.io`) ist nicht freigegeben, die Seite bleibt dann im Ladebild (per Skript ausblenden).
  - **Bildband** (Nov. 2026, Wunsch des Besitzers: Food-Magazin, „jedes Rezept ein Kapitel“): Creme `#FAF6EE`/`#EFE7D8`, Espresso-Text,
    Erdton `#8A4B2A`, Titel in Fraunces (Abschnittstitel kursiv), Rezeptliste mit hohen Fotos und „Nº n“ (CSS-Zähler), Foto fährt beim
    Öffnen des Rezepts heran (`bbKen()`), Schlussseite `.bbFooter` auf Start und Rezeptliste mit Kräuterblättern auf einem Canvas, die
    Finger/Maus ausweichen (`bbFooter()`, läuft nur, solange sichtbar). Scroll-Bewegung teilt er sich mit Boxengasse (`SCROLL_FX`).
    Creme/Sand ist nur im Standard-Look unerwünscht – hier ausdrücklich gewollt.
    Die Schlussseite gibt es auf Wunsch des Besitzers auch im Standard-Look (Abschnitt 23 in `styles.css`): Feld-Grün, grüne Blätter
    (`FOOT_LEAVES`), Systemschrift, keine Versalien; bei „Bewegung reduzieren“ stehen die Blätter still.
    Braucht `z-index:2`: am PC malt `.pageContent` (z-index 1) seinen Grund per `box-shadow:0 0 0 100vmax` und verdeckte das Feld sonst.
  - **Effekt-Skins (Nov. 2026, Wunsch des Besitzers nach sechs Vorbild-Seiten; nur Aufbau/Bewegung, eigene Grafiken):** Wortwelt (Farbwelten
    mit Küchenwörtern wechseln beim Scrollen, flache Illustrationen in drei Ebenen), Blauraum (Rose aus Küchen-Dingen auf Blau, schwebende
    Fotos), Glasklar (Titel auf der Leinwand nachgezeichnet, ein Eisblock bricht ihn), Tiefsee (Titel aus Leuchtteilchen zerfällt beim
    Scrollen/Antippen, Quallen), Formlabor (rote Formen aus schattierten Kugeln, Retro-Computer mit Uhrzeit/Timer unter den Schnellknöpfen,
    antippbar bei laufendem Timer), Galerie (gemaltes Winterbild in drei Ebenen, Karten blenden ein und oben wieder aus).
    Verhalten je Skin in `assets/skins/<skin>.js`, nur für den aktiven Skin nachgeladen (`fxRun()`/`fxStop()` in `skins.js`, `FX_JS`);
    die Datei meldet sich mit `KOCHBUCH_FX.<skin> = { start(api), refresh?, stop? }`. `api.canvas()`, `api.loop()` (zeichnet nur sichtbar,
    bei „Bewegung reduzieren“ einmal), `api.on()/add()` räumen beim Wechsel selbst auf; `api.zone(titel, szene)` = freier Platz neben der
    kürzesten Titelzeile (dort stehen Rose, Formen, Illustrationen), `api.glyphs()` = Buchstaben mit Lage zum Nachzeichnen. Glasklar/Tiefsee
    machen den echten Titel durchsichtig (`.fxDrawn`, bleibt fürs Vorlesen), erst nachdem die Leinwand ihn gezeichnet hat. Alle sechs nutzen die
    leise Scroll-Bewegung (`LITE_FX`) und die Schlussseite mit eigenen Farben (`FOOT_LEAVES`).
    **Nach Vergleich mit den echten Vorbild-Seiten (Besitzer: „nicht mal annähernd vergleichbar“) werden die Skins einzeln mit echtem 3D neu
    gebaut.** Vorbild-Seiten jetzt in den Netzwerk-Freigaben; ansehen mit Playwright + `--use-gl=angle --use-angle=swiftshader
    --enable-unsafe-swiftshader` (WebGL-Seiten rendern langsam, Screenshot-Timeout 60 s). **Blauraum** (Dez. 2026 zweiter Neubau, Besitzer: „zu nah am Standard, eigener Charakter“ – darf den ganzen Aufbau ändern;
    Vorbild k95.it genau angesehen: Start, Arbeiten, Projektseite): elektrisches Blau `#0C0CD6` mit gebogenem Gitter (`blauraum-grid.svg`
    als `html::before`), alle Beschriftungen winzige Versalien, Abschnitte als „(Favoriten)“, Glas-Kapseln, Fotos ohne Kartenfläche und
    ohne Rundung, gelber Punkt `#F4F000` (aktiver Reiter, Mauszeiger `.blDot`). Start: erster Bildschirm = Vollbild-3D-Raum `.blHero`
    (`blauraum-3d.js`: drei Ringe aus Rezeptfotos um eine Kochmütze aus verchromten Lamellen, Ringe/Spirale, Ziehen/Scrollen dreht, Antippen
    öffnet, am Rechner Etikett `.blTip` am Zeiger); ohne Grafikkarte CSS-Bilderring `.blRing`. Rezeptliste: Fotos hochkant auf gewölbter
    Fläche (Neigung je nach Lage, `listPage()`), Umschalter „Raster | Liste“ (`kochbuch.ui.blList`). Rezeptseite: Foto mittig, Name klein
    in Versalien, Untertitel groß. Nach dem OK des Besitzers sind die anderen fünf Effekt-Skins genauso umgebaut worden (Dez. 2026).
    **Bilderbuch** (Schlüssel `wortwelt`; Dez. 2026 zweiter Neubau wie Blauraum, Vorbild howtotalktowhitekidsaboutracism.com mit „Open book“
    durchgeblättert): dunkler, diagonal gestrichener Grund (`html::before`); die Startseite IST das Buch (`.wwHero`): erst geschlossen (Kreide-Deckel
    „Tobis KOCH BUCH“, Kapsel „Buch öffnen“, Widmung mit Datum), dann je Rezept eine Doppelseite in kräftiger Farbe (`VIVID`: Rosa, Koralle, Grün,
    Violett, Gelb, Blau; links eingeklebtes Foto, rechts riesiges handgemaltes Wort mit Kreide-Struktur, kleiner Rest darüber), darunter
    Bildunterschrift `.wwCap` (Name, Untertitel, Zeit), handgezeichnete Pfeile, farbige Seitenpunkte `.wwDots` (12 Rezepte am Tag). Ohne Grafikkarte
    flache Doppelseite `.wwFlat`. Karten überall als farbige Buchseiten (`--pc`, dunkle Schrift auf Rosa/Gelb `.wwInkDark`), Rezeptseite: Foto auf
    farbiger Seite, Name handgemalt. Handschrift „Skin Feder“ für große Wörter, Fraunces für Text. Gemeinsame Helfer: `api.gpu()`, `api.recipes()` (`#homeRecipes` mit t/s/z/u/i).
    **Tiefsee** (Dez. 2026 zweiter Neubau wie Blauraum, Vorbild labs.noomoagency.com: Start nach „Start“-Klick, Werkseite): Lavendel-Verlauf mit
    Punktraster (`html::before`, steht still), riesige Versal-Titel in Bebas („Skin Zwei“), alles Kleine in „Retro Mono“ versal, Untertitel als weiße
    Milchglas-Kapsel (`.tsPill`, auch Rezept-Untertitel), Karten mit Chrom-Rahmen und Pfeil-Kreis, Rezeptliste versetzt (Handy links/rechts, ab
    Tablet zwei Spalten mit Versatz). Start: stehender Raum `.tsPin` (190svh, `.tsStage` sticky) mit Schriftzug „Tobis Kochbuch“ als 3D-Fläche,
    Scherbenkugel und rosa durchscheinender Qualle (`tiefsee-3d.js`); Scrollen und Gedrückthalten sprengen die Kugel, Balken „Bereit für den Herd?“
    füllt sich, weißer Kreis „Gedrückt halten“ mit Eckklammern. 3D nur noch auf der Startseite.
    **Formlabor** (Dez. 2026 zweiter Neubau wie Blauraum, Vorbild studioloop.com.br: Start, Work, Projektseite): Seiten in Creme `#F5F3EE` mit
    Dunkelbraun `#2A1912`, Lavendel `#C9C3FF` für Aktives, Orange `#F2541B` nur als Schmuck. Titel dünne Grotesk + letztes Wort kursiv in Fraunces
    (`mixTitles()`, `.flEm`), Beschriftungen in „[ … ]“ mit Linien (`.flKick`), tanzende orange Punkte am Seitentitel (`dots()`). Start: brauner
    Vollbild-Kopf `.flHero` (3D-Schleife mit Topf/Buch/Löffel/Tomate/Aufklebern, fliegt beim Scrollen auseinander, `scatter`), „kochen“ im Bogen,
    „aus Tobis Küche.“; darunter große Kategorienliste auf Braun (Zeile in der Bildmitte leuchtet, `.flRow.on`), dann Creme-Teil „[ Heute für dich ]“,
    dessen Text sich beim Scrollen Wort für Wort füllt (`today()`). Rezeptliste: eine Spalte großer Fotos (4:5). Rezeptseite: großer Titel über dem
    Foto, Steckbrief „[ Über das Rezept ]“ (Kategorie, Zeit, Portionen, Von; `facts()`).
    **Glasklar** (Dez. 2026 zweiter Neubau wie Blauraum, Vorbild daikifujita.com – bleibt im Container beim Ladebild, weil `api.framer.com`
    gesperrt ist; Aufbau aus dem Seitentext): Schwarz `#0B0B0C`, Versal-Grotesk Archivo („Skin Glas“), winzige Versal-Beschriftungen, Abschnitte
    nummeriert „(02) Favoriten“ (`numbers()`, `.gkN` in Eisblau `#9FD8FF`), Fotos ohne Kartenfläche (Liste 2–4 Spalten, 3:4). Start: Vollbild `.gkHero`
    mit Leitsatz „Rezepte zum Aufwachen. / Gerichte zum Träumen.“ (Grotesk + kursive Fraunces), oben Beschriftungen, unten „Zum Entdecken scrollen“;
    davor ein Eisbrocken aus echtem 3D-Glas (`glasklar-3d.js`, Titel als undurchsichtige Fläche, folgt dem Finger; `glass()` zeichnet jede Spanne mit
    eigener Schrift und beachtet `text-transform`). Danach „(01) Heute“: Versal-Satz mit kursivem Teil, füllt sich beim Scrollen. Auf anderen
    Feld-Seiten Glas über dem Seitentitel. Rezeptseite: Titel groß über dem Foto, Untertitel kursiv.
    **Galerie** (Dez. 2026 dritte Fassung, Besitzer: „nicht vergleichbar, keine Winter-Ausgabe“; Vorbild shopify.com/editions/winter2026 arbeitet mit
    echten alten Gemälden): **gemeinfreie Gemälde alter Meister** in `assets/skins/galerie/` (Quellen in `quellen.txt`, von Wikimedia Commons; zum
    Nachladen `commons.wikimedia.org` + `upload.wikimedia.org` freigegeben, nur Standard-Vorschaugrößen wie 1280px laden, sonst „Too many requests“).
    Graubeige Seiten `#DCDAD1`, Serifen-Titel mit verziertem Anfangsbuchstaben (`::first-letter` „Skin Garamond“ kursiv), schwarze Kapseln.
    Start: Beuckelaers Küchenszene über die ganze Fläche (`.gaHero`, `art()` mit Parallaxe), dünner weißer Rahmen `.gaFrame` „Tobis Koch✱buch – Die
    Tafel-Ausgabe“ mit Inhaltsverzeichnis (römische Zahlen), Funkelring beim Scrollen; Kapitel `.gaChapter` „Heute“ auf Arcimboldos Vertumnus mit
    Satz und Anfangsbuchstabe. Den Papierriss an den Bildkanten hat der Besitzer abgelehnt („sieht billig aus“) – gerade Kanten. Andere Feld-Seiten: Kopf `.gaHead` mit eigenem Stillleben (`PAGE_ART`: Rezepte Claesz,
    Kategorien Cotán, Plan van Dyck, Liste Chardin, sonst Peeters) und riesigem weißem Titel. Am Rechner ab 1180 px links festes Inhaltsverzeichnis
    `.gaSide`. Rezeptseite: Foto über die ganze Breite, weißer Titel, Untertitel als Satz mit Anfangsbuchstabe (`.gaStatement`).
    **Ausbau (Dez. 2026, Besitzer: „Galerie ist geil – noch mehr“):** zwölf Gemälde (neu: Carracci Bohnenesser, Campi Obsthändlerin,
    Heda Austern, Aertsen Marktfrau, Snyders Speisekammer; Werkangaben in `WORKS` in `galerie.js`). Jedes Gemälde trägt ein Werkschild
    `.gaPlaque` (Maler, Titel, Jahr). Startseite: nach „Heute“ bis zu vier Säle `.gaSaal` („Saal II – Pasta“, römische Zahl wie im
    Inhaltsverzeichnis, eigenes Gemälde aus `SAAL_ART`, drei gerahmte Werke mit Museumsschild, „Den ganzen Saal ansehen“); dafür hat
    `#homeRecipes` jetzt auch `c` (Hauptkategorie). Rezeptliste = Sammlung: Foto mit Passepartout und dunklem Rahmen, Museumsschild
    „Nº n“, jedes fünfte Werk am Handy hochkant (am iPad nicht doppelt breit, die Karten laden nur 480-px-Bilder). Rezeptseite: Titel in
    Fraunces, Museumsschild `.gaRecLabel` (Kategorie, Zeit · Portionen, „Aus der Sammlung von …“ – ohne Namen, der steht schon groß auf dem Foto; Autor und Zeit/Portionen-Zeile
    darum ausgeblendet), Schritte mit römischen Zahlen in Garamond. Einkaufsliste/Plan/Kochmodus mit Serifen und Garamond-Überschriften.
  - **Mehr Charakter für die älteren Skins (Dez. 2026, Wunsch des Besitzers: „die alten behalten ihre Themes, aber mehr eigenen Charakter“; alle
    außer Standard):** jeder hat jetzt ein eigenes Aufbau-Skript `assets/skins/<skin>.js` (in `FX_JS`) mit eigenem Start-Element, Rezeptliste und
    Rezeptseite. Retro hat dafür eine eigene `retro.css` (Grundlook bleibt in `styles.css`). **Retro:** alles Fenster (Start: Ordner-Fenster mit
    Kategorien, Liste: Explorer-Detailansicht `html.rtList`, Rezept: Bildbetrachter mit Statusleiste). **Terminal:** Start = Sitzung, Befehle tippen
    sich (`.tmShell`), Liste = `ls -l` (`html.tmList`), Rezept beginnt mit `cat …rez`. **Diner:** Leuchtschild „Tobis Diner“ mit „Geöffnet“ (11–23 Uhr)
    + Kreidetafel „Tagesgericht“, Liste = Speisekarte mit Punktlinie zur Zeit (`html.dnList`), Rezept mit Bestellzettel `.dnSlip`. **Bauhaus:**
    Start = Kreis/Quadrat/Dreieck mit riesigem Datum (`.bhComp`), Liste = Farbflächen-Raster mit Nummern, Foto als Kreis (Fleisch), Quadrat (Gemüse),
    Dreieck (Fisch) (`html.bhList`), Rezept: Foto im Kreis auf Gelb, Kategorie senkrecht.
    **Nordwall:** Start = hängende Banner der Kategorien mit eigenen Wappenzeichen (`.nwBanner`, schwingen leicht) + Steintafel „Heute an der Tafel“,
    Liste = Wappenschilde (Foto im Schild, rotes Band mit römischer Nummer, `html.nwList`), Rezept: eiserner Rahmen, Titel auf Steinplatte.
    **Zauberschule:** Start = Titelseite der Zeitung „Die Küchenpost“ (Kopf, Schlagzeile = Tagesgericht, Bild atmet leicht, zwei Spalten mit Initiale,
    `.zpFront`), Liste = Zeitungsseite in Spalten (`html.zpList`, jede dritte Meldung ohne Bild). **Jahr 3000:** Comic – Start = Titelbild mit
    Erzählkasten, Sprechblase und „Zack!“-Stern (`.cmCover`), Liste = Comicseite mit großen und kleinen Bildfeldern (`html.cmList`), Rezept mit Ausruf.
    **Zwei Städte:** Start geteilt – oben goldene Stadt (Bogenrahmen, Tagesgericht), unten Neon-Stadt (schnelles Gericht ≤ 35 Min mit Leuchtrahmen),
    Zahnrad dazwischen (`.zwSplit`); Liste im Wechsel gold/Bogen und neon/versetzt (`html.zwList`). **Die Insel:** Start = Stationsrechner mit
    Fallblatt-Uhr bis 18:30 und Eingabezeile (`.isStation`), Liste = Stationsprotokoll mit Nummer, Eintrag, Foto im Röhrenrahmen (`html.isList`).
    **Akte:** Start = aufgeschlagene Mappe „Fall des Tages“ mit angeklammertem Sofortbild, Schreibmaschinen-Befund und Stempel (`.akFolder`), Liste =
    Mappen mit Reiter „AZ Jahr-Nr“ und schiefem Sofortbild (`html.akList`), Rezept als Sofortbild mit Büroklammer.
    **Brigade:** Start = Schiene mit drei Bons (`.bgRail`), Liste = Bons mit Abriss und Bon-Nummer an der Edelstahlschiene (`html.bgList`), Rezept
    mit blauem Krepp-Etikett `.bgTape`. **Boxengasse:** Start = „Startaufstellung“ der drei schnellsten Gerichte (`.bxGrid`), Liste = Zeitenmonitor
    mit Position, Abstand zum Schnellsten, Sektorbalken (`html.bxList`), Rezept mit Telemetrie-Leiste `.bxTele`. **Bildband:** Start = Titelblatt
    (Foto über die Fläche, riesiges „Tobis“, Titelgeschichte, Titelzeilen; `.bdCover`), Liste = „Inhalt“ mit Seitenzahlen, jeder fünfte Eintrag
    als großer Aufmacher (`html.bdList`), Rezept mit Untertitel als Zitat `.bdQuote`.
  - **Serien-Skins neu (Dez. 2026, Besitzer: „zu wenig wie die Serie, wirkt billig/gebastelt“; frei interpretiert, keine Vorlagen ansehen):**
    `PURE` in `skins.js` schaltet für Nordwall, Zauberschule, Jahr 3000, Zwei Städte, Insel, Akte, Brigade alle alten Spielereien ab (Szenen,
    Welt-Uhren, `worldHome`, Aufkleber, Bons, Kryo-Kammer …; die Timer-Karte `homeTimer()` gilt dort wieder). Jeder hat einen gemalten
    Vollbild-Kopf auf der Startseite (`.cxHero` in `<skin>.js`: unbewegte Ebenen einmal je Größe auf eine Leinwand gemalt, darüber Bewegung
    wie Schnee/Kerzen/Feuer, Parallaxe beim Scrollen, Titel „Tobis / Kochbuch“ + Linie + Datum, unten Sprung zu „Heute“). Die CSS-Dateien sind
    neu und folgen einem Muster (Tokens, ruhige Karten mit Haarlinie, Heute-Karte groß mit Titel auf dem Foto, Rezeptfoto über die Breite);
    erzeugt mit dem Python-Baukasten `tools/skin_cx.py` (`build(skin, werte, extra, vorspann)`). Nordwall = Eismauer im
    Mondlicht, Burg mit Feuern, Nadelwald, Schnee; Schiefer, Cinzel-Versalien, Blutrot nur für Kochen/aktiven Reiter. Zauberschule = Schloss
    mit erleuchteten Fenstern über dem See, Spiegelungen, schwebende Kerzen; Mitternachtsblau, Gold, Weinrot, IM Fell mit Goldschimmer.
    Jahr 3000 = Zukunftsstadt in der Dämmerung (Ringplanet, Kuppeltürme mit Rundfenstern und Konturen, Röhrenbahnen mit Kapseln, fliegende
    Autos mit Lichtspur); Nachtblau, Mint, Orange, Righteous. Zwei Städte = oben goldene Art-déco-Türme im Abendlicht mit Luftschiff und
    schwebendem blauem Kristall, unten Unterstadt in grünem Dunst mit Rohren, Rauch, pinken/türkisen Leuchtzeichen; Josefin-Versalien, Gold.
    Insel = Sonnenuntergang über dem Meer, Palmen mit feinen Wedeln, Flugzeugwrack am Strand, Lagerfeuer, Glühwürmchen, glitzerndes Wasser;
    Fraunces weit gesperrt (Titel taucht unscharf auf), Glut-Orange. Akte = Sturmnacht: Wolken, schräger Regen, Wetterleuchten, Leuchtturm
    mit streichendem Kegel, langes Gebäude auf der Klippe; Schreibmaschine, Rostrot. Brigade (hell) = Küchenpass aus gebürstetem Edelstahl,
    Wärmelampen mit warmem Licht, Bonschiene, Teller mit Dampf; Archivo kräftig, „Tobis“ auf blauem Malerband, Schürzenblau.
    **Dritte Fassung (überholt durch die vierte unten; Besitzer: „gezeichnete Teile wie Teller, Lampen, Zettel wirken billig“):** Der Kopf war ein Stimmungsfoto
    (`assets/skins/fotos/<skin>.jpg`, frei lizenziert von Wikimedia Commons, Nachweis klein im Bild `.cxCredit` und in `fotos/quellen.txt`),
    gemeinsam aufgebaut von `assets/skins/cx-hero.js` (`KOCHBUCH_CX(api, {skin, img, pos, down, credit, fx})`: Foto mit langsamem Heranfahren und
    Parallaxe, darüber nur Licht-Teilchen `fx` = snow/rain/motes/steam/haze und die Schrift). Fotos: Nordwall Gletscher-Eiswand (abgedunkelt) +
    Schnee, Zauberschule Schloss Hohenschwangau im Abendrot + Lichter, Jahr 3000 Pudong bei Nacht, Zwei Städte Neonschilder + Dunst, Insel Palme im
    Sonnenuntergang + Glühwürmchen, Akte Leuchtturm im Sturm + Regen/Wetterleuchten, Brigade echte Restaurantküche + Dampf. Gemalte Szenen sind raus.
    Die älteren Angaben zu diesen sieben Skins (unten und im Absatz „Mehr Charakter“) gelten nicht mehr.
    **Vierte Fassung (Besitzer: „Fotos haben nichts mit den Serien zu tun; soll hochwertig und erkennbar sein, aus welchem Universum“):**
    die Köpfe werden einer nach dem anderen echte 3D-Szenen (`assets/skins/<skin>-3d.js`, Three.js, `KOCHBUCH_CX(api, {scene})`;
    Vertrag `create(canvas)` → `{resize, render(t, dt, still, {scroll, px, py, near}), dispose}`; ohne Grafikkarte dunkler Verlauf
    `.cxPoster` mit den 2D-Teilchen). **Nordwall:** Pergament-Landkarte, darüber eine Messing-Armillarsphäre mit glühendem Kern,
    Türme aus Zahnrädern wachsen aus der Karte und versinken wieder, 3D-Schnee; Scrollen senkt die Kamera.
    **Nordwall, sechste Fassung (Dez. 2026, Besitzer: „Serien-Skins sehen billig aus – mit Blender hochwertiger“):** Ursache war der Schleier – die dunkle
    3D-Szene lag unter 90 % Pergament und wurde zum Fleck. Jetzt ist die Szene selbst Pergament (`scene.background`/Nebel `#E2D3B2`, Karte in den vier Tinten),
    der Schleier liegt nur noch weich hinter Kopfzeile, Hauptstadt und unteren Links. Modelle aus Blender (`tools/blender/nordwall.py` → Bergfried, Rundturm,
    Torhaus, Zahnräder mit Speichen, Armillarsphäre mit Teilstrichen, Eismauer), danach `gltf-transform weld` + `quantize` (KHR_mesh_quantization, ohne
    Decoder; 416 KB; meshopt bräuchte `wasm-unsafe-eval` in der CSP). Burgen wachsen nacheinander auf drehenden Zahnrädern aus der Karte; Orte je Format
    (`SITES.port/land/head` in nordwall-3d.js, die Mitte bleibt für das Gericht frei). Prüfen mit Playwright + SwiftShader und `kochbuch.ui.cineForce = "1"`
    (der Wert ist der rohe String `1`, nicht JSON).
    **Nordwall, fünfte Fassung (Dez. 2026, Richtung D2 „Karte des Reichs“ aus `bencium-innovative-ux-designer`, vom Besitzer festgelegt;
    `docs/skins/nordwall-d2.md`, letzter Block in `nordwall.css`):** Pergament `#E2D3B2` statt Schiefer, vier Tinten (Text, Rot = Gerichte/Aktives,
    Waldgrün = Kategorien, Meerblau = Zahlen/Daten), Cinzel weit gesperrt + Garamond kursiv. Startseite = Landkarte aus Schrift (`.nwMap` in
    `nordwall.js`): Norden oben, vier größte Kategorien an den Himmelsrichtungen (`#homeCatCount` in `home.html`), Gericht des Tages als Hauptstadt
    in der Mitte; die 3D-Karte liegt unter einem Pergament-Schleier dahinter. Keine Kartenflächen/Rahmen. Kochmodus ebenfalls auf Pergament (Besitzer: „Kochmodi nicht vergessen“): Schritt in Tinte, Zeiten Meerblau kursiv, Gruppen Waldgrün gesperrt, Weiter/Haken Rot.
    **Zauberschule, fünfte Fassung (Dez. 2026, Richtung C „Sternendecke“, `docs/skins/zauberschule-c.md`, letzter Block in `zauberschule.css`):**
    Nachtblau `#0D1530`, nur Kerzenweiß `#E9DDB8` + Gold `#C9A94A`, Fraunces 300 weich + Jost gesperrt; Startseite = goldene „Sterne“ (`.zsSky`:
    Name, Datum, Kategorien, Zeit, Links) um das Gericht des Tages; 3D-Halle unter Schleier; Kochmodus ohne Karten, Weiter golden.
    **Brandbrief (neuer Skin, Dez. 2026, Entwurf I der Zauberschule-Runde, `docs/skins/brandbrief.md`, `brandbrief.css/.js`):** Signalrot
    `#E2473A`, eine Schriftfarbe `#120606`, Archivo schmal 800 versal; Startseite `.bbrHero` mit riesigem Tagesgericht, das aus dem Bild läuft;
    schwarze Linien statt Karten, Aktives schwarz mit roter Schrift; in `PURE` und `FX_JS`, kein Logo.
    **Jahr 3000, sechste Fassung (Dez. 2026, Blender):** statt Comic-Dämmerung unter 95-%-Schleier eine Googie-Stadt bei Tageslicht in den Tinten des
    Skins auf eigener Bühne (wie Brigade: `.j3Today` rückt nach unten, View-Offset): Nadelturm mit Untertasse, Kuppelhalle mit Orbitring, Scheibenturm,
    Diner mit Bumerang-Dach und Stern, Rakete, Röhrenbahn (TubeGeometry) mit Kapseln, Blasenautos mit Flossen, Ringplanet (`tools/blender/jahr3000.py`, 222 KB).
    **Jahr 3000, fünfte Fassung (Dez. 2026, Richtung D „Fünfziger-Zukunft“, `docs/skins/jahr3000-d.md`, letzter Block in `jahr3000.css`):**
    Creme `#FBEBD1`, vier Tinten (Tinte, Orange `#C04A28` = Beschriftungen/Aktives, Petrol `#1F7068` = Zahlen, Lila `#6B5CA5` = Kategorien),
    Jost 800 versal + Pacifico; Startseite `.j3Block` mit großen Kategorie-Zahlen; 3D-Stadt unter Creme-Schleier; keine Comic-Umrisse mehr.
    **Zwei Städte, fünfte Fassung (Dez. 2026, Richtung A „Oben und unten“, `docs/skins/zweistaedte-a.md`, letzter Block in `zweistaedte.css`):**
    `#14110E`, oben Gold Josefin gesperrt + Garamond kursiv, unten Permanent Marker Pink/Türkis; Startseite `.zwPage` (oben Gericht, unten
    Kategorien); 3D-Szene unter dunklem Schleier; keine Art-déco-Ecken/Sechsecke mehr; Kochmodus dunkel, Weiter Pink.
    **Fotoechte Köpfe (Dez. 2026, siebte Fassung, Besitzer: „sehen alle noch so Fake aus – so realistisch wie möglich“):** Akte, Zauberschule, Insel
    zeigen echte 360°-Fotos von Poly Haven (CC0, `assets/skins/pano/quellen.txt`), offline zugeschnitten und gefärbt mit `tools/pano.sh` (scharfer Ausschnitt
    `<skin>.jpg` ~0,4–0,7 MB + ganze Kugel klein `<skin>-rund.jpg`). Gemeinsamer Baustein `assets/skins/cx-pano.js`: `pano()` (Ausschnitt als Kugelstück,
    Richtung wie three.js-Equirect), `aim()` (Kamera steht im Ursprung und dreht nur – keine Parallaxe-Fehler), `stage()` (Bühne wie bisher), `ground()`/
    `models()` für echte Modelle auf dem Fotoboden (`env: true` = Licht aus dem Foto). Echte Scans mit Foto-Texturen (`tools/ph-model.sh`: 512er-WebP,
    quantisiert) als `models/ph-*.glb`. CSP: `connect-src 'self' blob:` (GLTFLoader holt eingebettete Texturen per fetch). Insel = Strand mit Dschungel-
    Landzunge bei Sonnenaufgang + zwei Koffer, Militärkiste, Machete mit Schatten; Akte = Felsküste mit Leuchtturm, kalt gefärbt + kreisendes Leuchtfeuer
    (zwei gekreuzte weiche Fächer), Regen, Wetterleuchten (Foto hellt auf); Zauberschule = gotischer Kreuzgang bei Nacht + 64 schwebende Kerzen.
    Brigade behält den Blender-Pass, aber mit echten Fliesen-Texturen (`pano/brigade-fliese-*.jpg`), Licht aus einem echten Fotostudio-Panorama
    (`brigade-licht.jpg`) und eingescannten Stücken (Emailletopf mit Dampf, Messingtopf, Messingpfanne, Holzbrett mit Limetten). Nordwall bleibt die
    Pergament-Karte (Design), Messing spiegelt jetzt das Kreuzgang-Foto; echte Requisiten auf der Karte verdeckten Beschriftungen – verworfen.
    **Akte, achte Fassung (Dez. 2026, Cycles-Render wie die Insel):** `tools/blender/akte_render.py <assets> <out.png> 2400 1350 128` (~13 Min): Felseninsel aus den
    Scans „Coastal Cliff 01/04“ (× 2,5), Hochebene, Backstein-Anstalt mit Mittelturm und wenigen erleuchteten Fenstern, Leuchtturm mit Lichtkegel (leuchtendes Volumen),
    schwere See (Ozean-Modifikator), Gischt, Regen als Striche, Dunst; Himmel „Kloppenheim 07“ (8K) dunkel/kalt gefärbt (Poly Haven hat keinen echten Sturmhimmel).
    Im Skin läuft der 2D-Regen (`fx: "rain"`) weiter über dem Bild. akte-3d.js und `pano/akte*` sind entfernt. Regler: `AKTE_EXP`, `AKTE_RAIN`, `AKTE_FILL`, `AKTE_BORDER`.
    **Zauberschule, achte Fassung (Dez. 2026, Cycles-Render):** `tools/blender/zauberschule_render.py` (~40 Min bei 160 Samples, viele Kerzen + Dunst): Halle 26 × 70 m,
    Sternendecke (Welt-Shader: Voronoi-Sterne + Schleierwolken), 420 schwebende Kerzen (Wachs mit Subsurface, Flammen als Emission), Spitzbogenfenster und Rosette
    mit Bleiglas (Voronoi), vier Tafeln + hoher Tisch mit Scans (Kelche, Teller, Krug, Äpfel, Granatäpfel, Leuchter). zauberschule-3d.js, cx-pano.js, stained-glass.js,
    zauberschule-glass.js, `models/zauberschule.glb` und `pano/zauberschule.jpg` entfernt (`pano/zauberschule-rund.jpg` bleibt – Nordwall-Licht).
    **Bewegte Köpfe (Dez. 2026, Besitzer: „Bekommt man das Bild nicht animiert?“ – „Jo“ für alle sechs):** über dem Standbild läuft eine nahtlose Schleife
    `assets/skins/render/<skin>.webm` (AV1) bzw. `.mp4` (H.264), `KOCHBUCH_CX(api, { render, video })` → `renderVideo()` in cx-hero.js: erst sichtbar, wenn sie läuft
    (`.cxVid.on`, gleiche Stelle der Heranfahrt wie das Bild), hält an, wenn der Kopf nicht zu sehen/die App im Hintergrund ist; nicht bei „Bewegung reduzieren“/
    Datensparmodus; nur Startseite. Der Service Worker lässt `.mp4/.webm` durch (Safari holt Videos in Teilen, v208). Bewegung je Skin (Umgebungsvariable
    `<PRÄFIX>_ANIM` = Einzelbilder, `_FROM`/`_TO` = Teilstück): Insel Wellen + Wind in den Kronen (Schleife per Überblenden), Akte Strahl einmal herum + zwei
    überblendete Meere (nahtlos), Jahr 3000 Kapseln rücken einen Abstand weiter + Autos fliegen Runden, Zwei Städte Kristall/Ringe drehen, Smog im Kreis, 7 Schilder
    flackern, Brigade Dampf aus zwei versetzten Rauschschichten, Zauberschule jede Kerze schwebt (Geometry Nodes je Insel) + Flammen flackern.
    **Gerendert wird in GitHub Actions** (`.github/workflows/skin-anim.yml`, kostenlos fürs öffentliche Repo): eine Änderung an `tools/blender/anim-jobs.json` auf einem
    `claude/`-Zweig verteilt die Bilder auf bis zu 20 Rechner (Assets aus Poly Haven nach `tools/blender/assets.json` über `fetch_assets.py`, zwischengespeichert),
    `make_loop.sh` baut die Schleifen, der Workflow legt sie auf den Zweig. Im Cloud-Container geht das nicht: der wird abgeschaltet, wenn niemand arbeitet, und
    nimmt laufende Renders mit. `"only": ["akte"]` in anim-jobs.json rendert nur diese Skins neu. Die Artefakte (Einzelbilder) sind von hier aus
    nicht abrufbar (Blob-Speicher gesperrt). **Standbild = erstes Bild der Schleife** (sonst springt es beim Einblenden): Akte und Jahr 3000 sind darum mit
    `<PRÄFIX>_ANIM=n _FROM=1 _TO=1` neu gerendert (Akte jetzt ohne eingerechneten Regen, der 2D-Regen liegt drüber), Render-Bilder `?v=3`. `make_loop.sh`: bei
    Zwischenbildern (12 → 24/s) hängt es die ersten zwei Bilder hinten an und schneidet danach ab, sonst passt die Naht nicht (minterpolate braucht Vorlauf).
    **Render-Bilder im Hochformat:** `sizes="(orientation: portrait) 180vh, 100vw"` in `renderPic()` – sonst wählte das Handy die 1200er-Fassung und das gezoomte Bild war weich.
    **Brigade, achte Fassung (Dez. 2026, Cycles-Render):** `tools/blender/brigade_render.py` (~29 Min): Pass aus gebürstetem Edelstahl (Rauheit längs gestreckt, Anisotropie),
    Bonschiene mit Bons (erzeugte Bilder: Kopfzeile, Striche statt Schrift), Wärmelampen „Hanging Industrial Lamp“ + Spots, Linie mit Töpfen und Dampf vor Metro-Fliesen,
    Tellerstapel, Quetschflaschen, vorn Brett mit Zitrone/Limette/Ingwer, Deli-Becher mit blauem Malerband; 2D-Dampf (`fx: "steam"`) darüber. brigade-3d.js,
    `models/brigade.glb`, `models/ph-*.glb` und `pano/brigade-*` entfernt.
    **Jahr 3000, achte Fassung (Dez. 2026, Cycles-Render im Cartoon-Stil):** `tools/blender/jahr3000_render.py` (~2 Min): jede Fläche flach in drei harten Stufen
    (Normale · Lichtrichtung → Farbrampe → Emission, `cel()`), schwarze Konturen per Freestyle, Bullaugen als **ein** Netz (Einzelobjekte per bpy.ops werden quadratisch
    langsam), Türme mit Untertassen/Kugeln/Ringen/Spitzen, niedrige Kuppelbauten, Röhrenbahnen mit Kapseln, fliegende Autos, Comic-Wolken. jahr3000-3d.js und
    `models/jahr3000.glb` entfernt.
    **Zwei Städte, achte Fassung (Dez. 2026, Cycles-Render im gemalten Stil):** `tools/blender/zweistaedte_render.py` (~35 Min): Häuserschlucht der Unterstadt (gestapelte
    Etagen, Balkone, warme/dunkle Fenster), Rohre quer und an den Wänden, durchhängende Kabel, 30 Neonschilder ohne Schrift (Ring/Balken/Raute) mit Punktlichtern,
    Laternen, petrolfarbener Smog (Volumen, unten dicht) + Leuchten von unten; oben goldene Türme, Bogenbrücke, Kristall in Messingringen. Gemalt: `painted()` (Pinselstrich-
    Lärm in zwei Tönen, konstante Farbrampe) + Compositor-Kuwahara (anisotrop). zweistaedte-3d.js und cx-paint.js entfernt.
    **Damit sind alle sechs Serien-Köpfe außer Nordwall vorab gerenderte Bilder** (`assets/skins/render/<skin>*`, `KOCHBUCH_CX(api, { render })`); Live-3D nur noch Nordwall.
    **Die Insel, achte Fassung (Dez. 2026, Besitzer: „Fotos mit Effekten sind komisch“, Live-3D „sieht aus wie Roblox – wie GTA 6 von der Optik“):**
    Kopfbild ist ein **vorab gerenderter Cycles-Render** statt Live-3D: `tools/blender/insel_render.py <assets> <out.png> 2400 1350 160` (Blender 4.2 in der
    venv, CPU, OIDN, ~15 Min). Licht/Himmel = Poly-Haven-HDRI „Belfast Sunset (pure sky)“ (Weltdrehung 246,4° → Sonne vor der Kamera, ~29° rechts; per
    Probe-Render ermittelt), Sand = „Aerial Beach 01“ (Luftbild: Kachel ≈ 30 m, sonst Flecken) + „Damp Beach Sand“ am Saum, Blender-Ozean (beginnt erst
    hinter der Wasserlinie, sonst stechen Wellenkämme durch den Strand), Schaumsaum, Kokospalmen aus Geometrie (Besitzer: „Bäume sehen weird aus“ → neu: Stamm mit UV und Rinde „Palm Tree Bark“, S-Kurve, Fuß verdickt; Krone als Spirale mit ~20 Wedeln, je ~70 V-gefalzten Fiedern pro Seite, die nach Länge durchhängen, braune Spitzen/Lücken, 2–3 vertrocknete Wedel; durchscheinend im Gegenlicht), Unterholz = Scans Farn/Calathea/Pachira; **alle Texturen 4K, Himmel 8K** (Besitzer),
    junge Palmen am Saum. **Wrack und Strand neu (Besitzer: „Qualität an die Bäume anpassen“):** Rumpf als eigenes Netz mit UV, Lackierung/Blechstöße/Nietreihen/
    Türen/Schmutzfahnen als erzeugte 8K-Bilder (numpy, `to_image()`), Mikro-Oberfläche „Blue Metal Plate“, abgeplatzter Lack, Fenster mit Gummirahmen (manche zerbrochen),
    Abrisskante mit aufgebogenem Blech, Isolierung, Spanten, Stringern, Kabinenboden, Sitzen, Kabeln; Tragfläche mit NACA-2412-Profil und Holmstümpfen, Triebwerk mit
    Fan-Schaufeln/Spinner/Rußdüse (keine Airline-Namen/Logos). Strand mit echter Verschiebung (`feature_set = EXPERIMENTAL`, adaptive Unterteilung):
    „Coast Sand 01“ + Rippel „Aerial Sand“, nass „Damp Beach Sand 02“ mit Pfützen, angewehter Sand um die Teile (`mound()`), Treibgut an der Flutlinie
    („Sand Rocks Small“ bringt eine Bodenscheibe mit – nicht nehmen). Neuere Poly-Haven-.blend-Dateien lädt bpy 4.2 nicht – dann die glTF-Fassung (`dlg`).
    Prüfausschnitt: `INSEL_BORDER=x0,x1,y0,y1`. Koffer/Kiste als Scans. Der Felsen-Scan „Coast Rocks“ bringt 150 m Küste mit eigenem Boden mit – nicht verwenden. Ausgabe als AVIF 1200/2400 + JPG in
    `assets/skins/render/` (Quellen dort), `KOCHBUCH_CX(api, { render: "insel", rpos })` bzw. `KOCHBUCH_CX_HEAD` (cx-hero.js `renderPic()`).
    insel-3d.js, `pano/insel*` und die Insel-Scans sind entfernt.
    **Jahr 3000, siebte Fassung (Besitzer: „ist Futurama – muss nach der Serie aussehen“):** Cartoon statt Foto: `MeshToonMaterial` mit 3 harten
    Stufen (`steps`), Konturen aus eigenem Schritt (Szene in ein Ziel mit Tiefentextur, Shader `ink`: Kanten aus Tiefe = Umriss, aus Helligkeit = Knicke),
    knallblauer Himmel, Comic-Wolken, Skyline aus 46 Türmen (Kuppel/Kugel/Scheibe/Antenne/Ring) hinter den Blender-Bauten. Keine Figuren/Logos/Schriften.
    **Zwei Städte, siebte Fassung (Besitzer: „ist Arcane – nicht einfach ein Farbfilter drüber“; ein Malfilter über einem Foto wurde abgelehnt):**
    eigene Szene ohne Foto/Modelldatei, Blick aus der Unterstadt nach oben: Häuserschlucht aus gestapelten Bauten (Fenster warm/dunkel, Balkone, Fallrohre,
    Dächer), Rohre und durchhängende Kabel über der Gasse, Neonschilder ohne Schrift (Ring/Balken/Raute, Pink/Türkis/Orange, manche flackern), Laternen,
    türkiser Dunst, oben goldene Stadt (Türme Creme/Gold mit Kuppel/Spitze, Bogenbrücke, Lichtstrahlen), Kristall in Messingringen, Staub. Malstil im
    Material: `painted()` erzeugt Pinselstrich-Texturen je Farbe. Scrollen hebt den Blick. Schleier nur oben/unten (letzter Block in `zweistaedte.css`). `redraw` (cx-hero.js → `opts.redraw`): nach dem Laden von Fotos/Modellen
    neu zeichnen, sonst bleibt die Szene bei „Bewegung reduzieren“ leer. Vorschaubilder: `WAIT=16000 node tools/skin-previews.js …`.
    Aufnahmen prüfen: Playwright + SwiftShader, `cineForce`.
    **Die Insel, fünfte Fassung (Dez. 2026, Richtung F2 „Funkspruch“ + Countdown aus C2, `docs/skins/insel-f2.md`, letzter Block in `insel.css`):**
    `#07100C`, Funk-Grau in Stufen, Share Tech Mono versal; Name des Tagesgerichts mit schwächer werdenden Echos (aria-hidden); alles mit Zeit in
    Bernstein `#FFB547` (Startseite `.isRadio`: Kochdauer als riesiger VT323-Countdown, `clock()` in `insel.js`); Kochmodus dunkel, Weiter Bernstein.
    **Akte = Shutter-Island-Welt (nicht Akte X!), fünfte Fassung (Dez. 2026, Richtung D „Lichtkegel“, `docs/skins/akte-d.md`, letzter Block in `akte.css`):**
    Sturmnacht `#0F151B`, Graublau `#7E8C99` + Leuchtgelb `#F3E9C6`, Jost; Startseite `.akBeam` mit treppenartig eingerückten Zeilen wie ein
    streichender Leuchtturmstrahl; 3D-Insel im Sturm unter dunklem Schleier; keine Mappen/Sofortbilder/Stempel mehr; Kochmodus Weiter hell.
    **Brigade, sechste Fassung (Dez. 2026, Blender):** der Pass hat oben eine eigene Bühne ohne Schleier (`.bgToday` rückt um `min(46svh, 400px)` nach unten,
    `brigade-3d.js` legt die Bühne per `camera.setViewOffset` in den oberen Teil der hohen Leinwand). Physikalisch gerendert statt Cel-Shading: gebürsteter
    Edelstahl (Rauheitskarte), glasierte Metro-Fliesen, Wärmelampen mit glühender Birne, Bons mit echten Fotos und Malerband, Deli-Becher mit beschrifteten
    Malerband-Etiketten auf der Ablage, Teller, Suppentopf mit Dampf, Kupferpfanne, Kochmesser, Quetschflaschen (`tools/blender/brigade.py` → 224 KB).
    **Quantisierte Modelle:** Größe/Versatz stecken in der Transformation des Teils – Klone immer in eine eigene Gruppe legen und nur die Gruppe bewegen
    (`skin()` in den `*-3d.js`), sonst stimmen Größe und Lage nicht.
    **Brigade (The-Bear-Welt), fünfte Fassung (Dez. 2026, Mischung M3 aus I/H/D/E, `docs/skins/brigade-m3.md`, letzter Block in `brigade.css`):**
    hell `#ECEEEF`, Tinte, Schürzenblau `#2E62A8` gesperrt, Rot `#B3261E` in Courier; Startseite `.bgMenu` als ruhige Karte mit Tafelzeilen;
    3D-Pass unter hellem Schleier; keine Bons/Perforation/Malerband mehr; Kochmodus hell, Weiter blau. Damit sind alle sieben Serien-Skins neu.
    **Bildband, dritte Fassung (Dez. 2026, Entwurf E „Spaltensatz“, `docs/skins/bildband-e.md`, letzter Block in `bildband.css`):** Heftseite –
    Fraunces 800 eng für Großes, Lesetext in Spalten, Etiketten Inter in Erdton (keine Versalien mehr); Startseite `.bdSpread` (Titel, Foto,
    Spalten mit Untertitel/Zeit/Kategorien) statt Titelblatt; Liste zwei Spalten, jeder fünfte breit; Kochmodus Creme, Weiter Erdton.
    **Blauraum, dritte Fassung (Dez. 2026, Entwurf J „Dünn und fett“, `docs/skins/blauraum-j.md`, letzter Block in `blauraum.css`):** Host
    Grotesk 200 und 800 im selben Satz; nach dem 3D-Raum `.blJ` (Gericht des Tages als Satz, Kategorien „**Name** Zahl“); Rezeptseite Name +
    Untertitel als ein Satz; Kochmodus blau, Schritt dünn, Zeiten/Mengen fett, Weiter weiß.
    **Bilderbuch, dritte Fassung (Dez. 2026, Entwurf B „Farbwechsel“, `docs/skins/bilderbuch-b.md`, letzter Block in `wortwelt.css`):** dunkel,
    Buchfarben nur als Schriftfarbe (`--pw`, `WORD`), Handschrift für Großes; nach dem 3D-Buch `.wwB` (Gericht + Kategorien je in eigener Farbe);
    Karten dunkel ohne Farbfläche und ohne Schräglage; Kochmodus dunkel, Überschriften in Handschrift, Weiter rosa.
    **Tiefsee, dritte Fassung (Dez. 2026, Entwurf I „Abtauchen“, `docs/skins/tiefsee-i.md`, letzter Block in `tiefsee.css`):** fünf
    Tiefenstufen `tsD0`–`tsD4` (je tiefer, desto dunkler); nach dem stehenden Raum `.tsI` (Gericht + Kategorien in Bebas); Kochmodus Lavendel,
    Mono-Beschriftungen, Weiter Tinte.
    **Formlabor, dritte Fassung (Dez. 2026, Entwurf I „Steckbrief“, `docs/skins/formlabor-i.md`, letzter Block in `formlabor.css`):**
    Datenblatt-Raster „[ Etikett ] Wert“; nach dem 3D-Kopf `.flSheet` (`sheet()`) statt Kategorienliste/Wort-für-Wort-Text; Rezept-Steckbrief
    im selben Raster; Kochmodus Creme, Beschriftungen in Klammern, Zeiten lavendel, Weiter braun.
    **Glasklar, dritte Fassung (Dez. 2026, Entwurf I „Graustufen“, `docs/skins/glasklar-i.md`, letzter Block in `glasklar.css`):** kein
    Eisblau mehr, nur Weiß + drei Grautöne; Startseite nach „(01) Heute“ `.gkCats` „(02) Kategorien“, „(03) Alle Rezepte“; Kochmodus schwarz, Weiter weiß.
    **Galerie, vierte Fassung (Dez. 2026, Entwurf A „Museumsschild“, `docs/skins/galerie-a.md`, letzter Block in `galerie.css`):** Schild
    aus reiner Schrift `.gaShield` (Werk des Tages + „Die Sammlung“) nach dem Kapitel „Heute“; Rezeptschild ohne Fläche; Kochmodus ohne Karten.
    Damit hat die Skill-Runde alle Skins durch.
    **Farbenlehre (neuer Skin, Dez. 2026, Farben aus Sanzo Wadas „A Dictionary of Color Combinations“, Kombination 190; Entwurf C,
    `docs/skins/farbenlehre.md`, `farbenlehre.css/.js`):** Elfenbein `#EBD3A2`, Schwarz, Englischrot abgedunkelt `#A4441A` nur für große Schrift;
    Fraunces 800 + Inter; Startseite `.fbHero`; Aktives schwarz; in `PURE` und `FX_JS`.
    **Bordeaux (neuer Skin, Dez. 2026, nach einem Bildschirmvideo einer Restaurant-Seite, `docs/skins/bordeaux.md`, `bordeaux.css/.js`):**
    Weinrot `#5A1520`, Creme `#F3EADB`, Fraunces 300 versal + Garamond kursiv; Startseite `.boHome`. Rezeptseite mit Scroll-Sequenz `.boSeq`
    (Teller als elliptischer Ausschnitt des Fotos zoomt, Grund wird Creme, „Zutaten-Ballett“ mit Haarlinien, „Dein Tisch wartet.“ + Kochen) –
    für alle Rezepte mit Eintrag in `CUT` (Lage der Schale je Foto von Hand in Prozent; **bei neuen Rezepten ergänzen**, sonst normales Foto);
    Titel wird verkleinert, bis jedes Wort passt; Zutaten-Beschriftungen nach echter Höhe verteilt; bei „Bewegung reduzieren“ keine Sequenz.
    Retro, Terminal, Diner, Bauhaus und Boxengasse bleiben in dieser Runde unverändert (Wunsch des Besitzers).
    Reihenfolge der Skill-Runden: ein Skin nach dem anderen (Wunsch des Besitzers), Arbeitsstand der Entwürfe nicht im Repo.
    **Zauberschule:** hohe Halle mit Sternenhimmel als Decke, ~260 schwebende Kerzen, vier lange Tafeln mit goldenen Kelchen und
    Tellern, Spitzbogenfenster, Rosette am Ende; die Kamera gleitet durch die Halle, Scrollen hebt den Blick zur Decke.
    **Jahr 3000:** Zukunftsstadt im Comic-Stil (Toon-Schattierung, schwarze Umrisse über Rückseiten-Hülle) in der Dämmerung: Türme mit
    Untertassen, Kugeln und Ringen, runde Fenster, gläserne Röhrenbahnen mit Kapseln, fliegende Autos mit Lichtspur, Ringplanet.
    **Zwei Städte:** blauer Kristall in drei Messing-Gyroskopringen mit Zahnkranz, Funken, pinke Farbspritzer; oben goldene Art-déco-Türme
    und Bögen, unten dunkle Unterstadt mit Rohren, Leuchtschildern und grünem Dunst; Scrollen sinkt hinab.
    **Insel:** Strand bei Sonnenuntergang mit Rumpf eines abgestürzten Flugzeugs (Fensterreihe, gezackte Abrisskante, Tragfläche,
    Triebwerk), Trümmer und Koffer, Palmen im Wind, Lagerfeuer mit Funken, bewegtes Meer mit Brandungssaum, dunkler Dschungel;
    der Titel schwebt beim Öffnen aus der Tiefe heran (`inRise`, nur transform/opacity).
    **Akte:** Anfahrt übers Meer auf eine Felseninsel im Sturm: langes Backsteingebäude mit Turm und wenigen erleuchteten Fenstern,
    Zaun am Klippenrand, Leuchtturm mit zwei streichenden Lichtkegeln, schräger Regen, Wetterleuchten, schwere Dünung, Kamera schaukelt.
    **Brigade:** Edelstahl-Pass vor weißen Metro-Fliesen, Wärmelampen, an der Bonschiene hängen die echten Rezeptfotos (unverändert,
    nur zugeschnitten) als Bestellungen mit blauem Malerband und Namen, rutschen langsam weiter; Dampf. Der Ordner `fotos/` ist entfernt.
    **Unterseiten (Dez. 2026, Besitzer: „nur die Startseite ist individuell“):** Auf allen anderen Feld-Seiten liegt ein Ausschnitt der 3D-Szene
    hinter dem Seitentitel (`KOCHBUCH_CX_HEAD()` in `cx-hero.js`, Option `compact`, Abschnitt 25 in `styles.css`). Jede Welt hat am Ende ihrer
    CSS einen Block „Unterseiten mit eigener Bildsprache“ für Rezeptkarten, Zutaten (`#ingredientsGroup`), Einkaufsliste (`.listGroup.compactList`),
    Wochenplan (`.planDayCard`), Kategorien, Schritte, Umschalter und Kochmodus: Nordwall = Pergament + doppelter Messingrahmen, römische
    Nummern; Zauberschule = Spitzbogen-Fotos mit Goldrand, Sternenhimmel, Stern als Haken; Jahr 3000 = Comic (3 px Umriss, harter Schatten,
    Pastellflächen); Zwei Städte = abgeschrägte Art-déco-Ecken in Gold, Sechseck-Ziffern, pinkes Neon für Erledigtes; Insel = Sofortbilder
    (leicht gedreht), Dämmerungs-Tafeln mit Glutkante; Akte = Aktenmappen mit Reiter „AKTE 01“, Papier mit rotem Rand, „§ 1“, Stempel „HEUTE“;
    Brigade = Bons mit Perforation (`mask`), Titel auf blauem Malerband, Mengen in Monospace. **Keine mehrfachen Innen-Schatten mit Unschärfe
    auf vielen Elementen** (zeichnete in Chromium Teile der Seite nicht mehr) – doppelte Rahmen mit `border` + `outline`/`outline-offset`.
    3D-Szenen mit wenigen Lichtern (höchstens drei Punkt-/Spotlichter).
  - **Hochwertigere 3D-Köpfe (Dez. 2026, Wunsch des Besitzers: „die Film-/Serien-Skins mit den passenden Werkzeugen hochwertiger“):**
    Modelle aus **Blender ohne Bildschirm** (`pip install bpy==4.2.0` in einer eigenen venv, ~500 MB, nicht ins Repo), Skript je Skin in
    `tools/blender/<skin>.py` → `assets/skins/models/<skin>.glb` (ohne Texturen, Stein/Holz bekommen im Browser Canvas-Texturen; Teile mit mehreren
    Materialien kommen als Gruppe, `take()` in `<skin>-3d.js` fasst sie mit `mergeGeometries` zusammen). Die Szene startet mit einfachen Formen und
    tauscht sie nach dem Laden (`GLTFLoader`). **Nachbearbeitung** `assets/skins/cx-post.js` (`makePost()`: Bloom in halber Auflösung, Farbstimmung,
    Vignette, Korn, OutputPass; nach Lemo-Opuscar `core/three/post.js`, MIT; ohne WebGL2 normales Rendern). Three.js-Zusätze r170 liegen flach in
    `assets/vendor/three/` (Importe auf `./three.module.min.js` umgeschrieben). Poly-Haven-HDRIs sind im Netzwerk gesperrt → `RoomEnvironment`.
    Testen im headless Chromium nur mit `kochbuch.ui.cineForce = "1"` (sonst Poster). **Zauberschule** zuerst: Kerzen mit Wachstropfen, Kelche,
    Teller, Maßwerk-Fenster, Bündelpfeiler, Tafeln/Bänke; Schleier nur oben/unten + Schatten hinter dem Gericht des Tages, Titel passt in die Breite
    (`hyphens:auto`). **Bleiglas** (zweite Runde, Besitzer: „Mach besser, nutze die Repos“): Lanzettfenster und Rosette als Canvas-Texturen aus dem
    Glasmaler-Kern von Lemo-Opuscar (`assets/skins/stained-glass.js` = deren `styles/stained-glass/demo/glass.js`, MIT, mit Herkunft im Kopf;
    Motive in `zauberschule-glass.js`: Voronoi-Mosaik, Rundbilder mit Stern/Kelch, Windeisen), Mondlicht-Strahlen (additive Flächen), Flamme als Tropfen
    über dem Docht. Blender-Skript wendet vor dem Export die Lage an (`transform_apply`), sonst sitzen die Teile im Browser verschoben.
    Die übrigen sechs folgen einzeln; passende Lemo-Opuscar-Stile als Werkzeugkiste: art-deco (Zwei Städte), scifi-toon/midcentury-toon (Jahr 3000),
    lowpoly-island (Insel), dark-documentary/silent-film (Akte), engraving/map-explainer (Nordwall), precise-mechanism/white-model (Brigade).
  - **Brigade** ist hell (Edelstahl) mit Schürzenblau `#2E62A8`; ein dunkler Brigade-Look wurde abgelehnt.
  - Die 3D-Köpfe der Serien-Skins (Three.js, vierte Fassung, siehe oben) sind seit Dez. 2026 wieder da; die älteren 3D-Köpfe waren zuvor entfernt worden.
- **Leise Bewegung im Standard-Look (Nov. 2026, alle sechs vom Besitzer gewählt; Abschnitt 24 in `styles.css`, nur `html:not(.skin):not(.retro)`):**
  Karten blenden beim Scrollen ein (`SCROLL_FX.standard`, leise Fassung ohne Parallaxe/Fortschrittslinie), Rezeptfoto fährt beim Öffnen
  heran (`stdKen`), Haken zeichnet sich beim Abhaken (`.tickNow` auf `.uRow`/`.prepRow`; die Zeile wird beim Abhaken neu aufgebaut, darum
  sucht der Klick-Lauscher sie per `elementFromPoint` wieder), Blätter-Wirbel bei „Gekocht“ (`KOCHBUCH_LEAVES()` aus `markCooked()`, auch
  im Bildband), Herz federt (`#favQuick.heartPop`), leere Zustände mit stillen Blättern (`.uEmpty::before`, `.homeEmpty::after`).
  Laufband und Foto-Parallaxe bleiben den Skins vorbehalten.
- **Vor und nach Umbauten an CSS/Skins:** `node tools/visual.js shoot <ordner>` vorher und nachher, dann
  `node tools/visual.js diff <vorher> <nachher>` (13 Seiten × alle Skins, eingefrorene Uhr). So wurde das Zerlegen der CSS-Datei
  geprüft. Neue Bedienelemente in allen Skins ansehen, auch Einkaufsliste, Wochenplan, Kategorien, Konto, Kühltruhe, Blätter
  und am iPad (1000 × 750).
- **iPad-Homescreen-App:** über fest stehenden Ebenen bleibt oben ein Streifen, in dem die Seite dahinter durchscheint. Bei offenem
  Kochmodus wird deshalb die Seite ausgeblendet (`html:has(.cookOverlay.open) body{visibility:hidden}`) und `html` in der Kopf-Farbe gemalt.


## Bedienhilfen (nur im Browser gespeichert, `kochbuch.ui.*`)

- **„Mehr“ in Gruppen (Dez. 2026):** Küche (Was koche ich?, Kategorien, Kühltruhe, Gewürzschrank, Zusammen kochen, Menüs) · Für dich (Kochjahr, Profil &
  Sync, Vorschläge, Hochladen, Datensicherung) · Einstellungen (Skin, Darstellung, Rezeptliste, Kompakt, Kontrast, Timer ansagen); Überschriften
  `.sheetGroupTitle` (h3, normal geschrieben).
- Haupt-Leiste unten (5 Tabs, `_layouts/default.html`): Start · Rezepte · Plan (Wochenplan) · Liste · Mehr.
  Wie iOS 26: beim Runterscrollen kleiner ohne Beschriftung (`html.tabbarMin`), beim Hochscrollen/oben/unten wieder groß.
- Startseite: läuft ein Kochmodus, steht „Weiterkochen“ ganz oben (`#homeContinue`, solange sichtbar keine
  „Kochen läuft“-Kapsel, `body.continueVisible`). Leere Zustände ohne Rahmen und ohne Logo, keine Gesten-Erklärtexte.
- **Startseite M1 (Dez. 2026, Entwurfsrunde für den Standard-Look, Mischung aus C + G, `docs/standard-m1.md`, Abschnitt 49 in `styles.css`):**
  im Feld der Tag als Satz („Sonntag. Heute gibt es *Short Ribs*.“, Gericht in Salbei), darunter Zeilen Heute/Morgen aus dem Wochenplan
  (`.stdPlan`, ohne Plan „Noch nichts geplant – wie wär’s mit …?“ bzw. „Planen“); auf dem Blatt nach der Heute-Karte die vier größten
  Kategorien (`.stdCats`). Nur im Standard-Look; Datums-`h1` bleibt fürs Vorlesen.
- **Standard-Ausbau (Dez. 2026, alle neun Vorschläge, `docs/standard-ausbau.md`, Abschnitt 50 in `styles.css`):** Zeitplan „Essen um … →
  anfangen um …“ auf der Rezeptseite (`start-plan.js`, `timeParts()` in utils.js, .ics), Vorratscheck vor „Zur Liste“ (`#pantrySheet`,
  `kochbuch.ui.pantry`), Mengen als Brüche (`roundSmart()`, leere Menge ≠ 0), Kurzbefehle im Manifest, Tageszeit-Zeile auf der Startseite
  (`home-day.js`, `#stdDay`, „Wie war …?“), Wochenplan per langem Druck ziehen (`plan.js`), Fotofarbe unter dem Rezeptfoto (nur Farbton,
  `--photo`), Abschluss „Guten Appetit“ mit Sternen im Kochmodus (`#cookDone`), Sprachsteuerung im Kochmodus (`#cookVoice`).
  Verwendete Zutaten im Kochmodus antippen = durchstreichen (Schritt-Liste und Zutaten-Reiter teilen den Stand, `kochbuch.ui.ingUsed`, 12 Std,
  nach „Fertig“ geleert; `toggleUsed()`/`paintUsed()` in recipe.js, Zeilen tragen `data-used-idx`). Zutaten ohne Menge zeigen „nach Bedarf“.
- **Dez. 2026, Wunsch des Besitzers (4–7 der zweiten Ideenliste):** Fotos der geplanten Gerichte (heute + 7 Tage) offline – utils.js meldet
  sie dem Service Worker (`postMessage({type:"planned"})`), der sie im eigenen Speicher `…-planned` hält (Bildliste in `offline.json` unter
  `images`). Einkaufsliste „Teilen“ (`#shopShare`, Text nach Abteilung, sonst Zwischenablage) und „Als Bild“ (`#shopShareImg`, `KOCHBUCH_SHOP_IMAGE()` in shopping.js,
  1080 × 1920 wie „Woche als Bild“: offene Artikel nach Laden-Reihenfolge, Kreise zum Abhaken, Mengen rechts; viele Artikel → zwei Spalten, Rest „+ n weitere“). Wochenplan „Aus der Kühltruhe“ (`#freezerSuggest`
  in plan.js: bis 3 ungeplante Gerichte, älteste zuerst, „Für Mi“ = nächster freier Tag, Eintrag `leftover`+`freezer`, im Plan „Kühltruhe“).
  „Dein Kochjahr“ (`/rueckblick/`, `assets/year.js`, nur im Menü „Mehr“ – einen Hinweis auf der Startseite hat der Besitzer abgelehnt):
  Kapitel-Karten aus `kochbuch.stats` (history) und `kochbuch.notes` – Anzahl, Top 5, Stunden am Herd (`timeParts`), Lieblingskategorie/-tag,
  Monate als Balken, bestbewertet, Teilen als Text oder Bild (`KOCHBUCH_YEAR_IMAGE()`, 1080 × 1920). **Oktober 2026 zählt nicht** (`SKIP` in year.js: damals
  wurden alle früher gekochten Rezepte auf einmal nachgetragen; sie gelten weiter als „schon gekocht“, nur nicht im Jahr).
- **Gewürzschrank (Dez. 2026, Wunsch des Besitzers, `/gewuerzschrank/`, „Mehr“ → „Gewürzschrank“, `assets/spices.js`):** abhaken, was immer
  da ist (Gewürze & Öle, Backzutaten, Würzsoßen aus allen Rezepten, häufigste zuerst; Eigenes per Eingabefeld). Gespeichert in `kochbuch.spices`
  (synchronisiert, in der Datensicherung), Schlüssel `KOCHBUCH_UTILS.spices.key()` vereinheitlicht („Schwarzer Pfeffer, frisch gemahlen“ → pfeffer;
  Chili/Koriander/Ingwer/Knoblauch behalten „gemahlen“; Gleiches über `SPICE_ALIAS` in utils.js, z. B. Pflanzenöl/Bratöl → Öl, Paprikapulver → edelsüß; gespeicherte ältere Schlüssel stellt `spices.get()` um). Wirkung: Vorratscheck hakt es vorab ab, `mergeIntoShopping` lässt es weg (außer mit
  `{ keepSpices: true }`, so beim Vorratscheck, der schon gefragt hat). Abgehakt wird hier nicht durchgestrichen (= vorhanden).
  Lernt mit: im Vorratscheck Abgehaktes, das in den Schrank gehört (`spices.candidate()`), wird einmal angeboten („… im Gewürzschrank
  merken?“, je Zutat nur einmal, `kochbuch.ui.spiceAsked`). Wer einen Schrank-Artikel von Hand auf die Einkaufsliste setzt oder ihn im
  Gewürzschrank abhakt („auf die Liste?“), hat ihn leer: er fliegt aus dem Schrank, der Listeneintrag trägt `spice: true` und kommt beim
  Abhaken (gekauft) zurück in den Schrank.
- **Zweite Ideenliste (Dez. 2026, alle zehn vom Besitzer gewählt, Abschnitt 53 in `styles.css`):**
  **Ersatz** – „Fehlt etwas?“ am Ende des Rezepts direkt über „Meine Notizen“ (offen, seit Dez. 2026 auf Wunsch des Besitzers; vorher zugeklappt unter den Zutaten) und im Zutaten-Reiter des Kochmodus (`#subBox`/`#cookSubBox`, `renderSubs()` in recipe.js, Tabelle `SUBS` +
  `subFor()` in utils.js, ~240 Regeln – auf Wunsch des Besitzers für praktisch jede Zutat ein Notfall-Tipp, auch Salz, Pfeffer, Öl, Wasser, Hefe, Pasten, Brot; allgemeine Notfall-Regeln stehen am Ende der Liste; Sonderfälle wie Rucola/Dillgurken/Balsamicoessig stehen oben, weil sonst „cola“/„dill“/„essig“ greift; eigene Tipps je Rezept per Front Matter `subs: [{ for, tip }]` gehen vor (z. B. `- { for: "Sahne", tip: "…" }`);
  Worker/upload.js reichen `subs` beim Bearbeiten durch. Marry Me Chicken gibt es zweimal: `marry-me-chicken` = HelloFresh, `marry-me-chicken-parmesan` = nach
  Little Sunny Kitchen (Schritte in eigenen Worten – deren Text darf nicht kopiert werden)). **Backform** – Front Matter `form: "26 cm"` (rund) oder `"20x30 cm"`; Auswahl `#formSelect` unter den Portionen, Mengen nach
  Fläche (`formFactor()` in recipe.js); im Formular Feld „Backform“, Worker übernimmt `form` (gesetzt bei Tiramisu, Lasagne, Nudelauflauf).
  **Währenddessen** – Schritt mit ≥ 8 Min Garzeit ohne Zutun (`PASSIVE`) zeigt die nächsten ein bis zwei Schritte zum Springen (`#ckWhile`, `whileSteps()`),
  bis zu einem Schritt, der das Ergebnis braucht (`NEEDS`). **Kühlschrank-Reste** – `KOCHBUCH_UTILS.fridge` (`kochbuch.fridge`, synchronisiert, 3 Tage),
  im Abschluss „In den Kühlschrank“, Startseite „Im Kühlschrank“/„Heute noch essen“ mit „Gegessen“, auch oben in der Kühltruhe. **Nochmal kochen?** –
  Startseite, ★ 4–5 und > 60 Tage nicht gekocht (beides in `assets/home-more.js`, `#homeMore` nach den Kategorien). **Preis** – „ca. 34 €“ über der
  Einkaufsliste (`KOCHBUCH_UTILS.price` = `PRICES`/`priceOf()`/`priceTotal()` in utils.js, Gewürze/Öl zählen nicht, nur bei ≥ 60 % bekannten Artikeln). **Saison-Seite** `/saison/`
  (`assets/season.js`, `seasonList()` in utils.js; „Mehr“ → Küche). **Ohne …** – Rezeptliste blendet Rezepte mit gemiedenen Zutaten aus
  (`kochbuch.avoid`, synchronisiert, `KOCHBUCH_UTILS.avoid` mit Sammelbegriffen wie Pilze/Nüsse/Scharf; „Ei“/„Eier“ nur als ganzes Wort + Eigelb/Mayo, `AVOID_EGG` – der Besitzer mag kein Ei); „Woche füllen“ nimmt sie nicht. **Nährwerte** – „Pro Portion ungefähr … kcal · … g Eiweiß“ unter den
  Zutaten (`assets/nutrition.js`, Tabelle je 100 g, nur bei ≥ 85 % bekannten Zutaten und 40–3000 kcal; Marinade/Panade-Abschnitte zählen zu 35 %,
  Frittieröl zu 5 %; seit Dez. 2026 zeigen alle Rezepte Nährwerte + Preis – `recipe-check.js --site` warnt mit den unbekannten Zutaten, `KOCHBUCH_NUTRI(ings, n, true)` = Aufschlüsselung). **Prüfung beim Hochladen** – `#uploadWarn`
  über „Veröffentlichen“ (Titel, Untertitel, Zeitformat, Einheiten, Sauce, Infinitiv; blockiert nichts).
  Blätter in `.pageContent` hängt `liftSheets()` (utils.js, beim Start) samt Overlay ans Ende von `<body>` – sonst lagen sie unter der Tab-Leiste
  (`.pageContent` hat z-index 1).
- **Dritte Ideenliste (Dez. 2026, alle zehn vom Besitzer gewählt, Abschnitt 54 in `styles.css`):** **Preis je Portion** in der Nährwert-Zeile
  („ca. 1,77 €“, `U.price.total()`), Rezeptliste-Sortierung „Günstig zuerst“ (`recipes-min.json` hat dafür `n` = Portionen und `q` = `[Menge, Einheit, Zutat]`).
  **Packungsgrößen** auf der Einkaufsliste („2 Packungen à 400 g“, `PACKS`/`packText()` in shopping.js). **Einkaufen nach Tagen**: „Zutaten auf die
  Einkaufsliste“ im Wochenplan öffnet `#shopDaysSheet` (Tage ab heute mit Gerichten, alle vorgewählt). **Schnell-Timer** ohne Rezept: `assets/quick-timer.js`,
  Blatt `#quickTimerSheet` (Eier, Nudeln, Reis …, eigene Vorlagen in `kochbuch.ui.quickTimers`, höchstens 8), Startseite „Timer stellen“ (`[data-quick-timer]`)
  und „Mehr“ → Küche → „Timer“; Timer ohne `url` (Kapsel öffnet dann nichts). **„Ich habe noch …“** über den Zutaten (`#haveBox`): Menge einer Zutat →
  Portionen. **Haltbarkeit in der Kühltruhe** je Gerichtsart (`KEEP`/`freezer.keep()`/`keepText()`/`soon()` in utils.js: Fisch 2, Suppen/Schmor/Curry/Fleisch 4,
  Brot/Süßes/Frittiertes 2, sonst 3 Monate; „bald essen“ 3 Wochen vorher). **Kalender-Abo** des Wochenplans: Konto → „Wochenplan im Kalender“
  (`POST /api/ical` legt `ical:<token>` → uid und `icaltok:<uid>` an, `{renew:true}` erneuert; `GET /api/plan.ics?k=` ohne Anmeldung, Haushalt-Plan,
  Termin von „anfangen“ bis Essenszeit aus `remind:<uid>`, 14 Tage zurück bis 28 voraus). **Woche als Bild** (`#weekShare`, `KOCHBUCH_WEEK_IMAGE()` in
  plan.js, 1080 × 1920). **Wünsche**: Rezept → Mehr → „Hätte ich gern“ (`kochbuch.wishes = { <rezept>: { by, u } }`, im Haushalt geteilt), Wochenplan
  zeigt „Gewünscht“ mit „Für Sa“, „Woche füllen“ +45 Punkte, „Gekocht“ erfüllt den Wunsch.
- **Beilagen zur Auswahl (Dez. 2026, Wunsch des Besitzers, Abschnitt 55 in `styles.css`):** Sammlung in `_data/sides.yml` (Basmati-/Jasminreis,
  Naan, Ciabatta, Bauernbrot, Spaghetti, Bandnudeln, Kartoffelpüree, Spätzle, Ofenkartoffeln, Parmesan-Kartoffelspalten, Pommes (Ofen; mit Schalter Fritteuse), TK-Pommes (Heißluftfritteuse, immer – Schaschlik), Krautsalat, Pita; Mengen je **eine** Portion, Schritte
  „Name: …“, `late: true` = kurz vor dem Servieren). Rezepte wählen per `sides: ["basmatireis", "naan"]`, optional `sides_at: 4` (Beilagen-Schritte vor
  Schritt 4, gilt nicht für `late`; sonst vor dem Anrichten-/Servieren-Schritt, sonst ans Ende). JSON über `_includes/sides-json.html` in `RECIPE_DATA.sides`
  und im Wochenplan. Rezeptseite: „Dazu: Ohne · …“ (`#sideChips`, `kochbuch.ui.side` je Rezept und Gerät) unter den Portionen; die Wahl hängt
  „Dazu: …“ an `data.ingredients` (Zur Liste, Nährwerte, Preis, Kochmodus), Schritte stehen als `#sideSteps` (kein `ol`, damit Schritt-Nummern,
  Haken und eigene Änderungen gleich bleiben) unter der Zubereitung, im Kochmodus eingereiht (`collectSteps()`, `stepOrig`), im PDF (dann live
  erzeugt). Planen merkt die Beilage (`side` im Plan-Eintrag, Wochenplan „… mit Naan“, Einkauf zählt sie mit). Upload-Formular: Auswahl
  `#sidePicker`, Worker schreibt `sides`/`sides_at`. `recipe-check.js` prüft die Schlüssel. Bei neuen Rezepten ohne Sättigungsbeilage `sides:` setzen.
- **Heißluftfritteuse (Dez. 2026, Wunsch des Besitzers):** Schalter „Mehr“ → Einstellungen → „Heißluftfritteuse“ (`kochbuch.ui.airfryer = "1"`, pro Gerät;
  auf passenden Rezeptseiten lädt die Seite neu). Rezepte mit Front Matter `airfryer: { note, drop, add, prep, steps: { "<Nr>": "Text" } }` zeigen „Garen:
  Wie im Rezept · Heißluftfritteuse“ (`#afRow`, Standard Heißluftfritteuse, `kochbuch.ui.afUse[id] = "0"` = wie im Rezept): Schritt-Texte werden im `li`
  ersetzt (gleiche Nummern → Haken, eigene Änderungen, Kochmodus, PDF live), `drop` streicht Zutaten (Frittieröl), `add` hängt „Für die Heißluftfritteuse“
  an, `prep` ersetzt die Vorbereiten-Liste (`applyAf()`/`paintAf()` in recipe.js). Gesetzt bei Fish & Chips (nur die Pommes – Bierteig tropft durch),
  Nashville, Crispy Tenders, Yangnyeom, Hot Honey Bao Buns, Smash Burger. Beilagen in `_data/sides.yml` können `airfryer: { name, time, steps }` haben
  (Ofenkartoffeln → Röstkartoffeln, Pommes, Kartoffeln in der Soße) – gilt nur, wenn das Rezept die Fritteuse nicht selbst belegt. `sides_airfryer:`
  im Rezept = Beilagen nur mit Fritteuse (Spareribs, Chicken Wings: Ofen ist mit 160/180 °C belegt, Kartoffeln brauchen 220 °C). Gochujang Chicken und Yangnyeom haben
  „Kartoffeln in der Soße“ (`sides_at: 2`, früh wegen 25 Min Garzeit; belegt das Rezept selbst die Fritteuse, kommen sie in den Ofen). Rezeptliste: Filter „Heißluftfritteuse“ (Flag `heissluft`, nur mit Schalter), Schnell-Timer „Pommes (Heißluft)“,
  Kochmodus zeigt „Heißluftfritteuse“ als Gerät. Rezepte ohne eigene Fassung zeigen unter Ofen-Schritten eine Faustregel `.afHint` (`afHints()` in recipe.js:
  20 °C weniger bzw. Umluft 10 °C, ~22 % kürzer; nicht bei Schmorgerichten, Brot, Formen/Bräter – auch in späteren Schritten –, über 60 Min oder wenn
  `sides_airfryer` die Fritteuse belegt). Fassungen auch bei Siu Yuk, Hackbällchen Toscana, Hähnchenkeulen vom Blech, Souvlaki. Bearbeiten behält `airfryer`/`sides_airfryer` (upload.js reicht sie durch, Worker `cleanAirfryer()`, als
  JSON-Zeile). `recipe-check.js` prüft die Schritt-Nummern.
- **Varianten (Dez. 2026, Wunsch des Besitzers, zuerst Nashville „Hähnchen: Schenkel · Brust“):** Front Matter `variant_label`, `variant_base` und
  `variants: [{ name, note, swap: [{ from, qty, unit, item }], steps: { "<Nr>": Text }, af_steps, prep, af_prep }]`. Zeile `#varRow` unter den Portionen,
  Wahl je Rezept und Gerät (`kochbuch.ui.variant`). `applyAf()`/`paintSteps()` in recipe.js tauschen Zutaten (Name enthält `from`), Schritte und Vorbereiten
  (mit Fritteuse: `af_steps`/`af_prep` vor der Fritteusen-Fassung) – gilt für Liste, Nährwerte, Kochmodus und PDF (live, `KOCHBUCH_VAR`). Wochenplan/Einkauf
  aus dem Plan kennen die Variante nicht. Bearbeiten reicht sie durch (upload.js, Worker `cleanVariants()`).
- **Kochmodus über mehrere Tage (Dez. 2026):** Schritt mit ≥ 4 Std Warten (`U.stepWait()`, erkennt auch „trocknen“; Siu Yuk, Interstellar Pork Belly,
  Tenders, Nashville) zeigt im Kochmodus „Lange Pause“ (`#ckPause`, `renderPause()`): Uhrzeit für Teil 2 (Vorschlag jetzt + Wartezeit, nachts → 8:00),
  „Pausieren“ merkt `kochbuch.ui.cooking` mit `step` = nächster Schritt und `until`; gültig bis 12 Std nach `until` (`cookAlive()`; auch now-cooking.js,
  home.html). Bis `until` keine „Kochen läuft“-Kapsel, Startseite „Weiter morgen um 08:00 · Schritt 6“. Erinnerung: `POST /api/reminders { cook: { at, url,
  title, step } }` (`remind:<uid>.cook`, `null` löscht – bei „Fertig“ und ✕), `planReminders()` schickt „Weiterkochen: …“ (auch bei ausgeschalteten
  Wochenplan-Erinnerungen, nur mit Push-Abo).
- **Nährwerte & Budget, Meal Prep (Dez. 2026, Wunsch des Besitzers, Abschnitt 56 in `styles.css`):** `KOCHBUCH_NUTRI.facts(ings, n)` (nutrition.js)
  = `{ kcal, protein, eur }` je Portion, `KOCHBUCH_NUTRI.fromQ(q)` liest die Kurzform aus `recipes-min.json` (Abschnitte dort als `[null, null, null, Name]`,
  damit Marinade/Panade auch hier nur zu 35 % zählen). Nährwert-Zeile auf der Rezeptseite ist ein Knopf → Blatt `#nutriSheet` (Zutaten nach kcal, Balken).
  Rezeptliste: Filter „Viel Eiweiß“ (≥ 50 g je Portion, `PROTEIN_MIN`), Sortierung „Wenig Kalorien“ (Soßen/Süßes/Brot hinten). Wochenplan: `#weekSum`
  „ca. 31 € · Ø 750 kcal · Ø 27 g Eiweiß“ (Reste/Kühltruhe kosten nichts), „Woche füllen“ mit Kochen-Portionen `#weekServ` (`kochbuch.ui.weekServ`, Standard 2, „0“ = wie im Rezept) und Resten `#weekMode` (`kochbuch.ui.weekMode`, Standard „rest“: zwei freie Folgetage = einmal kochen, am zweiten `leftover` – Wunsch des Besitzers) und „Frei lassen“ `#weekSkip` (`kochbuch.ui.weekSkip`, Wochentage wie „0“ = Sonntag, „6,0“ = Wochenende; `freeDays()` lässt sie aus) und Budget `#weekBudget` (`kochbuch.ui.weekBudget`, je freiem Tag
  gleich viel vom Rest, teurere Gerichte verlieren Punkte). **Meal Prep** = Modus von „Zusammen kochen“ (`/zusammen-kochen/?prep=1`, `st.prep`; Einstieg
  Kühltruhe-Seite und Umschalter auf der Seite): alles ab jetzt, oben „Zuerst alles vorbereiten“ (prep.js je Rezept, Gleiches zusammengefasst, Ofen einmal),
  Ofen-Schritte mit Hinweis (`mergeOven()`), unten „Fertig – wohin damit?“ mit Portionen → Kühltruhe (mit Datum) oder Kühlschrank.
- **Durchsicht mit impeccable (Dez. 2026, alle fünf Punkte vom Besitzer gewählt, Abschnitt 57 in `styles.css`):** Startseite: Zutaten suchen · Überrasch
  mich · Timer stellen als leise Textknöpfe (nur „Kochen“ gefüllt), leeres „Morgen“ kleiner/leiser. Wochenplan: Optionen für „Woche füllen“ im Blatt
  `#weekOptsSheet` (runder Knopf `#weekOptsBtn` neben „Woche füllen“), der Plan steht wieder oben. Kochmodus: Überschrift nimmt den Satz mit der Garzeit
  (≥ 8 Min/Std + garen/backen/köcheln …), wenn der erste Satz keine Zeit hat (`title()`/`fromSentence()` in cook-scene.js: Dal „Blumenkohl garen“ statt
  „Wasser erhitzen“); Restzeit-Zeile bricht nur zwischen ganzen Teilen um (`.etaPart`). Blatt-Titel „Mehr“/„Skin“ sind `h2`.
- **Zweite Durchsicht (Dez. 2026, Besitzer: „alle“, Abschnitt 58 in `styles.css`):** Kochmodus-Schrittwechsel gleitet aus der Richtung herein (`ckSlide()`
  in recipe.js, 240 ms, nicht bei Pfeiltasten/beim Öffnen). Umschalter (`.segmented`, `.cookTabs`) mit gleitender Markierung `.segThumb` (`bindSegGlide()` in
  utils.js, nur Standard-Look; liest Farbe/Schatten des aktiven Knopfs). Aufklapper (`details`) blenden ihren Inhalt ein. Einkaufsliste: abgehakte Zeile
  gleitet nach „Erledigt“ (`flipRender()` in shopping.js, FLIP mit transform), Knopfleiste in einer Zeile (Einkaufen vorn, Teilen/REWE rund). Lange Schritte
  (≥ 160 Zeichen, ohne eigene **Überschrift**) zeigen eine kurze `.stepHead` aus `KOCHBUCH_COOKSCENE.analyze()` (`paintHeads()` in recipe.js; aria-hidden,
  collectSteps/PDF lassen sie weg). Zeitangaben in allen Rezepten „Min“/„Std“ ohne Punkt mitten im Satz.
- **Edle Bewegung (Dez. 2026, Besitzer: „Jo“, Abschnitt 59 in `styles.css`, nur Standard-Look):** offenes Blatt → `.appMain` rückt zurück (scale .955,
  `html.sheetOpen` aus `bindDialogs()`, Ursprung Bildschirmmitte über `--sheetY`; nicht bei offenem Kochmodus). Dafür hebt `liftSheets()` jetzt auch die Blätter
  aus `<main>` (Rezeptseite) ans Ende von `<body>`. Kochmodus wächst aus dem „Kochen“-Knopf (`--ckOrigin` in `openCook()`), Fortschrittslinie gleitet (.42 s),
  „Guten Appetit!“-Sterne nacheinander mit leichtem Federn (`.starsIn`, 1,2 s, danach normales Antippen).
- **Noch mehr Bewegung (Dez. 2026, Besitzer: „jo“, Abschnitt 60 in `styles.css`, nur Standard-Look):** „Zur Liste“/„Planen“ → Rezeptfoto fliegt im Bogen
  zum Tab, Symbol nickt (`UI.flyTo(el, "/shopping/", bild)` in utils.js). „Woche füllen“: gefüllte Tage nacheinander (50 ms). Neuer Einkaufsartikel per FLIP
  (`flipRender()`, Zeilen nach Namen verglichen). Tagessatz der Startseite einmal am Tag Wort für Wort (`.sayW`, `kochbuch.ui.sayDay`). Timer-Zahl zoomt beim Start
  herein, Ablauf-Hinweis federt einmal.
- **Zehn weitere Bewegungen (Dez. 2026, Besitzer: „Alle“, Abschnitt 61 in `styles.css`, nur Standard-Look, aus bei „Bewegung reduzieren“):** Zahlen rollen
  bei +/− (`UI.roll(el, richtung)`: Portionen, Kühltruhe, „Etwas übrig?“), Sterne füllen sich nacheinander (`UI.starsFill()`, Notizen + Abschluss), Strich über
  verwendeten Zutaten zeichnet sich von links (`.strikeNow`, nur einzeilige Namen), „Rückgängig“-Hinweis mit ablaufender Linie (`.uiToastTime`, 5 s),
  „Erledigte/Alles löschen“ lässt die Zeilen nacheinander hinausgleiten (`clearWithUndo`), Kapsel „Kochen läuft“ gleitet herein/hinaus (`slide()` in
  now-cooking.js, `.ncIn`/`.ncOut` über die Eigenschaft `translate`), Nährwert-Balken wachsen (`--s`, `--i`), neue Einträge aus der gemeinsamen Liste leuchten
  kurz (`.syncNew`), Timer-Ende als weicher Ring statt Blinken, Hell/Dunkel und Farbwelt breiten sich als Kreis vom Knopf aus (`reveal()` in
  `_layouts/default.html`, `startViewTransition` + `html.themeReveal`; beim Skin-Wechsel nicht, weil dessen CSS/Skript erst nachlädt).
- **50er-Liste (Dez. 2026, Besitzer: „Alles“; Abschnitte 62–65 in `styles.css`, Performance siehe oben):**
  **UI (63):** Nährwerte als Kacheln kcal · Eiweiß · Preis (`.ntTiles`, Skins behalten die Textzeile `.ntText`); Kartenzeile ohne Umbruch, Vegetarisch/Vegan
  nur als Blatt (Wort bleibt fürs Vorlesen); Schriftgrößen nur noch 12/14/16/18/22/28/36 (`--fsNN`); leere Einkaufsliste/Kühltruhe mit Knöpfen (`.uEmptyActs`);
  Wochenplan scrollt beim Öffnen zum heutigen Tag; Abteilungs-Überschriften der Einkaufsliste kleben oben; Kategorie-Anzahl als Kapsel auf dem Foto;
  Heute-Karte mit Preis je Portion (`#todayPrice`, aus `recipes-min.json`); Zutaten ab 900 px sticky; große dünne Schrittnummer hinter der Kochmodus-Überschrift
  (`.ckTitle[data-n]::before`); letzte drei Suchen unter dem Suchfeld (`#recentSearch`, `kochbuch.ui.recentSearch`); Fotos im Dunkelmodus leicht gedämpft.
  **Bedienung (64):** Rezeptkarten (`assets/card-actions.js`, nur Standard-Look): in der Rezeptliste rechts wischen = Favorit, links = Zur Liste; lange drücken
  (überall, auch Rechtsklick/Kontextmenü-Taste) = Schnellmenü `.cardMenu` (Favorit, heute/morgen planen, Zur Liste, Teilen, Öffnen). Einkaufsliste: „Milch, Eier,
  Brot“ legt drei Artikel an (Komma vor Ziffer bleibt: „1,5 kg“). Wochenplan: ganze Tageskopfzeile antippbar. Portionen: am Touch-Gerät Zahlenrad (`.servWheel`,
  unsichtbares `<select>` über der Zahl). Kochmodus im Querformat kleinere Überschrift. Langer Druck auf die „Kochen läuft“-Kapsel = nächster Timer +1 Min.
  Homescreen-App: vom linken Rand wischen = zurück (`bindEdgeBack()` in utils.js), ziehen zum Aktualisieren auf Einkaufsliste/Wochenplan (`UI.pullRefresh()`).
  Rezeptliste merkt Suche/Filter/Sortierung/Scrollstelle je Sitzung (`kochbuch.ui.listState`, nicht mit Adress-Parametern; `tools/flows.js` löscht ihn vor jedem
  Aufruf). Hinweise können mehrere Knöpfe haben (`UI.toast(text, [{label, run}, …])`, „Zur Liste“ → „Liste öffnen“). Display-Sperre im Kochmodus wird nach
  dem Zurückkommen neu angefordert. Sync-Hinweis der Einkaufsliste mit Grund und „Erneut versuchen“ (`.syncRetry`). Gewürzschrank hatte schon ein Suchfeld,
  die Blätter schon einen einheitlichen Kopf.
  **Animation (65):** Rezeptname und Untertitel fliegen mit dem Fotobereich zur Rezeptseite, aktive Tab-Kapsel gleitet zum neuen Tab (`tabpill`, setzt der
  Kopf von `_layouts/default.html` nur während des Wechsels); Einkaufszeile gibt beim Antippen nach (`.uRow.isPressed` scale .985); Herz füllt
  sich von unten (clip-path); Blätter schließen mit Schwung bzw. federn nach (`bindSheetDrag()`); Schrittzahl, „n× gekocht“ und Trefferzahl rollen (`UI.roll`);
  „Woche füllen“ lässt auch die Fotos nacheinander erscheinen; Rezeptliste blendet neu sichtbare Karten nacheinander ein; Heute-Foto zoomt einmal am Tag von
  1,06 auf 1 (`kochbuch.ui.todayZoom`).
- **Farbwelten im Standard-Look (Dez. 2026, `docs/standard-farben.md`, Abschnitt 51 in `styles.css`):** Basilikum (Standard), drei Trendfarben
  (Bordeaux, Mokka, Mitternacht) und vier Kombinationen aus Wadas Farbbuch (Nr. 27, 42, 151, 16); Auswahl oben im Skin-Blatt, nur bei
  Standard (`kochbuch.ui.stdColor`, `html[data-std]`). **Neue Farben im Standard-Look nie als festes Grün schreiben**, sondern
  `var(--sF,#1D4A33)`, `var(--sFD,#123120)`, `var(--sA,#BFE8CB)`, `var(--sLD,#7EC48A)` (bzw. `--field`/`--leaf`).
- Startseite wie der „Heute“-Tab im App Store: Datum über der Begrüßung, „Heute für dich“ als Bildkarte mit Titel auf dem
  Foto. Rezeptfoto mit Parallaxe/Dehnen beim Scrollen (Skript in `_layouts/recipe.html`, aus bei „Bewegung reduzieren“).
  Aktiver Tab: Kapsel, Grün, Symbol gefüllt (`fill-opacity`).
- Rezeptseite: die Tab-Leiste bleibt stehen (Apple: Tab-Leiste = Navigation, keine Aktionen). Aktionen direkt unter dem
  Foto (`.recipeActions`, Abschnitt 23 in `assets/styles.css`, wie „Wiedergabe“ unter einem Album in Apple Music):
  **Kochen** als grüne Kapsel, daneben runde Knöpfe Favorit · Planen · Zur Liste · Mehr (Gekocht, Kühltruhe, PDF,
  Drucken, Bearbeiten). Die IDs (`#cookingModeQuick`, `#favQuick`, …) nutzen recipe.js und die Tests.
- Planen (Kalender-Knopf unter dem Foto): Blatt mit 14 Tagen, „Weitere 2 Wochen“ bis 8 Wochen (`planRange` in recipe.js, Zeilen „Woche ab …“), mehrere antippbar;
  Hinweis, Reste-Schalter und Tage scrollen gemeinsam (`.planScroll`), „Fertig“ steht fest darunter; Schalter „Einmal kochen, Reste essen“ markiert alle
  außer dem frühesten Tag mit `leftover: true` (Wochenplan zeigt „Reste“, Einkaufen zählt sie nicht). Standard an bei
  „Meal Prep“ (`RECIPE_DATA.mealPrep`). Tags auf der Rezeptseite = antippbare Kapseln (`/rezeptindex/?q=<tag>`), Infos
  (Zeit, Portionen, Favorit, Bewertung, Kühltruhe) als ruhige Zeile mit Symbolen.
- Rezeptseite: großes Foto mit Rezeptname (Fraunces, weiß) und Untertitel darauf (`.recipeHeroText`). Darunter Autor,
  Infos, Kapseln (alle neutral `--fill`, Hauptkategorie zuerst und fett, `.chipMainCat`, dann weitere Kategorien und Tags), dann der Umschalter „Zutaten | Zubereitung“ (`#recipeSegWrap`, `data-pane` auf `.recipePageCard`), der
  beim Scrollen unter Zurück-Taste und Titelleiste kleben bleibt (`.isStuck` legt eine ruhige Fläche dahinter;
  `.recipePageCard` braucht `overflow:clip`, nicht `hidden`). Ab 900 px kein Umschalter, beide Teile nebeneinander.
  Kategorie für das PDF steht in `RECIPE_DATA.category`.
- Rezeptseite: Schritte antippen = abhaken (`stepsDone`, 12 Std), Portionen pro Rezept (`servings`),
  „Ähnliche Rezepte“ (gleiche Kategorie, Liquid `sample`, Karten mit `hcard=true`).
- **Zusammen kochen (Dez. 2026, `/zusammen-kochen/?r=<id>,<id>`, `assets/together.js`):** bis zu vier Rezepte, Schritte (von der Rezeptseite
  geholt) mit ihren Zeiten von hinten geplant, alles zur „Essen um“-Zeit fertig, eine Liste nach Uhrzeit; „nebenbei“ = Garzeit, in der das andere
  Rezept dran ist. Antippen = erledigt (`kochbuch.ui.together`, 12 Std; ab dem ersten Haken bleibt die Zeit stehen, `st.eat`), Zeiten starten Timer.
  Einstieg: Wochenplan-Tag mit ≥ 2 Gerichten („Zusammen kochen ›“), Rezept → Mehr → „Mit einem anderen Rezept zusammen kochen“ (`&pick=1`).
- **Menüs und Anlässe (Dez. 2026, `/menues/`, `assets/menus.js`, „Mehr“ → Küche → „Menüs“):** mehrere Gerichte für einen Anlass in `kochbuch.menus`
  (synchronisiert, in der Datensicherung; Konflikt: neueres `u` gewinnt) – `{ <id>: { name, guests, date, items: [{ id, course }], u } }`. Gänge Vorspeise/
  Hauptgang/Beilage/Dessert (geraten aus der Kategorie, `guessCourse()`). **Gäste** (1–40) gelten für alles: „Zutaten für n Personen auf die Liste“
  (hochgerechnet), „Am … einplanen“ (alle Gerichte am gewählten Tag mit `servings = Gäste`), „Zusammen kochen“ (`&n=`), Rezeptlinks mit `?portionen=n`
  (recipe.js übernimmt das nur für diesen Besuch). Rezept → Mehr → „Zu einem Menü hinzufügen“ = `/menues/?add=<rezept>`. „Menü als Bild teilen“ (`#mnShare`, `KOCHBUCH_MENU_IMAGE(id)` in menus.js, 1080 × 1920 wie „Woche als Bild“: Name, Datum, Gäste, Gänge mit Foto + Untertitel).
- **Eigene Fotos (Dez. 2026, `assets/my-photos.js`):** „Foto von deinem Gericht“ unter „Meine Notizen“ und „Foto von deinem Teller“ im Abschluss „Guten
  Appetit!“ (Kamera). Nur auf dem Gerät: IndexedDB `kochbuch-fotos`, auf 1600 px verkleinert (JPEG), nicht synchronisiert, nicht in der Datensicherung.
  Rezeptseite „So sah’s bei mir aus“ (antippen → Blatt `#myPhotoSheet` mit Löschen + Rückgängig), im Abschluss ersetzt ein Foto von heute das Rezeptfoto,
  „Dein Kochjahr“ zeigt bis zu neun Fotos des Jahres.
- **Wochenplan „+ Gericht“ (Dez. 2026, Wunsch des Besitzers):** Umschalter „Kochen · Reste · Kühltruhe“ (`#pickMode`) im Blatt `#pickSheet`; Reste = `leftover`, Kühltruhe = `leftover` + `freezer`. Ohne Suche stehen bei Reste/Kühltruhe oben, was im Kühlschrank (`kochbuch.fridge`) bzw. in der Kühltruhe liegt (`data-kind`, Portionen daraus).
- **Woche füllen (Dez. 2026, `fillWeek()` in plan.js):** füllt die freien Tage ab heute in der angezeigten Woche: zuerst das älteste Gericht
  aus der Kühltruhe (als „Kühltruhe“), Mo–Fr ≤ 35 Min aktiv ohne Wartezeit, Sa gern Wochenendprojekt, keine Hauptkategorie zweimal hintereinander
  oder öfter als zweimal, nichts aus den letzten 14 Tagen, ein vegetarischer Tag, Vorlauf muss noch zu schaffen sein; Gewicht: ★ und lange nicht
  gekocht + Zufall. Nochmal tippen („Neu mischen“) würfelt die eben gefüllten Tage neu, bis zur nächsten eigenen Änderung; „Rückgängig“ im Hinweis.
- **Kühltruhe mit Datum (Dez. 2026):** `KOCHBUCH_UTILS.freezer` – Eintrag `{ portions, added, batches: [{ n, added }] }`, +1 = Portion von heute,
  −1 = älteste zuerst; Liste zeigt „2 seit 4 Monaten · 1 von heute“, ab der Haltbarkeit der Gerichtsart minus 3 Wochen „bald essen“ und oben „Bald essen: …“.
- **Reste nach dem Kochen (Dez. 2026):** im Abschluss „Guten Appetit!“ unter den Sternen „Etwas übrig?“ (`#cdLeft`): Portionen (Vorschlag ab 4 gekochten die Hälfte,
  sonst 1), „Einfrieren“ (Kühltruhe mit heutigem Datum) oder „Morgen essen“ (Plan morgen als `leftover`). Fehlt, wenn morgen schon Reste davon geplant sind.
- **Eigene Änderungen (Dez. 2026):** `kochbuch.notes[id].tw = { i<idx>: …, s<idx>: … }` (synchronisiert mit den Notizen). Unter „Meine Notizen“ „Änderung an Zutat
  oder Schritt“ (Blatt `#twSheet`). Steht als „Bei mir: …“ unter der Zutat (`getSub`), im Schritt (`.twNote`, `collectSteps()` lässt sie weg), im Kochmodus
  (`#cookTweak`, `.cookTw`) und im PDF (dann immer live erzeugt, nicht das vorab erzeugte).
- **Einkaufsmodus (Dez. 2026, shopping.js):** „Einkaufen“ in der Leiste über der Liste: `html.shopMode` (große Zeilen, Wake Lock, Teilen/REWE weg), „Reihenfolge“
  = Abteilungen in Laden-Reihenfolge (`#shopOrderSheet`, Hoch/Runter, `kochbuch.ui.shopOrder` pro Gerät; `shopOrder()` sortiert die Liste immer danach).
- **Saison (Dez. 2026):** `seasonOf(text, monat)` in utils.js (`SEASON`: nur Obst/Gemüse mit deutlicher Saison, keine Lookbehind-Regexe). Rezeptliste: Filter
  „Saison“ + Etikett `.metaSeason` (aus `data-haystack`, nach DOMContentLoaded); Rezeptseite „Saison: Kürbis“ (`#seasonPill`); „Woche füllen“ +12 Punkte.
- **Als Bild teilen (Dez. 2026, `assets/share-image.js`):** Rezept → Mehr → „Als Bild teilen“: Canvas 1080 × 1920 (Foto, Fraunces-Titel, Untertitel, Zeit ·
  Portionen, Zutaten ein- oder zweispaltig, Fuß in `--field` bzw. bei hellem Feld in `--text`, ohne Adresse), Teilen-Menü, sonst Download. `KOCHBUCH_SHARE_IMAGE()` für Tests.
- **Timer ansagen (Dez. 2026):** beim Ablauf `speechSynthesis` „Nudeln kochen – fertig. Rezept.“ (`speak()` in cook-timer.js), Schalter unter
  „Mehr“ (`#toggleTimerVoice`, `kochbuch.ui.timerVoice = "0"` = aus).
- **Timer auf der Startseite (Dez. 2026, Wunsch des Besitzers):** solange ein Kochtimer läuft, zeigt die Startseite unter den
  Schnellknöpfen eine Karte `.homeTimer` (Eieruhr, Restzeit, Timer-Name · Rezept, „+n“ bei mehreren, Fortschrittslinie; Antippen
  öffnet `?kochen=1`) – in allen Skins ohne eigenes Uhr-Element (`homeTimer()` in `skins.js`, Abschnitt 17 in `styles.css`).
  Welten mit Uhr-Element zeigen den Timer dort; Brigades LED-Uhr zählt dann den Timer herunter (Beschriftung = Timer-Name).
- **Laufender Timer als Mitteilung:** mit erteilter Mitteilungs-Erlaubnis legt `cook-timer.js` beim Start eine stille,
  stehenbleibende Mitteilung „<Name> läuft · Fertig um 18:42 · Rezept“ ab (`notifyRunning()`, Kennung `timer-<id>` wie der
  Ablauf-Push des Workers, der sie dann durch „fertig“ ersetzt); „+1 Min“ aktualisiert sie, Beenden oder Ablauf bei offener App
  schließt sie (`clearRunning()`). Eine sekundengenaue Live-Anzeige (wie iOS-Live-Aktivitäten) können Web-Apps nicht.
- **Vorbereiten (Mise en place, Dez. 2026, Wunsch des Besitzers):** Im Kochmodus steht vor Schritt 1 die Seite „Vorbereiten“ (Brigade:
  „Mise en place“) mit drei Gruppen: „Zuerst anstellen“ (Ofen, Wasser), „Schneiden und bereitstellen“, „Erst später dran“ (Teile, die
  während einer langen Garzeit gemacht werden). Abhaken gilt 12 Std (`kochbuch.ui.prepDone`), „Los geht’s“ → Schritt 1, von Schritt 1
  führt „Zurück“ wieder hin; beim Weiterkochen erscheint sie nicht. Quelle: Front Matter `prep:` (Liste aus Texten, `{ start: "…" }`,
  `{ later: "…" }`; im Formular Feld „Vorbereiten“, Zeilen mit „zuerst:“/„später:“), sonst erkennt `assets/prep.js` die Aufgaben aus
  Schritten (Sätze mit Schneide-Verben ohne Hitze/Zeit, Soßen anrühren nur „in einer Schüssel“) und Zutaten („Zwiebel, gewürfelt“).
  `node tools/prep-check.js [name] [--steps]` zeigt, was je Rezept erscheint – bei neuen Rezepten ansehen und bei Back-, Frittier- und
  Mehrtages-Rezepten `prep:` von Hand setzen (27 Rezepte haben es). Reihenfolge der Schritte: was erst spät gebraucht wird, steht
  auch spät (Short Ribs: erst schmoren, Püree in der letzten Stunde; Nudelwasser erst kurz vor Ende aufsetzen).
- „Kochen läuft“-Kapsel erscheint nicht auf der Seite des Rezepts, das gerade gekocht wird (dort steht „Kochen“; Ausnahme: laufender
  Timer). Wer in „Vorbereiten“ etwas abhakt oder „Los geht’s“ drückt, hat begonnen: der Fortschritt wird gemerkt (`prep: true` =
  noch in der Vorbereitung, „Weiterkochen“ zeigt dann „Vorbereiten“ und öffnet diese Seite wieder).
  Die stehende Timer-Mitteilung lässt sich unter Profil & Sync → Mitteilungen abschalten (`kochbuch.ui.timerNotify = "0"`).
- Skill-Runde Dez. 2026 (`impeccable`, `mobile-native`, `apple-design`, `unslop`, `break-ui`; Abschnitt 22 in `styles.css`): Vorbereiten-Kopf
  ohne Erklärtext (Titel + Zähler in einer Zeile), Zeilen mit Tipp-Rückmeldung; Kapsel-Knöpfe 44 pt, die Restzeit wird nie gekürzt
  (`.ncTime`), Endzeit/„(+n)“ weichen zuerst (`.ncRest`), kaputtes Foto → Eieruhr-Kachel; Timer-Leiste im Kochmodus am Handy höchstens
  gut zwei Zeilen hoch (scrollt), sonst verdecken fünf Timer den Inhalt; Timer-Karte am iPad höchstens 440 px breit.
  `review-animations` und einige andere Skills lassen sich nur vom Besitzer selbst starten (`/review-animations`).
- **Restzeit im Kochmodus (Dez. 2026):** unter der Fortschrittslinie `#cookEta` „Noch ca. 1 Std 40 Min · fertig um 19:05 · Schritt 4: 30 Min
  ruhen“ – Minuten aus den Schritten (`stepMinutes()`/`stepWait()` in utils.js, auch für „Backofen an“), Schritte ohne Angabe ~4 Min, auf die
  Rezeptzeit gestaucht, alle 30 s neu. „2 Std 30 Min“ ist ein Timer (vorher zwei), in cook-timer.js und cook-scene.js.
- Kochmodus: Wischen links/rechts; Fortschritt in `cooking` (12 Std). „Kochen läuft“-Kapsel über der unteren Leiste
  (`assets/now-cooking.js`, wie der Mini-Player in Apple Music) auf jeder Seite, solange Fortschritt oder Timer laufen:
  Foto (aus dem Kochmodus, sonst `image` des Timers – `start()` in cook-timer.js speichert `RECIPE_DATA.image`; ältere Timer ohne Foto: grüne Kachel mit Eieruhr), Name, Timer-Restzeit (Eieruhr-SVG), „Schritt n von m“, Fortschritt grün; Antippen öffnet `?kochen=1` (auf der Rezeptseite direkt
  `KOCHBUCH_OPENCOOK`). recipe.js meldet `kochbuch:cooking` / `kochbuch:cookmode`.
  **Farben seit Abschnitt 41 (Wunsch des Besitzers):** im Dunkelmodus wie bisher neutrales Schwarz mit hellgrünem „Weiter“;
  im hellen Modus hell mit grünem Kopf (Kopfzeile Feld-Grün, Grund `#F2F4F2`, weiße Karten, „Weiter“/Haken/Timer-Feld
  im Feld-Grün). Variante „ganz grün“ hat der Besitzer nicht gewählt. Ältere Angabe:
  Farben (Abschnitt 14/16 in `assets/styles.css`): neutrales Dunkel, Fortschritt, Haken und „Weiter“ Kräutergrün,
  Segment-Umschalter und Zurück als Kapseln.
  **Für diesen Schritt (Dez. 2026):** Salz, Pfeffer und Öl aus dem Schritttext erscheinen auch ohne Eintrag in der Zutatenliste (`stepBasics()`, Menge
  aus „2 EL Öl“/„1 Prise Salz“, sonst „nach Bedarf“). Liegt unter „Zurück / Weiter“ noch Inhalt, blendet über der Leiste ein weicher Rand ein (`.moreBelow`).
  Ab 768 px (iPad) kein Reiter: Schritt links (+ „Danach“-Vorschau), alle Zutaten rechts, die des aktuellen
  Schritts hervorgehoben (`.isStep`). Auf dem Handy bleibt es bei den Reitern „Schritte/Zutaten“.
  **Neuer Schritt-Aufbau im Standard-Look (Nov. 2026, nach einer Vorlage des Besitzers; Skins behalten den alten):** Klasse `.ckNew`
  am Kochmodus, nur ohne `html.skin`/`html.retro` (Abschnitt 27 in `styles.css`). Je Schritt: „Schritt n von m“ + antippbare Punkte
  (`#ckHead`), große Überschrift in Systemschrift (Fraunces abgelehnt: „passt nicht zum Stil“), darunter der Text (ein Doppelpunkt-Kopf „Soße: …“ wird zur Überschrift), große Timer-Box
  (`#ckTimer`, startet/verlängert/beendet den Timer des Schritts), Draufsicht als SVG (`#ckStage`: Pfanne/Topf/Wok/Blech/Form/Schüssel/
  Sieb/Mixer/Brett/Teller mit Zutaten-Symbolen) mit Gerät · Hitze darunter, ruhige Karte „Für diesen Schritt“ mit den Zutaten (`#ckBon`,
  fehlt ohne Zutaten). Den Papier-Bon mit Zackenrand und Schreibmaschinenschrift hat der Besitzer abgelehnt („passt nicht zum cleanen
  Design“): Systemschrift, nichts schief, Haarlinien (Abschnitt 27b). Skill-Runde (Abschnitt 27c): „Schritt n von m“ nur fürs Vorlesen
  (Kopfzeile, Linie und Punkte zeigen es schon), Punktreihe mit weichen Rändern, Fokusring in `--cLeaf`, Zeichnung blendet als Ganzes ein
  (nicht je Zutat – sonst läuft der Körnungs-Filter bei jedem Bild neu). Unslop-Runde (Abschnitt 27d): antippbare Zeiten im Dunkelmodus grün
  statt orange (galt im ganzen Standard-Look), „Timer starten“ als leiser grüner Knopf (nur „Weiter“ ist voll grün), Überschrift 600.
  Timer-Box (`ckRenderTimer()`): cook-timer.js meldet alle 0,5 s – läuft derselbe Timer, nur Zeit und Linie erneuern, bei gleichem Zustand
  nichts neu bauen (sonst verliert Tastatur/VoiceOver den Fokus); nach Start/Beenden springt der Fokus auf den neuen Knopf.
  **Zutatenbilder weggelassen (Nov. 2026, Besitzer: „Zutatenbilder ganz weglassen“, nachdem echte Fotos nicht in einheitlicher Qualität zu
  bekommen waren – Commons hat keine passende Serie und drosselt):** `#ckStage` zeigt nur noch „Gerät · Hitze“ als Zeile; `CS.scene()` und die
  Zeichnungen bleiben in cook-scene.js, werden aber nicht aufgerufen. Am iPad zwei Spalten (Abschnitt 27e). Die Angaben zu Zeichnungen unten
  gelten nur noch für `scene()`. **Richtung A2 (Nov. 2026, vom Besitzer festgelegt, Abschnitt 28 in `styles.css`, Festlegung in `docs/kochmodus-a2.md`):** ganzer
  Kochmodus im Feld-Grün (dunkel `#123120`), nur Weiß (was zählt) und Salbei `#BFE8CB` (Nebensächliches), Schrift „Koch Inter“ (variabel),
  Überschrift Inter 800 riesig, Text 430 groß, Nebensätze „, bis …“ und Klammern in Salbei (`.ckSub`, recipe.js), Zeiten fett weiß ohne Kapsel,
  Timer als dünne Riesenzahl + „Timer starten“ als Text, Zutaten ohne Karte (Menge weiß rechtsbündig, Name Salbei), Zurück/Weiter als Text;
  keine Schritt-Punkte mehr (Kopfzeile zeigt n/m). Überholt die Optik aus 27b–27e und die helle Variante aus Abschnitt 41 (nur im Kochmodus des
  Standard-Looks). Vorbereiten-Seite und Zutaten-Reiter ebenso ohne Karten (Abschnitt 28b: Titel wie die Schritt-Überschrift,
  Gruppen nur über Abstand; Zutaten = Haken · Menge weiß · Name Salbei, Zutaten des Schritts mit weißem Namen).
  Läuft der Timer des Schritts, steht er nur groß im Schritt (in der Leiste oben ausgeblendet, `ckSyncBar()`; im Zutaten-Reiter und in
  anderen Schritten wieder oben), „+1 Min“/„Beenden“ übereinander rechts neben der Zahl (28c).
  Überschrift, Gerät, Hitze, Zeit und Bild erkennt `assets/cook-scene.js` (`KOCHBUCH_COOKSCENE.analyze()/scene()`) aus dem Schritttext –
  keine Lookbehind-Regexe (alte iOS). Zutaten möglichst echt gezeichnet: unregelmäßige Formen (`blob()`), viele kleine Stücke (`pile()`),
  Licht-Verläufe je Zutat (`g…` in `DEFS`), leichte Körnung (`ckGrain`, ein Filter über alle Zutaten); Ansicht aller Zutaten zum Prüfen:
  `KOCHBUCH_COOKSCENE.scene("board", [{item:"Zwiebel"}])` je Zutat.
  Gerät: ausdrücklich genannte Geräte („in einer Pfanne“) zählen vor Tätigkeiten; nennt ein Schritt keins oder nur schwache Tätigkeiten
  (rühren, erhitzen, braten), bleibt das Gerät des vorigen Schritts (Topf/Pfanne/Wok; „backen“ nach der Auflaufform bleibt die Form); nie
  ein Schneidebrett als Ersatz, ohne Gerät kein Bild. Im Bild liegt alles, was in den letzten Schritten in dasselbe Gerät kam. Creme in
  Form/Schüssel wird zur Schicht (Kakao bestäubt sie, Biskuits liegen in Reihen). Schuss Likör/Aroma wird nicht gezeichnet. Zutat → Zeichnung (`iconOf()`): zählt nur der Kern des Namens („Hähnchenkeule in
  Kräutermarinade“ → Hähnchen, nicht Kräuter; vor „in/mit/oder“, Komma, Klammer), Vorregeln `PRE` (Pulver, Stärke, Essig, Fond, Pasten …)
  vor der Liste `ICONS`; allgemeines „Fleisch“ im Schritt holt die Fleisch-Zutat des Rezepts. Hähnchen hat drei Formen: Keule mit Knochen (`keule`), Flügel (`fluegel`),
  Brustfilet mit Grillstreifen (`brust`); ohne Knochen/in Streifen = Stücke (`haehnchen`). Gewürze liegen fein gestreut, nicht als Haufen.
  **Prüfen (Wunsch des Besitzers nach Tiramisu):** `node tools/cook-scenes.js ausgabe.txt [rezept]` listet je Schritt Überschrift,
  Gerät und Zutaten – nach Änderungen an cook-scene.js und bei neuen Rezepten durchsehen. Ab 768 px Raster mit Text links und Bild/Bon rechts, ab 1100 px drei Spalten.
- Rezeptliste (Standard seit Nov. 2026: untereinander, Abschnitt 33); als Raster mit 2 Spalten (Abschnitt 12, quadratische Fotos, nur
  Zeit statt Zeit + Portionen) unter „Mehr“ → „Rezeptliste“ umschaltbar (`kochbuch.ui.listView`,
  Klasse `listCards` auf `<html>`, schon im Kopf gesetzt). Kategorien-Seite = Kacheln (Foto, Name, Anzahl; jedes Foto nur einmal), Antippen →
  `/rezeptindex/?kategorie=…`. Menüzeilen, die eine Seite öffnen, zeigen „›“.
- Rezeptliste: eine wischbare Filterreihe (Kategorie, Favoriten, Schnell, Vegetarisch, Nie gekocht), Sortieren als
  Symbol rechts (angeschnittene Ränder blenden weich aus, `fadeL`/`fadeR`), Trefferzahl („8 von 63 Rezepten“), ✕ im Suchfeld. Wochenplan als gruppierte Liste, Einkaufs-Knopf
  nur mit geplanten Gerichten. Timer ohne Mitteilungs-Abo: Hinweis höchstens einmal pro Woche (`kochbuch.ui.timerPushHint`).
- Rezeptliste: Suche auch in Zutaten (mehrere Wörter = alle), Schnellfilter über `data-flags` der Karte
  (`schnell`, `veg` aus Kategorien/Tags) und „Nie gekocht“ (aus `kochbuch.stats`).
- Einkaufsliste: nach links wischen = löschen (Rückgängig über `KOCHBUCH_UI.toast(text, {label, run})`);
  „Erledigte löschen“/„Alles löschen“ ohne Rückfrage, mit „Rückgängig“ (`clearWithUndo`), nur sichtbar, wenn sie etwas tun;
  Kühltruhe genauso: Entfernen (auch per Minus auf 0) ohne Rückfrage, mit „Rückgängig“ (`assets/freezer.js`).
  lange drücken/Menge antippen = Blatt für Menge, Abteilung, Löschen. Korrigierte Abteilungen in
  `kochbuch.shopsections` (synchronisiert), Vorschläge beim Tippen aus `kochbuch.ui.shopfreq`.
  Gleiche Zutaten kommen zusammen: `shopName()` in `assets/utils.js` lässt Zubereitung weg („Knoblauch, fein gehackt“,
  „…, in Scheiben“ → „Knoblauch“; „(ca.)“, „für die Soße“), behält aber, was beim Kaufen zählt (gemahlen, frisch, Dose,
  optional). Zehe/Zehen usw. gelten als gleiche Einheit, „1–2“ zählt als 2, Zutaten ohne Menge legen sich zu einer
  vorhandenen, „(alternativ …)“ und „trocken“ fallen weg, „Kalte Butter – zum Fertigstellen“ verschwindet, wenn Butter schon
  draufsteht. Ältere Listen räumt `compactShopping()` beim Öffnen der Liste genauso auf.
  **Zusammenzählen (Dez. 2026, `shopKey()`/`addQty()` in utils.js):** EL mit TL (1 EL = 3 TL, Ergebnis in EL, wenn glatt), g/kg und ml/l, bei
  Flüssigem/Cremigem (`LIQUID`) auch g mit ml; „Stück“ = keine Einheit; Name in der Einzahl verglichen (`nameKey()`: Tomaten = Tomate, Eier = Ei),
  der längere Name bleibt. „Knoblauchzehe(n)“/„Porree-Stangen“ ohne Einheit → Knoblauch in Zehen/Porree in Stangen (`unitInName()`). Rezepte schreiben
  Knoblauch als `{ qty: 2, unit: "Zehen", item: "Knoblauch" }`; fremde Einheiten (cup, lb) umrechnen – `tools/recipe-check.js` warnt.
  Anzeige: Einheit passt zur Menge (`unitNumber()`: 1 Dose, 2 Dosen); was man nur ganz kauft (ohne Einheit, Dose, Packung, Bund …, `WHOLE`) wird
  aufgerundet, darunter „½ gebraucht“. Artikel-Blatt: „Aus dem Rezept“ (Links) und bei aufgerundeten Mengen „Der Rest passt zu:“ (Rezepte mit
  derselben Zutat aus `recipes-min.json`, Feld `i` = Zutatennamen).
  „Zur Liste“ lässt reine Verwendungszeilen weg (`usageBase()` in `assets/utils.js`: „Fett für die Form“ immer,
  „Mehl für die Arbeitsfläche“/„Öl zum Braten“ nur, wenn die Grundzutat schon im Rezept oder auf der Liste steht).
  REWE: keine Warenkorb-Schnittstelle, nur Suche (`REWE_SEARCH` in `assets/shopping.js`). „Bei REWE bestellen“ geht die
  offenen Artikel nacheinander durch (suchen → „Im Warenkorb“ hakt ab); im Artikel-Blatt „Bei REWE suchen“.

## Seitenwechsel (View Transitions)

Tab-Wechsel: alte Seite bleibt stehen, die neue blendet in 0,16 s darüber ein und ihr Inhalt gleitet 14 px herauf (`html.tabIn` bei `pagereveal`, `tabRise` 0,34 s; Klick auf einen Tab merkt das Ziel in `sessionStorage` `kochbuch.tabNav`, weil Safari `navigation.activation` nicht kennt,
nur Standard-Look, nicht von/zu Rezeptseiten; Besitzer: „keine Animation, wenn man auf Rezepte wechselt“ – das Überblenden allein war bei gleich aussehenden Köpfen kaum zu sehen) (`vtIn` in `assets/styles.css`; Dez. 2026 – vorher blendete die
alte zuerst ganz aus und auf dem iPhone blitzte in der Lücke die leere Feld-Farbe auf). Die untere Leiste hat **keinen** eigenen
`view-transition-name` mehr (iOS malte ihren Glas-Schnappschuss als getönten Kasten); sie ist auf beiden Seiten gleich und steht so still.
Während des Wechsels hat sie im Standard-Look kein Glas, sondern festen Grund (`html.vtSnap`, gesetzt bei `pageswap`/`pagereveal` im Kopf von
`_layouts/default.html`): iOS lässt `backdrop-filter` im Übergangsbild weg, sonst schien der Inhalt ungefiltert durch.
Das Rezeptfoto fliegt nur zwischen Karte und Rezeptseite: Listen haben **keine** festen `view-transition-name`s; auf der Rezeptseite trägt seit Dez. 2026 der
ganze Fotobereich `.recipePageHero` den Namen (nicht das `img`: das ragt fürs Dehnen über und lag im Übergang ungeschnitten über Blatt, Untertitel und Zurück-Taste),
die Zurück-Taste hat eine eigene Ebene `recipeback`; Foto-Paar trägt `view-transition-class: hero` (neues Foto sofort deckend, Kartenbild blendet aus), beim Öffnen
blendet die Liste mit aus (`html.vtHero`, Grund `--bg` hinter allem) – sonst schien sie durch die Lücke, in die das Foto fliegt; im Flug schneidet `heroTrim` die unteren 24 px weg (dort liegt
das Blatt mit „Kochen“, `.recipePageBody` margin-top:-24px), sonst deckte das Foto oben die Knöpfe ab;
das Skript im Kopf von `_layouts/default.html` vergibt den Namen bei `pageswap`/`pagereveal` an die angetippte,
sichtbare Karte (Name = `img-` + slugify der Rezeptadresse, wie auf der Rezeptseite).

Bewegung allgemein: nur `transform`/`opacity` animieren (keine Höhe/Breite/Filter), Kurven als Tokens
(`--easeSheet` für Sheets/Überlagerungen, `--easeIn` fürs Schließen, `--ease` für kleine Rückmeldungen).
Druck-Effekt `.isPressed` setzt `bindPressables()` in `assets/utils.js` bei Touch erst nach 70 ms und bricht bei
Fingerbewegung ab (kein Zucken beim Scrollen); `:active` nur für Maus. Kein `backdrop-filter` auf wiederholten
Elementen (nur die untere Leiste).

## Umbenannte Rezepte

Neue Rezeptdateinamen nur mit a–z, 0–9 und Bindestrich (keine Umlaute). Wird ein Rezept umbenannt, alte → neue Adresse
in `_data/renamed.yml` eintragen (und einen Eintrag in `_data/title_lang.yml` umbenennen): daraus entstehen die Weiterleitungen (`_redirects`), und `assets/account.js` stellt
gespeicherte Favoriten, Kühltruhe, Wochenplan und Notizen im Browser um. PDF in `assets/pdf/` mit umbenennen.

## GitHub Actions

- `check.yml`: bei jedem Pull Request bauen, `tools/smoke.js` (Seiten öffnen, JS-Fehler/fehlende Dateien) und
  `tools/flows.js` (alle Rezepte: Titel/Untertitel/Zutaten/Schritte, keine „[…|…]“/„Öl*“-Reste; Abläufe: Kochmodus,
  Zur Liste, Planen, Favorit, Kategorie-Kachel, Suche, Einstellungen) ausführen. Neue Abläufe dort mit aufnehmen.
  Lokal: Seite bauen, `python3 -m http.server 8411 --directory _site`, `node tools/smoke.js`, `node tools/flows.js`, `node tools/layout.js`.
  `tools/layout.js` (Dez. 2026): 375 × 667 in 100 % und 200 % Schrift – kein waagrechtes Scrollen, Querkarten gleich breit, nichts ragt
  rechts heraus, jedes Blatt liegt im Bild und sein Hauptknopf (`.btn.action`) ist ohne Scrollen sichtbar. Neue Blätter in `SHEETS` eintragen;
  lange Listen in Blättern: nur die Liste scrollt, der Knopf steht fest darunter (wie `#pantrySheet`, `#planSheet`).
  `tools/a11y.js` (Dez. 2026, auch im Check): Namen fürs Vorlesen, Tippflächen ≥ 44 (unsichtbar vergrößert per `::after` zählt), role-Knöpfe mit
  Tastatur-Fokus, Bilder mit alt, doppelte ids; Blätter: Fokus springt hinein, Escape schließt, Fokus zurück. Neue Seiten/Blätter dort eintragen.
  Kontrast aller Skins (Dez. 2026 geprüft, Fixblöcke „Prüfrunde neue Funktionen“ am Ende der Skin-Dateien): Retro heißt `html.retro`, nicht
  `skin-retro`; Brandbrief-Flächen sind heller (`--fill` weiß 16 %, auch auf `body` setzen), damit Schwarz lesbar bleibt.
- Beide Workflows laufen auf `ubuntu-24.04` (Nov. 2026: `ubuntu-latest` = 26.04 bietet Ruby 3.3.6 aus `.ruby-version` nicht mehr;
  `.ruby-version` nicht ändern, ohne den Cloudflare-Build mitzudenken).
- `pdfs.yml`: nach Änderungen an Rezepten auf `main` fehlende PDFs erzeugen (`tools/build-pdfs.js --missing`) und committen.

## Offline (`sw.js`)

Seiten netzwerk-zuerst mit 3-s-Zeitlimit, danach aus dem Cache (Start und Rezeptliste: Cache zuerst, siehe „Performance“); CSS/JS/Bilder Cache-zuerst (Treffer auch mit anderem `?v=`).
Beim Aktivieren werden alle Rezeptseiten aus `/offline.json` vorgeladen (ohne Bilder). Bei Änderungen an `sw.js`
`VERSION` hochzählen. Offline-Test: Server beenden statt Playwright-`setOffline` (gilt nicht für den Service Worker).

## PDF-Export

„Als PDF speichern“ im Rezept-Menü erzeugt das PDF im Browser mit jsPDF (`assets/vendor/jspdf.umd.min.js`,
`assets/recipe-pdf.js`) und öffnet das Teilen-Menü (iPhone: „In Dateien sichern“). `window.print()` funktioniert in der
iOS-Homescreen-App nicht, daher ist „Drucken“ auf Touch-Geräten ausgeblendet.
Standardweg: vorab erzeugte PDFs in `assets/pdf/<name>.pdf` (Originalportionen), die der Knopf nur lädt und teilt.
Nur bei geänderten Portionen wird live mit jsPDF erzeugt; schlägt das fehl, kommt das vorab erzeugte PDF.
**Nach Änderungen an Rezepten oder neuen Rezepten die PDFs neu erzeugen:** Seite bauen, lokal ausliefern,
`node tools/build-pdfs.js`, erneut bauen (siehe Kopf von `tools/build-pdfs.js`). Fehlt ein PDF, wird live erzeugt.

## Rezepte

Markdown in `_recipes/`, Bilder in `recipes/images/` (Dateinamen ohne Umlaute/Leerzeichen).
**Namen:** `title` = der echte, gängige Name des Gerichts, so wie man es kennt (Philly Cheesesteak, Pad Kra Pao,
Chicken Korma, Spaghetti Bolognese) – nicht eindeutschen, nichts erfinden, keine Fantasie-Mischungen. Kurz (≤ ~40 Zeichen),
deutsche Beschreibungen mit „Soße“, keine Werbe-/Quellenzusätze.
`subtitle:` = kurze deutsche Beschreibung bzw. Beilagen (z. B. „Ragù di Manzo“ – „Schmorfleisch vom Rind auf Paccheri“,
„Hähnchenbrust in Pfefferrahmsoße“ – „mit Romanesco und Kartoffelpüree“); bei fremdsprachigen Namen immer setzen.
Steht unter dem Rezeptnamen und im PDF.
**Zwischenüberschriften in Zutaten:** `- { section: "Knusperpanade" }` (Rezeptseite: eigene Gruppen, Kochmodus, PDF;
Einkaufsliste/Wochenplan überspringen sie; `KOCHBUCH_UTILS.sectionOf()`). Im Formular eine Zeile mit „## “ (oder „*…*“, „…:“).
Herkunft in `source:` (z. B. „HelloFresh“, „Fallow“; erscheint als „nach …“), nicht als Tag.
**Heißluftfritteuse:** bei frittierten Rezepten und Ofen-Beilagen eine `airfryer:`-Variante überlegen (siehe oben). **Beilagen:** fehlt eine Sättigungsbeilage (Reis, Brot, Kartoffeln …), `sides:` aus `_data/sides.yml` setzen (siehe „Beilagen zur Auswahl“).
**Einheitlicher Stil:** Schritte im Infinitiv („Backofen vorheizen“, nicht „Heize …“), Mengen nur für die Rezept-Portionen
(keine „[1,5 EL | 2 EL]“, keine Sternchen), keine Markennamen von Gewürzmischungen („Paprika-Gewürzmischung“ statt
„Hello Paprika“), „Soße“ statt „Sauce“ (außer Eigennamen wie Worcestersauce), Tipps unter `## Tipps` statt als Schritt,
keine Quellen-Links im Text. Zeitangaben: Spanne „25–35 Min“ (Halbgeviertstrich, ohne „ca.“), sonst „ca. 55 Min“,
„ca. 1 Std 30 Min“; Wartezeiten dahinter („ca. 45 Min + über Nacht marinieren“). Der Import per Link räumt Schritte
schon so auf (`tidyStep()`, `sourceName()` in `worker/index.js`).
**Tags:** nur aus `_data/tags.yml` (schönerer Anzeigename optional in `_data/tag_labels.yml`) (klein, Deutsch: Hauptzutat, Küche ohne eigene Kategorie, Eigenschaft); nichts,
was schon `category`/`categories` sagt, keine Gerichtsnamen. „vegetarisch“ als Tag nur, wenn die Kategorie
„Vegetarisch“ nicht passt (z. B. Süßes, Brot); der Schnellfilter „Vegetarisch“ wertet beides aus. **Rein pflanzliche Rezepte bekommen
zusätzlich den Tag „vegan“** (kein Ei, Milch, Butter, Käse, Sahne, Joghurt, Honig …; Dez. 2026: Dal, Tandoori Gobi). Karten und Rezeptseite zeigen
dann Blatt + „Vegan“ bzw. „Vegetarisch“ (`metaDiet`/`kvDiet`, nur ohne Fleisch-/Fisch-Kategorie), die Rezeptliste hat den Filter „Vegan“.
Titel ändern ändert die Adresse nicht (kommt aus dem Dateinamen); danach PDFs neu erzeugen.
Hauptkategorie (`category:`) und optionale weitere (`categories: ["Italienisch", …]`) immer aus
`_data/categories.yml` wählen (25 Kategorien in fünf Gruppen, Zwischenüberschriften aus `_data/category_groups.yml`):
**Anlass** Schnell · Meal Prep · Wochenendprojekt (lange/aufwendig, Vorlauf) — **Gericht** Pasta · Curry · Bowls & Salate ·
Burger & Sandwiches · Pizza & Brot · Knusprig & Frittiert · Suppen & Eintöpfe · Schmorgerichte — **Hauptzutat** Hähnchen ·
Rind (Stücke/Steak) · Hackfleisch · Schwein · Ente · Fisch · Vegetarisch — **Küche** Amerikanisch · Italienisch · Indisch ·
Asiatisch · Mexikanisch — **Süßes & Basics** Süßes & Backen · Saucen & Basics.
Hauptkategorie = Art des Gerichts, sonst die Hauptzutat; Hauptzutat und Küche zusätzlich unter `categories`.
Hauptzutaten, „Amerikanisch“ und „aufwendig“ sind keine Tags mehr (stehen in den Kategorien).
„Schnell“ = Zeitangabe höchstens 30 Min ohne Wartezeiten; „Meal Prep“ = lässt sich gut vorkochen und aufwärmen. Einkaufsliste sortiert Zutaten per Stichwort nach Supermarkt-Abteilung (`assets/shopping.js`,
`KEYWORDS`); neue Zutaten, die unter „Sonstiges“ landen, dort ergänzen.
**KI-Fotos (Okt. 2026, Stil vom Besitzer):** Prompt je Rezept in `tools/image-prompts.json` (Gericht + gemeinsamer Stil:
heller greige Steintisch, weiches Seitenlicht, warmweißes Keramikgeschirr, skandinavisch-minimalistisch, 16 : 9), erzeugt mit
Canva `generate-image` (`LANDSCAPE_16_9`); `canva_media_id` = schon erzeugt. Canva-Kontingent ist begrenzt (Okt. 2026 nach
9 Bildern erschöpft). Herunterladen geht aus dem Container nicht: `get-assets` liefert nur eine signierte 200-px-Vorschau
(`media.canva.com`, andere Größen → 403). Der Besitzer lädt das Bild über den Canva-Link (`https://www.canva.com/M/<canva_media_id>`)
selbst und setzt es per „Rezept bearbeiten“ ein; bis dahin Rezept ohne `image:` anlegen (Karte zeigt die Platzhalter-Kachel).
Neue Bilder mit `python3 tools/optimize-images.py recipes/images/<bild>.jpg` vorbereiten: schneidet links
und rechts je 7 % ab (KI-Wasserzeichen, Motiv bleibt mittig) und erzeugt `-480.webp`/`-960.webp`. Ohne WebP fällt die Seite aufs JPG zurück.
Wenn bestehende Bilder geändert werden: `image_version` in `_config.yml` hochzählen (Cache-Busting).
Ohne Pillow (im Container kaputt) entstehen fehlende WebP-Dateien auch im Browser: Canvas `toDataURL('image/webp', 0.78)` in 480/960 px.
**Prüfen nach neuen/geänderten Rezepten:** `node tools/recipe-check.js [name]` (Dateien: Pflichtfelder, Kategorien/Tags, Zeitformat, Foto/WebP,
PDF, Bordeaux-`CUT`, Stil, `prep:`, vegan/vegetarisch) und mit `--site` (Seite ausliefern) auch Einkaufs-Abteilung „Sonstiges“ und Kochmodus.
Mit Namen zeigt es zusätzlich die Vorbereiten-Liste. Im GitHub-Check läuft es ohne `--site` (nur ✗ lässt ihn scheitern).
