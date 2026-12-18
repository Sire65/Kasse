/* KC-KASSE-MENGE-GESPERRT (18.12.2026, Prüfung Punkt 4): Zeilen mit fester Menge bleiben auf allen Mengenwegen fest.
   Vorher: Reklamation Glühwein −3,50 EUR, Mengentaste „5“ → −17,50 EUR Auszahlung; im Reklamationsprotokoll weiter 3,50 EUR.
   Geprüft in Kasse und Schulungskasse (ohne echten Server, Netzsperre), für Reklamations- und Gutscheinzeile:
   - Mengentasten 1–6 (auch echter Tipp auf die Taste), „Menge eingeben“, Zahlenblock „Menge“: Menge und Betrag bleiben
   - Mengentasten sind für diese Zeilen ausgegraut, es kommt ein Hinweis
   - normale Artikelzeilen lassen sich weiter auf allen drei Wegen ändern */
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); }); });
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
(async () => {
  const PORT = Number(process.env.P || 8964); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
  try {
    for (const seite of ['pos', 'schulung/pos']) {
      const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } });
      await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
      await c.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message));
      await p.addInitScript(() => localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })));
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
      await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(800);
      const r = await p.evaluate(async () => {
        document.querySelectorAll('dialog[open]').forEach((d) => d.close());
        const hinweise = []; const alt = setSystemHint; setSystemHint = (t, art) => { hinweise.push(String(t)); return alt(t, art); };
        const wege = (key) => {
          const z = () => state.cart.find((x) => x.key === key); const aus = {};
          state.selectedCartKey = key; renderCart();
          aus.tasteAusgegraut = [...document.querySelectorAll('[data-cart-qty]')].every((x) => x.disabled);
          applyQuickQuantity(5); aus.schnell = z().qty;
          const taste = document.querySelector('[data-cart-qty="5"]'); if (taste) taste.click(); aus.tipp = z().qty;
          applyQuantity('7'); aus.eingabe = z().qty;
          state.selectedCartKey = key; state.keypadMode = 'quantity'; state.keypadBuffer = '9'; applyKeypadValue(); aus.zahlenblock = z().qty;
          aus.hinweis = hinweise.splice(0).join(' | ');
          state.keypadMode = 'cash'; state.keypadBuffer = '';
          return aus;
        };
        // Reklamationszeile, wie der Reklamationsweg sie anlegt
        state.cart = []; const grot = PRODUCTS.find((x) => x.id === 'grot');
        state.cart.push({ key: 'reklamation:grot:test', id: 'REFUND-grot', name: 'Reklamation · Glühwein rot', price: -3.5, category: 'Reklamation', image: grot.image, manualDeposit: false, qty: 1, option: null, deposits: [], refund: true, lockedQuantity: true, complaint: { reason: 'Test', reference: null, note: '', sourceProductId: 'grot' } });
        const rekl = wege('reklamation:grot:test'); rekl.betrag = +grossTotal().toFixed(2);
        // Gutscheinzeile (fester Betrag)
        state.cart = []; addConfiguredProduct(grot, null); addConfiguredProduct(grot, null);
        state.cart.push({ key: 'voucher:test', id: 'VOUCHER-TEST', name: 'Gutschein TEST', price: -3.5, normalPrice: -3.5, halfAllowed: false, halfPrice: 0, portionFactor: 1, originalPrice: -3.5, category: 'Gutschein', image: '', manualDeposit: false, qty: 1, option: null, deposits: [], voucherCredit: { code: 'TEST', amount: 3.5 }, lockedQuantity: true });
        const vorher = +grossTotal().toFixed(2); const gs = wege('voucher:test'); gs.gleich = +grossTotal().toFixed(2) === vorher;
        // normale Zeile: alle drei Wege gehen weiter
        state.cart = []; addConfiguredProduct(grot, null); const key = state.cart[0].key; const normal = {};
        state.selectedCartKey = key; renderCart(); normal.tasteFrei = [...document.querySelectorAll('[data-cart-qty]')].some((x) => !x.disabled);
        quickQuantityKey = null; applyQuickQuantity(3); normal.schnell = state.cart[0].qty;
        applyQuantity('4'); normal.eingabe = state.cart[0].qty;
        state.selectedCartKey = key; state.keypadMode = 'quantity'; state.keypadBuffer = '6'; applyKeypadValue(); normal.zahlenblock = state.cart[0].qty;
        state.keypadMode = 'cash'; state.keypadBuffer = ''; state.cart = []; renderCart();
        return { rekl, gs, normal };
      });
      const fest = (x) => x.schnell === 1 && x.tipp === 1 && x.eingabe === 1 && x.zahlenblock === 1;
      pr(`${seite}: Reklamationszeile bleibt auf allen Mengenwegen bei 1`, fest(r.rekl), JSON.stringify(r.rekl));
      pr(`${seite}: Auszahlung bleibt −3,50 EUR (vorher bis −31,50)`, r.rekl.betrag === -3.5, String(r.rekl.betrag));
      pr(`${seite}: Mengentasten sind für die Reklamationszeile ausgegraut, Hinweis erscheint`, r.rekl.tasteAusgegraut && /Reklamationspositionen werden im Reklamationsdialog geändert/.test(r.rekl.hinweis), r.rekl.hinweis.slice(0, 120));
      pr(`${seite}: Gutscheinzeile bleibt auf allen Mengenwegen bei 1, Bonbetrag unverändert`, fest(r.gs) && r.gs.gleich && r.gs.tasteAusgegraut && /Gutschein-Betrag steht fest/.test(r.gs.hinweis), JSON.stringify(r.gs).slice(0, 200));
      pr(`${seite}: normale Artikelzeile lässt sich weiter ändern (3 / 4 / 6)`, r.normal.tasteFrei && r.normal.schnell === 3 && r.normal.eingabe === 4 && r.normal.zahlenblock === 6, JSON.stringify(r.normal));
      pr(`${seite}: keine JS-Fehler`, !js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR|4739/.test(x)).length, js.join('|').slice(0, 200));
      await c.close();
    }
  } finally { await b.close(); s.close(); }
  console.log(f ? `\n${f} FEHLER von ${n}` : `\nALLES OK (${n} Prüfungen)`); process.exit(f ? 1 : 0);
})();
