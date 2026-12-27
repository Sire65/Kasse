# Übergabe-Nummer für Wechselgeld (r193, 27.12.2026)

Feature-ID: **KC-WECHSELGELD-UEBERGABE-NR** · Kern: `shared/kc-wechselgeld-nummer.js` · Dauertest: `tests/uebergabe-nummer.test.cjs`

Jede Geldübergabe hat eine eindeutige Kennung. Daraus wird eine vierstellige Übergabe-Nummer gerechnet. Sie steht im Money Butler und auf dem
Übergabeprotokoll, im PC-Manager (Anzeige, QR-Beleg, Liste der Bargeldbewegungen), in den Meldungen der Kasse und im Kurzcode.

| | Aufbau | Beispiel |
|---|---|---|
| Kurzcode neu | Art – Kasse – Betrag in Cent – Übergabe-Nummer – Prüfziffer | `2-1-060000-4831-7` |
| Kurzcode alt (bis r192) | Art – Kasse – Betrag in Cent – Prüfziffer | wird weiter angenommen |

## Regeln an der Kasse

- Gleiche Kasse, gleicher Tag, gleicher Vorgang, gleicher Betrag und **gleiche Nummer**: dieselbe Übergabe. Sie zählt einmal, egal auf welchem Weg und in welcher Reihenfolge. Keine Rückfrage.
- Gleicher Betrag, aber **andere Nummer**: weiteres Geld, wird gebucht. Keine Rückfrage.
- Alter Kurzcode ohne Nummer: Rückfrage „Ist das dasselbe Geld?“ wie seit r192.
- Die neue Prüfziffer erkennt jede einzelne falsch getippte Ziffer.

## Money Butler (KC-WECHSELGELD-EINE-KENNUNG)

Wie im PC-Manager: „Übergabe vorbereiten“ behält die Kennung, bis die Eingabe geändert wird. Für weiteres Geld gibt es den Knopf „Gleicher Betrag, aber weiteres Geld“.

## Grenzen

- Vier Ziffern: Bei zwei verschiedenen Übergaben mit gleichem Betrag, Tag und Kasse kann zufällig dieselbe Nummer entstehen (1 zu 10.000), wenn eine per Kurzcode und die andere vollständig eingelesen wird. Die Kasse lehnt die zweite dann ab und sagt es. Abhilfe: „weiteres Geld“ drücken.
- Kurzcodes mit Nummer brauchen an der Kasse mindestens r193. Eine ältere Kasse meldet „Format“ und bucht nichts.
- Nach dem Neuladen von PC-Manager oder Money Butler beginnt eine neue Übergabe, auch bei gleicher Eingabe.
- Nicht geprüft: echte Tablets, Drucker und Scanner am Stand.
