/* KC-BECHER-FOTO (01.12.2026, Betreiber: „wenn ich das Etikett für den Außer-Haus-Becher ausdrucke, ist der Becher nicht als Foto drauf“):
 * PC-Manager und Schulungs-PC-Manager: Becher ohne Bild bekommt assets/becher_ausserhaus.jpg; beim Veröffentlichen hat der Becher immer ein
 * druckbares Foto (auch wenn ein eigenes data:-Foto hinterlegt ist). Die Bilddatei liegt in pos/assets und pc-manager/assets. Ohne Server, Netzsperre. */
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const OHNE_ECHTSERVER = ['--no-proxy-server', '--host-resolver-rules=MAP *.supabase.co 0.0.0.0, MAP *.supabase.com 0.0.0.0, MAP *.workers.dev 0.0.0.0, MAP speed.cloudflare.com 0.0.0.0, MAP api.github.com 0.0.0.0'];
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0; const pr = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
for (const d of ['pos/assets/becher_ausserhaus.jpg', 'pc-manager/assets/becher_ausserhaus.jpg', 'schulung/pc-manager/assets/becher_ausserhaus.jpg']) pr(`Bilddatei ${d} vorhanden`, fs.existsSync(path.join(W, d)) && fs.statSync(path.join(W, d)).size > 5000);
(async () => {
  const PORT = Number(process.env.P || 9009); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: OHNE_ECHTSERVER });
  try {
    for (const seite of ['pc-manager', 'schulung/pc-manager']) {
      for (const [fall, bild] of [['ohne Bild', ''], ['eigenes data:-Foto', 'data:image/jpeg;base64,AAAA']]) {
        const c = await b.newContext({ serviceWorkers: 'block' });
        await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
        await c.routeWebSocket(/.*/, (ws) => ws.close());
        const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message));
        // erster Start: Grundstand anlegen lassen, dann Becher wie beim Betreiber (Nummer 04002, Sonstiges, ohne Bild) eintragen und neu starten
        await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
        await p.evaluate((bild) => { const L = JSON.parse(localStorage.getItem('kcm_articles')); const alt = L.find((a) => a.id === 'becher');
          const becher = { ...(alt || {}), id: 'becher', name: 'Außer-Haus-Becher', category: 'Sonstiges', price: 1, barcode: '04002', active: true, image: bild };
          localStorage.setItem('kcm_articles', JSON.stringify([...L.filter((a) => a.id !== 'becher'), becher])); }, bild);
        await p.reload(); await p.waitForTimeout(2500);
        const r = await p.evaluate(() => { const a = articles.find((x) => x.id === 'becher'); const e = (window.KCEtikettenStand.artikelListe(articles).find((x) => x.id === 'becher') || {}); return { image: a.image, bild: e.bild }; });
        pr(`${seite} (${fall}): Etikett hat das Becher-Foto`, r.bild === 'pos/assets/becher_ausserhaus.jpg', JSON.stringify(r).slice(0, 120));
        if (!bild) pr(`${seite} (${fall}): Artikel bekommt das Foto auch in der Kasse`, r.image === 'assets/becher_ausserhaus.jpg');
        if (bild) pr(`${seite} (${fall}): eigenes Foto bleibt in der Kasse unverändert`, r.image === bild);
        pr(`${seite} (${fall}): keine Skriptfehler`, !js.filter((x) => !/Failed to fetch|Load failed|net::ERR|access control/.test(x)).length, js.join('|').slice(0, 160));
        await c.close();
      }
    }
  } catch (e) { console.log('ABBRUCH:', e && e.stack || e); f++; }
  await b.close(); s.close(); console.log(f ? `\n${f} FEHLER` : '\nAlles OK'); process.exit(f ? 1 : 0);
})();
