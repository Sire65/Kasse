# Zweite Prüfung, Paket „MwSt“ (r129, 19.12.2026) – KC-PRUEFUNG-ZWEI

Fortsetzung von `PRUEFUNG_ZWEI_D.md`. Test: `node tests/mwst-paket.test.cjs` (Kern, Kassenbon, PC-Manager).

## Ein Rechenweg für die Mehrwertsteuer (KC-MWST-KERN)
Neuer Kern `cores/mwst-core/mwst-core.js` (1.0.0). Er rechnet in ganzen Cent und wird von Kassenbon, X-Bericht, PC-Manager-Auswertung
und Finanzamt-Export gemeinsam benutzt.

- Je Satz: Brutto, Netto = gerundet(Brutto·100/(100+Satz)), Steuer = Brutto − Netto.
- Kombi mit Bestandteilen zu verschiedenen Sätzen wird nach den Preisen der Bestandteile aufgeteilt (größter Rest, kein Cent geht verloren).
- Pfand zählt zum Satz der Ware (bzw. zum hinterlegten Pfandsatz); Rückgabe-Artikel mit eigenem Satz.
- Rabatt wird anteilig auf die Ware verteilt, auf die er sich bezieht (sonst auf alle Ware).
- Gutschein-Einlösung ist Zahlung, kein Umsatz.
- Bleibt eine Differenz zur Bon-Summe, steht sie sichtbar als „ohne Steuersatz-Angabe“ – nie still auf einen Satz gebucht.

## Kassenbon
| Einstellung (Kasse → Einstellungen, PC-Manager → Bon) | Bon |
|---|---|
| **MwSt-Block und Buchstabe** (Standard) | Hinter jedem Betrag A (19 %), B (7 %), C (0 %); unten der Block „Steuer % / Netto / Steuer / Brutto“ mit Gesamt-Zeile |
| nur Block | ohne Buchstaben, Block unten |
| ohne | keine MwSt-Angaben |

Auf dem Tablet (Rückgeld-Ansicht) bleibt der Bon kurz: Positionen, Summe, Zahlart, Rückgeld. Der Knopf **„Details ▾ (MwSt, Bediener)“**
klappt MwSt-Block und Bediener auf. Beim Drucken ist immer alles sichtbar. Personal- und Helferbons zeigen keine MwSt.

## Behobene Fehler
| Befund | Jetzt |
|---|---|
| Speichern der Kasseneinstellungen hat die Bon-Vorlage (`receipt`) jedes Mal auf `false` gesetzt | Vorlage bleibt erhalten, nur geänderte Felder werden übernommen |
| PC-Manager: Artikel mit 0 % (Pfand-Rückgabe) sprangen beim Bearbeiten auf 19 % | 0 % bleibt; Auswahl aus einstellbaren Sätzen (normal/ermäßigt/0, plus vorhandener eigener Satz) |
| Standard-Artikel der Kasse hatten keinen Steuersatz | Sätze hinterlegt; gespeicherte Artikel ohne Satz bekommen ihn einmalig aus dem Standard, vorhandene Sätze werden nie geändert |
| Finanzamt-Export: Rabatt und gemischte Kombi wurden als „Steuersatz unbekannt“ geführt | Rabatt anteilig je Steuerschlüssel, Kombi in „(Anteil x %)“-Positionen geteilt, gemischtes Pfand je Satz |

## Neu im PC-Manager
- Steuersätze einstellbar (Bon-Bereich). Ändert sich ein Satz, bietet ein Knopf an, die Artikel mit dem alten Satz umzustellen.
- Abgleich Pfand-Rückgabe ↔ Pfand-Verkauf mit „Vorschlag übernehmen“ (nur nach Bestätigung).
  Offene Steuerfrage für Steuerberater: Rückgabe mit 0 % oder zum Satz der Ware?
- Auswertung „🧮 Umsatz nach Steuersatz“ unter Berichte (Filter Kasse, Tag, Zahlart). Ebenso im X-Bericht der Kasse und im Abschluss (`mwst`).

## Noch offen
Paket 5: Tagesgrenze (UTC) in der Auswertung, Auswertung mit/ohne Pfand, Pfand-Erkennung per Kennzeichen statt Name ·
Rechen-TÜV über alle Fälle · Alkohol-Hinweis · eigene Steuersätze außer 19/7/0 im Finanzamt-Export ·
übrige Punkte aus `PRUEFUNG_ZWEI_D.md`.

---

# Paket 5 „Richtig zählen in der Auswertung“ (r130, 19.12.2026)
Test: `node tests/tagesgrenze-pfand.test.cjs`.

| Befund | Jetzt |
|---|---|
| Tagesgrenze (KC-TAGESGRENZE): Der PC-Manager nahm den UTC-Tag. Verkäufe, Entnahmen und Trinkgeld zwischen 0 und 1 Uhr (Sommer 2 Uhr) zählten zum Vortag | deutscher Kalendertag (Europe/Berlin) in Verkaufsbericht, Entnahmen, Trinkgeld und „Ohne Umsatz“; eine Quelle: Import-Kern 0.5.4 `tag()` |
| Pfand am Namen (KC-PFAND-KENNZEICHEN): „pfand“ oder „Rückgabe“ im Namen machte eine Zeile zu Pfand – ein Artikel „Rückgabe-Becher Kakao“ fehlte in den Top-Artikeln, ein umbenannter Pfandartikel konnte falsch zählen | Warengruppe „Pfand“ entscheidet (bringt jede Bonzeile von der Kasse mit). Nur sehr alte Zeilen ohne Warengruppe werden weiter am Namen erkannt. Gleiche Regel in Import-Kern 0.5.4, Analyse-Kern 0.1.4 und Finanzamt-Export 1.3.1 |
| Kachel „Pfandrückgaben“ zählte jede Zeile mit negativem Preis – auch Rabattzeilen | zählt nur Pfandzeilen mit Rückzahlung |
| Top-Artikel zeigte Rabattzeilen als Artikel; Warengruppen-Kreis buchte gelöschte Artikel unter „Sonstiges“ | Rabatt nicht in den Top-Artikeln; Warengruppe der Bonzeile als Rückfall |

