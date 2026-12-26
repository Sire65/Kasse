/* r152 (21.12.2026) – Korrektur M10 aus PRUEFUNG_FUENF.md. Aufruf: node tests/pruefung-fuenf-void-protokoll.test.cjs
   Das Protokoll verworfener Bons (kc_voids_v040, Hash-Kette, GoBD) darf nicht still verloren gehen:
   - Zwei schnell hintereinander verworfene Bons stehen BEIDE im Protokoll, die Kette bleibt gültig.
   - Speicher voll: rote Meldung, Eintrag wird gemerkt und später nachgetragen (genau einmal).
   - Verworfene geparkte Bons und das Rabattprotokoll nutzen denselben Weg (KCHashChain.anhaengenGespeichert). */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => { try { return fs.readFileSync(path.join(W, d), 'utf8'); } catch (e) { return ''; } };
const GRENZE = setTimeout(() => { console.log('FEHLER  Zeitlimit (5 min) überschritten'); process.exit(1); }, 5 * 60 * 1000); GRENZE.unref();

(async () => {
  console.log('— Quelltext und Einbindung —');
  for (const d of ['pos', 'schulung/pos']) {
    const a = lies(d + '/app.js'), h = lies(d + '/index.html'), sw = lies(d + '/service-worker.js'), o = lies(d + '/kc-oberflaechen-anwenden.js');
    pr(`${d}: Buildkennung r168 in Seite und Zwischenspeicher`, [h, sw].every((x) => x.includes('app.js?build=0.31.3.6-r187-schulung-sendet-nicht')));
    pr(`${d}: Hash-Kette 0.2.0 und Oberflächen 0.9.29 geladen`, [h, sw].every((x) => x.includes('kc-hash-chain.js?build=0.2.0') && x.includes('kc-oberflaechen-anwenden.js?build=0.9.29')));
    pr(`${d}: Versionskonstante der Oberflächen = 0.9.29`, /const VERSION = '0\.9\.29';/.test(o));
    pr(`${d}: voidBon schreibt über kcKettenProtokoll`, /function voidBon\(\)[\s\S]{0,900}kcKettenProtokoll\("kc_voids_v040",entry,"voidId"/.test(a));
    pr(`${d}: Rabattprotokoll über kcKettenProtokoll (max 2000)`, /kcKettenProtokoll\("kc_discount_audit_v020",entry,"discountId",`Rabattprotokoll[^`]*`,2000\)/.test(a));
    pr(`${d}: kein ungesichertes appendChained(...).then mehr`, !/appendChained\([^)]*\)\.then\(/.test(a) && !/appendChained\([^)]*\)\.then\(/.test(o));
    pr(`${d}: geparkter Bon verwerfen nutzt denselben Weg`, o.includes("global.kcKettenProtokoll('kc_voids_v040', eintrag, 'voidId'"));
  }
  pr('Kopien gleich (Hash-Kette, Oberflächen)', lies('pos/kc-hash-chain.js') === lies('schulung/pos/kc-hash-chain.js') && lies('pos/kc-oberflaechen-anwenden.js') === lies('schulung/pos/kc-oberflaechen-anwenden.js'));
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-fuenf-void-protokoll.test.cjs'));

  let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); }
  if (pw) {
    const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
    const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, dd) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(dd); }); });
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
    const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
    try {
      for (const seite of ['pos', 'schulung/pos']) {
        console.log(`— ${seite} —`);
        const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, timezoneId: 'Europe/Berlin' });
        await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
        await ctx.route(/\/kc-sync-master-data(\?.*)?$/, (q) => q.fulfill({ status: 200, contentType: 'application/json', body: '{"vorhanden":false}' }));
        await ctx.route(/\/kc-sync-(record-event|hoechste-bon|sicherung|pending-command)(\?.*)?$/, (q) => q.abort());
        await ctx.routeWebSocket(/.*/, (ws) => ws.close());
        await ctx.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
        const p = await ctx.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (dl) => dl.accept().catch(() => {}));
        await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
        await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(800);

        const r = await p.evaluate(async () => {
          const o = {}, warte = (ms) => new Promise((res) => setTimeout(res, ms));
          document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
          window.askConfirm = (t, txt, act) => act();   // Rückfrage „Bon verwerfen?“ sofort bestätigen
          const artikel = () => ({ key: 'k' + Math.random(), id: 'A1', name: 'Test', price: 1, qty: 1 });
          const log = () => { try { return JSON.parse(localStorage.getItem('kc_voids_v040') || '[]'); } catch (e) { return []; } };
          localStorage.removeItem('kc_voids_v040');

          // 1) zwei Bons direkt hintereinander verwerfen
          state.cart = [artikel()]; voidBon();
          state.cart = [artikel()]; voidBon();
          await warte(800);
          const l1 = log();
          o.zwei = l1.length; o.ids = new Set(l1.map((e) => e.voidId)).size;
          o.kette = (await window.KCHashChain.verifyChain(l1)).valid;
          o.korbLeer = state.cart.length === 0;

          // 2) Speicher voll beim Protokoll
          const orig = Storage.prototype.setItem;
          Storage.prototype.setItem = function (k, v) { if (k === 'kc_voids_v040') throw new DOMException('voll', 'QuotaExceededError'); return orig.call(this, k, v); };
          state.cart = [artikel()]; voidBon();
          await warte(800);
          o.vollLog = log().length;
          o.vollOffen = typeof kcNachtragOffen === 'function' ? kcNachtragOffen() : -1;
          o.vollHinweis = (document.body.innerText.match(/[^\n]*NICHT dauerhaft gespeichert[^\n]*/) || [''])[0];
          o.vollKorbLeer = state.cart.length === 0;
          Storage.prototype.setItem = orig;
          document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
          if (typeof kcNachtragVersuchen === 'function') kcNachtragVersuchen();
          await warte(800);
          const l2 = log();
          o.nachLog = l2.length; o.nachOffen = typeof kcNachtragOffen === 'function' ? kcNachtragOffen() : -1;
          o.nachKette = (await window.KCHashChain.verifyChain(l2)).valid;
          if (typeof kcNachtragVersuchen === 'function') kcNachtragVersuchen();
          await warte(500);
          o.nichtDoppelt = log().length === l2.length;

          // 3) Rabattprotokoll: zwei Einträge direkt hintereinander
          localStorage.removeItem('kc_discount_audit_v020');
          try { recordDiscountAudit('test-1'); recordDiscountAudit('test-2'); } catch (e) { o.rabattFehler = e.message; }
          await warte(800);
          const ra = JSON.parse(localStorage.getItem('kc_discount_audit_v020') || '[]');
          o.rabatt = ra.length; o.rabattKette = (await window.KCHashChain.verifyChain(ra)).valid;
          return o;
        });
        pr('Zwei schnell verworfene Bons: beide im Protokoll', r.zwei === 2 && r.ids === 2, `${r.zwei} Einträge`);
        pr('Zwei schnell verworfene Bons: Hash-Kette gültig', r.kette === true);
        pr('Warenkorb wird geleert', r.korbLeer === true);
        pr('Speicher voll: Eintrag als offener Nachtrag gemerkt', r.vollLog === 2 && r.vollOffen >= 1, `Log ${r.vollLog}, offen ${r.vollOffen}`);
        pr('Speicher voll: rote Meldung sichtbar', /NICHT dauerhaft gespeichert/.test(r.vollHinweis), r.vollHinweis.slice(0, 80));
        pr('Speicher voll: Verwerfen bleibt möglich', r.vollKorbLeer === true);
        pr('Nachtrag: Eintrag kommt an, Kette gültig', r.nachLog === 3 && r.nachKette === true && r.nachOffen === 0, `Log ${r.nachLog}, offen ${r.nachOffen}`);
        pr('Nachtrag: wird nicht doppelt geschrieben', r.nichtDoppelt === true);
        pr('Rabattprotokoll: beide Einträge, Kette gültig', r.rabatt === 2 && r.rabattKette === true, `${r.rabatt}${r.rabattFehler ? ' ' + r.rabattFehler : ''}`);
        pr('keine Skriptfehler', js.length === 0, js.slice(0, 2).join(' | '));
        await ctx.close();
      }
    } finally { await b.close(); server.close(); }
  }
  console.log(`\n${n - f}/${n} bestanden${f ? `, ${f} FEHLER` : ''}`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
