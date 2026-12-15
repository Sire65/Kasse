# Kasse: Taste „SONDER“ – Personal, Helfer und Rabatt in einem Fenster (KC-KASSE-SONDER, 15.12.2026)

Anlass: Betreiber – „es gibt den Button Personal. Der soll umbenannt werden in Sonder. Bei Klick sollen dann alle
Sondersachen aufgelistet werden: Helfer, Personal und die Sachen, die unter Prozente liegen … bedienerfreundlich,
logisch, einfach“.

## Vorher

Drei Wege an drei Stellen: PERSONAL als eigene Taste, Helfer unter MEHR → Helfer, die Prozente (Bekannter, Stammgast …)
unter RABATT im Warenkorb.

## Jetzt

- Die Taste heißt **⭐ SONDER** (gleiche Stelle, gleiche Einstellung – sie heißt jetzt „Taste Sonder anzeigen“). Eine
  früher mitgespeicherte Standardbeschriftung „👥 PERSONAL“ wird automatisch zu SONDER; eine selbst gewählte
  Beschriftung bleibt.
- Ein Tipp öffnet das Fenster **Sonderbuchung** (`#sonderDialog`) mit dem Bon-Betrag und zwei Blöcken:
  - **GRATIS · kein Geld, kein Pfand** – PERSONAL und alle Helfergruppen. Antippen → kurze Rückfrage → gebucht.
    Neu ist die Rückfrage bei Helfern (mit Gruppe und Betrag), weil die Tasten jetzt neben anderen stehen.
  - **RABATT · Kunde zahlt weniger** – Bekannte/Freunde 100 % (bis 15.12.2026 „Bekannter“), Marktbeschicker 20 %, Stammgast 10 %, Reklamation 10 %,
    Kulanz 10 %. Ein Tipp setzt den Rabatt auf den ganzen Warenkorb, danach wird normal kassiert. „ANDERER RABATT …“
    öffnet das bisherige Rabattfenster (freier Prozentsatz, Sonstiges, Ergänzung zum Grund).
    Die Tasten entstehen aus den Empfängern des Rabattfensters – es gibt nur eine Liste mit Prozentsätzen.
- Ist schon ein Rabatt gesetzt, steht er im Fenster („Aktuell: 10 % Rabatt · Stammgast“) und es gibt „Rabatt entfernen“.
- Liegt ein für Personal gesperrter Artikel (oder ein Gutschein) im Bon, ist nur der GRATIS-Block grau, der Grund steht
  dabei. Rabatt bleibt möglich; die Taste selbst wird nicht mehr abgeblendet.
- RABATT im Warenkorb öffnet dasselbe Fenster. Ausnahme: mit gescanntem Händler-Ausweis bleibt es beim Rabattfenster.
- „Helfer“ unter MEHR ist entfernt – es gibt nur noch den einen Weg.

Unverändert: Buchungsarten (`internal-personal`, `internal-helfer` mit Gruppe, Rabatt mit Grund und Audit), 20-Cent-Rundung,
Positionsrabatt, Pfand-Regel für Personal/Helfer, X-Bericht, Tagesabschluss, PC-Manager-Auswertung. Bei einem Minus-Bon
(Pfandrückgabe) heißt die Taste weiter „♥ ALS SPENDE“ und fragt nach.

Build: `app.js?build=0.31.3.6-r103-sonder`, `styles.css?build=0.31.3.6-r103-sonder` (Schulung `training-ui9-sonder`),
`kc-layout-neu.js?build=0.1.2`, `kc-bedienung-farbig.js?build=0.1.4`, `kc-schulungsvideos-inhalt.js?build=0.3.3`,
`training-demo-bridge.js?build=0.30.1` (Kasse, Schulungskasse, Rechner; Service-Worker-Listen mit).

## Test

`tests/kasse-sonder.test.cjs` (Kasse und Schulungskasse, im Browser bedient). In CI: `kassen-marktbetrieb.yml`.
Angepasst an den neuen Ablauf: `tests/bar-qr-konto-frei.test.cjs`, `tests/bedienung-farbig.test.cjs`,
`tests/aenderungen-26-09.test.cjs`.

## Definition of Done

- [x] Taste heißt SONDER, ein Fenster mit GRATIS (Personal, Helfergruppen) und RABATT (Empfänger mit Prozentsatz)
- [x] Personal und Helfer buchen wie bisher (mit Rückfrage), Rabatt mit einem Tipp, entfernen möglich
- [x] Gesperrte Artikel: nur GRATIS grau, mit Grund
- [x] RABATT im Warenkorb führt ins selbe Fenster; Händler-Ausweis unverändert
- [x] Kasse und Schulungskasse gleich; bestehende Tests grün
