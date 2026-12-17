# Kurzanleitung Bilderrechner (Version 5)

Anleitung für die Helfer an der Kasse am Stand (`pos/`, im Verein „Bilderrechner“). Texte in `inhalt.cjs`,
Bildschirmfotos aus dem echten Programm mit erfundenen Beispiel-Bons, ohne Netz (nur 127.0.0.1).

## Neu erzeugen

```
node werkzeuge/kurzanleitung-bilderrechner/fotos.cjs     # Bildschirmfotos + Nummern → bilder/  (muss „alles gefunden“ melden)
node werkzeuge/kurzanleitung-bilderrechner/bauen.cjs     # → Kurzanleitung_Bilderrechner_V5.pdf
node werkzeuge/kurzanleitung-bilderrechner/pruefen.cjs   # Beschriftungen im Code? kein „Admin“? Größe < 10 MB?
```

Benötigt Playwright mit Chromium (global, `NODE_PATH`) und `pdftotext`/`pdfinfo` (poppler). Keine weiteren Pakete.

## Aufbau

| Datei | Aufgabe |
|---|---|
| `inhalt.cjs` | Texte. `«…»` = Beschriftung aus dem Programm (wird von `pruefen.cjs` im Code gesucht), `[NEU]` = seit Anleitung 4.3 neu. |
| `fotos.cjs` | Startet einen lokalen Webserver (Port ab 8900) und Chromium im Tablet-Querformat (1280 × 800), stellt Beispielzustände her, fotografiert und merkt sich die Lage der Nummern (`bilder/marken.json`) und die Versionsanzeige der Kasse (`bilder/stand.json`). Einzelne Bilder: `fotos.cjs kopf menge`. |
| `bauen.cjs` | HTML → A4-PDF in zwei Durchgängen (Seitenzahlen fürs Inhaltsverzeichnis). Meldet, wenn Nummern im Bild und Legende nicht zusammenpassen. |
| `browser.cjs` | Gemeinsamer Start: Webserver, Chromium ohne Proxy, bekannte Dienste auf 0.0.0.0, jede Anfrage außer localhost/127.0.0.1/data:/blob:/file: wird abgebrochen. |
| `pruefen.cjs` | Selbstkontrolle. |

Fester Zeitpunkt der Fotos: Donnerstag 17.12.2026, 16:10 Uhr (keine Happy Hour). Neue Funktion in der Kasse? Zuerst
`inhalt.cjs` ergänzen, dann eine Aufnahme in `fotos.cjs`, dann die drei Befehle oben. Alte Anleitungen bleiben unverändert;
eine neue Fassung bekommt eine neue Versionsnummer (`VERSION` in `inhalt.cjs`).
