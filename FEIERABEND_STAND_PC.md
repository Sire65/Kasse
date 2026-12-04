# Feierabend – Stand-PC vor dem Hauptschalter sauber herunterfahren

Abends schaltet der letzte Mitarbeiter den Hauptschalter im Stromkasten aus. Damit Windows und die Kassen-Datenbanken
dabei nicht mitten im Schreiben getroffen werden, fährt der Mini-PC vorher sauber herunter.

## So geht's (für das Team)

1. **🌙 Feierabend** drücken – an einer der drei Stellen:
   - **Kassen-Tablet:** MEHR → „🌙 Feierabend“ → „PC jetzt herunterfahren“ (mit Kassen-PIN, falls eingerichtet)
   - **PC-Manager:** 🌙 oben rechts in der Kopfzeile, oder Karte „Feierabend“ unter *Verbindung prüfen*
   - **Desktop:** Verknüpfung **„KC Feierabend“** doppelklicken, Enter drücken
2. Der PC prüft, ob alle Buchungen übertragen sind, und wartet dafür **höchstens 2 Minuten**.
3. Danach erscheint *„PC fährt um HH:MM Uhr herunter“*. Ab dann bleibt **1 Minute** zum Abbrechen.
4. **Erst wenn der Monitor am PC schwarz ist: Hauptschalter aus.** Das Tablet meldet dann „Der Kassen-PC ist aus“.

Doch weiterarbeiten? An derselben Stelle auf **Abbrechen** drücken. Notfall am PC: Windows-Taste + R, `shutdown /a`, Enter.

**Wenn noch nicht alles übertragen ist, geht nichts verloren.** Die Buchungen bleiben in den Datenbanken auf dem PC
bzw. im Tablet und werden beim nächsten Start automatisch nachgereicht.

## Sicherheitsnetz (falls niemand drückt)

- Ohne Knopfdruck fährt der PC zur eingestellten Uhrzeit selbst herunter (Standard **23:30**).
  Einstellbar im PC-Manager → *Verbindung prüfen* → Karte „Feierabend“.
  Die Uhrzeit muss **nach Marktende, aber vor der Zeituhr bzw. dem Hauptschalter** liegen.
- **10 Minuten vorher** erscheint eine Warnung an den Tablets und im PC-Manager, dort mit „1 Stunde später“.
- Ein Markttag läuft von 06:00 bis 06:00. Eine Uhrzeit wie 00:30 gilt also für die Nacht nach dem Markttag.
- Das Sicherheitsnetz greift höchstens einmal pro Nacht. Wer es abbricht, arbeitet weiter, und es greift 1 Stunde später erneut.
- Wird der PC erst nach der Uhrzeit eingeschaltet (z. B. nachts zum Aufräumen), schaltet es ihn **nicht** sofort wieder ab.

## Technik (für Betreuer)

| Teil | Datei |
|---|---|
| Ablauf, Sicherheitsnetz, Protokoll | `markt-kasse-suite/backend-source/feierabend.js` (im Manager-Dienst) |
| Tablet → Kassen-Dienst → Manager | `device-companion` `/kc-sync-feierabend` (mit Kassen-Schlüssel) → `manager-companion` `/api/v1/feierabend` (gekoppelt) |
| PC-Manager / Desktop → Manager-Dienst | `/kc-kassen-start/feierabend-*` (nur vom PC selbst, POST nur mit `X-KC-Aktion`) |
| Kasse | `pos/kc-feierabend.js` |
| PC-Manager | `pc-manager/kc-feierabend-manager.js` |
| Desktop-Knopf | `starter/kc-feierabend-knopf.js`, Verknüpfung legt der Starter am Stand-PC bei jedem Start an, falls sie fehlt |

Windows: `shutdown /s /t 60` (Abbruch `shutdown /a`). Im Datenordner `%LOCALAPPDATA%\KC-MarktKasse\tablet-kassen` liegen:
`feierabend-einstellungen.json`, `feierabend-zustand.json` und `feierabend-protokoll.jsonl` (wer wann gedrückt oder abgebrochen hat).

Tests: `node tests/feierabend.test.cjs` und `node tests/feierabend-browser.test.cjs`. Beide arbeiten mit einer Test-Uhr und
fahren nie wirklich herunter.
