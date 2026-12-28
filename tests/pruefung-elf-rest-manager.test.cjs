/* r181 (24.12.2026) – restliche Punkte aus der elften Prüfung, PC-Manager (im Browser, echt und Schulung).
   Aufruf: node tests/pruefung-elf-rest-manager.test.cjs
   R1 Geplante Preisänderung löschen (KC-PCM-PREISPLAN-LOESCHEN): nur noch nicht wirksame Einträge, mit Rückfrage.
   R2 Halbe Portionen bleiben, wenn bei „Speisen“ Name UND Nummer geändert werden (Kennzeichen halfGroup).
   R3 Artikelnummer ändern: TV-Folie, Lieferant, Ausgabegefäße, Einkaufszutaten, Bestand ziehen mit; Rezept und
      Artikelauswahl einer Kassenoberfläche führen zur Ablehnung (nichts halb umgezogen).
   R4 Vollsicherung: Rückfrage nennt die Kombi-Pakete; weitere Ablagen sind dabei; alte Sicherungen löschen nichts.
   R5 Knöpfe ohne Meldung: QR-Zugang sperren, Empfohlene Grundeinstellung, Standard wiederherstellen,
      Standardlogo verwenden, Code erstellen. */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z !== '' ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => { try { return fs.readFileSync(path.join(W, d), 'utf8'); } catch (e) { return ''; } };
setTimeout(() => { console.log('FEHLER  Zeitlimit (12 min) überschritten'); process.exit(1); }, 12 * 60 * 1000).unref();
const NEUE_ABLAGEN = ['kcm_recipe_procurement_catalog_v1', 'kcm_event_participation_v1', 'kcm_manager_cash_sections_v0161', 'kcm_tv_import_history_v1', 'kcm_verkaeufe_ab', 'kcm_closing_vermerk_name_v1'];
const NIE_SICHERN = ['kcm_manager_security_v018', 'kcm_manager_angemeldet_bleiben_v1', 'kcm_superadmin_qr_payload_v017', 'kcm_security_cards_v1', 'kcm_pseudonyms_v1', 'kcm_time_clock_people_v1', 'kcm_ausweis_fotos_v1', 'kcm_sync_queue', 'kc_manager_supabase_session_v1'];

