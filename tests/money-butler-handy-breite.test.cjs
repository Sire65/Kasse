/* r194 – KC-MB-HANDY-BREITE: Der Money Butler ist auf Handy und Tablet nie breiter als der Bildschirm.
   Aufruf: node tests/money-butler-handy-breite.test.cjs
   Echter und Schulungs-Money-Butler von 320 bis 1280 px: Anmeldung, angemeldet mit langem Namen, alle Bereiche offen beim Zählen und
   Wiegen, vorbereitete Übergabe mit QR-Code und Kurzcode, Einstellungen. */
'use strict';
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..'), BREITEN = [320, 360, 390, 412, 430, 600, 701, 768, 820, 1280];
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z !== '' ? '  [' + String(z).slice(0, 700) + ']' : ''}`); if (!b) f++; };
setTimeout(() => { console.log('FEHLER  Zeitlimit (4 min) überschritten'); process.exit(1); }, 4 * 60 * 1000).unref();
const TYP = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
pr('Test läuft in der Kassen-Prüfung (CI)', fs.readFileSync(path.join(W, '.github/workflows/kassen-marktbetrieb.yml'), 'utf8').includes('node tests/money-butler-handy-breite.test.cjs'));

(async () => {
  const server = http.createServer((q, r) => { const d = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(d, (e, x) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYP[path.extname(d)] || 'application/octet-stream' }); r.end(x); }); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const B = `http://127.0.0.1:${server.address().port}/`;
  const b = await chromium.launch({ args: ['--no-proxy-server'] });
  try {
    for (const ordner of ['money-butler', 'schulung/money-butler']) {
      const c = await b.newContext({ serviceWorkers: 'block', timezoneId: 'Europe/Berlin', viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true });
      await c.route('**/*', (q) => (q.request().url().startsWith(B) ? q.continue() : q.abort())); await c.routeWebSocket(/.*/, (x) => x.close());
      const p = await c.newPage(), js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
      await p.goto(`${B}${ordner}/index.html`); await p.waitForSelector('#generate', { state: 'attached' }); await p.waitForTimeout(1500);
      // Jede Breite einzeln messen: Seite und offenes Fenster dürfen nicht waagerecht rollen.
      const messen = async (lage) => {
        const zuBreit = [];
        for (const w of BREITEN) {
          await p.setViewportSize({ width: w, height: 800 });
          const r = await p.evaluate((w) => {
            const d = document.querySelector('dialog[open]'), raus = [...document.querySelectorAll('body *')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > w + 1).slice(0, 3).map((e) => `${e.tagName}#${e.id}.${e.className}`);
            const innen = d ? [d, ...d.querySelectorAll('.settings-card,form')].some((e) => e.scrollWidth > e.clientWidth + 1) : false;
            return { sw: document.documentElement.scrollWidth, innen, raus };
          }, w);
          if (r.sw > w || r.innen || r.raus.length) zuBreit.push(`${w}: ${r.sw} ${r.innen ? 'Fenster ' : ''}${r.raus.join(' ')}`);
        }
        pr(`${ordner}: ${lage} passt von ${BREITEN[0]} bis ${BREITEN[BREITEN.length - 1]} px`, !zuBreit.length, zuBreit.join(' | '));
      };
      const anmeldung = await p.evaluate(() => !!document.querySelector('#mbAuthGate:not([hidden])'));
      if (anmeldung) {
        await messen('Anmeldung');
        await p.evaluate(() => { document.getElementById('mbAuthGate').hidden = true; document.body.classList.remove('mb-auth-locked', 'mb-auth-pending'); document.getElementById('mbAuthUserStatus').textContent = 'Maximiliane Musterfrau-Beispielname'; document.getElementById('mbAuthLogout').hidden = false; });
      } else if (ordner === 'money-butler') pr('money-butler: Anmeldung ist zu sehen', false);
      await messen('Startansicht');
      await p.evaluate(() => { document.querySelector('[data-type="topup"]').click(); const s = document.querySelector('[data-value="20"]'); s.value = 3; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); document.getElementById('effectiveDate').value = localBusinessDate(); document.getElementById('effectiveDate').dispatchEvent(new Event('change', { bubbles: true })); });
      await p.waitForTimeout(200);
      const code = await p.evaluate(async () => { const g = document.getElementById('generate'); g.disabled = false; g.click(); await new Promise((x) => setTimeout(x, 300)); return document.getElementById('payload').value.length; });
      pr(`${ordner}: Übergabe ist vorbereitet`, code > 20, code);
      const auf = () => p.evaluate(() => { document.querySelectorAll('.app [hidden]').forEach((e) => { if (!e.closest('dialog')) e.hidden = false; }); });
      await auf(); await messen('alle Bereiche mit vorbereiteter Übergabe (Zählen)');
      await p.evaluate(() => document.querySelector('[data-entry-mode="weigh"]').click()); await auf(); await messen('alle Bereiche (Wiegen)');
      await p.evaluate(() => document.getElementById('settingsBtn').click()); await p.waitForTimeout(200);
      pr(`${ordner}: Einstellungen sind offen`, await p.evaluate(() => !!document.querySelector('#settingsDialog[open]')));
      for (const t of ['coins', 'rolls', 'notes', 'tests']) { await p.evaluate((t) => document.querySelector(`[data-settings-tab="${t}"]`).click(), t); await messen(`Einstellungen „${t}“`); }
      pr(`${ordner}: keine Skriptfehler`, !js.length, js.join(' | '));
      await c.close();
    }
  } catch (e) { pr('Ablauf ohne Abbruch', false, String(e && e.stack || e)); }
  finally { await b.close(); server.close(); }
  console.log(`\n${n - f}/${n} bestanden${f ? `, ${f} FEHLER` : ''}`); process.exit(f ? 1 : 0);
})();
