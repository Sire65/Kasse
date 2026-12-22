/* KC-KASSE-STEUERSATZ-AM-BON: Der Steuersatz des Artikels steht nach dem Verkauf in der Bonzeile (Feld taxRate).
   Echt im Browser, Kasse und Schulungskopie. Ohne hinterlegten Steuersatz bleibt das Feld weg - es wird nichts geraten. */
try { require.resolve('playwright'); } catch (e) { console.log('  ueberspringen: Playwright nicht installiert'); process.exit(0); }
const { ohneUebungszwang } = require('./hilfe-kasse-browser.cjs');   // r167: Schulungskasse bucht sonst nur Übungsbons
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..'), PORT = 8767;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end('x'); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let fehler = 0, anzahl = 0; const pr = (n, b, z = '') => { anzahl++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) fehler++; };

async function verkaufe(p, id) {
  return p.evaluate((id) => new Promise((fertig, fehl) => {
    const tr = () => state.master.trainingMode ? readTrainingTransactions() : readTransactions();
    const prod = PRODUCTS.find((x) => x.id === id); addConfiguredProduct(prod, null);
    const vorher = tr().length, t0 = performance.now();
    document.getElementById('payBtn').click();
    const warte = () => { if (tr().length > vorher && state.cart.length === 0 && !state.saleInProgress) { const d = document.getElementById('messageDialog'); if (d?.open) d.close(); document.getElementById('kcBonFrage')?.remove(); const r = tr(); return fertig(r[r.length - 1]); } if (performance.now() - t0 > 6000) return fehl(new Error('Verkauf nicht abgeschlossen')); setTimeout(warte, 10); }; warte();
  }), id);
}

