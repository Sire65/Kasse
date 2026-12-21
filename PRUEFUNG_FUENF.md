# PRÜFUNG FÜNF – Gesamtprüfung Kasse und PC-Manager

**Stand geprüft:** `Sire65/Kasse` main, Commit `d499cac`, Build `0.31.3.6-r142-geld` (Paket F r141 und Paket G r142 enthalten)
**Prüfdatum:** 21.12.2026
**Art:** nur gelesen. Nichts geändert, nichts committet, nichts eingespielt.
**Umfang:** `pos/`, `pc-manager/`, `cores/`, `schulung/`, dazu `supabase/` und das Backend `markt-kasse-suite/backend-source/` (Kassen-Dienst 47391, Manager-Dienst 47392), weil Kasse und Manager darüber laufen.

**Wie geprüft:**
- Sechs Prüfbereiche liefen parallel: Geldwege Kasse, Datenverlust, PC-Manager und Export, Sicherheit, Kerne/Schulung/Bedienung, Recht und Vergleich mit Profikassen.
- Die mit ✔ markierten Befunde habe ich zusätzlich selbst im Code nachgeprüft.
- **belegt** heißt: Codepfad gelesen, Ablauf eindeutig. **plausibel** heißt: Codepfad gelesen, ob der Fall eintritt, hängt von Umständen ab, die nicht im Repo stehen.

**Was ich nicht als Fehler gewertet habe (Vorgabe):**
- PIN vierstellig
- KCManagerAppVersion „V0.31.2.5“
- Becher 7 %, Pfand 19 %
- Trinkgeld = TrinkgeldAN mit Schlüssel 5
- Pfandspende und EC-Karte (warten auf Betreiber und Steuerberater)
- Spenden werden nicht separat gemeldet

**Regel 19:** Es wurden keine Mitglieder-Nachrichten, Chat-Inhalte, Anlagen oder Daten-Dateien mit solchen Inhalten geöffnet. Geprüft wurde nur Code und Schema.

**Hinweis zu den Regeln:** Im Kasse-Repo gibt es keine `AGENTS.md`. Die Regeln 11, 15, 19 und 20 sind aus der `AGENTS.md` des KICC-Repos übernommen.

**Rechtliches:** Alle Aussagen zu AO, KassenSichV, GoBD und DSFinV-K sind unser Verständnis der Normen und **vom Steuerberater zu bestätigen**.

---

## 1. Befunde nach Schwere

### KRITISCH – rechtliches Risiko bei einer Prüfung

**K1 ✔ Keine TSE im Echtbetrieb, und der Code geht von einer Pflicht „ab 2028“ aus**
- `pos/kc-tse-relay.js:3` sagt: „Ab 2028 (ggf. früher) muss jeder Verkauf von einer TSE signiert werden“. Ähnlich steht es in `pos/app.js:2553` für den digitalen Bon.
- `kc-tse-relay.js:10` und `:52`: Das Relay ist nur aktiv mit `tseEntwicklungAktiv===true`, ab Werk ist es aus. Status laut `TSE_RELAY_KASSE_ENTWICKLUNG.md:3-7`: DEV, nicht für den Echtbetrieb. Der TSE-Dienst auf dem Mini-PC ist nicht im Repo.
- Nach unserem Verständnis gilt § 146a AO seit 1.1.2020 für jedes elektronische Aufzeichnungssystem mit Kassenfunktion, auch für eine Tablet-Kasse eines Vereins.
- **Vorrangig mit dem Steuerberater klären.** Alle übrigen TSE-Punkte (K2, H7, Abschnitt 2) hängen davon ab.

**K2 ✔ Belegausgabe: Pflichtangaben fehlen, Ausgabe nicht sichergestellt**
- `pos/app.js:3965-3985` (`bonSeite`): Es fehlen Anschrift, Uhrzeit von Beginn und Ende (nur eine Uhrzeit auf die Minute), TSE-Seriennummer, Signaturzähler und Prüfwert. Gedruckt wird, bevor eine Signatur da wäre (`app.js:2509-2512`).
- `pos/app.js:2531-2549`: Ab Werk wird „fragen“ eingestellt. Die Rückfrage verschwindet nach 12 s mit „nein“. Im Andrang-Modus wird gar nicht gefragt (`:2538`). Es gibt die Einstellung „Nie drucken“ (`index.html:443-447`).
- Der QR-Beleg ist ab Werk aus (`app.js:59`, `:2558-2573`). Auch er enthält keine Anschrift, Steuer- oder TSE-Angaben.
- Eine Befreiung nach § 148 AO ist nicht dokumentiert.

### HOCH

**H1 ✔ Kassen-Dienst 47391 nimmt Herkunft „null“ an und lässt Loopback ohne Schlüssel zu (Regel 15/19, Geldweg)**
- `markt-kasse-suite/backend-source/device-companion/index.js:688`: `allowedOrigins = ['null', …]`.
- `:700-704`: `tokenOk = isLoopback`, also braucht ein Zugriff vom selben Rechner keinen Schlüssel.
- `:728-731`: Für „null“ wird die CORS-Freigabe gesetzt.
- Folge: Eine beliebige Webseite im Browser des Kassen-PCs kann über einen Sandbox-Rahmen (Herkunft „null“) Folgendes **lesen**:
  - das Kassen-Token (`/kc-sync-my-connection-info`)
  - den Datenschlüssel (`/kc-sync-datenschluessel`)
  - Stammdaten mit Mitgliedskonten
