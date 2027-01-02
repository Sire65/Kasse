# Schulungskasse nach dem Markt sperren (KC-SCHULUNG-SPERRE)

Stand 02.01.2027 · Sperrskript `schulung/pos/kc-schulung-sperre.js` 1.1.0 · Einstellungen `schulung/pos/kc-schulung-sperre-config.js`

## Wunsch Betreiber
Mitglieder haben die Schulungskasse auf privaten Tablets (über das Internet geladen, nicht über den Schulungs-QR am Stand).
Nach dem Weihnachtsmarkt soll sie nicht weiter benutzt werden. **Sperre ab 01.01.2027**, mit **PIN** lässt sich ein Gerät
trotzdem wieder öffnen. Vor dem nächsten Weihnachtsmarkt wird wieder freigeschaltet.

## Was das Mitglied sieht
Statt der Kasse erscheint eine Seite: „Der Weihnachtsmarkt ist vorbei. Du benötigst die Schulungsversion nicht mehr.
Für den nächsten Weihnachtsmarkt wird dir die neueste Version freigeschaltet. Danke für die Nutzung. Wir wünschen eine
schöne Zeit.“ Darunter der Hinweis, dass die App entfernt werden kann, und klein „Freischalten mit PIN“.

## Regeln (Test `tests/schulung-sperre.test.cjs`)
1. Vor dem Stichtag läuft die Schulung wie bisher.
2. Ab dem Stichtag leitet `schulung/pos/index.html` sofort auf `schulung-gesperrt.html` um. Ein Tablet, das über
   Mitternacht an bleibt, sperrt sich innerhalb einer Minute von selbst.
3. Die Sperre gilt **nur für die Auslieferung über das Internet (https)**. Am Stand (http im Stand-Netz) und in den
   Tests (127.0.0.1) greift sie nie. Die echte Kasse (`pos/`) enthält die Sperre nicht.
4. Richtige PIN: dieses eine Gerät ist bis zur nächsten Saison-Sperre offen. Falsche PIN: bleibt gesperrt, nach
   fünf Fehlversuchen 30 Sekunden Pause.
5. Fehlen die Einstellungen oder ist das Datum unlesbar, bleibt die Schulung offen.
6. Sperrseite, Sperrskript und Einstellungen stehen in der Offline-Liste des Service Workers; die Sperre gilt auch ohne Netz.

## Neue PIN kommt sofort an (KC-SCHULUNG-SPERRE-FRISCH, 1.1.0, 02.01.2027)
Befund: Ein gesperrtes Tablet nahm eine neue PIN nicht an. Es zeigte die Sperrseite aus dem Programmspeicher, das fertig geladene
Update wartete, und die Sperrseite bat nie um das Umschalten. Neu laden half nicht, nur ganz schließen und neu öffnen.
* Die Sperrseite holt die Einstellungen beim Öffnen und vor jeder PIN-Prüfung direkt aus dem Internet. Ohne Netz gelten die gespeicherten.
* Ist die Sperre im Internet aufgehoben, öffnet die Schulung ohne PIN.
* Die Sperrseite schaltet ein geladenes Update selbst um (`kc-update-atomar.js`), außer während jemand die PIN tippt.
* Tablets, die schon auf der alten Sperrseite hängen, brauchen einmal einen dieser Wege: `schulung/pos/schulung-gesperrt.html?neu=1`
  im selben Browser öffnen, oder die App mit Internet eine Minute offen lassen, ganz schließen und wieder öffnen.

Prüfung: `tests/schulung-sperre-neue-pin.test.cjs` (Tablet mit altem Stand, echter Programmspeicher).

## Bedienen
```
node tools/schulung-sperre.cjs                          Stand anzeigen
node tools/schulung-sperre.cjs --freigeben              Sperre aus (vor dem nächsten Markt)
node tools/schulung-sperre.cjs --sperren-ab 2028-01-01  nach dem nächsten Markt wieder sperren
node tools/schulung-sperre.cjs --pin 123456             neue PIN (4 bis 12 Ziffern)
```
Danach einchecken und veröffentlichen. Das Werkzeug erhöht die Fassung der Einstellungsdatei in `index.html`,
`schulung-gesperrt.html` und `service-worker.js`. Die Sperrseite fragt sie ab 1.1.0 direkt im Internet ab.
Ein neuer Stichtag ist eine neue Saison: PIN-Freigaben der alten Saison verfallen.

## Grenzen
* Die App lässt sich nicht aus der Ferne vom Gerät löschen. Das kann nur das Mitglied.
* Ein Tablet, das den Stand mit Sperre nie mit Internet geladen hat, läuft mit dem alten Stand weiter, bis es einmal
  online startet.
* Im Programm steht keine PIN, nur eine Prüfsumme. Das Repository ist öffentlich, eine kurze Ziffern-PIN lässt sich
  daraus mit etwas Aufwand errechnen, und die Freigabe liegt im Speicher des Geräts. Das ist eine Höflichkeitssperre
  für Übungsdaten, kein Schutz gegen jemanden, der es darauf anlegt.
* Geräteuhr: Wer das Datum des Tablets zurückstellt, umgeht den Stichtag.
