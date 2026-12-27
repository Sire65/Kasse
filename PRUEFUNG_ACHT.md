# Achte Prüfung – Kasse und PC-Manager (23.12.2026)

Geprüft wurde der Stand r175 auf `main`. Korrigiert wurde mit r177.
Dieses Repo ist öffentlich: keine Namen, Schlüssel, Beträge oder Mitgliederdaten.

## Was geprüft wurde

- Alle 354 Testdateien (`tests/*.test.cjs`): grün.
- 749 zufällige Bons in der echten Kasse (255 davon storniert), alle drei Pfandregeln: Summen, Rückgeld,
  Soll-Bestand und Mehrwertsteuer stimmen.
- 3.322 Bons im Vergleich Kasse gegen PC-Manager: keine Abweichung.
- Die Korrekturen aus der siebten Prüfung (r173) erneut nachgestellt: halten.
- PC-Manager im Browser: alle Menüpunkte, Vollsicherung und Wiederherstellung, beschädigte Ablagen, Artikelformular.
- Neuer Teil „TSE über Cloud“ (r174) gegen den Nachbau im Repo.

## Mit r177 behoben (PC-Manager, echt und Schulung)

| Nr. | Befund | Korrektur |
| --- | --- | --- |
| A1 | Die Happy-Hour-Prüfung las den Normalpreis mit einer eigenen Umwandlung. „3,50 €“ und „1.234,56“ galten als 0 – ein Happy-Hour-Preis über dem Normalpreis wurde gespeichert. | `kc-happyhour-manager.js` 0.1.1 nutzt dieselbe Umwandlung wie das Artikelformular (`kcmBetrag`). |
| A2 | Ein gelöschter Standardartikel kam beim nächsten Start aus dem Katalog zurück, obwohl die Sicherheitsabfrage „lässt sich nicht rückgängig machen“ sagt. | Der Manager merkt sich gelöschte Artikelnummern (`kcm_articles_geloescht_v1`, Teil der Vollsicherung). Aus Kasse, Katalog und Standard werden sie nicht mehr ergänzt. Dieselbe Nummer neu anlegen hebt den Merker auf. |
| A2b | Die drei Pfand-Rücknahme-Artikel legt das Programm bei jedem Start wieder an; Löschen war nur scheinbar. | Löschen wird mit Klartext abgelehnt („Aktiv“-Haken entfernen statt löschen). |
| A3 | Betragsfelder: „1.234“ wurde zu 1,23, „1,5.0“ zu 15,00, „2,999“ still gerundet; leerer Verkaufspreis wurde 0,00 €; Minus-Einkaufspreis, Minus-Pfand und ein Halbpreis über dem Verkaufspreis wurden angenommen. | Mehrdeutige Eingaben werden abgelehnt (höchstens zwei Nachkommastellen, Einkaufspreis vier). Leerer Verkaufspreis, Minus-Werte und zu hoher Halbpreis werden mit Klartext abgelehnt. Preis 0 bleibt möglich. |
| A4 | Gespeicherte Preise erschienen beim Bearbeiten als „3.5“. | Anzeige deutsch mit Komma („3,50“). |
| A5 | „Happy-Hour-Preis“ und „Neuer VK-Preis“ waren noch Zahlenfelder des Browsers; ein leeres Feld „Neuer VK-Preis“ plante eine Preisänderung auf 0,00 €. | Textfelder mit derselben Prüfung; leeres Feld wird abgelehnt. |
| A6 | „Neu“ ließ den Halbpreis des zuvor gezeigten Artikels stehen. | „Neu“ leert das Feld. |

Test: `tests/pruefung-acht-manager.test.cjs` (läuft in der Kassen-Prüfung).

## Behoben mit r196: TSE über Cloud (r174)

T1 bis T11 sind behoben und stehen in `tests/tse-pruefung-acht.test.cjs`, weiter nur gegen den Nachbau geprüft. Grenzen: Entnahmen ohne
steuerliche Einordnung lehnt der Dienst weiter ab (offen als M12), sie halten aber nichts mehr auf. Der Merker gegen doppeltes Signieren (T2)
braucht im Cloudflare-Speicher bis zu einer Minute, bis er überall sichtbar ist. Die Passwortsperre (T9) gilt je laufender Instanz.
Die folgende Beschreibung gilt für die Stände davor.

Der Schalter an der Kasse ist standardmäßig aus; dann geht keine Anfrage an den Dienst. Auch eingeschaltet wird
jeder Verkauf sofort gebucht. Diese Punkte sind vor dem Einschalten zu beheben (nur gegen den Nachbau geprüft):

- T1 Gewöhnliche Entnahmen haben keine Vorgangsdaten, der Dienst lehnt sie dauerhaft ab. Die Kasse versucht je
  Runde nur die ersten 20 Einträge – danach wird kein ausgefallener Verkauf mehr nachsigniert.
- T2 Derselbe Vorgang kann bei zwei Anbietern signiert werden (Merker wird nur bei mehreren eingeschalteten
  Anbietern gelesen; ein fehlgeschlagenes Schreiben des Merkers wird verschluckt).
- T3 `einrichten.mjs tse-anlegen`: Abbruch mittendrin verliert die PUK; ein neuer Versuch legt eine weitere TSE an.
- T4 Signaturen aus der Testumgebung stehen ohne Testhinweis auf dem Bon.
- T5 Zeitlimit der Kasse (2 s) gegen bis zu vier Aufrufe nacheinander beim Anbieter.
- T6 Unlesbare Konfiguration sperrt die Verwaltung aus (HTTP 500).
- T7 Hinterlegtes Passwort eines Anbieters der Art „relay“ geht an eine geänderte Adresse.
- T8 Art `constructor`/`toString` führt zu HTTP 500.
- T9 Keine Sperre nach falschen Passwörtern; `/health` ohne Zwischenspeicher bei Ausfall.
- T10 Gleiche Vorgangskennung mit anderen Vorgangsdaten: Antwort nennt die neuen Daten zur alten Signatur.
- T11 Kasse nimmt `http://` als Dienstadresse an; „Verbinden“ ist während der Wartezeit nicht gesperrt.

## Nicht geprüft

Echter TSE-Anbieter, echte Cloud, echter Bondruck, echte Tablets am Stand.
