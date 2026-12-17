#!/usr/bin/env node
/* KC-SCHULUNG-SPERRE - Einstellungen der Sperre aendern (siehe SCHULUNG_SPERRE.md).
 *
 *   node tools/schulung-sperre.cjs                         zeigt den Stand
 *   node tools/schulung-sperre.cjs --sperren-ab 2027-01-01 Sperre ab diesem Tag (neue Saison: alte PIN-Freigaben verfallen)
 *   node tools/schulung-sperre.cjs --freigeben             Sperre aus (vor dem naechsten Markt)
 *   node tools/schulung-sperre.cjs --pin 123456            neue PIN (gespeichert wird nur die Pruefsumme)
 *
 * Jede Aenderung erhoeht die Fassung der Einstellungsdatei in index.html, schulung-gesperrt.html
 * und service-worker.js - nur so holen die Tablets sie beim naechsten Start mit Internet ab.
 */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const POS = path.join(__dirname, '..', 'schulung', 'pos');
const DATEI = path.join(POS, 'kc-schulung-sperre-config.js');
const KOPF = '/* KC-SCHULUNG-SPERRE - Einstellungen. Nicht von Hand aendern: node tools/schulung-sperre.cjs */\n';

function lesen() {
  const m = fs.readFileSync(DATEI, 'utf8').match(/KC_SCHULUNG_SPERRE_CONFIG = (\{[\s\S]*\});/);
  if (!m) throw new Error('Einstellungsdatei unlesbar: ' + DATEI);
  return JSON.parse(m[1]);
}
function pinHash(salz, pin) { return crypto.createHash('sha256').update(salz + ':' + pin, 'utf8').digest('hex'); }
function schreiben(c) {
  const alt = c.build, t = alt.split('.').map(Number); t[2]++; c.build = t.join('.');
  fs.writeFileSync(DATEI, KOPF + 'window.KC_SCHULUNG_SPERRE_CONFIG = ' + JSON.stringify(c, null, 2) + ';\n');
  for (const n of ['index.html', 'schulung-gesperrt.html', 'service-worker.js']) {
    const f = path.join(POS, n), s = fs.readFileSync(f, 'utf8');
    const neu = s.split('kc-schulung-sperre-config.js?build=' + alt).join('kc-schulung-sperre-config.js?build=' + c.build);
    if (neu === s) throw new Error(n + ': Fassung ' + alt + ' der Einstellungsdatei nicht gefunden');
    fs.writeFileSync(f, neu);
  }
}
function zeigen(c) {
  console.log(`Schulungssperre: ${c.aktiv ? 'AN, ab ' + c.ab : 'AUS'} · Saison ${c.id} · Fassung ${c.build} · PIN ${c.pinHash ? 'gesetzt' : 'FEHLT'}`);
}
function main(argv) {
  const c = lesen(); let geaendert = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--sperren-ab') {
      const tag = argv[++i];
      if (!/^\d{4}-\d{2}-\d{2}$/.test(tag || '') || isNaN(Date.parse(tag))) throw new Error('Datum als JJJJ-MM-TT angeben');
      /* 00:00 Uhr deutscher Zeit; MEZ genuegt, weil nach einem Weihnachtsmarkt gesperrt wird. Sommerzeit: eine Stunde frueher. */
      c.aktiv = true; c.ab = tag + 'T00:00:00+01:00'; c.id = tag; geaendert = true;
    } else if (a === '--freigeben') { c.aktiv = false; geaendert = true; }
    else if (a === '--pin') {
      const pin = argv[++i];
      if (!/^\d{4,12}$/.test(pin || '')) throw new Error('PIN: 4 bis 12 Ziffern');
      c.pinSalz = crypto.randomBytes(12).toString('hex'); c.pinHash = pinHash(c.pinSalz, pin); geaendert = true;
    } else throw new Error('Unbekannte Angabe: ' + a);
  }
  if (geaendert) schreiben(c);
  zeigen(c);
}
if (require.main === module) { try { main(process.argv.slice(2)); } catch (e) { console.error('FEHLER: ' + e.message); process.exit(1); } }
module.exports = { pinHash, lesen };