Gesamtumsatz und Zusammensetzung (Ware + Pfand aus − Pfand zurück) waren schon richtig (KC-MANAGER-UMSATZ-WIE-KASSE) und bleiben unverändert.

---

# Paket 6 „Rechen-TÜV“ (r131, 19.12.2026) – KC-RECHEN-TUEV
Test: `node tests/rechen-tuev.test.cjs` (Kasse und Schulungskasse, je 163 Prüfungen).

Der Test spielt in der echten Kasse alle Buchungsfälle durch: Bar mit Rückgeld · Rabatt auf den Bon · Positionsrabatt · halbe Portion ·
Kombi 19 %/7 % · Feuerzangenbowle mit zweifachem Pfand · Pfandrückgabe · Gutschein-Verkauf und Teilzahlung · Aufrunden (Trinkgeld) ·
Storno · Reklamation mit Auszahlung · Pfand als Spende · Personal · Helfer · Übung · Divers ohne und mit Steuersatz.

Geprüft wird auf den Cent:
- je Bon: Betrag und MwSt je Satz wie von Hand gerechnet; Netto + MwSt = Brutto; Summe der Sätze = Umsatz des Bons; Rückgeld;
  Bon-Ansicht (Summe, MwSt-Gesamt); schlanker Bon und PC-Manager-Speicher ergeben dieselbe MwSt; PC-Manager-Auswertung = Umsatz;
  Finanzamt-Export: Umsatzzeilen je Steuersatz wie Bon, Bonsumme = Summe der Zeilen = bezahlter Betrag.
- gesamt: Umsatz im X-Bericht und Tagesabschluss = Summe der Bons = Summe der Sätze = PC-Manager; MwSt je Satz im Abschluss;
  erwarteter Kassenbestand = unabhängig mitgezähltes Bargeld (Verkäufe, Gutschein-Verkauf, Auszahlungen, Trinkgeld, Storno,
  Reklamation); Personal, Helfer, Trinkgeld und Übung nicht im Umsatz.

Ergebnis: alles stimmt. Gefunden und behoben:
| Befund | Jetzt |
|---|---|
| „Divers“ (Freie Zahlung) hatte nie einen Steuersatz und ließ sich auch nicht einstellen | Einstellung „Steuersatz für Divers“ an der Kasse und in der Bonvorlage des PC-Managers (19/7/0 %). Ohne Einstellung wie bisher nichts geraten: Bon, X-Bericht und Export zeigen „ohne Steuersatz-Angabe“ |

Offen für Verein/Steuerberatung:
- ~~Außer-Haus-Becher ohne Steuersatz~~ → geklärt in r133: 7 % (siehe unten).
- **Pfand als Spende** steht im Finanzamt-Export als „Einzahlung“ mit Steuerschlüssel 7 („nicht ermittelbar“). Ob dort Schlüssel 5
  („nicht steuerbar“) richtig ist, bitte mit der Steuerberatung klären; geändert wurde nichts.
- ~~Pfand-Rückgabeartikel 0 %~~ → geklärt in r133: alle Glas-/Feuerzangenpfand-Artikel 19 % (siehe unten).
- EC-Kartenzahlung gibt es an der Kasse noch nicht; der Test deckt Bar, Gutschein und die internen Buchungsarten ab.

---

# Alkohol-Hinweis (r132, 19.12.2026) – KC-ALTERSHINWEIS
Test: `node tests/altershinweis.test.cjs`. Wunsch des Betreibers: „dezent, aber nicht nervig – fast jeder Verkauf ist mit Alkohol“;
gewählt: „16+ ruhig, 18+ pulsiert“.

- **Altersfreigabe je Artikel** (ohne / ab 16 / ab 18) im Artikelstamm des PC-Managers. Standard nach Jugendschutzgesetz:
  Glühwein rot/weiß ab 16 (Wein); Feuerzangenbowle, Eierlikörpunsch, Schuss Rum, Schuss Amaretto ab 18 (Spirituose).
  Apfelpunsch und Roter Feger sind laut Artikelbeschreibung alkoholfrei. Fehlt das Feld (ältere Daten), gilt der Standard
  derselben Artikelkennung; ein im PC-Manager gesetzter Wert (auch „ohne“) gilt immer.
- **Kasse:** neben GESAMT ruhig grau „16+“, sobald Wein/Glühwein im Bon ist. Kommt der erste 18er in den Bon (auch über
  Schuss oder Kombi), pulsiert „18+ Ausweis?“ dreimal kurz und bleibt dann ruhig stehen; weitere 18er im selben Bon pulsieren
  nicht erneut. Bei der Geräteeinstellung „weniger Bewegung“ pulsiert nichts.
- **Kacheln:** kleine Marke 16 bzw. 18 neben dem Preis.

---

# Steuersätze Becher und Pfand (r133, 19.12.2026) – KC-BECHER-MWST, KC-PFAND-MWST
Test: `node tests/becher-pfand-steuersatz.test.cjs`. Entscheidung des Betreibers nach Klärung:

| Artikel | Bruttopreis | MwSt. |
|---|---|---|
| Außer-Haus-Becher (Thermobecher als Speisenverpackung) | 1,00 € | 7 % |
| Glaspfand Ausgabe | +2,00 € | 19 % |
| Glaspfand Rückgabe | −2,00 € | 19 % |
| Feuerzangenpfand Ausgabe | +2,00 € | 19 % |
| Feuerzangenpfand Rückgabe | −2,00 € | 19 % |
| Glas + Zange zurück | −4,00 € | 19 % |

