# Update der Kasse: warum das Umschalten selten bis zu fünf Minuten dauert (27.12.2026)

Geprüft am Stand r189 mit Chromium 159 ohne Netz, Kasse `pos`. Am Programm wurde nichts geändert.
Betrifft `KC-KASSE-UPDATE-ATOMAR` (r176), Test `tests/r176-update-atomar.test.cjs`, Punkt U7.

## Ergebnis

Der Browser schaltet erst um, wenn der alte Service-Worker nichts mehr zu tun hat. Dafür wartet er höchstens fünf Minuten,
danach erzwingt er den Wechsel. Zwei Fälle halten ihn auf:

| Fall | Was passiert | Nachweis |
|---|---|---|
| 1. Anfrage im falschen Augenblick (das ist der seltene Fall im Test) | Auf die Bitte der Kasse beendet der Browser den alten Service-Worker, das dauert rund 15 ms. Schickt die Kasse genau dann eine Anfrage (z. B. eine der regelmäßigen Statusabfragen), startet der Browser den **alten** Service-Worker neu. Der neue Stand bleibt liegen | Browser-Aufzeichnung eines von selbst aufgetretenen Hängers: Beenden, Anfrage nach 13 ms, `Restart: true`. Danach mit Absicht nachgestellt: Wechsel nach 300,6 Sekunden |
| 2. Hängende Anfrage | Eine Anfrage über den alten Service-Worker bekommt keine Antwort, etwa bei schlechtem WLAN. Auch ein Abbruch durch die Seite gab ihn nicht frei (8 Sekunden beobachtet) | Nachgestellt: Wechsel nach 300,0 Sekunden |

Ohne Störung dauert der Wechsel höchstens etwa eine halbe Sekunde.

- **Erneutes Bitten hilft im Fall 1 nicht:** 15 Bitten in 30 Sekunden blieben ohne Wirkung. Die Wiederholung alle 15 Sekunden in
  `kc-programm-version.js` löst den Hänger deshalb nicht.
- **Häufigkeit:** im U7-Ablauf unter Last 1 von 45, 3 von 20 (mit Browser-Aufzeichnung, einer davon ausgewertet) und 0 von 30 Wechseln.
- **Folge für den Stand:** nur Wartezeit. Während der Hänger waren alter und neuer Speicher beide da, die Kasse lief mit dem alten Stand weiter.

## Nebenbefund

`wechselAbwarten` hört erst nach der Antwort auf das Umschalten. Kommt der Wechsel vor der Antwort (in der Erprobung 7 von 18 Mal),
verpasst die Kasse ihn, wartet 10 Sekunden und lädt erst beim nächsten Versuch neu.

## Vorschlag (nicht eingebaut)

In `kc-update-atomar.js`: die eigenen Anfragen der Kasse (`fetch`) von der Bitte bis zum Wechsel zurückhalten, höchstens 3 Sekunden,
und schon vor der Bitte auf den Wechsel hören.

- Das Zurückhalten ist erprobt: beim nachgestellten Fall 1 hing ohne Änderung schon der erste Wechsel, mit Änderung keiner von 18.
- Noch nicht erprobt: das frühere Hören, zwei Fenster, echte Tablets.
- Fall 2 behebt das nicht, dort bleibt die Grenze von fünf Minuten.
- Den Test nur länger warten zu lassen, würde den Hänger verdecken.
