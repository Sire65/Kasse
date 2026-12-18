# Handbuch PC-Manager – Baukasten

Hier entsteht `Handbuch_PC-Manager_V1.pdf`: das Handbuch für den PC-Manager der Köcheclub-Kasse,
mit echten Bildschirmfotos aus dem Programm.

## Neu bauen

Im Ordner der Kasse (eine Ebene über `werkzeuge/`):

```
export NODE_PATH=/opt/node-tools/node_modules
node werkzeuge/handbuch-pc-manager/bildschirmfotos.cjs   # Bilder neu aufnehmen (etwa 1 Minute)
node werkzeuge/handbuch-pc-manager/pdf-bauen.cjs         # PDF bauen
```

Gebraucht werden Node mit Playwright (Chromium) und – nur zum Verkleinern der Bilder – Python 3 mit Pillow.
Es wird nichts installiert und nichts aus dem Netz geladen.

Wurde nur der Text geändert, reicht der zweite Befehl. Ein einzelnes Bild neu aufnehmen:
`node werkzeuge/handbuch-pc-manager/bildschirmfotos.cjs werkzeuge/handbuch-pc-manager/bilder kassen,gutscheine`

## Die Dateien

| Datei | Wofür |
|---|---|
| `inhalt.html` | Der Text des Handbuchs. `{{VERSION}}` wird beim Bauen aus `latest-release-manifest.json` gefüllt. |
| `handbuch.css` | Aussehen (A4 hoch, Kästen, Nummern, Tabellen). |
| `bildschirmfotos.cjs` | Öffnet den PC-Manager und nimmt alle Bilder nach `bilder/` auf. |
| `browser.cjs` | Startet den Browser: eigener Webserver nur auf diesem Rechner, feste Uhrzeit, erfundene Antworten. |
| `beispieldaten.cjs` | Die erfundenen Beispieldaten (Personen, Geräte, Gutscheine, Meldungen). |
| `bilder-verkleinern.py` | Macht die Bilder kleiner (256 Farben, gleiche Schärfe). |
| `pdf-bauen.cjs` | Baut das PDF mit Kopfzeile, Seitenzahlen und Titel; prüft Wortregel und Größe. |
| `bilder/` | Die fertigen Bilder; `bilder.json` listet sie auf. |

## Feste Regeln (bitte beibehalten)

- **Nie gegen einen echten Server.** Der Browser darf nur den eigenen Rechner erreichen; alles andere wird
  geblockt. Antworten des Stand-PCs und des Internet-Speichers sind erfunden (`beispieldaten.cjs`).
- **Keine echten Namen.** Die Mitgliederliste des Programms wird für die Aufnahme durch erfundene Personen
  ersetzt. Bediener erscheinen nur mit Spitznamen.
- **Keine Geheimnisse.** PINs, Schlüssel, Anmelde-Codes und die QR-Karten für Kassenfunktionen kommen in kein Bild.
- **Ein Wort ist tabu:** Das Handbuch nennt die Verwalter-Bereiche des Programms nicht. Die betreffenden
  Menüpunkte werden für die Aufnahme ausgeblendet. `bildschirmfotos.cjs` bricht ab, wenn das Wort in einem
  Bildausschnitt steht; `pdf-bauen.cjs` bricht ab, wenn es im Text steht.
  Gegenprobe: `pdftotext Handbuch_PC-Manager_V1.pdf - | grep -ci <wort>` muss `0` ergeben.
- **Feste Uhrzeit** (18.12.2026, 17:30 Uhr), damit die Bilder nicht vom Tag abhängen.
- Am Programm selbst wird hier nichts geändert – der Baukasten liest nur.

## Nach einer Programmänderung

1. Bilder neu aufnehmen und ansehen (`bilder/`).
2. Text in `inhalt.html` anpassen; Knopfnamen genau so schreiben wie im Programm.
3. Die Nummern im Übersichtsbild (`fenster-ganz.png`) prüfen: Ihre Lage steht in `inhalt.html` als `left`/`top` in Prozent.
4. PDF bauen und jede Seite ansehen: `pdftoppm -r 40 -png Handbuch_PC-Manager_V1.pdf seite`.
5. Bei einer neuen Ausgabe „Version 1“ und den Stand in `inhalt.html` und `pdf-bauen.cjs` hochzählen.
