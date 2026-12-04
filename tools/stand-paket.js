#!/usr/bin/env node
'use strict';
// Erzeugt stand-paket.json: die Liste aller Dateien, die der Kassen-PC (Stand) und der PC-Manager zu Hause
// brauchen, mit SHA-256 und Größe. Der Starter (starter/kc-starter.js) lädt beim Start diese Liste von
// GitHub Pages und holt nur geänderte Dateien.
// STARTER-KOMPAT-001 (03.12.2026): zwei Listen - stand-paket-voll.json (alles, für neue Starter) und
// stand-paket.json (ohne Ordner, die Starter vor RECHNER-001 nicht kennen; gleiche Version). Aufruf: node tools/stand-paket.js  (schreibt die Datei neu)
//                                                    node tools/stand-paket.js --pruefen  (Exit 1, wenn veraltet)
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFileSync } = require('child_process');
const WURZEL = path.join(__dirname, '..');
const { istPaketDatei, fuerAlteStarter, ORDNER, LISTE_KOMPATIBEL, LISTE_VOLL, normiert, kennungVon, hatFrontMatter } = require('../starter/kc-paket-regeln');
const DATEI = path.join(WURZEL, LISTE_KOMPATIBEL);
const DATEI_VOLL = path.join(WURZEL, LISTE_VOLL);

function dateienListe() {
  const alle = execFileSync('git', ['ls-files', '-z'], { cwd: WURZEL }).toString('utf8').split('\0').filter(Boolean);
  return alle.filter((p) => istPaketDatei(p) && fs.existsSync(path.join(WURZEL, p))).sort();
}

function erzeuge() {
  const dateien = {};
  for (const p of dateienListe()) {
    const inhalt = normiert(p, fs.readFileSync(path.join(WURZEL, p)));
    if (hatFrontMatter(inhalt)) continue;
    dateien[p] = { s: crypto.createHash('sha256').update(inhalt).digest('hex'), g: inhalt.length };
  }
  const kennung = kennungVon(dateien);
  let alt = null; try { alt = JSON.parse(fs.readFileSync(DATEI_VOLL, 'utf8')); } catch (e) { /* neu */ }
  const version = alt && alt.kennung === kennung ? alt.version : `${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '').replace(/^(\d{8})(\d{4})$/, '$1-$2')}-${kennung.slice(0, 6)}`;
  const erstellt = alt && alt.kennung === kennung ? alt.erstellt : new Date().toISOString();
  return { format: 'KC_STAND_PAKET_1', version, kennung, erstellt, anzahl: Object.keys(dateien).length,
    bytes: Object.values(dateien).reduce((s, d) => s + d.g, 0), dateien };
}

// Kompatible Liste: dieselbe Version, nur Dateien, die auch Starter vor RECHNER-001 annehmen.
function erzeugeKompatibel(voll = erzeuge()) {
  const dateien = {};
  for (const [p, d] of Object.entries(voll.dateien)) if (fuerAlteStarter(p)) dateien[p] = d;
  return { format: voll.format, version: voll.version, kennung: kennungVon(dateien), erstellt: voll.erstellt, kompatibel: true,
    vollKennung: voll.kennung, anzahl: Object.keys(dateien).length, bytes: Object.values(dateien).reduce((s, d) => s + d.g, 0), dateien };
}

if (require.main === module) {
  const neu = erzeuge(), kompatibel = erzeugeKompatibel(neu);
  if (process.argv.includes('--pruefen')) {
    const lies = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };
    const alt = lies(DATEI_VOLL), altK = lies(DATEI);
    if (!alt || alt.kennung !== neu.kennung || !altK || altK.kennung !== kompatibel.kennung) { console.error('stand-paket.json / stand-paket-voll.json veraltet – node tools/stand-paket.js ausführen.'); process.exit(1); }
    console.log(`stand-paket aktuell (${neu.version}, ${neu.anzahl} Dateien voll / ${kompatibel.anzahl} kompatibel, ${(neu.bytes / 1e6).toFixed(1)} MB)`); process.exit(0);
  }
  fs.writeFileSync(DATEI_VOLL, JSON.stringify(neu, null, 0) + '\n');
  fs.writeFileSync(DATEI, JSON.stringify(kompatibel, null, 0) + '\n');
  console.log(`stand-paket-voll.json: Version ${neu.version}, ${neu.anzahl} Dateien, ${(neu.bytes / 1e6).toFixed(1)} MB`);
  console.log(`stand-paket.json (kompatibel): ${kompatibel.anzahl} Dateien, ${(kompatibel.bytes / 1e6).toFixed(1)} MB`);
}
module.exports = { erzeuge, erzeugeKompatibel, dateienListe, ORDNER };
