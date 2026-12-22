# Offene Punkte – Kasse und PC-Manager

**Stand: 22.12.2026, live: r167** (`0.31.3.6-r167-schulung`). Grundlage: Durchsicht der Chats seit 08.12. und Prüfung des Programms.

**Regel für jeden Chat:** Am Anfang hier nachsehen. Am Ende erledigte Punkte abhaken (mit Build und PR), neue eintragen und den Stand oben anpassen.
Dieses Repo ist öffentlich: keine Namen, Schlüssel, Beträge oder Mitgliederdaten eintragen.

Einzelheiten zu den Kürzeln (K, H, M, N): `PRUEFUNG_FUENF_KORREKTUR.md`.

## 1. In Arbeit

- [x] r163–r166 (PR #254): Wechselgeld halbe-halbe je Kasse (M3), keine halbe Portion bei Happy Hour oder Aktion (N1), Kassennummer in der Rechnungsnummer (N2), Programmstand je Bon (N14), N24 dokumentiert.
- [x] r167 (PR #255): Schulungskasse aus der echten Kasse gebaut (N25). Ohne Feierabend, Übungsmodus fest.

## 2. Fehler, gefunden am 22.12.

- [ ] **Falsche Meldung bei ungültigem QR-Zettel** (seit r143): Das Tablet zeigt „PC nicht erreichbar“ statt „QR-Zettel dieser Kasse neu scannen“. Ursache: Die 403-Antwort in `markt-kasse-suite/backend-source/device-companion/index.js` (`!tor.ok`) hat keinen CORS-Kopf, der Browser gibt den Status nicht weiter. Den Schutz aus H1 dabei nicht aufweichen. Nachweis: `kassen-start-datenwege` (30/31), `kassen-start-dauerhaft` (54/55).
- [ ] **Dashboard im PC-Manager zu breit** bis etwa 1500 px Fensterbreite (284 px zu viel bei 1280 px). Ursache: `.dashboard-grid` in `pc-manager/styles.css` mit `1fr 1fr` und 600 px breiten Diagrammen. Vorschlag: `minmax(0,1fr)`.
- [ ] `tests/park-verbinden.test.cjs` ist veraltet (sucht einen alten Variablennamen). Die Funktion selbst ist in Ordnung.
- [ ] `kassen-start-datenwege`, `kassen-start-dauerhaft` und `park-verbinden` in die GitHub-Prüfung aufnehmen. Sie laufen dort bisher nicht.

## 3. Betreiber

**Supabase, nach Marktschluss** (am 22.12. nachgesehen: noch nicht eingespielt)
- [ ] Edge Function `kc-finance-bridge` veröffentlichen (M15)
- [ ] Migration `20261221_kc_pcm_tabellen_sperrliste.sql` (M16)
- [ ] Migration `20261222_kc_stand_auftrag_nachricht_entfernen.sql` (N10)

**Am Stand-PC** (aus den Chats übernommen, vor Ort nicht geprüft)
- [ ] Sicherung auf USB und zweite Kopie, bevor Tablets geleert werden
- [ ] Mini-PC starten, Update freigeben, alle Geräte auf denselben Stand bringen
- [ ] Kasse 1 neu koppeln
- [ ] Steuernummer und Anschrift eintragen, Finanzamt-Export mit echten Daten testen
- [ ] Verzehraufstellung mit echten Daten prüfen

**Am Tablet ausprobieren** (aus den Chats übernommen)
- [ ] r163–r167: zuerst PC-Manager, dann Kassen aktualisieren. Die Prüfpunkte stehen je Build in `PRUEFUNG_FUENF_KORREKTUR.md`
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
- [ ] Statistik im PC-Manager zeigt den Warengruppen-Wechsel noch nicht
- [ ] Handbuch: Kapitel Artikel, Etiketten, Sicherung; Rest-Texte „Admin“ im PC-Manager

## 6. Entschieden, nicht ändern

- N24: Tippflächen bleiben, wie sie sind
- PIN vierstellig, `KCManagerAppVersion` „V0.31.2.5“
- Becher 7 %, Pfand 19 %, Trinkgeld = TrinkgeldAN mit Schlüssel 5

## 7. Letzte Gesamtprüfung (22.12., r162)

340 Testdateien: 334 grün, 3 rot (Abschnitt 2), 3 nicht ausführbar, weil Dateien fehlen (`konsolidierung-praesentationen`, `laufschrift-wetter-programm`, `uebergabeprotokoll-e2e`).
Tests mit Netzwerkadresse brauchen eine echte LAN-Adresse, die `stand-*`-Tests eine Test-Datenbank (`KC_TEST_PG`). Nicht geprüft: echte Tablets, Mini-PC, Drucker.
