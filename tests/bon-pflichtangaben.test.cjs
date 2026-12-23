/* KC-KASSE-BON-PFLICHTANGABEN, KC-KASSE-TSE-ALLE-VORGAENGE, KC-KASSE-ENTNAHME-BANK (r170, PRUEFUNG_FUENF K1/K2/M12).
   Kern: processData nach DSFinV-K 2.4 Anhang I, Entnahme „Bank / Tresor“ = Geldtransit Schlüssel 5, Reklamation nicht doppelt.
   Browser (Kasse und Schulung): Anschrift, Beginn/Ende und Kassen-ID am Bon, kein TSE-Block ohne TSE; mit TSE-Nachbau: Angaben und
   Prüf-QR am Bon, Storno/Reklamation/Trinkgeld/Entnahme genau einmal signiert, Ausfall sichtbar, Buchung nie aufgehalten. */
const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..'), lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');
let f = 0; const pr = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z && !b ? '  [' + z + ']' : ''}`); if (!b) f++; };
const K = require('../cores/dsfinvk-export-core/dsfinvk-export-core.js');

// ---- 1. Kern
const bon = (x) => ({ transactionId: 'a', type: 'sale', method: 'cash', depositRule: 'automatic', ...x });
const vd = (art, r) => (K.vorgangsdaten ? K.vorgangsdaten(art, r) : undefined);   // fehlt vor r170: Prüfung wird rot statt abzubrechen
pr('processData: Glühwein mit Pfand 19 % und Essen 7 %, bar', vd('bon', bon({ due: 12.5, items: [{ id: 'g', name: 'Glühwein', qty: 1, price: 3.5, lineTotal: 5.5, taxRate: 19, deposits: [{ name: 'Glaspfand', price: 2, taxRate: 19 }] }, { id: 'k', name: 'Essen', qty: 1, price: 7, lineTotal: 7, taxRate: 7 }] })) === 'Beleg^5.50_7.00_0.00_0.00_0.00^12.50:Bar');
pr('processData: Trinkgeld steht bei 0 %', vd('trinkgeld', { id: 't', amount: 1.5 }) === 'Beleg^0.00_0.00_0.00_0.00_1.50^1.50:Bar');
pr('processData: Entnahme Bank / Tresor bei 0 %, negativ', vd('entnahme', { withdrawalId: 'w', amount: 500, reason: 'Bank / Tresor' }) === 'Beleg^0.00_0.00_0.00_0.00_-500.00^-500.00:Bar');
pr('processData: steuerlich offener Grund wird nicht geraten', vd('entnahme', { withdrawalId: 'w', amount: 5, reason: 'WC-Geld' }) === null);
pr('processData: Artikel ohne Steuersatz wird nicht geraten', vd('bon', bon({ due: 5, items: [{ id: 'x', name: 'Divers', qty: 1, price: 5, lineTotal: 5 }] })) === null);
{
  const zeit = (h) => `2026-12-12T${h}:00:00.000Z`;
  const vorgabe = require('../cores/dsfinvk-export-core/dsfinvk-vorgabe-2-4.js');
  const entn = (id, reason, amount, x = {}) => ({ withdrawalId: id, time: zeit('11'), registerId: 'KASSE-01', amount, reason, ...x });
  const erg = K.baue({ vorgabe, von: '2026-12-12', bis: '2026-12-12',
    bons: [{ transactionId: 'R1', bon: '7', type: 'refund', method: 'complaint-refund', registerId: 'KASSE-01', time: zeit('11'), due: -5, items: [{ id: 'x', name: 'Reklamation', qty: 1, price: -5, lineTotal: -5, taxRate: 7 }], recordHash: 'h' }],
    entnahmen: [entn('E1', 'Bank / Tresor', 100), entn('E2', 'WC-Geld', 5), entn('E3', 'Reklamation', 5, { complaint: { refundTransactionId: 'R1' } }), entn('E4', 'Reklamation', 3, { complaint: { refundTransactionId: 'FEHLT' } })],
    trinkgeld: [], abschluesse: [{ closingId: 'Z1', registerId: 'KASSE-01', createdAt: zeit('20'), businessDate: '2026-12-12' }], artikel: [], unternehmen: {}, settings: {} });
  const tab = (n) => { const d = (erg.dateien || []).find((x) => x.name === n); const [k, ...z] = (d?.text || '').trim().split('\r\n').map((l) => l.split(';').map((v) => v.replace(/^"|"$/g, ''))); return z.map((r) => Object.fromEntries(k.map((s, i) => [s, r[i]]))); };
  const zeilen = tab('lines.csv'), vat = tab('lines_vat.csv');
  const z = (id) => zeilen.find((r) => r.BON_ID === id), v = (id) => vat.find((r) => r.BON_ID === id);
  pr('Export: Bank / Tresor = Geldtransit, Schlüssel 5', z('E1')?.GV_TYP === 'Geldtransit' && v('E1')?.UST_SCHLUESSEL === '5', JSON.stringify([z('E1'), v('E1')]));
  pr('Export: WC-Geld bleibt Auszahlung, Schlüssel 7', z('E2')?.GV_TYP === 'Auszahlung' && v('E2')?.UST_SCHLUESSEL === '7', JSON.stringify([z('E2'), v('E2')]));
  pr('Export: Reklamationsprotokoll zu einem Bon zählt nicht doppelt', !!z('R1') && !z('E3'), zeilen.map((r) => r.BON_ID).join());
  pr('Export: fehlt der Bon, bleibt die Auszahlung im Export', !!z('E4'));
}
pr('Export-Kern in der Schulung gleich', lies('cores/dsfinvk-export-core/dsfinvk-export-core.js') === lies('schulung/cores/dsfinvk-export-core/dsfinvk-export-core.js'));
for (const d of ['pos', 'schulung/pos']) pr(`${d}: keine falsche Angabe „ab 2028 geplante Pflicht“`, !/ab 2028 geplante Pflicht/.test(lies(d + '/index.html') + lies(d + '/app.js')));
pr('Kern und TSE-Anbindung liegen im Zwischenspeicher', ['dsfinvk-export-core.js?build=1.5.1', 'kc-tse-relay.js?build=0.3.0'].every((x) => lies('pos/service-worker.js').includes(x) && lies('pos/index.html').includes(x)));

// ---- 2. Browser
let pw; try { pw = require('playwright'); } catch (e) { console.log('  Playwright fehlt - Browser-Teil NICHT geprüft'); process.exit(f ? 1 : 0); }
const { ohneUebungszwang } = require('./hilfe-kasse-browser.cjs'), { starteMock } = require('./tse-relay-mock.cjs');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => fs.readFile(path.join(W, decodeURIComponent(q.url.split('?')[0])), (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(q.url.split('?')[0])] || 'application/octet-stream' }); r.end(d); }));
(async () => {
  const PORT = Number(process.env.P || 8937), MP = PORT + 1; await new Promise((r) => s.listen(PORT, r));
  const mock = await starteMock(MP), b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
  const neu = async (seite, extra) => {
    const c = await ohneUebungszwang(b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } }));
    await c.route('**/*', (r) => (/^http:\/\/127\.0\.0\.1:/.test(r.request().url()) ? r.continue() : r.abort())); await c.routeWebSocket(/.*/, (ws) => ws.close());
    const p = await c.newPage(); p.js = []; p.on('pageerror', (e) => p.js.push(e.message));
    await p.addInitScript((m) => { localStorage.setItem('kc_master_v040', JSON.stringify(m)); localStorage.setItem('kc_tse_relay_token_v1', 'geheim-123'); }, { registerId: 'KASSE-01', pinLockEnabled: false, ...extra });
    await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
    await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(800);
    await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); window.verkauf = async () => { state.cart = []; addConfiguredProduct(PRODUCTS.find((x) => x.id === 'grot'), null); state.given = grossTotal(); await completeSale('cash', { silent: true }); return readTransactions().at(-1); }; });
    return { c, p };
  };
  try {
    for (const seite of ['pos', 'schulung/pos']) {
      const { c, p } = await neu(seite, { clubName: 'Testverein e.V.', clubStreet: 'Musterweg 1', clubZip: '12345', clubCity: 'Musterstadt' });
      const r = await p.evaluate(async () => { const t = await verkauf(), html = bonSeite(t, false), text = digitalBonText(t); const m = state.master; const s1 = m.clubStreet; m.clubStreet = m.clubZip = m.clubCity = ''; const ohne = bonSeite(t, false); m.clubStreet = s1; return { html, text, ohne, tse: localStorage.getItem('kc_tse_offen_v1') }; });
      pr(`${seite}: Name, Anschrift, Beginn, Ende und Kassen-ID am Bon`, /Testverein e\.V\./.test(r.html) && /Musterweg 1<br>12345 Musterstadt/.test(r.html) && /Beginn \d\d:\d\d:\d\d · Ende \d\d:\d\d:\d\d/.test(r.html) && /Kassen-ID: KASSE-01/.test(r.html));
      pr(`${seite}: dieselben Angaben im digitalen Bon`, /Testverein e\.V\.\nMusterweg 1\n12345 Musterstadt/.test(r.text) && /Beginn \d\d:/.test(r.text) && /Kassen-ID KASSE-01/.test(r.text), r.text);
      pr(`${seite}: ohne Anschrift keine leere oder erfundene Zeile`, !/class="anschrift"/.test(r.ohne));
      pr(`${seite}: ohne TSE kein TSE-Block und nichts gespeichert`, !/class="tse"/.test(r.html) && !/TSE/.test(r.text) && r.tse === null);
      pr(`${seite}: Entnahmegrund Bank / Tresor vorhanden`, await p.evaluate(() => document.querySelectorAll('[data-withdraw-reason="Bank / Tresor"]').length === 1));
      pr(`${seite}: keine JS-Fehler`, !p.js.filter((x) => !/fetch|Load failed|ERR|4739/.test(x)).length, p.js.join('|')); await c.close();
    }
    // Mit TSE-Nachbau
    const { c, p } = await neu('pos', { tseEntwicklungAktiv: true, tseRelayAdresse: `http://127.0.0.1:${MP}/` });
    const ids = () => mock.zustand.anfragen.filter((a) => a.pfad === '/signieren' && a.methode === 'POST').map((a) => a.body);
    const t = await p.evaluate(async () => { const t = await verkauf(); await KCTseRelay.warteAufSignatur(t.transactionId); return t; });
    let h = await p.evaluate((t) => bonSeite(t, false), t);
    pr('TSE: Transaktion, Zähler, Seriennummer und Prüfwert am Bon', /TSE-Transaktion: \d+ · Signaturzähler: \d+/.test(h) && /TSE-Seriennummer: MOCK-SWISSBIT-0001/.test(h) && /Prüfwert: \S{20,}/.test(h));
    pr('TSE: ohne Stammdaten der TSE kein unvollständiger Prüf-QR', !/tse-qr"/.test(h));
    const a = await p.evaluate((t) => { localStorage.setItem('kc_tse_stamm_v1', JSON.stringify({ 'MOCK-SWISSBIT-0001': { signaturAlgorithmus: 'ecdsa-plain-SHA384', zeitformat: 'unixTime', publicKey: 'BHhWOeisRpPBTGQ1W4VUH95TXx2GARf8e2NYZXJoInjtGqnxJ8sZ3CQpYgjI+LYEmW5A37sLWHsyU7nSJUBemyU=' } })); return { a: KCTseRelay.belegAngaben(t), h: bonSeite(t, false) }; }, t);
    const q = String(a.a.qr).split(';');
    pr('TSE: Prüf-QR nach DSFinV-K Anhang I (12 Felder, V0, Zeiten mit Millisekunden)', q.length === 12 && q[0] === 'V0' && q[1] === 'KASSE-01' && q[2] === 'Kassenbeleg-V1' && /^Beleg\^/.test(q[3]) && [q[6], q[7]].every((z) => /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(z)), a.a.qr);
    pr('TSE: QR-Bild am Bon', /class="tse-qr"[^>]*src="data:image\/png;base64,/.test(a.h));
    const v = await p.evaluate(async (t) => {
      const e = { withdrawalId: 'ENT-1', time: new Date().toISOString(), registerId: 'KASSE-01', amount: 100, reason: 'Bank / Tresor' };
      kcSicherMeldenBeleg('entnahme', e); kcSicherMeldenBeleg('entnahme', e);
      kcSicherMeldenBeleg('entnahme', { ...e, withdrawalId: 'ENT-0', amount: 0 }); kcSicherMeldenBeleg('entnahme', { ...e, withdrawalId: 'ENT-R', complaint: { refundTransactionId: 'X' } }); kcSicherMeldenBeleg('entnahme', { ...e, withdrawalId: 'ENT-T', training: true });
      const tip = saveTipRecord(1.5, 'test');
      const g = await reverseCompletedTransaction(t, 'Test'); await new Promise((r) => setTimeout(r, 1200));
      return { tip: tip.id, storno: readTransactions().at(-1), g: !!g };
    }, t);
    const n = (id) => ids().filter((x) => x.transaktionId === id);
    pr('TSE: Entnahme genau einmal signiert, negativ, mit Vorgangsdaten', n('ENT-1').length === 1 && n('ENT-1')[0].betragCent === -10000 && /-100\.00:Bar$/.test(n('ENT-1')[0].vorgangsdaten), JSON.stringify(n('ENT-1')));
    pr('TSE: 0 €, Protokoll zum Rückerstattungs-Bon und Training nicht signiert', !n('ENT-0').length && !n('ENT-R').length && !n('ENT-T').length);
    pr('TSE: Trinkgeld signiert', n(v.tip).length === 1 && n(v.tip)[0].betragCent === 150);
    pr('TSE: Storno signiert', v.storno.type === 'reversal' && n(v.storno.transactionId).length === 1 && n(v.storno.transactionId)[0].betragCent < 0, JSON.stringify([v.storno.type, v.g]));
    const rk = await p.evaluate(async () => { complaintArticles.clear(); complaintArticles.set('gruenkohl', 1); complaintReason = 'Test'; const r = await recordComplaintRefund(5.5); await new Promise((r) => setTimeout(r, 500)); return r; });
    pr('TSE: Reklamationsbon signiert', n(rk.transactionId).length === 1 && n(rk.transactionId)[0].betragCent === -550, JSON.stringify(n(rk.transactionId)));
    mock.zustand.modus = 'tse_weg';
    const w = await p.evaluate(async () => { const t0 = performance.now(), t = await verkauf(), ms = performance.now() - t0; await KCTseRelay.warteAufSignatur(t.transactionId); return { ms, h: bonSeite(t, false), d: digitalBonText(t), alt: bonSeite({ ...t, transactionId: 'ALT' }, false) }; });
    pr('TSE weg: Ausfall steht auf Bon und digitalem Bon', /TSE ausgefallen – Beleg ohne Signatur/.test(w.h) && /TSE ausgefallen/.test(w.d) && !/Prüfwert/.test(w.h));
    pr('Bon von vor der TSE: kein erfundener Ausfall', /Beleg ohne TSE-Signatur/.test(w.alt) && !/ausgefallen/.test(w.alt));
    mock.zustand.modus = 'haengt';
    const x = await p.evaluate(async () => { const t0 = performance.now(), t = await verkauf(), ms = performance.now() - t0, t1 = performance.now(); await KCTseRelay.warteAufSignatur(t.transactionId); return { ms, warte: performance.now() - t1 }; });
    pr('Mini-PC hängt: Verkauf sofort fertig, Bondruck wartet höchstens 2,6 s', x.ms < 1000 && x.warte < 2600, JSON.stringify(x));
    pr('TSE: keine JS-Fehler', !p.js.filter((y) => !/fetch|Load failed|ERR|4739/.test(y)).length, p.js.join('|')); await c.close();
  } catch (e) { console.log('ABBRUCH:', e && e.stack || e); f++; }
  await b.close(); await mock.schliessen(); s.close(); console.log(f ? `\n${f} FEHLER` : '\nAlles OK'); process.exit(f ? 1 : 0);
})();
