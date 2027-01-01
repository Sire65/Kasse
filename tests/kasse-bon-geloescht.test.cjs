'use strict';
// KC-KASSE-BON-GELOESCHT + KC-KASSE-HH-REITER (17.12.2026, Wunsch Betreiber):
// 1. Oben in der Meldungszeile steht „Bon wurde gelöscht“, immer wenn ein Bon/Warenkorb gelöscht wurde.
// 2. Läuft keine Happy Hour, gibt es oben keinen Reiter „Happy Hour“ – die anderen teilen sich die Breite.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
let n = 0, fehler = 0; const p = (t, b, x) => { n++; if (!b) fehler++; console.log(`${b ? '  OK  ' : 'FEHLER'} ${t}${x ? `  [${x}]` : ''}`); };
const typen = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const f = path.join(W, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(W) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': typen[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
(async () => {
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const basis = `http://127.0.0.1:${srv.address().port}`;
  const b = await chromium.launch();
  for (const kasse of ['pos', 'schulung/pos']) {
    const c = await b.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
    await c.addInitScript(() => { localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
    const s = await c.newPage(); const jsf = []; s.on('pageerror', (e) => jsf.push(e.message));
    await s.route('**/*', (r) => (r.request().url().startsWith(basis) ? r.continue() : r.abort()));
    await s.goto(`${basis}/${kasse}/index.html`); await s.waitForTimeout(2500);
    await s.addStyleTag({ content: '#fullscreenGate,#kcStartupSummary,#kcPinLockOverlay{display:none!important}' });
    await s.getByText('KASSE STARTEN').first().click({ timeout: 3000 }).catch(() => {});
    await s.waitForTimeout(800);
    await s.evaluate(() => { document.querySelectorAll('[data-kc-sperrend]').forEach((e) => { e.style.display = 'none'; }); document.querySelectorAll('dialog[open]').forEach((d) => d.close()); });
    const zeile = () => s.evaluate(() => (document.getElementById('notificationBar').textContent || '').replace(/\s+/g, ' ').trim());
    const sichtbar = () => s.evaluate(() => { const e = document.getElementById('notificationBar'), r = e.getBoundingClientRect(); return r.width > 50 && r.height > 10 && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none'; });
    const rein = (anzahl) => s.evaluate((k) => { const liste = productsForSale().filter((a) => !a.optionGroup && Number(a.price) > 0).slice(0, k); liste.forEach((a) => addConfiguredProduct(a)); renderCart(); return state.cart.length; }, anzahl);
    const bestaetigen = async () => { await s.waitForTimeout(250); await s.evaluate(() => { const d = [...document.querySelectorAll('dialog[open]')].pop(); const k = d && [...d.querySelectorAll('button')].find((x) => /^(ja|ok|verwerfen|entfernen|stornieren|bestätigen|löschen)/i.test(x.textContent.trim()) || x.classList.contains('primary-action') || x.classList.contains('danger-action') || x.id === 'confirmYes'); if (k) k.click(); }); await s.waitForTimeout(350); };
    const leeren = () => s.evaluate(() => { if (window.KCMessageCore) KCMessageCore.add('Prüfmeldung davor', 'info'); });

    // --- 1a) Bon mit der Taste „BON 🗑“ löschen ---
    p(`${kasse}: zwei Artikel im Bon`, await rein(2) === 2);
    await leeren();
    await s.evaluate(() => document.getElementById('voidBonBtn').click()); await bestaetigen();
    p(`${kasse}: BON 🗑 – Bon ist leer`, await s.evaluate(() => state.cart.length) === 0);
    p(`${kasse}: BON 🗑 – oben steht „Bon wurde gelöscht“`, /Bon wurde gelöscht/.test(await zeile()) && await sichtbar(), await zeile());
    p(`${kasse}: die Meldung steht auch im Meldungsverlauf`, await s.evaluate(() => !window.KCMessageCore || KCMessageCore.entries().some((e) => e.text === 'Bon wurde gelöscht')));

    // --- 1b) Abbrechen im Rückfrage-Fenster: nichts gelöscht, keine Meldung ---
    await rein(1); await leeren();
    await s.evaluate(() => document.getElementById('voidBonBtn').click()); await s.waitForTimeout(250);
    await s.evaluate(() => { const d = [...document.querySelectorAll('dialog[open]')].pop(); if (d) d.close(); }); await s.waitForTimeout(300);
    p(`${kasse}: Rückfrage abgebrochen – Bon bleibt, keine Löschmeldung`, await s.evaluate(() => state.cart.length) === 1 && !/Bon wurde gelöscht/.test(await zeile()), await zeile());

    // --- 1c) letzten Artikel einzeln stornieren: Bon ist damit weg ---
    await leeren();
    await s.evaluate(() => { document.querySelector('#cartList [data-action="delete"], #cartList [data-a="delete"]').click(); }); await bestaetigen();
    p(`${kasse}: letzter Artikel storniert – „Bon wurde gelöscht“`, await s.evaluate(() => state.cart.length) === 0 && /Bon wurde gelöscht/.test(await zeile()), await zeile());

    // --- 1d) einen von zwei Artikeln stornieren: Bon besteht weiter, andere Meldung ---
    await rein(2); await leeren();
    await s.evaluate(() => { document.querySelector('#cartList [data-action="delete"], #cartList [data-a="delete"]').click(); }); await bestaetigen();
    p(`${kasse}: einer von zwei storniert – Bon bleibt, Meldung nennt den Artikel`, await s.evaluate(() => { const m = KCMessageCore.entries().map((e) => e.text), ab = m.lastIndexOf('Prüfmeldung davor'), neu = m.slice(ab + 1); return state.cart.length === 1 && neu.some((t) => /wurde aus dem Einkaufswagen entfernt/.test(t)) && !neu.includes('Bon wurde gelöscht'); }), await zeile());

    // --- 1e) Menge mit − auf null: Bon ist damit weg ---
    await leeren();
    await s.evaluate(() => { document.querySelector('#cartList [data-action="minus"], #cartList [data-a="minus"]').click(); }); await s.waitForTimeout(300);
    p(`${kasse}: letzter Artikel mit − auf 0 – „Bon wurde gelöscht“`, await s.evaluate(() => state.cart.length) === 0 && /Bon wurde gelöscht/.test(await zeile()), await zeile());

    // --- 1f) Verkauf abgeschlossen ist KEIN Löschen ---
    await rein(1); await leeren();
    await s.evaluate(() => completeSale('cash', { silent: true })); await s.waitForTimeout(1200);
    await s.evaluate(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); });
    p(`${kasse}: bezahlter Verkauf – Bon leer, aber keine Löschmeldung`, await s.evaluate(() => state.cart.length) === 0 && !/Bon wurde gelöscht/.test(await zeile()), await zeile());

    // --- 2) Happy-Hour-Reiter ---
    const reiter = () => s.evaluate(() => { const box = document.getElementById('categories').getBoundingClientRect(); const k = [...document.querySelectorAll('#categories button[data-cat]')].filter((x) => getComputedStyle(x).display !== 'none'); return { namen: k.map((x) => x.dataset.cat), breite: Math.round(k[0].getBoundingClientRect().width), zeilen: new Set(k.map((x) => Math.round(x.getBoundingClientRect().top))).size, gefuellt: Math.round(k.reduce((a, x) => a + x.getBoundingClientRect().width, 0)), platz: Math.round(box.width) }; });
    const ohne = await reiter();
    p(`${kasse}: ohne Happy Hour kein Reiter „Happy Hour“`, !ohne.namen.includes('Happy Hour'), ohne.namen.join(','));
    // Eine im PC-Manager angelegte Warengruppe „Happy Hour“ mit einem Artikel darin.
    await s.evaluate(() => { GROUPS.push({ id: 'WGHH', name: 'Happy Hour', shortName: 'HH', sortOrder: 5, color: '#f59e0b', active: true }); if (typeof displayProfile !== 'undefined' && Array.isArray(displayProfile.groupIds)) displayProfile.groupIds.push('WGHH'); renderCategories(); });
    const mitGruppe = await reiter();
    p(`${kasse}: Warengruppe „Happy Hour“ angelegt, Happy Hour aus – Reiter bleibt weg`, !mitGruppe.namen.includes('Happy Hour') && mitGruppe.namen.join() === ohne.namen.join(), mitGruppe.namen.join(','));
    p(`${kasse}: die übrigen Reiter sind genauso breit wie ohne die Gruppe und stehen in einer Zeile`, mitGruppe.breite === ohne.breite && mitGruppe.zeilen === 1, JSON.stringify(mitGruppe));
    // Happy Hour läuft jetzt (Angebot für einen Artikel, ganztägig heute).
    await s.evaluate(() => { const a = productsForSale().find((x) => !x.optionGroup && Number(x.price) > 1); const t = new Date(), d = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; OFFERS.push({ id: 'HH-PRUEF', name: 'Happy Hour Prüfung', type: 'happyhour', productIds: [a.id], priceMode: 'fixed', priceValue: Number(a.price) - 0.5, startDate: d, endDate: d, startTime: '00:00', endTime: '23:59', weekdays: [0, 1, 2, 3, 4, 5, 6], active: true, manualStart: false }); renderCategories(); });
    const an = await reiter();
    p(`${kasse}: Happy Hour läuft – Reiter „Happy Hour“ ist da`, an.namen.includes('Happy Hour') && an.namen.length === ohne.namen.length + 1, an.namen.join(','));
    p(`${kasse}: … und nur einmal (Zeitplan-Reiter und Warengruppe nicht doppelt)`, an.namen.filter((x) => x === 'Happy Hour').length === 1, an.namen.join(','));
    // Happy Hour wieder aus.
    await s.evaluate(() => { OFFERS = OFFERS.filter((o) => o.id !== 'HH-PRUEF'); state.activeCategory = 'Happy Hour'; renderCategories(); });
    const wieder = await reiter();
    p(`${kasse}: Happy Hour vorbei – Reiter weg, die anderen wieder breiter`, !wieder.namen.includes('Happy Hour') && wieder.breite === ohne.breite && wieder.breite >= an.breite, JSON.stringify({ an: an.breite, aus: wieder.breite }));
    p(`${kasse}: stand man gerade auf „Happy Hour“, springt die Kasse auf eine vorhandene Gruppe`, await s.evaluate(() => state.activeCategory !== 'Happy Hour' && categories().includes(state.activeCategory)));
    p(`${kasse}: keine JS-Fehler`, jsf.length === 0, jsf.join(' | '));
    await c.close();
  }
  await b.close(); srv.close();
  console.log(fehler ? `kasse-bon-geloescht: ${fehler} von ${n} FEHLGESCHLAGEN` : `PASS kasse-bon-geloescht (${n} Prüfungen)`);
  process.exit(fehler ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
