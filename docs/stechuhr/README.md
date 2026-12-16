# Stechuhr und gemeinsames Stempelbuch

Stand 18.11.2026, KC-DP-STEMPEL-KASSE-V1.

## Bedienung am Stand

Der PC-Manager bleibt gestartet und bei Supabase angemeldet. Das Konto braucht eine aktive DP2-Planer- oder Administratorrolle für KC_WERNE. Die aktuellen Stechuhr-Zugänge werden einmal an die Kassen verteilt.

Mitglieder öffnen die Uhr, scannen den Mitgliedsausweis oder geben den Geburtstag als TTMMJJ ein. Sie sehen Pseudonym, Richtung und Uhrzeit und bestätigen Kommen oder Gehen. Die Buchung wird zuerst auf dem Tablet gespeichert und anschließend über den gekoppelten Kassen-Companion an den Manager übertragen.

Der Manager hält die Rohbuchung in SQLite. Ist der PC als Stand angemeldet (stand-zugang.json, „Diesen PC als Stand anmelden“), überträgt der Manager-Dienst offene Buchungen seit 08.12.2026 selbst mit dem Stand-Zugang – ohne Fenster und ohne Personen-Anmeldung (siehe unten, KC-STAND-STEMPEL). Zusätzlich gilt wie bisher: Solange sein Fenster mit gültiger Anmeldung geöffnet ist, stößt es alle 30 Sekunden den zentralen Abgleich an. Die Anmeldung wird nur für den jeweiligen Aufruf verwendet. Ein Neustart verliert die offenen Buchungen nicht. Ohne gültige Anmeldung bleiben sie offen.

Unter Zeiterfassung zeigt der PC-Manager offene Buchungen und fehlende zentrale Bestätigung. Fehlende Mitgliedsnummern bleiben zur Prüfung offen. Andere eindeutig zugeordnete Buchungen können weiter übertragen werden.

Der gemeinsame Anmeldestand reist bei Änderungen mit den Kassenpaketen zurück zum Tablet. Deshalb wird beispielsweise nach einer App-Anmeldung Gehen angeboten, sobald dieser Stand das Tablet erreicht hat. Bei Verbindungsunterbrechungen steht der zuletzt übertragene Stand zur Verfügung.

## DP2

Build 313 liest zusätzlich die Zeitpaare des gemeinsamen Stempelbuchs. Fehlendes Kommen oder Gehen bleibt als unvollständige Zeile sichtbar. Eine später eingetroffene Gehen-Buchung vervollständigt das Paar beim erneuten Abruf. Spontane Einsätze werden ausdrücklich zur Prüfung angeboten.

Die Übernahme in den Istplan erfolgt nach Prüfung durch den Planer. Erst die bestätigte Speicherung des Arbeitsstands erlaubt eine Quittierung. Bereits übernommene identische Zeiten werden erkannt. Änderungen an einem schon übernommenen Paar bleiben ein erneuter Prüffall.

## Bereitstellung

1. Die additiven Migrationen 20261118080204, 20261118080742 und 20261118083053 liegen im Repository und sind in Supabase eingespielt. Sie verwenden die vorhandenen Tabellen. Zeitpaare sind je Veranstaltung getrennt. Die Rechte- und Zeitpaarproben liefen in einer vollständig zurückgerollten Transaktion.
2. Den geprüften Kassen-/Manager-Stand einschließlich Manager-Companion übernehmen und den Manager-Dienst neu starten. Der bisherige zentrale Kassenzugang wird für diesen neuen Weg nicht benötigt.
3. DP2 Build 313 bereitstellen. Die eingebettete Twinkey-Kopie in der Club-App wird separat nach deren Übernahmeverfahren aktualisiert.
4. Mit einem vorgesehenen Kassen-Tablet prüfen: QR, Geburtstag, offline erfassen, wiederverbinden und genau ein vollständiges Zeitpaar in Supabase sowie nach Prüfung in DP2. Testdaten vorab als Schulungsdaten behandeln.
5. Bei Problemen bleiben die Rohbuchungen für den bestehenden Datei-Export im PC-Manager verfügbar.

## Prüfungen

- tests/time-clock-cloud-queue.test.cjs prüft SQLite, Neustart, Parallelaufrufe, Storno, fehlende Zuordnung und unzulässige alte Quittungen.
- tests/time-clock-auth-relay.test.cjs prüft das feste Projekt, die aktuelle Anmeldung und Fehler bei abgelaufenen Sitzungen.
- tests/time-clock-booking-browser.test.cjs prüft QR und Geburtstag auf 390 Pixeln, Wiederanlauf, App-Anmeldestand und vollen Speicher.
- DP2 tools/test-common-stamp-inbox.mjs prüft unvollständige/später vollständige Paare, gemischte Quellen, Wiederholungen, geänderte Zeiten und Speichern vor Quittieren.
- rollback-test.sql ist für psql vorgesehen. Es schließt die Probe mit ROLLBACK ab.

