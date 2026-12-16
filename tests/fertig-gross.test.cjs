/* KC-KASSE-FERTIG-GROSS (06.12.2026, Wunsch Hansi): Nach BAR wird AUF KONTO zum grünen Spezialknopf „🍽️ FERTIGMACHEN“, pulsiert kurz und
   öffnet ein großes Fenster (links Getränke, rechts Speisen, Kombis einzeln, scrollt bei vielen Artikeln, unten „✓ AUSGEGEBEN“).
   Danach – oder sobald der nächste Artikel getippt wird – ist der Knopf wieder AUF KONTO. Tippsperre beim Wechsel.
   Großes Fenster automatisch nach BAR: Schalter unter MEHR, Standard aus. Abhaken im großen Fenster: vorbereitet, nicht aktiv.
   Kasse und Schulung, Finger und Maus. Aufruf: node tests/fertig-gross.test.cjs */
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0]).replace(/^\/Kasse/, '')); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0; const pr = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const read = (x) => fs.readFileSync(path.join(W, x), 'utf8');
const ANSICHTEN = process.env.NUR ? [[1024, 768]] : process.env.ALLE ? [[1024, 768], [1280, 800], [962, 601]] : [[1024, 768], [962, 601]]; // ALLE=1 auch 1280x800 (Knopfgröße dort per Hand geprüft)

for (const d of ['pos', 'schulung/pos']) {
  pr(`${d}: kc-fertigmachen.js?build=1.3.0 in Seite und Zwischenspeicher`, read(d + '/index.html').includes("'kc-fertigmachen.js?build=1.3.0'") && read(d + '/service-worker.js').includes('"./kc-fertigmachen.js?build=1.3.0"'));
}
pr('Schulungs-Kopie identisch', read('pos/kc-fertigmachen.js') === read('schulung/pos/kc-fertigmachen.js'));
pr('Abhaken im großen Fenster vorbereitet, aber nicht aktiv', /var HAEKCHEN_GROSS = false;/.test(read('pos/kc-fertigmachen.js')));

async function oeffnen(b, seite, w, h, touch) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', hasTouch: !!touch });
  const p = await ctx.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message));
  await p.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
  await p.goto(`http://127.0.0.1:${PORT}/Kasse/${seite}/index.html`); await p.waitForTimeout(3500);
  await p.evaluate(() => { const g = document.getElementById('fullscreenGate'); if (g) g.hidden = true; document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    ['kcStartupSummary', 'kcPinLockOverlay', 'kcStartkarteOverlay'].forEach((id) => { const e = document.getElementById(id); if (e) e.style.display = 'none'; });
    [...document.querySelectorAll('body *')].filter((e) => /Startklar-Prüfung öffnen/.test(e.textContent) && getComputedStyle(e).position === 'fixed').forEach((e) => { e.style.display = 'none'; }); });
  return { ctx, p, js };
}
const PORT = Number(process.env.P || 8985);
const knopf = (p) => p.evaluate(() => { const k = document.getElementById('accountChargeBtn'), r = k.getBoundingClientRect(), cs = getComputedStyle(k);
  return { modus: k.classList.contains('kc-fertig-taste'), puls: k.classList.contains('kc-fertig-puls'), text: (getComputedStyle(k, '::before').content + ' ' + getComputedStyle(k, '::after').content).replace(/"/g, ''),
    bg: cs.backgroundColor, w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.left), y: Math.round(r.top), cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; });
const fenster = (p) => p.evaluate(() => { const g = document.getElementById('kcFertigGross'); if (!g || g.hidden) return null;
  const sp = (sel) => [...g.querySelectorAll(sel + ' .kc-fg-pos')].map((e) => e.textContent.replace(/\s+/g, ' ').trim());
  const k = g.querySelector('.kc-fg-kasten').getBoundingClientRect(), li = g.querySelector('.kc-fg-getraenke'), re = g.querySelector('.kc-fg-speisen');
  return { links: sp('.kc-fg-getraenke'), rechts: sp('.kc-fg-speisen'), kopf: g.querySelector('.kc-fg-kopf').textContent, haken: g.querySelectorAll('[data-fg="pos"], .kc-fertig-haken').length,
    flaeche: (k.width * k.height) / (innerWidth * innerHeight), drin: k.left >= 0 && k.top >= 0 && k.right <= innerWidth + 0.5 && k.bottom <= innerHeight + 0.5,
    scrollt: [li, re].some((e) => e.scrollHeight > e.clientHeight + 2), aus: !!g.querySelector('[data-fg="aus"]') }; });
const tippen = async (p, touch, x, y) => { if (touch) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y); };
const kontoOffen = (p) => p.evaluate(() => document.getElementById('accountChargeDialog').open);
// Ein Getränk, eine Speise und eine Kombi (Getränk + Speise) in den Warenkorb – aus den Stammdaten, ohne feste Artikel
const fuellen = (p, viele) => p.evaluate((viele) => {
  state.cart = []; renderCart();
  const kauf = productsForSale().filter((x) => x.price > 0 && !x.isFreieZahlung);
  const gr = (x) => (GROUPS.find((g) => g.name === x.category) || {}).id;
  const g = kauf.filter((x) => gr(x) === 'WG01'), sp = kauf.filter((x) => gr(x) === 'WG02'), kombi = kauf.filter((x) => x.isPackage);
  const nimm = (liste, n) => liste.slice(0, n).forEach((x) => addConfiguredProduct(x, null));
  nimm(g, viele ? g.length : 1); nimm(sp, viele ? sp.length : 1); nimm(kombi, 1); renderCart();
  const k = kombi[0]; return { getraenk: g[0] && g[0].name, speise: sp[0] && sp[0].name, kombi: k ? k.name : null,
    teile: k ? (k.componentIds || []).map((id) => { const c = PRODUCTS.find((x) => x.id === id); return { n: c.name, s: gr(c) }; }) : [] };
}, viele);

