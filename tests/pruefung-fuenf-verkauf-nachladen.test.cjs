/* r155 (22.12.2026) – Korrektur M5 aus PRUEFUNG_FUENF.md. Aufruf: node tests/pruefung-fuenf-verkauf-nachladen.test.cjs
   Endet das Nachladen (z. B. nach der PIN) genau während ein Verkauf gespeichert wird, dürfen die nachgeladenen Bons nicht aus
   dem Zwischenspeicher verschwinden (X-Bericht, Abschluss). Nachgestellt: während replaceAll wartet, kommt ein Bon dazu. */
'use strict';
const { ohneUebungszwang } = require('./hilfe-kasse-browser.cjs');   // r167: Schulungskasse bucht sonst nur Übungsbons
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => { try { return fs.readFileSync(path.join(W, d), 'utf8'); } catch (e) { return ''; } };
const GRENZE = setTimeout(() => { console.log('FEHLER  Zeitlimit (5 min) überschritten'); process.exit(1); }, 5 * 60 * 1000); GRENZE.unref();

(async () => {
  console.log('— Quelltext und Einbindung —');
  for (const d of ['pos', 'schulung/pos']) {
    const a = lies(d + '/app.js'), h = lies(d + '/index.html'), sw = lies(d + '/service-worker.js');
    pr(`${d}: Buildkennung r168 in Seite und Zwischenspeicher`, [h, sw].every((x) => x.includes('app.js?build=0.31.3.6-r187-schulung-sendet-nicht')));
    { const s = a.slice(a.indexOf('async function completeSale('), a.indexOf('async function completeSale(') + 20000);
      pr(`${d}: completeSale führt zusammen statt zu überschreiben`, s.includes('const txStart=training?readTrainingTransactions():readTransactions();') && s.includes('if(aktuell===txStart){if(training)_trainingTxCache=rows;else _txCache=rows}') && s.includes('else saveTransactions(T.inBuchungsreihenfolge(T.mergeRows(rows,aktuell)),training)}')); }
  }
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-fuenf-verkauf-nachladen.test.cjs'));

  let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); }
  if (pw) {
    const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
    const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, dd) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(dd); }); });
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
    const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
    try {
      for (const seite of ['pos', 'schulung/pos']) {
        console.log(`— ${seite} —`);
        const ctx = await ohneUebungszwang(b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, timezoneId: 'Europe/Berlin' }));
        await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
        await ctx.route(/\/kc-sync-master-data(\?.*)?$/, (q) => q.fulfill({ status: 200, contentType: 'application/json', body: '{"vorhanden":false}' }));
        await ctx.route(/\/kc-sync-(record-event|hoechste-bon|sicherung|pending-command)(\?.*)?$/, (q) => q.abort());
        await ctx.routeWebSocket(/.*/, (ws) => ws.close());
        await ctx.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
        const p = await ctx.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (dl) => dl.accept().catch(() => {}));
        await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
        await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(800);

        const r = await p.evaluate(async () => {
          const o = {}, warte = (ms) => new Promise((res) => setTimeout(res, ms));
          document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
          const S = window.KCTransactionStore, alt = S.replaceAll;
          const artikel = PRODUCTS.find((x) => Number(x.price) > 0);
          const fremd = { transactionId: 'NACHGELADEN-1', formatVersion: 6, bon: '009001', bonNumber: '009001', time: new Date(Date.now() - 3600000).toISOString(),
            endTime: new Date(Date.now() - 3600000).toISOString(), registerId: state.master.registerId, type: 'sale', method: 'cash', payment: 'cash', total: 7, due: 7, items: [] };
          // 1) Nachladen endet, während der Verkauf verbindlich gespeichert wird
          let einmal = true;
          S.replaceAll = async function (...args) { if (einmal) { einmal = false; _txCache = S.inBuchungsreihenfolge(S.mergeRows([fremd], _txCache)); } return alt.apply(this, args); };
          state.cart = []; addConfiguredProduct(artikel, null); renderCart();
          let rec = null; try { rec = await completeSale('cash', { silent: true }); } finally { S.replaceAll = alt; }
          await warte(500);
          const ids = readTransactions().map((t) => t.transactionId);
          o.verkauf = !!rec && ids.includes(rec.transactionId);
          o.nachgeladen = ids.includes('NACHGELADEN-1');
          o.einmal = ids.filter((x) => x === rec?.transactionId).length === 1;
          // auch dauerhaft (IndexedDB) – nach dem Hintergrund-Speichern
          await warte(800);
          const dauerhaft = await S.getAll(S.STORE_SALES).catch(() => null);
          o.dauerhaft = Array.isArray(dauerhaft) ? dauerhaft.some((t) => t.transactionId === 'NACHGELADEN-1') && dauerhaft.some((t) => t.transactionId === rec?.transactionId) : 'unbekannt';
          // 2) Normalfall: nichts dazwischen → Zwischenspeicher = gespeicherte Zeilen, nichts verloren
          const vorher = readTransactions().length;
          state.cart = []; addConfiguredProduct(artikel, null); renderCart();
          const rec2 = await completeSale('cash', { silent: true });
          o.normal = !!rec2 && readTransactions().length === vorher + 1 && readTransactions().some((t) => t.transactionId === 'NACHGELADEN-1');
          return o;
        });
        pr('Verkauf gespeichert', r.verkauf === true);
        pr('Nachgeladener Bon bleibt im Zwischenspeicher (X-Bericht, Abschluss)', r.nachgeladen === true);
        pr('Verkauf nicht doppelt', r.einmal === true);
        pr('Zusammengeführter Stand auch dauerhaft gespeichert', r.dauerhaft === true, String(r.dauerhaft));
        pr('Folgeverkauf ohne Nachladen: zählt richtig, nachgeladener Bon bleibt', r.normal === true);
        pr('keine Skriptfehler', js.length === 0, js.slice(0, 2).join(' | '));
        await ctx.close();
      }
    } finally { await b.close(); server.close(); }
  }
  console.log(`\n${n - f}/${n} bestanden${f ? `, ${f} FEHLER` : ''}`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
