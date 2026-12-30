/* KC-KASSE-KORB-ZOOM (r188, 26.12.2026, Betreiber: „Ich brauche eine Zoom-Funktion … eine Lupe … dann muss auch ein Button
   sein für wieder normal“)
   Geprüft in Kasse und Schulungskasse im echten Browser (1280×800, 1024×768, 800×1280, dazu Linkshändig und Schmal):
   A) Lupe links in der GESAMT-Zeile, mindestens 44 px, verdeckt nichts; bei leerem Bon gesperrt.
   B) Zoom: fast volle Breite, Schrift mindestens doppelt so groß (r199, KC-KORB-ZOOM-SCHRIFT), BAR/KONTO/RÜCKGELD frei, Zeitbalken im großen Warenkorb, Name ganz lesbar.
   C) Bedienen im Zoom: Menge und Löschen wirken auf denselben Bon; NORMAL stellt die alte Lage genau wieder her.
   D) Von selbst zurück: Bon leer, verkauft, Zahlen-Seite, Reklamation, Warnfenster, Pfand-Taste, Rückgeld-Zählen.
   E) Gesamtbetrag ist nie abgeschnitten, auch mit „18+“, vierstelligem Betrag und im Trainingsmodus.
   F) Viele Artikel (r199): mit dem Finger bis zum letzten rollen, GESAMT bleibt stehen, Menge ändern springt nicht;
      schwere Zeilen (Zusatz, Pfand, Rabatt, hoher Betrag, langer Name) ohne Überlappung und ohne Abschneiden.
   Aufruf: node tests/kasse-korb-zoom.test.cjs */
