# Konzept: LED-Tafel neben dem Zeigerinstrument im Live-Monitor

Feature-ID: **KC-PCM-LIVE-LEDS** · Stand 06.12.2026 · Status: **Konzept, noch nicht gebaut**

Wunsch Hansi (06.12.2026): „Neben das Zeigerinstrument könnten LEDs die Sachen anzeigen. Grün für Verbindung zu jeder Kasse.
Außerdem LED wenn TV-Verbindung steht, außerdem LED wenn Verbindung zum Mini-PC besteht. Darunter eine flackernde gelbe für
echten Datenverkehr. Flackern real, wie z. B. an einer Netzwerkkarte.“

## So soll es aussehen

![Vorschau LED-Tafel](docs/konzepte/konzept-live-monitor-leds.png)

*(Vorschau, statisch. Die kleinen Balken hinter der Zahl sind optional: ein Verlauf der letzten Sekunden, ebenfalls nur aus echten Meldungen.)*

```
┌─ Live-Monitor ───────────────────────────────────────────────────────────────┐
│   ╭───────────╮      VERBINDUNGEN                                            │
│  ╱  Zeiger-    ╲      ●  Mini-PC        verbunden · Manager-Dienst antwortet   │
│ │  instrument   │     ●  Kasse 1        verbunden · Lebenszeichen vor 4 s      │
│  ╲             ╱      ●  Kasse 2        Bildschirm aus (Standby) seit 3 Min.   │
│   ╰───────────╯       ●  Kasse 3        nicht gekoppelt                        │
│   7 Ereignisse/Min.   ●  Fernseher      Präsentation läuft · Abruf vor 12 s    │
│                      ─────────────────────────────────────────────            │
│                       ✺  Datenverkehr   23 Meldungen in der letzten Minute     │
└──────────────────────────────────────────────────────────────────────────────┘
```

Die LEDs stehen untereinander, rechts neben dem Instrument, jede mit Namen und einer kurzen Klartextzeile. Ein Klick auf eine Zeile
öffnet dieselbe Kasseninfo wie heute die LED-Gruppe in der Kopfzeile.

## Farben (Vorschlag)

Gelb ist ab jetzt **nur** für den Datenverkehr da. So verwechselt niemand „Kasse hat ein Problem“ mit „es fließen Daten“.

| Farbe | Bedeutung bei den Verbindungs-LEDs |
|---|---|
| 🟢 **Grün, ruhig** | Verbindung steht |
| 🔵 **Blau, ruhig** | Verbindung steht, Gerät ruht (Kasse: Bildschirm aus / Standby) – oder: Daten kommen über die Cloud (Fernmodus zu Hause) |
| 🔴 **Rot** | Keine Verbindung (nicht gekoppelt, Dienst antwortet nicht, Fernseher aus) |
| ⚪ **Grau** | Unbekannt / wird geprüft / Gerät deaktiviert / Fernseher am Stand nicht eingerichtet |
| *gedimmt + „veraltet“* | Letzte Meldung zu alt, um sicher zu sein (Regel 11: nie grün, wenn man es nicht weiß) |
| 🟡 **Gelb, flackernd** | Nur die Datenverkehr-LED: echte Meldungen fließen |

Die LED-Gruppen in der Kopfzeile (grün/rot + gelbe Aktivitäts-LED je Kasse) bleiben unverändert (Regel 1). Sie passen schon zu
dieser Farbregel. Einzige Ausnahme heute: Die Supabase-LED in der Kopfzeile leuchtet gelb bei „erreichbar, aber nicht angemeldet“
(`kc-manager-supabase-status.js`). Vorschlag: dort künftig blau, damit Gelb überall nur noch Verkehr bedeutet. Das wird nur auf
Wunsch geändert.

## Woher jede LED ihr Wissen hat (nur echte Daten)

