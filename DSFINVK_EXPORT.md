# Finanzamt-Export (DSFinV-K) im PC-Manager

Feature-ID: **KC-PCM-DSFINVK** · Stand 31.12.2026 · Programmstand r205 (`0.31.3.6-r205-einzelbuchung`)
Kern `cores/dsfinvk-export-core/dsfinvk-export-core.js` 1.6.0 · amtliche Vorgabe `dsfinvk-vorgabe-2-4.js` (DSFinV-K 2.4) ·
PC-Manager `kc-dsfinvk-export.js` 1.3.0 · Status: **DEV** – nicht steuerlich geprüft, keine Aussage zur Ordnungsmäßigkeit
(1.6.0, r205: Gutscheinverkauf und Wechselgeld-Einlage als eigene Vorgänge, KC-KASSE-EINZELBUCHUNG; 1.5.4, r196: Signaturen aus der Testumgebung der TSE zählen nicht als Signatur, eigener Befund `TSE-TEST`; 1.5.3, r180: ein Rabatt über Ware mit verschiedenen Steuersätzen wird genau so aufgeteilt wie im MwSt-Kern – vorher konnte ein Cent anders zwischen 19 % und 7 % liegen; 1.5.2, r178: ein Bon mit Erstattungen über den Bon verweist in `references.csv` auf die Original-Bons, `REF_NAME` „Reklamation“, und trägt die Notiz „Reklamation zu Bon …“ – KC-REKLAMATION-BEZUG-AM-BON; 1.5.1, r173: Bon-Rabatt nur auf bestimmte Artikel wird bei diesen Artikeln abgezogen; Gutscheinnummer auch aus dem Manager-Speicher; Pfandregel „enthalten“ wie „automatisch“.)
(Kopf nachgeführt mit KC-F-N26, Prüfung fünf: vorher standen hier Kern 1.0.0/1.2.0, r122 und „Schulung ohne Export“.)

## Wozu

Bei einer Kassen-Nachschau oder Außenprüfung verlangt das Finanzamt die Kassendaten in einem festen Format, der
DSFinV-K („Digitale Schnittstelle der Finanzverwaltung für Kassensysteme“). Der PC-Manager erzeugt diese Dateien
jetzt auf Knopfdruck als ZIP.

Verwendet wird die **Version 2.4** (BZSt, Stand Januar 2024; inhaltlich gleich 2.3). Die Version 3.0 gilt erst für
Aufzeichnungen nach dem 31.12.2028 (freiwillig ab 2028) und ist hier nicht umgesetzt.

## Bedienung

1. **Einstellungen**: Vereins-/Firmenname, **Steuernummer**, USt-IdNr. (falls vorhanden), Straße, PLZ, Ort eintragen und
   speichern.
2. **Auswertung & Daten → Finanzamt-Export (DSFinV-K)**: Buchungstag von/bis wählen → **Daten prüfen**.
3. Die Prüfung zeigt, was vorhanden ist und was fehlt. Danach **Export speichern (ZIP)**. Fehlt etwas, heißt der Knopf
   **Unvollständig exportieren (ZIP)** und es kommt eine Rückfrage.

Im ZIP liegen die 20 CSV-Dateien, `index.xml`, `gdpdu-01-09-2004.dtd` und der Prüfbericht `KC_Pruefbericht.txt`.

## Steuernummer

| Ort | Feld |
|---|---|
| PC-Manager → Einstellungen | „Steuernummer“ (`settings.taxNumber`, höchstens 20 Zeichen wie in der DSFinV-K), dazu USt-IdNr., Straße, PLZ, Ort |
| Kasse → Einstellungen → verdeckte Stammdaten (nur nach Servicefreigabe) | „Steuernummer“ (`state.master.taxNumber`), über dem Fiskalmodus |

Gepflegt wird sie im PC-Manager. Sie geht mit der Konfiguration an die Kasse („Konfiguration exportieren“ →
`KC_POS_CONFIG`). An der Kasse kann sie kontrolliert und korrigiert werden. Der Bon-Datensatz der Kasse bleibt
unverändert – die Steuernummer steht nicht am Bon. Schulungs-Kasse und Schulungs-PC-Manager haben dieselben Felder.

## Datenquelle

