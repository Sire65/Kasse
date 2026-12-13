# Kasse: keine ausverkauften Artikel in „Favoriten“ (KC-KASSE-FAVORITEN-OHNE-AUSVERKAUFT, KICC-F-121, 13.12.2026)

Anlass: Betreiber – „dass in Favoriten keine Artikel erscheinen die ausverkauft sind“.

## Vorher

Ein als ausverkauft markierter Artikel (Info-Fenster → „Als ausverkauft markieren“, oder von einer anderen Kasse/dem
Manager gemeldet) blieb im Reiter „Favoriten“ und in der Favoritenleiste stehen – mit rotem Kreuz, buchen ging nicht.
Er nahm dort nur Platz weg, und der Zähler am Reiter zählte ihn mit.

## Jetzt

- `istFavorit(p)` in `pos/app.js` (und `schulung/pos/app.js`) gibt für ausverkaufte Artikel `false` zurück. Grundlage ist
  `KCAusverkauftSammel.istAusverkauft` aus `kc-ausverkauft.js` – also auch Artikel, die über ihre Grundlage gesperrt sind
  (Glühwein rot → Feuerzangenbowle) und Kombis mit einer ausverkauften Zutat.
- Gilt für feste Favoriten, im PC-Manager angehakte Favoriten und automatische Favoriten gleichermaßen.
- Reiter „Favoriten“, Zähler am Reiter und Favoritenleiste (Zwei-Spalten-Ansicht) werden beim Sperren/Freigeben sofort neu
  gezeichnet (`neuZeichnen()` in `kc-ausverkauft.js`; vorher nur die Kacheln) – auch wenn die Meldung von einer anderen
  Kasse kommt.
- In der eigenen Warengruppe bleibt der Artikel mit „AUSVERKAUFT“-Kreuz sichtbar, damit er dort wieder freigegeben werden
  kann. Nach „Wieder verfügbar machen“ steht er sofort wieder in den Favoriten.

Unverändert: Sperre aller Verkaufswege, rotes Kreuz, Verteilung an andere Kassen, automatische Favoritenzählung.

Build: `app.js?build=0.31.3.6-r100-favoriten-ohne-ausverkauft`, `kc-ausverkauft.js?build=1.0.3` (Kasse, Schulungskasse,
Rechner; Service-Worker-Listen mit – neuer Cache-Name über die Prüfsumme, kein Mischstand).

## Test

`tests/kasse-favoriten-ohne-ausverkauft.test.cjs` (Kasse und Schulungskasse, echtes Sperren/Freigeben im Browser,
Gegenprobe: ohne die Änderung 6 Fehler). In CI: `kassen-marktbetrieb.yml`.

## Definition of Done

- [x] Ausverkaufte Artikel nicht im Reiter „Favoriten“, nicht in der Favoritenleiste, nicht im Zähler
- [x] Abgeleitete Sperren (Feuerzangenbowle, Kombis) wirken mit
- [x] Freigabe bringt sie sofort zurück
- [x] Bestehende Tests (Auto-Favoriten, Scroll, Build-Kennung) grün
