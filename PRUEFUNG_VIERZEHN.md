# Vierzehnte Prüfung – Kasse und PC-Manager (26.12.2026)

Geprüft wurde der Stand r183 auf `main`. Korrigiert wurde mit r184 – jeder Fund einzeln: beheben, nachstellen, eigener Dauertest,
betroffene vorhandene Tests, erst dann der nächste.
Dieses Repo ist öffentlich: keine Namen, Schlüssel, Beträge oder Mitgliederdaten.

## Was geprüft wurde

- Alle 372 Testdateien auf r183: grün (10 davon erst im Einzellauf – belegte Ports bei parallelem Lauf, kein Programmfehler).
- Kasse: 1.811 zufällige Bons und 15 Tagesabschlüsse gegen eigene Nachrechnung ohne Abweichung.
- PC-Manager: 984 Vorgänge durch Import, Auswertung und Export ohne Abweichung.
- Alles, was man in der Schulungskasse üben kann, mit Mitschnitt der Meldungen an den Kassen-PC.
- Jede gespeicherte Ablage von Kasse und PC-Manager einzeln beschädigt und neu gestartet.

## Funde und Korrekturen (r184)

| Nr. | Wo | Fund | Korrektur (Kennung) |
|---|---|---|---|
| 1 | Schulungskasse | „Ausverkauft“ in der Übung sperrte den Artikel im selben Browser auch in der echten Kasse und wurde an den Kassen-PC gemeldet | eigene Übungsliste; in der Übung wird nichts gemeldet und nichts abgeholt, auch nicht auf einem Schulungstablet (`KC-AUSVERKAUFT-UEBUNG-GETRENNT`) |
| 2 | Schulungskasse, Kassen-PC | Kommen/Gehen in der Übung wurde als echte Arbeitszeit gespeichert und gemeldet | Übungs-Stempel sind gekennzeichnet, getrennt gespeichert, werden nicht gemeldet und vom Dienst nicht angenommen (`KC-STEMPELN-UEBUNG-GETRENNT`) |
| 3 | Kasse | Beschädigte Nebendaten (Anzeigeprofil, leerer Eintrag in Artikeln oder Warengruppen) verhinderten den Start; ein beschädigter Merker oder ein beschädigtes Diagnoseprotokoll ließ X-Bericht und Abschluss abbrechen | Listen werden Eintrag für Eintrag geprüft, Nebendaten laufen über denselben Schutz: weiterarbeiten, Kopie aufheben, melden (`KC-NEBENDATEN-BESCHAEDIGT`) |
| 4 | PC-Manager | Unlesbare Austauschdaten oder ein einzelner leerer Eintrag in vielen Listen legten große Teile der Oberfläche lahm | alle diese Ablagen werden abgesichert gelesen, leere Einträge aussortiert, das Original aufgehoben und oben gemeldet (`KC-PCM-LISTEN-EINTRAG-BESCHAEDIGT`) |

Dauertests: `tests/pruefung-vierzehn-kasse.test.cjs` (E1–E3) und `tests/pruefung-vierzehn-manager.test.cjs` (W1), jeweils mit Gegenprobe.

## Nicht behoben

- Fund 1: Sperren, die vor r184 beim Üben entstanden sind, bleiben in der echten Kasse stehen, bis sie dort freigegeben werden.
- Fund 2: Übungs-Stempel von vor r184 sind nicht gekennzeichnet und deshalb nicht von echten zu unterscheiden. Sie werden nicht gelöscht;
  im PC-Manager bitte die Zeiten der Schulungstage durchsehen.
- Fund 3 und 4: Aussortierte Einträge lassen sich nicht reparieren. Das Original bleibt aufgehoben, vollständig wird es nur durch eine Sicherung.
- Ist die gespeicherte Master-PIN des PC-Managers selbst beschädigt, startet er weiterhin nicht. Das bleibt bewusst so: Ein stiller
  Ersatzwert würde jedem erlauben, eine neue PIN festzulegen.
- Fehlt weiterhin: automatische Sicherung oder Erinnerung daran im PC-Manager; ein offener Bon geht beim Neuladen der Kasse verloren (bekannt).

## Nicht geprüft

- Echte Geräte am Stand (Tablets, Bondrucker, Fernseher), echtes Netz, echte Vereinsdatenbank.
- TSE über Cloud (Schalter ist aus).