- Sie kann auch **schreiben**:
  - Buchungen per `text/plain`-POST an `/kc-sync-record-event`. Klartext wird angenommen (`:75-76`).
  - Fernbefehle quittieren (`/kc-sync-command-ack`, `:862-873`).
  - Gutscheinnummern verbrauchen.
- Paket F1 hat das nur für 47392 geschlossen.
- Vorschlag: Das `tor()` aus `manager-companion/herkunft.js` auch hier verwenden. „null“ ablehnen, Schreiben nur mit JSON und eigenem Kopf.

**H2 ✔ Manager-Dienst 47392, Pfade `/zentral/*`: „null“ erlaubt, kein Aktions-Kopf (Regel 15/19)**
- `manager-companion/herkunft.js:7`: `lokal()` lässt `'null'` zu.
- `manager-companion/index.js:1088-1094`: `/zentral/*` nutzt `lokal()` statt des F1-Tors. Der Kommentar in `herkunft.js:20-21` nennt selbst, dass sich eine Sandbox als „null“ ausgeben kann.
- Folge:
  - Fremde Seiten können die Personenliste lesen (`/zentral/personen`).
  - Sie können Arbeitszeiten und Pseudonyme mit dem Zugang des PCs in die Cloud schreiben (`index.js:1120-1131`).
- Vorschlag: `/zentral/*` unter dasselbe Tor stellen wie den übrigen Kanal, mit `X-KC-Aktion`.

**H3 ✔ Reklamation mit Auszahlung: Phantom-Bon, wenn das Speichern scheitert (gleicher Fehler wie G8 beim Storno)**
- `pos/app.js:4837` liest `rows=readTransactions()`. Das ist eine Referenz auf `_txCache` (`app.js:876`).
- `:4839` hängt den Bon mit `rows.push(rec)` an, **bevor** `:4842` (`replaceAll … verbindlich`) gespeichert hat. Dieselbe Stelle steht in `schulung/pos/app.js:5080`.
- Ablauf bei vollem Speicher oder IndexedDB-Fehler:
  - Es erscheint eine Fehlermeldung, aber die Auszahlung zählt trotzdem in X-Bericht und Abschluss.
  - `nextBon` bleibt stehen, die Bonnummer wird also doppelt vergeben.
  - Der nächste Verkauf schreibt den Phantom-Bon dauerhaft mit.
- Die Fenstersperre fehlt hier ebenfalls. Sie wird nur in `:2443` und `:4066` geprüft.
- Vorschlag: Mit einer Kopie arbeiten und nach dem `await` zusammenführen wie im Storno (`:4076`/`:4105`).

**H4 ✔ Ersatz-Tablet vergibt Bonnummern einer Kasse doppelt**
- `pos/app.js:592`: Die Kassenkennung kommt vom Kopplungszettel. `nextBon` bleibt der Wert des Geräts (Vorgabe `123`, `app.js:59`).
- Der Abgleich in `:859-865` kennt nur die eigene IndexedDB. Laut `kc-sync-master-data.js:68-71` gehört `nextBon` bewusst nur zum Gerät.
- Die Doku empfiehlt genau diesen Fall: „anderes Tablet nehmen, Zettel KASSE-03 scannen“ (`TABLET_UND_MANAGER_KOPPELN.md:136`, `EINRICHTUNG_SCHRITT_FUER_SCHRITT.md:250`).
- Kassen-PC und PC-Manager entfernen Doppelte nur über `transactionId`. Der Export prüft nicht auf doppelte `BON_NR` je Kasse (`cores/dsfinvk-export-core/dsfinvk-export-core.js:268-289`).
- Vorschlag: Beim Koppeln die höchste dem Kassen-PC bekannte Bonnummer übernehmen. Der Export prüft doppelte Bonnummern.

**H5 ✔ Sammelrechnung an Konten enthält Übungsbuchungen**
- `pos/app.js:6528`: Kontoereignisse aus dem Training landen im echten Speicher mit `training:true`.
- `pos/app.js:6578` (`kcCreateInvoice`) filtert nicht nach `!e.training`. Dasselbe gilt für `kcAccountOpenAmount` (`:6475`).
- Folge: Eine Übungsbuchung „Auf Konto“ steht als echter Betrag in der Rechnung an Stadtmarketing und ähnliche Konten. Ein Storno ist nicht möglich, weil Übungsbons nicht stornierbar sind (`:4076`).
- Der X-Bericht (`:4458`) und der PC-Manager (`kc-verzehraufstellung.js:80`) filtern Übungsbuchungen richtig heraus.

**H6 ✔ Demodaten landen im Finanzamt-Export**
- `pc-manager/kc-dsfinvk-export.js:30-34` gibt `sales` und `closings` ungefiltert weiter.
- Der Kern filtert nur `training` (`dsfinvk-export-core.js:199`).
- Demodaten tragen `demo:true` (`kc-demo-daten.js:8`), mit echten Kassen-IDs und Abschlüssen (`:70-110`).
- Folge: Demo-Bons und Demo-Abschlüsse stehen in der ZIP und verschieben die Z-Nummern. Der Prüfbericht meldet das nicht.

