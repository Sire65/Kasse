# KC-VERSIONSSTAND – ein Programmstand für Kasse und PC-Manager

Stand: 17.12.2026 · Wunsch Betreiber („saubere Versionskennzeichnung, Kassen und Manager gleicher Stand“)

## Vorher

- PC-Manager-Kopf: „V0.31.3.6 Repair 63“ aus dem zentralen Release-Manifest, seit Juli/September nicht mehr gepflegt.
- Kasse: „V0.31.3.6 Repair 12 · Build 0.31.3.6-r114-…“ – eigener Zähler.
- Update-Meldung im PC-Manager vergleicht `update.buildId` mit GitHub main; die Nummer stand seit 18.09. still → nie eine Meldung.

## Jetzt

- **Eine Quelle:** die Build-Kennung der Kasse in `pos/index.html` (`app.js?build=0.31.3.6-rNNN-name`), die ohnehin bei jeder
  Änderung hochgezählt wird. `node tools/stand-setzen.cjs` trägt denselben Stand ins Release-Manifest ein
  (`stand: { nummer, kasseBuild, datum }`, alle vier Dateien) und zählt `update.buildId` hoch (JJJJMMTTNN).
- **Kasse** zeigt unter „Version“: `V0.31.3.6 · Stand r115` (volle Kennung im Hinweistext).
- **Ohne PIN sichtbar** (r209, KC-STAND-SICHTBAR): „Stand r209“ auf dem Startbild, unter dem Ziffernblock und auf der Sperrseite der Schulung.
- **PC-Manager-Kopf:** `KC MarktKasse · V0.31.3.6 · Stand r115 · 17.12.2026`.
- **Vergleich:** Die Kasse meldet ihren Stand im Lebenszeichen (`version`, kc-sync-live-event 0.9.1). Läuft eine Kasse mit einem
  anderen Stand, steht im Kopf „⚠ Kasse 2: anderer Stand“ und im Infofenster der Kasse die Zeile „Version“ gelb mit Handlung
  („Kasse neu laden“ / „PC-Manager aktualisieren“). Gleicher Stand: grün „wie der PC-Manager“.
  Meldet eine Kasse keinen Stand (ältere Fassung), bleibt er **unbekannt** – nie „gleich“. Trainingskassen und Meldungen,
  die älter als 2 Minuten sind, lösen keinen Hinweis aus.
- **Update-Meldung:** weil `update.buildId` jetzt mitläuft, meldet der PC-Manager „Update verfügbar“, sobald auf GitHub main
  ein neuerer Stand liegt (bestehende Prüfung `update-check.js`, unverändert, nur lesend).

Unverändert: Release-Angaben des Manifests (`releaseVersion`, `displayVersion` „Repair 63“ – stehen weiter im Hinweistext des
Kopfs und in der Schulung), Selbsttest der Kasse (`VERSION`), „Prüfhinweise“ im Kopf (derzeit: REL-006, praktische
Sichtprüfung der TV-Präsentation offen).

## Bei jeder Änderung

1. Build der Kasse hochzählen (wie bisher). 2. `node tools/stand-setzen.cjs`. 3. `node tools/rechner-bauen.cjs`.
Vergisst man Schritt 2, schlägt `tests/versionsstand.test.cjs` fehl.

## Grenzen

- Zu Hause (Fernmodus) kommen keine Lebenszeichen an – der Stand der Kassen ist dort unbekannt.
- Der Vergleich gilt für Kassen; Mini-PC-Dienst und Fernseher sind nicht Teil dieser Angabe.

## Definition of Done

- [x] Eine Quelle, Werkzeug, Test gegen Auseinanderlaufen (auch Schulungskopie, Rechner)
- [x] Kasse und PC-Manager zeigen dieselbe Stand-Nummer; PC-Manager nennt abweichende Kassen; unbekannt bleibt unbekannt
- [x] Update-Nummer läuft mit
- [x] Test `tests/versionsstand.test.cjs` (37 Prüfungen) in CI, Schulungs-PC-Manager gleich, Build r115
