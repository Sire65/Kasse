/* KC-KASSE-FAVORITEN-OHNE-AUSVERKAUFT, KICC-F-121 (13.12.2026, Betreiber: „dass in Favoriten keine Artikel erscheinen die ausverkauft sind“).
   Geprüft in Kasse und Schulungskasse (Netzsperre), echtes Sperren über kc-ausverkauft.js:
   - Glühwein rot (fester Favorit) ausverkauft → nicht mehr im Reiter „Favoriten“, Zähler passt zur Liste
   - Feuerzangenbowle (besteht aus Glühwein rot) verschwindet mit
   - Favoritenleiste der Zwei-Spalten-Ansicht zeigt beide nicht mehr
   - in der eigenen Warengruppe bleibt Glühwein rot sichtbar (mit rotem Kreuz)
   - automatischer Favorit (Eierlikörpunsch) ausverkauft → ebenfalls raus
   - „Wieder verfügbar“ → alle wieder im Reiter */
const { ohneUebungszwang } = require('./hilfe-kasse-browser.cjs');   // r167: Schulungskasse bucht sonst nur Übungsbons
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const OHNE_ECHTSERVER = ['--no-proxy-server', '--host-resolver-rules=MAP *.supabase.co 0.0.0.0, MAP *.supabase.com 0.0.0.0, MAP *.workers.dev 0.0.0.0, MAP speed.cloudflare.com 0.0.0.0, MAP api.github.com 0.0.0.0'];
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0; const pr = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
(async () => {
  const PORT = Number(process.env.P || 8997); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: OHNE_ECHTSERVER });
  try {
    for (const seite of ['pos', 'schulung/pos']) {
      const c = await ohneUebungszwang(b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } }));
      await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
      await c.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message));
      await p.addInitScript(() => localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })));
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
      await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(800);
      const n = seite;
      // Reiter so lesen, wie er nach dem Sperren tatsaechlich gezeichnet ist (kein renderCategories() im Test)
      const reiter = () => p.evaluate(() => { const ids = (() => { const alt = state.activeCategory; state.activeCategory = 'Favoriten'; const l = allProductsForCategory().map((x) => x.id); state.activeCategory = alt; return l; })(); const zahl = Number(document.querySelector('#categories button[data-cat="Favoriten"] .category-count')?.textContent); return { ids, zahl }; });
      // Zwei-Spalten-Ansicht ist offen, waehrend gesperrt wird: die Leiste muss sich OHNE eigenes Neuzeichnen aktualisieren
      const leiste = () => p.evaluate(() => [...document.querySelectorAll('.kc-cef-item')].map((x) => x.dataset.id));
      await p.evaluate(async () => {
        document.querySelectorAll('dialog[open]').forEach((d) => d.close());
        state.cart = []; for (let i = 0; i < 8; i++) addConfiguredProduct(PRODUCTS.find((x) => x.id === 'eier'), null);
        state.given = +grossTotal().toFixed(2); await completeSale('cash', { silent: true });
        renderCategories();
        document.body.classList.add('kc-cart-expanded'); window.__kcRenderExpandedProducts();
      });
      const vorher = await reiter(); const leisteVorher = await leiste();
      pr(`${n}: vorher Glühwein rot, Feuerzangenbowle, Eierlikörpunsch in Favoriten`, ['grot', 'feuer', 'eier'].every((id) => vorher.ids.includes(id)), vorher.ids.join(','));
      pr(`${n}: vorher Glühwein rot in der Favoritenleiste`, leisteVorher.includes('grot'), leisteVorher.join(','));
      await p.evaluate(() => KCAusverkauftSammel.setzeStatusMehrere(['grot', 'eier'], true));
      const gesperrt = await reiter(); const leisteGesperrt = await leiste();
      pr(`${n}: Glühwein rot ausverkauft → nicht im Reiter „Favoriten“`, !gesperrt.ids.includes('grot'), gesperrt.ids.join(','));
      pr(`${n}: Feuerzangenbowle (aus Glühwein rot) ebenfalls raus`, !gesperrt.ids.includes('feuer'), gesperrt.ids.join(','));
      pr(`${n}: automatischer Favorit Eierlikörpunsch ausverkauft → raus`, !gesperrt.ids.includes('eier'), gesperrt.ids.join(','));
      pr(`${n}: Glühwein weiß bleibt drin`, gesperrt.ids.includes('gweiss'));
      pr(`${n}: Zähler am Reiter sofort angepasst`, gesperrt.zahl === gesperrt.ids.length && gesperrt.zahl === vorher.zahl - 3, `${vorher.zahl} → ${gesperrt.zahl} / ${gesperrt.ids.length}`);
      pr(`${n}: Favoritenleiste ohne Ausverkauftes`, !leisteGesperrt.some((id) => ['grot', 'feuer', 'eier'].includes(id)) && leisteGesperrt.includes('gweiss'), leisteGesperrt.join(','));
      await p.evaluate(() => document.body.classList.remove('kc-cart-expanded'));
      const inGruppe = await p.evaluate(() => { const g = PRODUCTS.find((x) => x.id === 'grot').category; state.activeCategory = g; renderCategories(); renderProducts(); const kachel = document.querySelector('.product-tile[data-id="grot"]'); return !!kachel && !!kachel.closest('.product-tile-wrap')?.querySelector('.kc-ausverkauft-kreuz'); });
      pr(`${n}: in der eigenen Warengruppe sichtbar mit Kreuz „AUSVERKAUFT“`, inGruppe);
      await p.evaluate(() => KCAusverkauftSammel.setzeStatusMehrere(['grot', 'eier'], false));
      const frei = await reiter();
      pr(`${n}: wieder verfügbar → alle zurück im Reiter, Zähler wie vorher`, ['grot', 'feuer', 'eier'].every((id) => frei.ids.includes(id)) && frei.zahl === vorher.zahl, `${frei.zahl}`);
      pr(`${n}: keine Skriptfehler`, js.length === 0, js.join(' | ').slice(0, 200));
      await c.close();
    }
  } finally { await b.close(); s.close(); }
  console.log(f ? `FEHLER: ${f}` : 'PASS kasse-favoriten-ohne-ausverkauft'); process.exit(f ? 1 : 0);
})();