**H7 Gutscheinverkauf und Wechselgeld-Einlage sind keine Einzelaufzeichnung (GoBD, DSFinV-K)**
- `pos/kc-gutschein.js:101-122` und `:540ff` (`ausstellenBestaetigt`) schreiben nur `kc_vouchers_v1`. Es entsteht kein Bon, keine Bonnummer und kein Ketteneintrag.
- Im Abschluss steht nur die Summe (`app.js:4466`). Der Export meldet selbst `NUR-ALS-SUMME` (`dsfinvk-export-core.js:284`).

**H8 ✔ „Datenbank leeren“ und „Wiederherstellen“ gefährden die Aufbewahrung (Regel 10, GoBD)**
- `pos/kc-sync-remote-command.js:72-98`: Gelöscht wird auch `kc_sync_offene_buchungen_v1`, also die noch nicht gemeldeten Verkäufe.
  - Es gibt keinen Wiederherstellungspunkt und keine Anzeige der offenen Buchungen.
  - Der Befehl wird auch mitten im Bon ausgeführt (`:160-164`).
  - Im PC-Manager wird nur ein Text abgefragt (`kc-admin-center.js:354-361`).
- `pos/app.js:3812-3834`: Die Wiederherstellung ersetzt alle Daten, auch durch eine ältere Sicherung. Sie meldet „vollständig ersetzt“, bevor `saveTransactions` fertig ist (`:3820`). `applyConfig` setzt `nextBon` aus der Sicherung (`:3320`), damit werden schon gemeldete Bonnummern erneut vergeben.
- Vorschlag:
  - Vor dem Leeren eine Vollsicherung an den PC schicken und die Zahl der offenen Buchungen anzeigen.
  - `nextBon` nie verkleinern.
  - Auf das Speichern warten.

### MITTEL

**Geldwege Kasse**

**M1 ✔ Parken umgeht die Trainings-Sperre (ZWEI-1 nur teilweise behoben)**
- `pos/kc-oberflaechen-anwenden.js:479-515`: `parken()` speichert den Modus nicht, `holen()` prüft ihn nicht.
- Ablauf: Echten Bon parken, Training einschalten (der Warenkorb ist leer, also erlaubt), Bon holen und bar kassieren. Das Geld liegt in der Kasse, aber es gibt keinen Umsatz. Umgekehrt wird ein Übungsbon zum echten Verkauf.

**M2 ✔ Geholter Bon bleibt bei vollem Speicher geparkt**
- `kc-oberflaechen-anwenden.js:514`: Das Ergebnis von `geparkteSchreiben()` wird nicht geprüft.
- Folge: Der Bon lässt sich ein zweites Mal holen und erneut buchen.

**M3 Gemeinsamer Wechselgeldbestand zählt in keinem Abschluss**
- `app.js:6591` und `:4402` (Kassenziffer 9) erzeugen einen Bestand `scope:"shared"` ohne `registerId`.
- `closingSnapshot` filtert auf die eigene `registerId` (`:4436`).
- Folge: Die Kasse meldet „gespeichert für beide Kassen“. Beim Abschluss erscheint trotzdem ein Überschuss in Höhe des Bestands und der Hinweis „kein Anfangsbestand“ (`:4479`).
- Ob „gar nicht zählen“ so gewollt ist, ist nicht feststellbar. Bitte festlegen.

**M4 Trinkgeld-Knopf bucht einen Pfand-Bon ohne Rückfrage**
- `pos/app.js:5566` → `pfandAlsTrinkgeldVerbuchen` (`:2134-2139`) bucht ohne Rückfrage.
- Ablauf: Glasrückgabe −2 € im Bon, versehentlich TRINKGELD getippt. Die 2 € werden als Trinkgeld behalten.
- Für denselben Fehltipp auf SONDER gibt es seit 08.10. eine Rückfrage (`:5972`). TRINKGELD liegt direkt neben PFAND.
- *Hinweis:* Wenn ein Betrag erfasst ist, bucht TRINKGELD ihn sofort und ohne Dialog, auch bei offenem Bon (`:5576-5584`). Das ist laut Kommentar eine bewusste Bedienregel und daher kein Befund. Trotzdem prüfen: Bon 5,50 €, Kunde gibt einen 5-€-Schein, TRINKGELD → 5 € werden Trinkgeld und der Bon bleibt offen.

**M5 Nach einem Verkauf kann der Zwischenspeicher nachgeladene Bons verdrängen (r134 nur teilweise behoben)** (plausibel)
- `app.js:2448` kopiert `_txCache`, wartet dann zweimal (`:2456`, `:2458`) und setzt `:2460` ohne Zusammenführung.
- Folge: Endet das Nachladen nach der PIN (`kc-pin-lock.js:133/140`) in diesem Zeitfenster, fehlen die nachgeladenen Bons bis zum Neuladen in X-Bericht und Abschluss. In IndexedDB bleiben sie erhalten.
- Für den Storno ist das gelöst (`:4105`), für `completeSale` und die Reklamation (`:4843`) nicht.

**Datenverlust und Ausfall**

