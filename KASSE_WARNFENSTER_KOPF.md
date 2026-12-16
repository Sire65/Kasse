# KC-KASSE-WARNFENSTER-BAR und KC-KASSE-KOPF-KLEIN

**Feature-IDs:** KC-KASSE-WARNFENSTER-BAR · KC-KASSE-KOPF-KLEIN · **Stand:** 16.12.2026 · app.js `0.31.3.6-r106-warnfenster-kopf`

## Anlass (Betreiber)
„Baue im Warnfenster auch den Bar-Button inkl. Preis und Barcode ein. Wenn der geklickt wird, wird der Kauf direkt
abgeschlossen und man muss nicht 2× klicken. Aber auch einen Button ‚Weiter verkaufen‘, wenn der Kunde noch etwas
möchte.“ – „Oben nur rechts zwei wichtige Buttons, z. B. Ausgang und einen, der die Kopfzeile einblendet und alles
größer anzeigt, dazu einen, der die Leiste wieder ausblendet, und nach kurzer Zeit von selber.“ – „Die Infozeile etwas
größer machen.“ Konzept freigegeben: „Ja, so bauen … auch in Schulungskasse“.

## 1. Warnfenster „Verkauf abschließen“ (`kc-abschluss-erinnerung.js` 1.3.0, `.css` 1.2.0)
- Zwei Tasten im Fenster: **BAR** mit Betrag und demselben QR-Code wie auf der BAR-Taste, und **WEITER VERKAUFEN**.
- BAR löst die echte BAR-Taste aus (`#payBtn.click()`): derselbe Abschluss, dieselben Prüfungen – kein zweiter Weg.
- WEITER VERKAUFEN schließt das Fenster, der Warenkorb bleibt, die Zeit beginnt neu.
- **Geändert:** Ein Tipp auf die rote Fläche schließt das Fenster nicht mehr (vorher: ja). So tippt es niemand aus
  Versehen weg.
- Unverändert: Mindest-Anzeigezeit (0,7 s) und Nachlauf-Sperre – ein Tipp, der einem Artikel galt, schließt nichts ab.
- Rückgeld, Konto, Gutschein bleiben frei erreichbar (das Fenster liegt nur über den Artikeln).

## 2. Kopfzeile klein, Leiste bei Bedarf groß (`kc-kopf-klein.js` 1.0.0, neu)
- Einstellung **MEHR → Einstellungen → Anzeige → Kopfzeile: Klein / Immer ganz**. Voreinstellung: Immer ganz (wie
  bisher). Gilt für diese Kasse, wirkt sofort.
- **Klein:** rechts bleiben Lämpchen (Gerät, Sicherung, Online, Herz, Scanner), „▾ Leiste“ und „Ausgang“ – beide Tasten
  96×46 statt 36×36. Die Meldungszeile nutzt den gewonnenen Platz: große Schrift, bis zu drei Zeilen.
- **Leiste:** die echte Kopfzeile groß und beschriftet über der Kasse (dieselben Knöpfe und Funktionen, auch das lange
  Drücken auf das Vereinslogo). „✕ Zu“, Tipp daneben (bucht nichts) oder 10 s ohne Tipp blenden sie aus; nach Wahl
  einer Funktion mit eigenem Fenster geht sie ebenfalls zu.
- Kopfbereich, Warenkorb und Artikel behalten Platz und Größe.
- Wirkt im kompakten Kopf der Kassenoberfläche; in der Ansicht „Schmal“ bleibt die Kopfzeile wie bisher.

## Geänderte Dateien (jeweils `pos/` und `schulung/pos/`)
`kc-abschluss-erinnerung.js`, `kc-abschluss-erinnerung.css`, `kc-kopf-klein.js` (neu), `kc-bedienung-farbig.js` 0.1.6
(Zeile „Kopfzeile“), `index.html`, `service-worker.js` · `rechner/` neu gebaut.

## Definition of Done
- [x] BAR im Fenster schließt mit einem Tipp ab (Finger und Maus), Betrag und QR-Code stimmen mit der BAR-Taste überein
- [x] „Weiter verkaufen“ lässt den Warenkorb unverändert; rote Fläche und Tipp beim Erscheinen tun nichts
- [x] Kopfzeile: Voreinstellung unverändert; „Klein“ umschaltbar und nach Neuladen erhalten; zurück = genau wie vorher
- [x] Lämpchen bleiben im kleinen Kopf sichtbar
- [x] Leiste: alle Knöpfe ≥ 110×80, „Zu“, Tipp daneben, automatisch nach 10 s
- [x] Kasse und Schulungskasse gleich
- [x] Tests `tests/kasse-warnfenster-kopf.test.cjs` (neu), `tests/zahlbetrag-vorwarnung-tippsperre.test.cjs` (angepasst)
