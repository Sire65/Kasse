# KC-KASSE-DIALOG-SCHLIESSEN – Fenster schließen immer

**Stand:** 16.12.2026 · Kasse und Schulungskasse · Baustein `pos/kc-dialog-schliessen.js` 1.0.0

## Befund
Im Fenster „Konten & Rechnungen“ ließ sich das × nicht drücken. Grund: Das Fenster enthält das
Pflichtfeld „Name *“. × und „Abbrechen“ sind technisch Absende-Knöpfe eines Formulars
(`<form method="dialog">`). Der Browser prüft vor dem Absenden die Pflichtfelder – ist eines leer,
bleibt das Fenster offen. Dasselbe betraf weitere Fenster mit Pflicht- oder Zahlenfeldern.

## Lösung
- Alle Schließen-/Abbrechen-Knöpfe (`value="close"`, `value="cancel"`, Klasse `icon-close`) in
  `pos/index.html` und `schulung/pos/index.html` tragen `formnovalidate`: Sie schließen ohne Prüfung
  und ohne zu speichern.
- Der Baustein `kc-dialog-schliessen.js` setzt dasselbe auch für Fenster, die erst später per
  Programm entstehen (beim Antippen, bevor der Browser prüft).
- Speichern-Knöpfe sind unverändert und prüfen die Pflichtfelder weiter.

## Test
`tests/kasse-dialog-schliessen.test.cjs` (im Ablauf „Kassen-Marktbetrieb“).

## Definition of Done
- × schließt „Konten & Rechnungen“ auch mit leerem Namen.
- Kein Schließen-Knopf ohne `formnovalidate`, kein Speichern-Knopf mit `formnovalidate`.
- Baustein im Offline-Speicher beider Kassen, Rechner neu gebaut.