**M6 Gesperrtes Zweitfenster führt weiter Fernbefehle aus, auch den Fern-Abschluss** (Codepfad belegt, Ablauf plausibel)
- `pos/kc-sync-remote-command.js:128-139` und `:220` prüfen `KCKasseFenster.gesperrt()` nicht. `kc-abschluss-fern.js:12-14` und `:96` schließen nach 3 Minuten selbst ab. `createClosing` (`app.js:4614ff`) prüft die Sperre ebenfalls nicht.
- Folge: Der Abschluss entsteht mit veraltetem Bestand. Die Verkäufe aus dem aktiven Fenster seit der Sperre fallen aus allen Abschlüssen (`app.js:4433-4434`).

**M7 Zurückgestellte Geräteuhr lässt Verkäufe aus allen Abschlüssen fallen**
- `app.js:4430-4434` bestimmt den Zeitraum per Textvergleich ab `prior.createdAt`. `kc-abschluss-pruefung.js:64-66` ignoriert einen Abschluss, der in der Zukunft liegt.
- Folge: Wurde nach einem Abschluss mit vorgehender Uhr die Uhr korrigiert, stehen alle späteren Buchungen in keinem Bericht. Es gibt keine Warnung.

**M8 ✔ Service-Worker-Wechsel lädt die Kasse ohne Rücksicht auf einen offenen Bon neu (Regel 16)**
- `pos/app.js:6424-6432`: Bei `controllerchange` folgt sofort `location.reload()`. Die Ruhepausen-Logik in `kc-programm-version.js:76-87` wird damit umgangen.
- Folge: Der Warenkorb geht verloren. Betroffen sind nur Geräte mit Service Worker (https oder localhost).
- Vorschlag: Stattdessen `KCProgrammVersion.neuLadenAnfordern()` aufrufen.

**M9 PC-Manager: `saveAll` ist nicht abgesichert, und es gibt keinen Schutz vor zwei Fenstern**
- `pc-manager/app.js:557`: 14 `setItem` nacheinander ohne try. `kcm_sales` wird vor Abschlüssen, Zählungen und Geldbewegungen geschrieben. Die Automatik meldet Fehler nur per `console.warn` (`kc-abschluesse-manager.js:66`).
- Es gibt weder `storage`-Listener noch Fenstersperre. Fenster B überschreibt mit seinem alten Stand die Importe aus Fenster A.
- Folge: Bei vollem Speicher sind eingelesene Abschlüsse und Zählungen nach dem Neuladen weg. Zu Hause liefert sie niemand nach.

**M10 Protokoll verworfener Bons geht bei vollem Speicher still verloren (GoBD)**
- `pos/app.js:2625` und `kc-oberflaechen-anwenden.js:530-532`: `appendChained(...).then(...)` hat kein catch. Der Warenkorb wird trotzdem geleert.
- Zwei schnelle Verwerf-Vorgänge überschreiben sich zudem gegenseitig.
- Vorschlag: Über `kcNachtragSchritt` schreiben.

**PC-Manager, Export, Finanzbrücke**

**M11 Bon, der ganz mit Gutschein bezahlt ist, steht im Export als „Unbar“**
- `pos/kc-gutschein.js:617` ruft `completeSale('voucher')` ohne `voucherCredit`-Zeile auf. Der Kern hat keinen Zweig dafür (`dsfinvk-export-core.js:134-141`).
- Folge: Es fehlen `MehrzweckgutscheinEinloesung` und `GUTSCHEIN_NR`, und der Prüfbericht meldet `ZAHLART-UNBEKANNT`. Bei Teilzahlung ist es richtig gelöst.
- `DSFINVK_EXPORT.md` behauptet die richtige Zuordnung für alle Fälle.

**M12 Eine einzige Entnahme setzt den ganzen Abschluss auf `KEINE_UST_ZUORDNUNG=1`**
- `dsfinvk-export-core.js:163` (Auszahlung mit Schlüssel 7) und `:228` (ohne Ausnahme für `ohneSteuerbezug`).
- Zwei Prüfbereiche haben das unabhängig nachgestellt.
- Ob Ein- und Auszahlungen Schlüssel 5 brauchen, bitte mit dem Steuerberater klären.

**M13 Bestätigungen von Geldübergaben können dauerhaft verloren gehen**
- `pc-manager/kc-finance-uebergaben.js:66`: Der Merker `LETZTE_BESTAETIGUNG_KEY` wird vor der Verarbeitung weitergesetzt. Fehler werden verschluckt (`.catch(()=>null)`).
- Folge: Die Übergabe bleibt auf „wartet auf Bestätigung“, obwohl die Kasse gebucht hat.

**M14 „Erneut senden“ kann bei geteilten Kassetten doppelt Wechselgeld buchen** (plausibel)
- `kc-finance-uebergaben.js:65` sendet mit `transferId = correlation_id`. Der Automatikweg nutzt `correlation_id#KASSE` (`kc-money-butler-cloud-intake.js:68`).
- Die Kasse prüft Duplikate über die `buchungsId` (`pos/kc-finance-transfer-kasse.js:73`). Die ID ist hier eine andere, also wird zweimal gebucht.
- Nicht feststellbar: welche `register_id` die Money-Butler-App vergibt.

