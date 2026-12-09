# Stempeluhr: Rad = Buchung, Dienstzeit per Knopf

Feature-IDs: **KC-TC-RAD-GLEICH-BUCHUNG**, **KC-TC-PLANZEIT** · 09.12.2026 · Kasse `time-clock-pos.js?build=stempel-v9`, `time-clock-pos.css?build=5`
Ersetzt PR #131 (der die Dienstzeit automatisch einstellte und nicht mehr zur Kommt/Geht-Wahl passte).

## Befund (04.12.2026)
Scan um 11:01 – das Rad zeigte 11:00, gebucht wurde 11:01, solange niemand das Rad bewegte. Rad und Buchungsknopf zeigten verschiedene Zeiten.

## Was jetzt gilt
1. **Gebucht wird, was das Rad zeigt.** Das Rad steht auf dem nächsten 5-Minuten-Wert, aber **nie später als der Scan**
   (Regel vom 31.08.: keine Zeit vorschlagen, die noch nicht war). Beispiele: 11:01:30 → 11:00, 10:58:30 → 10:55, 14:15 → 14:15.
   Abstand höchstens 4:59 Min. → kein Korrekturgrund. Die echte Scanzeit bleibt als `recordedAt` erhalten.
2. **Knopf „Auf Dienstbeginn 11:00 setzen“ / „Auf Dienstende 20:00 setzen“** – nur auf Wunsch, **nie automatisch**.
   Ein zweiter Tipp nimmt es zurück. Umschalten Kommt/Geht nimmt die Planzeit ebenfalls zurück.
   Korrekturgrund wird automatisch gesetzt: „Auf die geplante Dienstzeit gesetzt (erfasst 10:50).“ Wer das Rad selbst um mehr als 5 Minuten verstellt, bekommt wie seit #163 „Von Hand auf … gestellt (erfasst …)“.
   Der Knopf erscheint nur, wenn **alles** zutrifft:
   - manuelle Zeit an dieser Kasse erlaubt (`allowManualTime`),
   - die Person hat ein Bedienerprofil (Pseudonym) und **kein anderes Mitglied** hat dasselbe Pseudonym,
   - im Dienstplan der Kasse (`KCDienstplanKasse`, vorhandener Abruf über den Companion) steht heute eine Schicht mit diesem Pseudonym,
   - Dienstbeginn bzw. -ende liegt höchstens **30 Minuten** vom Scan entfernt.

## Auswertungen
Unverändert: gebucht wird wie bisher `effectiveAt` (gewählte Zeit) und `recordedAt` (Scan). Abweichungen über 5 Minuten tragen
wie bisher einen Korrekturgrund und sind im PC-Manager sichtbar.

## Definition of Done
- [x] Browsertest `tests/time-clock-planzeit.test.cjs` (25 Prüfungen, Kasse und Schulung), im Workflow `kassen-marktbetrieb.yml`
- [x] Bestehende Stempeluhr-Tests grün (Versionsangaben angepasst)
- [x] Kasse, Schulung und Bilderrechner gleich (`node tools/rechner-bauen.cjs`)
- [ ] Sichtprüfung am Tablet
