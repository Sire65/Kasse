/* KC-PRUEFUNG-ZWEI, Paket 2 (19.12.2026, r126): weitere Befunde der zweiten Prüfung von Kasse und PC-Manager.
   Kasse: Rabatt auf alle Artikel gilt auch für später getippte · „Andere Menge“ nur ganze Zahl 1–999 · „Gegeben“ verfällt mit
   dem geleerten Bon · Reklamation nimmt nur das wirklich Reklamierte aus dem Bon · Gutschein ausstellen mit Rückfrage ·
   ein Kassenfenster auch bei …/pos/ und …/pos/index.html, „?training“ ist keine Ausnahme mehr · Namen gefiltert ·
   kein „Kein Bon“ durch den zweiten Tipp eines Doppeltipps.
   PC-Manager: Löschen mit Rückfrage · Auswertung.csv für deutsches Excel · Vollbackup vollständiger, Wiederherstellen sichert vorher ·
   halbe Portionen bleiben im Import erhalten · Finanzamt-Export enthält zurückgebuchtes Trinkgeld.
   Ohne echten Server (Netzsperre). */
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), vm = require('vm');
const W = path.join(__dirname, '..');
const lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');
const OHNE_ECHTSERVER = ['--no-proxy-server', '--host-resolver-rules=MAP *.supabase.co 0.0.0.0, MAP *.supabase.com 0.0.0.0, MAP *.workers.dev 0.0.0.0, MAP speed.cloudflare.com 0.0.0.0, MAP api.github.com 0.0.0.0'];
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { let p = path.join(W, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith(path.sep) || (fs.existsSync(p) && fs.statSync(p).isDirectory())) p = path.join(p, 'index.html'); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };

