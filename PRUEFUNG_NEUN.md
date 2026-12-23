# Neunte Prüfung – Kasse und PC-Manager (23.12.2026)

Geprüft wurde der Stand r177 auf `main`. Korrigiert wurde mit r178.
Dieses Repo ist öffentlich: keine Namen, Schlüssel, Beträge oder Mitgliederdaten.

## Was geprüft wurde

- Alle 358 Testdateien (`tests/*.test.cjs`): grün.
- 600 zufällige Bons in der echten Kasse, alle drei Pfandregeln: keine Abweichung.
- PC-Manager im Browser: Artikel, Warengruppen, Import, Happy Hour, Core-Katalog, Meldungsleiste.
- Kasse im Browser: Reklamation über den Bon (r176) mit Storno, Kombi, Gutschein, Rabatt und geändertem Steuersatz.
- Das Update-Verfahren aus r176.

## Kasse – behoben mit r178

| Nr. | Fehler | Korrektur | Kennung |
|---|---|---|---|
| K1 | Ein Bon ließ sich nach einer Reklamation noch stornieren – das Geld ging zweimal heraus. | Der Storno wird abgelehnt, solange eine Reklamation zu dem Bon gebucht oder im offenen Bon vorgemerkt ist. Vor dem Abrechnen prüft die Kasse die Erstattungszeilen noch einmal. | KC-STORNO-NACH-REKLAMATION, KC-REKLAMATION-VOR-DEM-BUCHEN, KC-REKLAMATION-BON-GESPERRT |
| K2 | Erstattung einer Kombi stand im Bericht „ohne Steuersatz“. | Die Erstattungszeile trägt die Steuersätze des Original-Bons, cent-genau. | KC-REKLAMATION-KOMBI-STEUERSATZ |
| K3 | Ware, die mit einem Gutschein bezahlt war, wurde voll bar erstattet. | Entscheidung Betreiber 23.12.: Der Gutschein-Anteil wird nicht bar erstattet. Die Kasse zeigt den Anteil am Bon und am Auszahlungsknopf. Der Gutschein gilt zuerst als Bezahlung der Ware, nicht des Pfands. Ein ganz mit Gutschein bezahlter Bon erlaubt nur „Ersatz“ oder „Nichts“. | KC-REKLAMATION-GUTSCHEIN-NICHT-BAR |
| K4 | Bon-Rabatt über drei und mehr Zeilen: Erstattung um einen Cent daneben. | Der Rabatt wird wie auf dem Verkaufs-Bon verteilt (je Steuersatz, dann je Zeile mit Restcent). | KC-REKLAMATION-RABATT-CENT |
| K5 | Die Erstattung nahm den heutigen Steuersatz des Artikels. | Sie behält den Steuersatz des Bons. | – |
| K6 | Bon-Suche: Eingabetaste suchte nicht, Übungsbons („T-…“) wurden nicht gefunden. | Eingabetaste sucht; verglichen werden die Ziffern der Bonnummer. | – |
| K7 | Ein offenes Reklamationsfenster galt für das Update als Ruhepause. | Das Fenster ist als Dialog gekennzeichnet und zählt nicht als Ruhe. | – |
| K8 | Der Bezug der Reklamation auf den Original-Bon ging im PC-Manager und im Finanzamt-Export verloren. | Der Bon merkt sich die Original-Bons. Import-Kern 0.5.9 behält sie, Export-Kern 1.5.2 schreibt sie nach `references.csv` und als Notiz an den Bon. | KC-REKLAMATION-BEZUG-AM-BON |
| – | Eine Kombi, deren Bestandteil gelöscht war, wurde weiter verkauft – zum Preis des Rests und ohne dessen Pfand. | Die Kasse bietet eine Kombi nur an, wenn alle Bestandteile im Sortiment sind. Der PC-Manager nennt beim Löschen die betroffenen Kombis. | KC-KOMBI-NUR-VOLLSTAENDIG |

## PC-Manager – behoben mit r178

- Ungültiger Happy-Hour-Preis: Die Leiste zeigte „erfolgreich gespeichert“, obwohl nichts gespeichert war. Jetzt Warnung mit Erklärung.
  Die allgemeine Erfolgsmeldung erscheint nur noch, wenn der Klick selbst keine Meldung gebracht und keine Rückfrage verneint hat.
- Abgebrochenes Löschen meldete „Eintrag wurde gelöscht“. Artikel und Warengruppen fragen nur noch einmal.
- Nach dem Löschen eines Artikels oder einer Warengruppe zeigte das Formular weiter den gelöschten Eintrag; „Speichern“ überschrieb
  den ersten Eintrag der Liste. Jetzt wird der nächste Eintrag geladen.
- Gelöschte Warengruppen kamen nach dem Neuladen zurück. Jetzt Merker wie bei Artikeln (in der Vollsicherung).
  Eine Warengruppe mit Artikeln lässt sich nicht löschen.
- Artikel-Import: Was laut Rückfrage „wegfällt“, kam nach dem Neuladen zurück. Der Import pflegt jetzt die Merker.
- Der Reiter „Core-Katalog“ blieb nach einem Besuch der Seite „Happy Hour“ leer.
- Ein im Artikelformular gespeicherter Preis wurde beim nächsten Start von einer älteren, schon angewendeten Preisänderung
  überschrieben. Angewendet wird nur noch, was neu fällig geworden ist. Noch nicht fällige Änderungen eines gelöschten Artikels entfallen.
- Dieselbe Nummer in anderer Groß-/Kleinschreibung ergab nach dem Neuladen einen Doppelartikel.
- „0 50“ wurde als 50,00 gelesen. Leerzeichen gelten nur noch als Tausendertrenner.
- Geplante Preisänderung ab 100,00: dieselbe Rückfrage wie im Artikelformular.
- Ein Austauschpaket konnte „Kartenzahlung“ bis zum Neuladen wieder einschalten.
- Erklärtexte der Umsatz-Zahlen nennen die Reklamationen; „Finanzamt-Export“ nennt Personal, Helfer und Übungsbons.

## Nicht behoben

- **Update-Verfahren (r176):** Ein zweites offenes Fenster der Kasse blockiert das Update; der Wechsel auf den neuen Stand kann bis zu
  fünf Minuten dauern; über http gibt es kein Update über den Zwischenspeicher. Das liegt am Verhalten des Browsers. Empfehlung für
  den Betrieb: je Tablet nur ein Fenster der Kasse, nach einem Update einmal neu laden.
- Geparkte Bons mit Erstattungszeilen zählen nicht als „vorgemerkt“. Die Prüfung vor dem Abrechnen fängt das ab.
- Das alte Reklamationsformular ohne Bon ist von der Storno-Sperre nicht erfasst (kein sicherer Bezug zum Bon).
- Der Gutschein wird bei einer Reklamation nicht wieder aufgeladen (nicht verlangt).
- Löschungen im PC-Manager werden nicht als eigene Meldung an die Cloud gesendet; sie gelten über den nächsten Katalog-Stand.
- TSE-Befunde T1 bis T11 aus `PRUEFUNG_ACHT.md` (der Schalter ist aus).

## Tests

`tests/pruefung-neun-kasse.test.cjs`, `tests/pruefung-neun-manager.test.cjs`, `tests/pruefung-neun-kombi.test.cjs`,
`tests/pruefung-neun-kerne.test.cjs` – alle in `.github/workflows/kassen-marktbetrieb.yml`.