const pw = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..'), lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { fs.readFile(path.join(W, decodeURIComponent(q.url.split('?')[0])), (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(q.url.split('?')[0])] || 'application/octet-stream' }); r.end(d); }); });
let n = 0, f = 0; const pr = (name, ok, z = '') => { n++; if (!ok) f++; console.log(`${ok ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); };

for (const d of ['kc-korb-zoom.js', 'kc-korb-zoom.css']) {
  pr(`${d}: Schulungskasse hat denselben Baustein`, lies('pos/' + d) === lies('schulung/pos/' + d));
  for (const k of ['pos', 'schulung/pos']) pr(`${k}: Seite und Zwischenspeicher laden ${d}`, lies(k + '/index.html').includes(d + '?build=1.1.0') && lies(k + '/service-worker.js').includes(d + '?build=1.1.0'));
}
pr('Baustein schreibt nicht in den Bon und speichert nichts', !/\.cart\s*=[^=]|\.push\(|\.splice\(|localStorage|sessionStorage|fetch\(/.test(lies('pos/kc-korb-zoom.js')));

(async () => {
  await new Promise((r) => s.listen(0, '127.0.0.1', r)); const B = `http://127.0.0.1:${s.address().port}/`;
  const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
  const lauf = async (kasse, w, h, ansicht) => {
    const N = `${kasse} ${w}×${h}${ansicht ? ' ' + ansicht : ''}`;
    const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: w, height: h }, hasTouch: true });
    await c.route('**/*', (q) => (q.request().url().startsWith(B) ? q.continue() : q.abort())); await c.routeWebSocket(/.*/, (x) => x.close());
    const p = await c.newPage(), js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
    await p.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
    await p.goto(`${B}${kasse}/index.html`);
    await p.waitForFunction(() => window.KCKorbZoom && document.getElementById('kcKorbZoomBtn') && document.querySelector('.kc-bereich.bon') && typeof state !== 'undefined', null, { timeout: 30000 });
    await p.waitForTimeout(1500); await p.getByText('KASSE STARTEN').click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(500);
    // Vollbild aus: Der Testbrowser hat einen 800×600-Bildschirm und nimmt im Vollbild darunter keine Finger-Gesten an.
    await p.evaluate(() => document.fullscreenElement && document.exitFullscreen().catch(() => {})); await p.waitForTimeout(300);
    await p.addStyleTag({ content: '#fullscreenGate{display:none!important}' });
    await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
    if (ansicht) await p.evaluate((a) => { document.body.classList.toggle('kc-spiegel-modus', a === 'Linkshändig'); document.body.classList.toggle('kc-layout-neu', a !== 'Schmal'); if (state.master) state.master.neuesLayout = a !== 'Schmal'; }, ansicht);
    await p.waitForTimeout(400);
    const fuelle = () => p.evaluate(() => { KCKorbZoom.schliesse(); state.cart = []; const l = PRODUCTS.filter((x) => x.price > 0 && x.category !== 'Pfand' && !x.isPackage); [0, 3, 6, 9, 12, 15, 18].forEach((i) => l[i] && addConfiguredProduct(l[i], null)); renderCart(); window.KCMengenfenster?.zu?.(); document.querySelectorAll('dialog[open]').forEach((d) => d.close()); });
    const lage = () => p.evaluate(() => { const R = (q) => { const e = document.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
      const frei = (q) => { const e = document.querySelector(q), r = e.getBoundingClientRect(), x = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!x && (e.contains(x) || x === e); };
      const nm = [...document.querySelectorAll('#cartList .cart-name > strong')];
      return { an: KCKorbZoom.aktiv(), bon: R('.kc-bereich.bon'), knopf: R('#kcKorbZoomBtn'), wert: R('#grandTotal'), zeile: R('.kc-bereich.bon .grand-total'), liste: R('#cartList'), uhr: R('#kcAbschlussUhr'), name: nm[0] && nm[0].getBoundingClientRect().height,
        schrift: nm[0] ? (() => { const g = document.createRange(); g.selectNodeContents(nm[0]); return g.getBoundingClientRect().height; })() : 0, plus: R('#cartList .cart-row [data-a="plus"]'), namenGanz: nm.every((e) => e.scrollWidth <= e.clientWidth + 1),
        frei: { knopf: frei('#kcKorbZoomBtn'), bar: frei('#payBtn'), konto: frei('#accountChargeBtn'), rueck: frei('#kcZahlenTaste') }, text: document.getElementById('kcKorbZoomBtn').textContent, sichtText: document.querySelector('#kcKorbZoomBtn b').getClientRects().length > 0 }; });
    const ganz = (x) => x.wert.r <= x.zeile.r - 3 && x.wert.l >= x.knopf.r;
    const tippe = async () => { await p.click('#kcKorbZoomBtn'); await p.waitForTimeout(450); return p.evaluate(() => KCKorbZoom.aktiv()); };
    const zuBald = () => p.waitForFunction(() => !KCKorbZoom.aktiv(), null, { timeout: 2000 }).then(() => true, () => false);

    await p.evaluate(() => { state.cart = []; renderCart(); }); await p.waitForTimeout(200);
    pr(`${N}: A leerer Bon – Lupe da, aber gesperrt`, await p.evaluate(() => { const k = document.getElementById('kcKorbZoomBtn'); return k.disabled && k.getClientRects().length > 0; }));
    await fuelle(); await p.waitForTimeout(700); const v = await lage();
    pr(`${N}: A Lupe links in der GESAMT-Zeile, ≥ 44 px, frei antippbar`, v.knopf.w >= 44 && v.knopf.h >= 44 && v.knopf.l - v.zeile.l < 24 && v.knopf.t >= v.zeile.t && v.knopf.b <= v.zeile.b && v.frei.knopf && !v.sichtText, JSON.stringify({ k: v.knopf, z: v.zeile, frei: v.frei.knopf, text: v.sichtText }));
    pr(`${N}: E Gesamtbetrag ganz zu lesen (normal, mit 18+)`, ganz(v), `${Math.round(v.wert.r)} ≤ ${Math.round(v.zeile.r)}`);
    const auf = await tippe(), z = await lage();
    pr(`${N}: B Zoom offen, fast volle Breite`, auf && z.bon.w >= w - 20 && z.bon.t >= 0, `${Math.round(z.bon.w)} von ${w}`);
    pr(`${N}: B Schrift mindestens doppelt so groß, Mengentaste ≥ 44 px, alle Namen ganz lesbar`, z.schrift >= v.schrift * 1.9 && z.plus.w >= 44 && z.plus.h >= 44 && z.namenGanz, `${v.schrift.toFixed(1)} → ${z.schrift.toFixed(1)}, ${Math.round(z.plus.w)}×${Math.round(z.plus.h)}`);
    pr(`${N}: B NORMAL steht auf der Taste, BAR, KONTO und RÜCKGELD bleiben frei`, z.sichtText && z.text.includes('NORMAL') && z.frei.knopf && z.frei.bar && z.frei.konto && z.frei.rueck, JSON.stringify(z.frei));
    pr(`${N}: B Zeitbalken „Abschließen“ liegt im großen Warenkorb`, !!z.uhr && z.uhr.w > z.liste.w - 30 && z.uhr.b <= z.liste.b && z.uhr.t >= z.liste.t, z.uhr && `${Math.round(z.uhr.w)}/${Math.round(z.liste.w)}`);
    pr(`${N}: E Gesamtbetrag ganz zu lesen (Zoom)`, ganz(z));
    await p.click('#cartList .cart-row:nth-child(1) [data-a="plus"]'); await p.waitForTimeout(300);
    const m = await p.evaluate(() => { const o = { q: state.cart[0].qty, an: KCKorbZoom.aktiv(), pos: state.cart.length }; window.KCMengenfenster?.zu?.(); return o; });
    pr(`${N}: C Menge im Zoom ändert denselben Bon, Zoom bleibt`, m.q === 2 && m.an, JSON.stringify(m));
    await p.click('#cartList .cart-row:nth-child(1) [data-a="delete"]'); await p.waitForTimeout(400);
    pr(`${N}: C Löschen im Zoom`, await p.evaluate((x) => (state.cart.length === x - 1 || !!document.querySelector('dialog[open]')) && KCKorbZoom.aktiv(), m.pos)); await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
    await p.click('#kcKorbZoomBtn'); await p.waitForTimeout(300); const nn = await lage();
    pr(`${N}: C NORMAL stellt die alte Lage genau wieder her`, !nn.an && ['l', 't', 'w', 'h'].every((k) => Math.abs(nn.bon[k] - v.bon[k]) < 1.5) && !(await p.evaluate(() => document.querySelector('.kc-bereich.bon').style.position || document.querySelector('.kc-bereich.bon').style.width)));

    // F) schwere Zeilen und Rollen
    await p.evaluate(() => { const l = PRODUCTS.filter((x) => x.price > 0 && x.category !== 'Pfand' && !x.isPackage); state.cart = [];
      for (let i = 0; i < 12; i++) l[i * 2] && addConfiguredProduct(l[i * 2], i === 1 ? { id: 'zz', name: 'Kartoffeldip mit Kräuterquark und Schnittlauch', price: 0.5 } : null);
      state.cart[0].qty = 250; state.cart[0].positionDiscount = { percent: 12.5 }; state.cart[1].positionDiscount = { percent: 10 }; state.cart[2].name = 'Kartoffelpuffer mit Apfelmus und Zimtzucker (Portion)'; state.cart[2].qty = 300;
      renderCart(); window.KCMengenfenster?.zu?.(); document.querySelectorAll('dialog[open]').forEach((d) => d.close()); });
    await p.waitForTimeout(300); await tippe();
    const zeilen = await p.evaluate(() => { const fehler = [], L = document.getElementById('cartList'), lr = L.getBoundingClientRect(); L.scrollTop = 0;
      const box = (e) => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); };
      document.querySelectorAll('#cartList > .cart-row').forEach((z, i) => {
        const teile = [...z.querySelectorAll('.cart-name > *, .half-portion-button, .position-discount-button, .row-total > *, .delete-row, .qty-box')].map((e) => [e.className || e.tagName, /BUTTON|DIV/.test(e.tagName) ? e.getBoundingClientRect() : box(e)]), zr = z.getBoundingClientRect();
        teile.forEach(([a, x], j) => { if (x.left < zr.left - 1 || x.right > zr.right + 1 || x.top < zr.top - 3 || x.bottom > zr.bottom + 3) fehler.push(`${i}:${a} ragt heraus`);
          teile.slice(j + 1).forEach(([b2, y]) => { if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 2 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 6) fehler.push(`${i}:${a}/${b2}`); }); });
        z.querySelectorAll('.cart-name > *').forEach((e) => { if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible') fehler.push(`${i}: abgeschnitten`); }); });
      return { fehler, rollt: L.scrollHeight > L.clientHeight + 40, quer: L.scrollWidth <= L.clientWidth + 1, x: lr.left + lr.width / 3, y: lr.bottom - 60, h: lr.height }; });
    pr(`${N}: F schwere Zeilen ohne Überlappung und ganz lesbar`, !zeilen.fehler.length && zeilen.quer, zeilen.fehler.slice(0, 4).join(', '));
    const fuss0 = await lage(), cdp = await c.newCDPSession(p);
    const wisch = async () => { const t = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: zeilen.x, y }] }); await t('touchStart', zeilen.y); for (let k = 1; k <= 6; k++) await t('touchMove', zeilen.y - (zeilen.h - 90) * k / 6); await t('touchEnd'); await p.waitForTimeout(250); };
    const anzahl = await p.evaluate(() => state.cart.length); for (let k = 0; k < 16; k++) await wisch(); await p.waitForTimeout(400);
    const ende = await p.evaluate(() => { const L = document.getElementById('cartList'), z = L.querySelector('.cart-row:last-of-type').getBoundingClientRect(), u = document.getElementById('kcAbschlussUhr'), ur = u && !u.hidden && u.getBoundingClientRect(); return { top: L.scrollTop, unten: z.bottom, grenze: ur && ur.height ? ur.top : L.getBoundingClientRect().bottom, an: KCKorbZoom.aktiv(), n: state.cart.length }; }), fuss1 = await lage();
    pr(`${N}: F mit dem Finger bis zum letzten Artikel, nicht vom Zeitbalken verdeckt`, zeilen.rollt && ende.top > 40 && ende.unten <= ende.grenze + 2 && ende.an && ende.n === anzahl, JSON.stringify(ende));
    pr(`${N}: F GESAMT bleibt beim Rollen stehen`, Math.abs(fuss0.zeile.t - fuss1.zeile.t) < 1 && ganz(fuss1));
    const sprung = await p.evaluate(async () => { window.KCMengenfenster?.zu?.(); const L = document.getElementById('cartList'); L.scrollTop = Math.round((L.scrollHeight - L.clientHeight) / 2); await new Promise((r) => setTimeout(r, 200)); const a = L.scrollTop, lr = L.getBoundingClientRect();
      const i = [...L.querySelectorAll('.cart-row')].findIndex((z) => z.getBoundingClientRect().top >= lr.top - 1 && z.querySelector('[data-a="plus"]:not(:disabled)')); const k = L.querySelectorAll('.cart-row')[i].querySelector('[data-a="plus"]').getBoundingClientRect(); return { a, i, q: state.cart[i].qty, x: k.left + k.width / 2, y: k.top + k.height / 2 }; });
    await p.mouse.click(sprung.x, sprung.y); await p.waitForTimeout(400);
    const nach = await p.evaluate((i) => { const o = { b: document.getElementById('cartList').scrollTop, q: state.cart[i].qty }; window.KCMengenfenster?.zu?.(); return o; }, sprung.i);
    pr(`${N}: F Menge ändern mitten in der Liste – sie springt nicht`, nach.q === sprung.q + 1 && Math.abs(nach.b - sprung.a) < 80, JSON.stringify({ ...sprung, ...nach }));
    await p.evaluate(() => KCKorbZoom.schliesse());

    if (!ansicht) {
      const faelle = [
        ['Bon leer', () => p.evaluate(() => { state.cart = []; renderCart(); })],
        ['Pfand-Taste', () => p.click('#depositBtn')],
        ['Zahlen-Seite', () => p.click('#kcZahlenTaste')],
        ['Reklamation', () => p.click('#complaintBtn')],
        ['Rückgeld-Zählen', () => p.evaluate(() => { state.given = 50; KCZahlZoom.oeffne(); })],
        ['Warnfenster', () => p.evaluate(() => { const a = document.getElementById('kcAbschlussAlarm'); a.hidden = false; })],
        ['Verkauf mit BAR', () => p.click('#payBtn')],
      ];
      for (const [was, tu] of faelle) {
        await p.evaluate(() => { KCZahlZoom.schliesse(); state.given = 0; document.getElementById('kcAbschlussAlarm').hidden = true; KCAufbau.zahlenSeite(false); KCReklamation.schliessen(); document.querySelectorAll('dialog[open]').forEach((d) => d.close()); });
        await fuelle(); await p.waitForTimeout(250); const war = await tippe(); await tu();
        pr(`${N}: D von selbst zurück – ${was}`, war && await zuBald());
        await p.waitForTimeout(300);
      }
      await p.evaluate(() => { KCZahlZoom.schliesse(); document.querySelectorAll('dialog[open]').forEach((d) => d.close()); KCAufbau.zahlenSeite(false); KCReklamation.schliessen(); });
      await fuelle(); await p.evaluate(() => { state.cart.forEach((x) => { x.qty = 60; }); renderCart(); }); await p.waitForTimeout(500);
      const g = await lage(); pr(`${N}: E vierstelliger Betrag ganz zu lesen`, ganz(g), await p.textContent('#grandTotal'));
      await p.evaluate(() => { state.master.trainingMode = true; applyModes(); renderCart(); }); await p.waitForTimeout(600);
      const tr = await lage(), hut = await p.evaluate(() => { const l = document.getElementById('grandTotalLabel'); return l.getClientRects().length > 0 && document.body.classList.contains('kc-training'); });
      pr(`${N}: E Trainingsmodus: Betrag ganz, Hut bleibt sichtbar`, ganz(tr) && hut);
    }
    pr(`${N}: keine JS-Fehler`, !js.length, js.join('|').slice(0, 200));
    await c.close();
  };
  try {
    const alle = [];
    for (const k of ['pos', 'schulung/pos']) for (const g of [[1280, 800], [1024, 768], [800, 1280], [1024, 600]]) alle.push([k, ...g]);
    alle.push(['pos', 1280, 800, 'Linkshändig'], ['pos', 1280, 800, 'Schmal'], ['pos', 800, 1280, 'Linkshändig']);
    for (let i = 0; i < alle.length; i += 3) await Promise.all(alle.slice(i, i + 3).map((a) => lauf(...a)));
  } catch (e) { pr('Abbruch: ' + String(e.message).split('\n')[0], false); console.log(e.stack); } finally { await b.close(); s.close(); }
  console.log(`\nKorb-Zoom: ${n - f}/${n} bestanden`); process.exit(f ? 1 : 0);
})();
