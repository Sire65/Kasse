# KC-KASSE-BON-ZEILE

**Feature-ID:** KC-KASSE-BON-ZEILE · **Stand:** 19.12.2026 · app.js `0.31.3.6-r124-bon-antippen` (r123: Zeile, r124: Antippen)

## Anlass (Betreiber)
„Baue die Bon-Zeile oben im Warenkorb der Kasse, Variante 1 aus dem Konzept. Mach aber eine etwas dickere Linie unter
die Anzeige und mach unter Einstellungen, ob die Zeile eingeblendet werden soll. Wenn ja, dann auch oben im Warnfenster
links neben den Mülleimer.“

## 1. Bon-Zeile über dem Warenkorb (`kc-bon-zeile.js` 1.1.0)
- Eine schmale Zeile (32 px) fest als erste Zeile im Warenkorb – unter Einkaufswagen und Mengenleiste, direkt über den
  Positionen. Sie scrollt nicht mit:
  `Bon 0464 · Kasse 1 · Petra · 18.12. 19:30`
- **Bonnummer:** die Nummer, die der offene Bon beim Abschluss bekommt. Nach jedem Verkauf steht die nächste da.
- **Kasse und Bediener:** wie in der Kopfzeile.
- **Datum und Uhrzeit:** die Uhr des Tablets, im Sekundentakt geprüft.
- **Kräftige Linie** darunter: 4 px, blau – trennt die Angabe deutlich von den Positionen.
- **Wird es eng** (kleines Tablet, langer Name): Kurzform `Bon 0464 · 19:30`. Es wird nie etwas abgeschnitten.
- **Trainingsmodus und Schulungskasse:** `ÜBUNG` statt der Bonnummer – niemand hält einen Übungsbon für echt.
- Nur Anzeige: Die Datei liest den Stand der Kasse und schreibt nichts. Ein Tipp auf die Zeile tut nichts.

## 2. Einstellung (`kc-bedienung-farbig.js` 0.1.9)
- **MEHR → Einstellungen → Anzeige → Bon-Zeile im Warenkorb: An / Aus.** Voreinstellung: An.
- Gilt für diese Kasse (Gerät), wirkt sofort und bleibt nach dem Neuladen. „Aus“ gibt dem Warenkorb die Zeile Höhe zurück.
- Keine persönliche Einstellung je Bedienung – am PC-Manager und am Manager-Dienst ändert sich nichts.

## 3. Warnfenster „Verkauf abschließen“ (`kc-abschluss-erinnerung.js` 1.5.0, `.css` 1.4.0)
- Ist die Bon-Zeile eingeschaltet, steht dieselbe Angabe oben im Fenster, links neben dem Mülleimer, mit weißer Linie
  darunter. Passt sie nicht, wird erst die Schrift kleiner, dann steht die Kurzform.
- Der Inhalt des Fensters rückt unter die Zeile; das Ausrufezeichen wird dafür kleiner und entfällt auf kleinen Tablets
  (1024×768), damit BAR und „Weiter verkaufen“ ganz im Fenster bleiben.
- „Aus“: Das Fenster sieht aus wie bisher.
- Unverändert: BAR, „Weiter verkaufen“, Mülleimer mit Rückfrage, Mindest-Anzeigezeit, Nachlauf-Sperre.

## 4. Mengenfenster (`kc-mengenfenster.js` 1.8.1)
- Großes Tablet (1280×800): Das Mengenfenster liegt wie bisher nur über den Positionen, die Bon-Zeile bleibt sichtbar.
- Kleines Tablet (1024×768): Die Zeile nimmt der Liste 32 px; die Mengentasten 1–6 wären dadurch nur noch 62 statt 70 px
  hoch. Dort überdeckt das Mengenfenster die Bon-Zeile, **solange es offen ist** – die Tasten bleiben groß. Das Fenster
  misst dafür die echte Tastenhöhe (Grenze 70 px), es gibt keine feste Bildschirmgröße im Programm.
- Bon-Zeile „Aus“: Mengenfenster genau wie vorher.

