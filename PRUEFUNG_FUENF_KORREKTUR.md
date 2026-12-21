# Korrekturen aus PRÜFUNG FÜNF (r143)

Build **0.31.3.6-r143-fuenf**, Stand 21.12.2026. Baut auf r142 (Paket G, `d499cac`) auf.
Befunde: `PRUEFUNG_FUENF.md` (Zweig `claude/pruefung-fuenf`). Eingespielt wird erst nach Freigabe durch den Betreiber.

Behoben sind die Punkte, die der Bericht unter „Technisch zuerst“ nennt: **H1, H2, H3, H5, H6, M1, M2, M8**.

Neuer Test: `tests/pruefung-fuenf.test.cjs` mit 81 Prüfungen, alle bestanden. Gegenprobe gegen r142: 68 FEHLER, jeder der
acht Punkte rot. Der Test prüft die beiden lokalen Dienste echt über HTTP und Kasse und Schulung im Browser.

## Die Punkte

| Punkt | Befund | Behebung (Quelle) |
|---|---|---|
| H1 | Kassen-Dienst 47391 nahm die Herkunft `null` an und ließ Zugriffe vom selben Rechner ohne Schlüssel zu. Jede Webseite im Browser des Kassen-PCs konnte Kassen-Token, Datenschlüssel und Stammdaten lesen, per `text/plain` Buchungen melden, Fernbefehle quittieren und Gutscheinnummern verbrauchen. | Neues Tor `kassenTor()` in `manager-companion/herkunft.js` (derselbe Kern wie F1, kein zweiter), eingesetzt in `device-companion/index.js`. Mit gültigem Schlüssel (Tablets) unverändert. Ohne Schlüssel: nur Seiten dieses PCs (127.0.0.1, localhost, [::1], eigene Netzwerkadresse), `null` und fremde Seiten 403, Schreiben nur als JSON (415), Browser-Aufrufe ohne Origin (Bild, Link einer fremden Seite) 403. Eine von Hand eingetippte Adresse und Aufrufe ohne Browser (Starter, Stand-Brücke) bleiben erlaubt. `pos/kc-sync-status-leds.js` 0.2.1 schickt „Sitzung freigeben“ als JSON. |
| H2 | Manager-Dienst 47392, `/zentral/*`: `null` erlaubt, kein Aktions-Kopf. | `/zentral/*` ist keine Ausnahme mehr vom F1-Tor: `null` fremd, Schreiben nur mit `X-KC-Aktion: 1` und JSON, Vorabfrage über `vorabfrage()`. `pc-manager/kc-zentral.js` 0.1.1 schickt den Kopf. Doku: `ZENTRAL_HERKUNFT.md`. |
| H3 | Reklamation mit Auszahlung hängte den Bon an den Zwischenspeicher, bevor gespeichert war: bei Speicherfehler Phantom-Bon, doppelte Bonnummer. Keine Fenstersperre. | `recordComplaintRefund` arbeitet mit einer Kopie (wie G8 beim Storno), führt nach dem `await` mit nachgeladenen Bons zusammen und prüft `KCKasseFenster.gesperrt()`. |
| H5 | Übungsbuchungen „Auf Konto“ standen im offenen Betrag und in der Sammelrechnung. | `kcAccountOpenAmount` und `kcCreateInvoice` filtern `training`. Übungsbuchungen bleiben im Speicher, kommen aber nie in eine echte Rechnung. |
| H6 | Demodaten landeten im Finanzamt-Export und verschoben die Z-Nummern. | `pc-manager/kc-dsfinvk-export.js` 1.2.1 entfernt Datensätze mit `demo:true` bzw. Quelle `demodaten` aus Bons, Abschlüssen, Trinkgeld und Entnahmen, bevor der Kern rechnet. Die Zahl steht in der Datenquelle und damit im Prüfbericht. Der Export-Kern 1.4.3 bleibt unverändert. |
| M1 | Parken umging die Trainings-Sperre. | `parken()` merkt den Modus, `holen()` holt nur im selben Modus. Geparkte Bons von vor r143 tragen keinen Modus: Sie gelten als echte Bons. |
| M2 | Ein geholter Bon blieb bei vollem Speicher geparkt und ließ sich zweimal buchen. | `holen()` trägt den Bon zuerst aus der Parkliste aus und prüft das Schreiben. Scheitert es, bleibt alles wie es war, mit sichtbarer Meldung. `kc-oberflaechen-anwenden.js` 0.9.27. |
| M8 | Ein Service-Worker-Wechsel lud die Kasse sofort neu, auch mit offenem Bon. | `controllerchange` ruft `KCProgrammVersion.neuLadenAnfordern()` auf. Neu geladen wird erst in der Ruhepause. Ohne das Modul (Schulung) wird gewartet, bis Warenkorb und Dialoge leer sind. |

## Bewusst nicht geändert

- **K1, K2, M12:** warten auf den Steuerberater.
- Vorgaben: PIN vierstellig, KCManagerAppVersion „V0.31.2.5“, Becher 7 %, Pfand 19 %, Trinkgeld = TrinkgeldAN mit Schlüssel 5,
  Pfandspende und EC-Karte, Spenden nicht separat melden.
- **Kein Pflichtkopf `X-KC-Aktion` auf 47391:** Ältere, noch zwischengespeicherte Kassenseiten senden ihn nicht. Das wäre ein
  Mischstand nach Regel 16. JSON-Pflicht und Herkunftsprüfung erzwingen dieselbe Vorabfrage.
- Die übrigen Befunde (H4, H7, H8, M3–M7, M9–M19, N1–N27) stehen weiter offen, Reihenfolge laut `PRUEFUNG_FUENF.md` Abschnitt 6.

## Auswirkungen für den Betrieb

- Der Mini-PC braucht die neuen Dienste (`device-companion`, `manager-companion`), damit H1 und H2 wirken.
- Wird die Kasse am PC als Datei per Doppelklick geöffnet (Herkunft `null`), bekommt sie vom Kassen-Dienst keine Antwort mehr,
  ebenso ein so geöffneter PC-Manager bei `/zentral/*`. Laut Starter und Doku wird beides immer über `http://…` geöffnet.

## Definition of Done

- [x] Korrektur an der Quelle, Kasse und Schulung gleich, Rechner neu gebaut (`node tools/rechner-bauen.cjs --pruefen`)
- [x] Build und Modulversionen angehoben, Manifeste und Testpins nachgezogen
- [x] `tests/pruefung-fuenf.test.cjs` grün, Gegenprobe rot, in der CI-Liste
- [ ] am Stand: Kasse am PC und ein Tablet einmal verbinden, Feierabend-Knopf, „Zentrale Datenhaltung“ im PC-Manager öffnen
