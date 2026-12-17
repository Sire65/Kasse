# KC-KASSE-PERSOENLICH – Persönliche Einstellungen je Bedienung

Stand: 17.12.2026 · Wunsch Betreiber

## Was es tut

Jede Bedienung stellt sich die Kasse einmal so ein, wie sie es mag, und findet das an **jeder** Kasse wieder.

1. Eigenen Namen als Bediener wählen.
2. **MEHR → ⚙ Einstellungen**: unten alles antippen, wie man es mag (Kassenton, Artikel nebeneinander,
   Ansicht, Kopfzeile, Mengenfenster, grüner Haken, Erinnerung, Zum Fertigmachen).
3. Oben im grünen Kasten auf **💾 So für mich merken** tippen.

Die Kasse gibt das über den vorhandenen Meldeweg (Kassen-Dienst → Manager-Dienst am Stand-PC) weiter.
Der Stand-PC merkt es sich und schickt es mit den Stammdaten an alle Kassen (spätestens nach rund 1 Minute).

## Übernehmen

| Wie kommt die Bedienung an die Kasse? | Was passiert |
|---|---|
| Name per Taste gewählt | Frage: „Möchtest du deine persönlichen Einstellungen übernehmen?“ – Ja / Nein |
| Stechuhr eingecheckt oder Bediener-Ausweis gescannt | Einstellungen werden ohne Frage geladen, Meldung in der Kopfzeile |
| Danach „Team“ oder jemand ohne eigene Einstellungen | Die Kasse stellt sich wieder so, wie sie vorher war |
| Kasse wird neu gestartet | Startet mit „Team“ und dem Stand der Kasse |

Im Kasten gibt es außerdem **↩ Meine laden** (wenn gerade etwas anders eingestellt ist) und **🗑 Löschen**.

## Was persönlich ist – und was nicht

Persönlich: Kassenton, Artikel nebeneinander (3 / 4 / Automatisch), Ansicht, Kopfzeile, Mengenfenster,
grüner Haken, Erinnerung „Verkauf abschließen“ samt Zeit, Zum Fertigmachen (drei Schalter).

Nicht persönlich (bleibt Sache der Kasse bzw. des Vorstands): Akku-Warnung, Oberfläche des Geräts,
Pluszeichen, Preise, Artikel, alle verdeckten Einstellungen.

## Technik

- `pos/kc-persoenlich.js` (gleich in `schulung/pos/`), Version 1.0.0. Liest und setzt ausschließlich über die
  Zeilen von MEHR → Einstellungen (`KCBedienungFarbig.einstellZeilen()`), also über das jeweils zuständige
  Modul – kein zweiter Speicher für die Einstellungen selbst. Eigener Speicher `kc_persoenlich_v1` nur für:
  Gemerktes je Bedienung, noch zu Sendendes, Stand der Kasse vor dem Übernehmen.
- `pos/kc-bedienung-farbig.js` 0.1.8: neue Zeile „Kassenton“, Schnittstellen `einstellZeilen`, `einstellungenNeu`.
- `pos/app.js`: `confirmOperator` meldet den Wechsel an `KCPersoenlich.bedienerGewechselt(profil, quelle)`.
- Manager-Dienst: `manager-companion/bediener-einstellungen.js`, Tabelle `operator_prefs` (SQLite am Stand-PC,
  `CREATE TABLE IF NOT EXISTS`, keine neue Schema-Version). Neue Meldungsart `operator_prefs`; der neueste
  Stand gewinnt; nur einfache Schalterwerte (höchstens 30, je höchstens 40 Zeichen). Auslieferung als
  `settings.operatorPrefs` in den Stammdaten, Revision steigt bei jeder Änderung.
- Die Kasse sendet erst, wenn der Dienst am Stand-PC die Liste mitschickt (auch leer). Ein älterer Dienst würde
  die Meldung endgültig abweisen – so bleibt sie liegen und wird nachgesendet.
- Gespeichert wird nur die Kennung der Bedienung (Pseudonym aus dem PC-Manager) mit Schalterwerten –
  keine Namen von Mitgliedern, keine Verkaufsdaten.
- Build `0.31.3.6-r113-persoenlich`.

## Voraussetzung am Stand

Der Dienst am Stand-PC (Mini-PC) muss diese Version haben, und der PC-Manager muss mindestens einmal
Stammdaten gesendet haben. Bis dahin gilt Gemerktes nur an der Kasse, an der es gemerkt wurde.

## Definition of Done

- [x] Kasten „Persönliche Einstellungen“ unter MEHR → Einstellungen, Team bekommt nur den Hinweis
- [x] Merken, Laden, Löschen; Nachsenden ohne Verbindung; kein Senden an einen alten Dienst
- [x] Taste: Frage; Stechuhr/Ausweis: ohne Frage; Team: Stand der Kasse zurück; Neustart: Stand der Kasse
- [x] Manager-Dienst: annehmen, neuester Stand gewinnt, falsche Uhr, ungültige Eingaben, Verteilung, Löschen
- [x] Tests: `tests/kasse-persoenlich.test.cjs` (Kasse und Schulungskasse), `tests/bediener-einstellungen.test.cjs`
- [x] Schulungskasse gleich, Rechner neu gebaut, Build erhöht