**M15 Edge-Funktion `kc-finance-bridge`: Upsert überschreibt bestehende Geld-Datensätze** (plausibel)
- `supabase/functions/kc-finance-bridge/index.ts:64` (`cash_transfer_create`), `:147` (`cash_count_create`) und `:187` (`closing_report_upsert`) arbeiten per `onConflict:'correlation_id'`.
- Folge: Eine bereits übergebene Übergabe lässt sich auf `pending_manager` zurücksetzen, ein Abschlussbericht lässt sich nachträglich überschreiben.
- Ob `correlation_id` je Verein eindeutig ist, ist nicht feststellbar (die DDL ist nicht im Repo).
- Vorschlag: Bei gleicher ID nur idempotent antworten, sonst 409.

**Sicherheit und Regel 11**

**M16 Tabellen-Browser im PC-Manager ohne Sperrliste (Regel 19)** (plausibel)
- `pc-manager/kc-supabase-tabellen.js:8-10` zeigt jede Tabelle aus `kc_pcm_tabellen` mit `select=*` an. Ändern und Löschen gehen auch.
- `20261215_kc_pcm_tabellen.sql:7-12` liefert alle Tabellen aus `information_schema`.
- Es gibt keinen Ausschluss für Nachrichten-, Chat- oder Anlagen-Tabellen. Ob solche Tabellen für `authenticated` lesbar sind, ist nicht feststellbar (anderes Repo).
- Vorschlag: Positivliste `kc_manager_*`.

**M17 Live-Monitor zeigt „Verbunden“ grün ohne jede Meldung (Regel 11)**
- `pc-manager/kc-live-monitor.js:243-246`: Der Text steht in Grün `#166534`, auch nach Stunden. Grundlage ist nur die gespeicherte Kopplung (`:167-173`).
- Folge: Eine abgestürzte Kasse wirkt grün.

**M18 Schulungs-Manager hat ungesperrte Schreibwege zu Supabase** (plausibel)
- Gesperrt sind nur der Finanzamt-Export und die Etiketten.
- Offen sind z. B. `schulung/pc-manager/recipe-serving-materials-supabase.js:72-78`, `dp2-program-publication.js:10` und `app.js:1901` (`kc_manager_state_sections`).
- Titel und Kopf zeigen nicht „SCHULUNG“.
- Gemildert, weil `schulung/` nicht im Stand-Paket steckt.

**M19 Protokolle sind Ringspeicher, Stammdaten kommen ohne Protokoll an der Kasse an (GoBD)**
- Es bleiben nur die letzten 2000 Einträge (`pos/app.js:924/925`), 5000 (`:929`) bzw. im Audit-Core 1000 oder 10000 (`cores/audit-core/audit-core.js:6`). Zwei Prüfbereiche haben hier verschiedene Werte gelesen, bitte bei der Behebung nachsehen.
- `kc-sync-master-data.js:46-47` überschreibt Artikel ohne Protokoll.

### NIEDRIG

