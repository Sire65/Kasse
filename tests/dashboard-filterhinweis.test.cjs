/* r134 KC-DASHBOARD-FILTER: Das Dashboard rechnet mit den Filtern aus „Berichte“. Ein gesetzter Filter muss dort sichtbar
   stehen und lässt sich mit einem Knopf zurücksetzen. Ohne Filter kein Hinweis. Aufruf: node tests/dashboard-filterhinweis.test.cjs */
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
        const r = await p.evaluate(() => {
          const h = () => ({ an: !el('kpiFilterHinweis').hidden, text: el('kpiFilterHinweis').textContent });
          const out = {}; renderDashboard(); out.ohne = h();
          el('rFrom').value = '2026-12-05'; el('rOperator').value = 'Anna'; renderDashboard(); out.mit = h();
          el('kpiFilterHinweis').querySelector('button').click(); out.danach = { ...h(), from: el('rFrom').value, op: el('rOperator').value };
          return out;
        });
        pr(`${seite}: ohne Filter kein Hinweis`, !r.ohne.an, JSON.stringify(r.ohne));
        pr(`${seite}: Filter sichtbar (Datum, Bediener)`, r.mit.an && /Datum: 2026-12-05 bis …/.test(r.mit.text) && /Bediener: Anna/.test(r.mit.text), r.mit.text);
        pr(`${seite}: „Filter zurücksetzen“ leert die Filter, Hinweis weg`, !r.danach.an && !r.danach.from && !r.danach.op, JSON.stringify(r.danach));
        pr(`${seite}: keine Skriptfehler`, !js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR/.test(x)).length, js.join(' | ').slice(0, 200));
        await c.close();
      }
    } finally { await b.close(); server.close(); }
  }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
