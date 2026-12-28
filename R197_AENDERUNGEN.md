# r197: Protokolle, Reklamation über Kassen hinweg, Nummernänderung (28.12.2026)

Programmstand `0.31.3.6-r197-protokoll`. Zuerst den PC-Manager (Stand-PC), dann die Kassen aktualisieren.
Alles ist mit nachgestellten Kassen, Diensten und Datenbanken geprüft, nicht mit echten Tablets.

## 1. Lückenloses Änderungsprotokoll (M19, KC-PROTOKOLL-LUECKENLOS)

- Jeder Eintrag bekommt je Gerät eine fortlaufende Nummer und eine Prüfsumme über sich und seinen Vorgänger. Ablage: IndexedDB.
- Die Kasse schickt die Einträge an den Stand-PC. Im PC-Manager: **Auswertung & Daten → Änderungsprotokoll** mit dem Ergebnis
  lückenlos, Lücke (welche Nummern), verändert (welche Nummern) oder unbekannt. Unbekannt gilt nie als in Ordnung.
- Entscheidung Betreiber 28.12.: im Protokoll steht nur eine **Kennung**, kein Name. Die **Aufbewahrungsfrist ist offen**, deshalb wird
  nirgends etwas gelöscht.
- Einträge vor r197 bleiben auf dem Gerät, ohne Nummer.
- Grenze: Wer vollen Zugriff auf ein Gerät hat, kann dort alles löschen. Erkennbar ist das nur, wenn der Stand-PC die Einträge schon hatte.
- Test: `tests/protokoll-lueckenlos.test.cjs`

## 2. Signaturliste der TSE in der IndexedDB (KC-TSE-SIGNATUREN-IDB)

Die Liste liegt nicht mehr im kleinen Speicher (localStorage). Vorhandene Einträge ziehen beim ersten Start um. Die TSE bleibt
ausgeschaltet. Test: `tests/tse-signaturen-ablage.test.cjs`

## 3. Reklamation mit Bons der anderen Kasse (KC-REKLAMATION-ANDERE-KASSE)

- In der Bon-Auswahl stehen unter den eigenen Bons die Bons der anderen Kassen. Erstattet wird der dort bezahlte Preis.
- Der Stand-PC merkt vor, was gerade reklamiert wird. So wird kein Artikel an zwei Kassen doppelt erstattet und kein Bon storniert,
  über den eine Reklamation läuft.
- Antwort des Stand-PCs ohne Bediener, Gutschein-Nummern, Notizen und Helfergruppen.
- Grenzen: Bons der anderen Kasse nur, solange der Stand-PC erreichbar ist. Eigene Bons gehen auch ohne ihn, mit Hinweis.
  Sehr lange Bons sind gekürzt bekannt und nur an ihrer eigenen Kasse reklamierbar. Im Übungsmodus aus.
- Test: `tests/reklamation-andere-kasse.test.cjs`

## 4. Nummernänderung überall (KC-NUMMERNWECHSEL-UEBERALL)

Wird im PC-Manager die Nummer eines Artikels geändert, folgen jetzt auch:

| Wo | Wann |
|---|---|
| Lieferant und Ausgabegefäße in der Vereinsdatenbank | sobald der PC-Manager online und bei Supabase angemeldet ist; Offenes bleibt vorgemerkt, auch nach einem Neustart |
| Ausverkauft-Liste | sofort unter der neuen Nummer; die alte Sperre fällt drei Minuten nach dem Senden der Stammdaten weg |
| Kombis, Angebote und Favoriten der Kassen | mit dem nächsten Senden der Stammdaten |
| Artikelinfo (Schuss Rum, Schuss Amaretto) | beim nächsten Laden |
| Preisetiketten der Club-App | beim nächsten Senden (die Liste wird immer als Ganzes ersetzt) |

- Ausgeführt von `pc-manager/kc-nummernwechsel.js`. An der Datenbank selbst wurde nichts geändert, es braucht keine Migration.
- Trägt inzwischen ein anderer Artikel die alte Nummer, wird nichts umgezogen; der PC-Manager meldet das.
- Fest eingetragene Ausgabegefäße schützt die Datenbank; auch das wird gemeldet.
- Alte Bons und der Finanzamt-Export behalten die Nummer, unter der verkauft wurde.
- Weiter gesperrt: Artikel, die an einem Rezept oder an der Auswahl einer Kassenoberfläche hängen, und die drei Pfandrückgabe-Artikel.
- Test: `tests/nummernwechsel-ueberall.test.cjs`

## 5. Kleineres

- Verwaltungscode im PC-Manager: „Anzeigen“ macht ihn 30 Sekunden lesbar (KC-VERWALTUNGSCODE-LESBAR).
- Kurzanleitung (PDF) neu gebaut: Lupe, Reklamation mit Bon, aktuelle Bilder.
- Update-Test `r176-update-atomar` wartet auf Ereignisse statt auf feste Zeiten.

## 6. Korrekturen aus der zwanzigsten Prüfung

Kombis, Angebote und Konten beim Einlesen einer `.kcpos`-Datei, Nummernänderung auf neuen Tablets, Lieferant beim schnellen
Artikelwechsel und drei kleinere. Einzelheiten: `PRUEFUNG_ZWANZIG.md`

## Am Stand prüfen

1. Auswertung & Daten → Änderungsprotokoll: jede Kasse steht auf „lückenlos“.
2. An Kasse 2 verkaufen, an Kasse 1 über diesen Bon reklamieren; dasselbe Stück an Kasse 2 noch einmal versuchen (muss abgelehnt werden).
3. Einen Artikel ohne Rezept umnummerieren, Stammdaten senden: Lieferant und Ausgabegefäße im PC-Manager, Kombi an der Kasse ansehen.
