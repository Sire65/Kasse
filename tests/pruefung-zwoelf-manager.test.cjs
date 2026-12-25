/* r182 (25.12.2026) – Korrekturen aus der zwölften Prüfung, PC-Manager (im Browser, echt und Schulung).
   Aufruf: node tests/pruefung-zwoelf-manager.test.cjs
   Z1 KC-PCM-KCPOS-GROSS: Konfigurationsdatei (.kcpos) entsteht auch mit großem Inhalt (Logo, Artikelbild, viele Artikel),
      lässt sich wieder entschlüsseln, und ein Fehlschlag wird gemeldet. */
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
  code: (d, app) => { pr(`${d}: Z1 Kennung KC-PCM-KCPOS-GROSS, b64 stückweise`, app.includes('KC-PCM-KCPOS-GROSS') && !app.includes('function b64(bytes){return btoa(String.fromCharCode(...bytes))}')); },
  browser: async (k) => {
    const { p, d } = k;
    const versuch = async () => { k.dateien.length = 0; const t0 = await p.evaluate(() => new Date().toISOString()); await p.evaluate(() => { el('configPassword').value = 'geheim12'; el('createConfig').click(); }); await p.waitForTimeout(2500); return { datei: k.dateien[0] || null, meldung: await k.meldungenSeit(t0) }; };
    await p.evaluate(() => { settings.clubLogo = 'data:image/png;base64,' + 'A'.repeat(300000); for (let i = 0; i < 60; i++) articles.push(cleanArticle({ id: 'ZW' + i, name: 'Zusatzartikel ' + i, category: 'Speisen', price: 2, taxRate: 7 })); saveAll(); });
    const gross = await versuch();
    const inhalt = gross.datei ? fs.readFileSync(gross.datei.pfad, 'utf8') : '';
    const zurueck = inhalt ? await p.evaluate(async (t) => { try { const o = await decryptObject(JSON.parse(t), 'geheim12'); return { format: o.format, artikel: (o.articles || o.products || []).length, logo: String(o.settings?.clubLogo || '').length, zeichen: t.length }; } catch (e) { return { fehler: String(e.message || e) }; } }, inhalt) : null;
    pr(`${d}: Z1 große Konfiguration (Logo 300.000 Zeichen, 60 Zusatzartikel): Datei entsteht, Erfolgsmeldung`, !!gross.datei && /\.kcpos$/.test(gross.datei.name) && gross.meldung.some((m) => m.type === 'success' && /Konfigurationsdatei/.test(m.message)), JSON.stringify(gross.meldung).slice(0, 160));
    pr(`${d}: Z1 Datei lässt sich entschlüsseln und enthält Logo und Artikel`, !!zurueck && zurueck.format === 'KC_POS_CONFIG' && zurueck.artikel >= 60 && zurueck.logo > 300000 && zurueck.zeichen > 400000, JSON.stringify(zurueck));
    await p.evaluate(() => { window.__enc = encryptObject; encryptObject = async () => { throw new Error('Testfehler'); }; });
    const kaputt = await versuch(); await p.evaluate(() => { encryptObject = window.__enc; });
    pr(`${d}: Z1 Fehlschlag: keine Datei, Fehlermeldung „es wurde keine Datei gespeichert“`, !kaputt.datei && kaputt.meldung.some((m) => m.type === 'error' && /keine Datei gespeichert/.test(m.message)), JSON.stringify(kaputt.meldung).slice(0, 160));
  },
});

(async () => {
  for (const d of BAEUME) { const app = lies(d + '/app.js'); for (const a of ABSCHNITTE) if (a.code) a.code(d, app); }
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-zwoelf-manager.test.cjs'));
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
