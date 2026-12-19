# Zweite Prüfung, Paket 2 (r126, 19.12.2026) – KC-PRUEFUNG-ZWEI

Fortsetzung von `PRUEFUNG_ZWEI.md`. Test: `node tests/pruefung-zwei-b.test.cjs`.

## Kasse
| Befund | Jetzt |
|---|---|
| Rabatt „auf alle Artikel“ galt nicht für danach getippte Artikel | Rabatt auf alle zieht später getippte Artikel nach; Rabatt auf eine Auswahl bleibt bei der Auswahl |
| „Andere Menge“ nahm 2,5 oder 5000 an | nur ganze Zahlen von 1 bis 999, auch über das Tastenfeld; halbe Portionen bleiben einzeln |
| „Gegeben“ blieb nach geleertem Bon stehen | verfällt mit dem leeren Bon |
| Reklamation nahm alle übernommenen Bon-Artikel aus dem Bon, auch abgewählte | nur die wirklich reklamierte Stückzahl |
| Gutschein wurde ohne Rückfrage ausgestellt | Rückfrage mit Betrag, Betrag auf Cent gerundet |
| Zweites Kassenfenster über `…/pos/` statt `…/pos/index.html` oder mit `?training=1` blieb offen | beides gilt als dieselbe Kasse und wird gesperrt; nur die eingebettete Schulung ist ausgenommen |
| Varianten- und Pfandname ungefiltert im Bon | gefiltert |
| Doppeltipp auf BAR meldete nach dem Verkauf „Kein Bon“ | 1,5 Sekunden nach einem Verkauf bleibt die Meldung aus |

## PC-Manager
| Befund | Jetzt |
|---|---|
| Artikel und Warengruppe wurden ohne Rückfrage gelöscht | Rückfrage mit Namen |
| `Auswertung.csv` in Excel unbrauchbar (Punkt statt Komma, Umlaute, Semikolon im Text) | Dezimalkomma, Anführungszeichen, Kennung für Umlaute, kein Formelstart |
| Vollbackup ohne Stempelzeiten, TV-Präsentation, Lieferanten, Pfandgläser | sind dabei. Bewusst nicht dabei: Personen-Anmeldedaten und Sicherheitskarten (Backup ist Klartext) |
| Wiederherstellen überschrieb ohne Zahlen und ohne Rückweg | zeigt Verkäufe/Abschlüsse vorher–nachher und lädt vorher ein Vollbackup des jetzigen Stands herunter |
| „Datei entschlüsseln“ zeigte Dateiinhalt ungefiltert | gefiltert |
| Halbe Portion ging beim Import verloren (sales-import-core 0.5.1) | bleibt erhalten, alte Daten bleiben lesbar |
| Finanzamt-Export ließ zurückgebuchtes Trinkgeld weg (dsfinvk-export-core 1.2.1) | wird mitgerechnet |

## Noch offen
Siehe Liste am Ende von `PRUEFUNG_ZWEI.md`; hinzu: Gutschein-Storno und Beleg beim Ausstellen, Gutscheine nur auf dem ausstellenden Tablet,
Rückgeld-Anzeige nach dem Verkauf, PIN-Einrichtung ohne Wiederholung, Rolle „Kassenwart“ ohne eigene Rechte, Tagesgrenze (UTC) in Auswertungen.
