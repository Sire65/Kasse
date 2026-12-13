/* KC-KASSE-SCROLL-STABIL (06.12.2026, Wunsch Hansi): „In den Warengruppen liegen die Artikelkacheln. Wenn ich weit nach unten
   scrolle und einen Artikel antippe, springt es wieder ganz nach oben. Ich will aber unten noch was buchen.“
   Geprüft in Kasse UND Schulung, mehrere Tablet-Ansichten, Finger und Maus:
   1) Ganz unten eine Kachel antippen → Artikel im Warenkorb, Scrollposition unverändert.
   2) Zehnmal schnell hintereinander tippen → Position bleibt, Menge stimmt.
   3) Halb gescrollt tippen → Position bleibt (nicht nach oben, nicht ans Ende).
   4) Neuaufbau im Hintergrund (Ausverkauft/Stammdaten → renderProducts) → Position bleibt.
   5) Variantenfenster öffnen → Position bleibt.
   6) Warengruppe wechseln → Liste beginnt bewusst oben.
   Aufruf: node tests/kasse-scroll-stabil.test.cjs */
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0]).replace(/^\/Kasse/, '')); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0; const pr = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const read = (x) => fs.readFileSync(path.join(W, x), 'utf8');
const ANSICHTEN = process.env.NUR ? [[1024, 768]] : [[1024, 768], [768, 1024], [1180, 820], [962, 601]];
const TOL = 2;

// --- statisch: Build-Kennung atomar in Seite und Zwischenspeicher, Korrektur in beiden Kassen
for (const d of ['pos', 'schulung/pos']) {
  pr(`${d}: app.js?build=0.31.3.6-r100-favoriten-ohne-ausverkauft in Seite und Zwischenspeicher`,
    read(d + '/index.html').includes("'app.js?build=0.31.3.6-r100-favoriten-ohne-ausverkauft'") && read(d + '/service-worker.js').includes('"./app.js?build=0.31.3.6-r100-favoriten-ohne-ausverkauft"'));
  pr(`${d}: Scroll-Korrektur in renderProducts`, /function artikelSichtSchluessel\(\)/.test(read(d + '/app.js')) && read(d + '/app.js').includes('grid.scrollTop=sichtJetzt===sichtVorher?scrollVorher:0;'));
}

async function oeffnen(b, seite, w, h, touch) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', hasTouch: !!touch });
  const p = await ctx.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message));
  await p.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
  await p.goto(`http://127.0.0.1:${PORT}/Kasse/${seite}/index.html`); await p.waitForTimeout(3500);
  await p.evaluate(() => { const g = document.getElementById('fullscreenGate'); if (g) g.hidden = true; document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    [...document.querySelectorAll('body *')].filter((e) => /Startklar-Prüfung öffnen/.test(e.textContent) && getComputedStyle(e).position === 'fixed').forEach((e) => { e.style.display = 'none'; }); });
  return { ctx, p, js };
}
// Warengruppe mit der längsten Scrollstrecke wählen (über die echten Gruppenknöpfe)
async function laengsteGruppe(p) {
  const kats = await p.evaluate(() => [...document.querySelectorAll('#categories button[data-cat]')].map((b) => b.dataset.cat));
  let best = null, max = 0;
  for (const k of kats) {
    await p.evaluate((k) => document.querySelector(`#categories button[data-cat="${CSS.escape(k)}"]`).click(), k); await p.waitForTimeout(250);
    const weg = await p.evaluate(() => { const g = document.getElementById('productGrid'); return g.scrollHeight - g.clientHeight; });
    if (weg > max) { max = weg; best = k; }
  }
  if (best) { await p.evaluate((k) => document.querySelector(`#categories button[data-cat="${CSS.escape(k)}"]`).click(), best); await p.waitForTimeout(300); }
  return { best, max, kats };
}
const st = (p) => p.evaluate(() => document.getElementById('productGrid').scrollTop);
const setzen = (p, wert) => p.evaluate((v) => { const g = document.getElementById('productGrid'); g.scrollTop = v === 'ende' ? g.scrollHeight : v; return g.scrollTop; }, wert);
// sichtbare, vollständig in der Fläche liegende Kachel (unterste bzw. mittlere) – ohne Freie Zahlung und ohne Ausverkauft
const kachel = (p, wo, mitVariante = false) => p.evaluate(([wo, mitVariante]) => {
  const g = document.getElementById('productGrid').getBoundingClientRect();
  const v = [...document.querySelectorAll('#productGrid .product-tile-wrap')].filter((w) => { const r = w.getBoundingClientRect();
    const id = w.querySelector('.product-tile')?.dataset.id; const pp = productsForSale().find((x) => x.id === id);
    return r.top >= g.top - 0.5 && r.bottom <= g.bottom + 0.5 && pp && !pp.isFreieZahlung && !w.classList.contains('kc-ausverkauft-markiert') && (!mitVariante || w.querySelector('.product-variant-button')); });
  if (!v.length) return null;
  const w = wo === 'unten' ? v[v.length - 1] : v[Math.floor(v.length / 2)];
  const el = mitVariante ? w.querySelector('.product-variant-button') : w.querySelector('.product-tile'); const r = el.getBoundingClientRect();
  return { id: w.querySelector('.product-tile').dataset.id, x: r.left + r.width / 2, y: r.top + r.height / 2 };
}, [wo, mitVariante]);
const menge = (p, id) => p.evaluate((id) => state.cart.filter((c) => c.id === id).reduce((a, c) => a + c.qty, 0), id);
const tippen = (p, touch, t) => touch ? p.touchscreen.tap(t.x, t.y) : p.mouse.click(t.x, t.y);

