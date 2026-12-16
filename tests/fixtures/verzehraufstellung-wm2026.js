/* Testdaten KC-PCM-VERZEHRAUFSTELLUNG: Weihnachtsmarkt 2026, Konto ACC-STADTMARKETING.
   Nachgestellte Buchungen (keine echten Bons) mit denselben Summen wie die echten Tagesabschlüsse:
   271,00 EUR gesamt = Kasse 1: 243,50 EUR + Kasse 2: 27,50 EUR. */
const NAME = { 'KASSE-01': 'Kasse 1', 'KASSE-02': 'Kasse 2' };
let lauf = 0;
const ware = (id, name, category, qty, price, pfand = 0) => ({ id, name, category, qty, price, lineTotal: +((price + pfand) * qty).toFixed(2), deposits: pfand ? [{ id: 'glass', name: 'Glaspfand', price: pfand }] : [] });
const bon = (kasse, tag, uhr, items, mehr = {}) => {
  const total = +items.reduce((s, i) => s + i.lineTotal, 0).toFixed(2); lauf++;
  return { transactionId: `VZ-${lauf}`, bon: String(900000 + lauf), time: `${tag}T${uhr}:00.000Z`, registerId: kasse, registerName: NAME[kasse], operator: 'Team', type: 'sale', training: false, method: 'account-charge', payment: 'account-charge', due: total, total, items, ...mehr };
};
const gweiss = (n) => ware('gweiss', 'Glühwein weiß', 'Getränke', n, 3.5, 2);
const grot = (n) => ware('grot', 'Glühwein rot', 'Getränke', n, 3.5, 2);
const gkm = (n) => ware('gruenkohlmett', 'Grünkohl + Mettwurst', 'Speisen', n, 7);

const KONTO = [
  bon('KASSE-02', '2026-12-04', '16:30', [gweiss(3)]),                 // 16,50
  bon('KASSE-02', '2026-12-04', '16:50', [gweiss(2)]),                 // 11,00  -> Kasse 2: 27,50
  bon('KASSE-01', '2026-12-06', '11:46', [gkm(1)]),                    //  7,00
  bon('KASSE-01', '2026-12-08', '17:06', [gkm(2)]),                    // 14,00
  bon('KASSE-01', '2026-12-10', '17:10', [gkm(12), grot(6)]),          // 84 + 33 = 117
  bon('KASSE-01', '2026-12-10', '17:40', [gkm(8), grot(4), ware('sauerkraut', 'Sauerkrauteintopf', 'Speisen', 4, 5.5), ware('mettwurst', 'Mettwurst', 'Speisen', 4, 1.5)]), // 56 + 22 + 22 + 6 = 106
  bon('KASSE-01', '2026-12-10', '20:15', [ware('glasminus', 'Glasrückgabe', 'Pfand', 3, -2)]), // -6 -> 10.12.: 217,00
  bon('KASSE-01', '2026-12-12', '12:05', [ware('gruenkohl', 'Grünkohl', 'Speisen', 1, 5.5)])   //  5,50 -> Kasse 1: 243,50
];
// Darf alles NICHT zählen:
const storniert = bon('KASSE-01', '2026-12-09', '18:00', [gkm(1)]);
const STOERUNG = [
  bon('KASSE-01', '2026-12-07', '15:00', [gkm(5)], { training: true }),                     // Übung
  bon('KASSE-01', '2026-12-07', '15:05', [grot(2)], { method: 'cash', payment: 'cash' }),   // bar
  bon('KASSE-01', '2026-12-07', '15:10', [grot(1)], { type: 'personal' }),                  // Personal
  bon('KASSE-01', '2026-11-20', '15:00', [gkm(3)]),                                         // vor dem Markt (Probe)
  storniert,                                                                                // auf Konto gebucht ...
  { ...bon('KASSE-01', '2026-12-09', '18:03', [{ ...gkm(1), qty: -1, lineTotal: -7 }]), type: 'reversal', originalTransactionId: storniert.transactionId } // ... und storniert
];
const abschluss = (kasse, tag, betrag, mehr = {}) => ({ format: 'KC_CASH_CLOSING', closingId: `CL-${kasse}-${tag}`, registerId: kasse, registerName: NAME[kasse], businessDate: tag, createdAt: `${tag}T21:00:00.000Z`, expectedCash: 0, accountSales: betrag, accountBreakdown: betrag ? [{ name: 'Stadtmarketing Werne', amount: betrag }] : [], ...mehr });
const ABSCHLUESSE = [
  abschluss('KASSE-02', '2026-12-04', 27.5), abschluss('KASSE-01', '2026-12-04', 0),
  abschluss('KASSE-01', '2026-12-06', 7), abschluss('KASSE-01', '2026-12-08', 14), abschluss('KASSE-01', '2026-12-09', 0),
  abschluss('KASSE-01', '2026-12-10', 217), abschluss('KASSE-01', '2026-12-12', 5.5)
];
const KONTEN = [{ id: 'ACC-STADTMARKETING', name: 'Stadtmarketing Werne', status: 'active', addressName: 'Stadtmarketing Werne', addressStreet: 'Konrad-Adenauer-Platz 1', addressZip: '59368', addressCity: 'Werne' }];

module.exports = { KONTO, STOERUNG, VERKAEUFE: [...KONTO, ...STOERUNG], ABSCHLUESSE, KONTEN, bon, ware, abschluss, gkm, grot, ZEITRAUM: { von: '2026-12-04', bis: '2026-12-13' } };
