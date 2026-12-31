# r206: Nur eine Rabattart pro Bon

Feature-ID: **KC-KASSE-EINE-RABATTART** · Programmstand r206 (`0.31.3.6-r206-eine-rabattart`) · Entscheidung Betreiber 31.12.2026: keine doppelte Rabattierung, nur eine Variante möglich

## Was sich ändert

- **Entweder Positionsrabatt oder Gesamtrabatt:** Hat der Bon eine Art, ist die andere grau. Mehrere Positionsrabatte in einem Bon gehen weiter, auch mit verschiedenen Prozentsätzen.
- **Grau, aber antippbar:** Ein Tipp nennt den vorhandenen Rabatt und fragt „Behalten“ oder „Wechseln“. „Wechseln“ entfernt den alten Rabatt und führt zum neuen.
- **Alle Wege:** Bonzeile, RABATT, SONDER, Zahlenblock (% Rabatt) und Händler-Ausweis prüfen an einer Stelle (`rabattArtFrei` in `pos/app.js`).
- **Händler-Ausweis:** Er zählt als Gesamtrabatt. Bei vorhandenem Positionsrabatt fragt die Kasse, bisher lehnte sie den Ausweis ab.
- **Geparkte Bons:** Kommen beim Anhängen beide Arten zusammen, bleibt der Positionsrabatt, der Gesamtrabatt entfällt. Die Kasse meldet „bitte Rabatt prüfen“.
- **Rabatt ohne Wirkung:** Bleibt durch das Aufrunden auf 20 Cent kein Nachlass, sagt die Kasse das und setzt keinen Rabatt.

Die Rechenregeln (Aufrunden auf 20 Cent, kein Rabatt auf Pfand) ändern sich nicht. Die Taste RABATT bleibt bei jedem Rabatt rot (KC-KASSE-RABATT-PULS); bei Positionsrabatt führt sie zur Rückfrage.

## Grenzen

- Ein offener Bon, der vor dem Update schon beide Arten hatte, behält seinen Preis. Auch bisher galt je Artikel nur eine Art.
- Ob ein Rabatt wirkt, wird beim Setzen geprüft, nicht nach späteren Mengenänderungen.

## Prüfung

`tests/r206-eine-rabattart.test.cjs` (Kasse und Schulung im Browser, alle Wege).

## Am Stand prüfen

1. Gesamtrabatt geben, dann die graue %-Taste einer Zeile antippen: Die Rückfrage kommt, „Behalten“ ändert nichts.
2. Positionsrabatt geben, dann einen Händler-Ausweis scannen: Die Rückfrage kommt, „Wechseln“ setzt den Händlerrabatt.