const PORT = Number(process.env.P || 8981);
(async () => {
  await new Promise((r) => s.listen(PORT, r)); const b = await pw.chromium.launch();
  try {
    for (const seite of ['pos', 'schulung/pos']) for (const [w, h] of ANSICHTEN) for (const touch of [true, false]) {
      const wie = `${seite} ${w}x${h} ${touch ? 'Finger' : 'Maus'}`;
      const { ctx, p, js } = await oeffnen(b, seite, w, h, touch);
      // Die Schulung zeigt auf Touch-Geräten im Hochformat absichtlich „Bitte drehen“ über allem – dort wird nicht gebucht.
      if (await p.evaluate(() => { const o = document.querySelector('.kc-rotate-overlay'); return !!o && getComputedStyle(o).display !== 'none' && o.getBoundingClientRect().height > 0; })) {
        pr(`${wie}: Drehhinweis aktiv (gewolltes Verhalten) – Buchen im Hochformat nicht vorgesehen`, true); await ctx.close(); continue; }
      const g = await laengsteGruppe(p);
      if (g.max < 40) { pr(`${wie}: keine Warengruppe scrollt – Ansicht ohne Scrollen, nichts zu prüfen`, true, JSON.stringify(g)); await ctx.close(); continue; }
      await p.evaluate(() => { state.cart = []; renderCart(); });

      // 1) ganz unten tippen
      const vor = await setzen(p, 'ende'); await p.waitForTimeout(200);
      let t = await kachel(p, 'unten');
      await tippen(p, touch, t); await p.waitForTimeout(500);
      let nach = await st(p);
      pr(`${wie} [${g.best}]: unten getippt → Artikel gebucht, bleibt unten (${vor} → ${nach})`, (await menge(p, t.id)) === 1 && Math.abs(nach - vor) <= TOL && vor > 0);

      // 2) zehnmal schnell
      for (let i = 0; i < 10; i++) { await tippen(p, touch, t); await p.waitForTimeout(60); }
      await p.waitForTimeout(500); nach = await st(p);
      pr(`${wie}: 10× schnell getippt → Menge 11, Position bleibt (${vor} → ${nach})`, (await menge(p, t.id)) === 11 && Math.abs(nach - vor) <= TOL);

      // 3) halb gescrollt
      const mitte = await setzen(p, Math.round(g.max / 2)); await p.waitForTimeout(200);
      t = await kachel(p, 'mitte');
      const m0 = await menge(p, t.id); await tippen(p, touch, t); await p.waitForTimeout(500); nach = await st(p);
      pr(`${wie}: halb gescrollt getippt → Position bleibt (${mitte} → ${nach})`, (await menge(p, t.id)) === m0 + 1 && Math.abs(nach - mitte) <= TOL);

      // 4) Neuaufbau im Hintergrund (wie Ausverkauft / neue Stammdaten)
      await setzen(p, 'ende'); await p.waitForTimeout(150); const v4 = await st(p);
      await p.evaluate(() => { renderProducts(); renderProducts(); }); await p.waitForTimeout(400); nach = await st(p);
      pr(`${wie}: Neuaufbau im Hintergrund → Position bleibt (${v4} → ${nach})`, Math.abs(nach - v4) <= TOL);

      // 5) Varianten (openProductVariants baut die Kacheln ebenfalls neu auf, um die Kachel zu markieren)
      const vid = await p.evaluate(() => (productsForSale().find((x) => x.optionGroup && OPTIONS[x.optionGroup]) || {}).id || null);
      if (vid) {
        await setzen(p, 'ende'); await p.waitForTimeout(150); const v5 = await st(p);
        await p.evaluate((id) => openProductVariants(id), vid); await p.waitForTimeout(400);
        const offen = await p.evaluate(() => document.getElementById('optionDialog').open);
        await p.evaluate(() => document.getElementById('optionDialog').close()); await p.waitForTimeout(200); nach = await st(p);
        pr(`${wie}: Variantenfenster (${vid}) → Fenster offen, Position bleibt (${v5} → ${nach})`, offen && Math.abs(nach - v5) <= TOL);
      } else console.log(`  --    ${wie}: kein Artikel mit Varianten im Verkauf – Varianten-Prüfung entfällt hier`);

      // 6) Gruppenwechsel → oben
      await setzen(p, 'ende');
      const andere = g.kats.find((k) => k !== g.best);
      await p.evaluate((k) => document.querySelector(`#categories button[data-cat="${CSS.escape(k)}"]`).click(), andere); await p.waitForTimeout(300);
      await p.evaluate((k) => document.querySelector(`#categories button[data-cat="${CSS.escape(k)}"]`).click(), g.best); await p.waitForTimeout(300);
      pr(`${wie}: Warengruppe gewechselt → Liste beginnt oben`, (await st(p)) === 0);

      pr(`${wie}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | '));
      await ctx.close();
    }
  } catch (e) { pr('Testlauf', false, e.stack); }
  await b.close(); s.close();
  console.log(f ? `\n${f} FEHLER` : '\nAlle Prüfungen bestanden'); process.exit(f ? 1 : 0);
})();
