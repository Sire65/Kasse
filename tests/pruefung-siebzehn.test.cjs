/* r189 – Korrekturen aus der siebzehnten Prüfung. Aufruf: node tests/pruefung-siebzehn.test.cjs
   1) KC-GUTSCHEIN-ANGABE-VOLLZAHLUNG: „davon … mit Gutschein bezahlt“ im PC-Manager zählt auch ganz mit Gutschein bezahlte Bons.
      Die Bons kommen aus der echten Kasse und werden mit deren Abschluss verglichen.
   2) KC-KORB-ZUSATZ-UMBRUCH: sehr lange Zusatznamen überdecken sich im Warenkorb nicht, übliche Zeilen bleiben gleich. */
'use strict';
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..'), lies = (d) => fs.readFileSync(path.join(W, d), 'utf8'), T = JSON.stringify;
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z !== '' ? '  [' + z + ']' : ''}`); if (!b) f++; };
setTimeout(() => { console.log('FEHLER  Zeitlimit (5 min) überschritten'); process.exit(1); }, 5 * 60 * 1000).unref();
const TYP = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };

// Rechenkern ohne Browser
const K = require('../cores/sales-import-core/sales-import-core.js');
const ware = { id: 'a', name: 'A', category: 'Getränke', qty: 1, price: 5, lineTotal: 7, deposits: [{ id: 'glass', price: 2 }] };
const teil = (b) => ({ id: 'VOUCHER-X', name: 'Gutschein X', category: 'Gutschein', qty: 1, price: -b, lineTotal: -b, voucherCredit: { code: 'X' } });
const bon = (id, method, total, items, mehr = {}) => ({ transactionId: id, bon: id, time: '2026-12-11T15:00:00.000Z', registerId: 'KASSE-01', type: 'sale', method, total, items, ...mehr });
const gs = (...b) => { const rund = K.parseStorage(K.stringifyStorage(K.merge([], b).transactions)), z = K.zusammensetzung(rund.flatMap((t) => K.bonZeilen(t))); return [z.gutschein, z.umsatz]; };
const voll = bon('1', 'voucher', 7, [ware]), gemischt = bon('2', 'voucher', 4, [ware, teil(3)]);
pr('Bar bezahlt: keine Gutscheinangabe', T(gs(bon('0', 'cash', 7, [ware]))) === T([0, 7]));
pr('Ganz mit Gutschein bezahlt: ganzer Betrag samt Pfand', T(gs(voll)) === T([7, 7]), T(gs(voll)));
pr('Teilzahlung, Rest bar: nur der Gutscheinteil', T(gs(bon('3', 'cash', 4, [ware, teil(3)]))) === T([3, 7]));
pr('Teilzahlung und Rest mit zweitem Gutschein: ganzer Betrag, nicht doppelt', T(gs(gemischt)) === T([7, 7]), T(gs(gemischt)));
pr('Storno hebt die Angabe auf', T(gs(voll, bon('4', 'voucher', -7, [{ ...ware, qty: -1, lineTotal: -7 }], { type: 'reversal', originalType: 'sale', originalTransactionId: '1' }))) === T([0, 0]));
pr('Schlanker Bon ohne Einzelbeträge: Rest zählt mit', T(gs(bon('5', 'voucher', 7, [{ id: 'a', name: 'A', category: 'Getränke', qty: 1, price: 5 }], { kcSchlank: true, due: 7 }))) === T([7, 7]));
pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-siebzehn.test.cjs'));

(async () => {
  const server = http.createServer((q, r) => { const d = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(d, (e, x) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYP[path.extname(d)] || 'application/octet-stream' }); r.end(x); }); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const B = `http://127.0.0.1:${server.address().port}/`;
  const b = await chromium.launch({ args: ['--no-proxy-server'] });
  const fenster = async (w, h) => { const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: w, height: h } }); await c.route('**/*', (q) => (q.request().url().startsWith(B) ? q.continue() : q.abort())); await c.routeWebSocket(/.*/, (x) => x.close()); const p = await c.newPage(); p.js = []; p.on('pageerror', (e) => p.js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {})); return p; };
  try {
    for (const ordner of ['pos', 'schulung/pos']) {
      const p = await fenster(800, 1280);
      await p.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
      await p.goto(`${B}${ordner}/index.html`); await p.waitForFunction(() => window.KCKorbZoom && window.KCGutschein && window.KCAufbau && document.querySelector('.kc-bereich.bon'), null, { timeout: 60000 }); await p.waitForTimeout(2000);
      const korb = (name, zoom) => p.evaluate(async ([name, zoom]) => {
        state.cart = []; addConfiguredProduct(PRODUCTS.find((x) => x.price > 0 && x.category === 'Speisen'), { id: 'kartoffeldip', name, price: 1.5 }); renderCart(); KCMengenfenster.zu(); document.querySelectorAll('dialog[open]').forEach((d) => d.close());
        if (zoom) KCKorbZoom.oeffne(); await new Promise((r) => setTimeout(r, 300));
        const r = document.querySelector('#cartList .cart-row'), R = r.getBoundingClientRect(), k = [...r.querySelectorAll('.cart-name > small')].map((s) => { const g = document.createRange(); g.selectNodeContents(s); const q = g.getBoundingClientRect(); return { l: q.left, r: q.right, o: q.top, u: q.bottom, ab: s.scrollWidth > s.clientWidth + 1 }; });
        const ueber = k.some((a, i) => k.slice(i + 1).some((c) => a.l < c.r - 1 && c.l < a.r - 1 && a.o < c.u - 2 && c.o < a.u - 2));
        return { ueber, ab: k.some((x) => x.ab), raus: k.some((x) => x.r > R.right + 1 || x.u > R.bottom + 1), n: k.length, zeilen: Math.round((k[0].u - k[0].o) / 12) };
      }, [name, zoom]);
      for (const zoom of [false, true]) {
        const lang = await korb('Kartoffeldip mit Kräutern und Zwiebeln', zoom), kurz = await korb('Kartoffeldip', zoom);
        pr(`${ordner} hochkant${zoom ? ' im Zoom' : ''}: langer Zusatz überdeckt nichts, ist ganz zu lesen und bleibt in der Zeile`, lang.n === 3 && !lang.ueber && !lang.ab && !lang.raus, T(lang));
        pr(`${ordner} hochkant${zoom ? ' im Zoom' : ''}: üblicher Zusatz bleibt einzeilig`, !kurz.ueber && !kurz.raus && (zoom || kurz.zeilen === 1), T(kurz));
      }
      if (ordner === 'pos') {
        const k = await p.evaluate(async () => {
          const zu = () => { KCMengenfenster.zu(); document.querySelectorAll('dialog[open]').forEach((d) => d.close()); };
          const neu = () => { state.cart = []; resetDiscount(); for (const id of ['grot', 'apfel']) addConfiguredProduct(PRODUCTS.find((x) => x.id === id), null); renderCart(); zu(); };
          const a = KCGutschein.ausstellen(100, 'gutschein').code, c = KCGutschein.ausstellen(5, 'gutschein').code;
          neu(); await completeSale('voucher', { silent: true, voucherCode: a });
          neu(); kcGutscheinAnrechnen(c, 5); setGiven(total()); await completeSale('cash-button-direct', { silent: true });
          neu(); setGiven(total()); await completeSale('cash-button-direct', { silent: true });
          neu(); await completeSale('internal-personal', { type: 'personal' });
          neu(); const s = await completeSale('voucher', { silent: true, voucherCode: a }); await reverseCompletedTransaction(s, 'Test');
          const x = closingSnapshot(); return { rows: readTransactions(), schlank: readTransactions().map((q) => kcSchlankerBon(q)), gut: x.voucherRedeemed, ums: x.totalSales };
        });
        pr('Kasse: Abschluss kennt beide Gutscheinarten', k.gut > 5 && k.ums > k.gut, T([k.gut, k.ums]));
        for (const seite of ['pc-manager', 'schulung/pc-manager']) for (const [art, rows] of [['volle', k.rows], ['gekürzte', k.schlank]]) {
          const m = await fenster(1500, 1000); await m.goto(`${B}${seite}/index.html`); await m.waitForFunction(() => typeof renderDashboard === 'function' && window.KCSalesImportCore, null, { timeout: 60000 }); await m.waitForTimeout(1800);
          const r = await m.evaluate((rows) => { sales.length = 0; sales.push(...KCSalesImportCore.merge([], rows).transactions); try { managerUnlocked = true; } catch (e) { /* */ } renderDashboard(); return { ums: el('kpiRevenue').textContent, text: document.querySelector('#umsatzZusammensetzung .hint').textContent, z: KCSalesImportCore.zusammensetzung(filteredSales()) }; }, rows);
          const geld = k.gut.toFixed(2).replace('.', ',');
          pr(`${seite}, ${art} Bons: „davon ${geld} € mit Gutschein bezahlt“ wie im Kassenabschluss`, r.text.includes(`davon ${geld}`) && r.z.gutschein === k.gut, r.text.slice(-90));
          pr(`${seite}, ${art} Bons: Gesamtumsatz unverändert wie an der Kasse`, r.z.umsatz === k.ums && r.ums.includes(k.ums.toFixed(2).replace('.', ',')), r.ums);
          pr(`${seite}: keine Skriptfehler`, m.js.length === 0, m.js.join(' | ').slice(0, 200)); await m.context().close();
        }
      }
      pr(`${ordner}: keine Skriptfehler`, p.js.length === 0, p.js.join(' | ').slice(0, 200)); await p.context().close();
    }
  } catch (e) { pr('Ablauf', false, String(e && e.stack || e).slice(0, 400)); } finally { await b.close(); server.close(); }
  console.log(f ? `FEHLER: ${f} von ${n}` : `PASS pruefung-siebzehn: ${n} Prüfungen`); process.exit(f ? 1 : 0);
})();
