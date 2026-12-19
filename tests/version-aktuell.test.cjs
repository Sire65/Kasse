/* r135 KC-VERSION-AKTUELL: Kasse und PC-Manager nennen in Berichten, Sicherungen und Selbstprüfung den echten Stand – nicht
   mehr fest „V0.31.3.6 Repair 12“ bzw. „V0.31.2.5“. Quelle: Build-Kennung der Kasse bzw. Release-Manifest. Aufruf: node tests/version-aktuell.test.cjs */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..'), lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const nr = (lies('pos/index.html').match(/app\.js\?build=\d[\d.]*-r(\d+)-/) || [])[1];
pr('Kasse: kein fest eingetragenes „Repair 12“ mehr als Version', !/const VERSION="V0\.31\.3\.6 Repair 12"/.test(lies('pos/app.js')));
for (const d of ['pc-manager', 'schulung/pc-manager']) pr(`${d}: kein fest eingetragenes „V0.31.2.5“ mehr`, !/const VERSION="V0\.31\.2\.5"/.test(lies(d + '/app.js')));
pr('Startseite: Schulungsstand 0.29.6 statt 0.29.3', lies('index.html').includes('Schulung V0.29.6'));
let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browserteil übersprungen'); }
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
(async () => {
  if (pw) {
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
    const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
    try {
      const auf = async (url) => { const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } }); await c.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort())); await c.routeWebSocket(/.*/, (ws) => ws.close());
        const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
        await p.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
        await p.goto(`http://127.0.0.1:${PORT}/${url}`); await p.waitForTimeout(2800); return { c, p, js }; };
      let { c, p, js } = await auf('pos/index.html');
      const k = await p.evaluate(() => ({ v: VERSION, w: window.__kcVersion }));
      pr(`Kasse: VERSION = „V0.31.3.6 Stand r${nr}“ (auch für Live-Meldungen)`, k.v === `V0.31.3.6 Stand r${nr}` && k.w === k.v, JSON.stringify(k));
      pr('Kasse: keine Skriptfehler', !js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR/.test(x)).length, js.join(' | ').slice(0, 200)); await c.close();
      for (const d of ['pc-manager', 'schulung/pc-manager']) {
        ({ c, p, js } = await auf(d + '/index.html'));
        const m = await p.evaluate(() => VERSION);
        const gate = await p.evaluate(() => ({ k: window.KCManagerAppVersion, rep: window.KCManagerReleaseGate?.report?.() }));
        pr(`${d}: Komponentenkennung für das Release-Gate bleibt V0.31.2.5 (kein REL-005 für „manager“)`, gate.k === 'V0.31.2.5' && !(gate.rep?.issues || []).some((x) => x.code === 'REL-005' && x.component === 'manager'), `${gate.k} · ${(gate.rep?.issues || []).map((x) => x.code).join(',') || 'keine'}`);
        pr(`${d}: VERSION = „V0.31.3.6 Stand r${nr}“ (Sicherungen nennen den echten Stand)`, m === `V0.31.3.6 Stand r${nr}`, m);
        pr(`${d}: keine Skriptfehler`, !js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR/.test(x)).length, js.join(' | ').slice(0, 200)); await c.close();
      }
    } finally { await b.close(); server.close(); }
  }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
