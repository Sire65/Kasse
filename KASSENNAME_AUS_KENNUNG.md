# Kassenname folgt der Kennung (KC-KASSE-NAME-AUS-KENNUNG)

Stand: 08.12.2026 · Kasse `app.js` `0.31.3.6-r92-kassenname` · Kasse und Schulungskasse

## Anlass
Wunsch Hansi 08.12.2026: „Kassenname vorbelegen und einspielen – aber es darf nix verwechselt werden und alle Auswertungen
müssen weiterhin stimmen.“

Jede Tablet-Kasse hat **zwei** Werte:

| | Kennung (`registerId`) | Kassenname (`registerName`) |
|---|---|---|
| Woher | QR-Zettel beim Koppeln (`kcRegisterId`) | Einstellungen → Kassenidentität → Kassenname |
| Werte | `KASSE-01`, `KASSE-02`, `KASSE-03` | Anzeige, z. B. „Kasse 2“ |
| Wofür | Mini-PC, Club-App „Kassen live“, Statistik, Tagesabschluss, Kassette, PC-Manager-Auswertung | Kopfzeile, Bon, X-Bericht, Tabellen-Anzeige |

Der Kassenname stand ab Werk auf **jedem** Tablet auf „Kasse 1“ – auch auf dem Tablet mit dem Zettel KASSE-02.
Gezählt wurde trotzdem richtig (nach der Kennung), aber Kopfzeile und Bon sagten „Kasse 1“.

## Regel
Beim Start (direkt nachdem die Kennung vom Zettel übernommen ist) und beim Speichern der Einstellungen:

- Kennung `KASSE-0n` und Name leer oder von der Form „Kasse N“ → Name wird **„Kasse n“** (KASSE-02 → „Kasse 2“).
- Eigener Name („Getränke“, „Kasse Süd“) **bleibt**.
- Andere Kennungen (z. B. `KASSETTE`) oder keine Kennung → nichts.
- Die **Kennung wird nie geändert**. Darum bleiben alle Auswertungen gleich.

Ersatzfall: Wird ein Tablet mit dem Zettel KASSE-03 neu gekoppelt, wird aus „Kasse 2“ automatisch „Kasse 3“.

## Auswirkung auf Auswertungen
Keine. Alle Zählungen gruppieren nach `registerId` (Mini-PC `KASSE-EINE-KENNUNG`, Club-App, Statistik, PC-Manager-Auswertung,
Tagesabschluss, Kassette). Ältere Bons behalten den Namen, mit dem sie gebucht wurden; Tabellen, die den Namen anzeigen,
zeigen bei alten Bons darum ggf. noch „Kasse 1“ für KASSE-02 – die Summe je Kasse stimmt, weil nach Kennung gezählt wird.

## Ankommen am Stand
Marktsperre bis 14.12.2026: Das Update kommt erst nach **PC-Manager → „⬆️ Update für heute freigeben“** und Neustart des
Kassen-PCs an. Danach die Tablet-Kasse neu laden.

## Rückweg
Kasse `0.31.3.6-r91-abschluss-fern`. Ein geänderter Name bleibt gespeichert; er kann jederzeit in den Einstellungen geändert werden.

## Test
`tests/kassenname-aus-kennung.test.cjs` (Ablauf Kassen-Marktbetrieb): Regel in Kasse und Schulung, Kennung bleibt, Browser:
Zettel KASSE-02 + alter Name „Kasse 1“ → Kopfzeile „Kasse 2“; eigener Name bleibt; KASSE-01 bleibt „Kasse 1“.