## 5. Orange Uhr (Nachtrag Betreiber: „Uhr noch orange“)
- Weicht die Uhr des Tablets um **mehr als 60 Sekunden** vom Kassen-PC ab, steht die Uhrzeit **orange mit ⚠** – in der
  Bon-Zeile und im Warnfenster. 60 Sekunden ist dieselbe Grenze, ab der der Kassen-PC Buchungen wegen der Uhr zurückweist.
- Die Bon-Zeile misst nicht selbst, sie liest zwei vorhandene Quellen:
  `KCKopfzeile.uhrenAbstandMs()` (laufender Vergleich, wenn der PC-Manager direkt erreichbar ist – `kc-kopfzeile.js` 0.3.1)
  und `KCSyncLiveEvent.uhrVersatzMs()` (vom Kassen-PC gemeldet, sobald er eine Buchung wegen der Uhr zurückweist –
  `kc-sync-live-event.js` 0.9.3). Der laufende Vergleich hat Vorrang.
- **Grenze:** Ist kein Abstand bekannt (Tablet erreicht den PC-Manager nicht direkt und es wurde noch keine Buchung
  zurückgewiesen), bleibt die Uhr normal. Orange heißt „sicher falsch“; normal heißt nicht „geprüft“.

## Nicht enthalten
**Antippen** (r124, Wunsch Betreiber 19.12.2026): Ein Tipp auf die Zeile im Warenkorb öffnet das vorhandene Fenster
„Bon drucken“ mit den letzten fünf Bons (ansehen, drucken, Bon suchen) – derselbe Weg wie MEHR → Letzter Bon. Es gibt
kein zweites Fenster und keine eigene Liste; im Trainingsmodus zeigt die Kasse dort wie bisher die Übungsbons. Der Tipp
bucht nichts und ändert den Warenkorb nicht. Ist schon ein Fenster offen oder steht das Warnfenster, passiert nichts.
Die Angabe im Warnfenster bleibt reine Anzeige.

## Bilderrechner
Der Bilderrechner vergibt keine Bons – er lädt die Bon-Zeile nicht (`tools/rechner-bauen.cjs`, Liste `NICHT_LADEN`).

## Geänderte Dateien (jeweils `pos/` und `schulung/pos/`)
`kc-bon-zeile.js` (neu), `kc-abschluss-erinnerung.js`, `kc-abschluss-erinnerung.css`, `kc-bedienung-farbig.js`,
`kc-mengenfenster.js`, `kc-kopfzeile.js`, `kc-sync-live-event.js`,
`index.html`, `service-worker.js` · `tools/rechner-bauen.cjs`, `rechner/` neu gebaut · Release-Manifest (Stand r123) ·
`.github/workflows/kassen-marktbetrieb.yml` · Build-Kennung in den vorhandenen Tests.

## Definition of Done
- [x] Zeile steht direkt über den Positionen, in allen drei Ansichten (Normal, Schmal, Links), 1280×800 und 1024×768
- [x] Bonnummer zählt nach dem Verkauf weiter; Training und Schulungskasse zeigen „ÜBUNG“
- [x] Kräftige Linie unter der Anzeige (4 px), auch im Warnfenster
- [x] Einstellung An/Aus wirkt sofort und bleibt nach dem Neuladen; „Aus“ = Warenkorb und Warnfenster wie vorher
- [x] Warnfenster: Angabe links neben dem Mülleimer, überdeckt nichts, Tasten bleiben im Fenster
- [x] Mengenfenster: Mengentasten bleiben ≥ 70 px (1024×768), Zeile bleibt auf 1280×800 sichtbar
- [x] Orange Uhr ab 60 s Abweichung in Zeile und Warnfenster; unbekannt = normal
- [x] Tipp auf die Zeile öffnet „Bon drucken“ mit den letzten Bons, bucht nichts; kein zweites Fenster über einem offenen
- [x] Tipp auf die Angabe im Warnfenster bucht und öffnet nichts
- [x] Kasse und Schulungskasse gleich; Bilderrechner ohne Bon-Zeile
- [x] Test `tests/kasse-bon-zeile.test.cjs` (neu), im Prüfablauf „Kassen-Marktbetrieb“ (Abschnitt „pruefung“)
- [ ] Sichtprüfung am echten Tablet am Stand
