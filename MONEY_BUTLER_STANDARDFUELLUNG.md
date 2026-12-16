# Money Butler – Standardfüllung für den Anfangsbestand (KC-MB-STANDARDFUELLUNG)

Stand 03.12.2026 · Money Butler **V0.32.0** · Modul `money-butler/kc-standardfuellung.js?build=1.0.0`

## Was es ist

- Knopf **„⭐ Standard einsetzen“** unter „1. Ziel auswählen“. Er erscheint **nur beim Anfangsbestand**.
  Nachfüllungen sind jedes Mal anders (z. B. nur 5 Rollen 2 €) und haben bewusst keinen Standard.
- Zahnrad ⚙ → neuer Reiter **„Standardfüllung“**:
  - Haken **„Alle Tage gleich“** (Vorgabe): ein Standard für jeden Tag.
  - Ohne Haken: zwei Standards **„Wochentag“** und **„Wochenende“**. Welche Tage zum Wochenende zählen, wird über die
    Tagesknöpfe Mo … So gewählt (Vorgabe Sa + So, z. B. Freitag dazunehmen).
  - Je Standard: **„Aktuelle Eingabe übernehmen“** (übernimmt lose Scheine/Münzen und Rollen aus dem Formular) und **„Leeren“**.
    Angezeigt werden Summe, Stückelung, wer und wann zuletzt geändert hat.
- Welcher Standard gilt, entscheidet das Datum **„Gültig für“**, nicht der heutige Tag (die Kassette wird oft am Vorabend gepackt).

## Ablauf

1. Anfangsbestand wählen, Datum „Gültig für“ setzen.
2. „⭐ Standard einsetzen“ → Sicherheitsfrage mit Standard, Wochentag, Datum, Summe und Stückelung. Steht schon etwas im
   Formular, wird ausdrücklich gewarnt, dass es überschrieben wird.
3. Die Werte stehen im Formular und bleiben änderbar. Bei der Geldkassette wird die Aufteilung neu nach „gleich viel Geld“ vorgeschlagen.
4. Weiter wie gewohnt mit „Übergabe vorbereiten“.

Ist für den Tag kein Standard hinterlegt, ist der Knopf gesperrt und nennt den Weg ins Zahnrad.

## Wer darf ändern

Alle Money-Butler-Rollen: **Admin, Kassenwart, Vertretung** (Wunsch Betreiber 03.12.2026). Serverseitig gilt die bisherige
Freigabe von `cash_measure_settings_upsert` in `kc-finance-bridge` (Money-Butler-Rolle + Programm `kc-money-butler` aktiv).
Keine Serveränderung, keine Migration.

## Speicherung

Im vorhandenen zentralen Datensatz `kc_finance_cash_measure_settings.settings` unter dem Schlüssel `standardFill`:

```json
{"version":1,"alleTageGleich":false,"wochenendTage":[6,0,5],
 "standards":{"wochenende":{"lose":{"50":2,"20":6},"rollen":{"2":2},"summe":450,"geaendertAm":"…","geaendertVon":"…"}}}
```

- Vor jedem Speichern wird der zentrale Stand neu geladen und **nur `standardFill`** geändert. So gehen gleichzeitig auf
  einem anderen Gerät gepflegte Gewichte nicht verloren.
- Ist die Cloud nicht erreichbar: Warnung „Nur auf diesem Gerät gespeichert“. Beim nächsten Abgleich gilt wieder der
  zentrale Stand, deshalb später noch einmal speichern.
- Beim Einsetzen wird der zentrale Stand frisch geladen. Ist er nicht erreichbar, nennt die Sicherheitsfrage das ausdrücklich (Regel 11).
- `shared/kc-cash-measure-settings.js` (Build 1.1.0) reicht `standardFill` beim Lesen durch. „Standard wiederherstellen“
  (Gewichte) lässt die Standardfüllung stehen.
- Der PC-Manager liest den Datensatz nur (`kc-cash-measure-central-sync.js`) und gibt ihn wie bisher mit den Stammdaten an die
  Kassen weiter. Die Kassen nutzen `standardFill` nicht.

## Vermerk in der Übergabe

Wurde beim Anfangsbestand ein Standard eingesetzt, trägt die Übergabe `standardFill: "wochenende"` bzw.
`"wochenende,geaendert"`, wenn danach etwas geändert wurde. Der Vermerk ist bewusst nur ein kurzer Text, weil der QR-Code
einer vollen Kassette wenig Platz hat. Geprüft: volle Kassette mit allen 14 Sorten und 8 Rollenarten plus
Empfangsbestätigung bleibt einlesbar. Beide Kassen nehmen den Code an.

## Mitbehobener Fehler

Bis V0.31.0 wurden beim Öffnen des Zahnrads (und wenn ein anderes Gerät Einstellungen gespeichert hatte) **alle
eingetragenen Rollen im Formular gelöscht**. `renderCashMeasureInputs()` baut die Felder jetzt nur noch neu, wenn sich
Rollen oder Gewichte wirklich geändert haben. Eingetragene Werte und der Eingabefokus bleiben stehen.

## Tests (Definition of Done)

- `tests/money-butler-standardfuellung.test.cjs`, 71 Prüfungen (davon 4 ohne Browser) (Playwright), im CI-Lauf
  „Kassen-Marktbetrieb“. Abgedeckt sind: Knopf nur beim Anfangsbestand, Sicherheitsfragen (Abbrechen ändert nichts),
  Wochentag/Wochenende/Freitag nach Datum, Vertretung darf speichern, Gewichte anderer Geräte bleiben erhalten,
  Cloudfehler sichtbar, Vermerk, QR-Größe, beide echten Kassenseiten buchen den Code, Rollen bleiben beim Zahnrad,
  Tippen während fremder Einstellungen geht nicht verloren.
- Alle vorhandenen Money-Butler-Tests grün; Versionsprüfungen auf V0.32.0.
- Die Schulungskopie (`schulung/money-butler/`) ist bewusst unverändert.
