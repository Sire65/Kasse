/* r135 KC-IMPORT-GANZ-ODER-GAR-NICHT (zweite Prüfung, Befund 15): Mehrere Kassendateien auf einmal importieren – bricht eine
   Datei ab, darf keine übernommen sein (weder im Arbeitsspeicher noch gespeichert). Eine einzelne gute Datei geht weiter.
   Aufruf: node tests/import-ganz-oder-gar-nicht.test.cjs */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browserteil übersprungen'); }
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
(async () => {
  if (pw) {
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
    const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
    try {
      for (const seite of ['pc-manager', 'schulung/pc-manager']) {
        const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1400, height: 900 } });
        await c.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
        await c.routeWebSocket(/.*/, (ws) => ws.close());
        const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
        await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(3000);
        const r = await p.evaluate(async () => {
          managerUnlocked = true;
          const tx = (id, bon) => ({ transactionId: id, bon, registerId: 'KASSE-01', time: '2026-12-05T10:00:00.000Z', endTime: '2026-12-05T10:00:05.000Z', method: 'cash', due: 3.5, total: 3.5, items: [{ id: 'grot', name: 'Glühwein rot', qty: 1, price: 3.5, category: 'Getränke', taxRate: 19 }] });
          const datei = async (name, obj) => new File([JSON.stringify(await encryptObject(obj, 'geheim123'))], name);
          const gut = await datei('KASSE-01_Umsaetze.kcsales', { format: 'KC_SALES_EXPORT', registerId: 'KASSE-01', registerName: 'Kasse 1', transactions: [tx('t-a', 1), tx('t-b', 2)], tips: [{ id: 'tip-1', amount: 0.5, time: '2026-12-05T10:00:06.000Z' }] });
          const kaputt = new File(['{kaputt'], 'KASSE-02_Umsaetze.kcsales');
          const setze = (list) => { const dt = new DataTransfer(); list.forEach((x) => dt.items.add(x)); el('salesFile').files = dt.files; el('salesPassword').value = 'geheim123'; };
          const warte = async () => { for (let i = 0; i < 100 && el('importSales').disabled; i++) await new Promise((w) => setTimeout(w, 100)); await new Promise((w) => setTimeout(w, 200)); };
          const vorher = { sales: sales.length, tips: managerTips.length, gespeichert: localStorage.getItem('kcm_sales') };
          setze([gut, kaputt]); el('importSales').click(); await warte();
          const nachFehler = { sales: sales.length, tips: managerTips.length, gespeichertGleich: localStorage.getItem('kcm_sales') === vorher.gespeichert, text: el('salesImportResult').textContent };
          setze([gut]); el('importSales').click(); await warte();
          const nachGut = { sales: sales.length, tips: managerTips.length, text: el('salesImportResult').textContent };
          return { vorher, nachFehler, nachGut };
        });
        pr(`${seite}: zweite Datei kaputt → keine Buchung übernommen (Speicher und Arbeitsspeicher)`, r.nachFehler.sales === r.vorher.sales && r.nachFehler.tips === r.vorher.tips && r.nachFehler.gespeichertGleich, JSON.stringify({ v: r.vorher.sales, n: r.nachFehler.sales, t: r.nachFehler.tips }));
        pr(`${seite}: Meldung sagt klar, dass nichts übernommen wurde`, /Import abgebrochen/.test(r.nachFehler.text) && /keine der 2 Dateien übernommen/.test(r.nachFehler.text), r.nachFehler.text.slice(0, 200));
        pr(`${seite}: gute Datei allein → 2 neue Vorgänge, Trinkgeld dabei`, r.nachGut.sales === r.vorher.sales + 2 && r.nachGut.tips === r.vorher.tips + 1 && /2 neue Vorgänge/.test(r.nachGut.text), r.nachGut.text.slice(0, 160));
        pr(`${seite}: keine Skriptfehler`, !js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR/.test(x)).length, js.join(' | ').slice(0, 200));
        await c.close();
      }
    } finally { await b.close(); server.close(); }
  }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
