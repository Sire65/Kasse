# KC-KASSE-OFFLINE-ANMELDUNG – Offline-Speicher wird bei jedem Start angemeldet

Stand: 18.12.2026 · Auftrag Betreiber: „Wackler in der Super-GAU-Prüfung reparieren“

## Befund

Der Super-GAU-Test „Neustart ohne Kassen-PC“ war am 17.12.2026 zweimal rot (einmal im Hauptstand, einmal in PR 218),
jeweils mit „Offline-Speicher fürs Programm ist aktiv [keine Anmeldung]“, und beim Wiederholen grün.

Das war kein Fehler der Prüfung, sondern ein echter Fehler der Kasse: `app.js` wird erst geladen, wenn der
Stammdaten-Abgleich fertig ist (`KCMasterDataSync.bereit`). Die Anmeldung des Service-Workers hing am `load`-Ereignis
der Seite. Dauert der Abgleich länger als das Laden der Seite, ist das Ereignis schon vorbei – bei diesem Start wurde
der Offline-Speicher **gar nicht angemeldet** und auch nicht nach einer neuen Programmversion gefragt.

Folge am Stand: Ein Tablet, das die Kasse zum ersten Mal öffnet, während der Abgleich langsam ist, hat bis zum
nächsten Neuladen keinen Offline-Speicher. Die Schulungskasse startet regelmäßig so spät.

## Behebung

`pos/app.js` und `schulung/pos/app.js`: ist die Seite schon fertig geladen (`document.readyState === "complete"`),
wird sofort angemeldet, sonst wie bisher beim `load`-Ereignis. Es bleibt bei genau einer Anmeldung.

## Definition of Done

- [x] Fehler nachgestellt (Test vor der Behebung rot: später Programmstart → keine Anmeldung), danach grün
- [x] Test `tests/kasse-offline-speicher-anmeldung.test.cjs` (8 Prüfungen, Kasse und Schulungskasse) in CI
- [x] Super-GAU-Test „Neustart ohne Kassen-PC“ weiter grün, Build r117, Rechner neu gebaut
- [ ] Beobachten: bleibt die Super-GAU-Prüfung in den nächsten Läufen ohne Wiederholung grün?
