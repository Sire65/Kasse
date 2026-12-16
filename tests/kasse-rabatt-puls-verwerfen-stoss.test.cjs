// Kasse, 16.12.2026 (Wünsche Betreiber) – Kasse und Schulung, 1280×800 und 1024×768:
//  KC-KASSE-SONDER-STOSS: in Stoßzeiten (Bombe) bleibt SONDER sichtbar und öffnet das Sonder-Fenster; vier gleich große Tasten.
//  KC-KASSE-RABATT-PULS: Rabatt über SONDER, Zeilenrabatt oder Gesamtrabatt → RABATT-Taste rot und pulsierend; ohne Rabatt wie vorher.
//  KC-KASSE-WARNFENSTER-VERWERFEN: Mülleimer oben im Fenster „Verkauf abschließen“, sieht aus wie „Bon verwerfen“, mit Rückfrage.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
let fehler = 0; const p = (t, b, x) => { if (!b) fehler++; console.log(`${b ? '  OK  ' : 'FEHLER'} ${t}${x ? `  [${x}]` : ''}`); };
const typen = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => { const f = path.join(W, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(W) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': typen[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });

(async () => {
  await new Promise((r) => srv.listen(0, r)); const basis = 'http://127.0.0.1:' + srv.address().port;
  const b = await chromium.launch();
  try {
    for (const ort of ['pos', 'schulung/pos']) for (const g of [{ width: 1280, height: 800 }, { width: 1024, height: 768 }]) {
      const tag = `${ort} ${g.width}×${g.height}`;
      const s = await b.newPage({ viewport: g, hasTouch: true });
      const jsf = []; s.on('pageerror', (e) => jsf.push(e.message));
      await s.route('**/*', (r) => (r.request().url().startsWith(basis) ? r.continue() : r.abort()));
      await s.goto(`${basis}/${ort}/index.html`); await s.waitForTimeout(2800);
      await s.evaluate(() => { ['fullscreenGate', 'kcStartupSummary', 'kcPinLockOverlay', 'kcStartkarteOverlay'].forEach((id) => { const e = document.getElementById(id); if (e) e.style.display = 'none'; }); document.querySelectorAll('[data-kc-sperrend]').forEach((e) => { e.style.display = 'none'; }); document.querySelectorAll('dialog[open]').forEach((d) => d.close()); state.master.rushMode = false; state.master.trainingMode = false; applyModes(); });

      // --- SONDER in Stoßzeiten ---
      await s.evaluate(() => document.getElementById('rushModeBtn').click()); await s.waitForTimeout(500);
      const tasten = await s.evaluate(() => [...document.getElementById('staffBtn').parentElement.children].map((k) => { const r = k.getBoundingClientRect(); return { id: k.id, w: Math.round(r.width), h: Math.round(r.height) }; }).filter((k) => k.w > 0 && k.h > 0));
      p(`${tag}: Stoßzeiten – SONDER bleibt sichtbar`, await s.evaluate(() => document.body.classList.contains('rush-mode')) && tasten.some((k) => k.id === 'staffBtn'), JSON.stringify(tasten));
      p(`${tag}: Stoßzeiten – alle Sondertasten gleich groß, gut zu treffen (≥ 60 px hoch)`, tasten.length >= 2 && new Set(tasten.map((k) => `${k.w}x${k.h}`)).size === 1 && tasten[0].h >= 60);
      await s.tap('#productGrid .product-tile[data-id]'); await s.waitForTimeout(300);
      await s.evaluate(() => { if (window.KCMengenfenster) KCMengenfenster.zu(); });
      await s.tap('#staffBtn'); await s.waitForTimeout(400);
      p(`${tag}: Stoßzeiten – SONDER öffnet das Sonder-Fenster`, await s.evaluate(() => document.getElementById('sonderDialog').open));

      // --- RABATT-Taste rot + pulsierend ---
      const rb = () => s.evaluate(() => { const e = document.getElementById('discountBtn'), c = getComputedStyle(e); return { bg: c.backgroundColor, col: c.color, anim: c.animationName }; });
      const rot = (r) => r.bg === 'rgb(220, 38, 38)' && r.col === 'rgb(255, 255, 255)' && r.anim === 'kcRabattPuls';
      const normal = (r) => r.bg !== 'rgb(220, 38, 38)' && r.anim === 'none';
      await s.tap('#sonderRabattKnoepfe [data-sonder-rabatt]'); await s.waitForTimeout(400);
      p(`${tag}: Rabatt über SONDER → RABATT-Taste rot und pulsiert`, rot(await rb()), JSON.stringify(await rb()));
      await s.evaluate(() => { resetDiscount(); renderCart(); });
      p(`${tag}: ohne Rabatt → RABATT-Taste wie vorher, kein Pulsieren`, normal(await rb()), JSON.stringify(await rb()));
      await s.evaluate(() => { state.cart[0].positionDiscount = { percent: 10, reason: 'Test', note: '' }; renderCart(); });
      p(`${tag}: Zeilenrabatt → RABATT-Taste rot und pulsiert`, rot(await rb()));
      await s.evaluate(() => { delete state.cart[0].positionDiscount; state.discount = { percent: 20, reason: 'Test', note: '', keys: state.cart.map((x) => x.key) }; renderCart(); });
      p(`${tag}: Gesamtrabatt → RABATT-Taste rot und pulsiert`, rot(await rb()));
      await s.evaluate(() => { resetDiscount(); renderCart(); document.getElementById('rushModeBtn').click(); });

      // --- Mülleimer im Warnfenster ---
      await s.evaluate(() => { localStorage.setItem('kc-abschluss-erinnerung-an', '1'); localStorage.setItem('kc-abschluss-erinnerung-sek', '15'); });
      await s.clock.install(); await s.clock.fastForward(17000); await s.waitForTimeout(1500);
      const al = await s.evaluate(() => { const a = document.getElementById('kcAbschlussAlarm'), e = a.querySelector('.kc-aa-verwerfen'), v = document.getElementById('voidBonBtn'); const f = (x) => { const c = getComputedStyle(x); return `${c.backgroundColor} ${c.borderTopColor} ${c.backgroundImage}`; }; const ar = a.getBoundingClientRect(), er = e.getBoundingClientRect(), vr = v.getBoundingClientRect(); return { offen: !a.hidden, eimer: f(e), muster: f(v), faktorB: er.width / vr.width, faktorH: er.height / vr.height, oben: er.top >= ar.top && er.right <= ar.right && er.top - ar.top < 60 }; });
      p(`${tag}: Warnfenster offen, Mülleimer oben im Fenster`, al.offen && al.oben);
      p(`${tag}: Mülleimer sieht aus wie „Bon verwerfen“ (Farben, Bild)`, al.eimer === al.muster, al.eimer.slice(0, 60) + ' / ' + al.muster.slice(0, 60));
      p(`${tag}: Mülleimer etwas größer (1,6-fach, gleiches Seitenverhältnis)`, Math.abs(al.faktorB - 1.6) < 0.05 && Math.abs(al.faktorH - 1.6) < 0.05, `${al.faktorB.toFixed(2)} / ${al.faktorH.toFixed(2)}`);
      await s.clock.fastForward(1000);
      await s.tap('#kcAbschlussAlarm .kc-aa-verwerfen'); await s.clock.fastForward(600); await s.waitForTimeout(400);
      p(`${tag}: Mülleimer → Sicherheitsabfrage, Bon noch da`, await s.evaluate(() => document.getElementById('kcAbschlussAlarm').hidden && document.getElementById('confirmDialog').open && /verwerfen/i.test(document.getElementById('confirmTitle').textContent) && state.cart.length === 1));
      await s.evaluate(() => document.getElementById('confirmDialog').close()); await s.waitForTimeout(200);
      p(`${tag}: Abfrage abgebrochen → Bon bleibt`, await s.evaluate(() => state.cart.length === 1));
      await s.clock.fastForward(17000); await s.waitForTimeout(1500); await s.clock.fastForward(1000);
      await s.tap('#kcAbschlussAlarm .kc-aa-verwerfen'); await s.clock.fastForward(600); await s.waitForTimeout(400);
      await s.tap('#confirmAction'); await s.waitForTimeout(400);
      p(`${tag}: Abfrage bestätigt → Bon leer, Fenster zu`, await s.evaluate(() => state.cart.length === 0 && document.getElementById('kcAbschlussAlarm').hidden));
      p(`${tag}: keine JS-Fehler`, jsf.length === 0, jsf.join(' | '));
      await s.close();
    }
  } finally { await b.close(); srv.close(); }
  console.log(fehler ? `FEHLER: ${fehler}` : 'PASS kasse-rabatt-puls-verwerfen-stoss'); process.exit(fehler ? 1 : 0);
})();
