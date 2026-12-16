# KC-KASSE-AKKU-WARNUNG

**Feature-ID:** KC-KASSE-AKKU-WARNUNG · **Stand:** 16.12.2026 · baut auf KASSE-AKKU-LIVE (04.12.2026) auf

## Anlass (Betreiber)
„Die Werte sollen an den PC-Manager gelangen, nicht unbedingt im Sekundentakt. Und bei Unterschreiten eines Grenzwertes
(einstellbar) sollen Warnungen kommen. Z. B. in der Kassensoftware erscheint ein Meldefenster oder es blinkt was. Im
PC-Manager können die Akkuwerte gespeichert und ausgewertet werden, damit im dicken Geschäftsandrang nicht der Akku leer ist.“

## Was es schon gab (unverändert)
- Die Kasse meldet Akkustand und „lädt / lädt nicht“ alle 30 s im Lebenszeichen an den Mini-PC (KASSE-AKKU-LIVE).
- Die Kassen-Statistik speichert den niedrigsten Stand je 5 Minuten und zeigt die Akku-Kurve je Kasse und Markttag.

## Neu
### Kasse (`kc-akku-warnung.js` 1.0.0, neu · `kc-sync-live-event.js` 0.8.1 · `kc-bedienung-farbig.js` 0.1.7)
- Einstellung **MEHR → Einstellungen → Anzeige → Akku-Warnung ab: Aus / 15 / 20 / 30 / 40 / 50 %**. Voreinstellung 30 %.
  Gilt für diese Kasse, wirkt sofort. Unter der Zeile steht der aktuelle Stand.
- Fällt der Akku auf den Grenzwert oder darunter und das Tablet lädt nicht:
  1. einmal ein **Meldefenster** „Akku nur noch … %“ mit der Taste „Verstanden“,
  2. danach **blinken ein roter Rahmen um die Kasse und ein Akku-Zeichen oben in der Mitte**, bis das Tablet lädt,
  3. beim **halben Grenzwert** kommt das Fenster noch einmal („Akku fast leer“).
- Ladegerät angeschlossen: Fenster, Rahmen und Zeichen gehen von selbst weg.
- Ein Tipp auf das Akku-Zeichen zeigt die Meldung noch einmal.
- Das Fenster nimmt in den ersten 0,7 s keinen Tipp an; ein Tipp daneben schließt nichts und bucht nichts. Der Rahmen
  nimmt keine Tipps an, die Kasse bleibt darunter bedienbar.
- Der eingestellte Grenzwert geht im Lebenszeichen mit (`akku.warnAb`).

### PC-Manager (`kc-geraete-leiste.js` 1.4.0 · `kc-geraete-info.js` 1.3.0)
- Geräte-Leiste: Unter einer verbundenen Kasse mit schwachem Akku steht **„Akku 18 %“** statt „verbunden“ (gelb, beim
  halben Grenzwert rot). Die Verbindungs-LED bleibt grün – die Kasse ist ja verbunden.
- Infofenster der Kasse: Zeile „Akku“ färbt sich nach dem Grenzwert der Kasse und zeigt „Warnung ab … %“.
- Ohne gemeldeten Grenzwert (ältere Kasse, Warnung an der Kasse aus) gilt wie bisher gelb ab 30 %, rot ab 15 %.

## Voraussetzung am Tablet – wichtig
Chrome gibt den Akkustand seit Version 103 nur auf sicheren Seiten heraus. Die Tablets öffnen die Kasse am Stand über
`http://<Mini-PC>`. Dort meldet die Kasse „unbekannt“ – dann gibt es **keine Warnung**, und die Einstellungszeile sagt:
„Dieses Tablet meldet keinen Akkustand – die Warnung ist hier nicht möglich“ (Regel 11: unbekannt ist nie „in Ordnung“).

Einmal je Tablet (Chrome):
1. `chrome://flags` in die Adresszeile eingeben.
2. Nach „insecure origins“ suchen → „Insecure origins treated as secure“.
3. Die Adresse der Kasse eintragen (nur `http://`, Adresse und Port), rechts „Enabled“.
4. „Relaunch“ tippen, Kasse wieder öffnen.
5. Prüfen: MEHR → Einstellungen → Zeile „Akku-Warnung ab“ zeigt „jetzt … %“.

**Nicht an einem echten Tablet geprüft.** Ein Probelauf mit einem PC-Browser (Startparameter statt `chrome://flags`)
hat die Seite nicht als sicher anerkannt. Ob die Einstellung auf den Stand-Tablets wirkt, zeigt erst Schritt 5.
Nebenwirkung: Die Kasse verhält sich dann überall wie auf einer sicheren Seite (z. B. fragt das vollständige Backup
wieder nach einem Passwort, siehe `SICHERUNG_OHNE_HTTPS.md`).

## Nicht geändert
Mini-PC-Dienst, Datenbank, Statistik, Buchungen. Es ist kein Update des Mini-PC-Dienstes nötig.

## Definition of Done
- [x] Grenzwert einstellbar, bleibt nach Neuladen erhalten, „Aus“ schaltet alles ab
- [x] Meldefenster am Grenzwert und am halben Grenzwert, sonst kein zweites Fenster
- [x] Rahmen und Zeichen blinken bis zum Laden; Kopfzeile und Kasse bleiben unverändert bedienbar
- [x] Tablet ohne Akku-Meldung: keine Anzeige, offener Hinweis in den Einstellungen
- [x] PC-Manager warnt mit dem Grenzwert der Kasse; ohne Wert wie bisher
- [x] Kasse und Schulungskasse gleich, Seite und Zwischenspeicher laden dieselbe Fassung, Rechner neu gebaut
- [x] Test `tests/kasse-akku-warnung.test.cjs` (neu)
- [ ] Probe an einem echten Stand-Tablet (Schritte oben)