(async () => {
  /* ---- Kerne (ohne Browser) ---- */
  for (const ordner of ['cores', 'schulung/cores']) {
    const box = { window: { KCReleaseManifest: { register() {} } } }; box.globalThis = box.window; vm.createContext(box);
    vm.runInContext(lies(ordner + '/sales-import-core/sales-import-core.js'), box);
    const core = box.window.KCSalesImportCore || box.KCSalesImportCore;
    const bon = { transactionId: 'a1', bon: '000001', time: '2026-12-19T12:00:00.000Z', registerId: 'KASSE-01', registerName: 'Kasse 1', operator: 'Team', type: 'sale', method: 'cash', total: 6, items: [{ id: 'gruenkohl', name: 'Grünkohl', qty: 1, price: 3, portionFactor: 0.5 }, { id: 'grot', name: 'Glühwein rot', qty: 1, price: 3.5 }] };
    const zurueck = core.parseStorage(core.stringifyStorage([bon]));
    pr(`${ordner}: halbe Portion bleibt im Import und im kompakten Speicher erhalten`, zurueck[0].items[0].portionFactor === 0.5 && zurueck[0].items[1].portionFactor === undefined && core.VERSION === '0.5.10', JSON.stringify(zurueck[0].items));
    const alt = core.parseStorage(JSON.stringify({ format: 'KC_SALES_COMPACT_V1', a: [['grot', 'Glühwein rot']], r: [['KASSE-01', 'Kasse 1']], o: ['Team'], m: ['cash'], y: ['sale'], d: [['x', '000001', '2026-12-19T12:00:00.000Z', 0, 0, 0, 0, 0, 3.5, [[0, 1, 3.5]]]] }));
    pr(`${ordner}: alter kompakter Speicher bleibt lesbar`, alt.length === 1 && alt[0].items[0].qty === 1 && alt[0].items[0].portionFactor === undefined);
  }
  {
    const K = require('../cores/dsfinvk-export-core/dsfinvk-export-core.js'), V = require('../cores/dsfinvk-export-core/dsfinvk-vorgabe-2-4.js'), F = require('./fixtures/dsfinvk-beispiel.js');
    const baue = (tg) => K.baue({ vorgabe: V, bons: F.BONS, trinkgeld: tg, entnahmen: F.ENTNAHMEN, abschluesse: F.ABSCHLUESSE, artikel: F.ARTIKEL, unternehmen: F.UNTERNEHMEN, von: F.VON, bis: F.BIS, jetzt: F.JETZT, quelle: 'Test' });
    const bar = (r) => Number(r.dateien.find((d) => d.name === 'cash_per_currency.csv').text.split('\r\n')[1].split(';').pop().replace(',', '.'));
    const t0 = F.TRINKGELD[0], storno = { ...t0, id: t0.id + '-storno', amount: -Math.abs(t0.amount), reversalOf: t0.id, source: 'roundup-storno' };
    const ohne = bar(baue(F.TRINKGELD)), mit = bar(baue([...F.TRINKGELD, storno]));
    pr('Finanzamt-Export: zurückgebuchtes Trinkgeld mindert die Barzahlungen des Abschlusses', Math.abs((ohne - mit) - Math.abs(t0.amount)) < 0.001, `${ohne} -> ${mit}`);
    pr('Finanzamt-Export: Trinkgeld 0 bleibt weiter außen vor', bar(baue([...F.TRINKGELD, { ...t0, id: 'null', amount: 0 }])) === ohne);
  }

  /* ---- PC-Manager (Quelltext + Funktion) ---- */
  for (const d of ['pc-manager', 'schulung/pc-manager']) {
    const js = lies(d + '/app.js');
    pr(`${d}: Artikel und Warengruppe löschen fragt nach`, js.includes('Artikel „${articles[aIndex]?.name') && js.includes('Warengruppe „${kcG?.name')); // r178: kcG = groups[gIndex]
    pr(`${d}: Vollbackup nimmt Stempelzeiten, TV-Präsentation, Lieferanten mit – aber keine Anmeldekennungen`, ['kcm_time_clock_events_v1', 'kcm_time_clock_config_v1', 'kcm_tv_presentation_v2', 'kcm_supplier_links_v1'].every((k) => js.split('VOLLBACKUP_ZUSATZ_ABLAGEN=[')[1].split('];')[0].includes(`"${k}"`)) && !/"kcm_time_clock_people_v1"|"kcm_security_cards_v1"/.test(js.split('VOLLBACKUP_ZUSATZ_ABLAGEN=[')[1].split('];')[0].replace(/\/\/[^\n]*/g, '')));
    pr(`${d}: Wiederherstellen nennt die Zahlen und sichert den jetzigen Stand vorher`, js.includes('Vollbackup_vor_Wiederherstellung_') && js.includes('Jetzt im PC-Manager: ${sales.length} Verkäufe') && js.indexOf('Vollbackup_vor_Wiederherstellung_') < js.indexOf('groups=(b.groups||groups).map(cleanGroup)'));
    pr(`${d}: „Datei entschlüsseln“ zeigt den Inhalt gefiltert an`, js.includes('escAttr(JSON.stringify(payload,null,2).slice(0,4000))') && js.includes('Format: ${escAttr(payload.format||"unbekannt")}'));
    const m = js.match(/function csvZelle\(v\)\{.*\}\n/); const box = {}; vm.createContext(box); vm.runInContext(m[0] + ';this.z=csvZelle;', box);
    const z = box.z;
    pr(`${d}: Auswertung.csv – Dezimalkomma, Anführungszeichen, kein Formelstart, BOM`, z('3.50') === '3,50' && z(-2) === '-2' && z('-2.00') === '-2,00' && z('Glühwein; rot') === '"Glühwein; rot"' && z('=1+1') === "'=1+1" && z('Sagt "Hallo"') === '"Sagt ""Hallo"""' && z('000123') === '000123' && js.includes('download("Auswertung.csv","\\uFEFF"+'), [z('3.50'), z('Glühwein; rot'), z('=1+1')].join(' | '));
  }
  for (const d of ['pos', 'schulung/pos']) {
    const js = lies(d + '/app.js');
    pr(`${d}: Variantenname und Pfandname im Bon gefiltert`, js.includes('+ ${escapeHtml(x.option.name)} (') && js.includes('`${escapeHtml(d.name)} ${money(d.price)}`'));
  }

  /* ---- Kasse im Browser ---- */
  const PORT = Number(process.env.P || 8969); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: OHNE_ECHTSERVER });
  const kontext = async () => { const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } });
    await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort())); await c.routeWebSocket(/.*/, (ws) => ws.close());
    await c.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', registerName: 'Kasse 1', pinLockEnabled: false })); }); return c; };
  const seiteAuf = async (c, adresse) => { const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
    await p.goto(`http://127.0.0.1:${PORT}/${adresse}`); await p.waitForTimeout(2600); await p.getByText('KASSE STARTEN').click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(700); return { p, js }; };
  try {
    for (const seite of ['pos', 'schulung/pos']) {
      const c = await kontext(); const { p, js } = await seiteAuf(c, `${seite}/index.html`);
      const r = await p.evaluate(async () => {
        document.querySelectorAll('dialog[open]').forEach((d) => d.close());
        const aus = {}; const leer = () => { resetDiscount(); state.cart = []; state.given = 0; state.cashSelections = []; renderCart(); };
        const art = (id) => addConfiguredProduct(PRODUCTS.find((x) => x.id === id), null);
        const speise = PRODUCTS.filter((x) => x.category === 'Speisen' && x.active !== false && Number(x.price) > 0).slice(0, 2).map((x) => x.id);
        // Rabatt auf alle
        leer(); art(speise[0]);
        discountDraftPercent = 20; discountDraftReason = 'Test'; discountDraftKeys = eligibleDiscountItems().map((i) => i.key); positionDiscountTargetKey = null;
        document.getElementById('applyDiscountBtn').onclick();
        const vorher = discountBase(); art('grot');
        aus.rabattAlle = state.discount.alle === true && state.discount.keys.length === 2 && discountBase() > vorher;
        // Rabatt nur auf Auswahl bleibt Auswahl
        leer(); art(speise[0]); art(speise[1]);
        discountDraftPercent = 20; discountDraftReason = 'Test'; discountDraftKeys = [state.cart[0].key]; positionDiscountTargetKey = null;
        document.getElementById('applyDiscountBtn').onclick(); art('grot');
        aus.rabattAuswahl = state.discount.alle === false && state.discount.keys.length === 1;
        // Andere Menge
        leer(); art('grot'); state.selectedCartKey = state.cart[0].key;
        applyQuantity('2,5'); const a = state.cart[0].qty; applyQuantity('1000'); const b2 = state.cart[0].qty; applyQuantity('0'); const c0 = state.cart[0].qty; applyQuantity('12'); const d = state.cart[0].qty;
        aus.menge = a === 1 && b2 === 1 && c0 === 1 && d === 12; aus.mengeWerte = [a, b2, c0, d].join(',');
        // Gegeben verfällt mit geleertem Bon
        state.given = 20; state.cashSelections = [{ value: 20 }]; state.cart = []; renderCart();
        aus.gegeben = state.given === 0 && state.cashSelections.length === 0;
        // Kein-Bon-Meldung direkt nach Verkauf bleibt aus
        leer(); art('grot'); state.given = +grossTotal().toFixed(2); await completeSale('cash', { silent: true });
        document.querySelectorAll('dialog[open]').forEach((x) => x.close()); keinBonMeldung();
        aus.ruhe = !document.body.innerText.includes('Bitte zuerst Artikel wählen') || !document.getElementById('messageDialog')?.open;
        aus.ruheOffen = [...document.querySelectorAll('dialog[open]')].some((x) => x.innerText.includes('Kein Bon'));
        // Reklamation: im Fenster abgewählter Artikel bleibt im Bon
        leer(); art('grot'); art('grot'); art(speise[0]);
        KCReklamation.oeffnen(); await new Promise((res) => setTimeout(res, 300));
        return aus;
      });
      pr(`${seite}: Rabatt auf alle Artikel gilt auch für später getippte`, r.rabattAlle, JSON.stringify(r));
      pr(`${seite}: Rabatt auf ausgewählte Artikel bleibt bei der Auswahl`, r.rabattAuswahl);
      pr(`${seite}: „Andere Menge“ nimmt nur ganze Zahlen von 1 bis 999`, r.menge, r.mengeWerte);
      pr(`${seite}: „Gegeben“ verfällt mit dem geleerten Bon`, r.gegeben);
      pr(`${seite}: kein „Kein Bon“ direkt nach einem Verkauf (Doppeltipp)`, !r.ruheOffen);
      // Reklamation über die Oberfläche: Glühwein auf 0, Speise bleibt reklamiert, dann „ohne Ausgleich“
      const vorBon = await p.evaluate(() => state.cart.map((x) => `${x.qty}x${x.id}`).join(','));
      const tipp = (wahl, text) => p.evaluate(([w, t]) => { const el = [...document.querySelectorAll(w)].find((x) => !t || x.closest('.kc-rek-zeile')?.textContent.includes(t)); if (!el) return 0; el.click(); return 1; }, [wahl, text || '']);
      const moeglich = await tipp('[data-rek-minus]', 'Glühwein rot'); await p.waitForTimeout(150);
      await tipp('[data-rek-minus]', 'Glühwein rot'); await p.waitForTimeout(150);
      await tipp('[data-rek-weiter]'); await p.waitForTimeout(300);
      await tipp('[data-rek-grund]'); await p.waitForTimeout(300);
      const hatErgebnis = await tipp('[data-rek-ergebnis="nichts"]'); await p.waitForTimeout(900);
      const bonDanach = await p.evaluate(() => state.cart.filter((x) => Number(x.price) > 0).map((x) => `${x.qty}x${x.id}`).join(','));
      pr(`${seite}: Reklamation nimmt nur das Reklamierte aus dem Bon (2 Glühwein bleiben)`, moeglich > 0 && hatErgebnis > 0 && /^2xgrot$/.test(bonDanach), `Bon vorher: ${vorBon} · danach: ${bonDanach}`);
      // Gutschein ausstellen fragt nach
      await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); KCReklamation.schliessen?.(); resetDiscount(); state.cart = []; renderCart(); });
      const vorherAnzahl = await p.evaluate(() => KCGutschein.alle().length);
      const gs = await p.evaluate(() => { const feld = document.getElementById('gsFreiBetrag'), knopf = document.getElementById('gsAusstellen'); if (!feld || !knopf) return { da: false }; feld.value = '50'; knopf.onclick(); const offen = document.getElementById('confirmDialog').open, text = document.getElementById('confirmText').textContent, n1 = KCGutschein.alle().length; document.getElementById('confirmDialog').close(); return { da: true, offen, text, n1 }; });
      pr(`${seite}: Gutschein ausstellen fragt erst nach dem Betrag`, gs.da && gs.offen && /50,00/.test(gs.text) && gs.n1 === vorherAnzahl, JSON.stringify(gs));
      pr(`${seite}: keine Skriptfehler`, js.length === 0, js.join(' | '));
      await c.close();
    }
    // Ein Kassenfenster: …/pos/ und …/pos/index.html, ?training=1
    {
      const c = await kontext(); const a = await seiteAuf(c, 'pos/index.html'); const zweit = await seiteAuf(c, 'pos/');
      const sperre = (x) => x.p.evaluate(() => window.KCKasseFenster?.gesperrt?.() === true);
      pr('pos: Fenster auf …/pos/ sperrt sich neben …/pos/index.html', (await sperre(zweit)) && !(await sperre(a)));
      await zweit.p.close();
      const tr = await seiteAuf(c, 'pos/index.html?training=1');
      pr('pos: „?training=1“ ist eine echte Kasse und wird gesperrt', (await sperre(tr)) && !(await sperre(a)));
      await c.close();
    }
  } catch (e) { pr('Testlauf ohne Abbruch', false, e.message.split('\n')[0]); } finally { await b.close(); s.close(); }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`); process.exit(f ? 1 : 0);
})();
