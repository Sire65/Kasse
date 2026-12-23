# Siebte Prüfung – Korrekturen (r173)

**Stand: 23.12.2026 · Build `0.31.3.6-r173-pruefung-sieben`.** Grundlage: siebte Gesamtprüfung von Kasse und PC-Manager (Stand r171/r172).
Geprüft wurden alle vorhandenen Tests, rund 1.700 zufällige Bons in der echten Kasse, 44 Seiten des PC-Managers und die Bedienung am Bildschirm.
Summen, Rückgeld und Kassenbestand stimmten überall. Die Fehler unten betrafen Zugang, Betrieb über http, die Aufteilung der Mehrwertsteuer in Sonderfällen und den PC-Manager.

Dieses Repo ist öffentlich: keine Namen, Schlüssel, Beträge oder Mitgliederdaten.

## Kasse

| Nr. | Befund | Korrektur |
|---|---|---|
| S1 | Im Fenster „Verwaltung“ stand der Knopf „Adminbereich jetzt öffnen“ – Zugang ohne PIN. | Eigener Schalter `developerAdminAccess` in `shared/runtime-flags.js`, Stand **aus**. Die Kasse entfernt den Knopf. Der Schalter `candidateTestAccess` (Stempeluhr) bleibt unverändert. |
| S2 | Hauptverwalter-PIN am Tablet über http: Anmeldung brach ohne Meldung ab (kein Web-Crypto). | `shared/kc-krypto.js` 1.1.0 rechnet PBKDF2-SHA-256 selbst, wenn Web-Crypto fehlt (gleiches Ergebnis wie Node). Fehler werden sichtbar gemeldet. |
| S3 | Kasse mit Startkarten-Schlüssel über http: jeder Verkauf endete mit „Nicht gebucht“. | `pos/kc-transaction-store.js` 0.3.2: ohne Web-Crypto wird die Zeile unverschlüsselt gespeichert (wie ohne Startkarte), statt die Buchung zu verweigern. |
| S4 | Abgerissene Verbindung zum Bon-Speicher (IndexedDB) blockierte das Buchen bis zum Neuladen. | Verbindung wird neu geöffnet, ein Versuch wird wiederholt; ein fehlgeschlagenes Öffnen wird nicht gemerkt. |
| S5 | Bon-Rabatt nur auf bestimmte Artikel: Die Mehrwertsteuer des Rabatts wurde über alle Artikel des Bons verteilt. Die Summe stimmte, die Aufteilung 19 %/7 % nicht. | Die Rabattzeile nennt die rabattierten Zeilen (`sourceItemKeys`). MwSt-Kern 1.0.2, Import-Kern 0.5.8 (`rabattAufListe`, auch im kompakten Speicher) und Export-Kern 1.5.1 ziehen den Rabatt dort ab. Alte Bons ohne Bezug rechnen wie bisher. |
| S6 | Reklamation einer halben Portion zahlte den vollen Preis aus. | Im Reklamationsfenster gibt es je Zeile den Schalter „½“ (nur bei Artikeln mit halber Portion). Ausgezahlt wird der Halbpreis. `pos/kc-reklamation.js` 0.3.4. |
| S7 | „Reklamationsausgleich“ stand ohne Steuersatz im Bon und war rabattfähig. | Der Ausgleich bekommt den Satz der reklamierten Ware, bei mehreren Sätzen anteilig. Reklamationszeilen sind nie rabattfähig. |
| S8 | Pfandregel „im Preis enthalten“: Kasse und PC-Manager teilten die Steuer verschieden auf. | Beide rechnen das Pfand mit seinem eigenen Satz (wie bei „automatisch“). |
| S9 | X-Bericht: Storno einer Pfand-Spende zählte als zweiter Vorgang. | Zählung bereinigt. Die Zeile einer voll stornierten Helfergruppe (0,00 €) bleibt, wie in r142 (G7) festgelegt und geprüft. |
| S10 | Aktionspreis in Prozent rundete halbe Cent ab. | Rechnung in ganzen Cent. |
| S11 | Feierabend-Fenster zeigte „Failed to fetch“. | Deutsche Meldung. `pos/kc-feierabend.js` 1.0.2. |

## PC-Manager (echt und Schulung)

