# TSE-Relay in der Cloud (fiskaly) – Entwicklung

Feature-IDs: **KC-TSE-CLOUD-RELAY**, **KC-PCM-TSE-ANBIETER** · Stand 23.12.2026 · Programmstand r174 · Dienst `cloudflare/kc-tse-relay` Version 0.2.0 ·
Status: **DEV, nicht für den Echtbetrieb freigegeben, mit fiskaly selbst noch nicht geprüft**

## Zweck
Die Kasse ist seit r170 für eine TSE vorbereitet (`pos/kc-tse-relay.js`, siehe `TSE_RELAY_KASSE_ENTWICKLUNG.md`). Sie
spricht mit einem „TSE-Dienst“ über eine feste Schnittstelle. Bisher war dafür ein Dienst am Mini-PC mit Swissbit-Stick
gedacht, den es noch nicht gibt. Dieser Dienst hier bietet dieselbe Schnittstelle als Cloudflare-Worker an und lässt bei
der Cloud-TSE von fiskaly (SIGN DE, API v2) signieren.

**An der Kasse ändert sich kein Programmcode.** Es werden nur Adresse und Passwort eingetragen und der Schalter
„TSE-Relay (Entwicklung) aktiv“ eingeschaltet. Solange der Schalter aus ist, verhält sich die Kasse wie bisher.

## Aufbau
| Datei | Aufgabe |
|---|---|
| `src/relay-kern.js` | Schnittstelle zur Kasse: `/health`, `/signieren`, `/warteschlange`, `/warteschlange/verarbeiten`, Passwortprüfung, CORS |
| `src/anbieter/register.js` | Register der Anbieterarten mit ihren Eingabefeldern |
| `src/anbieter/fiskaly.js` | Art `fiskaly`: Cloud-TSE fiskaly SIGN DE |
| `src/anbieter/relay.js` | Art `relay`: ein anderer Dienst mit derselben KC-Schnittstelle (z. B. Dienst mit TSE-Stick) |
| `src/verbund.js` | mehrere Anbieter in Reihenfolge, automatischer Wechsel bei Ausfall |
| `src/konfig-speicher.js` | verschlüsselte Ablage der Zugangsdaten, Wiederherstellungspunkt, Änderungsprotokoll |
| `src/verwaltung.js` | Verwaltung der Anbieter (`/verwaltung/…`) für die Eingabeseite |
| `src/kennungen.js` | Kennungen für Vorgang und Kasse in der Form, die fiskaly verlangt (UUID) |
| `einrichten.mjs` | Einmalige Einrichtung bei fiskaly: TSE anlegen, Kasse anmelden, Zustand zeigen |

Der Dienst speichert keine Bons. Offene Vorgänge führt die Kasse selbst und fragt erneut. Eine Wiederholung erkennt der
Anbieter an der Vorgangskennung, es wird nicht doppelt signiert.

## Anbieter wechseln (ab 0.2.0)
**Neuer Anbieter oder anderes System:** eine Datei unter `src/anbieter/` mit `FELDER` (Eingabefelder) und einem Bauer, der
`zustand()` und `signiere()` liefert, dazu eine Zeile in `register.js`. Kasse, Verbund und Verwaltung bleiben unverändert;
die Eingabeseite baut ihr Formular aus den gemeldeten Feldern.

**Zugangsdaten** werden über die Verwaltung eingetragen, nicht im Quelltext und nicht bei der Veröffentlichung:

| Aufruf (Passwort `VERWALTUNG_TOKEN`) | Zweck |
|---|---|
| `GET /verwaltung/anbieterarten` | Arten und ihre Felder |
| `GET /verwaltung/anbieter` | eingetragene Anbieter, Reihenfolge, Zustand |
| `POST /verwaltung/anbieter/pruefen` | Liste prüfen und Auswirkung zeigen, ohne zu speichern |
| `PUT /verwaltung/anbieter` | Liste speichern; gilt sofort |
| `POST /verwaltung/anbieter/zuruecksetzen` | vorherigen Stand wiederherstellen |
| `GET /verwaltung/protokoll` | letzte 50 Änderungen |

- Geheimnisse (API Key, Secret, Passwort) lassen sich nur schreiben, nie lesen. Antworten nennen nur, ob sie hinterlegt
  sind. Ein leeres Geheimfeld beim Speichern behält den hinterlegten Wert.
- Die Ablage im Cloudflare-KV ist mit AES-GCM verschlüsselt; der Schlüssel (`KONFIG_SCHLUESSEL`) steht nur am Worker.
- Das Passwort der Kassen öffnet die Verwaltung nicht.
- Test und Echtbetrieb lassen sich nicht mischen. Echtbetrieb und „kein Anbieter erreichbar“ brauchen eine ausdrückliche
  Bestätigung (`bestaetigeLive`, `bestaetigeOhneTse`).

**Wechsel bei Ausfall:** Die aktiven Anbieter stehen in einer Reihenfolge. Signiert wird beim ersten erreichbaren. Fällt
einer aus, übernimmt der nächste noch in derselben Anfrage; der ausgefallene wird 30 Sekunden nicht gefragt. `/health` und
die Antwort von `/signieren` nennen den Anbieter und kennzeichnen den Ersatzbetrieb (`ersatzbetrieb`).

