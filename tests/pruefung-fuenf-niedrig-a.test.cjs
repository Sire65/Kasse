/* r158 (22.12.2026) – Korrekturen N5, N12, N21, N22 aus PRUEFUNG_FUENF.md (NIEDRIG). Aufruf: node tests/pruefung-fuenf-niedrig-a.test.cjs
   N5  Kasse, Verkaufsbericht: Filter „Warengruppe“ ließ Zeilen gelöschter Artikel weg → Warengruppe am Bon gilt (wie Manager D7).
   N12 Manager-Dashboard: Trinkgeld-Kachel ignorierte die Filter → dieselbe Regel wie die Liste „Trinkgeld“.
   N21 Manager, Geschäftsjahr: Protokoll rief KCAuditCore.record (gibt es nicht, Kern nicht geladen) → append, Kern geladen, Fehlen sichtbar.
   N22 Health-Core: fehlende Rückgabe galt als „pass“, Prüfungen nach Zeitbudget fehlten still; record() fehlte → unknown, sichtbar, record. */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), vm = require('vm');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => { try { return fs.readFileSync(path.join(W, d), 'utf8'); } catch (e) { return ''; } };
const GRENZE = setTimeout(() => { console.log('FEHLER  Zeitlimit (6 min) überschritten'); process.exit(1); }, 6 * 60 * 1000); GRENZE.unref();

