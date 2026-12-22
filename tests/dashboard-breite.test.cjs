/* r168 KC-DASHBOARD-BREITE: Das Dashboard im PC-Manager passt ohne Querrollen in das Fenster, auch mit gefüllten Diagrammen
   und großen Beträgen (Demodaten). Vorher 284 px zu breit bei 1280 px. Aufruf: node tests/dashboard-breite.test.cjs */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browserteil übersprungen'); process.exit(0); }
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };
const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const BASIS = `http://127.0.0.1:${server.address().port}/`;
  const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
  try {
    await Promise.all(['pc-manager', 'schulung/pc-manager'].map(async (seite) => {
      const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
      await c.route('**/*', (q) => (q.request().url().startsWith(BASIS) ? q.continue() : q.abort()));
      await c.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await c.newPage(); p.on('dialog', (d) => d.accept().catch(() => {}));
      await p.goto(`${BASIS}${seite}/index.html`); await p.waitForTimeout(3000);
      await p.evaluate(() => { managerUnlocked = true; document.getElementById('demoDatenErzeugen').click(); });
      const voll = await p.waitForFunction(() => !/^0,00/.test(document.getElementById('kpiRevenue').textContent), null, { timeout: 15000 }).then(() => true, () => false);
      pr(`${seite}: Dashboard ist mit Demodaten gefüllt`, voll);
      for (const breite of [900, 1024, 1280, 1366, 1500, 1600, 1920]) {
        await p.setViewportSize({ width: breite, height: 900 }); await p.waitForTimeout(150);
        const m = await p.evaluate(() => {
          const inhalt = document.querySelector('.content'), panel = document.querySelector('[data-view-panel="dashboard"]');
          const zuviel = (e) => e.scrollWidth - e.clientWidth;
          return { sichtbar: panel.getBoundingClientRect().width > 0, inhalt: zuviel(inhalt),
            karten: Math.max(...[...panel.querySelectorAll('.kpis article, .dashboard-grid .panel')].filter((e) => e.offsetParent).map(zuviel)),
            verzerrt: [...panel.querySelectorAll('.dashboard-grid canvas')].filter((k) => k.offsetParent).some((k) => Math.abs(k.offsetWidth / k.offsetHeight - k.width / k.height) > 0.15) };
        });
        pr(`${seite}: ${breite} px ohne Querrollen, Karten passen, Diagramme unverzerrt`, m.sichtbar && m.inhalt <= 0 && m.karten <= 0 && !m.verzerrt, JSON.stringify(m));
      }
      if (process.env.KC_BILD) { await p.setViewportSize({ width: 1280, height: 1100 }); await p.screenshot({ path: `${process.env.KC_BILD}-${seite.replace('/', '_')}.png` }); }
      await c.close();
    }));
  } finally { await b.close(); server.close(); }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
