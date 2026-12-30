# KC-KASSE-KORB-ZOOM

**Feature-ID:** KC-KASSE-KORB-ZOOM, KC-KORB-ZOOM-SCHRIFT · **Stand:** 30.12.2026 · Kasse `0.31.3.6-r199-korb-schrift`

## Anlass (Betreiber)
„Ich brauche eine Zoom-Funktion, z. B. ein Eselsohr unten rechts, um den Warenkorb über fast die gesamte Breite zu zoomen,
oder eine Lupe unten links vom Zahlbetrag. Dann muss auch ein Button sein für wieder normal.“ Konzept mit Bildern vorgelegt,
Platz A (Lupe) freigegeben.

## Lösung (`pos/kc-korb-zoom.js` 1.1.0, `pos/kc-korb-zoom.css` 1.1.0)
- **Lupe** links in der GESAMT-Zeile. Bei leerem Bon ist sie blass und gesperrt.
- **Zoom:** Der vorhandene Warenkorb wird fast so breit wie der Bildschirm, Tasten 1,35-fach, Schrift gut doppelt so groß
  (siehe r199), Artikelnamen ganz lesbar. Menge, ½, %, Löschen und Rabatt sind dieselben Tasten wie sonst. BAR, KONTO, RÜCKGELD und der Zeitbalken
  „Abschließen“ bleiben sichtbar. Artikel, Warengruppen und die Schalterreihe sind solange verdeckt.
- **Zurück:** dieselbe Taste, sie heißt dann **NORMAL**.
- **Von selbst zurück:** Bon leer oder verkauft, Warnfenster „Verkauf abschließen“, Rückgeld-Zählen, Zahlen-Seite,
  Reklamation, Sammelbestellung, geparkte Bons, Wechsel der Ansicht und jede Taste, die mit den verdeckten Artikeln arbeitet
  (Sonder, Pfand, Trinkgeld, Mehr).
- Nach dem Neuladen ist die Ansicht immer normal. Der Baustein schreibt nichts in den Bon und speichert nichts.

## r199: Schrift noch größer, Liste rollt (KC-KORB-ZOOM-SCHRIFT)
Betreiber 30.12.: „Die Schrift ist nur unwesentlich größer, die soll noch größer werden … nach rechts ist in der Zeile noch
Platz … und wenn mehr Artikel, dann scrollen.“
- **Größe nach Bildschirmbreite:** Artikelname vorher 19 px, jetzt 36 px bei 1280, 32 px bei 1024, 36 px bei 800 (Hochformat),
  46 px bei 1920. Menge und Preis fast genauso groß, Preis je Stück, Pfand und Rabatt gut 60 % davon.
- **Quer (ab 960 px):** weiter eine Zeile je Artikel, bei kurzen Angaben gleich hoch wie bisher.
- **Hochformat und kleine Bildschirme:** Name und Preis über die ganze Breite, darunter Angaben und Tasten.
- **Lange Zusätze** brechen um und werden nicht mehr mit „…“ abgeschnitten.
- **Mehr Artikel als Platz:** wischen oder am blauen Rollbalken rechts ziehen. GESAMT und die Tasten bleiben stehen, der letzte
  Artikel wird nicht vom Zeitbalken verdeckt.

## Mit behoben: Gesamtbetrag abgeschnitten
Im Hochformat (800×1280) schob der Hinweis „18+ Ausweis?“ den Gesamtbetrag aus der Zeile. Wird es eng, steht dort jetzt nur
„18+“, danach entfällt das Wort GESAMT (im Training bleibt der Hut), zuletzt wird der Betrag etwas kleiner.
Gemessen wird die echte Breite, keine feste Bildschirmgröße.

## Warum nicht die anderen Plätze
- Eselsohr unten rechts: verdeckt die Sekunden im Balken „Abschließen“ und liegt neben dem Papierkorb der letzten Zeile.
- Kopf des Warenkorbs: voll belegt, die Taste wäre zu klein.
- Die alte Vergrößerung in `app.js` (`kc-cart-expanded`) gehört zum früheren Aufbau, ordnet den ganzen Bildschirm um und ist
  im heutigen Aufbau abgeschaltet. Sie bleibt unverändert.

## Fertig, wenn
`node tests/kasse-korb-zoom.test.cjs` grün: Kasse und Schulungskasse in 1280×800, 1024×768, 800×1280 und 1024×600, dazu Linkshändig und
Schmal. Noch am Stand-Tablet ansehen (siehe `OFFENE_PUNKTE.md`).
