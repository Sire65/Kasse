/* KC-STEUERSATZ-PFAND-KOMBI (19.12.2026, zweite Prüfung Paket 4): Der Steuersatz von Pfand und Kombi-Bestandteilen geht auf keinem
   Weg mehr verloren - weder im schlanken Bon (sehr große Bons) noch im kompakten Speicher des PC-Managers. Der Finanzamt-Export
   ergibt auf allen drei Wegen dieselben Steuerschlüssel und fragt den heutigen Artikelstamm nicht. Ohne Browser. */
const fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');
const K = require('../cores/dsfinvk-export-core/dsfinvk-export-core.js'), V = require('../cores/dsfinvk-export-core/dsfinvk-vorgabe-2-4.js');
const S = require('../cores/sales-import-core/sales-import-core.js');
const F = require('./fixtures/dsfinvk-beispiel.js');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };

function schlankAus(datei) {
  // r142 (G6): die Funktion endet jetzt mit „\n  return o}“ (Teilzahlungen und Größenprüfung nach den Zeilen)
  const ENDE = '\n  return o}';
  const src = lies(datei), a = src.indexOf('function kcSchlankerBon(rec)'), e = src.indexOf(ENDE, a);
  if (a < 0 || e < 0) return null;
  return new Function(src.slice(a, e + ENDE.length) + '\nreturn kcSchlankerBon;')();
}
const csv = (t) => { const z = t.split('\r\n').filter(Boolean), k = z[0].split(';'); return z.slice(1).map((l) => { const t2 = l.split(';'); return Object.fromEntries(k.map((x, i) => [x, t2[i]])); }); };
// Artikelstamm mit ABSICHTLICH anderen Sätzen: wird er gefragt, fällt es auf.
const STAMM = [{ id: 'x19', name: 'Glühwein', taxRate: 7 }, { id: 'x7', name: 'Eintopf', taxRate: 19 }, { id: 'kombi', name: 'Kombi', taxRate: 19 }, { id: 'kombi7', name: 'Kombi 7', taxRate: 19 }, { id: 'pf', name: 'Pfand', category: 'Pfand', taxRate: 0 }];
const BON = { ...F.BONS[0], transactionId: 'T-PK-1', bon: 'K1-900', depositRule: 'automatic', due: 27.5, total: 27.5, given: 27.5, change: 0,
  items: [
    { id: 'x19', name: 'Glühwein', qty: 1, price: 3.5, lineTotal: 5.5, taxRate: 19, deposits: [{ id: 'glass', price: 2, taxRate: 19 }], leihPfand: [] },
    { id: 'x7', name: 'Eintopf', qty: 1, price: 5, lineTotal: 7, taxRate: 7, deposits: [{ id: 'teller', price: 2, taxRate: 7 }] },
    { id: 'kombi', name: 'Kombi', qty: 1, price: 6, lineTotal: 8, components: [{ id: 'x19', price: 3.5, taxRate: 19 }, { id: 'x7', price: 5, taxRate: 7 }], deposits: [{ id: 'glass', componentId: 'x19', price: 1, taxRate: 19 }, { id: 'teller', componentId: 'x7', price: 1, taxRate: 7 }] },
    { id: 'kombi7', name: 'Kombi 7', qty: 1, price: 5, lineTotal: 7, taxRate: 7, components: [{ id: 'a', taxRate: 7 }, { id: 'b', taxRate: 7 }], deposits: [{ id: 'teller', componentId: 'a', price: 2, taxRate: 7 }] },
  ] };
const schluessel = (bon) => {
  const x = K.baue({ vorgabe: V, bons: [bon], trinkgeld: [], entnahmen: [], abschluesse: F.ABSCHLUESSE, artikel: STAMM, unternehmen: F.UNTERNEHMEN, von: F.VON, bis: F.BIS, jetzt: F.JETZT, quelle: 'Test' });
  const L = csv(x.dateien.find((d) => d.name === 'lines.csv').text).filter((z) => z.BON_ID && /900/.test(z.BON_NR || z.BON_ID) || true), Lv = csv(x.dateien.find((d) => d.name === 'lines_vat.csv').text);
  const zeilen = L.filter((z) => Lv.some((v) => v.BON_ID === z.BON_ID && v.POS_ZEILE === z.POS_ZEILE));
  return { text: zeilen.map((z) => `${z.ARTIKELTEXT.replace(/"/g, "")}|${z.GV_TYP.replace(/"/g, "")}|${Lv.find((v) => v.BON_ID === z.BON_ID && v.POS_ZEILE === z.POS_ZEILE).UST_SCHLUESSEL}|${(Lv.find((v) => v.BON_ID === z.BON_ID && v.POS_ZEILE === z.POS_ZEILE).POS_BRUTTO)}`).join(' / '),
    stamm: x.bericht.befunde.find((q) => q.code === 'STEUERSATZ-AUS-STAMMDATEN')?.anzahl || 0 };
};

