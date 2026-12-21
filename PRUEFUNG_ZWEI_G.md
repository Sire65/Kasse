# Paket G – Geld und Auswertungen (r142)

Build **0.31.3.6-r142-geld**, Stand 20.12.2026, Update-Nummer 2026122006. Baut auf Paket F (r141, PR #240) auf.
Eingespielt wird erst nach Freigabe durch den Betreiber.

Neuer Test: `tests/geld-g.test.cjs` mit 56 Prüfungen, die alle bestehen. Die Gegenprobe gegen den Stand von Paket F ergibt 46 FEHLER.
Der Test prüft Kasse, Schulung und PC-Manager im Browser (Zeitzone Europe/Berlin, feste Uhrzeit) und die Kerne ohne Browser.

## Die Punkte

| Punkt | Befund | Behebung (Quelle) |
|---|---|---|
| G1 | Storno eines Bons mit Teilzahlung per Gutschein A und Rest per Gutschein B schrieb A doppelt gut (20 € statt 15 €). | `pos/kc-gutschein.js` `gutschreibenFuerBon(bon,{ohne})`: Teilzahlungen, die schon über `voucherPayments` gutgeschrieben sind, werden ausgenommen. Abgeglichen wird je Code und Betrag, sodass jede Teilzahlung genau eine Einlösung ausnimmt. |
| G2 | Ersatz-Reklamation ohne gebuchten Bon meldete „gebucht“ und schrieb ein Protokoll ohne Bon. | `pos/app.js`, beide Ersatz-Wege: Liefert `completeSale` keinen Bon, wird mit einer Fehlermeldung abgebrochen. Kein Protokoll, der Warenkorb bleibt erhalten (Fehleranzeige in `kc-reklamation.js`). |
| G3 | Die Kontobuchung ging bei vollem Speicher still verloren. | `kcPostAccount` schreibt über `kcNachtragSchritt`, wiederholbar über die `eventId`, mit sichtbarer Meldung. |
| G4 | Gutscheine bei vollem Speicher: `schreib` verschluckte den Fehler. | `schreib` meldet jetzt Erfolg oder Fehler. **Ausstellen:** `gespeichert:false` führt zu „NICHT ausgestellt – nicht drucken, KEIN Geld kassieren“. **Einlösen und Gutschrift:** feste Einlösungs-id (aus Bon bzw. Gegenbon und Code), Nachtrag-Schritt, sichtbare Meldung, nie doppelt. **Stornieren:** Fehler „NICHT storniert – kein Geld zurückgeben“. |
| G5 | Die `.kcpos`-Datei schickte die Artikel ohne das Pfand der Pfandgruppen. | `pc-manager/app.js` (auch in der Schulung): `articles:kassenArtikel(articles)`, wie beim Push und in der Zeiterfassung. |
| G6 | Ein großer (gekürzter) Bon verlor Gutschein-Kennzeichen, Teilzahlungen und die Pfand-Kennung. | `kcSchlankerBon` übernimmt `voucherPayments`, `voucherCredit{code}`, `gutschein`, `refund` sowie `id`/`name` des Pfandteils. Wird die Meldung zu groß (> 7,8 KB), fallen zuerst die Pfand-Namen weg. |
| G7 | Personal-/Helfer-Summen, Anzahl, Helfergruppe und „Rabatte gewährt“ sanken beim Storno nicht. | Kasse: Ein Storno mit `originalType` personal/helfer zählt mit Vorzeichen mit (Anzahl = Bons − Stornos), die Gruppe kommt vom Original. Der Rabatt des Originals wird abgezogen. PC-Manager `kc-sonderbuchungen.js` 1.0.5: Stück, Leihgläser und Vorgänge mit Vorzeichen, die Gruppe kommt vom Original. |
| G8 | Der Storno meldete „gespeichert“, bevor gespeichert war. | Der Gegenbon wird verbindlich gespeichert (`replaceAll …{verbindlich:true}`), erst danach laufen die Gegenbuchungen. **Zusätzlicher Fund:** `readTransactions()` ist der Zwischenspeicher selbst, deshalb arbeitet der Storno jetzt mit einer Kopie. Ohne sie stand der Gegenbon auch bei einem Fehlschlag im Speicher. Eine Sperre je Bon verhindert den doppelten Storno beim Doppeltipp. |
| G9 | Das Reklamationsprotokoll ging bei vollem Speicher still verloren. | Neu `kcReklamationProtokollSichern`: Nachtrag-Schritt, wiederholbar über die `withdrawalId`, sichtbare Meldung. Gilt für den Bon mit Minus-Zeile und für beide Ersatz-Wege. |
| G10 | „Jetzt holen“ ergänzte ein fehlendes `originalType` nicht. | Schon gespeicherte Gegenbons ohne `originalType` gehen an `merge`, wenn der abgeholte Vorgang es trägt. Der Kern ergänzt dann, ohne Doppelte. |
| G11a | Die Verkaufstafel zeigte einen veralteten Hinweis zu gekürzten Bons. | Genannt werden nur noch gekürzte Bons, deren Pfand keine Kennung hat (ältere Kassen). Die Quelle ist mit G6 behoben. `kc-verkaufstafel.js` 1.0.1. |
| G11b | Die Analyse-Tabelle rechnete Menge × Preis und wich von der Kachel ab. | Betrag je Vorgang aus den Kassenzeilen des Analyse-Kerns, wie die Kachel. `manager-sales-inventory-dashboard.js` 0.1.2, Manifest-Pin nachgezogen. |
| G11c | Eine Einzelzählung bei zwei Abschlüssen derselben Kasse am selben Tag konnte „Stimmt“ zeigen (Regel 11). | Status „mehrere Abschlüsse an diesem Tag – kein Vergleich“, keine Differenz. Es wird auch nichts an die Zentrale gemeldet. |
| G11d | Die Zeile „Kassette gemeinsam“ fehlte, wenn die zuletzt gelistete Kasse durch eine neuere Einzelzählung ersetzt war. | Erste/letzte nur unter den Abschlüssen, die wirklich zu dieser Kassettenzählung gehören. |
| G11e | „Umsatz nach Steuersatz“ ignorierte den Bediener-Filter. | Filter ergänzt (Teil des Namens, Groß-/Kleinschreibung egal, wie bei den Sonderbuchungen), Hinweistext angepasst. `kc-mwst-manager.js` 1.0.2. |
| G11f | Der Prüfbericht „Beleg ohne Abschluss“ nahm den UTC-Tag. | Deutscher Kalendertag. `dsfinvk-export-core` 1.4.2, in der Schulung byte-gleich. |

### G6 – Kerne bewusst nicht vereinheitlicht

`mwst-core` erkennt Gutscheinzeilen zusätzlich an der Warengruppe „Gutschein“, `sales-import-core` und `dsfinvk-export-core` nur an `voucherCredit`/`gutschein`.
Behoben ist das an der Quelle: Der gekürzte Bon trägt die Kennzeichen jetzt mit.
Die Kerne bleiben unverändert, aus drei Gründen:
1. Die Grundlogik des Finanzamt-Exports 1.4.1 ist geprüft und freigegeben (Regel 1).
2. Eine Warengruppe „Gutschein“ kann theoretisch auch ein verkaufter Gutschein sein, also eine Anzahlung und keine Zahlung. Allein an der Warengruppe darf der Export das nicht entscheiden.
3. Ältere Bons ohne Kennzeichen kommen bei großen Bons nur in Sonderfällen vor und wurden in G6 so gemeldet.

## G12 – die sechs früher roten Tests

Alle sechs stehen jetzt in `kassen-marktbetrieb.yml` (beide paths-Listen und Laufliste).

| Test | Ursache | Lösung |
|---|---|---|
| bar-qr-konto-frei | **Programmfehler:** Das neue Layout (`kc-layout-neu.js`) ersetzte eine eigene Knopf-Beschriftung („☕ TEAM-VERZEHR“) durch die Kurzform „⭐ SONDER“. Ein Bild ging dabei verloren. | `applyWorkspace` kennzeichnet eigene Beschriftungen (`data-kc-eigene-beschriftung`), das Layout kürzt nur die Standardbeschriftung. `kc-layout-neu.js` 0.1.5. |
| reklamation-mehrere-artikel | Die Versionsangabe im Modul stand seit 0.3.0 still, die Ladekennung ging bis 0.3.2. | Modul 0.3.3 = Ladekennung. Der Test prüft jetzt „Version = Ladekennung in index.html und Service-Worker“ statt einer festen Nummer. |
| account-masterdata-path | Der Test erwartete die alte Schreibweise (`articles` ohne Pfandteile). | Der Test prüft die heutige Form mit `kassenArtikel(articles)` für Push und `.kcpos` (siehe G5). |
| manager-an-kasse-kette | Seit dem Altersabzeichen („16“/„18“) steht es im Preisfeld der Kachel, daraus wurde „5,7016“. Die Beträge stimmen. | Der Test liest den Preis ohne Abzeichen und prüft das Abzeichen getrennt (Glühwein ab 16, Feuerzangenbowle ab 18). |
| artikelinfo-allergene | `openProductInfo` ist asynchron (wartet auf den Umsatzspeicher). Der Test tippte „Datenblatt“ vor dem Öffnen und bekam den zuvor geöffneten Grünkohl. Am Gerät ist der Knopf erst nach dem Öffnen sichtbar. | Der Test wartet auf das Öffnen. Sulfite „Enthalten“ und die Nährwerte erscheinen. |
| pin-sperre-tablet | Chromium 158 meldet `align-items: flex-start` als `flow-start` (gleiche Bedeutung). Die Kasse ist unverändert richtig. | Der Test nimmt beide Schreibweisen an. Die Lage des Eingabefelds (obere Hälfte) prüft er weiterhin. |

## Nachprüfung von PR #241 (21.12.2026)

Nach der Nachprüfung vor dem Einspielen behoben. Neuer Test `tests/geld-g-nachpruefung.test.cjs`: 38/38. Gegenprobe auf dem vorherigen G-Stand: 29 FEHLER.

| Punkt | Befund | Lösung |
|---|---|---|
| N1 | Ein wartender Nachtrag-Schritt des Bons (Gutschein-Abzug, Kontobelastung) kam erst nach einem Storno an. Der Gutschein war dann leer, das Mitglied blieb belastet. | Diese Schritte tragen die `transactionId` des Bons. Vor dem Storno werden sie zuerst nachgetragen (`kcNachtragFuerBon`). Klappt das nicht, ist der Storno gesperrt und es wird nichts gebucht. Die Zuordnung zum Bon bleibt auch bei der 20-Sekunden-Wiederholung erhalten. |
| N2 | `gutschreibenFuerBon` verglich nur die Bonnummer. Bei gleicher Nummer auf zwei Kassen gab es eine doppelte Gutschrift. | Es wird auch die Kasse verglichen (`registerId` des Original-Bons). |
| N3 | Die MwSt-Auswertung folgte dem Bediener-Feld nicht. `app.js` bindet seine eigene `renderReport`-Funktion direkt. | `kc-mwst-manager.js` 1.0.3 hängt sich selbst an alle Filter, an „Anzeigen“ und ans Tippen im Bediener-Feld. Die aktiven Filter stehen sichtbar über der Tabelle. |
| N4 | Die Verkaufstafel meldete alte gekürzte Bons (ohne Pfand- und ½-Angabe) nicht mehr. | Gekürzte Bons ab r142 tragen `kcSchlank: 2`. Ältere (`kcSchlank: true`) werden wie in 1.0.0 gemeldet. Der Test `manager-verkaufstafel` ist wieder streng, wie im F-Stand, plus zwei Prüfungen für die Kennung. |
| N5 | Ein Doppel-Storno war über zwei Fenster möglich. | Fenstersperre wie bei `completeSale`. |
| N6 | Für gekürzte Bons gab es keine harte 8-KB-Grenze. | Erst fallen die Pfandnamen weg, dann werden die Artikeltexte gekürzt. Ist der Bon dann immer noch über 7,8 KB, wird er nicht gesendet (der Kassen-PC lehnt über 8 KB ab), und die Kasse meldet es sichtbar. Der Bon ist in der Kasse gespeichert und kommt mit der Sicherung an den Kassen-PC. |
| N7 | Ein mehrdeutiger Abschluss fehlte unter „offene Abschlüsse“. | Er steht dort jetzt mit dem Hinweis „mehrere Abschlüsse … kein Vergleich“. |
| N8 | Ein Personal-Storno zählte bei der Person, die storniert hat. | Er zählt bei der Person des Original-Bons. `kc-sonderbuchungen.js` 1.0.6. |
| N9 | Der Export-Kern nahm bei einem Abschluss ohne Geschäftstag den UTC-Tag. | Er nimmt den deutschen Kalendertag. `dsfinvk-export-core` 1.4.3, Schulung byte-gleich. |
| N10 | Nach dem `await` beim Storno konnte `_txCache` überschrieben werden. | Wie beim Nachladen wird zusammengeführt und der zusammengeführte Stand nachgespeichert. |

Ladekennungen: Kasse/Schulung `app.js` bleibt 0.31.3.6-r142-geld, weil r142 noch nicht eingespielt war. Neu sind `kc-mwst-manager.js` 1.0.3, `kc-sonderbuchungen.js` 1.0.6 und `dsfinvk-export-core.js` 1.4.3. Pin-Tests angepasst: `geld-g`, `tagesgrenze-pfand`, `rechnen-mwst-b`, `steuersatz-pfand-kombi`, `dsfinvk-weitere-saetze`, `kasse-pruefung-08-10`.

## Neue Ladekennungen und Versionen

- Kasse und Schulung: `app.js` 0.31.3.6-r142-geld, `kc-gutschein.js` 0.2.9, `kc-reklamation.js` 0.3.3, `kc-layout-neu.js` 0.1.5. Jeweils in index.html und Service-Worker.
- PC-Manager und Schulung:
  - `app.js` 20261220-geld
  - `kc-sonderbuchungen.js` 1.0.5
  - `kc-mwst-manager.js` 1.0.2
  - `manager-sales-inventory-dashboard.js` 0.1.2 (Manifest-Pin `managerSalesInventoryDashboard` 0.1.2)
  - `dsfinvk-export-core.js` 1.4.2
  - `kc-verkaufstafel.js` 1.0.1 (nur PC-Manager)
- Angepasste Pin-Tests:
  - `kasse-storno-live` (verbindliches Speichern)
  - `manager-verkaufstafel` (1.0.1, Hinweis nur bei Pfand ohne Kennung)
  - `tagesgrenze-pfand`, `rechnen-mwst-b`, `steuersatz-pfand-kombi`, `dsfinvk-weitere-saetze` (Kern 1.4.2, Sonderbuchungen 1.0.5)
  - `steuersatz-pfand-kombi` zusätzlich: neues Ende von `kcSchlankerBon`; der Pfandteil darf jetzt `id`/`name` tragen (G6), Bestandteile weiterhin nicht
  - `gutschein-teilzahlung` und `kasse-pruefung-08-10`: neue Schreibweise der Gutschein-Gutschrift (Kennung je Bon, `gutschreibenFuerBon` mit `ohne`)

## Bewusst nicht geändert

- PIN vierstellig.
- `KCManagerAppVersion` „V0.31.2.5“.
- Steuersätze: Becher 7 %, Pfand 19 %.
- Trinkgeld bleibt TrinkgeldAN, Schlüssel 5.
- Pfandspende und EC-Karte warten auf Betreiber und Steuerberater.
- Spenden werden nicht separat gemeldet.
- Die geprüften Bereiche aus der Übergabe sind bis auf die oben genannten G-Punkte (G4 in completeSale, G7 im X-Bericht/Abschluss) unverändert, darunter:
  - completeSale, Speicher-voll-Nachtrag, Storno-Vorzeichen, X-Bericht und Abschluss
  - MwSt-Kern, Grundlogik des Finanzamt-Exports, bonVorgabe, Zeiterfassung, Update-Mechanismus
  - RLS, Cores byte-gleich
- `uebernehmeAbgeholteVerkaeufe` gibt es nur im echten PC-Manager, die Schulung hat sie nicht. G10 gilt deshalb nur dort.
