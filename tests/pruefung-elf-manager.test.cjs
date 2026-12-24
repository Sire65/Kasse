/* r180 (24.12.2026) – Korrekturen aus der elften Prüfung, PC-Manager (im Browser, echt und Schulung).
   Aufruf: node tests/pruefung-elf-manager.test.cjs
   E1 Text aus der Kassendatei wird nie als HTML ausgeführt. E2 Gruppe umbenennen/löschen beachtet „zusätzlich in“.
   E3 Umbenennen von „Speisen“ lässt die halben Portionen stehen. E4 „Pfand“ lässt sich nicht umbenennen/löschen.
   E5 „Neu“ beim Artikel erbt nichts. E6 Artikelnummer ändern: kein Duplikat, Preishistorie und Kombi ziehen mit.
   E7 Happy Hour: „+ Tag“/„Zeile entfernen“ speichern nicht; nichts wird still verworfen. E8 Preisänderung gleicher Zeitpunkt.
   E9 Core-Katalog-Export. E10 Meldezeile sagt die Wahrheit. E11/E12 Sicherung: erst prüfen, Kombi-Pakete dabei.
   E13 Entnahmen richtig gezählt. E14 CSV-Kopf ohne Sortierzeichen. E15 angepasste Eingaben werden gemeldet.
   E16 Preis unter Happy-Hour-Preis: Hinweis. E17 Kombi-Bestandteil stilllegen: Hinweis. */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z !== '' ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => { try { return fs.readFileSync(path.join(W, d), 'utf8'); } catch (e) { return ''; } };
setTimeout(() => { console.log('FEHLER  Zeitlimit (12 min) überschritten'); process.exit(1); }, 12 * 60 * 1000).unref();