- Der **Einkauf** der Becher (19 %) läuft über die Buchhaltung, nicht über die Kasse.
- Die **Pfandrückgabe** ist eine Entgeltminderung nach § 17 UStG: sie korrigiert die beim Verkauf vereinnahmte Umsatzsteuer.
  Mit dem früheren Standard 0 % ging das nicht; jetzt mindert die Rückgabe die 19-%-Umsatzsteuer
  (Beispiel: Glühwein 3,50 € + Glasrückgabe −2,00 € → 1,50 € mit 0,24 € MwSt).
- Pfand, das direkt an einem verkauften Artikel hängt (z. B. Glühwein mit Glas), folgt wie bisher dem Satz der Ware – bei
  Getränken also ebenfalls 19 %.
- Umsetzung: Standardwerte in Kasse, Schulung und PC-Manager (inkl. Artikelkatalog). **Bestehende Geräte** werden einmalig
  umgestellt (Becher auf 7 %, Pfand von 0 % auf 19 %); danach bleibt, was im PC-Manager gepflegt wird. Fehlt einem Artikel
  später der Satz ganz, rät die Kasse weiterhin nicht (Bon: „ohne Steuersatz-Angabe“).

## Trinkgeld und Spenden (r133) – KC-TRINKGELD-AN
- Betreiber: „Trinkgeld bekommen die Mitglieder“ (der Club ist kein eingetragener Verein). Finanzamt-Export daher
  `TrinkgeldAN`, Schlüssel 5 „Nicht Steuerbar“ (Export-Kern 1.3.2; vorher `TrinkgeldAG`, Schlüssel 7).
- Spenden und Trinkgeld sind getrennt: eigene Speicher an der Kasse, eigene Zeilen im X-Bericht, eigene Kachel/Liste im
  PC-Manager („Ohne Umsatz gebucht“), im Export `Einzahlung` (Pfandspende) bzw. `TrinkgeldAN`.
- Pfand als Trinkgeld / als Spende: Kassenbestand bleibt unverändert; die Rückgabe (19 %, Entgeltminderung) und der
  Trinkgeld- bzw. Spenden-Eintrag stehen mit Bonnummer nachvollziehbar zusammen; Storno bucht beides zurück.
- **Mit der Steuerberatung abstimmen** (nicht geändert): Reicht diese Verrechnung bei der Pfandspende für die
  Umsatzsteuer-Korrektur, und Schlüssel 7 oder 5 für die Spenden-„Einzahlung“?

---

# Paket r134 (19.12.2026) – Nachladen nach der PIN, Dashboard-Filter
| Befund | Jetzt |
|---|---|
| Nach der PIN lädt die Kasse den Umsatzspeicher asynchron nach (bei vielen Bons Sekunden). Ein in dieser Zeit abgeschlossener Bon wurde danach vom älteren Ergebnis überschrieben: er fehlte in der Anzeige und im X-Bericht, und ein späteres Speichern mit Löschen (z. B. Storno) hätte ihn auch aus der dauerhaften Speicherung entfernt (KC-NACH-PIN-KEIN-BON-WEG) | Was während des Nachladens dazukam, wird übernommen. Test `tests/nach-pin-kein-bon-weg.test.cjs` (ohne die Korrektur rot) |
| PC-Manager-Dashboard („Gesamtüberblick über alle importierten Kassen“) rechnete still mit den Filtern aus „Berichte“ (KC-DASHBOARD-FILTER) | Gesetzte Filter stehen sichtbar über den Kennzahlen, Knopf „Filter zurücksetzen“. Rechnung unverändert. Test `tests/dashboard-filterhinweis.test.cjs` |

Geprüft, kein Fehler: Der Test `bargeld-tagesstand` benutzt Port 47392 nur als abgefangene Adresse (kein echter Server) –
dort kann nichts kollidieren.

**PIN-Speicherung** (bewusst nicht geändert, Entscheidung nötig): Die Bildschirmsperre speichert die vierstellige PIN als
ungesalzenen Hash, und der Schlüssel für die verschlüsselten Umsätze wird aus derselben PIN gebildet. Bei vier Ziffern
(10 000 Möglichkeiten) schützt keine Speicherform wirklich gegen jemanden, der den Gerätespeicher ausliest; den Schutz im
Betrieb geben die Fehlversuchssperre (übersteht das Neuladen) und die Gerätesperre. Wirksam wäre nur eine längere PIN mit
Umschlüsselung der gespeicherten Umsätze – das ist ein Eingriff mit Datenrisiko und nur mit Freigabe des Betreibers.
**Entscheidung Betreiber 19.12.2026: PIN bleibt vierstellig.** Kein Umbau; Punkt damit erledigt.

---

