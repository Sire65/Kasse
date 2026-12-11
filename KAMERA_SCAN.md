# Kamera statt Handscanner (KC-KASSE-KAMERA-SCAN)

**Anlass (09.12.2026):** Die beiden Handscanner laden nicht mehr. Ohne Scanner lässt sich die Rückseite der Kassenkarte
(Tagesabschluss) nicht scannen.

## Bedienung
1. An der Kasse **MEHR** → **📷 Kamera**. Der Knopf ist bewusst neutral benannt.
2. Die Kamera-App des Tablets öffnet sich. Code formatfüllend und gut beleuchtet fotografieren, Foto bestätigen.
3. Die Kasse liest den Code aus dem Foto und behandelt ihn **genau wie einen Scan**:
   - Rückseite der Kassenkarte (`CMD-TAGESABSCHLUSS`) → das Tagesabschluss-Fenster öffnet sich direkt.
   - Kassenfunktionen-Code → PIN-Abfrage wie bisher.
   - Anmeldecode → Hinweis „Das ist der Anmeldecode …“ wie bisher.
   - Wird kein Code gefunden → Meldung „Kein Code erkannt“, es passiert nichts.

## 1.1.0 – keine stille Kamera mehr (KC-KASSE-KAMERA-ROBUST, 11.12.2026)

Befund Hansi: „Kamera … keine Fehlermeldung, einfach keine Reaktion.“ Das Lesen selbst klappt auch bei echten Handyfotos (Test: Code klein,
schräg, unscharf in 4000×3000). Wahrscheinliche Ursache: Android lädt die Kasse neu, während die Kamera-App offen ist – das Foto geht verloren.
- Die Kasse merkt sich den Kamera-Versuch. Nach so einem Neustart (innerhalb von 5 Minuten) kommt, sobald die Kasse bedienbar ist, die Meldung
  „Kamera: Foto ist nicht angekommen“ mit dem sicheren Weg.
- **Kurzanleitung vor der Kamera** (Nachtrag Hansi: „Ich habe die Kamera nur drübergehalten, kein Foto gemacht“): „Code ins Bild halten → Auslöser
  drücken → mit ✓ / OK bestätigen. Nur drüberhalten reicht nicht.“ Dann „📷 Kamera öffnen“ oder „Abbrechen“. Ohne Hinweis auf den Tagesabschluss.
- Neuer Knopf **„🖼️ Foto wählen“** (MEHR, hinter „📷 Kamera“): ein vorher mit der normalen Kamera-App gemachtes Foto auswählen – gleiche Erkennung.
- Kommt kein Foto zurück: Meldung „Kein Foto bekommen“ statt Stille.

## Technik
- `pos/kc-kamera-scan.js` (gleich in `schulung/pos/`), Build 1.0.0. Kein eigener Core: der gelesene Text geht als Tastendrücke
  plus Enter an die vorhandene Scanner-Erkennung in `app.js`.
- **Foto statt Live-Kamera:** Die Kasse läuft am Stand über `http://192.168.…`. Dort erlaubt der Browser keine Live-Kamera
  (nur unter https). Das Foto über `<input type=file capture=environment>` geht auch ohne https.
- **Lesen im Gerät:** eingebauter `BarcodeDetector`, wenn vorhanden, sonst **jsQR 1.4.0** (Apache-2.0, kostenlos,
  `pos/vendor/jsQR.js` + `jsQR.LICENSE`). jsQR wird erst beim ersten Kamera-Druck geladen und ist offline gespeichert.
  Das Foto verlässt das Tablet nicht und wird nicht gespeichert.
- Der Rechner bekommt weder Knopf noch Modul (`tools/rechner-bauen.cjs`, NICHT_LADEN).
- Grenze: jsQR liest nur QR-Codes. Strichcodes (z. B. Artikelnummern) gehen nur, wenn der Browser einen `BarcodeDetector` hat.

## Definition of Done
- [x] Knopf „📷 Kamera“ unter MEHR in Kasse und Schulungskasse, nicht im Rechner
- [x] Foto der Kassenkarten-Rückseite öffnet direkt den Tagesabschluss
- [x] Foto ohne Code → „Kein Code erkannt“
- [x] Andere Codes gehen denselben Weg wie beim Handscanner
- [x] Offline gespeichert; keine kostenpflichtige Abhängigkeit
- [x] Test `tests/kamera-scan.test.cjs` im Workflow „Kassen-Marktbetrieb“
