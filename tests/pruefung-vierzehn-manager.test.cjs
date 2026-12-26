/* r184 (26.12.2026) – Korrektur aus der vierzehnten Prüfung, PC-Manager (im Browser, echt und Schulung).
   Aufruf: node tests/pruefung-vierzehn-manager.test.cjs
   W1 KC-PCM-LISTEN-EINTRAG-BESCHAEDIGT: beschädigte Ablagen und leere Einträge legen den PC-Manager nicht lahm, werden gemeldet und aufgehoben. */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z !== '' ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => { try { return fs.readFileSync(path.join(W, d), 'utf8'); } catch (e) { return ''; } };
setTimeout(() => { console.log('FEHLER  Zeitlimit (12 min) überschritten'); process.exit(1); }, 12 * 60 * 1000).unref();
const BAEUME = ['pc-manager', 'schulung/pc-manager'];

// Jeder Abschnitt: { name, code(d, app) -> Prüfungen am Programmtext, browser(k) -> Prüfungen im Browser }
const ABSCHNITTE = [];

ABSCHNITTE.push({
  code: (d, app) => { pr(`${d}: W1 Kennung, keine ungeschützten Lesestellen mehr`, app.includes('KC-PCM-LISTEN-EINTRAG-BESCHAEDIGT') && !/JSON\.parse\(localStorage\.getItem\("kcm_(exchange|pos_ui|mock)/.test(app) && !/JSON\.parse\(localStorage\.getItem\('kc_(groups|products)_v050'\)/.test(app)); },
  browser: async (k) => {
    const { p, d, js, lade } = k;
    await p.evaluate(() => { saveAll(); localStorage.setItem('kcm_tips', JSON.stringify([{ id: 'T1', amount: 1.5, time: new Date().toISOString() }])); });
    const grund = await p.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
    // null zwischen heile Einträge setzen; Listen ohne Inhalt bekommen nur den leeren Eintrag
    const LISTEN = ['kcm_articles', 'kcm_groups', 'kcm_accounts', 'kcm_registers', 'kcm_tips', 'kcm_closings', 'kcm_cash_audit', 'kcm_cash_movements', 'kcm_devices', 'kcm_price_history', 'kcm_deposit_groups', 'kcm_pos_admin_audit', 'kcm_sync_log', 'kcm_sync_queue', 'kcm_recipes_v1', 'kcm_consumables_v1', 'kcm_pos_ui_profiles_v1', 'kc_products_v050', 'kc_groups_v050'];
    const AUSTAUSCH = ['staff', 'shifts', 'purchases', 'expenses', 'inventory'].map((x) => 'kcm_exchange_' + x);
    const runde = async (name, schaden, namenErwartet) => {
      const n0 = js.length;
      const roh = await p.evaluate(([g, s]) => { localStorage.clear(); Object.entries(g).forEach(([a, b]) => localStorage.setItem(a, b)); const o = {}; for (const [k, w] of s) { let v = w; if (w === 'MISCH') { let l = []; try { l = JSON.parse(g[k] || '[]'); } catch (e) { l = []; } if (!Array.isArray(l)) l = []; l.splice(1, 0, null); v = JSON.stringify(l); } localStorage.setItem(k, v); o[k] = v; }
        /* beim Verlassen der Seite speichert der Manager den alten Stand - hier unterdrückt, sonst wäre der Schaden schon weg */ window.KCManagerFenster = { gesperrt: () => true }; return o; }, [grund, schaden]);
      await lade();
      const r = await p.evaluate((roh) => { const w = []; for (const n of ['renderArticles', 'renderGroups', 'renderPriceHistory', 'renderClosings', 'renderDashboard', 'renderReport']) { try { if (typeof window[n] === 'function') window[n](); } catch (e) { w.push(n + ': ' + e.message); } }
        const kopie = Object.keys(roh).filter((k) => localStorage.getItem('kcm_beschaedigt:' + k) !== roh[k]); return { w, kopie, art: articles.length, gr: groups.length, reg: registers.length, tips: managerTips.length, tv: typeof tvPresentation, text: document.getElementById('kcmAblageBeschaedigt')?.textContent || '', gespeichert: saveAll(), leer: Object.keys(localStorage).filter((k) => /^kcm_(?!beschaedigt|sales)/.test(k) && /^\[(.*,)?null[,\]]/.test(localStorage.getItem(k))).length }; }, roh);
      const heil = JSON.parse(grund.kcm_articles).length;
      pr(`${d}: W1 ${name}: startet ohne Fehler, alles Lesbare bleibt, Kopien aufgehoben, Meldung sichtbar`, js.length === n0 && r.w.length === 0 && r.kopie.length === 0 && r.art === heil && r.gr >= 3 && r.reg >= 2 && r.tv === 'object' && r.gespeichert === true && r.leer === 0 && namenErwartet.every((x) => r.text.includes(x)), JSON.stringify([r, js.slice(n0, n0 + 2)]).slice(0, 700));
      return r;
    };
    const a = await runde('leerer Eintrag in 19 Listen gleichzeitig', LISTEN.map((x) => [x, 'MISCH']), ['Artikel', 'Trinkgeld', 'Tagesabschlüsse', 'Rezepte', 'Artikel der Kasse']); pr(`${d}: W1 heiles Trinkgeld bleibt erhalten`, a.tips === 1, a.tips);
    await runde('Austauschdaten und Kassen-Ablagen unlesbar', [...AUSTAUSCH, 'kc_products_v050', 'kc_groups_v050', 'kcm_pos_ui_history_v1'].map((x) => [x, '{kaputt']).filter(([x]) => !/history/.test(x)), ['Austausch: Personal', 'Austausch: Bestand']);
    await runde('Ablagen falscher Art', [['kcm_devices', '{"x":1}'], ['kcm_registers', '{"x":1}'], ['kcm_settings', '[1]'], ['kcm_exchange_shifts', '5']], ['Geräte', 'Kassen', 'Einstellungen']);
    // Sicherung lässt sich trotz beschädigter Oberflächen-Ablage erstellen
    pr(`${d}: W1 Sicherung lässt sich auch mit unlesbarer Oberflächen-Ablage lesen`, await p.evaluate(() => { localStorage.setItem('kcm_pos_ui_history_v1', '{kaputt'); return Array.isArray(kcmLies('kcm_pos_ui_history_v1', '[]')) && localStorage.getItem('kcm_beschaedigt:kcm_pos_ui_history_v1') === '{kaputt'; }));
    await p.evaluate((g) => { localStorage.clear(); Object.entries(g).forEach(([a, b]) => localStorage.setItem(a, b)); window.KCManagerFenster = { gesperrt: () => true }; }, grund); await lade();
    pr(`${d}: W1 Gegenprobe – unbeschädigt: keine Meldung, gleicher Stand`, await p.evaluate((n) => !document.getElementById('kcmAblageBeschaedigt') && articles.length === n, JSON.parse(grund.kcm_articles).length));
  },
});

(async () => {
  for (const d of BAEUME) { const app = lies(d + '/app.js'); for (const a of ABSCHNITTE) if (a.code) a.code(d, app); }
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-vierzehn-manager.test.cjs'));
  let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); }
  if (pw) {
    const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg' };
    const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, dd) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(dd); }); });
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
    const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
    try {
      for (const d of BAEUME) {
        console.log(`— ${d} —`);
        for (const a of ABSCHNITTE) {
          if (!a.browser) continue;
          // jeder Abschnitt bekommt einen frischen Manager (leerer Speicher)
          const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, acceptDownloads: true });
          await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
          await ctx.routeWebSocket(/.*/, (ws) => ws.close());
          const p = await ctx.newPage(), js = [], dialoge = [], dateien = [], st = { ja: true };
          p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (dl) => { dialoge.push(dl.message()); (st.ja ? dl.accept() : dl.dismiss()).catch(() => {}); });
          p.on('download', async (dl) => { try { dateien.push({ name: dl.suggestedFilename(), pfad: await dl.path() }); } catch (e) { /* */ } });
          const bereit = () => p.waitForFunction(() => typeof articles !== 'undefined' && Array.isArray(articles) && articles.length > 0 && typeof kcmBetrag === 'function' && !!window.KCManagerMessages && !!window.KCManagerSalesInventoryDashboard, null, { timeout: 60000 });
          const frei = () => p.evaluate(() => { try { managerUnlocked = true; } catch (e) {} document.querySelectorAll('dialog[open]').forEach((x) => { try { x.close(); } catch (e) {} }); });
          const lade = async () => { await p.goto(`http://127.0.0.1:${PORT}/${d}/index.html`); await bereit(); await p.waitForTimeout(d === 'pc-manager' ? 3000 : 6000); await bereit(); await frei(); };
          const meldungenSeit = (t0) => p.evaluate((t) => (window.KCManagerMessages?.history?.() || []).filter((m) => String(m.at) >= t).map((m) => ({ type: m.type, message: m.message })), t0);
          await lade();
          const k = { p, d, js, dialoge, dateien, st, lade, frei, meldungenSeit };
          await a.browser(k);
          pr(`${d}: keine Skriptfehler (Abschnitt ${ABSCHNITTE.indexOf(a) + 1})`, js.length === 0, js.slice(0, 2).join(' | '));
          await ctx.close();
        }
      }
    } finally { await b.close(); server.close(); }
  }
  console.log(`\n${n - f}/${n} bestanden`); process.exit(f ? 1 : 0);
})();
