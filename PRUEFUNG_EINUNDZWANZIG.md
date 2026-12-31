# Einundzwanzigste Prüfung – Kasse und PC-Manager (31.12.2026)

Geprüft wurde der Stand r202 (`0.31.3.6-r202-wechsel-analyse`), vor allem die neuen Teile seit der zwanzigsten Prüfung (r198 bis r202). Korrigiert mit r203 (`0.31.3.6-r203-pruefung-21`).
Dieses Repo ist öffentlich: keine Namen, Schlüssel, Beträge oder Mitgliederdaten.

## Was geprüft wurde

| Bereich | Umfang | Ergebnis |
|---|---|---|
| Neuer Programmtext r198 bis r202 | Fenster parken, Update, Bon retten, Hänger-Messung, Wechsel-Register, Mini-PC-Dienst, Stand-Brücke, Migrationen | Fund 1 |
| Verkauf an der Kasse, zufällig gemischt, mit eigener Rechnung verglichen | 61 Verkäufe, 14 Stornos, 17 Ersatz, 21 Tagesabschlüsse, 33-mal Neuladen mit offenem Bon | keine Abweichung, keine Bonnummer doppelt |
| Zwei und drei Kassenfenster gleichzeitig | 16 Verkäufe, 18-mal „Hier weiterarbeiten“, 15-mal Neuladen | kein Bon verloren oder doppelt |
| Register „Warengruppen-Wechsel“ mit eigener Rechnung verglichen | 6.216 Werte, 60 zufällige Filter | richtig |
| PC-Manager bei 900 bis 1920 px | Dashboard-Register und Kopfzeile | Funde 2 und 3 |
| Vereinsdatenbank, nur gelesen | Migration von r202, Zugriffsschutz der Tabellen | Migration ist eingespielt, keine Tabelle ohne Zugriffsschutz |
| Alle Dauertests, Stand r203 | 398 Testdateien, auch die drei mit Test-Datenbank | alle grün; zwei zuerst rot (alte Versionsnummer im Test, Paketliste noch nicht erneuert), berichtigt und wiederholt |

## Funde und Korrekturen

| Nr. | Wo | Fund | Korrektur |
|---|---|---|---|
| 1 | PC-Manager zu Hause, Statistik und Wechsel-Register | Wählt man einen anderen Stand, blieben die Werte des vorigen stehen, und die älteren Werte des neuen kamen nie. Heute ohne Folge, weil es nur einen Stand gibt. In der Statistik älter als r202 | Bei anderem Stand wird von vorn geladen, auch eine Antwort, die noch unterwegs ist, wird verworfen (`KC-FERNMODUS-QUELLE`) |
| 2 | PC-Manager, Kopfzeile | Bis etwa 1340 px Fensterbreite breiter als das Fenster, sobald „Verbindungen prüfen“ da ist (in der Schulung bis etwa 1580 px). Älter als r202 | Die Kopfzeile bricht um, ab 1600 px unverändert (`KC-PCM-KOPFZEILE-BREITE`) |
| 3 | PC-Manager, Kopfzeile | Der Knopf „Verbindungen prüfen“ verschwand alle paar Sekunden und kam wieder; die Kopfzeile sprang dabei. Die Lämpchen-Anzeige hielt ihn für eine gelöschte Kasse. Älter als r202 | Entfernt werden nur noch Lämpchen gelöschter Kassen (`KC-KOPFZEILE-KNOPF-BLEIBT`) |

Dazu ein Test berichtigt, das Programm war dort richtig: `dsfinvk-schulung` wurde rot, wenn eine normale Abfrage im Hintergrund in die Prüfung fiel.
Dauertest: `tests/pruefung-einundzwanzig.test.cjs`.

## Grenzen

- Das Wechsel-Register rechnet bei sehr vielen Werten spürbar: 54.000 Wechsel (etwa 25 volle Markttage) brauchten hier knapp eine Sekunde, jede Minute einmal, solange es offen ist. Kein Fehler, nur merken.
- Sind Rechner stark ausgelastet, werden einzelne Tests rot, weil Seiten langsamer laden. Einzeln wiederholt sind sie grün.

## Nicht geprüft

- Echte Geräte am Stand, echtes Netz, Drucker, TSE über Cloud.
- Der Zufallslauf liegt nicht als Dauertest im Repo, nur die Tests zu den Funden.
