# Korrekturen aus PRÜFUNG FÜNF (r143–r167)

Build **0.31.3.6-r143-fuenf**, Stand 21.12.2026. Baut auf r142 (Paket G, `d499cac`) auf.
Befunde: `PRUEFUNG_FUENF.md` (Zweig `claude/pruefung-fuenf`). Eingespielt wird erst nach Freigabe durch den Betreiber.

Behoben sind die Punkte, die der Bericht unter „Technisch zuerst“ nennt: **H1, H2, H3, H5, H6, M1, M2, M8**.

Neuer Test: `tests/pruefung-fuenf.test.cjs` mit 81 Prüfungen, alle bestanden. Gegenprobe gegen r142: 68 FEHLER, jeder der
acht Punkte rot. Der Test prüft die beiden lokalen Dienste echt über HTTP und Kasse und Schulung im Browser.

## Die Punkte

| Punkt | Befund | Behebung (Quelle) |
|---|---|---|
| H1 | Kassen-Dienst 47391 nahm die Herkunft `null` an und ließ Zugriffe vom selben Rechner ohne Schlüssel zu. Jede Webseite im Browser des Kassen-PCs konnte Kassen-Token, Datenschlüssel und Stammdaten lesen, per `text/plain` Buchungen melden, Fernbefehle quittieren und Gutscheinnummern verbrauchen. | Neues Tor `kassenTor()` in `manager-companion/herkunft.js` (derselbe Kern wie F1, kein zweiter), eingesetzt in `device-companion/index.js`. Mit gültigem Schlüssel (Tablets) unverändert. Ohne Schlüssel: nur Seiten dieses PCs (127.0.0.1, localhost, [::1], eigene Netzwerkadresse), `null` und fremde Seiten 403, Schreiben nur als JSON (415), Browser-Aufrufe ohne Origin (Bild, Link einer fremden Seite) 403. Eine von Hand eingetippte Adresse und Aufrufe ohne Browser (Starter, Stand-Brücke) bleiben erlaubt. `pos/kc-sync-status-leds.js` 0.2.1 schickt „Sitzung freigeben“ als JSON. |
| H2 | Manager-Dienst 47392, `/zentral/*`: `null` erlaubt, kein Aktions-Kopf. | `/zentral/*` ist keine Ausnahme mehr vom F1-Tor: `null` fremd, Schreiben nur mit `X-KC-Aktion: 1` und JSON, Vorabfrage über `vorabfrage()`. `pc-manager/kc-zentral.js` 0.1.1 schickt den Kopf. Doku: `ZENTRAL_HERKUNFT.md`. |
| H3 | Reklamation mit Auszahlung hängte den Bon an den Zwischenspeicher, bevor gespeichert war: bei Speicherfehler Phantom-Bon, doppelte Bonnummer. Keine Fenstersperre. | `recordComplaintRefund` arbeitet mit einer Kopie (wie G8 beim Storno), führt nach dem `await` mit nachgeladenen Bons zusammen und prüft `KCKasseFenster.gesperrt()`. |
| H5 | Übungsbuchungen „Auf Konto“ standen im offenen Betrag und in der Sammelrechnung. | `kcAccountOpenAmount` und `kcCreateInvoice` filtern `training`. Übungsbuchungen bleiben im Speicher, kommen aber nie in eine echte Rechnung. |
| H6 | Demodaten landeten im Finanzamt-Export und verschoben die Z-Nummern. | `pc-manager/kc-dsfinvk-export.js` 1.2.1 entfernt Datensätze mit `demo:true` bzw. Quelle `demodaten` aus Bons, Abschlüssen, Trinkgeld und Entnahmen, bevor der Kern rechnet. Die Zahl steht in der Datenquelle und damit im Prüfbericht. Der Export-Kern 1.4.3 bleibt unverändert. |
| M1 | Parken umging die Trainings-Sperre. | `parken()` merkt den Modus, `holen()` holt nur im selben Modus. Geparkte Bons von vor r143 tragen keinen Modus: Sie gelten als echte Bons. |
| M2 | Ein geholter Bon blieb bei vollem Speicher geparkt und ließ sich zweimal buchen. | `holen()` trägt den Bon zuerst aus der Parkliste aus und prüft das Schreiben. Scheitert es, bleibt alles wie es war, mit sichtbarer Meldung. `kc-oberflaechen-anwenden.js` 0.9.27. |
| M8 | Ein Service-Worker-Wechsel lud die Kasse sofort neu, auch mit offenem Bon. | `controllerchange` ruft `KCProgrammVersion.neuLadenAnfordern()` auf. Neu geladen wird erst in der Ruhepause. Ohne das Modul (Schulung) wird gewartet, bis Warenkorb und Dialoge leer sind. |

## Bewusst nicht geändert

- **K1, K2, M12:** warten auf den Steuerberater.
- Vorgaben: PIN vierstellig, KCManagerAppVersion „V0.31.2.5“, Becher 7 %, Pfand 19 %, Trinkgeld = TrinkgeldAN mit Schlüssel 5,
  Pfandspende und EC-Karte, Spenden nicht separat melden.
- **Kein Pflichtkopf `X-KC-Aktion` auf 47391:** Ältere, noch zwischengespeicherte Kassenseiten senden ihn nicht. Das wäre ein
  Mischstand nach Regel 16. JSON-Pflicht und Herkunftsprüfung erzwingen dieselbe Vorabfrage.
- Die übrigen Befunde (H7, M3–M7, M9–M19, N1–N27) stehen weiter offen, Reihenfolge laut `PRUEFUNG_FUENF.md` Abschnitt 6.
  H4 und H8 sind mit r144 behoben (siehe unten).

## Auswirkungen für den Betrieb

- Der Mini-PC braucht die neuen Dienste (`device-companion`, `manager-companion`), damit H1 und H2 wirken.
- Wird die Kasse am PC als Datei per Doppelklick geöffnet (Herkunft `null`), bekommt sie vom Kassen-Dienst keine Antwort mehr,
  ebenso ein so geöffneter PC-Manager bei `/zentral/*`. Laut Starter und Doku wird beides immer über `http://…` geöffnet.

## Definition of Done

- [x] Korrektur an der Quelle, Kasse und Schulung gleich, Rechner neu gebaut (`node tools/rechner-bauen.cjs --pruefen`)
- [x] Build und Modulversionen angehoben, Manifeste und Testpins nachgezogen
- [x] `tests/pruefung-fuenf.test.cjs` grün, Gegenprobe rot, in der CI-Liste
- [ ] am Stand: Kasse am PC und ein Tablet einmal verbinden, Feierabend-Knopf, „Zentrale Datenhaltung“ im PC-Manager öffnen

---

# Korrekturen aus PRÜFUNG FÜNF, Schritt 3 (r144)

Build **0.31.3.6-r144-bonnr**, Stand 21.12.2026. Baut auf r143 (`9305715`) auf. Behoben: **H4, H8**.

Neuer Test: `tests/pruefung-fuenf-bonnr.test.cjs` mit 61 Prüfungen, alle bestanden. Gegenprobe gegen r143: 51 FEHLER, darunter
„Datenbank leeren“ löscht mit offenem Bon sofort, und das Wiederherstellen setzt die Bonnummer von 900 auf 3 zurück. Der Test
prüft den Kassen-Dienst echt (SQLite und HTTP), den Export-Kern mit den Beispieldaten und Kasse und Schulung im Browser.

| Punkt | Befund | Behebung (Quelle) |
|---|---|---|
| H4 | Ein Ersatz-Tablet mit dem Zettel einer Kasse zählte die Bonnummern von seinem eigenen Stand weiter (ab Werk 123) und vergab Nummern dieser Kasse doppelt. Der Export prüfte nicht auf doppelte Nummern. | **Kassen-Dienst** (`device-companion/index.js`, KC-BONNUMMER-JE-KASSE): merkt sich je Kassen-Kennung die höchste gemeldete Bonnummer (`local_settings`, in derselben Transaktion wie die Buchung). Übungsbons, Sondermeldungen und kleinere Nummern ändern den Merker nicht. Buchungen von vor r144 werden einmal nachgetragen. Abfrage `GET /kc-sync-hoechste-bon?registerId=…` (hinter dem Tor aus H1) und in jeder Antwort auf eine Buchung. **Kasse** (`app.js`): `kcBonNrMindestens()` hebt `nextBon` auf höchste + 1, nie darunter, mit sichtbarem Hinweis. Abgefragt beim Start (`kcBonNrVomKassenPc`) und nach jeder Buchung (`kc-sync-live-event.js` 0.9.6). `applyConfig` senkt die Bonnummer nicht mehr. Bei einem fremden Zettel zählt die Kasse nach dem höchsten Bon dieser Kasse auf dem Gerät weiter. **Export-Kern** 1.4.4: neuer Befund `BON-NR-DOPPELT` (Fehler). |
| H8 | Der Fernbefehl „Datenbank leeren“ löschte sofort, auch mitten im Bon und samt der noch nicht gemeldeten Verkäufe, ohne Wiederherstellungspunkt. Die Wiederherstellung ersetzte auch durch eine ältere Sicherung, meldete „vollständig ersetzt“ vor dem Speichern und setzte `nextBon` zurück. | **Leeren** (`kc-sync-remote-command.js` 1.8.1, KC-FERNLOESCHEN-NACHWEIS, Regel 10): gelöscht wird erst, wenn 1. kein Bon offen und kein Fenster geöffnet ist, 2. alle Buchungen beim Kassen-PC sind (keine offenen, keine abgelehnten) und 3. eine Vollsicherung geprüft (SHA-256) auf dem Mini-PC liegt. Hat während der Sicherung jemand kassiert, wird nicht gelöscht. Sonst bleibt alles stehen, und die Kasse zeigt den Grund. Der Befehl wird beim Empfang quittiert und an der Kasse dauerhaft vorgemerkt (`kc_fernloeschen_offen_v1`, übersteht Neuladen). Er hält so keine späteren Befehle (Sperren, Gerät verloren) in der Warteschlange des Kassen-PCs auf. Bei jeder Abfrage (20 s) prüft die Kasse erneut und löscht, sobald alles erfüllt ist. Nach einer gescheiterten Sicherung wartet sie 5 Minuten. Der Sendeweg der Sicherung ist dieselbe Funktion wie beim Knopf „An den Mini-PC senden“ (`kcVollsicherungAnPc`). „Gerät verloren“ bleibt bewusst sofort (Diebstahl). **Wiederherstellen** (`app.js`): die Rückfrage nennt Anzahl und letzten Verkauf auf dem Gerät und in der Sicherung. Fehlen Verkäufe des Geräts in der Sicherung, heißt sie „Ältere Sicherung wiederherstellen?“ und sagt, wie viele verloren gingen. Verkäufe und Übungsverkäufe werden verbindlich gespeichert und abgewartet. Erst danach kommt die Meldung. Die Bonnummer wird nie kleiner. |

## Angepasste ältere Tests (bewusste Verhaltensänderung)

