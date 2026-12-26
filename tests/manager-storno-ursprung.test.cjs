/* KC-MANAGER-STORNO-URSPRUNG (18.12.2026, Prüfung Punkt 2): Storno eines Personal-/Helfer-/Kontobons im PC-Manager.
   Vorher: Kasse 8,00 EUR Umsatz, PC-Manager −4,00 EUR; „Auf Konto“ 40 statt 0 EUR; stornierter Personalbon blieb stehen.
   Teil 1 (ohne Browser, Sales-Import-Core 0.5.0): originalType bleibt erhalten, auch im Kompaktspeicher; alter Speicher lesbar;
           ein schon gespeicherter Gegenbon ohne Herkunft wird beim nächsten Abholen ersetzt, nie doppelt.
   Teil 2 (PC-Manager und Schulungs-PC-Manager im Browser, Netzsperre): Umsatz 8,00 EUR wie an der Kasse; Personal 0, Konto 0. */
const assert = require('node:assert/strict');
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const z = (id, extra) => ({ transactionId: id, bon: id, time: '2026-12-11T18:00:00Z', registerId: 'KASSE-01', registerName: 'Kasse 1', operator: 'Test', ...extra });
const ware = (betrag) => [{ id: 'gruenkohl', name: 'Grünkohl', category: 'Speisen', qty: betrag < 0 ? -1 : 1, price: Math.abs(betrag), lineTotal: betrag, deposits: [] }];
const BONS = [
  z('V1', { type: 'sale', method: 'cash', due: 8, total: 8, items: ware(8) }),
  z('P1', { type: 'personal', method: 'personal', due: 12, total: 12, items: ware(12) }),
  z('P1S', { type: 'reversal', originalType: 'personal', originalTransactionId: 'P1', method: 'personal', due: -12, total: -12, items: ware(-12) }),
  z('K1', { type: 'sale', method: 'account-charge', due: 20, total: 20, items: ware(20) }),
  z('K1S', { type: 'reversal', originalType: 'sale', originalTransactionId: 'K1', method: 'account-charge', due: -20, total: -20, items: ware(-20) }),
  z('H1', { type: 'helfer', helperGroup: 'Feuerwehr', method: 'helfer', due: 5, total: 5, items: ware(5) }),
  z('H1S', { type: 'reversal', originalType: 'helfer', originalTransactionId: 'H1', method: 'helfer', due: -5, total: -5, items: ware(-5) }),
];
for (const ordner of ['', 'schulung/']) {
  const core = require(path.join(W, ordner, 'cores/sales-import-core/sales-import-core.js'));
  const na = ordner || 'haupt/';
  pr(`${na} Core 0.5.10`, core.VERSION === '0.5.10', core.VERSION);
  const t = core.transaction(BONS[2]);
  pr(`${na} originalType bleibt beim Import erhalten`, t.originalType === 'personal' && t.type === 'reversal');
  pr(`${na} normaler Verkauf bekommt kein originalType`, !('originalType' in core.transaction(BONS[0])));
  const alle = BONS.map((b) => core.transaction(b)), rund = core.unpack(JSON.parse(JSON.stringify(core.pack(alle))));
  let gleich = true; try { assert.deepEqual(rund, alle); } catch (e) { gleich = false; }
  pr(`${na} Kompaktspeicher hin und zurück verlustfrei (mit Herkunft, Helfergruppe, Beträgen)`, gleich);
  // alter Kompaktspeicher (vor 0.5.0: höchstens 12 Stellen) bleibt lesbar
  const alt = core.pack(alle); alt.d = alt.d.map((r) => r.slice(0, 12));
  const altGelesen = core.unpack(alt);
  pr(`${na} alter Speicher ohne Herkunft bleibt lesbar`, altGelesen.length === 7 && altGelesen[5].helperGroup === 'Feuerwehr' && altGelesen[0].betraege === true && !altGelesen[2].originalType);
  const m = core.merge(altGelesen, BONS, {});
  pr(`${na} nächstes Abholen ergänzt die Herkunft, nichts doppelt`, m.transactions.length === 7 && m.transactions[2].originalType === 'personal' && m.transactions[6].originalType === 'helfer' && m.updated === 3 && m.added === 0, `updated ${m.updated}, added ${m.added}`);
  const m2 = core.merge(m.transactions, BONS, {});
  pr(`${na} nochmaliges Abholen ändert nichts mehr`, m2.updated === 0 && m2.added === 0 && m2.transactions.length === 7);
  // ein Vorgang MIT Beträgen wird nie durch einen OHNE Beträge ersetzt
  const ohne = { ...BONS[2] }; delete ohne.due; ohne.betraege = false;
  const m3 = core.merge([core.transaction({ ...BONS[2], originalType: undefined })], [ohne], {});
  pr(`${na} Vorgang mit Beträgen wird nicht durch einen ohne Beträge ersetzt`, m3.transactions[0].betraege === true && m3.updated === 0);
}
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); }); });
(async () => {
  const PORT = Number(process.env.P || 8962); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
  try {
    for (const seite of ['pc-manager', 'schulung/pc-manager']) {
      const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1700, height: 1100 } });
      await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
      await c.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(4000);
      const r = await p.evaluate((bons) => {
        document.querySelectorAll('dialog[open]').forEach((d) => d.close());
        sales = window.KCSalesImportCore.merge([], bons, {}).transactions;
        ['rRegister', 'rGroup', 'rFrom', 'rTo', 'rOperator', 'rPayment'].forEach((id) => { const e = document.getElementById(id); if (e) e.value = ''; });
        const zeilen = filteredSales(), umsatz = Math.round(zeilen.reduce((sum, x) => sum + Number(x.betrag ?? x.price * x.qty), 0) * 100) / 100;
        const d = window.KCSonderbuchungen.daten();
        const tb = document.createElement('tbody'); window.KCSonderbuchungen.tabelle('personal', tb);
        return { core: window.KCSalesImportCore.VERSION, umsatz, bons: [...new Set(zeilen.map((x) => x.bon))].sort(), personal: d.personalWert, helfer: d.helferWert, konto: d.kontoWert, personalVorg: d.personal.length, liste: tb.textContent };
      }, BONS);
      pr(`${seite}: lädt Core 0.5.10`, r.core === '0.5.10', r.core);
      pr(`${seite}: Umsatz 8,00 EUR wie an der Kasse (vorher −4,00)`, r.umsatz === 8, String(r.umsatz));
      pr(`${seite}: Personal-/Helferbon und ihre Stornos stehen nicht im Umsatz`, r.bons.join() === 'K1,K1S,V1', r.bons.join());
      pr(`${seite}: Sonderbuchungen – Personal 0, Helfer 0, Auf Konto 0 (vorher 12 / 5 / 40)`, r.personal === 0 && r.helfer === 0 && r.konto === 0, JSON.stringify([r.personal, r.helfer, r.konto]));
      pr(`${seite}: Einzelliste zeigt den Storno als „Storno“`, /Storno · Test · Grünkohl/.test(r.liste), r.liste.slice(0, 120));
      pr(`${seite}: keine JS-Fehler`, !js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR|4739/.test(x)).length, js.join('|').slice(0, 200));
      await c.close();
    }
  } finally { await b.close(); s.close(); }
  console.log(f ? `\n${f} FEHLER von ${n}` : `\nALLES OK (${n} Prüfungen)`); process.exit(f ? 1 : 0);
})();
