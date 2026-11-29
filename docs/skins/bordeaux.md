# Bordeaux (neuer Skin, Dez. 2026)

Wunsch des Besitzers nach einem Bildschirmvideo einer KI-gebauten Restaurant-Seite: Weinrot und Creme, große Serifen-Versalien,
beim Scrollen „tanzen“ die Zutaten um das Gericht, am Ende „Dein Tisch wartet“. Zuerst nur Pasta al Tartufo, dann auf Wunsch des Besitzers
(„wenn das jetzt noch für alle Rezepte geht ein Traum“) für alle 76 Rezepte.

## Farben und Schrift
- Weinrot `#5A1520` (Feld, Aktives, Kochen), Creme `#F3EADB` (Blatt), Tinte `#2A1414`, Gedämpft `#6B524D` (5,9 : 1 auf Creme).
- Titel Fraunces 300 in Versalien, eng; Beschriftungen „Skin Garamond“ kursiv; Kleines Inter.
- Keine Kartenflächen, Haarlinien statt Rahmen.

## Startseite
`.boHome` im Weinrot-Feld: Zeile „Tobis Kochbuch · Datum“, „Heute auf dem Tisch“, Name des Gerichts riesig, Untertitel.

## Rezeptseite: Sequenz (`sequence()` in `bordeaux.js`)
Für alle Rezepte mit Eintrag in `CUT` (Lage der Schale im Foto in Prozent: Mitte, Halbachsen – je Rezept von Hand gemessen,
mit einem Kontaktbogen aller Fotos und eingezeichnetem Oval geprüft). **Neue Rezepte: Eintrag ergänzen**, sonst zeigt die Seite das
normale Foto. Fotos ohne WebP laden das JPG; das Seitenverhältnis kommt aus dem Foto.
Titel: so groß wie möglich, `layout()` verkleinert ihn, bis kein Wort breiter ist als die Spalte (keine Trennung mitten im Wort).
Zutaten: höchstens 7, ohne Zubereitung/Klammern/„oder …“; die Plätze ergeben sich aus der gemessenen Höhe jeder Beschriftung.
Stehender Raum `.boSeq` (340svh, Bühne sticky), Fortschritt aus der Scroll-Position, nur transform/opacity:
1. Weinrot, Kategorie, Name riesig, Untertitel; Teller ganz nah darunter (Handy) bzw. rechts daneben (breit).
2. Teller zoomt auf, der Grund wird Creme, „Was hineinkommt / Das Zutaten-Ballett“.
3. Die echten Zutaten (bis 7) schweben nacheinander mit Haarlinie an ihren Platz: breit links/rechts um die Schale,
   am Handy rückt der Teller nach links aus dem Bild und die Zutaten stehen rechts untereinander.
4. Zutaten treten zurück, Teller wird kleiner, „Dein Tisch wartet.“ + Kochen (öffnet den Kochmodus) + Link zu Zutaten & Zubereitung.

Der Teller ist ein elliptischer Ausschnitt des Originalfotos (`border-radius:50%` + `overflow:hidden`) – das Foto bleibt unverändert.
Das normale Rezeptfoto bleibt für Vorlesen im Dokument (visuell versteckt, `html.boSeqOn`). „Bewegung reduzieren“: keine Sequenz,
normales Rezeptfoto. Weitere Rezepte: Eintrag in `CUT` ergänzen.

## Kochmodus
Creme, Kopf Weinrot, Schritt in Fraunces, Gruppen kursiv in Garamond, Weiter/Haken/Timer weinrot.