- `tests/restpunkte-e.test.cjs` (E10) und `tests/sicherheit-f.test.cjs` (F2): Sie erwarteten, dass „Datenbank leeren“ sofort löscht.
  Jetzt stellen sie die Voraussetzungen bereit: Kassen-PC nimmt Buchungen an, Mini-PC bestätigt die Sicherung, kein Fenster offen.
  Was sie prüfen (alle Ablagen weg, Vorgemerktes nicht zurückgeschrieben, Zugänge bleiben, Quittung), ist unverändert.
- `tests/kasse-pruefung-08-10.test.cjs`: Die Wiederherstellung ersetzt weiterhin mit Löschen, jetzt über das abgewartete
  `kcSpeichern` statt `saveTransactions`.

## Grenzen (bewusst)

- Ein Ersatz-Tablet, das seinen ersten Bon kassiert, **bevor** es den Kassen-PC je erreicht hat, kennt die höchste Nummer noch
  nicht. Sobald die erste Buchung ankommt, hebt die Antwort die Nummer an. Bis dahin vergebene Doppelte zeigt der Export als
  `BON-NR-DOPPELT`. Der Doku-Hinweis „vor dem ersten Bon kurz warten“ steht in `TABLET_UND_MANAGER_KOPPELN.md` und
  `EINRICHTUNG_SCHRITT_FUER_SCHRITT.md`.
- Der Kassen-Dienst merkt sich die Nummer je Mini-PC. Bei zwei Mini-PCs (Notfall-PC) kennt der zweite die Nummern des ersten nicht.
- Der PC-Manager fragt beim Leeren weiterhin nur den Bestätigungstext ab. „Zugestellt“ heißt dort: Die Kasse hat das Löschen
  vorgemerkt. Ob schon gelöscht wurde, zeigt die Kasse. Eine Vormerkung lässt sich nicht zurücknehmen (wie bisher der Befehl).

## Definition of Done (r144)

- [x] Korrektur an der Quelle, Kasse und Schulung gleich, Rechner neu gebaut (`node tools/rechner-bauen.cjs --pruefen`)
- [x] Build und Modulversionen angehoben (Live-Meldung 0.9.6, Fernbefehl 1.8.1, Export-Kern 1.4.4), Manifeste und Testpins nachgezogen
- [x] `tests/pruefung-fuenf-bonnr.test.cjs` grün, Gegenprobe rot, in der CI-Liste
- [ ] am Stand: Ersatz-Tablet mit einem Kassenzettel koppeln und prüfen, dass die Bonnummer weiterzählt

---

# r145 – Klarere Meldung beim Finanzamt-Export zu Hause

Build **0.31.3.6-r145-zuhause**. Anlass: Bild des Betreibers vom 21.12.2026: Export zu Hause mit 28 Tagesabschlüssen und
0 Vorgängen. Die Prüfung meldete nur „Die Zahl der Bons weicht vom Tagesabschluss ab“. Ursache ist kein Fehler: Zu Hause
gibt es die Abschlüsse (über das Internet), aber nicht die einzelnen Bons (nur am Stand).

`pc-manager/kc-dsfinvk-export.js` 1.2.2 (Kasse und Schulung gleich): Ohne Manager-Dienst und mit Abschlüssen im Zeitraum steht
ganz oben ein roter Hinweis mit Ursache und Schritten. Er erscheint, wenn gar keine Bons da sind („keine Bons“) oder wenn die
Abschluss-Anzahl abweicht („fehlen Bons“). Am Stand-PC und in der Schulung erscheint er nicht. Ergebnis, Befunde und ZIP sind unverändert.
Test `tests/dsfinvk-zuhause.test.cjs` 13/13, Gegenprobe gegen r144: 6 FEHLER.

---

# r146 – Zweitfenster und verstellte Geräteuhr (M6, M7)

Build **0.31.3.6-r146-uhrzeit**, Stand 21.12.2026. Baut auf r145 (`8f5d0fb`) auf. Behoben: **M6, M7**.

Neuer Test: `tests/pruefung-fuenf-uhr-fenster.test.cjs` mit 44 Prüfungen, alle bestanden (Kasse und Schulung im Browser).
Gegenprobe gegen r145: 35 FEHLER, darunter „Bon 3 und 4 fallen aus dem Abschluss“ und „gesperrtes Fenster schließt ab“.

| Punkt | Befund | Behebung (Quelle) |
|---|---|---|
| M6 | Ein gesperrtes Zweitfenster derselben Kasse (KC-KASSE-EIN-FENSTER) holte weiter Fernbefehle ab und führte sie aus, auch den Fern-Abschluss, mit veraltetem Stand. | `kc-sync-remote-command.js` 1.8.2: `pruefeAufBefehl()` kehrt in einem gesperrten Fenster sofort zurück. Es holt nichts ab, schließt nicht ab und leert nicht. Die Befehle bleiben beim Kassen-PC liegen, bis das Fenster mit der Kasse sie abholt oder jemand „Hier weiterarbeiten“ drückt. Zusätzlich lehnt `createClosing()` (`app.js`) in einem gesperrten Fenster ab, mit demselben Hinweis wie beim Verkauf. Der Fern-Abschluss meldet dann „nicht möglich“. |
| M7 | Die Abschlussgrenze war nur die Uhrzeit des letzten Abschlusses. Ging die Geräteuhr vor und wurde sie danach zurückgestellt, lag dieser Abschluss „in der Zukunft“. Alle späteren Verkäufe, Trinkgelder, Entnahmen und Wechselgelder hatten eine frühere Uhrzeit und fielen aus jedem Abschluss heraus. | `app.js` (KC-ABSCHLUSS-UHRZEIT): Jeder neue Abschluss merkt sich unabhängig von der Uhr, was er enthält: Bonnummern-Bereiche und die Kennungen von Wechselgeld, Entnahmen und Trinkgeld. Das steht in `kc_abschluss_abdeckung_v1`, nicht im Abschlusscode und nicht im QR-Code. Es gehört zur Vollsicherung und wird bei „Datenbank leeren“ mitgelöscht. **Normalfall unverändert:** Zugeordnet wird nach Uhrzeit. Erst wenn die Uhrzeiten nicht mehr passen, wird nach dieser Abdeckung zugeordnet. Das ist der Fall, wenn der letzte Abschluss in der Zukunft liegt oder ein älterer Abschluss später endet als der letzte. Dann fällt nichts heraus und nichts wird doppelt gezählt. Die Abschluss-Prüfung (`kc-abschluss-pruefung.js` 1.1.0) warnt sichtbar (`uhr_zurueck`). Der Abschluss trägt `uhrKonflikt: true`. |

## Grenzen (bewusst)

- Abschlüsse von **vor r146** haben keine Abdeckung. Liegt so ein alter Abschluss in der Zukunft, gilt für ihn weiter die Uhrzeit.
  Die Warnung sagt dann deutlich: „Verkäufe … können fehlen – bitte Geräteuhr prüfen und den Betreiber informieren.“
- In einem Abschluss mit `uhrKonflikt` ist „Beginn“ (`periodStart`) die Grenze des letzten Abschlusses ohne Abdeckung. Die Zeitspanne
  im Bericht ist dann länger als der Markttag. Die Summen stimmen. Der Finanzamt-Export ordnet nicht nach dieser Zeitspanne.
- Ein gesperrtes Fenster führt auch „Sperren“ und „Gerät verloren“ nicht aus. Das macht das Fenster mit der Kasse. Ist es zu,
  geschieht es, sobald jemand in einem Fenster „Hier weiterarbeiten“ drückt. Ein gesperrtes Fenster kann ohnehin nicht kassieren.

## Definition of Done (r146)

- [x] Korrektur an der Quelle, Kasse und Schulung gleich, Rechner neu gebaut (`node tools/rechner-bauen.cjs --pruefen`)
- [x] Build und Modulversionen angehoben (Fernbefehl 1.8.2, Abschluss-Prüfung 1.1.0), Manifeste und Testpins nachgezogen
- [x] `tests/pruefung-fuenf-uhr-fenster.test.cjs` grün, Gegenprobe rot, in der CI-Liste
- [ ] am Stand: Datum/Uhrzeit der Tablets auf „automatisch“ prüfen

---

# r147 – PC-Manager: sicheres Speichern und nur ein Fenster (M9)

Build **0.31.3.6-r147-speichern**, Stand 21.12.2026. Baut auf r146 (`937b23c`) auf. Behoben: **M9**.

Neuer Test: `tests/pruefung-fuenf-manager-speichern.test.cjs` mit 36 Prüfungen, alle bestanden (PC-Manager und Schulung im
Browser). Gegenprobe gegen r146: 32 FEHLER, darunter „Speicher voll: eingelesener Abschluss nicht gespeichert“ und
„zweites Fenster ist nicht gesperrt und überschreibt den Stand“.

| Punkt | Befund | Behebung (Quelle) |
|---|---|---|
| M9 | `saveAll` (`pc-manager/app.js`) schrieb 31 Ablagen nacheinander ohne Absicherung, `kcm_sales` (groß) vor den Abschlüssen. Bei vollem Speicher brach es ab: eingelesene Abschlüsse und Zählungen waren nach dem Neuladen weg. Die Automatik meldete das nur in der Konsole. Zwei Fenster überschrieben sich gegenseitig den Stand. | **Speichern** (KC-MANAGER-SPEICHERN): jede Ablage einzeln abgesichert. Zuerst Abschlüsse, Zählungen, Geld, Entnahmen, Trinkgeld und Sende-Warteschlange, die Verkäufe zuletzt. Was nicht gespeichert werden konnte, steht oben als roter Hinweis (Regel 11). Der Hinweis bleibt bis zum nächsten erfolgreichen Speichern. `saveAll` gibt `true`/`false` zurück und wirft nicht mehr. Die Verzehraufstellung (1.0.1) zeigt dann „nicht gespeichert“ statt „gespeichert“. **Ein Fenster** (`pc-manager/kc-manager-fenster.js` 1.0.0, KC-MANAGER-EIN-FENSTER): dasselbe Vorgehen wie die Fenstersperre der Kasse. Das zweite Fenster sperrt sich, und „Hier weiterarbeiten“ übernimmt. Schreibt ein anderes Fenster derselben Herkunft den Manager-Stand (auch „Markt neu starten“), sperrt sich dieses Fenster, weil sein Stand veraltet ist. Ein gesperrtes Fenster speichert nichts. |

## Grenzen (bewusst)

- Beim Start speichert der Manager (wie bisher) sofort, auch ein zweites Fenster vor seiner Sperre. Er schreibt dabei nur zurück, was
  er gerade gelesen hat, und ändert den Stand nicht. Der Test prüft, dass der gespeicherte Stand beim Öffnen eines zweiten Fensters
  gleich bleibt. Ein Versuch, das Start-Speichern bis zur Fenster-Entscheidung zu verschieben, wurde verworfen: In der Schulung
  überschrieb das verschobene Speichern die gerade automatisch geladenen Vorführdaten (CI-Lauf „betrieb“, `manager-umsatz-wie-kasse-browser`).
