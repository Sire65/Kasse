# Artikelfläche bleibt beim Buchen stehen (KC-KASSE-SCROLL-STABIL)

Stand: 06.12.2026 · Build `app.js?build=0.31.3.6-r90-scroll-stabil` · Status: **DEV** (Sichtprüfung am Tablet steht aus)

## Wunsch des Betreibers
„In den Warengruppen liegen die Artikelkacheln. Wenn ich weit nach unten scrolle und einen Artikel antippe,
springt es wieder ganz nach oben. Ich will aber unten noch was buchen.“

## Ursache
`#productGrid` ist selbst die scrollbare Fläche. `renderProducts()` baut die Kacheln bei jedem Aufruf komplett neu
(`innerHTML`, danach Rastervermessung). Dabei setzte der Browser die Scrollposition auf 0. `renderProducts()` läuft
beim Artikel-Tipp (Markierung der zuletzt gewählten Kachel), beim Variantenfenster und bei Hintergrund-Änderungen
(Ausverkauft, Happy Hour, neue Stammdaten, Sicherheitskarte).

## Lösung (an der Quelle, `pos/app.js` und `schulung/pos/app.js`)
- `renderProducts()` merkt sich vor dem Neuaufbau die Scrollposition und die **Sicht** (Warengruppe, Seite, Suchtext;
  `artikelSichtSchluessel()`).
- Nach Seitenleiste und Rastervermessung: gleiche Sicht → alte Position wiederherstellen (der Browser begrenzt sie
  selbst auf das untere Ende); andere Sicht → bewusst oben beginnen.
- Kein Halb-Sprung: die getippte Kachel bleibt genau unter dem Finger, damit schnelles Weiterbuchen nicht danebengeht.
- Alles andere bleibt unverändert: Ameisenrahmen, Ausverkauft-Kreuz, Seitenblättern, Warenkorb, Bon, Preise.
- Der Bilderrechner lädt dieselbe `pos/app.js` und ist mit `node tools/rechner-bauen.cjs` nachgezogen.

## Tests
`node tests/kasse-scroll-stabil.test.cjs` – Kasse und Schulung, 4 Tablet-Ansichten, Finger und Maus:
unten tippen, 10× schnell tippen, halb gescrollt tippen, Neuaufbau im Hintergrund, Variantenfenster, Gruppenwechsel
(→ oben). Gegenprobe mit dem alten Stand: rot (Position 210 → 0). Läuft in `kassen-marktbetrieb.yml` mit.

## Definition of Done
- [x] Ursache an der Quelle behoben, Kasse und Schulung gleich
- [x] Browser-Test grün, Gegenprobe gegen alten Stand rot
- [x] Build-Kennung atomar in Seite und Zwischenspeicher (Kasse, Schulung, Rechner)
- [ ] Sichtprüfung am echten Tablet (weit unten mehrere Artikel buchen)
