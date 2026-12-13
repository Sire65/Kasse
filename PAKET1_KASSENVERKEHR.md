# Paket 1 Kassenverkehr – weniger Datenverkehr zwischen Tablets, Mini-PC und Manager

Stand: 13.12.2026 · Status: **DEV (Branch, nicht gemergt)** · Grundlage: Prüfbericht Kassenverkehr vom 13.12.2026 (geprüfter Stand `b5bb940`)

Gebaut: A1, A2, A4. **A3 bewusst nicht gebaut** (Begründung unten).

## Feature-IDs

| Punkt | Feature-ID | Kurz |
|---|---|---|
| A1 | KC-SW-DATEN-FRISCH | Service Worker legt keine Datenantworten mehr ab |
| A2 | KC-SYNC-STAMMDATEN-SPARSAM | Stammdaten nur bei Änderung komplett übertragen |
| A4 | KC-DB-AUFRAEUMEN | Tägliches schonendes Aufräumen + Indizes im Mini-PC |

## A1 · KC-SW-DATEN-FRISCH (`pos/`, `schulung/pos/`, `rechner/` – service-worker.js)

**Befund (im Browser bestätigt):** Der Service Worker beantwortete `/kc-kassen-start/programm-version` nach dem ersten Abruf immer aus dem Speicher. Der Test zeigt für den alten Stand die Folge `v1,v2,v1` statt `v1,v2,v3`. Ein Update am Kassen-PC wurde von den Tablets dadurch nicht zuverlässig bemerkt, und erledigte Stand-Meldungen blieben stehen. `kc-oberflaechen-vorlagen.json?build=<Zeit>` legte bei jedem Start eine neue Kopie ab (je ~108 KB).

**Änderung:**
- `/kc-kassen-start/*` geht immer direkt ans Netz und wird nie abgelegt. Ohne Netz scheitert die Abfrage; die Kasse fängt das ab wie bisher.
- Die Vorlagen kommen zuerst aus dem Netz, und es wird **eine** Kopie unter festem Namen abgelegt. Ohne Netz wird diese Kopie verwendet.
- Beim Aktivieren werden alte Datenantworten und gestapelte Vorlagen-Kopien aus dem Speicher entfernt.
- Der Mischstand-Schutz für Programmdateien ist unverändert: Zuerst wird die genaue Fassung geholt, die alte nur ohne Netz (Regel 16).

**Folge nach dem Einspielen:** Tablets erkennen ein Update am Kassen-PC jetzt wirklich und laden in der nächsten Ruhepause neu (leerer Bon, kein Fenster offen, 2 Minuten keine Bedienung). So war es gedacht, es hat aber bisher nicht zuverlässig geklappt.

## A2 · KC-SYNC-STAMMDATEN-SPARSAM

**Befund:** Die Stammdaten (bis 2 MB) gingen auf zwei Strecken immer komplett über die Leitung:
- vom Manager zum Kassen-Dienst alle 15 s,
- vom Kassen-Dienst zum Tablet alle 60 s.

Die Revision wurde jeweils erst nach der Übertragung verglichen.

**Änderung:**
- **Manager** (`/api/v1/master-data?seit=N`): Ist N die aktuelle Revision, antwortet er nur `{unveraendert, revision}` (~90 Byte).
- **Kassen-Dienst** schickt `?seit=` mit, sobald er Stammdaten hat. Eine Kurzantwort wird nie in den Zwischenspeicher geschrieben.
- **Kassen-Dienst → Tablet** (`/kc-sync-master-data?stand=K`): K ist eine Kennung des zwischengespeicherten Stands. Sie ändert sich bei jedem Schreiben oder Löschen des Zwischenspeichers, also auch bei „Stammdaten neu laden“ mit gleicher Revision, und bei jedem Neustart des Dienstes. Im Zweifel bekommt das Tablet also einmal zu viel die vollen Daten, nie zu wenig.
- **Tablet** (`kc-sync-master-data.js` 1.2.0): Es merkt sich die Kennung nur im Arbeitsspeicher. Nach jedem Neuladen kommt wie bisher einmal alles. **Spätestens jeder 10. Abruf (etwa alle 10 Minuten) holt trotzdem alles** und wendet es an wie bisher. Die bisherige Selbstkorrektur bleibt damit erhalten.
- **Abwärtsverträglich in beide Richtungen:** Ein alter Manager, Kassen-Dienst oder ein altes Tablet kennt die neuen Parameter nicht. Es bekommt oder schickt dann wie bisher alles.

