# Großes Fenster „Zum Fertigmachen“ und Spezialknopf (KC-KASSE-FERTIG-GROSS)

Stand: 06.12.2026 (Build 1.1.0; seit 07.12.2026 `build=1.2.0` mit Ausgabe-Tablet, siehe `KASSE_AUSGABE_TABLET.md`) · Status: **DEV** (Sichtprüfung am Tablet steht aus)

## Wunsch des Betreibers
„Ich habe eine Bestellung von 5 Artikeln, bonge sie rein, drücke auf BAR, kassiere das Geld. Dann ist der Warenkorb leer und ich
weiß nicht genau, was ich herstellen muss.“ Gewünscht: ein Knopf neben BAR, der in dem Moment keine Funktion hat, wechselt Farbe
und Beschriftung, pulsiert kurz nach BAR und öffnet ein großes, übersichtliches Fenster. Entscheidungen (06.12.2026):
**AUF KONTO** ist der Spezialknopf · großes Fenster automatisch nach BAR: **Standard aus** · **Kombis einzeln** auflisten ·
Abhaken im großen Fenster **eingebaut, aber noch nicht aktiviert** · bei vielen Artikeln **scrollen**.

## Verhalten
| Zustand | Knopf neben BAR |
|---|---|
| Warenkorb leer und mindestens ein Bon noch nicht ausgegeben | grün „🍽️ FERTIGMACHEN · n Artikel“ (bzw. „n Bons offen“) |
| direkt nach BAR | dasselbe, pulsiert ca. 3 s (bei „Bewegung reduzieren“ nicht) |
| erster Artikel des nächsten Kunden | sofort wieder 📄 AUF KONTO |
| letzter offener Bon „✓ AUSGEGEBEN“ | wieder 📄 AUF KONTO |

- Nach jedem Wechsel nimmt der Knopf 0,4 s keine Tipps an – ein Tipp landet nie im falschen Vorgang.
- Knopfgröße und -platz bleiben gleich, nur Farbe und Beschriftung wechseln. Mit Artikeln im Warenkorb ist AUF KONTO unverändert.
- Großes Fenster: fast ganzer Bildschirm, links 🥤 Getränke, rechts 🍲 Speisen (darunter „Sonstiges“), jede Spalte scrollt.
  Spalte kommt aus der Warengruppe (Stammdaten). Kombis werden in ihre Teile zerlegt. Pfand, Rabatt, Gutschein erscheinen nicht.
  Mehrere offene Bons: „Bon 1 von 3“ mit ‹ ›. Unten „✓ AUSGEGEBEN“ (schließt diesen Bon) und „Schließen“ (Bon bleibt offen).
- ••• MEHR: neuer Schalter „🍽️ Großes Fenster nach BAR: an/aus“ (Standard aus, nur auf diesem Gerät).
- Die vorhandene Karte „Zum Fertigmachen“ über dem Warenkorb bleibt unverändert; beide zeigen dieselben offenen Bons.
- Seit 07.12.2026 (`build=1.3.0`, KC-KASSE-FERTIG-KLEIN-SCHALTER): ••• MEHR „🍽️ Kleines Fenster über dem Warenkorb: an/aus“
  (Standard an, nur auf diesem Gerät). Aus: keine Karte über dem Warenkorb und kein „🍽️ n offen“ – grüner Knopf, großes Fenster
  und Ausgabe-Tablet bleiben. Wunsch-Einstellung des Betreibers: Zum Fertigmachen **an**, kleines Fenster **aus**,
  Großes Fenster nach BAR **an**.
- Ist „🍽️ Zum Fertigmachen“ unter MEHR ausgeschaltet, gibt es keine offenen Bons und damit auch keinen Spezialknopf.
- Abhaken im großen Fenster: vorbereitet (`HAEKCHEN_GROSS` in `pos/kc-fertigmachen.js`), aktuell aus.

Nur Anzeige: Bon, Kassenbuch, TSE und Abschluss bleiben unberührt. Kasse und Schulung identisch; Rechner nachgebaut.

## Tests
`node tests/fertig-gross.test.cjs` – Kasse und Schulung, 3 Ansichten, Finger und Maus (läuft in `kassen-marktbetrieb.yml`).

## Definition of Done
- [x] Spezialknopf, Pulsieren, Tippsperre, großes Fenster, Kombis einzeln, Scrollen, Schalter unter MEHR
- [x] Browser-Test grün, bestehender Fertigmachen-Test grün
- [x] Build-Kennung atomar in Seite und Zwischenspeicher (Kasse, Schulung, Rechner)
- [ ] Sichtprüfung am echten Tablet