| LED | Am Stand (PC-Manager auf dem Mini-PC) | Zu Hause (Fernmodus) |
|---|---|---|
| **Mini-PC** | `/health` des Manager-Dienstes (Port 47392), alle 5 s. Grün = antwortet. Rot = antwortet nicht („schwarzes Fenster zu?“). | Alter der letzten Meldung der Stand-Brücke (gibt es schon: „zuletzt gemeldet vor …“). < 90 s blau, 90–120 s gedimmt, ab 120 s rot „VERALTET“. |
| **Kasse 1, 2, 3 …** | Wie die Kopfzeile heute: `/kassen-verbindungen` (gekoppelt) + Lebenszeichen der Kasse + Standby-Meldung (KASSE-STANDBY). Die Liste kommt aus der Kassenverwaltung, **keine fest eingebauten Kassen** (Regel 4) – Kasse 3 erscheint automatisch. | Gleiches aus dem Spiegel der Stand-Brücke, mit dem Alter des Spiegels. |
| **Fernseher** | **Neu:** Der Fernseher fragt alle 30 s beim Mini-PC nach dem TV-Paket. Diese Abfrage wird künftig im Speicher mitgeschrieben (heute nur alle 5 Min. in eine Datei) und über eine neue Lese-Adresse `/stand-geraete` ausgegeben, zusammen mit dem Zustand des Wächters (Präsentation läuft / bewusst geschlossen / Browser fehlt). Grün = Abruf jünger als 75 s **und** Präsentation läuft. | Kommt mit dem Spiegel der Stand-Brücke (der Abrufzeitpunkt wird dort heute schon für den Aufbau-Check mitgeschickt). |

Ist der Fernseher am Stand gar nicht eingerichtet (`fernseher.aktiv = false`), bleibt seine LED grau mit „nicht eingerichtet“, nicht rot.

## Die flackernde Datenverkehr-LED – „echt wie an der Netzwerkkarte“

**Grundsatz (Regel 5):** Die LED flackert nur, wenn wirklich etwas übertragen wurde. Es gibt keinen Zufallsgenerator und keine
Endlosschleife. Kommt nichts, ist sie aus.

**Was zählt als Verkehr:** alles, was zwischen den Geräten am Stand ankommt:
- Verkäufe, Stornos, Kommen/Gehen und **auch die Lebenszeichen** der Kassen (eine Netzwerkkarte blinkt auch beim Ping)
- Abrufe des Fernsehers
- Uploads der Stand-Brücke nach Supabase
- Aufträge von zu Hause

**Nicht gezählt:** die eigenen Abfragen des PC-Managers für diese LED-Tafel. Sonst würde die LED nur sich selbst anzeigen und
alle 5 s „blinken“, auch wenn am Stand alles stillsteht. Das ist dasselbe Prinzip wie beim Datenfluss-Melder heute.

**Wie das Flackern entsteht:**
1. Der Manager-Dienst am Mini-PC zählt jede echte Meldung mit Uhrzeit und Größe. Er hat sie ohnehin in der Hand.
2. Höchstens einmal pro Sekunde, und **nur wenn etwas kam**, schickt er über die vorhandene Live-Monitor-Leitung (WebSocket) ein
   kleines Paket: „in dieser Sekunde 4 Meldungen, zu diesen Zeitpunkten, so groß“. Dieses Paket selbst wird nicht mitgezählt.
3. Der PC-Manager spielt daraus Lichtimpulse ab, **zeitlich genau so verteilt, wie die Meldungen ankamen**: je Meldung ein kurzes
   Aufleuchten (ca. 40 ms an, mindestens 40 ms aus), größere Meldungen etwas länger. Ergebnis:
   - einzelne Lebenszeichen → einzelnes kurzes Zucken alle paar Sekunden
   - Verkauf mit Bon → kleines Doppel- oder Dreifachflackern
   - Stoßbetrieb / Stammdaten an alle Kassen → fast durchgehend an, mit kurzen Lücken – genau wie eine ausgelastete Netzwerkkarte
4. Daneben steht als Zahl: „23 Meldungen in der letzten Minute“. Das Licht ist also nachprüfbar.

