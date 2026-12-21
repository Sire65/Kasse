/* KC-ZAHLBETRAG-GROSS + KC-ABSCHLUSS-VORWARNUNG + KC-ALARM-TIPPSPERRE (06.12.2026, Wunsch Hansi)
   1) Der Betrag im BAR-Knopf (neben dem QR-Code) ist so groß wie möglich – der Knopf selbst wird NICHT größer,
      QR-Code bleibt drin und quadratisch, Betrag ragt nicht in den QR-Code. Normaler Bon, großer Bon, Minus-Bon.
   2) Die letzten 5 s vor dem roten Fenster pulsiert BAR; dabei wird die Tippfläche nie größer als der Knopf.
   3) Das rote Fenster wegtippen (Finger UND Maus) legt NICHTS in den Warenkorb, obwohl darunter Artikel liegen.
      Ein Tipp genau beim Erscheinen schließt es nicht unbemerkt. Danach bucht ein Artikel-Tipp ganz normal.
   Kasse und Schulung. Aufruf: node tests/zahlbetrag-vorwarnung-tippsperre.test.cjs */
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0]).replace(/^\/Kasse/, '')); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0; const pr = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const read = (x) => fs.readFileSync(path.join(W, x), 'utf8');
const ANSICHTEN = process.env.NUR ? [[1024, 768]] : [[1024, 768], [1024, 700], [1180, 820], [768, 1024], [962, 601]];

// --- statisch: Schulung = Kasse, Build-Kennungen atomar in Seite und Zwischenspeicher
for (const d of ['pos', 'schulung/pos']) {
  pr(`${d}: Erinnerung identisch mit der Kasse`, read(d + '/kc-abschluss-erinnerung.js') === read('pos/kc-abschluss-erinnerung.js') && read(d + '/kc-abschluss-erinnerung.css') === read('pos/kc-abschluss-erinnerung.css'));
  pr(`${d}: Oberflächen-Skript identisch mit der Kasse`, read(d + '/kc-oberflaechen-anwenden.js') === read('pos/kc-oberflaechen-anwenden.js'));
  for (const k of ['kc-abschluss-erinnerung.js?build=1.5.0', 'kc-abschluss-erinnerung.css?build=1.4.0', 'kc-oberflaechen-anwenden.js?build=0.9.28', 'kc-oberflaechen-anwenden.css?build=0.9.28']) {
    pr(`${d}: ${k} in Seite und Zwischenspeicher`, read(d + '/index.html').includes(k) && read(d + '/service-worker.js').includes('"./' + k + '"'));
  }
}

