# Update der Kasse: warum das Umschalten selten bis zu fünf Minuten dauert (27.12.2026)

Ursache geprüft am Stand r189 mit Chromium 159 ohne Netz, Kasse `pos`. Behoben mit r190 (siehe „Abhilfe“).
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

## Abhilfe (r190, `KC-UPDATE-OHNE-HAENGER`)

`kc-update-atomar.js` 1.1.0, gleich in Kasse, Schulungskasse und Bilderrechner:

- Von der Bitte bis zum Wechsel hält die Kasse ihre eigenen Anfragen (`fetch`) zurück, höchstens 3 Sekunden. Danach gehen alle
  in der alten Reihenfolge hinaus. Sagt der Service-Worker ab (zweites Fenster), geht es sofort weiter.
- Die Kasse hört schon vor der Bitte auf den Wechsel (Nebenbefund).

**Test:** `tests/r190-update-ohne-haenger.test.cjs` löst den Fall gezielt aus: je 8 Wechsel in Kasse und Schulungskasse unter dichten
Anfragen, alle unter 0,5 Sekunden, keine Anfrage verloren. Die Gegenprobe ohne die Abhilfe blieb beim ersten Wechsel hängen.

**Grenzen**

- Der Wechsel **auf** r190 läuft noch mit dem alten Verfahren. Die Abhilfe wirkt ab dem nächsten Update.
- Fall 2 (hängende Anfrage) bleibt: dort gilt weiter die Grenze von fünf Minuten.
- Bei zwei offenen Fenstern hielt bis r199 nur das Fenster seine Anfragen zurück, das gerade bittet. Behoben mit r200, siehe unten.
- Nicht geprüft: echte Tablets.

## Zwei Fenster derselben Kasse (behoben mit r200, `KC-UPDATE-ALLE-FENSTER`)

Auf GitHub war `tests/r176-update-atomar.test.cjs`, U4, am 28.12. und 30.12. je einmal rot: Beide Fenster hatten gebeten, umgeschaltet
wurde nicht.

- **Ursache:** derselbe Augenblick wie im Fall 1, nur kommt die Anfrage aus dem **anderen** Fenster. Die Abhilfe aus r190 hielt nur die
  Anfragen des Fensters zurück, das zuletzt bittet.
- **Nachweis** (30.12., Stand r199, Kasse `pos`): Schickt das andere Fenster jede Millisekunde eine Anfrage, blieben 6 von 6 Wechseln
  hängen. Ist es ganz still oder normal in Betrieb, 0 von je 33. Der Lauf auf GitHub selbst wurde nicht aufgezeichnet.
- **Abhilfe:** Der neue Service-Worker bittet vor dem Umschalten alle anderen Fenster (`KC_ANHALTEN`). Jedes hält seine Anfragen an,
  höchstens 3 Sekunden, und bestätigt das. Antwortet eines nicht, wird nach einer Sekunde trotzdem umgeschaltet.
- **Danach:** 0 von 39 Wechseln hängen unter denselben dichten Anfragen, jeder in höchstens 25 ms.
- **Nachzügler:** Die erste Fassung bestätigte sofort. Eine kurz vorher abgeschickte Anfrage konnte dann noch unterwegs sein und den
  alten Service-Worker doch noch starten (im Volltest einmal rot). Gezielt nachgestellt: 6 von 315 Wechseln hingen. Jetzt schickt jedes
  Fenster eine letzte eigene Anfrage hinterher und bestätigt erst nach deren Antwort, höchstens 0,4 Sekunden später: 0 von 855. Das
  bittende Fenster macht es genauso.
- **Test:** Z1 bis Z4 in `tests/r190-update-ohne-haenger.test.cjs`.
- **Wirksam ab dem ersten Update nach r200:** Beim Wechsel auf r200 läuft in den Fenstern noch der alte Stand.
- **Seit r201:** Ein gesperrtes zweites Fenster ohne offenen Bon wechselt auf eine Seite ohne Kasse und zählt nicht mehr mit
  (`KASSE_FENSTER_PARKEN.md`). Das Folgende gilt nur noch für ein Fenster, das noch einen ungeklärten Bon hält.
