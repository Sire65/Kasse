# Geräte-LEDs anklickbar: Infofenster mit Werten und Neustart

Feature-ID: **KC-PCM-LED-DETAILS** · Stand 12.12.2026 · Status: **Stufe 1 gebaut** (nur ansehen) · Stufen 2–3 offen

Wunsch Hansi (12.12.2026): „Ein Klick auf eine LED öffnet ein Infofenster mit drei Teilen: oben der Zustand in Klartext und seit
wann, in der Mitte die Messwerte, unten Neustart-Knöpfe, die nur aktiv sind, wenn es klemmt.“

Gehört zur Geräte-Leiste im Live-Monitor (`KONZEPT_LIVE_MONITOR_LEDS.md`, KC-PCM-LIVE-LEDS).

## Stufen (jede Stufe ein eigener PR)

| Stufe | Inhalt | Mini-PC-Update nötig? |
|---|---|---|
| 1 | Infofenster **nur ansehen**: Zustand + seit wann, Messwerte mit Alter | ja, für Laufzeit/Prozessor/Speicher/Platte/Router/Feierabend/Bildschirm (ohne Update: „unbekannt“) |
| 2 | Neustart-Knöpfe am Stand, inklusive „Kasse neu laden“ (Rückfrage, Nachkontrolle 60 s, Protokoll) | ja |
| 3 | Harmlose Knöpfe von zu Hause (Senden anstoßen, Router abfragen, Präsentation neu starten) über `AUFTRAG_PFADE` | ja (Stand-Brücke) |

## Stufe 1 (gebaut)

**Bedienung:** Ein Klick auf eine Spalte der Geräte-Leiste öffnet das Infofenster. Das gilt für die große Leiste im Live-Monitor und für die kleine
Leiste auf der Startseite. Das Fenster schließt mit „Schließen“, mit Escape oder mit einem Klick daneben. Solange es offen ist, frischt es sich
alle 2 s auf. Fällt der Mini-PC aus, wird es rot.

**Oben:** großer Gerätename, LED-Farbe, Zustand in Klartext und **seit wann**:
- Kasse weg (rot): „kein Lebenszeichen seit …“ (letztes Lebenszeichen am Mini-PC)
- Kasse Bildschirm aus: „Bildschirm aus seit …“ (Standby-Meldung der Kasse)
- Alle anderen Zustände: Die Leiste merkt sich, wann die Farbe gewechselt hat. Den Zustand beim Öffnen des PC-Managers kennt niemand von
  vorher. Dann steht dort „so seit dem Öffnen des PC-Managers – vorher unbekannt“, keine erfundene Uhrzeit (Regel 11).

**Mitte – Mini-PC:** Version · läuft seit · Verbindung nach Hause (verbunden / **hängt** aus `status().haengt` / gestört) · zuletzt gesendet ·
Rückstand · Router: 4G-Verbrauch, zuletzt gelesen, Störung · Prozessor (Auslastung der letzten 5 s) · Arbeitsspeicher · freier Platz auf dem
Laufwerk des Datenordners · Feierabend-Uhrzeit (Sicherheitsnetz an/aus, verschoben).

**Mitte – Kasse:** Zustand · zuletzt gehört · Antwortzeit jetzt (letztes Lebenszeichen) · heute typisch und Spitze (dieselbe Rechnung wie die
Kassen-Statistik, `kstSumme`) · Akku (oder „kann das Tablet nicht melden“) · Version · letzte Buchung (**nur Uhrzeit**) · angemeldete Person.
Ist die Kasse ganz weg, steht dort rot **„nicht erreichbar – am Tablet prüfen“** mit einer Anleitung in 5 Schritten. Der Knopf
„Kasseninfo (Geld, Abschluss) ›“ öffnet die bisherige Kasseninfo (Regel 1: nichts entfernt).

**Mitte – Fernseher:** Präsentation läuft (seit) · welcher Bildschirm (Name + Auflösung laut Windows) · zuletzt abgefragt · Fernseher erkannt
(Anzahl Bildschirme, „nein – kein zweiter Bildschirm“ mit HDMI-Hinweis).

