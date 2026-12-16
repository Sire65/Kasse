# Kasse 16.12.2026 – Mengen-Meldung, SONDER in Stoßzeiten, RABATT pulsiert, Mülleimer im Warnfenster

**Stand:** 16.12.2026 · app.js `0.31.3.6-r110-menge-meldung` · styles.css `0.31.3.6-r110-rabatt-puls`
(Schulung `training-ui10-rabatt-puls`) · kc-oberflaechen-anwenden.css `0.9.28` · kc-abschluss-erinnerung.js `1.4.0` / .css `1.3.0`

## KC-KASSE-MENGE-MELDUNG
Betreiber: „Beim Artikel antippen kommt Meldung, aber wenn ich im Zusatzfenster z. B. Menge ändere, kommt keine Meldung.“
- Ursache: `applyQuantity` (app.js) änderte die Menge, meldete aber nichts.
- Jetzt: „Artikel – Menge jetzt 3“ oben im Meldungsfenster. Gilt für das Mengenfenster (1–6, + / −), die Mengenreihe über
  dem Warenkorb und „Menge eingeben“ – alle laufen über dieselbe Funktion.

## KC-KASSE-SONDER-STOSS
Betreiber: „Wenn man auf die Bombe tippt, ist SONDER weg. Die wird aber auch im großen Geschäft benötigt. Vorher war
Personal drauf, die konnte weg – jetzt nicht mehr.“
- In Stoßzeiten bleibt SONDER stehen. SONDER, PFAND, TRINKGELD und REKLAMATION stehen als 2 × 2, alle gleich groß.
- Unverändert ausgeblendet in Stoßzeiten: Training, Bondruck, MEHR.
- Nicht angefasst: die Regeln der älteren Oberflächen (ohne `kc-aufbau`), die an den Kassen nicht mehr aktiv sind.

## KC-KASSE-RABATT-PULS
Betreiber: „Wenn man über Sonder, Zeilenrabatt oder Gesamtrabatt Rabatt gewährt, muss jeweils der Rabatt-Button die Farbe
ändern und pulsieren.“
- Solange im Bon ein Rabatt steht (egal auf welchem Weg), ist die RABATT-Taste rot mit weißer Schrift und pulsiert.
- Sie schwillt nur nach innen – die Tippfläche wird nie größer. Ohne Rabatt sieht sie aus wie vorher.

## KC-KASSE-WARNFENSTER-VERWERFEN
Betreiber: „Oben im Fenster, wenn noch kein Abschluss war, einen Mülleimer einbauen bei ‚Verkauf abschließen‘, wenn der
Kunde alles nicht will. Der muss genau so aussehen wie der Mülleimer oben über dem Warenkorb. Mit Sicherheitsabfrage.“
- Oben rechts im roten Fenster „Verkauf abschließen !!!“: derselbe Mülleimer wie „Bon verwerfen“ (Farben und Bild gleich),
  auf Wunsch „etwas größer“: 1,6-mal so groß wie die echte Taste, gleiches Seitenverhältnis.
- Er löst die echte Taste aus: dieselbe Rückfrage „Offenen Bon verwerfen?“, dasselbe Protokoll. Abbrechen → Bon bleibt.

## Geänderte Dateien (jeweils `pos/` und `schulung/pos/`)
`app.js`, `styles.css`, `kc-oberflaechen-anwenden.css`, `kc-abschluss-erinnerung.js`, `kc-abschluss-erinnerung.css`,
`index.html`, `service-worker.js` (Buildkennungen) · `rechner/` neu gebaut.

## Definition of Done
- [x] Mengenänderung im Mengenfenster meldet oben (`tests/mengenfenster.test.cjs`)
- [x] SONDER in Stoßzeiten sichtbar und bedienbar, Tasten gleich groß
- [x] RABATT rot + pulsierend bei Sonder-, Zeilen- und Gesamtrabatt; ohne Rabatt wie vorher
- [x] Mülleimer im Warnfenster wie „Bon verwerfen“, mit Rückfrage; Abbrechen lässt den Bon stehen
- [x] Kasse und Schulungskasse gleich, 1280×800 und 1024×768
- [x] Test `tests/kasse-rabatt-puls-verwerfen-stoss.test.cjs`, im Ablauf „Kassen-Marktbetrieb“ eingetragen