# Paket r135 (19.12.2026) – kleinere Verbesserungen im PC-Manager
| Befund | Jetzt | Test |
|---|---|---|
| Import mehrerer Kassendateien: schlug Datei 2 fehl, stand Datei 1 schon im Arbeitsspeicher und wurde später mitgespeichert – gemeldet war „Import abgebrochen“ (KC-IMPORT-GANZ-ODER-GAR-NICHT) | ganz oder gar nicht: bricht eine Datei ab, ist keine übernommen; die Meldung sagt das | `import-ganz-oder-gar-nicht` |
| Rolle „Kassenwart“ blendete Bereiche nur per CSS aus (KC-KASSENWART-RECHTE) | der Seitenwechsel selbst prüft: nur Dashboard, Kassenabschluss, Kassenvorbereitung. Zurück zur Hauptverwaltung (Knopf „🔑 Hauptverwaltung“) nur mit frisch eingegebener Master-PIN | `kassenwart-rechte` |
| Finanzamt-Export fehlte im Schulungs-Manager (KC-DSFINVK-SCHULUNG) | jetzt da, zum Üben: fragt nie den Manager-Dienst (echte Verkäufe), nur den eigenen Speicher; Datei `SCHULUNG_DSFinV-K_…zip` mit `SCHULUNG_NICHT_FUER_DAS_FINANZAMT.txt`, Hinweis über der Prüfung | `dsfinvk-schulung` |
| Finanzamt-Export: jeder Satz außer 19/7/0 % stand still als „nicht ermittelbar“ ohne Steuer (KC-DSFINVK-WEITERE-SAETZE) | Kern 1.4.0: 16 %/5 % (historisch, Schlüssel 11/12), 10,7 %/5,5 % (Durchschnittssätze, 3/4). Andere Sätze (z. B. 8 %) bleiben Schlüssel 7, stehen aber als Fehler in der Prüfung | `dsfinvk-weitere-saetze` |
| Alte Versionsangaben: Kasse fest „V0.31.3.6 Repair 12“ (Berichte, Sicherung, Selbstprüfung, Live-Meldung), PC-Manager fest „V0.31.2.5“ (Sicherungen), Startseite „Schulung V0.29.3“ (KC-VERSION-AKTUELL) | aus der Build-Kennung bzw. dem Release-Manifest: „V0.31.3.6 Stand r135“; Startseite Schulung V0.29.6 | `version-aktuell` |

Geprüft, schon erledigt: Script-Lücke in „Datei entschlüsseln“ (Befund 10) – dort wird kein HTML mehr aus Dateinamen gebaut.
Hinweis (nicht geändert): Der Schulungs-Manager fragt für andere Anzeigen (Abschlüsse, Gutscheine, Bargeld) weiterhin den Manager-Dienst am Stand-PC.

---

# Paket r136 (19.12.2026) – dritte Prüfung, Teil A: Sicherheit und Rechte
| Befund | Jetzt | Test |
|---|---|---|
| Kassenwart-Sperre (r135) stand nur auf den Menüknöpfen, die es beim Laden gab. Später eingefügte Knöpfe (Live-Monitor, Verwaltung, Datenbank, Happy Hour, Fernverkehr, Programm) und die Leiste unten (♫, ⚙, ▥, ▣) öffneten gesperrte Bereiche ohne PIN – z. B. „Live-Monitor ›“ im Dashboard (KC-KASSENWART-SPERRE-ZENTRAL) | ein zentraler Wächter fängt jeden Klick auf einen Menüknopf ab, bevor dessen eigener Handler läuft – auch per Programm ausgelöste | `sicherheit-rechte` |
| PIN-Abfrage „Hauptverwaltung“ ließ sich nicht abbrechen, und vorher wurde „angemeldet bleiben“ schon verworfen: ein versehentlicher Klick sperrte den Kassenwart aus, auch für den Abschluss (KC-KASSENWART-ABBRECHEN) | Knopf „Abbrechen“ und Esc stellen den vorigen Zustand her; „angemeldet bleiben“ wird erst nach richtiger PIN verworfen. Die Sperre beim Start bleibt ohne Abbrechen | `sicherheit-rechte`, `kassenwart-rechte` (angepasst) |
| Vollsicherung (Klartext) enthielt das Sync-Passwort/Zugriffstoken – gegen Regel 15 (KC-SICHERUNG-OHNE-TOKEN) | Token wird in der Sicherung geleert; beim Wiederherstellen bleibt das Token des PCs erhalten | `sicherheit-rechte` |

---

# Paket r137 (20.12.2026) – dritte Prüfung, Teil B: Rechnen und MwSt
Test: `node tests/rechnen-mwst-b.test.cjs` (Kasse, Schulungskasse, PC-Manager, Schulungs-Manager; Uhr auf 0:30 Uhr gestellt).
Gegenprobe: mit dem Stand r136 sind alle Punkte rot.

| Befund | Jetzt |
|---|---|
| Storno eines Personal- oder Helferbons zählte negativ in der MwSt (der Bon selbst war nie drin): X-Bericht, Tagesabschluss und PC-Manager-Auswertung zeigten zu wenig Umsatzsteuer; der Storno-Bon zeigte einen MwSt-Block mit Minusbeträgen (KC-MWST-STORNO-INTERN) | MwSt-Kern 1.0.1: Personal, Helfer **und ihr Storno** bleiben draußen (wie schon beim Umsatz). Storno-Bon ohne MwSt-Block |
| „Steuersatz für Divers“ aus der Bonvorlage des PC-Managers kam nie an einer Kasse an – gesendet wurden nur die Einstellungen, nicht die Bonvorlage (KC-DIVERS-SATZ-AN-KASSE) | geht beim Senden der Stammdaten als `settings.bonVorgabe` mit (Knopf „Stammdaten senden“, Stempeluhr-Zugänge, Wechselgeld-Vorgaben). Die Kasse übernimmt ihn, wenn er sich im PC-Manager geändert hat; eine Änderung an der Kasse gilt bis zur nächsten im PC-Manager. Ein leerer Satz beim ersten Empfang löscht keinen an der Kasse gesetzten |
| Artikel ohne Steuersatz bekamen still 19 %: PC-Manager zeigte „19 %“ vorausgewählt und speicherte es beim nächsten Speichern; „Neu“ übernahm den Satz des zuletzt gezeigten Artikels; im Artikelformular der Kasse stand 19 % vor, und ein leeres Feld wurde 0 % (KC-KEIN-STILLES-19) | Auswahl „– bitte wählen –“; Speichern ohne Wahl wird mit Hinweis abgelehnt. Vorhandene Sätze (auch 0 %) bleiben, wie sie sind. Der Bon zeigt bei Artikeln ohne Satz weiter „ohne Steuersatz-Angabe“ |
| Finanzamt-Export: Trinkgeld (seit r133 `TrinkgeldAN`, Schlüssel 5) zählte weiter als „Steuersatz unbekannt“ – jeder Export mit Trinkgeld war „unvollständig“ (KC-DSFINVK-TRINKGELD) | Export-Kern 1.4.1: kein Befund mehr für Trinkgeld |
| Storno einer Pfandrückgabe: der X-Bericht zählte ihn als **weitere** Rückgabe (2 × 2,00 € statt 0); der Export führte ihn als „Pfand“ (neues Pfand), den Storno eines Pfand-Verkaufs als „PfandRueckzahlung“ (KC-PFAND-STORNO) | X-Bericht rechnet mit Vorzeichen, der Storno nimmt die Rückgabe heraus. Export: bei Storno-Bons entscheidet das Vorzeichen der Originalzeile |
| X-Bericht „Reklamationen“ zählte nur die alten Zahlarten. Der heutige Weg (Reklamation als Minus-Zeile im Warenkorb, normal abgerechnet) fehlte ganz; ein Storno zählte als weitere Reklamation (KC-XBERICHT-REKLAMATION) | „Reklamationen erstattet“ = Summe der Reklamationszeilen mit Vorzeichen (Storno zieht ab); darunter „Ersatz ausgegeben“ und „Reklamation ohne Erstattung/Ersatz“ als Anzahl |
| Uhrzeit 0–1 Uhr (Sommer 0–2 Uhr): Die Kasse nahm an mehreren Stellen den UTC-Tag. Verkaufszeiten eines Artikels zeigten die Verkäufe nach Mitternacht nicht; Umsatzliste und Export filterten nach dem falschen Tag, die Datumsspalte passte nicht zur Uhrzeit; ein Abschluss von 23:50 Uhr galt um 0:30 Uhr als „heute“ (Fernabfrage); auch Trinkgeld-Anzeige „heute“, Tag des Fern-Abschlusses und die Ruhe-Markierung „ohne Manager“ (KC-KASSE-TAGESGRENZE) | deutscher Kalendertag des Geräts (`localBusinessDate`) an allen diesen Stellen; reine Tagesangaben bleiben unverändert |

