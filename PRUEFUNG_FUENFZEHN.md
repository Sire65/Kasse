# Fünfzehnte Prüfung – Kasse und PC-Manager (26.12.2026)

Geprüft wurde der Stand r184. Korrigiert wurde mit r185 – jeder Fund einzeln: Test, der den Fehler zeigt, beheben, eigener Dauertest,
betroffene vorhandene Tests, erst dann der nächste.
Dieses Repo ist öffentlich: keine Namen, Schlüssel, Beträge oder Mitgliederdaten.

## Was geprüft wurde

- Kasse: 1.814 zufällige Bons und 15 Tagesabschlüsse gegen eigene Nachrechnung ohne Abweichung.
- PC-Manager: 903 Vorgänge durch Import, Auswertung und Export ohne Abweichung.
- Jahreswechsel (Bonnummern, Abschluss, Gutscheine, geplante Preise), voller Speicher, eingeschleuster Text, beschädigte Sicherungen.
- Alle Wege, auf denen Übung und Echtbetrieb sich berühren: Schulungskasse, Schulungstablet (`?schulung=1`) und Trainingsknopf.

## Funde und Korrekturen (r185)

| Nr. | Wo | Fund | Korrektur (Kennung) |
|---|---|---|---|
| 1 | Schulungskasse, Trainingsknopf | Geübtes Wechselgeld (Kurzcode, QR-Code) erhöhte den Soll-Bestand der echten Kasse | eigene Übungsliste; der Code wird dabei nicht verbraucht, die Meldung sagt „Übung“ (`KC-WECHSELGELD-UEBUNG-GETRENNT`) |
| 2 | Schulungskasse | Eine Geldübergabe vom Büro an die echte Kasse wurde von einer Schulungskasse angenommen und bestätigt | in der Übung wird nichts angenommen, angezeigt oder bestätigt; die Übergabe wartet auf die echte Kasse (`KC-UEBERGABE-NUR-ECHT`) |
| 3 | Schulungskasse, Schulungstablet | Fernbefehle für die echte Kasse wurden abgeholt, ausgeführt und bestätigt | reine Übungsgeräte holen keine Fernbefehle mehr ab; ein bereits gesperrtes nimmt nur „Entsperren“ an (`KC-FERNBEFEHL-NUR-ECHT`) |
| 4 | Trainingsknopf | Geübtes „Ausverkauft“ sperrte echt und ging an alle Kassen; geübtes Kommen/Gehen galt als Arbeitszeit | auch beim Trainingsknopf getrennt; beim Ausschalten gilt sofort wieder der echte Stand (`KC-TRAININGSKNOPF-GETRENNT`) |

Dauertest: `tests/pruefung-fuenfzehn-kasse.test.cjs` (F1–F4), jeweils mit Gegenprobe für die echte Kasse.

## Geändertes Verhalten

- Ein Schulungsgerät lässt sich nicht mehr aus der Ferne sperren oder leeren. Fernbefehle gelten der echten Kasse am selben Kassen-PC.
- Die echte Kasse mit eingeschaltetem Trainingsknopf führt Fernbefehle weiter aus. Geld vom Büro nimmt sie erst nach dem Training an.
- Zwei vorhandene Tests (`pruefung-fuenf-bonnr`, `sicherheit-f`) prüfen die Kopie des Fernbefehl-Moduls in `schulung/pos/` jetzt ohne den
  festen Übungsmodus (`ohneUebungszwang`), weil die Schulungskasse selbst keine Befehle mehr abholt.

## Nicht behoben

- Fund 1: Wechselgeld, das vor r185 beim Üben eingebucht wurde, ist nicht gekennzeichnet und von echtem nicht zu unterscheiden.
- Fund 4: Übungs-Stempel über den Trainingsknopf von vor r185 sind ebenfalls nicht gekennzeichnet.
- Umschalten auf ein Update: In 1 von 49 Durchgängen wechselte der Browser erst nach fünf Minuten (danach vollständig). Ursache nicht bewiesen.
  Der Test `r176-update-atomar` kann dadurch gelegentlich fehlschlagen.
- Fehlt weiterhin: automatische Sicherung oder Erinnerung daran im PC-Manager; ein offener Bon geht beim Neuladen der Kasse verloren (bekannt).

## Nicht geprüft

- Echte Geräte am Stand (Tablets, Bondrucker, Fernseher), echtes Netz, echte Vereinsdatenbank.
- TSE über Cloud (Schalter ist aus).
