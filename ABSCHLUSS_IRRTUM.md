# Abschluss als Irrtum kennzeichnen

Feature-ID: **KC-KASSE-ABSCHLUSS-IRRTUM** · Stand 12.12.2026 · Mini-PC: Manager-Dienst Schema 29 (`closing_vermerke`) ·
PC-Manager: `kc-abschluesse-manager.js` 0.4.0, `app.js` `20261212-abschluss-irrtum`, `kc-tagesabschluss-zentrale.js` 1.2.0,
`kc-live-monitor.js` 0.8.0, `shared/kc-abschluss-vermerk.js` 1.0.0 · Money Butler V0.33.0 (Tagesstatistik)

## Anlass

* Kasse 1 wurde am 12.12. um 09:46 versehentlich von zu Hause abgeschlossen, mit nur 739,50 € Wechselgeld.
* Bei Kasse 2 steckt das Wechselgeld vom 12.12. im Abschluss vom 11.12.

Siehe auch `ABSCHLUSS_PRUEFUNG.md`.

## Bedienung

PC-Manager, am Stand und zu Hause: **Kassenabschluss** → Karte „Von den Kassen gemeldet“. Jede Zeile hat den Knopf **„Als
Irrtum kennzeichnen“**.

Die Rückfrage folgt Regel 10:

1. **Analyse:** Kasse groß, Zeit, Markttag, Soll, Barverkäufe, Wechselgeld und Bons des Abschlusses.
2. **Auswirkung:** Der gewählte Betrag wird beim nächsten Abschluss dieser Kasse zum Soll dazugerechnet.
3. **Auswahl, was in den nächsten Abschluss gehört:**
   * das ganze Soll – vorgewählt, wenn der Abschluss keinen Verkauf hat (Fall Kasse 1)
   * nur das Wechselgeld bzw. die Nachfüllung des Abschlusses
   * ein anderer Teilbetrag, z. B. 739,50 € (Fall Kasse 2)
4. **Grund:** zur Auswahl stehen „Versehentlich abgeschlossen“, „Wechselgeld vom neuen Markttag im Abschluss“, „Doppelt
   gedrückt (leerer Abschluss)“ und „Sonstiges“ mit Ergänzung.
5. **Name** (wird vorgeschlagen) und das Häkchen **„geprüft“**.
6. **Verifikation:** „✅ … vom Mini-PC bestätigt“ erscheint erst, wenn der Mini-PC den Vermerk in seiner Liste führt.
   Vorher steht „unterwegs“ da, ohne Bestätigung „noch NICHT bestätigt – Status unbekannt“ (Regel 11).

**Recovery:** Mit „Vermerk zurücknehmen“ entsteht ein weiterer Eintrag (`art: "aufgehoben"`). Es wird nie etwas gelöscht.

## Grundsätze

* **Der Original-Abschluss bleibt unverändert**, denn er ist der Kassenbeleg. Weder auf dem Tablet noch in der Tabelle
  `closings` am Mini-PC wird etwas geändert.
* Der Vermerk ist ein **eigener, verknüpfter Eintrag** mit `vermerkId`, `closingId`, `art`, `umfang`, `betrag`, `grund`,
  `name`, `ort` (Stand oder zu Hause) und `zeit`. Er steht am Mini-PC in der Tabelle `closing_vermerke`. Der Manager-Dienst
  prüft dabei:
  * Gibt es den Abschluss?
  * Passt die Kasse?
  * Liegt der Teilbetrag zwischen 0 und dem Soll?
  * Sind Name und Grund vorhanden?
* **Audit:** Zusätzlich steht der Vermerk im Mini-PC-Protokoll (`abschluss_vermerk`).
* **Soll-Übertrag** (Rechenkern `shared/kc-abschluss-vermerk.js`):
  * Bei „ganz“ wird das wirksame Soll des Irrtum-Abschlusses 0 €. Sein Soll, auch ein eigener Übertrag, geht in den
    nächsten Abschluss derselben Kasse.
  * Bei „Teil“ geht nur der Betrag weiter.
  * Gibt es noch keinen nächsten Abschluss, steht der Betrag als **offener Übertrag** bei der Kasse.

## Wo es sichtbar ist