Build-Kennung Kasse `0.31.3.6-r137-mwst`; MwSt-Kern 1.0.1, Export-Kern 1.4.1, `kc-mwst-manager` 1.0.1, `kc-sync-master-data` 1.2.1,
`kc-oberflaechen-anwenden` 0.9.25, `kc-layout-neu` 0.1.4, `kc-abschluss-fern` 1.1.1, `time-clock-manager` 0.5.2,
`kc-cash-measure-central-sync` 1.0.2. Bestehende Tests angepasst: `dsfinvk-export` (Trinkgeld ist kein unbekannter Satz mehr: 2 statt 3), Versionsangaben in `dsfinvk-weitere-saetze`, `steuersatz-pfand-kombi`, `tagesgrenze-pfand` und die Build-Kennung r137.

Weiter offen für die Steuerberatung (nicht geändert): Pfandspende als „Einzahlung“ mit Schlüssel 7 oder 5.

# Paket r138 (20.12.2026) – dritte Prüfung, Teil C: Datenverlust bei vollem Speicher
Test: `node tests/speicher-voll-c.test.cjs` (Kasse und Schulungskasse; der volle Speicher wird echt erzeugt – 12 Belegfotos à ~1 MB – bzw. gezielt für einen Speicherbereich nachgestellt).
Gegenprobe: mit dem Stand r137 sind 28 von 31 Punkten rot. Grün bleiben dort nur die Punkte, die Bestehendes absichern: Vollsicherung mit Foto und gleiches Parken in der Schulung.

| Befund | Jetzt |
|---|---|
| Belegfotos der Entnahmen (bis 1,8 MB je Foto) lagen im Entnahme-Eintrag in localStorage und wurden nie entfernt. Gemessen: nach 5 Fotos à ~1 MB war der Speicher voll, jede weitere Entnahme scheiterte (KC-KASSE-BELEGFOTO-INDEXEDDB) | Foto in eigener IndexedDB-Ablage `kc_belegfotos_v1` (Schlüssel = Entnahme-ID). Im Eintrag steht nur noch ein Verweis `{name,type,size,ablage:"indexeddb"}`. Vorhandene Fotos werden beim Start einmalig umgelagert. Vollsicherung und Umsatz-Export enthalten die Fotos wie bisher; eine Wiederherstellung lagert sie wieder aus. Fernlöschen löscht die Fotoablage mit. Ist die Fotoablage nicht verfügbar, wird die Entnahme ohne Foto gespeichert, mit Hinweis |
| Bon parken bei vollem Speicher: der Schreibfehler wurde verschluckt, der Warenkorb geleert, „Bon geparkt“ gemeldet – der Bon war weg (KC-KASSE-PARKEN-SPEICHER-VOLL) | Warenkorb bleibt stehen; rote Meldung „Bon NICHT geparkt – der Speicher ist voll“ |
| „Stimmt so“ (und Aufrunden, Wechselgeld/Pfand als Trinkgeld, Pfandspende) bei vollem Speicher: der Bon war gebucht, das Trinkgeld warf ungefangen und fehlte; der Abschluss zeigte einen Überschuss (KC-KASSE-SPEICHER-VOLL-SICHTBAR) | Das Trinkgeld bzw. die Spende bleibt im Arbeitsspeicher und zählt in allen Auswertungen mit. Rote Meldung „NICHT dauerhaft gespeichert – Kasse nicht neu laden“; die „verbucht“-Meldung überschreibt sie nicht. Nachtrag automatisch, sobald Platz ist (spätestens alle 20 s, nach dem Umlagern der Fotos, beim nächsten Speichern). Beim Schließen der Seite fragt der Browser nach |
| Reklamation (alter Weg über das Entnahmefenster): der Erstattungsbon wurde zuerst gebucht, danach scheiterte das Protokoll. Die Kasse meldete einen Fehler; erneutes Tippen zahlte ein zweites Mal aus (KC-KASSE-REKLAMATION-NICHT-DOPPELT) | Vorher wird geprüft, ob das Protokoll Platz hat. Wenn nicht, wird nichts gebucht („Reklamation NICHT gebucht, es wurde nichts ausgezahlt“). Scheitert das Protokoll trotzdem nach der Buchung, merkt sich die Kasse den Vorgang („NICHT nochmal auszahlen“). Erneutes Tippen trägt dann nur das Protokoll nach, ohne zweite Auszahlung |

