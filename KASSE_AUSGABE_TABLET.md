# Ausgabe-Tablet: Bons zum Fertigmachen auf einem zweiten Tablet (KC-KASSE-AUSGABE-TABLET)

Stand: 07.12.2026 · `kc-fertigmachen.js?build=1.3.0` · Status: **DEV** (Sichtprüfung am Stand steht aus)

## Wunsch und Entscheidungen (Hansi, 07.12.2026)
Ein zweites Tablet im Stand-WLAN zeigt die Bons zum Fertigmachen.
- **Zuordnung frei wählbar:** das Ausgabe-Tablet zeigt eine bestimmte Kasse oder alle (Auswahl oben am Tablet, gemerkt).
- **Bon automatisch nach BAR** ans Ausgabe-Tablet; nach „✓ AUSGEGEBEN“ kommt der nächste von selbst.
- **Der grüne Knopf bleibt.** Mit verbundenem Ausgabe-Tablet: „📲 AN AUSGABE · n offen“. Ohne: wie bisher
  „🍽️ FERTIGMACHEN“ mit großem Fenster an der Kasse (siehe `KASSE_FERTIG_GROSS.md`).
- **Verbunden** heißt: das Ausgabe-Tablet meldet sich regelmäßig beim Stand-PC (alle 2 s). Kommt 15 s nichts, schaltet die
  Kasse von selbst zurück. **Kassieren hängt nie davon ab.**
- **Ausgegeben an einer Stelle gilt auch an der anderen.**

## Einrichten (einmal)
1. PC-Manager → Verbindung prüfen → „QR-Zettel drucken / prüfen“ → Karte **🍽️ Ausgabe-Tablet** → „🖨 Zettel drucken“.
2. Ausgabe-Tablet ins Stand-WLAN, Zettel mit der Kamera scannen, Link öffnen.
3. Oben „Kasse: …“ antippen → alle Kassen oder eine bestimmte wählen.
4. „Zum Home-Bildschirm“ – ab dann nur noch das Symbol antippen. Bildschirm-Zeitlimit am Tablet hochsetzen.

Ein Zettel gilt für alle Ausgabe-Tablets. Zettel verloren: dort „Schlüssel erneuern…“ – der alte gilt sofort nicht mehr.

## Verhalten
| Lage | Kasse | Ausgabe-Tablet |
|---|---|---|
| kein Ausgabe-Tablet zuständig | Knopf „🍽️ FERTIGMACHEN · n Artikel“, großes Fenster wie bisher | – |
| Ausgabe-Tablet zuständig (alle oder diese Kasse) | Knopf „📲 AN AUSGABE · n offen“ (dunkleres Grün); Antippen zeigt die Bons trotzdem hier; großes Fenster geht nach BAR **nicht** von selbst auf | ältester Bon groß, links 🥤 Getränke, rechts 🍲 Speisen (Kombis zerlegt), unten „Danach: …“ |
| „✓ AUSGEGEBEN“ am Ausgabe-Tablet | Bon verschwindet nach spätestens ~4 s | nächster Bon sofort (0,8 s Tippsperre gegen Doppeltipp) |
| „✓ AUSGEGEBEN“ / „Alles ausgegeben“ an der Kasse | sofort weg | nach spätestens ~2 s weg |
| Ausgabe-Tablet aus / WLAN weg | nach ≤ ~20 s wieder „🍽️ FERTIGMACHEN“, offene Bons bleiben | oben rot „Keine Verbindung seit … – Anzeige VERALTET“, Bon blass |
| Stand-PC neu gestartet | meldet offene Bons beim nächsten Abgleich selbst nach | – |

Schalter unter ••• MEHR (nur auf diesem Gerät): „🍽️ Zum Fertigmachen“ (alles), „🍽️ Großes Fenster nach BAR“ und – neu in
`build=1.3.0` – „🍽️ Kleines Fenster über dem Warenkorb“. Wunsch-Einstellung: Zum Fertigmachen **an**, klein **aus**, groß **an**.
Das kleine Fenster auszuschalten ändert nichts am Ausgabe-Tablet und am grünen Knopf.

Übungs-Bons (Training, Schulung) gehen nie ans Ausgabe-Tablet. Der Bilderrechner schickt nichts.

## Technik
- Kasse → Kassen-Dienst `POST /kc-sync-ausgabe` → Manager `POST /api/v1/ausgabe` (Kopplung der Kasse, Kasse kommt aus der
  Kopplung, nie aus dem Inhalt). Aktionen: `bon`, `erledigt`, `abgleich` (alle 4 s, nur solange Bons offen sind).
- Ausgabe-Tablet `shared/ausgabe-tablet.html` → Webserver `POST /kc-ausgabe/abfrage|erledigt` (Schlüssel vom Ausgabe-Zettel,
  geprüft im Startprozess) → Sammelstelle `manager-companion/ausgabe-stelle.js`.
- Sammelstelle nur im Arbeitsspeicher; übertragen werden nur Bonnummer, Uhrzeit, Teile (Name, Menge, Spalte) – keine Preise,
  keine Zahlart, keine Personen. Höchstens 30 offene Bons je Kasse, alles nach 12 h vergessen.
- Ausgabe-Seite ohne Service-Worker, Daten nur per POST – nichts kann veraltet aus einem Zwischenspeicher kommen.
- Bon-, Kassenbuch-, TSE- und Abschlusswege sind unberührt.

## Befund zur verkürzten Bonfassung (kcSchlankerBon)
Bei großen Bons (> ca. 7,5 KB) schickt `pos/app.js` dem Manager eine verkürzte Fassung. Darin fehlen `isPackage` und
`components` – **die Teile einer Kombi gehen dort verloren** (im PC-Manager steht dann nur der Kombi-Name). Das
Ausgabe-Tablet ist davon **nicht** betroffen: es bekommt die Teile auf eigenem Weg direkt von der Kasse. Die verkürzte
Fassung wurde bewusst nicht geändert (Grenze 8 KB je Meldung; Änderung nur nach eigener Entscheidung).

## Tests
`node tests/ausgabe-tablet.test.cjs` – Sammelstelle mit nachgestellter Uhr und der ganze Weg echt (Stand-PC-Dienst,
Kassen-Dienste, Webserver, Kassen-Tablet und Ausgabe-Tablet im Browser). Läuft in `kassen-marktbetrieb.yml`.
Mit `KC_TEST_BILDER=<Ordner>` legt er Bildschirmfotos für die Sichtprüfung ab.

## Definition of Done
- [x] Sammelstelle, Kassen-Dienst-Weg, Webserver-Weg mit Schlüssel, QR-Zettel im PC-Manager
- [x] Kasse: Bon nach BAR, Knopf „AN AUSGABE“, Rückfall ohne Tablet, „ausgegeben“ in beide Richtungen, Nachmelden
- [x] Ausgabe-Tablet: Kassenwahl, großer Bon, nächster von selbst, Doppeltipp-Sperre, Verbindungs-/Veraltet-Anzeige
- [x] Neuer Test grün; Fertigmachen-, Fertig-Groß-, Kassen-Start-, Rechner-Tests grün
- [x] Build-Kennung atomar in Seite und Zwischenspeicher (Kasse, Schulung, Rechner)
- [x] Schalter „🍽️ Kleines Fenster über dem Warenkorb: an/aus“ (`build=1.3.0`, Test in `tests/fertig-gross.test.cjs`)
- [ ] Sichtprüfung am Stand mit echtem Ausgabe-Tablet