(async () => {
  for (const d of ['pc-manager', 'schulung/pc-manager']) {
    for (const g of ['kc-happyhour-manager.js', 'manager-message-integration-v010.js', 'kc-tagesabschluss-versand.js', 'time-clock-manager.js']) if (d !== 'pc-manager') pr(`${d}: ${g} ist gleich dem echten`, lies('pc-manager/' + g) === lies(d + '/' + g));
    pr(`${d}: Happy-Hour-Modul 0.1.4 eingebunden`, lies(d + '/index.html').includes('kc-happyhour-manager.js?build=0.1.4') && lies(d + '/kc-happyhour-manager.js').includes("const VERSION = '0.1.4';"));
    pr(`${d}: Meldezeile mit neuer Buildkennung eingebunden, VERSION bleibt 0.2.0`, lies(d + '/index.html').includes('manager-message-integration-v010.js?build=r180') && lies(d + '/manager-message-integration-v010.js').includes("const VERSION='0.2.0'"));
    // E10a: nur Methoden aufrufen, die es an KCManagerMessages gibt
    const erlaubt = new Set(['show', 'success', 'info', 'warning', 'error', 'ask', 'history', 'version']), falsch = [];
    for (const datei of fs.readdirSync(path.join(W, d)).filter((x) => x.endsWith('.js'))) { const t = lies(d + '/' + datei);
      for (const m of t.matchAll(/KCManagerMessages\??\.([A-Za-z]+)/g)) if (!erlaubt.has(m[1])) falsch.push(`${datei}:${m[1]}`);
      for (const m of t.matchAll(/KCManagerMessages\??\.?\[[^\]]*\]/g)) for (const w of m[0].matchAll(/['"]([A-Za-z]+)['"]/g)) if (!erlaubt.has(w[1])) falsch.push(`${datei}:[${w[1]}]`); }
    pr(`${d}: E10 kein Aufruf einer Methode, die KCManagerMessages nicht hat (warn)`, falsch.length === 0, falsch.join(' '));
    pr(`${d}: E9 Core-Katalog-Export ruft kein downloadText mehr`, !/[^A-Za-z]downloadText\(/.test(lies(d + '/app.js').replace(/\/\*[\s\S]*?\*\//g, '')));
  }
  let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); }
  if (pw) {
    const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg' };
    const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, dd) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(dd); }); });
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
    const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
    const X = (id) => `<img src=x onerror="(window.__x=window.__x||[]).push('${id}')">"'><b data-x="${id}">${id}</b>&amp;`;
    try {
      for (const d of ['pc-manager', 'schulung/pc-manager']) {
        console.log(`— ${d} —`);
        const echt = d === 'pc-manager';
        const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, acceptDownloads: true });
        await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
        await ctx.routeWebSocket(/.*/, (ws) => ws.close());
        const p = await ctx.newPage(), js = [], dialoge = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (dl) => { dialoge.push(dl.message()); dl.accept().catch(() => {}); });
        const bereit = () => p.waitForFunction(() => typeof articles !== 'undefined' && Array.isArray(articles) && articles.length > 0 && typeof kcmBetrag === 'function' && String(window.readArticle).includes('lesenVorher') && !!window.KCManagerMessages && !!window.KCHappyHourManager, null, { timeout: 60000 });
        const frei = () => p.evaluate(() => { try { managerUnlocked = true; } catch (e) {} document.querySelectorAll('dialog[open]').forEach((x) => { try { x.close(); } catch (e) {} }); });
        const lade = async () => { await p.goto(`http://127.0.0.1:${PORT}/${d}/index.html`); await bereit(); await p.waitForTimeout(echt ? 3000 : 6000); await bereit(); await frei(); };
        const leiste = () => p.evaluate(() => { const l = window.KCManagerMessages.history(); return l.length ? l[l.length - 1] : { message: '', type: '' }; });
        const nav = async (view) => { const ok = await p.evaluate((v) => { const k = document.querySelector(`.nav[data-view="${v}"]`); if (!k) return false; k.click(); return true; }, view); await p.waitForTimeout(400); await frei(); return ok; };
        // klickt und liefert die Meldungen, die dieser Klick gebracht hat
        const klick = async (sel, warte = 250) => { const t0 = await p.evaluate(() => window.KCManagerMessages.history().length); await p.evaluate((s) => document.querySelector(s).click(), sel); await p.waitForTimeout(warte); return p.evaluate((t) => window.KCManagerMessages.history().slice(t), t0); };
        const A = (c) => `#articleToolbar button[data-cmd="${c}"]`, G = (c) => `#groupToolbar button[data-cmd="${c}"]`;
        const neuArtikel = async (x) => { await klick(A('new'), 100); await p.evaluate((x) => { el('aId').value = x.id; el('aName').value = x.name; el('aCategory').value = x.cat || 'Getränke'; el('aCategory').dispatchEvent(new Event('change', { bubbles: true })); el('aPrice').value = x.preis || '2,00'; if (window.KCMwstManager?.steuerfeld) window.KCMwstManager.steuerfeld(19); el('aTax').value = '19'; }, x); return klick(A('save'), 300); };
        await lade();

        // ---------- E9 Core-Katalog-Export
        { const jsVor = js.length; let datei = ''; try { const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 6000 }), p.evaluate(() => document.getElementById('exportCoreAssignments').click())]); datei = dl.suggestedFilename(); } catch (e) { datei = 'kein Download'; }
          pr(`${d}: E9 „Zuordnungen exportieren“ liefert eine Datei, kein Skriptfehler`, /^SellerAuthCore_Zuordnungen_.*\.json$/.test(datei) && js.length === jsVor, datei + (js.length > jsVor ? ' / ' + js[js.length - 1] : '')); js.length = jsVor; }

        // ---------- E10 Meldezeile
        { await nav('cashprep');
          await p.evaluate(() => { el('incomingCashCode').value = ''; el('incomingCashShortCode').value = ''; });
          const m1 = await klick('#acceptIncomingCashCode', 400), m2 = await klick('#acceptIncomingCashShortCode', 400);
          pr(`${d}: E10 Money Butler mit leerem Code/Kurzcode: Warnung „Nicht übernommen“ in der Meldezeile, kein „ausgeführt“`, [m1, m2].every((m) => m.length > 0 && m.every((x) => x.type === 'warning' && /Nicht übernommen/.test(x.message))), JSON.stringify([m1, m2].map((m) => m.map((x) => x.type + ': ' + x.message.slice(0, 50)))));
          await p.evaluate(() => { el('incomingCashCode').value = 'KCASH1:%%%kaputt'; });
          const m3 = await klick('#acceptIncomingCashCode', 400), st3 = await p.evaluate(() => el('communicatorCashResult').textContent);
          pr(`${d}: E10 kaputter Code: deutscher Klartext statt „URI malformed“`, !/malformed|Unexpected|not valid|JSON/i.test(st3) && /Nicht übernommen/.test(st3) && m3.some((x) => x.type === 'warning'), st3);
          await nav('exchange'); const m4 = await klick('#inspectExchangePackage', 400);
          pr(`${d}: E10 „Paket prüfen“ ohne Datei: Warnung`, m4.length > 0 && m4.every((x) => x.type === 'warning') && /keine Datei/.test(m4[0].message), JSON.stringify(m4.map((x) => x.type + ': ' + x.message.slice(0, 50))));
          const m5 = await p.evaluate(async () => { const aus = {}; for (const t of ['🔄 Stammdaten neu laden', 'Neu laden', 'Aktualisieren', '✉ An Kassenwart senden (neue Abschlüsse)', '＋ Neue Kasse', '＋ Neu']) { const k = document.createElement('button'); k.textContent = t; document.body.append(k); const t0 = window.KCManagerMessages.history().length; k.click(); await new Promise((r) => setTimeout(r, 120)); aus[t] = window.KCManagerMessages.history().slice(t0).map((x) => x.message).join('|'); k.remove(); } return aus; });
          pr(`${d}: E10 „neu laden“/„aktualisieren“/„(neue Abschlüsse)“ gelten nicht als Anlegen`, ['🔄 Stammdaten neu laden', 'Neu laden', 'Aktualisieren', '✉ An Kassenwart senden (neue Abschlüsse)'].every((t) => !/angelegt/.test(m5[t])), JSON.stringify(m5));
          pr(`${d}: E10 Gegenprobe – „＋ Neu“ und „＋ Neue Kasse“ melden weiter „Neuer Eintrag wurde angelegt.“`, /Neuer Eintrag wurde angelegt/.test(m5['＋ Neu']) && /Neuer Eintrag wurde angelegt/.test(m5['＋ Neue Kasse']));
          await nav('closing'); const hat6 = await p.evaluate(() => !!document.getElementById('sendClosingReports'));
          if (hat6) { const m6 = await klick('#sendClosingReports', 1500); pr(`${d}: E10 „An Kassenwart senden“ ohne erreichbaren Dienst: Warnung statt „Neuer Eintrag wurde angelegt“`, m6.length > 0 && m6.every((x) => x.type === 'warning') && /nicht erreichbar/.test(m6[0].message), JSON.stringify(m6.map((x) => x.type + ': ' + x.message.slice(0, 50)))); }
          else pr(`${d}: E10 Knopf „An Kassenwart senden“ ist da`, false);
          await nav('timeclock'); await p.waitForTimeout(400); const hat7 = await p.evaluate(() => !!document.getElementById('tcImportDelta'));
          if (hat7) { const m7 = await klick('#tcImportDelta', 500); pr(`${d}: E10 „Ist-Zeiten übernehmen“ ohne Datei: Warnung statt „ausgeführt“`, m7.length > 0 && m7.every((x) => x.type === 'warning') && /nicht übernommen/i.test(m7[0].message), JSON.stringify(m7.map((x) => x.type + ': ' + x.message.slice(0, 60)))); }
          else pr(`${d}: E10 Knopf „Ist-Zeiten übernehmen“ ist da`, false); }

        // ---------- E1 / E13 / E14 Kassendatei mit HTML, Entnahmen-Zähler, CSV-Kopf
        { await nav('sales');
          const payload = { format: 'KC_SALES_EXPORT', registerId: X('regid'), registerName: X('regname'),
            transactions: [{ transactionId: 'p11-t1', bon: X('bon'), time: '2026-12-05T10:01:00.000Z', method: 'cash', due: 3.5, total: 3.5, operator: X('operator'), items: [{ id: 'grot', name: X('itemname'), qty: 1, price: 3.5, lineTotal: 3.5, category: 'Getränke', taxRate: 19 }] }],
            tips: [{ id: 'p11-tip', amount: 1, time: '2026-12-05T10:00:06.000Z', operator: X('tipop'), source: X('tipsrc'), bonNumber: X('tipbon') }],
            withdrawals: [{ id: 'p11-w1', withdrawalId: 'p11-w1', amount: 5, reason: 'Reklamation', time: '2026-12-05T11:00:00.000Z', operator: X('wdop'), aushilfe: { name: X('aush') }, complaint: { reason: X('creason'), refundBon: X('crefund'), articles: [{ qty: X('cqty'), name: X('cname') }] } }],
            cashMovements: [{ transferId: 'p11-cm', time: '2026-12-05T09:00:00.000Z', type: 'opening', total: 100, registerId: X('cmreg') }],
            cashImportAudit: [{ time: '2026-12-05T09:00:00.000Z', transferId: 'p11-ca', result: X('cares'), registerId: X('careg') }] };
          const datei = Buffer.from(await p.evaluate(async (pl) => JSON.stringify(await encryptObject(pl, 'pw123456')), payload));
          const einlesen = async () => { await p.setInputFiles('#salesFile', { name: 'KASSE-X_Umsaetze.kcsales', mimeType: 'application/octet-stream', buffer: datei }); await p.evaluate(() => { el('salesPassword').value = 'pw123456'; el('importSales').click(); }); await p.waitForTimeout(300); await p.waitForFunction(() => !el('importSales').disabled, null, { timeout: 60000 }); await p.waitForTimeout(600); return p.evaluate(() => ({ text: el('salesImportResult').textContent, b: el('salesImportResult').querySelectorAll('b[data-x],img').length })); };
          const i1 = await einlesen();
          pr(`${d}: E1 Importergebnis zeigt den Kassennamen als Text`, i1.b === 0 && i1.text.includes('<b data-x="regname">'), i1.text.slice(0, 80));
          pr(`${d}: E13 erster Import: 1 Entnahme übernommen`, /1 Entnahmen übernommen/.test(i1.text), i1.text.slice(-40));
          const i2 = await einlesen();
          pr(`${d}: E13 Wiederholung derselben Datei: keine Entnahme mehr als „übernommen“ gezählt`, !/Entnahmen übernommen/.test(i2.text), i2.text.slice(-60));
          await nav('reports'); const typen = {};
          for (const typ of ['tips', 'withdrawals', 'sales']) { await p.evaluate((t) => { el('rDataType').value = t; renderReport(); }, typ); await p.waitForTimeout(300); typen[typ] = await p.evaluate(() => ({ zeilen: el('reportBody').querySelectorAll('tr').length, b: el('reportBody').querySelectorAll('b[data-x],img[onerror]').length, kopf: kcAnzeigeKopf().join(';'), tipText: el('reportBody').textContent.includes('<b data-x="tipbon">'), menge: [...el('reportBody').querySelectorAll('tr')].map((z) => z.textContent).find((z) => z.includes('cname')) || '' })); }
          await nav('cashprep'); await p.evaluate(() => renderCashMovementsOverview()); await p.waitForTimeout(300);
          const e1 = await p.evaluate(() => ({ x: (window.__x || []).slice(), b: [...document.querySelectorAll('b[data-x]')].map((e) => e.dataset.x), bew: el('cashMovementsBody')?.textContent.includes('<b data-x="cmreg">'), aud: el('cashAuditBody')?.textContent.includes('<b data-x="cares">') }));
          pr(`${d}: E1 kein Feld der Kassendatei wird als HTML ausgeführt oder eingefügt (Berichte, Bargeldbewegungen, Protokoll)`, e1.x.length === 0 && e1.b.length === 0 && Object.values(typen).every((t) => t.b === 0), JSON.stringify({ x: e1.x, b: e1.b }));
          pr(`${d}: E1 Gegenprobe – die Zeilen sind da, der Text steht als Text`, typen.tips.zeilen >= 1 && typen.tips.tipText && typen.withdrawals.zeilen >= 1 && e1.bew && e1.aud, JSON.stringify({ tips: typen.tips.zeilen, wd: typen.withdrawals.zeilen, bew: e1.bew, aud: e1.aud }));
          pr(`${d}: E1 Menge der Reklamation ist eine Zahl`, /· 0× img/.test(typen.withdrawals.menge) && !typen.withdrawals.menge.includes('cqty'), typen.withdrawals.menge.slice(0, 200).replace(/\s+/g, ' '));
          pr(`${d}: E14 Tabellenkopf für den CSV-Export ohne Sortierzeichen (Trinkgeld, Entnahmen)`, ['tips', 'withdrawals'].every((t) => !/[↕↑↓↔]/.test(typen[t].kopf) && /^Kasse;/.test(typen[t].kopf)), typen.tips.kopf); }

        // ---------- E15 angepasste Eingaben werden gemeldet
        { await nav('articles');
          const m1 = await neuArtikel({ id: 'Elf Wein/1', name: 'Elf <b>Name</b>' });
          const a1 = await p.evaluate(() => { const a = articles.find((x) => x.id === 'Elf-Wein-1'); return a ? a.name : null; });
          const t1 = m1.map((x) => x.message).join(' | ');
          pr(`${d}: E15 Artikel mit Sonderzeichen: gespeichert, Meldung nennt die angepasste Nummer und Bezeichnung`, a1 !== null && m1.some((x) => x.type === 'warning') && t1.includes('„Elf-Wein-1“') && t1.includes(`„${a1}“`) && /Artikelnummer wurde angepasst/.test(t1) && /Bezeichnung wurde angepasst/.test(t1), t1.slice(0, 120));
          const m2 = await neuArtikel({ id: 'P11-OK', name: 'Elf sauber' });
          pr(`${d}: E15 Gegenprobe – unveränderte Eingabe: nur die übliche Erfolgsmeldung`, m2.length === 1 && m2[0].type === 'success' && !/angepasst/.test(m2[0].message), JSON.stringify(m2.map((x) => x.type + ': ' + x.message.slice(0, 50))));
          await nav('groups'); await klick(G('new'), 100); await p.evaluate(() => { el('gId').value = 'Elf Gruppe/1'; el('gName').value = 'Elf <Gruppe>'; el('gSort').value = '95'; });
          const m3 = await klick(G('save'), 300), t3 = m3.map((x) => x.message).join(' | ');
          pr(`${d}: E15 Warengruppe mit Sonderzeichen: Meldung nennt die angepasste Nummer und Bezeichnung`, m3.some((x) => x.type === 'warning') && t3.includes('„Elf-Gruppe-1“') && t3.includes('„Elf Gruppe“'), t3.slice(0, 120));
          await p.evaluate(() => { const i = groups.findIndex((g) => g.id === 'Elf-Gruppe-1'); if (i >= 0) { groups.splice(i, 1); saveAll(); renderGroups(); fillCategories(); } }); }

        // ---------- E5 „Neu“ erbt nichts
        { await nav('articles');
          const e5 = await p.evaluate(async () => { const alle = {}; Object.keys(BIG14_LABELS).forEach((k) => { alle[k] = 'contained'; });
            articles.push({ id: 'P11-QUELLE', name: 'Elf Quelle', category: 'Getränke', price: 9.9, purchasePrice: 4.4, taxRate: 19, ageLimit: 18, active: false, favorite: true, unit: 'Glas', quantity: 3, stock: 7, minStock: 2, allowStaff: false, depositRule: 'manual', optionGroup: 'shot', color: '#ff0000', displayMode: 'text', displayCategories: ['Speisen'], hideInOwnCategory: true, hhAktiv: true, hhPreis: 5, depositComponents: [{ name: 'Glaspfand', price: 2 }, { name: 'Zange', price: 1 }], depositGroupIds: depositGroups.slice(0, 1).map((g) => g.id), embeddedImage: 'data:image/png;base64,iVBORw0KGgo=', info: { status: 'approved', version: '3.0.0', shortDescription: 'kurz', ingredients: 'Zutat A', additives: 'Zusatz', important: 'wichtig', notes: 'Notiz', legacyAllergens: 'alt', allergens: alle, manufacturer: 'H', supplier: 'L', source: 'Q', validAt: '2026-01-01', approvedAt: '2026-01-02', approvedBy: 'P', nutrition: { energyKj: 1, energyKcal: 2, fat: 3, saturates: 4, carbohydrate: 5, sugars: 6, protein: 7, salt: 8 } } });
            renderArticles(); loadArticle(articles.length - 1);
            const vorher = { preis: el('aPrice').value, zutaten: el('aIngredients').value, hh: el('aHappyHour')?.checked };
            document.querySelector('#articleToolbar button[data-cmd="new"]').click(); await new Promise((r) => setTimeout(r, 100));
            const text = ['aId', 'aName', 'aShort', 'aReceipt', 'aBarcode', 'aImage', 'aPrice', 'aHalfPrice', 'aPurchase', 'aDep1Name', 'aDep1Price', 'aDep2Name', 'aDep2Price', 'aInfoShort', 'aIngredients', 'aAllergens', 'aContents', 'aImportant', 'aNotes', 'aManufacturer', 'aSupplier', 'aInfoSource', 'aInfoValidAt', 'aInfoApprovedAt', 'aInfoApprovedBy', 'aEnergyKj', 'aEnergyKcal', 'aFat', 'aSaturates', 'aCarbohydrate', 'aSugars', 'aProtein', 'aSalt', 'aOption', 'aHappyHourPrice'].filter((id) => el(id) && el(id).value !== '');
            const sonst = { alter: el('aAge')?.value, aktiv: el('aActive').checked, favorit: el('aFavorite').checked, einheit: el('aUnit').value, menge: el('aQty').value, bestand: el('aStock').value, mindest: el('aMinStock').value, personal: el('aStaff').checked, pfandregel: el('aDepositRule').value, status: el('aInfoStatus').value, version: el('aInfoVersion').value, farbe: el('aColor').value, darstellung: el('aDisplay').value, allergene: [...document.querySelectorAll('[data-big14]')].filter((x) => x.value !== 'not-checked').length, auch: document.querySelectorAll('#aAlsoIn [data-also-in]:checked').length, nurDort: !!el('aHideOwn')?.checked, pfandgruppen: document.querySelectorAll('[data-deposit-group]:checked').length, bild: el('aPreview').src.startsWith('data:'), hh: !!el('aHappyHour')?.checked };
            return { vorher, text, sonst }; });
          const s = e5.sonst;
          pr(`${d}: E5 nach „Neu“ sind alle Textfelder leer (Preis, Zutaten, Nährwerte, Pfandteile, HH-Preis …)`, e5.vorher.preis !== '' && e5.vorher.zutaten === 'Zutat A' && e5.text.length === 0, e5.text.join(','));
          pr(`${d}: E5 nach „Neu“ stehen Auswahl- und Hakenfelder auf Neutralwerten`, s.alter === '0' && s.aktiv && !s.favorit && s.einheit === 'Stück' && String(s.menge) === '1' && String(s.bestand) === '0' && String(s.mindest) === '0' && s.personal && s.pfandregel === 'global' && s.status === 'incomplete' && s.version === '1.0.0' && s.farbe === '#315d8d' && s.darstellung === 'global' && s.allergene === 0 && s.auch === 0 && !s.nurDort && s.pfandgruppen === 0 && !s.bild && !s.hh, JSON.stringify(s));
          await p.evaluate(() => { el('aId').value = 'P11-ERBE'; el('aName').value = 'Elf Erbe'; el('aCategory').value = 'Getränke'; el('aPrice').value = '1,50'; if (window.KCMwstManager?.steuerfeld) window.KCMwstManager.steuerfeld(19); el('aTax').value = '19'; });
          await klick(A('save'), 300);
          const e5b = await p.evaluate(() => { const a = articles.find((x) => x.id === 'P11-ERBE'); const r = a ? { preis: a.price, zutaten: a.info?.ingredients || '', allergene: Object.values(a.info?.allergens || {}).filter((v) => v !== 'not-checked').length, pfand: (a.depositComponents || []).length, alter: a.ageLimit, auch: (a.displayCategories || []).length, hh: a.hhAktiv === true, ek: a.purchasePrice, bild: !!a.embeddedImage, naehr: Object.values(a.info?.nutrition || {}).filter((v) => v != null).length } : null; const i = articles.findIndex((x) => x.id === 'P11-QUELLE'); if (i >= 0) articles.splice(i, 1); saveAll(); renderArticles(); return r; });
          pr(`${d}: E5 der neu gespeicherte Artikel hat nichts vom zuvor gezeigten geerbt`, !!e5b && e5b.preis === 1.5 && e5b.zutaten === '' && e5b.allergene === 0 && e5b.pfand === 0 && !e5b.alter && e5b.auch === 0 && !e5b.hh && e5b.ek === 0 && !e5b.bild && e5b.naehr === 0, JSON.stringify(e5b)); }

        // ---------- E17 Kombi-Bestandteil stilllegen
        { const e17 = await p.evaluate(async () => { localStorage.setItem('kc_packages_v100', JSON.stringify([{ id: 'P11-K', name: 'Elf Kombi', active: true, componentIds: ['P11-OK', 'grot'], price: 4 }]));
            const klickSpeichern = async (id, aktiv) => { loadArticle(articles.findIndex((x) => x.id === id)); el('aActive').checked = aktiv; const t0 = KCManagerMessages.history().length; document.querySelector('#articleToolbar button[data-cmd="save"]').click(); await new Promise((r) => setTimeout(r, 250)); return { m: KCManagerMessages.history().slice(t0), aktiv: articles.find((x) => x.id === id).active }; };
            const teil = await klickSpeichern('P11-OK', false), ohne = await klickSpeichern('Elf-Wein-1', false), wieder = await klickSpeichern('P11-OK', true); return { teil, ohne, wieder }; });
          pr(`${d}: E17 Bestandteil einer Kombi stilllegen: gespeichert, Warnung nennt die Kombi`, e17.teil.aktiv === false && e17.teil.m.some((x) => x.type === 'warning' && /Kombi „Elf Kombi“/.test(x.message) && /nicht mehr an/.test(x.message)), JSON.stringify(e17.teil.m.map((x) => x.type + ': ' + x.message.slice(0, 80))));
          pr(`${d}: E17 Gegenprobe – Artikel ohne Kombi stilllegen und Bestandteil wieder aktivieren: kein Kombi-Hinweis`, e17.ohne.aktiv === false && !e17.ohne.m.some((x) => /Kombi/.test(x.message)) && e17.wieder.aktiv === true && !e17.wieder.m.some((x) => /Kombi/.test(x.message))); }

        // ---------- E2 Gruppe umbenennen/löschen mit „zusätzlich in“
        { await nav('groups'); await klick(G('new'), 100); await p.evaluate(() => { el('gId').value = 'P11-Z'; el('gName').value = 'Elf Zusatz'; el('gSort').value = '96'; }); await klick(G('save'), 300);
          await nav('articles');
          const gesetzt = await p.evaluate(async () => { loadArticle(articles.findIndex((x) => x.id === 'P11-OK')); const c = [...document.querySelectorAll('#aAlsoIn [data-also-in]')].find((x) => x.dataset.alsoIn === 'Elf Zusatz'); if (!c) return null; c.checked = true; document.querySelector('#articleToolbar button[data-cmd="save"]').click(); await new Promise((r) => setTimeout(r, 250)); return articles.find((x) => x.id === 'P11-OK').displayCategories; });
          await nav('groups'); await p.evaluate(() => { loadGroup(groups.findIndex((g) => g.name === 'Elf Zusatz')); el('gName').value = 'Elf Zusatz neu'; }); await klick(G('save'), 300);
          const nachUmb = await p.evaluate(() => articles.find((x) => x.id === 'P11-OK').displayCategories);
          pr(`${d}: E2 Umbenennen zieht „zusätzlich in“ mit`, JSON.stringify(gesetzt) === '["Elf Zusatz"]' && JSON.stringify(nachUmb) === '["Elf Zusatz neu"]', `${JSON.stringify(gesetzt)} → ${JSON.stringify(nachUmb)}`);
          await p.evaluate(() => loadGroup(groups.findIndex((g) => g.name === 'Elf Zusatz neu'))); const dVor = dialoge.length; const mL = await klick(G('delete'), 300);
          const nochDa = await p.evaluate(() => groups.some((g) => g.name === 'Elf Zusatz neu'));
          pr(`${d}: E2 Löschen wird abgelehnt, solange ein Artikel die Gruppe „zusätzlich“ hat`, nochDa && dialoge.length === dVor && mL.some((x) => x.type === 'warning' && /liegen noch 1 Artikel/.test(x.message) && /zusätzlich in/.test(x.message)), JSON.stringify(mL.map((x) => x.message.slice(0, 90))));
          await p.evaluate(() => { const a = articles.find((x) => x.id === 'P11-OK'); a.displayCategories = []; saveAll(); const i = groups.findIndex((g) => g.name === 'Elf Zusatz neu'); if (i >= 0) { loadGroup(i); document.querySelector('#groupToolbar button[data-cmd="delete"]').click(); } }); await p.waitForTimeout(300);
          pr(`${d}: E2 Gegenprobe – ohne Artikel lässt sich die Gruppe löschen`, !(await p.evaluate(() => groups.some((g) => g.name === 'Elf Zusatz neu')))); }

        // ---------- E3 „Speisen“ umbenennen, E4 „Pfand“ gesperrt
        const e3vor = await p.evaluate(() => articles.filter((a) => a.category === 'Speisen').map((a) => ({ id: a.id, h: a.halfAllowed === true, p: a.halfPrice })));
        { await p.evaluate(() => { loadGroup(groups.findIndex((g) => g.name === 'Speisen')); el('gName').value = 'Elf Speisen'; }); await klick(G('save'), 300);
          const nach = await p.evaluate(() => { saveAll(); articles = articles.map(cleanArticle); return articles.filter((a) => a.category === 'Elf Speisen').map((a) => ({ id: a.id, h: a.halfAllowed === true, p: a.halfPrice })); });
          pr(`${d}: E3 nach dem Umbenennen von „Speisen“ behalten die Artikel halbe Portion und Halbpreis`, e3vor.some((a) => a.h) && JSON.stringify(nach) === JSON.stringify(e3vor), `${e3vor.filter((a) => a.h).length} mit halber Portion vorher, ${nach.filter((a) => a.h).length} nachher (${nach.length} Artikel)`);
          const neuGr = await p.evaluate(() => (typeof kcHalbGruppe !== 'function' ? {} : { fremd: kcHalbGruppe('Sonstiges'), pfand: kcHalbGruppe('Pfand'), getr: kcHalbGruppe('Getränke'), neu: kcHalbGruppe('Elf Speisen') }));
          pr(`${d}: E3 Gegenprobe – andere Gruppen (Sonstiges, Pfand) bekommen dadurch keine halbe Portion`, !neuGr.fremd && !neuGr.pfand && neuGr.getr && neuGr.neu, JSON.stringify(neuGr));
          await p.evaluate(() => { loadGroup(groups.findIndex((g) => g.name === 'Pfand')); el('gName').value = 'Pfandrückgabe'; }); const mU = await klick(G('save'), 300);
          const pf1 = await p.evaluate(() => ({ g: groups.some((g) => g.name === 'Pfand'), a: articles.filter((a) => a.category === 'Pfand').length, falsch: articles.filter((a) => a.category === 'Pfandrückgabe').length }));
          pr(`${d}: E4 „Pfand“ umbenennen wird mit klarer Meldung abgelehnt`, pf1.g && pf1.a > 0 && pf1.falsch === 0 && mU.some((x) => x.type === 'warning' && /wird vom Programm gebraucht/.test(x.message) && /Es wurde nichts geändert/.test(x.message)), JSON.stringify(mU.map((x) => x.message.slice(0, 70))));
          await p.evaluate(() => { const i = groups.findIndex((g) => g.name === 'Pfand'); if (i >= 0) loadGroup(i); }); const dVor = dialoge.length; const mD = await klick(G('delete'), 300);
          pr(`${d}: E4 „Pfand“ löschen wird ohne Rückfrage abgelehnt`, (await p.evaluate(() => groups.some((g) => g.name === 'Pfand'))) && dialoge.length === dVor && mD.some((x) => x.type === 'warning' && /wird vom Programm gebraucht/.test(x.message)), JSON.stringify(mD.map((x) => x.message.slice(0, 70))));
          await p.evaluate(() => { const i = groups.findIndex((g) => g.name === 'Pfand'); if (i >= 0) loadGroup(i); el('gSort').value = String((+el('gSort').value || 30)); }); const mS = await klick(G('save'), 300);
          pr(`${d}: E4 Gegenprobe – „Pfand“ ohne Namensänderung speichern geht weiter`, mS.length === 1 && mS[0].type === 'success', JSON.stringify(mS.map((x) => x.message.slice(0, 50)))); }

        // ---------- E6 Artikelnummer ändern
        const e6 = await p.evaluate(async () => { const st = DEFAULT_ARTICLES.find((s) => s.category === 'Getränke' && !/minus|plus/.test(s.id) && s.id !== 'grot' && articles.some((a) => a.id === s.id)); if (!st) return null;
          priceHistory.push({ id: 'p11-h', articleId: st.id, articleName: st.name, oldPrice: 1, newPrice: articles.find((a) => a.id === st.id).price, validFrom: '2021-01-01T00:00:00.000Z', changedAt: '2021-01-01T00:00:00.000Z', user: 'Test', reason: '', status: 'active' });
          localStorage.setItem('kc_packages_v100', JSON.stringify([{ id: 'P11-K', name: 'Elf Kombi', active: true, componentIds: [st.id, 'grot'], price: 4 }])); saveAll();
          const name = articles.find((a) => a.id === st.id).name; loadArticle(articles.findIndex((a) => a.id === st.id)); el('aId').value = 'P11-UMB'; if (el('aHappyHour')) el('aHappyHour').checked = false; el('aHalfPrice').value = '';
          document.querySelector('#articleToolbar button[data-cmd="save"]').click(); await new Promise((r) => setTimeout(r, 300));
          const pf = articles.findIndex((a) => a.id === 'glasminus'); let pfM = ''; if (pf >= 0) { loadArticle(pf); el('aId').value = 'P11-GLAS'; const t0 = KCManagerMessages.history().length; document.querySelector('#articleToolbar button[data-cmd="save"]').click(); await new Promise((r) => setTimeout(r, 300)); pfM = KCManagerMessages.history().slice(t0).map((x) => x.type + ': ' + x.message).join('|'); }
          return { alt: st.id, name, altDa: articles.some((a) => a.id === st.id), neuDa: articles.some((a) => a.id === 'P11-UMB'), hist: priceHistory.find((h) => h.id === 'p11-h')?.articleId, paket: JSON.parse(localStorage.getItem('kc_packages_v100'))[0].componentIds, grab: kcmGeloeschteArtikel(), pfM, glasDa: articles.some((a) => a.id === 'glasminus'), glasNeu: articles.some((a) => a.id === 'P11-GLAS') }; });
        if (!e6) pr(`${d}: E6 Standardartikel zum Umbenennen gefunden`, false);
        else { pr(`${d}: E6 Nummer geändert: Preishistorie und Kombi-Bestandteil ziehen mit, alte Nummer gilt als gelöscht`, !e6.altDa && e6.neuDa && e6.hist === 'P11-UMB' && e6.paket.includes('P11-UMB') && !e6.paket.includes(e6.alt) && e6.grab.includes(e6.alt) && !e6.grab.includes('P11-UMB'), JSON.stringify({ hist: e6.hist, paket: e6.paket, grab: e6.grab }));
          pr(`${d}: E6 Nummer eines Pfandrückgabe-Artikels ändern wird abgelehnt`, e6.glasDa && !e6.glasNeu && /warning: .*kann nicht geändert werden/.test(e6.pfM), e6.pfM.slice(0, 90)); }

        // ---------- E8 / E16 Preisänderungen
        { const e8 = await p.evaluate(async () => { const m = []; const plane = async (preis, datum, zeit) => { el('priceNew').value = preis; el('priceValidDate').value = datum; el('priceValidTime').value = zeit; const t0 = KCManagerMessages.history().length; el('schedulePriceChange').click(); await new Promise((r) => setTimeout(r, 150)); const neu = KCManagerMessages.history().slice(t0); m.push(...neu); return neu; };
            const i = articles.findIndex((a) => a.id === 'P11-OK'), a = articles[i]; a.hhAktiv = false; a.price = 2; loadArticle(i);
            await plane('5,00', '2099-01-10', '10:00'); const m2 = await plane('5,20', '2099-01-10', '10:00'); await plane('4,60', '2099-01-09', '00:00');
            const zukunft = priceHistory.filter((h) => h.articleId === 'P11-OK').map((h) => `${h.validFrom.slice(0, 10)}:${h.newPrice}:${h.status}`).sort();
            // „Zeitsprung“: beide geplanten Einträge werden fällig, inzwischen kostet der Artikel 2,40 €
            a.price = 2.4; priceHistory.filter((h) => h.articleId === 'P11-OK').forEach((h) => { h.validFrom = h.validFrom.replace('2099', '2021'); }); applyScheduledPrices();
            const nach = { preis: a.price, hist: priceHistory.filter((h) => h.articleId === 'P11-OK').sort((x, y) => x.validFrom.localeCompare(y.validFrom)).map((h) => `${h.oldPrice}→${h.newPrice}:${h.status}`) };
            // Altbestand: zwei Einträge mit gleichem Zeitpunkt – der später eingegebene gilt
            const b2 = articles.find((x) => x.id === 'Elf-Wein-1'); b2.price = 1.5; priceHistory.push({ id: 'p11-g1', articleId: b2.id, oldPrice: 1.5, newPrice: 7, validFrom: '2021-02-01T00:00:00.000Z', changedAt: '2021-01-01T00:00:00.000Z', status: 'scheduled' }, { id: 'p11-g2', articleId: b2.id, oldPrice: 1.5, newPrice: 7.2, validFrom: '2021-02-01T00:00:00.000Z', changedAt: '2021-01-02T00:00:00.000Z', status: 'scheduled' }, { id: 'p11-g3', articleId: b2.id, oldPrice: 1.5, newPrice: 7.1, validFrom: '2021-02-01T00:00:00.000Z', changedAt: '2021-01-01T12:00:00.000Z', status: 'scheduled' }); applyScheduledPrices(); const alt = b2.price;
            // r179 bleibt: rückdatierte Änderung setzt den Preis nicht, wenn es eine jüngere gültige gibt
            loadArticle(articles.findIndex((x) => x.id === 'P11-OK')); await plane('9,00', '2020-06-01', '00:00'); const r179 = a.price;
            // E16: Normalpreis unter den Happy-Hour-Preis
            a.price = 3.5; a.hhAktiv = true; a.hhPreis = 3; loadArticle(articles.findIndex((x) => x.id === 'P11-OK')); const heute = new Date(); const tag = `${heute.getFullYear()}-${String(heute.getMonth() + 1).padStart(2, '0')}-${String(heute.getDate()).padStart(2, '0')}`;
            const m16 = await plane('2,50', tag, '00:00'); const p16 = a.price; const m16b = await plane('3,40', tag, '00:01'); a.hhAktiv = false; a.hhPreis = null; saveAll();
            return { zukunft, m2: m2.map((x) => x.type + ': ' + x.message), nach, alt, r179, m16: m16.map((x) => x.type + ': ' + x.message), p16, m16b: m16b.map((x) => x.type + ': ' + x.message) }; });
          pr(`${d}: E8 zweite geplante Änderung zum selben Zeitpunkt ersetzt die erste (ein Eintrag, 5,20 €) und sagt das`, JSON.stringify(e8.zukunft) === JSON.stringify(['2099-01-09:4.6:scheduled', '2099-01-10:5.2:scheduled']) && e8.m2.length === 1 && /^success: Preisanpassung gespeichert\..*5,00.*ersetzt/.test(e8.m2[0]), JSON.stringify(e8.zukunft) + ' ' + e8.m2.join('|').slice(0, 90));
          pr(`${d}: E8 beim Wirksamwerden gilt die Korrektur; „Alter Preis“ zeigt den dann geltenden Vorpreis`, e8.nach.preis === 5.2 && JSON.stringify(e8.nach.hist) === JSON.stringify(['2.4→4.6:active', '4.6→5.2:active']), JSON.stringify(e8.nach));
          pr(`${d}: E8 Altbestand mit zwei Einträgen gleichen Zeitpunkts: der später eingegebene gilt`, e8.alt === 7.2, String(e8.alt));
          pr(`${d}: E8 Gegenprobe (r179) – rückdatierte Änderung setzt den Preis nicht, wenn eine jüngere gültige existiert`, e8.r179 === 5.2, String(e8.r179));
          pr(`${d}: E16 Normalpreis unter den Happy-Hour-Preis: gespeichert, Warnung „nimmt nicht mehr an der Happy Hour teil“`, e8.p16 === 2.5 && e8.m16.length === 1 && /^warning: Preisanpassung gespeichert\./.test(e8.m16[0]) && /nicht mehr an der Happy Hour teil/.test(e8.m16[0]), e8.m16.join('|').slice(0, 120).replace(/\n/g, ' '));
          pr(`${d}: E16 Gegenprobe – Preis über dem Happy-Hour-Preis: kein Hinweis`, e8.m16b.length === 1 && /^success: Preisanpassung gespeichert\.$/.test(e8.m16b[0]), e8.m16b.join('|').slice(0, 80)); }

        // ---------- E7 Happy Hour
        { await nav('happyhour'); await p.waitForTimeout(300);
          const e7 = await p.evaluate(async () => { const M = window.KCHappyHourManager, K = () => document.getElementById('kcHappyHourBody'), q = (s) => K().querySelector(s), qa = (s) => [...K().querySelectorAll(s)], warte = () => new Promise((r) => setTimeout(r, 120));
            const setze = (s, v) => { const e = q(s); if (e.type === 'checkbox') e.checked = v; else e.value = v; e.dispatchEvent(new Event(e.type === 'checkbox' ? 'change' : 'input', { bubbles: true })); };
            const std = (nr, von, bis) => { setze(`[data-hh="standard"][data-nr="${nr}"][data-teil="von"]`, von); setze(`[data-hh="standard"][data-nr="${nr}"][data-teil="bis"]`, bis); };
            const ausn = (i, datum, aus, von, bis) => { setze(`[data-hh="ausnahmeDatum"][data-tag="${i}"]`, datum); setze(`[data-hh="ausnahmeAus"][data-tag="${i}"]`, !!aus); setze(`[data-hh="ausnahme"][data-nr="0"][data-teil="von"][data-tag="${i}"]`, von || ''); setze(`[data-hh="ausnahme"][data-nr="0"][data-teil="bis"][data-tag="${i}"]`, bis || ''); };
            const speichern = async () => { const t0 = KCManagerMessages.history().length; document.getElementById('hhSpeichern').click(); await warte(); return KCManagerMessages.history().slice(t0).map((x) => x.type + ': ' + x.message); };
            const plan = () => JSON.stringify(settings.happyHour), daten = () => qa('[data-hh="ausnahmeDatum"]').map((x) => x.value);
            M.planSchreiben({ aktiv: true, zeitraum: { von: '2026-11-27', bis: '2026-12-23' }, standard: [{ von: '17:00', bis: '18:00' }], ausnahmen: [] }); M.zeichne(); const start = plan(); const r = {};
            // (1) überlappende, ungespeicherte Eingabe, dann „+ Tag hinzufügen“
            std(1, '17:30', '19:00'); document.getElementById('hhAusnahmeNeu').click(); await warte();
            r.plus = { planGleich: plan() === start, zeilen: daten(), haken: q('[data-hh="ausnahmeAus"][data-tag="0"]').checked, eingabeDa: q('[data-hh="standard"][data-nr="1"][data-teil="von"]').value === '17:30' };
            r.plusSpeichern = await speichern(); r.plusPlanGleich = plan() === start;
            // (b) zwei Ausnahmen für denselben Tag
            std(1, '', ''); ausn(0, '2026-12-06', true); document.getElementById('hhAusnahmeNeu').click(); await warte(); ausn(1, '2026-12-06', false, '11:00', '12:00');
            r.doppelt = await speichern(); r.doppeltPlanGleich = plan() === start;
            // (c) Ausnahmetag ohne Haken und ohne Zeiten
            ausn(1, '2026-12-10', false, '', ''); r.leerTag = await speichern(); r.leerTagPlanGleich = plan() === start;
            // Gegenprobe: gültig → gespeichert
            ausn(1, '2026-12-10', false, '11:00', '12:00'); r.gut = await speichern(); r.gutPlan = JSON.parse(plan()).ausnahmen;
            // (d) Datum der 1. Zeile leeren, 3. Zeile entfernen
            document.getElementById('hhAusnahmeNeu').click(); await warte(); ausn(2, '2026-12-12', true); const vorWeg = plan(); setze('[data-hh="ausnahmeDatum"][data-tag="0"]', '');
            q('[data-hh="ausnahmeWeg"][data-tag="2"]').click(); await warte(); r.weg = { zeilen: daten(), planGleich: plan() === vorWeg };
            // „Zeile entfernen“ der Zeile ohne Datum, dann speichern: genau diese Zeile ist weg
            q('[data-hh="ausnahmeWeg"][data-tag="0"]').click(); await warte(); r.weg2 = { zeilen: daten(), planGleich: plan() === vorWeg }; r.weg2Speichern = await speichern(); r.weg2Plan = JSON.parse(plan()).ausnahmen;
            // (a) ausgeschaltet + ungültige Zeile
            const vorAus = plan(); setze('#hhAktiv', false); std(0, '18:00', '17:00'); r.aus = await speichern(); r.ausPlanGleich = plan() === vorAus;
            std(0, '17:00', '18:00'); r.ausGut = await speichern(); r.ausGutAktiv = JSON.parse(plan()).aktiv;
            return r; }).catch((e) => ({ abbruch: String(e.message || e).split('\n')[0] }));
          if (e7.abbruch) pr(`${d}: E7 Ablauf auf der Happy-Hour-Seite läuft durch`, false, e7.abbruch.slice(0, 120)); else {
          pr(`${d}: E7 „+ Tag hinzufügen“ speichert nichts: Plan unverändert, leere Zeile ohne Haken, ungespeicherte Eingabe bleibt`, e7.plus.planGleich && JSON.stringify(e7.plus.zeilen) === '[""]' && e7.plus.haken === false && e7.plus.eingabeDa, JSON.stringify(e7.plus));
          pr(`${d}: E7 „Speichern“ lehnt Überschneidung und leere Zeile ab – nichts im Plan`, e7.plusPlanGleich && e7.plusSpeichern.length === 1 && /^warning: Der Zeitplan wurde NICHT gespeichert/.test(e7.plusSpeichern[0]) && /überschneiden sich/.test(e7.plusSpeichern[0]) && /1\. Zeile ist leer/.test(e7.plusSpeichern[0]), e7.plusSpeichern.join('|').slice(0, 200).replace(/\n/g, ' '));
          pr(`${d}: E7 zwei Ausnahmen für denselben Tag werden abgelehnt`, e7.doppeltPlanGleich && /^warning: .*NICHT gespeichert[\s\S]*mehr als eine Ausnahme/.test(e7.doppelt[0] || ''), (e7.doppelt[0] || '').slice(0, 140).replace(/\n/g, ' '));
          pr(`${d}: E7 Ausnahmetag ohne Haken und ohne Zeiten wird gemeldet statt still verworfen`, e7.leerTagPlanGleich && /^warning: .*NICHT gespeichert[\s\S]*weder/.test(e7.leerTag[0] || ''), (e7.leerTag[0] || '').slice(0, 140).replace(/\n/g, ' '));
          pr(`${d}: E7 Gegenprobe – gültige Eingabe wird gespeichert`, e7.gut.length === 1 && /^success/.test(e7.gut[0]) && JSON.stringify(e7.gutPlan) === JSON.stringify([{ datum: '2026-12-06', aus: true }, { datum: '2026-12-10', fenster: [{ von: '11:00', bis: '12:00' }] }]), JSON.stringify(e7.gutPlan));
          pr(`${d}: E7 „Zeile entfernen“ an der 3. Zeile entfernt die 3. Zeile (1. Zeile ohne Datum bleibt), ohne zu speichern`, JSON.stringify(e7.weg.zeilen) === '["","2026-12-10"]' && e7.weg.planGleich, JSON.stringify(e7.weg));
          pr(`${d}: E7 entfernte Zeilen verschwinden erst mit „Speichern“ aus dem Plan`, JSON.stringify(e7.weg2.zeilen) === '["2026-12-10"]' && e7.weg2.planGleich && /^success/.test(e7.weg2Speichern[0] || '') && JSON.stringify(e7.weg2Plan) === JSON.stringify([{ datum: '2026-12-10', fenster: [{ von: '11:00', bis: '12:00' }] }]), JSON.stringify(e7.weg2Plan));
          pr(`${d}: E7 ausgeschaltet + ungültige Zeile 18:00–17:00 wird abgelehnt`, e7.ausPlanGleich && /^warning: .*NICHT gespeichert[\s\S]*liegt nicht nach dem Anfang/.test(e7.aus[0] || ''), (e7.aus[0] || '').slice(0, 140).replace(/\n/g, ' '));
          pr(`${d}: E7 Gegenprobe – ausgeschaltet mit gültigen Zeiten wird gespeichert`, /^success/.test(e7.ausGut[0] || '') && e7.ausGutAktiv === false, (e7.ausGut[0] || '').slice(0, 60)); } }

        // ---------- E11 Sicherung: erst prüfen, dann zuweisen
        { await nav('backup');
          const kaputt = async (name, inhalt) => { const vor = await p.evaluate(() => ({ a: articles.length, g: groups.length, s: sales.length, erste: groups[0]?.name })); const dVor = dialoge.length; await p.setInputFiles('#restoreFile', { name, mimeType: 'application/octet-stream', buffer: Buffer.from(inhalt) }); await p.evaluate(() => el('restoreBackup').click()); await p.waitForTimeout(1200); const nach = await p.evaluate(() => ({ a: articles.length, g: groups.length, s: sales.length, erste: groups[0]?.name, status: el('restoreStatus').textContent })); return { gleich: vor.a === nach.a && vor.g === nach.g && vor.s === nach.s && vor.erste === nach.erste, status: nach.status, gefragt: dialoge.length > dVor }; };
          const k1 = await kaputt('kaputt.kcfullbackup', JSON.stringify({ format: 'KC_FULL_BACKUP', version: 1, groups: [{ id: 'X1', name: 'Fremdgruppe' }], articles: [{ id: 'F1', name: 'Fremdartikel', category: 'Fremdgruppe', price: 1 }], sales: 5 }));
          pr(`${d}: E11 Sicherung mit kaputtem Inhalt (sales: 5): deutsche Meldung, Artikel/Gruppen im Arbeitsspeicher unverändert, keine Rückfrage`, k1.gleich && !k1.gefragt && /^Fehler: Die Sicherung ist beschädigt/.test(k1.status) && /Verkäufe/.test(k1.status) && /Es wurde nichts geändert/.test(k1.status) && !/is not a function/.test(k1.status), k1.status);
          const k2 = await kaputt('nur-format.kcfullbackup', JSON.stringify({ format: 'KC_FULL_BACKUP' }));
          pr(`${d}: E11 Sicherung ohne Inhalt wird abgelehnt (nicht „wiederhergestellt“)`, k2.gleich && !k2.gefragt && /enthält keine Daten/.test(k2.status) && !/erfolgreich/.test(k2.status), k2.status);
          const k3 = await kaputt('artikel-zahl.kcfullbackup', JSON.stringify({ format: 'KC_FULL_BACKUP', version: 1, groups: [{ id: 'X1', name: 'Fremdgruppe' }], articles: [1, 2], settings: 'x' }));
          pr(`${d}: E11 Artikel-Liste aus Zahlen / Einstellungen als Text: abgelehnt, Stand unverändert`, k3.gleich && /Artikel/.test(k3.status) && /Einstellungen/.test(k3.status), k3.status); }

        if (echt) {
          // ---------- nach dem Neuladen: E3, E6
          await p.evaluate(() => saveAll()); await lade();
          const neu = await p.evaluate((x) => ({ halb: articles.filter((a) => a.category === 'Elf Speisen').map((a) => ({ id: a.id, h: a.halfAllowed === true, p: a.halfPrice })), altDa: articles.some((a) => a.id === x.alt), neuDa: articles.filter((a) => a.id === 'P11-UMB').length, gleicherName: articles.filter((a) => a.name === x.name).map((a) => a.id) }), e6 || { alt: '-', name: '-' });
          pr(`${d}: E3 nach dem Neuladen: halbe Portion und Halbpreis sind noch da`, JSON.stringify(neu.halb) === JSON.stringify(e3vor), `${neu.halb.filter((a) => a.h).length} von ${neu.halb.length}`);
          pr(`${d}: E6 nach dem Neuladen: der alte Standardartikel kommt nicht wieder (kein Duplikat)`, !!e6 && !neu.altDa && neu.neuDa === 1 && JSON.stringify(neu.gleicherName) === '["P11-UMB"]', JSON.stringify(neu.gleicherName));

          // ---------- E12 Kombi-Pakete in der Vollsicherung
          await nav('backup');
          const sich = await p.evaluate(async () => { localStorage.setItem('kc_packages_v100', JSON.stringify([{ id: 'P11-S', name: 'Elf Sicherung', active: true, componentIds: ['grot', 'P11-OK'], price: 4 }])); const mit = fullBackupObject(); mit.checksum = await sha256Hex(JSON.stringify(mit)); const ohne = fullBackupObject(); delete ohne.kombiPakete; ohne.checksum = await sha256Hex(JSON.stringify(ohne)); return { mit: JSON.stringify(mit), ohne: JSON.stringify(ohne), feld: Array.isArray(mit.kombiPakete) ? mit.kombiPakete.map((x) => x.id) : null }; });
          pr(`${d}: E12 die Vollsicherung enthält die Kombi-Pakete`, JSON.stringify(sich.feld) === '["P11-S"]', JSON.stringify(sich.feld));
          const zurueck = async (inhalt) => { await p.setInputFiles('#restoreFile', { name: 'x.kcfullbackup', mimeType: 'application/octet-stream', buffer: Buffer.from(inhalt) }); await Promise.all([p.waitForNavigation({ timeout: 60000 }), p.evaluate(() => el('restoreBackup').click())]); await bereit(); await p.waitForTimeout(3000); await bereit(); await frei(); return p.evaluate(() => (JSON.parse(localStorage.getItem('kc_packages_v100') || '[]') || []).map((x) => x.id)); };
          await p.evaluate(() => localStorage.setItem('kc_packages_v100', '[]'));
          const z1 = await zurueck(sich.mit);
          pr(`${d}: E12 Zurückspielen stellt die Kombi-Pakete wieder her`, JSON.stringify(z1) === '["P11-S"]', JSON.stringify(z1));
          await p.evaluate(() => localStorage.setItem('kc_packages_v100', JSON.stringify([{ id: 'P11-BLEIBT', name: 'bleibt', active: true, componentIds: ['grot'], price: 1 }]))); await nav('backup');
          const z2 = await zurueck(sich.ohne);
          pr(`${d}: E12 alte Sicherung ohne Kombi-Feld: lässt sich einspielen und lässt vorhandene Pakete stehen`, JSON.stringify(z2) === '["P11-BLEIBT"]', JSON.stringify(z2));
          // Aufräumen: „Speisen“ wieder beim Namen nennen
          await nav('groups'); await p.evaluate(() => { const i = groups.findIndex((g) => g.name === 'Elf Speisen'); if (i >= 0) { loadGroup(i); el('gName').value = 'Speisen'; document.querySelector('#groupToolbar button[data-cmd="save"]').click(); } }); await p.waitForTimeout(200);
        }
        pr(`${d}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | ').slice(0, 160));
        await ctx.close();
      }
      // E7 mit gestellter Uhr: ein im Formular hinzugefügter Tag übersteht das Neuzeichnen alle 30 Sekunden (r179 bleibt)
      { const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } });
        await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort())); await ctx.routeWebSocket(/.*/, (ws) => ws.close());
        const p = await ctx.newPage(); p.on('dialog', (dl) => dl.accept().catch(() => {})); await p.clock.install();
        await p.goto(`http://127.0.0.1:${PORT}/pc-manager/index.html`); await p.clock.runFor(4000);
        await p.waitForFunction(() => !!document.querySelector('.nav[data-view="happyhour"]'), null, { timeout: 30000 });
        await p.evaluate(() => document.querySelector('.nav[data-view="happyhour"]').click()); await p.clock.runFor(500);
        const vor = await p.evaluate(() => document.querySelectorAll('#kcHappyHourBody [data-hh="ausnahmeDatum"]').length);
        await p.evaluate(() => document.getElementById('hhAusnahmeNeu').click()); await p.clock.runFor(65000);
        const nach = await p.evaluate(() => ({ zeilen: document.querySelectorAll('#kcHappyHourBody [data-hh="ausnahmeDatum"]').length, plan: (settings.happyHour?.ausnahmen || []).length }));
        pr('pc-manager: E7 ein hinzugefügter, ungespeicherter Tag steht nach 65 Sekunden noch im Formular (und nicht im Plan)', nach.zeilen === vor + 1 && nach.plan === vor, `${vor} → ${nach.zeilen} Zeilen, ${nach.plan} im Plan`);
        await p.evaluate(() => { document.querySelector(`#kcHappyHourBody [data-hh="ausnahmeWeg"][data-tag="${document.querySelectorAll('#kcHappyHourBody [data-hh="ausnahmeDatum"]').length - 1}"]`).click(); }); await p.clock.runFor(200);
        await p.evaluate(() => document.getElementById('hhSpeichern').click()); await p.clock.runFor(500);
        await p.evaluate(() => { window.__p11 = document.querySelector('#kcHappyHourBody').firstElementChild; }); await p.clock.runFor(65000);
        pr('pc-manager: E7 Gegenprobe – nach dem Speichern wird wieder alle 30 Sekunden neu gezeichnet', await p.evaluate(() => window.__p11 !== document.querySelector('#kcHappyHourBody').firstElementChild));
        await ctx.close(); }
    } finally { await b.close(); server.close(); }
  }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`); process.exit(f ? 1 : 0);
})().catch((e) => { console.error('FEHLER', e); process.exit(1); });
