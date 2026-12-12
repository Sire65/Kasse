# Stand-Brücke-Wächter (KC-STAND-BRUECKE-WAECHTER)

**Anlass, 12.12.2026:** Der Mini-PC hat von 17:51 bis 21:45 Uhr nichts nach Hause gesendet. Die Supabase-Protokolle zeigen in dieser Zeit keinen einzigen Aufruf. Im schwarzen Fenster gab es keine Meldung, und am Internet lag es nicht. Die Sendeschleife der Stand-Brücke hing in einer Runde fest. Nach einem Neustart des schwarzen Fensters kamen sofort alle 393 Einträge nach.

## Ursache
`lokal()` in `markt-kasse-suite/backend-source/stand-bruecke.js` holt die Übersichten vom eigenen Manager-Dienst. Wenn die Antwort nach den Kopfzeilen stockte, blieb die Anfrage für immer offen. Grund: Der Zeitschutz brach zwar die Verbindung ab, aber dabei kam kein Fehler mehr an und kein Ende. Damit stand die ganze Sendeschleife still, ohne Fehler und ohne Meldung.

## Behebung
1. **`lokal()` antwortet immer**, spätestens nach 25 s. Abbruch und Fehler der Antwort werden behandelt.
2. **Wächter je Runde:** Eine Runde darf höchstens 120 s dauern. Danach wird sie abgebrochen, das schwarze Fenster zeigt den Kasten „Verbindung nach Hause: Senden hing – wird automatisch neu angestoßen“, und die nächste Runde beginnt.
3. **Keine Doppel-Ausführung:** Eine abgebrochene Runde, die später doch noch fertig wird, schreibt nichts mehr fest. Das gilt für den Merker und für Aufträge von zu Hause. Doppelt gesendete Ereignisse verwirft Supabase (`on conflict (stand_id, quelle_id) do nothing`).
4. **Wächter für die Schleife:** Ist die Sendeschleife beendet, startet sie sich nach spätestens 60 s neu. Das schwarze Fenster zeigt dann „Wächter: Senden nach Hause war angehalten – wird neu gestartet.“
5. **Sichtbar im PC-Manager** (Regel 11): Hat seit über 3 Minuten kein Sendeversuch begonnen, meldet der Dienst `haengt: true`. Der PC-Manager zeigt unter „Verbindung nach Hause“ dann rot **„hängt – wird neu angestoßen“** statt „verbunden“, mit Uhrzeit und Handlungsschritten. PC-Manager-Fassung `kc-stand-bruecke-manager.js?build=1.3.1`.

Am Kassieren ändert sich nichts. Alles Wartende wird wie bisher nachgereicht.

**Test:** `node tests/stand-bruecke-waechter.test.cjs`, eingetragen in `.github/workflows/kassen-marktbetrieb.yml`.
