# Stempeluhr: Kommt/Geht-Wahl (Feature KC-TC-RICHTUNGSWAHL)

Stand: 09.12.2026 · Status: **DEV** · Kern `time-clock-core` 0.2.0 · Kasse `time-clock-pos` 0.5.2 (`stempel-v8`, CSS `build=4`)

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

## Nachtrag 06.12.2026: Uhrzeit zurückdrehen
Befund: Um 20:35 sollte 20:30 gebucht werden. Das Zurückdrehen am Rad wurde abgelehnt, nur 20:35 ließ sich buchen (5 Minuten zu viel).
Ursache: Die Kasse rundete die Abweichung auf ganze Minuten (20:35:20 → 20:30 = „5 Min., kein Grund“), der Kern rechnet exakt (5,33 Min. → Korrekturgrund Pflicht) und lehnte ab.
Lösung: Die Kasse rechnet jetzt exakt wie der Kern. Der Korrekturgrund wird automatisch gesetzt, der echte Scanzeitpunkt bleibt als `recordedAt` erhalten. Test: `tests/time-clock-zurueckdrehen.test.cjs`.

## Definition of Done
- [x] Kern-Unit-Test und Browsertest bei 390 px: `tests/time-clock-richtungswahl.test.cjs` (im Workflow `kassen-marktbetrieb.yml`)
- [x] Bestehende Stempeluhr-Tests grün (Versionsangaben angepasst)
- [x] Kasse, Schulung und Bilderrechner gleich (`node tools/rechner-bauen.cjs`), Offline-Listen mit neuen Fassungen
- [ ] Sichtprüfung am Tablet vor dem nächsten Markttag

## Vermerk bei verstellter Uhrzeit (KC-TC-VERMERK-VON-HAND, 09.12.2026)

Befund Hansi 08.12.2026: Maus hat um 19:52 gescannt, gebucht wurde 20:00 mit dem Vermerk „Automatisch auf die volle halbe Stunde gerundet“.
Das war irreführend: Seit 31.08.2026 schlägt die Kasse immer die erfasste Uhrzeit vor, gerundet wird nichts von selbst – 20:00 war von Hand eingestellt.
Jetzt lautet der Vermerk bei mehr als 5 Minuten Abweichung immer **„Von Hand auf 20:00 gestellt (erfasst 19:52).“** Die echte Scan-Zeit bleibt wie bisher als `recordedAt` erhalten.
Kasse 0.5.2 (`stempel-v8`), Schulung und Rechner nachgezogen. Test: `tests/time-clock-zurueckdrehen.test.cjs` (Fall 19:52 → 20:00).