Was dabei zu beachten ist:
- **Jeder Anbieter ist eine eigene TSE** mit eigener Seriennummer und eigenen Zählern. Ein Ersatzanbieter muss vorher
  fertig eingerichtet sein (TSE in Betrieb, jede Kasse dort angemeldet) und im Echtbetrieb beim Finanzamt gemeldet sein.
  Er kostet im Echtbetrieb auch dann, wenn er nie gebraucht wird.
- **Kein doppeltes Signieren:** Signiert nicht der erste Anbieter, merkt sich der Dienst je Vorgang, wer signiert hat; eine
  Wiederholung geht nur noch dorthin. War beim ausgefallenen Anbieter offen, ob er den Vorgang schon signiert hat (Antwort
  kam nicht an), wird das am Merker vermerkt (`unklarBei`). Solche Vorgänge können bei zwei TSE stehen und gehören in die
  Verfahrensdokumentation. Eine Auswertung dieser Merker gibt es noch nicht.
- Ein Dienst im WLAN des Standes (Mini-PC mit Stick, `http://192.168…`) ist aus der Cloud nicht erreichbar. Als Ersatz
  dafür müsste die Kasse selbst zwei Adressen kennen; das ist nicht gebaut.

## Seite „TSE-Anbieter“ im PC-Manager (KC-PCM-TSE-ANBIETER 1.0.0, ab r174)
PC-Manager → **System & Sicherheit → TSE-Anbieter** (`pc-manager/kc-tse-anbieter.js`). Die Seite bedient die Verwaltung
des Dienstes:

1. Adresse des Dienstes und Verwaltungs-Passwort eingeben, **Verbinden**.
2. Anbieter hinzufügen (Auswahl der Arten kommt vom Dienst), Bezeichnung, Umgebung, Zugangsdaten eintragen, einschalten.
   Die Reihenfolge mit ▲ ▼ festlegen: Der oberste eingeschaltete Anbieter signiert, die folgenden sind Ersatz.
3. **Prüfen** – der Dienst zeigt, was die Änderung bewirkt, und speichert nichts.
4. **Eintragen** – erst jetzt gilt die Änderung, für alle Kassen sofort. Der Dienst meldet den Zustand jedes Anbieters zurück.
5. **Vorherigen Stand wiederherstellen** nimmt die letzte Änderung zurück. „Letzte Änderungen“ zeigt das Protokoll.

- Zugangsdaten und Verwaltungs-Passwort werden im PC-Manager nicht gespeichert (kein Speicher des Browsers, keine
  Sicherung, kein Export). Gemerkt wird nur die Adresse. Hinterlegte Geheimnisse zeigt die Seite nur als „hinterlegt“.
- Nur Hauptverwaltung: Der Kassenwart kann die Seite nicht öffnen, „Verbinden“ verlangt den entsperrten PC-Manager.
- Ein Zustand, den die Seite nicht kennt, heißt „unbekannt“. Ersatzbetrieb und Testumgebung stehen ausdrücklich da.
- Im Schulungs-Manager gibt es die Seite nicht.
- Test: `tests/tse-anbieter-seite.test.cjs` (34 Prüfpunkte, echt im Browser).

## Was die Kasse zurückbekommt
Signatur, Signaturzähler, Transaktionsnummer, Seriennummer der TSE, Start- und Endzeit der TSE, Vorgangsdaten und die
Stammdaten (Algorithmus, Zeitformat, Kodierung, öffentlicher Schlüssel, Zertifikat). Das Zertifikat wird auf `zertifikat`
und `zertifikat2` verteilt, weil Kasse und Finanzamt-Export je Feld höchstens 1000 Zeichen führen. Zusätzlich nennt die
Antwort die Umgebung (`TEST` oder `LIVE`) und den QR-Text von fiskaly (`qrCodeDaten`) zum Vergleich; beides wertet die
Kasse bisher nicht aus.

## Einrichtung (Testumgebung)
1. Konto auf https://hub.fiskaly.com/ anlegen, Organisation erstellen, unter **API Keys** einen Schlüssel für die
   **TEST**-Umgebung erzeugen. Das Secret wird nur einmal gezeigt.
2. Auf dem eigenen PC (Node ab 20) im Ordner `cloudflare/kc-tse-relay`, mit Schlüssel, Secret und einer selbst gewählten
   Geheimzahl in den Umgebungsvariablen `FISKALY_API_KEY`, `FISKALY_API_SECRET`, `TSE_ADMIN_PIN`:
   `node einrichten.mjs tse-anlegen` – nennt am Ende die `FISKALY_TSS_ID`. Die PUK liegt danach in `kc-tse-einrichtung` im eigenen
   Benutzerordner (sicher aufbewahren, nie ins Repository). Bricht der Befehl ab: einfach noch einmal starten, er setzt fort.