const voll = schluessel(BON);
console.log('Vollständiger Bon: ' + voll.text);
pr('vollständiger Bon: Glühwein 19 % mit Glaspfand 19 %, Eintopf 7 % mit Tellerpfand 7 %', /Glühwein\|Umsatz\|1\|/.test(voll.text) && /Pfand zu Glühwein\|Pfand\|1\|/.test(voll.text) && /Eintopf\|Umsatz\|2\|/.test(voll.text) && /Pfand zu Eintopf\|Pfand\|2\|/.test(voll.text));
// r129 (KC-MWST-PAKET): Kombi mit verschiedenen Sätzen wird nach den Einzelpreisen der Bestandteile aufgeteilt, gemischtes Pfand je Satz.
pr('vollständiger Bon: Kombi mit verschiedenen Sätzen nach Einzelpreisen aufgeteilt, Pfand je Satz', /Kombi \(Anteil 19 %\)\|Umsatz\|1\|2,47000/.test(voll.text) && /Kombi \(Anteil 7 %\)\|Umsatz\|2\|3,53000/.test(voll.text) && /Pfand zu Kombi \(19 %\)\|Pfand\|1\|1,00000/.test(voll.text) && /Pfand zu Kombi \(7 %\)\|Pfand\|2\|1,00000/.test(voll.text), voll.text);
pr('vollständiger Bon: Kombi mit gleichem Satz 7 % → Schlüssel 2, Pfand ebenso', /Kombi 7\|Umsatz\|2\|/.test(voll.text) && /Pfand zu Kombi 7\|Pfand\|2\|/.test(voll.text));
pr('vollständiger Bon: Artikelstamm nicht gefragt', voll.stamm === 0, String(voll.stamm));

for (const datei of ['pos/app.js', 'schulung/pos/app.js']) {
  const schlank = schlankAus(datei);
  pr(`${datei}: schlanker Bon auffindbar`, typeof schlank === 'function');
  if (!schlank) continue;
  const sb = schlank(BON), e = schluessel(sb);
  pr(`${datei}: schlanker Bon → dieselben Steuerschlüssel und Beträge wie der vollständige`, e.text === voll.text, e.text);
  pr(`${datei}: schlanker Bon fragt den Artikelstamm nicht`, e.stamm === 0, String(e.stamm));
  // r142 (G6): Kennung und Name des Pfandteils reisen bewusst mit (Verkaufstafel/PC-Manager); sonst nichts, keine Bestandteile.
  pr(`${datei}: schlanker Bon bleibt schlank (Pfand nur Preis/Satz/Kennung/Name, keine Bestandteile)`, sb.items.every((i) => !i.components && (i.deposits || []).every((d) => Object.keys(d).every((k) => ['price', 'taxRate', 'id', 'name'].includes(k)))) && sb.items[2].mischsatz === true && sb.items[3].mischsatz === undefined);
}

// Speicher des PC-Managers: übernehmen, kompakt speichern, wieder lesen
const gespeichert = S.unpack(JSON.parse(S.stringifyStorage([S.transaction(BON)])))[0];
const z = gespeichert.items;
pr('PC-Manager-Speicher: Steuersatz, Pfandsatz und „gemischt“ bleiben erhalten', z[0].taxRate === 19 && z[0].pfandSatz === 19 && z[1].taxRate === 7 && z[1].pfandSatz === 7 && z[2].mischsatz === true && z[2].pfandMisch === true && z[2].taxRate === undefined && JSON.stringify(z[2].satzGewichte) === '[[19,350],[7,500]]' && JSON.stringify(z[2].pfandTeile) === '[[19,100],[7,100]]' && z[3].taxRate === 7 && z[3].pfandSatz === 7, JSON.stringify(z));
pr('PC-Manager-Speicher: zweimal speichern ändert nichts', JSON.stringify(S.unpack(JSON.parse(S.stringifyStorage([gespeichert])))[0]) === JSON.stringify(gespeichert));
const ausSpeicher = schluessel({ ...gespeichert, depositRule: 'automatic', due: BON.due });
pr('PC-Manager-Speicher → dieselben Steuerschlüssel und Beträge wie der vollständige Bon', ausSpeicher.text === voll.text, ausSpeicher.text);
pr('PC-Manager-Speicher fragt den Artikelstamm nicht', ausSpeicher.stamm === 0, String(ausSpeicher.stamm));
// Alter Speicher (vor 0.5.2) ohne Sätze: bleibt lesbar, fällt wie bisher auf den Artikelstamm zurück (benannt)
const alt = { format: 'KC_SALES_COMPACT_V1', a: [['x19', 'Glühwein']], r: [['K1', 'Kasse 1']], o: [''], m: ['cash'], y: ['sale'], d: [['T-ALT', 'K1-1', F.BONS[0].time, 0, 0, 0, 0, 0, 5.5, [[0, 1, 3.5, '', 0, 5.5, 2, 0]], '', 1]] };
const altGelesen = S.unpack(alt)[0];
pr('alter Speicher ohne Sätze bleibt lesbar', altGelesen.items[0].betrag === 5.5 && altGelesen.items[0].pfand === 2 && altGelesen.items[0].taxRate === undefined);
pr('Bon ohne Steuersatz (alte Kasse) bekommt nichts geraten', S.item({ id: 'a', name: 'A', qty: 1, price: 2 }).taxRate === undefined && S.item({ id: 'a', qty: 1, price: 2, taxRate: '' }).taxRate === undefined && S.item({ id: 'a', qty: 1, price: 2, taxRate: 0 }).taxRate === 0);
pr('Versionen: Import-Kern 0.5.10, Export-Kern 1.6.0, im PC-Manager eingebunden', S.VERSION === '0.5.10' && K.VERSION === '1.6.0' && lies('pc-manager/index.html').includes('sales-import-core.js?build=0.5.10') && lies('pc-manager/index.html').includes('dsfinvk-export-core.js?build=1.6.0') && lies('schulung/pc-manager/index.html').includes('sales-import-core.js?build=0.5.10'));
pr('Schulung: Import-Kern gleich', lies('schulung/cores/sales-import-core/sales-import-core.js') === lies('cores/sales-import-core/sales-import-core.js'));
console.log(`\n${n - f}/${n} Prüfungen bestanden`); process.exit(f ? 1 : 0);