Build-Kennung Kasse `0.31.3.6-r138-speicher`, `kc-oberflaechen-anwenden` 0.9.26, `kc-sync-remote-command` 1.7.2.
Bestehende Tests angepasst:
- `manager-verkaeufe-abholen`: Das Foto wird jetzt in der Fotoablage gesucht. Es gibt 8 statt 7 sichere Meldestellen, neu ist das nachgetragene Reklamationsprotokoll.
- Build-Kennung r138 in allen Tests.

# Paket r139 (20.12.2026) – dritte Prüfung, Teil D: Kleinigkeiten
Test: `node tests/kleinigkeiten-d.test.cjs` (Kasse, Schulungskasse, PC-Manager, Schulungs-Manager).
Gegenprobe: mit dem Stand r138 sind 36 von 46 Punkten rot. Grün bleiben dort nur Punkte, die vorher schon stimmten: Version in der Kasse, Aushilfe im PC-Manager, keine Skriptfehler.

| Befund | Jetzt |
|---|---|
| D1 Ganz mit Gutschein bezahlt: der Bon zeigte „Zahlart VOUCHER“; bei Teilzahlung stand in der Steuerspalte der Gutscheinzeile „?“ (KC-KASSE-GUTSCHEIN-BON) | „Zahlart GUTSCHEIN“; die Gutscheinzeile hat keinen Steuerbuchstaben (sie ist Bezahlung, kein Umsatz) |
| D2 „Rückgängig“ nach dem Auflösen einer ½-Portion nahm nur die Menge zurück: die ½-Zeile blieb weg (KC-KASSE-HALB-RUECKGAENGIG) | „Rückgängig“ stellt genau diesen Schritt wieder her (½-Zeile wieder da, die ganze Zeile wieder eins weniger) |
| D3 Trinkgeld bei offenem Bon wurde mit der Nummer des noch nicht gebuchten Bons gespeichert. Wurde der Bon verworfen, bekam der nächste Kunde dieselbe Nummer; dessen Storno buchte das Trinkgeld ab und es entstand ein Überschuss (KC-KASSE-TRINKGELD-OHNE-OFFENEN-BON) | Direkt eingetipptes Trinkgeld wird ohne Bonnummer gespeichert; das Trinkgeld-Fenster schlägt keine Nummer eines offenen Bons mehr vor (von Hand eintragen geht weiter) |
| D4 X-Bericht: Spenden zählten ab Beginn einschließlich und ohne Ende – anders als Trinkgeld und Verkäufe (KC-XBERICHT-SPENDEN-ZEITRAUM) | dieselben Grenzen: nach dem Beginn, bis zum Ende (z. B. Abschluss „bis Markttagwechsel“). Nur die Zeitgrenze geändert |
| D5 PC-Manager, Entnahmen: der Storno einer Reklamationsauszahlung erschien als weitere Entnahme; 0-€-Einträge zeigten „-0,00 €“ | Storno positiv, 0 € als „0,00 €“ |
| D6 CSV/Excel-Export nahm immer die Umsatzzeilen, egal welcher Datentyp gewählt war | bei Trinkgeld, Entnahmen, Helfer-/Personal-Buchungen usw. genau die angezeigten Zeilen (Beträge als Zahl); Umsätze unverändert |
| D7 Filter „Warengruppe“ verwarf Zeilen gelöschter Artikel, das Kreisdiagramm zählte sie | eine Regel für beide: Stammsatz, sonst Warengruppe am Bon |
| D8 Häkchen „½ Portion erlaubt“ wirkte nie: die Betreiberregel vom 20.09.2026 setzte die Freigabe beim Speichern immer neu, die Kasse ebenso | Das Häkchen zeigt nur noch die Regel an (gesperrt, mit Erklärung) und folgt Warengruppe, Name und Preis sofort. Die Regel selbst ist unverändert |
| D9 Feld „Erinnerung nach … Sekunden“ fehlte, gesendet wurden immer 30 s | Feld in den Einstellungen (Kasse wie bisher: am Stand umgestellt geht vor) |
| D10 „Ohne Umsatz“: stornierte Trinkgelder standen als „aufrunden-storno“ usw. | „Aufrunden (Storno)“ usw. – nur Anzeige |
| D11 Schulungskasse: fest „V0.31.3.6 Repair 12“, Selbstprüfung erwartete diesen Text | Version aus der Build-Kennung wie in der Kasse, Selbstprüfung gleich |
| D12 Startseite: Titel „Schulung V0.29.3“, Text V0.29.6 | Titel V0.29.6 |
| D13 Schulung: Wechselgeld-Einstellungen ohne Standardfüllung; Schulungs-Manager ohne Feld „Erinnerung“ und ohne Aushilfe in der Entnahmeliste | gleich wie Kasse/PC-Manager (`schulung/shared/kc-cash-measure-settings.js` = `shared/…`) |
| D14 Schulung lud Zeiterfassung 0.5.0, verlangt ist 0.5.1 (Release-Gate REL-005) | `schulung/pc-manager/time-clock-manager.js` = PC-Manager (0.5.1, mit den festen Teilnahme-Vorgaben) |

Bewusst nicht geändert:
- Die PIN bleibt vierstellig.
- `window.KCManagerAppVersion` bleibt V0.31.2.5.
- Pfandspende und EC-Karte warten auf Betreiber und Steuerberatung.

