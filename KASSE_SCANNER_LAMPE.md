# KC-KASSE-SCANNER-LAMPE – Scanner als vierte Lampe

**Wunsch Betreiber 16.12.2026:** Der blasse Kamera-Knopf für den Scanner war auf dem dunklen Kopf kaum zu sehen
(„ist der Knopf weg?“). Eine weitere Lampe nimmt weniger Platz weg und ist besser zu erkennen.

## Was sich ändert
- Die Lämpchen-Reihe im Kopf hat eine vierte Lampe: **Gerät · Sicherung · Online · Scanner**.
  - **Grün:** Scanner bereit (Scan in den letzten 30 Minuten).
  - **Gelb:** Ein Scan käme gerade nicht im Bon an (Eingabefeld offen oder Kasse hat keinen Fokus).
  - **Grau:** unbekannt – seit 30 Minuten kein Scan (Scanner aus oder eingeschlafen). Grau heißt nicht „in Ordnung“.
  - Unteres Lämpchen blitzt kurz grün bei jedem erkannten Scan.
- **Antippen** der Lampe öffnet wie bisher den Scanner-Test (Test-Scan kommt nicht in den Bon).
- Der Kamera-Knopf neben der Kochmütze entfällt dort, wo es die Lämpchen-Reihe gibt. In der Ansicht „Schmal“
  (altes Layout, ohne Lämpchen-Reihe) bleibt er wie bisher.
- Kleine Kopfzeile: der Block rechts ist 40 px breiter (so viel, wie der Kamera-Knopf vorher brauchte), damit
  alle vier Lampen in eine Reihe passen; LEISTE und Ausgang sind entsprechend etwas breiter.
- Die Lampe nimmt bewusst keinen Tastatur-Fokus an: ein Scanner schickt „Enter“ an das fokussierte Element –
  sonst würde ein Scan den Test öffnen und verloren gehen.

## Nicht geändert
- Scan-Erkennung, Test-Fenster und Grenzwerte (kc-scanner-status.js) sind unverändert.
- Schulungskasse: sie hat keine Scanner-Anzeige (das Modul wird dort nicht geladen) – dort gibt es weiterhin
  drei Lampen. Nur die breitere kleine Kopfzeile gilt auch dort.

## Dateien
- `pos/kc-scanner-status.js` 1.3.0 (Lampe), `pos|schulung/pos/kc-kopf-klein.js` 1.0.1 (Breite),
  Build `0.31.3.6-r108-scanner-lampe`.
- Test: `tests/scanner-status.test.cjs` (22 Prüfungen, läuft im Ablauf „Kassen-Marktbetrieb“).

## Definition of Done
- [x] Vierte Lampe hinter Gerät, Sicherung, Online; Kamera-Knopf dort weg
- [x] Grau/Gelb/Grün passend zum Zustand; unbekannt nie grün
- [x] Antippen öffnet den Test; Test-Scan nicht im Bon; normaler Scan im Bon; Bezahl-QR schließt ab
- [x] Kein Tastatur-Fokus auf der Lampe
- [x] Kleine Kopfzeile: alle Lämpchen vollständig sichtbar, Lampe antippbar
- [x] Altes Layout: Kamera-Knopf unverändert
- [x] Buildkennungen in Seite und Zwischenspeicher erhöht, Rechner neu gebaut
