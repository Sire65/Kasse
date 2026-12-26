/* r130 Paket 5 – KC-TAGESGRENZE und KC-PFAND-KENNZEICHEN
   1. Kalendertag in deutscher Zeit: ein Verkauf um 00:30 Uhr (UTC 23:30 am Vortag) gehört zum neuen Tag – im
      Import-Kern, in den Berichten des PC-Managers (Verkäufe, Entnahmen, Trinkgeld) und in „Ohne Umsatz“.
   2. Pfand an der Warengruppe „Pfand“, nicht am Namen: „Rückgabe-Becher Kakao“ (Getränke) ist Ware; die Kachel
      „Pfandrückgaben“ zählt keine Rabattzeilen mehr; alte Zeilen ohne Warengruppe werden weiter am Namen erkannt.
   Aufruf: node tests/tagesgrenze-pfand.test.cjs */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..'), lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };

// ---- Teil 1: Kerne ----------------------------------------------------------------------------------------------------
const S = require('../cores/sales-import-core/sales-import-core.js');
pr('Import-Kern 0.5.10', S.VERSION === '0.5.10', S.VERSION);
pr('Winter: 23:30 UTC = 00:30 Uhr → neuer Tag', S.tag('2026-12-11T23:30:00.000Z') === '2026-12-12', S.tag('2026-12-11T23:30:00.000Z'));
pr('Winter: 22:59 UTC = 23:59 Uhr → gleicher Tag', S.tag('2026-12-11T22:59:00.000Z') === '2026-12-11');
pr('Sommer: 22:30 UTC = 00:30 Uhr → neuer Tag', S.tag('2026-07-01T22:30:00.000Z') === '2026-07-02');
pr('reines Datum bleibt, leer bleibt leer', S.tag('2026-12-11') === '2026-12-11' && S.tag('') === '' && S.tag(undefined) === '');
pr('Pfand an Warengruppe', S.istPfand({ name: 'Becher', category: 'Pfand' }) === true);
pr('„Rückgabe-Becher Kakao“ in Getränke ist kein Pfand', S.istPfand({ name: 'Rückgabe-Becher Kakao', category: 'Getränke' }) === false);
pr('umbenannter Pfandartikel „Glas zurück“ (Pfand) ist Pfand', S.istPfand({ name: 'Glas zurück', category: 'Pfand' }) === true);
pr('alte Zeile ohne Warengruppe: Name entscheidet wie bisher', S.istPfand({ name: 'Glaspfand' }) === true && S.istPfand({ name: 'Glühwein' }) === false);
const zeilen = S.bonZeilen({ betraege: true, total: 6, items: [
  { id: 'kakao', name: 'Rückgabe-Becher Kakao', category: 'Getränke', qty: 1, price: 3, betrag: 3 },
  { id: 'glas', name: 'Glas zurück', category: 'Pfand', qty: 1, price: -2, betrag: -2 },
  { id: 'gw', name: 'Glühwein', category: 'Getränke', qty: 1, price: 3.5, betrag: 5.5, pfand: 2 }] });
pr('Bonzeilen: Kakao-Becher ist Ware, „Glas zurück“ ist Pfand zurück', zeilen[0].anteil === 'ware' && zeilen[1].anteil === 'pfandZurueck', zeilen.map((z) => z.anteil).join(','));
const A = (() => { global.window = global; require('../cores/sales-inventory-analysis-core/sales-inventory-analysis-core.js'); return global.KCSalesInventoryAnalysisCore; })();
pr('Analyse-Kern 0.1.4', A.VERSION === '0.1.4', A.VERSION);
const an = A.analyze([{ transactionId: 'x', bon: '1', time: '2026-12-11T12:00:00Z', total: 1, items: [{ id: 'kakao', name: 'Rückgabe-Becher Kakao', category: 'Getränke', qty: 1, price: 3 }, { id: 'glas', name: 'Glas zurück', category: 'Pfand', qty: 1, price: -2 }] }], [], {});
const artikel = an.byArticleRevenue.map(([k]) => k);
pr('Analyse: Kakao-Becher in den Top-Artikeln, „Glas zurück“ nicht', artikel.includes('Rückgabe-Becher Kakao') && !artikel.includes('Glas zurück'), artikel.join(','));
const K = require('../cores/dsfinvk-export-core/dsfinvk-export-core.js');
pr('Export-Kern 1.5.3 mit gleicher Regel', K.VERSION === '1.5.3' && /istPfandName=it=>it\?\.category\?it\.category==="Pfand"/.test(lies('cores/dsfinvk-export-core/dsfinvk-export-core.js')));
for (const c of ['sales-import-core', 'sales-inventory-analysis-core']) pr(`Schulung: ${c} gleich`, lies(`cores/${c}/${c}.js`) === lies(`schulung/cores/${c}/${c}.js`));
for (const d of ['pc-manager', 'schulung/pc-manager']) {
  const h = lies(d + '/index.html'), a = lies(d + '/app.js');
  pr(`${d}: lädt Kerne 0.5.10 / 0.1.4, Sonderbuchungen 1.0.7`, h.includes('sales-import-core.js?build=0.5.10') && h.includes('sales-inventory-analysis-core.js?build=0.1.4') && h.includes('kc-sonderbuchungen.js?build=1.0.7'));
  pr(`${d}: Berichte nutzen keinen UTC-Tag mehr`, !/String\((t|item)\.time\)\.slice\(0,10\)/.test(a), (a.match(/String\((t|item)\.time\)\.slice\(0,10\)/g) || []).length + ' Stellen');
  pr(`${d}: Sonderbuchungen mit deutschem Tag`, !/String\(x\.time \|\| ''\)\.slice\(0, 10\)/.test(lies(d + '/kc-sonderbuchungen.js')));
}

