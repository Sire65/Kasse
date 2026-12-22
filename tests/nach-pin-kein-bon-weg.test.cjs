/* r134 KC-NACH-PIN-KEIN-BON-WEG (zweite Prüfung, Befund 6): Nachladen nach der PIN läuft asynchron. Ein Bon, der währenddessen
   abgeschlossen wird, darf weder aus der Anzeige verschwinden noch später aus der dauerhaften Speicherung fallen.
   Der Test verzögert das Nachladen künstlich, bucht in der Zeit einen Bon und prüft Arbeitsspeicher und Neustart.
   Aufruf: node tests/nach-pin-kein-bon-weg.test.cjs */
'use strict';
const { ohneUebungszwang } = require('./hilfe-kasse-browser.cjs');   // r167: Schulungskasse bucht sonst nur Übungsbons
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..'), lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
for (const d of ['pos', 'schulung/pos']) pr(`${d}: Nachladen übernimmt, was währenddessen dazukam`, lies(d + '/app.js').includes('_txCache=dazu(salesResult.rows,_txCache,startSales)'));
let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browserteil übersprungen'); }
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
(async () => {
  if (pw) {
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
    const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
    try {
      for (const seite of ['pos', 'schulung/pos']) {
        const c = await ohneUebungszwang(b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } }));
        await c.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
        await c.routeWebSocket(/.*/, (ws) => ws.close());
        const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
        await p.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
        await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
        await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(800);
        const r = await p.evaluate(async () => {
          const zu = () => document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
          const verkaufe = async () => { state.cart = []; resetDiscount(); addConfiguredProduct(PRODUCTS.find((x) => x.id === 'gruenkohl'), null); state.given = 10; const rec = await completeSale('cash', { silent: true }); zu(); return rec.transactionId; };
          zu(); const a = await verkaufe();
          const S = window.KCTransactionStore, orig = S.reconcile;
          S.reconcile = async (...x) => { const e = await orig(...x); await new Promise((w) => setTimeout(w, 900)); return e; };
          const laden = window.__kcRehydrate();
          await new Promise((w) => setTimeout(w, 150));
          const bId = await verkaufe();
          await laden; S.reconcile = orig;
          const ids = readTransactions().map((t) => t.transactionId);
          const dbIds = (await S.getAll(S.STORE_SALES)).map((t) => t.transactionId);
          return { a, b: bId, imSpeicher: ids.includes(a) && ids.includes(bId), inDb: dbIds.includes(bId), anzahl: ids.length };
        });
        pr(`${seite}: Bon während des Nachladens bleibt im Arbeitsspeicher`, r.imSpeicher, JSON.stringify(r));
        pr(`${seite}: und in der dauerhaften Speicherung`, r.inDb);
        await p.reload(); await p.waitForTimeout(2500);
        const nach = await p.evaluate((id) => readTransactions().some((t) => t.transactionId === id), r.b);
        pr(`${seite}: nach Neustart noch da`, nach);
        pr(`${seite}: keine Skriptfehler`, !js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR/.test(x)).length, js.join(' | ').slice(0, 200));
        await c.close();
      }
    } finally { await b.close(); server.close(); }
  }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
