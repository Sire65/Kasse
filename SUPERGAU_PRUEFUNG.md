# Super-GAU-Prüfung der Kasse (KC-KASSE-SUPERGAU-PRUEFUNG)

Stand: 16.12.2026

## Worum es geht

Die Super-GAU-Prüfung soll zeigen, dass bei einem Ausfall am Stand kein Verkauf verloren geht.
Bis zum 16.12.2026 prüfte sie nur alte Dateien im Hauptordner, die seit dem 05.09.2026 keine Seite
mehr lädt. Die echte Kasse (`pos/`, Kopie in `schulung/pos/`) und der Kassen-PC am Stand kamen nicht vor.

Jetzt spielt die Prüfung jeden Fall an der echten Kasse durch: echter Browser, echte Verkäufe,
echter Kassen-Dienst.

## Drei Ergebnisse

| Ergebnis | Bedeutung |
|---|---|
| OK | durchgespielt und bestanden |
| FEHLER | ein Test ist rot, wurde übersprungen, oder eine Lücke passt nicht mehr zur Liste |
| NICHT ABGEDECKT | das kann die heutige Kasse nicht. Steht ausdrücklich da und zählt nie als OK |

Ein grüner Haken in GitHub heißt: kein Fehler. Er heißt **nicht**: alles abgedeckt.
Die nicht abgedeckten Punkte stehen bei jedem Lauf als Warnungen und in der Übersicht des Laufs.

## Die Fälle

| Fall | Was geprüft wird | Tests | Nicht abgedeckt |
|---|---|---|---|
| 4 | Verbindung zum Kassen-PC weg: weiter kassieren, Verkäufe bleiben, werden nachgesendet | `supergau-nachsenden`, `supergau-neustart-ohne-kassen-pc` | – |
| 5 | Eine Kasse fällt aus: die anderen kassieren weiter, jede Bon-Kennung ist einmalig | `supergau-neustart-ohne-kassen-pc`, `pruefkette-neustart` | – |
| 6 | Doppelt gemeldete Bons zählen nur einmal | `manager-verkaeufe-abholen`, `supergau-nachsenden` | Abgleich Tablet ↔ Kassen-PC, Erkennung widersprüchlicher Bons |
| 7 | Sicherung von Hand erstellen, an den Kassen-PC senden, zurückspielen | `sicherung-ohne-https`, `sicherung-an-pc` | automatisches Zurückholen einer Kasse |
| 8 | Kassen-PC fällt aus: Warnung, nichts geht verloren, kein Selbst-Neuladen | `supergau-neustart-ohne-kassen-pc`, `supergau-nachsenden` | Cloud-Ausweich-Zugang (wird von der Kasse nicht benutzt, eigener Ablauf) |
| 9 | Kassen-PC weg, Tablet läuft: Kasse bleibt bedienbar; Neustart am PC selbst geht | `supergau-neustart-ohne-kassen-pc` | Neuladen am Tablet bei ausgeschaltetem Kassen-PC (siehe unten) |
| 10 | Nach dem Ausfall kommen wartende Bons genau einmal an; Überlauf wird gemeldet | `supergau-nachsenden`, `manager-verkaeufe-abholen` | fehlende Bons von selbst suchen |

Aufruf von Hand: `node scripts/supergau-audit.mjs`

## Was am 16.12.2026 nachgestellt und behoben wurde

**1. Neustart ohne Kassen-PC (Fall 9).**
Die Tablets öffnen die Kasse über `http://<Kassen-PC>:8090`. Der Browser gibt dort keinen
Offline-Speicher für das Programm frei (das geht nur mit `https` oder am PC selbst).
Nachgestellt: Kassen-PC aus, Seite neu geladen – der Bildschirm bleibt leer.
Die Verkäufe gehen dabei nicht verloren, sie liegen weiter auf dem Tablet.

Behoben ist der Teil, den die Kasse selbst in der Hand hat:

- Die Kasse lädt sich nie mehr selbst neu, solange der Kassen-PC nicht antwortet
  (Programm-Update und Stammdaten-Neustart; `pos/kc-programm-version.js` 1.2.0, `pos/kc-sync-remote-command.js` 1.7.0).
- Fällt der Kassen-PC aus, steht in der Meldezeile: „Kassen-PC nicht erreichbar: Seite bitte NICHT neu laden
  und Tablet anlassen …“. Der Browser fragt nach, bevor jemand die Seite neu lädt oder schließt.
- Ist der PC wieder da, verschwindet die Rückfrage, und es kommt eine Entwarnung.

Offen bleibt: Lädt jemand die Seite trotzdem neu oder geht das Tablet aus, während der Kassen-PC aus ist,
startet die Kasse erst wieder, wenn der PC läuft. Das lässt sich nur mit einer sicheren Adresse (`https`)
am Kassen-PC lösen. Der Test stellt diese Lücke bei jedem Lauf nach und meldet sie.

**Regel für den Stand:** Ist der Kassen-PC aus, Tablets anlassen und die Seite nicht neu laden. Weiter kassieren geht.

**2. Warteliste zum Nachsenden (Fall 4 und 10).**
Die Warteliste erkannte einen Bon an der Bon-Nummer. Zwei verschiedene Bons mit gleicher Bon-Nummer galten als
derselbe: Der zweite wurde nicht vorgemerkt. Jetzt zählt die einmalige Nummer des Bons
(`pos/kc-sync-live-event.js` 0.9.0). Einträge, die noch nach alter Art warten, werden weiter richtig abgehakt.

**3. Cloud-Ausweich-Zugang.**
Die Kasse benutzt ihn nicht. Seine Prüfung liegt jetzt im eigenen Ablauf „KC Failover Gateway“ und liest nur noch.
Vorher schrieb jeder Lauf einen Testbon (1,23 €, nicht als Schulung markiert) in den echten Speicher.

## Was unverändert bleibt

- Die alten Dateien im Hauptordner (`app.js`, `service-worker.js`, `shared/kc-resilience.js`) bleiben liegen.
  Sie gelten nicht mehr als Beleg. Der alte Laufzeit-Test für `kc-resilience.js` läuft weiter mit, klar als Altbestand benannt.
- Die Sicherheits-Befehle (Kasse sperren, Datenbank leeren, Gerät verloren) laden wie bisher sofort neu.
- Rechner und Schulungskasse: gleiche Fassungen wie die Kasse (Regel 16).

## Definition of Done

- [x] Jeder Fall 4–10 wird an der heutigen Kasse mit echten Tests durchgespielt
- [x] Übersprungene Tests zählen als Fehler, nicht als OK
- [x] Jede Lücke steht namentlich in der Ausgabe; neue oder geschlossene Lücken machen die Prüfung rot, bis die Liste stimmt
- [x] Gegenprobe: Mit der alten Fassung der Warteliste schlägt `supergau-nachsenden` fehl
- [x] Die Prüfung startet bei Änderungen an Kasse, Schulungskasse, Rechner und Kassen-Dienst
- [x] Versionen der geänderten Dateien erhöht, Seite und Offline-Liste passen zusammen
- [ ] Am echten Tablet am Stand ansehen: Warnung und Rückfrage erscheinen, wenn der Kassen-PC aus ist
