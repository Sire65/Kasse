# Kurzkonzepte H7 und M19 (r196, 27.12.2026)

Status 28.12.2026: **M19 ist gebaut (r197, `R197_AENDERUNGEN.md`).** **H7 ist gebaut (r205, `R205_AENDERUNGEN.md`)**, Betreiber 31.12.2026: vor der Antwort des Steuerberaters bauen, die Einordnung bleibt sichtbar offen.

## H7: Gutscheinverkauf und Wechselgeld-Einlage als eigene Buchung

**Heute:** Beides steht nur als Summe im Tagesabschluss. Im Finanzamt-Export fehlen die einzelnen Vorgänge (Befund `NUR-ALS-SUMME`).

**Vorschlag**
- Die vorhandenen Listen (Gutscheine, Wechselgeld) bleiben die Quelle. Es entsteht keine zweite Buchung mit eigenem Betrag.
- Beim Ausstellen, Stornieren und Einbuchen meldet die Kasse den Vorgang einzeln an den PC-Manager, auf demselben Weg wie Entnahmen und Trinkgeld.
- Der Tagesabschluss nennt die Kennungen. Der Export stellt jeden Vorgang als eigenen Beleg dar; die Summe muss zum Abschluss passen, sonst gibt es einen Befund.
- Kein Umsatz und keine Bonnummer: Verkaufszahlen, Kundenzahl und Kassen-Soll ändern sich nicht.
- Ist die TSE eingeschaltet, werden die Vorgänge wie Entnahmen signiert.
- Ältere Abschlüsse bleiben, wie sie sind, und behalten den Befund.

**Zu klären**
1. Steuerberater: Sind die Gutscheine Mehrzweckgutscheine (so rechnet der Export die Einlösung heute)? Welche Art bekommt die Wechselgeld-Einlage?
2. Betreiber: Soll der Kunde beim Gutscheinkauf einen Beleg bekommen? → Ja, immer (31.12.2026).

**Abweichung vom Vorschlag:** Der Abschluss nennt die Anzahl statt der Kennungen, sonst wird der Abschluss-QR-Code zu groß.

## M19: Lückenlose Protokolle

**Vor r197:** Das Verwaltungsprotokoll der Kasse behält die letzten 2.000 Einträge, das Änderungsprotokoll 5.000, der Audit-Core 10.000.
Ältere fallen ohne Hinweis weg. Fehlende oder geänderte Einträge sind nicht erkennbar.

**Vorschlag**
- Der vorhandene Audit-Core wird erweitert, kein zweites Protokoll. Jeder Eintrag bekommt eine fortlaufende Nummer je Gerät und eine Prüfsumme über den Eintrag und seinen Vorgänger.
- Die Einträge ziehen vom kleinen Speicher (localStorage) in die IndexedDB. Die bisherigen kommen als „vor der Nummerierung“ mit.
- Gelöscht wird erst, wenn der PC-Manager den Eintrag bestätigt hat. Ein Schnitt hinterlässt einen Eintrag „Nummern … bis … ausgelagert“.
- Der PC-Manager zeigt je Gerät: lückenlos, Lücke (welche Nummern) oder unbekannt. Unbekannt gilt nie als in Ordnung.
- Kein Verkauf wartet auf das Protokoll. PINs und Passwörter kommen wie bisher nicht hinein.

**Grenze:** Wer vollen Zugriff auf das Gerät hat, kann alles löschen. Erkennbar wird das nur, wenn der PC-Manager die Einträge schon hatte.

**Entschieden (Betreiber, 28.12.2026)**
3. Aufbewahrung: noch offen. Bis zur Entscheidung löscht weder die Kasse noch der PC-Manager etwas. Der Vorschlag „auslagern und löschen“
   ist deshalb nicht gebaut.
4. Bediener: nur eine Kennung, kein Name.

## Reihenfolge

M19 und H7 sind gebaut. Offen ist Frage 1 (Steuerberater).
