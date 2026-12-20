# Zweite Prüfung, Paket F „Sicherheit“ (r141, 20.12.2026) – KC-PRUEFUNG-ZWEI

Fortsetzung von `PRUEFUNG_ZWEI_E.md`. Build `0.31.3.6-r141-sicherheit`.
Tests: `node tests/fernbefehl-herkunft.test.cjs` (F1) und `node tests/sicherheit-f.test.cjs` (F2–F9).
Beide sind gegen den alten Stand (r140) rot: 49 Fehler (F1) und über 30 Fehler (F2–F9).

## F1 Fremde Webseiten können keine Befehle mehr an den Mini-PC schicken (HOCH) – KC-LOKALER-DIENST-TOR
**Befund:** Der Manager-Dienst nahm auf `127.0.0.1:47392` Schreib-Anfragen von jeder Webseite an, die im Browser am Mini-PC offen war.
Beispiele: Fernbefehle (Kasse sperren oder Daten löschen), Stammdaten, Geld-Übergaben. Ein „einfacher“ POST (text/plain, ohne Preflight)
reichte aus. Die Herkunftsprüfung gab es nur für `/zentral/*`.

**Jetzt** (`manager-companion/herkunft.js`, `tor()` vor allen Wegen des lokalen Kanals):
- Nur Loopback-Verbindungen.
- Mit `Origin`: nur der PC-Manager selbst (127.0.0.1/localhost/[::1]). `null` und fremde Seiten bekommen 403.
- Schreibende Anfragen (POST/PUT/PATCH/DELETE) brauchen zusätzlich den Kopf `X-KC-Aktion: 1` und `Content-Type: application/json`.
  Fehlt einer davon, gibt es 403 bzw. 415. Damit braucht jede Anfrage aus dem Browser einen Preflight, und den beantwortet der Dienst nur für den PC-Manager.
- Ohne `Origin` (Werkzeuge auf dem Mini-PC selbst, Node-Dienste): wie bisher.
- Unverändert mit eigener Regel: `/health`, `/zentral/*` (KC-ZENTRAL-HERKUNFT), `/geraete/neustart-harmlos`.
- Die WebSocket-Verbindung `/live-monitor` nur vom PC-Manager.
- PC-Manager: `pc-manager/kc-lokaler-dienst-kopf.js` (1.0.0, auch in der Schulung) setzt den Kopf für alle Schreib-Anfragen an den lokalen Dienst.
  Die gemeinsamen Bausteine (Übergabeprotokoll, Bargeld-Statistik, Kassen-Meldeweg) setzen ihn selbst.
- Pin angepasst: `tests/zentral-herkunft.test.cjs` erwartet für fremde Seiten auf anderen Wegen jetzt 403 statt 200.

## F2 Fern-Löschen nimmt alle Kassendaten mit – KC-KASSE-FERNLOESCHEN-VOLLSTAENDIG
**Befund:** „Datenbank leeren“ und „Gerät verloren“ ließen Daten liegen, teils im Klartext: alte Bon-Ablagen (`kc_transactions_v040/v030/v020`),
Übungsbons, die Kopie vor den Vorführdaten, Admin-Protokoll, Kontobuchungen, TSE-Signaturen, Geld-Übergaben und Kassenprotokoll.

**Jetzt** (`pos/kc-sync-remote-command.js`, `KCFernLoeschen`):
- `NACHTRAG_R141` geht bei beiden Befehlen.
- `ZUGANG_VERLOREN_R141` geht nur bei „Gerät verloren“: TSE-Zugang, Sitzungsschlüssel, Konten, Stempel-Zugänge.
- Beim normalen Löschen bleiben bewusst: Kopplung, Kartenschlüssel, Stammdaten, Bon- und Gutscheinzähler (Nummern müssen eindeutig bleiben).

## F3 Fernbefehle gehen nicht mehr verloren – KC-FERNBEFEHL-QUITTUNG
**Befund:** Der Manager markierte einen Befehl schon beim Abholen als „zugestellt“. Der Kassen-Companion hielt nur einen wartenden Befehl.
Zwei Befehle kurz nacheinander („sperren“ und dann „Daten löschen“): einer ging verloren.

**Jetzt:**
- Manager: `GET /api/v1/remote-command?quittung=1` liefert alle offenen Befehle in Reihenfolge, mit Kennung, und markiert nichts.
  Neu ist `POST /api/v1/remote-command/ack`. Ohne den Parameter gilt das alte Verhalten (für ältere Kassen-Companions).
- Kassen-Companion: Warteschlange. Die Kasse bekommt die Befehle einzeln über `/kc-sync-pending-command?quittung=1` und quittiert über `/kc-sync-command-ack`.
  Ohne Quittung kommt derselbe Befehl nach 60 s noch einmal. Ältere Kassen ohne Quittung: wie bisher.