3. Je Kasse, mit zusätzlich `FISKALY_TSS_ID`: `node einrichten.mjs kasse-anmelden KASSE-01`. Die Kennung muss genau der
   Kassen-ID an der Kasse entsprechen (`state.master.registerId`), sie steht später im Prüf-QR-Code.
4. Worker: `wrangler kv namespace create TSE_KONFIG`, die id in `wrangler.toml` eintragen, die drei Geheimnisse
   `RELAY_TOKEN`, `VERWALTUNG_TOKEN`, `KONFIG_SCHLUESSEL` mit `wrangler secret put …` hinterlegen, dann `wrangler deploy`.
5. Anbieter über die Verwaltung eintragen (Art `fiskaly`, Umgebung `TEST`, TSS-ID, API Key, API Secret).
6. An der Kasse: Einstellungen → **🧪 TSE (Entwicklung)** → Adresse des Workers und das Passwort (`RELAY_TOKEN`)
   eintragen, „Verbindung testen“, dann den Schalter einschalten.

Zugangsdaten der Anbieter stehen weder im Repository noch im Browser der Kasse. Die Kasse kennt nur ihr Relay-Passwort.
Ohne KV gilt ersatzweise ein einzelner fiskaly-Zugang aus den Geheimnissen `FISKALY_API_KEY`, `FISKALY_API_SECRET` und
der Variable `FISKALY_TSS_ID`; die Verwaltung kann dann nur lesen.

## Verhalten bei Störungen
| Lage | Antwort an die Kasse | Folge an der Kasse |
|---|---|---|
| fiskaly nicht erreichbar, überlastet, Zeitlimit | 503 `tse_nicht_erreichbar` | Vorgang bleibt offen, wird alle 30 s nachgetragen |
| TSE nicht in Betrieb | `/health` meldet `tseVerfuegbar:false` | kein Nachtragen, bis sie wieder da ist |
| Kasse nicht an der TSE angemeldet | 409 `kasse_nicht_an_tse_angemeldet` | bleibt offen, bis Schritt 3 nachgeholt ist |
| Vorgang ohne Vorgangsdaten | 422 `vorgangsdaten_fehlen` | bleibt offen – siehe offene Punkte |
| Passwort fehlt oder falsch | 401 | bleibt offen |

Der Verkauf wartet nie auf den Dienst. Ein Ausfall steht auf dem Bon („TSE ausgefallen – Beleg ohne Signatur“).

## Offene Punkte
- **Mit fiskaly selbst ist nichts geprüft.** Alle Tests laufen gegen einen Nachbau nach der Dokumentation 2.2.3. Zu
  bestätigen sind vor allem: Vorgangsdaten im Schema `raw` als Base64, das Zeitformat der Antwort, die Antwort auf einen
  schon vorhandenen Stand, und ob der QR-Text der Kasse dem von fiskaly entspricht.
- **Vorgänge ohne Vorgangsdaten** (Steuersatz nicht bestimmbar) werden nicht signiert. Was die TSE dann bekommen soll, ist
  steuerlich zu klären.
- **Startzeit der TSE:** Die Kasse lässt nach dem Abschluss signieren. Start und Ende an der TSE liegen deshalb beide nach
  dem Verkauf. Ob das so zulässig ist oder der Vorgang an der TSE schon beim ersten Artikel beginnen muss, ist zu klären;
  das wäre eine Änderung an der Kasse.
- **Kosten:** Die Testumgebung dient nur der Technik. Der Echtbetrieb bei fiskaly ist kostenpflichtig; das braucht eine
  ausdrückliche Entscheidung (Zero-Cost-Regel).
- **Echtbetrieb** (`FISKALY_UMGEBUNG = "LIVE"`) erst nach Freigabe, Probebuchungen und Meldung über ELSTER.
- Die Kasse zeigt bisher nicht an, ob eine Signatur aus der Testumgebung stammt. Bons aus dem Test dürfen nicht als echte
  Belege ausgegeben werden.

## Definition of Done (DEV)
- [x] Schnittstelle wie in `pos/kc-tse-relay.js` beschrieben, Kasse unverändert
- [x] keine Zugangsdaten in Quelltext, `wrangler.toml` oder Antworten
- [x] Wiederholte Anfrage signiert nicht doppelt
- [x] Ausfall des Anbieters hält den Verkauf nicht auf, Nachtragen gelingt
- [x] Test `tests/tse-cloud-relay.test.cjs` (44 Prüfpunkte, davon 11 mit der echten Kasse im Browser), im Marktbetrieb-Lauf
- [x] Mehrere Anbieter, Zugangsdaten über die Verwaltung, Wechsel bei Ausfall: `tests/tse-cloud-relay-verbund.test.cjs` (42 Prüfpunkte)
- [x] Eingabeseite im PC-Manager: `tests/tse-anbieter-seite.test.cjs` (34 Prüfpunkte)
- [ ] Probelauf gegen die fiskaly-Testumgebung
- [ ] Worker veröffentlicht, Kasse verbunden

## Tests
`PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/tse-cloud-relay.test.cjs` und
`node tests/tse-cloud-relay-verbund.test.cjs` – Nachbau der fiskaly-API in
`tests/tse-cloud-relay-fiskaly-nachbau.cjs`.
