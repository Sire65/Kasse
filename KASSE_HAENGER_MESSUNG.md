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

## Ergänzung: Wechsel der Warengruppe (KC-KASSE-WECHSEL-MESSUNG, 15.12.2026)

**Wunsch Hansi:** Mitglieder sagten, der Wechsel der Warengruppe habe manchmal länger gedauert – „bau die Messung für den Warengruppen-Wechsel ein“.

| Wert | Bedeutung |
|---|---|
| Wechsel (`wechsel_anzahl`, `wechsel_ms_max`) | Wie oft an der Kasse die Warengruppe gewechselt wurde und wie lange der längste Wechsel dauerte (vom Antippen des Gruppenknopfs bis die neue Artikelfläche gezeichnet ist, in ms). |

- **Tablet** `pos/kc-haenger-messung.js` **1.1.0**: hört beim Antippen eines Knopfs in der Gruppenleiste (`#categories`) nur zu – hält nichts an, ändert nichts, `app.js` bleibt unverändert. Der Knopf der schon gewählten Gruppe zählt nicht. Welche Gruppe es war, wird nicht festgehalten.
- **Lebenszeichen** unverändert (0.8.0): `tempo` bringt jetzt zusätzlich `g` / `gMax` mit.
- **Mini-PC** `kassen-statistik.js`: zwei weitere Spalten, beim ersten Gebrauch angelegt. Eine Kasse mit der Messung 1.0.0 schickt `g` nicht – dort bleiben die Wechsel `null` (unbekannt), nie 0.
- **Zuhause** Migration `20261215_kc_kassen_statistik_wechsel.sql` (eingespielt): zwei Spalten, `kc_stand_statistik_melden` übernimmt sie (sonst wörtlich die Funktion vom 13.12.).
- **Nicht gemessen:** Wechsel über den Pfand-Knopf oder den Scanner (nur die Knöpfe der Gruppenleiste). Kürzere Wechsel als der längste im 5-Minuten-Fenster sieht man nicht einzeln, nur Anzahl und Höchstwert.
- **Anzeige (r171, KC-PCM-STATISTIK-BEDIENTEMPO und KC-KASSE-WECHSEL-ANZEIGE):** PC-Manager → Live-Monitor → 📈 Statistik → „Bedienung am Tablet“. Je Kasse Anzahl und längster Wert für Wechsel, Hänger und Bon-Speicherung, dazu Uhrzeit des längsten Wechsels, Messdauer und die Zeiten mit langsamer Bedienung. Ohne Messung steht „unbekannt“, nie 0, und fehlt sie ganz, ein roter Hinweis. Zu Hause braucht es die Migration `20261222_kc_kassen_statistik_tempo_lesen.sql`. Tests: `tests/kasse-statistik-bedientempo.test.cjs`, `tests/kasse-wechsel-anzeige.test.cjs`. Die Club-App zeigt die Werte noch nicht.
- **Test:** `tests/kasse-wechsel-messung.test.cjs` (in „Kassen-Marktbetrieb“), mit echter Kasse im Browser (Finger und Maus, Kasse und Schulung).

- **Seit 1.2.0 (r202):** zusätzlich jeder einzelne Wechsel mit Abschnitten, Bildern und Name der Warengruppe, siehe `WARENGRUPPEN_WECHSEL_ANALYSE.md`. `g` / `gMax` bleiben unverändert.

### Definition of Done
- [x] Messung an der Quelle (bestehendes Mess-Skript erweitert, kein zweiter Weg)
- [x] Tests grün, bestehende Hänger-/Statistik-Tests unverändert grün
- [x] Build-Kennung 1.1.0 atomar in Seite und Zwischenspeicher (Kasse, Schulung, Rechner)
- [x] Migration in Supabase eingespielt (15.12.2026, in der Datenbank geprüft: zwei Spalten, Prüfregel, Rechte und RLS unverändert)
- [ ] Werte vom echten Tablet am Markttag gesehen

### Rückweg der Ergänzung
`kc_stand_statistik_melden` aus `20261213_kc_kassen_statistik_tempo.sql` einspielen, zwei Spalten löschen (siehe Ende der Migration); `kc-haenger-messung.js` 1.0.0 zurück in Seite und Zwischenspeicher.

## Rückweg

`kc_stand_statistik_melden` aus `20261212_kc_kassen_statistik_buchungen.sql` einspielen, Spalten löschen (siehe Ende der Migration); `kc-haenger-messung.js` aus Seite und Zwischenspeicher nehmen.