- **Bleibt:** Ein zweites Fenster im Hintergrund bittet nie selbst um das Umschalten; solange es offen ist, wartet das Update
  (`PRUEFUNG_NEUN.md`). Empfehlung weiter: je Tablet ein Fenster.

## Weiterer Befund (behoben mit r195, `KC-UPDATE-DOPPELT`)

Seit r195 merkt sich jeder Stand beim Laden, welche Speicher schon da waren, und räumt nur diese weg, solange ein neuerer lädt oder wartet.
Die Beschreibung unten gilt für die Stände davor; wirksam ab dem ersten Update nach r195.

Nach dem Wechsel räumt der neue Service-Worker mit etwa einer Sekunde Verzögerung alle anderen Speicher weg, auch den eines noch neueren
Standes, der genau dann schon lädt. Dieser Stand hätte einen unvollständigen Speicher und würde ohne Bitte übernommen. Dafür müssten
zwei Updates im Abstand von etwa einer Sekunde eintreffen; gefunden im Test unter Last, nicht im Betrieb gesehen.
Betroffen ist `activate` in `pos/service-worker.js`, unabhängig von r190.

## Update-Test einmal rot (27.12.2026, geklärt mit r194)

Bei der Prüfung zu r192 brach `tests/r190-update-ohne-haenger.test.cjs` auf GitHub einmal ab: „neuer Stand wurde nicht fertig geladen“,
direkt nach dem Öffnen des zweiten Fensters (H3).

- **Ursache:** Rund 1,5 Sekunden nach dem Öffnen einer Seite sucht der Browser selbst nach einem Update. Der Test bat genau dann um die
  Suche. Der Browser hängt eine solche Bitte an die laufende Suche an; die hatte noch den alten Stand geholt. Der Test wartete danach
  60 Sekunden auf einen Stand, nach dem niemand mehr suchte.
- **Nachweis:** nachgestellt mit verzögerter Antwort des Servers (0,4 und 1 Sekunde): 6 von 8 Läufen rot mit derselben Meldung, eine
  zweite Suche fand den Stand jedes Mal. Das Protokoll von GitHub zeigt dieselbe Stelle, aber nicht die einzelnen Abrufe.
- **Behoben im Test** (`KC-TEST-UPDATE-SUCHE`, auch in `r176-update-atomar`): Er sucht erneut, bis der Browser den neuen Stand gefunden
  hat. Danach 18 von 18 Läufen grün. Ein gefundener, aber verworfener Stand bleibt ein Fehler.
- **Für die Kasse ohne Folge:** Sie läuft vollständig mit dem alten Stand weiter und findet das Update bei der nächsten Suche.

## Update-Tests Z3 und U6 je einmal rot (02.01.2027, Feature-ID `KC-TEST-FENSTER-STILL`)

Bei der Prüfung zu PR #310 waren auf GitHub `tests/r190-update-ohne-haenger.test.cjs` (Z3, Schulung) und
`tests/r176-update-atomar.test.cjs` (U6, Kasse) je einmal rot: umgeschaltet wurde nicht.

- **Ursache:** derselbe Augenblick wie im Fall 1. In beiden Prüfungen steht ein Fenster, das seine Anfragen nicht zurückhalten kann (Z3: es
  antwortet nicht, U6: Stand vor r176). Seine Hintergrund-Abfragen laufen im Test weiter; trifft eine den Wechsel, bleibt er hängen.
- **Nachweis:** Fragt dieses Fenster dicht an dicht ab, sind beide Prüfungen in Kasse und Schulung rot (4 von 4). Die Läufe auf GitHub
  selbst wurden nicht aufgezeichnet.
- **Behoben im Test:** Die Abfragen dieses Fensters ruhen während des Wechsels. Danach unter denselben dichten Abfragen 4 von 4 grün.
- **Gegenprobe:** Wartet der Service-Worker zu lange auf das stumme Fenster oder übernimmt er einen Stand vor r176 nicht sofort, sind
  die Prüfungen weiter rot.
- **Kasse unverändert.** Der Rest bleibt: Ein zweites Fenster, das nicht antwortet, aber weiter abfragt, kann den Wechsel aufhalten, bis der
  Browser nach fünf Minuten selbst umschaltet. Empfehlung weiter: je Tablet ein Fenster.
