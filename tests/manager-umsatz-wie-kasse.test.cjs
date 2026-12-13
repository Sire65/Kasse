/* KC-MANAGER-UMSATZ-WIE-KASSE (12.12.2026, Betreiber: „korrigiere das im PC-Manager, dass beides gleich ist, aber man versteht,
   wie sich die Beträge zusammensetzen“). Weihnachtsmarkt: PC-Manager 16.263,35 EUR, Club-App „Umsatz laut Kasse“ 22.891,35 EUR.
   Ursache: Glaspfand am Getränk (deposits) und Zeilenbetrag (lineTotal) fielen beim Import weg, Rückgaben zogen trotzdem ab.
   Geprüft (ohne Browser, Sales-Import-Core 0.4.0):
   - Bon wie an der Kasse (bon-pfand-getrennt): Waren 19,00 + Pfand ausgegeben 10,00 − Rückgabe 2,00 = 27,00 = Bonbetrag
   - Zusatz (Schuss Rum) zählt zur Ware, Rabattzeilen und Gutschein wie im Tagesabschluss der Kasse (Umsatz = Bon + Gutschein)
   - schlanker Bon ohne Einzelbeträge: Rest steht offen als „nicht aufgeschlüsselt“, Summe stimmt trotzdem
   - alter Speicher ohne Beträge rechnet wie bisher (Preis × Menge) und wird beim nächsten Abholen ersetzt, nie doppelt
   - Kompaktspeicher hin und zurück verlustfrei, auch mit Helfergruppe */
const assert = require('node:assert/strict');
const core = require('../cores/sales-import-core/sales-import-core.js');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('  OK  ', name); };
const bon = {
  transactionId: 'A', bon: '1', time: '2026-12-11T18:00:00Z', registerId: 'KASSE-01', registerName: 'Kasse 1', due: 27, total: 27,
  items: [
    { id: 'grot', name: 'Glühwein rot', category: 'Getränke', qty: 1, price: 3.5, lineTotal: 5.5, deposits: [{ id: 'glass', name: 'Glaspfand', price: 2 }] },
    { id: 'feuer', name: 'Feuerzangenbowle', category: 'Getränke', qty: 2, price: 5, lineTotal: 18, deposits: [{ id: 'glass', price: 2 }, { id: 'tong', price: 2 }] },
    { id: 'gruenkohl', name: 'Grünkohl', category: 'Speisen', qty: 1, price: 5.5, lineTotal: 5.5, deposits: [] },
    { id: 'glasminus', name: 'Glasrückgabe', category: 'Pfand', qty: 1, price: -2, lineTotal: -2, deposits: [] },
  ],
};
const summe = (tx) => core.zusammensetzung(core.bonZeilen(tx));
ok('Bon mit Pfand: Waren + Pfand − Rückgabe = Bonbetrag', () => {
  const z = summe(core.transaction(bon));
  assert.deepEqual([z.ware, z.pfandAus, z.pfandAusStk, z.pfandZurueck, z.pfandZurueckStk, z.offen, z.umsatz], [19, 10, 3, -2, 1, 0, 27]);
});
ok('Pfand ist eigene Zeile „Pfand ausgegeben“ (Warengruppe Pfand), Getränk ohne Pfand', () => {
  const z = core.bonZeilen(core.transaction(bon));
  assert.equal(z.find((r) => r.id === 'grot').betrag, 3.5);
  assert.deepEqual(z.filter((r) => r.id === 'PFAND-AUSGABE').map((r) => [r.category, r.betrag]), [['Pfand', 2], ['Pfand', 8]]);
});
ok('Zusatz, Rabatt und Gutschein wie im Tagesabschluss der Kasse', () => {
  const tx = core.transaction({ transactionId: 'R', due: 4.9, items: [
    { id: 'grot', name: 'Glühwein rot', qty: 1, price: 3.5, option: { price: 1 }, lineTotal: 6.5, deposits: [{ price: 2 }] },
    { id: 'DISCOUNT', name: 'Rabatt 10 %', category: 'Rabatt', qty: 1, price: -0.6, lineTotal: -0.6, discountLine: true },
    { id: 'VOUCHER-X', name: 'Gutschein X', category: 'Gutschein', qty: 1, price: -1, lineTotal: -1, voucherCredit: { code: 'X' } },
  ] });
  const z = summe(tx);
  assert.deepEqual([z.ware, z.pfandAus, z.rabatt, z.gutschein, z.offen, z.umsatz], [4.5, 2, -0.6, 1, 0, 5.9]);
});
ok('schlanker Bon ohne Einzelbeträge: Rest offen, Summe = Bonbetrag', () => {
  const slim = core.transaction({ ...bon, transactionId: 'S', items: bon.items.map(({ id, name, qty, price, category }) => ({ id, name, qty, price, category })) });
  const z = summe(slim);
  assert.equal(z.offen, 10); assert.equal(z.umsatz, 27);
});
ok('alter Speicher ohne Beträge: Preis × Menge wie bisher, kein „offen“', () => {
  const alt = { transactionId: 'A', bon: '1', time: bon.time, registerId: 'KASSE-01', type: 'sale', total: 27, items: [{ id: 'grot', name: 'Glühwein rot', qty: 1, price: 3.5 }] };
  const z = summe(alt); assert.equal(z.umsatz, 3.5); assert.equal(z.offen, 0);
});
ok('Abholen ersetzt alten Vorgang ohne Beträge (gleiche Kennung, nie doppelt)', () => {
  const alt = { transactionId: 'A', bon: '1', time: bon.time, registerId: 'KASSE-01', type: 'sale', total: 27, items: [{ id: 'grot', name: 'Glühwein rot', qty: 1, price: 3.5 }] };
  const m = core.merge([alt], [bon]); assert.equal(m.transactions.length, 1); assert.equal(m.updated, 1); assert.equal(m.added, 0);
  assert.equal(summe(m.transactions[0]).umsatz, 27);
  const zweimal = core.merge(m.transactions, [bon]); assert.equal(zweimal.updated, 0); assert.equal(zweimal.transactions.length, 1);
});
ok('Kompaktspeicher verlustfrei (mit und ohne Helfergruppe)', () => {
  const a = core.transaction(bon), b = core.transaction({ ...bon, transactionId: 'H', helperGroup: 'Bühne' }), c = core.transaction({ transactionId: 'O', time: bon.time, total: 1, items: [{ id: 'x', name: 'x', qty: 1, price: 1 }] });
  assert.deepEqual(core.parseStorage(core.stringifyStorage([a, b, c])), [a, b, c]);
});
console.log(`PASS manager-umsatz-wie-kasse: ${n} Prüfungen`);
