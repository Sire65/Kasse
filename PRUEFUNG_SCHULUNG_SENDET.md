# r187 – Die Schulung sendet nichts und ändert die TV-Präsentation nicht (26.12.2026)

Entscheidung Betreiber 26.12.: Die drei offenen Punkte aus `PRUEFUNG_SECHZEHN.md` („Nicht behoben“) werden gesperrt bzw. getrennt.
Dieses Repo ist öffentlich: keine Namen, Schlüssel, Beträge oder Mitgliederdaten.

| Nr. | Wo | Fund | Korrektur (Kennung) |
|---|---|---|---|
| 1 | Money Butler der Schulung | Er läuft in einem eigenen Rahmen, dort fehlte die Schreibsperre aus r157. Mit eingetragenem Zugriffstoken wurde eine geübte Übergabe oder Zählung an die Vereinsdatenbank geschickt (am Stand r186 nachgestellt: der erste Aufruf ging hinaus, im Test abgefangen) | Schreibsperre und eigene Ablage auch dort, vor allen anderen Skripten (`KC-SCHULUNG-SENDET-NICHT`) |
| 2 | Schulungs-PC-Manager | Aufträge an den Manager-Dienst (Fernbefehle, Nachrichten, Stammdaten, Geldübergaben, Ausverkauft, Kopplung …) waren nicht gesperrt. Von der Internetadresse aus lehnt der Dienst sie seit r141 selbst ab; durch kamen sie, wenn die Schulung auf einem PC mit laufendem Manager-Dienst über `127.0.0.1` geöffnet war | dieselbe Schreibsperre gilt jetzt auch für Manager-Dienst und Stand-Dienst (`KC-SCHULUNG-SENDET-NICHT`) |
| 3 | TV-Designer der Schulung | Er teilte sich den Speicher mit dem echten: Eine geübte Präsentation ersetzte die echte, eine geübte Kassenoberfläche lag in der Ablage der echten Kasse | eigene Ablage auch für TV-Designer und TV-Vorführung (`KC-SCHULUNG-TV-EIGENE-ABLAGE`) |

Umgesetzt in den zwei vorhandenen Modulen `schulung/pc-manager/kc-schulung-schreibsperre.js` 1.1.0 und `kc-schulung-eigene-ablage.js` 1.1.0.
Die echten Programme laden beide nicht und sind unverändert.

## Geändertes Verhalten

- Ein gesperrter Auftrag wird mit 403 abgelehnt, nie „ok“. Unten erscheint der Hinweis, dass nichts gesendet wurde. Lesen bleibt möglich.
- Im Money Butler der Schulung sind auch die lesenden Cloud-Abfragen gesperrt (sie laufen über dieselbe Funktion wie das Schreiben). QR-Code und Kurzcode gehen weiter.
- TV-Designer der Schulung: Die Übung beginnt mit der echten Präsentation. Geübtes gilt bis zum Schließen der Übungsfenster und ist in der Übersicht des Schulungs-PC-Managers zu sehen.
- Eine geübte Kassenoberfläche erscheint nicht mehr in der Schulungskasse. Über die Datei geht es weiter.

## Grenzen

- Präsentationen, die vor r187 beim Üben überschrieben wurden, stellt r187 nicht wieder her. Im echten TV-Designer unter „Projektstände“ nachsehen.
- QR-Code und Kurzcode aus dem Money Butler der Schulung sind nicht als Übung gekennzeichnet. Nicht an der echten Kasse einlesen.

## Definition of Done

- [x] Eine Stelle je Aufgabe, vorhandene Module erweitert, echte Programme unverändert
- [x] Dauertest `tests/schulung-sendet-nicht.test.cjs` mit Gegenprobe am echten PC-Manager, in der GitHub-Prüfung; am Stand r186 rot
- [x] `tests/pruefung-fuenf-schulung-schreibsperre.test.cjs` angepasst (der Manager-Dienst gilt jetzt als gesperrt)
- [x] Build angehoben (r187), Testpins nachgezogen
