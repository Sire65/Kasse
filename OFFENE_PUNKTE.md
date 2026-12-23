# Offene Punkte – Kasse und PC-Manager

**Stand: 23.12.2026, Programmstand in diesem Repo: r176** (`0.31.3.6-r176-pruefung-acht`, noch nicht eingespielt; r173 mit PR #265, r174 mit PR #266 und r175 mit PR #267 eingespielt; PR #260 (r169) ist in r171 enthalten und kann geschlossen werden). Grundlage: Durchsicht der Chats seit 08.12. und Prüfung des Programms.

**Regel für jeden Chat:** Am Anfang hier nachsehen. Am Ende erledigte Punkte abhaken (mit Build und PR), neue eintragen und den Stand oben anpassen.
Dieses Repo ist öffentlich: keine Namen, Schlüssel, Beträge oder Mitgliederdaten eintragen.

Einzelheiten zu den Kürzeln (K, H, M, N): `PRUEFUNG_FUENF_KORREKTUR.md`.

## 1. In Arbeit

- [x] r163–r166 (PR #254): Wechselgeld halbe-halbe je Kasse (M3), keine halbe Portion bei Happy Hour oder Aktion (N1), Kassennummer in der Rechnungsnummer (N2), Programmstand je Bon (N14), N24 dokumentiert.
- [x] r167 (PR #255): Schulungskasse aus der echten Kasse gebaut (N25). Ohne Feierabend, Übungsmodus fest.

- [x] r170 (PR #262): Angaben auf dem Bon, TSE vorbereitet, Entnahme „Bank / Tresor“.
- [x] r171 (PR #263): Inhalt von r169 (PR #260) und Abschnitt „Bedienung am Tablet“ in der Statistik (Abschnitt 5).

- [x] r172: Der PC-Manager lädt die Angaben für die Mitgliedsausweise nach der Anmeldung aus Supabase.
- [x] r173 (PR #265): Korrekturen aus der siebten Prüfung. Einzelheiten: `PRUEFUNG_SIEBEN_KORREKTUR.md`.
- [x] r173 eingespielt (PR #265, 23.12.)
- [x] r175 (PR #267): Betragsfelder im Artikelformular des PC-Managers verstehen Komma und Punkt, unabhängig von der Systemsprache; Test `pruefung-fuenf-manager-speichern` wartet auf die Fenster-Entscheidung (schlug gelegentlich fehl)
- [x] r176: Korrekturen aus der achten Prüfung (PC-Manager). Einzelheiten: `PRUEFUNG_ACHT.md`
- [ ] r176 einspielen (Zweig `claude/vigilant-hamilton-9f80sh`, nach Freigabe durch den Betreiber)
- [ ] TSE über Cloud (r174): Befunde T1 bis T11 aus `PRUEFUNG_ACHT.md` vor dem Einschalten beheben (der Schalter ist aus; für den laufenden Betrieb ohne Wirkung)
- [ ] Am Stand prüfen (r173): Tablet über http – Verkauf und Hauptverwalter-PIN; halbe Portion reklamieren
- [ ] Entscheidungen aus der siebten Prüfung (Liste in `PRUEFUNG_SIEBEN_KORREKTUR.md`, Abschnitt „Nicht geändert“): Testmodus für jeden Bediener, Reklamation zum Aktionspreis, EC-Taste und Schalter „Kartenzahlung“, Reiter „Core-Katalog“, Sende-Warteschlange in der Vollsicherung
- [ ] Entscheidung Betreiber: Repo auf privat stellen? Vorher Pages und Selbst-Update der Kassen-PCs prüfen
- [ ] Fernseher-Präsentation und Ausweise: Einverständnis der Mitglieder für die Fotos klären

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
- [x] Migration `20261222_kc_kassen_statistik_tempo_lesen.sql` (r171, eingespielt und nachgeprüft): nur Lese-Funktion mit sechs Feldern, damit der PC-Manager die Bedienung auch zu Hause zeigt. Am Stand nicht nötig

**Am Stand-PC** (aus den Chats übernommen, vor Ort nicht geprüft)
- [ ] Sicherung auf USB und zweite Kopie, bevor Tablets geleert werden
- [ ] Mini-PC starten, Update freigeben, alle Geräte auf denselben Stand bringen
- [ ] Kasse 1 neu koppeln
- [ ] Steuernummer und Anschrift eintragen, Finanzamt-Export mit echten Daten testen
- [ ] Verzehraufstellung mit echten Daten prüfen

**Am Tablet ausprobieren** (aus den Chats übernommen)
- [ ] r163–r172: zuerst PC-Manager, dann Kassen aktualisieren. Die Prüfpunkte stehen je Build in `PRUEFUNG_FUENF_KORREKTUR.md`
- [ ] Schulungskasse am iPad: Scannen im Vollbild (Befund 09.09.2026)
- [ ] Bon-Zeile, Favoriten, Warnung bei Ausfall des Kassen-PCs, Schulungssperre, persönliche Einstellungen

**Entscheiden**
- nichts offen. Am 22.12. entschieden, siehe Abschnitte 5 und 6

## 4. Steuerberater

Mit dem Steuerberater ist noch nichts geklärt. Die folgenden Punkte stammen aus einer Netzrecherche vom 22.12. und sind keine Steuerberatung.
- [ ] K1: TSE anschaffen. § 146a AO schreibt sie für elektronische Kassen vor, eine Ausnahme für Vereine wurde nicht gefunden. Die Kasse ist vorbereitet (r170), nächste Schritte in `TSE_RELAY_KASSE_ENTWICKLUNG.md`, „Wenn die TSE da ist“
  - Cloud-Weg vorbereitet (23.12.2026): `TSE_CLOUD_RELAY.md`, Dienst `cloudflare/kc-tse-relay`. Nur mit Nachbau geprüft; offen: Testzugang fiskaly, Probelauf, Entscheidung Cloud oder Stick (Kosten)
  - r174 (PR #266, eingespielt am 23.12.): mehrere Anbieter mit Wechsel bei Ausfall, Seite „TSE-Anbieter“ im PC-Manager (System & Sicherheit). Ebenfalls nur mit Nachbau geprüft
- [ ] K2: Anschrift, Beginn, Ende und Kassen-ID druckt die Kasse ab r170. Offen: Anschrift im PC-Manager eintragen (Abschnitt 3), TSE-Angaben kommen mit K1
- [ ] M12: Entnahmegründe steuerlich einordnen. „Bank / Tresor“ ist ab r170 `Geldtransit`, alle anderen Gründe sind offen
- [ ] Pfandspende

## 5. Noch zu bauen

- [ ] H7: Gutscheinverkauf und Wechselgeld-Einlage als eigene Buchung – Betreiber 22.12.: bauen, zuerst kurzes Konzept
- [ ] M19: lückenlose Protokolle – Betreiber 22.12.: bauen, zuerst kurzes Konzept
- [x] Signierung von Storno, Reklamation, Trinkgeld und Entnahme vorbereitet (r170). Nur mit Nachbau geprüft, nicht mit echter TSE
- [ ] Vor dem Echtbetrieb mit TSE: Signaturliste vom localStorage in die IndexedDB
- [ ] Artikelseite im PC-Manager bei 1280 px Fensterbreite 25 px zu breit
- [ ] Kurzanleitung als PDF neu bauen (Entnahmegrund „Bank / Tresor“ steht schon im Text)
- [ ] N20, Teil Regel 3: Ausgabegefäß-Modul umhüllt den Rezept-Kern (Architekturentscheidung)
- [x] Statistik im PC-Manager: Bedienung am Tablet – Wechsel der Warengruppe, Hänger, Bon-Speicherung (r171, `KASSE_HAENGER_MESSUNG.md`)
- [ ] Club-App zeigt die Bedienung am Tablet noch nicht (anderes Repo)
- [x] Handbuch: Kapitel 8 Artikel, Etiketten, Sicherung; Rest-Texte „Admin“ im PC-Manager ersetzt (aus r169, PR #260)
- [ ] Geplanter Preis: Steht ein Artikel in der Preishistorie, überschreibt sie beim nächsten Öffnen einen im Reiter „Verkauf“ geänderten Preis (`applyScheduledPrices`, gefunden mit r169; im Handbuch 8.2 beschrieben)

## 6. Entschieden, nicht ändern

- EC-Karte: nein, nur bar (22.12.2026)
- Akku-Anzeige bleibt, wie sie ist (22.12.2026)
- Tablet-Neustart ohne Kassen-PC bleibt so (22.12.2026). Am Stand: Ist der Mini-PC aus, Tablets anlassen und nicht neu laden
- N24: Tippflächen bleiben, wie sie sind
- PIN vierstellig, `KCManagerAppVersion` „V0.31.2.5“
- Becher 7 %, Pfand 19 %, Trinkgeld = TrinkgeldAN mit Schlüssel 5

## 7. Letzte Gesamtprüfung (22.12., r162)

340 Testdateien: 334 grün, 3 rot (Abschnitt 2, mit r168 behoben), 3 nicht ausführbar, weil Dateien fehlen (`konsolidierung-praesentationen`, `laufschrift-wetter-programm`, `uebergabeprotokoll-e2e`).
Tests mit Netzwerkadresse brauchen eine echte LAN-Adresse, die `stand-*`-Tests eine Test-Datenbank (`KC_TEST_PG`). Nicht geprüft: echte Tablets, Mini-PC, Drucker.
