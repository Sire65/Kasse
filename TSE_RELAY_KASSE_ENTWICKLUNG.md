# TSE-Relay – Kassenseite (Entwicklung / experimentell)

Stand: 28.09.2026 · Modul `pos/kc-tse-relay.js` (auch `schulung/pos/`) Version 0.1.0 · Status: **DEV, nicht für den Echtbetrieb freigegeben**

## Zweck
Die Kasse schickt nach jedem abgeschlossenen Vorgang eine Signieranfrage an den TSE-Dienst auf dem
Mini-PC am Stand (Swissbit-TSE). Der Dienst selbst ist **nicht** Teil dieses Repos.

**Nachtrag 23.12.2026:** Dieselbe Schnittstelle gibt es jetzt auch als Dienst in der Cloud mit fiskaly statt Mini-PC und
Stick, siehe `TSE_CLOUD_RELAY.md` (KC-TSE-CLOUD-RELAY, Status DEV). Die Kassenseite ist dafür unverändert.

## Grundregel (Betreiber)
„Es darf unsere jetzige Kasse in keiner Weise unbrauchbar machen.“

* Schalter `tseEntwicklungAktiv` steht standardmäßig auf **aus**. Dann gilt: keine Netzabfrage, kein
  Zeitgeber, kein Hinweis und keine neuen localStorage-Einträge. Die Kasse verhält sich exakt wie vorher.
* Eingeschaltet wartet der Verkauf nie auf den Mini-PC. Die Anfrage startet erst **nach** dem
  vollständigen Abschluss (Bon gespeichert, Warenkorb leer, Meldung da), wird nicht abgewartet
  und bricht nach 2 Sekunden ab.

## Einstellungen
Einstellungen → Tab **🧪 TSE (Entwicklung)** (nur nach Service-Anmeldung sichtbar):

| Feld | Speicherort | Standard |
|---|---|---|
| TSE-Relay (Entwicklung) aktiv | `state.master.tseEntwicklungAktiv` | `false` |
| Adresse des Mini-PC-Dienstes | `state.master.tseRelayAdresse` | leer |
| Passwort Mini-PC (Token) | `localStorage.kc_tse_relay_token_v1` (bewusst **nicht** in `state.master`, damit es nicht in Exporte, Sync oder Backups wandert) | leer |

Zusätzlich gibt es die Knöpfe „Verbindung testen“ (`/health`, nimmt auch die noch nicht gespeicherte
Adresse) und „Offene jetzt nachtragen“.

## Ablauf
1. `completeSale()` → am Ende (nur ohne Training und nur bei eingeschaltetem Schalter)
   `KCTseRelay.signiereVorgang(rec)`.
2. `POST /signieren` mit `{transaktionId, kasseId, vorgangsart:"Kassenbeleg-V1", startzeit, endzeit, betragCent}`
   und `Authorization: Bearer <token>`. Dabei gilt: `transaktionId` = `rec.transactionId`,
   `betragCent` = `rec.dueCents` (bei Auszahlungen negativ), `startzeit`/`endzeit` = `rec.startTime`/`rec.endTime`.
3. Bei Erfolg wird die Signatur in `kc_tse_signaturen_v1[transactionId]` abgelegt.
4. Bei Fehler, 503 oder Timeout wird der Vorgang als `status:"ausstehend"` markiert und in
   `kc_tse_offen_v1` aufgenommen. Diese Liste übersteht einen Neustart.
5. Alle 30 s (und 1,5 s nach dem Start) läuft das Nachtragen, solange etwas offen ist:
   `GET /health` → `POST /warteschlange/verarbeiten` → `GET /warteschlange` → `POST /signieren` für jeden
   lokal offenen Vorgang, den der Dienst nicht mehr selbst als offen führt. Pro Runde werden höchstens 20 Vorgänge bearbeitet.
6. Solange etwas offen ist, zeigt der Kopfbereich einen kleinen Hinweis „TSE ⏳ n“.

## Warum die Signatur nicht am Bon steht
Jeder Bon trägt eine Prüfsumme über den ganzen Datensatz (`canonicalTransaction` → `recordHash`).
Ein nachträglich angehängtes `rec.tse` würde die Ledger-Prüfung als Manipulation melden. Deshalb
gibt es eine eigene Liste, zugeordnet über die `transactionId` (mit dem Betreiber abgestimmt).

## Anforderungen an den Mini-PC-Dienst (bitte an den anderen Auftrag weitergeben)
* **CORS**: Die Kasse läuft im Browser. Der Dienst muss `OPTIONS`-Preflight beantworten und
  `Access-Control-Allow-Origin`, `Access-Control-Allow-Headers: Authorization, Content-Type` sowie
  `Access-Control-Allow-Methods: GET, POST, OPTIONS` senden. Sonst blockt der Browser jede Anfrage.
  Je nach Chrome-Version kann zusätzlich `Access-Control-Allow-Private-Network: true` nötig sein.
