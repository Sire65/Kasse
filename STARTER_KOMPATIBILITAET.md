# STARTER-KOMPAT-001: Zwei Paketlisten, damit kein Kassen-PC am Update hängen bleibt

Stand: 03.12.2026

## Befund

Seit RECHNER-001 (29.11.2026) steht der neue Ordner `rechner/` in `stand-paket.json`. Starter, die vor
RECHNER-001 installiert wurden, prüfen jeden Pfad gegen ihre eigene, ältere Ordnerliste
(`starter/kc-paket.js`, `pruefeListe`) und lehnen bei einem unbekannten Ordner **die ganze Liste** ab.
Folge: „Update nicht möglich: Paketliste enthält unzulässigen Pfad: rechner/…“ – diese Kassen-PCs
bekamen seit dem 29.11. kein Update mehr und starteten die alte Version.

## Lösung

| Datei auf GitHub Pages | Für wen | Inhalt |
|---|---|---|
| `stand-paket.json` | alte Starter (vor RECHNER-001) | alle Programmdateien **ohne** Ordner, die alte Starter nicht kennen (zurzeit nur `rechner/`) |
| `stand-paket-voll.json` | neue Starter | alle Programmdateien |

- Beide Listen tragen dieselbe Version; die Kennung (Fingerabdruck) unterscheidet sich.
- Die kompatible Liste enthält den **neuen Starter**. Ein alter Starter installiert sie, ersetzt sich dabei
  selbst (wie bisher nach jedem Update) und holt beim nächsten Start über `stand-paket-voll.json` nur noch
  die fehlenden `rechner/`-Dateien nach.
- Neue Starter lesen zuerst `stand-paket-voll.json`; fehlt sie (HTTP 404), nehmen sie `stand-paket.json`.
- Neue Starter **überspringen unbekannte, harmlose Pfade** (einfacher relativer Pfad, kein `..`, kein `\`,
  kein Laufwerk, keine gesperrte Datei) und vermerken sie in `uebersprungen`, statt die Liste abzulehnen.
  Gefährliche Pfade lehnen die Liste weiterhin ab.

## Regeln für künftige Änderungen

- Neue Ordner kommen nur in `ORDNER` (`starter/kc-paket-regeln.js`), **nie** in `ORDNER_ALTSTARTER`
  (eingefroren). So bleibt `stand-paket.json` für alte Starter immer annehmbar.
- Beide Listen erzeugt `node tools/stand-paket.js`; der Workflow `stand-paket.yml` checkt beide ein.
- `tests/altstarter/` enthält den unveränderten Starter vor RECHNER-001. `tests/kc-starter.test.cjs`
  prüft damit: alter Starter lehnt die volle Liste ab, nimmt die kompatible an, erneuert sich, und der neue
  Starter lädt danach nur `rechner/` nach.

## Hinweis Marktsperre

`starter/update-standard.json` sperrt Updates am Stand vom 04.12. bis 14.12.2026. Ein Kassen-PC, der nur am
Stand startet, holt das Update in dieser Zeit nur nach Freigabe im PC-Manager (oder beim Start zu Hause).
