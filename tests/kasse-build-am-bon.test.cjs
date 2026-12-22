/* KC-KASSE-BON-BUILD (r166, 22.12.2026) – N14 aus PRUEFUNG_FUENF.md. Aufruf: node tests/kasse-build-am-bon.test.cjs
   Jeder Bon speichert den Programmstand der Kasse; der Import behält ihn, der Finanzamt-Export nimmt ihn. Alte Bons: „unbekannt“. */
'use strict';
const H = require('./hilfe-kasse-browser.cjs'), { lies } = H, pr = H.pruefer();
const F = require('./fixtures/dsfinvk-beispiel.js'), V = require('../cores/dsfinvk-export-core/dsfinvk-vorgabe-2-4.js');
const spalte = (text, name) => { // cashregister.csv: Werte mit Komma stehen in Anführungszeichen
  const z = String(text).split('\r\n').filter(Boolean).map((l) => [...l.matchAll(/(?:^|;)(?:"((?:[^"]|"")*)"|([^;]*))/g)].map((m) => m[1] ?? m[2]));
  const i = z[0].indexOf(name); return z.slice(1).map((r) => r[i]);
};
(async () => {
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/kasse-build-am-bon.test.cjs'));
  for (const r of ['', 'schulung/']) {
    const C = require('../' + r + 'cores/sales-import-core/sales-import-core.js'), K = require('../' + r + 'cores/dsfinvk-export-core/dsfinvk-export-core.js');
    const lade = (bons) => { const text = C.stringifyStorage(bons); return { text, bons: C.parseStorage(text) }; };
    const NEU = '0.31.3.6-r166-buildkennung', bon = (id, extra) => ({ transactionId: id, bon: id, time: '2026-12-22T12:00:00.000Z', registerId: 'KASSE-01', registerName: 'Kasse 1', operator: 'Anna', type: 'sale', method: 'cash', total: 3, items: [{ id: 'a', name: 'Wasser', qty: 1, price: 3, vat: 19 }], ...extra });
    const g = lade([bon('n1', { kasseBuild: NEU }), bon('n2', { kasseBuild: NEU }), bon('n3', {}), bon('n4', { type: 'reversal', originalType: 'sale', originalTransactionId: 'n1', total: -3, kasseBuild: NEU })]);
    const von = (id) => g.bons.find((b) => b.transactionId === id) || {};
    pr(`${r}Import: Stand bleibt am Bon, alter Bon ohne Stand`, von('n1').kasseBuild === NEU && von('n2').kasseBuild === NEU && von('n3').transactionId === 'n3' && von('n3').kasseBuild === undefined, JSON.stringify(g.bons.map((b) => b.kasseBuild)));
    pr(`${r}Import: Storno behält Stand und Verweis`, von('n4').kasseBuild === NEU && von('n4').originalTransactionId === 'n1' && von('n4').originalType === 'sale' && von('n1').originalType === undefined);
    pr(`${r}Import: Stand steht nur einmal im Speicher`, g.text.split(NEU).length === 2);
    pr(`${r}Import: zweimal speichern ändert nichts`, JSON.stringify(lade(g.bons).bons) === JSON.stringify(g.bons));

    const lauf = (stand) => {
      const e = K.baue({ vorgabe: V, bons: F.BONS.map((b, i) => ({ ...b, ...(stand(i) ? { kasseBuild: stand(i) } : {}) })), trinkgeld: F.TRINKGELD, entnahmen: F.ENTNAHMEN, abschluesse: F.ABSCHLUESSE, artikel: F.ARTIKEL, unternehmen: F.UNTERNEHMEN, von: F.VON, bis: F.BIS, jetzt: F.JETZT, quelle: 'Test', software: { version: 'PC-STAND-X' } });
      return { sw: spalte(e.dateien.find((d) => d.name === 'cashregister.csv').text, 'KASSE_SW_VERSION'), codes: e.bericht.befunde.map((b) => b.code), text: K.berichtText ? K.berichtText(e.bericht) : '' };
    };
    const neu = lauf(() => NEU), alt = lauf(() => ''), misch = lauf((i) => (i % 2 ? NEU : '')), zwei = lauf((i) => (i % 2 ? NEU : '0.31.3.6-r167-schulung-angleichen'));
    const viele = lauf((i) => `0.31.3.6-r${200 + i}-ein-langer-name`);
    pr(`${r}Export: Stand der Kasse, nicht der des PC-Managers`, neu.sw.length > 0 && neu.sw.includes(NEU) && neu.sw.every((x) => x === NEU || x === 'unbekannt') && !neu.codes.some((c) => c.startsWith('KASSENSTAND')), neu.sw.join(' | '));
    pr(`${r}Export: alte Bons „unbekannt“ mit Warnung`, alt.sw.length > 0 && alt.sw.every((x) => x === 'unbekannt') && alt.codes.includes('KASSENSTAND-UNBEKANNT'), alt.sw.join(' | '));
    pr(`${r}Export: gemischter Tag nennt beides`, misch.sw.some((x) => x.includes('unbekannt') && x.includes('r166')) && misch.codes.includes('KASSENSTAND-MEHRERE'), misch.sw.join(' | '));
    pr(`${r}Export: zwei Stände, höchstens 50 Zeichen`, zwei.sw.some((x) => x.includes('r166') && x.includes('r167')) && [...misch.sw, ...zwei.sw, ...viele.sw].every((x) => x.length <= 50), [...zwei.sw, ...viele.sw].join(' | '));
    pr(`${r}Prüfbericht nennt den PC-Manager-Stand`, neu.text.includes('PC-STAND-X'));
  }
  await H.mitKasse(['pos', 'schulung/pos'], async (p, seite, js) => {
    const r = await p.evaluate(async () => {
      const zu = () => document.querySelectorAll('dialog[open]').forEach((d) => d.close());
      const o = { build: document.querySelector('script[src*="app.js?build="]').src.match(/build=([^&]+)/)[1] };
      await window.__kcTxHydrated; state.operatorConfirmedForSale = true; state.cart = []; OFFERS = [];
      const P = PRODUCTS.find((x) => x.id === 'grot'); addConfiguredProduct(P, null); state.given = 20;
      const v = await completeSale('cash', { silent: true }); zu(); o.bon = readTransactions().find((b) => b.transactionId === v.transactionId);
      complaintArticles = new Map([[P.id, 1]]); complaintReason = 'Test'; const rek = await recordComplaintRefund(Number(P.price)); zu();
      await reverseCompletedTransaction(o.bon, 'Test'); zu();
      const alle = readTransactions(); o.refund = alle.find((b) => b.transactionId === rek.transactionId); o.storno = alle.find((b) => b.type === 'reversal');
      o.schlank = kcSchlankerBon(o.bon); o.gesichert = (await sha256Hex(canonicalTransaction({ ...o.bon, recordHash: undefined }))) === o.bon.recordHash;
      o.verfaelscht = (await sha256Hex(canonicalTransaction({ ...o.bon, recordHash: undefined, kasseBuild: 'x' }))) === o.bon.recordHash;
      o.paket = KCBExchange.buildEventPayload({ transactions: [o.bon] });
      return o;
    });
    pr('Verkauf speichert den laufenden Programmstand', !!r.bon && r.bon.kasseBuild === r.build && /-r\d+-/.test(r.build), r.bon?.kasseBuild);
    pr('Stand steht auch im schlanken Bon (Übertragung)', r.schlank?.kasseBuild === r.build);
    pr('keine Skriptfehler', js.length === 0, js.slice(0, 2).join(' | '));
    pr('Storno und Reklamation speichern ihn auch', r.storno?.kasseBuild === r.build && r.refund?.kasseBuild === r.build, `${r.storno?.kasseBuild} / ${r.refund?.kasseBuild}`);
    pr('Stand ist mit in der Prüfsumme', r.gesichert === true && r.verfaelscht === false, `${r.gesichert}/${r.verfaelscht}`);
    pr('Datenpaket der Kasse (Austausch) enthält ihn', JSON.stringify(r.paket).includes(`"kasseBuild":"${r.build}"`));
  });
  pr.ende();
})().catch((e) => { console.log('FEHLER  Abbruch: ' + e.stack); process.exit(1); });