**Verhaltensänderung (Regel 1 – Paket 1 am 13.12.2026 freigegeben, diese Einzelheit vor dem Merge bestätigen):** Hat jemand am Tablet eine Darstellungs-Einstellung örtlich verstellt, setzt der Abgleich sie jetzt spätestens nach etwa 10 Minuten zurück. Bisher geschah das nach etwa 1 Minute. Änderungen aus dem PC-Manager kommen weiterhin innerhalb einer Minute an.

## A4 · KC-DB-AUFRAEUMEN

**Befund:** `pruneOperationalData()` (Manager) und `pruneAcked()` (Kassen-Dienst) waren vorhanden, wurden aber nie aufgerufen. Häufige Abfragen liefen ohne Index.

**Änderung:**
- `aufraeumen-taeglich.js`: läuft 10 Minuten nach dem Start und dann täglich.
  - Es löscht **in Portionen** (2000 Zeilen je Tabelle, 50 ms Pause dazwischen). So hängt der Dienst auch beim ersten Lauf mit vielen alten Zeilen nicht spürbar.
  - Ein Fehler wird nur gemeldet und nie weitergeworfen. Die Zeitgeber halten den Prozess nicht am Leben.
- Die Fristen stehen wie bisher im Code: Auffälligkeiten und Dead-Letter-Vermerke 90 Tage, Live-Protokoll 30 Tage, Antwortzeiten 7 Tage, bestätigte Outbox-Einträge 30 Tage.
- **Nie gelöscht:**
  - Buchungen (`received_events`)
  - das Auditprotokoll
  - in der Outbox: `pending`, `dead_letter`, `oversized`
- **Zusätzliche Sperre:** `live_event_log` wird nur bis zu der id gelöscht, die die Stand-Brücke schon nach Hause geschickt hat (`StandBruecke.gesendetBis()`). Noch nicht Gesendetes bleibt, egal wie alt.
- **Indizes:**
  - `received_events (type, received_at)`
  - `live_event_log (register_id, received_at)`
  - Teilindex `outbox (sequence_number) WHERE status='pending'`

  Sie werden **ohne neue Schema-Version** angelegt. Eine ältere Programmversion startet mit derselben Datenbank weiterhin, der Rückweg bleibt offen (Regel 10). Eine höhere `user_version` würde die alte Fassung aussperren („kein automatisches Downgrade“).

**Nicht gebaut aus A4:** LIMIT/Paging für `/verkaeufe-abholen`. Das ändert die Antwort für den PC-Manager zu Hause und braucht dort eine Anpassung.

## Warum A3 nicht gebaut wurde

Der Vorschlag war, wechselnde Felder vor dem Hashen auszublenden und die Übersichten höchstens alle 5 Minuten nach Hause zu schicken. Der PC-Manager zu Hause nutzt die Übersichten aber, die alle 30 s ankommen, **als Lebenszeichen des Stands**:
- Ist der Spiegel älter als 120 s (`SPIEGEL_ZU_ALT_SEK`), zeigt er Kassen und Fernseher als „unbekannt“.
- `lebenszeichen[].zuletztGehoertVorSek` liest er **ohne** Altersaufschlag (`kc-geraete-leiste.js`, `kc-verbindung-pruefen.js`: „der Spiegel selbst ist frisch genug“).

