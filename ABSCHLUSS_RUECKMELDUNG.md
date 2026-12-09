# Tagesabschluss: Erfolgs- oder Fehlermeldung

Feature-ID: **KC-KASSE-ABSCHLUSS-RUECKMELDUNG** · Stand 09.12.2026 · Kasse Build `0.31.3.6-r94-abschluss-rueckmeldung`

## Anlass

Wunsch Hansi (09.12.2026): „Nach Tagesabschluss eine Erfolgsmeldung oder Fehlermeldung.“ Über *Kassenfunktionen →
Tagesabschluss* stand nach „Abschließen“ bisher nur eine kleine Statuszeile unten. Wenn der Abschluss nicht ging,
fiel das kaum auf.

## Verhalten

Nach dem Tippen auf **„Abschließen“** kommt immer ein Fenster:

| Fall | Fenster |
|---|---|
| Abschluss gespeichert, PC-Manager bestätigt | **✅** „Tagesabschluss gespeichert. Soll in der Kasse: … · n Vorgänge“, zuerst „⏳ Wird an den PC-Manager (Mini-PC) übergeben …“, nach der Bestätigung „✅ An den PC-Manager übergeben.“ |
| Abschluss gespeichert, keine Verbindung | **✅** gespeichert + „⏳ Gerade keine Verbindung zum PC-Manager. Der Abschluss bleibt sicher auf dieser Kasse und geht von selbst raus …“ |
| Abschluss **nicht** gespeichert | **❌** rot: „NICHT gespeichert: *Grund*. Bitte korrigieren und noch einmal ‚Abschließen‘ tippen. Die Verkäufe bleiben sicher auf dieser Kasse.“ |

* Regel 11: „übergeben“ steht erst da, wenn der PC-Manager den Abschluss bestätigt hat. Vorher steht dort „wartet“.
* **Schlichte Ansicht (Abschluss-Karte):** Den Erfolg zeigt sie wie bisher selbst im Abschluss-Fenster, ohne zweites
  Fenster. Fehler kommen dort jetzt auch als rotes ❌-Fenster.
* **Fern-Abschluss** (vom Kassenwart zu Hause ausgelöst) bleibt unverändert und zeigt kein Fenster.
* Kein Parallel-Core: derselbe `createClosing` (KCLOSE1), derselbe Meldeweg. Der Abschluss selbst bleibt Feld für Feld
  unverändert. Rot ist dasselbe Rot wie bei Auszahlungen.

## Test

`node tests/abschluss-rueckmeldung.test.cjs` (echte Kasse und Schulungskasse im Browser) prüft folgende Fälle:
- Erfolg mit Bestätigung
- Erfolg ohne Verbindung
- Fehler bei der Zählung
- unerwarteter Fehler (Speicher voll)
- schlichte Ansicht
- Fern-Abschluss ohne Fenster
- keine Seitenfehler

Der Test läuft im Ablauf „Kassen-Marktbetrieb“ mit.
