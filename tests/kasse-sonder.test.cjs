/* KC-KASSE-SONDER (15.12.2026, Betreiber: „Button Personal … umbenannt in Sonder. Bei Klick sollen dann alle
   Sondersachen aufgelistet werden: Helfer, Personal und die Sachen, die unter Prozente liegen“).
   Geprüft in Kasse und Schulungskasse (Netzsperre), so wie ein Mensch es bedient:
   - Taste heißt SONDER; „Helfer“ steht nicht mehr unter MEHR
   - ohne Artikel: Hinweis „Kein Bon“, kein Fenster
   - Fenster zeigt GRATIS (Personal + alle Helfergruppen) und RABATT (Empfänger mit Prozentsatz)
   - ein Tipp auf STAMMGAST setzt 10 % auf den Warenkorb; „Rabatt entfernen“ nimmt ihn wieder weg
   - Personal und Helfer fragen nach und buchen wie bisher (personal / helfer mit Gruppe, 0 € Zahlbetrag)
   - gesperrter Artikel: nur der GRATIS-Block ist grau, Rabatt bleibt möglich, die Taste bleibt an
   - RABATT im Warenkorb öffnet dasselbe Fenster; „ANDERER RABATT“ führt ins bisherige Rabattfenster
   - alte gespeicherte Beschriftung „PERSONAL“ wird zu SONDER, eine eigene Beschriftung bleibt */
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
      const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, deviceScaleFactor: process.env.BILDER ? 2 : 1 });
      await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
      await c.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message));
      await p.addInitScript(() => localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })));
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
      await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(800);
      const n = seite;
      const zu = () => p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
      const offen = (id) => p.evaluate((i) => document.getElementById(i).open, id);
      const klick = async (sel) => { await p.evaluate((x) => document.querySelector(x).click(), sel); await p.waitForTimeout(300); };
      const gluehwein = () => p.evaluate(() => { state.cart = []; resetDiscount(); addConfiguredProduct(PRODUCTS.find((x) => x.id === 'grot'), null); renderCart(); });
      const letzte = () => p.evaluate(() => { const t = allTransactions().slice(-1)[0] || {}; return { type: t.type, gruppe: t.helperGroup || '', zahl: allTransactions().length }; });
      await zu(); await p.evaluate(() => { state.cart = []; resetDiscount(); renderCart(); }); await p.waitForTimeout(200);

      const knopf = await p.evaluate(() => ({ text: document.getElementById('staffBtn').textContent.trim(), helferInMehr: !!document.querySelector('#moreDialog [data-action="helfer"]'), schalter: document.getElementById('showStaffToggle').closest('label').textContent.trim() }));
      pr(`${n}: Taste heißt SONDER`, /SONDER/.test(knopf.text) && !/PERSONAL/.test(knopf.text), knopf.text);
      pr(`${n}: „Helfer“ steht nicht mehr unter MEHR`, !knopf.helferInMehr);
      pr(`${n}: Einstellung heißt „Taste Sonder anzeigen“`, /Taste Sonder anzeigen/.test(knopf.schalter), knopf.schalter);

      await klick('#staffBtn');
      pr(`${n}: ohne Artikel kein Sonder-Fenster, Hinweis „Kein Bon“`, !(await offen('sonderDialog')) && await p.evaluate(() => document.getElementById('messageDialog').open && /Kein Bon/.test(document.getElementById('messageTitle').textContent)));
      await zu();

      await gluehwein(); await klick('#staffBtn');
      const f = await p.evaluate(() => ({ offen: document.getElementById('sonderDialog').open, betrag: document.getElementById('sonderBetrag').textContent,
        gruppen: [...document.querySelectorAll('#sonderDialog [data-helfer-gruppe]')].map((x) => x.textContent),
        rabatt: [...document.querySelectorAll('#sonderDialog [data-sonder-rabatt]')].map((x) => `${x.dataset.sonderRabatt} ${x.dataset.sonderProzent}`),
        personal: !!document.getElementById('sonderPersonalBtn'), anderer: !!document.getElementById('sonderAndererRabatt'),
        gratisAn: !document.getElementById('sonderGratis').disabled, rabattAn: !document.getElementById('sonderRabatt').disabled,
        passt: (() => { const k = document.querySelector('#sonderDialog .sonder-card').getBoundingClientRect(); return k.bottom <= innerHeight + 1 && k.right <= innerWidth + 1; })(),
        abgeschnitten: [...document.querySelectorAll('#sonderDialog fieldset button')].filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent) }));
      pr(`${n}: Sonder-Fenster offen, zeigt den Bon-Betrag`, f.offen && /€/.test(f.betrag) && f.betrag !== '0,00 €', f.betrag);
      pr(`${n}: GRATIS – Personal und alle 8 Helfergruppen`, f.personal && f.gratisAn && f.gruppen.length === 8 && f.gruppen.includes('Feuerwehr') && f.gruppen.includes('Bauhof'), f.gruppen.join(','));
      pr(`${n}: RABATT – Empfänger mit Prozentsatz + „Anderer Rabatt“`, f.rabattAn && f.anderer && ['Bekannte/Freunde 100', 'Marktbeschicker 20', 'Stammgast 10', 'Reklamation 10', 'Kulanz 10'].every((x) => f.rabatt.includes(x)) && f.rabatt.length === 5, f.rabatt.join(' | '));
      pr(`${n}: Fenster passt auf den Bildschirm, kein Text abgeschnitten`, f.passt && f.abgeschnitten.length === 0, f.abgeschnitten.join(','));
      if (process.env.BILDER) await p.screenshot({ path: `${process.env.BILDER}/sonder_${seite.replace('/', '_')}.png` });

      // Rabatt mit einem Tipp
      const vorher = await p.evaluate(() => total());
      await klick('#sonderDialog [data-sonder-rabatt="Stammgast"]');
      const r = await p.evaluate(() => ({ zu: !document.getElementById('sonderDialog').open && !document.getElementById('discountDialog').open, prozent: state.discount.percent, grund: state.discount.reason, total: total(), rabatt: globalDiscountAmount() }));
      pr(`${n}: ein Tipp auf STAMMGAST setzt 10 % auf den Warenkorb`, r.zu && r.prozent === 10 && r.grund === 'Stammgast' && r.rabatt > 0 && r.total < vorher, JSON.stringify(r));
      await klick('#discountBtn');
      const r2 = await p.evaluate(() => ({ offen: document.getElementById('sonderDialog').open, hinweis: document.getElementById('sonderRabattHinweis').textContent, weg: !document.getElementById('sonderRabattEntfernen').hidden, aktiv: document.querySelector('#sonderDialog [data-sonder-rabatt].active')?.dataset.sonderRabatt }));
      pr(`${n}: RABATT im Warenkorb öffnet dasselbe Fenster, zeigt den aktuellen Rabatt`, r2.offen && /Aktuell: 10 % Rabatt · Stammgast/.test(r2.hinweis) && r2.weg && r2.aktiv === 'Stammgast', JSON.stringify(r2));
      await klick('#sonderRabattEntfernen');
      pr(`${n}: „Rabatt entfernen“ nimmt den Rabatt wieder weg`, await p.evaluate((v) => !document.getElementById('sonderDialog').open && globalDiscountAmount() === 0 && total() === v, vorher));
      await klick('#staffBtn'); await klick('#sonderAndererRabatt');
      pr(`${n}: „ANDERER RABATT“ führt ins bisherige Rabattfenster`, !(await offen('sonderDialog')) && await offen('discountDialog'));
      await zu();

      // Personal
      const z0 = (await letzte()).zahl;
      await klick('#staffBtn'); await klick('#sonderPersonalBtn');
      const frageP = await p.evaluate(() => document.getElementById('confirmDialog').open ? document.getElementById('confirmTitle').textContent : '');
      await p.click('#confirmAction'); await p.waitForTimeout(1200); await zu();
      const tp = await letzte();
      pr(`${n}: PERSONAL fragt nach und bucht Personalverbrauch`, /Personalverbrauch/.test(frageP) && tp.type === 'personal' && tp.zahl === z0 + 1, `${frageP} → ${JSON.stringify(tp)}`);

      // Helfer
      await gluehwein(); await klick('#staffBtn'); await klick('#sonderDialog [data-helfer-gruppe="Feuerwehr"]');
      const frageH = await p.evaluate(() => document.getElementById('confirmDialog').open ? `${document.getElementById('confirmTitle').textContent} ${document.getElementById('confirmText').textContent}` : '');
      const nochNicht = (await letzte()).zahl === z0 + 1;
      await p.click('#confirmAction'); await p.waitForTimeout(1200); await zu();
      const th = await letzte();
      pr(`${n}: Helfergruppe fragt nach (mit Gruppe), bucht erst nach „Bestätigen“`, /Helfer-Verpflegung/.test(frageH) && /Feuerwehr/.test(frageH) && nochNicht, frageH);
      pr(`${n}: Helfer-Buchung mit Gruppe Feuerwehr gespeichert`, th.type === 'helfer' && th.gruppe === 'Feuerwehr' && th.zahl === z0 + 2, JSON.stringify(th));

      // gesperrter Artikel
      await gluehwein(); await p.evaluate(() => { PRODUCTS.find((x) => x.id === 'grot').allowStaff = false; renderCart(); }); await p.waitForTimeout(200);
      const tasteAn = await p.evaluate(() => !document.getElementById('staffBtn').disabled);
      await klick('#staffBtn');
      const g = await p.evaluate(() => ({ offen: document.getElementById('sonderDialog').open, gratisAus: document.getElementById('sonderGratis').disabled, hinweis: document.getElementById('sonderGratisHinweis').hidden ? '' : document.getElementById('sonderGratisHinweis').textContent, rabattAn: !document.getElementById('sonderRabatt').disabled }));
      pr(`${n}: gesperrter Artikel – Taste bleibt an, nur GRATIS grau (mit Grund), Rabatt möglich`, tasteAn && g.offen && g.gratisAus && /Nicht gratis buchbar/.test(g.hinweis) && g.rabattAn, JSON.stringify(g));
      await p.evaluate(() => document.getElementById('sonderPersonalBtn').click()); await p.waitForTimeout(300);
      pr(`${n}: gesperrt – Tipp auf PERSONAL bucht nichts`, !(await offen('confirmDialog')) && (await letzte()).zahl === z0 + 2);
      await zu(); await p.evaluate(() => { PRODUCTS.find((x) => x.id === 'grot').allowStaff = true; state.cart = []; renderCart(); });

      // Beschriftung: alte gespeicherte Standardbeschriftung wird umbenannt, eigene bleibt
      const alt = await p.evaluate(() => { state.master.workspaceButtons = { staffBtn: { label: 'PERSONAL', symbol: '👥' } }; applyWorkspace(); return document.getElementById('staffBtn').textContent.trim(); });
      const eigen = await p.evaluate(() => { state.master.workspaceButtons = { staffBtn: { label: 'TEAM-VERZEHR', symbol: '☕' } }; applyWorkspace(); const t = document.getElementById('staffBtn').textContent.trim(); state.master.workspaceButtons = {}; applyWorkspace(); return t; });
      pr(`${n}: gespeicherte alte Beschriftung „PERSONAL“ wird zu SONDER`, /SONDER/.test(alt) && !/PERSONAL/.test(alt), alt);
      pr(`${n}: eigene Beschriftung bleibt erhalten`, eigen === '☕ TEAM-VERZEHR', eigen);

      pr(`${n}: Buildkennung in Seite und Zwischenspeicher`, ['index.html', 'service-worker.js'].every((d) => fs.readFileSync(path.join(W, seite, d), 'utf8').includes('app.js?build=0.31.3.6-r187-schulung-sendet-nicht')));
      pr(`${n}: keine Skriptfehler`, js.length === 0, js.join(' | ').slice(0, 200));
      await c.close();
    }
  } finally { await b.close(); s.close(); }
  console.log(f ? `FEHLER: ${f}` : 'PASS kasse-sonder'); process.exit(f ? 1 : 0);
})();
