# r207: Artikel suchen mit Name oder Nummer

Feature-ID: **KC-KASSE-ARTIKELSUCHE** · Programmstand r207 (`0.31.3.6-r207-artikelsuche`) · Entscheidung Betreiber 01.01.2027: Live-Suche bauen, für jede Kasse nutzbar

## Was sich ändert

- **Taste SUCHE (Lupe):** Sie steht am Ende der Warengruppen. Darunter öffnet sich eine eigene Tastatur mit Buchstaben und Ziffern. Kacheln, Warenkorb, GESAMT, BAR und KONTO bleiben frei.
- **Live:** Mit jedem Zeichen bleiben nur passende Kacheln, über alle Warengruppen. Antippen bucht wie immer (Pfand, Varianten, Mengenfenster, Ausverkauft).
- **Wortteile:** „smo mar“ und „mar smo“ finden beide „Smoothie Maracuja“.
- **Nachsichtig:** Umlaute, Großschreibung und gleich klingende Schreibweisen zählen nicht („gluh“, „marakuja“). Gibt es sonst keinen Treffer, sind ab 4 Buchstaben ein Tippfehler und ab 8 Buchstaben zwei erlaubt.
- **Nummer:** 01103, 1103 oder kurz 101 für 01001.
- **Reihenfolge:** genaue Nummer, dann Name beginnt so, dann Wort beginnt so, dann Rest. Innerhalb davon stehen die meistverkauften Artikel vorn.
- **Nächster Artikel:** Nach dem Antippen bleiben die Treffer stehen, mehrmals tippen zählt hoch. Der nächste Buchstabe beginnt eine neue Suche. Würden die Kacheln sofort wechseln, träfe ein schneller zweiter Tipp einen fremden Artikel.
- **Schließen:** FERTIG oder Kassieren. Ein Scanner bucht auch bei offener Suche.

Die Suche kennt nur den Artikelstamm der jeweiligen Kasse, nichts ist fest eingetragen. Regeln und Bedienung stehen in `pos/kc-artikel-suche.js`. Schulung und Rechner haben sie auch.

## Grenzen

- Während der Suche liegt die Tastatur über RÜCKGELD, SONDER, PFAND und MEHR. FERTIG gibt sie frei.
- Hochkant sind die Buchstabentasten schmal (etwa 35 px breit, dafür 73 px hoch).

## Prüfung

`tests/r207-artikelsuche.test.cjs` mit 80 Probeartikeln (quer, kleines Tablet, hochkant; Kasse und Schulung).

## Am Stand prüfen

1. SUCHE antippen, „glu“ tippen, Kachel antippen: Der Artikel steht im Bon, BAR ist erreichbar.
2. Auf dem Tablet hochkant ein Wort tippen: Treffen die Finger die Tasten sicher?
