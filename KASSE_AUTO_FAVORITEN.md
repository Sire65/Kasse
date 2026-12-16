# Kasse: automatische Favoriten im Reiter „Favoriten“ (KC-KASSE-AUTO-FAVORITEN, KICC-F-120, 13.12.2026)

Anlass: Weihnachtsmarkt 2026. Laut Verkaufstafel war der Eierlikörpunsch der meistverkaufte Artikel, stand aber nicht im
Reiter „Favoriten“ der Kassen-Tablets.

## Vorher

Der Reiter „Favoriten“ (und die Favoritenleiste der Zwei-Spalten-Ansicht) zeigte nur
- eine feste Liste: Glühwein rot, Glühwein weiß, Feuerzangenbowle, Sauerkrauteintopf + Mettwurst, Grünkohl + Mettwurst,
- und Artikel mit Haken „Favorit“ im PC-Manager (Stammdaten → Artikel).

Die automatischen Favoriten (die 6 meistverkauften Artikel **dieses Tablets**) bekamen nur einen ★ auf der Kachel.

## Jetzt

`istFavorit(p)` in `pos/app.js` (und `schulung/pos/app.js`) gilt für Reiter, Zähler am Reiter und Favoritenleiste:
feste Favoriten **+** angehakte Favoriten **+** automatische Favoriten, solange die Einstellung „Automatische Favoriten“
(PC-Manager → Einstellungen → Darstellung) an ist. Pfandartikel (Glasrückgabe, Glaspfand) bleiben draußen – sie haben
den eigenen Reiter „Pfand“. Der ★ auf der Kachel und die Zählung selbst sind unverändert.

Hinweis: Jedes Tablet zählt seine eigenen Verkäufe. Die Favoriten können sich deshalb zwischen Kasse 1 und Kasse 2
unterscheiden; die Verkaufstafel im PC-Manager zählt alle Kassen zusammen.

Build: `app.js?build=0.31.3.6-r99-auto-favoriten` (Kasse, Schulungskasse, Rechner; Service-Worker-Listen mit).

## Test

`tests/kasse-auto-favoriten.test.cjs` (Kasse und Schulungskasse, echte Verkäufe im Browser).
