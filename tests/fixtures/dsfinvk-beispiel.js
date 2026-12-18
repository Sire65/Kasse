/* KC-PCM-DSFINVK: Erfundene Beispieldaten für den Finanzamt-Export (keine echten Umsätze).
   Zwei Kassen, drei Tagesabschlüsse, alle Vorgangsarten der Kasse. Vollständige Bons (wie vom Manager-Dienst) tragen recordHash. */
const bon = (id, nr, kasse, zeit, extra) => ({ transactionId: id, formatVersion: 6, bon: nr, bonNumber: nr, startTime: zeit.replace(':00.000Z', ':00.000Z'), time: zeit, endTime: zeit, registerId: kasse, registerName: kasse === 'KASSE-01' ? 'Kasse 1' : 'Kasse 2', operator: 'Hans', type: 'sale', training: false, method: 'cash', payment: 'cash', depositRule: 'automatic', recordHash: 'h-' + id, ...extra });
const gluehwein = (qty) => ({ key: 'gluehrot:base:normal', id: 'gluehrot', name: 'Glühwein rot', price: 3.5, category: 'Getränke', qty, deposits: [{ name: 'Glaspfand', price: 2 }], lineTotal: 5.5 * qty });
const eintopf = (qty) => ({ key: 'sauerkraut:base:normal', id: 'sauerkraut', name: 'Sauerkraut; "Eintopf"', price: 5.5, category: 'Speisen', qty, deposits: [], lineTotal: 5.5 * qty });

const ARTIKEL = [
  { id: 'gluehrot', name: 'Glühwein rot', category: 'Getränke', taxRate: 19 }, { id: 'sauerkraut', name: 'Sauerkrauteintopf', category: 'Speisen', taxRate: 7 },
  { id: 'pfandminus', name: 'Glas Rückgabe', category: 'Pfand', taxRate: 0 }, { id: 'pfandplus', name: 'Glaspfand', category: 'Pfand', taxRate: 0 }
];
const BONS = [
  // Kasse 1, 05.12. (Abschluss A1)
  bon('b01', '000001', 'KASSE-01', '2026-12-05T10:00:00.000Z', { due: 16.5, total: 16.5, given: 20, change: 3.5, items: [gluehwein(2), eintopf(1)] }),
  bon('b02', '000002', 'KASSE-01', '2026-12-05T10:05:00.000Z', { due: 9.9, total: 9.9, given: 10, change: 0.1, items: [gluehwein(1), eintopf(1), { id: 'DISCOUNT', name: 'Rabatt 10 %', category: 'Rabatt', price: -1.1, qty: 1, lineTotal: -1.1, discountLine: true }] }),
  bon('b03', '000003', 'KASSE-01', '2026-12-05T10:10:00.000Z', { due: 9.4, total: 9.4, given: 9.4, change: 0, items: [gluehwein(2), { id: 'POSITION-DISCOUNT-gluehrot', name: 'Positionsrabatt', category: 'Positionsrabatt', price: -1.6, qty: 1, lineTotal: -1.6, discountLine: true, sourceItemKey: 'gluehrot:base:normal' }] }),
  bon('b04', '000004', 'KASSE-01', '2026-12-05T10:15:00.000Z', { due: -4, total: -4, given: 0, change: 4, isPayout: true, items: [{ id: 'pfandminus', name: 'Glas Rückgabe', price: -2, category: 'Pfand', qty: 2, deposits: [], lineTotal: -4 }] }),
  bon('b05', '000005', 'KASSE-01', '2026-12-05T10:20:00.000Z', { method: 'account-charge', payment: 'account-charge', accountId: 'ACC-1', accountName: 'Stadtmarketing', due: 11, total: 11, given: 0, change: 0, items: [eintopf(2)] }),
  bon('b06', '000006', 'KASSE-01', '2026-12-05T10:25:00.000Z', { due: 0.5, total: 0.5, given: 0.5, change: 0, items: [eintopf(1), { id: 'VOUCHER-G1', name: 'Gutschein G1', price: -5, category: 'Gutschein', qty: 1, deposits: [], lineTotal: -5, voucherCredit: { code: 'G1' } }] }),
  bon('b07', '000007', 'KASSE-01', '2026-12-05T10:30:00.000Z', { type: 'personal', method: 'internal-personal', payment: 'internal-personal', due: 5.5, total: 5.5, given: 0, change: 0, items: [eintopf(1)] }),
  bon('b08', '000008', 'KASSE-01', '2026-12-05T10:35:00.000Z', { type: 'reversal', due: -16.5, total: -16.5, given: 0, change: 0, originalTransactionId: 'b01', originalBon: '000001', reason: 'Storno: falsch getippt', items: [{ ...gluehwein(2), qty: -2, lineTotal: -11 }, { ...eintopf(1), qty: -1, lineTotal: -5.5 }] }),
  bon('b09', '000009', 'KASSE-01', '2026-12-05T10:40:00.000Z', { due: 4, total: 4, given: 4, change: 0, items: [{ id: 'unbekannt-x', name: 'Sonderartikel', price: 4, category: 'Sonstiges', qty: 1, deposits: [], lineTotal: 4 }] }),
  bon('b10', '000010', 'KASSE-01', '2026-12-05T10:45:00.000Z', { method: 'pfand-spende', payment: 'pfand-spende', due: -2, total: -2, given: 0, change: 0, isPayout: true, items: [{ id: 'pfandminus', name: 'Glas Rückgabe', price: -2, category: 'Pfand', qty: 1, deposits: [], lineTotal: -2 }] }),
  // schlanker Bon (über 7,5 KB an der Kasse): keine Zeilenbeträge, kein Pfand -> Rest 4,00
  { kcSchlank: true, transactionId: 'b11', bon: '000011', bonNumber: '000011', time: '2026-12-05T10:50:00.000Z', endTime: '2026-12-05T10:50:00.000Z', startTime: '2026-12-05T10:49:00.000Z', registerId: 'KASSE-01', registerName: 'Kasse 1', operator: 'Hans', type: 'sale', training: false, method: 'cash', payment: 'cash', due: 11, total: 11, items: [{ id: 'gluehrot', name: 'Glühwein rot', qty: 2, price: 3.5, category: 'Getränke' }] },
  bon('b12', '000012', 'KASSE-01', '2026-12-05T10:55:00.000Z', { method: 'sumup', payment: 'sumup', due: 5.5, total: 5.5, given: 0, change: 0, items: [eintopf(1)] }),
  bon('bT', 'T-000001', 'KASSE-01', '2026-12-05T11:00:00.000Z', { training: true, due: 5.5, total: 5.5, items: [eintopf(1)] }),
  // Kasse 1, 06.12. (Abschluss A2)
  bon('b20', '000013', 'KASSE-01', '2026-12-06T12:00:00.000Z', { due: 5.5, total: 5.5, given: 10, change: 4.5, items: [gluehwein(1)] }),
  // Kasse 1 nach dem letzten Abschluss -> gehört zu keinem Abschluss
  bon('b30', '000014', 'KASSE-01', '2026-12-06T22:00:00.000Z', { due: 5.5, total: 5.5, given: 5.5, change: 0, items: [eintopf(1)] }),
  // Kasse 2, 05.12. (Abschluss B1)
  bon('c01', '000001', 'KASSE-02', '2026-12-05T11:00:00.000Z', { due: 11, total: 11, given: 11, change: 0, items: [gluehwein(2)] })
];
BONS.push({ ...BONS[0] }); // doppelt geliefert -> zählt einmal
const TRINKGELD = [{ id: 't1', time: '2026-12-05T10:06:00.000Z', registerId: 'KASSE-01', registerName: 'Kasse 1', operator: 'Hans', amount: 0.1, source: 'roundup', bonNumber: '000002', training: false }];
const ENTNAHMEN = [{ withdrawalId: 'w1', time: '2026-12-05T10:58:00.000Z', registerId: 'KASSE-01', registerName: 'Kasse 1', operator: 'Hans', amount: 20, reason: 'Einkauf Brötchen', note: '', training: false },
  { withdrawalId: 'w0', time: '2026-12-05T10:59:00.000Z', registerId: 'KASSE-01', operator: 'Hans', amount: 0, erstattungImBon: 3, reason: 'Reklamation', training: false }];
