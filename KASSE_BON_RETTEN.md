# Offener Bon übersteht das Neuladen (r195, 27.12.2026)

Feature-ID: **KC-KASSE-BON-RETTEN** · `pos/kc-bon-retten.js` 1.0.0 · Dauertest: `tests/bon-retten.test.cjs`

Wird die Kasse neu geladen, während Artikel im Bon liegen (Absturz, Akku leer, versehentlich gewischt), kommt der Bon beim Start zurück.
Oben steht „Offener Bon von … Uhr ist wieder da – bitte prüfen“. Zurück kommen Artikel, Mengen, Preise und Rabatt.

## Regeln

- **Nie doppelt kassieren:** Vor dem Speichern merkt sich die Kasse die Kennung der Buchung am offenen Bon. Ist sie beim Start im
  Umsatzspeicher, war der Bon kassiert und wird verworfen. Lässt sich der Umsatzspeicher nicht lesen, kommt kein Bon zurück.
- Nur derselbe Tag und dieselbe Kasse. Übung und echte Kasse sind getrennt.
- „Gegeben“ kommt nicht zurück, das Geld wird neu eingegeben.
- Ein verworfener Bon bleibt verworfen.

- Seit r201 (1.1.0): Ein Bon gilt auch dann als kassiert, wenn eine Buchung mit demselben Bon-Beginn im Umsatzspeicher steht. „Hier
  weiterarbeiten“ in einem gesperrten Fenster nimmt dessen Bon mit, wenn das andere ihn nicht hat (`KASSE_FENSTER_PARKEN.md`).

## Grenzen

- Ist der Speicher des Tablets voll, geht der offene Bon beim Neuladen wie bisher verloren.
- Über http ohne Kassen-PC lädt die Seite weiterhin nicht (`OFFENE_PUNKTE.md`, Abschnitt 6: Tablets anlassen, nicht neu laden).
- Nicht geprüft: echte Tablets.
