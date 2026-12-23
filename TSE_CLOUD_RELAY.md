# TSE-Relay in der Cloud (fiskaly) – Entwicklung

Feature-ID: **KC-TSE-CLOUD-RELAY** · Stand 23.12.2026 · Dienst `cloudflare/kc-tse-relay` Version 0.1.0 ·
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
| `src/anbieter/register.js` | Register der TSE-Anbieter. Ein weiterer Anbieter kommt als eigene Datei dazu |
| `src/anbieter/fiskaly.js` | Anbieter fiskaly: Anmeldung, Vorgang beginnen und beenden, Stammdaten der TSE |
| `src/kennungen.js` | Kennungen für Vorgang und Kasse in der Form, die fiskaly verlangt (UUID) |
| `einrichten.mjs` | Einmalige Einrichtung: TSE anlegen, Kasse anmelden, Zustand zeigen |

Der Dienst speichert nichts. Offene Vorgänge führt die Kasse selbst und fragt erneut. Eine Wiederholung erkennt fiskaly an
der Vorgangskennung, es wird nicht doppelt signiert.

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
   `node einrichten.mjs tse-anlegen` – nennt am Ende die `FISKALY_TSS_ID`.
3. Je Kasse, mit zusätzlich `FISKALY_TSS_ID`: `node einrichten.mjs kasse-anmelden KASSE-01`. Die Kennung muss genau der
   Kassen-ID an der Kasse entsprechen (`state.master.registerId`), sie steht später im Prüf-QR-Code.
4. `FISKALY_TSS_ID` in `wrangler.toml` eintragen. Geheimnisse mit `wrangler secret put RELAY_TOKEN`,
   `… FISKALY_API_KEY`, `… FISKALY_API_SECRET` hinterlegen, dann `wrangler deploy`.
5. An der Kasse: Einstellungen → **🧪 TSE (Entwicklung)** → Adresse des Workers und das Passwort (`RELAY_TOKEN`)
   eintragen, „Verbindung testen“, dann den Schalter einschalten.

Zugangsdaten stehen weder im Repository noch im Browser der Kasse. Die Kasse kennt nur das Passwort des Relays.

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
- [x] Test `tests/tse-cloud-relay.test.cjs` (45 Prüfpunkte, davon 12 mit der echten Kasse im Browser), im Marktbetrieb-Lauf
- [ ] Probelauf gegen die fiskaly-Testumgebung
- [ ] Worker veröffentlicht, Kasse verbunden

## Tests
`PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/tse-cloud-relay.test.cjs` – Nachbau der fiskaly-API in
`tests/tse-cloud-relay-fiskaly-nachbau.cjs`.
