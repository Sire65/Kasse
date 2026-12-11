# PC-Manager am Stand: ohne Eintippen starten (KC-PCM-AUTO-ANMELDUNG, KC-PCM-ANGEMELDET-BLEIBEN)

**Stand: 03.12.2026 · Weihnachtsmarkt**

## Warum

Am Stand geht abends per Zeituhr der Strom weg, morgens startet alles von selbst. (Abends vorher sauber herunterfahren: siehe [FEIERABEND_STAND_PC.md](FEIERABEND_STAND_PC.md).) Kassen und
Fernseher liefen schon ohne Zutun, aber im PC-Manager musste jemand

1. die **Master-PIN** eingeben und
2. sich bei **Supabase** anmelden (E-Mail + Passwort).

Ohne die Supabase-Anmeldung fehlten im PC-Manager Tagesabschluss-Upload, Money-Butler-Eingang,
Etiketten usw.

## Einmal einrichten (am Mini-PC, schwarzes Fenster läuft)

1. PC-Manager öffnen, Master-PIN eingeben und **„Auf diesem PC angemeldet bleiben“** anhaken.
2. Oben rechts auf **„Supabase“** klicken, E-Mail und Passwort eingeben. **„Auf diesem PC angemeldet
   bleiben“** ist schon angehakt. Dann auf **Anmelden** klicken.
3. Fertig. Im Supabase-Fenster steht jetzt **„✓ Automatische Anmeldung an diesem PC eingerichtet“**.

Ab jetzt öffnet sich der PC-Manager nach dem Einschalten ohne PIN und meldet sich selbst bei Supabase an.
Ist der 4G-Router morgens noch nicht online, versucht er es alle 30 Sekunden erneut, bis die Ampel grün ist.

## Wo liegt das Passwort?

* Das Passwort wird **nur auf dem Mini-PC** gespeichert, im Datenordner des Kassenprogramms
  (`%LOCALAPPDATA%\KC-MarktKasse\tablet-kassen\supabase-manager-zugang.json`), genau wie das Router-Passwort.
* Es liegt **nicht** im Programmordner, **nicht** auf GitHub (das Repository ist öffentlich!),
  **nicht** in Supabase und **nicht** im Browser-Speicher. Es steht auch nie im schwarzen Fenster.
* Vor dem Speichern wird das Passwort einmal bei Supabase geprüft. Ist es falsch, wird nichts gespeichert.
* Der Manager-Dienst schickt das Passwort nur an die eingetragene `*.supabase.co`-Adresse und gibt dem
  PC-Manager nur die Sitzung zurück, nie das Passwort. Die Stelle antwortet nur dem PC selbst, nicht den
  Tablets im WLAN und keiner fremden Webseite.

## Wieder ausschalten

* **Supabase:** Im Supabase-Fenster auf **Abmelden** klicken. Das löscht auch die gespeicherten Zugangsdaten
  (mit Rückfrage).
* **Master-PIN:** Oben rechts auf den **🔒-Knopf** klicken. Der Manager ist sofort gesperrt, und ab dem
  nächsten Start wird die PIN wieder abgefragt.
* Wird eine **neue Master-PIN** festgelegt, gilt „angemeldet bleiben“ automatisch nicht mehr.
* **Supabase-Passwort geändert?** Dann lehnt Supabase die gespeicherten Daten ab. Die Ampel bleibt gelb,
  und der PC versucht es nicht endlos. In diesem Fall einmal abmelden und neu anmelden.

## Bewusst so

* **Zu Hause** (ohne schwarzes Fenster) gibt es keinen Manager-Dienst. Dort bleibt die Sitzung wie bisher
  im Browser gespeichert und wird automatisch erneuert, eine Passwort-Speicherung gibt es dort nicht.
* Wer am Stand-PC sitzt, kommt mit „angemeldet bleiben“ ohne PIN in den Manager. Darum den Mini-PC nicht
  unbeaufsichtigt lassen und am Saisonende mit 🔒 wieder sperren.
* **Nebenbei behoben:** Liefen mehrere Supabase-Abfragen gleichzeitig mit abgelaufenem Zugangsschlüssel,
  erneuerte jede für sich. Supabase beendet dann die Sitzung („Already Used“). Jetzt erneuert nur eine,
  die anderen warten darauf.

## Router braucht morgens länger als der PC (KC-NETZ-SPAETER-DA)

Kommt morgens der Strom, ist der Mini-PC oft schneller oben als der TP-Link-4G-Router mit WLAN und
Mobilfunk (ca. 1–3 Minuten). **Eine feste Wartezeit in den Startdateien gibt es bewusst nicht.** Stattdessen
startet alles sofort, und alles, was Netz braucht, versucht es selbst erneut:

| Teil | Ohne Router beim Start | Sobald der Router da ist |
|---|---|---|
| Fernseher-Präsentation | läuft sofort (hängt per HDMI am PC, braucht kein Netz) | – |
| Kassen-Dienste am PC | laufen sofort und lauschen auf allen Netzwerkkarten | Tablets verbinden sich von selbst |
| PC-Adresse für Tablets/QR-Prüfung | Meldung „Keine WLAN-Adresse“ | **neu:** wird alle 15 s neu geprüft, Meldung verschwindet von selbst, kein Fenster-Neustart nötig |
| Update-Prüfung beim Start | 4 Versuche, dann Start mit der vorhandenen Version | beim nächsten Start |
| Stand-Brücke (Buchungen nach Hause) | „gestört – wird nachgereicht“ | holt alles nach |
| PC-Manager-Anmeldung bei Supabase | Ampel gelb | **neu:** alle 30 s neuer Versuch, dann grün |
| 4G-Zähler | „Router nicht lesbar“ | beim nächsten Lesen (stündlich) |

**Am Router einmal prüfen** (Weboberfläche `192.168.1.1`):
* **SIM-PIN** ausgeschaltet oder im Router gespeichert. Sonst baut er nach Strom-aus keine Verbindung auf.
* Mobilfunk-Verbindung auf **automatisch / immer verbunden** (nicht „bei Bedarf“ oder „manuell“).
* **DHCP-Reservierung** für den Mini-PC (immer dieselbe Adresse). Sonst passen die QR-Zettel nicht mehr.
  Ob es klappt, sieht man nach dem Start: Steht keine Meldung „PC-ADRESSE HAT SICH GEÄNDERT“ da, passt es.

## Technik

| Teil | Datei |
|---|---|
| Zugangsdaten prüfen/speichern/anmelden (Manager-Dienst) | `markt-kasse-suite/backend-source/supabase-zugang.js` |
| Aktionen `supabase-zugang-status/-einrichten/-entfernen`, `supabase-auto-anmelden` | `run-manager-service.js`, `serve-frontend.js` (nur vom PC selbst, `X-KC-Aktion`) |
| Automatisch anmelden, Erneuerung nur einmal gleichzeitig | `pc-manager/kc-manager-supabase-status.js` |
| Master-PIN „angemeldet bleiben“, Schloss-Knopf | `pc-manager/app.js`, `pc-manager/index.html` |
| PC-Adresse neu prüfen, bis das WLAN steht | `markt-kasse-suite/backend-source/kassen-start.js` (`_pruefeAdresseErneut`) |
| Tests | `tests/supabase-zugang.test.cjs`, `tests/pc-manager-auto-anmeldung-browser.test.cjs`, `tests/netz-spaeter-da.test.cjs` (Workflow „Kassen Marktbetrieb“) |
