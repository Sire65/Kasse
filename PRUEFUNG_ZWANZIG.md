# Zwanzigste Prüfung – Kasse und PC-Manager (28.12.2026)

Geprüft wurde der Stand r197 (`0.31.3.6-r197-protokoll`) vor dem Einspielen, vor allem die neuen Teile. Korrigiert wurde im selben Stand.
Dieses Repo ist öffentlich: keine Namen, Schlüssel, Beträge oder Mitgliederdaten.

## Was geprüft wurde

| Bereich | Umfang | Ergebnis |
|---|---|---|
| Neuer Programmtext von r197 | Protokolle, Reklamation, Nummernänderung, TSE-Ablage, Dienste | Funde 2, 3, 5, 6, 7 |
| Zwei Kassen mit echtem Kassen-PC-Dienst: Verkauf, Reklamation, Ersatz, Storno, Neuladen, zufällig gemischt | 276 Schritte, 43 Bons | nie zu viel erstattet, keine Bonnummer doppelt, alle Bons angekommen |
| Dasselbe mit Ausfällen des Kassen-PCs | 348 Schritte, 62 Bons | alle Bons angekommen; 2 Bons zu viel erstattet (bekannte Grenze, siehe unten) |
| Nummernänderung hin, zurück und über Neustarts | über das echte Formular | richtig nach Korrektur |
| Einlesen der `.kcpos`-Datei an der Kasse | ohne, mit leeren und mit gefüllten Listen | Funde 1 und 4 |

## Funde und Korrekturen

| Nr. | Wo | Fund | Korrektur |
|---|---|---|---|
| 1 | Kasse, Konfigurationsdatei (`.kcpos`) | Das Einlesen löschte alle Kombis und Angebote der Kasse. Der PC-Manager schreibt keine in die Datei, das Fehlen galt als leere Liste. Älter als r197 | Nur eine gefüllte Liste ersetzt die vorhandene (`KC-KCPOS-KOMBIS-BLEIBEN`). Auch eine Nummernänderung aus der Datei wirkt jetzt |
| 2 | PC-Manager, Lieferant am Artikel | Beim schnellen Wechsel zwischen zwei Artikeln konnte der Lieferant des vorigen erscheinen und beim Speichern falsch zugeordnet werden. Älter als r197 | Nur die jüngste Abfrage zählt; bis zur Antwort ist nichts gewählt |
| 3 | Kasse, neues Tablet | Nach einer Nummernänderung fehlten auf einem neu eingerichteten Tablet die Kombis mit diesem Artikel | Die mitgelieferten Kombis ziehen mit (`KC-NUMMERNWECHSEL-NEUES-TABLET`) |
| 4 | Kasse, Konfigurationsdatei | Die Konten für „Auf Konto“ standen in der Datei, kamen aber nie an | Werden übernommen (`KC-KCPOS-KONTEN`) |
| 5 | PC-Manager, Ausgabegefäße | Nach einer Nummernänderung legte jeder Start die alte Nummer wieder an | Es wird die heutige Nummer verwendet |
| 6 | Kasse, Ausverkauft | Nach einer Nummernänderung wurde die Feuerzangenbowle nicht mehr mit vorgeschlagen, wenn Glühwein rot ausverkauft ist (gesperrt war sie trotzdem) | Der Vorschlag kennt die heutige Nummer |
| 7 | PC-Manager, stiller Stammdaten-Versand | Die alte Ausverkauft-Sperre blieb länger stehen als nötig | Auch dieser Versand meldet „gesendet“ |
| 8 | PC-Manager, Zeiterfassung | Meldete sich mit einer anderen Versionsnummer, als geladen wurde (falscher Versionshinweis). Neu in r197 | Kennung und Versionsliste angeglichen |

Dazu zwei Tests berichtigt, das Programm war dort richtig: `pruefung-fuenf-manager-speichern` (veraltet) und `protokoll-lueckenlos`
(suchte die Test-PIN auch in zufälligen Prüfsummen und war deshalb manchmal rot).
Dauertest: `tests/pruefung-zwanzig.test.cjs`.

## Grenzen

- Ist der Kassen-PC weg, prüft jede Kasse nur ihre eigenen Bons. Dann kann über denselben Bon an zwei Kassen reklamiert werden.
  Das ist so gewollt, damit der Verkauf weiterläuft; die Kasse sagt dazu „nicht geprüft“.
- Tauschen zwei Artikel ihre Nummern und einer davon ist ausverkauft, können danach beide gesperrt sein. Von Hand freigeben.
- Protokolleinträge aus der Zeit vor r197 enthalten noch Bedienernamen. Sie bleiben auf dem Tablet und in dessen Sicherung und gehen nicht an den PC-Manager.

## Nicht geprüft

- Echte Geräte am Stand, echtes Netz, echte Vereinsdatenbank, TSE über Cloud.
- Der Zufallslauf liegt nicht als Dauertest im Repo, nur die Tests zu den Funden.
