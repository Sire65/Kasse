/* KC-MANAGER-UMSATZ-WIE-KASSE im echten PC-Manager (und Schulungs-PC-Manager), ohne Netz:
   - Dashboard „Gesamtumsatz“ = Summe der Bonbeträge mit Pfand (wie Tagesabschluss / Club-App „Umsatz laut Kasse“)
   - Kasten „So setzt sich der Gesamtumsatz zusammen“: Speisen und Getränke + Pfand ausgegeben − Pfand zurückgezahlt = Gesamtumsatz
   - Pfandrückgaben-Kachel zählt weiterhin nur Rückgaben; Warengruppen-Kreis ohne negatives Pfand; Umsatz nach Kasse summiert richtig
   - schlanker Bon ohne Einzelbeträge: „Nicht aufgeschlüsselt“ sichtbar markiert, Summe stimmt trotzdem
   Aufruf: node tests/manager-umsatz-wie-kasse-browser.test.cjs  (BILD=pfad.png speichert ein Bildschirmfoto) */
try { require.resolve('playwright'); } catch (e) { console.log('  ueberspringen: Playwright nicht installiert'); process.exit(0); }
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0; const pr = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const zeit = (h) => `2026-12-11T${String(h).padStart(2, '0')}:15:00.000Z`;
const pfandBon = (id, k, h) => ({ transactionId: id, bon: id, time: zeit(h), registerId: k, registerName: k === 'KASSE-01' ? 'Kasse 1' : 'Kasse 2', operator: 'Team', type: 'sale', method: 'cash', due: 27, total: 27, items: [
  { id: 'grot', name: 'Glühwein rot', category: 'Getränke', qty: 1, price: 3.5, lineTotal: 5.5, deposits: [{ id: 'glass', name: 'Glaspfand', price: 2 }] },
  { id: 'feuer', name: 'Feuerzangenbowle', category: 'Getränke', qty: 2, price: 5, lineTotal: 18, deposits: [{ id: 'glass', price: 2 }, { id: 'tong', price: 2 }] },
  { id: 'gruenkohl', name: 'Grünkohl', category: 'Speisen', qty: 1, price: 5.5, lineTotal: 5.5, deposits: [] },
  { id: 'glasminus', name: 'Glasrückgabe', category: 'Pfand', qty: 1, price: -2, lineTotal: -2, deposits: [] }] });