**Unten:** In Stufe 1 gibt es noch keine Neustart-Knöpfe.

### Woher die Werte kommen (kein Parallel-Core)

- Mini-PC: neues Feld `miniPc` in `GET /stand-geraete` am Manager-Dienst (`markt-kasse-suite/backend-source/minipc-zustand.js`). Es fasst
  Stand-Brücke (`status()`), Router-Zähler (`kurz()`) und Feierabend (`status()`) zusammen und misst Prozessor, Speicher und Platte mit
  Node-Bordmitteln (`os.cpus`, `os.freemem`, `fs.statfsSync`). Es kommt keine Bibliothek dazu und es entstehen keine Kosten. Eine Quelle, die
  fehlt oder kaputt ist, ergibt nur bei sich selbst `null`.
  **Nur Technik:** keine Stand-ID, keine Supabase-Adresse, keine Zugangsdaten (Regel 15).
- Fernseher: `geraeteZustand()` liefert zusätzlich `bildschirm` und `bildschirme`.
- Kassen: Die Werte stammen aus dem Lebenszeichen, das der Live-Monitor ohnehin empfängt (Akku, Antwortzeit, Version, Person). Die letzte
  Buchung liest `KCLiveMonitor.letzteBuchung(id)` aus dem Ereignisstrom, und zwar nur den Zeitpunkt. Antwortzeit heute kommt aus
  `KCKassenStatistik`, höchstens einmal pro Minute geladen.
- Das Fenster hat keine eigene Abfrageschleife. Es liest `KCLiveMonitor.zustand()`, der ohnehin alle 5 s abfragt.

### Zu Hause (Fernmodus)

`/stand-geraete` wird schon gespiegelt (KC-PCM-LIVE-LEDS Stufe 4). Damit kommen alle Mini-PC- und Fernseher-Werte ohne zusätzliche
Supabase-Anfrage nach Hause. Unten steht „Werte über das Internet vom Stand · Stand vor …“. Zeitangaben werden als Uhrzeit vom Stand
gerechnet, nicht als „vor x s“ des Spiegels.

### Regel 11 (unbekannt / veraltet)

- Fehlt ein Wert, steht dort grau „unbekannt“, nie 0 und nie grün.
- „veraltet“ erscheint am Stand bei Werten älter als 20 s, zu Hause bei einem Stand älter als 120 s, beim Router ab 2 Std. ohne Lesen, bei der
  Antwortzeit ab 90 s, beim Akku ab 15 Min. und bei der Tagesstatistik ab 15 Min.
- Ein älterer Mini-PC ohne `miniPc` zeigt „unbekannt“. Dazu kommt der Hinweis, dass die Werte mit dem nächsten Mini-PC-Update kommen.

### Datenschutz (Regel 19)

Im Infofenster stehen keine Beträge, keine Bons, keine Artikel und keine Nachrichteninhalte. Der Test prüft das mit einer echten
Verkaufsmeldung, die Betrag und Artikel enthält.

### Dateien und Builds

- `pc-manager/kc-geraete-info.js` + `.css` (1.0.0, neu)
- `pc-manager/kc-geraete-leiste.js` 1.3.0 (Klick → Infofenster, merkt sich „seit wann“)
- `pc-manager/kc-live-monitor.js` 0.9.0 (Werte aus dem Lebenszeichen, `letzteBuchung`)
- jeweils identisch in `schulung/pc-manager`
- Mini-PC: `minipc-zustand.js` (neu), `run-manager-service.js`, `manager-companion/index.js` (`standGeraete`), `fernseher.js`

### Test und Definition of Done

`node tests/geraete-info.test.cjs` (im Workflow „Kassen-Marktbetrieb“). Geprüft werden:
- die Messung am Mini-PC
- `/stand-geraete` ohne Geheimnisse
- die Regeln für alle drei Geräte (hängt, weg, Standby, veraltet, unbekannt, zu Hause)
- im Browser: öffnen und schließen mit Escape und Klick daneben, Werte von Mini-PC, Kasse und Fernseher, keine Beträge, Mini-PC-Ausfall bei
  offenem Fenster, Schulungs-PC-Manager

