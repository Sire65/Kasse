/* r183 (25.12.2026) – Korrekturen aus der dreizehnten Prüfung, PC-Manager (im Browser, echt und Schulung).
   Aufruf: node tests/pruefung-dreizehn-manager.test.cjs
   V1 KC-PCM-PREISPLAN-OHNE-NEUSTART: geplanter Preis wird wirksam, auch wenn der PC-Manager durchläuft.
   V2 KC-GELDABLAGE-SCHADEN-BLEIBT-SICHTBAR: Abschluss mit beschädigten Kassendaten ist in der Abschluss-Liste als unvollständig markiert. */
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
  code: (d, app) => { pr(`${d}: V1 Kennung KC-PCM-PREISPLAN-OHNE-NEUSTART mit Takt`, app.includes('KC-PCM-PREISPLAN-OHNE-NEUSTART') && app.includes('kcmPreiseFaelligPruefen()}catch(e){console.error("Geplante Preise",e)}},20000)')); },
  browser: async (k) => {
    const { p, d } = k;
    await p.evaluate(() => { window.plane = (id, preis, inMs) => { const a = articles.find((x) => x.id === id); priceHistory.push({ id: 'V1-' + id + '-' + preis, articleId: id, articleName: a ? a.name : id, oldPrice: a ? a.price : 1, newPrice: preis, validFrom: new Date(Date.now() + inMs).toISOString(), changedAt: new Date().toISOString(), status: 'scheduled' }); }; window.preis = (id) => [articles.find((x) => x.id === id).price, JSON.parse(localStorage.getItem('kcm_articles')).find((x) => x.id === id).price]; });
    const a = await p.evaluate(() => { loadArticle(articles.findIndex((x) => x.id === 'apfel')); const alt = preis('apfel')[0]; plane('apfel', 9, 60000); saveAll(); const zuFrueh = kcmPreiseFaelligPruefen().length; const vor = preis('apfel'); priceHistory.find((x) => x.id === 'V1-apfel-9').validFrom = new Date(Date.now() - 10).toISOString(); const t0 = new Date().toISOString(); const neu = kcmPreiseFaelligPruefen().map((x) => x.id); const e = priceHistory.find((x) => x.id === 'V1-apfel-9');
      return { alt, zuFrueh, vor, neu, nach: preis('apfel'), feld: el('aPrice').value, status: e.status, altPreis: e.oldPrice, zweiter: kcmPreiseFaelligPruefen().length, meld: KCManagerMessages.history().filter((m) => String(m.at) >= t0).map((m) => m.message) }; });
    pr(`${d}: V1 vor der Uhrzeit ändert sich nichts`, a.zuFrueh === 0 && a.vor[0] === a.alt && a.vor[1] === a.alt, JSON.stringify(a.vor));
    pr(`${d}: V1 zur Uhrzeit gilt der neue Preis (auch gespeichert), Eintrag „wirksam“, richtiger alter Preis, nur einmal`, a.neu.join() === 'apfel' && a.nach[0] === 9 && a.nach[1] === 9 && a.status === 'active' && a.altPreis === a.alt && a.zweiter === 0, JSON.stringify(a));
    pr(`${d}: V1 Meldung nennt Artikel, Preis und den nächsten Schritt; offenes Preisfeld zieht mit`, a.feld === '9,00' && a.meld.filter((m) => /Geplanter Preis gilt ab jetzt/.test(m) && /9,00/.test(m) && /an alle Kassen senden/.test(m)).length === 1, JSON.stringify([a.feld, a.meld]));
    const b = await p.evaluate(() => { el('aPrice').value = '4,44'; plane('apfel', 8, -10); kcmPreiseFaelligPruefen(); const feld = el('aPrice').value, wert = preis('apfel');
      plane('gibt-es-nicht', 5, -10); let n = 0; const alt = saveAll; saveAll = function () { n++; return alt.apply(this, arguments); }; const weg = kcmPreiseFaelligPruefen().length; saveAll = alt;
      plane('grot', 7.7, -10); const vor = preis('grot')[0], g = window.KCManagerFenster; window.KCManagerFenster = { gesperrt: () => true }; const gesperrt = kcmPreiseFaelligPruefen().length, nach = preis('grot')[0]; window.KCManagerFenster = g; const frei = kcmPreiseFaelligPruefen().length; return { feld, wert, weg, n, gesperrt, gleich: vor === nach, frei }; });
    pr(`${d}: V1 selbst getippter Preis im Formular wird nicht überschrieben`, b.feld === '4,44' && b.wert[0] === 8, JSON.stringify(b));
    pr(`${d}: V1 Eintrag eines gelöschten Artikels löst kein Dauerspeichern aus`, b.weg === 0 && b.n === 0, JSON.stringify(b));
    pr(`${d}: V1 gesperrtes Zweitfenster ändert nichts`, b.gesperrt === 0 && b.gleich && b.frei === 1, JSON.stringify(b));
    if (d === 'pc-manager') { await p.evaluate(() => plane('hering', 6.6, 500)); await p.waitForFunction(() => preis('hering')[1] === 6.6, null, { timeout: 45000 }).catch(() => {}); pr(`${d}: V1 von selbst im laufenden Betrieb (Takt)`, (await p.evaluate(() => preis('hering')[1])) === 6.6); }
  },
});

ABSCHNITTE.push({
  browser: async (k) => {
    const { p, d } = k, t = new Date().toISOString(), basis = { format: 'KC_CASH_CLOSING', status: 'fertig', createdAt: t, registerId: 'KASSE-01', registerName: 'Kasse 1', expectedCash: 10, cashSales: 10, transactionCount: 1 };
    await p.route(/47392\/abschluesse\/liste/, (q) => q.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ gesamt: 2, vermerke: [], abschluesse: [{ ...basis, closingId: 'V2-A', datenSchaden: ['Trinkgeld', '<b id="v2x">x</b>'] }, { ...basis, closingId: 'V2-B' }] }) }));
    await k.lade(); await p.evaluate(() => { [...document.querySelectorAll('.nav')].forEach((n) => { if (/abschl|closing/i.test(n.dataset.view || '')) n.click(); }); });
    await p.waitForFunction(() => document.querySelector('[data-daten-schaden]'), null, { timeout: 30000 }).catch(() => {});
    const r = await p.evaluate(() => ({ marken: [...document.querySelectorAll('[data-daten-schaden]')].map((x) => x.textContent), html: !!document.getElementById('v2x'), zeilen: (document.querySelector('[data-daten-schaden]')?.closest('table').querySelectorAll('tbody tr') || []).length, tabellen: [...document.querySelectorAll('.kcbs-tabelle')].map((t) => [t.parentElement.id, t.querySelectorAll('tbody tr').length]) }));
    pr(`${d}: V2 nur der betroffene Abschluss ist als „unvollständig: Trinkgeld“ markiert, Text wird nicht als HTML gelesen`, r.marken.length === 1 && /unvollständig: Trinkgeld/.test(r.marken[0]) && !r.html && r.zeilen === 2, JSON.stringify(r));
  },
});

(async () => {
  for (const d of BAEUME) { const app = lies(d + '/app.js'); for (const a of ABSCHNITTE) if (a.code) a.code(d, app); }
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-dreizehn-manager.test.cjs'));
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
