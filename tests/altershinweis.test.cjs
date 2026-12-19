/* r132 KC-ALTERSHINWEIS – Alkohol dezent, aber sichtbar:
   - Altersfreigabe je Artikel (0/16/18), im PC-Manager einstellbar; Standard: Glühwein 16, Feuerzangenbowle, Eierlikörpunsch, Schuss 18
   - Kasse: neben GESAMT ruhig grau „16+“; beim ersten 18er im Bon pulsiert „18+ Ausweis?“ kurz und bleibt dann ruhig
   - Kacheln mit kleiner Ecke 16/18; Kombi und Schuss zählen mit; ein im PC-Manager auf „ohne“ gestellter Artikel zeigt nichts
   Aufruf: node tests/altershinweis.test.cjs   (BILD=pfad.png speichert ein Bildschirmfoto der Kasse) */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..'), lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
for (const d of ['pos', 'schulung/pos']) {
  pr(`${d}: Hinweisfeld neben GESAMT`, lies(d + "/index.html").includes(`</span><em id="kcAlterHinweis" class="kc-alter" hidden></em>`));
  pr(`${d}: Puls kurz (3×) und abschaltbar bei „weniger Bewegung“`, /kc-alter-18\.puls\{animation:kc-alter-puls \.8s ease-in-out 3\}/.test(lies(d + '/styles.css')) && /prefers-reduced-motion:reduce\)\{\.kc-alter-18\.puls\{animation:none\}/.test(lies(d + '/styles.css')));
}
for (const d of ['pc-manager', 'schulung/pc-manager']) pr(`${d}: Feld „Altersfreigabe“ im Artikelstamm`, /id="aAge"/.test(lies(d + '/index.html')) && lies(d + '/app.js').includes('ageLimit:el("aAge")'));
let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browserteil übersprungen'); }
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
(async () => {
  if (pw) {
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
    const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
    try {
      for (const seite of ['pos', 'schulung/pos']) {
        const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } });
        await c.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
        await c.routeWebSocket(/.*/, (ws) => ws.close());
        const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
        await p.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
        await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
        await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(800);
        const r = await p.evaluate(async () => {
          document.querySelectorAll('dialog[open]').forEach((d) => d.close());
          const P = (id) => PRODUCTS.find((x) => x.id === id), h = () => { const e = el('kcAlterHinweis'); return { an: !e.hidden, text: e.textContent, klasse: e.className }; };
          const kombiP = (typeof activePackageProducts === 'function' ? activePackageProducts() : []).find((x) => x.id === 'PKG-GK-GR') || (() => { const k = (typeof PACKAGES !== 'undefined' ? PACKAGES : []).find((x) => x.id === 'PKG-GK-GR'); return k ? { ...k, isPackage: true } : null; })();
          const out = {};
          state.cart = []; renderCart(); out.leer = h();
          addConfiguredProduct(P('gruenkohl'), null); out.speise = h();
          addConfiguredProduct(P('grot'), null); out.wein = h();
          addConfiguredProduct(P('feuer'), null); out.schnaps = h();
          const bonA = kcAlterPulsBon; addConfiguredProduct(P('feuer'), null); out.zweiterSchnaps = { ...h(), gleicherBon: kcAlterPulsBon === bonA };
          state.cart = []; renderCart(); out.nachLeeren = h();
          addConfiguredProduct(P('grot'), (OPTIONS.shot?.choices || []).find((o) => o.id === 'rum') || null); out.schuss = h();
          state.cart = []; renderCart();
          if (kombiP) { addConfiguredProduct(kombiP, null); out.kombi = h(); }
          state.cart = []; renderCart();
          renderProducts(); await new Promise((x) => setTimeout(x, 200));
          const ecke = (id) => { const t = document.querySelector(`.product-tile[data-id="${id}"] .kc-alter-ecke`); return t ? t.textContent : ''; };
          out.ecken = { grot: ecke('grot'), feuer: ecke('feuer'), eier: ecke('eier'), gruenkohl: ecke('gruenkohl'), apfel: ecke('apfel') };
          // im PC-Manager auf „ohne“ gestellt: gilt
          P('grot').ageLimit = 0; addConfiguredProduct(P('grot'), null); out.ohneGestellt = h(); state.cart = []; renderCart(); delete P('grot').ageLimit;
          return out;
        });
        pr(`${seite}: leerer Bon / nur Speise: kein Hinweis`, !r.leer.an && !r.speise.an);
        pr(`${seite}: Glühwein → ruhig grau „16+“, kein Puls`, r.wein.an && r.wein.text === '16+' && /kc-alter-16/.test(r.wein.klasse) && !/puls/.test(r.wein.klasse), JSON.stringify(r.wein));
        pr(`${seite}: erste Feuerzangenbowle → „18+ Ausweis?“ pulsiert`, r.schnaps.an && r.schnaps.text === '18+ Ausweis?' && /kc-alter-18/.test(r.schnaps.klasse) && /puls/.test(r.schnaps.klasse), JSON.stringify(r.schnaps));
        pr(`${seite}: zweiter 18er im selben Bon startet keinen neuen Puls`, r.zweiterSchnaps.gleicherBon && r.zweiterSchnaps.text === '18+ Ausweis?');
        pr(`${seite}: Bon geleert → Hinweis weg`, !r.nachLeeren.an);
        pr(`${seite}: Glühwein mit Schuss Rum → 18+`, r.schuss.text === '18+ Ausweis?', JSON.stringify(r.schuss));
        pr(`${seite}: Kombi Grünkohl + Glühwein → 16+`, r.kombi && r.kombi.text === '16+', JSON.stringify(r.kombi));
        pr(`${seite}: Kachel-Ecken 16/18, Speise und alkoholfrei ohne`, r.ecken.grot === '16' && r.ecken.feuer === '18' && r.ecken.eier === '18' && !r.ecken.gruenkohl && !r.ecken.apfel, JSON.stringify(r.ecken));
        pr(`${seite}: im PC-Manager auf „ohne“ gestellt → kein Hinweis`, !r.ohneGestellt.an);
        if (process.env.BILD && seite === 'pos') {
          await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); state.cart = []; addConfiguredProduct(PRODUCTS.find((x) => x.id === 'gruenkohl'), null); addConfiguredProduct(PRODUCTS.find((x) => x.id === 'feuer'), null); el('kcAlterHinweis').classList.remove('puls'); });
          await p.screenshot({ path: process.env.BILD });
        }
        pr(`${seite}: keine Skriptfehler`, !js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR/.test(x)).length, js.join(' | ').slice(0, 200));
        await c.close();
      }
      // PC-Manager: Feld laden und speichern
      const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1400, height: 900 } });
      await c.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
      await c.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
      await p.goto(`http://127.0.0.1:${PORT}/pc-manager/index.html`); await p.waitForTimeout(3000);
      const m = await p.evaluate(() => {
        const i = articles.findIndex((a) => a.id === 'grot'), j = articles.findIndex((a) => a.id === 'gruenkohl'), k = articles.findIndex((a) => a.id === 'feuer');
        loadArticle(i); const grot = el('aAge').value; loadArticle(k); const feuer = el('aAge').value; loadArticle(j); const kohl = el('aAge').value;
        return { grot, feuer, kohl };
      });
      pr('PC-Manager: Altersfreigabe geladen (Glühwein 16, Feuerzangenbowle 18, Grünkohl ohne)', m.grot === '16' && m.feuer === '18' && m.kohl === '0', JSON.stringify(m));
      pr('PC-Manager: keine Skriptfehler', !js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR/.test(x)).length, js.join(' | ').slice(0, 200));
      await c.close();
    } finally { await b.close(); server.close(); }
  }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
