# Entscheidungen des Betreibers vom 23.12.2026 – umgesetzt mit r176

**Build:** `0.31.3.6-r176-entscheidungen` · Grundlage: `PRUEFUNG_SIEBEN_KORREKTUR.md`, Abschnitt „Nicht geändert“.
Dieses Repo ist öffentlich: keine Namen, Schlüssel, Beträge oder Mitgliederdaten.

Alle fünf Punkte gelten auch in der Schulung (`schulung/pos` wird aus `pos` gebaut, `schulung/pc-manager` wurde gleich geändert).

## 1. Reklamation erstattet den bezahlten Preis – `KC-REKLAMATION-BON-PREIS`

**Entscheidung:** Die Reklamation erstattet genau den Preis, der auf dem Original-Bon bezahlt wurde – auch bei Happy Hour, Aktion oder Rabatt.

**Änderung** (`pos/app.js`, `pos/kc-reklamation.js` 0.4.0)
- In der Reklamation steht oben **🧾 Bon des Kunden wählen**. Die Liste zeigt die letzten Bons dieser Kasse, die Bonnummer lässt sich suchen.
- Nach der Wahl erscheinen nur die Artikel dieses Bons, mit dem bezahlten Preis je Stück. Positionsrabatt und Bon-Rabatt sind anteilig abgezogen, auf den Cent.
- Mehr als gekauft lässt sich nicht reklamieren. Was von diesem Bon schon reklamiert wurde, ist gesperrt.
- Die Buchung trägt den Bezug zum Original-Bon (`bonTransactionId`, `bonZeile`, `bezahlterPreis`).

**Grenzen**
- Ohne gewählten Bon bleibt der bisherige Weg: heutiger Normalpreis oder halber Preis. Die Funktion wurde nicht entfernt (Regel 1).
- Wählbar sind nur Bons, die auf diesem Tablet gespeichert sind. Bons der anderen Kasse und Bons „auf Verzehrkonto“ sind nicht wählbar.
- Pfand wird über die Reklamation nicht erstattet (wie bisher, Pfandrückgabe ist ein eigener Weg).

**Test:** `tests/r176-reklamation-bon-preis.test.cjs` (Browser, Kasse und Schulungskasse).
**Gegenprobe:** Derselbe Artikel ohne Bon reklamiert ergibt weiter den heutigen Normalpreis; ein zweiter Versuch über denselben Bon wird abgelehnt.

## 2. EC-Taste und Schalter „Kartenzahlung“ ausgeblendet – `KC-KASSE-EC-AUSGEBLENDET`

**Entscheidung:** EC bleibt „nein, nur bar“. Taste und Schalter werden ausgeblendet, der Code bleibt.

**Änderung**
- Kasse: Die Taste „EC-Karte“ auf der Zahlen-Seite ist nicht mehr zu sehen (`pos/kc-oberflaechen-anwenden.css` 0.9.29). Die übrigen Tasten füllen den Platz.
- PC-Manager: Der Schalter „Kartenzahlung“ steht nicht mehr in der Liste der Funktionen und bleibt immer aus (`hidden` in `MANAGER_FEATURES`).
- Der Kartenzahlungs-Code ist unverändert vorhanden.

**Test:** `tests/r176-manager-entscheidungen.test.cjs`.
**Gegenprobe:** Auch ein alter gespeicherter Wert „Kartenzahlung an“ blendet die Taste nicht wieder ein; die Taste BAR funktioniert weiter.

## 3. Reiter „Core-Katalog“ nur für den Hauptverwalter – `KC-PCM-CORE-KATALOG-HAUPTVERWALTER`

**Entscheidung:** Der Reiter „Core-Katalog“ ist nur für den Hauptverwalter sichtbar.

**Änderung** (`pc-manager/app.js`, `index.html`, `styles.css`)
- Reiter und Seite tragen `data-nur-hauptverwalter`. Für jede andere Rolle sind sie ausgeblendet; ein direkter Aufruf führt zum Dashboard.
- Ein Klick wird zusätzlich mit der Hauptverwalter-PIN geprüft (vorhandener Weg `kcHauptverwaltungMitPin`).

**Hinweis:** Heute gibt es nur die Rollen Hauptverwalter und Kassenwart. Der Kassenwart kam schon bisher nicht auf diese Seite. Neu ist die ausdrückliche, geprüfte Sperre – sie gilt auch für spätere Rollen.