- Der echte PC-Manager und der Schulungs-Manager unter derselben Adresse teilen sich den Browser-Speicher (wie bisher). Speichert der eine,
  sperrt sich der andere. So kann er den Stand des anderen nicht überschreiben.

## Definition of Done (r147)

- [x] Korrektur an der Quelle, PC-Manager und Schulung gleich
- [x] Build angehoben (r147, app.js-Kennung, Verzehraufstellung 1.0.1, neues Modul 1.0.0), Manifeste und Testpins nachgezogen
- [x] `tests/pruefung-fuenf-manager-speichern.test.cjs` grün, Gegenprobe rot, in der CI-Liste
- [ ] am Stand: PC-Manager zweimal öffnen, das zweite Fenster zeigt die Sperre

# r148 – Gutschein-Vollzahlung im Finanzamt-Export (M11)

Befund: Wurde ein Bon komplett mit Gutschein bezahlt (Zahlart `voucher`), fehlte im DSFinV-K-Export die Zeile `MehrzweckgutscheinEinloesung` samt Gutscheinnummer. Die Kasse hatte die Nummer auch gar nicht im Bon gespeichert. Gutschein-Teilzahlungen waren schon richtig.

Korrektur an der Quelle:

- Kasse (`pos/app.js`, Schulung gleich): `completeSale` bekommt die Gutscheinnummer und schreibt sie als `voucherCode` in den Bon. Die Nummer bleibt im schlanken Bon erhalten, und ein Storno übernimmt sie.
- `kc-gutschein.js` 0.3.0 gibt die Nummer bei der Vollzahlung weiter.
- Export-Kern `dsfinvk-export-core.js` 1.4.5: Ein Vollzahlungs-Bon bekommt die Zeile `MehrzweckgutscheinEinloesung` (Schlüssel 5, Betrag mit umgekehrtem Vorzeichen, `GUTSCHEIN_NR` aus `voucherCode`). Er bekommt keine Zahlung. Damit taucht der Gutschein nicht mehr als unbekannte Zahlart auf.
- `DSFINVK_EXPORT.md` beschreibt Teil- und Vollzahlung.

Prüfung: `tests/pruefung-fuenf-gutschein-export.test.cjs` mit 29 Prüfungen. Gegen r147 schlagen 24 davon fehl.

## Grenzen (bewusst)

- Bons von vor r148 haben keine Nummer, `GUTSCHEIN_NR` bleibt dort leer. Die Zeile selbst erscheint trotzdem.
- Die steuerliche Einordnung des Gutscheins (M12) ist nicht verändert, sie wartet auf den Steuerberater.

## Definition of Done (r148)

- [x] Korrektur an der Quelle, Kasse, Schulung und Kern gleich
- [x] Build angehoben (r148, Kern 1.4.5, Gutschein 0.3.0), Manifeste und Testpins nachgezogen
- [x] Test grün, Gegenprobe rot, in der CI-Liste
- [ ] am Stand: Gutschein-Vollzahlung buchen und im Export die Gutscheinzeile sehen

# r149 – Bestätigungen von Geldübergaben gehen nicht mehr verloren (M13)

Befund: Der PC-Manager setzte den Merker „zuletzt abgeholt“ (`kcm_finance_letzte_bestaetigung_v1`), bevor er die Bestätigungen der Kassen verarbeitet hatte. Fehler wurden verschluckt. War Supabase oder der Manager-Dienst kurz nicht erreichbar, ging die Bestätigung für immer verloren. Die Übergabe blieb dann auf „An der Kasse – wartet auf Bestätigung“, obwohl die Kasse gebucht hatte.

Korrektur an der Quelle (`pc-manager/kc-finance-uebergaben.js` 1.4.0, Schulung gleich):

- Der Merker wird erst nach erfolgreicher Verarbeitung weitergesetzt.
- Bei einem Fehler bleibt der alte Merker stehen, und beim nächsten Abruf (spätestens nach 30 s) wird es erneut versucht. Fehler sind z. B.: Liste nicht abrufbar, Status nicht gesetzt, oder bei geteilten Kassetten der Stand der anderen Kassen unbekannt.
- Oben erscheint ein roter Hinweis (Regel 11).
- Wiederholen ist gefahrlos: Gesetzt wird nur, was noch auf `manager_received` steht.
- Jede Übergabe wird je Abruf nur einmal gesetzt.
- „Noch nicht alle Kassen haben bestätigt“ ist kein Fehler. Die nächste Bestätigung prüft erneut.
- `alleKassenBestaetigt` liefert weiter `true`/`false`. Intern unterscheidet `kassenStand` zusätzlich „unbekannt“.
- Schnellzugang `dev-quick-access.js` 0.29.25 lädt die neue Fassung.

Prüfung: `tests/pruefung-fuenf-finance-bestaetigung.test.cjs` mit 27 Prüfungen. Gegen r148 schlagen 13 davon fehl.

## Grenzen (bewusst)

- Lehnt der Server eine Übergabe dauerhaft ab, bleibt der rote Hinweis stehen, und der Abruf wiederholt sich. Das ist gewollt: lieber sichtbar als still verloren. Abhilfe am Folgetag ist „Erledigt“.
- M14 („Erneut senden“) und M15 (Server) sind eigene Punkte.

## Definition of Done (r149)

- [x] Korrektur an der Quelle, PC-Manager und Schulung gleich
- [x] Build angehoben (r149, Modul 1.4.0, Schnellzugang 0.29.25), Testpins nachgezogen
- [x] Test grün, Gegenprobe rot, in der CI-Liste

# r150 – „Erneut senden“ bucht nie doppelt (M14)

Befund: Der Notknopf „Erneut senden“ bei Geldübergaben schickte ein Kurzpaket ohne Stückelung und ohne Aufteilung, und zwar mit der nackten `correlation_id`. Die automatische Weitergabe schickt dagegen das volle Money-Butler-Paket, bei geteilten Kassetten je Kasse mit der ID `correlation_id#KASSE`. Die Kasse erkennt eine Übergabe an dieser Buchungs-ID. Bei einer anderen ID hätte sie ein zweites Mal gebucht, bei geteilten Kassetten sogar den Gesamtbetrag an einer Kasse. Auch Übergaben für vergangene Tage gingen über den Knopf noch hinaus.

Korrektur an der Quelle (Regel 3, kein eigener Nebenweg):

- `kc-money-butler-cloud-intake.js` 1.5.2 bietet `erneutSenden(zeile)` an. Das ist derselbe Weg wie die Automatik: Prüfung des Pakets, Sperre für vergangene Tage, dieselben IDs, dasselbe versiegelte Paket.
- `kc-finance-uebergaben.js` 1.4.1: Der Knopf ruft nur noch diesen Weg. Fehlt der Baustein, ist das Paket kaputt, der Tag vorbei oder der Manager-Dienst aus, kommt ein roter Hinweis, und es wird nichts gesendet.
- Schnellzugang 0.29.26.

Prüfung: `tests/pruefung-fuenf-erneut-senden.test.cjs` mit 19 Prüfungen. Der Test vergleicht, was der Knopf sendet, Zeichen für Zeichen mit dem, was die Automatik sendet. Geprüft wird das für eine Kasse und für eine geteilte Kassette. Gegen r149 schlagen 14 Prüfungen fehl. Für diesen Vergleich musste dort nur `freigeben` nach außen gereicht werden.

## Grenzen (bewusst)

- Welche `register_id` die Money-Butler-App vergibt, ist aus diesem Repo nicht feststellbar. Der Knopf nimmt jetzt die Ziele aus dem Paket, genau wie die Automatik.

## Definition of Done (r150)

- [x] Korrektur an der Quelle, PC-Manager und Schulung gleich
- [x] Build angehoben (r150, Weitergabe 1.5.2, Übergaben 1.4.1, Schnellzugang 0.29.26), Testpins nachgezogen
- [x] Test grün, Gegenprobe rot, in der CI-Liste

# r151 – Server-Funktion überschreibt keine Geld-Datensätze mehr (M15)

Befund: Die Server-Funktion `kc-finance-bridge` speicherte Geldübergaben (`cash_transfer_create`), Zählungen (`cash_count_create`) und Abschlussberichte (`closing_report_upsert`) per `upsert(onConflict: correlation_id)`. Dadurch sprang eine schon weitergegebene Übergabe auf „pending_manager“ zurück, wenn sie noch einmal gesendet wurde. Ein Abschluss, den die Verwaltung schon übernommen hatte, ließ sich nachträglich ändern. Gehörte die ID einer anderen Organisation, wäre deren Datensatz überschrieben worden. Die Gegenprobe zeigt alle drei Fälle.

Korrektur an der Quelle (`supabase/functions/kc-finance-bridge/index.ts`):

- Gehört die ID einer anderen Organisation: 409 `CORRELATION_ID_CONFLICT`, es wird nichts geschrieben.
- Gleicher Inhalt (Wiederholung): Die Antwort ist OK und enthält den bestehenden Datensatz. Der Status bleibt.
- Geänderter Inhalt ist nur erlaubt, solange der Datensatz noch nicht verarbeitet ist. So war es auch vorher möglich, eine Korrektur oder Nachzählung nachzureichen. Danach kommt 409: `CASH_TRANSFER_ALREADY_PROCESSED`, `CASH_COUNT_ALREADY_PROCESSED` oder `CLOSING_REPORT_ALREADY_IMPORTED`.
- Status- und Verarbeitungsfelder werden nie zurückgesetzt.
- Beträge werden als Zahl verglichen, „300.00“ aus der Datenbank gilt also als gleich 300.
- Der PC-Manager meldet alle Abschlüsse bei jedem Abgleich erneut. Gleiche Beträge nach der Übernahme bleiben ohne Fehler. Bei einem anderen Betrag zeigt er wie bisher „Rest wird erneut versucht“.

Prüfung: `tests/pruefung-fuenf-finance-bridge-schreiben.test.cjs` mit 18 Prüfungen. Dabei läuft der echte Funktionscode gegen eine nachgestellte Datenbank. Gegen r150 schlagen 11 Prüfungen fehl.

## Einspielen (nicht automatisch)

Die Server-Funktion wird nicht über GitHub Pages ausgeliefert. Sie muss von Hand in Supabase veröffentlicht werden, am besten nach Marktschluss:

1. Die veröffentlichte Fassung mit der Fassung im Repo vor dieser Änderung vergleichen.
2. `kc-finance-bridge` neu veröffentlichen.
3. Prüfen: Eine Übergabe zweimal senden. Die zweite Antwort ist OK, und der Status bleibt.

Rückweg: die vorige Fassung der Funktion wieder veröffentlichen. Die Datenbank ändert sich nicht.

Bis die neue Fassung eingespielt ist, gilt das alte Verhalten. Die Kasse und der PC-Manager arbeiten mit beiden Fassungen.

## Grenzen (bewusst)