| Wo | Quelle | Güte |
|---|---|---|
| Stand-PC | Manager-Dienst, `GET /verkaeufe-abholen` (nur lesen) | vollständige Bons mit Startzeit, gegeben/Rückgeld, Prüfsumme |
| Dienst nicht erreichbar (z. B. zu Hause) | Speicher des PC-Managers | **gekürzte** Bons – steht gelb über der Prüfung und im Bericht |

**Zu Hause (ab Adapter 1.2.2, r145, KC-DSFINVK-ZUHAUSE):** Die Tagesabschlüsse kommen über das Internet nach Hause, die einzelnen
Bons nicht. Liegen für den Zeitraum Abschlüsse, aber keine (oder zu wenige) Bons vor, steht ganz oben rot: „Hier liegen für diesen
Zeitraum keine Bons vor – bitte am Stand-PC exportieren“ bzw. „Hier fehlen Bons, die nur am Stand-PC liegen“, mit den Schritten
(Mini-PC einschalten, `KC_Manager_Start.cmd`, dort exportieren; Notlösung „Verkäufe abholen“). Derselbe Satz steht in der Rückfrage
beim Speichern. Am Ergebnis und an der ZIP ändert sich nichts. Nicht in der Schulung.

Tagesabschlüsse, Artikelstamm, Trinkgeld und Entnahmen kommen aus dem PC-Manager. Es wird nichts geschrieben – weder
in den Dienst noch in den Speicher.

## Ergebnis der Datenprüfung (Stand der Kasse am 18.12.2026)

Der Export ist formal richtig aufgebaut, aber **inhaltlich nicht vollständig**. Das liegt an den Daten, nicht am Export:

| Befund | Stufe | Ursache | Abhilfe |
|---|---|---|---|
| `TSE-FEHLT` | Fehler | Vorgänge ohne TSE-Signatur. Ohne TSE sind das alle; mit TSE nur die, deren Signatur fehlt (TSE nicht erreichbar, Signatur noch nicht angekommen, oder Vorgangsart wird an der Kasse noch nicht signiert) | TSE in Betrieb nehmen; siehe „TSE-Anschluss“ |
| `TSE-STAMMDATEN-FEHLEN` | Fehler | Zu einer TSE-Seriennummer fehlen Angaben für `tse.csv` (Algorithmus, Zeitformat, Kodierung, öffentlicher Schlüssel, Zertifikat) | Der TSE-Dienst am Mini-PC muss sie mitliefern |
| `STEUERSATZ-AUS-STAMMDATEN` | Warnung | Bons von vor r122 tragen keinen Steuersatz. Der Export nimmt dafür den heutigen Artikelstamm | Ab r122 schreibt die Kasse den Steuersatz in die Bonzeile (`KC-KASSE-STEUERSATZ-AM-BON`); alte Bons bleiben, wie sie sind |
| `STEUERSATZ-UNBEKANNT` | Fehler | Artikel nicht (mehr) im Artikelstamm, Paket/Rabatt über verschiedene Steuersätze | wie oben. Trinkgeld löst den Befund seit Kern 1.3.2 nicht mehr aus (`TrinkgeldAN`, Schlüssel 5, siehe unten) |
| `BELEG-OHNE-ABSCHLUSS` | Fehler | Bons nach dem letzten Tagesabschluss | Tagesabschluss machen |
| `BON-NR-DOPPELT` | Fehler | Dieselbe Bonnummer kommt bei derselben Kasse mehrfach vor (ab Kern 1.4.4). Ursache meist ein Ersatz-Tablet vor r144 oder eine zurückgespielte ältere Sicherung | Klären, welche Bons es sind, und in der Verfahrensdokumentation erläutern. Der Export ändert keine Nummer |
| `ABSCHLUSS-ANZAHL` | Fehler | Der PC-Manager hat weniger/mehr Bons, als der Abschluss nennt | „Verkäufe abholen“, Stand-PC prüfen |
| `UNTERNEHMEN-UNVOLLSTAENDIG` | Fehler | Name, Anschrift oder Steuernummer fehlen | Einstellungen |
| `BON-GEKUERZT` | Warnung | Bons über 7,5 KB meldet die Kasse nur „schlank“; zu Hause gibt es nur den gekürzten Speicher | am Stand-PC exportieren |
| `BON-OHNE-EINZELBETRAG` | Warnung | schlanker Bon ohne Pfand/Zeilenbetrag – der Rest steht als eigene Position | – |
| `NUR-ALS-SUMME` | Warnung | Abschluss von vor r205: Wechselgeld-Einlagen und Gutschein-Verkäufe gibt es nur als Summe, nicht als Vorgang | bleibt so; ab r205 meldet die Kasse jeden Vorgang |
| `EINZELBUCHUNG-ABWEICHUNG` | Fehler | Anzahl oder Summe der einzelnen Vorgänge passt nicht zum Tagesabschluss | am Stand-PC exportieren, Meldungen der Kasse abwarten |
| `EINORDNUNG-OFFEN` | Warnung | Steuerliche Einordnung von Gutscheinverkauf und Wechselgeld-Einlage ist nicht bestätigt | Steuerberater |
| `Z-NR` | Hinweis | Die Kasse führt keine Abschluss-Nummer; der Export zählt je Kasse durch | Kasse: Nummer im Abschluss führen |
| `TRAINING` | Hinweis | Übungsbons bleiben auf der Kasse (DSFinV-K: `AVTraining`) | – |

