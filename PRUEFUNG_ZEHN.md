# Zehnte Prüfung – Kasse und PC-Manager (24.12.2026)

Geprüft wurde der Stand r178 auf `main`. Korrigiert wurde mit r179.
Dieses Repo ist öffentlich: keine Namen, Schlüssel, Beträge oder Mitgliederdaten.

## Was geprüft wurde

- Alle 362 Testdateien (`tests/*.test.cjs`): grün.
- Rund 1.500 zufällige Bons an der Kasse mit Rabatten, Gutscheinen, Kombis, halben Portionen und Reklamationen: keine Abweichung.
  Storno nach Reklamation 121-mal versucht, 121-mal abgelehnt.
- 270 Bons durch Import-Kern und Finanzamt-Export: Mehrwertsteuer und Bezug zum Original-Bon stimmen.
- PC-Manager im Browser: alle Menüpunkte, Meldungsleiste, Löschen, Vollsicherung und Wiederherstellung.

Ergebnis: kein schwerer Fehler, kein Rechenfehler, nichts durch r178 neu eingebaut. Alle Befunde gab es schon vorher;
zwei davon waren Lücken in Korrekturen von r178.

## Kasse – behoben mit r179

| Fehler | Korrektur | Kennung |
|---|---|---|
| Ein Bon mit Erstattungszeile und Ware ließ sich als Personal- oder Helfer-Bon buchen. Die Erstattung fehlte dann in Barbestand und Mehrwertsteuer, galt aber als reklamiert. | Solange eine Erstattungszeile im Bon liegt, ist die Gratis-Buchung gesperrt (Klartext). | KC-ERSTATTUNG-NICHT-GRATIS |
| Eine Kombi mit ausgeschaltetem (nicht gelöschtem) Bestandteil wurde weiter verkauft. | Auch ein ausgeschalteter Bestandteil zählt als nicht im Sortiment. | KC-KOMBI-NUR-VOLLSTAENDIG |
| Wurde von einer cent-geteilten Erstattung eine Teilzeile gelöscht, ergab der Rest später einen Cent zu viel. | Der Betrag ist auf das begrenzt, was nach den schon erstatteten Cent noch offen ist. | KC-REKLAMATION-NIE-MEHR-ALS-BEZAHLT |
| Erstattungs-Bon über mehr als sechs Original-Bons: der siebte fehlte im Bezug des Exports. | Höchstens sechs verschiedene Bons je Erstattungs-Bon, sonst Klartext. | KC-REKLAMATION-BEZUG-AM-BON |
| Reklamationsfenster träge bei mehreren Tausend Bons. | Die Bon-Liste wird je Durchlauf nur einmal geholt (Reklamation 0.4.2). | – |

## PC-Manager – behoben mit r179

- Formularpreis wurde weiter überschrieben, wenn eine fällige Preisänderung den Preis schon hatte und deshalb „geplant“ blieb.
  Jeder fällige Eintrag gilt jetzt nach dem Start als angewendet. Eine rückdatierte Änderung setzt den Preis nicht mehr,
  wenn es schon eine jüngere gültige gibt.
- Der Reiter „Core-Katalog“ blieb leer nach „Verwaltung“, „Live-Monitor“, „Fernverkehr“ oder „Datenbank“. Behoben an der Quelle:
  Die Hauptverwalter-Regel wird bei jedem Klick auf den Menüknopf neu angewendet.
- Warengruppe umbenennen: Die Artikel ziehen mit (auch „zusätzlich in“). Vorher war ihr Feld „Warengruppe“ leer und die Gruppe
  ließ sich trotz Artikeln löschen.
- Doppelte Nummer oder Bezeichnung einer Warengruppe wird abgelehnt.
- Happy-Hour-Zeitplan: Ungespeicherte Eingaben überstehen das Neuzeichnen alle 30 Sekunden (Modul 0.1.3).
- Meldungen: „Neu“ → „Löschen“ meldet „nichts gelöscht“; Hinweise wie „Zuerst …“, „… zu groß“, „… blockiert“ erscheinen als
  Warnung; „Als Bild speichern“ und ähnliche Knöpfe melden keine gespeicherten Änderungen mehr.

## Nicht geprüft

Echter Tagesabschluss (nur X-Bericht), Schulungskasse im Browser außerhalb der Tests, echtes Tablet und Druck, TSE,
Update-Verfahren, zwei Kassen gleichzeitig.

## Aufgefallen, nicht geändert

- Mehrere Tests benutzen denselben festen Port (47502). Auf dem Prüfrechner stoßen sie gelegentlich zusammen; eine Wiederholung
  läuft dann grün. Am Programm liegt es nicht.
- Eine Reklamations-Auszahlung lässt sich über „ALS SPENDE“ buchen; die Zahlen stimmen, im X-Bericht steht sie unter
  „aus Pfand behalten“.

## Tests

`tests/pruefung-zehn-kasse.test.cjs`, `tests/pruefung-zehn-manager.test.cjs` – beide in `.github/workflows/kassen-marktbetrieb.yml`.