(async () => {
  await new Promise((r) => s.listen(PORT, r));
  const b = await chromium.launch();
  try {
    for (const seite of ['pos', 'schulung/pos']) {
      const ctx = await ohneUebungszwang(b.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' })), p = await ctx.newPage(), js = [];
      p.on('pageerror', (e) => js.push(e.message));
      await p.addInitScript(() => { if (!sessionStorage.getItem('kc_test_init')) { sessionStorage.setItem('kc_test_init', '1'); localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); localStorage.setItem('kc_offers_v100', '[]'); } });
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(1400);
      await p.evaluate(() => { const k = [...document.querySelectorAll('button')].find((x) => /KASSE STARTEN/i.test(x.textContent)); if (k) k.click(); });
      await p.waitForTimeout(1200);
      const ids = await p.evaluate(() => { const frei = PRODUCTS.filter((x) => x.category !== 'Pfand' && !x.isPackage && Number(x.price) > 0); frei[0].taxRate = 19; frei[1].taxRate = 7; delete frei[2].taxRate; frei[3].taxRate = ''; return frei.slice(0, 4).map((x) => x.id); });
      const b19 = await verkaufe(p, ids[0]), b7 = await verkaufe(p, ids[1]), ohne = await verkaufe(p, ids[2]), leer = await verkaufe(p, ids[3]);
      const z = (rec, id) => rec.items.find((i) => i.id === id);
      pr(`${seite}: Artikel mit 19 % -> Bonzeile trägt taxRate 19`, z(b19, ids[0])?.taxRate === 19, JSON.stringify(z(b19, ids[0])?.taxRate));
      pr(`${seite}: Artikel mit 7 % -> Bonzeile trägt taxRate 7`, z(b7, ids[1])?.taxRate === 7);
      pr(`${seite}: Artikel ohne Steuersatz -> kein Feld (nichts geraten)`, !!z(ohne, ids[2]) && !('taxRate' in z(ohne, ids[2])) && !!z(leer, ids[3]) && !('taxRate' in z(leer, ids[3])));
      pr(`${seite}: Betrag und Bonnummer unverändert plausibel`, b19.due > 0 && /^\d{6}$/.test(String(b19.bon)) && Number(b7.bon) === Number(b19.bon) + 1, `${b19.bon} ${b19.due}`);
      // Der Satz am Bon bleibt, auch wenn der Artikel danach geändert wird
      const spaeter = await p.evaluate((id) => { PRODUCTS.find((x) => x.id === id).taxRate = 7; const r = state.master.trainingMode ? readTrainingTransactions() : readTransactions(); return r.find((x) => x.items.some((i) => i.id === id)).items.find((i) => i.id === id).taxRate; }, ids[0]);
      pr(`${seite}: spätere Änderung am Artikel ändert den gespeicherten Bon nicht`, spaeter === 19);
      const pruef = await p.evaluate(async () => { const r = state.master.trainingMode ? readTrainingTransactions() : readTransactions(); const l = await inspectLedger(r, 'Umsatz'); return l.status; });
      pr(`${seite}: Bon-Prüfkette bleibt gültig`, pruef === 'pass', pruef);
      const schlank = await p.evaluate((rec) => kcSchlankerBon(rec).items[0], b19);
      pr(`${seite}: auch der schlanke Bon (Meldung an den PC-Manager) behält den Steuersatz`, schlank.taxRate === 19 && schlank.id === ids[0]);
      const sonder = await p.evaluate(() => [kcMitSteuersatz({ id: 'DISCOUNT', discountLine: true, price: -1 }), kcMitSteuersatz({ id: 'VOUCHER-1', voucherCredit: { code: '1' } }), kcMitSteuersatz({ id: 'divers' })].map((x) => 'taxRate' in x));
      pr(`${seite}: Rabatt, Gutschein und „Divers“ bekommen keinen Steuersatz`, sonder.every((x) => x === false));
      const paket = await p.evaluate((ids) => { PRODUCTS.find((x) => x.id === ids[0]).taxRate = 19; return [kcMitSteuersatz({ id: 'PKG', components: [{ id: ids[1] }, { id: ids[1] }] }), kcMitSteuersatz({ id: 'PKG', components: [{ id: ids[0] }, { id: ids[1] }] }), kcMitSteuersatz({ id: 'REFUND-' + ids[1] })]; }, ids);
      pr(`${seite}: Paket: Satz je Bestandteil; Zeilensatz nur wenn alle gleich; Reklamation nimmt den Satz des Artikels`, paket[0].taxRate === 7 && paket[0].components[0].taxRate === 7 && !('taxRate' in paket[1]) && paket[1].components[0].taxRate === 19 && paket[1].components[1].taxRate === 7 && paket[2].taxRate === 7, JSON.stringify(paket).slice(0, 200));
      const pfand = await p.evaluate((ids) => [kcMitSteuersatz({ id: ids[0], deposits: [{ id: 'glass', name: 'Glaspfand', price: 2 }] }), kcMitSteuersatz({ id: ids[1], deposits: [{ id: 'teller', name: 'Geschirrpfand', price: 2 }] }), kcMitSteuersatz({ id: ids[2], deposits: [{ id: 'glass', price: 2 }] }), kcMitSteuersatz({ id: 'PKG', components: [{ id: ids[0] }, { id: ids[1] }], deposits: [{ id: 'glass', price: 2, componentId: ids[0] }, { id: 'teller', price: 2, componentId: ids[1] }] })], ids);
      pr(`${seite}: Pfand folgt der Ware: 19 % -> Pfand 19 %, 7 % -> Pfand 7 %`, pfand[0].deposits[0].taxRate === 19 && pfand[1].deposits[0].taxRate === 7 && pfand[0].deposits[0].price === 2, JSON.stringify(pfand[0].deposits));
      pr(`${seite}: Ware ohne Steuersatz -> Pfand ohne Steuersatz; Paket: Pfand folgt seinem Bestandteil`, !('taxRate' in pfand[2].deposits[0]) && pfand[3].deposits[0].taxRate === 19 && pfand[3].deposits[1].taxRate === 7);
      pr(`${seite}: keine JS-Fehler`, js.length === 0, js.join('|').slice(0, 200));
      await ctx.close();
    }
  } finally { await b.close(); s.close(); }
  console.log(fehler ? `\n${fehler} FEHLER von ${anzahl}` : `\nALLES OK (${anzahl} Prüfungen)`); process.exit(fehler ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