| Nr. | Befund | Stelle |
|---|---|---|
| N1 | Halbe Portion hebt Happy Hour bzw. Aktionspreis auf. Die halbe Portion kann mehr kosten als die ganze. | `pos/app.js:1702`, `:1713` |
| N2 | Rechnungsnummer `RG-Jahr-n` wird je Gerät gezählt, zwei Kassen vergeben dieselbe. Datumsfilter per UTC (`slice(0,10)`), KC-KASSE-TAGESGRENZE ist hier nicht umgesetzt. | `pos/app.js:6578-6580` |
| N3 | Storno-Bon ohne Aufschrift „STORNO zu Bon X“. Nachdruck nicht als Kopie gekennzeichnet. | `pos/app.js:3876-3988` |
| N4 | Fremder Gutschein ohne Kassenkennung erhöht das Bargeld-Soll dieser Kasse (plausibel) | `pos/app.js:4466`, `kc-gutschein.js:~258` |
| N5 | Warengruppen-Filter im Verkaufsbericht der Kasse lässt Zeilen gelöschter Artikel weg (im Manager mit D7 behoben) | `pos/app.js:3160-3164` |
| N6 | Mehrfenster-Schutz wirkungslos, wenn der Speicher voll ist (Signal wird verschluckt) | `pos/kc-kasse-fenster.js:35-37` |
| N7 | Melde-Warteschlange nach Anzahl (500) statt nach Größe begrenzt | `pos/kc-sync-live-event.js:202-208` |
| N8 | Selbsttest „Fiskalmodus“ zeigt „pass“, sobald Anbieter und Seriennummer als Text eingetragen sind (Regel 11) ✔ | `pos/app.js:5120-5121`, `schulung/pos/app.js:5370-5371` |
| N9 | Hash des Hauptverwalter-PINs steht in der unverschlüsselten Vollsicherung des Tablets und geht per HTTP an den Mini-PC | `pos/app.js:3690-3692`, `:3723ff` |
| N10 | Text persönlicher Mitglieder-Nachrichten bleibt im Befehl liegen: Mini-PC dauerhaft, Cloud 14 Tage | `manager-companion/index.js:843`, `:1960`; `20261113_kc_stand_bruecke.sql:247-248` |
| N11 | Kassen-Token bleibt in URL und Verlauf (`?kcToken=`) | `pos/kc-sync-connection.js:27`, `:65` |
| N12 | Trinkgeld-Kachel im Manager ignoriert die Filter (Regel 11) | `pc-manager/app.js:1312` |
| N13 | Einzellisten Helfer/Personal: Storno wird der falschen Gruppe zugeordnet, Wert ist Preis × Menge statt `total` (G7/N8 teilweise) | `pc-manager/kc-sonderbuchungen.js:144` |
| N14 | `KASSE_SW_VERSION` im Export ist immer der heutige Build | `pc-manager/kc-dsfinvk-export.js:69` |
| N15 | Abschlussliste des Manager-Dienstes auf 500 begrenzt, die Z-Nummern verschieben sich still (plausibel) | `manager-companion/index.js:1520` |
| N16 | Bei Ladefehler bleiben alte Tabellen ohne Veraltet-Markierung stehen. Die Gutscheinliste hat keinen Zeitstempel (Regel 11). | `kc-abschluesse-manager.js:80-83` |
| N17 | Übergaben für vergangene Tage werden still übersprungen, die Anzeige sagt weiter „wird an die Kasse gegeben“ | `kc-money-butler-cloud-intake.js:135`, `kc-finance-uebergaben.js:82` |
| N18 | Import-Kern verwirft Storno-Verweis, Grund, Kunde und Gutscheinnummer. Ein Export aus dem Manager-Speicher hat dann leere `references.csv`. | `cores/sales-import-core/sales-import-core.js:22-55` |
| N19 | `cores/table-core` ist ungenutzt, parallel gibt es `manager-table-core.js` (Regel 3). Dort werden Datumsspalten falsch sortiert. | `pc-manager/manager-table-core.js:85-92` |
| N20 | `recipe-serving-materials.js` ersetzt das globale `KCRecipeCalculationCore` (Regel 3). `totalCost` wird als Zahl ausgegeben, auch wenn Preise fehlen (Regel 11). | `recipe-serving-materials.js:43-44`, `recipe-calculation-core.js:83-84` |
| N21 | Geschäftsjahr-Protokoll ruft `KCAuditCore.record` auf. Diese Funktion gibt es nicht, und der Kern ist im Manager nicht geladen. | `pc-manager/app.js:2379` |
| N22 | Health-Core: Eine fehlende Rückgabe gilt als „pass“. Ist das Zeitbudget überschritten, fehlen Prüfungen einfach (Regel 11). | `cores/health-core/health-core.js:41-43` |
| N23 | Oberfläche „Standard“ aus dem PC-Manager zerfällt auf 960×600: Zifferntasten 9 px hoch, Knöpfe überlappen. Die Ansichten „Normal“ und „Schmal“ sind in Ordnung. | `kc-oberflaechen-anwenden.js:453` |
| N24 | Viele Tippflächen unter 44 px (Paket 7 offen). Warengruppen nur als Symbol. | Kopfzeile, Info-Knöpfe |
| N25 | Schulung weicht vom Stand ab: 4 Module fehlen, andere Entnahme-Bedienung, Tagesabschluss-QR ohne PIN, `?schulung=0` schaltet die Übung ab | `schulung/pos/app.js:6435-6440`, `kc-schulung.js:14` |
| N26 | `DSFINVK_EXPORT.md` veraltet: Kernversion, Schulungs-Export, Trinkgeld (Regel 14) | `DSFINVK_EXPORT.md` Kopf |
| N27 | Toter Code mit verstümmeltem anon-JWT (ungültig, ungefährlich, aufräumen) | `shared/kicc-heartbeat.js:3` |

---

## 2. Rechtliche Pflichten (Deutschland)

Bewertung: **kann mithalten** / **teilweise** / **fehlt** / **nicht feststellbar**

