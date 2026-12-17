# PC-Manager – Handbuch (KC-PCM-HANDBUCH)

Stand 17.12.2026 · Handbuch Version 1 · für Standleitung und Vertretung (keine Programmierer)

Ergebnis: `KC_PC-Manager_Handbuch_V1.pdf` (A4, rund 29 Seiten, rund 3,4 MB).

## Dateien

| Datei | Zweck |
|---|---|
| `inhalt.html` | Text des Handbuchs (Quelle). `<b class="ui">…</b>` = wörtliche Beschriftung aus dem Programm. Platzhalter `{{…}}` setzt `bauen.cjs` ein. Stichwortverzeichnis als JSON am Ende. |
| `stil.css` | Aussehen (Club-CD: Weinrot `#741521`, Georgia-Überschriften). |
| `fotos.cjs` | Nimmt die Bildschirmfotos auf → `bilder/*.jpg` und `bilder/programm.json` (Versionsanzeige, Menü, abgewiesene Adressen). |
| `bauen.cjs` | Prüfschritt + PDF. Inhaltsverzeichnis und Stichwortverzeichnis bekommen ihre Seitenzahlen aus dem fertigen PDF (pdf.js aus `pc-manager/vendor/pdfjs`). |

## Bauen

```
node docs/pc-manager-handbuch/fotos.cjs                     # nur nötig, wenn sich das Programm geändert hat
node docs/pc-manager-handbuch/bauen.cjs                     # Prüfschritt + PDF
node docs/pc-manager-handbuch/bauen.cjs --nur-pruefen       # nur Prüfschritt
node docs/pc-manager-handbuch/bauen.cjs --vorschau ORDNER   # zusätzlich jede Seite als PNG (Sichtkontrolle)
```

Playwright/Chromium liegt global (`NODE_PATH=/opt/node22/lib/node_modules`); keine Zusatzpakete.

## Namen der Bereiche umstellen

Am Anfang von `bauen.cjs`:

```js
const NAME_VERWALTUNG = 'Verwaltung';        // Knopf + Überschrift, pc-manager/kc-admin-center.js
const NAME_HAUPTROLLE = 'Hauptverwalter';    // Seite „…-Zugang“, pc-manager/index.html (Notfallzugang)
```

Wird eine Beschriftung im Programm umbenannt: hier ändern, `fotos.cjs` und `bauen.cjs` laufen lassen.
Der Prüfschritt schlägt fehl, solange ein Name nicht wörtlich im Programm steht.

## Prüfschritt (läuft bei jedem Bauen)

1. Jede `<b class="ui">`-Beschriftung muss wörtlich in `pc-manager/`, `shared/`, `pos/`, `starter/`,
   `markt-kasse-suite/backend-source/` oder `cores/` stehen (ohne `vendor/`, `*.min.js`, Daten). Sonst Abbruch.
2. Das Wort „Admin“ darf im Text nicht vorkommen (Wunsch Betreiber). Die Bildschirmfotos prüft das nicht –
   dort steht derzeit noch „Admin-Bereich“ oben in der Seitenleiste (`pc-manager/manager-navigation-extras-v011.js`).
3. Alle Bilder müssen geladen sein, kein Platzhalter darf offen bleiben, Seitenzahlen müssen sich stabilisieren.

## Sicherheit bei den Fotos

- Chromium mit `--no-proxy-server` und `--host-resolver-rules` (Supabase, Workers, GitHub Pages, GitHub-API → 0.0.0.0).
- Jede Anfrage läuft durch `route('**/*')`: nur `localhost`/`127.0.0.1`, `data:` und `blob:` gehen durch, alles andere wird
  abgebrochen und in `bilder/programm.json` unter `abgewiesen` aufgelistet.
- Eigener kleiner Webserver nur auf 127.0.0.1, erster freier Port ab 8950. Der Manager-Dienst (Port 47392) läuft **nicht**:
  Alles, was ihn braucht, erscheint so, wie der PC-Manager es ohne ihn zeigt (rot/„unbekannt“). Nichts wird nachgestellt.
- Keine Anmeldung, keine Konten, keine Geheimnisse. Master-PIN nur im Wegwerf-Browser des Laufs. Zahlen aus dem Programm-Knopf
  „Demodaten erzeugen“ (Pseudonyme, als Demo markiert). Die Supabase-Projektkennung im Anmeldefenster wird im Foto unscharf gemacht.

## Nicht fotografiert (Beschreibung aus dem Code und den Begleittexten)

Feierabend-Karte und 🌙-Knopf (nur mit Manager-Dienst), Zettel-Seite `kassen-zettel.html`, Fernmodus-Leiste zu Hause,
Fern-Tagesabschluss-Rückmeldungen und „Als Irrtum kennzeichnen“, Verzehraufstellungs-Fenster, Money-Butler-Übergaben,
Händlerausweise/Dienstplan (laufen im Hintergrund).

## Definition of Done

- [x] Text in einfacher Sprache, Du-Form, Gliederung nach Markttag
- [x] 22 Bildschirmfotos mit nummerierten Marken, Legende je Bild
- [x] Prüfschritt: 191 Zitate gegen den Code, kein „Admin“ im Text
- [x] Inhalts- und Stichwortverzeichnis mit echten Seitenzahlen
- [x] Sichtkontrolle der Seiten (Vorschau-Bilder)
