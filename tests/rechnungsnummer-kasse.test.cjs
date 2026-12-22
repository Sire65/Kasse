/* KC-KASSE-RECHNUNGSNUMMER (r165, 22.12.2026) – N2 aus PRUEFUNG_FUENF.md. Aufruf: node tests/rechnungsnummer-kasse.test.cjs
   Sammelrechnung: Nummer mit Kassennummer (RG-Jahr-K1-n), damit zwei Kassen nie dieselbe vergeben. Zeitraum nach deutschem Tag. */
'use strict';
const H = require('./hilfe-kasse-browser.cjs'), { lies } = H, pr = H.pruefer();
(async () => {
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/rechnungsnummer-kasse.test.cjs'));
  await H.mitKasse(['pos', 'schulung/pos'], async (p, seite, js) => {
    const r = await p.evaluate(async () => {
      const o = { jahr: new Date().getFullYear() };
      const rechnung = (kasse, vorhanden, daten, von = '', bis = '') => {
        state.master.registerId = kasse;
        kcWrite(KC_ACCOUNT_KEY, [{ id: 'KK', name: 'Test-Konto', active: true }]); kcWrite(KC_ACCOUNT_INVOICES_KEY, vorhanden);
        kcWrite(KC_ACCOUNT_EVENTS_KEY, daten.map((date, i) => ({ eventId: 'E' + i, accountId: 'KK', accountName: 'Test-Konto', amount: 5, date, status: 'open', items: [] })));
        kcRenderAccountControl();
        const s = document.getElementById('invoiceAccount'); if (![...s.options].some((x) => x.value === 'KK')) s.add(new Option('Test-Konto', 'KK')); s.value = 'KK';
        document.getElementById('invoiceFrom').value = von; document.getElementById('invoiceUntil').value = bis;
        kcCreateInvoice(); const l = kcInvoices(); return l.length > vorhanden.length ? l[l.length - 1] : null;
      };
      const jetzt = [new Date().toISOString()], nr = (n) => ({ invoiceId: n, invoiceNo: n, status: 'issued', total: 1, accountName: 'x' });
      o.k1 = rechnung('KASSE-01', [], jetzt); o.k2 = rechnung('KASSE-02', [], jetzt)?.invoiceNo; o.k10 = rechnung('KASSE-10', [], jetzt)?.invoiceNo; o.name = rechnung('BAR WEST', [], jetzt)?.invoiceNo;
      o.weiter = rechnung('KASSE-01', [nr(`RG-${o.jahr}-K1-0007`)], jetzt)?.invoiceNo;
      o.alt = rechnung('KASSE-01', [nr(`RG-${o.jahr}-0003`)], jetzt)?.invoiceNo; o.altBleibt = kcInvoices()[0].invoiceNo;
      o.neuesJahr = rechnung('KASSE-01', [nr(`RG-${o.jahr - 1}-K1-0042`)], jetzt)?.invoiceNo;
      // Buchung am 12.12. um 00:30 Uhr deutscher Zeit = 11.12. 23:30 UTC
      const nacht = ['2026-12-11T23:30:00.000Z'];
      o.nachtDrin = !!rechnung('KASSE-01', [], nacht, '2026-12-12', '2026-12-12'); o.nachtVortag = !!rechnung('KASSE-01', [], nacht, '2026-12-11', '2026-12-11');
      [KC_ACCOUNT_KEY, KC_ACCOUNT_INVOICES_KEY, KC_ACCOUNT_EVENTS_KEY].forEach((k) => localStorage.removeItem(k)); return o;
    });
    const J = r.jahr;
    pr('Kasse 1: RG-Jahr-K1-0001, Kasse an der Rechnung vermerkt', r.k1?.invoiceNo === `RG-${J}-K1-0001` && r.k1.registerId === 'KASSE-01', r.k1?.invoiceNo);
    pr('Kasse 2 und 10 haben eigene Nummern', r.k2 === `RG-${J}-K2-0001` && r.k10 === `RG-${J}-K10-0001`, `${r.k2} / ${r.k10}`);
    pr('Kasse ohne Nummer im Namen: Name statt Nummer, nie doppelt', r.name === `RG-${J}-KBARWEST-0001`, r.name);
    pr('Weiter nach der höchsten Nummer, auch bei Lücke', r.weiter === `RG-${J}-K1-0008`, r.weiter);
    pr('Alte Nummern dieses Jahres bleiben und werden weitergezählt', r.alt === `RG-${J}-K1-0004` && r.altBleibt === `RG-${J}-0003`, `${r.altBleibt} → ${r.alt}`);
    pr('Neues Jahr beginnt bei 0001', r.neuesJahr === `RG-${J}-K1-0001`, r.neuesJahr);
    pr('Buchung um 00:30 Uhr gehört zum deutschen Tag', r.nachtDrin === true && r.nachtVortag === false);
    pr('keine Skriptfehler', js.length === 0, js.slice(0, 2).join(' | '));
  });
  pr.ende();
})().catch((e) => { console.log('FEHLER  Abbruch: ' + e.message); process.exit(1); });
