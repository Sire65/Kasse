/* KC-NAMEN-OHNE-SKRIPT (18.12.2026, Prüfung Punkt 14): Artikel-, Warengruppen-, Bediener- und Kassennamen (auch aus Importen
   und von Kassen gemeldeten Verkäufen) landeten an vielen Stellen ungefiltert in der Seite. Ein präpariertes Paket hätte so
   Skript in Kasse oder PC-Manager ausführen können.
   Der Test setzt präparierte Namen ein, zeichnet die betroffenen Ansichten und prüft: es wird KEIN Skript ausgeführt und
   KEIN fremdes Element eingeschleust; der Name steht stattdessen als lesbarer Text da.
   Kasse + Schulungskasse, PC-Manager + Schulungs-Manager (ohne Server, Netzsperre). */
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
// Der präparierte Name: bricht aus Text UND aus Attributen aus und würde ein Bild mit Skript einschleusen.
const BOESE = (marke) => `Test"><img class="kc-eingeschleust" data-marke="${marke}" src="x" onerror="window.__kcSkript=(window.__kcSkript||[]).concat('${marke}')"><i x="`;
(async () => {
  const PORT = Number(process.env.P || 8974); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
  const seiteOeffnen = async (pfad, warte) => {
    const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1400, height: 900 } });
    await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
    await c.routeWebSocket(/.*/, (ws) => ws.close());
    await c.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
    const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
    await p.goto(`http://127.0.0.1:${PORT}/${pfad}/index.html`); await p.waitForTimeout(warte);
    return { c, p, js };
  };
  const ergebnis = (p) => p.evaluate(() => ({ skript: (window.__kcSkript || []).slice(), eingeschleust: [...document.querySelectorAll('.kc-eingeschleust')].map((x) => x.dataset.marke) }));
  try {
    for (const seite of ['pos', 'schulung/pos']) {
      const k = await seiteOeffnen(seite, 2600);
      await k.p.getByText('KASSE STARTEN').click({ timeout: 1500 }).catch(() => {}); await k.p.waitForTimeout(400);
      const gezeichnet = await k.p.evaluate(async (quelle) => {
        const BOESE = new Function('marke', 'return `' + quelle + '`');
        document.querySelectorAll('dialog[open]').forEach((d) => d.close());
        const fertig = [], versuch = async (name, fn) => { try { await fn(); fertig.push(name); } catch (e) { fertig.push(name + ' (Fehler: ' + e.message.slice(0, 60) + ')'); } };
        const artikel = PRODUCTS.find((x) => x.id === 'grot') || PRODUCTS[0];
        await versuch('Verkauf vorher', async () => { state.cart = []; addConfiguredProduct(artikel, null); state.given = +grossTotal().toFixed(2); await completeSale('cash', { silent: true }); });
        PRODUCTS.forEach((x, i) => { if (i < 6) { x.name = BOESE('artikel'); x.category = i < 3 ? x.category : BOESE('kategorie'); } });
        artikel.image = 'x" onerror="window.__kcSkript=(window.__kcSkript||[]).concat(\'bild\')" data-y="';
        GROUPS.forEach((g, i) => { if (i < 2) { g.name = BOESE('gruppe'); g.shortName = BOESE('gruppe-kurz'); } });
        (state.master.operators || []).forEach((o, i) => { if (i < 2) { if (typeof o === 'object') o.name = BOESE('bediener'); } });
        state.master.registerName = BOESE('kasse'); state.master.operatorName = BOESE('bediener-aktiv');
        await versuch('Warenkorb', async () => { state.cart = []; addConfiguredProduct(artikel, null); renderCart(); });
        await versuch('Optionen', async () => { const mitOption = PRODUCTS.find((x) => (x.optionGroups || x.options || []).length); if (mitOption) { (mitOption.optionGroups || mitOption.options).forEach((g) => (g.choices || []).forEach((o) => { o.name = BOESE('option'); o.icon = BOESE('symbol'); })); openOptions(mitOption); } });
        await versuch('Anzeige-Einstellungen', async () => openDisplaySettings());
        await versuch('Warengruppen-Auswahl', async () => fillCategorySelect());
        await versuch('Letzte Bons', async () => { const t = readTransactions(); if (t.length) { t[t.length - 1].bon = BOESE('bon'); } renderRecentBons(); });
        await versuch('Reklamation', async () => renderComplaintArticles());
        await versuch('Bedienerwahl', async () => document.getElementById('operatorBtn').click());
        await versuch('Angebote', async () => renderOfferTable());
        await versuch('Arbeitsfläche', async () => { if (state.master.workspaceButtons) Object.values(state.master.workspaceButtons).forEach((c) => { if (c && typeof c === 'object') c.label = BOESE('knopf'); }); applyWorkspace(); });
        await versuch('Kopfzeile', async () => renderHeader());
        await versuch('Artikelkacheln', async () => renderProducts());
        await versuch('Warengruppen-Tabelle', async () => renderGroupTable());
        await versuch('Artikel-Tabelle', async () => renderArticleTable());
        await versuch('Berichtsvorschau', async () => renderReportPreview());
        window.__kcExcel = rowsToExcelHtml(BOESE('titel'), [BOESE('kopf')], [[BOESE('zelle'), 1]]);
        await new Promise((r) => setTimeout(r, 900));
        return fertig;
      }, BOESE('${marke}'));
      const e = await ergebnis(k.p);
      pr(`${seite}: Kasse – kein Skript ausgeführt`, e.skript.length === 0, [...new Set(e.skript)].join(','));
      pr(`${seite}: Kasse – kein fremdes Element eingeschleust`, e.eingeschleust.length === 0, [...new Set(e.eingeschleust)].join(','));
      pr(`${seite}: Kasse – die Ansichten wurden gezeichnet (${gezeichnet.filter((x) => !/Fehler/.test(x)).length} von ${gezeichnet.length})`, gezeichnet.filter((x) => !/Fehler/.test(x)).length >= 12, gezeichnet.filter((x) => /Fehler/.test(x)).join(' | ').slice(0, 200));
      const lesbar = await k.p.evaluate(() => document.querySelector('#cartList, .cart-name, [data-cart-index]')?.textContent || document.body.textContent);
      pr(`${seite}: Kasse – der Name steht als lesbarer Text im Warenkorb`, /Test"><img/.test(lesbar));
      const excel = await k.p.evaluate(() => window.__kcExcel || '');
      pr(`${seite}: Kasse – der Excel-Export enthält den Namen nur als Text`, excel.length > 50 && !/<img class="kc-eingeschleust"/.test(excel) && /&lt;img/.test(excel));
      const fk = k.js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR|4739/.test(x));
      pr(`${seite}: Kasse – keine JS-Fehler`, !fk.length, fk.join('|').slice(0, 200));
      await k.c.close();
    }
    for (const seite of ['pc-manager', 'schulung/pc-manager']) {
      const m = await seiteOeffnen(seite, 4500);
      const gezeichnet = await m.p.evaluate(async (quelle) => {
        const BOESE = new Function('marke', 'return `' + quelle + '`');
        const fertig = [], versuch = async (name, fn) => { try { await fn(); fertig.push(name); } catch (e) { fertig.push(name + ' (Fehler: ' + e.message.slice(0, 60) + ')'); } };
        articles.forEach((a, i) => { if (i < 5) { a.name = BOESE('artikel'); if (i > 2) a.category = BOESE('kategorie'); } });
        groups.forEach((g, i) => { if (i < 2) g.name = BOESE('gruppe'); });
        registers.forEach((r, i) => { if (i < 2) r.name = BOESE('kasse'); });
        const jetzt = new Date().toISOString();
        sales.push({ transactionId: 'xss-1', bon: BOESE('bon'), bonNumber: '1', time: jetzt, endTime: jetzt, registerId: registers[0]?.id || 'KASSE-01', registerName: BOESE('kassenname'), operator: BOESE('bediener'), source: BOESE('quelle'), type: 'sale', method: 'cash', payment: 'cash', total: 4, due: 4, items: [{ id: articles[0].id, name: BOESE('position'), qty: 1, price: 4, unitTotal: 4, lineTotal: 4, category: 'Speisen' }] });
        closings.push({ closingId: 'xss-c', registerId: 'KASSE-01', registerName: BOESE('abschluss-kasse'), createdAt: jetzt, expectedCash: 1, countedCash: 1 });
        for (const [name, fn] of [['Artikel', () => renderArticles()], ['Warengruppen', () => { renderGroups(); fillCategories(); }], ['Pfandgruppen', () => renderDepositGroups()], ['Bericht', () => renderReport()], ['Übersicht', () => renderDashboard()], ['Etiketten', () => fillLabelArticles()], ['Abschlüsse', () => renderClosings()], ['Bediener-Karten', () => renderOperatorQrCards()], ['Funktionen', () => renderFeatureConfig()], ['Geschäftsjahr', () => renderBusinessYear()], ['Kassen', () => renderRegisters()], ['Übungsbuchungen', () => renderPractice()], ['Etikett', () => { fillLabelArticles(); renderLabelPreview(); }], ['Import-Protokoll', () => { exchangeLog.unshift({ time: jetzt, packageId: BOESE('paket'), type: BOESE('art'), source: BOESE('quelle'), result: BOESE('ergebnis'), details: BOESE('details') }); renderExchangeLog(); }], ['Vor-Ort-Änderungen', () => { posAdminAudit.unshift({ time: jetzt, registerName: BOESE('kasse'), actor: BOESE('wer'), loginMethod: BOESE('wie'), action: BOESE('was'), result: BOESE('ergebnis') }); renderPosAdminAudit(); }], ['Import-Vorschau', () => renderExchangePreview({ sourceSystem: BOESE('quelle'), packageType: BOESE('paketart'), packageId: BOESE('paket-id'), createdAt: jetzt, data: {} })]]) await versuch(name, async () => fn());
        document.querySelectorAll('.nav button, [data-view]').forEach((knopf, i) => { if (i < 60) { try { knopf.click(); } catch (e) { /* weiter */ } } });
        await new Promise((r) => setTimeout(r, 1500));
        return fertig;
      }, BOESE('${marke}'));
      const e = await ergebnis(m.p);
      pr(`${seite}: Manager – kein Skript ausgeführt`, e.skript.length === 0, [...new Set(e.skript)].join(','));
      pr(`${seite}: Manager – kein fremdes Element eingeschleust`, e.eingeschleust.length === 0, [...new Set(e.eingeschleust)].join(','));
      pr(`${seite}: Manager – die Ansichten wurden gezeichnet (${gezeichnet.filter((x) => !/Fehler/.test(x)).length} von ${gezeichnet.length})`, gezeichnet.filter((x) => !/Fehler/.test(x)).length >= 12, gezeichnet.filter((x) => /Fehler/.test(x)).join(' | ').slice(0, 240));
      const lesbar = await m.p.evaluate(() => document.getElementById('articleBody')?.textContent || '');
      pr(`${seite}: Manager – der Name steht als lesbarer Text in der Artikelliste`, /Test"><img/.test(lesbar));
      await m.c.close();
    }
  } finally { await b.close(); s.close(); }
  console.log(f ? `\n${f} FEHLER von ${n}` : `\nALLES OK (${n} Prüfungen)`); process.exit(f ? 1 : 0);
})();