- Ob `correlation_id` in den Tabellen eindeutig ist, ist nicht feststellbar, weil die DDL nicht im Repo liegt. Die Funktion verlässt sich nicht darauf. Sie sucht zuerst nach der ID und meldet eine Doppelung beim Anlegen (23505) als 409.
- Einen Abschluss, der sich nach der Übernahme durch die Verwaltung ändert, entscheidet ein Mensch. Er wird nicht still überschrieben.

## Definition of Done (r151)

- [x] Korrektur an der Quelle
- [x] Build angehoben (r151)
- [x] Test grün, Gegenprobe rot, in der CI-Liste
- [x] Server-Funktion in Supabase eingespielt (22.12.2026, Fassung 19). Vorher war Fassung 18 gleich mit dem Repo-Stand vor der Änderung, die neue Fassung ist gleich mit dem Repo. Der Aufruf ohne Anmeldung antwortet 401. Die Probe mit einer echten Übergabe steht noch aus

# r152 – Protokoll verworfener Bons geht nicht mehr verloren (M10)

Befund: Ein verworfener Bon wird ins Protokoll `kc_voids_v040` geschrieben (Hash-Kette, GoBD). Das Schreiben lief im Hintergrund ohne Fehlerbehandlung. Bei vollem Speicher ging der Eintrag still verloren, der Warenkorb wurde trotzdem geleert. Wurden zwei Bons schnell hintereinander verworfen, lasen beide denselben Stand, und der zweite Eintrag überschrieb den ersten. Die Gegenprobe zeigt das: Von zwei Bons steht nur einer im Protokoll. Dasselbe Muster hatten verworfene geparkte Bons und das Rabattprotokoll.

Korrektur an der Quelle:

- `kc-hash-chain.js` 0.2.0 bietet `anhaengenGespeichert` an: eine Warteschlange je Liste, die die Liste erst in der Warteschlange frisch liest. Ein Eintrag mit derselben ID wird nie doppelt angehängt. Fehler kommen beim Aufrufer an.
- `app.js` hat den gemeinsamen Weg `kcKettenProtokoll`. Scheitert das Schreiben, erscheint eine rote Meldung, und der Eintrag wird über den bestehenden Nachtrag (`kcSchrittNachtrag`) alle 20 s und vor dem Schließen erneut versucht.
- Diesen Weg nutzen der verworfene offene Bon, der verworfene geparkte Bon (`kc-oberflaechen-anwenden.js` 0.9.28) und das Rabattprotokoll, weiter mit höchstens 2000 Einträgen.

Prüfung: `tests/pruefung-fuenf-void-protokoll.test.cjs` mit 36 Prüfungen, im Browser für Kasse und Schulung. Gegen r151 schlagen 27 Prüfungen fehl.

## Grenzen (bewusst)

- Verwerfen bleibt auch bei vollem Speicher möglich. Der Bon war noch nicht gebucht, und der Protokolleintrag wird nachgetragen.
- Das Rabattprotokoll schneidet weiter nach 2000 Einträgen ab, wie bisher. Damit beginnt die Kette dann nicht mehr bei GENESIS. Das ist unverändert und nicht Teil von M10.

## Definition of Done (r152)

- [x] Korrektur an der Quelle, Kasse und Schulung gleich
- [x] Build angehoben (r152, Hash-Kette 0.2.0, Oberflächen 0.9.28), Testpins nachgezogen
- [x] Test grün, Gegenprobe rot, in der CI-Liste

# r153 – Datenbank-Ansicht im PC-Manager sperrt Nachrichten, Chat und Anlagen (M16)

Befund: PC-Manager → Datenbank zeigte jede Tabelle, die die Anmeldung sehen darf, mit `select=*`, und ließ sie ändern und löschen. Die Server-Funktion `kc_pcm_tabellen` lieferte alle Tabellen aus `information_schema`. Es gab keinen Ausschluss für Tabellen mit Mitglieder-Nachrichten, Chat-Inhalten oder Anlagen (AGENTS Regel 19).

Korrektur an der Quelle:

- `kc-supabase-tabellen.js` 1.2.0 (Schulung gleich) hat eine Sperrliste `GESPERRT`. Gesperrt sind Namen mit nachricht, message, msg, chat, anlage, attachment, mitteilung, postfach, inbox, conversation oder unterhaltung.
- Solche Tabellen erscheinen nicht in der Liste, und ein Hinweis sagt, wie viele gesperrt sind.
- Auch wenn ein gesperrter Name von Hand gesetzt wird, wird nichts geladen, geändert oder gelöscht.
- Schnellzugang 0.29.27.
- Neue Migration `supabase/migrations/20261221_kc_pcm_tabellen_sperrliste.sql`: `kc_pcm_tabellen` filtert dieselbe Sperrliste schon auf dem Server. Sonst ist alles unverändert: SECURITY INVOKER, nur Namen, nur `authenticated`. Es wird keine Tabelle angelegt oder geändert.

Warum keine reine Positivliste `kc_manager_*` (Vorschlag aus dem Bericht): Die Ansicht wird heute auch für andere KC-Tabellen genutzt, etwa Finanz-, Kern- und Händlerausweis-Tabellen. Eine Positivliste hätte diese freigegebene Funktion still entfernt (Regel 1).

Prüfung: `tests/pruefung-fuenf-tabellen-sperre.test.cjs` mit 17 Prüfungen. Der Test arbeitet nur mit Namen und Attrappen und liest keine echten Inhalte. Er prüft auch, dass PC-Manager und Server-Funktion dieselbe Sperrliste nutzen. Gegen r152 schlagen 14 Prüfungen fehl.

## Einspielen

- PC-Manager: mit dem normalen Einspielen auf GitHub Pages.
- Server-Funktion: Die Migration muss von Hand in Supabase ausgeführt werden. Bis dahin sperrt der PC-Manager allein.
- Rückweg: `20261215_kc_pcm_tabellen.sql` erneut ausführen.

## Grenzen (bewusst)

- Die Sperre richtet sich nach dem Tabellennamen. Eine Nachrichtentabelle mit einem ganz anderen Namen wäre nicht erfasst. Welche Tabellen es im Vereins-Supabase gibt, ist aus diesem Repo nicht feststellbar, sie liegen in einem anderen Repo. Der eigentliche Schutz der Inhalte bleibt RLS.
- Lieber eine Tabelle zu viel gesperrt als eine Nachricht sichtbar. Eine Tabelle wie „kc_anlagen“ (Anlagevermögen) wäre auch gesperrt.

## Definition of Done (r153)

- [x] Korrektur an der Quelle, PC-Manager und Schulung gleich, Server-Funktion mit derselben Liste
- [x] Build angehoben (r153, Datenbank-Ansicht 1.2.0, Schnellzugang 0.29.27), Testpins nachgezogen
- [x] Test grün, Gegenprobe rot, in der CI-Liste
- [x] Migration in Supabase ausgeführt (22.12.2026). Die Liste nennt keinen gesperrten Namen mehr, Rechte unverändert

# r154 – TRINKGELD bei Pfand-Bon nur nach Rückfrage (M4)

Befund: Stand im Bon nur eine Pfandrückgabe (zum Beispiel −2 € Glas) und wurde versehentlich TRINKGELD getippt, behielt die Kasse das Pfand ohne Rückfrage als Trinkgeld. TRINKGELD liegt direkt neben PFAND. Für denselben Fehltipp auf SONDER gibt es seit dem 08.10. eine Rückfrage.

Korrektur an der Quelle (`app.js`, Kasse und Schulung): Es erscheint dieselbe Rückfrage wie bei SONDER: „Pfand als Trinkgeld buchen? … Zum Auszahlen: Abbrechen und BAR antippen.“ Bei Abbrechen wird nichts gebucht, und der Bon bleibt offen. Bei Bestätigen läuft alles wie bisher (`pfandAlsTrinkgeldVerbuchen`).

Prüfung: `tests/pruefung-fuenf-pfand-trinkgeld.test.cjs` mit 17 Prüfungen, im Browser. Gegen r153 schlagen 11 Prüfungen fehl.

## Grenzen (bewusst)

- Unverändert bleibt die Bedienregel „erfasster Betrag + TRINKGELD = sofort Trinkgeld, ohne Dialog“. Das gilt auch bei offenem Bon. Der Bericht nennt das ausdrücklich keinen Befund. Den Fall „Bon 5,50 €, Kunde gibt 5 €, TRINKGELD“ entscheidet der Betreiber.

## Definition of Done (r154)

- [x] Korrektur an der Quelle, Kasse und Schulung gleich
- [x] Build angehoben (r154), Testpins nachgezogen
- [x] Test grün, Gegenprobe rot, in der CI-Liste

# r155 – Verkauf verdrängt keine nachgeladenen Bons mehr (M5)

Befund: `completeSale` kopierte den Zwischenspeicher, wartete dann zweimal (Prüfsumme und verbindliches Speichern) und setzte den Zwischenspeicher am Ende ohne Zusammenführung. Endete in diesem Zeitfenster das Nachladen nach der PIN, fehlten die nachgeladenen Bons bis zum Neuladen in X-Bericht und Abschluss. Für Storno (r142) und Reklamation (r143) war das schon gelöst, für den normalen Verkauf nicht.

Korrektur an der Quelle (`app.js`, Kasse und Schulung): Es gilt dasselbe Muster wie bei Storno und Reklamation. Der Stand vor dem Warten wird gemerkt (`txStart`). Kam etwas dazu, wird zusammengeführt (`mergeRows` und `inBuchungsreihenfolge`) und nachgespeichert. Sonst bleibt alles wie bisher.

Prüfung: `tests/pruefung-fuenf-verkauf-nachladen.test.cjs` mit 17 Prüfungen, im Browser. Der Test stellt das Nachladen während des Speicherns nach. Gegen r154 schlagen 11 Prüfungen fehl.

## Definition of Done (r155)

- [x] Korrektur an der Quelle, Kasse und Schulung gleich
- [x] Build angehoben (r155), Testpins nachgezogen
- [x] Test grün, Gegenprobe rot, in der CI-Liste

# r156 – Live-Monitor: „Verbunden“ nur mit frischem Lebenszeichen grün (M17)

Befund: In der Klartextliste des Live-Monitors stand „Verbunden“ grün, sobald eine Kasse gekoppelt war. Das galt auch nach Stunden ohne jedes Lebenszeichen. Eine abgestürzte oder geschlossene Kasse wirkte so in Ordnung (Regel 11).

Korrektur an der Quelle (`pc-manager/kc-live-monitor.js` 0.9.1, Schulung gleich): Die Bewertung des Lebenszeichens übernimmt die Geräte-Leiste (`KCGeraeteLeiste.kasseZustand`). Es gibt keinen zweiten Maßstab.

| Lage | Anzeige |
|---|---|
| frisch (≤ 45 s) oder Standby gemeldet | grün wie bisher |
| kein Lebenszeichen mehr | orange: „Verbunden (gekoppelt) · Kein Lebenszeichen seit …“ |
| noch nie gemeldet, alter Mini-PC ohne Lebenszeichen-Angabe | grau: „unbekannt“ bzw. „noch nicht gemeldet“, nie grün |

