# Siebzehnte Prüfung – Kasse und PC-Manager (26.12.2026)

Geprüft wurde der Stand r188 (`0.31.3.6-r188-korb-zoom`). **Am Programm wurde nichts geändert**, die Funde sind offen.
Dieses Repo ist öffentlich: keine Namen, Schlüssel, Beträge oder Mitgliederdaten (Beträge unten sind erfundene Testwerte).

## Was geprüft wurde

Alles im Browser ohne Netz, mit zufällig zusammengestellten Bons. Beträge wurden unabhängig mitgerechnet und mit Bon und Abschluss verglichen.

| Bereich | Umfang | Ergebnis |
|---|---|---|
| Barverkauf mit Rabatt, Pfand, Rückgeld, teils aus dem Zoom | 360 Bons | Bon, Anzeige und Abschluss gleich; keine doppelte Bonnummer; nach dem Neuladen alles da |
| Storno, Parken und Holen, halbe Portion, Löschen, Menge zurücknehmen | 140 Vorgänge, quer und hochkant | richtig; zweites Storno desselben Bons wird abgelehnt |
| Personal, Helfer, Konto, bar, Gutschein (verkaufen, ganz, teilweise, zwei auf einem Bon, stornieren) | 180 gemischte Vorgänge, 37 davon danach storniert | alle Summen und jedes Restguthaben richtig; Personal mit Gutscheinzeile wird abgelehnt |
| Weg Kasse → PC-Manager (volle und gekürzte Bons, Abschluss) | dieselben 180 Vorgänge | Umsatz, Personal, Helfer und Kassensoll gleich; Ausnahme Fund 1 |
| PC-Manager, alle Schaltflächen der Navigation | 45 | keine Skriptfehler, keine leeren oder kaputten Seiten |
| Warenkorb-Zoom (r188) | 1280×800, 1024×768, 800×1280 | Tasten auch in der letzten Zeile erreichbar; schließt nach Verkauf, Parken und Löschen |
| Kasse in zwei Fenstern | 1 | zweites Fenster gesperrt |

Dazu 14 vorhandene Tests zu Gutschein, Geldweg, Abschluss und PC-Manager: alle grün.

## Funde (offen)

| Nr. | Wo | Fund | Vorschlag |
|---|---|---|---|
| 1 | PC-Manager, Kasten „So setzt sich der Gesamtumsatz zusammen“ | „davon … mit Gutschein bezahlt“ zählt nur Teilzahlungen. Bons, die **ganz** mit Gutschein bezahlt sind (Zahlart `voucher`), fehlen. Im Test standen 32,80 € statt 120,00 €; gibt es nur ganz bezahlte Bons, fehlt die Angabe völlig. Der Gesamtumsatz und der Abschluss der Kasse stimmen | Bons mit Zahlart `voucher` in der Angabe mitzählen (`bonZeilen`/`zusammensetzung` im `sales-import-core` bzw. `renderUmsatzZusammensetzung`), Storno mit Minus; dazu ein Dauertest |
| 2 | Kasse, Hochformat ohne Zoom | Bei sehr langen Namen eines Zusatzes überdecken sich zwei kleine Textzeilen im Warenkorb. Mit den vorhandenen Zusätzen tritt es nicht auf, der Preis bleibt lesbar | Zeilen umbrechen lassen; nicht eilig |

## Nicht geprüft

- Echte Geräte am Stand (Tablets, Bondrucker, Fernseher), echtes Netz, echte Vereinsdatenbank.
- TSE über Cloud (Schalter ist aus).
- Einlösen eines Gutscheins an einer zweiten Kasse nur über den vorhandenen Test, nicht mit zwei Geräten.
- PC-Manager: Seiten wurden geöffnet, nicht jede Funktion darin bedient.
- Die Zufallsprüfungen liegen nicht als Dauertest im Repo.