* **PC-Manager, Kassenabschluss:**
  * Spalte „Vermerk“ mit „⚠ Irrtum“, Name und Grund
  * „Soll inkl. Übertrag“
  * Hinweis „offener Übertrag“
* **PC-Manager, Soll/Ist:**
  * Der Irrtum-Abschluss steht durchgestrichen und mit 0 € da.
  * Der nächste Abschluss trägt „inkl. Übertrag +…“.
  * In der gemeinsamen Kassetten-Zählung zählt ein Irrtum-Abschluss („ganz“) nicht als zweiter Abschluss.
* **Live-Monitor:**
  * „⚠ 1× Irrtum“
  * „Übertrag +… € offen“
  * „Soll inkl. Übertrag“
  * Gibt es heute nur einen Irrtum-Abschluss, gilt der Tagesabschluss als **nicht gemacht**.
* **Money Butler, Tagesstatistik:**
  * „inkl. Übertrag +… aus Irrtum-Abschluss“
  * „⚠ Irrtum gekennzeichnet“
  * Beides kommt über die zentrale Meldung des PC-Managers (Felder `uebertragAusIrrtum`, `sollKasse`, `irrtum` in
    `payload`).

## Technik

* **Auftragsweg:** Es gibt keinen neuen Auftragspfad und keine Änderung an der Datenbank. Der Vermerk geht über den schon
  freigegebenen Pfad `/remote-command/queue` mit `command: "abschluss_vermerk:{…}"`. Zu Hause läuft er über Fernmodus und
  Stand-Brücke.
* **Mini-PC:** Der Manager-Dienst nimmt den Befehl ab und speichert ihn als Vermerk. Er reiht **keinen** Befehl an die Kasse
  ein. `/abschluesse/liste` liefert die Vermerke als eigene Liste `vermerke` neben den unveränderten Abschlüssen. Zu Hause
  kommen sie über den vorhandenen Spiegel.
* **Mini-PC ohne Update:** Der Vermerk wird dort nicht gespeichert. Der PC-Manager zeigt dann nie „bestätigt“.
* **Tablet:** Die Tablet-Kasse selbst zeigt im nächsten Abschluss ihr eigenes Soll ohne Übertrag. Der Übertrag wird dort
  gerechnet, wo Soll und Ist verglichen werden: im PC-Manager und damit auch in Zentrale und Money Butler. Wer am Stand
  selbst zählt, sieht den Übertrag im PC-Manager.

## Für heute Abend (12.12.2026)

Bis das Update eingespielt ist (Marktsperre bis 14.12.), gilt weiter: **Bei beiden Kassen ist das Geld in der Kasse = Soll
des Abend-Abschlusses + 739,50 €.**

Nach dem Update gilt:

* den 09:46-Abschluss von Kasse 1 als Irrtum kennzeichnen („ganzes Soll“)
* den 11:01-Abschluss von Kasse 2 als Irrtum mit Teilbetrag 739,50 € kennzeichnen

Dann rechnet der PC-Manager die 739,50 € jeweils in den nächsten Abschluss.

## Test

`node tests/abschluss-irrtum.test.cjs` (Ablauf „Tagesabschluss Regression und TÜV“) prüft:

* den Rechenkern: ganz, Teil, offen, Rücknahme, Kette, Originale unverändert
* den echten Manager-Dienst: Eingangsprüfungen, eigener Eintrag, Abschluss unverändert, kein Kassenbefehl
* den PC-Manager im Browser: Rückfrage, Pflichtangaben, Bestätigung, Soll 1.200 + 739,50 = 1.939,50 mit Differenz 0, Meldung
  an die Zentrale, Teil-Irrtum Kasse 2, Rücknahme
* den Live-Monitor
* den Money Butler

## Definition of Done

* [x] Original unverändert, Vermerk als eigener verknüpfter Eintrag mit Grund, Name und Zeit
* [x] Im PC-Manager unter Kassenabschluss, am Stand und zu Hause, mit Rückfrage nach Regel 10
* [x] Im PC-Manager, im Live-Monitor und im Money Butler sichtbar markiert
* [x] Soll wird beim nächsten Abschluss derselben Kasse dazugerechnet
* [x] PC-Manager und Schulungs-PC-Manager gleich, Builds erhöht, Tests grün
