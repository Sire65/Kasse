# Router gerade gestört – klare Meldung statt „anderes Router-Modell“ (KC-PCM-ROUTER-STOERUNG)

Stand: 10.12.2026 · Beleg vom Stand: Der TP-Link Archer MR200 antwortete zeitweise mit
„500 Internal Server Error“. Der PC-Manager zeigte dann rot „Router-Schlüssel nicht gefunden
(anderes Router-Modell oder andere Firmware)“ – falsch und beunruhigend, um 18:13 Uhr ging es ja.

## Was jetzt passiert
- Antwortet der Router mit 5xx (oder meldet „zu viele Versuche“ / „jemand anderes angemeldet“),
  gilt das als **vorübergehende Störung**: „Router gerade gestört … liegt am Router, nicht am Passwort“.
- Seit 11.12.2026 liest der Mini-PC den Router nur noch **einmal pro Stunde** und versucht es nach einer
  Störung **nicht** zusätzlich – der Router soll nicht mit Anmeldungen bedrängt werden (KC-ROUTER-STUENDLICH).
- PC-Manager (am Stand und zu Hause): **orange** „⚠ Router gerade gestört (seit HH:MM Uhr) – der Wert
  oben ist der letzte erfolgreich gelesene (HH:MM Uhr)“ plus Hilfe (Router-Seite abmelden / Router neu starten).
- Dauerhafte Fehler (z. B. Passwort falsch) bleiben **rot** wie bisher.

## Tests
`tests/router-mr.test.cjs`, `tests/router-zaehler.test.cjs`, `tests/router-stoerung-anzeige.test.cjs`
(jetzt auch in der CI „kassen-marktbetrieb“).