| Pflicht | Stand | Bewertung |
|---|---|---|
| TSE angebunden (§ 146a AO, KassenSichV) | Nur die Kassenseite im Repo, DEV, ab Werk aus (K1) | **fehlt** |
| TSE-Transaktion beginnt mit dem Vorgang | Signiert wird erst nach dem Abschluss, ohne Start/Update (`app.js:2509-2512`) | fehlt |
| Vorgangsdaten Kassenbeleg-V1 | Nur Gesamtbetrag `betragCent` (`kc-tse-relay.js:184-191`) | fehlt |
| Alle Vorgangsarten signiert | Storno, Reklamation, Entnahme, Trinkgeld nicht (`DSFINVK_EXPORT.md:103`) | fehlt |
| Verhalten bei TSE-Ausfall | Weiterverkauf, später Nachtrag (`kc-tse-relay.js:154-233`). Kein Hinweis auf dem Beleg, ohne TSE-Zeiten wird still die Kassenzeit eingesetzt (`:83`). | teilweise |
| Mitteilung über ELSTER (§ 146a Abs. 4 AO) | keine Fundstelle | nicht feststellbar |
| Belegausgabe mit Pflichtangaben | K2 | teilweise / fehlt |
| Befreiung nach § 148 AO | keine Fundstelle | nicht feststellbar |
| GoBD: Unveränderbarkeit | Hash-Kette je Bon mit Selbstprüfung (`app.js:2448-2457`, `:5091-5099`). Ohne Schlüssel, erkennt Manipulation nur (`kc-hash-chain.js:6-8`). | teilweise |
| GoBD: Storno als Gegenbuchung | Gegenbon, nichts gelöscht, nur Hauptverwalter (`app.js:4062-4176`) | kann mithalten |
| GoBD: Vollständigkeit | Gutscheinverkauf und Einlage nur als Summe (H7). Abbrüche gehen teils verloren (M10). Keine Lückenprüfung der Bonnummern. Doppelte Bonnummern möglich (H4). | teilweise |
| GoBD: Protokoll von Stammdatenänderungen | Ringspeicher, an der Kasse ohne Protokoll (M19). Im Manager gibt es einen Preisverlauf (`pc-manager/app.js:466`, `:980`). | teilweise |
| Aufbewahrung 10 bzw. 8 Jahre | Keine Archivregel. Am Mini-PC bleiben 30 Sicherungen je Kasse (`SICHERUNG_OHNE_HTTPS.md:54`). | nicht feststellbar |
| Verfahrensdokumentation | Nur das Handbuch und viele Einzeldokus, keine VD | fehlt bzw. nicht feststellbar |
| DSFinV-K formal | Alle 20 Dateien, amtliche `index.xml` 2.4 mit DTD, Prüfbericht in der ZIP, byte-gleich wiederholbar (Kern 1.4.3) | **kann mithalten** (formal) |
| DSFinV-K inhaltlich | TSE leer, Z_NR vom Export statt von der Kasse, `AVTraining`/`AVBelegabbruch` fehlen, H6, M11, M12. Status DEV, nicht steuerlich geprüft (`DSFINVK_EXPORT.md:5`, `:158-160`). | teilweise |
| Kassen-Nachschau (§ 146b AO) | ZIP aus dem PC-Manager, X-Bericht an der Kasse. Kein TSE-TAR-Export, keine Ablaufbeschreibung für Prüfer. | teilweise |

---

## 3. Kann mithalten / fehlt noch

### Kann mithalten (im Code oder in der Doku belegt)

- **Offline-Betrieb:** Der Bon wird verbindlich in IndexedDB gespeichert, bevor „gespeichert“ erscheint. Es wird nie auf das Netz gewartet. Die Melde-Warteschlange wiederholt, führt eine Problemliste statt eines Staus und gleicht eine falsche Uhr aus (`app.js:2433-2520`, `kc-sync-live-event.js`).
- **Ausfallfälle echt getestet:** Fälle 4 bis 10 in `SUPERGAU_PRUEFUNG.md:29-35`. Dazu Router-Störung, Akku-Warnung und Sicherung an den Mini-PC mit Prüfsumme.
- **Speicher voll wird sichtbar gemeldet:** mit wiederholbarem Nachtrag und Warnung beim Schließen (`app.js:715-748`).
- **Ein Fenster je Kasse** (`kc-kasse-fenster.js`) und Updates nur in Ruhepausen (`kc-programm-version.js`). Die Lücken dazu stehen in M6 und M8.
- **Rechnen:** Beträge in ganzen Cent. Der MwSt-Kern verteilt Rundungsreste nach dem größten Rest und rät bei fehlendem Steuersatz nicht.
- **Storno und Abschluss-Irrtum:** Storno als Gegenbuchung mit Verweis. Ein irrtümlicher Abschluss wird gekennzeichnet statt gelöscht.
- **Doppelbuchungs-Schutz** bei Gutschein, Kundenkonto, Bargeldübergabe und Storno (G1, G8, N5 sind bestätigt behoben).
- **DSFinV-K-Export formal vollständig**, meldet Fehlendes ehrlich statt es zu erfinden.
- **Auswertungen:**
  - X-Bericht und Tagesabschluss mit MwSt
  - Umsatz nach Stunde, Artikel, Warengruppe, Kasse und Bediener
  - Umsatz nach Steuersatz, Pfand-Abgleich, Sonderbuchungen
  - Bestand mit Ampel, Gutschein-Übersicht, Bargeld-Statistik
  - Stempeluhr und Dienstplan
- **Bedienung:**
  - Favoriten, auch automatisch
  - Barcode- und Kamera-Scanner, Rückgeldanzeige, Andrang-Modus
  - Linkshänder-Spiegelung, Rollen und PIN
  - Rückfragen bei folgenschweren Aktionen, alle 39 Dialoge schließbar
  - Ansicht „Normal“ sauber auf 1280×800 und 960×600
- **Schulung:**
  - Übungsbons gehen nie an Kassen-PC, TSE oder Export
  - Band „TRAINING“ immer sichtbar
  - Kerne byte-gleich mit dem Echtbetrieb
- **Sicherheit:**
  - Kein Service-Schlüssel im Repo oder im Browser
  - RLS an allen Tabellen in den Migrationen, Zugriff nur über Security-Definer-Funktionen mit `search_path=''`
  - Stand-Brücke mit gehashtem Geheimnis und Positivlisten
  - Nachrichten werden an der Kasse nur per `textContent` gezeigt
  - Health-Core schneidet Personendaten heraus
  - Status-LEDs der Kasse zeigen bei Unbekanntem nie Grün

### Fehlt noch

