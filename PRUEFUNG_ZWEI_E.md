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
