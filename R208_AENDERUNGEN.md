# r208: Suche mit großen Tasten, Treffer direkt in den Warenkorb

Feature-ID: **KC-KASSE-SUCHE-DIREKT** · Programmstand r208 (`0.31.3.6-r208-suche-direkt`) · Entscheidung Betreiber 01.01.2027: Tasten größer, gefundener Artikel gleich in den Warenkorb, so wenig Klicks wie möglich

## Was sich ändert (gegenüber r207)

- **Große Tasten:** Die Tastatur geht über die ganze Bildschirmbreite. Tasten quer etwa 122 × 63 px (vorher 59 × 43), hochkant 74 × 92 px (vorher 35 × 73).
- **Direkt in den Warenkorb:** Bleibt beim Tippen genau ein Artikel übrig, kommt er ohne Antippen in den Bon. Das Feld wird grün und nennt ihn.
- **Nummer:** Eine vollständige Nummer bucht sofort, wenn kein anderer Artikel damit beginnt.
- **Weitertippen:** Wer das Wort zu Ende tippt, bucht nicht doppelt. Passt ein Zeichen nicht mehr zum Artikel oder war 2,5 s Pause, beginnt die nächste Suche.
- **Kassiertasten frei:** GESAMT, BAR, KONTO, RÜCKGELD, SONDER und PFAND sind auch während der Suche erreichbar. Die Grenze aus r207 entfällt.
- **Menge:** Während der Suche erscheint kein Mengenfenster. Die Zahlen 1 bis 6 über dem Warenkorb bleiben frei.

## Wann weiter angetippt werden muss

Mehrere Treffer, weniger als 3 Zeichen, Tippfehler, Treffer mitten im Wort, Freie Zahlung und Rückgaben (Geld geht raus).

## Prüfung

`tests/r207-artikelsuche.test.cjs` (erweitert; quer, kleines Tablet, hochkant; Kasse und Schulung).

## Am Stand prüfen

1. SUCHE antippen und einen Artikel tippen, bis er von selbst im Bon steht. Dann gleich den nächsten.
2. Danach BAR antippen: Der Bon wird kassiert, die Suche ist zu.
