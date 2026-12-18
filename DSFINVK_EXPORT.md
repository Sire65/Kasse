# Finanzamt-Export (DSFinV-K) im PC-Manager

Feature-ID: **KC-PCM-DSFINVK** · Stand 18.12.2026 · Programmstand r119 (`0.31.3.6-r119-dsfinvk`)
Kern `cores/dsfinvk-export-core/dsfinvk-export-core.js` 1.0.0 · amtliche Vorgabe `dsfinvk-vorgabe-2-4.js` (DSFinV-K 2.4) ·
PC-Manager `kc-dsfinvk-export.js` 1.0.0 · Status: **DEV** – nicht steuerlich geprüft, keine Aussage zur Ordnungsmäßigkeit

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

Tagesabschlüsse, Artikelstamm, Trinkgeld und Entnahmen kommen aus dem PC-Manager. Es wird nichts geschrieben – weder
in den Dienst noch in den Speicher.

## Ergebnis der Datenprüfung (Stand der Kasse am 18.12.2026)

Der Export ist formal richtig aufgebaut, aber **inhaltlich nicht vollständig**. Das liegt an den Daten, nicht am Export:

| Befund | Stufe | Ursache | Abhilfe |
|---|---|---|---|
| `TSE-FEHLT` | Fehler | Die Kasse läuft ohne TSE. Das TSE-Relay ist ein Entwicklungsstand (Schalter aus), Signaturen lägen nur auf dem Tablet | TSE in Betrieb nehmen und Signaturen zum PC-Manager melden |
| `STEUERSATZ-AUS-STAMMDATEN` | Warnung | Der Steuersatz steht am Artikel, aber **nicht am Bon**. Der Export nimmt den heutigen Artikelstamm | Kasse: Steuersatz in die Bonzeile schreiben |
| `STEUERSATZ-UNBEKANNT` | Fehler | Artikel nicht (mehr) im Artikelstamm, Paket/Rabatt über verschiedene Steuersätze, Trinkgeld | wie oben; Trinkgeld steuerlich festlegen |
| `BELEG-OHNE-ABSCHLUSS` | Fehler | Bons nach dem letzten Tagesabschluss | Tagesabschluss machen |
| `ABSCHLUSS-ANZAHL` | Fehler | Der PC-Manager hat weniger/mehr Bons, als der Abschluss nennt | „Verkäufe abholen“, Stand-PC prüfen |
| `UNTERNEHMEN-UNVOLLSTAENDIG` | Fehler | Name, Anschrift oder Steuernummer fehlen | Einstellungen |
| `BON-GEKUERZT` | Warnung | Bons über 7,5 KB meldet die Kasse nur „schlank“; zu Hause gibt es nur den gekürzten Speicher | am Stand-PC exportieren |
| `BON-OHNE-EINZELBETRAG` | Warnung | schlanker Bon ohne Pfand/Zeilenbetrag – der Rest steht als eigene Position | – |
| `NUR-ALS-SUMME` | Warnung | Wechselgeld-Einlagen und Gutschein-Verkäufe gibt es nur als Summe im Tagesabschluss, nicht als Vorgang | Kasse: als eigenen Vorgang melden |
| `Z-NR` | Hinweis | Die Kasse führt keine Abschluss-Nummer; der Export zählt je Kasse durch | Kasse: Nummer im Abschluss führen |
| `TRAINING` | Hinweis | Übungsbons bleiben auf der Kasse (DSFinV-K: `AVTraining`) | – |

Grundsatz: **Es wird nichts erfunden.** Nicht bestimmbarer Steuersatz = Umsatzsteuerschlüssel 7
(„UmsatzsteuerNichtErmittelbar“) und `KEINE_UST_ZUORDNUNG = 1` – genau dafür sieht die DSFinV-K diesen Schlüssel vor.
Keine TSE = leere `tse.csv`, und `transactions_tse.csv` nennt je Vorgang den Grund; es gibt keine Platzhalter-Signatur.

## Zuordnung (Annahmen – bitte steuerlich prüfen lassen)

| Kasse | DSFinV-K |
|---|---|
| Verkauf | `Beleg`, Position `Umsatz` |
| Pfand am Getränk / Pfandartikel | eigene Position `Pfand` |
| Pfand-/Glasrückgabe | `PfandRueckzahlung` |
| Rabatt (Bon oder Position) | eigene Position `Rabatt`; Steuerschlüssel der rabattierten Ware |
| Gutschein eingelöst | `MehrzweckgutscheinEinloesung` mit `GUTSCHEIN_NR` |
| Auf Kundenkonto | Gegenposition `Forderungsentstehung`, Zahlart `Keine` |
| Personal / Helfer | `AVSachbezug`, Zahlart `Keine`, nicht im Kassenabschluss |
| Storno | negative Gegenbuchung mit Verweis in `references.csv` (`BON_STORNO` bleibt 0, wie für Gegenbuchungen vorgesehen) |
| Trinkgeld | eigener Vorgang `TrinkgeldAG`, Schlüssel 7 |
| Entnahme | eigener Vorgang `Auszahlung` |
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
- Schulungs-PC-Manager: nur die Einstellungsfelder, kein Export (Schulungsdaten sind keine Kassendaten).
- Fremdwährung, Agenturgeschäft, Terminals (`slaves.csv`, `pa.csv`) kommen bei dieser Kasse nicht vor – die Dateien
  sind vorhanden und leer.

## Tests

- `tests/dsfinvk-export.test.cjs` – 68 Prüfungen: amtliche Spalten, jede Vorgangsart, Summen je Bon und Abschluss,
  Prüfbericht, ZIP, Einbindung, Steuernummer in PC-Manager und Kasse (auch Schulung).
- `tests/dsfinvk-export-browser.test.cjs` – 21 Prüfungen im echten PC-Manager: Einstellungen speichern, Prüfung mit und
  ohne Manager-Dienst, ZIP-Inhalt.
- Beispieldaten (erfunden): `tests/fixtures/dsfinvk-beispiel.js`. Beide Tests laufen im Workflow `kassen-marktbetrieb`.

## Definition of Done

- [x] Feature-ID, Beschreibung, Tests in CI
- [x] 20 Dateien nach amtlicher Vorgabe, `index.xml`, DTD, Prüfbericht im ZIP
- [x] Fehlendes wird gemeldet, nie ergänzt; unbekannt ist nie „in Ordnung“
- [x] Steuernummer im PC-Manager und in den verdeckten Stammdaten der Kasse
- [x] Programmstand r119, Rechner neu gebaut, Versionsstand-Test grün
- [ ] Sichtprüfung am Stand-PC mit echten Daten
- [ ] Einlesen in ein Prüfprogramm (z. B. IDEA) – offen
- [ ] Steuerliche Prüfung der Zuordnung – offen
- [ ] Folgeschritte an der Kasse: Steuersatz am Bon, TSE-Signaturen zum PC-Manager, Einlagen/Gutschein-Verkauf als Vorgang
