# Geldkassette gemischt → Nachzählung zu Hause

Feature-ID: **KC-MB-KASSETTE-NACHZAEHLUNG** · Stand 29.11.2026 · Money Butler V0.28.0

## Ablauf am Weihnachtsmarkt (ab 04.12.2026)

1. **Abends an der Kasse:** Tagesabschluss an beiden Kassen mit **„Später zählen“**. An der Kasse wird nichts gezählt
   oder eingetragen. Der Abschluss (KCLOSE1) liefert den Soll-Betrag je Kasse an den PC-Manager.
2. **Geld:** Das Geld aus beiden Kassenladen kommt **gemischt** in die Geldkassette. Auf einen Zettel kommt, was abends
   grob gezählt wurde (nur zur Erinnerung, nicht zum Eintragen).
3. **Übergabe:** Die Kassette geht abends zum Kassenwart.
4. **Am nächsten Tag zu Hause (Money Butler):**
   - Eingabeart **„Abend-/Nachzählung“**
   - Ziel **„Geldkassette – beide Kassen gemeinsam“**
   - „Tagesabschluss vom“ = **Markttag** (nicht das heutige Datum; ein Tag in der Zukunft ist gesperrt)
   - Scheine, Münzen, Rollen zählen oder wiegen → Übergabe erzeugen → **KC Communicator** senden
5. **PC-Manager:** holt die Zählung automatisch ab (Cloud-Eingang) und zeigt im Tagesabschluss:
   - je Kasse: „In Kassette gemeinsam gezählt“ – **keine** Einzeldifferenz
   - eine Zeile **„Kassette gemeinsam (KASSE-01 + KASSE-02)“** mit Soll = Summe beider Soll-Beträge, Ist, Differenz,
     Status „Kassette gemeinsam · Nachzählung · Stimmt/Differenz“.

## Regeln (Regel 11: UNKNOWN nie als OK)

| Lage | Anzeige | Differenz |
|---|---|---|
| Beide Abschlüsse da | Kassette gemeinsam · Nachzählung · Stimmt/Differenz | einmal für beide Kassen |
| Abschluss einer Kasse fehlt | … · Abschluss fehlt: KASSE-0x – kein Vergleich | keine |
| Eine Kasse hat am Tag zwei Abschlüsse | … · mehrere Abschlüsse – kein Vergleich | keine |
| Danach kommt eine neuere Einzelzählung für eine Kasse | Einzelzählung gilt für diese Kasse; die andere: „durch neuere Einzelzählung ersetzt – übrige Kasse einzeln nachzählen“ | nur Einzeldifferenz der neu gezählten Kasse |
| Kassetten-Zählung mit „Münzen später“ (coinsLater) | Nur Scheine gezählt · Münzen/Rollen offen | keine |

Die neueste Zählung (Einzel- oder Kassetten-Zählung) ersetzt wie bisher ältere Zählungen derselben Kasse und desselben
Geschäftstags. Die Einzelzählung je Kasse bleibt unverändert möglich.

## Datenformat (KCOUNT1)

Zusätzlich zu den bisherigen Feldern (`countId`, `countKind` late/same-day, `countedAt`, `effectiveDate`, `total`, …):

```json
{ "registerId": "KASSETTE", "scope": "combined", "registers": ["KASSE-01", "KASSE-02"], "poolName": "Geldkassette" }
```

`registerId` bleibt gesetzt, damit alle vorhandenen Prüfungen greifen. Die Aufteilung (`scope:"split"`) gibt es weiterhin
nur beim Anfangsbestand und bei der Nachfüllung.

## Cloud-Weg (geprüft 29.11.2026)

Money Butler → `kc-communicator-bridge.js` (`cash_count_create`, correlation_id = countId) → Edge Function
`kc-finance-bridge` → Tabelle `public.kc_finance_cash_counts` → PC-Manager `kc-money-butler-cloud-intake.js`
(`cash_count_list` / `ingestCashCountPayload` / `cash_count_mark`).

