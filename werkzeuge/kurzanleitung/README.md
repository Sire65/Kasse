# Kurzanleitung Bilderrechner – Version 5

Bausatz für `Kurzanleitung_Bilderrechner_V5.pdf`: Anleitung für die Kasse (`pos/`) mit echten Bildschirmfotos.
A4 hoch, einfaches Deutsch, für die Leute am Stand.

## Was liegt hier

| Datei | Wofür |
|---|---|
| `inhalt.cjs` | Alle Texte. Hier wird geschrieben und geändert. |
| `fotos.cjs` | Nimmt die Bildschirmfotos auf (Playwright) und legt sie nach `bilder/`. |
| `kasse.cjs` | Unterbau für `fotos.cjs`: kleiner Webserver, Browser, feste Uhr, Netz-Sperre. |
| `bauen.cjs` | Baut aus `inhalt.cjs` und `bilder/` das PDF. |
| `bilder/` | Die Fotos (JPEG) und `marken.json` (Bildgrößen und Lage der Nummern). |
| `Kurzanleitung_Bilderrechner_V5.pdf` | Das fertige PDF. |

## Neu bauen

Im Wurzelordner des Repos:

```
# 1. Nur wenn sich die Kasse geändert hat: Fotos neu aufnehmen (alle Szenen, einige Minuten)
NODE_PATH=/opt/node-tools/node_modules node werkzeuge/kurzanleitung/fotos.cjs

#    oder nur einzelne Szenen:
NODE_PATH=/opt/node-tools/node_modules node werkzeuge/kurzanleitung/fotos.cjs haupt sonder

# 2. PDF bauen (wenige Sekunden)
NODE_PATH=/opt/node-tools/node_modules node werkzeuge/kurzanleitung/bauen.cjs
```

Szenen: `haupt schritte rueckgeld sammel sonder info mehr fenster1 bonwahl fenster2 parken gutscheinteil neu neu2 training fuellung`.

`fotos.cjs` meldet am Ende unter „PROBLEME“, wenn ein Bild nicht entstanden ist – dann hat sich an der Kasse
etwas geändert, und die Szene muss angepasst werden. `bauen.cjs` bricht ab, wenn ein Bild fehlt.

## Regeln, die der Bausatz einhält

- **Kein echter Server.** `kasse.cjs` startet einen Webserver nur auf `127.0.0.1` und sperrt im Browser alles
  andere. Dienstplan und Kassenfüllung werden im Skript mit Beispielen beantwortet.
- **Nur Beispieldaten.** Die Namen (Anna, Ben, Chris …) sind erfunden. Die Uhr steht fest auf Freitag, 11.12.2026, 15:10 Uhr.
- **Ein Wort ist gesperrt** (siehe `VERBOTEN` in `fotos.cjs`): Ein Foto, das es zeigt, wird nicht gespeichert;
  `bauen.cjs` bricht ab, wenn es im Text steht. Funktionen nur für Leitung und Technik stehen nicht in der Anleitung.
- Es wird nichts außerhalb dieses Ordners geändert. Große Rohbilder gehen in den Ordner für Zwischendateien
  (`KURZ_ROH=/pfad` legt ihn fest), nicht ins Repository.

## Vor dem Weitergeben prüfen

```
pdfinfo werkzeuge/kurzanleitung/Kurzanleitung_Bilderrechner_V5.pdf        # Seiten, Titel, A4
pdftotext werkzeuge/kurzanleitung/Kurzanleitung_Bilderrechner_V5.pdf - | grep -ci admin   # muss 0 sein
pdftoppm -r 40 -png werkzeuge/kurzanleitung/Kurzanleitung_Bilderrechner_V5.pdf /tmp/seite  # Seiten ansehen
```

Die Datei muss unter 10 MB bleiben (`bauen.cjs` meldet die Größe).

## Text ändern

In `inhalt.cjs` steht oben, welche Bausteine es gibt. `**fett**` wird fett. `NEU` als letzter Wert setzt das
grüne Schild. Knopfnamen genau so schreiben, wie sie im Programm stehen. Stand und Version stehen ganz oben.
