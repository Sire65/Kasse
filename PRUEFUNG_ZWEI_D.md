# Zweite Prüfung, Paket 4 „Geld und Belege“ (r128, 19.12.2026) – KC-PRUEFUNG-ZWEI

Fortsetzung von `PRUEFUNG_ZWEI_C.md`. Tests: `node tests/gutschein-alle-kassen.test.cjs`, `node tests/nachreichen-ohne-stau.test.cjs`,
`node tests/steuersatz-pfand-kombi.test.cjs`.

| Befund | Jetzt |
|---|---|
| Gutscheine ließen sich nur an der Kasse einlösen, die sie ausgestellt hat (KC-GUTSCHEIN-ALLE-KASSEN) | Unbekannter Code: die Kasse fragt den Kassen-PC (über den eigenen Kassen-Companion, sonst direkt) nach Stand und Restwert und löst dann ein. Einlösungen aller Kassen werden im PC-Manager **zusammengeführt** (jede mit eigener Kennung), nicht mehr überschrieben. Ist der Kassen-PC nicht erreichbar, sagt die Kasse das klar („an der Kasse einlösen, an der er gekauft wurde, oder gleich noch einmal“). Wurde ein Gutschein offline an zwei Kassen gleichzeitig eingelöst, zeigt der PC-Manager ihn als „Überzogen“ (eigene Kachel und Filter) statt das still zu glätten. Storno nur an der ausstellenden Kasse und nur, wenn er nirgends eingelöst wurde. Übungsgutscheine werden nie gemeldet. |
| Gutschein-Einlösungen trugen oft keine Kassennummer | Kassennummer kommt aus den Kasseneinstellungen (Ersatz: Verbindungsdaten) |
| Eine vom Kassen-PC abgelehnte Buchung hielt alle späteren auf (KC-NACHREICHEN-OHNE-STAU) | abgelehnte Buchung rückt ans Ende; nach 5 Ablehnungen kommt sie in eine Problemliste. Nichts wird gelöscht; die Statuszeile nennt die Anzahl, alle 30 Minuten neuer Versuch; Feierabend und Startklar zählen sie mit. Keine Antwort (Netz weg, Fehlerseite) zählt weiter als „nicht erreichbar“, nicht als Ablehnung. |
| Zu große Buchung: der Kassen-Companion brach die Verbindung ab | nimmt bis 192 KB an, darüber ehrliche Antwort „zu groß“ (413) |
| Gutscheinliste ging jede Minute komplett raus und wurde mit der Saison zu groß (KC-GUTSCHEIN-MELDEN-STUECKWEISE) | nur geänderte Gutscheine, in Paketen zu höchstens 40; einmal am Tag alles |
| Steuersatz von Pfand und Kombi-Bestandteilen ging im schlanken Bon (sehr große Bons) und im Speicher des PC-Managers verloren – der Finanzamt-Export nahm dann den heutigen Artikelstamm (KC-STEUERSATZ-PFAND-KOMBI) | bleibt auf allen Wegen erhalten (Steuersatz der Ware, Pfandsatz, Kennzeichen „verschiedene Sätze“). Vollständiger Bon, schlanker Bon und PC-Manager-Speicher ergeben dieselben Steuerschlüssel. Alte Daten ohne Satz bleiben lesbar und werden wie bisher sichtbar aus dem Stamm ergänzt. Import-Kern 0.5.2, Export-Kern 1.2.2. |

## Noch offen
Alkohol-Hinweis (16+ ruhig, 18+ kurz pulsierend, Altersfeld im Artikelstamm) · Paket 5: kurzer alter Stand direkt nach der PIN,
Pfand-Erkennung am Namen, PIN sicherer speichern · Paket 6 (PC-Manager): Tagesgrenze (UTC), Auswertung ohne Pfand, Dashboard hängt an
Berichtsfiltern, Mehrdatei-Import, Rolle „Kassenwart“, Finanzamt-Export in der Schulung, alte Versionsangaben · Paket 7 (später):
Tippflächen, Menüstruktur · Test `bargeld-tagesstand` mit festem Port.