1. **Zertifizierte TSE im Echtbetrieb**: Start beim ersten Artikel, korrekte Vorgangsdaten, alle Vorgangsarten, TSE-Export (TAR). Dazu die Mitteilung über ELSTER.
2. **Beleg mit Pflichtangaben** (Anschrift, Beginn und Ende, TSE-Daten) und eine verlässliche Ausgabe oder ein QR-Beleg. Ein Bondrucker ist nicht dokumentiert.
3. **Verfahrensdokumentation und Aufbewahrungskonzept** über 10 Jahre.
4. **Gutscheinverkauf und Wechselgeld-Einlage als eigene Vorgänge** mit Bonnummer.
5. **Bonnummern über Geräte hinweg eindeutig** (Ersatz-Tablet, Wiederherstellen), dazu eine Prüfung auf Lücken und Doppelte. Die Abschlussnummer (Z-Nummer) vergibt die Kasse.
6. **Löschen und Wiederherstellen nur nach Nachweis, dass alles übertragen ist** (Regel 10).
7. **Vollständige, nicht rotierende Protokolle** für Stammdaten, Preise und Abbrüche. `AVTraining` und `AVBelegabbruch` im Export.
8. **Lokale Dienste 47391 und `/zentral/*` gegen fremde Webseiten abschotten** (H1, H2).
9. **Papier-Notkasse**: keine Fundstelle.
10. **Komfort, keine Pflicht:** DATEV-Export, Kundendisplay und Mehrsprachigkeit (jeweils keine Fundstelle). EC-Karte ist bewusst zurückgestellt.

---

## 4. Nachprüfung früherer Befunde (PRUEFUNG_ZWEI bis ZWEI_G)

Die meisten früheren Befunde sind **bestätigt behoben**. Dazu gehören:

- ZWEI-2
- B: Rabatt, Menge, Doppeltipp, Gutschein-Rückfrage
- C: Gutschein-Storno, Rückgeld
- D: Gutschein an allen Kassen, Steuersatz Pfand/Kombi, D1, D3, D4, D11
- E: E2, E3, E5, E10
- F: F1 (für 47392), F2, F3, F4, F5, F6, F7, F9
- G: G1 bis G4, G6, G8 bis G11
- N: N1, N2, N5, N6, N7, N9, N10
- r134 bis r138 Nachladen
- Token in der PC-Manager-Sicherung (r136)

**Nicht oder nur teilweise behoben:**

| Früherer Befund | Ergebnis | Siehe |
|---|---|---|
| ZWEI-1 Training bei offenem Bon | teilweise: Umweg über Parken | M1 |
| r134 KC-NACH-PIN-KEIN-BON-WEG | teilweise: Nachladen ja, Seite `completeSale` nein | M5 |
| r137 Tagesgrenze | teilweise: Sammelrechnung noch UTC | N2 |
| G7/N8 Sonderbuchungen | teilweise: Kacheln ja, Einzelliste nein | N13 |
| G8 Arbeitskopie beim Storno | gilt nicht für die Reklamation | H3 |
| F1 Herkunfts-Tor | nur 47392. 47391 und `/zentral/*` offen | H1, H2 |
| Paket 7 Tippflächen und Menü | weiter offen | N24 |
| Kassenwart-Rechte r135/r136 | Code vorhanden, nicht erneut getestet | – |
| B: Reklamation nur reklamierte Stückzahl | nicht einzeln nachgeprüft | – |

---

## 5. Nicht feststellbar (nicht im Repo)

- TSE-Dienst auf dem Mini-PC und dessen Vorgangsdaten
- ELSTER-Mitteilung, Befreiung nach § 148 AO, Verfahrensdokumentation, Archivregel
- Ob die Live-Datenbank den Migrationen entspricht
- Event-Trigger KICC-F-117
- DDL und RLS von `kc_finance_*`, `kc_core_user_links`, `kc_core_app_access`, `kc_manager_*`, `kc_dp_*`, `kc_communication_programs`, `kicc_program_flow_events`
- Eindeutigkeit von `correlation_id` je Verein
- SQL-Funktion `kc_finance_market_start_reset`: wird vor dem Löschen archiviert?
- Money-Butler-App: welche `register_id` bei geteilten Übergaben
- Ob der Kassen-PC Dateien beim Update atomar austauscht
- Server für `/schulung/anmelden`
- Druckweg und Bondrucker
- Steuerliche Behandlung von Personalverbrauch (AVSachbezug ohne MwSt) und von Ein- und Auszahlungen (Schlüssel 5 oder 7): Steuerberater

---

## 6. Empfohlene Reihenfolge

1. **Sofort mit dem Steuerberater:** K1 (Annahme „ab 2028“), K2, ELSTER, M12, Steuerschlüssel für Ein- und Auszahlungen.
2. **Technisch zuerst** (kleine, klar begrenzte Korrekturen):
   - H1, H2: Herkunfts-Tor
   - H3: Arbeitskopie bei der Reklamation
   - H5: Trainingsfilter in der Rechnung
   - H6: Demo-Filter im Export
   - M1, M2: Parken
   - M8: Neuladen nach Update
3. **Danach:**
   - H4 und H8: Bonnummern über Geräte, Löschen und Wiederherstellen
   - M6, M7: Fenster und Uhr
   - M9: PC-Manager-Speicher
   - M11, M13, M14, M15: Export und Finanzbrücke
4. **Konzept:** H7 (Gutschein und Einlage als Vorgang), M19 (Protokolle), Verfahrensdokumentation, TSE-Anbindung.
