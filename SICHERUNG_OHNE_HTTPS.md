# Sicherung am Tablet: „Vollständiges Backup“ tat nach dem Passwort nichts

Feature-ID: **KC-KASSE-SICHERUNG-OHNE-HTTPS** · Stand 15.12.2026 · Kasse Build `0.31.3.6-r101-sicherung-ohne-https`

## Anlass

Nach dem Weihnachtsmarkt sollten die Daten von den Tablets gesichert werden. Einstellungen → Import / Export →
Konfigurationspaket → **„Vollständiges Backup (.kcbak)“** fragte nach dem Passwort – und danach passierte nichts. Keine Datei,
keine Meldung.

## Ursachen (drei, alle an der Quelle behoben)

1. **Tablet (http über die WLAN-Adresse):** Der Browser gibt die eingebaute Verschlüsselung (`crypto.subtle`) nur über https
   oder localhost frei (siehe `shared/kc-krypto.js`). `encryptObject` warf einen Fehler, den niemand anzeigte. Betroffen
   waren alle fünf passwortgeschützten Exporte.
2. **PC (mit Verschlüsselung):** Bei großen Sicherungen (mit Bildern) brach die Umwandlung in Text mit
   „Maximum call stack size exceeded“ ab – ebenfalls ohne Meldung.
3. **Wiederherstellen:** Die Kasse nahm ihre eigene Sicherungsdatei nicht an (erwartete ein anderes Format und konnte
   passwortgeschützte Dateien nicht öffnen).

## Verhalten jetzt

* **Vollständiges Backup am Tablet (ohne https):** keine Passwort-Frage. Stattdessen die Rückfrage
  „Sicherung ohne Passwort speichern?“. Nach „Ja“ entsteht `KC_Bildrechner_Sicherung_<Kasse>_<Datum>_ohne_Passwort.kcbak`.
  Der Name sagt, dass kein Passwort darauf liegt. Die Datei bitte sicher aufbewahren.
* **Vollständiges Backup am PC (https/localhost):** wie bisher mit Passwort (mindestens 10 Zeichen), jetzt auch bei großen
  Datenmengen.
* **Immer eine Rückmeldung:** „Sicherung gespeichert“ mit Dateiname und Anzahl der Verkäufe und Abschlüsse – oder
  „Sicherung fehlgeschlagen“ mit Grund.
* **Übrige passwortgeschützte Exporte am Tablet** (`.kcpos`, `.kcsales`, `.kce`, `.kcc`): klare Meldung
  „Hier nicht möglich … bitte am PC machen“ statt stillem Abbruch. Diese Dateien gehen an andere Systeme und bleiben
  deshalb nur verschlüsselt erlaubt.
* **Wiederherstellen** nimmt beide Fassungen der eigenen Sicherung an (mit und ohne Passwort), Prüfsumme wird geprüft.
* Der Dateiname enthält jetzt die Kassen-ID, damit sich die Sicherungen mehrerer Tablets nicht überschreiben.

## Neu: „📤 Sicherung an den Mini-PC senden“

Feature-ID: **KC-KASSE-SICHERUNG-AN-PC** · Wunsch Hansi 15.12.2026: „Knopf Sicherung an Mini-PC senden mit ID und Kassenname
zur Unterscheidung“.

* **Wo:** Einstellungen → Import / Export → Konfigurationspaket → Karte „Sicherungsdatei“, unter dem Backup-Knopf.
* **Was:** dieselbe vollständige Sicherung wie die Datei (Verkäufe, Stornos, Entnahmen, Rabatt-Protokoll, Abschlüsse,
  Stammdaten, Einstellungen). Sie geht über den vorhandenen Kassen-Dienst an den Mini-PC – kein neuer Dienst, kein Internet.
* **Ablage auf dem Mini-PC:** `%LOCALAPPDATA%\KC-MarktKasse\tablet-kassen\tablet-sicherungen\`
  Dateiname `<Kassen-ID>_<Kassenname>_<Datum>_<Uhrzeit>.kcbak`, z. B. `KASSE-02_Kasse_2_2026-12-15_13-04-40.kcbak`.
  Der Ordner liegt im Datenordner und wird beim Kopieren von `KC-MarktKasse` mitgesichert.
* **Geprüft statt geglaubt:** Der Mini-PC liest die gespeicherte Datei nach und meldet ihre Prüfsumme zurück. Erst wenn sie
  mit der Sicherung auf dem Tablet übereinstimmt, steht da „Sicherung liegt auf dem Mini-PC“ – mit Kassen-ID, Kassenname,
  Anzahl Verkäufe und Abschlüsse und Dateiname. Sonst „Sicherung nicht gesendet“ mit Grund.
* **Zeitbalken** (KC-KASSE-SICHERUNG-ZEITBALKEN, Build `0.31.3.6-r102-sicherung-zeitbalken`): Während des Sendens steht unter
  dem Knopf ein Balken mit drei Schritten – zusammenstellen, senden, „der Mini-PC speichert und prüft“. Die Prozentzahl
  beim Senden ist gemessen (übertragene MB). In den beiden anderen Schritten gibt es keinen Messwert; dort läuft der Balken
  ohne Zahl.
* **Aufbewahrung:** je Kasse die neuesten 30 Sicherungen; ältere derselben Kasse werden entfernt.
* **Schutz:** nur mit dem Zugangs-Schlüssel der Kasse (wie jede Buchung), höchstens 64 MB, nur echte Kassen-Sicherungen,
  Dateiname nur aus Buchstaben, Ziffern, `-` und `_`. Die Datei ist auf dem Mini-PC nicht verschlüsselt – wie die
  Kassen-Datenbanken daneben.
* **Wiederherstellen:** Die Datei lässt sich an der Kasse unter Import → „Backup wiederherstellen“ einlesen.
* **Voraussetzung:** Mini-PC und Tablet müssen beide das Update haben. Ein älterer Mini-PC antwortet mit „kennt diese
  Funktion noch nicht – schwarzes Fenster neu starten“.

Test: `node tests/sicherung-an-pc.test.cjs` – echter Kassen-Dienst und echte Kasse im Browser.

## Nicht geändert

Kassieren, Abgleich mit dem Mini-PC, Abschlüsse, Datenformat der Sicherung (`KCB_BACKUP_1`), Manager-Dienst, Datenbanken.
Im Kassen-Dienst kommt nur der eine neue Empfangsweg `/kc-sync-sicherung` dazu.

## Test

`node tests/sicherung-ohne-https.test.cjs` – echte Kasse und Schulungskasse im Browser, einmal über eine Adresse wie am
Tablet (kein sicherer Kontext) und einmal über 127.0.0.1: Datei entsteht, Inhalt und Prüfsumme stimmen, Meldungen
erscheinen, Wiederherstellen nimmt die Datei an, keine Skriptfehler.

## Definition of Done

- [x] Ursache an der Quelle behoben (`pos/app.js`, `schulung/pos/app.js`), kein Zusatz-Hotfix
- [x] Tests im Workflow „Kassen-Marktbetrieb“ (beide)
- [x] Bilderrechner nachgezogen (`node tools/rechner-bauen.cjs`)
- [x] Build-Kennung erhöht, Seite und Zwischenspeicher gemeinsam (atomar)
- [ ] Abnahme am echten Tablet nach dem Update
