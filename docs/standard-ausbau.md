# Standard-Ausbau (Dez. 2026)

Besitzer: „Mach alle Vorschläge ohne Entwurfsrunde, nutze alle Skills.“ Neun Vorschläge, alle umgesetzt; CSS in Abschnitt 50 von
`styles.css` (gilt über Tokens in allen Skins, nur Fotofarbe und Tageszeit-Zeile sind Standard-only).

1. **Wann anfangen?** (`assets/start-plan.js`, `#startPlan` unter den Rezept-Infos): „Essen heute um 19:00“ (Zeit pro Gerät,
   `kochbuch.ui.eatTime`; Tag = frühester geplanter Tag ab heute), daraus rückwärts: Anfangen, Backofen an (erster Ofen-Schritt nach dem
   Vorheizen, Anteil an der aktiven Zeit, 15 Min vorher), Marinieren/Teig/Vorlauf (vorher) bzw. Kalt stellen (nachher). Zerlegen der
   Zeitangabe: `timeParts()` in `utils.js` (Spannen = oberer Wert, „über Nacht“ = 20 Std, also Vorabend). „In den Kalender“ = .ics mit Erinnerung.
2. **Vorratscheck** („Zur Liste“ öffnet `#pantrySheet`): abhaken, was da ist; Salz, Pfeffer, Öl, Wasser vorab abgehakt, außerdem alles, was
   auf dem Gerät zweimal als „da“ abgehakt wurde (`kochbuch.ui.pantry`). Nur der Rest kommt auf die Liste. `tools/flows.js` tippt „Auf die Liste“.
3. **Mengen:** Stück/EL/TL als Brüche (½, ¼, ¾, 1½) in `roundSmart()`; `tryNum("")` ist jetzt `null` (vorher 0 → „Salz 0“), liest auch „1½“.
4. **Kurzbefehle am App-Symbol** (`manifest.json` `shortcuts`): Liste, Plan, „Was koche ich heute?“, Suchen (`/rezeptindex/?fokus=suche`).
5. **Startseite nach Tageszeit** (`assets/home-day.js`, `#stdDay` unter dem Satz im Feld): Marinieren-Hinweis (auch für morgen), „In 2 Std 25 Min
   anfangen“, „Jetzt anfangen“ + Kochen, nach dem Essen bzw. wenn heute gekocht „Wie war …?“ mit Sternen (`kochbuch.notes`).
6. **Wochenplan ziehen** (`plan.js`): Gericht 350 ms drücken, auf einen Tag ziehen; Ziel-Tag mit grünem Rand, am Rand scrollt es mit.
7. **Fotofarbe** (Ende von `recipe.js`): Farbton der kräftigsten Bildteile (Tisch/Teller zählen nicht), fest 62 %/44 %, ganz leicht unter das Foto
   gemischt (oben 11 %, ausblendend). Vorher kam ein blasses Beige heraus – Sand ist im Standard-Look unerwünscht, darum nur der Farbton.
8. **Abschluss im Kochmodus** (`#cookDone`): nach „Fertig“ rundes Foto, „Guten Appetit!“, Sterne, Schließen. Einziger Moment mit Bewegung
   (selten → darf): Foto steigt auf, Texte versetzt; bei „Bewegung reduzieren“ nur Einblenden.
9. **Ohne Hände:** Sprachsteuerung im Kochmodus (Mikrofon-Knopf `#cookVoice`, nur mit Spracherkennung im Browser): „weiter“, „zurück“,
   „Timer“, „vorlesen“. Wischen und Antippen des Schritts gab es schon; die stehende Timer-Mitteilung zeigt die Endzeit am Sperrbildschirm.
