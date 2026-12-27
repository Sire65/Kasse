# Achtzehnte Prüfung – Kasse und PC-Manager (27.12.2026)

Geprüft wurde der Stand r190 (`0.31.3.6-r190-update-ohne-haenger`). Korrigiert wurde mit r191 (`0.31.3.6-r191-abschluss-uhr`), beide Funde mit Dauertest.
Dieses Repo ist öffentlich: keine Namen, Schlüssel, Beträge oder Mitgliederdaten (Beträge unten sind erfundene Testwerte).

## Was geprüft wurde

Alles im Browser ohne Netz, mit zufällig zusammengestellten Vorgängen. Beträge wurden unabhängig mitgerechnet.

| Bereich | Umfang | Ergebnis |
|---|---|---|
| Verkauf, Aufrunden, „Stimmt so“, Rückgeld als Trinkgeld, Pfand zurück (bar, Trinkgeld, Spende), Entnahme, Reklamation mit und ohne Bon, Ersatz, Storno auch vom Vortag, Happy Hour | rund 1.300 Vorgänge, 40 Tagesabschlüsse über je vier Markttage | alle Summen richtig, keine doppelte Bonnummer |
| Gutscheine an zwei Kassen mit echtem Manager-Dienst (verkaufen, ganz, teilweise, zwei auf einem Bon, stornieren) | 180 Vorgänge | Guthaben, Abschlüsse und Manager-Stand gleich |
| PC-Manager: Umsatz je Tag, Kasse, Warengruppe, CSV | 8 Abschlüsse | gleich wie die Kasse |
| PC-Manager: Schaltflächen auf allen Seiten gedrückt | 665 auf 45 Seiten | keine Skriptfehler außer Fund 2 |
| Finanzamt-Export über dieselben 8 Abschlüsse | 331 Vorgänge | Bargeld und Umsatz gleich; TSE-Signatur fehlt weiterhin (bekannt) |
| Vollsicherung auf ein zweites Gerät zurückspielen | 2 Mal | Stand gleich, auch nach dem Neuladen |
| Verkauf über Mitternacht, doppeltes Tippen auf BAR | 72 Bons | jeder Bon einmal; Uhr verstellt: Fund 1 |

## Funde und Korrekturen (r191)

| Nr. | Wo | Fund | Korrektur (Kennung) |
|---|---|---|---|
| 1 | Kasse, Tagesabschluss | Ging die Uhr des Geräts vor und wurde sie **zwischen zwei Verkäufen** zurückgestellt, zählte der übernächste Abschluss die Vorgänge aus der Zeit davor ein zweites Mal (Test: 33,00 € Soll statt 5,50 €), ohne Hinweis. Betroffen waren Bons, Wechselgeld, Entnahmen, Trinkgeld, Spenden und Gutscheine. Der Schutz aus r146 greift nur, wenn schon der Abschluss selbst in der Zukunft liegt | Der Abschluss merkt sich Vorgänge, deren Uhrzeit nach seiner eigenen Grenze liegt, über ihre eindeutige Kennung; spätere Abschlüsse lassen sie weg (`KC-ABSCHLUSS-UHR-VORGEGANGEN`). Bei richtig gehender Uhr ist die Liste leer und alles wie vorher |
| 2 | PC-Manager, „Verbindung“, Kassenadressen | „Kopieren“ zeigte weder Erfolg noch Fehler. War die Zwischenablage gesperrt, passierte still nichts | Der Knopf meldet „Kopiert ✓“; geht es gar nicht, bleibt die Adresse markiert und der Knopf sagt „Bitte Strg+C drücken“ (`KC-VERBINDUNG-KOPIEREN-RUECKMELDUNG`) |

Dauertest: `tests/pruefung-achtzehn.test.cjs`.

## Grenzen

- Fund 1 wirkt für Abschlüsse, die **mit r191** gemacht werden. Ältere Abschlüsse haben den Vermerk nicht.
- Die Uhrzeit auf den betroffenen Bons bleibt, wie sie gebucht wurde. Der Finanzamt-Export ordnet Bons nach der Uhrzeit zu und kann in diesem Fall eine Abweichung melden.
- „In Zwischenablage kopieren“ im Live-Monitor des PC-Managers meldet Erfolg, bei gesperrter Zwischenablage aber nichts (nicht geändert).

## Nicht geprüft

- Echte Geräte am Stand (Tablets, Bondrucker, Fernseher), echtes Netz, echte Vereinsdatenbank, TSE über Cloud.
- Wechselgeld-Codes (Einlesen) nur über die vorhandenen Tests.
- Die Zufallsprüfungen selbst liegen nicht als Dauertest im Repo, nur die Tests zu den Funden.