Grundsatz: **Es wird nichts erfunden.** Nicht bestimmbarer Steuersatz = Umsatzsteuerschlüssel 7
(„UmsatzsteuerNichtErmittelbar“) und `KEINE_UST_ZUORDNUNG = 1` – genau dafür sieht die DSFinV-K diesen Schlüssel vor.
Keine TSE = leere `tse.csv`, und `transactions_tse.csv` nennt je Vorgang den Grund; es gibt keine Platzhalter-Signatur.

## Steuersatz am Bon (seit r122, `KC-KASSE-STEUERSATZ-AM-BON`)

Die Kasse schreibt beim Verkauf den Steuersatz des Artikels in die Bonzeile (Feld `taxRate`, in Prozent) – auch bei
Reklamation und Storno (Storno übernimmt die Zeile des ursprünglichen Bons) und im schlanken Bon für den PC-Manager.
Der Export nimmt dann diesen Wert und fragt den Artikelstamm nicht mehr.

- Ist am Artikel kein Steuersatz hinterlegt (z. B. „Divers“), bleibt das Feld weg; der Export meldet das wie bisher als
  `STEUERSATZ-UNBEKANNT`. Es wird nichts geraten.
- Pakete: Jeder Bestandteil trägt seinen Satz; die Zeile nur, wenn alle gleich sind.
- Rabatt- und Gutscheinzeilen bekommen keinen Satz.
- Pfand folgt der Ware: Das automatische Pfand einer Zeile bekommt den Steuersatz der Ware (Glühwein 19 % → Glaspfand 19 %,
  Speise 7 % → Geschirrpfand 7 %; bei Paketen den Satz des Bestandteils). Einzeln gebuchtes Pfand und die Pfandrückgabe sind
  eigene Artikel und tragen den Satz, der an diesem Artikel hinterlegt ist. Die steuerliche Zuordnung bitte vom Steuerberater
  bestätigen lassen.
- Bons von vor r122 werden nicht nachträglich geändert.

## TSE-Anschluss (vorbereitet seit r121)

Der Weg ist durchgehend gebaut und getestet, es ist kein Umbau am Export mehr nötig:

1. Die Kasse lässt den Verkauf vom TSE-Dienst am Mini-PC signieren (`pos/kc-tse-relay.js`, Schalter „TSE-Relay aktiv“).
2. Ab Relay 0.2.0 meldet die Kasse jede Signatur über den sicheren Meldeweg (derselbe wie für Bons) an den
   Manager-Dienst: Datensätze `kcArt: "tse"` (je Vorgang) und `kcArt: "tse-stamm"` (je TSE-Seriennummer).
   Ist der Schalter aus, wird nichts gemeldet. Das Passwort des Mini-PC wird nie gemeldet.
