/* r154 (22.12.2026) – Korrektur M4 aus PRUEFUNG_FUENF.md. Aufruf: node tests/pruefung-fuenf-pfand-trinkgeld.test.cjs
   Pfand-Bon (Auszahlung) + TRINKGELD bucht nicht mehr still: erst eine Rückfrage wie bei SONDER. Abbrechen → nichts gebucht,
   Bon bleibt offen. Bestätigen → wie bisher (Zahlart pfand-trinkgeld, Trinkgeld „pfand-behalten“). Andere TRINKGELD-Wege unverändert. */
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
    pr(`${d}: TRINKGELD bei Pfand-Bon fragt nach`, /if\(state\.cart\.length&&toCents\(due\)<0\)return askConfirm\("Pfand als Trinkgeld buchen\?"[^\n]*\(\)=>pfandAlsTrinkgeldVerbuchen\(\)\);/.test(a));
  }
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-fuenf-pfand-trinkgeld.test.cjs'));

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
          const glas = PRODUCTS.find((x) => x.id === 'glasminus');
          const tips = () => tipRecords().length, bons = () => readTransactions().length;
          // 1) Pfand-Bon, TRINKGELD, Abbrechen
          state.cart = []; addConfiguredProduct(glas, null); renderCart();
          const t0 = tips(), b0 = bons();
          document.getElementById('tipBtn').click(); await warte(300);
          const dlg = document.getElementById('confirmDialog');
          o.frage = dlg.open && /Pfand als Trinkgeld buchen\?/.test(document.getElementById('confirmTitle').textContent);
          o.frageText = document.getElementById('confirmText').textContent;
          o.vorBestaetigung = tips() === t0 && bons() === b0;
          dlg.close('cancel'); await warte(300);
          o.abbrechen = tips() === t0 && bons() === b0 && state.cart.length === 1;
          // 2) nochmal, Bestätigen
          document.getElementById('tipBtn').click(); await warte(300);
          document.getElementById('confirmAction').click(); await warte(1200);
          const tx = readTransactions(), letzter = tx[tx.length - 1] || {};
          const tr = tipRecords(), lt = tr[tr.length - 1] || {};
          o.bestaetigt = bons() === b0 + 1 && letzter.method === 'pfand-trinkgeld' && tips() === t0 + 1 && lt.source === 'pfand-behalten' && Math.abs(Number(lt.amount) - 2) < 0.001 && state.cart.length === 0;
          o.info = { method: letzter.method, quelle: lt.source, betrag: lt.amount, korb: state.cart.length };
          // 3) unverändert: Betrag erfasst, kein Bon → Trinkgeld sofort, keine Rückfrage
          document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
          state.cart = []; renderCart(); setGiven(2);
          const t1 = tips();
          document.getElementById('tipBtn').click(); await warte(400);
          o.direkt = tips() === t1 + 1 && !document.getElementById('confirmDialog').open;
          return o;
        });
        pr('Pfand-Bon + TRINKGELD: Rückfrage erscheint', r.frage === true, r.frageText);
        pr('Vor dem Bestätigen nichts gebucht', r.vorBestaetigung === true);
        pr('Abbrechen: nichts gebucht, Bon bleibt offen', r.abbrechen === true);
        pr('Bestätigen: wie bisher als Pfand-Trinkgeld gebucht', r.bestaetigt === true, JSON.stringify(r.info));
        pr('Unverändert: erfasster Betrag ohne Bon wird sofort Trinkgeld', r.direkt === true);
        pr('keine Skriptfehler', js.length === 0, js.slice(0, 2).join(' | '));
        await ctx.close();
      }
    } finally { await b.close(); server.close(); }
  }
  console.log(`\n${n - f}/${n} bestanden${f ? `, ${f} FEHLER` : ''}`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