async function oeffnen(b, seite, w, h, touch) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', hasTouch: !!touch });
  const p = await ctx.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message));
  await p.addInitScript(() => {
    if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false }));
    localStorage.setItem('kc-abschluss-erinnerung-an', '1'); localStorage.setItem('kc-abschluss-erinnerung-sek', '15');
  });
  await p.goto(`http://127.0.0.1:${PORT}/Kasse/${seite}/index.html`); await p.waitForTimeout(3500);
  await p.evaluate(() => { const g = document.getElementById('fullscreenGate'); if (g) g.hidden = true; document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    [...document.querySelectorAll('body *')].filter((e) => /Startklar-Prüfung öffnen/.test(e.textContent) && getComputedStyle(e).position === 'fixed').forEach((e) => { e.style.display = 'none'; }); });
  return { ctx, p, js };
}
const PORT = Number(process.env.P || 8977);
(async () => {
  await new Promise((r) => s.listen(PORT, r)); const b = await pw.chromium.launch();
  try {
    // --- 1) Zahlbetrag groß
    for (const seite of ['pos', 'schulung/pos']) for (const [w, h] of ANSICHTEN) {
      const { ctx, p, js } = await oeffnen(b, seite, w, h);
      await p.evaluate(() => localStorage.setItem('kc-abschluss-erinnerung-an', '0'));
      for (const [fall, fuellen] of [
        ['normaler Bon', () => { state.cart = []; for (let i = 0; i < 3; i++) addConfiguredProduct(PRODUCTS.find((x) => /Glühwein/.test(x.name) && x.price > 0), null); renderCart(); }],
        ['großer Bon', () => { state.cart = []; for (let i = 0; i < 40; i++) addConfiguredProduct(PRODUCTS.find((x) => /Glühwein/.test(x.name) && x.price > 0), null); renderCart(); }],
        ['Minus-Bon', () => { state.cart = []; for (let i = 0; i < 6; i++) addConfiguredProduct(PRODUCTS.find((x) => x.id === 'glasminus'), null); renderCart(); }]]) {
        await p.evaluate(fuellen); await p.waitForTimeout(400);
        const m = await p.evaluate(() => {
          const k = document.getElementById('payBtn'), l = k.querySelector('.pay-label'), q = document.getElementById('checkoutQrMini');
          const rk = k.getBoundingClientRect(), rl = l.getBoundingClientRect(), rq = q.getBoundingClientRect();
          const gross = l.classList.contains('kc-zahl-gross'), px = parseFloat(getComputedStyle(l, '::after').fontSize);
          const mit = [rk.width, rk.height];
          l.classList.remove('kc-zahl-gross'); const ohne = k.getBoundingClientRect(); l.classList.add('kc-zahl-gross');
          return { gross, px, art: getComputedStyle(l, '::before').content, summe: getComputedStyle(l, '::after').content,
            gleich: Math.abs(mit[0] - ohne.width) < 0.6 && Math.abs(mit[1] - ohne.height) < 0.6, knopf: mit.map(Math.round),
            innen: rl.top >= rk.top - 0.5 && rl.bottom <= rk.bottom + 0.5 && rl.left >= rk.left - 0.5,
            nichtImQr: rl.right <= rq.left + 0.5, passt: l.scrollWidth <= l.clientWidth + 1,
            qr: rq.left >= rk.left && rq.right <= rk.right + 0.5 && Math.abs(rq.width - rq.height) <= 1 };
        });
        pr(`${seite} ${w}x${h} ${fall}: Betrag groß (${m.px}px, vorher ${fall === 'Minus-Bon' ? '13–15' : '18–22'}px), Knopf ${m.knopf.join('×')} unverändert, QR frei`,
          m.gross && m.px >= (fall === 'Minus-Bon' ? 20 : 26) && m.gleich && m.innen && m.nichtImQr && m.passt && m.qr && /€/.test(m.summe) && /BAR|AUSZAHLUNG/.test(m.art), JSON.stringify(m));
      }
      pr(`${seite} ${w}x${h}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | '));
      await ctx.close();
    }

    // --- 2) + 3) Vorwarnung und Tippsperre – je einmal mit Finger und mit Maus
    for (const seite of ['pos', 'schulung/pos']) for (const touch of [true, false]) {
      const wie = touch ? 'Finger' : 'Maus';
      const { ctx, p, js } = await oeffnen(b, seite, 1024, 768, touch);
      await p.evaluate(() => { state.cart = []; addConfiguredProduct(PRODUCTS.find((x) => /Glühwein/.test(x.name) && x.price > 0), null); renderCart(); KCAbschlussErinnerung.pruefen(); });
      // Basisgröße BAR, dann bis kurz vor die Vorwarnung warten (15 s Erinnerung, 5 s Vorwarnung)
      const basis = await p.evaluate(() => { const r = document.getElementById('payBtn').getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; });
      await p.waitForTimeout(8500);
      pr(`${seite} ${wie}: vor den letzten 5 s pulsiert BAR noch nicht`, !(await p.evaluate(() => document.body.classList.contains('kc-zahl-vorwarnung'))));
      await p.waitForTimeout(2200);
      const proben = [];
      for (let i = 0; i < 14; i++) { proben.push(await p.evaluate(() => { const r = document.getElementById('payBtn').getBoundingClientRect();
        return { v: document.body.classList.contains('kc-zahl-vorwarnung'), a: document.body.classList.contains('kc-abschluss-alarm'), l: r.left, t: r.top, r: r.right, b: r.bottom, an: getComputedStyle(document.getElementById('payBtn')).animationName }; })); await p.waitForTimeout(120); }
      const vor = proben.filter((x) => !x.a);
      pr(`${seite} ${wie}: in den letzten 5 s pulsiert BAR (Animation läuft)`, vor.length > 3 && vor.every((x) => x.v && /kcZahlPuls/.test(x.an)), JSON.stringify(vor[0]));
      pr(`${seite} ${wie}: BAR wird beim Pulsieren nie größer (nichts ragt über KONTO)`, vor.every((x) => x.l >= basis.l - 0.5 && x.r <= basis.r + 0.5 && x.t >= basis.t - 0.5 && x.b <= basis.b + 0.5)
        && vor.some((x) => x.r < basis.r - 2), JSON.stringify({ basis, min: vor.reduce((m, x) => Math.min(m, x.r), 1e9) }));
      // auf das Fenster warten und SOFORT tippen (Mindest-Anzeigezeit)
      await p.waitForFunction(() => document.body.classList.contains('kc-abschluss-alarm'), null, { timeout: 8000 });
      pr(`${seite} ${wie}: rotes Fenster da, Pulsieren beendet`, !(await p.evaluate(() => document.body.classList.contains('kc-zahl-vorwarnung'))));
      const ziel = await p.evaluate(() => { const r = document.getElementById('kcAbschlussAlarm').getBoundingClientRect(); return { x: r.left + r.width * 0.3, y: r.top + r.height * 0.3 }; });
      const tippen = async () => { if (touch) await p.touchscreen.tap(ziel.x, ziel.y); else await p.mouse.click(ziel.x, ziel.y); };
      const bon = () => p.evaluate(() => state.cart.reduce((n, x) => n + (Number(x.qty) || 0), 0));
      const vorher = await bon();
      await tippen(); await p.waitForTimeout(150);
      pr(`${seite} ${wie}: Tipp genau beim Erscheinen schließt das Fenster nicht und bucht nichts`, await p.evaluate(() => document.body.classList.contains('kc-abschluss-alarm')) && await bon() === vorher);
      await p.waitForTimeout(800);
      const unten = await p.evaluate(({ x, y }) => { const a = document.getElementById('kcAbschlussAlarm'); a.style.visibility = 'hidden'; const e = document.elementFromPoint(x, y); a.style.visibility = '';
        return !!(e && e.closest('.product-tile')); }, ziel);
      pr(`${seite} ${wie}: unter der Tippstelle liegt wirklich ein Artikel`, unten);
      // KC-KASSE-WARNFENSTER-BAR (16.12.2026): die rote Fläche schließt nicht mehr – dafür gibt es „Weiter verkaufen“.
      await tippen(); await p.waitForTimeout(600);
      pr(`${seite} ${wie}: Tipp auf die rote Fläche lässt das Fenster stehen und bucht nichts`, await p.evaluate(() => document.body.classList.contains('kc-abschluss-alarm')) && await bon() === vorher);
      const weiter = await p.evaluate(() => { const r = document.querySelector('#kcAbschlussAlarm [data-kc-aa="weiter"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      if (touch) await p.touchscreen.tap(weiter.x, weiter.y); else await p.mouse.click(weiter.x, weiter.y);
      await p.waitForTimeout(1000);
      pr(`${seite} ${wie}: Fenster mit „Weiter verkaufen“ geschlossen`, !(await p.evaluate(() => document.body.classList.contains('kc-abschluss-alarm'))));
      pr(`${seite} ${wie}: dabei landet NICHTS im Warenkorb`, await bon() === vorher, `${vorher} -> ${await bon()}`);
      await tippen(); await p.waitForTimeout(500);
      pr(`${seite} ${wie}: danach bucht ein Artikel-Tipp ganz normal`, await bon() === vorher + 1, `${vorher} -> ${await bon()}`);
      pr(`${seite} ${wie}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | '));
      await ctx.close();
    }
  } finally { await b.close(); s.close(); }
  console.log(f ? `\n${f} FEHLER` : '\nAlles OK'); process.exit(f ? 1 : 0);
})();
