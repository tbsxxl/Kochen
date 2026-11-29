# Farbenlehre (neuer Skin, Dez. 2026)

Wunsch des Besitzers: ein Skin mit Farben aus Sanzo Wadas „A Dictionary of Color Combinations“. Zehn Entwürfe (bencium-innovative,
Runde 1), je eine Kombination des Buchs; gewählt: Entwurf C „Lehrbuch“ (Kombination 190). Farbwerte aus dem freien Datensatz
github.com/mattdesl/dictionary-of-colour-combinations (nur zum Nachschlagen, nicht im Repo).

- **Farben:** Elfenbein `#EBD3A2` (Ivory Buff), Schwarz `#111314` (12,8 : 1), Englischrot `#D96629` – auf Elfenbein zu schwach (2,4 : 1),
  darum abgedunkelt auf `#A4441A` (4,3 : 1) und nur für große, fette Schrift (Titel, Rezeptnamen, Kategorien, Schrittnummern, Fortschritt).
- **Schrift:** Fraunces 800 eng für Titel, Inter für alles Kleine.
- **Aktives:** schwarze Fläche mit Elfenbein-Schrift (Reiter, Kochen, Weiter, Zeiten, Timer). Keine Kartenflächen, Haarlinien.
- **Startseite** (`.fbHero` in `farbenlehre.js`): Name · Datum, „Heute für dich“, Gericht riesig in Englischrot, Untertitel, Zeit;
  Kategorien in Fraunces rot mit Anzahl, „Alle n Rezepte“.
- **Rezeptseite:** Foto, darunter der Name groß in Englischrot, Untertitel in Inter.
- **Kochmodus:** Elfenbein, Schritt in Fraunces schwarz, Fortschritt rot, Weiter schwarz.
- In `PURE` und `FX_JS` (`skins.js`), Vorschaubild `assets/skins/farbenlehre.jpg`, Kachel in `_layouts/default.html`.
