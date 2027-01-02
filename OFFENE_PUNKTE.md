# Offene Punkte – Kasse und PC-Manager

**Stand: 02.01.2027, Programmstand in diesem Repo: r209** (`0.31.3.6-r209-standanzeige`, mit PR #311 eingespielt; r208 mit PR #309 eingespielt; r207 mit PR #308 eingespielt; r206 mit PR #306 eingespielt; r205 mit PR #305 eingespielt; r204 mit PR #300 eingespielt; r203 mit PR #299, r202 mit PR #298, r201 mit PR #296 und r200 mit PR #295 eingespielt; r199 mit PR #294 eingespielt; r198 mit PR #292 eingespielt; r197 mit PR #291 eingespielt; r196 mit PR #290 eingespielt; r195 mit PR #289 eingespielt; r194 mit PR #288 eingespielt; r193 mit PR #287 eingespielt; r192 mit PR #286 eingespielt; r191 mit PR #285 eingespielt; r190 mit PR #283 eingespielt; r189 mit PR #282 eingespielt; r187 und r188 mit PR #280 eingespielt; r186 mit PR #279 eingespielt; r185 mit PR #278, r184 mit PR #277, r183 mit PR #276, r182 mit PR #275, r181 mit PR #274 und r180 mit PR #273 eingespielt; r179 mit PR #271, r178 mit PR #270 und r177 mit PR #269 eingespielt; r176 mit PR #268, r175 mit PR #267; r173 mit PR #265 und r174 mit PR #266 eingespielt; PR #260 (r169) ist in r171 enthalten und kann geschlossen werden). Grundlage: Durchsicht der Chats seit 08.12. und Prüfung des Programms.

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
- [x] r177 (PR #269): Korrekturen aus der achten Prüfung (PC-Manager). Einzelheiten: `PRUEFUNG_ACHT.md`
- [x] r177 eingespielt (PR #269, 23.12.)
- [x] r178: Korrekturen aus der neunten Prüfung (Kasse und PC-Manager). Einzelheiten: `PRUEFUNG_NEUN.md`
- [x] r178 eingespielt (PR #270, 23.12.)
- [x] r179: Korrekturen aus der zehnten Prüfung (Kasse und PC-Manager). Einzelheiten: `PRUEFUNG_ZEHN.md`
- [x] r179 eingespielt (PR #271, 24.12.); Zeitlimit der Kassen-Prüfung „pruefung“ auf 60 Minuten (PR #272)
- [x] r180: Korrekturen aus der elften Prüfung (Kasse und PC-Manager). Einzelheiten: `PRUEFUNG_ELF.md`
- [x] r180 einspielen (PR #273)
- [x] r181: restliche Punkte aus der elften Prüfung (Kasse und PC-Manager). Einzelheiten: `PRUEFUNG_ELF.md`, Abschnitt „Nachtrag r181“
- [x] r181 eingespielt (PR #274, 24.12.)
- [x] r182: Korrekturen aus der zwölften Prüfung (Kasse und PC-Manager), jeder Fund einzeln behoben und geprüft. Einzelheiten: `PRUEFUNG_ZWOELF.md`
- [x] r182 eingespielt (PR #275, 25.12.)
- [x] r183: 5 Korrekturen aus der dreizehnten Prüfung (Kasse und PC-Manager), jeder Fund einzeln behoben und geprüft. Einzelheiten: `PRUEFUNG_DREIZEHN.md`
- [x] r183 eingespielt (PR #276, 25.12.)
- [x] r184: 4 Korrekturen aus der vierzehnten Prüfung (Kasse und PC-Manager), jeder Fund einzeln behoben und geprüft. Einzelheiten: `PRUEFUNG_VIERZEHN.md`
- [x] r184 eingespielt (PR #277, 26.12.)
- [x] r185: 4 Korrekturen aus der fünfzehnten Prüfung (Übung und Echtbetrieb getrennt), jeder Fund einzeln behoben und geprüft. Einzelheiten: `PRUEFUNG_FUENFZEHN.md`
- [x] r185 eingespielt (PR #278, 26.12.)
- [x] r186: 7 Korrekturen aus der sechzehnten Prüfung (Übung ändert echte Kasse und echten PC-Manager nicht mehr), jeder Fund mit eigenem Dauertest. Einzelheiten: `PRUEFUNG_SECHZEHN.md`
- [x] r186 eingespielt (PR #279, 26.12.)
- [ ] Am Stand prüfen (r186): Trainingsknopf ein, Artikel in den Bon, Training aus – der Bon wird noch als Übung beendet; das Schulungsvideo ansehen, danach bucht die echte Kasse echt
- [ ] Zu Hause prüfen (r186): Schulungskasse über die Internetadresse öffnen, dort einen Preis ändern – der PC-Manager und die Kasse unter derselben Adresse behalten den alten Preis
- [ ] PC-Manager unter der Internetadresse ansehen, falls dort je der Schulungs-PC-Manager geöffnet wurde: Stehen dort Vorführdaten (6.395 Buchungen)? Dann Vollsicherung, danach „Vorführdaten entfernen“ (`PRUEFUNG_SECHZEHN.md`, Fund 7)
- [x] r187 (Betreiber 26.12.: sperren): Schulungs-PC-Manager und Money Butler der Schulung senden nichts mehr an Kassen, Stand und Vereinsdatenbank; TV-Designer der Schulung mit eigener Ablage. Einzelheiten: `PRUEFUNG_SCHULUNG_SENDET.md`
- [x] r188 (Betreiber 26.12.: Warenkorb-Zoom): Lupe links in der GESAMT-Zeile, Taste NORMAL zurück; Gesamtbetrag im Hochformat nicht mehr abgeschnitten. Einzelheiten: `KASSE_KORB_ZOOM.md`
- [x] r187 und r188 zusammen eingespielt (PR #280, 26.12.)
- [x] r189: 2 Korrekturen aus der siebzehnten Prüfung (Gutschein-Angabe im PC-Manager, lange Zusatznamen im Warenkorb). Einzelheiten: `PRUEFUNG_SIEBZEHN.md`
- [x] r189 eingespielt (PR #282, 27.12.)
- [ ] Am Stand-Tablet ansehen (r188): Lupe antippen, Menge ändern, NORMAL; im Hochformat Bon mit Spirituose – Gesamtbetrag ganz zu lesen
- [ ] Zu Hause prüfen (r187): im Schulungs-PC-Manager den TV-Designer öffnen, etwas ändern und speichern – der echte TV-Designer unter derselben Adresse behält seine Präsentation
- [ ] Echten TV-Designer unter der Internetadresse ansehen, falls dort je in der Schulung geübt wurde (vor r187 ersetzte eine geübte Präsentation die echte; „Projektstände“ ansehen)
- [ ] Artikel, Preise und Bonkopf an Geräten ansehen, auf denen Schulungskasse und Kasse unter der Internetadresse benutzt wurden (vor r186 galten geübte Änderungen auch echt)
- [ ] Am Stand prüfen (r185): mit dem Trainingsknopf Wechselgeld per Kurzcode einbuchen und einen Artikel auf „Ausverkauft“ setzen – nach dem Ausschalten ist beides in der echten Kasse nicht zu sehen
- [x] Ursache geklärt (27.12.): Umschalten auf ein Update dauert selten bis zu fünf Minuten, wenn die Kasse genau beim Umschalten eine Anfrage schickt – der Browser startet dann den alten Service-Worker neu. Einzelheiten: `UPDATE_UMSCHALTEN_URSACHE.md`
- [x] r190 (Betreiber 27.12.: einbauen): Die Kasse hält ihre Anfragen beim Umschalten kurz zurück, der Hänger tritt im Dauertest nicht mehr auf. Einzelheiten: `UPDATE_UMSCHALTEN_URSACHE.md`
- [x] r190 eingespielt (PR #283, 27.12.)
- [x] r191: 2 Korrekturen aus der achtzehnten Prüfung (Uhr zurückgestellt: nichts zählt mehr doppelt; „Kopieren“ im PC-Manager meldet sich). Einzelheiten: `PRUEFUNG_ACHTZEHN.md`
- [x] r191 eingespielt (PR #285, 27.12.)
- [x] r192: Korrekturen aus der neunzehnten Prüfung (dasselbe Wechselgeld zählt nur einmal; klare Meldungen bei vollem Speicher). Einzelheiten: `PRUEFUNG_NEUNZEHN.md`
- [x] r192 einspielen (PR #286, 27.12.2026)
- [x] r193: Übergabe-Nummer für Wechselgeld, auch im Kurzcode; Money Butler behält die Kennung. Einzelheiten: `UEBERGABE_NUMMER.md`
- [x] r193 eingespielt (PR #287, 27.12.)
- [x] r194: Der Money Butler ist auf Handy und Tablet nicht mehr breiter als der Bildschirm (KC-MB-HANDY-BREITE, 320 bis 1280 px, auch Schulung). Ursache: die drei Vorgang-Knöpfe und die Kopfzeile verlangten mindestens 453 px. Dauertest: `tests/money-butler-handy-breite.test.cjs`
- [x] Update-Test `r190-update-ohne-haenger` war auf GitHub einmal rot (27.12., Prüfung zu r192, „neuer Stand wurde nicht fertig geladen“): Fehler im Test, nicht in der Kasse. Einzelheiten: `UPDATE_UMSCHALTEN_URSACHE.md`, „Update-Test einmal rot“ (r194)
- [x] r194 eingespielt (PR #288, 27.12.)
- [x] r195: offener Bon übersteht das Neuladen (`KASSE_BON_RETTEN.md`); PC-Manager erinnert nach 7 Tagen an die Vollsicherung (KC-PCM-SICHERUNG-ERINNERUNG); Artikelseite passt ab 900 px (KC-ARTIKELSEITE-BREITE); zwei Updates kurz nacheinander (KC-UPDATE-DOPPELT)
- [x] (r195) PC-Manager: Kam die Meldung „Schlüssel abgelaufen“ verspätet an, wurde der Datenbank-Schlüssel ein zweites Mal erneuert (KC-PCM-ERNEUERUNG-EINMAL)
- [x] r195 eingespielt (PR #289, 27.12.)
- [x] r196 eingespielt (PR #290, 27.12.)
- [x] r197: lückenlose Protokolle (M19), TSE-Signaturliste in der IndexedDB, Reklamation mit Bons der anderen Kasse, Nummernänderung überall, Verwaltungscode lesbar, Kurzanleitung neu. Einzelheiten: `R197_AENDERUNGEN.md`
- [x] r197: 8 Korrekturen aus der zwanzigsten Prüfung (Einlesen der `.kcpos`-Datei, Nummernänderung, Lieferanten-Zuordnung), mit Dauertest. Einzelheiten: `PRUEFUNG_ZWANZIG.md`
- [x] r197 eingespielt (PR #291, 28.12.)
- [ ] Am Stand prüfen (r197): die drei Punkte am Ende von `R197_AENDERUNGEN.md`
- [ ] Entscheiden: Wie lange wird das Änderungsprotokoll aufbewahrt? Bis dahin wird nichts gelöscht (mit Steuerberater abstimmen)
- [x] (r196) PC-Manager auf stark ausgelastetem PC: Direkt nach dem Öffnen wurde ein ungültiger Happy-Hour-Preis ohne Warnung gespeichert. Ursache: Speichern ging, bevor alle Prüfungen geladen waren. Jetzt kommt bis dahin der Hinweis „wird noch geladen“ (KC-PCM-ERST-FERTIG-LADEN)
- [ ] Am Stand prüfen (r195): Artikel in den Bon, Seite neu laden – der Bon ist wieder da; kassieren, neu laden – der Bon ist leer
- [ ] Am Handy ansehen (r194): Money Butler – Anmeldung, Kopfzeile und Vorgang-Knöpfe ohne seitliches Schieben
- [ ] Am Stand ansehen (r193): fünftes Kästchen „Nr.“ beim Kurzcode an der Kasse, Übergabe-Nummer auf dem QR-Beleg und dem Übergabeprotokoll
- [ ] Am Stand ansehen (r192): Rückfrage „Ist das dasselbe Geld?“ an der Kasse, Knopf „Gleicher Betrag, aber weiteres Geld“ im PC-Manager
- [x] Money Butler: „Übergabe vorbereiten“ behält die Übergabe-Kennung, bis die Eingabe geändert wird (r193)
- [ ] Test `ausgabe-tablet` war auf GitHub einmal rot (27.12., PR #283), nach einem Neustart ohne Änderung grün: Der Stand-PC-Dienst startete langsam, danach kam etwa 25 Sekunden nichts am Ausgabe-Tablet an. Ursache offen, hier nicht nachstellbar. Das alte Protokoll passt zu zwei Fällen: Das Ausgabe-Tablet bekam keine Antwort, oder der Kassen-Dienst erreichte den Stand-PC nicht. Seit 31.12. gibt der Test bei Rot einen „Verlauf“ aus, der beides unterscheidet (KC-TEST-AUSGABE-VERLAUF); er bleibt dabei rot. Beim nächsten Auftreten dort die Zeilen „Kasse 1“ und „Ausgabe-Tablet“ ansehen. Der Folgefehler „✓ AUSGEGEBEN“ kam vom Test: Er tippte in die Doppeltipp-Sperre (0,8 s), behoben
- [x] (r195) Update-Verfahren: Kommen zwei Updates im Abstand von etwa einer Sekunde, löscht das erste den Speicher des zweiten (sehr selten; `UPDATE_UMSCHALTEN_URSACHE.md`, „Weiterer Befund“)
- [ ] Am Stand beobachten (r190): erst das Update NACH r190 läuft mit dem neuen Verfahren – es soll in der Ruhepause ohne lange Wartezeit umschalten
- [ ] Am Stand prüfen (r184): in der Schulungskasse einen Artikel auf „Ausverkauft“ setzen (echte Kasse verkauft ihn weiter) und Kommen/Gehen üben (erscheint nicht in der Zeiterfassung)
- [ ] Zeiterfassung im PC-Manager auf Stempel von Schulungstagen vor r184 durchsehen (sie sind nicht gekennzeichnet)
- [ ] Am Stand prüfen (r183): Übungs-Abschluss in der Schulungskasse (darf im echten PC-Manager nicht erscheinen); geplanter Preis wird bei laufendem PC-Manager zur Uhrzeit gültig; echten Gutschein in der Schulungskasse suchen (kein Storno-Knopf)
- [ ] Am Stand prüfen (r182): Warengruppe „Speisen“ umbenennen – halbe Portion an der Kasse; Schulungskasse abschließen, danach echte Kasse (Wechselgeld muss noch da sein); Menge 99 → „+“ (Rückfrage); große Konfigurationsdatei erstellen
- [x] (r195) Offen aus der zwölften Prüfung (`PRUEFUNG_ZWOELF.md`, „Nicht behoben“): Erinnerung an die Sicherung im PC-Manager; offener Bon beim Neuladen der Kasse
- [ ] Am Stand prüfen (r181): geplante Preisänderung anlegen und löschen; Artikelnummer ändern und an der Kasse verkaufen; Warengruppe mit neuer Nummer an der Kasse (halbe Portion); Menge 100 an der Kasse (Rückfrage)
- [ ] Entscheiden: Empfängergruppen der Nachrichten und TV-Aufträge in die Vollsicherung? (bewusst draußen: Mitgliedsbezug bzw. Freischaltcode, die Sicherung ist Klartext)
- [ ] Entscheiden (steuerlich): Personal- und Helfer-Bons in `businesscases.csv` des Finanzamt-Exports
- [x] (r197) Nummernänderung eines Artikels: Vereinsdatenbank, Ausverkauft-Liste, Kombis, Angebote und Favoriten der Kassen ziehen mit (KC-NUMMERNWECHSEL-UEBERALL)
- [ ] Am Stand prüfen (r180): Schulungskasse öffnen, danach echte Kasse – muss echte Bons buchen; Helfer-Bon mit Glasrückgabe (muss abgelehnt werden)
- [ ] Tablets, die vor r180 die Schulungskasse geöffnet hatten: einmal `pos/index.html?schulung=0` öffnen, Trainingsmodus ausschalten
- [x] Offen aus der elften Prüfung: am 28.12. durchgesehen. Preisänderung löschen, X-Bericht, Ablagen und Meldungen waren schon mit r181 behoben, Nummernänderung und Verwaltungscode sind es mit r197. Übrig sind nur Entscheidungen und Handgriffe (hier einzeln aufgeführt)
- [x] (r197) Update-Test `r176-update-atomar` wartet auf Ereignisse statt auf feste Zeiten
- [ ] Am Stand prüfen (r179): Bon mit Erstattungszeile über SONDER → PERSONAL buchen (muss abgelehnt werden)
- [x] Tests mit festem Port 47502: bleiben so. Die Tests prüfen den Port, den Kasse und PC-Manager fest benutzen; auf GitHub laufen sie nacheinander
- [x] Test `verbindungsdiagnose` brach auf GitHub einmal ab (31.12., PR #303, `EADDRINUSE` Port 47500). Wahrscheinliche Ursache: Linux hatte den Port selbst für eine kurze Verbindung vergeben (nachgestellt). Der Prüfablauf reserviert jetzt 47000 bis 47999 in jedem Job (KC-TEST-PORTS); Tests und Ports unverändert. Bei PR #306 fehlte die Sperre noch im Ablauf mit der Prüfung „audit“ (`manager-verkaeufe-abholen`, wieder Port 47500); jetzt steht sie in allen vier Abläufen mit festen Ports
- [ ] Am Stand prüfen (r178): Bon mit Gutschein-Anteil reklamieren; reklamierten Bon stornieren (muss abgelehnt werden); Artikel einer Kombi löschen – Kombi fehlt an der Kasse
- [ ] Update-Verfahren (r176): zweites Fenster blockiert, Wechsel bis zu fünf Minuten, kein Update über http (`PRUEFUNG_NEUN.md`, „Nicht behoben“)
- [x] (r196) TSE über Cloud: Befunde T1 bis T11 aus `PRUEFUNG_ACHT.md` behoben, nur mit Nachbau geprüft (der Schalter bleibt aus). Entnahmen ohne steuerliche Einordnung (M12) bleiben unsigniert und sichtbar offen
- [ ] Am Stand prüfen (r173): Tablet über http – Verkauf und Hauptverwalter-PIN; halbe Portion reklamieren
- [x] Entscheidungen aus der siebten Prüfung: am 23.12. entschieden. Umgesetzt mit r176 (`ENTSCHEIDUNGEN_23_12.md`): Reklamation zum bezahlten Preis vom Bon, EC-Taste und Schalter „Kartenzahlung“ ausgeblendet, Reiter „Core-Katalog“ nur für den Hauptverwalter, „Umsatz“-Zahlen mit Namen und „i“, Update der Kasse in einem Schritt. „So lassen“: siehe Abschnitt 6
- [x] Entscheidung Betreiber 23.12.: Das Repo bleibt öffentlich (Abschnitt 6)
- [x] r176 eingespielt (PR #268, 23.12.)
- [ ] Am Stand prüfen (r176): Happy-Hour-Artikel mit Bon reklamieren; Update an zwei Tablets beobachten; als Kassenwart fehlt der Reiter „Core-Katalog“
- [ ] Noch nicht entschieden: Sende-Warteschlange in der Vollsicherung (aus der siebten Prüfung)
- [ ] Fernseher-Präsentation und Ausweise: Einverständnis der Mitglieder für die Fotos klären
- [ ] Kassen-Prüfung (CI) auf zehn gleichzeitige Jobs verteilt, Zweig `claude/kassen-tests-aufteilen` (KC-KASSE-TESTS-PARALLEL). Neue Tests in den kürzesten Job eintragen; `tests/ci-aufteilung.test.cjs` achtet auf vergessene und doppelte Tests
- [x] r198 eingespielt (PR #292, 28.12.): „Geld angekommen“ wird nur noch einmal gemeldet (KC-WECHSELGELD-PUSH-EINMAL). Einzelheiten: `R198_AENDERUNGEN.md`
- [x] r198: Migration `20261228_kc_wechselgeld_push_einmal.sql` eingespielt, 28.12. (Doppelschutz im Communicator)
- [x] r199 (Betreiber 30.12.): Schrift im großen Warenkorb gut doppelt so groß, Hochformat zweizeilig, sichtbarer Rollbalken (KC-KORB-ZOOM-SCHRIFT). Einzelheiten: `KASSE_KORB_ZOOM.md`
- [x] r199 eingespielt (PR #294, 30.12.)
- [x] r200 (Betreiber 30.12.: beheben): Bei zwei offenen Kassenfenstern konnte ein Update bis zu fünf Minuten hängen (KC-UPDATE-ALLE-FENSTER). Einzelheiten: `UPDATE_UMSCHALTEN_URSACHE.md`
- [x] r200 eingespielt (PR #295, 30.12.)
- [x] r201 (Betreiber 30.12.: so bauen): Überzählige Kassenfenster räumen sich nach 10 Sekunden weg und halten kein Update mehr auf (KC-KASSE-FENSTER-PARKEN). Einzelheiten: `KASSE_FENSTER_PARKEN.md`
- [x] r201 eingespielt (PR #296, 30.12.)
- [ ] Am Stand-Tablet ansehen (r201): Kasse ein zweites Mal öffnen, 10 Sekunden warten – die Seite „Die Kasse läuft im anderen Fenster“ erscheint; „Hier weiterarbeiten“ mit offenem Bon
- [x] r202 (Betreiber 31.12.: beide Stufen bauen): Dashboard-Register „⏱️ Warengruppen-Wechsel“ mit Grafik, Filtern, Tabelle und wahrscheinlicher Ursache (KC-PCM-WECHSEL-ANALYSE). Einzelheiten: `WARENGRUPPEN_WECHSEL_ANALYSE.md`
- [x] r202 eingespielt (PR #298, 31.12.), Migration `20261231_kc_kassen_wechsel.sql` in Supabase eingespielt und nachgeprüft
- [ ] Am Markttag ansehen (r202): Werte im neuen Register, Kasse fühlt sich unverändert an
- [x] r203: 3 Korrekturen aus der einundzwanzigsten Prüfung (Stand-Wechsel zu Hause, Kopfzeile des PC-Managers zu breit, Knopf „Verbindungen prüfen“ verschwand), mit Dauertest. Einzelheiten: `PRUEFUNG_EINUNDZWANZIG.md`
- [x] r203 eingespielt (PR #299, 31.12.)
- [x] r204 (Betreiber 31.12.: einbauen): „Verbindungen prüfen“ sagt zu Hause verständlich, wann der Stand sich zuletzt gemeldet hat und was zu tun ist (KC-DIAGNOSE-ZUHAUSE); nach dem Anmelden wird der einzige Stand sofort gewählt (vorher bis zu 20 Sekunden „HTTP 503“). Dauertest: `tests/r204-diagnose-zuhause.test.cjs`
- [x] r204 eingespielt (PR #300, 31.12.)
- [x] r205 (H7, Betreiber 31.12.: vor der Antwort des Steuerberaters bauen, Beleg immer): Gutscheinverkauf und Wechselgeld-Einlage einzeln gebucht, Kaufbeleg für den Kunden (KC-KASSE-EINZELBUCHUNG). Einzelheiten: `R205_AENDERUNGEN.md`
- [x] r205 eingespielt (PR #305, 31.12.)
- [ ] Am Stand prüfen (r205): die zwei Punkte am Ende von `R205_AENDERUNGEN.md`
- [x] r206 (Betreiber 31.12.: so bauen): Nur eine Rabattart pro Bon, die andere ist grau und fragt beim Antippen nach (KC-KASSE-EINE-RABATTART). Einzelheiten: `R206_AENDERUNGEN.md`
- [x] r206 eingespielt (PR #306, 31.12.)
- [ ] Am Stand prüfen (r206): die zwei Punkte am Ende von `R206_AENDERUNGEN.md`
- [x] r207 (Betreiber 01.01.: so bauen): Artikel suchen mit Name oder Nummer, eigene Tastatur in der Kasse (KC-KASSE-ARTIKELSUCHE). Einzelheiten: `R207_AENDERUNGEN.md`
- [x] r207 eingespielt (PR #308, 01.01., mit neuer PIN für die Schulungssperre)
- [x] r208 (Betreiber 01.01.: Tasten zu klein, gefundener Artikel gleich in den Warenkorb): große Tastatur, eindeutiger Treffer wird direkt gebucht (KC-KASSE-SUCHE-DIREKT). Einzelheiten: `R208_AENDERUNGEN.md`
- [x] r208 eingespielt (PR #309, 01.01.)
- [x] Schulungssperre (Betreiber 02.01.: neue PIN wurde nicht angenommen): Sperrseite holt die PIN direkt aus dem Internet und aktualisiert sich selbst (KC-SCHULUNG-SPERRE-FRISCH, Programmstand bleibt r208). Einzelheiten: `SCHULUNG_SPERRE.md`
- [x] Schulungssperre 1.1.0 eingespielt (PR #310, 02.01.)
- [ ] Schulungssperre 1.1.0 auf einem gesperrten Tablet mit der PIN prüfen
- [x] r209 (Betreiber 02.01.: „Woran erkenne ich die neueste Version“): Programmstand ohne PIN sichtbar auf Startbild, Ziffernblock und Sperrseite (KC-STAND-SICHTBAR). Einzelheiten: `R209_AENDERUNGEN.md`
- [x] r209 eingespielt (PR #311, 02.01.)
- [ ] Am Tablet prüfen (r209): der Punkt am Ende von `R209_AENDERUNGEN.md`
- [x] Update-Tests `r190-update-ohne-haenger` (Z3) und `r176-update-atomar` (U6) hängen nicht mehr vom Zufall ab (KC-TEST-FENSTER-STILL, 02.01.; nur Tests, Programmstand bleibt r209). Einzelheiten: `UPDATE_UMSCHALTEN_URSACHE.md`
- [x] Test `manager-wechsel-analyse` war nach dem Einspielen von r209 auf main einmal rot (02.01.): Zwischen Wechsel und Meldung lag zufällig die Grenze zweier 5-Minuten-Abschnitte der Statistik. Nachgestellt und im Test behoben (KC-TEST-FENSTERGRENZE); mit r209 hat es nichts zu tun
- [ ] Am Stand prüfen (r208, ersetzt r207): die zwei Punkte am Ende von `R208_AENDERUNGEN.md`
- [x] Zu Hause angesehen (r204, Betreiber 31.12.): „Verbindungen prüfen“ zeigt bei ausgeschaltetem Stand „offline“ mit Datum, die Kassen „derzeit unbekannt“
- [ ] Test `pruefkette-neustart` (Prüfung „audit“) brach auf GitHub einmal ab (31.12., PR #300): in der Schulungskasse mitten im Verkaufen, „Resulting promise was garbage collected“. Beim nächsten Lauf ohne Programmänderung grün, bei 1.006 Verkäufen unter Last nicht nachstellbar. Auch 560 Verkäufe mit erzwungener Speicherbereinigung im Browser brachen nicht ab. Seit 31.12. schreibt der Test bei einem Abbruch mit, ob der Bon gespeichert wurde (KC-TEST-ABBRUCH-DIAGNOSE, Zeile „Bon dauerhaft gespeichert: JA/NEIN/UNBEKANNT“); er bleibt dabei rot. Ursache offen: beim nächsten Auftreten diese Zeile im GitHub-Protokoll ansehen
- [ ] Am Stand-PC ansehen (r203): Der Knopf „Verbindungen prüfen“ oben bleibt stehen
- [ ] Am Stand-Tablet ansehen (r199): Lupe mit mehr als fünf Artikeln – Schrift aus normalem Abstand lesbar, Liste rollt mit dem Finger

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
- [ ] H7: Sind die Gutscheine Mehrzweckgutscheine? Wie wird eingelegtes Wechselgeld eingeordnet? Der Export nennt es bis dahin als Befund `EINORDNUNG-OFFEN` (r205)

## 5. Noch zu bauen

- [x] H7: Gutscheinverkauf und Wechselgeld-Einlage als eigene Buchung (r205). Offen ist nur die steuerliche Einordnung (Abschnitt 4)
- [x] M19: lückenlose Protokolle (r197). Nur die Aufbewahrungsfrist ist offen (Abschnitt 1)
- [x] Signierung von Storno, Reklamation, Trinkgeld und Entnahme vorbereitet (r170). Nur mit Nachbau geprüft, nicht mit echter TSE
- [x] (r197) Signaturliste der TSE vom localStorage in die IndexedDB
- [x] (r195) Artikelseite im PC-Manager bei 1280 px Fensterbreite 25 px zu breit
- [x] (r197) Kurzanleitung als PDF neu gebaut
- [x] (r197) Reklamation mit Bons der anderen Kasse (KC-REKLAMATION-ANDERE-KASSE)
- [x] Statistik im PC-Manager: Bedienung am Tablet – Wechsel der Warengruppe, Hänger, Bon-Speicherung (r171, `KASSE_HAENGER_MESSUNG.md`)
- [ ] Club-App: Bedienung am Tablet als Ampel je Kasse, grün/gelb/rot, ohne Zahlenliste (Betreiber 31.12., anderes Repo)
- [x] Handbuch: Kapitel 8 Artikel, Etiketten, Sicherung; Rest-Texte „Admin“ im PC-Manager ersetzt (aus r169, PR #260)
- [x] Geplanter Preis: Steht ein Artikel in der Preishistorie, überschreibt sie beim nächsten Öffnen einen im Reiter „Verkauf“ geänderten Preis (`applyScheduledPrices`, gefunden mit r169; im Handbuch 8.2 beschrieben) – behoben mit r178

## 6. Entschieden, nicht ändern

- EC-Karte: nein, nur bar (22.12.2026). Taste und Schalter sind ab r176 ausgeblendet, der Code bleibt (23.12.2026)
- Testmodus kann jeder Bediener einschalten – bleibt so (23.12.2026)
- PIN-Prüfwert ohne Salz und Fernbefehle ohne Signatur – bleiben so, geringes Risiko im Standnetz (23.12.2026)
- Das Repo bleibt öffentlich (23.12.2026). Deshalb weiter: keine Namen, Schlüssel, Beträge oder Mitgliederdaten eintragen
- Akku-Anzeige bleibt, wie sie ist (22.12.2026)
- Tablet-Neustart ohne Kassen-PC bleibt so (22.12.2026). Am Stand: Ist der Mini-PC aus, Tablets anlassen und nicht neu laden
- N24: Tippflächen bleiben, wie sie sind
- N20, Teil Regel 3: Das Ausgabegefäß-Modul umhüllt weiter den Rezept-Kern (31.12.2026)
- PIN vierstellig, `KCManagerAppVersion` „V0.31.2.5“
- Becher 7 %, Pfand 19 %, Trinkgeld = TrinkgeldAN mit Schlüssel 5
- Reklamation: Der Gutschein-Anteil eines Bons wird nicht bar erstattet (Betreiber 23.12., r178, KC-REKLAMATION-GUTSCHEIN-NICHT-BAR).
- Eine Kombi wird nur verkauft, wenn alle Bestandteile im Sortiment sind (r178).

## 7. Letzte Gesamtprüfung (22.12., r162)

340 Testdateien: 334 grün, 3 rot (Abschnitt 2, mit r168 behoben), 3 nicht ausführbar, weil Dateien fehlen (`konsolidierung-praesentationen`, `laufschrift-wetter-programm`, `uebergabeprotokoll-e2e`).
Tests mit Netzwerkadresse brauchen eine echte LAN-Adresse, die `stand-*`-Tests eine Test-Datenbank (`KC_TEST_PG`). Nicht geprüft: echte Tablets, Mini-PC, Drucker.
