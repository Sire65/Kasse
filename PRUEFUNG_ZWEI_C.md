# Zweite Prüfung, Paket 3 (r127, 19.12.2026) – KC-PRUEFUNG-ZWEI

Fortsetzung von `PRUEFUNG_ZWEI_B.md`. Test: `node tests/pruefung-zwei-c.test.cjs`.

| Befund | Jetzt |
|---|---|
| Ein falsch ausgestellter Gutschein ließ sich an der Kasse nicht zurücknehmen | „Stornieren“ in der Gutscheinliste (mit Rückfrage). Nur solange nichts eingelöst wurde und nur an der Kasse, die ihn ausgestellt hat. Der Gutschein bleibt mit Nummer in der Liste (Zustand „Storniert“), das Kassen-Soll sinkt um den Betrag. PC-Manager zählt ihn weder als ausgegeben noch als eingelöst. |
| Neue PIN wurde nur einmal eingegeben | zweimal eingeben; weichen beide ab, von vorn |
| Rückgeld war nach dem Verkauf nicht zu sehen | großes Feld „RÜCKGELD …“ oben, 8 Sekunden oder bis zum nächsten Artikel; blockiert nichts |
| Reklamation mit Auszahlung schrieb das Protokoll schon vor der Auszahlung | Protokoll entsteht erst mit dem abgerechneten Bon und nennt dessen Nummer; verworfener Bon = kein Eintrag |
| Ersatz konnte bei vollem Speicher doppelt gebucht werden | ist der Ersatz-Bon gespeichert, gilt die Reklamation als erledigt; fehlt nur das Protokoll, kommt ein Hinweis |

## Noch offen
Gutscheine nur auf dem ausstellenden Tablet einlösbar · schwache PIN-Speicherung · Steuersatz bei Pfand/Kombi im Bon · Pfand-Erkennung am Namen ·
kurzer alter Stand direkt nach der PIN · hängender Eintrag blockiert das Nachreichen · PC-Manager: Auswertung ohne Pfand, Dashboard hängt an
Berichtsfiltern, Tagesgrenze (UTC), Rolle „Kassenwart“, Mehrdatei-Import, Finanzamt-Export in der Schulung, alte Versionsangaben ·
kleine Tippflächen, Menüstruktur · Bonnummern-Rücksetzen zum Geschäftsjahr (neue Funktion) · Test `bargeld-tagesstand` mit festem Port.
