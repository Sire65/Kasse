/* KC-KASSE-WECHSELGELD-GEMEINSAM (r163, 22.12.2026) – M3 aus PRUEFUNG_FUENF.md. Aufruf: node tests/wechselgeld-gemeinsam.test.cjs
   Ein gemeinsamer Wechselgeldbestand (Übergabecode „für mehrere Kassen“, Kurzcode mit Kassenziffer 9, Übergabe vom PC-Manager)
   wird halbe-halbe je Kasse gebucht und zählt im Abschluss jeder Kasse. Vorher: ohne Kasse gespeichert, in keinem Abschluss. */
'use strict';
const H = require('./hilfe-kasse-browser.cjs'), { lies } = H, pr = H.pruefer();

(async () => {
  for (const d of ['pos', 'schulung/pos']) {
    const h = lies(d + '/index.html'), sw = lies(d + '/service-worker.js');
    pr(`${d}: Module 1.3.1 / 1.1.1 / 0.2.0 in Seite und Zwischenspeicher`, ['kc-finance-transfer-kasse.js?build=1.3.1', 'kc-sync-cash-transfer.js?build=1.1.1', 'kc-bedienung-farbig.js?build=0.2.0'].every((x) => h.includes(x) && sw.includes(x)));
  }
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/wechselgeld-gemeinsam.test.cjs'));

  await H.mitKasse(['pos', 'schulung/pos'], async (p, seite, js) => {
    const r = await p.evaluate(async () => {
      const o = {}, lese = () => JSON.parse(localStorage.getItem('kc_cash_movements') || '[]');
      const leer = () => ['kc_cash_movements', 'kc_cash_used_transfers', 'kc_closings', 'kc_cash_withdrawals_v018', 'kc_tip_records', 'kc_abschluss_abdeckung_v1'].forEach((k) => localStorage.removeItem(k));
      const kasse = (id) => { state.master.registerId = id; };
      const fehler = (f) => { try { f(); return ''; } catch (e) { return (e.code || '') + ' ' + e.message; } };
      const erzeuge = (betrag, kassen) => {
        document.getElementById('sharedCashEnabled').checked = true; document.getElementById('sharedCashAmount').value = String(betrag);
        document.getElementById('sharedCashRegisters').value = kassen; document.getElementById('sharedCashDate').value = localBusinessDate();
        kcCreateSharedCash(); return document.getElementById('sharedCashPayloadOut').value;
      };
      // 1) Übergabecode 1200 € für zwei Kassen
      leer(); kasse('KASSE-01');
      const code = erzeuge(1200, 'KASSE-01,KASSE-02');
      o.status = document.getElementById('sharedCashStatus').textContent;
      document.getElementById('cashDepositPayload').value = code; document.getElementById('applyCashDeposit').disabled = false; document.getElementById('applyCashDeposit').click();
      o.meldung = document.getElementById('cashDepositResult').textContent;
      o.b1 = lese().map((m) => [m.registerId, m.total, m.kassetteTotal]);
      o.soll1 = closingSnapshot().expectedCash; o.ein1 = closingSnapshot().cashIn;
      pflegeAnfangsbestandHinweis(); o.hinweis = document.getElementById('closingOpeningHint').textContent;
      o.doppelt = fehler(() => applyCashPayload(code));
      o.zweiteEroeffnung = fehler(() => applyCashPayload(erzeuge(100, 'KASSE-01,KASSE-02')));
      const a = createClosing(); o.abschluss1 = a && a.payload.cashIn;
      o.danach = closingSnapshot().cashIn;
      // 2) dieselbe Übergabe an Kasse 2
      kasse('KASSE-02'); applyCashPayload(code); o.ein2 = closingSnapshot().cashIn; o.abschluss2 = createClosing()?.payload.cashIn;
      // 3) fremde Kasse
      kasse('KASSE-03'); o.fremd = fehler(() => applyCashPayload(code));
      // 4) Kurzcode mit Kassenziffer 9 (Anfangsbestand 600 €)
      leer(); kasse('KASSE-01');
      const z = '19060000'; let q = 0; for (let i = 0; i < z.length; i++) q += Number(z[i]) * (i + 2);
      applyCashShortCode(`1-9-060000-${q % 10}`); o.kurz = closingSnapshot().cashIn;
      // 5) krumme Beträge: Summe bleibt genau
      const teile = (t, k) => k.map((x) => gemeinsamAnteilFuer({ total: t, registerIds: k }, x));
      o.krumm = [teile(100.01, ['A', 'B']), teile(100, ['A', 'B', 'C']), teile(0.29, ['A', 'B'])];
      // 6) vor r163 ungeteilt übernommen: nicht noch einmal buchen
      leer(); const alt = erzeuge(500, 'KASSE-01,KASSE-02'), id = decodeCashPayload(alt).transferId;
      localStorage.setItem('kc_cash_used_transfers', JSON.stringify([id])); o.alt = fehler(() => applyCashPayload(alt)); o.altAnzahl = lese().length;
      // 7) Vorschau
      window.KCBedienungFarbig; document.getElementById('cashDepositDialog').showModal(); await new Promise((x) => setTimeout(x, 400));
      const feld = document.getElementById('cashDepositPayload'); feld.value = alt; feld.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((x) => setTimeout(x, 300));
      o.vorschau = document.getElementById('kcBgVorschau')?.textContent || ''; document.getElementById('cashDepositDialog').close();
      // 8) unverändert: normale Übergabe nur für diese Kasse
      leer(); document.getElementById('sharedCashEnabled').checked = false; document.getElementById('sharedCashAmount').value = '300'; kcCreateSharedCash();
      applyCashPayload(document.getElementById('sharedCashPayloadOut').value); o.einzeln = [closingSnapshot().cashIn, lese()[0].transferId.includes('#')];
      leer(); return o;
    });
    pr('Code nennt die Hälften', /KASSE-01 600,00.*KASSE-02 600,00/.test(r.status), r.status);
    pr('Kasse 1 bucht 600 von 1200 € unter ihrer Kennung', JSON.stringify(r.b1) === '[["KASSE-01",600,1200]]', JSON.stringify(r.b1));
    pr('Meldung nennt Anteil und Gesamtbetrag', /600,00.*KASSE-01.*Anteil.*1\.200,00/.test(r.meldung), r.meldung);
    pr('Erwarteter Bestand Kasse 1 enthält die 600 €', r.ein1 === 600 && r.soll1 === 600, `${r.ein1} / ${r.soll1}`);
    pr('Hinweis im Abschluss: Anteil statt „kein Anfangsbestand“', /Anteil am gemeinsamen Anfangsbestand.*600,00.*1\.200,00/.test(r.hinweis), r.hinweis);
    pr('Zweites Einlesen wird abgelehnt', r.doppelt.startsWith('KC_CASH_DUPLICATE'), r.doppelt);
    pr('Zweiter Anfangsbestand am selben Tag wird abgelehnt', /bereits ein Anfangsbestand/.test(r.zweiteEroeffnung), r.zweiteEroeffnung);
    pr('Abschluss Kasse 1 führt 600 €, danach nicht noch einmal', r.abschluss1 === 600 && r.danach === 0, `${r.abschluss1} / ${r.danach}`);
    pr('Abschluss Kasse 2 führt ebenfalls 600 €', r.ein2 === 600 && r.abschluss2 === 600, `${r.ein2} / ${r.abschluss2}`);
    pr('Nicht genannte Kasse wird abgelehnt', /nicht für KASSE-03/.test(r.fremd), r.fremd);
    pr('Kurzcode „gemeinsam“ 600 € → 300 € je Kasse', r.kurz === 300, String(r.kurz));
    pr('Krumme Beträge: Summe stimmt auf den Cent', JSON.stringify(r.krumm) === '[[50.01,50],[33.34,33.33,33.33],[0.15,0.14]]', JSON.stringify(r.krumm));
    pr('Vor r163 übernommener Bestand wird nicht doppelt gebucht', r.alt.startsWith('KC_CASH_DUPLICATE') && r.altAnzahl === 0, r.alt);
    pr('Vorschau zeigt den Anteil dieser Kasse', /Anteil dieser Kasse: 250,00/.test(r.vorschau), r.vorschau);
    pr('Unverändert: Übergabe nur für diese Kasse', r.einzeln[0] === 300 && r.einzeln[1] === false, JSON.stringify(r.einzeln));
    pr('keine Skriptfehler', js.length === 0, js.slice(0, 2).join(' | '));
  });

  // Übergabe vom PC-Manager mit Bestätigung (Finance-Weg) und Direktweg
  const gemeldet = [];
  await H.mitKasse(['pos'], async (p) => {
    await p.waitForSelector('#kcFinanceTransferUebernehmen', { timeout: 20000 }).catch(() => {});
    const text = await p.evaluate(() => document.getElementById('kcFinanceTransferOverlay')?.textContent || '');
    pr('Fenster „Neue Kassenfüllung“ nennt den Anteil', /200,00/.test(text) && !/400,00/.test(text), text.replace(/\s+/g, ' ').slice(0, 120));
    await p.evaluate(() => { window.KCMeldeweg = { ...(window.KCMeldeweg || {}), ueberCompanion: async (art, d) => { window.__m = [art, d]; } }; document.getElementById('kcFinanceTransferUebernehmen')?.click(); });
    await p.waitForTimeout(1500);
    const r = await p.evaluate(() => ({ m: window.__m, b: JSON.parse(localStorage.getItem('kc_cash_movements') || '[]').map((x) => [x.registerId, x.total]), ein: closingSnapshot().cashIn }));
    pr('Übernommen: 200 € gebucht, bestätigt und im Abschluss', JSON.stringify(r.b) === '[["KASSE-01",200]]' && r.m?.[1]?.amount === 200 && r.ein === 200, JSON.stringify(r));
    pr('Kassen-PC bekommt die Quittung', gemeldet.length === 1, String(gemeldet.length));
  }, { vorher: async (ctx) => {
    const d = new Date(), tag = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(d);
    const payload = { format: 'KC_CASH_TRANSFER', version: 4, transferId: 'POOL-1', scope: 'shared', registerIds: ['KASSE-01', 'KASSE-02'], type: 'opening', time: d.toISOString(), effectiveDate: tag, breakdown: { 400: 1 }, looseBreakdown: { 400: 1 }, coinRolls: {}, looseTotal: 400, rollTotal: 0, total: 400, confirmationRequested: true };
    let h = 2166136261; for (const c of JSON.stringify(payload)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } payload.checksum = (h >>> 0).toString(16).padStart(8, '0');
    let offen = true;
    await ctx.route(/\/kc-sync-finance-transfer(\?.*)?$/, (q) => q.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ pending: offen ? { transferId: 'POOL-1#KASSE-01', payload } : null }) }));
    await ctx.route(/\/kc-sync-finance-transfer-ack(\?.*)?$/, (q) => { offen = false; gemeldet.push(q.request().postData()); return q.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  } });
  pr.ende();
})().catch((e) => { console.log('FEHLER  Abbruch: ' + e.message); process.exit(1); });
