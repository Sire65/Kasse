# Tagesabschluss von zu Hause auslösen

Feature-ID: **KC-KASSE-ABSCHLUSS-FERN** · Stand 08.12.2026 · Kasse: `kc-abschluss-fern.js` 1.0.0, `kc-sync-remote-command.js` 1.2.0,
`app.js` `0.31.3.6-r91-abschluss-fern` · PC-Manager: `kc-abschluesse-manager.js` 0.3.0, `kc-live-monitor.js` 0.7.1

## Anlass

Wunsch Hansi am 08.12.2026: „Kannst du bauen, dass ich auch einen Tagesabschluss der Tablet-Kassen von Zuhause machen kann über
PC-Manager Zuhause. Dann muss ich nicht abends zum Stand fahren.“

Hansi hat am 08.12.2026 so entschieden:
* **Zählung:** wie „Beim Kassenwart“. Die Kasse liefert das Soll. Das Ist kommt später aus der Kassetten-Zählung im Money Butler.
* **Tablets:** Sie bleiben abends an und im WLAN vom Stand.
* **Ablauf an der Kasse:** Die Kasse fragt vorher nach.

**Geänderte Festlegung:** Bisher galt „Den Abschluss zu machen bleibt eine bewusste Handlung am Stand“. Diese Festlegung ändert
sich auf Wunsch des Betreibers. Der Kassenwart darf den Abschluss jetzt von zu Hause **auslösen**. Gemacht wird er weiterhin an
der Kasse, mit demselben Abschluss wie am Stand. Der stille Befehl „Abschluss anfordern“ (`abschluss_melden`) bleibt unverändert
und baut nie einen Abschluss.

## Bedienung

PC-Manager (zu Hause im Fernmodus oder am Stand) → **Kassenabschluss** → Karte „Von den Kassen gemeldet“:

1. Die Kasse auswählen und **„🏠 Tagesabschluss von hier auslösen“** tippen.
2. Die Rückfrage nennt die Auswirkungen. Erst nach „OK“ geht der Auftrag raus.
3. In der Statuszeile steht zuerst „unterwegs“, dann die Rückmeldung der Kasse.

| Rückmeldung | Bedeutung |
|---|---|
| fragt gerade nach | Die Kasse zeigt das Fenster an. Ohne Antwort schließt sie nach 3 Minuten ab. |
| ✅ Tagesabschluss gemacht | Der Abschluss ist fertig, mit Soll, Bons und Markttag. Er erscheint auch in der Liste darunter und im Live-Monitor. |
| „Später“ gewählt | Am Stand wurde abgelehnt. Es wurde kein Abschluss gemacht. |
| Nichts offen | Seit dem letzten Abschluss gab es an dieser Kasse weder Bons noch Wechselgeld. Es wird kein leerer Abschluss gemacht. |
| wird am Gerät gemacht | Jemand am Stand hat „Selbst am Gerät abschließen“ gewählt oder den Tagesabschluss selbst geöffnet. Dann wird bis zu 30 Minuten gewartet. |
| ✅ am Gerät gemacht | Der Abschluss wurde am Tablet gemacht, mit der dort gewählten Zählung. |
| Nicht möglich | Gründe: Ein Bon ist offen, die Kasse hat das Update noch nicht, oder der Abschluss ist fehlgeschlagen. |
| keine Rückmeldung nach 10 Minuten | Der Status ist **unbekannt** und gilt nicht als erledigt (Regel 11). Ist das Tablet an und im WLAN? |

## An der Kasse

Auf dem Tablet erscheint ein großes Fenster: **„Der Kassenwart möchte von zu Hause den Tagesabschluss machen“**.

Das Fenster zeigt:
* die Kasse und den Markttag
* das Soll
* die Anzahl der Bons
* den Hinweis „Gezählt wird später beim Kassenwart“

Es hat zwei Knöpfe:
* **✅ Jetzt abschließen**
* **Später**

Dazu läuft eine Uhr von 3 Minuten. Reagiert niemand, schließt die Kasse danach selbst ab, denn abends ist meist niemand mehr am
Stand. **Ist ein Bon offen, bleibt die Uhr stehen**, bis fertig kassiert ist.

Danach steht in der Statuszeile der Kasse: „Tagesabschluss vom Kassenwart gemacht – Soll … Geld bitte in die Kassette.“

## Abschluss am Gerät bleibt möglich

Auf Hansis Wunsch („Aber der Abschluss am Gerät sollte auch möglich sein“) steht dazu dieses Konzept, umgesetzt am 08.12.2026.

