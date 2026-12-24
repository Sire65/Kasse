# Elfte Prüfung – Kasse und PC-Manager (24.12.2026)

Geprüft wurde der Stand r179 auf `main`. Korrigiert wurde mit r180.
Dieses Repo ist öffentlich: keine Namen, Schlüssel, Beträge oder Mitgliederdaten.

## Was geprüft wurde

- Alle 364 Testdateien (`tests/*.test.cjs`): grün.
- Rund 2.000 zufällige Bons an der Kasse (alle drei Pfandregeln, Rabatte, Happy Hour, Kombi, halbe Portion, Gutschein, Rückgeld):
  keine Abweichung. 18 Tagesabschlüsse gegen eigene Nachrechnung: gleich.
- 221 Reklamationsrunden: nie mehr erstattet als bezahlt. Storno nach Reklamation 173-mal versucht, 173-mal abgelehnt.
- Alle Bons durch Import-Kern und Finanzamt-Export: nichts doppelt, nichts verloren; ein Cent-Unterschied im Export (siehe unten).
- PC-Manager im Browser: alle 45 Menüseiten, Stammdaten mit ungewöhnlichen Eingaben, Sicherung, Import, Auswertung, Rechte.
  Die Auswertung stimmt cent-genau mit eigener Rechnung überein.

Ergebnis: kein Rechenfehler bei Bons. Ein schwerer Fehler im PC-Manager (eingeschleustes HTML aus einer Kassendatei), dazu mittlere
und kleine. Ein Befund war eine Lücke in einer Korrektur von r179 (Warengruppe umbenennen, „zusätzlich in“).

## Kasse – behoben mit r180

| Fehler | Korrektur | Kennung |
|---|---|---|
| Uhr zurückgestellt: Gutscheinverkäufe und Spenden eines schon abgeschlossenen Zeitraums zählten im nächsten Abschluss noch einmal (Soll zu hoch). | Jeder Abschluss merkt sich uhrunabhängig auch Gutscheinverkäufe, Gutschein-Stornos und Spenden. | KC-ABSCHLUSS-UHR-GUTSCHEIN |
| Nach dem Öffnen der Schulungskasse buchte die echte Kasse im selben Browser Übungsbons (gemeinsamer Speicher). | Die Schulungskasse merkt sich, was vorher galt; die echte Kasse stellt es beim Start wieder her (Schulungs-Modul 0.1.3). Ein Schulungstablet über `?schulung=1` bleibt eines. | KC-SCHULUNG-NICHT-ERBEN |
| Helfer-/Personal-Bon mit Pfand-Rückgabe: Wert der Verpflegung zu niedrig, Pfand als zurückgenommen gezählt, obwohl nichts ausgezahlt wurde. | Eine Pfand-Rückgabe im Bon sperrt die Gratis-Buchung (Klartext), wie die Erstattungszeile. | KC-PFANDRUECKGABE-NICHT-GRATIS |
| Wechselte die Pfandregel bei offenem Bon auf „manuell“, zählte der X-Bericht Pfand, das der Bon nicht berechnet hat. | Der X-Bericht richtet sich nach der Pfandregel am Bon. | KC-XBERICHT-PFANDREGEL-AM-BON |
| Artikel aus dem Stamm gelöscht, während er im offenen Bon lag: Zeile ohne Steuersatz. | Die Zeile behält den Satz vom Erfassen. | KC-STEUERSATZ-BEIM-ERFASSEN |
| Schnellmenge ohne Obergrenze. | Höchstens 999, wie bei „Andere Menge“. | KC-KASSE-MENGE-GANZ |
| Beschädigter Stammdaten-Eintrag im Speicher des Tablets: die Kasse startete nicht. | Sie startet mit den Standardwerten dieses Eintrags, hebt den beschädigten Inhalt auf und meldet es deutlich. | KC-SPEICHER-BESCHAEDIGT |
| Finanzamt-Export: bei Kombi mit Bon-Rabatt lag in einem Fall ein Cent anders zwischen 19 % und 7 % als an Kasse und PC-Manager. | Der Export übernimmt die Aufteilung des MwSt-Kerns (Export-Kern 1.5.3). | – |

## PC-Manager – behoben mit r180

- **Eingeschleustes HTML:** Felder aus importierten Kassendateien (Kassenname, Kassen-Kennung, Bonnummer beim Trinkgeld, Menge bei
  Reklamation, Ablehnungsgrund, Angaben in der Abschlussliste) werden nur noch als Text bzw. Zahl ausgegeben.
