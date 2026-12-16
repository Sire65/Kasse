# KC Bilderrechner ohne Speicherung (Feature RECHNER-001)

Stand: 03.12.2026 · Rechner-Version 1.0.0 · Status: **DEV / Candidate** – vor dem Markteinsatz bitte Sichtprüfung am Tablet und Rückfrage beim Steuerberater (siehe unten).

**Entscheidung Betreiber (03.12.2026):** In dieser Saison läuft die **Kasse**. Der Bilderrechner bleibt als Reserve im Programm und wird **immer mitgepflegt**: Nach jeder Änderung an `pos/`, `shared/` oder `cores/` `node tools/rechner-bauen.cjs` ausführen und das Ergebnis mit einchecken. Der Workflow `rechner-regression.yml` lässt einen Pull Request sonst rot werden.

## Warum

Ohne TSE darf die Kasse am Markt nicht als elektronische Kasse laufen. Ein Schalter „Aufzeichnung aus“ reicht nicht, weil das Programm weiterhin aufzeichnen *könnte*. Der Bilderrechner ist deshalb eine **eigene Ausgabe** des Programms. In ihr ist die Umsatzspeicherung nicht abgeschaltet, sondern gar nicht vorhanden und zusätzlich fest gesperrt. Dazu kommt eine offene Ladenkasse (Bargeld zählen, Kassenbericht auf Papier).

## Aufruf

| Programm | Adresse | Speichert Verkäufe |
|---|---|---|
| Kasse | `pos/index.html` | ja (unverändert) |
| Schulung | `schulung/index.html` → `schulung/pos/` | Trainingsspeicher (unverändert) |
| **Bilderrechner** | **`rechner/index.html`** | **nein** |

Am Stand: dieselbe Adresse wie die Kasse, nur `rechner` statt `pos`, also
`http://<Kassen-PC>:<Port>/rechner/index.html?kcPort=<Kassenport>`.
Der Kassen-PC verteilt den Ordner über das Stand-Paket (`starter/kc-paket-regeln.js`, Ordner `rechner`).

## Was im Rechner geht

- Artikelbilder, Warengruppen, Warenkorb, Mengen, halbe Portionen, Happy Hour, Rabatt-Rechnung, Pfand und Pfandrückgabe, Rückgeld (Scheine/Münzen), Währungsrechner, Stoßbetrieb
- Stammdaten vom PC-Manager (Artikel, Preise, Ausverkauft)
- **Kommen/Gehen (Stempeluhr) für den Ist-Plan**, Dienstplan-Ansicht, Anwesenheit

## Was im Rechner fehlt

- Kein Umsatzspeicher: `pos/kc-transaction-store.js` ist ersetzt durch `rechner/rechner-umsatzspeicher.js`, gleiche Schnittstelle, speichert nichts.
- Nicht geladen: TSE-Relay, Gutschein, Reklamation, Entnahme, Geldübergaben (Money Butler / Finance), Vorführdaten, Verkaufskurve.
- Ausgeblendet: Personal, Trinkgeld, Konto/Kontostände, Reklamation, Testmodus, Bondruck, Letzter Bon, X-Bericht, Eröffnung, Tagesabschluss, Bargeldübergabe, Helfer, Wertmarke.
- Keine Meldung von Verkäufen an Kassen-PC oder Manager. Nur Kommen/Gehen wird gemeldet.
- Bonnummer wird nicht hochgezählt, und die Einstellungen der Kasse bleiben unverändert (nur lesend).
- Sichtbares Kennzeichen „BILDERRECHNER · keine Speicherung“.

## Speichersperre (`rechner/rechner-speichersperre.js`)

Sie lädt als allererstes Skript und arbeitet mit einer festen Freigabeliste:

- **Schreiben** dürfen nur Stammdaten, Kommen/Gehen (`kc_time_clock_*`) und Geräte- bzw. Bedienungseinstellungen.
- **Alles andere** (Verkäufe, Bons, Abschlüsse, Entnahmen, Trinkgeld, Gutscheine, Konten, Meldewarteschlangen …) wird verworfen und beim Lesen als „nicht vorhanden“ gemeldet.
- **IndexedDB** ist komplett gesperrt.

Es gibt keinen Schalter, keine Einstellung und keinen geheimen Zugang, der die Sperre aufhebt.

Lief auf demselben Tablet früher die Kasse, sieht der Rechner deren Daten nicht und verändert oder löscht sie auch nicht. Empfehlung vor dem Markt: die alten Kassendaten über die Kasse sichern und dann das Gerät bereinigen.

## Eine Quelle: Änderungen kommen automatisch an

- `rechner/index.html` wird mit `<base href="../pos/">` aus `pos/index.html` **erzeugt** (`node tools/rechner-bauen.cjs`).
- `app.js` und alle anderen Programmdateien sind dieselben Dateien wie in der Kasse. Es gibt keine Kopie, die veralten kann.
- Ändert jemand `pos/`, schlägt die Prüfung `node tools/rechner-bauen.cjs --pruefen` (Workflow `rechner-regression.yml`) fehl, bis der Rechner neu gebaut ist.
- Passt eine erwartete Stelle in `pos/index.html` nicht mehr, bricht der Bau mit klarer Meldung ab, statt einen halb richtigen Rechner zu erzeugen.

**Hinweis Schulung:** `schulung/pos/` ist heute eine **eigene Kopie** der Kasse (rund 600 abweichende Zeilen in `app.js`). Sie wurde hier bewusst nicht angefasst. Damit Verbesserungen auch dort automatisch ankommen, sollte die Schulung später genauso aus `pos/` erzeugt werden wie der Rechner, als eigener, geprüfter Schritt nach dem Markt.

## Zurück zur Kasse

Sobald die TSE da ist, wird einfach wieder `pos/index.html` geöffnet. Am Rechner muss dafür nichts umgebaut werden.

## Ehrliche Grenze

`app.js` ist dieselbe Datei wie in der Kasse und enthält deshalb weiterhin Programmteile für Kassenvorgänge. Im Rechner laufen sie ins Leere: kein Speicher, keine Module, keine Knöpfe, Sperre für jeden Speicherweg. Ganz ohne solchen Code wäre der Rechner erst nach einer Aufteilung von `app.js` in einzelne Bausteine (CartCore / TransactionCore). Das ist ein eigener Schritt nach dem Markt.

**Vor dem Einsatz mit dem Steuerberater klären**, Formulierungsvorschlag: „Reine Rechenhilfe mit Artikelbildern, ohne Speicherung von Verkäufen; offene Ladenkasse; Arbeitszeiterfassung (Kommen/Gehen) bleibt.“

## Prüfungen (Definition of Done)

- `node tools/rechner-bauen.cjs --pruefen`: Rechner auf dem Stand der Kasse
- `node tests/rechner-ohne-speicherung.test.cjs`: 39 Prüfungen, unter anderem:
  - Verkauf im Browser durchspielen, danach kein Verkauf in localStorage oder IndexedDB
  - keine Bonnummer, keine Meldewarteschlange
  - Altdaten der Kasse unsichtbar und unverändert
  - Kommen/Gehen speicherbar
  - Gegenprobe: die Kasse speichert weiterhin
- Bestehende Prüfungen der Verweise (`konsolidierung-eine-quelle`, `tv-designer-konsolidierung`) beachten jetzt `<base href>`.
- `pos/` und `schulung/` sind unverändert.
