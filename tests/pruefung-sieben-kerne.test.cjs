/* r173 (23.12.2026) – Korrekturen aus der siebten Prüfung, Teil Kerne (ohne Browser). Aufruf: node tests/pruefung-sieben-kerne.test.cjs
   K1 PIN-Prüfung ohne Web-Crypto (Kasse über http): eigene PBKDF2-Rechnung, gleich der von Node.
   K2 Bon-Rabatt nur auf bestimmte Artikel: Mehrwertsteuer wird bei diesen Artikeln abgezogen, nicht quer über den Bon –
      in der Kasse, nach dem Import in den PC-Manager und nach dem kompakten Speichern gleich.
   K3 Pfandregel „im Preis enthalten“: Kasse und PC-Manager teilen die Steuer gleich auf.
   K4 Gutscheinnummer einer Teilzahlung bleibt im Import-Kern und steht im Finanzamt-Export.
   K5 Admin-Zugang ohne PIN ist abgeschaltet. */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z !== '' ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => { try { return fs.readFileSync(path.join(W, d), 'utf8'); } catch (e) { return ''; } };
const c = (x) => Math.round(Number(x || 0) * 100);

(async () => {
  console.log('— Einbindung —');
  for (const [a, b] of [['shared/kc-krypto.js', 'schulung/shared/kc-krypto.js'], ['cores/mwst-core/mwst-core.js', 'schulung/cores/mwst-core/mwst-core.js'], ['cores/sales-import-core/sales-import-core.js', 'schulung/cores/sales-import-core/sales-import-core.js'], ['cores/dsfinvk-export-core/dsfinvk-export-core.js', 'schulung/cores/dsfinvk-export-core/dsfinvk-export-core.js'], ['shared/runtime-flags.js', 'schulung/shared/runtime-flags.js']])
    pr(`${a}: Schulung gleich`, lies(a) !== '' && lies(a) === lies(b));
  for (const d of ['pos', 'schulung/pos']) {
    const h = lies(d + '/index.html'), sw = lies(d + '/service-worker.js');
    pr(`${d}: geänderte Dateien mit neuer Kennung in Seite und Zwischenspeicher`, ['kc-krypto.js?build=1.1.0', 'kc-transaction-store.js?build=0.3.2', 'kc-reklamation.js?build=0.4.2', 'mwst-core.js?build=1.0.2'].concat(d === 'pos' ? ['kc-feierabend.js?build=1.0.2'] : []).every((x) => h.includes(x) && sw.includes(x)));
  }
  for (const d of ['pc-manager', 'schulung/pc-manager']) pr(`${d}: lädt Kerne 0.5.10 / 1.5.4 / 1.0.2`, ['sales-import-core.js?build=0.5.10', 'dsfinvk-export-core.js?build=1.5.4', 'mwst-core.js?build=1.0.2'].every((x) => lies(d + '/index.html').includes(x)));
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-sieben-kerne.test.cjs'));

  console.log('— K1 PBKDF2 ohne Web-Crypto —');
  global.window = global;
  require('../shared/kc-krypto.js');
  const KK = global.KCKrypto;
  for (const [pin, salz, runden] of [['4711', 'salz', 1], ['4711', 'Köcheclub-Salz-0123456789', 1000], ['1234', crypto.randomBytes(16).toString('latin1'), 2500], ['', 'x', 3]]) {
    const s = Uint8Array.from(Buffer.from(salz, 'latin1'));
    const soll = crypto.pbkdf2Sync(Buffer.from(pin, 'utf8'), Buffer.from(s), runden, 32, 'sha256').toString('hex');
    const ist = Buffer.from(KK._pbkdf2Gerechnet(pin, s, runden, 32)).toString('hex');
    pr(`eigene Rechnung = Node (${runden} Runden)`, ist === soll);
  }
  { const s = Uint8Array.from([1, 2, 3, 4]); const a = Buffer.from(await KK.pbkdf2Sha256('4711', s, 1000, 32)).toString('hex');
    pr('pbkdf2Sha256 (öffentliche Funktion) liefert dasselbe', a === crypto.pbkdf2Sync('4711', Buffer.from(s), 1000, 32, 'sha256').toString('hex')); }

  console.log('— K2 Bon-Rabatt mit Bezug —');
  for (const ordner of ['', 'schulung/']) {
    for (const k of ['mwst-core/mwst-core.js', 'sales-import-core/sales-import-core.js', 'dsfinvk-export-core/dsfinvk-export-core.js']) delete require.cache[require.resolve('../' + ordner + 'cores/' + k)];
    delete global.KCSalesImportCore;
    const M = require('../' + ordner + 'cores/mwst-core/mwst-core.js'); require('../' + ordner + 'cores/sales-import-core/sales-import-core.js');
    const S = global.KCSalesImportCore, na = ordner || 'echt/';
    const satz = (bon) => M.bons([bon]).saetze.map((s) => [s.satz, c(s.brutto)]).sort((a, b) => b[0] - a[0]);
    // 2 Glühwein 19 % (7,00) + 1 Grünkohl 7 % (5,50), 20 % Rabatt nur auf den Grünkohl (Händlerausweis: nur Speisen) = −1,10
    const bon = { transactionId: 't1', bon: '1', time: '2026-12-23T10:00:00Z', registerId: 'K1', registerName: 'Kasse 1', type: 'sale', method: 'cash', total: 11.4, due: 11.4, items: [
      { key: 'gw', id: 'gluehwein', name: 'Glühwein', qty: 2, price: 3.5, lineTotal: 7, taxRate: 19 },
      { key: 'gk', id: 'gruenkohl', name: 'Grünkohl', qty: 1, price: 5.5, lineTotal: 5.5, taxRate: 7 },
      { id: 'DISCOUNT', name: 'Rabatt 20 %', qty: 1, price: -1.1, lineTotal: -1.1, discountLine: true, sourceItemKeys: ['gk'] }] };
    const soll = JSON.stringify([[19, 700], [7, 440]]);
    pr(`${na} Kasse: Rabatt nur beim 7-%-Artikel (19 % = 7,00 · 7 % = 4,40)`, JSON.stringify(satz(bon)) === soll, JSON.stringify(satz(bon)));
    const imp = S.transaction(bon);
    pr(`${na} nach Import in den PC-Manager gleich`, JSON.stringify(satz(imp)) === soll, JSON.stringify(satz(imp)));
    const zurueck = S.unpack(JSON.parse(S.stringifyStorage([imp])))[0];
    pr(`${na} nach kompaktem Speichern gleich`, JSON.stringify(satz(zurueck)) === soll, JSON.stringify(satz(zurueck)));
    const ohne = { ...bon, items: bon.items.map((i) => { const o = { ...i }; delete o.sourceItemKeys; return o; }) };
    const so = satz(ohne);
    pr(`${na} Rabatt ohne Bezug wird wie bisher über alle Artikel verteilt (Summe stimmt)`, so.reduce((s, x) => s + x[1], 0) === 1140 && so[0][1] < 700, JSON.stringify(so));

    console.log(`— K3 Pfandregel „enthalten“ (${na}) —`);
    const mitPfand = (regel) => ({ transactionId: 'p' + regel, bon: '2', time: '2026-12-23T10:00:00Z', registerId: 'K1', registerName: 'Kasse 1', type: 'sale', method: 'cash', total: 9, due: 9, depositRule: regel,
      items: [{ key: 'a', id: 'gruenkohl', name: 'Grünkohl', qty: 1, price: 5.5, lineTotal: 9, taxRate: 7, deposits: [{ id: 'teller', name: 'Tellerpfand', price: 3.5, taxRate: 19 }] }] });
    const kasse = satz(mitPfand('included')), manager = satz(S.transaction(mitPfand('included'))), auto = satz(mitPfand('automatic'));
    pr(`${na} Kasse und PC-Manager teilen gleich auf`, JSON.stringify(kasse) === JSON.stringify(manager), `${JSON.stringify(kasse)} / ${JSON.stringify(manager)}`);
    pr(`${na} „enthalten“ rechnet wie „automatisch“ (Pfand mit eigenem Satz)`, JSON.stringify(kasse) === JSON.stringify(auto) && JSON.stringify(kasse) === JSON.stringify([[19, 350], [7, 550]]), JSON.stringify(kasse));

    console.log(`— K4 Gutscheinnummer (${na}) —`);
    const gs = S.transaction({ transactionId: 'g1', bon: '3', time: '2026-12-23T10:00:00Z', registerId: 'K1', registerName: 'Kasse 1', type: 'sale', method: 'cash', total: 2, due: 2, items: [
      { key: 'a', id: 'gruenkohl', name: 'Grünkohl', qty: 1, price: 5.5, lineTotal: 5.5, taxRate: 7 }, { id: 'VOUCHER', name: 'Gutschein', qty: 1, price: -3.5, lineTotal: -3.5, voucherCredit: { code: 'GS-TEST-1' } }] });
    const gz = S.unpack(JSON.parse(S.stringifyStorage([gs])))[0];
    pr(`${na} Gutscheinnummer bleibt nach Import und Speichern an der Zeile`, gs.items[1].gutscheinNr === 'GS-TEST-1' && gz.items[1].gutscheinNr === 'GS-TEST-1' && gz.items[1].gutschein === true);
    const schlank = S.unpack(JSON.parse(S.stringifyStorage([S.transaction({ transactionId: 's1', bon: '4', time: '2026-12-23T10:00:00Z', registerId: 'K1', total: 3, items: [{ id: 'a', name: 'A', qty: 1, price: 3 }] })])))[0];
    pr(`${na} Zeile ohne Gutschein bleibt schlank`, !('gutscheinNr' in schlank.items[0]) && !('rabattAufListe' in schlank.items[0]));
    pr(`${na} Versionen 0.5.10 / 1.0.2`, S.VERSION === '0.5.10' && M.VERSION === '1.0.2');
  }
  { const k = lies('cores/dsfinvk-export-core/dsfinvk-export-core.js');
    pr('Export-Kern 1.5.4 liest die Gutscheinnummer auch aus dem Manager-Speicher und kennt den Rabatt-Bezug', /VERSION="1\.5\.4"/.test(k) && k.includes('it.voucherCredit?.code||it.gutscheinNr') && k.includes('rabattAufListe') && k.includes('bon.depositRule!=="manual"')); }

  console.log('— K5 Admin-Zugang —');
  for (const d of ['', 'schulung/']) {
    const fl = lies(d + 'shared/runtime-flags.js'), app = lies(d + 'pos/app.js');
    pr(`${d || 'echt/'} Schalter developerAdminAccess steht auf aus; Kasse entfernt den Knopf`, /developerAdminAccess:false/.test(fl) && /developerAdminAccess===true/.test(app) && app.includes('if(!DEV_ADMIN_ACCESS)document.querySelector(".developer-access-box")?.remove()'));
    pr(`${d || 'echt/'} PIN-Prüfung nutzt die gemeinsame Rechnung (läuft auch über http)`, app.includes('KCKrypto.pbkdf2Sha256('));
  }
  console.log(`\n${n - f}/${n} bestanden${f ? `, ${f} FEHLER` : ''}`); process.exit(f ? 1 : 0);
})();
