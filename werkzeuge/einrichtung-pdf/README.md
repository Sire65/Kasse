# Einrichtungs-PDF bauen

Dieses Werkzeug macht aus `EINRICHTUNG_SCHRITT_FUER_SCHRITT.md` die Datei
`KC_Einrichtung_Schritt_fuer_Schritt.pdf` (beide in der Wurzel des Repos).

## So geht es

1. Den Text nur in `EINRICHTUNG_SCHRITT_FUER_SCHRITT.md` ändern. Das PDF nie von Hand bearbeiten.
2. PDF neu bauen:
   `node werkzeuge/einrichtung-pdf/bauen.cjs`
   (Findet Node das Paket `playwright` nicht: `NODE_PATH=/opt/node22/lib/node_modules` davorsetzen.)
3. Paketliste neu schreiben, weil das PDF zum Stand-Paket gehört:
   `node tools/stand-paket.js`
4. Prüfen: `node tests/kc-starter.test.cjs`

Nur das HTML ansehen, ohne Browser: `node werkzeuge/einrichtung-pdf/bauen.cjs --html /tmp/einrichtung.html`

## Was das Werkzeug aus dem Text macht

- `# Titel` wird die große Überschrift, der Text darunter der graue Vorspann.
- `## A. Name (ca. 20 Minuten)` wird ein grüner Balken „A · Name“, rechts steht die Dauer.
- `### B1. Name` wird eine Zeile der Abhak-Tabelle (Nr · Schritt · So geht's · Kästchen).
  Steht „wichtig“ im Namen, wird die Zeile gelb.
- Hat ein Abschnitt keine `###`-Schritte, werden die nummerierten Punkte zu Zeilen (F1, F2, …).
- Tabellen mit der Spalte `✔` bekommen rechts ein Kästchen zum Ankreuzen.
- Ein `## Titel` ohne Buchstaben (z. B. „So hängt alles zusammen“) wird ein Kasten mit Rahmen.
- Unten auf jeder Seite steht „KC MarktKasse · Einrichtung · Seite x/y“.

Der Umsetzer kennt nur, was die Anleitung benutzt: Überschriften, Absätze, Listen, Tabellen,
einen Code-Block, **fett** und `Code`. Bilder und Links mit `[Text](Adresse)` kennt er nicht.

## Gut zu wissen

- Der Browser lädt nur lokale Dateien. Es geht nichts ins Internet.
- Es werden keine neuen Pakete gebraucht.
- Jedes Bauen ergibt eine etwas andere Datei, weil das PDF Datum und Uhrzeit enthält.
  Darum danach immer Schritt 3 machen.
- Meldet das Werkzeug „breiter als die Seite“, ist eine Zeile im Schaubild zu lang. Dann dort kürzen.