Build-Kennungen:
- Kasse: `0.31.3.6-r139-kleinigkeiten`
- PC-Manager-App: `20261220-kleinigkeiten` (Schulung: `-schulung`)
- `kc-sonderbuchungen`: 1.0.3
- `time-clock-manager`: 0.5.3
- Schulungs-Wechselgeldeinstellungen: 1.1.0

Bestehender Test angepasst: Versionsangabe `kc-sonderbuchungen` in `tagesgrenze-pfand`.

# Paket r140 (20.12.2026) – Nachprüfung von r139, Teil E: Restpunkte
Test: `node tests/restpunkte-e.test.cjs` (Import-Kern, Kasse, Schulungskasse, PC-Manager, Schulungs-Manager; Uhr fest auf 20.12.2026 15:30 deutscher Zeit).
Gegenprobe: mit dem Stand r139 sind 54 von 75 Punkten der ersten Fassung rot; die 12 Punkte des Nachtrags (unten) sind mit der ersten r140-Fassung zu 10 rot. Grün bleiben dort nur Punkte, die Bestehendes absichern: Pfand ohne Storno, Manifest passt zum geladenen Import-Kern, Schulung byte-gleich, übrige Bon-Felder der Kasse bleiben, an der Kasse geänderte Darstellung bleibt, Lieferant beim erfolgreichen Speichern, keine Skriptfehler.

| Befund | Jetzt |
|---|---|
| E1 PC-Manager: Pfand ausgegeben/zurückgezahlt wurde nach dem Vorzeichen des Betrags eingeordnet, die Stück ohne Vorzeichen gezählt. Glühwein mit Pfand + Storno und Pfandrückgabe + Storno ergab „ausgegeben +2,00 € / 3 Stück, zurückgezahlt −2,00 € / 1 Stück“ (KC-MANAGER-PFAND-STORNO) | Im Storno zählt das Vorzeichen der Originalzeile (wie Finanzamt-Export 1.4.1), Stück mit Vorzeichen: beide 0. Ebenso die Kachel „Pfandrückgaben“. Import-Kern 0.5.5 (Schulung byte-gleich) |
| E2 Kasse, Verkaufsbericht: Preis × Menge – Zusätze fehlten („Glühwein + Schuss Rum“ 3,50 statt 4,50), Gutschein-Zahlzeilen standen als Minus-Umsatz, der Storno eines Personal-/Helferbons zählte mit (KC-KASSE-VERKAUFSBERICHT-WIE-MANAGER) | Zeilenbetrag laut Kasse ohne Pfand (wie der PC-Manager), Gutscheinzeilen übersprungen, interne Bons samt Storno draußen (Regel wie mwst-core `istIntern`). Einzelpreis in „Einzelumsätze“ = Zeilenbetrag / Menge |
| E3 Storno bei vollem Speicher: nach dem Gegenbon brachen ungeschützte Schreibzugriffe ab – Trinkgeld-Gegenbuchung fehlte (Überschuss), Reklamationsauszahlung blieb, Mitglied blieb belastet, der nächste Bon bekam die Nummer des Gegenbons. Nach einem Verkauf wurde ein gescheitertes Speichern der Bonnummer verschluckt (KC-KASSE-STORNO-SPEICHER-VOLL) | Bonnummer wird direkt nach dem Gegenbon weitergezählt. Trinkgeld/Spende über `kcListeSpeichern` (zählen sofort mit), Entnahme-Gegenbuchung, Kontobuchung und Bonnummer als wiederholbare Schritte, die automatisch nachgetragen werden (alle 20 s und beim Schließen; Warnung beim Schließen). Rote Meldung „Storno … ist gebucht. … NICHT dauerhaft gespeichert“ statt „Storno gebucht“. Nach einem Verkauf ebenso: „die nächste Bonnummer ist … NICHT dauerhaft gespeichert“. Eine gescheiterte Gutschein-Gutschrift wird nicht wiederholt (sonst doppelt), aber in derselben Meldung genannt |
| E4 Die MwSt-Darstellung des Bons (peritem/block/none) kam nie an einer Kasse an (KC-MWST-DARSTELLUNG-AN-KASSE) | geht in `bonVorgabe` mit (nur gültige Werte). Die Kasse übernimmt jedes Feld nur, wenn es sich im PC-Manager geändert hat; alle anderen Bon-Felder der Kasse bleiben. Beim ersten Empfang nach dem Update gilt die Einstellung des PC-Managers |
| E5 Trinkgeld-Fenster und Direkt-Trinkgeld meldeten bei vollem Speicher trotzdem „gespeichert“/„verbucht“ mit grünem Haken (KC-KASSE-TRINKGELD-SPEICHER-VOLL) | gleiche Sperre wie in den anderen Trinkgeld-Wegen: die rote Meldung bleibt stehen |
| E6 Wiederherstellung wartete nicht auf die Belegfotos und meldete „vollständig ersetzt“; Sicherung/Export ließen ein nicht lesbares Foto still weg (KC-KASSE-BELEGFOTO-WIEDERHERSTELLEN, -LESEFEHLER) | Fotos werden abgewartet (`Promise.allSettled`), jedes nicht gespeicherte erscheint unter „Wiederherstellung unvollständig“. Nicht lesbare Fotos: rote Hinweiszeile, in der Sicherungsmeldung „ACHTUNG: … fehlt in der Datei“; der Verweis bleibt im Eintrag |
| E7 PC-Manager: leeres Feld „Erinnerung nach … Sekunden“ wurde 0 (Erinnerung aus) | leeres Feld = 30; ausdrücklich 0 bleibt 0 |
| E8 Trinkgeld-Einzelliste und CSV/Excel zeigten rohe Namen wie „aufrunden-storno“ | `herkunft()` aus `kc-sonderbuchungen` (1.0.4): „Aufrunden (Storno)“ – nur Anzeige |
| E9 Lieferanten-Zuordnung wurde bei jedem Klick auf „Speichern“ gespeichert, auch wenn der Artikel abgelehnt wurde (z. B. kein Steuersatz) | erst nach erfolgreichem Speichern (Ereignis `kc:artikel-gespeichert` aus dem Speicher-Handler); `kc-supplier-link` 1.0.1 |
| E10 Fern-Löschen: `deleteDatabase('kc_belegfotos_v1')` blieb blockiert, solange die Kasse die Ablage offen hielt; die 20-s-Wiederholung bzw. das Schließen konnte vorgemerkte Trinkgelder nach dem Löschen wieder hineinschreiben | Kasse schließt die Fotoablage bei `onversionchange`. Vor dem Löschen werden alle vorgemerkten Einträge verworfen (`kcNachtragVerwerfen`); `kc-sync-remote-command` 1.7.3 |
| E11 CI: `schulung/shared/kc-cash-measure-settings.js` fehlte in den paths-Listen; `tests/haendlerausweis.test.cjs` fehlte in einer der beiden Listen (in der push-Liste, Zeile 7 – die pull_request-Liste in Zeile 4 hatte ihn) | beide Listen gleich (auch `shared/kc-cash-measure-settings.js` aufgenommen) |
| Nachtrag A – Reklamation (Entnahmefenster): scheiterte nach dem gebuchten Reklamationsbon das Speichern der Bonnummer, warf `recordComplaintRefund` – Bon und Auszahlung waren gebucht, das Reklamationsprotokoll fehlte, die Kasse meldete einen Fehler (Gefahr: zweite Auszahlung) (KC-KASSE-REKLAMATION-BONNUMMER) | wie E3: Bonnummer weiter, Speichern vorgemerkt und nachgetragen; Protokoll wird gespeichert; rote Meldung „Reklamationsbon … und Auszahlung sind gebucht (NICHT nochmal auszahlen) …“ |
| Nachtrag B – Divers-Satz und MwSt-Darstellung kamen nur über „Stammdaten senden“ an, nicht mit der `.kcpos`-Konfigurationsdatei (KC-DIVERS-SATZ-KCPOS) | die Datei trägt `settings.bonVorgabe`; die Kasse übernimmt sie beim Einlesen nach derselben Regel wie beim Abgleich (eine Funktion `KCMasterDataSync.bonVorgabeAnwenden`). Alte Dateien ohne Vorgabe ändern nichts |
| Nachtrag C – Fern-Löschen ließ die Spenden (`kc_donation_records`) liegen | stehen jetzt auf der Löschliste |
| E12 Zeiterfassung: Kennung 0.5.1, Build-Tag 0.5.3. Ursache: Inhalt in r137 und r139 geändert, nur der Tag wurde hochgezählt | Kennung, Build-Tag und Release-Manifest (Haupt und Schulung) einheitlich **0.5.4** (neuer Inhalt → neuer Tag, kein REL-005) |

