/* r159 (22.12.2026) – Korrekturen N16, N17, N26, N27 aus PRUEFUNG_FUENF.md (NIEDRIG). Aufruf: node tests/pruefung-fuenf-niedrig-b.test.cjs
   N16 Abschlussliste blieb bei Ladefehler ohne Veraltet-Markierung stehen; Gutscheinliste ohne Zeitstempel (Regel 11).
   N17 Übergaben für vergangene Tage: Anzeige sagte „wird an die Kasse gegeben“, obwohl sie still übersprungen werden.
   N26 DSFINVK_EXPORT.md veraltet (Kernversion, Schulungs-Export, Trinkgeld). N27 toter Code mit verstümmeltem JWT entfernt. */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => { try { return fs.readFileSync(path.join(W, d), 'utf8'); } catch (e) { return ''; } };
const GRENZE = setTimeout(() => { console.log('FEHLER  Zeitlimit (5 min) überschritten'); process.exit(1); }, 5 * 60 * 1000); GRENZE.unref();

(async () => {
  console.log('— Quelltext, Einbindung, Doku —');
  for (const d of ['pos', 'schulung/pos']) {
    const h = lies(d + '/index.html'), sw = lies(d + '/service-worker.js');
    pr(`${d}: Buildkennung r168 in Seite und Zwischenspeicher`, [h, sw].every((x) => x.includes('app.js?build=0.31.3.6-r187-schulung-sendet-nicht')));
  }
  for (const d of ['pc-manager', 'schulung/pc-manager']) {
    const h = lies(d + '/index.html');
    pr(`${d}: Abschlüsse 0.4.3 und Gutscheine 0.1.3 geladen`, h.includes('kc-abschluesse-manager.js?build=0.4.4') && h.includes('kc-gutscheine-manager.js?build=0.1.3'));
    pr(`${d}: Geldübergaben 1.4.2 im Schnellzugang`, lies(d + '/dev-quick-access.js').includes('kc-finance-uebergaben.js?build=1.4.2'));
  }
  pr('pc-manager: Schnellzugang 0.29.28', lies('pc-manager/index.html').includes('dev-quick-access.js?build=0.29.28'));
  pr('N27: toter Heartbeat-Code mit Schlüsselrest entfernt, nirgends eingebunden', !fs.existsSync(path.join(W, 'shared/kicc-heartbeat.js'))
    && !['pos/index.html', 'pc-manager/index.html', 'schulung/pos/index.html', 'schulung/pc-manager/index.html', 'pos/service-worker.js'].some((x) => lies(x).includes('kicc-heartbeat.js')));
  {
    const doku = lies('DSFINVK_EXPORT.md'), kopf = doku.split('\n').slice(0, 6).join('\n');
    const kern = (/const VERSION="([\d.]+)"/.exec(lies('cores/dsfinvk-export-core/dsfinvk-export-core.js')) || [])[1];
    const pcm = (/const VERSION = '([\d.]+)'/.exec(lies('pc-manager/kc-dsfinvk-export.js')) || [])[1];
    pr('N26: Doku-Kopf nennt die echten Versionen (Kern, PC-Manager)', !!kern && !!pcm && kopf.includes(`dsfinvk-export-core.js\` ${kern}`) && kopf.includes(`kc-dsfinvk-export.js\` ${pcm}`), `${kern}/${pcm}`);
    pr('N26: Schulung hat Export (SCHULUNG_…), Trinkgeld nicht mehr „unbekannt“', /Schulungs-PC-Manager: Export zum Üben/.test(doku) && !/kein Export \(Schulungsdaten/.test(doku) && !/Trinkgeld \| wie oben; Trinkgeld steuerlich festlegen/.test(doku));
  }
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-fuenf-niedrig-b.test.cjs'));

  let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); }
  if (pw) {
    const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
    const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, dd) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(dd); }); });
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
    const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
    try {
      for (const seite of ['pc-manager', 'schulung/pc-manager']) {
        console.log(`— ${seite} —`);
        const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1400, height: 900 }, timezoneId: 'Europe/Berlin' });
        await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
        await ctx.routeWebSocket(/.*/, (ws) => ws.close());
        const p = await ctx.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (dl) => dl.accept().catch(() => {}));
        await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(3000);
        if (!(await p.evaluate(() => !!window.KCFinanceUebergaben))) await p.addScriptTag({ url: `http://127.0.0.1:${PORT}/${seite}/kc-finance-uebergaben.js` });
        const r = await p.evaluate(async () => {
          const o = {}, warte = (ms) => new Promise((res) => setTimeout(res, ms));
          // N16 Abschlüsse
          const echt = window.fetch; let dienstDa = true;
          window.fetch = async (u, opt) => {
            const url = String(u);
            if (url.includes('/abschluesse/liste')) { if (!dienstDa) throw new TypeError('Failed to fetch'); return new Response(JSON.stringify({ abschluesse: [{ closingId: 'c1', registerId: 'KASSE-01', registerName: 'Kasse 1', createdAt: new Date().toISOString(), businessDate: '2026-12-21', expectedCash: 0, transactionCount: 0 }], vermerke: [] }), { status: 200 }); }
            if (url.includes('/gutscheine/liste')) return new Response(JSON.stringify({ gutscheine: [{ code: 'GS-1', amount: 20, balance: 20, issuedAt: new Date().toISOString(), redemptions: [] }] }), { status: 200 });
            if (url.startsWith('http://127.0.0.1:47392')) throw new TypeError('Failed to fetch');
            return echt(u, opt);
          };
          try {
            await window.KCAbschluesseManager.laden(false); await warte(200);
            const ziel = document.getElementById('mgrAbschluesse');
            o.erst = { tabelle: !!ziel.querySelector('table'), veraltet: !!ziel.querySelector('.kcbs-veraltet'), stand: document.getElementById('mgrAbschlussStand')?.textContent || '' };
            dienstDa = false;
            await window.KCAbschluesseManager.laden(true); await warte(200);
            o.fehler = { tabelle: !!ziel.querySelector('table'), veraltet: (ziel.querySelector('.kcbs-veraltet') || {}).textContent || '', blass: ziel.querySelector('table')?.style.opacity, stand: document.getElementById('mgrAbschlussStand')?.textContent || '' };
            await window.KCAbschluesseManager.laden(true); await warte(100);
            o.einmal = ziel.querySelectorAll('.kcbs-veraltet').length;
            dienstDa = true;
            await window.KCAbschluesseManager.laden(true); await warte(200);
            o.wieder = !ziel.querySelector('.kcbs-veraltet') && !!ziel.querySelector('table');
            // N16 Gutscheine
            await window.KCGutscheineManager.laden(); await warte(100);
            o.gutscheinStand = (document.getElementById('gsmZahlen') || {}).textContent || '';
          } finally { window.fetch = echt; }
          // N17 Übergaben
          let box = document.getElementById('ftListe'); if (!box) { box = document.createElement('div'); box.id = 'ftListe'; document.body.appendChild(box); }
          const d = new Date(), heute = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          window.KCFinanceUebergaben.zeichneListe([
            { id: 'alt-neu', status: 'pending_manager', business_date: '2026-01-02', register_id: 'KASSE-01', amount: 50, created_at: '2026-01-02T08:00:00Z' },
            { id: 'alt-empf', status: 'manager_received', business_date: '2026-01-02', register_id: 'KASSE-02', amount: 60, created_at: '2026-01-02T08:00:00Z', manager_received_at: '2026-01-02T08:01:00Z' },
            { id: 'heute', status: 'pending_manager', business_date: heute, register_id: 'KASSE-01', amount: 70, created_at: new Date().toISOString() }]);
          const zeilen = [...box.querySelectorAll('tbody tr')].map((tr) => tr.innerText);
          o.alt = zeilen.slice(0, 2); o.heute = zeilen[2] || '';
          o.altKnopf = [...box.querySelectorAll('tbody tr')].slice(0, 2).map((tr) => [!!tr.querySelector('[data-ft-freigeben]'), !!tr.querySelector('[data-ft-erledigt]')]);
          return o;
        });
        pr(`${seite}: Abschlussliste geladen, nicht veraltet, Stand mit Uhrzeit`, r.erst.tabelle && !r.erst.veraltet && /Stand \d/.test(r.erst.stand), JSON.stringify(r.erst));
        pr(`${seite}: Dienst weg → Tabelle bleibt, sichtbar „Veraltet – Stand von …“, blass`, r.fehler.tabelle && /Veraltet – das ist der Stand von \d/.test(r.fehler.veraltet) && r.fehler.blass === '0.6', JSON.stringify(r.fehler));
        pr(`${seite}: … Statuszeile nennt den Stand`, /Die Liste unten ist der Stand von \d/.test(r.fehler.stand));
        pr(`${seite}: … Hinweis nur einmal`, r.einmal === 1, String(r.einmal));
        pr(`${seite}: Dienst wieder da → Markierung weg`, r.wieder === true);
        pr(`${seite}: Gutscheinliste mit Zeitstempel`, /Stand: \d{2}\.\d{2}\., \d{2}:\d{2}:\d{2} \(vom Manager-Dienst\)/.test(r.gutscheinStand), r.gutscheinStand.slice(0, 80));
        pr(`${seite}: Übergaben vergangener Tage: ehrlicher Hinweis statt „wird an die Kasse gegeben“`, r.alt.length === 2 && r.alt.every((t) => /vergangenen Tag – geht nicht mehr automatisch an die Kasse/.test(t) && !/wird automatisch an die Kasse gegeben|Wird an die Kasse gegeben/.test(t)), JSON.stringify(r.alt));
        pr(`${seite}: … kein sinnloses „Erneut senden“, „Erledigt“ bleibt`, r.altKnopf.every(([f, e]) => !f && e), JSON.stringify(r.altKnopf));
        pr(`${seite}: Heutige Übergabe unverändert „wird automatisch an die Kasse gegeben“`, /Neu – wird automatisch an die Kasse gegeben/.test(r.heute), r.heute);
        pr(`${seite}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | '));
        await ctx.close();
      }
    } finally { await b.close(); server.close(); }
  }
  console.log(`\n${n - f}/${n} bestanden${f ? `, ${f} FEHLER` : ''}`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