const rueckgabe = { transactionId: 'R1', bon: 'R1', time: zeit(19), registerId: 'KASSE-02', registerName: 'Kasse 2', type: 'sale', method: 'cash', due: -4, total: -4, items: [{ id: 'glasminus', name: 'Glasrückgabe', category: 'Pfand', qty: 2, price: -2, lineTotal: -4, deposits: [] }] };
const schlank = { kcSchlank: true, transactionId: 'S1', bon: 'S1', time: zeit(17), registerId: 'KASSE-02', registerName: 'Kasse 2', type: 'sale', method: 'cash', due: 7.5, total: 7.5, items: [{ id: 'grot', name: 'Glühwein rot', category: 'Getränke', qty: 1, price: 3.5 }, { id: 'apfel', name: 'Apfelpunsch', category: 'Getränke', qty: 1, price: 2.5 }] };
const personal = { transactionId: 'P1', bon: 'P1', time: zeit(16), registerId: 'KASSE-01', type: 'personal', method: 'internal-personal', due: 3.5, total: 3.5, items: [{ id: 'grot', name: 'Glühwein rot', qty: 1, price: 3.5, lineTotal: 3.5 }] };
const BONS = [pfandBon('A1', 'KASSE-01', 15), pfandBon('A2', 'KASSE-02', 18), rueckgabe, schlank, personal];
// erwartet: 27 + 27 − 4 + 7,5 = 57,50 (Personal zählt nicht)
(async () => {
  const PORT = Number(process.env.P || 8496); await new Promise((r) => s.listen(PORT, r));
  const b = await chromium.launch({ args: ['--no-proxy-server'] });
  try {
    for (const seite of ['pc-manager', 'schulung/pc-manager']) {
      const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1500, height: 1100 } });
      await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
      const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept());
      await p.addInitScript((bons) => { if (!sessionStorage.getItem('gesetzt')) { localStorage.setItem('kcm_sales', JSON.stringify(bons)); sessionStorage.setItem('gesetzt', '1'); } }, BONS);
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(1800);
      await p.evaluate(() => { try { managerUnlocked = true; } catch (e) { /* */ } document.querySelectorAll('dialog[open]').forEach((d) => d.close()); renderDashboard(); });
      await p.waitForTimeout(300);
      const r = await p.evaluate(() => ({
        umsatz: el('kpiRevenue').textContent, verkaeufe: el('kpiSales').textContent, rueck: el('kpiDeposit').textContent,
        kasten: [...document.querySelectorAll('#umsatzZusammensetzung tr')].map((tr) => [...tr.children].map((x) => x.textContent.replace(/\s+/g, ' ').trim())),
        hinweis: document.querySelector('#umsatzZusammensetzung .hint')?.textContent || '', sichtbar: !el('umsatzZusammensetzung').hidden,
        kassen: Object.fromEntries(Object.entries(aggregate(filteredSales(), (x) => x.registerName || x.registerId)).map(([k, v]) => [k, +v.toFixed(2)])),
        gruppen: Object.fromEntries(Object.entries(aggregate(filteredSales(), (x) => x.virtuell ? x.category : articles.find((a) => a.id === x.id || a.name === x.name)?.category || 'Sonstiges')).map(([k, v]) => [k, +v.toFixed(2)])),
        analyse: window.KCSalesInventoryAnalysisCore.analyze(sales, articles, {}).revenue,
      }));
      const n = seite, zeile = (t) => (r.kasten.find((z) => z[0].startsWith(t)) || [])[1] || '';
      if (seite.startsWith('schulung')) {
        // Schulung bringt eigene Vorführdaten (Pfand dort als eigene Zeilen): Kasten muss zur Kachel passen, nichts offen
        pr(`${n}: Summenzeile = Kachel „Gesamtumsatz“`, zeile('Gesamtumsatz') && r.umsatz.replace(/\s/g, ' ').includes(zeile('Gesamtumsatz').replace(/\s/g, ' ')), `${zeile('Gesamtumsatz')} / ${r.umsatz}`);
        pr(`${n}: Analyse = Kachel`, r.umsatz.replace(/[^\d,]/g, '') === r.analyse.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.').replace(/[^\d,]/g, ''), `${r.analyse} / ${r.umsatz}`);
        pr(`${n}: Vorführdaten ohne „Nicht aufgeschlüsselt“`, !zeile('Nicht aufgeschlüsselt'));
        pr(`${n}: keine Skriptfehler`, js.length === 0, js.join(' | ').slice(0, 200));
        await c.close(); continue;
      }
      pr(`${n}: Gesamtumsatz = Bonbeträge mit Pfand (57,50 €)`, /57,50/.test(r.umsatz), r.umsatz);
      pr(`${n}: Umsatz- und Kundenanalyse rechnet gleich`, Math.abs(r.analyse - 57.5) < 0.001, String(r.analyse));
      pr(`${n}: Kasten Zusammensetzung sichtbar`, r.sichtbar && r.kasten.length >= 4);
      pr(`${n}: Speisen und Getränke 44,00 € (2 × 19,00 + schlanker Bon 6,00)`, /44,00/.test(zeile('Speisen und Getränke')), zeile('Speisen und Getränke'));
      pr(`${n}: Pfand ausgegeben + 20,00 € (6 Stück)`, /\+ 20,00/.test(zeile('Pfand ausgegeben')) && /6 Stück/.test(r.kasten.find((z) => z[0].startsWith('Pfand ausgegeben'))[0]), zeile('Pfand ausgegeben'));
      pr(`${n}: Pfand zurückgezahlt − 8,00 € (4 Stück)`, /− 8,00/.test(zeile('Pfand zurückgezahlt')) && /4 Stück/.test(r.kasten.find((z) => z[0].startsWith('Pfand zurückgezahlt'))[0]), zeile('Pfand zurückgezahlt'));
      pr(`${n}: schlanker Bon als „Nicht aufgeschlüsselt“ 1,50 € markiert`, /1,50/.test(zeile('Nicht aufgeschlüsselt')), zeile('Nicht aufgeschlüsselt'));
      pr(`${n}: Summenzeile 57,50 €`, /57,50/.test(zeile('Gesamtumsatz')), zeile('Gesamtumsatz'));
      pr(`${n}: Hinweis nennt Club-App und Tagesabschluss`, /Club-App/.test(r.hinweis) && /Tagesabschluss/.test(r.hinweis), r.hinweis.slice(0, 80));
      pr(`${n}: Pfandrückgaben-Kachel zählt nur Rückgaben (4)`, r.rueck.trim() === '4', r.rueck);
      pr(`${n}: Umsatz nach Kasse 27,00 / 30,50`, r.kassen['Kasse 1'] === 27 && r.kassen['Kasse 2'] === 30.5, JSON.stringify(r.kassen));
      pr(`${n}: Warengruppe Pfand positiv (+12,00 netto)`, r.gruppen.Pfand === 12, JSON.stringify(r.gruppen));
      pr(`${n}: keine Skriptfehler`, js.length === 0, js.join(' | ').slice(0, 200));
      if (process.env.BILD && seite === 'pc-manager') { await p.evaluate(() => window.scrollTo(0, 0)); await p.screenshot({ path: process.env.BILD, clip: { x: 0, y: 0, width: 1500, height: 900 } }); }
      await c.close();
    }
  } finally { await b.close(); s.close(); }
  console.log(f ? `FEHLER: ${f}` : 'PASS manager-umsatz-wie-kasse-browser'); process.exit(f ? 1 : 0);
})();