Bewusst nicht geändert:
- Die PIN bleibt vierstellig.
- `window.KCManagerAppVersion` bleibt V0.31.2.5 (Release-Gate).
- Becher 7 %, alle Pfand-Artikel 19 %. Trinkgeld = TrinkgeldAN mit Schlüssel 5.
- Pfandspende und EC-Karte warten auf Betreiber und Steuerberatung.

Build-Kennungen:
- Kasse: `0.31.3.6-r140-restpunkte`
- PC-Manager-App: `20261220-restpunkte` (Schulung: `-schulung`)
- Import-Kern 0.5.5 · `kc-sonderbuchungen` 1.0.4 · `kc-supplier-link` 1.0.1 · `dev-quick-access` 0.29.24 · `time-clock-manager` 0.5.4
- Kasse: `kc-sync-master-data` 1.2.2 · `kc-sync-remote-command` 1.7.3

Release-Manifest (Haupt und Schulung): `salesImportCore` 0.5.5, `timeClockManager` 0.5.4.

Bestehende Tests angepasst:
- nur Versionsangaben: `steuersatz-pfand-kombi`, `tagesgrenze-pfand`, `manager-storno-ursprung`, `pruefung-zwei-b` (Import-Kern 0.5.5, Sonderbuchungen 1.0.4); Fernbefehl 1.7.3 / Stammdaten-Abgleich 1.2.2 / dev-quick-access 0.29.24 in `abschluss-fern`, `abschluss-pruefung`, `fernmodus-platz`, `geraete-neustart`, `kassen-nachricht`, `mitglieder-nachricht`, `sw-daten-frisch`, `stammdaten-sparsam`, `finance-uebergabe-erledigt`, `supergau-neustart-ohne-kassen-pc`; Build-Kennung r140 in allen Tests.
- `dsfinvk-export`: Prüfung „.kcpos trägt alle Einstellungen“ nimmt auch die Form über `KCKassenEinstellungen(...)` an.
- Quelltext-Prüfungen auf die neue, geschützte Form: `kasse-pruefung-08-10` (Bonnummer nach dem Verkauf über `kcNachtragSchritt` statt still über `sicher`), `kasse-storno-live` (`kcSicherMelden` im Storno über `still(...)`). Die Absicherung selbst bleibt.
- `manager-verkaeufe-abholen` (läuft im SuperGAU-Audit, nicht in der Laufliste): Storno und Reklamation melden weiter sicher, jetzt in der geschützten Form (Storno über `still("Nachreichen",…)`, Reklamations-Bonnummer über `kcNachtragSchritt`).

Geprüft, kein Fehler: Im Pfand-Modus „manuell“ hängt kein Pfand am Getränk (`deposits` leer), der Abzug im Import-Kern trifft dort also nichts.
Bekannt, nicht geändert: Spenden werden (anders als Trinkgeld) nicht über `kcSicherMeldenBeleg` an den Kassen-PC gemeldet – war schon so, eigene Entscheidung.