**Test:** `tests/r176-manager-entscheidungen.test.cjs`.
**Gegenprobe:** Als Hauptverwalter ist der Reiter da und öffnet sich; als Kassenwart nicht.

## 4. „Umsatz“-Zahlen eindeutig beschriftet – `KC-PCM-UMSATZ-ERKLAERT`

**Entscheidung:** Jede „Umsatz“-Zahl im PC-Manager bekommt einen eindeutigen Namen und ein „i“ mit Erklärung.

| Ort | Name ab r176 |
|---|---|
| Dashboard | Gesamtumsatz laut Kasse |
| Analyse (Verkauf und Bestand) | Umsatz in der Analyse |
| Mehrwertsteuer | Umsatz nach Steuersatz (Brutto, Netto, MwSt) |
| Finanzamt-Export | Umsatz ohne Pfand |

Das „i“ öffnet ein Fenster mit: Enthalten · Abgezogen · Nicht enthalten · Welche Filter gelten? · Vergleich mit den anderen Zahlen (`pc-manager/kc-umsatz-erklaerung.js` 1.0.0).
Die Rechnung selbst ist unverändert (siehe `MANAGER_UMSATZ_WIE_KASSE.md`).

**Test:** `tests/r176-manager-entscheidungen.test.cjs`.
**Gegenprobe:** Die Zahlen sind vor und nach der Änderung gleich; nur Beschriftung und Erklärung sind neu.

## 5. Update der Kasse in einem Schritt – `KC-KASSE-UPDATE-ATOMAR`

**Entscheidung:** Erst alles laden, dann in einem Schritt umschalten (Regel 16).

**Änderung** (`pos/service-worker.js`, neu `pos/kc-update-atomar.js` 1.0.0, `pos/kc-programm-version.js` 1.3.0)
- Der neue Stand wird vollständig in einen eigenen Speicher geladen. Fehlt eine Datei, wird nichts umgeschaltet und der alte Stand läuft weiter.
- Der neue Stand wartet. Umgeschaltet wird erst, wenn alle offenen Fenster dieser Kasse zustimmen (Bon leer, kein Vorgang offen) – dann für alle zugleich.
- Die Seite lädt erst neu, wenn das Umschalten bestätigt ist. Ein Mischstand aus alt und neu ist damit ausgeschlossen.
- Der Bilderrechner benutzt denselben Service-Worker und erbt das Verhalten.

**Grenzen**
- Der erste Wechsel von einem Stand vor r176 auf r176 läuft noch nach dem alten Muster (der alte Stand kennt das neue Verfahren nicht). Ab r176 gilt das neue Verfahren.
- Ist ein zweites Fenster derselben Kasse offen und mitten im Bon, wartet das Update, bis auch dort der Bon leer ist.

- r190: Das Umschalten blieb selten fünf Minuten liegen, behoben mit `kc-update-atomar.js` 1.1.0 (`UPDATE_UMSCHALTEN_URSACHE.md`).

**Test:** `tests/r176-update-atomar.test.cjs` (echter Service-Worker, Kasse und Schulungskasse, sieben Abläufe).
**Gegenprobe:** Mit einer fehlenden Datei im neuen Stand bleibt der alte Stand vollständig aktiv; mit offenem Bon wird nicht umgeschaltet.

## Entschieden „so lassen“

In `OFFENE_PUNKTE.md`, Abschnitt 6 eingetragen: Testmodus für jeden Bediener, PIN-Prüfwert und Fernbefehle, Repo bleibt öffentlich.

## Nicht geändert

PIN vierstellig, `KCManagerAppVersion` „V0.31.2.5“, Becher 7 %, Pfand 19 %, Trinkgeld = TrinkgeldAN mit Schlüssel 5, EC nur bar.

## Definition of Done (r176)

- [x] Je Punkt Feature-ID im Code, Test und Gegenprobe
- [x] Schulung angeglichen (`tools/schulung-angleichen.cjs --pruefen`), Übungsliste Version 4.7
- [x] Build und Kennungen erhöht, `tools/stand-setzen.cjs`, `tools/rechner-bauen.cjs`
- [x] neue Tests in `.github/workflows/kassen-marktbetrieb.yml`
- [ ] am Stand: Happy-Hour-Artikel mit Bon reklamieren und den Bon ansehen
- [ ] am Stand: Update von r176 auf den nächsten Stand an zwei Tablets beobachten
- [ ] am Stand: als Kassenwart anmelden – der Reiter „Core-Katalog“ fehlt