* **Unverändert:** Die Abschluss-Karte (QR), der Weg über Kassenfunktionen → Tagesabschluss, alle Zählarten und der Notweg.
* **„🔢 Selbst am Gerät abschließen (mit Zählen)“** im Fenster öffnet den normalen Tagesabschluss.
* **Ist der Tagesabschluss-Dialog offen** (egal wie geöffnet), ist das Fenster ausgeblendet und die Uhr steht.
  * Entsteht dabei ein Abschluss, ist der Auftrag erledigt. Die Rückmeldung lautet „am Gerät gemacht“.
  * Wird abgebrochen, kommt das Fenster zurück und die Uhr läuft weiter.
* **Am Gerät schon abgeschlossen:** Ein späterer Auftrag von zu Hause meldet „nichts offen“. Es entsteht kein leerer Abschluss.
* **Kennzeichnung:** Ein von zu Hause gemachter Abschluss trägt `ausgeloest: "fern"`. Ohne dieses Feld wurde der Abschluss am
  Gerät gemacht. Alte Abschlüsse sind damit unverändert gültig.
  * Der Live-Monitor zeigt „Tagesabschluss ✓ 21:30 · von zu Hause“.
  * Der PC-Manager zeigt die Spalte „Wie“.

## Plausibilitätsprüfung (ab 12.12.2026)

Vor dem Fern-Abschluss prüft die Kasse auf Auffälligkeiten. Findet sie etwas, öffnet sie **kein** Fenster und schließt
auch nach 3 Minuten **nicht** selbst ab. Stattdessen meldet sie `status: "warnung"` an den PC-Manager zurück. Erst wenn
dort erneut „Trotzdem abschließen“ oder „Nur bis zum Markttagwechsel“ gedrückt wird, läuft der gewohnte Ablauf an.
Einzelheiten stehen in `ABSCHLUSS_PRUEFUNG.md`.

## Technik

**Weg des Auftrags:**
1. PC-Manager: `/remote-command/queue` mit `{registerId, command: "abschluss_fern"}`.
2. Zu Hause: Fernmodus → Supabase-Auftrag → Stand-Brücke. Am Stand: direkt zum Manager-Dienst.
3. Kassen-Companion.
4. `kc-sync-remote-command.js` an der Kasse fragt alle 20 s nach und übernimmt den Auftrag.

Am Mini-PC, an der Stand-Brücke und in der Datenbank ändert sich nichts. Der Pfad `/remote-command/queue` war schon als Auftrag
erlaubt.

**Kein Parallel-Core:** Der Fern-Abschluss nutzt dieselben Funktionen wie der Abschluss am Stand:
* `openClosingDialog()` setzt die Zählart „Beim Kassenwart“ und den Markttag (`KCAbschlussMarkttag`, Tag der Verkäufe).
* `createClosing()` erzeugt KCLOSE1 und meldet den Abschluss mit `meldeAbschluss`.

Im Abschluss steht die Notiz „Fern-Abschluss: vom Kassenwart von zu Hause ausgelöst“.

**Rückmeldung:** Live-Ereignis `abschluss_status` mit `quelle: "fern"` und `status` = wartet | gemacht | abgelehnt | nichts_offen |
nicht_moeglich. Zu Hause liest der PC-Manager sie aus den Stand-Ereignissen (`/live-event-log`).

**Bilderrechner:** Er lädt das Modul nicht und meldet „nicht möglich“.

## Test

`node tests/abschluss-fern.test.cjs` prüft die echte Kasse und die Schulungskasse im Browser:
* Nichts offen
* Nachfrage mit Soll
* „Später“
* „Jetzt abschließen“
* Selbst-Abschluss nach Ablauf der Uhr
* Abschluss am Gerät ohne Kennzeichnung
* „Selbst am Gerät abschließen“
* Dialog am Gerät abgebrochen
* Uhr steht bei offenem Bon
* echter Fernbefehl über den Companion
* PC-Manager: Rückfrage, Auftrag, Rückmeldung

Der Test steht im Workflow Kassen-Marktbetrieb.

## Definition of Done

* Vom PC-Manager zu Hause lässt sich der Tagesabschluss jeder Tablet-Kasse auslösen.
* Die Kasse fragt nach und macht denselben Abschluss wie am Stand.
* Der PC-Manager zeigt das Ergebnis an. Ohne Rückmeldung zeigt er nie „erledigt“.
* Die Tests sind grün.
