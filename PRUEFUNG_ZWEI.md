# KC-PRUEFUNG-ZWEI – die fünf wichtigsten Befunde der zweiten Prüfung (r125)

Stand: 19.12.2026 · Auftrag Betreiber („behebe erst die wichtigsten Fehler“) nach der zweiten Prüfung von Kasse und PC-Manager.

## Was geändert ist

| Nr. | Kennung | Vorher | Jetzt |
|---|---|---|---|
| 1 | KC-KASSE-TRAINING-LEERER-BON | Ein Tipp auf den Trainings-Knopf schaltete auch bei offenem Bon um. Der echte Bon wurde beim Bezahlen ein Übungsbon: Geld in der Kasse, kein Umsatz. | Mit offenem Bon wird nicht umgeschaltet. Meldung: „Erst den offenen Bon abschließen oder verwerfen …“. Gilt auch für „Stoßzeiten“, die das Training sonst still beendet hätten. |
| 2 | KC-GUTSCHEIN-UEBUNG | Ein im Training ausgestellter Gutschein (ohne Geld) wurde danach als echte Zahlung angenommen und zählte als offene Verpflichtung. | Ein Übungs-Gutschein gilt nur im Training. Prüfen, Einlösen und der Abschluss eines Bons mit seiner Zeile werden im echten Verkauf abgelehnt; er zählt nicht zum offenen Guthaben. |
| 3 | KC-KASSE-UPDATE-GANZ | Kamen bei einem Update nicht alle Dateien an, wurde der alte, vollständige Offline-Speicher trotzdem gelöscht. Ohne Netz konnte die Kasse danach unvollständig starten. | Ein Update wird nur übernommen, wenn alle Dateien angekommen sind. Sonst bleibt der bisherige Stand aktiv, der halbe neue Speicher wird verworfen, und beim nächsten Öffnen wird es erneut versucht. Ersteinrichtung unverändert. |
| 4 | KC-MANAGER-STORNO-URSPRUNG (Nachtrag) | Im Reiter „Umsatz- und Kundenanalyse“ zog das Storno eines Personal-/Helferbons Umsatz und Bestand ab; die Übersicht rechnete richtig. Bei großen Bons fehlte die Herkunft in der Meldung an den PC-Manager. | Der Analyse-Kern (0.1.3) lässt solche Stornos außen vor, wie die Übersicht. Der schlanke Bon trägt `originalType` mit. |
| 5 | KC-GESCHAEFTSJAHR-EHRLICH | Der Assistent „Neues Geschäftsjahr“ meldete „Nächste Bonnummer: 000001“. Er schrieb aber nur Werte, die kein Programm liest – an den Kassen änderte sich nichts. | Der Assistent sagt, was er tut: Sicherung, Archiv, neues Geschäftsjahr. Die Bonnummern der Kassen laufen fortlaufend weiter. Das Feld „Erste Bonnummer“ und die Anzeige „Nächste Bonnummer“ sind ausgeblendet. |

## Bewusst nicht geändert

- **Bonnummern zum Jahreswechsel zurücksetzen.** Das wäre eine neue Funktion an den Kassen (Gutschein-Einlösungen und Stornos verweisen auf Bonnummern) und ist eine Entscheidung des Betreibers. Fortlaufende Nummern sind der sichere Zustand.
- Alle übrigen Befunde der zweiten Prüfung (Rabatt für später getippte Artikel, „Andere Menge“, Reklamation, Löschen ohne Rückfrage im PC-Manager, Vollbackup, Bedienung) – eigene Pakete.

## Grenzen

- Punkt 3 schützt vor einem halben Update. Fehlt eine Datei dauerhaft auf dem Server, bleibt die Kasse auf dem alten Stand, bis die Datei da ist; der Test prüft deshalb, dass alle Dateien der Liste vorhanden sind.
- Punkt 2: Gutscheine liegen weiter nur auf dem ausstellenden Tablet.

## Definition of Done

- [x] Kasse, Schulungskasse und Rechner gleich; PC-Manager und Schulungs-PC-Manager gleich
- [x] Test `tests/pruefung-zwei.test.cjs` (42 Prüfungen) in CI
- [x] Build r125 (`0.31.3.6-r125-pruefung-zwei`), `kc-gutschein.js` 0.2.5, Analyse-Kern 0.1.3, Stand gesetzt, Rechner gebaut
