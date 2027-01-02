# r209: Programmstand ohne PIN sichtbar

Feature-ID: **KC-STAND-SICHTBAR** · Programmstand r209 (`0.31.3.6-r209-standanzeige`) · Anlass: Betreiber 02.01.2027, „Woran erkenne ich die neueste Version“

## Was sich ändert

- **Startbild** („Kasse im Vollbild starten“): unten steht „Stand r209“.
- **Ziffernblock** („Kasse entsperren“, „PIN für diese Kasse festlegen“): „Stand r209“ unter der grünen Taste. Als App vom Startbildschirm gibt es kein Startbild, dort ist das die erste Anzeige.
- **Sperrseite der Schulung:** „Stand r209“ ganz unten.
- Ist die Kennung nicht lesbar, steht „Stand unbekannt“ da.

Vorher war die Versionsangabe in der Kopfzeile der neuen Ansicht ausgeblendet.

## Woher die Angabe kommt

Kasse: Kennung des tatsächlich geladenen Programms (`kcStandKurz` in `pos/app.js`), nicht die neueste im Internet. Ein Tablet mit altem Stand zeigt also seinen alten Stand. Sperrseite: `tools/stand-setzen.cjs` trägt den Stand ein, mit dem sie ausgeliefert wird.

Tablets vor r209 zeigen noch nichts an: **Fehlt die Angabe, ist das Tablet älter als r209.**

## Prüfung

`tests/versionsstand.test.cjs` (Kasse quer, hochkant, Handy; Schulung) und `tests/schulung-sperre.test.cjs`.

## Am Tablet prüfen

1. Kasse öffnen: „Stand r209“ steht auf dem Startbild oder unter dem Ziffernblock.