- Kasse: quittiert vor jedem Neuladen, sonst nach dem Ausführen.

## F4 Bon-Datenbank blockiert keinen Versionswechsel – KC-KASSE-DB-VERSIONSWECHSEL
`pos/kc-transaction-store.js`: `onversionchange` schließt die Verbindung. Ein zweiter Tab mit neuerer Version und das Fern-Löschen
(`deleteDatabase`) hängen nicht mehr.

## F5 Stammdaten werden nicht als HTML ausgeführt – KC-KASSE-STAMMDATEN-MASKIEREN
`pos/app.js`:
- Gruppenfarbe nur als echter Farbwert (`kcFarbeSicher`), im Text maskiert.
- Helfergruppen und die erlaubten Gruppen eines Kontos werden maskiert.

## F6 Meldefenster geschlossen – KC-KASSE-MELDEFENSTER
- `recordReliable` (`pos/kc-sync-live-event.js`) merkt die Buchung vor dem ersten `await` vor.
  Vorher wurde zuerst verschlüsselt, das Ergebnis aber nicht benutzt, und erst danach vorgemerkt.
  Rückgabe: `true` heißt angekommen oder sicher vorgemerkt, `false` heißt Speicher voll.
- TSE-Relay (`pos/kc-tse-relay.js` 0.2.1): Eine Signatur gilt erst als gemeldet, wenn `recordReliable` `true` liefert. Solange die Meldung unterwegs ist, geht sie nicht doppelt hinaus.

## F7 Doppelt gemeldete Bons zählen einmal – KC-BARGELD-EINMAL, KC-BON-EINMAL, KC-NACHREICHEN-EIN-DURCHLAUF
**Befund:** Kam die Bestätigung einer Meldung nicht an, reichte die Kasse die Buchung nach. Im Manager lag sie dann mit neuer Ereigniskennung zweimal.
Der Kommentar „Companion erkennt Dubletten“ stimmte nicht.

**Jetzt:**
- `bargeldTagesstand` (Manager) zählt Trinkgeld und Entnahmen je Kasse und eigener Kennung (`id`/`withdrawalId`) einmal.
- `KassenStatistik.buchung` zählt einen Bon je Kasse und `transactionId` einmal. Die gezählten Kennungen liegen in der kleinen Tabelle `kassen_statistik_bons`, nur Kennungen, also auch nach einem Neustart.
- `reicheNach` läuft immer nur in einem Durchgang.
- Der Kommentar ist korrigiert.

## F8 Versionskonstanten = Build-Tags (keine Verhaltensänderung)
| Datei | vorher | jetzt |
|---|---|---|
| `shared/kc-artikelnummern-core.js` | 1.0.1 | 1.0.2 |
| `pos/kc-oberflaechen-anwenden.js` | 0.9.0 | 0.9.26 |
| `pos/kc-kopfzeile.js` | 0.1.0 | 0.3.1 |
| `pos/time-clock-pos.js` | 0.5.3 | stempel-v9 |
| `pos/version-manifest.json` | Betriebs-Build r68, Zeiterfassung stempel-v3 (Schulung v2) | r141, stempel-v9 (Datum der letzten Änderung der Datei: 09.12.2026) |

Jeweils auch in der Schulung. Diese vier Dateien behalten ihren Build-Tag, denn die Konstante wurde an den Tag angeglichen.
Sie werden trotzdem frisch geladen: Der Cache-Name des Service-Workers hängt an der Asset-Liste.

## F9 RLS auch im Test-Nachbau von Supabase (AGENTS.md Regel 20)
In `tests/supabase-nachbau/grundlage.sql` und `grundlage-leitung.sql` hat jede Tabelle RLS.
Geprüft mit einer echten PostgreSQL 16: `stand-bruecke-supabase` 36/36, `stand-leitung-supabase` 17/17, `stand-zuhause-ende-zu-ende` 36/36.
In CI laufen diese drei ohne `KC_TEST_PG` weiter als „übersprungen“.

## Neue Build-Tags
`kc-sync-remote-command.js` 1.8.0 · `kc-sync-live-event.js` 0.9.5 · `kc-transaction-store.js` 0.3.1 · `kc-meldeweg.js` 0.1.1 · `kc-tse-relay.js` 0.2.1
(Kasse, Schulung, Rechner) · PC-Manager: `kc-bargeld-statistik.js` 0.1.1, `kc-uebergabeprotokoll.js` 0.1.1, neu `kc-lokaler-dienst-kopf.js` 1.0.0.

## Bewusst nicht geändert
PIN (vierstellig), `KCManagerAppVersion` V0.31.2.5, Steuersätze (Becher 7 %, Pfand 19 %), Trinkgeld (TrinkgeldAN Schlüssel 5),
Pfandspende und EC-Karte (warten auf Betreiber und Steuerberater), Spenden (keine eigene Meldung).
