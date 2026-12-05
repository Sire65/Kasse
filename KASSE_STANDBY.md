# Bildschirm aus ist kein Verbindungsabbruch (KASSE-STANDBY, 05.12.2026)

**Fund Hansi am Weihnachtsmarkt (05.12.2026):** In der Club-App „Kassen live“ standen Kasse 1 und 2 gelb,
mit 5× bzw. 1× „Verbindung verloren“ an einem Vormittag – die Buchungen liefen aber.

## Ursache
- Jede offene Kasse schickt alle 15 s ein Lebenszeichen an den Mini-PC. Hört er 30 s nichts, trägt er „Verbindung verloren“ ein.
- Geht der Bildschirm eines Tablets aus (Bildschirm-Timeout), hält Android den Browser an – es kommen keine Lebenszeichen mehr.
- Die Bildschirmsperre der Kasse (Wake Lock im Stoßzeiten-Modus) wirkt nur auf https-Seiten; die Tablets öffnen die Kasse über http://Mini-PC.
- Die Pausen (6–12 Min.) fielen in ruhige Phasen; beim nächsten Antippen oder Verkauf hieß es „Verbindung wieder da“.
- Buchungen gingen nie verloren: sie laufen über die eigene Warteschlange (recordReliable) und werden nachgereicht.

## Lösung
- **Kasse** (`pos/kc-sync-live-event.js`, Build 0.4.0): wird der Bildschirm dunkel (`visibilitychange`), meldet die Kasse
  `screen_off` und schweigt danach bewusst. Wird er wieder hell, geht sofort ein Lebenszeichen raus.
- **Mini-PC** (`manager-companion/index.js`, `_kasseImStandby`): eine Kasse nach `screen_off` gilt als „im Standby“ – kein
  „Verbindung verloren“. Beim nächsten Lebenszeichen trägt er `screen_on` („Bildschirm wieder an“) ein statt „Verbindung wieder da“.
- Ein echter Ausfall bei **hellem** Bildschirm bleibt „Verbindung verloren“ wie bisher.
- **PC-Manager** Live-Monitor: Zeilen „🌙 Bildschirm aus (Standby)“ / „☀️ Bildschirm wieder an“, Filter dafür, Status „Bildschirm aus (Standby seit HH:MM)“.
- Gegenstück in der Club-App (Kassen live): Standby wird grau angezeigt, nicht gelb/rot.

## Am Stand trotzdem empfohlen
Auf jedem Kassen-Tablet *Einstellungen → Anzeige → Bildschirm-Timeout* auf die längste Zeit stellen und die Tablets am Strom lassen.

## Test und Rückweg
- Test: `node tests/kasse-standby.test.cjs` (im Ablauf Kassen-Marktbetrieb).
- Rückweg: `kc-sync-live-event.js` Build 0.3.0 und `manager-companion/index.js` vom Stand davor. Ältere Kassen (ohne `screen_off`) verhalten sich unverändert.

## Nachtrag: „Verbindung prüfen“ im PC-Manager (KASSE-LEBENSZEICHEN, 05.12.2026)

Fund Hansi am Markt: „Verbindung prüfen“ meldete beide Kassen als „Verbindung abgerissen – zuletzt gehört vor 2 Minuten“, obwohl sie liefen.
Ursache: Die Seite las „zuletzt gehört“ aus dem Ereignisprotokoll (`/live-event-log`). Dort steht das Lebenszeichen (alle 15 s) absichtlich nicht – also zählte nur der letzte Verkauf.

- Der Mini-PC liefert in `GET /kassen-verbindungen` jetzt zusätzlich das Feld `lebenszeichen`: je Kasse (registerId), wann er sie zuletzt gehört hat (jede Meldung inkl. Lebenszeichen) und ob sie im Standby ist. Nur im Speicher.
- Diese Übersicht spiegelt die Stand-Brücke ohnehin alle 30 s nach Supabase – deshalb stimmt die Prüfung auch zu Hause im Fernmodus. Ist der Spiegel älter als 120 s, heißt es „Verbindung unbekannt“ (nie OK).
- „Verbindung prüfen“ (Build 0.2.0) zeigt damit: frisch → verbunden; Standby → „Bildschirm aus (Standby)“, kein Abbruch; länger als 45 s still bei hellem Bildschirm → abgerissen.
- Läuft noch ein älterer Dienst ohne diesen Weg, heißt „lange kein Verkauf“ nur noch „Verbindung unbekannt“ (nie OK, aber auch kein Abbruch). Ein protokollierter Abbruch und ein Standby werden aus dem Protokoll erkannt.
- Test: `tests/kasse-lebenszeichen.test.cjs`.
