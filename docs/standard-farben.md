# Farbwelten im Standard-Look (Dez. 2026)

Wunsch des Besitzers: „beim Standard-Skin ein paar Farbauswahlen – drei Trendfarben wie Bordeaux und vier Farbkombis aus dem Buch“
(Sanzo Wada, „A Dictionary of Color Combinations“). Auswahl unter „Mehr“ → „Skin“ → oben „Farbe“ (nur bei Standard sichtbar),
gespeichert pro Gerät in `kochbuch.ui.stdColor`, gesetzt als `html[data-std]` schon im Kopf (kein grünes Aufblitzen), Statusleiste über
`KOCHBUCH_STD_COLORS` in `_layouts/default.html`. CSS: Abschnitt 51 in `styles.css`; alle Grüntöne des Standard-Looks laufen über
`--sF` (Feld hell, = Antippbares im hellen Modus), `--sFD` (Feld dunkel), `--sA` (helle Zweitfarbe auf dem Feld, sonst Salbei),
`--sLD` (Antippbares im Dunkelmodus), `--sSoft`/`--sSoftD` (Tönungen). Rückfall ist immer Basilikum – Skins sind nicht betroffen.

| Schlüssel | Name | Feld | Feld dunkel | Zweitfarbe | Dunkel antippbar |
|---|---|---|---|---|---|
| basilikum | Basilikum (Standard) | #1D4A33 | #123120 | #BFE8CB | #7EC48A |
| bordeaux | Bordeaux (Trend) | #5A1A26 | #3A1018 | #F2C4CB | #F0A7B3 |
| mokka | Mokka (Trend, nach „Mocha Mousse“) | #4A3328 | #2E1F18 | #E9CDB4 | #D9B08E |
| mitternacht | Mitternacht (Trend, Navy + Butter) | #1F2A44 | #121A2C | #F3D27A | #9FB5E0 |
| wada27 | Schiefer & Rosa – Wada Nr. 27 (Slate Color + Corinthian Pink) | #34454C | #212D32 | #F8B6BA | #F8B6BA |
| wada42 | Violett & Ocker – Wada Nr. 42 (Violet + Yellow Ocher) | #4F4086 | #2F2652 | #E2B540 | #E2B540 |
| wada151 | Petrol & Schwefel – Wada Nr. 151 (Vandar Poel's Blue + Sulpher Yellow) | #064F6E | #043246 | #F5ECC2 | #8FC9E0 |
| wada16 | Ziegel & Hellblau – Wada Nr. 16 (Vandyke Red + Pale King's Blue) | #82241F | #521612 | #A7D4E4 | #A7D4E4 |

Wada-Werte aus dem freien Datensatz (github.com/mattdesl/dictionary-of-colour-combinations, `colors.json`). Ausgewählt per Skript aus allen
348 Kombinationen: eine dunkle Farbe mit ≥ 7 : 1 zu Weiß und eine helle mit ≥ 4,5 : 1 dazu; dann vier verschiedene Farbtöne (kein Grün –
das ist Basilikum, kein Weinrot – das ist Bordeaux). Kontrolle: Feld/Weiß ≥ 8,7 : 1, Zweitfarbe/Feld ≥ 4,5 : 1 (Violett & Ocker genau 4,5),
Dunkel-antippbar/Schwarz ≥ 10 : 1. Feld-Farben = Wadas Originalwerte; „Feld dunkel“ und „Dunkel antippbar“ sind davon abgeleitet.
Kategorie-Farben (Kapseln wie „Schmorgerichte“) und das Logo bleiben unverändert.
Blätter (Schlussseite, Wirbel bei „Gekocht“, leere Zustände) folgen der Farbwelt: `leafCols()` in skins.js mischt Zweitfarbe/Feld; leere Zustände per Maske + Verlauf.
