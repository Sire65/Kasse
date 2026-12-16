# KC-KASSE-PLUS-ZEICHEN – Pluszeichen auf den Artikeln ein- und ausblenden

**Feature-ID:** KC-KASSE-PLUS-ZEICHEN · **Stand:** 16.12.2026 · app.js `0.31.3.6-r107-plus-zeichen`

## Anlass
Betreiber: „Baue noch in die verdeckten Einstellungen, dass das Pluszeichen von den Artikel-Buttons ausgeblendet wird
oder wieder an.“

## Was sich ändert
- Geschützte Einstellungen → „Größe und Darstellung“: neuer Schalter **„Pluszeichen auf den Artikeln anzeigen“**.
- Voreinstellung: an (wie bisher). Gespeichert je Gerät in `state.master.showVariantPlus`.
- Aus: Die Kacheln werden ohne das „+“ gezeichnet (an der Quelle in `renderProducts`, kein Überdecken per Stil).

## Zu beachten
Das „+“ öffnet die Varianten eines Artikels (z. B. mit Schuss). Ausgeblendet bleiben die Varianten über das
Mengenfenster erreichbar. Sind Pluszeichen **und** Mengenfenster aus, gibt es an der Kasse keinen Weg mehr zu den
Varianten – dann bitte eines von beiden eingeschaltet lassen.

## Geänderte Dateien (jeweils `pos/` und `schulung/pos/`)
`app.js`, `index.html`, `service-worker.js` (Buildkennung) · `rechner/` neu gebaut.

## Definition of Done
- [x] Voreinstellung unverändert, Schalter in den geschützten Einstellungen
- [x] Aus: kein Pluszeichen, alle Kacheln bleiben, Kachel-Tipp bucht normal
- [x] Varianten weiter über das Mengenfenster erreichbar
- [x] Wieder an: genau wie vorher
- [x] Kasse und Schulungskasse gleich
- [x] Test `tests/kasse-plus-zeichen.test.cjs`, im Ablauf „Kassen-Marktbetrieb“ eingetragen
