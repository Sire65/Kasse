# Zwölfte Prüfung – Kasse und PC-Manager (25.12.2026)

Geprüft wurde der Stand r181 auf `main`. Korrigiert wurde mit r182 – jeder Fund einzeln: beheben, nachstellen, eigener Dauertest,
betroffene vorhandene Tests, erst dann der nächste.
Dieses Repo ist öffentlich: keine Namen, Schlüssel, Beträge oder Mitgliederdaten.

## Was geprüft wurde

- Alle 368 Testdateien (`tests/*.test.cjs`): grün (9 davon erst im Einzellauf – belegte Ports bei parallelem Lauf, kein Programmfehler).
- Kasse: 1.695 zufällige Bons, 18 Tagesabschlüsse gegen eigene Nachrechnung, Finanzamt-Export centgenau; 960 Klicks ohne Skriptfehler.
- PC-Manager: 1.875 Bons durch Import, Auswertung und Export ohne Abweichung; 271 bzw. 243 Knöpfe ohne Skriptfehler.

## Funde und Korrekturen (r182)

| Nr. | Wo | Fund | Korrektur (Kennung) |
|---|---|---|---|
| 1 | PC-Manager | Konfigurationsdatei (.kcpos) wurde bei großem Inhalt nicht erstellt, ohne Meldung | Verschlüsselung in Stücken, Fehlschlag wird gemeldet (`KC-PCM-KCPOS-GROSS`) |
| 2 | Kasse | Halbe Portionen fehlten an der Kasse nach Umbenennen der Warengruppe (r181 hatte nur den PC-Manager korrigiert) | Kasse liest das Kennzeichen der Gruppe (`KC-KASSE-HALB-GRUPPENKENNZEICHEN`) |
| 3 | Schulungskasse | Übungs-Abschluss schloss echtes Wechselgeld/Gutscheingeld ab, wenn es noch keinen echten Bon gab | Übungs-Abschlüsse liegen in einer eigenen Ablage (`KC-SCHULUNG-EIGENE-ABSCHLUESSE`) |
| 4 | Kasse | Rückfrage ab Menge 100 fehlte bei „+“, Kachel und Mengenreihe; Grenze 999 fehlte dort | ein gemeinsamer Weg für alle Mengenänderungen (`KC-KASSE-MENGE-LUECKEN`) |
| 5 | Kasse | Beschädigte Geld-Ablagen (Trinkgeld, Gutscheine, Abschlüsse …) wurden still als leer gelesen; falsche Form brach den X-Bericht ab | Meldung beim Start, Inhalt wird aufgehoben (`KC-GELDABLAGE-BESCHAEDIGT`) |
| 6 | Kasse | Kombi im offenen Bon verlor den Steuersatz, wenn ein Bestandteil gelöscht/umnummeriert wurde | Bestandteile merken sich den Satz vom Erfassen (`KC-KOMBI-STEUERSATZ-BEIM-ERFASSEN`) |
| 7 | PC-Manager | Änderungen an Happy-Hour-Artikeln/-Gruppe galten als gespeichert, waren nach dem Neuladen weg | gespeicherter Stand gewinnt; Umbenennen der Gruppe „Happy Hour“ wird mit Begründung abgelehnt (`KC-PCM-HAPPYHOUR-STAMM-BLEIBT`) |
| 8 | PC-Manager | Analyse-Filter „Artikel“/„Warengruppe“ fanden alte Verkäufe nach einer Nummernänderung nicht mehr | alte Nummer wird für die Auswertung auf die neue gelesen; Zuordnung ist Teil der Vollsicherung (`KC-PCM-ANALYSE-NUMMERNWECHSEL`) |
| 9 | PC-Manager | Bestand: Bemerkung, Grund, Einheit, Messwert, Name wurden als HTML eingefügt | nur noch als Text (`KC-PCM-BESTAND-TEXT`) |
| 10 | PC-Manager | „Empfohlene Grundeinstellung“: falsche Zahl (2 statt 1), Satz „gilt erst nach Speichern“ stimmte nicht | richtige Zählung, wahrheitsgemäßer Text (`KC-PCM-GRUNDEINSTELLUNG-MELDUNG`) |
| 11 | PC-Manager | Wiederherstellen bei fast vollem Speicher hinterließ einen halben Stand, Meldung englisch | ganz oder gar nicht: bei Fehlschlag kommt der alte Stand vollständig zurück (`KC-PCM-WIEDERHERSTELLEN-GANZ-ODER-GAR-NICHT`) |
| 12 | PC-Manager | Artikel mit der Nummer eines gelöschten Artikels erbte still Bestandsregeln, Preisverlauf, alte Bons | Rückfrage mit Aufzählung vor dem Speichern (`KC-PCM-NUMMER-MIT-ALTLAST`) |
| 13 | PC-Manager | „Alter Preis“ falsch, wenn der Preis vorher im Formular geändert wurde | alter Preis = heutiger Artikelpreis (`KC-PCM-ALTER-PREIS`) |
| 14 | PC-Manager | Neue Gruppe mit frei gewordener Nummer WG01/WG02 bekam halbe Portionen | ausdrückliches „nein“ geht der Nummern-Regel vor (`KC-PCM-HALBGRUPPE-NUR-ECHTE`) |
| 15 | Kasse | Rote Verbindungs-Lampe lud die Kasse neu, obwohl ein Bon offen war | bei offenem Bon nur Hinweis (`KC-LAMPE-OFFENER-BON`) |
| 16 | Kasse | Aufrunden nahm einen Zielbetrag an, der keine Zahl ist (nur per Skript erreichbar) | wird abgelehnt (`KC-AUFRUNDEN-NUR-ZAHL`) |
| 17 | Schulungskasse | Tagesabschluss von zu Hause zeigte das echte Soll | Schulungskasse lehnt ab, PC-Manager zeigt den Grund (`KC-FERNABSCHLUSS-NICHT-IN-SCHULUNG`) |
| 18 | PC-Manager | Unlesbare Bestands-Ablage legte Bestand und Analyse beim Start lahm | Meldung und Kopie wie bei den übrigen Ablagen (`KC-PCM-BESTAND-ABLAGE-BESCHAEDIGT`) |
| 19 | Handbuch | Abschnitt 8.2 „Typischer Fehler“ beschrieb ein seit r178 behobenes Verhalten | Text berichtigt, PDF neu gebaut |
| 20 | Kasse | Abschluss aus der Zeit vor r180, danach Uhr zurückgestellt: neuer Gutschein/neue Spende zählte in keinem Abschluss | Listen alter Abschlüsse werden einmalig nachgetragen (`KC-ABSCHLUSS-ABDECKUNG-NACHZIEHEN`) |

Dauertests: `tests/pruefung-zwoelf-kasse.test.cjs` (K1–K9) und `tests/pruefung-zwoelf-manager.test.cjs` (Z1–Z10), jeweils mit Gegenprobe.

## Nicht behoben

- Fund 20, Restfall: Steht die Uhr schon vor dem alten Abschluss, wenn r182 das erste Mal startet, wird für diesen Abschluss nichts
  nachgetragen – dort gilt weiter die Uhrzeit-Regel. Sobald die Uhr wieder stimmt, wird nachgetragen.
- Fund 8: Die Zuordnung alte → neue Nummer liegt im PC-Manager dieses Geräts (und in der Vollsicherung), nicht in der Vereinsdatenbank.
- Fund 12: Es wird gefragt, nicht getrennt. Wer mit „OK“ bestätigt, übernimmt die Altlasten der Nummer.
- Fehlt weiterhin: automatische Sicherung oder Erinnerung daran im PC-Manager; ein offener Bon geht beim Neuladen der Kasse verloren (bekannt).

## Nicht geprüft

- Echte Geräte am Stand (Tablets, Bondrucker, Fernseher), echtes Netz, echte Vereinsdatenbank.
- TSE über Cloud (Schalter ist aus).
