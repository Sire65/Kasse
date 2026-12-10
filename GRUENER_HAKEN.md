# Grüner Haken nach dem Verkauf (KC-KASSE-GRUENER-HAKEN)

Stand: 10.12.2026 · Build `0.31.3.6-r96-gruener-haken` · Wunsch des Betreibers

## Was es tut
Ist der Kassenton aus (Lautsprecher-Knopf 🔊 aus oder Lautstärke 0), fehlt am Stand die hörbare
Bestätigung. Dann erscheint nach jedem **gespeicherten** Verkauf kurz ein großer grüner Haken in der
Bildschirmmitte. Ist der Ton an, bleibt alles wie bisher (nur Kassenton, kein Haken).

- Der Haken kommt erst, nachdem der Bon dauerhaft gespeichert ist (gleiche Stelle wie der Kassenton).
- Er liegt über dem Meldungsfenster, fängt aber keine Berührung ab – man kann sofort weiterkassieren.
- Rein lokal am Tablet, keine Auswirkung auf Bon, Umsatz, Abschluss oder PC-Manager.

## Einstellen
Mehr → **✅ Grüner Haken** (der Knopf zeigt „an“ oder „aus“):
- **Haken EIN / Haken AUS**
- **Einblendezeit**: 0,5 · 1 · 1,5 · 2 · 3 · 5 Sekunden (Auswahl, kein Freitext)
- **Vorschau zeigen**

Vorgabe: Haken an, 1,5 Sekunden. Gespeichert je Tablet unter `kc_gruener_haken_v1`.

## Definition of Done
- Kasse und Schulungskasse gleich (Test vergleicht den Code-Block).
- Test `tests/gruener-haken.test.cjs` (Ton an/aus, Lautstärke 0, Einblendezeit, Ein/Aus, kaputter Speicher).
- Build erhöht, Rechner neu gebaut.
