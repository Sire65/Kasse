/* KC-KARTOFFELCREME-ALLERGENE (01.12.2026): Beim Druck der Kundenpreisliste fiel auf, dass ein PC-Manager „Kartoffel mit Kartoffelcreme“
 * mit nur „Milch (Spuren)“ veröffentlicht hatte. Siebter Nachtrag: Ei, Milch, Senf -> „enthalten“ (Popp-Etikett), nur hochstufen.
 * Geprüft in Kasse, Schulungskasse, PC-Manager und Schulungs-PC-Manager mit genau diesem alten Gerätestand (alle früheren Nachträge
 * erledigt), ohne Server, Netzsperre. Dazu: Etiketten-Liste des PC-Managers zeigt danach „Eier, Milch, Senf, Schwefeldioxid / Sulfite“. */
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const OHNE_ECHTSERVER = ['--no-proxy-server', '--host-resolver-rules=MAP *.supabase.co 0.0.0.0, MAP *.supabase.com 0.0.0.0, MAP *.workers.dev 0.0.0.0, MAP speed.cloudflare.com 0.0.0.0, MAP api.github.com 0.0.0.0'];
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0; const pr = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
(async () => {
  const PORT = Number(process.env.P || 9005); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: OHNE_ECHTSERVER });
  try {
    for (const [name, url, liste, key, merk] of [['pos', '/pos/index.html', 'PRODUCTS', 'kc_products_v050', 'kc_artikelinfo_wm2026_v7'], ['schulung/pos', '/schulung/pos/index.html', 'PRODUCTS', 'kc_products_v050', 'kc_artikelinfo_wm2026_v7'],
      ['pc-manager', '/pc-manager/index.html', 'articles', 'kcm_articles', 'kcm_artikelinfo_wm2026_v7'], ['schulung/pc-manager', '/schulung/pc-manager/index.html', 'articles', 'kcm_articles', 'kcm_artikelinfo_wm2026_v7']]) {
      const neu = async (init, arg) => {
        const c = await b.newContext({ serviceWorkers: 'block' });
        await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
        await c.routeWebSocket(/.*/, (ws) => ws.close());
        const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message));
        await p.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
        if (init) await p.addInitScript(init, arg);
        await p.goto(`http://127.0.0.1:${PORT}${url}`); await p.waitForTimeout(3000);
        return { c, p, js };
      };
      let g = await neu(null);
      const speicher = await g.p.evaluate(() => JSON.stringify(Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)]))));
      await g.c.close();
      g = await neu(([alt, key, merk]) => { if (sessionStorage.getItem('v')) return; sessionStorage.setItem('v', '1');
        const sp = JSON.parse(alt); for (const [k, v] of Object.entries(sp)) localStorage.setItem(k, v);
        const L = JSON.parse(sp[key]); for (const a of L) if (a.id === 'knirpsecreme') a.info = { ...(a.info || {}), allergens: { ...((a.info || {}).allergens || {}), milk: 'traces', eggs: 'not-contained', mustard: 'not-contained', sulphites: 'contained' } };
        localStorage.setItem(key, JSON.stringify(L)); localStorage.removeItem(merk); }, [speicher, key, merk]);
      const r = await g.p.evaluate((l) => { const a = eval(l).find((x) => x.id === 'knirpsecreme'); const al = a.info.allergens;
        const et = window.KCEtikettenStand?.artikelListe ? (window.KCEtikettenStand.artikelListe(eval(l)).find((x) => x.id === 'knirpsecreme') || {}).allergene : null;
        return { al, et, gluten: al.gluten }; }, liste);
      pr(`${name}: alter Stand „nur Milch (Spuren)“ -> Ei, Milch, Senf, Sulfite enthalten`, ['eggs', 'milk', 'mustard', 'sulphites'].every((k) => r.al[k] === 'contained'), JSON.stringify(r.al));
      pr(`${name}: übrige Angaben unverändert (Gluten nicht enthalten)`, r.gluten === 'not-contained');
      if (r.et !== null) pr(`${name}: Etiketten-Liste „Eier, Milch, Senf, Schwefeldioxid / Sulfite“`, /Eier/.test(r.et) && /Milch(?! \(Spuren)/.test(r.et) && /Senf/.test(r.et) && /Sulfite/.test(r.et), r.et);
      pr(`${name}: keine Skriptfehler`, !g.js.filter((x) => !/Failed to fetch|Load failed|net::ERR|access control/.test(x)).length, g.js.join('|').slice(0, 200));
      await g.c.close();
    }
  } catch (e) { console.log('ABBRUCH:', e && e.stack || e); f++; }
  await b.close(); s.close(); console.log(f ? `\n${f} FEHLER` : '\nAlles OK'); process.exit(f ? 1 : 0);
})();
