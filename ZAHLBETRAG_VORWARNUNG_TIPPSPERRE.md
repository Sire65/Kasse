# Kasse: großer Zahlbetrag, Vorwarnung, Tippsperre am Erinnerungsfenster

Stand: 06.12.2026 · Build `0.31.3.6-r88-zahlbetrag-vorwarnung` · Wunsch Hansi

## Ausgangslage (Wunsch)

1. „In der Kasse gibt es den Bezahl-Button, wo der Zahlbetrag neben dem QR-Code angezeigt wird. Der Zahlbetrag
   muss dort größer erscheinen. So maximal wie möglich, damit der Button selbst nicht größer wird.“
2. „Es blendet sich ein Erinnerungsfenster ein, wenn der Warenkorb noch nicht bezahlt wurde. Das Fenster kann ich
   antippen, damit es verschwindet. Dabei kann man scheinbar dahinterliegende Artikel aus Versehen antippen und
   die landen im Warenkorb. Das darf nicht passieren.“
3. „Lass den Bezahl-Button 5 Sekunden lang auf- und abschwellen, bevor das rote Fenster erscheint.“

## Befund

| Punkt | Befund |
|---|---|
| Zahlbetrag | Der BAR-Knopf zeigte „BAR 16,50 €“ einzeilig in fester Größe (22 px, auf niedrigen Bildschirmen 18 px, beim Minus-Bon 13–15 px). Die Fläche neben dem QR-Code war zu etwa einem Viertel genutzt. |
| Durchtippen | **Ursache gefunden und nachgestellt.** Das Fenster schloss sich schon beim *Aufsetzen* des Fingers (`pointerdown`). Der Rest derselben Berührung (`pointerup` → `click`, auf dem iPad zusätzlich nachgereichte Maus-/Klick-Ereignisse) traf dann die jetzt freie Artikelkachel – und Kacheln buchen per `click`. Im Test landeten mit dem alten Stand bei einem Fingertipp **2 Artikel** ungewollt im Bon (einer beim Tipp genau beim Erscheinen, einer beim Wegtippen). Dasselbe Problem hatte der Bildschirmschoner schon einmal (`app.js`, `wakeTouch`) – dort gelöst, hier nicht. |
| Vorwarnung | Gab es nicht: das rote Fenster kam ohne Vorankündigung, nur der Zeitbalken über dem Bon (oft vom Mengenfenster verdeckt) zählte herunter. |

## Konzept und Umsetzung

### KC-ZAHLBETRAG-GROSS (`kc-oberflaechen-anwenden.js` 0.9.20 / `.css` 0.9.27)

- Neben dem QR-Code steht oben klein **BAR** bzw. **AUSZAHLUNG**, darunter der **Betrag so groß wie möglich**.
- Die Größe wird aus der tatsächlich freien Fläche (Knopf minus QR-Code minus Laufpfeil) berechnet – Breite und
  Höhe begrenzen, 16…72 px. Neu gerechnet wird bei jeder Bonänderung und wenn sich die Knopfgröße ändert
  (Drehen, Minus-Bon mit BEHALTEN, Fenstergröße).
- **Der Knopf wird nicht größer**: gemessen wird nur, Knopf/QR-Code/Nachbarn behalten exakt ihre Maße
  (im Test mit und ohne neue Anzeige verglichen).
- Ergebnis (Beispiele): 1024×768 von 22 px auf 54 px, 1180×820 auf 62 px, Hochformat 768×1024 auf 35 px,
  Minus-Bon 1024×768 von 15 px auf 27 px.
- Rückfall: ohne Messmöglichkeit bleibt die bisherige einzeilige Anzeige (`data-kc-betrag` bleibt erhalten).

### KC-ABSCHLUSS-VORWARNUNG (`kc-abschluss-erinnerung.js` 1.2.0 / `.css` 1.1.0)

- In den **letzten 5 Sekunden** vor dem roten Fenster **schwillt der BAR-Knopf auf und ab** (ca. 1×/s) mit gelbem
  Leuchtring.
- Sicherheitsdetail: der Knopf schwillt **nur nach innen** (≤ 100 %), nur der Leuchtring geht nach außen. Die
  Tippfläche wird also nie größer – ein Tipp auf KONTO oder BEHALTEN daneben kann nie versehentlich BAR auslösen.
- Jeder Tipp setzt die Zeit wie bisher zurück und beendet das Pulsieren. Erscheint das rote Fenster, hört das
  Pulsieren auf. Ist die eingestellte Zeit kürzer als 5 s (nicht wählbar, Stufen 15–90 s), pulsiert er entsprechend
  kürzer.

### KC-ALARM-TIPPSPERRE (`kc-abschluss-erinnerung.js` 1.2.0)

- Das Fenster schließt erst, wenn die Berührung **auf dem Fenster zu Ende** ist (Klick auf dem Fenster; falls der
  Browser keinen Klick nachliefert, 0,25 s nach dem Loslassen).
- Danach **Nachlauf-Sperre 0,4 s**: alle Tipp-Ereignisse außerhalb werden verschluckt, bevor die Kasse sie sieht.
- **Mindest-Anzeigezeit 0,7 s**: wer genau in dem Moment tippt, in dem das Fenster erscheint, wollte einen Artikel
  tippen – dieser Tipp wird verschluckt und schließt das Fenster *nicht* unbemerkt.
- Alle Tipp-Ereignisse auf dem Fenster bleiben beim Fenster.
- Unverändert: jeder Abschluss (Bar, Rückgeld, Konto …) und Bon verwerfen lassen das Fenster von selbst
  verschwinden; Einstellungen im MENÜ und im PC-Manager wirken wie bisher.

## Nicht verändert

Verkaufsablauf, Buchungslogik, QR-Code (Größe, Inhalt, Lesbarkeit), Zahlen-Seite, Trainings-Ebene, Zeitbalken,
Ton, Einstellungen. `app.js` ist inhaltlich unverändert (nur Buildkennung).

## Definition of Done

- [x] Betrag im BAR-Knopf füllt die freie Fläche; Knopfmaße unverändert; QR-Code bleibt innen und quadratisch;
      Betrag ragt nicht in den QR-Code – normaler, großer (220 €) und Minus-Bon, 5 Bildschirmgrößen, Kasse + Schulung.
- [x] BAR pulsiert genau in den letzten 5 s, nicht vorher; Tippfläche nie größer als der Knopf.
- [x] Fenster wegtippen per Finger und Maus bucht nichts; Tipp beim Erscheinen schließt nicht und bucht nichts;
      danach bucht ein Artikeltipp normal.
- [x] Gegenprobe: mit dem alten Stand schlägt der Test an (1 → 3 Artikel per Finger).
- [x] Schulung identisch zur Kasse; Rechner neu gebaut (`tools/rechner-bauen.cjs --pruefen`).
- [x] Buildkennungen in Seite und Offline-Speicher gleichzeitig erhöht (atomares Update).

Test: `node tests/zahlbetrag-vorwarnung-tippsperre.test.cjs`

## Am Stand prüfen (iPad)

1. Artikel tippen, Betrag im BAR-Knopf groß lesbar? QR-Code am Kundenhandy scannbar?
2. Erinnerung z. B. auf 15 s stellen (MENÜ → ⏱), nichts tippen: ab 10 s schwillt BAR, bei 15 s rotes Fenster.
3. Fenster mehrmals auf einer Artikelkachel wegtippen: Bon darf sich nicht ändern.
