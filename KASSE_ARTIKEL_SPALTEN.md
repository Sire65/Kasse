# Kasse: Artikel nebeneinander – 3, 4 oder automatisch (KC-KASSE-ARTIKEL-SPALTEN, 15.12.2026)

Anlass: Betreiber – „die Buttons in dem Artikel-Bereich etwas kleiner machen, damit mehr Buttons ins Sichtfeld kommen
und das Scrollen weniger wird … flexibel und voreinstellbar, ob 3 oder 4“.

## Vorher

In der Artikelfläche mit Scrollpfeil standen höchstens 3 Kacheln nebeneinander (Vorgabe vom 08.09.2026). Bei den
Getränken (11 Artikel) waren 6 zu sehen, der Rest lag unter dem Scrollpfeil.

## Jetzt

Neue Einstellung an der Kasse: **Einstellungen → Größe und Darstellung → „Artikel nebeneinander“**

- **3 – große Kacheln (wie bisher)** – Voreinstellung, nichts ändert sich von allein.
- **4 – kleinere Kacheln, weniger Scrollen** – vier nebeneinander. Großes Tablet (1280 × 800): Kachel 153 px statt
  206 px, alle 11 Getränke ohne Scrollen. Kleinerer Bildschirm (1024 × 768): Kachel 121 px statt 163 px.
- **Automatisch** – vier nur, wenn jede Kachel mindestens 150 px breit bleibt (großes Tablet), sonst drei.

Die Wahl wird je Gerät gespeichert (`state.master.articleColumns`) und von einer Stammdaten-Übernahme aus dem
PC-Manager nicht überschrieben. Sie gilt für die fließende Artikelfläche (`kc-oberflaechen-anwenden.js`,
`aufbauProductsPerPage`). Aufbauten mit festem Artikelraster aus dem Kassendesigner behalten ihr Raster.

Build: `app.js?build=0.31.3.6-r104-artikel-spalten`, `kc-oberflaechen-anwenden.js?build=0.9.21` (Kasse, Schulungskasse,
Rechner; Service-Worker-Listen mit).

## Test

`tests/kasse-artikel-spalten.test.cjs` (Kasse und Schulungskasse, 1280 × 800 und 1024 × 768, über das echte
Einstellungsfenster). In CI: `kassen-marktbetrieb.yml`.

## Definition of Done

- [x] Voreinstellung 3 – unverändert
- [x] „4“: vier nebeneinander, mehr Artikel sichtbar, nichts ragt aus der Fläche
- [x] „Automatisch“: 4 auf großem Tablet, 3 auf kleinerem Bildschirm
- [x] Wahl bleibt je Gerät gespeichert; Kasse und Schulungskasse gleich
