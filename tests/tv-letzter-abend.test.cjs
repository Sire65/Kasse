/* Schlussfolie „Danke und auf Wiedersehen“ nur am letzten Abend (04.12.2026, Betreiber: „Der 13.12.2026 ist der letzte
   Abend. Die Folie soll so ab 17:00 Uhr erscheinen“; 09.12.2026: „Ab 16.00 Uhr mit Feuerwerk und Lasershow“). Echter Browser mit gestellter Uhr, eingebaute Präsentation:
   Die Schlussfolie steht nur am 13.12.2026 ab 16:00 Uhr (deutsche Zeit) im Durchgang, sonst nie. ?finale=1 zeigt sie immer. */
'use strict';
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0; const pr = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const FAELLE = [
  ['04.12.2026 20:00 (heute, normaler Markttag)', '2026-12-04T19:00:00Z', '', false],
  ['12.12.2026 18:00 (Vorabend)', '2026-12-12T17:00:00Z', '', false],
  ['13.12.2026 15:59 (letzter Tag, noch zu früh)', '2026-12-13T14:59:00Z', '', false],
  ['13.12.2026 16:00 (letzter Abend, Beginn)', '2026-12-13T15:00:00Z', '', true],
  ['13.12.2026 17:00 (letzter Abend)', '2026-12-13T16:00:00Z', '', true],
  ['13.12.2026 23:30 (letzter Abend, spät)', '2026-12-13T22:30:00Z', '', true],
  ['14.12.2026 00:30 (danach)', '2026-12-13T23:30:00Z', '', false],
  ['04.12.2026 mit ?finale=1 (zum Ausprobieren)', '2026-12-04T19:00:00Z', '?finale=1', true],
];
(async () => {
  const PORT = Number(process.env.P || 8994); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: ['--host-resolver-rules=MAP * 0.0.0.0, EXCLUDE localhost, EXCLUDE 127.0.0.1'] });
  const js = [];
  try {
    for (const [name, zeit, such, soll] of FAELLE) {
      const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 720 }, timezoneId: 'Europe/Berlin' });
      await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
      const p = await c.newPage(); p.on('pageerror', (e) => js.push(e.message));
      await p.clock.install({ time: new Date(zeit) });
      await p.goto(`http://127.0.0.1:${PORT}/tv-player/weihnachtsmarkt-2026-version-a.html${such}`); await p.waitForTimeout(1500);
      // 400 Folien weiterblättern (mehrere Durchgänge) und zählen, wie oft die Schlussfolie (html.kcSchluss) kommt
      const r = await p.evaluate(() => {
        let schluss = 0, titel = '';
        for (let k = 0; k < 400; k++) {
          document.getElementById('tvNext').click();
          if (document.documentElement.classList.contains('kcSchluss')) { schluss++; titel = (document.querySelector('#tvStage [data-original-role=title]') || {}).innerText || ''; }
        }
        return { schluss, titel };
      });
      pr(`${name}: Schlussfolie ${soll ? 'erscheint' : 'erscheint nie'}`, soll ? r.schluss >= 3 && /Wiedersehen/.test(r.titel) : r.schluss === 0, `${r.schluss}× in 400 Folien${r.titel ? ' · ' + r.titel : ''}`);
      await c.close();
    }
    { // läuft seit dem Nachmittag: um 16:00 kommt die Schlussfolie ab dem nächsten Durchgang von selbst dazu (ohne Neustart)
      const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 720 }, timezoneId: 'Europe/Berlin' });
      await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
      const p = await c.newPage(); p.on('pageerror', (e) => js.push(e.message));
      await p.clock.install({ time: new Date('2026-12-13T14:30:00Z') });
      await p.goto(`http://127.0.0.1:${PORT}/tv-player/weihnachtsmarkt-2026-version-a.html`); await p.waitForTimeout(1500);
      const zaehle = () => p.evaluate(() => { let n = 0; for (let k = 0; k < 400; k++) { document.getElementById('tvNext').click(); if (document.documentElement.classList.contains('kcSchluss')) n++; } return n; });
      const vorher = await zaehle();
      await p.clock.setSystemTime(new Date('2026-12-13T15:01:00Z'));
      const nachher = await zaehle();
      pr('läuft seit 15:30, ab 16:00 kommt die Schlussfolie ohne Neustart dazu', vorher === 0 && nachher >= 3, `vorher ${vorher}×, nachher ${nachher}×`);
      await c.close();
    }
    pr('keine JS-Fehler', !js.length, js.join('|').slice(0, 200));
  } finally { await b.close(); s.close(); }
  console.log(`\nSchlussfolie nur am letzten Abend: ${f ? f + ' FEHLER' : 'alles OK'}`); process.exit(f ? 1 : 0);
})();