Unverändert bleibt die Status-LED (Vorgabe des Vereins: Sie leuchtet bei Kopplung, auch ohne geöffnete Kasse). Das Wort „Verbunden“ bleibt stehen, damit die Kopplung sichtbar ist.

Prüfung: `tests/pruefung-fuenf-live-verbunden.test.cjs` mit 12 Prüfungen, im Browser mit einem nachgestellten Mini-PC-Dienst. Gegen r155 schlagen 7 Prüfungen fehl. Die Live-Monitor-Tests haben die Version 0.9.1 nachgezogen.

## Definition of Done (r156)

- [x] Korrektur an der Quelle, PC-Manager und Schulung gleich
- [x] Build angehoben (r156, Live-Monitor 0.9.1), Testpins nachgezogen
- [x] Test grün, Gegenprobe rot, in der CI-Liste

# r157 – Schulungs-Manager schreibt nichts in die Vereinsdatenbank (M18)

Befund: Der Schulungs-Manager (`schulung/pc-manager/`) ist eine Kopie des echten PC-Managers mit derselben Supabase-Datenbank. Gesperrt waren nur der Finanzamt-Export und die Etiketten. Offen blieben Ausschankmaterial, Programmveröffentlichung, Arbeitsstand (`kc_manager_state_sections`), Rezepte und andere. Titel und Kopf zeigten nicht „SCHULUNG“.

Korrektur an einer Stelle: neues Modul `schulung/pc-manager/kc-schulung-schreibsperre.js` 1.0.0. Es gibt das Modul nur in der Schulung, und es wird als erstes Skript geladen, nach dem Muster von `kc-lokaler-dienst-kopf.js`. Die vielen Aufrufer bleiben unverändert.

- Schreibende Aufrufe (nicht GET/HEAD/OPTIONS) an fremde https-Adressen (Supabase-Tabellen, RPC, Edge-Funktionen, Storage, eingestellter REST-Server) werden abgelehnt. Der Aufrufer bekommt ehrlich 403 `KC_SCHULUNG_SCHREIBSPERRE`, nie „ok“.
- Je Aufrufart erscheint unten ein sichtbarer Hinweis. Die Liste `KCSchulungSchreibsperre.gesperrt()` führt alle Sperren.
- Erlaubt bleiben: Lesen, die Anmeldung (`/auth/v1/`), der eigene Manager-Dienst und die Seite selbst, dazu lesende Datenbankfunktionen aus einer festen Liste.
- Eine unbekannte Funktion gilt als schreibend (Regel 11).
- Titel „SCHULUNG · …“ (auch nach dem Stand-Abgleich in `release-manifest-integration.js`, nur Schulungs-Kopie) und eine Marke „SCHULUNG – keine echten Daten“ im Kopf.

Der echte PC-Manager bleibt unverändert, die Datei gibt es dort nicht.

Prüfung: `tests/pruefung-fuenf-schulung-schreibsperre.test.cjs` mit 21 Prüfungen, im Browser. Alle https-Anfragen werden abgefangen, nichts verlässt den Rechner. Gegen r156 ist die Prüfung rot.

## Grenzen (bewusst)

- In der Liste der lesenden Funktionen sind nur `kc_pcm_tabellen` und `kc_zeiterfassung_zugaenge` im Repo als STABLE belegt. Die übrigen (`kc_core_dashboard_data`, `kc_core_takte`, `kc_core_person_aenderungen_offen`, `kc_manager_inventory_recent`, `kc_manager_system_version`, `kc_manager_article_supplier_link`) stehen dort nach ihrem Namen, ihre Definition liegt nicht im Repo.
- Funktionen wie `…_probe` oder `kc_rt_programm_kanal` (zählt mit) sind in der Schulung gesperrt. Was davon abhängt, zeigt dort einen Fehler statt Daten.

## Definition of Done (r157)

- [x] Sperre an einer Stelle, nur Schulung; echter Manager unverändert
- [x] Build angehoben (r157), Testpins nachgezogen
- [x] Test grün, Gegenprobe rot, in der CI-Liste

# r158 – NIEDRIG, Teil A: N5, N12, N21, N22

| Nr. | Befund | Korrektur an der Quelle |
|---|---|---|
| N5 | Kasse, Verkaufsbericht: Der Filter „Warengruppe“ ließ Zeilen gelöschter Artikel weg. | Fehlt der Stammsatz, gilt die Warengruppe am Bon, wie im Manager seit r139 (D7). `pos/app.js`, Schulung gleich. |
| N12 | Manager-Dashboard: Die Trinkgeld-Kachel zählte immer alles, auch bei gesetztem Filter (Regel 11). | Eine Regel `kcTrinkgeldGefiltert()` für Kachel und Liste „Trinkgeld“ (Kasse, Datum, Bediener). Warengruppe und Zahlungsart gibt es beim Trinkgeld nicht. |
| N21 | Geschäftsjahr-Wechsel: Das Protokoll rief `KCAuditCore.record` auf. Die Funktion gibt es nicht, und der Kern war im Manager nicht geladen. Der Wechsel kam so nie ins Änderungsprotokoll. | Der Audit-Kern wird jetzt im Manager geladen (Regel 3, kein neuer Kern), aufgerufen wird `append`. Scheitert der Eintrag, warnt die Meldung sichtbar. |
| N22 | Health-Core: Eine fehlende Rückgabe galt als „pass“. War das Zeitbudget um, fehlten weitere Prüfungen still. | Health-Core 1.1.0: ohne gültige Rückgabe „unknown“, übersprungene Prüfungen als „unknown – nicht geprüft“, `lastCycle.vollstaendig`. unknown zählt wie eine Warnung. |

Beifund zu N22: Die Kasse ruft an drei Stellen `KCHealthCore.record(...)` für Fehler auf (Einstellungen, Navigation). Diese Funktion gab es nicht, die Fehler gingen still verloren. Der Health-Core bietet `record` jetzt an und schreibt ein Fehlerereignis mit derselben Datenschutz-Bereinigung.

Prüfung: `tests/pruefung-fuenf-niedrig-a.test.cjs` mit 33 Prüfungen. Health-Core nachgestellt in `vm`, Kasse und Manager im Browser. Gegen r157 schlagen 25 Prüfungen fehl.

## Definition of Done (r158)

- [x] Korrekturen an der Quelle, Kasse/Manager und Schulung gleich
- [x] Build angehoben (r158, Manager-app.js 20261222-niedrig, Health-Core 1.1.0)
- [x] Test grün, Gegenprobe rot, in der CI-Liste; berührte Alt-Tests grün

# r159 – NIEDRIG, Teil B: N16, N17, N26, N27

| Nr. | Befund | Korrektur an der Quelle |
|---|---|---|
| N16 | Abschlussliste: Bei einem Ladefehler blieb die alte Tabelle ohne Hinweis stehen. Die Gutscheinliste hatte keinen Zeitstempel (Regel 11). | `kc-abschluesse-manager.js` 0.4.1: Die Tabelle bekommt „⚠ Veraltet – das ist der Stand von …“, ist blass, und die Statuszeile nennt den Stand. Der nächste erfolgreiche Abruf zeichnet neu. `kc-gutscheine-manager.js` 0.1.3: „Stand: … (vom Manager-Dienst)“, und eine HTTP-Fehlerantwort gilt als Fehler. |
| N17 | Übergaben für vergangene Tage überspringt der PC-Manager still. Die Anzeige sagte trotzdem „wird an die Kasse gegeben“. | `kc-finance-uebergaben.js` 1.4.2: „⚠ Für einen vergangenen Tag – geht nicht mehr automatisch an die Kasse (an der Kasse per QR buchen, dann „Erledigt“)“. Für diese Übergaben gibt es kein „Erneut senden“ mehr, „Erledigt“ bleibt. Heutige Übergaben bleiben unverändert. |
| N26 | `DSFINVK_EXPORT.md` war veraltet. | Kopf mit Kern 1.4.5 und PC-Manager 1.2.2. Schulungs-Export beschrieben, Trinkgeld nicht mehr als „unbekannt“. Grenze zu N14 vermerkt. |
| N27 | Toter Code mit verstümmeltem anon-JWT (`shared/kicc-heartbeat.js`). | Datei entfernt. Sie war nirgends eingebunden. |

Nicht behoben, bewusst: **N14** (`KASSE_SW_VERSION` ist der Stand beim Export). Bons und Abschlüsse tragen die Programmversion nicht. Eine ehrliche Korrektur ändert das Bon-Format und braucht eine Entscheidung, siehe Abschnitt „Offen“. → Entschieden am 22.12.2026, behoben mit r166.

Prüfung: `tests/pruefung-fuenf-niedrig-b.test.cjs` mit 31 Prüfungen, im Browser. Gegen r158 schlagen 25 Prüfungen fehl. Die 19 berührten Alt-Tests sind grün.

## Definition of Done (r159)

- [x] Korrekturen an der Quelle, Manager und Schulung gleich
- [x] Build angehoben (r159; Abschlüsse 0.4.1, Gutscheine 0.1.3, Geldübergaben 1.4.2, Schnellzugang 0.29.28)
- [x] Test grün, Gegenprobe rot, in der CI-Liste

# r160 – NIEDRIG, Teil C: N3, N13, N18

| Nr. | Befund | Korrektur an der Quelle |
|---|---|---|
| N3 | Ein Storno-Bon trug keine Aufschrift, zu welchem Bon er gehört. Ein Nachdruck sah aus wie das Original. | `bonSeite` (Kasse und Schulung): „STORNO zu Bon X“ aus `originalBon` des Gegenbons. „KOPIE – Nachdruck“, sobald der Bon auf diesem Gerät schon gedruckt wurde (Zähler `kc_bon_gedruckt_v1`, auch über den Drucken-Knopf der Ansicht). Ist der Zähler nicht lesbar, steht sicherheitshalber KOPIE darauf. Lässt er sich nicht speichern, erscheint ein Systemhinweis. |
| N13 | Einzellisten Helfer und Personal: Ein Storno stand bei der Gruppe oder Person, die storniert hat. Als Wert galt Preis × Menge statt des gebuchten Betrags. | `kc-sonderbuchungen.js` 1.0.7: dieselben Regeln wie die Übersicht (`gruppeVon`/`personVon`, Gruppe oder Person des Originals) und die Bonzeilen des Import-Kerns (gebuchter Betrag je Zeile). |
| N18 | Der Import-Kern verwarf Storno-Verweis, Grund, Kundenkonto und Gutscheinnummer. Ein Finanzamt-Export aus dem Speicher des Managers hatte dann eine leere `references.csv`. | Import-Kern 0.5.6: `originalTransactionId`, `originalBon`, `reason`, `accountId`, `accountName` und `voucherCode` bleiben erhalten, auch im kompakten Speicher (Stelle 13). Alter Speicher wird weiter gelesen. Das Release-Manifest verlangt 0.5.6. |