`tests/geraete-leiste.test.cjs` prüft zusätzlich den neuen Klickweg und die Kasseninfo über den Knopf.

**DoD Stufe 1:** Tests grün in CI · beide PC-Manager gleich · Build-Kennungen erhöht · Doku · Freigabe des Mini-PC-Updates durch den
Betreiber am Mini-PC (Marktsperre bis 14.12.: kein `/update/freigeben` durch Agents).

## Stufe 2 (umgesetzt, 12.12.2026) – Neustart-Knöpfe am Stand

Unten im Infofenster steht „Wenn es klemmt“ mit festen Knöpfen. Jeder Knopf ist nur aktiv, wenn es wirklich klemmt. Graue Knöpfe sagen, warum.

| Gerät | Knopf | aktiv wenn | was passiert am Mini-PC |
|---|---|---|---|
| Mini-PC | Senden nach Hause neu anstoßen | Senden hängt, gestört oder Rückstand ohne Senden > 2 Min. | `StandBruecke.neuAnstossen()`: läuft sie, wird sie nur geweckt; hängt sie, startet eine neue Sendeschleife (Schleifennummer – die alte endet von selbst, nie zwei parallel). Nie das ganze schwarze Fenster. |
| Mini-PC | Router neu abfragen | Router-Fehler, nie gelesen oder > 2 Std. alt | vorhandener `routerZaehler.jetztLesen()` |
| Kasse | Kassen-Verbindung am Mini-PC neu starten | LED rot | `TabletKassenStart.dienstNeuStarten(id)`: KC-Sync-Dienst genau dieser Kasse (Port 47500 ff.) absichtlich stoppen und starten |
| Kasse | Kasse neu laden | LED rot oder Antwortzeit ≥ 3 s | Fernbefehl `neu_laden` (vorhandener Weg `remote_commands`). Die Kasse lädt erst in der nächsten Ruhepause (`KCProgrammVersion.neuLadenAnfordern`: kein Bon, kein Fenster, 2 Min. Ruhe) – nie mitten im Bezahlen. Schulungskasse ohne dieses Modul: sobald kein Bon offen ist. |
| Fernseher | Präsentation neu starten | LED rot | `Fernseher.neuStarten()` (nur Windows-Mini-PC) |
| Fernseher | An den Fernseher senden | immer (gibt es schon) | `KCFernseherManager.ueberDesignerSenden()` |

Ablauf (Regel 10):

1. Rückfrage: Gerätename groß (z. B. „KASSE 2“), was genau passiert, [Abbrechen] hat den Fokus.
2. Ausführen: `POST http://127.0.0.1:47392/geraete/neustart` mit `{aktion, ziel}`, nur mit Kopf `X-KC-Aktion: 1`, nur Loopback und lokale Herkunft.
   Der Baustein `geraete-neustart.js` kennt nur die fünf festen Aktionen, sperrt dieselbe Aktion am selben Gerät 30 s (gegen Mehrfachklicks)
   und wirft nie.
3. Nachkontrolle bis 60 s: Kasse/Fernseher → LED wieder grün; Senden → verbunden und ein Senden NACH dem Knopfdruck; Router → frisch gelesen
   ohne Fehler. Sonst „hat nicht geholfen“ mit dem nächsten Schritt (z. B. Tablet prüfen, schwarzes Fenster ansehen).
4. Protokoll: `geraete-neustarts.jsonl` im Datenordner (Zeit, Aktion, Gerät, am Stand/zu Hause, Ergebnis; höchstens 500 Zeilen). Die letzten fünf
   je Gerät stehen im Fenster (`GET /geraete/neustart-protokoll`). Keine Beträge, keine Inhalte.

Zu Hause (Fernmodus) sind die Knöpfe in Stufe 2 noch grau („nur am Stand“). Antwortet der Mini-PC nicht, sind alle Knöpfe grau – der Befehl käme
nicht an. Ein älteres Startprogramm ohne den Baustein antwortet 503 („Mini-PC-Update nötig“).