- Warengruppe umbenennen oder löschen beachtet jetzt „zusätzlich in“ (das richtige Feld).
- „Speisen“ und „Getränke“ umbenennen: die halben Portionen bleiben (erkannt auch an der Gruppennummer).
- „Pfand“ lässt sich nicht mehr umbenennen oder löschen (wird vom Programm gebraucht).
- „＋ Neu“ beim Artikel leert alle Felder.
- Artikelnummer ändern: kein Duplikat mehr nach dem Neuladen; Preishistorie und Kombi-Bestandteile ziehen mit. Die Nummern der drei
  Pfandrückgabe-Artikel sind fest.
- Happy Hour (Modul 0.1.4): „+ Tag hinzufügen“ und „Zeile entfernen“ ändern nur das Formular; gespeichert wird erst mit „Speichern“
  und mit Prüfung. Abgelehnt werden jetzt auch: ungültige Zeiten bei ausgeschalteter Happy Hour, zwei Ausnahmen für denselben Tag,
  Ausnahmetag ohne Angaben.
- Zwei geplante Preisänderungen zum selben Zeitpunkt: die später eingegebene ersetzt die frühere. „Alter Preis“ zeigt beim
  Wirksamwerden den dann geltenden Vorpreis.
- Core-Katalog „Zuordnungen exportieren“ erzeugt wieder eine Datei.
- Meldungen: Fehlschlag beim Versand der Abschlüsse, leerer oder beschädigter Money-Butler-Code, „Paket prüfen“ ohne Datei und
  „Ist-Zeiten übernehmen“ ohne Daten erscheinen als Warnung. „Neu laden“ gilt nicht mehr als „Eintrag angelegt“.
- Sicherung zurückspielen: erst alles prüfen, dann übernehmen; deutsche Fehlermeldung; leere Datei wird abgelehnt.
  Kombi-Pakete sind jetzt Teil der Vollsicherung (ältere Sicherungen lassen vorhandene Pakete stehen).
- Importmeldung zählt nur neu übernommene Entnahmen. CSV-Kopfzeile ohne Sortierzeichen.
- Wird eine Nummer oder Bezeichnung beim Speichern angepasst, sagt die Meldung, wie sie jetzt lautet.
- Hinweis, wenn der Normalpreis unter den Happy-Hour-Preis fällt oder ein Kombi-Bestandteil stillgelegt wird.

## Nicht behoben

- Eine geplante Preisänderung lässt sich weiterhin nicht löschen (wäre eine neue Funktion).
- Die Schulungskasse zeigt im X-Bericht die echten Zahlen, wenn auf demselben Gerät auch echt kassiert wurde.
- Tablets, die vor r180 die Schulungskasse geöffnet hatten, einmal mit `pos/index.html?schulung=0` öffnen und den
  Trainingsmodus ausschalten.
- Menge 999 wird ohne Rückfrage angenommen. Bei vollem Speicher scheitert der Abschluss (Bons werden weiter gebucht).
- Wird die Gruppennummer von „Speisen“ oder „Getränke“ geändert, gehen die halben Portionen beim Umbenennen weiter verloren.
- Nummernänderung eines Artikels: Rezepte, Bestand, Lieferanten-Zuordnung und Kombis auf anderen Geräten ziehen nicht mit.
- Die Rückfrage beim Zurückspielen einer Sicherung nennt die Kombi-Pakete nicht.
- Einige Ablagen des PC-Managers fehlen in der Vollsicherung (Rezept-Beschaffung, Teilnahme, Nachrichten-Gruppen, Tagesprogramm,
  TV-Aufträge).
- Knöpfe ohne Meldung: „QR-Zugang sperren“ ohne Zugang, „Empfohlene Grundeinstellung“, „Standard wiederherstellen“,
  „Standardlogo verwenden“, „Code erstellen“.
- Personal- und Helfer-Bons stehen im Finanzamt-Export in `lines.csv`, aber nicht in `businesscases.csv` (steuerliche Frage).

## Nicht geprüft

Echtes Tablet und Druck, TSE, Update-Verfahren, zwei Kassen gleichzeitig im Netz, Betrieb über Mitternacht an der Kasse,
Rechte mit gesetzter Master-PIN, Zusammenspiel PC-Manager mit einer echten Kasse nach Umbenennen und Nummernänderung.

## Tests

`tests/pruefung-elf-kasse.test.cjs`, `tests/pruefung-elf-manager.test.cjs` – beide in `.github/workflows/kassen-marktbetrieb.yml`.