3. Der Export liest diese Datensätze aus `/verkaeufe-abholen`, füllt `transactions_tse.csv` (TSE_ID, TSE_TANR,
   Start, Ende, Vorgangsart, Signaturzähler, Signatur, Vorgangsdaten) und `tse.csv` (Seriennummer, Algorithmus,
   Zeitformat, Kodierung, öffentlicher Schlüssel, Zertifikat) und zählt `TSE-FEHLT` nur noch für unsignierte Vorgänge.

Was dafür noch außerhalb des Exports fehlt (jeweils als Befund sichtbar, solange es fehlt):

- Der Mini-PC-Dienst muss zusätzlich zur Signatur liefern: `tseStartzeit`, `tseEndzeit`, `vorgangsdaten` und einmalig
  die Stammdaten `tse: { signaturAlgorithmus, zeitformat, vorgangsdatenKodierung, publicKey, zertifikat, zertifikat2 }`
  (siehe `TSE_RELAY_KASSE_ENTWICKLUNG.md`). Ohne `tseStartzeit`/`tseEndzeit` stehen die Zeiten der Kasse in der Datei.
- Ab r170 stößt die Kasse die Signatur auch für Storno, Reklamation, Trinkgeld und Entnahme an. Sind alle Steuersätze bekannt, schickt sie die Vorgangsdaten (processData, Anhang I) aus diesem Kern mit (`vorgangsdaten()`). Geprüft mit einem Nachbau, nicht mit einer echten TSE.
- Signaturen liegen nur am Stand-PC (Manager-Dienst) vor, nicht im gekürzten Speicher zu Hause.

## Zuordnung (Annahmen – bitte steuerlich prüfen lassen)

| Kasse | DSFinV-K |
|---|---|
| Verkauf | `Beleg`, Position `Umsatz` |
| Pfand am Getränk / Pfandartikel | eigene Position `Pfand` |
| Pfand-/Glasrückgabe | `PfandRueckzahlung` |
| Rabatt (Bon oder Position) | eigene Position `Rabatt`; Steuerschlüssel der rabattierten Ware |
| Gutschein eingelöst | `MehrzweckgutscheinEinloesung` mit `GUTSCHEIN_NR`. Teilzahlung: Gutscheinzeile im Bon, Rest normal bezahlt. Vollzahlung (Zahlart `voucher`, ab r148 / Kern 1.4.6): eigene Zeile, Nummer aus `voucherCode` im Bon, keine Zahlung. Bons von vor r148 haben keine Nummer, `GUTSCHEIN_NR` bleibt dann leer. |
| Gutschein verkauft (ab r205) | eigener Vorgang `MehrzweckgutscheinKauf`, Schlüssel 5, mit `GUTSCHEIN_NR`; Storno mit negativem Betrag. Einordnung nicht bestätigt |
| Wechselgeld-Einlage (ab r205) | eigener Vorgang `Anfangsbestand` bzw. `Einzahlung` (Nachfüllung), Schlüssel 7. Einordnung nicht bestätigt |
| Auf Kundenkonto | Gegenposition `Forderungsentstehung`, Zahlart `Keine` |
| Personal / Helfer | `AVSachbezug`, Zahlart `Keine`, nicht im Kassenabschluss |
| Storno | negative Gegenbuchung mit Verweis in `references.csv` (`BON_STORNO` bleibt 0, wie für Gegenbuchungen vorgesehen) |
| Trinkgeld | eigener Vorgang `TrinkgeldAN` (Trinkgeld gehört den Mitgliedern, nicht dem Club), Schlüssel 5 „Nicht Steuerbar“ – seit 1.3.2 (r133); vorher `TrinkgeldAG`, Schlüssel 7 |
| Entnahme | eigener Vorgang `Auszahlung`, Schlüssel 7. Grund „Bank / Tresor“ (ab r170, Kern 1.5.0): `Geldtransit`, Schlüssel 5 |
| Reklamationsauszahlung mit eigenem Rückerstattungs-Bon | nur der Bon. Bis Kern 1.4.6 zählte das Protokoll dazu ein zweites Mal |
| Pfandspende | Rückgabe und `Einzahlung` im selben Bon, keine Zahlung |
| Steuersatz 19 % / 7 % / 0 % | Schlüssel 1 / 2 / 5 („Nicht Steuerbar“) |
| Zahlung bar | `Bar` in Höhe des Bonbetrags (nicht „gegeben“) |
| unbekannte Zahlart | `Unbar` mit dem Namen der Kasse, als Fehler gemeldet |