A3 allein hätte zu Hause also entweder dauerhaft „unbekannt“ gezeigt oder alte Angaben als frisch. Das verstößt gegen Regel 11. A3 braucht zuerst eine Anpassung zu Hause (Altersaufschlag auf alle Zeitangaben, ein eigenes leichtes Lebenszeichen statt Neuschreiben des Spiegels) und gehört deshalb in ein eigenes Paket.

## Rückweg (Recovery)

- Alles ist nur auf dem Branch. Nichts ist auf `main`, also ist nichts an den Kassen-PCs angekommen.
- Nach einem Merge kann man den Merge-Commit zurücknehmen; die Kassen-PCs holen dann den alten Stand.
  - Die Datenbanken bleiben lesbar: Es gibt keine Schema-Version, nur zusätzliche Indizes.
  - Gelöscht werden nur Diagnosedaten jenseits der Fristen. Bei der täglichen Sicherung oder vor dem Merge kann man den Datenordner des Mini-PCs sichern.

## Testergebnis (13.12.2026)

Die gesamte Testsammlung (242 Dateien) lief auf dem Branch. 233 Dateien bestanden. Jeder Fehlschlag wurde zum Vergleich auf dem alten Stand `b5bb940` (main) wiederholt:

| Test | Branch | alter Stand | Bewertung |
|---|---|---|---|
| account-masterdata-path | rot | rot | schon vorher rot |
| allergene-weihnachtsmarkt-2026 | rot | rot | schon vorher rot |
| artikelinfo-allergene | rot | rot | schon vorher rot |
| kc-starter | rot → grün | rot (auf `b5bb940`) | Auf dem neuen main (#190) repariert. Auf dem Branch mit `node tools/stand-paket.js` die Paketliste neu erzeugt, jetzt grün. |
| pin-sperre-tablet | rot | rot | schon vorher rot |
| reklamation-mehrere-artikel | rot | rot | Der Test erwartet eine alte Version von `kc-reklamation.js`; diese Datei ist nicht geändert. |
| schulungsvideos | rot | rot | schon vorher rot |
| rechner-ohne-speicherung | rot → grün | grün | `rechner/version-manifest.json` fehlte. Mit `node tools/rechner-bauen.cjs` neu gebaut, jetzt grün. |
| fernseher | wechselnd | wechselnd | Die Prüfung „startet neu auf dem Fernseher“ hängt von der Zeit ab (3 statt 2 Starts). Abwechselnde Läufe: alter Stand 2 von 4 rot, Branch 1 von 4 rot. Test, `fernseher.js` und `fehlerhilfe.js` sind byte-gleich, also schon vorher wackelig. |

Nach dem Einmischen von main (#190, automatische Favoriten) liefen alle 56 Tests zu Service Worker, Stammdaten, Versionsliste und Favoriten gezielt. Grün sind alle außer `account-masterdata-path` und `reklamation-mehrere-artikel`, beide schon vorher rot.

## Definition of Done

- [x] A1: Programmversion und Meldungen kommen frisch, genau eine Vorlagen-Kopie, offline unverändert (Browser-Test, 3 Varianten + Vergleich mit altem Stand)
- [x] A2: beide Strecken nur bei Änderung, abwärtsverträglich, „Neu laden“ und Neustart sicher, jeder 10. Abruf voll (Test mit echten Diensten + Tablet-Skript)
- [x] A4: Aufräumen in Portionen, Buchungen nie, nur Gesendetes aus live_event_log, Indizes genutzt (Query-Plan), Schema-Version unverändert
- [x] Schulungskasse und Bilderrechner gleich (Regel 16), Versionskennung `kc-sync-master-data.js?build=1.2.0` überall gleichzeitig
- [x] Neue Tests im Workflow „Kassen-Marktbetrieb“
- [x] Gesamte Testsammlung auf dem Branch gelaufen, Abweichungen gegen den alten Stand geprüft (siehe „Testergebnis“)
- [ ] Sichtprüfung an einem echten Tablet und Mini-PC (nach dem Weihnachtsmarkt)
- [ ] Merge erst nach dem Markttag 13.12.2026
