# Standard-Look: Startseite M1 (Dez. 2026)

Entwurfsrunde (bencium-innovative) für die Startseite im Standard-Look, innerhalb der Markthalle-Regeln (Feld `#1D4A33`, weißes Blatt,
Systemschrift 600, Grün nur für Antippbares, keine Versalien). Zehn Entwürfe A–J; der Besitzer wählte C („Heute und Morgen“) und G
(„Ein Satz“), aus der Mischung M1–M4 dann **M1**.

- **Im Feld** (`.stdPlan` in `_layouts/home.html`, gefüllt vom Heute-Skript): der Tag als Satz, Gericht in Salbei `#BFE8CB`:
  „Sonntag. Heute gibt es *Short Ribs*.“ Darunter zwei Zeilen (antippbar, ≥ 44 pt): **Heute** (Gericht, Zeit · Portionen) und
  **Morgen** (aus `kochbuch.plan`; „Reste: …“ bei `leftover`; sonst „Noch nichts geplant“ in Salbei + „Planen“ → Wochenplan).
- **Ohne Plan für heute** (M4): „Sonntag. Noch nichts geplant – wie wär’s mit *…*?“ mit dem Tagesvorschlag (nie dasselbe Gericht wie
  in der zweiten Zeile); erste Zeile „Vorschlag“. Die zweite Zeile zeigt morgen, sonst das nächste Geplante der kommenden Tage mit Wochentag
  („Mittwoch“). Die Heute-Karte mit Foto zeigt wie bisher das nächste Geplante („Morgen geplant“).
- Die Datums-Überschrift `#homeGreeting` bleibt fürs Vorlesen (nur optisch ausgeblendet, `body.stdPlanOn`).
- **Auf dem Blatt** nach der Heute-Karte: „Kategorien“ mit den vier größten (Name grün, Anzahl grau), „Alle“ → Kategorien-Seite.
- CSS: Abschnitt 49 am Ende von `assets/styles.css`; in Skins und Retro ausgeblendet.