Grenze zu N3: Der Druckzähler gilt je Gerät. Druckt ein anderes Tablet denselben Bon nach, weiß es nichts vom ersten Druck.

Prüfung: `tests/pruefung-fuenf-niedrig-c.test.cjs` mit 41 Prüfungen (Import-Kern und Export-Kern in Node, Bon-Druck und Einzellisten im Browser). Gegen r159 schlagen 28 Prüfungen fehl. Die berührten Alt-Tests (Bon, MwSt, Sonderbuchungen, Import-Kern) sind grün.

## Definition of Done (r160)

- [x] Korrekturen an der Quelle, Kasse/Manager und Schulung gleich
- [x] Build angehoben (r160; Import-Kern 0.5.6, Sonderbuchungen 1.0.7, Manifest)
- [x] Test grün, Gegenprobe rot, in der CI-Liste

# r161 – Sicherheit: N9, N10, N11

| Nr. | Befund | Korrektur an der Quelle |
|---|---|---|
| N9 | Der Hash der Hauptverwalter-PIN stand in der Vollsicherung des Tablets, unverschlüsselt in den Downloads und per HTTP an den Mini-PC. Bei vier Stellen ist er sofort zurückzurechnen. | `baueVollsicherung` (Kasse und Schulung): Die Sicherung trägt `superAdminAccess` nicht mehr (`ohneVerwalterFreigabe: true`). `applyConfig` behält beim Zurückspielen die eigene Freigabe des Geräts. Ein neues Freigabepaket gewinnt weiterhin. Ein neues Gerät bekommt die Freigabe wie bisher über das Freigabepaket des PC-Managers. |
| N10 | Der Text persönlicher Mitglieder-Nachrichten blieb nach der Zustellung im Befehl liegen, auf dem Mini-PC dauerhaft und in der Cloud 14 Tage. | Manager-Dienst: `_nachrichtTextNachZustellungEntfernen` ersetzt den Befehl nach der Quittung der Kasse (bzw. dem Abholen ohne Quittung) durch die reine Kennung `{id, entfernt:true}`. Das Verteilen von „gelesen“ an die anderen Kassen bleibt erhalten. Beim Start wird Altes bereinigt. Cloud: Migration `20261222_kc_stand_auftrag_nachricht_entfernen.sql` mit einem Auslöser beim Erledigen und einer einmaligen Bereinigung. Es wird nichts gelesen, gezählt oder ausgegeben (Regel 19), keine neue Tabelle. |
| N11 | Der Kassenschlüssel blieb als `?kcToken=…` in Adresszeile, Verlauf und Lesezeichen. | `kc-sync-connection.js` 0.3.1: Sobald der Schlüssel im Gerätespeicher liegt, wird er per `history.replaceState` aus der Adresse genommen. Die übrigen Angaben bleiben. Ist der Speicher voll, bleibt er stehen, sonst wäre die Kasse nach dem Neuladen ohne Verbindung. |

**Handgriff nach Marktschluss:** In Supabase die Migration `20261222_kc_stand_auftrag_nachricht_entfernen.sql` ausführen. Bis dahin gilt N10 nur für den Mini-PC.

**Grenzen:** Ältere Sicherungsdateien, die schon in den Downloads liegen, enthalten den Hash weiterhin. Wer sie nicht mehr braucht, löscht sie. Der Schlüssel geht beim Aufruf des Kassendienstes weiter als `?token=` mit, auf dem eigenen Netz, also nicht in Verlauf oder Lesezeichen.

Prüfung: `tests/pruefung-fuenf-sicherheit.test.cjs` mit 39 Prüfungen (Manager-Dienst mit eigener Test-Nachricht in leerer Datenbank, Browser für Kasse und Schulung, Migration). Gegen r160 schlagen 13 Prüfungen fehl. Die berührten Alt-Tests (Sicherung, Nachricht, Fernbefehl, Kennung, Kopplung) sind grün.

`kassen-start-datenwege` und `kassen-start-dauerhaft` sind in dieser Testumgebung rot, aber auf main (r160) genauso. Sie stehen nicht in der CI. Das ist ein bestehender Befund, nicht r161.

## Definition of Done (r161)

- [x] Korrekturen an der Quelle, Kasse und Schulung gleich
- [x] Build angehoben (r161; Verbindungsmodul 0.3.1)
- [x] Test grün, Gegenprobe rot, in der CI-Liste
- [x] Cloud-Migration ausgeführt (22.12.2026). Auslöser und Funktion sind vorhanden, RLS unverändert an. Nachrichten wurden dabei nicht gelesen oder gezählt

# r162 – NIEDRIG, Teil D: N6, N7, N15, N19, N20, N23

| Nr. | Befund | Korrektur an der Quelle |
|---|---|---|
| N6 | Der Mehrfenster-Schutz lief nur über den Gerätespeicher. War der voll, ging das Signal verloren. | `kc-kasse-fenster.js` 1.2.0: zusätzlich ein BroadcastChannel, der keinen Speicher braucht. Doppelt ankommende Nachrichten schaden nicht. |
| N7 | Die Melde-Warteschlange war nur nach Anzahl (500) begrenzt. Große Einträge konnten den Speicher füllen, den auch die Bons brauchen. | `kc-sync-live-event.js` 0.9.7: zusätzlich eine Größengrenze von 1,5 Mio. Zeichen. Ist der Speicher trotzdem voll, weichen die ältesten Einträge, bis die neue Buchung passt. Jede Lücke wird sichtbar gemeldet, die Bons bleiben auf der Kasse. |
| N15 | Der Manager-Dienst lieferte höchstens 500 Abschlüsse. Ältere fehlten einem neu eingerichteten PC-Manager, und die Z-Nummern verschoben sich. | Manager-Dienst: `/abschluesse/liste?ab=…` liefert Seiten mit `gesamt` und `weitere`. `kc-abschluesse-manager.js` 0.4.2 holt die älteren einmal je Sitzung nach und nennt die Gesamtzahl. |
| N19 | Datumsspalten wurden falsch sortiert („05.01.2027“ vor „21.12.2026“). Die Manager-Tabelle hatte dafür einen eigenen Vergleich (Regel 3). | KC-Tabellen-Kern `table-core` 1.2.0 mit `vergleiche`/`datumsSchluessel` (deutsches Datum mit Uhrzeit, ISO-Datum, Beträge, Text). `manager-table-core.js` 0.1.1 nutzt ihn. |
| N20 | Fehlte einer Zutat oder einem Ausgabegefäß der Preis, waren die Kosten trotzdem eine Zahl (Regel 11). | Rezept-Kern 0.1.1: `totalCost` ist dann `null`, dazu `knownCost`, `missingCostCount` und `costComplete`. Ausgabegefäße: Ein fehlender Preis bleibt unbekannt, die Anzeige sagt „Preis fehlt“. |
| N23 | Die Ansicht „Standard“ zerfiel auf einem Tablet mit 960×600: Zifferntasten 9 px hoch, überlappend. | `styles.css`: Mit dem neuen Zahlbereich überstimmte die 118-px-Höhe dessen Höhe. Jetzt hat der Zahlbereich dort 214 px, und die Bon-Zusammenfassung ist flacher. Gemessen: Tasten 35 px statt 9 px, Bonliste mit Artikeln 83 px statt 95 px. 1280×800 ist unverändert. |

**Noch offen (größere Pakete, nicht in r162):**
- **N24:** Tippflächen unter 44 px, Warengruppen nur als Symbol (Paket 7). → Am 22.12.2026 vom Betreiber entschieden: bleibt so, siehe Abschnitt r166.
- **N25:** Die Schulung an den Echtbetrieb angleichen (fehlende Module, Entnahme, Abschluss-QR mit PIN, `?schulung=0`). → Erledigt mit r167.
- **N20, Teil Regel 3:** Das Ausgabegefäß-Modul umhüllt weiterhin den Rezept-Kern. Das gehört in eine Architekturentscheidung.

`kasse-ein-fenster` (Nachstellung „Abgleich verpasst“) schaltet jetzt beide Wege stumm, also Speicher und BroadcastChannel. Sonst greift N6 und nicht das geprüfte Sicherheitsnetz über die Bonnummer.

Prüfung: `tests/pruefung-fuenf-niedrig-d.test.cjs` mit 47 Prüfungen (Kerne in Node, Manager-Dienst mit 620 Test-Abschlüssen, Browser für Fenster-Schutz, Warteschlange und Layout auf 960×600 und 1280×800). Gegen r161 ist er rot (8 Fehler, dann Abbruch: der Kern-Vergleich fehlt).

## Definition of Done (r162)

- [x] Korrekturen an der Quelle, Kasse/Manager und Schulung gleich
- [x] Build angehoben (r162; Fenster-Schutz 1.2.0, Meldemodul 0.9.7, Tabellen-Kern 1.2.0, Manager-Tabelle 0.1.1, Rezept-Kern 0.1.1, Abschlüsse 0.4.2)
- [x] Test grün, Gegenprobe rot, in der CI-Liste

# r163 – Gemeinsamer Wechselgeldbestand, halbe-halbe je Kasse (M3)

Feature-ID: **KC-KASSE-WECHSELGELD-GEMEINSAM**. Entscheidung Betreiber (22.12.2026): halbe-halbe je Kasse, wie vom Kassenwart
geschickt, und in jedem Abschluss gezählt.

**Befund:** Ein gemeinsamer Bestand (Übergabecode „für mehrere Kassen“, Kurzcode mit Kassenziffer 9) wurde ohne Kasse gespeichert.
Er zählte in keinem Abschluss: Überschuss in Höhe des Bestands und der Hinweis „kein Anfangsbestand“.

**Korrektur an der Quelle** (`applyCashPayload` in `app.js`, eine Regel `gemeinsamAnteilFuer`):
- Jede Kasse bucht nur ihren Anteil unter ihrer eigenen Kennung, wie bei der Geldkassette. Damit zählt er in X-Bericht, Abschluss und Abschluss-Prüfung.
- Geteilt wird in Cent durch die Zahl der genannten Kassen. Geht es nicht auf, bekommt die zuerst genannte Kasse einen Cent mehr.
- Fenster „Neue Kassenfüllung“, Vorschau, Meldung und Hinweis im Abschluss nennen den Anteil und den Gesamtbetrag.
- Doppelschutz je Kasse. Ein vor r163 ungeteilt übernommener Code wird nicht noch einmal gebucht.
- Auch ein gemeinsamer Anfangsbestand gilt jetzt als Anfangsbestand der Kasse: ein zweiter am selben Tag wird abgelehnt (Nachfüllung bleibt möglich).

## Grenzen (bewusst)

- Vor r163 übernommene gemeinsame Bestände werden nicht nachträglich umgebucht.
- Ein gemeinsamer Code trägt keine Stückelung. Der Anteil steht deshalb als ein Betrag in der Geldbewegung.
- Will der Kassenwart ungleich aufteilen, nimmt er wie bisher die Geldkassette im Money Butler.

