/* r135 KC-KASSENWART-RECHTE (zweite Prüfung, Befund 14): Die Rolle „Kassenwart“ darf nur Dashboard, Kassenabschluss und
   Kassenvorbereitung öffnen – auch per Skript-Klick, nicht nur über ausgeblendete Menüpunkte. Zurück zur Hauptverwaltung nur
   mit frisch eingegebener Master-PIN. Der Hauptverwalter merkt davon nichts. Aufruf: node tests/kassenwart-rechte.test.cjs */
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
        for (const rolle of ['cashier', 'superadmin']) {
          const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1400, height: 900 } });
          await c.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
          await c.routeWebSocket(/.*/, (ws) => ws.close());
          const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
          await p.addInitScript((rolle) => { if (!sessionStorage.getItem('x')) { sessionStorage.setItem('x', '1'); localStorage.setItem('kcm_sync', JSON.stringify({ mode: 'local', role: rolle })); } }, rolle);
          await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(3000);
          const r = await p.evaluate(() => {
            document.querySelectorAll('dialog[open]').forEach((d) => d.close()); managerUnlocked = true; document.body.classList.remove('manager-locked');
            const aktiv = () => document.querySelector('.view.active')?.dataset.viewPanel, nav = (v) => document.querySelector(`.nav[data-view="${v}"]`);
            const out = { knopf: !!el('kcHauptverwaltung') };
            nav('closing').click(); out.abschluss = aktiv();
            nav('articles').click(); out.artikel = aktiv(); out.pinFenster = el('authDialog').open; out.bildschirmGesperrt = document.body.classList.contains('manager-locked');
            if (out.pinFenster) { el('authDialog').close(); const fn = pendingAuth; pendingAuth = null; managerUnlocked = true; fn?.(); }
            out.nachPin = { ansicht: aktiv(), rolle: syncSettings.role, gespeichert: JSON.parse(localStorage.getItem('kcm_sync')).role, knopf: !!el('kcHauptverwaltung') };
            return out;
          });
          if (rolle === 'cashier') {
            pr(`${seite}: Kassenwart – Kassenabschluss geht`, r.abschluss === 'closing');
            pr(`${seite}: Kassenwart – Artikel per Klick gesperrt, Master-PIN gefragt, Bildschirm gesperrt (r136: Anmeldung bleibt bis zur richtigen PIN, siehe sicherheit-rechte.test)`, r.artikel === 'closing' && r.pinFenster && r.bildschirmGesperrt, JSON.stringify(r));
            pr(`${seite}: Kassenwart – Knopf „Hauptverwaltung“ sichtbar`, r.knopf);
            pr(`${seite}: nach richtiger PIN → Hauptverwalter, gespeichert, Artikel offen, Knopf weg`, r.nachPin.rolle === 'superadmin' && r.nachPin.gespeichert === 'superadmin' && r.nachPin.ansicht === 'articles' && !r.nachPin.knopf, JSON.stringify(r.nachPin));
          } else {
            pr(`${seite}: Hauptverwalter – Artikel öffnen ohne Rückfrage, kein Knopf`, r.artikel === 'articles' && !r.pinFenster && !r.knopf, JSON.stringify(r));
          }
          pr(`${seite} (${rolle}): keine Skriptfehler`, !js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR/.test(x)).length, js.join(' | ').slice(0, 200));
          await c.close();
        }
      }
    } finally { await b.close(); server.close(); }
  }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
