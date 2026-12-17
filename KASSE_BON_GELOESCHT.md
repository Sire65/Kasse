# KC-KASSE-BON-GELOESCHT und KC-KASSE-HH-REITER

**Wunsch Betreiber 17.12.2026.**

## 1. Meldung „Bon wurde gelöscht“ (KC-KASSE-BON-GELOESCHT)
Oben in der Meldungszeile steht **„Bon wurde gelöscht“**, immer wenn ein Bon bzw. Warenkorb gelöscht wurde:
- Taste **BON 🗑** (offenen Bon verwerfen, nach der Rückfrage)
- der **letzte Artikel** wird einzeln storniert (🗑 an der Zeile) oder mit **−** auf 0 gesetzt – der Bon ist damit weg
- ein **geparkter Bon** wird verworfen: „Geparkter Bon wurde gelöscht“

Die Meldung steht auch im Meldungsverlauf (↶). Nicht gemeldet wird: Rückfrage abgebrochen, ein Artikel von mehreren
storniert (dafür bleibt die bisherige Meldung mit dem Artikelnamen) und ein bezahlter Verkauf – das ist kein Löschen.
Am Storno-Protokoll ändert sich nichts.

## 2. Reiter „Happy Hour“ nur bei laufender Happy Hour (KC-KASSE-HH-REITER)
- Der Reiter aus dem Happy-Hour-Zeitplan erschien schon bisher nur, solange die Happy Hour läuft.
- Neu: eine im PC-Manager angelegte **Warengruppe** mit dem Namen „Happy Hour“ (auch „Happy-Hour“/„Happyhour“)
  wird ebenfalls nur gezeigt, solange die Happy Hour läuft. Vorher stand sie dauernd da.
- Ohne den Reiter teilen sich die übrigen Reiter die Breite (im Test 100 px statt 72 px je Reiter).
- Behoben: Warengruppe und Zeitplan-Reiter gleichen Namens standen bei laufender Happy Hour doppelt da.
- Stand man beim Ende der Happy Hour auf dem Reiter, springt die Kasse auf die erste vorhandene Gruppe (wie bisher).

## Dateien
- `pos|schulung/pos/app.js` (voidBon, Artikel-Storno, `categories()`), `pos|schulung/pos/kc-oberflaechen-anwenden.js`
  0.9.23 (geparkter Bon), Build `0.31.3.6-r112-bon-geloescht`
- Test: `tests/kasse-bon-geloescht.test.cjs` (Kasse und Schulungskasse, 34 Prüfungen)

## Definition of Done
- [x] Meldung bei BON 🗑, letztem Artikel storniert, letztem Artikel auf 0
- [x] Keine Meldung bei abgebrochener Rückfrage, Teil-Storno, bezahltem Verkauf
- [x] Kein Reiter „Happy Hour“ ohne laufende Happy Hour, auch nicht als Warengruppe; übrige Reiter gleich breit
- [x] Reiter bei laufender Happy Hour genau einmal
- [x] Gegenprobe: ohne die Änderung schlägt der Test fehl
- [x] Kasse und Schulungskasse, Buildkennungen erhöht, Rechner neu gebaut
- [ ] Geparkten Bon verwerfen: Meldung eingebaut, aber nicht durch einen eigenen Testschritt abgedeckt
