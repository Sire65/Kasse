# Überzählige Kassenfenster räumen sich weg (r201, 30.12.2026)

Feature-ID: **KC-KASSE-FENSTER-PARKEN** · `pos/kc-kasse-fenster.js` 1.3.0, `pos/kasse-offen.html` · Dauertest: `tests/kasse-fenster-parken.test.cjs`

Ein Browser lässt sich nicht verbieten, die Kasse ein zweites Mal zu öffnen. Das neue Fenster sperrt sich seit Dezember selbst
(KC-KASSE-EIN-FENSTER), blieb aber als ganze Kasse liegen und hielt Updates auf.

## Ablauf

1. Das zweite Fenster sperrt sich wie bisher sofort.
2. Nach 10 Sekunden wechselt es auf die kleine Seite „Die Kasse läuft im anderen Fenster“. Dort läuft keine Kasse.
3. Wird diese Seite verdeckt und antwortet die Kasse im anderen Fenster, schließt sie sich selbst – sofern der Browser das erlaubt.
4. „Hier weiterarbeiten“ übernimmt die Kasse wie bisher, samt offenem Bon.

## Regeln

- **Es bleibt stehen**, solange dort ein ungeklärter Bon, ein laufender Verkauf oder nicht gespeicherte Einträge sind.
- Ein Bon ist geklärt, wenn das arbeitende Fenster ihn bei sich hat (gleicher Bon-Beginn).
- Hat das andere Fenster den Bon nicht, nimmt „Hier weiterarbeiten“ ihn mit. Ein schon kassierter Bon kommt nie zurück.
- Updates zählen die kleine Seite nicht mit. Ein Fenster mit ungeklärtem Bon zählt weiter.
- Meldet sich das andere Fenster nicht, sagt die Seite das.

## Definition of Done

- [x] Kasse und Schulungskasse gleich, Bilderrechner unberührt
- [x] Mit echtem Service-Worker geprüft: Update schaltet mit geparktem Fenster um, mit ungeklärtem Bon nicht (Gegenprobe)
- [ ] An echten Tablets ansehen

## Grenzen

- Von Hand geöffnete Tabs darf eine Seite meist nicht selbst schließen. Dann steht dort, dass der Tab selbst zu schließen ist.
- Ohne Netz und ohne Programmspeicher (http, Kassen-PC aus) bleibt der bisherige Sperrhinweis stehen.
- Haben beide Fenster einen eigenen offenen Bon, kommt beim Übernehmen nur der des anderen Fensters mit.
- Vorbeugen: Tablet mit „App anheften“ (Android) oder „Geführter Zugriff“ (iPad) festsetzen, nur ein Symbol auf dem Startbildschirm.