- `register_id` ist freier Text ohne Prüfregel; die Edge Function verlangt nur einen nicht leeren Wert → `KASSETTE`
  wird angenommen. **Keine Änderung an Datenbank oder Edge Function nötig.**
- Eindeutigkeit über `correlation_id` (UNIQUE) bleibt der Duplikatschutz.
- Die Tabelle war am 29.11.2026 noch leer – der Weg lief noch nie im Echtbetrieb. Echtprobe vor dem 04.12.2026 nötig.

## Zentraler Tagesabschluss (KC Verwaltung)

`kc-tagesabschluss-zentrale.js` meldet eine vollständige Kassetten-Zählung **einmal** mit `registerId:"KASSETTE"`,
correlation_id `KASSETTE-<Tag>-<countId>`, Soll = Summe, Ist, Differenz und im Payload `scope:"combined"`, `registers`,
`closingIds`, `expectedByRegister`. Je Kasse wird dann nichts gemeldet.

**Mitbehobener Fehler:** Zeilen ohne Vergleich (z. B. „Nur Scheine“) wurden bisher als Differenz 0 gemeldet, weil
`Number(null)` 0 ergibt. Jetzt werden nur Zeilen mit echter Differenz gemeldet.

**Offen:** Ob die KC Verwaltung einen Abschluss mit `register_id = KASSETTE` richtig anzeigt, ist in diesem Repo nicht
prüfbar.

## Tests

- `tests/money-butler-kassette-nachzaehlung.test.cjs` (neu, 99 Prüfungen: Money Butler live + Schulung, closingRows live
  + Schulung, zentrale Meldung, Cloud-Abholung)
- `tests/geldkassette-split.test.cjs` (Browser): Schritt 4 prüft jetzt das wählbare Ziel und das Payload der gemeinsamen
  Zählung statt der früheren Sperre.

## Tagesabschluss an der Kasse öffnen (Nachtrag 29.11.2026, KC-KASSE-KASSENFUNKTIONEN-QR)

Der Tagesabschluss steht nicht im MEHR-Fenster. Er ist auf der Seite **„Kassenfunktionen“** erreichbar, und dorthin führen
zwei Wege. Beide verlangen die **vierstellige Kassenfunktionen-PIN**, die von der Start-PIN der Kasse getrennt ist:

1. **Kassenfunktionen-QR scannen** (`CMD-KASSENFUNKTIONEN`). Den QR-Code druckt der PC-Manager unter „Geräte & QR-Codes“ → „Kassenfunktionen-QR
   (Tagesabschluss)“ aus. Nach dem Scan erscheint die PIN-Abfrage. Der Code allein gibt nichts frei, auch ein falsches
   Tastaturlayout am Scanner wird erkannt.
2. **Einkaufswagen-Symbol 🛒** oben am Bon **6 Sekunden gedrückt halten** und dann die PIN eingeben. Die Kochmütze ist
   dafür nicht gedacht.

Beim ersten Mal wird die PIN festgelegt und zur Bestätigung ein zweites Mal eingegeben. Danach: 🧾 Tagesabschluss →
„Später im Money Butler“ → „Abschlusscode erzeugen“. Test: `tests/kassenfunktionen-qr.test.cjs`.

### Abschluss-Karte – direkt zum Tagesabschluss (29.11.2026, KC-KASSE-ABSCHLUSS-QR)

Wunsch Hansi 29.11.: „ein QR-Code, der genau nur den Tagesabschluss aufmacht“ – „eine Karte für alle“. Konzept: KICC `docs/KONZEPT-KASSE-ABSCHLUSS-QR.md`.

- **Karte `CMD-TAGESABSCHLUSS`** – eine für alle Kassen, druckt der PC-Manager unter „Geräte & QR-Codes“ → „🔒 Abschluss-Karte“. Gehört in die
  Geldkassette. **Ohne PIN** (Antwort Hansi F2); der Kassenfunktionen-QR mit PIN bleibt unverändert.
