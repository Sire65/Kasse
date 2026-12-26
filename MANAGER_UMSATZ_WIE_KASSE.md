# PC-Manager: Gesamtumsatz wie die Kasse (KC-MANAGER-UMSATZ-WIE-KASSE, KICC-F-119, 12.12.2026)

Anlass: Weihnachtsmarkt 2026, Stand 12.12. abends. PC-Manager „Gesamtumsatz“ **16.263,35 €**, Club-App
„Umsatz laut Kasse“ **22.891,35 €** – Differenz genau **6.628,00 €** (= 3.314 × 2 € Pfand).
Wunsch Betreiber: „dass beides gleich ist, aber man versteht, wie sich die Beträge zusammensetzen“.

## Ursache

An der Kasse (Pfandregel „automatisch“) steht das Glas-/Feuerzangenpfand **nicht als eigene Bonzeile**, sondern am
Getränk (`deposits`); der Bonzeilenbetrag `lineTotal` enthält Pfand und Zusatz (z. B. Schuss Rum).
Der Sales-Import-Core (bis 0.3.0) übernahm aber nur `id, name, qty, price` – Pfand und Zeilenbetrag fielen weg
(Verstoß gegen SALEIMP-003 „Summen vollständig erhalten“). Der PC-Manager rechnete deshalb Preis × Menge **ohne**
ausgegebenes Pfand, zog die Pfandrückgaben (negative Zeilen) aber ab. Daher auch „Pfand −50 %“ im Kreisdiagramm.

Die Club-App nimmt `totalSales` aus den Tagesabschlüssen (Summe der Bonbeträge ohne Personal/Helfer) – das ist richtig.

## Änderung

- **Sales-Import-Core 0.4.0:** je Bonzeile bleiben `betrag` (Zeilenbetrag laut Kasse) und `pfand` (Pfand je Stück)
  erhalten, je Vorgang das Kennzeichen `betraege`. Neu `bonZeilen(tx)` und `zusammensetzung(zeilen)`:
  Pfand am Getränk wird eine eigene Zeile „Pfand ausgegeben“ (Warengruppe Pfand); Gutschein-Einlösung zählt wie im
  Tagesabschluss zum Umsatz; weicht die Zeilensumme vom Bonbetrag ab (schlanker Bon > 7,5 KB ohne Einzelbeträge),
  steht der Rest sichtbar als „Nicht aufgeschlüsselt“ da – nie stillschweigend.
- **Altbestand:** schon gespeicherte Vorgänge ohne Beträge werden beim nächsten Abholen („Jetzt holen“ bzw. Öffnen
  des PC-Managers) einmal durch dieselben Vorgänge mit Beträgen ersetzt (gleiche Kennung, nie doppelt). Statuszeile:
  „… N mit Pfand ergänzt“. Bis dahin zeigt der Kasten einen Hinweis.
- **Dashboard (Übersicht):** Gesamtumsatz, Ø Bon, Umsatz nach Kasse/Warengruppe/Stunde/Bediener, Auswertungstabelle
  und Export rechnen mit dem Kassenbetrag. Neuer Kasten **„So setzt sich der Gesamtumsatz zusammen“**:
  Speisen und Getränke + Pfand ausgegeben − Pfand zurückgezahlt (− Rabatte, ± nicht aufgeschlüsselt) = Gesamtumsatz.
- **Umsatz- und Kundenanalyse** (Sales-Inventory-Analysis-Core 0.1.2) rechnet gleich; Top-Artikel und Mengen
  weiterhin ohne Pfand; Bestandsrechnung unverändert.
- Gleiches in `schulung/`.
- **r189 (Sales-Import-Core 0.5.10):** „davon … mit Gutschein bezahlt“ zählt Teilzahlungen und ganz mit Gutschein bezahlte Bons.

Unverändert: Pfandrückgaben-Kachel (zählt nur Rückgaben), Trinkgeld (kein Umsatz), Personal/Helfer (kein Umsatz).

## Hinweis Bonanzahl

„Verkäufe“ im PC-Manager zählt Bonnummern je Kasse; die Club-App die `transactionCount` der Abschlüsse plus Live-
Buchungen. Beide können um Stornos/reine Rückgabebons voneinander abweichen – das betrifft nicht den Umsatz.

## Tests

- `tests/manager-umsatz-wie-kasse.test.cjs` (Core, ohne Browser)
- `tests/manager-umsatz-wie-kasse-browser.test.cjs` (PC-Manager und Schulungs-PC-Manager)
- `tests/sales-import-core.test.cjs` angepasst (`betrag` bleibt erhalten)
- `tests/manager-verkaeufe-abholen.test.cjs` angepasst: Gesamtumsatz = Bonbeträge **mit** Pfand (vorher bewusst ohne)
