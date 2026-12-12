# Konzept: LED-Leiste neben dem Zeigerinstrument im Live-Monitor (Fassung 2)

Feature-ID: **KC-PCM-LIVE-LEDS** · Stand 06.12.2026 · Status: **Stufe 1 in main** (PR #140), **Stufe 2** (PR #142), **Stufen 3–4 gebaut** (Branch, noch nicht eingespielt)

Wunsch Hansi (06.12.2026), Fassung 1: „Neben das Zeigerinstrument könnten LEDs die Sachen anzeigen. Grün für Verbindung zu jeder
Kasse, LED für TV-Verbindung, LED für Verbindung zum Mini-PC. Darunter eine flackernde gelbe für echten Datenverkehr – real wie an
einer Netzwerkkarte.“

Fassung 2 (Änderung Hansi): „Die Objekte in eine waagerechte Linie. Mini-PC-LED, darunter die gelbe flackernde Datenverkehr-LED,
daneben die Kassen mit der Verbindungs-LED, darunter die flackernden gelben usw. Rot keine Verbindung, Blau Wartung, Grau nicht
verbunden, Grün verbunden.“

## So soll es aussehen

![Vorschau LED-Leiste](docs/konzepte/konzept-live-monitor-leds.png)

*(Vorschau, statisches Bild. Im Programm flackern die gelben LEDs nur bei echten Meldungen.)*

```
 ╭──────────╮   ┌──────────┬──────────┬──────────┬──────────┬──────────┐
╱  Zeiger-   ╲  │ MINI-PC  │ KASSE 1  │ KASSE 2  │ KASSE 3  │FERNSEHER │
│ instrument  │ │    ●     │    ●     │    ●     │    ●     │    ●     │  ← Verbindung (grün/blau/grau/rot)
╲            ╱  │    ✺     │    ✺     │    ○     │    ○     │    ✺     │  ← Datenverkehr (gelb, flackert echt)
 ╰──────────╯   │verbunden │verbunden │ Wartung  │ getrennt │ läuft    │
 7 Ereign./Min. └──────────┴──────────┴──────────┴──────────┴──────────┘
```

- **Eine waagerechte Reihe**, rechts neben dem Zeigerinstrument. Jedes Gerät ist eine Spalte.
- In jeder Spalte von oben nach unten: **Name**, **Verbindungs-LED**, **gelbe Datenverkehr-LED**, ein Wort Klartext.
- Reihenfolge: **Mini-PC** zuerst (alles läuft über ihn), dann **die Kassen** in der Reihenfolge der Kassenverwaltung, dann
  **Fernseher**.
- Die Kassen kommen aus der Kassenverwaltung, **keine fest eingebauten Kassen** (Regel 4). Kasse 3 erscheint automatisch, eine Kasse 4
  ebenso. Werden es viele Geräte, bricht die Reihe in eine zweite Zeile um.
- Antippen/Anklicken einer Spalte zeigt Einzelheiten. Seit KC-PCM-LED-DETAILS (12.12.2026) ist das ein Infofenster für jedes Gerät (siehe `KONZEPT_LED_DETAILS.md`); die Kasseninfo der Kopfzeile ist von dort erreichbar. Vorher: für Kassen dieselbe Kasseninfo wie in der Kopfzeile. Fährt man
  mit der Maus darüber, steht die Erklärung im Hinweis, z. B. „letzte Meldung vor 4 s“.

## Farben der Verbindungs-LED

| Farbe | Bedeutung | Beispiele |
|---|---|---|
| 🟢 **Grün** | verbunden | Kasse gekoppelt und meldet sich · Mini-PC antwortet · Fernseher holt die Präsentation ab |
| 🔵 **Blau** | Wartung | Update wird eingespielt · Trainingsmodus · Gerät als verloren gesperrt · Präsentation bewusst geschlossen |
| ⚪ **Grau** | nicht verbunden (ohne Störung) | Kasse heute noch nicht eingeschaltet / nicht gekoppelt · Fernseher am Stand nicht eingerichtet · Kasse deaktiviert |
| 🔴 **Rot** | keine Verbindung (Störung) | War verbunden, Meldungen bleiben aus · Mini-PC-Dienst antwortet nicht · Fernseher-Abruf bleibt aus |

**Grau oder Rot?** Rot heißt: *Das Gerät müsste da sein und ist es nicht.* Das ist eine Störung, um die man sich kümmern muss.
Grau heißt: *Das Gerät ist nicht dabei.* Das ist kein Fehler.
Eine Kasse, die heute schon verbunden war und dann wegfällt, wird **rot**. Eine Kasse, die heute noch gar nicht da war, bleibt **grau**.

**Unbekannt (Regel 11):** Beim Öffnen des PC-Managers, bevor die erste Antwort da ist, zeigt die LED **grau mit gestricheltem Rand und
„prüft …“**. Sie ist nie grün, solange man es nicht weiß.
**Veraltet:** Zu Hause (Fernmodus) werden die LEDs gedimmt, und es erscheint „veraltet“, sobald der Stand länger als 120 s nichts
gemeldet hat.

**Bildschirm aus (Standby)** einer Kasse: Sie ist verbunden und ruht nur. Vorschlag: **grün**, Klartext „Bildschirm aus“ (siehe
offene Frage 1).

## Die gelbe Datenverkehr-LED je Gerät – „echt wie an der Netzwerkkarte“

**Grundsatz (Regel 5):** Jede gelbe LED flackert nur, wenn wirklich etwas von diesem Gerät kam oder zu ihm ging. Es gibt keinen
Zufall und keine Dauerschleife. Ohne Verkehr ist sie aus (dunkelgelb).

| Spalte | Was lässt sie flackern |
|---|---|
| **Kasse x** | jede Meldung dieser Kasse: Verkauf, Storno, Kommen/Gehen, Abschluss, Lebenszeichen · jede Sendung an diese Kasse (Stammdaten, Geld-Übergabe, Fernbefehl) |
| **Fernseher** | jede Abfrage des Fernsehers beim Mini-PC (TV-Paket, Programm, Wetter) |
| **Mini-PC** | **alles**, was über den Mini-PC läuft (Summe aller Spalten) + Uploads der Stand-Brücke nach Supabase + Aufträge von zu Hause |

**Nicht gezählt:** die eigenen Abfragen des PC-Managers für diese Anzeige. Sonst würde die LED nur sich selbst anzeigen.

**Wie das Flackern entsteht:**
1. Der Manager-Dienst am Mini-PC notiert jede echte Meldung mit **Gerät, Uhrzeit (ms) und Größe**. Er hat sie ohnehin in der Hand.
2. Höchstens einmal pro Sekunde, und **nur wenn etwas kam**, schickt er über die vorhandene Live-Monitor-Leitung (WebSocket) ein
   kleines Paket `verkehr`: „Kasse 1: Meldungen bei +120 ms, +135 ms (2 KB) · Fernseher: +600 ms“. Dieses Paket wird selbst nicht
   mitgezählt.
3. Der PC-Manager spielt daraus je Gerät Lichtimpulse ab, **in genau den Abständen, in denen die Meldungen ankamen**: je Meldung
   ca. 40 ms an, mindestens 40 ms aus, größere Meldungen etwas länger. Das ergibt:
   - Lebenszeichen → ein einzelnes kurzes Zucken alle paar Sekunden
   - Verkauf mit Bon → kleines Doppel-/Dreifachflackern
   - Stammdaten „an alle Kassen“ → alle Kassen-LEDs und der Mini-PC flackern gleichzeitig kräftig
   - Stoßbetrieb → fast Dauerlicht mit kurzen Lücken, wie eine ausgelastete Netzwerkkarte
4. Bis Stufe 3 gebaut ist, gibt es schon eine echte Grundlage: Die vorhandenen Ereignisse der Live-Monitor-Leitung (Verkäufe,
   Lebenszeichen je Kasse) lassen die Kassen-LED jeweils einmal aufblitzen. Das ist die heutige Aktivitäts-LED der Kopfzeile.

**Zu Hause (Fernmodus):** Die Meldungen kommen gebündelt alle 4 s aus Supabase. Sie werden mit ihren echten Zeitabständen
nachgespielt, und über der Leiste steht „verzögert“.

**Bewegung reduzieren:** Wer am Rechner „Bewegung reduzieren“ eingestellt hat, sieht statt des Flackerns ein ruhiges gelbes Leuchten,
solange Verkehr fließt.

## Woher die Verbindungs-LEDs ihr Wissen haben (nur echte Daten)

| Gerät | Am Stand | Zu Hause (Fernmodus) |
|---|---|---|
| **Mini-PC** | `/health` des Manager-Dienstes, alle 5 s. Antwortet → grün. Antwortet nicht → rot. Update läuft → blau. | Alter der letzten Meldung der Stand-Brücke (gibt es schon): < 90 s grün, ab 120 s gedimmt + „veraltet“. |
| **Kasse x** | `/kassen-verbindungen` (gekoppelt), Lebenszeichen, Standby-Meldung, Trainings-/Sperrzustand. Gleiche Quelle wie die Kopfzeile, keine zweite Abfrage. | Spiegel der Stand-Brücke mit Alter. |
| **Fernseher** | **Neu:** Der Fernseher holt alle 30 s sein Paket ab. Der Zeitpunkt wird künftig im Speicher gemerkt (heute nur alle 5 Min. in einer Datei) und mit dem Wächter-Zustand (läuft / bewusst geschlossen / nicht eingerichtet) über die neue Lese-Adresse `GET /stand-geraete` ausgegeben. Abruf < 75 s und läuft → grün. | Kommt mit dem Spiegel (der Abrufzeitpunkt wird für den Aufbau-Check heute schon mitgeschickt). |

## Bauweise (ohne Parallel-Core, ohne Kosten)

- Die Leiste ist **Teil des vorhandenen Live-Monitors** (`pc-manager/kc-live-monitor.js` + Schulungs-PC-Manager). Sie nutzt die
  vorhandene Kopplungsauskunft und die vorhandenen Kassen-Zustände.
- Die Geräte kommen aus einer kleinen Liste „Geräte am Stand“: Mini-PC, die Kassen aus der Kassenverwaltung, der Fernseher, falls
  eingerichtet. Ein zweiter Fernseher oder ein Drucker käme dort später als neuer Eintrag dazu, ohne Umbau.
- Mini-PC: neue Lese-Adresse `GET /stand-geraete` (nur Technik), neue Ereignisart `verkehr` auf dem vorhandenen WebSocket (nur bei
  Verkehr, höchstens 1 je Sekunde, mit Gerät/Zeit/Größe, **keine Inhalte**).
- Stand-Brücke: Geräte-Zustände und Verkehrszeitpunkte zusätzlich in den Spiegel.
- Die Kopfzeilen-LEDs bleiben unverändert (Regel 1). Die neue Leiste ist die große Ansicht dazu.
- Keine neuen Dienste, keine Bibliotheken, keine Datenbankänderung.

## Stufen

| Stufe | Inhalt | Mini-PC-Update nötig? |
|---|---|---|
| 1 | Waagerechte Leiste mit **Mini-PC + Kassen**, Farben grün/grau/rot/blau, gelbe LEDs aus vorhandenen Ereignissen je Kasse | nein |
| 2 | **Fernseher-Spalte** (`/stand-geraete`) und Wartungszustände (Update, Training, gesperrt) | ja |
| 3 | **Echtes Netzwerkkarten-Flackern** je Gerät (Zählung im Manager-Dienst, `verkehr`-Paket, zeitgetreue Impulse, Mini-PC = Summe) | ja |
| 4 | Alles auch **zu Hause im Fernmodus** (Spiegel, verzögertes Nachspielen, „veraltet“) | ja (Stand-Brücke) |

## Tests (je Stufe)

- Reihenfolge waagerecht: Mini-PC, Kasse 1, Kasse 2, Kasse 3, Fernseher. In jeder Spalte liegt die Verbindungs-LED über der gelben.
  Eine neu angelegte Kasse erscheint ohne Neuladen.
- Kasse gekoppelt → grün. Heute noch nie da → grau. War da und ist weg → rot. Training/gesperrt → blau. Beim Öffnen → grau
  gestrichelt „prüft …“, nie grün.
- Mini-PC-Dienst aus → Mini-PC rot, alle Kassen rot (nicht grau: man weiß es nicht mehr).
- Fernseher: nicht eingerichtet → grau. Abruf frisch → grün. Abruf bleibt aus → rot. Bewusst geschlossen → blau.
- Gelb: **60 s ohne Meldungen → alle gelben aus.** Die eigenen Abfragen lassen nichts aufleuchten. 1 Lebenszeichen von Kasse 2 →
  genau 1 Impuls bei Kasse 2 **und** 1 beim Mini-PC, keiner bei Kasse 1. 10 Meldungen in 1 s → 10 Impulse in Ankunftsreihenfolge.
- Fernmodus: Stand-Meldung älter als 120 s → nichts ist grün, „veraltet“ sichtbar.
- Schulungs-PC-Manager gleich, keine Seitenfehler, Kopfzeilen-LEDs unverändert.

## Entscheidungen Hansi (06.12.2026)

1. **Bildschirm aus (Standby)** → grün **blinkend** („Bildschirm aus“). Verbunden, ruht.
2. **Wartung (blau)** → wie vorgeschlagen: Update läuft · Trainingsmodus · Gerät verloren/gesperrt · Fernseher bewusst geschlossen.
3. **Lebenszeichen** blitzen kurz auf → ja.
4. **Startseite** → ja, zusätzlich eine kleine einzeilige Leiste.
5. „Alles ordentlich ausgerichtet, bedienerfreundlich, logisch, kein unnötiger Platz.“

## Stand Stufe 1 (gebaut)

- `pc-manager/kc-geraete-leiste.js` + `.css` (1.0.0, identisch in `schulung/pc-manager`). Reine Regeln `miniPcZustand` /
  `kasseZustand`, keine eigenen Abfragen: nutzt die Daten von `kc-live-monitor.js` (0.2.0).
- Groß im Live-Monitor rechts neben dem Zeigerinstrument (gleich hoch), je Gerät eine Spalte: Symbol, Name, Verbindungs-LED,
  gelbe Datenverkehr-LED, Wort. Legende einzeilig darunter. Antippen einer Kasse öffnet die vorhandene Kasseninfo.
- Klein auf der Startseite (Dashboard) eine Zeile mit „Live-Monitor ›“.
- Farben: grün verbunden · grün blinkend Bildschirm aus · blau Training · grau nicht gekoppelt/nicht verbunden · rot keine
  Verbindung · grau gestrichelt unbekannt (nie grün, Regel 11). Fernmodus-Daten älter als 120 s → unbekannt.
- Gelb: ein Impuls je echter Meldung auf der Live-Monitor-Leitung, beim Absender **und** beim Mini-PC. Kein Zufall,
  „Weniger Bewegung“ → ruhiges Leuchten.
- Kasse meldet im Lebenszeichen jetzt `training` (Kasse/Schulungskasse 0.6.0).
- Noch nicht in Stufe 1: Fernseher-Spalte, Update/gesperrt als Wartung (Stufe 2), echte Bytezählung im Mini-PC (Stufe 3),
  Fernmodus-Nachspielen (Stufe 4).
- Test: `tests/geraete-leiste.test.cjs` (Regeln, statisch, Browser mit nachgestelltem Manager-Dienst), im Marktbetrieb-Lauf.

## Stand Stufe 2 (gebaut)

- **Fernseher-Spalte** ganz rechts (nach den Kassen), groß im Live-Monitor und klein auf der Startseite.
  Geräte-Leiste 1.1.0, Live-Monitor 0.3.0 (identisch in `schulung/pc-manager`).
- **Mini-PC:** neue Lese-Adresse `GET /stand-geraete` am Manager-Dienst (Port 47392, nur Loopback, nur Technik):
  `{ fernseher: { eingerichtet, laeuft, laeuftSeitSek, wartetAufFernseher, vomNutzerGeschlossen, zuletztAbruf, zuletztAbrufVorSek },
  kassenGesperrt: [...], programmVersion }`. Der Webserver meldet jeden Abruf des Fernsehers sofort an den Startprozess (nur
  Uhrzeit, nur im Speicher). Die Datei `tv-abruf.json` für den Aufbau-Check bleibt unverändert (höchstens alle 5 Min.).
  Der Live-Monitor holt `/stand-geraete` im selben 5-s-Takt wie die Kopplung, keine zweite Schleife.
- **Fernseher-Farben:** Abruf ≤ 75 s → grün „läuft“ · bewusst geschlossen → blau „geschlossen“ · nicht eingerichtet → grau ·
  Fernseher aus (Wächter sieht keinen zweiten Bildschirm) → grau „Fernseher aus“ · gerade gestartet → grau gestrichelt
  „startet …“ · Präsentation offen ohne Abruf oder abgestürzt → rot · Mini-PC ohne `/stand-geraete` (ältere Version) oder
  zu Hause → grau gestrichelt „unbekannt“ (nie grün, Regel 11).
- **Gelb beim Fernseher:** jede neue Abfrage des Fernsehers = ein Impuls beim Fernseher und beim Mini-PC (erkannt an der neuen
  Uhrzeit der letzten Abfrage, also echt, bis zu 5 s verzögert). Der erste Wert nach dem Öffnen zählt nicht.
- **Wartung „gesperrt“ (blau):** Kasse, deren Kopplung vollständig widerrufen ist („Gerät verloren“). Ein routinemäßig ersetzter
  Schlüssel zählt nicht (dann gibt es einen gültigen neuen). Neu koppeln hebt es auf.
- **Wartung „Update“ (blau):** Die Kasse meldet im Lebenszeichen `update`, wenn sie eine neue Programmversion erkannt hat und auf
  die nächste Ruhepause zum Neuladen wartet (`kc-programm-version.js`). Kasse/Schulungskasse `kc-sync-live-event.js` 0.7.0.
- **Mini-PC „Update läuft“ bleibt bewusst ohne Blau:** Der Mini-PC spielt sein Update beim Start ein, bevor der Manager-Dienst
  läuft. In dieser Zeit kann niemand „Wartung“ melden; der PC-Manager sieht nur „keine Antwort“ (rot). Ein Blau ohne echte
  Meldung wäre geraten (Regel 11).
- Spalten etwas schmaler (104 px), lange Wörter brechen in der Spalte um: Mini-PC + 5 Kassen + Fernseher passen bei 1366 px in
  eine Reihe.
- Test: `tests/geraete-leiste.test.cjs` (Regeln, `/stand-geraete` mit echter Datenbank und echtem Wächter, Browser).

## Stand Stufe 3 (gebaut) – echtes Netzwerkkarten-Flackern

- **Mini-PC:** `manager-companion/verkehr-zaehler.js` notiert je echter Meldung **Gerät, Zeit (ms), Größe** – nie Inhalte.
  Höchstens einmal pro Sekunde und nur bei Verkehr geht ein Paket `verkehr` über den vorhandenen Live-Monitor-WebSocket
  (`{ startMs, geraete: { 'kasse:<ID>': [[abstandMs, bytes], …], fernseher, 'mini-pc' } }`). Es wird weder gezählt noch ins
  Ereignisprotokoll geschrieben. Stoßbetrieb: höchstens 100 Impulse je Gerät und Sekunde, der Rest wird dem letzten zugeschlagen.
- Gezählt werden: jede Anfrage einer **angemeldeten Kasse** am Manager-Dienst (Verkauf, Storno, Kommen/Gehen, Lebenszeichen,
  Stammdaten-, Geld-, Befehlsabruf …; welche Kasse, sagt allein die Kopplung), jeder **Abruf des Fernsehers** (mit Größe) und
  jeder **Upload/Auftrag der Stand-Brücke** (nur Mini-PC). Nicht gezählt: die Abfragen des PC-Managers selbst (Port 47392).
- **PC-Manager (Geräte-Leiste 1.2.0, Live-Monitor 0.4.0):** spielt die Impulse in genau den Abständen ab, in denen die
  Meldungen ankamen (je Meldung ca. 45 ms an, ab 2 KB 90 ms). Mini-PC-LED = Summe aller Geräte + Stand-Brücke. Solange
  Pakete kommen (60 s), lassen die einzelnen Live-Ereignisse nichts zusätzlich aufleuchten (sonst doppelt). Ältere Mini-PCs
  ohne Zählung: weiter wie Stufe 1/2.

## Stand Stufe 4 (gebaut) – zu Hause im Fernmodus

- Die Stand-Brücke spiegelt zusätzlich `/stand-geraete` (Fernseher, gesperrte Kassen) im vorhandenen 30-s-Takt, im selben
  Aufruf wie die übrigen Übersichten – keine zusätzliche Supabase-Anfrage am Stand. Der PC-Manager zu Hause (`kc-fernmodus.js`
  1.0.4) liest ihn wie die anderen Spiegel und rechnet das Alter des Spiegels auf die Zeitangaben auf.
- Fernseher zu Hause: grün, solange der Abruf ≤ 150 s alt ist (Spiegelverzug eingerechnet), sonst wie am Stand.
- Die Meldungen kommen gebündelt (alle 10 s). Sie werden mit festem Versatz **in ihren echten Abständen nachgespielt**,
  über der Leiste steht „über Internet, verzögert“.
- Stand länger als 120 s ohne Meldung: Leiste **gedimmt**, „veraltet (Stand vor …)“, nichts grün (Regel 11).
- Grenze: Die Verkehrspakete selbst gehen **nicht** nach Hause (das wären Supabase-Schreibvorgänge im Sekundentakt). Zu Hause
  flackern deshalb die gespeicherten Ereignisse (Verkäufe, Kommen/Gehen …) und die Lebenszeichen aus der Stand-Meldung.

Test: `tests/geraete-leiste.test.cjs` (Zählung, Stand-Brücke, Verkehrspaket im Browser mit gemessenen Abständen, Nachspielen
zu Hause, „veraltet“).

## Fund am Stand (06.12.2026, 20:33) – Fernseher rot „keine Abfrage“, obwohl die Präsentation lief

Ursache: Die Fernseher-Seite (`tv-player/fernseher.html`, Weihnachtsmarkt-Präsentation und Präsentationen aus dem Designer)
fragt alle 30 s `/kc-kassen-start/tv-programm` ab. Gezählt wurden nur Abrufe von `tv-paket` (alter TV-Player). Derselbe Fehler
betraf schon den Aufbau-Check der Club-App („Fernseher holt die Präsentation“). Behoben an der Quelle (`serve-frontend.js`):
jeder GET auf `tv-programm` zählt als Abruf des Fernsehers – nur der Fernseher holt es per GET, der PC-Manager sendet per POST.
Test: echter Webserver als Kindprozess, Abrufe wie der Fernseher (`tests/geraete-leiste.test.cjs`, Gegenprobe ohne Korrektur rot).
