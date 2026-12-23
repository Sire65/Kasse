/* r148 (21.12.2026) – Korrektur M11 aus PRUEFUNG_FUENF.md. Aufruf: node tests/pruefung-fuenf-gutschein-export.test.cjs
   Prüft (ohne die Korrektur rot):
   M11 Ein Bon, der GANZ mit Gutschein bezahlt ist (method "voucher"), steht im Finanzamt-Export wie die Teilzahlung:
       Zeile MehrzweckgutscheinEinloesung (Schlüssel 5) mit Gutscheinnummer, keine Zahlung, kein ZAHLART-UNBEKANNT.
       Die Kasse schreibt die Gutscheinnummer in den Bon (voucherCode), auch in den schlanken Bon und in den Storno. */
'use strict';
const { ohneUebungszwang } = require('./hilfe-kasse-browser.cjs');   // r167: Schulungskasse bucht sonst nur Übungsbons
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => { try { return fs.readFileSync(path.join(W, d), 'utf8'); } catch (e) { return ''; } };
const GRENZE = setTimeout(() => { console.log('FEHLER  Zeitlimit (4 min) überschritten'); process.exit(1); }, 4 * 60 * 1000); GRENZE.unref();
function csv(text) {
  const zeilen = String(text || '').split('\r\n'); if (zeilen[zeilen.length - 1] === '') zeilen.pop();
  const teile = (z) => { const out = []; let i = 0; while (i <= z.length) { if (z[i] === '"') { let s = ''; i++; while (i < z.length) { if (z[i] === '"' && z[i + 1] === '"') { s += '"'; i += 2; } else if (z[i] === '"') { i++; break; } else s += z[i++]; } out.push(s); i++; } else { let j = z.indexOf(';', i); if (j < 0) j = z.length; out.push(z.slice(i, j)); i = j + 1; } } return out; };
  const kopf = teile(zeilen[0] || '');
  return zeilen.slice(1).map((z) => { const t = teile(z); const o = {}; kopf.forEach((k, i) => { o[k] = t[i]; }); return o; });
}