- Scan öffnet **direkt** den Tagesabschluss in der einfachen Ansicht (`pos/kc-abschluss-schnell.js`, Hansi 29.11.: „Ja, einfach, aber den
  großen Abschluss auch drin lassen, alles mit Einklappbereichen“): oben Kasse, Tag, wer abschließt, **Soll in der Kasse**; darunter zwei
  Einklappbereiche **„🔢 Selbst zählen“** (freiwillig: Zählen · Wiegen · Nur Scheine · Beim Kassenwart) und **„📊 Einzelheiten“** (alle Kennzahlen,
  X-Bericht); dann Notiz und **✅ Abschließen**. Zugeklappt gilt „Beim Kassenwart“ – am Stand wird nichts gezählt.
- **Ausgegraut, wenn nicht passend:** beim Selbstzählen ohne Eingabe → „Abschließen“ grau mit Grund; offener Bon → gesperrt (rot);
  heute schon abgeschlossen → gelber Hinweis, Knopf „Trotzdem nochmal abschließen“.
- **Wohin geht der Abschluss?** Kasse → Kassen-Companion (Programm auf dem Tablet, Sende-Warteschlange mit Wiederholung) → **PC-Manager auf dem
  Mini-PC**. Die Kasse schreibt **nicht** selbst in die Datenbank. In die Datenbank (KC Verwaltung) geht erst das fertige Soll/Ist-Ergebnis vom
  PC-Manager, nachdem der Kassenwart im Money Butler gezählt hat. Anzeige: „✅ Übergeben – geht automatisch an den PC-Manager“ erst nach Bestätigung
  (Regel 11), sonst „Gerade keine Verbindung … geht von selbst raus“ und der Notweg (Code/Datei/Drucken).
- Kein Parallel-Core: derselbe Dialog, dieselbe Zählung (`KCClosingCountUI`), derselbe Abschluss (KCLOSE1, `meldeAbschluss`).
- Test: `tests/abschluss-qr.test.cjs` (echte Kasse + Schulung, im Workflow Kassen-Marktbetrieb).


### Durchlauf „ganzer Weg“ (29.11.2026, KC-KASSE-ABSCHLUSS-QR)

Wunsch Hansi: „Spiel den gesamten Weg einmal durch – mit selbst gezählt und mit Kassenwart soll zählen.“ Test `tests/abschluss-gesamtweg.test.cjs`:
echte Kasse, **echter Manager-Dienst** (markt-kasse-suite/backend-source, eingebaute SQLite), echter PC-Manager und Money Butler im Browser;
nur die Datenbank-Funktion `kc-finance-bridge` ist mit denselben Regeln nachgebaut (nie gegen die echte Datenbank).

- Fall A „selbst gezählt“: KASSE-01, Soll 273,50 €, an der Kasse gezählt 273,50 € → im PC-Manager und in der Datenbank Differenz 0.
- Fall B „Kassenwart zählt“: KASSE-02, Soll 180,00 €, Money Butler zählt 179,50 € (über KC Communicator) → Differenz −0,50 €.
- KC Verwaltung: findet beide fertigen Tagesabschlüsse (`closing_report_list`, nur nicht übernommene); nach der Übernahme ist nichts mehr offen.

**Dabei gefundener Fehler (behoben):** Der Manager-Dienst gab die Abschlüsse ohne `format:"KC_CASH_CLOSING"` und ohne Geschäftstag an den
PC-Manager; der PC-Manager verwarf sie still – kein Soll im Tagesabschluss, nichts in der Datenbank. Jetzt liefert `/abschluesse/liste` den
vollständig gespeicherten Abschluss mit; der PC-Manager nimmt auch Einträge eines noch alten Manager-Dienstes an. Gegenprobe ohne Korrektur:
7 Fehler. Der Mini-PC braucht dafür den neuen Stand (Neustart des Markttag-Fensters holt ihn über das Stand-Paket).
