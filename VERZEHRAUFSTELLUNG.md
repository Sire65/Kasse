# Verzehraufstellung für Kundenkonten

Feature-ID: **KC-PCM-VERZEHRAUFSTELLUNG** · Stand 15.12.2026 · PC-Manager: `kc-verzehraufstellung.js` 1.0.0,
`kc-verzehraufstellung.css` 1.0.0, `app.js` Build `20261215-verzehraufstellung` · Schulungs-PC-Manager gleich

## Anlass

Nach dem Weihnachtsmarkt 2026 brauchte der Kassenwart für das Kundenkonto „Stadtmarketing Werne“ eine Aufstellung,
was über das Konto ausgegeben wurde. Sie wurde einmalig von Hand gebaut. Jetzt macht das der PC-Manager auf Knopfdruck.

## Bedienung

PC-Manager → **Auswertungen** → Knopf **Verzehraufstellung** (neben „PDF / Drucken“).

| Auswahl | Vorgabe |
|---|---|
| Konto | erstes Kundenkonto |
| Zeitraum von/bis | Veranstaltungszeitraum (offizielle Marktzeiten, sonst erster bis letzter Kontobuchungstag) |
| Aussehen | Kopfbogen Köcheclub (Weinrot `#7a1f2b` / Beige, Kochmützen-Logo) oder neutral (schwarz-weiß, ohne Logo) |
| Empfänger | Adresse aus den Kontostammdaten, änderbar, mit „Adresse am Konto speichern“ |

Rechts steht die Vorschau der A4-Seite. **Als PDF speichern** öffnet das Druckfenster; dort als Ziel „Als PDF
speichern“ wählen.

## Inhalt der Seite

* Titel „Verzehraufstellung vom … bis …“ – erster bis letzter Buchungstag (ein Tag: ohne „bis“).
* Empfängeradresse, Datum der Aufstellung.
* Tabelle **Datum | Menge × Artikel | Betrag**. Gleiche Artikel eines Tages stehen in einer Zeile, auch über mehrere
  Buchungen und Kassen hinweg. Glaspfand und Glasrückgabe sind eigene Zeilen. Nach jedem Tag die Tagessumme.
* Gesamtbetrag, danach „Offener Betrag: … Wir bitten um Ausgleich an unseren Kassenwart.“
* Bewusst nicht enthalten: das Wort „Rechnung“, Bon-Nummern, ein Hinweis zum Pfand.
* Bei vielen Zeilen wird die Tabelle enger gesetzt, damit möglichst eine Seite reicht.

## Datenquelle und Zuordnung

Gelesen werden die Verkäufe im PC-Manager mit Zahlart „auf Konto“ (`method === "account-charge"`, ohne Personal und
Helfer) – wie in `kc-sonderbuchungen.js`. Übungsbuchungen zählen nie. Die Beträge je Zeile kommen aus dem vorhandenen
Verkaufs-Kern (`KCSalesImportCore.bonZeilen`), es gibt keinen zweiten Rechenweg.

Zu welchem Konto ein Verkauf gehört, wird in dieser Reihenfolge bestimmt:

1. Konto steht am Verkauf selbst (`accountId` / `accountName`).
2. Kontobuchung der Kasse (`kcPostAccount` in `pos/app.js`: `accountId`, `transactionId`). Diese Buchungen liegen im
   Speicher der Kasse; der PC-Manager sieht sie, wenn Kasse und PC-Manager auf demselben Rechner laufen. Ein Storno
   folgt dem Konto der stornierten Buchung.
3. Die Tagesabschlüsse der Kasse nennen im Zeitraum genau ein Konto.
4. Es gibt überhaupt nur ein Kundenkonto.

Bleibt eine Buchung danach ohne eindeutiges Konto, wird nicht geraten: Sie fehlt in der Aufstellung, und im Fenster
steht rot, wie viele Buchungen über welchen Betrag nicht zugeordnet sind.

