/* KC-KASSE-PLUS-ZEICHEN (16.12.2026, Betreiber: „Baue noch in die verdeckten Einstellungen, dass das Pluszeichen von
   den Artikel-Buttons ausgeblendet wird oder wieder an.“)
   Geprüft in Kasse und Schulungskasse:
   - Voreinstellung: Pluszeichen da (wie bisher), Schalter in den geschützten Einstellungen angehakt
   - ausgeschaltet und gespeichert: kein Pluszeichen mehr auf den Kacheln, bleibt nach Neuzeichnen und in localStorage
   - die Varianten bleiben über das Mengenfenster erreichbar; ein Tipp auf die Kachel bucht weiter normal
   - wieder eingeschaltet: genau wie vorher */
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const OHNE_ECHTSERVER = ['--no-proxy-server', '--host-resolver-rules=MAP *.supabase.co 0.0.0.0, MAP *.supabase.com 0.0.0.0, MAP *.workers.dev 0.0.0.0, MAP speed.cloudflare.com 0.0.0.0, MAP api.github.com 0.0.0.0'];
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0; const pr = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const BILD = process.env.BILD || '';
(async () => {
  const PORT = Number(process.env.P || 8993); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: OHNE_ECHTSERVER });
  try {
    for (const seite of ['pos', 'schulung/pos']) {
      const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, deviceScaleFactor: BILD ? 2 : 1 });
      await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
      await c.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message));
      await p.addInitScript(() => localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })));
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
      await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(800);
      await p.addStyleTag({ content: '#fullscreenGate{display:none!important}' });
      const n = seite;
      const zu = () => p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
      const getraenke = async () => { await p.evaluate(() => { state.activeCategory = 'Getränke'; renderCategories(); renderProducts(); }); await p.waitForTimeout(500); };
      const plus = () => p.evaluate(() => ({ plus: document.querySelectorAll('#productGrid .product-variant-button').length, mitVariante: [...document.querySelectorAll('#productGrid .product-tile-wrap')].filter((w) => { const id = w.querySelector('.product-tile')?.dataset.id; const a = productsForSale().find((x) => x.id === id); return a && a.optionGroup; }).length, kacheln: document.querySelectorAll('#productGrid .product-tile-wrap').length }));
      const stelle = async (an) => { await zu(); await p.evaluate((v) => { openSettings(); document.getElementById('showVariantPlusToggle').checked = v; document.getElementById('saveTestSettings').click(); }, an); await p.waitForTimeout(700); await zu(); await getraenke(); };
      await zu(); await getraenke();
      const d = await plus();
      const haken = await p.evaluate(() => { openSettings(); const t = document.getElementById('showVariantPlusToggle'); const r = { da: !!t, an: t && t.checked, text: t ? t.closest('label').textContent.replace(/\s+/g, ' ').trim() : '' }; document.querySelectorAll('dialog[open]').forEach((q) => q.close()); return r; });
      pr(`${n}: Voreinstellung – Pluszeichen auf allen ${d.mitVariante} Artikeln mit Varianten, Schalter in den geschützten Einstellungen angehakt`, d.plus >= 1 && d.plus === d.mitVariante && haken.da && haken.an && /Pluszeichen auf den Artikeln anzeigen/.test(haken.text), JSON.stringify({ d, haken }));
      if (BILD) await p.screenshot({ path: path.join(BILD, `plus_an_${seite.replace('/', '_')}.png`) });

      await stelle(false); const aus = await plus();
      pr(`${n}: ausgeschaltet → kein Pluszeichen mehr, alle ${d.kacheln} Kacheln bleiben`, aus.plus === 0 && aus.kacheln === d.kacheln, JSON.stringify(aus));
      const gemerkt = await p.evaluate((ablage) => { const ls = JSON.parse(localStorage.getItem(ablage)).showVariantPlus; openSettings(); const x = document.getElementById('showVariantPlusToggle').checked; document.querySelectorAll('dialog[open]').forEach((q) => q.close()); return ls + '/' + x; }, (n.startsWith('schulung') ? 'kc_master_schulung_v1' : 'kc_master_v040')); // r186: Schulungskasse speichert in eigener Ablage
      pr(`${n}: Wahl ist gespeichert und steht wieder im Einstellungsfenster`, gemerkt === 'false/false', gemerkt);
      if (BILD) await p.screenshot({ path: path.join(BILD, `plus_aus_${seite.replace('/', '_')}.png`) });
      // Kachel bucht normal, Varianten über das Mengenfenster
      const art = await p.evaluate(() => { state.cart = []; renderCart(); const ids = [...document.querySelectorAll('#productGrid .product-tile')].map((k) => k.dataset.id); const a = productsForSale().find((x) => x.optionGroup && ids.includes(x.id)); return { id: a.id, name: a.name }; });
      await p.click(`#productGrid .product-tile[data-id="${art.id}"]`, { position: { x: 30, y: 120 } }); await p.waitForTimeout(600);
      const nach = await p.evaluate(() => ({ menge: state.cart.reduce((m, x) => m + (Number(x.qty) || 0), 0), fenster: !!window.KCMengenfenster?.offen?.(), variante: (() => { const v = document.querySelector('[data-km="variante"]'); return !!v && !v.hidden; })() }));
      pr(`${n}: Tipp auf die Kachel „${art.name}“ bucht weiter normal`, nach.menge === 1, JSON.stringify(nach));
      pr(`${n}: Varianten bleiben über das Mengenfenster erreichbar`, nach.fenster && nach.variante, JSON.stringify(nach));
      await p.evaluate(() => document.querySelector('[data-km="variante"]').click()); await p.waitForTimeout(400);
      pr(`${n}: … und öffnen dort das Varianten-Fenster`, await p.evaluate(() => !!document.getElementById('optionDialog')?.open));
      await zu(); await p.evaluate(() => { window.KCMengenfenster?.zu?.(); state.cart = []; renderCart(); });

      await stelle(true); const z = await plus();
      pr(`${n}: wieder eingeschaltet → genau wie vorher`, z.plus === d.plus && z.kacheln === d.kacheln && await p.evaluate((ablage) => JSON.parse(localStorage.getItem(ablage)).showVariantPlus, (n.startsWith('schulung') ? 'kc_master_schulung_v1' : 'kc_master_v040')) === true, JSON.stringify(z));
      await p.click('#productGrid .product-variant-button'); await p.waitForTimeout(400);
      pr(`${n}: Pluszeichen öffnet wieder die Varianten`, await p.evaluate(() => !!document.getElementById('optionDialog')?.open));
      pr(`${n}: keine Skriptfehler`, js.length === 0, js.join(' | ').slice(0, 200));
      await c.close();
    }
    for (const d of ['pos', 'schulung/pos']) pr(`${d}: Buildkennung in Seite und Zwischenspeicher`, ['index.html', 'service-worker.js'].every((x) => fs.readFileSync(path.join(W, d, x), 'utf8').includes('app.js?build=0.31.3.6-r187-schulung-sendet-nicht')));
  } finally { await b.close(); s.close(); }
  console.log(f ? `FEHLER: ${f}` : 'PASS kasse-plus-zeichen'); process.exit(f ? 1 : 0);
})();