## Technik

- Spalten, Reihenfolge und Datentypen liest der Kern aus der **amtlichen `index.xml`** (unverändert eingebettet). Es gibt
  keine zweite Spaltenliste. In der mitgelieferten `index.xml` wird nur der Datenlieferant (Name, Ort) ergänzt.
- CSV: Semikolon, Text in Anführungszeichen, Dezimalkomma, CRLF, UTF-8, Kopfzeile – wie in der `index.xml` beschrieben.
- Jeder Bon gehört zu genau einem Tagesabschluss derselben Kasse (Zeitfenster des Abschlusses).
- ZIP ohne Fremdbibliothek (unkomprimiert, mit Prüfsumme). Keine neue Abhängigkeit, keine Kosten, kein Netz.
- Gleiche Eingabe ergibt Byte für Byte dieselbe Ausgabe.

## Grenzen

- Kein Ersatz für die steuerliche Beurteilung; die Zuordnung oben ist eine Annahme.
- Kasse unverändert bis auf das Feld „Steuernummer“: kein Eingriff in Verkauf, Bon oder Prüfsummen.
- Schulungs-PC-Manager: Export zum Üben mit den Übungsdaten (seit `kc-dsfinvk-export.js` 1.2.0, KC-DSFINVK-SCHULUNG). Die Datei heißt `SCHULUNG_…` und ist nicht für das Finanzamt bestimmt; Schulungsdaten sind keine Kassendaten.
- `KASSE_SW_VERSION` in `cashregister.csv` ist ab Kern 1.4.6 der Programmstand der Kasse, mit dem die Bons des Abschlusses gebucht wurden (`kasseBuild` am Bon, ab r166, KC-KASSE-BON-BUILD). Mehrere Stände an einem Tag stehen alle da, gekürzt auf 50 Zeichen. Bons von vor r166 und Abschlüsse ohne Bons: „unbekannt“, für Bons mit Hinweis `KASSENSTAND-UNBEKANNT` im Prüfbericht. Der Stand des PC-Managers beim Export steht nur noch im Prüfbericht.
- Fremdwährung, Agenturgeschäft, Terminals (`slaves.csv`, `pa.csv`) kommen bei dieser Kasse nicht vor – die Dateien
  sind vorhanden und leer.

## Tests

- `tests/dsfinvk-export.test.cjs` – 82 Prüfungen: amtliche Spalten, jede Vorgangsart, Summen je Bon und Abschluss,
  Prüfbericht, ZIP, Einbindung, Steuernummer in PC-Manager und Kasse (auch Schulung).
- `tests/dsfinvk-export-browser.test.cjs` – 22 Prüfungen im echten PC-Manager: Einstellungen speichern, Prüfung mit und
  ohne Manager-Dienst, ZIP-Inhalt.
- Beispieldaten (erfunden): `tests/fixtures/dsfinvk-beispiel.js`. Beide Tests laufen im Workflow `kassen-marktbetrieb`.

## Definition of Done

- [x] Feature-ID, Beschreibung, Tests in CI
- [x] 20 Dateien nach amtlicher Vorgabe, `index.xml`, DTD, Prüfbericht im ZIP
- [x] Fehlendes wird gemeldet, nie ergänzt; unbekannt ist nie „in Ordnung“
- [x] Steuernummer im PC-Manager und in den verdeckten Stammdaten der Kasse
- [x] Programmstand r121, Rechner neu gebaut, Versionsstand-Test grün
- [x] TSE-Signaturen: Kasse meldet sie zum PC-Manager, Export übernimmt sie (getestet mit nachgebautem Dienst)
- [ ] Sichtprüfung am Stand-PC mit echten Daten
- [ ] Einlesen in ein Prüfprogramm (z. B. IDEA) – offen
- [ ] Steuerliche Prüfung der Zuordnung – offen
- [x] Steuersatz am Bon (r122)
- [x] Folgeschritte an der Kasse: Einlagen/Gutschein-Verkauf als Vorgang (r205), Storno/Reklamation/Trinkgeld/Entnahme signieren (r170)
- [ ] TSE-Probelauf mit echter TSE und echtem Mini-PC-Dienst – offen