Die automatische Übertragung benötigt den gestarteten Manager-Dienst und entweder den Stand-Zugang (seit 08.12.2026) oder ein angemeldetes PC-Manager-Fenster. Die Abnahme auf der tatsächlich eingesetzten Hardware steht noch aus.

## KC-STAND-STEMPEL: Übertragung ohne Fenster (08.12.2026)

Anlass: Am 08.12.2026 blieb eine Kommen-Buchung (15:00, KASSE-01) im Mini-PC liegen. Nach einem Neustart des PC-Managers um 14:35 fehlte das angemeldete Fenster; der Manager-Dienst hatte keinen eigenen Weg nach Supabase. Die Buchung wurde von Hand aus dem Stand-Spiegel nachgetragen (identische Buchungs-ID).

- Der Manager-Dienst sendet offene Buchungen mit dem Stand-Zugang an `kc_stand_stempel_melden` (Stand-ID + Stand-Geheimnis, Prüfung über `kc_stand__pruefe`). Neue Stempelungen gehen nach ca. 1,5 s raus, sonst alle 30 s, solange etwas offen ist. Den gemeinsamen Anmeldestand holt er über `kc_stand_stempel_stand` (bei offenen Buchungen, sonst alle 5 Minuten).
- Beide Wege (Dienst und Fenster) nutzen dieselbe Warteschlange und dieselben Quittungen. Quittiert wird nur, was Supabase ausdrücklich angenommen hat. Netz weg, falsches Geheimnis oder fehlende Funktion: Buchung bleibt gespeichert und wird erneut gesendet.
- In der Datenbank gibt es einen Buchungskern (`kc_internal.kc_dp_stempel__buchen` / `__stand`), den beide Wege aufrufen. `kc_dp_stempel_kasse_melden` / `_stand` behalten ihre Planer-Prüfung, Verhalten unverändert. Die Buchungs-ID macht doppelte Lieferungen unschädlich.
- Fehlt die Migration (z. B. Schulung), pausiert der Dienst den Stand-Weg eine Stunde; der Fenster-Weg funktioniert weiter.
- Migration: `supabase/migrations/20261208_kc_stand_stempel.sql` (in Supabase eingespielt am 08.12.2026, vorher vollständig in einer zurückgerollten Transaktion geprüft). Rückweg: `docs/stechuhr/rueckweg-stand-stempel.sql`.
- Test: `tests/time-clock-stand-transport.test.cjs` (Netz weg, fehlende Funktion, falsches Geheimnis, Neustart, Fenster und Dienst gleichzeitig, Sofort-Senden, Verdrahtung, Datenbank-Vertrag).
- Wirksam am Stand nach Übernahme des Stand-Pakets (Neustart des Kassen-PCs bzw. Update-Freigabe).

## KC-STAND-STEMPEL-ANZEIGE: Übertragungsweg im PC-Manager sichtbar (09.12.2026)

Übernahme von KC-STAND-STEMPEL auf den aktuellen Hauptstand (Freigabe Hansi 09.12.2026) und Ergänzung nach Regel 11:

- Der Manager-Dienst meldet unter `/zeiterfassung/cloud-status` zusätzlich `standWeg` (`aktiv` = Stand-Zugang vorhanden,
  `pausiert` = Datenbank kennt ihn noch nicht, `aus` = kein Stand-Zugang), `lastOkAt`/`lastOkWeg` (letzter von Supabase
  bestätigter Abgleich und über welchen Weg) und `oldestPendingAt` (älteste noch nicht bestätigte Buchung).
- PC-Manager → Zeiterfassung zeigt z. B. „Übertragung: Mini-PC mit Stand-Zugang (ohne Anmeldung) ✓ zuletzt 15:01“.
  Ist eine Buchung länger als 10 Minuten offen: „⚠️ … die älteste seit 20 Min. noch nicht zentral bestätigt“.
- „Bitte oben rechts bei Supabase anmelden“ erscheint nur noch, wenn es keinen Stand-Zugang gibt (oder er pausiert ist) –
  mit Stand-Zugang überträgt der Mini-PC selbst.
- Ein fehlgeschlagener Versuch zählt nie als „bestätigt“. Ältere Manager-Dienste ohne die neuen Felder: es wird nichts behauptet.
- `time-clock-supabase-sync.js?build=stempel-v2` (PC-Manager und Schulung). Test: `tests/time-clock-stand-transport.test.cjs` 8a–8d.

**Abnahme am Stand** (nach „⬆️ Update für heute freigeben“ und Neustart des Kassen-PCs): PC-Manager-Fenster **nicht** anmelden,
an einem Tablet eine Teststempelung machen. Nach höchstens einer Minute zeigt Zeiterfassung „Alle … zentral bestätigt“ mit
„Mini-PC mit Stand-Zugang ✓“, und die Buchung erscheint im Dienstplan.