* **Idempotenz**: `/signieren` mit einer bereits signierten `transaktionId` muss die **vorhandene**
  Signatur zurückgeben und darf nicht neu signieren. Die Kasse wiederholt Anfragen, bis sie eine
  Signatur hat. `/warteschlange/verarbeiten` liefert keine Signaturen, darum holt die Kasse sie danach
  per `/signieren` ab.
* **http vs. https**: Wird die Kasse über `https://` geladen (z. B. GitHub Pages), blockt der Browser
  Aufrufe an `http://192.168…`. Das funktioniert nur, wenn die Kasse selbst über `http://` im WLAN
  geladen wird (Markttag-Start) oder wenn der Dienst https anbietet.

* **Angaben für den Finanzamt-Export (ab Relay 0.2.0, alle optional)**: Die Antwort von `/signieren` darf zusätzlich
  enthalten: `tseStartzeit`, `tseEndzeit` (Zeiten der TSE), `vorgangsdaten` (processData) und
  `tse: { signaturAlgorithmus, zeitformat, vorgangsdatenKodierung, publicKey, zertifikat, zertifikat2 }`.
  Die Kasse meldet Signatur und diese Angaben an den PC-Manager (`kcArt: "tse"` / `"tse-stamm"`), nur bei
  eingeschaltetem Schalter. Fehlen sie, zeigt der Export `TSE-STAMMDATEN-FEHLEN` – es wird nichts erfunden.
  Siehe `DSFINVK_EXPORT.md`, Abschnitt „TSE-Anschluss“.

* **Vorgangsdaten in der Anfrage (ab Relay 0.3.0)**: Die Kasse schickt `vorgangsdaten` (processData nach DSFinV-K 2.4,
  Anhang I) mit, zum Beispiel `Beleg^5.50_7.00_0.00_0.00_0.00^12.50:Bar`. Der Dienst soll genau diesen Text an die TSE
  geben. Das Feld fehlt, wenn ein Steuersatz nicht bestimmbar ist (offene Entnahmegründe, „Divers“ ohne Satz). Was die TSE
  dann bekommt, ist noch festzulegen.
* **Vorgänge**: `/signieren` bekommt auch Storno, Reklamation, Trinkgeld und Entnahme. `betragCent` kann negativ sein.

## Wenn die TSE da ist
1. Mini-PC-Dienst an die echte TSE anschließen, Schnittstelle wie oben.
2. Antwort um `tse: { … }`, `tseStartzeit` und `tseEndzeit` ergänzen. Erst mit Algorithmus, Zeitformat und öffentlichem
   Schlüssel druckt die Kasse den Prüf-QR-Code.
3. An jeder Kasse Adresse und Passwort eintragen und „TSE-Relay aktiv“ einschalten.
4. Verkauf, Storno, Entnahme und Trinkgeld zur Probe buchen und den QR-Code auf dem Bon mit einer Prüf-App lesen.
5. Finanzamt-Export erstellen: Für die Probebuchungen dürfen `TSE-FEHLT` und `TSE-STAMMDATEN-FEHLEN` nicht erscheinen.
6. Kassen und TSE über ELSTER melden, Frist ein Monat.

## TSE-Angaben am Bon (ab r170)
`belegAngaben(rec)` liest sie aus der eigenen Liste. Mit TSE wartet der automatische Bondruck höchstens 2,3 s auf die
Signatur, der Verkauf wartet nie. Fehlt sie, steht „TSE ausgefallen – Beleg ohne Signatur“ auf dem Bon. Bons von vor der TSE
tragen beim Nachdruck „Beleg ohne TSE-Signatur“. Ist die TSE ausgeschaltet, erscheint nichts davon.

## Bekannte Grenzen
* Die Signaturliste liegt im localStorage (~250 Byte pro Vorgang). Das reicht für die Entwicklung.
  Vor einem Echtbetrieb sollte sie in die IndexedDB wandern (localStorage ≈ 5 MB pro Gerät).
* Die Signatur liegt an dem Gerät, das gebucht hat. Ein Nachdruck an einem anderen Gerät trägt sie nicht.
* Mit einer echten TSE wurde noch nichts geprüft.

## Tests
`tests/tse-relay.test.cjs` (mit Nachbau des Dienstes: `tests/tse-relay-mock.cjs`), 44 Prüfpunkte, echt im
Browser. Abgedeckt sind:

* Schalter aus = keine Anfrage
* Body und Token exakt nach Schnittstelle
* Signatur wird gespeichert, Bon-Prüfsummen bleiben gültig
* hängender Mini-PC: Verkauf bleibt sofort (< 700 ms, gemessen 9–24 ms)
* 503 mit Warteschlange
* Neustart
* automatisches Nachtragen
* 30-s-Takt
* Training
* Einstellungen, Passwort nicht im Master

Aufruf: `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/tse-relay.test.cjs`.
Screenshots: zusätzlich `KC_TSE_SCREENSHOTS=<ordner>` setzen.
Mock einzeln starten: `node tests/tse-relay-mock.cjs 8765` (Token `geheim-123`).
