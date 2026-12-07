# Übergabe: Ausgabe-Tablet (KC-KASSE-AUSGABE-TABLET)

Stand: 07.12.2026 · Status: **umgesetzt (DEV)** – Punkte 1–3 mit PR #146 (`build=1.2.0`), Punkt 4 mit `build=1.3.0`.
Offen ist nur noch die Sichtprüfung am Stand. Aktuelle Beschreibung: `KASSE_AUSGABE_TABLET.md`.

Hinweis Punkt 1: Die Sammelstelle am Stand-PC hält die Bons nur im Arbeitsspeicher; nach einem Neustart des Stand-PCs
melden die Kassen ihre offenen Bons beim nächsten Abgleich selbst nach (gleiche Wirkung wie „überlebt Neustart“).

## Ziel
Ein zweites Tablet im WLAN am Stand zeigt die Bons zum Fertigmachen groß an. Am Kassen-Tablet kann sofort weiter
kassiert werden. Ist ein Bon fertig („✓ AUSGEGEBEN“), erscheint am Ausgabe-Tablet automatisch der nächste.

## Entscheidungen des Betreibers (06./07.12.2026)
1. **Zuordnung frei wählbar:** Beim Einrichten wählt man am Ausgabe-Tablet, welche Kasse(n) es zeigt – eine bestimmte
   oder alle. Damit geht auch „je Kasse ein eigenes Ausgabe-Tablet“.
2. **Automatisch nach BAR:** Ist für die Kasse ein Ausgabe-Tablet verbunden, geht jeder Bon sofort dorthin.
3. **Grüner Knopf bleibt** (AUF KONTO neben BAR, siehe KC-KASSE-FERTIG-GROSS):
   - Ausgabe-Tablet verbunden → Knopf zeigt „📲 AN AUSGABE · n offen“; Antippen öffnet nur zur Kontrolle das große Fenster.
     Nach BAR öffnet sich am Kassen-Tablet KEIN Fenster.
   - Kein Ausgabe-Tablet verbunden → wie heute: großes Fenster am Kassen-Tablet.
   - „Verbunden“ = das Ausgabe-Tablet meldet sich regelmäßig beim Stand-PC. Fällt es aus, schaltet die Kasse von selbst
     zurück auf die Anzeige am Kassen-Tablet.
4. **Ausgegeben gilt überall:** an einer Stelle ausgegeben → auch an der anderen weg.
5. **Neuer Schalter unter ••• MEHR:** „🍽️ Kleines Fenster über dem Warenkorb: an/aus“. Heute schaltet
   „🍽️ Zum Fertigmachen: an/aus“ alles ab (auch das große Fenster und den grünen Knopf). Gewünschte Einstellung beim
   Betreiber: Zum Fertigmachen **an**, kleines Fenster **aus**, „Großes Fenster nach BAR“ **an**.

## Grundsätze (AGENTS-/Projektregeln)
- Kassieren hängt nie vom Ausgabe-Tablet oder Stand-PC ab (Anzeige ist „fire and forget“, Bon/TSE/Kassenbuch unberührt).
- Verbindung weg → am Ausgabe-Tablet deutlich „⚠ Keine Verbindung zum Stand-PC seit hh:mm“, nie alter Stand als aktuell.
- Nur echte Verkäufe: kein Testmodus/Training, keine Pfandrückgabe, kein Trinkgeld, keine Entnahme.
- Nur im WLAN am Stand, keine Cloud, keine Kosten. Ob das Ausgabe-Tablet gekoppelt werden muss: beim Bauen klären.
- Kasse und Schulung identisch; Rechner mit `node tools/rechner-bauen.cjs` nachziehen; Build-Kennungen atomar in
  `index.html` und `service-worker.js` (pos, schulung/pos).
- Neue Funktion mit Feature-ID, Tests und Definition of Done; Test in `.github/workflows/kassen-marktbetrieb.yml`
  eintragen (Lauf braucht ~18 von 30 Min. – Tests knapp halten).

## Vorhandener Bestand
- **Verkäufe erreichen den Stand-PC schon heute mit allen Artikeln:** `kcSicherMelden` in `pos/app.js`
  → Manager-Dienst `markt-kasse-suite/backend-source/manager-companion/index.js` (Tabelle `live_event_log`).
  Bei großen Bons wird eine verkürzte Fassung geschickt (`kcSchlankerBon`) – prüfen, ob die Teile einer Kombi
  (`isPackage`, `components`) erhalten bleiben.
- **Großes Fenster und grüner Knopf:** `pos/kc-fertigmachen.js` (KC-KASSE-FERTIG-GROSS, PR #145), Doku
  `KASSE_FERTIG_GROSS.md`, Test `tests/fertig-gross.test.cjs`. Spalten aus der Warengruppe (`teileAusBon`, `spalteFuer`),
  Kombis einzeln. Abhaken im großen Fenster vorbereitet, aber aus (`HAEKCHEN_GROSS = false`).
- **Kleines Fenster:** ebenfalls `pos/kc-fertigmachen.js` (KC-KASSE-FERTIGMACHEN), Test `tests/fertigmachen.test.cjs`.
- **Hinweis Layout:** Bei leerem Bon graut `kc-oberflaechen-anwenden.css` AUF KONTO aus und sperrt Tipps; im
  Fertigmachen-Modus hebt `kc-fertigmachen.js` das gezielt auf.
- **Updates am Stand:** Marktsperre bis 14.12.2026 (`starter/update-standard.json`). Neue Versionen kommen nur nach
  „⬆️ Update für heute freigeben“ im PC-Manager und Neustart des Kassen-PCs an. Änderungen am Manager-Dienst brauchen
  genau diesen Weg.

## Was gebaut werden muss
1. Stand-PC (Manager-Dienst): Liste offener Bons (überlebt Neustart), „offene Bons holen“, „Bon ausgegeben“,
   Lebenszeichen der Ausgabe-Tablets mit gewählter Kassen-Zuordnung.
2. Neue Seite „Ausgabe“ fürs zweite Tablet: Kassen-Auswahl beim Einrichten, ein Bon groß (Aufbau wie großes Fenster),
   „noch n Bons warten“, „✓ AUSGEGEBEN“ → nächster Bon, Verbindungsanzeige.
3. Kassen-Tablet: erkennt verbundenes Ausgabe-Tablet, grüner Knopf „📲 AN AUSGABE · n offen“, kein Fenster nach BAR,
   Abgleich „ausgegeben“ in beide Richtungen, Rückfall bei Ausfall.
4. Schalter „🍽️ Kleines Fenster über dem Warenkorb: an/aus“.
5. Tests mit zwei Tablets und Stand-PC; Doku; Definition of Done; Sichtprüfung am echten Tablet.