(async () => {
  for (const d of ['pc-manager', 'schulung/pc-manager']) {
    const app = lies(d + '/app.js');
    if (d !== 'pc-manager') pr(`${d}: Bestandsmodul ist gleich dem echten`, lies('pc-manager/manager-sales-inventory-dashboard.js') === lies(d + '/manager-sales-inventory-dashboard.js'));
    pr(`${d}: Feature-Kennung KC-PCM-PREISPLAN-LOESCHEN steht im Code`, app.includes('KC-PCM-PREISPLAN-LOESCHEN') && app.includes('function kcmGeplantePreisaenderungLoeschen('));
    const liste = (/const VOLLBACKUP_ZUSATZ_ABLAGEN=\[[\s\S]*?\];/.exec(app) || [''])[0] + (/const VOLLBACKUP_ZUSATZ_ABLAGEN_2=\[[\s\S]*?\];/.exec(app) || [''])[0];
    pr(`${d}: R4 Anmeldungen, PIN-Hashes, QR-Geheimnis, Personenlisten, Warteschlange stehen nicht in der Liste der gesicherten Ablagen`, liste.length > 100 && NIE_SICHERN.every((k) => !liste.includes('"' + k + '"')), NIE_SICHERN.filter((k) => liste.includes('"' + k + '"')).join(','));
  }
  let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); }
  if (pw) {
    const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg' };
    const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, dd) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(dd); }); });
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
    const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
    try {
      for (const d of ['pc-manager', 'schulung/pc-manager']) {
        console.log(`— ${d} —`);
        const echt = d === 'pc-manager';
        const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, acceptDownloads: true });
        await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
        await ctx.routeWebSocket(/.*/, (ws) => ws.close());
        const p = await ctx.newPage(), js = [], dialoge = [], st = { ja: true };
        p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (dl) => { dialoge.push(dl.message()); (st.ja ? dl.accept() : dl.dismiss()).catch(() => {}); });
        const bereit = () => p.waitForFunction(() => typeof articles !== 'undefined' && Array.isArray(articles) && articles.length > 0 && typeof kcmBetrag === 'function' && String(window.readArticle).includes('lesenVorher') && !!window.KCManagerMessages && !!window.KCManagerSalesInventoryDashboard, null, { timeout: 60000 });
        const frei = () => p.evaluate(() => { try { managerUnlocked = true; } catch (e) {} document.querySelectorAll('dialog[open]').forEach((x) => { try { x.close(); } catch (e) {} }); });
        const lade = async () => { await p.goto(`http://127.0.0.1:${PORT}/${d}/index.html`); await bereit(); await p.waitForTimeout(echt ? 3000 : 6000); await bereit(); await frei(); };
        const nav = async (view) => { const ok = await p.evaluate((v) => { const k = document.querySelector(`.nav[data-view="${v}"]`); if (!k) return false; k.click(); return true; }, view); await p.waitForTimeout(400); await frei(); return ok; };
        // klickt und liefert die Meldungen, die dieser Klick gebracht hat
        const klick = async (sel, warte = 300) => { const t0 = await p.evaluate(() => window.KCManagerMessages.history().length); await p.evaluate((s) => document.querySelector(s).click(), sel); await p.waitForTimeout(warte); return p.evaluate((t) => window.KCManagerMessages.history().slice(t), t0); };
        const kurz = (m) => JSON.stringify(m.map((x) => x.type + ': ' + x.message.slice(0, 110)));
        const A = (c) => `#articleToolbar button[data-cmd="${c}"]`, G = (c) => `#groupToolbar button[data-cmd="${c}"]`;
        await lade();

        // ---------- R1 geplante Preisänderung löschen
        { await nav('articles');
          const vor = await p.evaluate(async () => { const i = articles.findIndex((a) => a.id === 'grot'); loadArticle(i);
            priceHistory.push({ id: 'r1-alt', articleId: 'grot', articleName: articles[i].name, oldPrice: 1, newPrice: articles[i].price, validFrom: '2021-01-01T00:00:00.000Z', changedAt: '2021-01-01T00:00:00.000Z', user: 'Test', reason: 'wirksam', status: 'active' });
            const andere = articles.find((a) => a.id !== 'grot' && a.category === 'Getränke' && a.price > 0);
            priceHistory.push({ id: 'r1-fremd', articleId: andere.id, articleName: andere.name, oldPrice: andere.price, newPrice: 9.9, validFrom: '2099-03-01T00:00:00.000Z', changedAt: new Date().toISOString(), user: 'Test', reason: '', status: 'scheduled' }); saveAll();
            for (const [preis, tag] of [['9,10', '2099-01-01'], ['9,20', '2099-02-01']]) { el('priceNew').value = preis; el('priceValidDate').value = tag; el('priceValidTime').value = '08:00'; el('schedulePriceChange').click(); await new Promise((r) => setTimeout(r, 150)); }
            const eigene = articlePriceHistory('grot');
            return { name: articles[i].name, preis: articles[i].price, n: eigene.length, id910: eigene.find((x) => x.newPrice === 9.1)?.id, id920: eigene.find((x) => x.newPrice === 9.2)?.id, knoepfe: [...document.querySelectorAll('#priceHistoryBody [data-price-delete]')].map((k) => k.dataset.priceDelete), text: [...document.querySelectorAll('#priceHistoryBody [data-price-delete]')].map((k) => k.textContent.trim()) }; });
          pr(`${d}: R1 jeder geplante Eintrag hat einen Knopf „Löschen“, der wirksame Eintrag nicht`, vor.n === 3 && vor.knoepfe.length === 2 && vor.knoepfe.includes(vor.id910) && vor.knoepfe.includes(vor.id920) && !vor.knoepfe.includes('r1-alt') && vor.text.every((t) => t === 'Löschen'), JSON.stringify({ n: vor.n, knoepfe: vor.knoepfe.length }));
          if (vor.id910 && vor.knoepfe.includes(vor.id910)) {
            st.ja = false; let dVor = dialoge.length; const m0 = await klick(`#priceHistoryBody [data-price-delete="${vor.id910}"]`, 400); st.ja = true;
            const nein = await p.evaluate((id) => priceHistory.some((x) => x.id === id), vor.id910);
            pr(`${d}: R1 Rückfrage nennt Artikel, Preis und Datum; bei „Abbrechen“ bleibt der Eintrag, keine Löschmeldung`, dialoge.length === dVor + 1 && dialoge[dVor].includes(vor.name) && /9,10/.test(dialoge[dVor]) && /1\.1\.2099/.test(dialoge[dVor]) && nein && !m0.some((x) => /gelöscht/.test(x.message)), (dialoge[dVor] || '').replace(/\n/g, ' ').slice(0, 140) + ' / ' + kurz(m0));
            dVor = dialoge.length; const m1 = await klick(`#priceHistoryBody [data-price-delete="${vor.id910}"]`, 400);
            const nach = await p.evaluate((v) => ({ weg: !priceHistory.some((x) => x.id === v.id910), anderer: priceHistory.some((x) => x.id === v.id920), alt: priceHistory.some((x) => x.id === 'r1-alt'), fremd: priceHistory.some((x) => x.id === 'r1-fremd'), preis: articles.find((a) => a.id === 'grot').price, knoepfe: document.querySelectorAll('#priceHistoryBody [data-price-delete]').length, ablage: JSON.parse(localStorage.getItem('kcm_price_history')).some((x) => x.id === v.id910), abgleich: syncQueue.some((x) => x.entity === 'price-history' && x.operation === 'delete' && x.entityId === v.id910) }), vor);
            pr(`${d}: R1 Löschen: Eintrag weg (auch in der Ablage), Preis unverändert, übrige geplante und wirksame Einträge unberührt`, nach.weg && !nach.ablage && nach.anderer && nach.alt && nach.fremd && nach.preis === vor.preis && nach.knoepfe === 1, JSON.stringify(nach));
            pr(`${d}: R1 genau eine Meldung „Geplante Preisänderung gelöscht …“ (keine allgemeine Löschmeldung), genau eine Rückfrage`, m1.length === 1 && m1[0].type === 'success' && /^Geplante Preisänderung gelöscht/.test(m1[0].message) && m1[0].message.includes(vor.name) && dialoge.length === dVor + 1, kurz(m1));
            pr(`${d}: R1 das Löschen ist für den Abgleich vorgemerkt (wie das Anlegen)`, nach.abgleich);
            const m2 = await p.evaluate(() => { const t0 = KCManagerMessages.history().length, erg = kcmGeplantePreisaenderungLoeschen('r1-alt'); return { erg, da: priceHistory.some((x) => x.id === 'r1-alt'), m: KCManagerMessages.history().slice(t0).map((x) => x.type + ': ' + x.message) }; });
            pr(`${d}: R1 Gegenprobe – ein wirksamer Eintrag lässt sich auch direkt nicht löschen (Warnung, Historie bleibt)`, m2.erg === false && m2.da && m2.m.length === 1 && /^warning: .*schon wirksam/.test(m2.m[0]), m2.m.join('|').slice(0, 120));
          } else pr(`${d}: R1 Knopf „Löschen“ am geplanten Eintrag vorhanden`, false);
        }

        // ---------- R3 Artikelnummer ändern
        { await nav('articles');
          const r3 = await p.evaluate(async () => {
            const lesen = (k, leer) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? leer; } catch (e) { return leer; } };
            const rezepte = new Set((lesen('kcm_recipes_v1', []) || []).map((x) => String(x?.productId)));
            const st = articles.find((a) => a.id === 'gweiss' && !rezepte.has('gweiss')) || articles.find((a) => a.category === 'Getränke' && !/minus|plus/.test(a.id) && a.id !== 'grot' && !rezepte.has(a.id) && (window.KCSalesInventoryAnalysisCore?.DEFAULT_STOCK || []).some((s) => Object.prototype.hasOwnProperty.call(s.perSale || {}, a.id)));
            if (!st) return null; const alt = st.id;
            tvPresentation.slides.push({ id: 'r3-folie', type: 'article', articleId: alt, title: 'R3', enabled: true }); saveTvPresentation();
            const lief = lesen('kcm_supplier_links_v1', {}); lief[alt] = { org_id: 'KC_WERNE', article_code: alt, supplier_ref_id: 'r3:lieferant', supplier_name: 'R3 Lieferant', procurement_method: 'delivery' }; localStorage.setItem('kcm_supplier_links_v1', JSON.stringify(lief));
            const gef = lesen('kcm_recipe_serving_materials_v1', {}); gef[alt] = [...(Array.isArray(gef[alt]) ? gef[alt] : []), { materialId: 'R3-TEIL', qtyPerPortion: 2, role: 'Zusatzteil' }]; localStorage.setItem('kcm_recipe_serving_materials_v1', JSON.stringify(gef));
            const kat = window.KCRecipeProcurementCatalog?.seed?.() || lesen('kcm_recipe_procurement_catalog_v1', { links: {} }); kat.links = kat.links || {}; kat.links[alt] = [{ itemId: 'R3-ZUTAT', name: 'R3 Zutat', amount: 1, unit: 'kg', status: 'ok' }]; localStorage.setItem('kcm_recipe_procurement_catalog_v1', JSON.stringify(kat));
            const regelVor = (window.KCSalesInventoryAnalysisCore?.DEFAULT_STOCK || []).filter((s) => Object.prototype.hasOwnProperty.call(s.perSale || {}, alt)).map((s) => s.id + ':' + s.perSale[alt]);
            sales.push({ transactionId: 'r3-bon', bon: 'R3', time: '2026-12-05T10:00:00.000Z', method: 'cash', due: 3.5, total: 3.5, registerId: 'K1', items: [{ id: alt, name: st.name, qty: 1, price: 3.5, lineTotal: 3.5, category: 'Getränke', taxRate: 19 }] }); saveAll();
            document.querySelector(`#articleBody tr[data-i="${articles.findIndex((a) => a.id === alt)}"]`).click(); await new Promise((r) => setTimeout(r, 400)); // Klick auf die Zeile wie im Betrieb: lädt auch die Lieferanten-Zuordnung
            const liefGezeigt = el('kcSupplierSelect')?.value;
            el('aId').value = 'R3-UMB'; el('aId').dispatchEvent(new Event('input', { bubbles: true })); el('aId').dispatchEvent(new Event('change', { bubbles: true })); await new Promise((r) => setTimeout(r, 150));
            if (el('aHappyHour')) el('aHappyHour').checked = false; el('aHalfPrice').value = '';
            const t0 = KCManagerMessages.history().length; document.querySelector('#articleToolbar button[data-cmd="save"]').click(); await new Promise((r) => setTimeout(r, 500));
            const bestand = lesen('kcm_manager_stock_v1', []) || [];
            return { alt, neuDa: articles.some((a) => a.id === 'R3-UMB'), altDa: articles.some((a) => a.id === alt), m: KCManagerMessages.history().slice(t0).map((x) => x.type + ': ' + x.message),
              folie: tvPresentation.slides.find((s) => s.id === 'r3-folie')?.articleId, folieAblage: (lesen('kcm_tv_presentation_v2', {}).slides || []).find((s) => s.id === 'r3-folie')?.articleId,
              lief: lesen('kcm_supplier_links_v1', {})['R3-UMB'], liefAlt: Object.prototype.hasOwnProperty.call(lesen('kcm_supplier_links_v1', {}), alt), liefFeld: el('kcSupplierSelect')?.value, liefGezeigt,
              gef: (lesen('kcm_recipe_serving_materials_v1', {})['R3-UMB'] || []).map((x) => x.materialId + ':' + x.qtyPerPortion),
              zutat: ((lesen('kcm_recipe_procurement_catalog_v1', {}).links || {})['R3-UMB'] || []).map((x) => x.itemId), zutatAlt: ((lesen('kcm_recipe_procurement_catalog_v1', {}).links || {})[alt] || []).map((x) => x.itemId),
              regelVor, regelNeu: bestand.filter((s) => Object.prototype.hasOwnProperty.call(s.perSale || {}, 'R3-UMB')).map((s) => s.id + ':' + s.perSale['R3-UMB']), regelAlt: bestand.filter((s) => Object.prototype.hasOwnProperty.call(s.perSale || {}, alt)).map((s) => s.id + ':' + s.perSale[alt]),
              verkauf: sales.find((t) => t.transactionId === 'r3-bon')?.items?.[0]?.id }; });
          if (!r3) pr(`${d}: R3 Artikel zum Umnummerieren gefunden`, false);
          else {
            pr(`${d}: R3 Nummer geändert, Meldung ohne „nicht umgezogen“`, r3.neuDa && !r3.altDa && r3.m.length > 0 && !r3.m.some((x) => /Nicht auf die neue Nummer umgezogen|kann nicht geändert werden/.test(x)), r3.m.join('|').slice(0, 160));
            pr(`${d}: R3 TV-Folie zeigt auf die neue Nummer (Arbeitsspeicher und Ablage)`, r3.folie === 'R3-UMB' && r3.folieAblage === 'R3-UMB', `${r3.folie}/${r3.folieAblage}`);
            pr(`${d}: R3 Lieferanten-Zuordnung liegt unter der neuen Nummer (nicht mehr unter der alten) und wird im Formular wieder angezeigt`, r3.liefGezeigt === 'r3:lieferant' && r3.lief?.supplier_ref_id === 'r3:lieferant' && r3.lief?.article_code === 'R3-UMB' && !r3.liefAlt && r3.liefFeld === 'r3:lieferant', JSON.stringify({ lief: r3.lief?.supplier_ref_id, code: r3.lief?.article_code, alt: r3.liefAlt, feld: r3.liefFeld, gezeigt: r3.liefGezeigt }));
            pr(`${d}: R3 Ausgabegefäße/Teile liegen unter der neuen Nummer`, r3.gef.includes('R3-TEIL:2'), r3.gef.join(','));
            pr(`${d}: R3 Einkaufszutaten liegen unter der neuen Nummer`, r3.zutat.includes('R3-ZUTAT') && !r3.zutatAlt.includes('R3-ZUTAT'), JSON.stringify({ neu: r3.zutat, alt: r3.zutatAlt }));
            pr(`${d}: R3 Bestand: die neue Nummer hat dieselbe Verbrauchsregel, die alte bleibt für alte Verkäufe`, r3.regelVor.length > 0 && JSON.stringify(r3.regelNeu.slice().sort()) === JSON.stringify(r3.regelVor.slice().sort()) && JSON.stringify(r3.regelAlt.slice().sort()) === JSON.stringify(r3.regelVor.slice().sort()), JSON.stringify({ vor: r3.regelVor, neu: r3.regelNeu, alt: r3.regelAlt }));
            pr(`${d}: R3 der alte Verkauf behält die alte Nummer (Historie)`, r3.verkauf === r3.alt, r3.verkauf);
          }
          // Ablehnungen: Rezept, Kassenoberfläche, Bestand ohne Umzugsweg – jeweils bleibt ALLES beim Alten
          const ablehnung = (fall) => p.evaluate(async (fall) => {
            const lesen = (k, leer) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? leer; } catch (e) { return leer; } };
            const rezVor = localStorage.getItem('kcm_recipes_v1'), weg = window.KCManagerSalesInventoryDashboard.artikelnummerGeaendert;
            const id = fall === 'bestand' ? 'feuer' : fall === 'rezept' ? 'eier' : 'apfel'; if (!articles.some((a) => a.id === id)) return { fehlt: id };
            if (fall === 'rezept') localStorage.setItem('kcm_recipes_v1', JSON.stringify([...(lesen('kcm_recipes_v1', []) || []).filter((x) => x?.productId !== id), { productId: id, name: 'R3 Rezept', status: 'draft', ingredients: [] }]));
            if (fall === 'kasse') settings.posDisplayProfiles = { ...(settings.posDisplayProfiles || {}), R3K: { productIds: [id, 'grot'] } };
            if (fall === 'bestand') window.KCManagerSalesInventoryDashboard.artikelnummerGeaendert = undefined;
            priceHistory.push({ id: 'r3-h-' + fall, articleId: id, articleName: 'x', oldPrice: 1, newPrice: 2, validFrom: '2020-01-01T00:00:00.000Z', changedAt: '2020-01-01T00:00:00.000Z', user: 'Test', reason: '', status: 'active' });
            localStorage.setItem('kc_packages_v100', JSON.stringify([{ id: 'R3-K', name: 'R3 Kombi', active: true, componentIds: [id, 'grot'], price: 4 }]));
            const lief = lesen('kcm_supplier_links_v1', {}); lief[id] = { org_id: 'KC_WERNE', article_code: id, supplier_ref_id: 'r3:x', supplier_name: 'R3 X', procurement_method: 'delivery' }; localStorage.setItem('kcm_supplier_links_v1', JSON.stringify(lief));
            loadArticle(articles.findIndex((a) => a.id === id)); await new Promise((r) => setTimeout(r, 100)); el('aId').value = 'R3-NEIN'; if (el('aHappyHour')) el('aHappyHour').checked = false; el('aHalfPrice').value = '';
            const t0 = KCManagerMessages.history().length; document.querySelector('#articleToolbar button[data-cmd="save"]').click(); await new Promise((r) => setTimeout(r, 400));
            const aus = { m: KCManagerMessages.history().slice(t0).map((x) => x.type + ': ' + x.message), altDa: articles.some((a) => a.id === id), neuDa: articles.some((a) => a.id === 'R3-NEIN'), hist: priceHistory.find((h) => h.id === 'r3-h-' + fall)?.articleId === id, paket: JSON.parse(localStorage.getItem('kc_packages_v100'))[0].componentIds.includes(id), lief: Object.prototype.hasOwnProperty.call(lesen('kcm_supplier_links_v1', {}), id) && !Object.prototype.hasOwnProperty.call(lesen('kcm_supplier_links_v1', {}), 'R3-NEIN'), grab: kcmGeloeschteArtikel().includes(id) };
            // aufräumen
            if (fall === 'rezept') { if (rezVor === null) localStorage.removeItem('kcm_recipes_v1'); else localStorage.setItem('kcm_recipes_v1', rezVor); }
            if (fall === 'kasse') { delete settings.posDisplayProfiles.R3K; }
            if (fall === 'bestand') window.KCManagerSalesInventoryDashboard.artikelnummerGeaendert = weg;
            const i = priceHistory.findIndex((h) => h.id === 'r3-h-' + fall); if (i >= 0) priceHistory.splice(i, 1); localStorage.removeItem('kc_packages_v100'); const l2 = lesen('kcm_supplier_links_v1', {}); delete l2[id]; localStorage.setItem('kcm_supplier_links_v1', JSON.stringify(l2)); saveAll(); loadArticle(articles.findIndex((a) => a.id === id));
            return aus; }, fall);
          for (const [fall, wort] of [['rezept', /Rezept/], ['kasse', /Kassenoberfläche/], ['bestand', /Bestand/]]) { const x = await ablehnung(fall);
            pr(`${d}: R3 Ablehnung „${fall}“: klare Warnung, Artikel, Preishistorie, Kombi, Lieferant bleiben unter der alten Nummer`, !x.fehlt && x.m.length === 1 && /^warning: Die Artikelnummer .* kann nicht geändert werden/.test(x.m[0]) && wort.test(x.m[0]) && /Es wurde nichts gespeichert/.test(x.m[0]) && x.altDa && !x.neuDa && x.hist && x.paket && x.lief && !x.grab, JSON.stringify(x).slice(0, 260)); }
        }

        // ---------- R5 Knöpfe ohne Meldung
        { await nav('emergency');
          await p.evaluate(() => { delete settings.superAdminAccess; });
          const q1 = await klick('#revokeSuperAdminQr', 300);
          pr(`${d}: R5 „QR-Zugang sperren“ ohne Zugang: Warnung „Es gibt keinen QR-Zugang – es wurde nichts geändert“`, q1.length === 1 && q1[0].type === 'warning' && /Es gibt keinen QR-Zugang – es wurde nichts geändert/.test(q1[0].message), kurz(q1));
          await p.evaluate(() => { settings.superAdminAccess = { version: 2, credentialId: 'r5r5r5r5-0000', owner: 'R5', issuedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 864e5).toISOString(), active: true }; });
          const q2 = await klick('#revokeSuperAdminQr', 300), q2s = await p.evaluate(() => ({ aktiv: settings.superAdminAccess?.active, ablage: JSON.parse(localStorage.getItem('kcm_settings')).superAdminAccess?.active }));
          pr(`${d}: R5 Gegenprobe – mit Zugang: gesperrt, gespeichert und als Erfolg gemeldet`, q2.length === 1 && q2[0].type === 'success' && /QR-Zugang wurde gesperrt/.test(q2[0].message) && q2s.aktiv === false && q2s.ablage === false, kurz(q2) + ' ' + JSON.stringify(q2s));
          const q3 = await klick('#revokeSuperAdminQr', 300);
          pr(`${d}: R5 schon gesperrter Zugang: Warnung statt erneuter Erfolgsmeldung`, q3.length === 1 && q3[0].type === 'warning' && /schon gesperrt/.test(q3[0].message), kurz(q3));
          await p.evaluate(() => { delete settings.superAdminAccess; saveAll(); });

          await nav('featureconfig');
          await klick('#featureConfigRecommended', 200);
          const fx = await p.evaluate(() => { const fr = MANAGER_FEATURES.find((x) => !x.locked && x.default !== false); settings[fr.key] = false; renderFeatureConfig(); return fr.key; });
          const f1 = await klick('#featureConfigRecommended', 300), f1s = await p.evaluate((k) => settings[k], fx), f2 = await klick('#featureConfigRecommended', 300);
          pr(`${d}: R5 „Empfohlene Grundeinstellung“: Meldung nennt, was geändert wurde und dass noch gespeichert werden muss`, f1.length === 1 && f1[0].type === 'info' && /1 Schalter geändert/.test(f1[0].message) && /Funktionskonfiguration speichern/.test(f1[0].message) && f1s === true, kurz(f1));
          pr(`${d}: R5 „Empfohlene Grundeinstellung“ ohne Unterschied: Warnung „es wurde nichts geändert“`, f2.length === 1 && f2[0].type === 'warning' && /nichts geändert/.test(f2[0].message), kurz(f2));

          await nav('workspace');
          const w0 = await p.evaluate(() => { document.getElementById('wsPresetCompact').click(); return JSON.stringify(managerWorkspaceDraft) !== JSON.stringify(managerDefaultWorkspace()); });
          const w1 = await klick('#wsReset', 300), w1s = await p.evaluate(() => JSON.stringify(managerWorkspaceDraft) === JSON.stringify(managerDefaultWorkspace())), w2 = await klick('#wsReset', 300);
          pr(`${d}: R5 „Standard wiederherstellen“: Meldung, dass der Standard eingestellt und noch zu speichern ist`, w0 && w1.length === 1 && w1[0].type === 'info' && /wieder auf dem Standard/.test(w1[0].message) && /Kassenoberfläche speichern/.test(w1[0].message) && w1s, kurz(w1) + ' vorher anders: ' + w0);
          pr(`${d}: R5 „Standard wiederherstellen“ ohne Unterschied: Warnung „es wurde nichts geändert“`, w2.length === 1 && w2[0].type === 'warning' && /nichts geändert/.test(w2[0].message), kurz(w2));

          await nav('settings');
          await p.evaluate(() => { clubLogoDraft = 'data:image/png;base64,AAAA'; });
          const l1 = await klick('#clearClubLogo', 300), l1s = await p.evaluate(() => clubLogoDraft), l2 = await p.evaluate(async () => { const merk = settings.clubLogo; settings.clubLogo = ''; const t0 = KCManagerMessages.history().length; document.getElementById('clearClubLogo').click(); await new Promise((r) => setTimeout(r, 200)); settings.clubLogo = merk; return KCManagerMessages.history().slice(t0); });
          pr(`${d}: R5 „Standardlogo verwenden“: Meldung, dass das Standardlogo gewählt und noch zu speichern ist`, l1.length === 1 && l1[0].type === 'info' && /Standardlogo ist ausgewählt/.test(l1[0].message) && /Einstellungen speichern/.test(l1[0].message) && l1s === '', kurz(l1));
          pr(`${d}: R5 „Standardlogo verwenden“ ohne eigenes Logo: Warnung „es wurde nichts geändert“`, l2.length === 1 && l2[0].type === 'warning' && /nichts geändert/.test(l2[0].message), kurz(l2));

          await nav('configuration');
          const c1 = await p.evaluate(async () => { const feld = document.getElementById('configCode'), knopf = feld?.closest('.code-field-row')?.querySelector('.code-create-btn'); if (!knopf) return null; feld.value = ''; const t0 = KCManagerMessages.history().length; knopf.click(); await new Promise((r) => setTimeout(r, 200)); const m = KCManagerMessages.history().slice(t0); return { m, wert: feld.value, text: knopf.textContent, verraten: m.some((x) => x.message.includes(feld.value)) }; });
          pr(`${d}: R5 Konfiguration „Code erstellen“: Code steht im Feld, Meldung sagt es – ohne den verdeckten Code zu nennen`, !!c1 && c1.text === 'Code erstellen' && /^\d{6}$/.test(c1.wert) && c1.m.length === 1 && c1.m[0].type === 'info' && /sechsstelliger Code steht jetzt im Feld/.test(c1.m[0].message) && !c1.verraten, c1 ? kurz(c1.m) : 'Knopf fehlt');
          const cz = await p.evaluate(() => ['configCode', 'salesCode'].map((id) => { const f = document.getElementById(id), k = f?.closest('.code-field-row')?.querySelector('[aria-pressed]'); if (!k) return null; f.value = '123456'; const a = [f.type, k.textContent]; k.click(); const b = [f.type, k.textContent, f.value]; k.click(); return [...a, ...b, f.type].join('/'); }));
          pr(`${d}: Verwaltungscode lässt sich mit „Anzeigen“ lesen und wieder verdecken (KC-VERWALTUNGSCODE-LESBAR)`, cz.every((x) => x === 'password/Anzeigen/text/Verdecken/123456/password'), cz.join(' | '));
          await nav('articles');
          const c2 = await p.evaluate(async () => { const feld = document.getElementById('aBarcode'), knopf = feld?.closest('.code-field-row')?.querySelector('.code-create-btn'); if (!knopf) return null; const vor = feld.value, t0 = KCManagerMessages.history().length; knopf.click(); await new Promise((r) => setTimeout(r, 200)); const m = KCManagerMessages.history().slice(t0), wert = feld.value; feld.value = vor; return { m, wert }; });
          pr(`${d}: R5 Artikel „Code erstellen“: Meldung nennt den neuen Code und dass er erst nach dem Speichern gilt`, !!c2 && /^ART-/.test(c2.wert) && c2.m.length === 1 && c2.m[0].type === 'info' && c2.m[0].message.includes(c2.wert) && /nach dem Speichern/.test(c2.m[0].message), c2 ? kurz(c2.m) : 'Knopf fehlt');
        }

        // ---------- R2 halbe Portionen: Name UND Nummer von „Speisen“ ändern
        { await nav('groups');
          const h0 = await p.evaluate(() => ({ kenn: groups.filter((g) => g.halfGroup === true).map((g) => g.name).sort(), halb: articles.filter((a) => a.category === 'Speisen' && a.halfAllowed).map((a) => a.id + ':' + a.halfPrice).sort(), i: groups.findIndex((g) => g.name === 'Speisen'), ohne: Object.prototype.hasOwnProperty.call(cleanGroup({ id: 'R2-X', name: 'Deko' }), 'halfGroup') }));
          pr(`${d}: R2 „Speisen“ und „Getränke“ tragen das Kennzeichen, eine andere Gruppe nicht`, h0.kenn.includes('Speisen') && h0.kenn.includes('Getränke') && !h0.ohne && h0.halb.length > 0, JSON.stringify({ kenn: h0.kenn, halb: h0.halb.length }));
          await p.evaluate((i) => { loadGroup(i); el('gId').value = 'R2-ESSEN'; el('gName').value = 'Essen und Mehr'; }, h0.i);
          const gm = await klick(G('save'), 400);
          // Gegenprobe: neue Gruppe ohne Kennzeichen – Artikel dort bekommt keine halbe Portion
          await klick(G('new'), 100); await p.evaluate(() => { el('gId').value = 'R2-DEKO'; el('gName').value = 'Deko'; }); await klick(G('save'), 300);
          const sich = await p.evaluate(() => { const b = fullBackupObject(); return b.groups.find((g) => g.id === 'R2-ESSEN')?.halfGroup === true && cleanGroup(JSON.parse(JSON.stringify(b.groups.find((g) => g.id === 'R2-ESSEN')))).halfGroup === true; });
          await lade();
          const h1 = await p.evaluate(() => ({ gruppe: groups.find((g) => g.id === 'R2-ESSEN'), halb: articles.filter((a) => a.category === 'Essen und Mehr' && a.halfAllowed).map((a) => a.id + ':' + a.halfPrice).sort(), deko: groups.find((g) => g.id === 'R2-DEKO')?.halfGroup, dekoHalb: kcHalbGruppe('Deko'), essenHalb: kcHalbGruppe('Essen und Mehr'), namen: groups.map((g) => g.id + '=' + g.name) }));
          pr(`${d}: R2 Name UND Nummer geändert, neu geladen: Gruppe trägt das Kennzeichen, alle halben Portionen und Halbpreise sind noch da`, gm.every((x) => x.type !== 'warning' || !/nichts gespeichert/.test(x.message)) && h1.gruppe?.halfGroup === true && h1.gruppe?.name === 'Essen und Mehr' && h1.essenHalb === true && JSON.stringify(h1.halb) === JSON.stringify(h0.halb), JSON.stringify({ vorher: h0.halb.length, nachher: h1.halb.length, gruppe: h1.gruppe?.id, m: gm.map((x) => x.type) }));
          pr(`${d}: R2 das Kennzeichen steht in der Vollsicherung und übersteht das Bereinigen`, sich === true);
          pr(`${d}: R2 Gegenprobe – eine neue Gruppe „Deko“ hat kein Kennzeichen und keine halben Portionen`, h1.deko !== true && h1.dekoHalb === false, JSON.stringify({ deko: h1.deko, dekoHalb: h1.dekoHalb }));
          pr(`${d}: R2 die Standardgruppe kommt unter der alten Nummer nicht leer zurück (keine Gruppe „Speisen“, kein doppelter Name)`, !h1.namen.some((x) => /=Speisen$/.test(x)) && new Set(h1.namen.map((x) => x.split('=')[1])).size === h1.namen.length, h1.namen.join(', '));
          // ---------- R1/R3 nach dem Neuladen
          const neu = await p.evaluate(() => { const lesen = (k, leer) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? leer; } catch (e) { return leer; } }; return { geplant: priceHistory.filter((x) => x.articleId === 'grot' && x.validFrom > new Date().toISOString()).map((x) => x.newPrice), alt: priceHistory.some((x) => x.id === 'r1-alt'), umb: articles.filter((a) => a.id === 'R3-UMB').length, folie: (tvPresentation.slides || []).find((s) => s.id === 'r3-folie')?.articleId, lief: lesen('kcm_supplier_links_v1', {})['R3-UMB']?.supplier_ref_id, regel: (lesen('kcm_manager_stock_v1', []) || []).some((s) => Object.prototype.hasOwnProperty.call(s.perSale || {}, 'R3-UMB')) }; });
          pr(`${d}: R1 nach dem Neuladen: die gelöschte Preisänderung bleibt weg, die andere geplante und die wirksame sind da`, JSON.stringify(neu.geplant) === '[9.2]' && neu.alt, JSON.stringify(neu.geplant));
          pr(`${d}: R3 nach dem Neuladen: Artikel einmal unter der neuen Nummer, TV-Folie, Lieferant und Bestandsregel stehen dort`, neu.umb === 1 && neu.folie === 'R3-UMB' && neu.lief === 'r3:lieferant' && neu.regel, JSON.stringify(neu));
        }

        // ---------- R4 Vollsicherung
        { await nav('backup');
          const zurueck = async (inhalt) => { const dVor = dialoge.length; await p.setInputFiles('#restoreFile', { name: 'x.kcfullbackup', mimeType: 'application/octet-stream', buffer: Buffer.from(inhalt) }); await Promise.all([p.waitForNavigation({ timeout: 60000 }), p.evaluate(() => el('restoreBackup').click())]); await bereit(); await p.waitForTimeout(3000); await bereit(); await frei(); return dialoge.slice(dVor).join('\n'); };
          const s = await p.evaluate(async (NEU) => {
            NEU.forEach((k) => localStorage.setItem(k, k === 'kcm_recipe_procurement_catalog_v1' ? localStorage.getItem(k) || '{"links":{}}' : JSON.stringify({ r4: k })));
            localStorage.setItem('kcm_programm_wm2026_R4-TEST', '1'); localStorage.setItem('kcm_verkaeufe_ab', '2026-11-01');
            localStorage.setItem('kc_packages_v100', JSON.stringify([{ id: 'R4-K', name: 'R4 Kombi', active: true, componentIds: ['grot'], price: 4 }]));
            posAdminAudit.push({ id: 'r4-audit', time: new Date().toISOString(), action: 'r4' }); saveAll();
            const mit = fullBackupObject(); mit.checksum = await sha256Hex(JSON.stringify(mit));
            const ohneKombi = fullBackupObject(); delete ohneKombi.kombiPakete; ohneKombi.checksum = await sha256Hex(JSON.stringify(ohneKombi));
            // „alte“ Sicherung (Stand r180): ohne die neuen Ablagen und ohne Angabe des Umfangs
            const alt = fullBackupObject(); delete alt.zusatzAblagenUmfang; Object.keys(alt.zusatzAblagen).forEach((k) => { if (NEU.includes(k) || k.startsWith('kcm_programm_wm2026_') || k === 'kcm_pos_admin_audit' || k === 'kcm_pos_admin_changes') delete alt.zusatzAblagen[k]; }); alt.checksum = await sha256Hex(JSON.stringify(alt));
            // neue Sicherung, in der eine Ablage und der Programm-Merker fehlen (gab es beim Sichern nicht)
            const leer = fullBackupObject(); delete leer.zusatzAblagen.kcm_event_participation_v1; delete leer.zusatzAblagen['kcm_programm_wm2026_R4-TEST']; leer.checksum = await sha256Hex(JSON.stringify(leer));
            return { mit: JSON.stringify(mit), ohneKombi: JSON.stringify(ohneKombi), alt: JSON.stringify(alt), leer: JSON.stringify(leer), drin: NEU.filter((k) => typeof mit.zusatzAblagen[k] === 'string'), praefix: mit.zusatzAblagen['kcm_programm_wm2026_R4-TEST'], audit: /r4-audit/.test(mit.zusatzAblagen.kcm_pos_admin_audit || ''), umfang: mit.zusatzAblagenUmfang, version: mit.version, geheim: Object.keys(mit.zusatzAblagen).filter((k) => /security|angemeldet|superadmin|pseudonym|people|fotos|session|sync_queue/.test(k)) }; }, NEUE_ABLAGEN);
          pr(`${d}: R4 die Vollsicherung enthält die bisher fehlenden Ablagen (Einkaufszutaten, Teilnahme, Empfängergruppen, Bereiche, TV-Aufträge, TV-Importe …)`, s.drin.length === NEUE_ABLAGEN.length && s.version === 5, NEUE_ABLAGEN.filter((k) => !s.drin.includes(k)).join(','));
          pr(`${d}: R4 Tagesprogramm-Merker (per Präfix) und Änderungsprotokoll der Kassenverwaltung sind dabei, der Umfang ist vermerkt`, s.praefix === '1' && s.audit && Array.isArray(s.umfang) && s.umfang.includes('kcm_event_participation_v1') && s.umfang.includes('kcm_programm_wm2026_*'), JSON.stringify({ praefix: s.praefix, audit: s.audit }));
          pr(`${d}: R4 keine Anmeldung, kein PIN-Hash, kein QR-Geheimnis, keine Personenliste in der Sicherung`, s.geheim.length === 0, s.geheim.join(','));
          // a) Rückfrage nennt die Kombi-Pakete; Zurückspielen stellt die Ablagen wieder her
          await p.evaluate((NEU) => { NEU.forEach((k) => localStorage.setItem(k, k === 'kcm_recipe_procurement_catalog_v1' ? '{"links":{"r4":[]}}' : '"ANDERS"')); localStorage.removeItem('kcm_programm_wm2026_R4-TEST'); localStorage.setItem('kcm_programm_wm2026_R4-FREMD', '1'); localStorage.setItem('kc_packages_v100', '[]'); }, NEUE_ABLAGEN);
          const frage1 = await zurueck(s.mit);
          pr(`${d}: R4 Rückfrage vor dem Zurückspielen nennt die Kombi-Pakete der Kasse auf diesem Gerät`, /1 Kombi-Paket/.test(frage1) && /ersetzt auch die Kombi-Pakete der Kasse auf diesem Gerät/.test(frage1), frage1.replace(/\n/g, ' ').slice(0, 60) + ' …');
          const z1 = await p.evaluate((NEU) => ({ ok: NEU.filter((k) => k !== 'kcm_recipe_procurement_catalog_v1' && localStorage.getItem(k) === JSON.stringify({ r4: k })), merker: localStorage.getItem('kcm_programm_wm2026_R4-TEST'), fremd: localStorage.getItem('kcm_programm_wm2026_R4-FREMD'), ab: localStorage.getItem('kcm_verkaeufe_ab'), audit: posAdminAudit.some((x) => x.id === 'r4-audit'), paket: (JSON.parse(localStorage.getItem('kc_packages_v100') || '[]') || []).map((x) => x.id) }), NEUE_ABLAGEN.filter((k) => k !== 'kcm_verkaeufe_ab'));
          pr(`${d}: R4 Zurückspielen stellt die neuen Ablagen wieder her (auch den Programm-Merker; ein Merker, den die Sicherung nicht kennt, entfällt)`, z1.ok.length === NEUE_ABLAGEN.length - 2 && z1.merker === '1' && z1.fremd === null && z1.ab === '2026-11-01' && z1.audit && JSON.stringify(z1.paket) === '["R4-K"]', JSON.stringify(z1).slice(0, 240));
          // b) Sicherung ohne Kombi-Feld: Rückfrage nennt keine Kombi-Pakete
          await nav('backup'); const frage2 = await zurueck(s.ohneKombi);
          pr(`${d}: R4 Gegenprobe – Sicherung ohne Kombi-Pakete: die Rückfrage nennt sie nicht`, frage2.length > 0 && !/Kombi-Paket/.test(frage2));
          // c) alte Sicherung ohne die neuen Felder: Vorhandenes bleibt
          await p.evaluate((NEU) => { NEU.forEach((k) => { if (k !== 'kcm_recipe_procurement_catalog_v1') localStorage.setItem(k, '"BLEIBT"'); }); localStorage.setItem('kcm_programm_wm2026_R4-BLEIBT', '1'); localStorage.setItem('kcm_accounts', JSON.stringify([{ id: 'r4-konto-neu' }])); }, NEUE_ABLAGEN);
          await nav('backup'); await zurueck(s.alt);
          const z3 = await p.evaluate((NEU) => ({ bleibt: NEU.filter((k) => k !== 'kcm_recipe_procurement_catalog_v1' && localStorage.getItem(k) === '"BLEIBT"').length, kat: localStorage.getItem('kcm_recipe_procurement_catalog_v1') !== null, merker: localStorage.getItem('kcm_programm_wm2026_R4-BLEIBT'), konto: /r4-konto-neu/.test(localStorage.getItem('kcm_accounts') || '') }), NEUE_ABLAGEN);
          pr(`${d}: R4 alte Sicherung ohne die neuen Felder: lässt sich einspielen und löscht nichts Vorhandenes (neue Ablagen, Programm-Merker)`, z3.bleibt === NEUE_ABLAGEN.length - 1 && z3.kat && z3.merker === '1', JSON.stringify(z3));
          pr(`${d}: R4 Gegenprobe – die bisherigen Zusatz-Ablagen (Konten) werden wie bisher aus der alten Sicherung ersetzt`, z3.konto === false, String(z3.konto));
          // d) neue Sicherung, in der eine Ablage fehlt: sie wird geleert (Umfang vermerkt)
          await nav('backup'); await zurueck(s.leer);
          const z4 = await p.evaluate(() => ({ teilnahme: localStorage.getItem('kcm_event_participation_v1'), merker: localStorage.getItem('kcm_programm_wm2026_R4-TEST'), gruppen: localStorage.getItem('kcm_tv_import_history_v1') }));
          pr(`${d}: R4 neue Sicherung, in der eine Ablage fehlt: diese Ablage ist danach leer, die übrigen kommen aus der Sicherung`, z4.teilnahme === null && z4.merker === null && z4.gruppen === JSON.stringify({ r4: 'kcm_tv_import_history_v1' }), JSON.stringify(z4));
        }
        pr(`${d}: kein Skriptfehler im ganzen Lauf`, js.length === 0, js.slice(0, 3).join(' | '));
        await ctx.close();
      }
    } finally { await b.close(); server.close(); }
  }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`); process.exit(f ? 1 : 0);
})().catch((e) => { console.error('FEHLER', e); process.exit(1); });