(async () => {
  console.log('— Quelltext und Einbindung —');
  for (const d of ['pos', 'schulung/pos']) {
    const h = lies(d + '/index.html'), sw = lies(d + '/service-worker.js');
    pr(`${d}: Buildkennung r168 in Seite und Zwischenspeicher`, [h, sw].every((x) => x.includes('app.js?build=0.31.3.6-r204-diagnose-zuhause')));
  }
  for (const d of ['pc-manager', 'schulung/pc-manager']) {
    const h = lies(d + '/index.html');
    pr(`${d}: Audit-Kern vor app.js geladen, app.js neu`, h.indexOf('../cores/audit-core/audit-core.js') > -1 && h.indexOf('../cores/audit-core/audit-core.js') < h.indexOf('src="app.js?build=20261228-protokoll'));
    pr(`${d}: kein Aufruf der nicht vorhandenen KCAuditCore.record mehr`, !/KCAuditCore\?*\.record/.test(lies(d + '/app.js')));
  }
  pr('Health-Core 1.1.0, Kasse und Schulung gleich', lies('cores/health-core/health-core.js').includes("VERSION='1.1.0'") && lies('cores/health-core/health-core.js') === lies('schulung/cores/health-core/health-core.js'));
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-fuenf-niedrig-a.test.cjs'));

  console.log('— N22 Health-Core (nachgestellter Leerlauf) —');
  const lauf = async ({ checkCore, langsam }) => {
    const timers = []; const speicher = new Map(); let uhr = 0;
    const win = { addEventListener() {} };
    const ctx = { window: win, document: { addEventListener() {}, visibilityState: 'visible' }, navigator: { onLine: true, serviceWorker: { getRegistration: async () => ({ active: {} }) } },
      localStorage: { getItem: (k) => (speicher.has(k) ? speicher.get(k) : null), setItem: (k, v) => speicher.set(k, String(v)), removeItem: (k) => speicher.delete(k) },
      performance: { now: () => (uhr += langsam ? 50 : 0.1) }, crypto: { randomUUID: () => Math.random().toString(36).slice(2) },
      setTimeout: (fn) => { timers.push(fn); return timers.length; }, clearTimeout() {}, addEventListener() {}, console, Date, JSON, Math, Number, String, Object, Array, Promise };
    vm.createContext(ctx); vm.runInContext(lies('cores/health-core/health-core.js'), ctx);
    const H = ctx.window.KCHealthCore;
    H.saveSettings({ autoRushProtection: false });
    H.start({ probes: { checkCore } });
    while (timers.length) { const fn = timers.shift(); await fn({ timeRemaining: () => 8, didTimeout: true }); if (H.status().lastCycle) break; }
    return H;
  };
  {
    const H = await lauf({ checkCore: async () => undefined });
    const c = H.status().lastCycle || { results: [] }, core = c.results.find((x) => x.id === 'core');
    pr('Kernprüfung ohne Rückgabe: „unknown“, nicht „pass“', core && core.status === 'unknown', JSON.stringify(core));
    pr('… Zyklus nicht als vollständig gekennzeichnet, Warnung im Protokoll', c.vollstaendig === false && H.getEvents().some((e) => e.type === 'silent-cycle' && e.severity === 'warn'));
  }
  {
    const H = await lauf({ checkCore: async () => ({ status: 'pass', message: 'ok' }), langsam: true });
    const c = H.status().lastCycle || { results: [] }, ids = c.results.map((x) => `${x.id}:${x.status}`);
    pr('Zeitbudget überschritten: übersprungene Prüfungen stehen als „unknown“ da, nichts fehlt still', ['online', 'serviceWorker', 'core'].every((id) => c.results.some((x) => x.id === id && x.status === 'unknown')), ids.join(' '));
  }
  {
    const H = await lauf({ checkCore: async () => ({ status: 'pass', message: 'ok' }) });
    const c = H.status().lastCycle || { results: [] };
    pr('Normalfall unverändert: alles „pass“, vollständig', c.vollstaendig === true && c.results.every((x) => x.status === 'pass'), c.results.map((x) => `${x.id}:${x.status}`).join(' '));
    let ev = null; try { ev = H.record('settings-open-error', { message: 'Test', operator: 'Hans' }); } catch (e) { ev = null; }
    pr('record() vorhanden: schreibt Fehlerereignis, ohne Bediener', !!ev && ev.severity === 'error' && H.getEvents().some((e) => e.type === 'settings-open-error' && !('operator' in (e.details || {}))));
  }

  let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); }
  if (pw) {
    const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
    const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, dd) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(dd); }); });
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
    const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
    try {
      for (const seite of ['pos', 'schulung/pos']) {
        console.log(`— ${seite}: N5 Warengruppen-Filter —`);
        const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, timezoneId: 'Europe/Berlin' });
        await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
        await ctx.route(/\/kc-sync-master-data(\?.*)?$/, (q) => q.fulfill({ status: 200, contentType: 'application/json', body: '{"vorhanden":false}' }));
        await ctx.route(/\/kc-sync-(record-event|hoechste-bon|sicherung|pending-command)(\?.*)?$/, (q) => q.abort());
        await ctx.routeWebSocket(/.*/, (ws) => ws.close());
        await ctx.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
        const p = await ctx.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (dl) => dl.accept().catch(() => {}));
        await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
        const r = await p.evaluate(() => {
          const heute = new Date().toISOString();
          const g = PRODUCTS.find((x) => Number(x.price) > 0 && x.category);
          const gruppe = g.category;
          const bon = { transactionId: 'N5-TEST', bon: '000901', bonNumber: '000901', time: heute, registerId: state.master.registerId, type: 'sale', method: 'cash', total: 9,
            items: [{ id: 'GELOESCHT-ARTIKEL-N5', name: 'Gelöschter Artikel N5', category: gruppe, price: 4, qty: 1, lineTotal: 4 }, { id: g.id, name: g.name, category: gruppe, price: 5, qty: 1, lineTotal: 5 }] };
          const alt = _txCache; _txCache = [...alt, bon];
          const sel = el('salesGroupFilter'); if (![...sel.options].some((o) => o.value === gruppe)) sel.insertAdjacentHTML('beforeend', `<option value="${gruppe}">${gruppe}</option>`);
          sel.value = gruppe; el('salesDateMode').value = 'all';
          let tx = []; try { tx = filterTransactions(); } finally { _txCache = alt; sel.value = ''; }
          const t = tx.find((x) => x.transactionId === 'N5-TEST');
          return { namen: t ? t.items.map((i) => i.name) : null, gruppe };
        });
        pr(`${seite}: Zeile des gelöschten Artikels bleibt im Gruppenfilter`, Array.isArray(r.namen) && r.namen.includes('Gelöschter Artikel N5') && r.namen.length === 2, JSON.stringify(r));
        pr(`${seite}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | '));
        await ctx.close();
      }
      for (const seite of ['pc-manager', 'schulung/pc-manager']) {
        console.log(`— ${seite}: N12 Trinkgeld-Kachel, N21 Geschäftsjahr-Protokoll —`);
        const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1400, height: 900 }, timezoneId: 'Europe/Berlin', acceptDownloads: true });
        await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
        await ctx.routeWebSocket(/.*/, (ws) => ws.close());
        const p = await ctx.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (dl) => dl.accept().catch(() => {}));
        await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(3000);
        const r = await p.evaluate(async () => {
          const o = {}, warte = (ms) => new Promise((res) => setTimeout(res, ms));
          document.body.classList.remove('manager-locked'); document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
          managerTips = [
            { id: 'n12-a', registerId: 'KASSE-01', registerName: 'Kasse 1', time: '2026-12-20T15:00:00Z', amount: 3, operator: 'Anna' },
            { id: 'n12-b', registerId: 'KASSE-02', registerName: 'Kasse 2', time: '2026-12-20T15:00:00Z', amount: 5, operator: 'Bert' },
            { id: 'n12-c', registerId: 'KASSE-01', registerName: 'Kasse 1', time: '2026-12-21T15:00:00Z', amount: 7, operator: 'Anna' },
            { id: 'n12-t', registerId: 'KASSE-01', registerName: 'Kasse 1', time: '2026-12-21T15:00:00Z', amount: 100, operator: 'Anna', training: true }];
          const kachel = () => { renderDashboard(); return el('kpiTips').textContent.replace(/\s/g, ' ').trim(); };
          o.alle = kachel();
          const sel = el('rRegister'); if (![...sel.options].some((x) => x.value === 'KASSE-01')) sel.insertAdjacentHTML('beforeend', '<option value="KASSE-01">Kasse 1</option>');
          sel.value = 'KASSE-01'; o.kasse1 = kachel();
          el('rFrom').value = '2026-12-21'; el('rTo').value = '2026-12-21'; o.kasse1tag = kachel();
          sel.value = ''; el('rFrom').value = ''; el('rTo').value = ''; el('rOperator').value = 'bert'; o.bert = kachel();
          el('rOperator').value = ''; kachel();
          // N21
          managerUnlocked = true;
          const by = readBusinessYear();
          el('newBusinessYear').value = String(Number(by.year || 2026) + 1); el('newBonStart').value = '1';
          el('yearChangeOwner').value = 'Kassenwart Test'; el('yearChangeReason').value = 'Jahreswechsel Test'; el('yearChangeConfirm').checked = true;
          el('runBusinessYearAssistant').click(); await warte(500);
          o.kern = !!window.KCAuditCore;
          o.eintrag = (window.KCAuditCore?.read?.() || []).some((e) => e.action === 'business-year.change' && e.actor === 'PC-MANAGER' /* r197, M19: im Protokoll steht nur eine Kennung */ && e.reason === 'Jahreswechsel Test');
          o.meldungOk = !/⚠/.test(el('businessYearResult').textContent) && /Geschäftsjahr \d+ wurde gestartet/.test(el('businessYearResult').textContent);
          // Protokoll kann nicht geschrieben werden → sichtbar
          const orig = Storage.prototype.setItem;
          Storage.prototype.setItem = function (k, v) { if (/^(kcUebung:)?kc_audit_ein_v1:/.test(k) /* r186: eigene Ablage der Schulung; r197: Eingang des Protokolls */) throw new Error('QuotaExceededError (Test)'); return orig.call(this, k, v); };
          try {
            el('newBusinessYear').value = String(Number(by.year || 2026) + 2); el('yearChangeConfirm').checked = true;
            el('runBusinessYearAssistant').click(); await warte(500);
          } finally { Storage.prototype.setItem = orig; }
          o.meldungFehler = /⚠ Der Eintrag im Änderungsprotokoll konnte nicht geschrieben werden/.test(el('businessYearResult').textContent) && /wurde gestartet/.test(el('businessYearResult').textContent);
          return o;
        });
        const geld = (s) => Number(String(s).replace(/[^\d,-]/g, '').replace(',', '.'));
        pr(`${seite}: Kachel ohne Filter: alles außer Training (15 €)`, geld(r.alle) === 15, r.alle);
        pr(`${seite}: Kachel mit Filter Kasse 1 (10 €)`, geld(r.kasse1) === 10, r.kasse1);
        pr(`${seite}: Kachel mit Kasse 1 und Tag 21.12. (7 €)`, geld(r.kasse1tag) === 7, r.kasse1tag);
        pr(`${seite}: Kachel mit Bediener „bert“ (5 €)`, geld(r.bert) === 5, r.bert);
        pr(`${seite}: Geschäftsjahr-Wechsel steht im Änderungsprotokoll`, r.kern === true && r.eintrag === true, JSON.stringify({ kern: r.kern, eintrag: r.eintrag }));
        pr(`${seite}: Meldung ohne Warnung, wenn protokolliert`, r.meldungOk === true);
        pr(`${seite}: Protokoll scheitert → Warnung sichtbar, Wechsel wie bisher`, r.meldungFehler === true);
        pr(`${seite}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | '));
        await ctx.close();
      }
    } finally { await b.close(); server.close(); }
  }
  console.log(`\n${n - f}/${n} bestanden${f ? `, ${f} FEHLER` : ''}`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