// ---- Teil 2: echter PC-Manager -------------------------------------------------------------------------------------------
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('  Browserteil übersprungen: Playwright fehlt'); }
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const BONS = [
  { transactionId: 'N1', bon: 'N1', time: '2026-12-11T23:30:00.000Z', registerId: 'KASSE-01', registerName: 'Kasse 1', operator: 'Team', type: 'sale', method: 'cash', due: 5.5, total: 5.5, items: [{ id: 'grot', name: 'Glühwein rot', category: 'Getränke', qty: 1, price: 3.5, lineTotal: 5.5, deposits: [{ id: 'glass', name: 'Glaspfand', price: 2 }] }] },
  { transactionId: 'T1', bon: 'T1', time: '2026-12-11T12:00:00.000Z', registerId: 'KASSE-01', registerName: 'Kasse 1', operator: 'Team', type: 'sale', method: 'cash', due: 7, total: 7, items: [
    { id: 'kakao', name: 'Rückgabe-Becher Kakao', category: 'Getränke', qty: 2, price: 4, lineTotal: 8, deposits: [] },
    { id: 'RABATT', name: 'Rabatt 1 €', category: 'Rabatt', discountLine: true, qty: 1, price: -1, lineTotal: -1, deposits: [] }] },
  { transactionId: 'R1', bon: 'R1', time: '2026-12-11T15:00:00.000Z', registerId: 'KASSE-02', registerName: 'Kasse 2', operator: 'Team', type: 'sale', method: 'cash', due: -4, total: -4, items: [{ id: 'glasminus', name: 'Glas zurück', category: 'Pfand', qty: 2, price: -2, lineTotal: -4, deposits: [] }] },
];
const TIPPS = [{ registerId: 'KASSE-01', registerName: 'Kasse 1', time: '2026-12-11T23:40:00.000Z', bonNumber: 'N1', amount: 0.5, source: 'Rückgeld' }];
(async () => {
  if (chromium) {
    const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
    await new Promise((r) => s.listen(0, '127.0.0.1', r)); const PORT = s.address().port;
    const b = await chromium.launch({ args: ['--no-proxy-server'] });
    try {
      const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1500, height: 1100 }, timezoneId: 'Europe/Berlin' });
      await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
      const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept());
      await p.addInitScript(([bons, tipps]) => { if (!sessionStorage.getItem('gesetzt')) { localStorage.setItem('kcm_sales', JSON.stringify(bons)); localStorage.setItem('kcm_tips', JSON.stringify(tipps)); sessionStorage.setItem('gesetzt', '1'); } }, [BONS, TIPPS]);
      await p.goto(`http://127.0.0.1:${PORT}/pc-manager/index.html`); await p.waitForTimeout(1800);
      const r = await p.evaluate(() => {
        try { managerUnlocked = true; } catch (e) { /* */ } document.querySelectorAll('dialog[open]').forEach((d) => d.close());
        const tag = (von, bis) => { el('rFrom').value = von; el('rTo').value = bis; return [...new Set(filteredSales().map((x) => x.bon))].sort().join(','); };
        const am12 = tag('2026-12-12', '2026-12-12'), am11 = tag('2026-12-11', '2026-12-11');
        el('rFrom').value = ''; el('rTo').value = ''; renderDashboard();
        const artikel = filteredSales().filter((x) => !x.virtuell && !kcIstPfand(x) && x.anteil !== 'rabatt' && !x.discountLine).map((x) => x.name);
        let tippTag = '';
        try { el('rDataType').value = 'tips'; el('rFrom').value = '2026-12-12'; el('rTo').value = '2026-12-12'; renderReport(); tippTag = el('reportBody').textContent; } catch (e) { tippTag = 'Fehler ' + e.message; }
        return { am12, am11, rueck: el('kpiDeposit').textContent.trim(), artikel, tippTag, tippeGeladen: (typeof managerTips !== 'undefined' ? managerTips.length : -1) };
      });
      pr('Bericht 12.12.: Verkauf um 00:30 Uhr dabei', r.am12 === 'N1', r.am12);
      pr('Bericht 11.12.: Verkauf um 00:30 Uhr nicht mehr beim Vortag', r.am11 === 'R1,T1', r.am11);
      pr('Kachel „Pfandrückgaben“ = 2 (Rabattzeile und Kakao-Becher zählen nicht)', r.rueck === '2', r.rueck);
      pr('Top-Artikel: Kakao-Becher dabei, „Glas zurück“ und Rabatt nicht', r.artikel.includes('Rückgabe-Becher Kakao') && !r.artikel.includes('Glas zurück') && !r.artikel.some((x) => /Rabatt/.test(x)), r.artikel.join(','));
      if (r.tippeGeladen > 0) pr('Trinkgeld um 00:40 Uhr steht beim 12.12.', /2026-12-12/.test(r.tippTag) && /Trinkgeld/.test(r.tippTag), r.tippTag.slice(0, 120));
      else console.log('  Hinweis: Trinkgeldliste nicht aus dem Speicher geladen – Trinkgeld-Prüfung übersprungen');
      pr('keine Skriptfehler', js.length === 0, js.join(' | ').slice(0, 200));
      await c.close();
    } finally { await b.close(); s.close(); }
  }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