| Nr. | Befund | Korrektur |
|---|---|---|
| P1 | Doppelte Artikelnummer wurde ohne Warnung gespeichert; leere Nummer oder Bezeichnung wurde zu „ART-1 / Artikel 1“. | Speichern wird abgelehnt, mit Meldung. Groß-/Kleinschreibung zählt nicht. |
| P2 | Minuspreis und drei Nachkommastellen wurden still übernommen; ein nicht erkanntes Komma machte aus einem kleinen Preis einen hundertfachen. | Preis wird auf Cent gerundet. Minuspreis (außer Pfand) und Preise ab 100 € nur nach Rückfrage. |
| P3 | Beschädigte Ablage „Verkäufe“ wurde beim Start still durch einen leeren Stand ersetzt. Andere beschädigte Ablagen legten den PC-Manager mit Skriptfehlern lahm. | Alle Ablagen werden abgesichert gelesen. Der beschädigte Inhalt wird als Kopie aufgehoben, oben steht eine rote Meldung mit „Kopie als Datei speichern“. Ohne Platz für die Kopie wird die Ablage nicht überschrieben. |
| P4 | Wiederherstellung meldete „erfolgreich“, auch wenn das Speichern fehlschlug; unlesbare Datei ergab eine englische Fehlermeldung. | Ergebnis des Speicherns wird geprüft, vorher kein Neuladen. Deutsche Meldung. |
| P5 | Reiter „Praxistest“ war beim Öffnen leer. | Wird beim Start gefüllt. |
| P6 | Zahlart-Filter bot „Karte“ an; „Bar“ zeigte auch den Gutschein-Anteil, ohne es zu sagen. | „Karte“ entfernt, „Bar“ klar benannt. |
| P7 | Gutscheinnummer einer Teilzahlung fehlte im Finanzamt-Export aus dem Manager-Speicher. | Import-Kern 0.5.8 behält die Nummer, Export-Kern 1.5.1 liest sie. |
| P8 | Reklamationsauszahlung stand unter „Entnahmen / Reklamationen“ mit 0,00 €. | Zeigt den Betrag mit dem Hinweis „im Bon gebucht“. |
| P9 | Fernverkehr-Anzeige zeigte „Failed to fetch“. | Deutsche Meldung. |

## Nachtrag r175

| Nr. | Befund | Korrektur |
|---|---|---|
| P10 | Betragsfelder im Artikelformular waren Zahlenfelder des Browsers: bei englischer Systemsprache wurde aus „3,50“ der Preis 350. In r173 nur durch eine Rückfrage ab 100 € abgefangen. | Textfelder mit eigener Prüfung: Komma und Punkt gelten immer, Unsinn wird abgelehnt. Betrifft Verkaufspreis, Halbpreis, Einkaufspreis, Pfandbetrag 1 und 2. |
| T1 | `tests/pruefung-fuenf-manager-speichern.test.cjs` schlug gelegentlich fehl (Schulung lädt nach den Vorführdaten neu). | Der Test wartet, bis die Fenster-Entscheidung gefallen ist. Programm unverändert. |

## Grenzen (bewusst)

- Ohne Web-Crypto (Tablet über http) liegen die Bons unverschlüsselt im Browser des Tablets – wie bei einer Kasse ohne Startkarte. Über https oder localhost wird weiter verschlüsselt.
- Bons, die vor r173 gebucht wurden, tragen keinen Rabatt-Bezug. Ihre Steueraufteilung bleibt, wie sie war.
- Die Sende-Warteschlange des PC-Managers ist weiter nicht Teil der Vollsicherung (beim Zurückspielen könnten sonst schon gesendete Änderungen doppelt gesendet werden). Offen als Entscheidung.

## Nicht geändert – Entscheidung des Betreibers nötig

**Am 23.12.2026 entschieden.** Umsetzung mit r176: `ENTSCHEIDUNGEN_23_12.md`.

- Testmodus kann jeder Bediener einschalten (offen seit 08.10.). → bleibt so.
- Reklamation zum Happy-Hour- oder Aktionspreis (heute: Normalpreis oder halber Preis). → r176: bezahlter Preis vom Original-Bon.
- Taste „EC-Karte · in Vorbereitung“ auf der Zahlen-Seite und Schalter „Kartenzahlung“ im PC-Manager (EC ist entschieden: nein). → r176: ausgeblendet, Code bleibt.
- Reiter „Core-Katalog“ im PC-Manager (Entwickleransicht). → r176: nur für den Hauptverwalter.
- Drei verschiedene „Umsatz“-Zahlen im PC-Manager ohne Erklärung am Bildschirm. → r176: eindeutige Namen und „i“-Erklärung.
- PIN-Prüfwert ohne Salz, Fernbefehle ohne Signatur (geringes Risiko im Standnetz). → bleibt so.
- Update der Kasse (Service-Worker) wechselt nicht in jedem Fall in einem Schritt. → r176: erst alles laden, dann in einem Schritt umschalten.

## Tests

- `tests/pruefung-sieben-kerne.test.cjs` – PBKDF2 gegen Node, Rabatt-Bezug durch Kasse/Import/Speicher, Pfandregel, Gutscheinnummer, Schalter.
- `tests/pruefung-sieben-kasse.test.cjs` – im Browser, Kasse und Schulungskasse, auch ohne Web-Crypto.
- `tests/pruefung-sieben-manager.test.cjs` – im Browser, PC-Manager und Schulung.
- Alle drei stehen in `.github/workflows/kassen-marktbetrieb.yml`. Ältere Tests wurden an die neuen Versionsnummern angepasst.

## Definition of Done (r173)

- [x] Fehler an der Quelle behoben, Schulung angeglichen (`tools/schulung-angleichen.cjs --pruefen`)
- [x] Build und Kennungen erhöht, `tools/stand-setzen.cjs`, `tools/rechner-bauen.cjs`
- [x] neue Tests grün und in der CI-Liste; vorhandene Tests grün
- [ ] am Stand: ein Tablet über http öffnen, Verkauf buchen, Hauptverwalter-PIN eingeben
- [ ] am Stand: eine halbe Portion reklamieren und den Bon ansehen