## Definition of Done (r163)

- [x] Korrektur an der Quelle, Kasse und Schulung gleich
- [x] Build angehoben (r163; Kassenfüllung 1.3.1, Direktübergabe 1.1.1, Bedienung farbig 0.2.0)
- [x] `tests/wechselgeld-gemeinsam.test.cjs` (38 Prüfungen) grün, Gegenprobe gegen r162 rot, in der CI-Liste
- [ ] am Stand: einen gemeinsamen Code an beiden Kassen einlesen und die Hälften vergleichen

# r164 – Keine halbe Portion bei Happy Hour oder Aktionspreis (N1)

Feature-ID: **KC-KASSE-HALB-AKTION**. Entscheidung Betreiber (22.12.2026): dann keine halbe Portion, Knopf gesperrt mit Hinweis.

**Befund:** Der feste ½-Preis ersetzte den Aktionspreis. Die halbe Portion konnte mehr kosten als die ganze.

**Korrektur an der Quelle** (`halbAktionsGrund` in `app.js`): Gilt für den Artikel Happy Hour oder ein Aktionspreis, ist der
½-Knopf grau und durchgestrichen. Antippen bucht nichts und nennt den Grund. Beginnt oder endet eine Aktion bei offenem Bon,
wird der Knopf nachgezogen.

- Die Sperre gilt je Artikel. Artikel ohne Aktionspreis bleiben auch während der Happy Hour teilbar.
- Eine Zeile, die schon den Aktionspreis trägt, bleibt auch nach Aktionsende gesperrt.
- Eine vor der Aktion gebuchte halbe Portion behält ihren Preis und lässt sich weiter auflösen.

## Definition of Done (r164)

- [x] Korrektur an der Quelle, Kasse und Schulung gleich, Rechner neu gebaut
- [x] Build angehoben (r164)
- [x] `tests/halbe-portion-aktion.test.cjs` (19 Prüfungen) grün, Gegenprobe gegen r163 rot (11 Fehler), in der CI-Liste
- [ ] am Stand: während der Happy Hour einmal ½ antippen

# r165 – Rechnungsnummer mit Kassennummer (N2)

Feature-ID: **KC-KASSE-RECHNUNGSNUMMER**. Entscheidung Betreiber (22.12.2026): Format `RG-Jahr-K1-n`.

**Befund:** Jede Kasse zählte für sich `RG-Jahr-n`, zwei Kassen vergaben dieselbe Nummer. Der Zeitraum der Sammelrechnung rechnete mit dem UTC-Tag.

**Korrektur an der Quelle** (`kcNaechsteRechnungsnummer` in `app.js`):
- KASSE-01 vergibt `RG-2026-K1-0001`, KASSE-02 `RG-2026-K2-0001`. Die Kasse steht zusätzlich an der Rechnung (`registerId`).
- n läuft je Kasse und Jahr, vierstellig wie bisher, und folgt der höchsten vergebenen Nummer (nicht der Anzahl).
- Schon ausgestellte Rechnungen behalten ihre Nummer. Im selben Jahr wird dahinter weitergezählt.
- Der Zeitraum gilt nach deutschem Kalendertag (KC-KASSE-TAGESGRENZE). Buchungen kurz nach Mitternacht landen im richtigen Tag.

## Grenzen (bewusst)

- Heißt eine Kasse nicht `KASSE-nn`, steht statt der Nummer ihre Kennung in der Rechnungsnummer (`KBARWEST`).
- Die Rechnungen liegen auf der Kasse. Nach „Datenbank leeren“ oder auf einem Ersatzgerät ohne eingespielte Sicherung beginnt n wieder bei 1.

## Definition of Done (r165)

- [x] Korrektur an der Quelle, Kasse und Schulung gleich
- [x] Build angehoben (r165)
- [x] `tests/rechnungsnummer-kasse.test.cjs` (17 Prüfungen) grün, Gegenprobe gegen r164 rot (15 Fehler), in der CI-Liste

# r166 – Programmstand am Bon und im Finanzamt-Export (N14), N24 entschieden

Feature-ID **KC-KASSE-BON-BUILD** (N14, Entscheidung des Betreibers vom 22.12.2026).

| Nr. | Befund | Korrektur |
|---|---|---|
| N14 | `KASSE_SW_VERSION` in `cashregister.csv` war der Stand des PC-Managers beim Export. Mit welchem Stand die Kasse gebucht hat, war nirgends gespeichert. | Verkauf, Storno und Reklamation speichern `kasseBuild` am Bon, vor der Prüfsumme. Der Export nimmt je Abschluss den Stand seiner Bons. Alte Bons: „unbekannt“. |

- **Kasse:** Das Feld steht auch im gekürzten Bon für die Übertragung und im Austauschpaket (`exchange-filter.js` 1.0.1).
- **Import-Kern 0.5.7:** Der Stand bleibt am Bon erhalten. Im kompakten Speicher steht er einmal in einer Liste, der Bon trägt nur die Nummer. Alte Speicher bleiben lesbar.
- **Export-Kern 1.4.6:** Bei einem Update am Markttag nennt das Feld alle Stände des Abschlusses, gekürzt auf die amtlichen 50 Zeichen. Bei sehr vielen Ständen stehen der erste und der letzte da.
- **Prüfbericht:** Bons ohne Angabe geben die Warnung `KASSENSTAND-UNBEKANNT`, mehrere Stände den Hinweis `KASSENSTAND-MEHRERE`. Der Stand des PC-Managers beim Export steht nur noch hier.

Grenzen: Alte Bons werden nicht nachträglich ergänzt, ihr Stand ist nicht bekannt. Ein Abschluss ohne Bons meldet ebenfalls „unbekannt“. Hat ein PC-Manager vor r166 einen neuen Bon schon eingelesen, fehlt der Stand dort. Deshalb zuerst den PC-Manager aktualisieren, dann die Kassen.

**N24 – entschieden, keine Änderung.** Tippflächen unter 44 px und Warengruppen nur als Symbol bleiben, wie sie sind (Betreiber, 22.12.2026: „so lassen“). Der Punkt ist geschlossen und wird in späteren Prüfungen nicht erneut als offen geführt.

## Definition of Done (r166)

- [x] Korrektur an der Quelle, Kasse und Schulung gleich, Rechner neu gebaut
- [x] Build angehoben (r166), Import-Kern 0.5.7, Export-Kern 1.4.6
- [x] `tests/kasse-build-am-bon.test.cjs` (31 Prüfungen) grün, Gegenprobe gegen r165 rot (25 Fehler), in der CI-Liste
- [ ] nach dem ersten Markttag: `KASSE_SW_VERSION` im Export ansehen

# r167 – Schulungskasse wie die echte Kasse, Übungsmodus fest (N25)

Feature-IDs: **KC-SCHULUNG-ANGLEICHEN**, **KC-SCHULUNG-FEST**. Entscheidung Betreiber (22.12.2026): angleichen, Feierabend weglassen, Übungsmodus fest.

**Befund:** `schulung/pos/` war eine von Hand nachgezogene Kopie und wich an vielen Stellen ab: fehlende Module, andere Entnahme, Tagesabschluss-Code ohne PIN, andere Bilder und Kacheln. `?schulung=0`, der Trainings-Knopf und die Stoßzeiten schalteten die Übung ab, danach zählten Übungsverkäufe als echter Umsatz.

**Korrektur an der Quelle:**
- `tools/schulung-angleichen.cjs` baut `schulung/pos/` aus `pos/`. Alle erlaubten Unterschiede stehen in diesem Werkzeug. `--pruefen` meldet jede andere Abweichung, der Test ruft das in der CI auf.
- `app.js` und `styles.css` sind in beiden Kassen byte-gleich. Kassenprotokoll, Programm-Version und Scanner-Status sind jetzt dabei. Das Kassenprotokoll zeichnet in der Schulung weiterhin nichts auf.
- Der Übungsmodus ist in der Schulungskasse immer an, auch ohne `?schulung=1`. Knöpfe, Stoßzeiten, Stammdaten, Sicherung und `?schulung=0` ändern daran nichts. Stoßzeiten lassen sich jetzt üben, die Verkäufe bleiben Übungsbons.
- In der echten Kasse bleibt der Testmodus schaltbar wie bisher.

**Bewusst anders als die echte Kasse:** kein Feierabend, kein Knopf „Marktstart vorbereiten“, eigenes Symbol und eigener App-Name, TRAINING-Band, Sperre nach dem Markt, Beispiel-Dienstplan mit erfundenen Namen, Übungskonten „Testfirma“ und „Bauhof“.

**Weggefallen (nur in der Schulung vorhanden):** Schnellbeträge und Ziffernblock bei der Entnahme, eigenes Ergebnisfenster beim Geldübergabe-Code, Tagesabschluss-Code ohne PIN, eigene Kachelgestaltung und Bilder der „Version 2“, der Hinweis „Tablet ins Querformat drehen“, der Verzicht auf den echten Vollbildmodus.

## Grenzen (bewusst)

- Artikel, Reihenfolge und Einstellungen, die ein Übungstablet schon gespeichert hat, bleiben erhalten. Wer genau den Grundstand der Kasse will, setzt die Daten auf dem Tablet einmal zurück.
- Hat ein Übungstablet Artikel mit eigenen Fotos importiert, zeigt es diese Fotos, genau wie die echte Kasse. Vorher erzwang die Schulung dort die Standardbilder (Wunsch vom 06.10.2026).
- Echter Vollbildmodus: Am iPad kam im Vollbild einmal kein Scan an (Befund 09.09.2026). Die Schulung verhält sich jetzt auch hier wie die Kasse.
- Der Schulungs-PC-Manager ist nicht Teil von N25.

## Tests

32 vorhandene Tests prüfen Buchungen auch in `schulung/pos`. Sie halten den festen Übungsmodus über `ohneUebungszwang` (`tests/hilfe-kasse-browser.cjs`) aus dem Test heraus. Im Programm gibt es dafür keinen Schalter. Die Prüfungen selbst sind unverändert. `product-images-v3` erwartet in der Schulung jetzt dasselbe wie in der Kasse.

## Definition of Done (r167)

- [x] Korrektur an der Quelle, Schulungskasse aus der Kasse gebaut, Rechner neu gebaut
- [x] Build angehoben (r167), `kc-schulung.js` 0.1.2
- [x] `tests/schulung-angleichen.test.cjs` (41 Prüfungen) grün, Gegenprobe gegen r166 rot, in der CI-Liste
- [ ] ein Übungstablet aktualisieren und einmal Verkauf, Entnahme und Stoßzeiten üben

# r168 – Alter QR-Zettel, Dashboard-Breite, Tests in der CI

Feature-IDs: **KC-KASSE-ZETTEL-UNGUELTIG**, **KC-DASHBOARD-BREITE**. Quelle: `OFFENE_PUNKTE.md`, Abschnitt 2 (Fehler vom 22.12.2026).

