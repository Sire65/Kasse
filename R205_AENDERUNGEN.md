# r205: Gutscheinverkauf und Wechselgeld einzeln gebucht (H7)

Feature-ID: **KC-KASSE-EINZELBUCHUNG** · Programmstand r205 (`0.31.3.6-r205-einzelbuchung`) · Entscheidung Betreiber 31.12.2026

## Was sich ändert

- **Kaufbeleg:** Zu jedem verkauften Gutschein druckt die Kasse einen eigenen Beleg für den Kunden, auf einer eigenen Seite im selben Druck. Ohne QR-Code und mit dem Hinweis „Dieser Beleg ist kein Gutschein“. Nachdruck: MEHR → Gutschein → Übersicht → „Beleg nachdrucken“ (trägt „KOPIE“).
- **Einzelne Vorgänge:** Gutscheinverkauf, Gutschein-Storno und jede Wechselgeld-Einlage gehen einzeln an den Kassen-PC, auf demselben sicheren Weg wie Trinkgeld und Entnahmen. Ohne Verbindung warten sie in der vorhandenen Warteschlange.
- **Tagesabschluss:** Er nennt zusätzlich die Anzahl der Vorgänge (`einzelBuchungen`). Kennungen hätten den Abschluss-QR-Code zu groß gemacht; die Zuordnung läuft wie bei Trinkgeld und Entnahmen über die Uhrzeit.
- **Finanzamt-Export (Kern 1.6.0):** Jeder Vorgang ist ein eigener Beleg. Anzahl und Summe werden mit dem Abschluss verglichen, eine Abweichung ist der Fehler `EINZELBUCHUNG-ABWEICHUNG`.

Umsatz, Kundenzahl, Bonnummern und Kassen-Soll ändern sich nicht. Die vorhandenen Listen bleiben die einzige Quelle.

## Was offen bleibt

- **Steuerberater:** Sind die Gutscheine Mehrzweckgutscheine? Wie wird eingelegtes Wechselgeld eingeordnet? Bis dahin stehen Gutscheine als `MehrzweckgutscheinKauf` (Schlüssel 5) und Einlagen als `Anfangsbestand` bzw. `Einzahlung` (Schlüssel 7) im Export, mit dem Befund `EINORDNUNG-OFFEN`.
- Der Kunde bekommt beim **Storno** eines Gutscheins noch keinen eigenen Beleg.

## Grenzen

- Ältere Abschlüsse bleiben unverändert und behalten den Befund `NUR-ALS-SUMME`. Beim ersten Start meldet die Kasse nur Vorgänge nach dem letzten Abschluss.
- Die einzelnen Vorgänge liegen nur am Stand-PC. Zu Hause meldet der Export deshalb die Abweichung, wie bei fehlenden Bons.
- Kasse und PC-Manager brauchen beide r205. Ein älterer PC-Manager übergeht die neuen Meldungen.
- Übungs-Gutscheine und geübtes Wechselgeld werden nie gemeldet; die Schulungskasse sendet nichts.
- TSE: Signaturen nur mit Nachbau geprüft. Einlagen gehen ohne Vorgangsdaten an den Dienst, solange die Einordnung offen ist.

## Prüfung

`tests/r205-einzelbuchung.test.cjs` (Export-Kern, Kasse und Schulung im Browser).

## Am Stand prüfen

1. Gutschein verkaufen: Es kommen zwei Zettel, Gutschein und Beleg. Der Drucker schneidet dazwischen.
2. Wechselgeld einbuchen, Tagesabschluss machen, am Stand-PC „Finanzamt-Export“ → „Daten prüfen“: keine Meldung „passen nicht zum Tagesabschluss“.
