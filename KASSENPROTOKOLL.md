# KC-KASSENPROTOKOLL – Meldungen der Kassen als Protokoll

Stand: 17.12.2026 · Wunsch Betreiber

## Was es tut

Was an einer Kasse oben in der Info-Zeile gemeldet wird, wird festgehalten und ist im PC-Manager unter
**Auswertung & Daten → Kassenprotokoll** zu sehen – mit Filtern nach **Kasse, Tag (von/bis), Bediener, Art**
(Erfolg, Hinweis, Warnung, Fehler), **Ereignis** (Bon/Storno, Abschluss, Bediener, Rabatt/Preis, Geld,
Verbindung/Sicherung, Gerät, Sonstiges) und **Suche im Text**. „Als Tabelle speichern“ legt die gezeigten Einträge als CSV ab.

## Sparsam (ausdrücklicher Wunsch)

- **Reine Bedien-Routine wird nicht aufbewahrt:** Artikel in den Warenkorb, Menge geändert, Schein/Münze angetippt,
  Seite geblättert, Artikel gescannt, „Verkauf abgeschlossen“. Die Verkäufe selbst stehen ohnehin in den Umsatzdaten.
  **Warnungen und Fehler werden immer aufbewahrt.**
- Dieselbe Meldung mehrmals hintereinander (innerhalb einer Minute): eine Zeile mit Zähler („× 4“).
- Text höchstens 140 Zeichen. Gesendet wird höchstens einmal pro Minute, in Bündeln (höchstens 25 Zeilen / 6 KB,
  höchstens 4 Bündel je Minute – Verkäufe haben Vorrang).
- Am Stand-PC: eigene schlanke Tabelle `register_log` (eine Zeile je Meldung). Im Ereignis-Eingang bleibt vom
  Bündel nur die leere Hülle (Duplikatschutz), der Inhalt liegt nicht doppelt.
- In der Cloud: **eine** kleine Kopie (letzte 7 Tage, höchstens 1500 Einträge), die überschrieben wird – sie wächst nicht an.
  Hochgeladen wird höchstens alle 15 Minuten und nur, wenn sich etwas geändert hat.

## Nicht im Protokoll

- Schulungskasse, Testmodus und der Rechner. Die Schulungskasse lädt das Modul seit r167, zeichnet aber nichts auf.
- Texte von Nachrichten an Kassen oder Mitglieder (eigenes Fenster, laufen nicht über die Info-Zeile).

## Löschen nach 90 Tagen – nur mit Sicherheitsabfrage

Es wird **nichts von selbst gelöscht**. Sind Einträge älter als 90 Tage, zeigt der PC-Manager das an („n Einträge sind
älter als 90 Tage“). Erst der Knopf „Ältere als 90 Tage löschen …“ und die Rückfrage **„Wirklich löschen??“**
(mit Anzahl und dem Hinweis, dass es endgültig ist) löschen sie. Das Löschen steht danach selbst im Protokoll.
Löschen geht nur am Stand-PC, nicht von zu Hause.

Ablauf nach Regel 10: Analyse (Anzahl, ältester Eintrag) → Auswirkung (endgültig) → Recovery-Punkt (vorher „Als Tabelle
speichern“) → Autorisierung (Rückfrage) → Ausführung → Verifikation (Dienst meldet Rest 0, Ansicht lädt neu) → Audit (Protokollzeile).

## Zu Hause (Fernmodus)

Der PC-Manager zeigt die Kopie des Stands: die letzten 7 Tage, höchstens 1500 Einträge, mit Alter der Kopie.
Gefiltert wird im PC-Manager. Hat der Stand noch nichts hochgeladen: „Stand unbekannt“.

**Voraussetzung:** Migration `supabase/migrations/20261217_kc_stand_spiegel_pfade_kassenprotokoll.sql` in Supabase
einspielen (ein Pfad mehr in der erlaubten Spiegel-Liste; keine neue Tabelle). Ohne sie verwirft die Cloud die Kopie
still – am Stand-PC funktioniert alles trotzdem. Reihenfolge wie üblich: erst Migration, dann Mini-PC, dann PC-Manager.

## Technik

- Kasse: `pos/kc-kassenprotokoll.js` 1.0.0 – hängt sich in `KCMessageCore.add` ein (die eine Stelle, durch die jede
  Meldung der Info-Zeile läuft), Speicher `kc_kassenprotokoll_v1` (höchstens 400 wartende Meldungen; was darüber
  verloren geht, wird gezählt und als Warnung gemeldet). Senden über `KCMeldeweg` als Meldungsart `register_log`,
  erst wenn der Dienst es ankündigt (`settings.kassenprotokoll === true` in den Stammdaten).
- Manager-Dienst: `manager-companion/kassenprotokoll.js`; `GET /kassenprotokoll/liste` (Filter, neueste 2000),
  `GET /kassenprotokoll/spiegel` (Kopie für zu Hause), `POST /kassenprotokoll/alt-loeschen` (nur Stand-PC, nur lokale
  Seite, nur mit `bestaetigt:true`). Uhr der Kasse offensichtlich falsch → Empfangszeit.
- Stand-Brücke: Spiegel-Eintrag `/kassenprotokoll/liste` (15 Minuten). Fernmodus 1.0.7 kennt den Pfad und gibt das Alter mit.
- PC-Manager: `pc-manager/kc-kassenprotokoll-manager.js` 1.0.0 (gleich in `schulung/pc-manager/`).
- Build Kasse `0.31.3.6-r114-kassenprotokoll`.

## Hinweis Datenschutz

Das Protokoll zeigt je Bediener (Pseudonym), wann was an der Kasse gemeldet wurde. Aufbewahrung und Einsicht sind
Sache des Vorstands; Einsicht hat, wer den PC-Manager bedienen darf.

## Definition of Done

- [x] Kasse merkt Meldungen sparsam, sendet gebündelt, sendet nachträglich, nichts an einen alten Dienst
- [x] Dienst: Tabelle, Filter, falsche Uhr, Doppelte, Begrenzungen, Löschen nur mit Bestätigung, fremde Herkunft 403
- [x] PC-Manager: Menüpunkt, alle Filter, Tabelle speichern, „Wirklich löschen??“, Stand unbekannt
- [x] Zu Hause: Kopie mit Altersangabe; Migration liegt bei (Einspielen in Supabase steht aus)
- [x] Test `tests/kassenprotokoll.test.cjs` (62 Prüfungen), Schulungs-PC-Manager gleich, Rechner neu gebaut, Build erhöht
