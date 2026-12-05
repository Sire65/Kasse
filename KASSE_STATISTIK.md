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

## Stufe 4: PC-Manager (offline am Stand)

Live-Monitor im PC-Manager (und Schulungs-Manager): Reiter **„🧾 Live“ / „📈 Statistik“** wie in der Club-App. Daten kommen lokal
vom Mini-PC-Dienst (`GET http://127.0.0.1:47392/kassen-statistik`), ohne Internet. Beim Öffnen des Reiters wird alles geladen
(blättert, bis `vollstaendig`), danach jede Minute nur Neues (`seit=<bis>`), solange der Reiter offen ist.

- `shared/kc-kassen-statistik.js` (Build 1.0.0): der Zeichenblock `KST`/`kst*` ist eine **unveränderte Kopie** aus
  kc-clubapp `teile/kassenlive.js` (4.14.0, main fc8018d). Die Feldnamen setzt genau eine Stelle um (`ausDienst`: camelCase
  des Dienstes → Spalten des Club-Servers). Fehlende Werte bleiben unbekannt (null), nie 0.
- `pc-manager/kc-kassen-statistik-manager.js` + `kc-kassen-statistik.css` (Build 1.0.0): hängt die Reiter in den Live-Monitor
  ein. `kc-live-monitor.js` bleibt unverändert; seine Elemente werden nur in den Reiter „Live“ umgehängt. Die Tabellen-Hilfe des
  Managers ist für den Bereich abgeschaltet (`data-tablecore="off"`). Am breiten Bildschirm stehen die Kassen nebeneinander.
- Regel 11: Antwortet der Dienst nicht, steht **„Mini-PC-Dienst nicht erreichbar“** da (nie ✅). Schon geladene Werte bleiben
  sichtbar, sind dann aber als **veraltet** markiert, ebenso wenn der letzte erfolgreiche Abruf älter als 15 Min. ist.
- Unterschied zur Club-App: keine Verkaufsstriche in der Tagesleiste (lokal bewusst weggelassen, keine Buchungsdaten).
  Nur technische Werte.

**Gleichheit mit der Club-App (Festlegung Hansi 05.12.2026: Kopie mit Gleichheitstest, kein Modul über zwei Repos):**
`tests/fixtures/clubapp-kassenlive-kst.js` hält den Club-App-Block fest. `tests/kasse-statistik.test.cjs` prüft, dass der Block im
Modul Zeichen für Zeichen gleich ist, und zeichnet mit beiden dieselben Daten (Tabelle, Balken, Markttage, Leiste, Antwortzeit,
Akku). Liegt kc-clubapp daneben (`KC_CLUBAPP=<Pfad>` oder `../kc-clubapp`), wird auch gegen die echte Datei geprüft.
**Ändert die Club-App den Block (ab 4.15.0):** Block in die Festhaltung und ins Modul übernehmen (auch `schulung/shared/`),
Build-Kennung erhöhen.

Browsertest: `tests/kasse-statistik-browser.test.cjs`, nur gegen einen abgefangenen Test-Dienst (nie der echte Mini-PC).

**Einspielen:** nach Feierabend, zusammen mit Stufe 1 (der Endpunkt kommt mit Stufe 1). Wegen der Marktsperre im PC-Manager
„⬆️ Update für heute freigeben“ antippen.

## Stufe 4b: PC-Manager zu Hause (Fernmodus)

Fund Hansi (05.12.2026, PC-Manager zu Hause): Reiter „📈 Statistik“ ohne Werte. Zu Hause gibt es keinen Mini-PC-Dienst, der
Fernmodus lehnte `GET /kassen-statistik` mit „nur am Stand“ ab.

- Supabase-Funktion `kc_stand_statistik(p_stand, p_seit, p_limit)` (Migration `20261205_kc_kassen_statistik_lesen.sql`):
  liest die schon hochgeladenen Tabellen `kc_kassen_statistik_fenster`/`_tag` in **derselben Form wie der Mini-PC-Dienst**
  (camelCase, `seit`/`bis`/`vollstaendig`, Seitengrenze nie mitten in einem Zeitstempel). Nur angemeldete Admins der
  Organisation des Stands (`kc_stand__admin_org`, wie `kc_stand_spiegel`), nur lesen, kein anon, im Prüfregister.
  Kein zusätzlicher Spiegel – die Daten liegen ohnehin in Supabase.
- `pc-manager/kc-fernmodus.js` (Build 1.0.3): `GET /kassen-statistik` → `kc_stand_statistik`, dazu `fernmodus.sekundenSeitMeldung`.
- `shared/kc-kassen-statistik.js` (Build 1.0.1): zeigt „vom Stand über Supabase“. Meldet sich der Stand länger als 15 Min.
  nicht (oder unbekannt), sind die Werte **veraltet** – auch wenn der Abruf selbst frisch ist (Regel 11).
- Test: `tests/kasse-statistik-fernmodus.test.cjs`. Werte gibt es erst, wenn der Mini-PC am Stand die Stufen 1–2 installiert hat.

## Nächste Stufen

3. (erledigt, siehe oben) Club-App-Reiter „📈 Statistik“ in Kassen live (selbst gezeichnetes SVG)
4. (erledigt, siehe oben) Dieselbe Ansicht im PC-Manager (offline am Stand)

## Befund nebenbei

`pruneOperationalData()` (live_event_log 30 Tage, Lag 7 Tage) wird derzeit **nirgends aufgerufen**. Diese
Aufbewahrung greift also nicht. Nicht stillschweigend eingeschaltet, Entscheidung Hansi 05.12.2026: nicht jetzt, eigener Schritt nach dem Markt.
Die Statistik-Fenster sind davon nicht betroffen, sie räumen sich selbst nach 90 Tagen auf.

Test: `tests/kasse-statistik.test.cjs` und `tests/kasse-statistik-browser.test.cjs` (im Ablauf kassen-marktbetrieb.yml).
