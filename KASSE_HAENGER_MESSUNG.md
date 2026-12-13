# Hänger-Messung an den Kassen (KC-KASSE-HAENGER-MESSUNG, 13.12.2026)

**Wunsch Hansi:** „Merkst du, ob die Kassen bei der Bearbeitung am Stand Hänger haben? – Messung einbauen, aber vorsichtig, nix kaputtmachen.“

## Was gemessen wird (nur Zahlen, nur Technik)

| Wert | Bedeutung |
|---|---|
| Hänger (`haenger_anzahl`, `haenger_ms_max`) | Der Bildschirm der Kasse reagierte länger als **1 Sekunde** nicht (Anzahl und längster in ms). Bildschirm aus / Standby und Lücken über 30 s zählen nicht. |
| Bon speichern (`speichern_anzahl`, `speichern_ms_max`) | Wie lange das Speichern eines Bons auf dem Tablet dauerte (vom Antippen „bezahlt“ bis gespeichert). |

Keine Bons, Beträge, Artikel oder Namen. `null` = unbekannt (Kasse oder Mini-PC noch ohne Update), nie „0“.

## Weg der Zahlen

1. **Tablet** `pos/kc-haenger-messung.js` misst (Zeitgeber alle 250 ms; Bon-Dauer über die vorhandene Markierung `sale-in-progress` von `app.js` – `app.js` ist unverändert).
2. **Lebenszeichen** `pos/kc-sync-live-event.js` (0.8.0) hängt die Zahlen als `tempo` an – kein eigener Netzverkehr, keine neue Ereignisart.
3. **Mini-PC** `manager-companion/kassen-statistik.js` summiert je 5-Minuten-Fenster (Spalten werden beim ersten Gebrauch angelegt).
4. **Zuhause** Migration `20261213_kc_kassen_statistik_tempo.sql`: vier Spalten in `kc_kassen_statistik_fenster`, `kc_stand_statistik_melden` übernimmt sie.

## Sicherheit / Vorsicht

- Alles in try/catch; fehlt oder klemmt die Messung, geht das Lebenszeichen wie bisher ohne `tempo`.
- Ein Fenster ohne Messwerte (Neustart, ältere Kasse) überschreibt vorhandene Werte nicht mit `null`.
- Rechte, RLS und Prüfregister unverändert; nur `kc_stand_statistik_melden` ersetzt (gleiche Signatur).

## Tests

`tests/kasse-haenger-messung.test.cjs` (in „Kassen-Marktbetrieb“).

## Rückweg

`kc_stand_statistik_melden` aus `20261212_kc_kassen_statistik_buchungen.sql` einspielen, Spalten löschen (siehe Ende der Migration); `kc-haenger-messung.js` aus Seite und Zwischenspeicher nehmen.
