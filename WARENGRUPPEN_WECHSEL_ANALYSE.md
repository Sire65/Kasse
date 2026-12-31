# r202 – Wechsel der Warengruppe: Grafik, Tabelle, Ursachen

Stand: 31.12.2026 · Feature-ID: KC-PCM-WECHSEL-ANALYSE

**Wunsch des Betreibers:** Im PC-Manager sehen, wie lange der Wechsel der Warengruppe dauert und warum er gerade lange dauert.
**Vorgabe:** An der laufenden Kasse nichts Laufendes verändern, nichts blockieren, die Kasse nicht langsamer machen.

## Wo

PC-Manager → Dashboard → Register **⏱️ Warengruppen-Wechsel** (neben der Verkaufstafel). Geladen wird erst, wenn das Register offen ist.
In der Schulung gibt es das Register nicht (wie bei der Verkaufstafel).

## Weg der Werte

| Teil | Was |
|---|---|
| Kasse `pos/kc-haenger-messung.js` 1.2.0 | Zerlegt jeden Wechsel in Warten, Rechnen, Zeichnen, Bilder. Hört nur zu. `app.js` und das Senden der Buchungen sind unverändert. Die Werte reisen im vorhandenen Lebenszeichen mit (`tempo.w`), kein eigener Netzverkehr. |
| Mini-PC `kassen-statistik.js` | Tabelle `kassen_wechsel`, 90 Tage, `GET /kassen-wechsel?seit=`. Wiederholte Meldungen zählen einmal. |
| Stand-Brücke | `_wechselMelden` alle 5 Minuten, getrennt von der Statistik. |
| Supabase `20261231_kc_kassen_wechsel.sql` | Neue Tabelle (RLS an) und zwei Funktionen. Ändert nichts Vorhandenes. |
| PC-Manager `kc-wechsel-analyse.js`, Fernmodus 1.0.8 | Register; zu Hause kommen dieselben Werte aus Supabase. |

Gespeichert werden nur Technik und der Name der Warengruppe (Freigabe des Betreibers 31.12.2026), keine Bons, Beträge, Artikel oder Personen.

## Regeln für die wahrscheinliche Ursache (ab 1 Sekunde, erste passende gilt)

1. Bilder brauchten mindestens die halbe Zeit: Kasse gerade neu geladen, sonst WLAN langsam (Antwortzeit in den 5 Minuten ab 1 s), sonst „Bilder kamen spät“.
2. Warten und Rechnen brauchten mindestens die halbe Zeit: Bon wurde gerade gespeichert, Tablet gerade aufgewacht, Kasse gerade neu geladen, lange Warteschlange (ab 20 Bons), sonst „Tablet überlastet, Auslöser unbekannt“.
3. Zeichnen brauchte mindestens die halbe Zeit: Bildaufbau dauert.
4. Sonst „Unbekannt“. Das ist eine Zuordnung, kein Beweis.

## Grenzen

- Werte von Kassen vor r202 gibt es nur als längster Wechsel je 5 Minuten (hohler Punkt, ohne Bilder, Ursache unbekannt).
- Die Werte sind für Wechsel über die Gruppenleiste, nicht über Pfand-Knopf oder Scanner.
- „mind.“: Es wurde weitergetippt oder der Bildschirm ging aus, bevor alle Bilder da waren.
- Ist die Kasse länger als 5 Minuten ohne Verbindung zum Mini-PC, gehen einzelne Wechsel verloren. Buchungen sind davon nicht betroffen.

## Einspielen

1. Migration in Supabase, 2. Merge (Mini-PC, Kasse und PC-Manager holen sich den Stand selbst). Die Reihenfolge ist unkritisch: Fehlt ein Teil, nennt das Register den Grund.

## Definition of Done

- [x] Test `tests/manager-wechsel-analyse.test.cjs`: Tablet, Mini-PC, Brücke, Ursachen, echte Kasse und echter PC-Manager im Browser
- [x] Migration in einer Test-Datenbank (PostgreSQL 16) ausgeführt: Rechte, falsches Geheimnis, fremder Verein, doppelte Meldung
- [x] Tempovergleich r201 gegen r202 (Rechenleistung ein Sechstel, je 90 Wechsel): Klick 38,2 / 37,7 ms, bis gezeichnet 58,6 / 57,5 ms – kein messbarer Unterschied
- [x] Migration in Supabase eingespielt (31.12.2026, Rechte und RLS geprüft)
- [ ] Werte vom echten Tablet am Markttag gesehen

## Rückweg

`kc-haenger-messung.js` 1.1.0 zurück in Seite und Zwischenspeicher, Skript und Stil `kc-wechsel-analyse` aus `pc-manager/index.html` nehmen. Datenbank: Ende der Migration.
