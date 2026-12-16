# Stempel-Wächter (KC-STEMPEL-WAECHTER)

**Anlass, 13.12.2026:** Von 23:02 Uhr (12.12.) bis etwa 12:30 Uhr ging keine Stechuhr-Buchung vom Mini-PC ins zentrale Stempelbuch. Die Verkäufe kamen an, die Stempelungen nicht. In den Supabase-Protokollen gab es in dieser Zeit keinen einzigen Sendeversuch für die Stempelungen. Eine Meldung gab es nicht. Die Diensttafel der Club-App zeigte „An der Kasse gestempelt, aber noch nicht ins Stempelbuch übertragen“. Die Datenbank hätte die Buchungen angenommen (Probelauf, zurückgerollt). Nach einem Neustart des schwarzen Fensters kamen sofort alle nach.

## Ursache
Die Stempel-Warteschlange (`markt-kasse-suite/backend-source/manager-companion/time-clock-cloud-queue.js`) lässt immer nur einen Abgleich gleichzeitig laufen (`busy`). Jeder weitere Abgleich wartet dahinter. Wurde ein Abgleich nie fertig, wartete alles Weitere für immer, ohne Fehler und ohne Meldung. Welcher Schritt genau hing, ließ sich von zu Hause nicht feststellen. Der Wächter fängt deshalb jeden Hänger ab, egal wo.

## Behebung
1. **Frist je Abgleich:** Ein Abgleich dauert höchstens 120 s. Danach wird er abgebrochen, der nächste darf starten. Das schwarze Fenster meldet: „[Stempel-Übertrag] Übertragung ins Stempelbuch hing länger als 120 s – abgebrochen, wird automatisch neu angestoßen.“
2. **Keine Doppel-Ausführung:** Ein abgebrochener Abgleich, der später doch noch fertig wird, sendet nichts mehr nach. Er überschreibt weder Fehler- und OK-Anzeige noch den gemeinsamen Anmeldestand. Quittungen für Buchungen, die Supabase bestätigt hat, bleiben gültig. Die Datenbank bucht jede Kennung ohnehin nur einmal (`kasse_event_id` eindeutig).
3. **Wächter im Manager-Dienst:** Mit Stand-Zugang läuft spätestens alle 5 Minuten ein Abgleich. Begann seit 7 Minuten keiner, meldet das schwarze Fenster „Wächter: Übertragung ins Stempelbuch war angehalten – wird neu angestoßen“, und der Dienst stößt sofort einen Abgleich an.
4. **Sichtbar im PC-Manager (Regel 11):** `/zeiterfassung/cloud-status` liefert zusätzlich `haengt`, `lastAttemptAt` und `lastHangAt`. Unter Zeiterfassung steht dann zuerst rot „❌ Übertragung ins Stempelbuch hängt – letzter Versuch hh:mm …“ mit dem nächsten Schritt. Ein kurzer, schon behobener Hänger steht 30 Minuten lang als Hinweis da. Anzeige `time-clock-supabase-sync.js?build=stempel-v3` (Kasse und Schulung).

Am Stempeln und Kassieren ändert sich nichts. Alles Wartende wird wie bisher nachgereicht.

**Test:** `node tests/stempel-waechter.test.cjs`, eingetragen in `.github/workflows/kassen-marktbetrieb.yml`.
