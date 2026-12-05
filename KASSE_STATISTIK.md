# Kassen-Statistik – Stufe 1 (KASSE-STATISTIK, 05.12.2026)

Anlass: Weihnachtsmarkt 05.12.2026. „Kassen live“ zeigt nur den Augenblick. Wie oft und wie lange eine Kasse
wirklich weg war, ob nur der Bildschirm dunkel war und wie träge das WLAN antwortete, war nicht nachzulesen.

## Was gemessen wird

**Tablet (pos/kc-sync-live-event.js, Build 0.5.0):** misst, wie lange der Mini-PC für die Antwort auf ein
Lebenszeichen braucht, ohne darauf zu warten. Der Wert reist im **nächsten** Lebenszeichen als `antwortMs` mit
und wird genau einmal gemeldet. Ging der Bildschirm während der Anfrage aus, wird nicht gemessen (das wäre die
Pause des Browsers, nicht die Leitung). WLAN-Stärke und Datenrate kann ein Browser nicht lesen.

**Mini-PC (manager-companion/kassen-statistik.js):** fasst je Kasse und 5-Minuten-Fenster zusammen:

| Spalte | Bedeutung |
|---|---|
| lebenszeichen | Anzahl Lebenszeichen |
| antwort_ms_typisch / antwort_ms_max | Median und langsamste Antwortzeit (Werte über 120 s werden verworfen) |
| sek_verbunden / sek_standby / sek_weg | Sekunden je Zustand |
| abbrueche / standby_wechsel | connection_lost bzw. screen_off |
| akku_min | niedrigster gemeldeter Akkustand, leer wenn unbekannt (nie angenommen) |

Zustände: *verbunden* (die Kasse meldet sich), *Standby* (screen_off), *weg* (connection_lost, also 30 s
nach dem letzten Lebenszeichen). Länger als 30 Min. *weg* oder 4 Std. *Standby* wird nicht weitergezählt
(Feierabend, Tablet aus). Dann ist verbunden + Standby + weg < 300 s im Fenster, sichtbar und nicht als OK
geschönt.

Geschrieben wird jede Minute (Neustart kostet höchstens eine Minute), beim Beenden sofort.

## Tabellen (Schema 28)

- `kassen_statistik_fenster`: 5-Minuten-Fenster, **90 Tage** (räumt sich täglich selbst auf)
- `kassen_statistik_tag`: Tagessumme je Kasse (Berliner Tag), **ganze Saison**

Nur technische Werte: keine Bons, Beträge, Artikel oder Namen (auch der Bedienername aus dem Lebenszeichen
wird nicht übernommen). Der Marktstart-Reset leert die Statistik nicht (Saisonvergleich).

## Abruf

`GET /kassen-statistik?seit=<geaendertUm>&limit=` liefert `{ fensterMinuten, fenster[], tage[], bis, vollstaendig }`.
Mit `seit=<bis>` der letzten Abfrage kommt nur Neues: für die Stand-Brücke (Stufe 2) und den PC-Manager (Stufe 4).

## Festlegungen (Hansi, 05.12.2026)

- Sichtbar wie „Kassen live“
- Aufbewahrung 90 Tage Fenster, Tagessummen ganze Saison
- Akku-Kurve: ja, wo das Tablet den Akku meldet
- Antwortzeit „zäh“: gelb ab 1 s, rot ab 3 s (Hilfslinien 200 ms / 1 s)

## Stufe 2: Hochladen (Stand-Brücke)

`stand-bruecke.js` `_statistikMelden()`: alle 5 Minuten, nur Neues seit dem Merker `statistikBis` (Merkstelle, übersteht
Neustart und Netzausfall). Supabase: `supabase/migrations/20261205_kc_kassen_statistik.sql`. Die Tabellen
`kc_kassen_statistik_fenster` (90 Tage) und `kc_kassen_statistik_tag` (Saison), Schreiben nur über
`kc_stand_statistik_melden` mit Stand-Geheimnis. Lesen nur der Club-Server (service_role). Fehlt die Migration, versucht die
Brücke es erst nach einer Stunde wieder, sonst passiert nichts.

**Reihenfolge beim Einspielen:** erst die Migration in Supabase, dann Mini-PC, dann Club-App.

## Stufe 3: Club-App (4.14.0, Repo kc-clubapp)

Reiter „📈 Statistik“ in Kassen live, Server-Aktion `kassen_statistik`: Überblick-Tabelle, Tagesleiste, Antwortzeit-Kurve,
„weg“ gegen „dunkel“, Akku-Kurve, Markttage im Vergleich (selbst gezeichnetes SVG).

## Nächste Stufen

3. (erledigt, siehe oben) Club-App-Reiter „📈 Statistik“ in Kassen live (selbst gezeichnetes SVG)
4. Dieselbe Ansicht im PC-Manager (offline am Stand)

## Befund nebenbei

`pruneOperationalData()` (live_event_log 30 Tage, Lag 7 Tage) wird derzeit **nirgends aufgerufen**. Diese
Aufbewahrung greift also nicht. Nicht stillschweigend eingeschaltet, Entscheidung offen.

Test: `tests/kasse-statistik.test.cjs` (im Ablauf kassen-marktbetrieb.yml).
