/* r133 KC-BECHER-MWST – Außer-Haus-Becher (Thermobecher als Speisenverpackung) wird mit 7 % verkauft.
   Betreiber-Entscheidung 19.12.2026: Verkauf 7 %, Einkauf 19 % läuft über die Buchhaltung (nicht über die Kasse).
   - Standard-Artikel in Kasse und Schulung: taxRate 7; früherer Katalog im PC-Manager gab 19 % → jetzt 7 %
   - Bestehende Geräte: einmalig je Gerät auf 7 % umgestellt (auch ein alter 19-%-Wert); danach bleibt ein gepflegter Satz
   - Fehlt der Satz im Artikelstamm ganz, wird weiterhin nichts geraten (Regel KC-KASSE-STEUERSATZ-AM-BON)
   r133 KC-PFAND-MWST – Glaspfand, Feuerzangenpfand und alle Rückgaben mit 19 % (Rückgabe = Entgeltminderung § 17 UStG):
   - Standard 19 % statt bisher 0 %; bestehende Geräte einmalig von 0 % auf 19 %; danach bleibt ein gepflegter Satz
   Aufruf: node tests/becher-pfand-steuersatz.test.cjs */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..'), lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
for (const d of ['pos', 'schulung/pos']) pr(`${d}: Standard-Becher mit 7 %`, /\{id:"becher",taxRate:7,/.test(lies(d + '/app.js')));
const PF = ['glasplus', 'zangeplus', 'glasminus', 'zangeminus', 'glaszangebundleminus'];
for (const d of ['pos', 'schulung/pos']) { const s = lies(d + '/app.js'); pr(`${d}: kein Pfand-Artikel mehr mit 0 %`, !PF.some((id) => new RegExp(`\\{id:"${id}",taxRate:0,`).test(s)) && PF.every((id) => new RegExp(`\\{id:"${id}",taxRate:19,`).test(s))); }
for (const d of ['shared', 'schulung/shared']) pr(`${d}: Katalog gibt dem Becher 7 %`, lies(d + '/pos-catalog-registry-v02946.js').includes("p('becher','Außer-Haus-Becher',1,'Sonstiges','',7)"));
for (const d of ['pc-manager', 'schulung/pc-manager']) pr(`${d}: Katalog neu geladen (Build-Kennung)`, lies(d + '/index.html').includes('pos-catalog-registry-v02946.js?build=0.29.47-becher7'));
let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browserteil übersprungen'); }
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const fehlerfrei = (js) => !js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR/.test(x)).length;
(async () => {
  if (pw) {
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
    const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
    const seiteOeffnen = async (url, vorher) => {
      const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } });
      await c.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
      await c.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
      await p.addInitScript((v) => { if (sessionStorage.getItem('kc_test_init')) return; sessionStorage.setItem('kc_test_init', '1');
        localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false }));
        for (const [k, w] of Object.entries(v || {})) localStorage.setItem(k, w); }, vorher || {});
      await p.goto(`http://127.0.0.1:${PORT}/${url}`); await p.waitForTimeout(2500);
      return { c, p, js };
    };
    try {
      for (const seite of ['pos', 'schulung/pos']) {
        // 1) neues Gerät
        let { c, p, js } = await seiteOeffnen(`${seite}/index.html`);
        let r = await p.evaluate(() => { const it = kcMitSteuersatz({ id: 'becher', name: 'Außer-Haus-Becher', qty: 1, price: 1 }); return { satz: PRODUCTS.find((x) => x.id === 'becher').taxRate, bon: it.taxRate, gemerkt: localStorage.getItem('kc_becher_mwst7_v1') }; });
        pr(`${seite}: neues Gerät – Becher 7 %, Bon-Zeile 7 %`, r.satz === 7 && r.bon === 7 && r.gemerkt === '1', JSON.stringify(r));
        r = await p.evaluate((PF) => PF.map((id) => [id, (PRODUCTS.find((x) => x.id === id) || {}).taxRate, kcMitSteuersatz({ id, name: id, qty: 1, price: 2 }).taxRate]), PF);
        pr(`${seite}: neues Gerät – alle Pfand-Artikel und Rückgaben 19 % (Stamm und Bon-Zeile)`, r.every((x) => x[1] === 19 && x[2] === 19), JSON.stringify(r));
        r = await p.evaluate(() => { const m = KCMwstCore.bon({ due: 1.5, items: [kcMitSteuersatz({ id: 'grot', name: 'Glühwein rot', qty: 1, price: 3.5 }), kcMitSteuersatz({ id: 'glasminus', name: 'Glasrückgabe', qty: 1, price: -2 })] }); return { saetze: m.saetze, ohne: m.ohneSteuersatz }; });
        pr(`${seite}: Glühwein 3,50 € + Glasrückgabe −2,00 € → 19 % auf 1,50 € (MwSt 0,24 €)`, r.saetze.length === 1 && r.saetze[0].satz === 19 && r.saetze[0].brutto === 1.5 && r.saetze[0].steuer === 0.24 && !r.ohne, JSON.stringify(r));
        pr(`${seite}: keine Skriptfehler`, fehlerfrei(js), js.join(' | ').slice(0, 200)); await c.close();
        // Pfand: altes Gerät mit 0 % → einmalig 19 %; danach gepflegter Satz bleibt
        const altPfand = JSON.stringify([{ id: 'glasminus', name: 'Glasrückgabe', price: -2, category: 'Pfand', taxRate: 0 }, { id: 'glasplus', name: 'Glaspfand', price: 2, category: 'Pfand', taxRate: 0 }]);
        ({ c, p, js } = await seiteOeffnen(`${seite}/index.html`, { kc_products_v050: altPfand }));
        r = await p.evaluate(() => ['glasminus', 'glasplus', 'zangeminus'].map((id) => (PRODUCTS.find((x) => x.id === id) || {}).taxRate).concat(JSON.parse(localStorage.getItem('kc_products_v050')).find((x) => x.id === 'glasminus').taxRate));
        pr(`${seite}: altes Gerät mit Pfand 0 % → einmalig 19 % und gespeichert`, r.every((x) => x === 19), JSON.stringify(r)); await c.close();
        ({ c, p, js } = await seiteOeffnen(`${seite}/index.html`, { kc_products_v050: altPfand, kc_pfand_mwst19_v1: '1' }));
        r = await p.evaluate(() => (PRODUCTS.find((x) => x.id === 'glasminus') || {}).taxRate);
        pr(`${seite}: nach der Umstellung gepflegter Pfand-Satz bleibt`, r === 0, String(r)); await c.close();
        // 2) Gerät mit altem Artikelstamm (19 % aus dem früheren Katalog) → einmalig 7 %
        const alt = (satz) => JSON.stringify([{ id: 'grot', name: 'Glühwein rot', price: 3.5, category: 'Getränke', taxRate: 19 }, { id: 'becher', name: 'Außer-Haus-Becher', price: 1, category: 'Sonstiges', ...(satz === undefined ? {} : { taxRate: satz }) }]);
        ({ c, p, js } = await seiteOeffnen(`${seite}/index.html`, { kc_products_v050: alt(19) }));
        r = await p.evaluate(() => ({ satz: PRODUCTS.find((x) => x.id === 'becher').taxRate, gespeichert: JSON.parse(localStorage.getItem('kc_products_v050')).find((x) => x.id === 'becher').taxRate }));
        pr(`${seite}: altes Gerät mit 19 % → einmalig auf 7 % umgestellt und gespeichert`, r.satz === 7 && r.gespeichert === 7, JSON.stringify(r)); await c.close();
        // 3) schon umgestellt, danach bewusst anders gepflegt → bleibt
        ({ c, p, js } = await seiteOeffnen(`${seite}/index.html`, { kc_products_v050: alt(19), kc_becher_mwst7_v1: '1' }));
        r = await p.evaluate(() => PRODUCTS.find((x) => x.id === 'becher').taxRate);
        pr(`${seite}: nach der Umstellung gepflegter Satz bleibt (keine Dauer-Überschreibung)`, r === 19, String(r)); await c.close();
        // 4) Satz fehlt im Stamm nach der Umstellung → nichts geraten (bleibt „ohne Steuersatz“), andere Artikel unverändert
        ({ c, p, js } = await seiteOeffnen(`${seite}/index.html`, { kc_products_v050: alt(undefined), kc_becher_mwst7_v1: '1' }));
        r = await p.evaluate(() => { const b = PRODUCTS.find((x) => x.id === 'becher'); delete b.taxRate; return { satz: kcSteuersatz('becher'), glas: kcSteuersatz('grot'), unbekannt: kcSteuersatz('gibtsnicht') }; });
        pr(`${seite}: fehlender Satz nach der Umstellung → nichts geraten, andere Artikel unverändert`, r.satz === null && r.glas === 19 && r.unbekannt === null, JSON.stringify(r)); await c.close();
      }
      for (const seite of ['pc-manager', 'schulung/pc-manager']) {
        let { c, p, js } = await seiteOeffnen(`${seite}/index.html`);
        let r = await p.evaluate(() => (articles.find((a) => a.id === 'becher') || {}).taxRate);
        pr(`${seite}: neues Gerät – Becher im Artikelstamm 7 %`, r === 7, String(r));
        r = await p.evaluate((PF) => PF.map((id) => [id, (articles.find((a) => a.id === id) || {}).taxRate]), PF);
        pr(`${seite}: neues Gerät – Pfand-Artikel und Rückgaben 19 %`, r.every((x) => x[1] === 19), JSON.stringify(r));
        pr(`${seite}: keine Skriptfehler`, fehlerfrei(js), js.join(' | ').slice(0, 200)); await c.close();
        const stamm = (satz) => JSON.stringify([{ id: 'becher', name: 'Außer-Haus-Becher', price: 1, category: 'Sonstiges', image: 'assets/becher_ausserhaus.jpg', taxRate: satz }]);
        ({ c, p, js } = await seiteOeffnen(`${seite}/index.html`, { kcm_articles: stamm(19) }));
        r = await p.evaluate(() => ({ satz: (articles.find((a) => a.id === 'becher') || {}).taxRate, gespeichert: (JSON.parse(localStorage.getItem('kcm_articles')).find((a) => a.id === 'becher') || {}).taxRate }));
        pr(`${seite}: alter Stamm mit 19 % → einmalig 7 % und gespeichert`, r.satz === 7 && r.gespeichert === 7, JSON.stringify(r)); await c.close();
        ({ c, p, js } = await seiteOeffnen(`${seite}/index.html`, { kcm_articles: stamm(19), kcm_becher_mwst7_v1: '1' }));
        r = await p.evaluate(() => (articles.find((a) => a.id === 'becher') || {}).taxRate);
        pr(`${seite}: nach der Umstellung gepflegter Satz bleibt`, r === 19, String(r)); await c.close();
        ({ c, p, js } = await seiteOeffnen(`${seite}/index.html`, { kcm_articles: JSON.stringify([{ id: 'glasminus', name: 'Glasrückgabe', category: 'Pfand', price: -2, taxRate: 0 }]) }));
        r = await p.evaluate(() => ({ satz: (articles.find((a) => a.id === 'glasminus') || {}).taxRate, gespeichert: (JSON.parse(localStorage.getItem('kcm_articles')).find((a) => a.id === 'glasminus') || {}).taxRate }));
        pr(`${seite}: alter Stamm mit Pfand-Rückgabe 0 % → einmalig 19 %`, r.satz === 19 && r.gespeichert === 19, JSON.stringify(r)); await c.close();
      }
    } finally { await b.close(); server.close(); }
  }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