(async () => {
  await new Promise((r) => s.listen(PORT, r)); const b = await pw.chromium.launch();
  try {
    for (const seite of ['pos', 'schulung/pos']) for (const [w, h] of ANSICHTEN) for (const touch of [true, false]) {
      const wie = `${seite} ${w}x${h} ${touch ? 'Finger' : 'Maus'}`;
      const { ctx, p, js } = await oeffnen(b, seite, w, h, touch);
      if (await p.evaluate(() => { const o = document.querySelector('.kc-rotate-overlay'); return !!o && getComputedStyle(o).display !== 'none' && o.getBoundingClientRect().height > 0; })) {
        pr(`${wie}: Drehhinweis aktiv – nicht prüfbar`, true); await ctx.close(); continue; }
      const k0 = await knopf(p);
      pr(`${wie}: vorher normaler Knopf AUF KONTO`, !k0.modus, JSON.stringify(k0));
      const art = await fuellen(p, false);
      // BAR wirklich antippen
      const bar = await p.evaluate(() => { const r = document.getElementById('payBtn').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      await tippen(p, touch, bar.x, bar.y); await p.waitForTimeout(700);
      await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
      const k1 = await knopf(p);
      pr(`${wie}: nach BAR grüner Spezialknopf „FERTIGMACHEN · n Artikel“, pulsiert`, k1.modus && k1.puls && /FERTIGMACHEN/.test(k1.text) && /Artikel/.test(k1.text) && k1.bg === 'rgb(46, 125, 79)', JSON.stringify(k1));
      pr(`${wie}: Knopf bleibt gleich groß und am selben Platz`, k1.w === k0.w && k1.h === k0.h && k1.x === k0.x && k1.y === k0.y, `${k0.w}x${k0.h}@${k0.x},${k0.y} → ${k1.w}x${k1.h}@${k1.x},${k1.y}`);
      pr(`${wie}: großes Fenster öffnet NICHT von selbst (Standard aus)`, !(await fenster(p)));
      // Ende des Pulsierens (3 s Wartezeit) nur einmal je Kasse prüfen – hält den CI-Lauf kurz
      if (w === ANSICHTEN[0][0] && touch) { await p.waitForTimeout(3200); pr(`${wie}: Pulsieren endet nach etwa 3 s`, !(await knopf(p)).puls); } else await p.waitForTimeout(450);
      await tippen(p, touch, k1.cx, k1.cy); await p.waitForTimeout(300);
      let fe = await fenster(p);
      pr(`${wie}: Spezialknopf öffnet großes Fenster (kein Konto-Dialog)`, !!fe && !(await kontoOffen(p)), JSON.stringify(fe));
      if (fe) {
        pr(`${wie}: fast ganzer Bildschirm, ganz sichtbar`, fe.flaeche > 0.8 && fe.drin, String(fe.flaeche));
        pr(`${wie}: Getränk links, Speise rechts`, fe.links.some((t) => t.includes(art.getraenk)) && fe.rechts.some((t) => t.includes(art.speise)), JSON.stringify([fe.links, fe.rechts]));
        if (!art.kombi) console.log(`  --    ${wie}: keine Kombi im Verkauf – Kombi-Prüfung entfällt`);
        if (art.kombi) pr(`${wie}: Kombi „${art.kombi}“ einzeln aufgelistet (Teile in ihren Spalten)`, art.teile.every((t) => (t.s === 'WG01' ? fe.links : fe.rechts).some((x) => x.includes(t.n))) && ![...fe.links, ...fe.rechts].some((x) => x.includes(art.kombi)), JSON.stringify(art.teile));
        pr(`${wie}: keine Abhak-Kästchen (vorbereitet, nicht aktiv)`, fe.haken === 0);
      }
      // AUSGEGEBEN
      await p.evaluate(() => document.querySelector('#kcFertigGross [data-fg="aus"]').click()); await p.waitForTimeout(300);
      await p.waitForTimeout(450);
      pr(`${wie}: „AUSGEGEBEN“ → Fenster zu, Knopf wieder AUF KONTO`, !(await fenster(p)) && !(await knopf(p)).modus);

      // Nächster Kunde: Artikel tippen → sofort AUF KONTO; Tipp innerhalb der Sperre löst nichts aus; danach normales Konto
      await fuellen(p, false); await tippen(p, touch, bar.x, bar.y); await p.waitForTimeout(700); await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
      await p.waitForTimeout(450);
      await p.evaluate(() => { const x = productsForSale().find((y) => y.price > 0 && !y.isFreieZahlung && !y.isPackage); addConfiguredProduct(x, null); renderCart(); });
      await p.waitForTimeout(50);
      const k2 = await knopf(p);
      pr(`${wie}: nächster Artikel getippt → sofort wieder AUF KONTO`, !k2.modus);
      await tippen(p, touch, k2.cx, k2.cy); await p.waitForTimeout(200);
      pr(`${wie}: Tipp direkt beim Wechsel löst nichts aus (kein Konto, kein Fenster)`, !(await kontoOffen(p)) && !(await fenster(p)));
      await p.waitForTimeout(450); await tippen(p, touch, k2.cx, k2.cy); await p.waitForTimeout(300);
      pr(`${wie}: danach funktioniert AUF KONTO ganz normal`, await kontoOffen(p));
      await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); state.cart = []; renderCart(); });
      await p.waitForTimeout(450);
      // jetzt liegt der Bon von eben offen → Knopf grün; zweiten Bon dazu → „2 Bons offen“, blättern
      await fuellen(p, true); await tippen(p, touch, bar.x, bar.y); await p.waitForTimeout(700); await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
      await p.waitForTimeout(450);
      const k3 = await knopf(p);
      pr(`${wie}: zwei offene Bons → „2 Bons offen“`, k3.modus && /2 Bons offen/.test(k3.text), k3.text);
      await tippen(p, touch, k3.cx, k3.cy); await p.waitForTimeout(300); fe = await fenster(p);
      pr(`${wie}: Fenster zeigt „Bon 1 von 2“`, fe && /Bon 1 von 2/.test(fe.kopf), fe && fe.kopf);
      await p.evaluate(() => document.querySelector('#kcFertigGross [data-fg="nach"]').click()); await p.waitForTimeout(200); fe = await fenster(p);
      pr(`${wie}: „›“ blättert zu „Bon 2 von 2“`, fe && /Bon 2 von 2/.test(fe.kopf) && fe.drin, fe && fe.kopf);
      await p.evaluate(() => document.querySelector('#kcFertigGross [data-fg="zu"]').click());
      // sehr großer Bestell-Bon (30 verschiedene Getränke, 25 Speisen) → Spalten scrollen, Fenster bleibt im Bildschirm
      await p.evaluate(() => { const items = []; for (let i = 1; i <= 30; i++) items.push({ id: 'g' + i, name: 'Testgetränk ' + i, qty: 1, lineTotal: 1, category: 'Getränke' });
        for (let i = 1; i <= 25; i++) items.push({ id: 's' + i, name: 'Testspeise ' + i, qty: 2, lineTotal: 2, category: 'Speisen' });
        KCFertigmachen.bonAufnehmen({ type: 'sale', bon: '999999', time: new Date().toISOString(), items }); });
      await p.waitForTimeout(450); const k4 = await knopf(p);
      await tippen(p, touch, k4.cx, k4.cy); await p.waitForTimeout(300);
      await p.evaluate(() => document.querySelector('#kcFertigGross [data-fg="nach"]').click()); await p.evaluate(() => document.querySelector('#kcFertigGross [data-fg="nach"]').click()); await p.waitForTimeout(200);
      fe = await fenster(p);
      const roll = await p.evaluate(() => { const e = document.querySelector('#kcFertigGross .kc-fg-getraenke'); e.scrollTop = e.scrollHeight; return e.scrollTop > 0; });
      pr(`${wie}: viele Artikel → beide Spalten scrollen, Fenster und AUSGEGEBEN bleiben im Bildschirm`, fe && /Bon 3 von 3/.test(fe.kopf) && fe.scrollt && roll && fe.drin && fe.links.length === 30 && fe.rechts.length === 25,
        JSON.stringify(fe && { kopf: fe.kopf, l: fe.links.length, r: fe.rechts.length, scrollt: fe.scrollt, roll }));
      await p.evaluate(() => document.querySelector('#kcFertigGross [data-fg="aus"]').click()); await p.waitForTimeout(200); fe = await fenster(p);
      pr(`${wie}: „AUSGEGEBEN“ beim letzten Bon → die anderen bleiben offen, „Bon 2 von 2“`, fe && /Bon 2 von 2/.test(fe.kopf), fe && fe.kopf);
      await p.evaluate(() => document.querySelector('#kcFertigGross [data-fg="zu"]').click()); await p.waitForTimeout(450);
      pr(`${wie}: „Schließen“ → Fenster zu, Bon bleibt offen, Knopf grün`, !(await fenster(p)) && (await knopf(p)).modus);
      // Schalter unter MEHR: Standard aus → an → Fenster öffnet nach BAR von selbst
      await p.evaluate(() => el('moreDialog').showModal()); await p.waitForTimeout(100);
      const sch = await p.evaluate(() => document.getElementById('kcFertigGrossSchalter')?.textContent || '');
      pr(`${wie}: Schalter unter MEHR „Großes Fenster nach BAR: aus“`, /Großes Fenster nach BAR: aus/.test(sch), sch);
      await p.evaluate(() => { document.getElementById('kcFertigGrossSchalter').click(); el('moreDialog').close(); });
      await fuellen(p, false); await tippen(p, touch, bar.x, bar.y); await p.waitForTimeout(700);
      pr(`${wie}: Schalter an → großes Fenster öffnet nach BAR von selbst`, !!(await fenster(p)));
      // KC-KASSE-FERTIG-KLEIN-SCHALTER: Wunsch-Einstellung „klein aus, groß nach BAR an“
      await p.evaluate(() => document.querySelector('#kcFertigGross [data-fg="zu"]').click());
      const klein = () => p.evaluate(() => { const a = document.getElementById('kcFertigmachen'), k = document.getElementById('kcFertigKlein');
        return { karte: !!(a && !a.hidden && a.textContent.trim()), knopf: !!(k && !k.hidden) }; });
      const k5 = await klein();
      pr(`${wie}: kleines Fenster zunächst an (Standard wie bisher)`, k5.karte, JSON.stringify(k5));
      await p.evaluate(() => el('moreDialog').showModal()); await p.waitForTimeout(100);
      const ksch = await p.evaluate(() => document.getElementById('kcFertigKleinSchalter')?.textContent || '');
      pr(`${wie}: Schalter unter MEHR „Kleines Fenster über dem Warenkorb: an“`, /Kleines Fenster über dem Warenkorb: an/.test(ksch), ksch);
      await p.evaluate(() => { document.getElementById('kcFertigKleinSchalter').click(); el('moreDialog').close(); });
      const k6 = await klein(), kn6 = await knopf(p);
      pr(`${wie}: klein aus → keine Karte über dem Warenkorb, grüner Knopf bleibt`, !k6.karte && !k6.knopf && kn6.modus, JSON.stringify(k6));
      await fuellen(p, false); await p.waitForTimeout(300); const k7 = await klein();
      pr(`${wie}: klein aus → auch beim nächsten Verkauf kein „🍽️ n offen“`, !k7.karte && !k7.knopf, JSON.stringify(k7));
      await tippen(p, touch, bar.x, bar.y); await p.waitForTimeout(700);
      pr(`${wie}: klein aus, groß an → großes Fenster öffnet nach BAR trotzdem`, !!(await fenster(p)));
      pr(`${wie}: Einstellung bleibt gespeichert`, await p.evaluate(() => KCFertigmachen.lesen().klein === false && KCFertigmachen.lesen().grossAuto === true && KCFertigmachen.lesen().an === true));
      pr(`${wie}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | '));
      await ctx.close();
    }
  } catch (e) { pr('Testlauf', false, e.stack); }
  await b.close(); s.close();
  console.log(f ? `\n${f} FEHLER` : '\nAlle Prüfungen bestanden'); process.exit(f ? 1 : 0);
})();
