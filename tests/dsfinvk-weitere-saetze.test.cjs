/* r135 KC-DSFINVK-WEITERE-SAETZE: Finanzamt-Export-Kern 1.4.0 – Steuersätze außer 19/7/0 %.
   16 % und 5 % (historisch), 10,7 % und 5,5 % (Durchschnittssätze) bekommen ihren DSFinV-K-Schlüssel und die richtige Steuer.
   Ein Satz, den die DSFinV-K nicht kennt (8 %), bleibt „nicht ermittelbar“, steht aber als Fehler in der Prüfung (vorher still).
   19/7/0 % unverändert. Aufruf: node tests/dsfinvk-weitere-saetze.test.cjs */
'use strict';
const fs = require('fs'), path = require('path');
const K = require('../cores/dsfinvk-export-core/dsfinvk-export-core.js'), V = require('../cores/dsfinvk-export-core/dsfinvk-vorgabe-2-4.js');
const F = require('./fixtures/dsfinvk-beispiel.js');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => fs.readFileSync(path.join(__dirname, '..', d), 'utf8');
const csv = (t) => { const z = t.split('\r\n').filter(Boolean), k = z[0].split(';').map((x) => x.replace(/"/g, '')); return z.slice(1).map((l) => Object.fromEntries(l.split(';').map((v, i) => [k[i], v.replace(/"/g, '')]))); };
const lauf = (satz) => {
  const bons = JSON.parse(JSON.stringify(F.BONS)).map((b) => ({ ...b, items: (b.items || []).map((i) => (i.id === 'sauerkraut' ? { ...i, taxRate: satz } : i)) }));
  const r = K.baue({ vorgabe: V, bons, trinkgeld: F.TRINKGELD, entnahmen: F.ENTNAHMEN, abschluesse: F.ABSCHLUESSE, artikel: F.ARTIKEL.map((a) => (a.id === 'sauerkraut' ? { ...a, taxRate: satz } : a)), unternehmen: F.UNTERNEHMEN, von: F.VON, bis: F.BIS, jetzt: new Date('2026-12-20T10:00:00Z') });
  const D = Object.fromEntries(r.dateien.map((d) => [d.name, d.text]));
  return { vat: csv(D['vat.csv']), lv: csv(D['lines_vat.csv']), befunde: r.bericht.befunde };
};
pr('Kern-Version 1.4.3, PC-Manager und Schulung binden 1.4.3 ein', K.VERSION === '1.4.3' && ['pc-manager', 'schulung/pc-manager'].every((d) => lies(d + '/index.html').includes('dsfinvk-export-core.js?build=1.4.3')));
pr('Schulung hat denselben Kern', lies('cores/dsfinvk-export-core/dsfinvk-export-core.js') === lies('schulung/cores/dsfinvk-export-core/dsfinvk-export-core.js'));
for (const [satz, schl] of [[7, '2'], [16, '11'], [5, '12'], [10.7, '3'], [5.5, '4']]) {
  const r = lauf(satz), v = r.vat.find((x) => x.UST_SCHLUESSEL === schl);
  const zeilen = r.lv.filter((x) => x.UST_SCHLUESSEL === schl), brutto = zeilen.reduce((s, x) => s + Number(x.POS_BRUTTO.replace(',', '.')), 0), ust = zeilen.reduce((s, x) => s + Number(x.POS_UST.replace(',', '.')), 0);
  const soll = Math.round((brutto - brutto / (1 + satz / 100)) * 100) / 100;
  pr(`Speise mit ${String(satz).replace('.', ',')} % → Schlüssel ${schl}, Satz in vat.csv, Steuer stimmt`, v && Number(v.UST_SATZ.replace(',', '.')) === satz && zeilen.length > 0 && Math.abs(ust - soll) <= 0.01 * zeilen.length && !r.befunde.some((b) => b.code === 'STEUERSATZ-NICHT-IN-DSFINVK'), JSON.stringify({ v, brutto, ust, soll }));
}
const acht = lauf(8), fb = acht.befunde.find((b) => b.code === 'STEUERSATZ-NICHT-IN-DSFINVK');
pr('Satz 8 % (gibt es nicht) → Schlüssel 7 und Fehler „STEUERSATZ-NICHT-IN-DSFINVK“ mit Anzahl', fb && fb.stufe === 'fehler' && fb.anzahl > 0 && /8 %/.test(fb.text) && acht.lv.some((x) => x.UST_SCHLUESSEL === '7'), JSON.stringify(fb));
const normal = lauf(7);
pr('19/7 % unverändert: Schlüssel 1 und 2, kein neuer Befund', normal.vat.some((x) => x.UST_SCHLUESSEL === '1') && normal.vat.some((x) => x.UST_SCHLUESSEL === '2') && !normal.befunde.some((b) => b.code === 'STEUERSATZ-NICHT-IN-DSFINVK'));
console.log(`\n${n - f}/${n} Prüfungen bestanden`);
process.exit(f ? 1 : 0);