(async () => {
  console.log('— Finanzamt-Export (Kern) —');
  for (const kern of ['cores/dsfinvk-export-core/dsfinvk-export-core.js', 'schulung/cores/dsfinvk-export-core/dsfinvk-export-core.js']) {
    delete require.cache[require.resolve('../' + kern)];
    const K = require('../' + kern), V = require('../cores/dsfinvk-export-core/dsfinvk-vorgabe-2-4.js'), F = require('./fixtures/dsfinvk-beispiel.js');
    // b12 (Kasse 1, im Abschluss) als ganz mit Gutschein bezahlten Bon – mit und ohne Gutscheinnummer (alter Bon)
    const lauf = (extra) => {
      const bons = F.BONS.map((b) => (b.transactionId === 'b12' ? { ...b, method: 'voucher', payment: 'voucher', given: 0, change: 0, ...extra } : b));
      const r = K.baue({ vorgabe: V, bons, trinkgeld: F.TRINKGELD, entnahmen: F.ENTNAHMEN, abschluesse: F.ABSCHLUESSE, artikel: F.ARTIKEL, unternehmen: F.UNTERNEHMEN, von: F.VON, bis: F.BIS, jetzt: F.JETZT, quelle: 'Test' });
      const D = Object.fromEntries(r.dateien.map((d) => [d.name, d.text]));
      return { r, zeilen: csv(D['lines.csv']).filter((z) => z.BON_ID === 'b12'), zahlung: csv(D['datapayment.csv']).filter((z) => z.BON_ID === 'b12'), kopf: csv(D['transactions.csv']).find((z) => z.BON_ID === 'b12') };
    };
    const mit = lauf({ voucherCode: 'GS-77' }), ohne = lauf({});
    const gs = mit.zeilen.find((z) => z.GV_TYP === 'MehrzweckgutscheinEinloesung');
    const unbekannt = (x) => x.r.bericht.befunde.some((b) => b.code === 'ZAHLART-UNBEKANNT' && /voucher/.test(b.text));
    pr(`${kern}: Version 1.5.1`, K.VERSION === '1.5.1', K.VERSION);
    pr(`${kern}: Vollzahlung → Zeile MehrzweckgutscheinEinloesung mit Gutscheinnummer GS-77`, !!gs && gs.GUTSCHEIN_NR === 'GS-77', JSON.stringify(gs || null).slice(0, 160));
    pr(`${kern}: Vollzahlung → keine Zahlung „Unbar“ (wie Teilzahlung: Gutschein ist keine Zahlart)`, mit.zahlung.length === 0 || mit.zahlung.every((z) => z.ZAHLART_TYP !== 'Unbar'), JSON.stringify(mit.zahlung).slice(0, 160));
    pr(`${kern}: Vollzahlung → kein Befund ZAHLART-UNBEKANNT „voucher“`, !unbekannt(mit) && !unbekannt(ohne));
    pr(`${kern}: Bon ohne Gutscheinnummer (vor r148) → Zeile trotzdem richtig, Nummer leer`, ohne.zeilen.some((z) => z.GV_TYP === 'MehrzweckgutscheinEinloesung' && z.GUTSCHEIN_NR === ''));
    pr(`${kern}: Bon-Summe 0 (Ware − Gutschein), wie bei der Teilzahlung`, mit.kopf && Number(String(mit.kopf.UMS_BRUTTO).replace(',', '.')) === 0, mit.kopf && mit.kopf.UMS_BRUTTO);
  }
  pr('Export-Kern: Kasse und Schulung gleich', lies('cores/dsfinvk-export-core/dsfinvk-export-core.js') === lies('schulung/cores/dsfinvk-export-core/dsfinvk-export-core.js'));
  for (const d of ['pc-manager', 'schulung/pc-manager']) pr(`${d}: lädt Export-Kern 1.5.1`, lies(d + '/index.html').includes('dsfinvk-export-core.js?build=1.5.1'));
  for (const d of ['pos', 'schulung/pos']) {
    pr(`${d}: Gutschein-Modul 0.3.0 gibt die Nummer an completeSale`, lies(d + '/index.html').includes('kc-gutschein.js?build=0.3.0') && lies(d + '/service-worker.js').includes('kc-gutschein.js?build=0.3.0') && /completeSale\('voucher', \{silent: true, voucherCode: g\.code\}\)/.test(lies(d + '/kc-gutschein.js')));
  }
  pr('Doku: DSFINVK_EXPORT.md nennt die Vollzahlung', /Vollzahlung[^\n]*voucherCode|voucherCode[^\n]*Vollzahlung/.test(lies('DSFINVK_EXPORT.md')));
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-fuenf-gutschein-export.test.cjs'));

  let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); }
  if (pw) {
    const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
    const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, dd) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(dd); }); });
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
    const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
    try {
      for (const seite of ['pos', 'schulung/pos']) {
        console.log(`— ${seite}: Kasse —`);
        const ctx = await ohneUebungszwang(b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } }));
        await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
        await ctx.route(/\/kc-sync-master-data(\?.*)?$/, (q) => q.fulfill({ status: 200, contentType: 'application/json', body: '{"vorhanden":false}' }));
        await ctx.routeWebSocket(/.*/, (ws) => ws.close());
        await ctx.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
        const p = await ctx.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (dl) => dl.accept().catch(() => {}));
        await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
        await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(600);
        const r = await p.evaluate(async () => {
          const o = {}; await _txHydrated;
          document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
          try { state.master.trainingMode = false; } catch (e) { /* */ }
          state.cart.push({ key: 'test-gs', id: 'test-gs', name: 'Test-Ware', price: 4, normalPrice: 4, qty: 1, deposits: [], category: 'Speisen' });
          const beleg = await completeSale('voucher', { silent: true, voucherCode: 'GS-ABC1' });
          o.bon = beleg ? { code: beleg.voucherCode, method: beleg.method } : null;
          o.schlank = beleg ? kcSchlankerBon(beleg).voucherCode : null;
          state.cart.push({ key: 'test-bar', id: 'test-bar', name: 'Test-Ware', price: 2, normalPrice: 2, qty: 1, deposits: [], category: 'Speisen' });
          const bar = await completeSale('cash', { silent: true, voucherCode: 'GS-SOLL-NICHT' });
          o.barOhne = bar ? !('voucherCode' in bar) : 'kein Bon';
          try { await kcStornoBuchen(beleg, 'Test'); } catch (e) { o.stornoFehler = e.message; }
          const st = readTransactions().filter((t) => t.type === 'reversal' && t.originalTransactionId === beleg?.transactionId).pop();
          o.storno = st ? { code: st.voucherCode, method: st.method } : null;
          document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
          return o;
        }).catch((e) => ({ fehler: e.message.split('\n')[0] }));
        if (r.fehler) { pr(`${seite}: Kasse auswertbar`, false, r.fehler); await ctx.close(); continue; }
        pr(`${seite}: Gutschein-Vollzahlung → Bon trägt voucherCode GS-ABC1`, r.bon && r.bon.method === 'voucher' && r.bon.code === 'GS-ABC1', JSON.stringify(r.bon));
        pr(`${seite}: schlanker Bon (Meldung an den Kassen-PC) trägt voucherCode`, r.schlank === 'GS-ABC1', String(r.schlank));
        pr(`${seite}: andere Zahlarten bekommen keinen voucherCode`, r.barOhne === true, String(r.barOhne));
        pr(`${seite}: Storno des Gutschein-Bons trägt dieselbe Nummer`, r.storno && r.storno.code === 'GS-ABC1' && r.storno.method === 'voucher', JSON.stringify(r) .slice(0, 200));
        pr(`${seite}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | '));
        await ctx.close();
      }
    } finally { await b.close(); server.close(); }
  }
  console.log(`\n${n - f}/${n} bestanden${f ? `, ${f} FEHLER` : ''}`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
