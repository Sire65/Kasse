# Bearbeitbare Weihnachtsmarkt-Präsentation V1

## Umfang

- 28 TV-Folien im Format 16:9 für einen 43-Zoll-Fernseher.
- Begrüßung und Vorstellung des Köcheclubs.
- Gruppenfoto-Folie.
- 18 einzelne Mitgliedsfolien mit austauschbarem Foto, bearbeitbarem Namen und eigenem Spruch.
- Zentrale Mitgliedertabelle: Namen bearbeiten, Sprüche auswählen oder zwischen Personen verschieben.
- Aufgaben des Köcheclubs, laufende Projekte, Wetter und Bühnenprogramm.
- Getrennte Tabellenfolien für alkoholische Getränke, alkoholfreie Getränke und Speisen.
- Rezeptfolie „Eierlikörpunsch à la Köcheclub“ mit 1 Teil Eierlikör und 3 Teilen Weißwein.

## Hintergründe

Jede Folie besitzt im Eigenschaftenbereich die Karte **Weihnachtsmarkt-Hintergrund**. Zur Auswahl stehen:

1. Weihnachtsmarkt · Foto
2. Winterwald · Grün/Gold
3. Festlich · Bordeaux
4. Winternacht · Blau
5. Hell · Creme/Gold
6. Eigenes Hintergrundbild per Datei-Upload

Ein ausgewählter Hintergrund kann auf die aktuelle Folie oder mit **Hintergrund für alle 28 Folien übernehmen** auf die komplette Präsentation angewendet werden. Die Deckkraft ist regelbar.

## Mitglieder bearbeiten

1. Gewünschte Mitgliedsfolie auswählen.
2. Auf **Foto austauschen** klicken und ein Passfoto wählen.
3. Den Platzhalternamen direkt auf der Folie oder im Eigenschaftenbereich ersetzen.
4. Den Spruch direkt auf der Folie oder im Eigenschaftenbereich anpassen.
5. Foto, Name und Spruch können verschoben, skaliert und gedreht werden.
6. Über **18 Mitglieder und Sprüche** können alle Zuordnungen in einer Tabelle geprüft und geändert werden.

Beim Ändern eines Spruchs in der Tabelle wird eine bereits verwendete Aussage
mit der bisherigen Aussage der ausgewählten Person getauscht. Dadurch bleiben
alle 18 Sprüche eindeutig, können aber jederzeit einer anderen Person
zugeordnet werden.

## Preislisten und Rezept

- Die Tabellen lesen Name und Preis aus den Artikelstammdaten des PC Managers.
- Kurze Beschreibungen werden aus den freigegebenen Artikelinformationen
  übernommen; solange dort noch keine Beschreibung hinterlegt ist, verwendet
  die Vorlage einen klar gekennzeichneten Standardtext.
- Getränkepreise werden ohne Pfand dargestellt.
- Fußnote alkoholische Getränke:
  `Alle Getränkepreise ohne Pfand · zzgl. 2,00 € Pfand je Glas / Feuerzange.`
- Fußnote alkoholfreie Getränke:
  `Alle Getränkepreise ohne Pfand · zzgl. 2,00 € Pfand je Glas.`

## Schlussfolie nur am letzten Abend (04.12.2026)

Die Schlussfolie „Danke und auf Wiedersehen 2027“ mit Feuerwerk und Lasershow erscheint nur am **letzten Abend,
13.12.2026, ab 16:00 Uhr** (deutsche Zeit; Betreiber 09.12.2026: „Ab 16.00 Uhr mit Feuerwerk und Lasershow“, vorher 17:00). Davor und danach ist sie in keinem Durchgang. Läuft die Präsentation schon
seit dem Nachmittag, kommt die Folie ab 16:00 mit dem nächsten Durchgang von selbst dazu, ohne Neustart.
Zum Ausprobieren an anderen Tagen: `?finale=1` an die Adresse hängen.
Datum und Uhrzeit stehen in `tools/tv-endversion-bauen.cjs` (`LETZTER_ABEND`, `LETZTER_ABEND_AB_STUNDE`);
Test: `tests/tv-letzter-abend.test.cjs`.

## Schutz vorhandener Daten

Beim manuellen Laden der Vorlage wird die bisherige TV-Präsentation im lokalen Speicher gesichert. Auf einem neuen, noch leeren Stand wird die Weihnachtsmarkt-Präsentation automatisch eingerichtet. Vorhandene Präsentationen werden nicht automatisch überschrieben.

## Redaktionell zu ergänzen

- Echtes Gruppenfoto und 18 Mitgliederfotos
- die zwei noch unbekannten Mitgliedsnamen sowie Ruths Nachname
- laufende Projekte und Spendenzwecke
- Bühnenprogramm mit Uhrzeiten
- aktuelle Getränke- und Speisenpreise
- Freigabe des Eierlikörpunsch-Rezepts durch den Köcheclub
