# Tagesabschluss nachholen: „Für welchen Markttag?“

Feature-ID: **KC-KASSE-ABSCHLUSS-MARKTTAG** · Stand 06.12.2026 · Kasse Build `0.31.3.6-r88-abschluss-markttag`, Modul `kc-abschluss-markttag.js` 1.0.0

## Anlass

Am 05.12.2026 ging der Tagesabschluss an Kasse 3 (privates Tablet) nicht. Er wurde am nächsten Tag zu Hause nachgeholt. Bis
jetzt bekam ein Abschluss immer das Datum des Tages, an dem er gemacht wurde. Die Verkäufe vom 05.12. wären damit im
PC-Manager und im Money Butler unter dem 06.12. gelandet.

## Verhalten

* Der Tagesabschluss sieht nach, an welchem Tag die Verkäufe dieses Abschlusses waren.
* **Liegt der letzte Verkauf vor heute** (Abschluss am nächsten Morgen, zu Hause, nach Mitternacht), steht oben im Abschluss
  **„📅 Für welchen Markttag?“** mit zwei Knöpfen:
  * **Tag der Verkäufe** (z. B. „Gestern · Sa., 05.12.2026“) – **vorgewählt**
  * **Heute**
* **Liegen die Verkäufe auf heute** (der Normalfall), erscheint nichts und alles bleibt wie bisher.
* Es gibt kein Datumsfeld und keinen Freitext. Wählbar sind nur der Tag der Verkäufe oder heute, nie ein Tag in der Zukunft.
* Gilt für beide Wege: die Abschluss-Karte (schlichte Ansicht) und Kassenfunktionen → Tagesabschluss.

## Daten (KCLOSE1)

* `businessDate` = gewählter Markttag. Daran hängen PC-Manager, Mini-PC-Companion, Zentrale und Zählung (`cashCount.businessDate`/`effectiveDate`).
* Nur bei nachgeholtem Abschluss zusätzlich: `closedOn` (Tag, an dem abgeschlossen wurde) und `businessDateSource: "markttag-wahl"`.
  Im Normalfall ist der Abschluss Feld für Feld wie vorher.
* Keine Änderung an Mini-PC, PC-Manager, Datenbank oder Edge Functions nötig.

## Ohne Scanner zum Tagesabschluss

Die Abschluss-Karte (QR) ist nur eine Abkürzung. Ohne Scanner: **Warenkorb-Symbol 6 Sekunden halten → Kassen-PIN →
Kassenfunktionen → 🧾 Tagesabschluss.** Ohne WLAN vom Stand bleibt der Abschluss sicher auf dem Tablet und geht von selbst
raus, sobald die Kasse wieder im WLAN vom Stand ist. Bis dahin gibt es den Notweg „Abschluss-Code / Zettel“.

## Test

`node tests/abschluss-markttag.test.cjs` (echte Kasse und Schulungskasse): Frage erscheint bei Verkäufen von gestern, der Tag
der Verkäufe ist vorgewählt, „Heute“ lässt sich wählen, der Normalfall ist unverändert, die schlichte Ansicht ist richtig sortiert.