| Befund | Korrektur |
|---|---|
| Ein Tablet mit altem QR-Zettel meldete seit r143 „PC nicht erreichbar“. Die 403-Antwort des Kassen-Dienstes hatte keinen CORS-Kopf, der Browser verschwieg der Kasse den Status. | Die Kassenseite, die dieser PC selbst über seine Netzwerkadresse ausliefert, darf bei GET die Ablehnung lesen (`tabletSeite()` in `manager-companion/herkunft.js`, eingesetzt in `device-companion/index.js`). Die Kasse zeigt dann ihre vorhandene Meldung „QR-Zettel dieser Kasse neu scannen“. |
| Das Dashboard im PC-Manager war bis etwa 1500 px Fensterbreite zu breit (284 px bei 1280 px). | `.dashboard-grid` mit `minmax(0,1fr)`, die Diagramme werden mit der Spalte kleiner. Unter 1600 px stehen nur so viele Kennzahlen nebeneinander, wie hineinpassen: Bei großen Beträgen waren 7 Spalten ebenfalls zu breit. |
| `park-verbinden` suchte einen alten Variablennamen. Die drei Tests liefen nicht in der CI. | Test angepasst, neuer CI-Job `kassen-start`. |

**Schutz aus H1 unverändert:** Die Anfrage bleibt abgelehnt, lesbar ist nur der feste Fehlertext ohne Daten. `null`, fremde Seiten, Schreibzugriffe und Vorabfragen (OPTIONS) bekommen keine Freigabe.

Grenze: Verkäufe eines Tablets mit altem Zettel melden weiterhin „Sicherung nicht erreichbar“ und bleiben in der Warteschlange. Das ist Absicht, denn dafür müsste die Vorabfrage freigegeben werden.

## Definition of Done (r168)

- [x] Korrektur an der Quelle, Schulung gleich, Rechner neu gebaut, Build angehoben (r168)
- [x] `tests/zettel-ungueltig.test.cjs` (20 Prüfungen) und `tests/dashboard-breite.test.cjs` (16) grün, Gegenprobe gegen r167 rot, in der CI-Liste
- [x] `kassen-start-datenwege` 31/31, `kassen-start-dauerhaft` 55/55, `park-verbinden` grün
- [ ] am Stand ein Tablet mit altem Zettel öffnen und die Meldung ansehen

# r170 – Angaben auf dem Bon, TSE vorbereitet, Entnahme „Bank / Tresor“

Feature-IDs: **KC-KASSE-BON-PFLICHTANGABEN** (K2), **KC-KASSE-TSE-ALLE-VORGAENGE** (K1, Vorbereitung), **KC-KASSE-ENTNAHME-BANK** (M12, Teil). Auftrag des Betreibers vom 22.12.2026. r169 ist PR #260.

| Befund | Korrektur |
|---|---|
| K2: Am Bon fehlten Anschrift, Beginn und Ende des Vorgangs und die Kassen-ID. | Anschrift aus den Einstellungen des PC-Managers, dazu Beginn, Ende und Kassen-ID, auch im digitalen Bon. Fehlt die Anschrift, bleibt die Zeile weg und die Einstellungen weisen darauf hin. |
| K1: Nur Verkäufe wurden zur Signatur geschickt, ohne Vorgangsdaten. Der Bon kannte keine TSE-Angaben. | `kc-tse-relay.js` 0.3.0: Storno, Reklamation, Trinkgeld und Entnahme werden genau einmal angestoßen, processData kommt aus dem Export-Kern. Der Bon zeigt die TSE-Angaben und den Prüf-QR oder den Ausfall. Wirkt nur mit eingeschaltetem Schalter (ab Werk aus). |
| M12: Geld für Bank oder Tresor stand im Export als Ausgabe mit unbekanntem Steuersatz. | Neuer Grund „Bank / Tresor“ = `Geldtransit`, Schlüssel 5 (Export-Kern 1.5.0). Die übrigen Gründe sind unverändert. |
| Neu gefunden: Eine Reklamationsauszahlung mit eigenem Rückerstattungs-Bon stand im Export zweimal. | Das Protokoll zählt nicht mehr, wenn der Bon im Export steht. |
| Texte nannten eine „ab 2028 geplante Pflicht“. | Richtiggestellt. |

## Grenzen (bewusst)

- r170 ersetzt keine TSE. Die TSE-Teile sind nur mit einem Nachbau geprüft.
- Bereits gebuchte Entnahmen werden nicht umgedeutet.

## Tests

Gesamtlauf mit 340 Testdateien (ohne `kassen-start-*`, die in der GitHub-Prüfung laufen). Zuerst waren 12 rot: 7 wegen gleichzeitig benutzter Ports, 1 wegen Zeitüberschreitung, 3 wegen Änderungen aus r170 (2 behoben, `kc-starter` braucht die Paketliste, die GitHub nach dem Einspielen neu baut), 1 durch den Doku-Kopf. Einzeln wiederholt sind alle grün, `kc-starter` mit probeweise neu gebauter Paketliste.

## Definition of Done (r170)

- [x] Korrektur an der Quelle, Schulung und Rechner neu gebaut, Build angehoben (r170)
- [x] `tests/bon-pflichtangaben.test.cjs` grün, Gegenprobe gegen r168 rot (17 Fehler), in der CI-Liste; `tests/tse-relay.test.cjs` (44) grün
- [ ] im PC-Manager Straße, PLZ und Ort eintragen, an die Kassen senden und einen Bon ansehen
- [ ] am Tablet eine Entnahme „Bank / Tresor“ buchen

# r171 – Bedienung am Tablet in der Statistik, Inhalt von r169

Feature-IDs: **KC-PCM-STATISTIK-BEDIENTEMPO**, **KC-KASSE-WECHSEL-ANZEIGE**. Auftrag des Betreibers vom 22.12.2026: PR #260 (r169) übernehmen und den Statistik-Teil vom Zweig `claude/fehler-22-12` (PR #261, geschlossen) daraufsetzen. r170 war schon mit PR #262 belegt.

| Befund | Korrektur |
|---|---|
| r169 zeigte in der Statistik nur den Wechsel der Warengruppe. Hänger und Bon-Speicherung messen die Tablets auch, sie standen aber auf keinem Bildschirm. | `shared/kc-kassen-statistik.js` 1.3.0: ein gemeinsamer Abschnitt „Bedienung am Tablet“ je Kasse, dazu die Liste „Zeiten mit langsamer Bedienung“. Uhrzeit des längsten Wechsels und Messdauer aus r169 bleiben erhalten. |
| Zwei Lese-Migrationen für dieselbe Funktion. | Nur `20261222_kc_kassen_statistik_tempo_lesen.sql` (sechs Felder). Die Fassung mit zwei Feldern ist entfernt. |
| PR #260: GitHub-Lauf „betrieb“ rot. | `kc-person-change-intake.js` hat seit den neuen Texten die Version 1.1.1, `tests/personenuebernahme.test.cjs` erwartete noch 1.1.0. Test angepasst. Am Programm war nichts falsch. |

**Unbekannt ist nie 0 (Regel 11):** Fehlt eine Zahl, steht „unbekannt“ da. Fehlt jede Messung für den Tag, steht ein roter Hinweis da.

Aus r169 übernommen: Handbuch 1.1 mit Kapitel 8 und die Texte ohne „Admin“. Nicht übernommen vom Zweig `claude/fehler-22-12`: dessen „Admin“-Texte und Build.

## Grenzen (bewusst)

- Die Club-App zeigt die Werte noch nicht (anderes Repo).
- Die Bildschirmfotos im Handbuch zeigen den Programmstand r169, also die Statistik ohne den neuen Abschnitt.

## Definition of Done (r171)

- [x] Änderung an der Quelle, Schulung gleich, Rechner neu gebaut, Build angehoben (r171)
- [x] `tests/kasse-statistik-bedientempo.test.cjs` (31, mit echtem Mini-PC-Baustein) und `tests/kasse-wechsel-anzeige.test.cjs` grün, beide in der CI-Liste
- [ ] Migration zum Lesen in Supabase ausführen (bis dahin steht zu Hause „unbekannt“)
- [ ] am Stand unter Live-Monitor → Statistik den Abschnitt „Bedienung am Tablet“ ansehen

# r172 – Mitgliedsausweise laden ihre Angaben nach der Anmeldung

Feature-ID: **KC-PCM-MITGLIEDERDATEN**. Auftrag des Betreibers vom 23.12.2026.

| Befund | Korrektur |
|---|---|
| Die Angaben für den Ausweisdruck lagen als Programmdatei bei. | Datei entfernt. `pc-manager/kc-mitgliederdaten-laden.js` 1.0.0 holt die Angaben nach der Anmeldung aus der Mitgliederverwaltung (`kc_core_people`, `kc_core_club_memberships`). Wer lesen darf, regeln die bestehenden Zugriffsregeln der Datenbank. |
| Die Datei war veraltet: bei fünf Mitgliedern fehlte die Anschrift, bei anderen war sie überholt. | Quelle ist jetzt die Verwaltung selbst. Stand und Herkunft stehen über den Ausweisen. |

**Architekturentscheidung:** Eine verschlüsselte Datei im öffentlichen Repo wurde verworfen. Der Schlüssel wäre ein Passwort zum Eintippen, eine PIN ließe sich durchprobieren, und alte Kopien blieben mit einem bekannt gewordenen Passwort lesbar.

- **Laden:** erst beim Öffnen der Ausweise oder der Empfängerliste, nur die nötigen Felder, ohne Ausgetretene.
- **Ohne Internet:** verschlüsselte Kopie im Browser des PCs (IndexedDB, AES-256-GCM, Schlüssel nicht auslesbar), als älterer Stand markiert. Sie gilt nur für das Konto, das sie geladen hat, höchstens 30 Tage. Abmelden oder ein entzogenes Leserecht löscht sie.
- **Kein Ausweis ohne Namen:** Sind keine Angaben geladen, wird nicht gedruckt, sondern der Grund genannt.
- **Schulung:** lädt keine Mitgliederdaten.

## Grenzen (bewusst)

- Die Kopie schützt nicht vor jemandem, der am offenen und angemeldeten PC-Manager sitzt.
- Ohne sichere Adresse (https oder localhost) legt der Browser keine Kopie an. Dann geht der Druck nur mit Internet.
- Die Namen stehen weiter in der Fernseher-Präsentation, dort sind sie zum Zeigen gedacht.

## Definition of Done (r172)

- [x] Datei an der Quelle entfernt, in PC-Manager und Schulung; keine andere Programmdatei enthält die Anschriften oder Telefonnummern
- [x] `tests/mitgliederdaten-geschuetzt.test.cjs` grün, in der CI-Liste. Supabase nachgebaut, erfundene Personen
- [x] Leserecht des Manager-Kontos in Supabase geprüft
- [ ] am PC-Manager mit echter Anmeldung die Ausweise öffnen und einen Probeausweis drucken
