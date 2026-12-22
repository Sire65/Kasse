# Offene Punkte – Kasse und PC-Manager

**Stand: 22.12.2026, live: r168** (`0.31.3.6-r168-zettel`). Grundlage: Durchsicht der Chats seit 08.12. und Prüfung des Programms.

**Regel für jeden Chat:** Am Anfang hier nachsehen. Am Ende erledigte Punkte abhaken (mit Build und PR), neue eintragen und den Stand oben anpassen.
Dieses Repo ist öffentlich: keine Namen, Schlüssel, Beträge oder Mitgliederdaten eintragen.

Einzelheiten zu den Kürzeln (K, H, M, N): `PRUEFUNG_FUENF_KORREKTUR.md`.

## 1. In Arbeit

- [x] r163–r166 (PR #254): Wechselgeld halbe-halbe je Kasse (M3), keine halbe Portion bei Happy Hour oder Aktion (N1), Kassennummer in der Rechnungsnummer (N2), Programmstand je Bon (N14), N24 dokumentiert.
- [x] r167 (PR #255): Schulungskasse aus der echten Kasse gebaut (N25). Ohne Feierabend, Übungsmodus fest.

- [x] r169: Statistik zeigt den Wechsel der Warengruppe, Handbuch Kapitel 8, „Admin“-Texte im PC-Manager ersetzt (Abschnitt 5).

## 2. Fehler, gefunden am 22.12.

Behoben und eingespielt mit r168 (PR #257). Einzelheiten: `PRUEFUNG_FUENF_KORREKTUR.md`, Abschnitt r168.

- [x] **Falsche Meldung bei ungültigem QR-Zettel** (r168): Das Tablet sagt wieder „QR-Zettel dieser Kasse neu scannen“. Der Schutz aus H1 bleibt.
- [x] **Dashboard im PC-Manager zu breit** (r168): passt von 900 bis 1920 px, auch mit großen Beträgen. Auch im Schulungs-PC-Manager.
- [x] `tests/park-verbinden.test.cjs` an den heutigen Programmtext angepasst (r168).
- [x] `kassen-start-datenwege`, `kassen-start-dauerhaft` und `park-verbinden` laufen in der GitHub-Prüfung, eigener Job `kassen-start` (r168).
- [ ] Nach dem Einspielen am Stand: ein Tablet mit altem Zettel öffnen und die Meldung ansehen.

## 3. Betreiber

**Supabase, nach Marktschluss** (am 22.12. eingespielt und in Supabase nachgeprüft; im echten Betrieb noch nicht benutzt)
- [x] Edge Function `kc-finance-bridge` veröffentlicht (M15), Fassung 19, gleich mit dem Repo. Rückweg: Fassung aus Commit 83659da
- [x] Migration `20261221_kc_pcm_tabellen_sperrliste.sql` (M16)
- [x] Migration `20261222_kc_stand_auftrag_nachricht_entfernen.sql` (N10)
- [ ] Im Betrieb ansehen: eine Geldübergabe zweimal senden – die zweite Antwort ist OK, der Status bleibt

- [ ] Migration `20261222_kc_kassen_statistik_wechsel_lesen.sql` (r169): nur Lese-Funktion, damit der PC-Manager auch zu Hause die Wechsel zeigt. Am Stand nicht nötig

**Am Stand-PC** (aus den Chats übernommen, vor Ort nicht geprüft)
- [ ] Sicherung auf USB und zweite Kopie, bevor Tablets geleert werden
- [ ] Mini-PC starten, Update freigeben, alle Geräte auf denselben Stand bringen
- [ ] Kasse 1 neu koppeln
- [ ] Steuernummer und Anschrift eintragen, Finanzamt-Export mit echten Daten testen
- [ ] Verzehraufstellung mit echten Daten prüfen

**Am Tablet ausprobieren** (aus den Chats übernommen)
- [ ] r163–r168: zuerst PC-Manager, dann Kassen aktualisieren. Die Prüfpunkte stehen je Build in `PRUEFUNG_FUENF_KORREKTUR.md`
- [ ] Schulungskasse am iPad: Scannen im Vollbild (Befund 09.09.2026)
- [ ] Bon-Zeile, Favoriten, Warnung bei Ausfall des Kassen-PCs, Schulungssperre, persönliche Einstellungen

**Entscheiden**
- [ ] EC-Karte
- [ ] Akku-Anzeige (braucht eine Android-App oder https)

## 4. Steuerberater

- [ ] K1 (TSE) und K2 (Angaben auf dem Bon) – zuerst klären
- [ ] M12 (Entnahmen im Abschluss)
- [ ] Pfandspende

## 5. Noch zu bauen

- [ ] H7: Gutscheinverkauf und Wechselgeld-Einlage als eigene Buchung (Konzept nötig)
- [ ] M19: lückenlose Protokolle (Konzept nötig)
- [ ] Signierung von Storno, Reklamation, Trinkgeld und Entnahme (nach K1)
- [ ] N20, Teil Regel 3: Ausgabegefäß-Modul umhüllt den Rezept-Kern (Architekturentscheidung)
- [ ] Tablet-Neustart ohne Kassen-PC: Bildschirm bleibt leer, bis der PC läuft (`SUPERGAU_PRUEFUNG.md`)
- [x] Statistik im PC-Manager zeigt den Warengruppen-Wechsel (r169, `KASSE_HAENGER_MESSUNG.md`). Offen: Statistik-Reiter der Club-App (anderes Repo)
- [x] Handbuch: Kapitel 8 Artikel, Etiketten, Sicherung; Rest-Texte „Admin“ im PC-Manager ersetzt (r169)
- [ ] Geplanter Preis: Steht ein Artikel in der Preishistorie, überschreibt sie beim nächsten Öffnen einen im Reiter „Verkauf“ geänderten Preis (`applyScheduledPrices`, gefunden mit r169; im Handbuch 8.2 beschrieben)

## 6. Entschieden, nicht ändern

- N24: Tippflächen bleiben, wie sie sind
- PIN vierstellig, `KCManagerAppVersion` „V0.31.2.5“
- Becher 7 %, Pfand 19 %, Trinkgeld = TrinkgeldAN mit Schlüssel 5

## 7. Letzte Gesamtprüfung (22.12., r162)

340 Testdateien: 334 grün, 3 rot (Abschnitt 2, mit r168 behoben), 3 nicht ausführbar, weil Dateien fehlen (`konsolidierung-praesentationen`, `laufschrift-wetter-programm`, `uebergabeprotokoll-e2e`).
Tests mit Netzwerkadresse brauchen eine echte LAN-Adresse, die `stand-*`-Tests eine Test-Datenbank (`KC_TEST_PG`). Nicht geprüft: echte Tablets, Mini-PC, Drucker.
