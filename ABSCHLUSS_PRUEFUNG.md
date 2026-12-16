# Plausibilitätsprüfung vor jedem Tagesabschluss

Feature-ID: **KC-KASSE-ABSCHLUSS-PRUEFUNG** · Stand 12.12.2026 · Kasse: `kc-abschluss-pruefung.js` 1.0.0,
`kc-abschluss-fern.js` 1.1.0, `kc-sync-remote-command.js` 1.5.0, `kc-abschluss-schnell.js` 1.0.1,
`app.js` `0.31.3.6-r98-abschluss-pruefung` · PC-Manager: `kc-abschluesse-manager.js` 0.4.0

## Anlass (Markttag 11./12.12.2026)

* Kasse 1 wurde am 12.12. um 09:46 Uhr von zu Hause versehentlich abgeschlossen. Im Abschluss war nur das Wechselgeld
  (739,50 €), kein Verkauf (closingId `78701eb6-3fd7-4fe9-b3cf-e778b4e1d4cd`).
* Bei Kasse 2 (Abschluss 12.12. um 11:01 Uhr, Markttag 11.12.) landete das Wechselgeld vom 12.12. früh (739,50 €) im
  Abschluss vom Vortag.
* Am 11.12. um 22:31 Uhr gab es an Kasse 1 zwei leere Abschlüsse über 0 €, weil mehrfach gedrückt wurde.

## Was geprüft wird

Die Prüfung läuft vor jedem Abschluss: am Tablet, beim Fern-Abschluss und schon im PC-Manager vor dem Absenden.

| Hinweis | Wann |
|---|---|
| Kein Verkauf | Seit dem letzten Abschluss gab es keinen Verkauf, nur Wechselgeld oder eine Nachfüllung. |
| Leerer Abschluss | Kein Verkauf und kein Geld, also 0 €. |
| Kurz danach | Der letzte Abschluss dieser Kasse liegt weniger als 30 Minuten zurück. |
| Wechselgeld vom neuen Markttag | Wechselgeld oder Nachfüllung stammt von einem späteren Markttag als die Verkäufe. |
| Mehrere Markttage | Die Verkäufe in einem Abschluss stammen aus mehr als einem Markttag. |

Markttag ist der Kalendertag der Buchung, wie bei „Für welchen Markttag?“ (`KC-KASSE-ABSCHLUSS-MARKTTAG`). Ohne
Auffälligkeit bleibt alles wie bisher: Es erscheint keine Rückfrage, und der Abschluss ist Feld für Feld unverändert.

## Am Tablet

Wenn etwas auffällt, erscheint nach „Abschließen“ eine klare Meldung. Sie nennt den Kassennamen und das Soll und hat
diese Knöpfe:

* **Abbrechen:** Es wird nichts abgeschlossen. Der Tagesabschluss bleibt offen.
* **Trotzdem abschließen:** Es entsteht der gewohnte Abschluss. Die Hinweise stehen im Feld `pruefungTrotzdem`.
* **📅 Nur bis zum Markttagwechsel abschließen:** Diesen Knopf gibt es nur beim Wechselgeld vom neuen Markttag.
  Abgeschlossen werden dann nur die Buchungen bis kurz vor dem ersten Posten des neuen Markttags (`periodEnd` liegt vor
  `createdAt`, Feld `bisMarkttagwechsel: true`). Das neue Wechselgeld bleibt für den nächsten Abschluss offen.

Die Rückfrage gilt für beide Wege, die Abschluss-Karte (schlichte Ansicht) und Kassenfunktionen → Tagesabschluss.

## Fern-Abschluss (von zu Hause)

* Bei einer Auffälligkeit zeigt das Tablet **kein** Fenster und schließt auch nach 3 Minuten **nicht** selbst ab.
* Das Tablet meldet `abschluss_status` mit `status: "warnung"` an den PC-Manager zurück. Darin stehen die Hinweise und
  ob „Nur bis zum Markttagwechsel“ möglich ist.
* Der PC-Manager zeigt die Hinweise und bietet diese Knöpfe an:
  * **Abbrechen**
  * **Trotzdem abschließen:** Befehl `abschluss_fern:{"trotzdem":true}`
  * gegebenenfalls **Nur bis zum Markttagwechsel:** Befehl `abschluss_fern:{"bisMarkttag":true}`
* Erst dann fragt das Tablet wie gewohnt nach, mit 3-Minuten-Uhr. Im Fenster steht „Der Kassenwart hat trotz Hinweis
  bestätigt: …“.
* Kasse und Mini-PC übernehmen aus dem Befehl nur diese beiden Schalter.

## PC-Manager

* Die Rückfrage ist ein eigenes Fenster statt `confirm()`. Darin steht der **Name der Kasse groß** (z. B. „Kasse 1“,
  darunter `KASSE-01`), damit man nicht die falsche erwischt.
* Vorprüfung mit dem, was der PC-Manager sicher weiß:
  * Der letzte Abschluss dieser Kasse liegt weniger als 30 Minuten zurück.
  * Für den heutigen Markttag gibt es schon einen Abschluss (Markttag 06:00 bis 06:00).
  * Der letzte Abschluss war leer oder hatte keinen Verkauf.
  * Ist die Liste nicht geladen, steht genau das da (Regel 11).

## Kein Parallel-Core

`kc-abschluss-pruefung.js` prüft und fragt nur. Den Abschluss macht weiterhin allein `createClosing` (KCLOSE1).
`closingSnapshot(endAt)` und `createClosing({bisZeit})` sind rückwärtsverträglich erweitert. Der nächste Abschluss beginnt
bei `periodEnd`, wenn dieser Wert vor `createdAt` liegt. Bei allen bisherigen Abschlüssen gilt `periodEnd = createdAt`.

Der Bilderrechner lädt das Modul mit, schließt aber nicht ab.

## Test

`node tests/abschluss-pruefung.test.cjs` (Ablauf „Kassen-Marktbetrieb“) prüft:

* die Regeln im Sandkasten (alle drei Fälle vom 11./12.12.)
* echte Kasse und Schulungskasse: normal ohne Rückfrage, Abbrechen, Trotzdem, nur bis zum Markttagwechsel, schlichte Ansicht
* Fern-Abschluss mit Warnung, ohne Selbst-Abschluss, mit erneutem „Trotzdem“ über den Companion
* PC-Manager: Kassenname groß, Vorprüfung, Warnung mit drei Knöpfen, neuer Auftrag

Tests, die etwas anderes prüfen und absichtlich mehrmals schnell hintereinander abschließen (Fern, Rückmeldung, QR,
grüner Haken, Kassenfunktionen), schalten die Prüfung im Test still.

## Definition of Done

* [x] Prüfung vor jedem Abschluss am Tablet, im Fern-Abschluss und im PC-Manager
* [x] Fern: bei Warnung kein Selbst-Abschluss, erst ein erneutes „Trotzdem“ aus dem PC-Manager
* [x] Kassenname groß in der Rückfrage
* [x] Kasse und Schulung gleich, Build erhöht, Zwischenspeicher atomar (Service-Worker), Bilderrechner neu gebaut
* [x] Tests grün
