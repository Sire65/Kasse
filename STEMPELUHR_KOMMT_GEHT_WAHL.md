# Stempeluhr: Kommt/Geht-Wahl (Feature KC-TC-RICHTUNGSWAHL)

Stand: 06.12.2026 · Status: **DEV** · Kern `time-clock-core` 0.2.0 · Kasse `time-clock-pos` 0.5.0 (`stempel-v6`, CSS `build=4`)

## Befund
Am Markttag konnte sich ein Mitglied nicht einbuchen: Nach dem Scan stand „geht – angemeldet seit 14:15“, und auf Kommen ließ sich nicht umstellen.
Ursache: Die Richtung ergab sich allein aus der **letzten** Buchung. Ein vergessenes Gehen (z. B. vom Vortag) sperrte die Person dauerhaft auf „Gehen“, und der Kern lehnte ein zweites Kommen ab.

## Lösung
- Nach dem Scan zwei große Knöpfe: **grün „Kommt“**, **rot „Geht“**. Der plausibelste ist vorgewählt und **pulsiert**. Ein Tipp auf den anderen schaltet um, und das Pulsieren endet.
- Vorschlag (`KCTimeClockCore.plausibleState`):
  | Lage | Vorschlag |
  |---|---|
  | kein offenes Kommen | Kommt |
  | offenes Kommen von heute, jünger als 16 h | Geht |
  | offenes Kommen vom Vortag oder älter als 16 h | Kommt |
  | Kommen vor < 5 Min. | Geht, **ohne** Pulsieren, Hinweis „doppelt gescannt?“ |

  Die 16 h sind über `config.staleAfterHours` einstellbar.
- Bei einer Wahl gegen die Reihenfolge wird **nichts erfunden**: Es gibt keine automatische Gehen- oder Kommen-Zeit. Die Buchung trägt `sequenceGap` (`gehen_fehlt` / `kommen_fehlt`) und `gapAfterId`. Wer bewusst gegen den Vorschlag bucht, bekommt zusätzlich `suggestedKind`. Der PC-Manager (`dienstplanZeilen`) führt solche Fälle wie bisher als „nur_kommen“ / „nur_gehen“ und exportiert sie als Nacharbeit für den Istplan.
- Der Hinweis unter den Knöpfen sagt **vor** dem Buchen, was markiert wird. Bei „Geht“ auf ein Kommen vom Vortag kommt eine Warnung mit der entstehenden Schichtlänge.
- Barrierearm: Die Richtung steht als Text auf den Knöpfen (`role="radio"`, `aria-checked`). Bei „Bewegung reduzieren“ gibt es statt des Pulsierens einen Rahmen.
- Der Kern bleibt abwärtskompatibel: Ohne `allowSequenceGap: true` gilt die alte Reihenfolge-Regel unverändert.

## Definition of Done
- [x] Kern-Unit-Test und Browsertest bei 390 px: `tests/time-clock-richtungswahl.test.cjs` (im Workflow `kassen-marktbetrieb.yml`)
- [x] Bestehende Stempeluhr-Tests grün (Versionsangaben angepasst)
- [x] Kasse, Schulung und Bilderrechner gleich (`node tools/rechner-bauen.cjs`), Offline-Listen mit neuen Fassungen
- [ ] Sichtprüfung am Tablet vor dem nächsten Markttag
