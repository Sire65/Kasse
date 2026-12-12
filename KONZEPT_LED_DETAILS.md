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

## Stufe 2 (geplant) – Neustart-Knöpfe am Stand

- Mini-PC: „Senden nach Hause neu anstoßen“ startet nur die Stand-Brücke neu. „Router neu abfragen“ ist das vorhandene `router-jetzt`. Es
  gibt keinen Neustart des ganzen schwarzen Fensters.
- Kasse: „Kassen-Verbindung am Mini-PC neu starten“ startet den KC-Sync-Dienst der Kasse (Port 47500 ff.) neu. „Kasse neu laden“ geschieht nur
  in der nächsten Ruhepause, wie beim Update.
- Fernseher: „Präsentation neu starten“ und „An den Fernseher senden“ (gibt es schon).
- Ablauf (Regel 10):
  1. Knopf nur aktiv, wenn es klemmt.
  2. Rückfrage mit großem Gerätenamen.
  3. Ausführen.
  4. Nachkontrolle bis 60 s, ob die LED wieder grün wird. Sonst erscheint „hat nicht geholfen – nächster Schritt“.
  5. Protokoll.

## Stufe 3 (geplant) – von zu Hause

Nur die harmlosen Knöpfe laufen über den Auftragsweg der Stand-Brücke: Senden anstoßen, Router abfragen, Präsentation neu starten. Ihre Pfade
kommen in `AUFTRAG_PFADE`. Die Werte stehen mit ihrem Alter da.
