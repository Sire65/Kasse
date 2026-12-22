/* Gemeinsame Hilfe für Browser-Tests der Kasse (r163): kleiner Datei-Server, Browser, eine geöffnete Kasse ohne Netz.
   Benutzung: const H = require('./hilfe-kasse-browser.cjs'); await H.mitKasse(['pos'], async (p, seite, js) => { … }); */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const lies = (d) => { try { return fs.readFileSync(path.join(W, d), 'utf8'); } catch (e) { return ''; } };

function pruefer(minuten = 5) {
  let f = 0, n = 0;
  setTimeout(() => { console.log(`FEHLER  Zeitlimit (${minuten} min) überschritten`); process.exit(1); }, minuten * 60000).unref();
  const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z !== '' ? '  [' + z + ']' : ''}`); if (!b) f++; };
  pr.ende = () => { console.log(`\n${n - f}/${n} bestanden${f ? `, ${f} FEHLER` : ''}`); process.exit(f ? 1 : 0); };
  return pr;
}

// Nur für Tests: hält KC_SCHULUNG_FEST auf false. Im Programm gibt es keinen Schalter dafür.
// Aufruf mit Kontext oder newContext(…)-Aufruf, gibt den Kontext zurück.
async function ohneUebungszwang(ctx) { const c = await ctx; await c.addInitScript(() => { Object.defineProperty(window, 'KC_SCHULUNG_FEST', { value: false, writable: false }); }); return c; }

// Öffnet jede genannte Seite in einem frischen Browser-Kontext. master = Stammdaten der Kasse, adresse = Anhang (z. B. '?schulung=0').
// Die Schulungskasse bucht seit r167 immer als Übung. Tests, die dort die Buchungen der Kasse prüfen (gleicher Programmtext), laufen
// deshalb ohne den festen Übungsmodus; uebung: true prüft die Schulungskasse so, wie sie ausgeliefert wird.
async function mitKasse(seiten, tun, { master = {}, adresse = '', viewport = { width: 1280, height: 800 }, vorher = null, uebung = false } = {}) {
  let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); return false; }
  const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const basis = `http://127.0.0.1:${server.address().port}/`, b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
  try {
    for (const seite of seiten) {
      console.log(`— ${seite} —`);
      const ctx = await b.newContext({ serviceWorkers: 'block', viewport, timezoneId: 'Europe/Berlin' });
      await ctx.route('**/*', (q) => (q.request().url().startsWith(basis) ? q.continue() : q.abort()));
      await ctx.route(/\/kc-sync-master-data(\?.*)?$/, (q) => q.fulfill({ status: 200, contentType: 'application/json', body: '{"vorhanden":false}' }));
      await ctx.route(/\/kc-sync-(record-event|hoechste-bon|sicherung)(\?.*)?$/, (q) => q.abort());
      await ctx.routeWebSocket(/.*/, (ws) => ws.close());
      await ctx.addInitScript((m) => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify(m)); }, { registerId: 'KASSE-01', pinLockEnabled: false, ...master });
      if (!uebung) await ohneUebungszwang(ctx);
      if (vorher) await vorher(ctx, seite);
      const p = await ctx.newPage(), js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
      await p.goto(basis + seite + '/index.html' + adresse); await p.waitForTimeout(2500);
      await p.getByText('KASSE STARTEN').click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(800);
      await p.evaluate(async () => { await _txHydrated; document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } }); });
      await tun(p, seite, js, ctx);
      await ctx.close();
    }
  } finally { await b.close(); server.close(); }
  return true;
}
module.exports = { W, lies, pruefer, mitKasse, ohneUebungszwang };
