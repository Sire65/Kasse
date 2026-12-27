/* r196 – KC-PCM-ERST-FERTIG-LADEN: Solange der PC-Manager lädt, speichert die Artikelleiste nichts. Aufruf: node tests/manager-erst-laden.test.cjs */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), pw = require('playwright'), H = require('./hilfe-kasse-browser.cjs');
const pr = H.pruefer(3), W = path.join(__dirname, '..'), T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
pr('Test läuft in der Kassen-Prüfung (CI)', H.lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/manager-erst-laden.test.cjs'));
(async () => {
  const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
  await new Promise((r) => s.listen(0, '127.0.0.1', r)); const B = `http://127.0.0.1:${s.address().port}/`, b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
  try {
    for (const d of ['pc-manager', 'schulung/pc-manager']) {
      const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } }); let los; const letztes = [...H.lies(d + '/index.html').matchAll(/<script src="([^"?]+)/g)].pop()[1].split('/').pop(), warte = new Promise((r) => { los = r; });
      // Das letzte Skript bleibt unterwegs hängen – wie auf einem ausgelasteten PC, nur zuverlässig.
      await c.route('**/*', async (q) => { const u = q.request().url(); if (!u.startsWith(B)) return q.abort(); if (u.includes(letztes)) await warte; return q.continue(); }); await c.routeWebSocket(/.*/, (w) => w.close());
      const p = await c.newPage(), js = [], dlg = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (x) => { dlg.push(x.message()); x.accept().catch(() => {}); });
      p.goto(`${B}${d}/index.html`).catch(() => {}); await p.waitForFunction(() => typeof kcmBetrag === 'function' && typeof articles !== 'undefined' && articles.length > 0 && typeof document.querySelector('#articleToolbar [data-cmd="save"]')?.onclick === 'function', null, { timeout: 30000 });
      const speichern = () => p.evaluate(() => { const i = articles.findIndex((x) => x.category === 'Getränke' && x.price > 1), vor = articles[i].price; loadArticle(i); el('aPrice').value = kcmBetragText(vor + 1); el('aHappyHour').checked = true; el('aHappyHourPrice').value = '2,999'; document.querySelector('#articleToolbar [data-cmd="save"]').click(); return { bereit: document.readyState, gleich: articles[i].price === vor }; });
      const frueh = await speichern(), m1 = () => p.evaluate(() => (window.KCManagerMessages?.history?.() || []).map((x) => x.message).join('|'));
      pr(`${d}: Speichern während des Ladens ändert nichts und sagt warum`, frueh.bereit === 'loading' && frueh.gleich && /wird noch geladen/.test(dlg.join('|') + await m1()), JSON.stringify({ frueh, dlg }));
      los(); await p.waitForFunction(() => document.readyState === 'complete'); await p.waitForTimeout(1500); await p.waitForFunction(() => document.readyState === 'complete' && typeof articles !== 'undefined' && String(window.readArticle).includes('lesenVorher')); await p.waitForTimeout(300);   // die Schulung lädt sich einmal neu
      const spaet = await speichern(); await p.waitForTimeout(200);
      pr(`${d}: danach greift die Happy-Hour-Prüfung`, spaet.gleich && /höchstens zwei Nachkommastellen/.test(dlg.join('|') + await m1()), JSON.stringify(spaet));
      const ok = await p.evaluate(() => { const i = articles.findIndex((x) => x.category === 'Getränke' && x.price > 1), vor = articles[i].price; loadArticle(i); el('aPrice').value = kcmBetragText(vor + 1); el('aHappyHour').checked = false; document.querySelector('#articleToolbar [data-cmd="save"]').click(); return articles[i].price === vor + 1; });
      pr(`${d}: gültiger Preis wird nach dem Laden normal gespeichert`, ok); pr(`${d}: keine Skriptfehler`, !js.length, js.join(' | ')); await c.close();
    }
  } finally { await b.close(); s.close(); }
})().catch((e) => pr('Ablauf ohne Abbruch', false, String(e && e.stack || e).slice(0, 500))).then(() => pr.ende());
