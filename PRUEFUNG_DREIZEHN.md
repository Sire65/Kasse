# Dreizehnte Prüfung – Kasse und PC-Manager (25.12.2026)

Geprüft wurde der Stand r182 auf `main`. Korrigiert wurde mit r183 – jeder Fund einzeln: beheben, nachstellen, eigener Dauertest,
betroffene vorhandene Tests, erst dann der nächste.
Dieses Repo ist öffentlich: keine Namen, Schlüssel, Beträge oder Mitgliederdaten.

## Was geprüft wurde

- Alle 20 Korrekturen aus r182: vorhanden und in Kasse/Schulungskasse bzw. PC-Manager/Schulungs-PC-Manager gleich.
- Alle 370 Testdateien: grün (13 davon erst im Einzellauf – belegte Ports bei parallelem Lauf, kein Programmfehler).
- Kasse: rund 1.840 zufällige Bons, 15 Tagesabschlüsse gegen eigene Nachrechnung ohne Abweichung.
- PC-Manager: 912 Vorgänge durch Import, Auswertung und Export ohne Abweichung.

## Funde und Korrekturen (r183)

| Nr. | Wo | Fund | Korrektur (Kennung) |
|---|---|---|---|
| 1 | Schulungskasse | Vollsicherung aus der Schulungskasse enthielt die echten Bons, aber die Übungs-Abschlüsse (Folge von r182). Nach dem Zurückspielen war das Soll falsch | beide Abschluss-Listen getrennt in der Sicherung; ältere Sicherungen werden erkannt und die Lücke gemeldet (`KC-SICHERUNG-BEIDE-ABSCHLUSSLISTEN`) |
| 2 | PC-Manager | Geplante Preise galten erst nach einem Neustart des PC-Managers | Prüfung läuft im Betrieb mit, mit Meldung (`KC-PCM-PREISPLAN-OHNE-NEUSTART`) |
| 3 | Schulungskasse | Ein echter Gutschein ließ sich in der Schulungskasse stornieren | echte und Übungs-Gutscheine sind beim Storno getrennt (`KC-GUTSCHEIN-STORNO-GETRENNT`) |
| 4 | Schulungskasse, Kassen-PC, PC-Manager | Übungs-Abschlüsse gingen ohne Kennzeichen an den Kassen-PC | gekennzeichnet, werden nicht gemeldet, vom Dienst und vom echten PC-Manager nicht angenommen (`KC-UEBUNGS-ABSCHLUSS-BLEIBT-HIER`) |
| 5 | Kasse | Warnung vor beschädigten Kassendaten war nach der nächsten Buchung weg, der Abschluss trug keinen Hinweis; ein einzelner kaputter Eintrag ließ X-Bericht und Abschluss abbrechen | Schaden bleibt vermerkt bis zur Sicherung oder zum bestätigten Abschluss, Rückfrage vor dem Abschluss, Hinweis in X-Bericht und Abschluss-Liste; kaputte Einträge werden aussortiert und aufgehoben (`KC-GELDABLAGE-SCHADEN-BLEIBT-SICHTBAR`) |

Dauertests: `tests/pruefung-dreizehn-kasse.test.cjs` (D1, D3–D5) und `tests/pruefung-dreizehn-manager.test.cjs` (V1, V2), jeweils mit Gegenprobe.

## Nicht behoben

- Fund 2: Der neue Preis gilt im PC-Manager von selbst. An die Kassen geht er weiterhin erst mit „an alle Kassen senden“ (so gewollt).
- Fund 4: Übungs-Abschlüsse, die vor r183 schon am Kassen-PC angekommen sind, werden nicht gelöscht. Erkennbar sind sie an der
  Kassenkennung oder an 0 Bons; sie lassen sich als Irrtum kennzeichnen.
- Fund 5: Aussortierte Einträge kann die Kasse nicht reparieren. Das Original bleibt auf dem Gerät aufgehoben, vollständig wird es nur
  durch eine Sicherung.
- Fehlt weiterhin: automatische Sicherung oder Erinnerung daran im PC-Manager; ein offener Bon geht beim Neuladen der Kasse verloren (bekannt).

## Nicht geprüft

- Echte Geräte am Stand (Tablets, Bondrucker, Fernseher), echtes Netz, echte Vereinsdatenbank.
- TSE über Cloud (Schalter ist aus).
