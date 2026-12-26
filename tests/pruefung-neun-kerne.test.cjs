/* r178 (23.12.2026) – Prüfung 9, K8: KC-REKLAMATION-BEZUG-AM-BON. Aufruf: node tests/pruefung-neun-kerne.test.cjs
   Ein Bon mit Erstattungen über den Bon verwies nur an der Zeile auf den Original-Bon; auf dem Weg in den PC-Manager und in den
   Finanzamt-Export ging der Bezug verloren. Jetzt steht er am Bon (complaintOfIds / complaintOfBons) und in references.csv. */
'use strict';
const fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z !== '' ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => { try { return fs.readFileSync(path.join(W, d), 'utf8'); } catch (e) { return ''; } };
const csv = (text) => { const z = String(text || '').split(/\r?\n/).filter((x) => x.trim()); const kopf = (z.shift() || '').split(';').map((x) => x.replace(/^"|"$/g, '')); return z.map((x) => Object.fromEntries(x.split(';').map((w, i) => [kopf[i], w.replace(/^"|"$/g, '')]))); };

for (const d of ['pos', 'schulung/pos']) {
  const a = lies(d + '/app.js');
  pr(`${d}: Bon merkt sich die Original-Bons (auch im schlanken Bon für die Übertragung)`, a.includes('KC-REKLAMATION-BEZUG-AM-BON') && a.includes('items,...kcReklamationBezugAmBon(items),previousHash') && /"originalType","complaintOfIds","complaintOfBons"\]/.test(a));
  const m = a.match(/function kcReklamationBezugAmBon\(items\)\{.*?\n/s)[0], fn = new Function(m + ';return kcReklamationBezugAmBon')();
  const r = fn([{ id: 'a' }, { complaint: { bonTransactionId: 'u1', reference: '000007' } }, { complaint: { bonTransactionId: 'u1', reference: '000007' } }, { complaint: { bonTransactionId: 'u2', reference: '000009' } }, { complaint: { reason: 'ohne Bon' } }]);
  pr(`${d}: zwei Original-Bons, jeder einmal; Bon ohne Reklamation bleibt ohne Feld`, r.complaintOfIds === 'u1,u2' && r.complaintOfBons === '000007, 000009' && JSON.stringify(fn([{ id: 'a' }])) === '{}', JSON.stringify(r));
}
for (const d of ['pc-manager', 'schulung/pc-manager']) pr(`${d}: lädt Kerne 0.5.10 / 1.5.3`, ['sales-import-core.js?build=0.5.10', 'dsfinvk-export-core.js?build=1.5.3'].every((x) => lies(d + '/index.html').includes(x)));
for (const k of ['sales-import-core', 'dsfinvk-export-core']) pr(`${k}: Schulung hat denselben Kern`, lies(`cores/${k}/${k}.js`) === lies(`schulung/cores/${k}/${k}.js`));
pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-neun-kerne.test.cjs'));

global.window = global; require('../cores/sales-import-core/sales-import-core.js');
const C = global.KCSalesImportCore, F = require('./fixtures/dsfinvk-beispiel.js'), K = require('../cores/dsfinvk-export-core/dsfinvk-export-core.js'), V = require('../cores/dsfinvk-export-core/dsfinvk-vorgabe-2-4.js');
pr('Versionen 0.5.10 / 1.5.3', C.VERSION === '0.5.10' && K.VERSION === '1.5.3', `${C.VERSION} / ${K.VERSION}`);
const orig = F.BONS.find((b) => (b.type || 'sale') === 'sale' && !b.training && (b.items || []).some((i) => Number(i.price) > 0)), ware = orig.items.find((i) => Number(i.price) > 0);
const rek = { ...orig, transactionId: 'rek-p9', bon: '000900', bonNumber: '000900', method: 'cash', payment: 'cash', total: -Number(ware.price), due: -Number(ware.price), grossDue: -Number(ware.price),
  complaintOfIds: orig.transactionId, complaintOfBons: String(orig.bon), items: [{ key: 'r1', id: 'REFUND-' + ware.id, name: 'Reklamation · ' + ware.name, qty: 1, price: -Number(ware.price), lineTotal: -Number(ware.price), taxRate: ware.taxRate, category: 'Reklamation', refund: true, complaint: { reason: 'Kalt', reference: String(orig.bon), bonTransactionId: orig.transactionId } }] };
delete rek.discount; delete rek.voucherCode; delete rek.reason;
const bons = [...F.BONS, rek], gespeichert = C.unpack(JSON.parse(C.stringifyStorage(bons)));
const z = gespeichert.find((b) => b.transactionId === 'rek-p9') || {};
pr('Import-Kern: Bezug bleibt im kompakten Speicher', z.complaintOfIds === orig.transactionId && z.complaintOfBons === String(orig.bon), JSON.stringify([z.complaintOfIds, z.complaintOfBons]));
pr('Import-Kern: andere Bons bleiben ohne das Feld', gespeichert.filter((b) => 'complaintOfIds' in b).length === 1);
const baue = (liste) => { const r = K.baue({ vorgabe: V, bons: liste, trinkgeld: F.TRINKGELD, entnahmen: F.ENTNAHMEN, abschluesse: F.ABSCHLUESSE, artikel: F.ARTIKEL, unternehmen: F.UNTERNEHMEN, von: F.VON, bis: F.BIS, jetzt: F.JETZT, quelle: 'Test' }); return Object.fromEntries(r.dateien.map((d) => [d.name, d.text])); };
const vor = csv(baue(F.BONS)['references.csv']);
for (const [na, liste] of [['direkt', bons], ['aus dem Manager-Speicher', gespeichert]]) {
  const D = baue(liste), ref = csv(D['references.csv']), neu = ref.filter((x) => x.REF_BON_ID === orig.transactionId && x.REF_NAME === 'Reklamation');
  const tx = csv(D['transactions.csv']).find((x) => x.BON_ID === 'rek-p9') || {};
  pr(`Export (${na}): eine neue Zeile in references.csv verweist auf den Original-Bon`, ref.length === vor.length + 1 && neu.length === 1 && neu[0].BON_ID === 'rek-p9' && neu[0].REF_TYP === 'Transaktion', `${vor.length} → ${ref.length}`);
  pr(`Export (${na}): Notiz „Reklamation zu Bon ${orig.bon}“ am Bon`, tx.BON_NOTIZ === `Reklamation zu Bon ${orig.bon}`, tx.BON_NOTIZ);
}
pr('Gegenprobe: ohne Reklamation bleibt references.csv unverändert (Storno-Verweise wie bisher)', vor.length > 0 && vor.every((x) => x.REF_NAME !== 'Reklamation'), String(vor.length));
console.log(`\n${n - f}/${n} Prüfungen bestanden`); process.exit(f ? 1 : 0);
