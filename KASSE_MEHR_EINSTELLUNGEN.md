# KC-KASSE-MEHR-EINSTELLUNGEN – „••• MEHR“ mit zwei Reitern

**Feature-ID:** KC-KASSE-MEHR-EINSTELLUNGEN · **Stand:** 16.12.2026 · app.js `0.31.3.6-r105-mehr-einstellungen`

## Anlass
Betreiber: „Die Anordnung muss noch unter Mehr, damit Mitglieder sich das selber schnell einstellen können.
An die geheimen Einstellungen kommen die nicht dran. Ordne die Einstellungen unter Mehr besser, ordentlicher,
bedienerfreundlich, logisch, sauber, gleichmäßig.“ Konzept freigegeben: „Ja, so bauen mit zwei Reitern“.

## Was sich ändert
Das Fenster „Weitere Funktionen“ hat zwei Reiter:

- **Funktionen** (öffnet immer zuerst): Geld · Rückgabe · Kasse (jetzt mit „Feierabend“) · Bon und Übersicht ·
  Code mit der Kamera lesen. Dort stehen keine Schalter mehr.
- **⚙ Einstellungen**: gleichmäßige Zeilen – Name links, Auswahl rechts, die aktive Wahl ist farbig.
  - Anzeige: Artikel nebeneinander (3 / 4 / Automatisch) · Ansicht (Normal / Schmal / Linkshändig) · Oberfläche
  - Beim Verkaufen: Mengenfenster · Grüner Haken nach dem Verkauf (mit „Dauer …“ zum bekannten Fenster)
  - Erinnerung „Verkauf abschließen“: An/Aus · Erinnerung nach 15–90 s (direkt wählbar)
  - Zum Fertigmachen: Zum Fertigmachen · Großes Fenster nach BAR · Kleines Fenster über dem Warenkorb

## Regeln
- **Kein zweiter Speicher.** Jede Zeile bedient die vorhandene Einstellung über ihr eigenes Modul
  (`KCArtikelSpalten`, `KCAnsicht`, `KCGruenerHaken`, `KCAbschlussErinnerung`, bisherige Schalter).
- Die bisherigen Schalter bleiben in `.more-grid`, nur ausgeblendet, solange die Zeile sie vertritt.
  Fehlt ein Modul, bleibt der alte Schalter sichtbar – es geht nichts verloren.
- „Artikel nebeneinander“ ist dieselbe Einstellung wie in den geschützten Einstellungen; dort bleibt sie auch.
- Die geschützten Einstellungen bleiben geschützt; unter MEHR steht nur, was Mitglieder schon bisher durften
  (neu dort nur „Artikel nebeneinander“, auf Wunsch des Betreibers).
- Ordnung und Aussehen liegen weiter in `kc-bedienung-farbig.js` (0.1.5) – kein neues Parallel-Modul.

## Geänderte Dateien (jeweils `pos/` und `schulung/pos/`)
`kc-bedienung-farbig.js` 0.1.5 · `app.js` (`KCArtikelSpalten`) · `kc-abschluss-erinnerung.js` 1.2.1 (`stufen`, `zeit`,
`setzeSekunden`) · `kc-ansicht-umschalter.js` 0.1.1 (`liste`) · `kc-oberflaechen-anwenden.js` 0.9.22 (Hinweis führt zum
Reiter) · `index.html`, `service-worker.js` (Buildkennungen) · `rechner/` neu gebaut.

## Definition of Done
- [x] MEHR öffnet auf „Funktionen“, nach Schließen wieder dort
- [x] Einstellungen in vier Gruppen, Zeilen gleich breit, Tasten mindestens 44 px hoch
- [x] Jede Zeile stellt die vorhandene Einstellung um und zeigt den Stand sofort
- [x] „Artikel nebeneinander“ wirkt sofort und stimmt mit den geschützten Einstellungen überein
- [x] Kasse und Schulungskasse gleich
- [x] Test `tests/kasse-mehr-einstellungen.test.cjs`, im Ablauf „Kassen-Marktbetrieb“ eingetragen
- [x] Bisherige Tests der betroffenen Schalter laufen weiter