const abschluss = (id, kasse, tag, von, bis, anzahl, extra) => ({ format: 'KC_CASH_CLOSING', version: 4, closingId: id, registerId: kasse, registerName: kasse === 'KASSE-01' ? 'Kasse 1' : 'Kasse 2', operator: 'Hans', businessDate: tag, createdAt: bis, periodStart: von, periodEnd: bis, expectedCash: 0, cashIn: 0, voucherSalesCash: 0, transactionCount: anzahl, ...extra });
const ABSCHLUESSE = [
  abschluss('A1', 'KASSE-01', '2026-12-05', null, '2026-12-05T20:00:00.000Z', 12, { cashIn: 150 }),
  abschluss('A2', 'KASSE-01', '2026-12-06', '2026-12-05T20:00:00.000Z', '2026-12-06T20:00:00.000Z', 1),
  abschluss('B1', 'KASSE-02', '2026-12-05', null, '2026-12-05T21:00:00.000Z', 2)   // Abschluss nennt 2 Bons, vorhanden ist 1 -> Abweichung
];
const UNTERNEHMEN = { name: 'Musterverein e. V.', strasse: 'Marktplatz 1', plz: '12345', ort: 'Musterstadt', land: 'DEU', steuernummer: '123/4567/8901', ustId: '', standort: 'Weihnachtsmarkt' };
module.exports = { ARTIKEL, BONS, TRINKGELD, ENTNAHMEN, ABSCHLUESSE, UNTERNEHMEN, VON: '2026-12-01', BIS: '2026-12-31', JETZT: '2026-12-18T12:00:00.000Z' };