Builds: `kc-geraete-info` 1.1.0 (beide PC-Manager), `kc-programm-version` 1.1.0 (pos), `kc-sync-remote-command` 1.6.0 (pos, schulung/pos).
Test: `tests/geraete-neustart.test.cjs` (Baustein, Stand-Brücke, Kassen-Dienst, Fernseher, echter Manager-Dienst, Ruhepause der Kasse,
Knopfregeln, Browser: Rückfrage → Ausführen → „geholfen“ bzw. nach 60 s „hat nicht geholfen“, Sperrfrist).

**DoD Stufe 2:** Tests grün in CI · pos/schulung-pos und beide PC-Manager gleich · Builds erhöht · Doku · Mini-PC-Update gibt der Betreiber
selbst frei (Marktsperre bis 14.12.).

## Stufe 3 (umgesetzt, 12.12.2026) – harmlose Knöpfe von zu Hause

Zu Hause (PC-Manager im Fernmodus) sind nur die harmlosen Knöpfe aktiv: „Senden nach Hause neu anstoßen“, „Router neu abfragen“,
„Präsentation neu starten“. Die Kassen-Knöpfe bleiben grau („nur am Stand“). Die Werte stehen wie in Stufe 1 mit ihrem Alter da.

Weg eines Klicks zu Hause:

1. Rückfrage wie am Stand (Gerätename groß).
2. `KCFernmodus.auftrag('/geraete/neustart-harmlos', {aktion, ziel})` → Supabase `kc_stand_auftrag_anlegen` (Pfad in
   `kc_stand__auftrag_pfade()`, Migration `20261212_kc_stand_auftrag_geraete_neustart.sql`).
3. Die Stand-Brücke holt den Auftrag ab (Pfad steht in `AUFTRAG_PFADE`) und ruft am Mini-PC `POST /geraete/neustart-harmlos`.
   Diese Route nimmt nur Loopback-Aufrufe OHNE Origin-Kopf an (ein Browser schickt bei POST immer einen – so kann keine Webseite diesen Weg
   nutzen) und führt nur harmlose Aktionen aus (`nurHarmlos`). Kassen-Aktionen → 403 `nur_am_stand`, auch das wird protokolliert.
4. Protokoll am Mini-PC mit „von zu Hause“. Die Liste im Fenster gibt es nur am Stand (sie wird nicht gespiegelt).
5. Nachkontrolle zu Hause: 60 s + 60 s für den Spiegel (die Werte kommen über die Stand-Brücke verzögert), Bezug ist der Klick mit
   10 s Spielraum für eine abweichende Uhr am Stand. Meldet sich der Stand nicht, bleibt der Auftrag „unterwegs“ und wird ausgeführt,
   sobald der Mini-PC wieder online ist (nichts doppelt senden).

Ehrlich: Hängt das Senden ganz, kommt auch der Auftrag „Senden anstoßen“ von zu Hause nicht an (gleicher Weg). Das steht im Knopftext.

Voraussetzungen (sonst sagt das Fenster klar, warum es nicht geht):
- Migration `20261212_kc_stand_auftrag_geraete_neustart.sql` in Supabase eingespielt – sonst „Von zu Hause noch nicht freigeschaltet“.
- Mini-PC-Update am Stand (gibt der Betreiber selbst frei, Marktsperre bis 14.12.) – sonst „Mini-PC-Update nötig“.

Builds: `kc-geraete-info` 1.2.0 (beide PC-Manager), `kc-fernmodus` 1.0.6 (nur pc-manager; die Schulung hat keinen Fernmodus).
Test: `tests/geraete-neustart.test.cjs` Abschnitt 4b und Browserteil „zu Hause“.

**DoD Stufe 3:** Tests grün in CI · Builds erhöht · Doku · Migration liegt bei (Datenbankliste = Liste der Stand-Brücke, geprüft) ·
Mini-PC-Update gibt der Betreiber frei.
