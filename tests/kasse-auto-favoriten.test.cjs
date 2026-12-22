/* KC-KASSE-AUTO-FAVORITEN (13.12.2026, Betreiber: „Der Eierpunsch ist laut Verkaufstafel der meistverkaufte Artikel. Warum ist
   der nicht in Favoriten?“ - „Ja, bau die automatischen Favoriten ein“). Geprüft in Kasse und Schulungskasse (Netzsperre):
   - vorher nicht in Favoriten: Eierlikörpunsch (kein fester Favorit, kein Haken im PC-Manager)
   - nach Verkäufen ist er unter den automatischen Favoriten → steht im Reiter „Favoriten“, Zähler passt zur Liste
   - feste Favoriten (Glühwein rot …) bleiben drin
   - Glasrückgabe, oft verkauft, kommt NICHT in den Reiter (Pfand hat seinen eigenen Reiter)
   - Einstellung „Automatische Favoriten“ aus → nur feste und angehakte Favoriten */
const { ohneUebungszwang } = require('./hilfe-kasse-browser.cjs');   // r167: Schulungskasse bucht sonst nur Übungsbons
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const OHNE_ECHTSERVER = ['--no-proxy-server', '--host-resolver-rules=MAP *.supabase.co 0.0.0.0, MAP *.supabase.com 0.0.0.0, MAP *.workers.dev 0.0.0.0, MAP speed.cloudflare.com 0.0.0.0, MAP api.github.com 0.0.0.0'];
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0; const pr = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
(async () => {
  const PORT = Number(process.env.P || 8996); await new Promise((r) => s.listen(PORT, r));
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
      const reiter = () => p.evaluate(() => { state.activeCategory = 'Favoriten'; renderCategories(); const ids = allProductsForCategory().map((x) => x.id); const zahl = Number(document.querySelector('#categories button[data-cat="Favoriten"] .category-count')?.textContent); return { ids, zahl }; });
      const vorher = await reiter();
      pr(`${n}: vorher Eierlikörpunsch nicht in Favoriten`, !vorher.ids.includes('eier'), vorher.ids.join(','));
      await p.evaluate(async () => {
        document.querySelectorAll('dialog[open]').forEach((d) => d.close());
        const verkaufe = async (id, k) => { state.cart = []; for (let i = 0; i < k; i++) addConfiguredProduct(PRODUCTS.find((x) => x.id === id), null); state.given = +grossTotal().toFixed(2) > 0 ? +grossTotal().toFixed(2) : 0; await completeSale('cash', { silent: true }); };
        await verkaufe('eier', 8); await verkaufe('glasminus', 12);
      });
      const nachher = await reiter();
      pr(`${n}: Eierlikörpunsch ist automatischer Favorit`, await p.evaluate(() => autoFavoriteIds().includes('eier')), await p.evaluate(() => autoFavoriteIds().join(',')));
      pr(`${n}: … und steht jetzt im Reiter „Favoriten“`, nachher.ids.includes('eier'), nachher.ids.join(','));
      pr(`${n}: feste Favoriten bleiben (Glühwein rot)`, nachher.ids.includes('grot'));
      pr(`${n}: Glasrückgabe trotz vieler Verkäufe nicht im Reiter`, !nachher.ids.includes('glasminus') && await p.evaluate(() => autoFavoriteIds().includes('glasminus')), nachher.ids.join(','));
      pr(`${n}: Zähler am Reiter = Anzahl in der Liste`, nachher.zahl === nachher.ids.length, `${nachher.zahl} / ${nachher.ids.length}`);
      await p.evaluate(() => { state.master.autoFavorites = false; });
      const aus = await reiter();
      pr(`${n}: Einstellung aus → Eierlikörpunsch nicht mehr im Reiter`, !aus.ids.includes('eier') && aus.ids.includes('grot'), aus.ids.join(','));
      pr(`${n}: keine Skriptfehler`, js.length === 0, js.join(' | ').slice(0, 200));
      await c.close();
    }
  } finally { await b.close(); s.close(); }
  console.log(f ? `FEHLER: ${f}` : 'PASS kasse-auto-favoriten'); process.exit(f ? 1 : 0);
})();
