const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
let n = 0, fehler = 0; const p = (t, b, x) => { n++; if (!b) fehler++; console.log(`${b ? '  OK  ' : 'FEHLER'} ${t}${x ? `  [${x}]` : ''}`); };
const typen = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => { const f = path.join(W, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(W) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': typen[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
// KC-KASSE-FERTIGMACHEN (Wunsch Hansi 06.12.2026): nach BAR bleiben Artikel und Mengen zum Fertigmachen stehen; Schalter unter ••• MEHR.
async function lauf(b, basis, ort) {
  const s = await b.newPage({ viewport: { width: 1280, height: 800 }, hasTouch: true });
  const jsf = []; s.on('pageerror', (e) => jsf.push(e.message));
  await s.route('**/*', (r) => (r.request().url().startsWith(basis) ? r.continue() : r.abort()));
  await s.goto(`${basis}/${ort}/index.html`); await s.waitForTimeout(2800);
  await s.evaluate(() => { ['fullscreenGate', 'kcStartupSummary', 'kcPinLockOverlay', 'kcStartkarteOverlay'].forEach((id) => { const e = document.getElementById(id); if (e) e.style.display = 'none'; }); try { localStorage.removeItem('kc_fertigmachen_v1'); } catch (e) {} });
  const ids = await s.evaluate(() => [...document.querySelectorAll('#productGrid .product-tile[data-id]')].map((x) => x.dataset.id).filter((id) => { const p = PRODUCTS.find((q) => q.id === id); return p && !/pfand|gutschein/i.test(p.name + ' ' + (p.category || '')); }).slice(0, 2));
  const tippe = async (id, n) => { for (let i = 0; i < n; i++) { await s.tap(`#productGrid .product-tile[data-id="${id}"]`); await s.waitForTimeout(150); } await s.evaluate(() => { try { KCMengenfenster.zu(); } catch (e) {} }); };
  await tippe(ids[0], 2); await tippe(ids[1], 1);
  const namen = await s.evaluate((ids) => ids.map((id) => PRODUCTS.find((q) => q.id === id).name), ids);
  await s.evaluate(() => checkoutSale('button')); await s.waitForTimeout(800);
  await s.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  const karte = () => s.evaluate(() => { const p = document.getElementById("kcFertigmachen"); return p && !p.hidden ? { text: p.innerText.replace(/\s+/g, " "), zeilen: p.querySelectorAll('.kc-fertig-pos').length, bons: p.querySelectorAll('.kc-fertig-bon').length, klein: false } : (document.getElementById('kcFertigKlein') && !document.getElementById('kcFertigKlein').hidden ? { text: document.getElementById('kcFertigKlein').innerText.replace(/\s+/g, ' '), zeilen: 0, bons: 0, klein: true } : null); });
  let k = await karte();
  p(`${ort}: nach BAR steht „Zum Fertigmachen“ mit beiden Artikeln und Mengen`, k && k.zeilen === 2 && k.text.includes(`2× ${namen[0]}`) && k.text.includes(`1× ${namen[1]}`), JSON.stringify(k));
  p(`${ort}: Warenkorb ist leer (Verkauf normal gebucht)`, await s.evaluate(() => state.cart.length === 0));
  await s.tap('#kcFertigmachen .kc-fertig-pos[data-k="0"]'); await s.waitForTimeout(100);
  k = await karte();
  p(`${ort}: Zeile abhaken → bleibt sichtbar, grau`, k && await s.evaluate(() => document.querySelector('#kcFertigmachen .kc-fertig-pos[data-k="0"]').classList.contains('ok')));
  // nächster Verkauf beginnt → klein „1 offen“
  await tippe(ids[1], 1); await s.waitForTimeout(200);
  k = await karte();
  p(`${ort}: nächster Artikel im Warenkorb → nur noch kleiner Knopf „1 offen“ in der Zeile Pos./Ges. (nimmt keinen Platz)`, k && k.klein && /1 offen/.test(k.text), JSON.stringify(k));
  await s.tap('#kcFertigKlein'); await s.waitForTimeout(100);
  k = await karte();
  p(`${ort}: antippen klappt die Liste wieder auf`, k && k.zeilen === 2);
  await s.evaluate(() => checkoutSale('button')); await s.waitForTimeout(800);
  await s.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  k = await karte();
  p(`${ort}: zweiter Verkauf → zwei offene Bons gesammelt`, k && k.bons === 2, JSON.stringify(k));
  await s.tap('#kcFertigmachen .kc-fertig-bon:first-child [data-fm="alles"]'); await s.waitForTimeout(100);
  k = await karte();
  p(`${ort}: „✓ Alles ausgegeben“ schließt nur diesen Bon`, k && k.bons === 1);
  await s.evaluate(() => location.reload()); await s.waitForTimeout(2800);
  await s.evaluate(() => { ['fullscreenGate', 'kcStartupSummary', 'kcPinLockOverlay', 'kcStartkarteOverlay'].forEach((id) => { const e = document.getElementById(id); if (e) e.style.display = 'none'; }); });
  k = await karte();
  p(`${ort}: offener Bon übersteht einen Neustart der Kasse`, k && k.bons === 1);
  // Schalter unter MEHR
  await s.evaluate(() => el('moreDialog').showModal()); await s.waitForTimeout(100);
  const schalter = await s.evaluate(() => document.getElementById('kcFertigSchalter')?.textContent || '');
  p(`${ort}: Schalter unter ••• MEHR zeigt „an“`, /Zum Fertigmachen: an/.test(schalter), schalter);
  // KC-KASSE-MEHR-EINSTELLUNGEN: der Schalter wird jetzt im Reiter „Einstellungen“ bedient (derselbe Schalter dahinter)
  await s.tap('#kcMehrReiter [data-kc-reiter="einstellungen"]'); await s.tap('#kcMehrEinst [data-kc-zeile="fertig"] [data-kc-wert="aus"]'); await s.waitForTimeout(100);
  p(`${ort}: Schalter auf „aus“ → Karte weg, MEHR-Fenster bleibt offen`, /: aus/.test(await s.evaluate(() => document.getElementById('kcFertigSchalter').textContent)) && !(await karte()) && await s.evaluate(() => el('moreDialog').open));
  await s.evaluate(() => el('moreDialog').close());
  await tippe(ids[0], 1); await s.evaluate(() => checkoutSale('button')); await s.waitForTimeout(800);
  await s.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  p(`${ort}: ausgeschaltet → nach BAR keine Karte`, !(await karte()));
  p(`${ort}: keine JS-Fehler`, jsf.length === 0, jsf.join(' | ').slice(0, 300));
  await s.close();
}
(async () => {
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const basis = `http://127.0.0.1:${srv.address().port}`;
  const b = await chromium.launch();
  try { await lauf(b, basis, 'pos'); await lauf(b, basis, 'schulung/pos'); }
  finally { await b.close(); srv.close(); }
  // Pfand, Rabatt, Gutschein werden nicht angezeigt (Regel ohne Browser)
  const vm = require('vm'), ctx = { window: {}, document: { addEventListener() {}, readyState: 'complete', head: { appendChild() {} }, createElement: () => ({}), getElementById: () => null, querySelector: () => null }, localStorage: { getItem: () => null, setItem() {} }, setTimeout, addEventListener() {} };
  ctx.window = ctx; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(W, 'pos/kc-fertigmachen.js'), 'utf8'), ctx);
  const z = ctx.KCFertigmachen.zeilenAusBon({ items: [{ name: 'Glühwein', qty: 2, lineTotal: 7 }, { name: 'Pfand Tasse', qty: 2, lineTotal: 6, category: 'Pfand' }, { id: 'DISCOUNT', name: 'Rabatt 10 %', qty: 1, lineTotal: -1, discountLine: true }, { name: 'Gutschein', qty: 1, lineTotal: -5, voucherCredit: { code: 'x' } }, { name: 'Glühwein', qty: 1, lineTotal: 3.5 }] });
  p('Pfand, Rabatt, Gutschein ausgeblendet; gleiche Artikel zusammengefasst', z.length === 1 && z[0].n === 'Glühwein' && z[0].q === 3, JSON.stringify(z));
  p('Schulungs-Kopie identisch', fs.readFileSync(path.join(W, 'pos/kc-fertigmachen.js'), 'utf8') === fs.readFileSync(path.join(W, 'schulung/pos/kc-fertigmachen.js'), 'utf8'));
  for (const f of ['pos/index.html', 'schulung/pos/index.html']) p(`${f}: lädt kc-fertigmachen.js`, fs.readFileSync(path.join(W, f), 'utf8').includes("'kc-fertigmachen.js?build=1.3.0'"));
  for (const f of ['pos/service-worker.js', 'schulung/pos/service-worker.js']) p(`${f}: Zwischenspeicher kennt kc-fertigmachen.js`, fs.readFileSync(path.join(W, f), 'utf8').includes('"./kc-fertigmachen.js?build=1.3.0"'));
  console.log(fehler ? `\n${fehler} von ${n} FEHLER` : `\nAlles OK (${n})`);
  process.exit(fehler ? 1 : 0);
})();
