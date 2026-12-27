# Neunzehnte Prüfung – Kasse und PC-Manager (27.12.2026)

Geprüft wurde der Stand r191 (`0.31.3.6-r191-abschluss-uhr`). Korrigiert wurde mit r192 (`0.31.3.6-r192-wechselgeld-einmal`), mit Dauertest.
Dieses Repo ist öffentlich: keine Namen, Schlüssel, Beträge oder Mitgliederdaten (Beträge unten sind erfundene Testwerte).

## Was geprüft wurde

| Bereich | Umfang | Ergebnis |
|---|---|---|
| Wechselgeld: Code im PC-Manager erzeugen, an zwei Kassen einlesen (QR-Text, Kurzcode, Geldkassette, veränderte und fremde Codes) | 46 Übergaben | auf einem Weg richtig; mehrere Wege: Fund 1 |
| Übung und Echtbetrieb im Wechsel | 220 Schritte | Übung ändert echte Zahlen nicht |
| Speicher voll zu zufälligen Zeitpunkten (Verkauf, Storno, Trinkgeld, Spende, Entnahme, Gutschein, Wechselgeld) | 210 Schritte | Soll richtig, auch nach dem Neuladen; Meldung: Fund 2 |
| Tagesabschluss, während der Speicher voll ist | 9 Schreibstellen | nichts verloren, nichts doppelt |
| Wackliges Netz: verlorene Antworten, Fehler, Aussetzer, Neuladen | 54 Bons mit Trinkgeldern | alle gemeldet |
| Zufälliges Tippen auf der Kasse, drei Bildschirmgrößen | rund 3.900 Klicks | keine Skriptfehler; Text: Fund 3 |
| Finanzamt-Export nach zurückgestellter Uhr | 6 Bons | meldet weiter eine Abweichung (bekannt, siehe `PRUEFUNG_ACHTZEHN.md`) |

## Funde und Korrekturen (r192)

| Nr. | Wo | Fund | Korrektur (Kennung) |
|---|---|---|---|
| 1a | PC-Manager, Bargeldübergabe | QR-Code und „Direkt an Kasse senden“ vergaben bei jedem Druck eine neue Übergabe-Kennung. Dieselbe Nachfüllung zählte an der Kasse mehrfach (Test: 180 € statt 60 €) | Eine Übergabe behält ihre Kennung, bis an der Eingabe etwas geändert wird. Für eine zweite Übergabe mit gleichem Betrag gibt es den Knopf „Gleicher Betrag, aber weiteres Geld“ (`KC-WECHSELGELD-EINE-KENNUNG`) |
| 1b | Kasse, Wechselgeld | Der Kurzcode trägt die Kennung nicht. Kurzcode und danach QR-Code oder Direktübergabe derselben Nachfüllung wurden beide gebucht | Gleiche Kasse, gleicher Tag, gleicher Betrag, einmal Kurzcode und einmal nicht: Die Kasse fragt „Ist das dasselbe Geld?“. Ohne Antwort wird nichts gebucht. Direktübergaben fragen nicht mitten im Bon und nicht in der Stoßzeit (`KC-WECHSELGELD-GLEICHES-GELD`) |
| 2 | Kasse, Wechselgeld bei vollem Speicher | Englische Browsermeldung, obwohl das Geld teils schon gebucht war | Klartext „NICHT gebucht“ bzw. „gespeichert“; Nebeneinträge werden nachgetragen (`KC-WECHSELGELD-SPEICHER-VOLL`) |
| 3 | Kasse, Wechselkurse ohne Internet | Englischer Text „Failed to fetch“ | „Keine Verbindung zum Internet“ |

Dauertest: `tests/pruefung-neunzehn.test.cjs`.

## Grenzen

- Schon doppelt gebuchtes Wechselgeld aus früheren Tagen wird nicht nachträglich geändert.
- Nach dem Neuladen des PC-Managers beginnt eine neue Übergabe, auch bei gleicher Eingabe.
- Der Money Butler vergibt beim erneuten Erzeugen weiterhin eine neue Kennung (nicht geändert, steht in `OFFENE_PUNKTE.md`).
- Zwei vollständige Übergaben mit gleichem Betrag, aber verschiedener Kennung, bucht die Kasse wie bisher ohne Frage.

## Nicht geprüft

- Echte Geräte am Stand (Tablets, Bondrucker, Fernseher), echtes Netz, echte Vereinsdatenbank, TSE über Cloud.
- Die Zufallsprüfungen selbst liegen nicht als Dauertest im Repo, nur die Tests zu den Funden.