**Zu Hause (Fernmodus):** Die Meldungen kommen gebündelt alle 4 s aus Supabase. Sie werden mit ihren echten Zeitabständen
nachgespielt, und die LED trägt den Zusatz „verzögert“. Sie flackert also gleich wie am Stand, nur ein paar Sekunden später.

**Barrierefreiheit:** Wer am Rechner „Bewegung reduzieren“ eingestellt hat, sieht statt des Flackerns ein ruhiges gelbes Leuchten,
solange Verkehr fließt.

## Bauweise (ohne Parallel-Core, ohne Kosten)

- Die LED-Tafel ist **Teil des vorhandenen Live-Monitors** (`pc-manager/kc-live-monitor.js`, + Schulung). Sie nutzt dieselbe
  Kopplungsauskunft und dieselben Kassen-Zustände wie die Kopfzeile. Es gibt keine zweite Abfrage und keine zweite Geräteliste.
- Gerätearten kommen aus einer kleinen Liste „was gibt es am Stand“ (Mini-PC, Kassen aus der Kassenverwaltung, Fernseher, falls
  eingerichtet). Ein späterer zweiter Fernseher oder ein Drucker käme dort als neuer Eintrag hinzu.
- Neue Lese-Adresse am Mini-PC: `GET /stand-geraete` (Fernseher-Zustand und -Abruf, reine Technik, keine Personen- oder Kassendaten).
- Verkehrsmeldung: neue Ereignisart `verkehr` auf dem vorhandenen WebSocket, nur wenn Verkehr war, höchstens 1 je Sekunde.
- Stand-Brücke: Fernseher-Zustand zusätzlich in den Spiegel (der Abrufzeitpunkt ist schon drin).
- Keine neuen Dienste, keine Bibliotheken, keine Datenbankänderung.

## Stufen

| Stufe | Inhalt | Braucht Mini-PC-Update? |
|---|---|---|
| 1 | LED-Tafel mit **Mini-PC** und **Kassen** (Daten sind schon da), Farben wie oben, Klartextzeilen | nein |
| 2 | **Fernseher-LED** (`/stand-geraete`, Abruf im Speicher) | ja |
| 3 | **Echte Datenverkehr-LED** (Zählung im Manager-Dienst, `verkehr`-Paket, Impuls-Wiedergabe) | ja |
| 4 | Alles auch **zu Hause im Fernmodus** (Spiegel + verzögertes Nachspielen) | ja (Stand-Brücke) |

## Tests (je Stufe)

- Kasse gekoppelt → grün. Standby → blau. Nicht gekoppelt → rot. Dienst weg → alle Kassen rot und Mini-PC rot. Beim Start → grau.
- Fernseher: Abruf frisch und läuft → grün. Abruf älter als 75 s → rot. Nicht eingerichtet → grau.
- Datenverkehr: **ohne Meldungen bleibt die LED 60 s lang aus.** Die eigenen Abfragen lassen sie nicht aufleuchten. 1 Lebenszeichen
  → genau 1 Impuls. 10 Meldungen in 1 s → 10 Impulse in dieser Sekunde, in der Reihenfolge der Ankunft.
- Fernmodus: Spiegel älter als 120 s → nichts ist grün, Hinweis „VERALTET“.
- Schulungs-PC-Manager gleich, keine Seitenfehler, alte Kopfzeilen-LEDs unverändert.

## Offene Fragen an Hansi

1. **Farben:** Einverstanden mit „Gelb nur für Datenverkehr“, „Blau = Standby/über Cloud“, „Rot = weg“, „Grau = unbekannt“?
2. **Lebenszeichen als Verkehr:** Sollen auch die regelmäßigen Lebenszeichen der Kassen kurz aufblitzen (wie bei einer echten
   Netzwerkkarte)? Oder nur Verkäufe, Kommen/Gehen usw.?
3. **Eine Verkehrs-LED oder eine je Gerät?** Vorschlag: eine große unten. Die kleinen Aktivitäts-LEDs je Kasse in der Kopfzeile gibt
   es ja schon.
4. Soll die LED-Tafel **nur im Live-Monitor** stehen, oder zusätzlich klein auf der Startseite des PC-Managers?