**Bekannte Grenze:** Die Kasse schreibt das Konto bisher nicht in den Verkauf, und der Verkaufs-Kern übernimmt es nicht.
Bei einem Konto (wie am Weihnachtsmarkt 2026) ist die Zuordnung eindeutig. Buchen künftig mehrere Konten an derselben
Kasse, braucht es den Folgeschritt „Konto am Verkauf mitführen“ (Kasse und `sales-import-core`).

## Prüfung gegen die Tagesabschlüsse

Die Summe wird je Kasse mit dem Kontoumsatz der Tagesabschlüsse (`accountBreakdown`) im selben Zeitraum verglichen.

| Anzeige | Bedeutung |
|---|---|
| grün „Geprüft“ | Summe und Tagesabschlüsse stimmen je Kasse auf den Cent überein. |
| rot „Abweichung“ | Beide Summen und der Unterschied werden genannt, je Kasse. |
| gelb „Nicht prüfbar“ | Für eine Kasse fehlt im Zeitraum der Tagesabschluss. Das gilt nie als „stimmt“. |

Buchungstag ist der Kalendertag in deutscher Ortszeit.

## Neue Felder am Kundenkonto

`addressName`, `addressExtra`, `addressStreet`, `addressZip`, `addressCity` (in `kcm_accounts`). Vorgabe für
`ACC-STADTMARKETING`: Stadtmarketing Werne, Konrad-Adenauer-Platz 1, 59368 Werne. Die Vorgabe füllt nur leere Felder;
eine geänderte oder geleerte Adresse bleibt erhalten. Die Kasse braucht diese Felder nicht.

## Was sich nicht ändert

Das Modul liest nur. Einzige Schreibstelle ist die Adresse am Konto, und nur auf Knopfdruck. Verkäufe, Abschlüsse,
Kontobuchungen und die Kasse bleiben unberührt. Keine neuen Abhängigkeiten, kein Netzzugriff.

## Tests

* `tests/verzehraufstellung.test.cjs` – Rechenweg und Druckseite für PC-Manager und Schulung (91 Prüfungen):
  Testfall Weihnachtsmarkt 2026, Konto `ACC-STADTMARKETING` → 271,00 € (Kasse 1: 243,50 €, Kasse 2: 27,50 €);
  Zusammenfassen je Tag, Pfandzeilen, Tagessummen, Übung/Bar/Personal/Storno, Abweichung, fehlender Abschluss,
  zwei Konten, schlanker Bon, kein „Rechnung“, keine Bon-Nummern, kein Pfand-Hinweis.
* `tests/verzehraufstellung-browser.test.cjs` – im echten PC-Manager und Schulungs-PC-Manager (40 Prüfungen): Knopf,
  Vorgaben, Prüfanzeige, Logo und Farbe, „Als PDF speichern“, genau eine A4-Seite je Variante, Adresse speichern.
* Testdaten `tests/fixtures/verzehraufstellung-wm2026.js` sind nachgestellt (gleiche Summen, keine echten Bons).
* Beide Tests laufen in `.github/workflows/kassen-marktbetrieb.yml`.

## Definition of Done

- [x] Knopf „Verzehraufstellung“ im PC-Manager und im Schulungs-PC-Manager
- [x] Auswahl Konto, Zeitraum (Vorgabe Veranstaltungszeitraum), Kopfbogen oder neutral
- [x] Seite mit Titel, Empfängeradresse, Tabelle, Tagessummen, Gesamtbetrag, Bitte um Ausgleich
- [x] Kein „Rechnung“, keine Bon-Nummern, kein Pfand-Hinweis
- [x] A4, eine Seite beim Testfall, „Als PDF speichern“
- [x] Prüfung gegen `accountBreakdown`, Abweichung und „nicht prüfbar“ sichtbar
- [x] Testfall 271,00 € (243,50 € + 27,50 €) automatisch geprüft
- [x] Mit den echten Buchungen des Weihnachtsmarkts 2026 gegengerechnet (15.12.2026): 271,00 €, geprüft, gleiche
      Zeilen wie die von Hand gebaute Vorlage
- [ ] Sichtprüfung am Stand-PC mit den echten Daten und Ausdruck durch den Kassenwart
