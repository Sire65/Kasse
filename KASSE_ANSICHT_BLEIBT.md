# KC-KASSE-ANSICHT-BLEIBT – Ansicht bleibt nach dem Verkauf stehen

**Fund 16.12.2026 (beim Bau der Scanner-Lampe):** Auf einem frisch eingerichteten Gerät fiel die Kasse nach dem
ersten Verkauf ins alte Layout zurück. Die Lämpchen-Reihe (Gerät · Sicherung · Online · Scanner) verschwand, bis
die Kasse neu geladen wurde.

## Ursache
Der Ansicht-Umschalter (`kc-ansicht-umschalter.js`) schrieb die gewählte Ansicht nur in den gespeicherten Stand.
Die Kasse setzt die Layout-Klasse aber bei jedem Neuzeichnen (z. B. nach jedem Verkauf) aus ihrem Arbeitsspeicher
(`state.master.neuesLayout`). Dort stand auf einem frischen Gerät noch nichts – erst nach einem Neuladen.
Dasselbe galt, wenn man in einer Schicht die Ansicht wechselte: nach dem nächsten Verkauf galt wieder die alte.

## Korrektur
Der Umschalter setzt die Ansicht jetzt zusätzlich im Arbeitsspeicher der Kasse. Behoben an der Quelle, kein
Nachzieher an anderer Stelle. Gilt für Kasse und Schulungskasse.

## Dateien
- `pos|schulung/pos/kc-ansicht-umschalter.js` 0.1.2, Build `0.31.3.6-r109-ansicht-bleibt`
- Test: `tests/kasse-ansicht-bleibt.test.cjs` (frisches Gerät, Verkauf per Scan, Normal → Schmal → Normal)

## Definition of Done
- [x] Frisches Gerät: nach dem Verkauf weiter Ansicht „Normal“, Lämpchen-Reihe bleibt
- [x] „Schmal“ bleibt nach einem Verkauf „Schmal“; zurück auf „Normal“ bleibt „Normal“
- [x] Gegenprobe: ohne die Korrektur schlägt der Test fehl
- [x] Kasse und Schulungskasse, Buildkennungen erhöht, Rechner neu gebaut
