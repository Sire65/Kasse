/* KC-MANAGER-VERKAUFSTAFEL (08.12.2026, Festlegung Hansi): Dashboard-Reiter „📋 Verkaufstafel“ im PC-Manager.
 * Teil 1 – Rechnung (ohne Browser), Bons von Hand:
 *   Speisen/Getränke getrennt, Stück je Markttag (Berliner Tag) und gesamt, ½ Portion = 0,5,
 *   Pfand Glas und Feuerzange getrennt: automatisch am Getränk + eigene Pfand-Taste = ausgegeben,
 *   Rückgabe-Tasten (auch „Glas + Feuerzange“) und „Pfand behalten“ = zurück, Storno zieht ab, Reklamation gibt kein Pfand zurück,
 *   Personal/Helfer: Ware zählt, Pfand nur als Leihpfand; Training, Trinkgeld/Entnahme, Rabattzeilen, Bons vor „ab“ und Doppelte zählen nicht;
 *   schlanke (große) Bons werden gezählt und als Hinweis genannt.
 * Teil 2 – Browser: echte Kasse bucht (completeSale, Storno, Pfand behalten), der Test-Dienst (127.0.0.1:47392 abgefangen, nie der echte
 *   Mini-PC) liefert genau diese Bons an den echten PC-Manager. Reiter erscheint im Dashboard, Tabelle stimmt, alte Reiter gehen weiter,
 *   Dienst weg -> Hinweis, Zahlen bleiben, VERALTET. Erster Abruf ohne Dienst -> nur Hinweis, keine Nullen.
 * Aufruf: node tests/manager-verkaufstafel.test.cjs   (Bildschirmfoto: BILD=/pfad/bild.png)
 */
'use strict';
const path = require('path'), fs = require('fs'), http = require('http');
const W = path.join(__dirname, '..');
let f = 0; const pr = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z !== '' ? '  [' + z + ']' : ''}`); if (!b) f++; };

// ---------------- Teil 1: Rechnung ----------------
require(path.join(W, 'pc-manager', 'kc-verkaufstafel.js'));
const VT = globalThis.KCVerkaufstafel;
pr('Modul lädt ohne Bildschirm, Version 1.0.1', !!VT && VT.VERSION === '1.0.1');
const glas = { id: 'glass', name: 'Glaspfand', price: 2 }, zange = { id: 'tong', name: 'Feuerzangenpfand', price: 2 };
const SA = '2026-12-05T11:00:00Z', SO = '2026-12-06T15:00:00Z', NACH_MITTERNACHT = '2026-12-06T23:30:00Z'; // = Mo 07.12. 00:30 in Berlin
const bon = (id, time, items, extra = {}) => ({ transactionId: id, time, type: 'sale', items, ...extra });
const bons = [
  bon('A', SA, [
    { id: 'gruenkohl', name: 'Grünkohl', category: 'Speisen', price: 5.5, qty: 3, deposits: [] },
    { id: 'gruenkohl', name: 'Grünkohl', category: 'Speisen', price: 3, qty: 1, portionFactor: 0.5, deposits: [] },
    { id: 'grot', name: 'Glühwein rot', category: 'Getränke', price: 3.5, qty: 2, deposits: [glas] },
    { id: 'feuer', name: 'Feuerzangenbowle', category: 'Getränke', price: 5, qty: 1, deposits: [glas, zange] },
    { id: 'glasplus', name: 'Glaspfand', category: 'Pfand', price: 2, qty: 1 },
    { id: 'DISCOUNT', name: 'Rabatt 10 %', category: 'Rabatt', price: -1, qty: 1, discountLine: true }]),
  bon('B', SA, [{ id: 'glasminus', name: 'Glasrückgabe', category: 'Pfand', price: -2, qty: 2 },
    { id: 'glaszangebundleminus', name: 'Glas + Feuerzange Rückgabe', category: 'Pfand', price: -4, qty: 1 }]),
  // Pfand behalten: Rückgabe wird mit Zahlart „pfand-trinkgeld“ gebucht -> zählt als Glas zurück
  bon('C', SO, [{ id: 'glasminus', name: 'Glasrückgabe', category: 'Pfand', price: -2, qty: 1 }], { method: 'pfand-trinkgeld' }),
  // Storno des Glühwein-Bons D (2 Stück + Pfand) -> alles wieder raus
  bon('D', SO, [{ id: 'grot', name: 'Glühwein rot', category: 'Getränke', price: 3.5, qty: 2, deposits: [glas] }]),
  bon('D-STORNO', SO, [{ id: 'grot', name: 'Glühwein rot', category: 'Getränke', price: 3.5, qty: -2, deposits: [glas] }], { type: 'reversal', originalTransactionId: 'D' }),
  // Reklamation: Ware zurück, Pfand nicht
  bon('E', SO, [{ id: 'eier', name: 'Eierlikörpunsch', category: 'Getränke', price: 4.5, qty: -1, deposits: [glas], refund: true },
    { id: 'REFUND-ADJUSTMENT', name: 'Reklamationsausgleich', category: 'Reklamation', price: 1, qty: -1, refund: true }], { type: 'refund' }),
  bon('F', SO, [{ id: 'eier', name: 'Eierlikörpunsch', category: 'Getränke', price: 4.5, qty: 5, deposits: [glas] }]),
  // Personal: Ware zählt, Pfand nur als Leihpfand
  bon('G', SO, [{ id: 'grot', name: 'Glühwein rot', category: 'Getränke', price: 3.5, qty: 1, deposits: [], leihPfand: [glas] }], { type: 'personal' }),
  bon('H', NACH_MITTERNACHT, [{ id: 'mettwurst', name: 'Mettwurst', category: 'Speisen', price: 1.5, qty: 4 }]),
  // Großer Bon in schlanker Form (ohne Pfand). r142 (G11a): ohne Pfand fehlt nichts - er wird nicht mehr als unvollständig gezählt.
  bon('I', SO, [{ id: 'gruenkohl', name: 'Grünkohl', price: 5.5, qty: 1, category: 'Speisen' }], { kcSchlank: true }),
  // zählen nicht:
  bon('A', SA, [{ id: 'gruenkohl', name: 'Grünkohl', category: 'Speisen', price: 5.5, qty: 99 }]), // doppelt
  bon('T', SA, [{ id: 'gruenkohl', name: 'Grünkohl', category: 'Speisen', price: 5.5, qty: 50 }], { training: true }),
  bon('ALT', '2026-11-28T12:00:00Z', [{ id: 'gruenkohl', name: 'Grünkohl', category: 'Speisen', price: 5.5, qty: 70 }]),
  { kcArt: 'trinkgeld', id: 'TG1', amount: 4, time: SA },
  bon('X', 'kaputt', [{ id: 'gruenkohl', name: 'Grünkohl', category: 'Speisen', price: 5.5, qty: 7 }])];
const e = VT.berechne(bons, { ab: '2026-12-04' });
const zeile = (gruppe, id) => e.abschnitte.find((a) => a.name === gruppe)?.zeilen.find((z) => z.id === id);
const pf = (id) => e.pfand.find((p) => p.id === id);
pr('Markttage: Sa 05.12., So 06.12., Mo 07.12. (00:30 Uhr Berliner Zeit zählt zum neuen Kalendertag)', JSON.stringify(e.tage) === JSON.stringify(['2026-12-05', '2026-12-06', '2026-12-07']), e.tage.join(','));
pr('Abschnitte: Speisen vor Getränke, kein Pfand-/Rabatt-/Reklamationsabschnitt', e.abschnitte.map((a) => a.name).join('|') === 'Speisen|Getränke', e.abschnitte.map((a) => a.name).join('|'));
pr('Grünkohl: 3 ganze + 1 halbe = 3,5 am Samstag, +1 (schlanker Bon) Sonntag, gesamt 4,5', zeile('Speisen', 'gruenkohl')?.tage['2026-12-05'] === 3.5 && zeile('Speisen', 'gruenkohl')?.gesamt === 4.5, JSON.stringify(zeile('Speisen', 'gruenkohl')));
pr('Mettwurst nach Mitternacht am Montag', zeile('Speisen', 'mettwurst')?.tage['2026-12-07'] === 4);
pr('Glühwein: Sa 2, So 2 − 2 Storno + 1 Personal = 1, gesamt 3', zeile('Getränke', 'grot')?.tage['2026-12-05'] === 2 && zeile('Getränke', 'grot')?.tage['2026-12-06'] === 1 && zeile('Getränke', 'grot')?.gesamt === 3, JSON.stringify(zeile('Getränke', 'grot')));
pr('Eierlikörpunsch: 5 − 1 Reklamation = 4', zeile('Getränke', 'eier')?.gesamt === 4);
pr('Summe Speisen 8,5 / Summe Getränke 8', e.abschnitte[0].summe.gesamt === 8.5 && e.abschnitte[1].summe.gesamt === 8, `${e.abschnitte[0].summe.gesamt} / ${e.abschnitte[1].summe.gesamt}`);
pr('Glas ausgegeben: Sa 2 Glühwein + 1 Feuerzange + 1 Taste = 4; So 2 − 2 Storno + 5 = 5 (Reklamation gibt keins zurück)', pf('glas').aus.tage['2026-12-05'] === 4 && pf('glas').aus.tage['2026-12-06'] === 5, JSON.stringify(pf('glas').aus));
pr('Glas zurück: Sa 2 + 1 aus „Glas + Feuerzange“ = 3; So 1 (Pfand behalten)', pf('glas').zurueck.tage['2026-12-05'] === 3 && pf('glas').zurueck.tage['2026-12-06'] === 1, JSON.stringify(pf('glas').zurueck));
pr('Glas noch draußen: Sa 1, So 4, gesamt 5', pf('glas').offen.tage['2026-12-05'] === 1 && pf('glas').offen.tage['2026-12-06'] === 4 && pf('glas').offen.gesamt === 5, JSON.stringify(pf('glas').offen));
pr('Feuerzange getrennt: 1 raus, 1 zurück, 0 draußen', pf('zange').aus.gesamt === 1 && pf('zange').zurueck.gesamt === 1 && pf('zange').offen.gesamt === 0);
pr('Leihpfand Personal: 1 Glas, nicht als ausgegeben gezählt', pf('glas').leih.gesamt === 1);
pr('kein „Sonstiges Pfand“, wenn es keins gibt', !pf('sonstiges'));
pr('Bons: 10 gezählt (ohne Doppelten, Training, vor „ab“, Trinkgeld), schlank ohne Pfand kein Hinweis, 1 ohne Uhrzeit', e.bons === 10 && e.schlank === 0 && e.ohneZeit === 1, `${e.bons}/${e.schlank}/${e.ohneZeit}`);
{ // r142 (G11a): gekürzter Bon mit Pfand - alt (ohne Kennung) wird genannt, neu (mit Kennung) zählt als Glas
  const alt = VT.berechne([bon('S1', SO, [{ id: 'grot', name: 'Glühwein rot', category: 'Getränke', price: 3.5, qty: 2, deposits: [{ price: 2 }] }], { kcSchlank: true })], { ab: '2026-12-04' });
  const neu = VT.berechne([bon('S2', SO, [{ id: 'grot', name: 'Glühwein rot', category: 'Getränke', price: 3.5, qty: 2, deposits: [{ price: 2, id: 'glass', name: 'Glaspfand' }] }], { kcSchlank: true })], { ab: '2026-12-04' });
  pr('gekürzter alter Bon mit Pfand ohne Kennung: Hinweis', alt.schlank === 1, JSON.stringify(alt.schlank));
  pr('gekürzter neuer Bon mit Pfand-Kennung: kein Hinweis, 2 Gläser ausgegeben', neu.schlank === 0 && neu.pfand.find((p) => p.id === 'glas')?.aus.gesamt === 2, JSON.stringify(neu.pfand));
}
pr('Warengruppe aus den Stammdaten, wenn die Bonzeile keine trägt; „Packages“ heißt „Kombi“',
  (() => { const r = VT.berechne([bon('K', SA, [{ id: 'x1', name: 'Ohne', price: 1, qty: 2 }, { id: 'p1', name: 'Paket', category: 'Packages', price: 9, qty: 1 }])], { artikel: [{ id: 'x1', name: 'Kinderpunsch', category: 'Getränke' }] });
    return r.abschnitte.map((a) => `${a.name}:${a.zeilen.map((z) => z.name + '=' + z.gesamt).join(',')}`).join('|') === 'Getränke:Kinderpunsch=2|Kombi:Paket=1'; })());
pr('leere Eingabe: keine Tage, kein Fehler', (() => { const r = VT.berechne(null); return r.tage.length === 0 && r.bons === 0; })());

// ---------------- Teil 2: Browser ----------------
let pw = null; try { pw = require('playwright'); } catch (err) { console.log('  ueberspringen: Playwright nicht installiert (Teil 2)'); }
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (err, d) => { if (err) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const PORT = Number(process.env.P || 8987);
const ohneLaerm = (js) => js.filter((x) => !/access control|kc-sync|Load failed|Failed to fetch|127\.0\.0\.1:4739|ERR_|net::|WebSocket/.test(x));
const nurOrtlich = (ctx) => ctx.route((u) => !['127.0.0.1', 'localhost'].includes(u.hostname), (route) => route.abort('blockedbyclient'));

async function echteBons(b) {
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } }); await nurOrtlich(ctx);
  await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  await ctx.route((u) => u.hostname === '127.0.0.1' && u.port === '47392', (route) => route.abort('connectionrefused'));
  const p = await ctx.newPage(); const js = []; p.on('pageerror', (x) => js.push(x.message)); p.on('dialog', (d) => d.dismiss());
  await p.addInitScript(() => localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })));
  await p.goto(`http://127.0.0.1:${PORT}/pos/index.html`);
  await p.waitForFunction(() => typeof completeSale === 'function' && typeof PRODUCTS !== 'undefined', null, { timeout: 30000 });
  await p.getByText('KASSE STARTEN').click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(600);
  const r = await p.evaluate(async () => {
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    state.master.trainingMode = false;
    const verkaufe = async (ids, vorher) => {
      state.cart = []; for (const id of ids) addConfiguredProduct(PRODUCTS.find((x) => x.id === id), null);
      if (vorher) vorher();
      state.given = Math.max(0, +grossTotal().toFixed(2));
      return completeSale('cash', { silent: true });
    };
    // 3 × Grünkohl + 1 halber Grünkohl (Ergebnis des ½-Knopfs), 2 × Glühwein rot, 1 × Feuerzangenbowle, 1 × Glaspfand von Hand
    await verkaufe(['gruenkohl', 'gruenkohl', 'gruenkohl', 'gruenkohl', 'grot', 'grot', 'feuer', 'glasplus'], () => {
      const z = state.cart.find((i) => i.id === 'gruenkohl'); z.qty -= 1;
      state.cart.push({ ...z, key: z.key + ':half', qty: 1, portionFactor: 0.5, price: +(Number(z.price) / 2).toFixed(2) });
    });
    // 2 × Glasrückgabe bar ausgezahlt, 1 × Glas + Feuerzange zurück
    await verkaufe(['glasminus', 'glasminus', 'glaszangebundleminus']);
    // Pfand behalten (Kunde lässt das Pfand als Trinkgeld)
    state.cart = []; addConfiguredProduct(PRODUCTS.find((x) => x.id === 'glasminus'), null); await pfandAlsTrinkgeldVerbuchen();
    // 2 × Eierlikörpunsch, danach storniert
    const s = await verkaufe(['eier', 'eier']);
    await reverseCompletedTransaction(s, 'Test');
    return { bons: readTransactions(), master: state.master.depositRule };
  });
  await ctx.close();
  return { ...r, js: ohneLaerm(js) };
}

async function manager(b, bons, bild) {
  const dienst = { modus: 'ok', abrufe: [] };
  const ctx = await b.newContext({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: bild ? 2 : 1 }); await nurOrtlich(ctx);
  const m = await ctx.newPage(); const js = []; m.on('pageerror', (x) => js.push(x.message)); m.on('dialog', (d) => d.dismiss());
  await ctx.route((u) => u.hostname === '127.0.0.1' && u.port === '47392', (route) => {
    const u = new URL(route.request().url()); const cors = { 'Access-Control-Allow-Origin': '*' };
    if (u.pathname !== '/verkaeufe-abholen') return route.fulfill({ status: 404, headers: cors, body: '{}' });
    dienst.abrufe.push(u.search);
    if (dienst.modus === 'weg') return route.abort('connectionrefused');
    const liste = u.searchParams.get('seit') ? [] : bons;
    return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ verkaeufe: liste, anzahl: liste.length, abgefragtUm: new Date().toISOString() }) });
  });
  await m.addInitScript(() => localStorage.setItem('kcm_verkaeufe_ab', '2026-12-01'));
  await m.goto(`http://127.0.0.1:${PORT}/pc-manager/index.html`); await m.waitForTimeout(3500);
  await m.evaluate(() => { window.managerUnlocked = true; document.body.classList.remove('manager-locked'); document.querySelectorAll('dialog[open]').forEach((d) => d.close()); document.getElementById('kcKasseninfoOverlay')?.remove(); });
  await m.evaluate(() => document.querySelector('[data-view="dashboard"]')?.click()); await m.waitForTimeout(300);
  const reiter = await m.evaluate(() => [...document.querySelectorAll('[data-view-panel="dashboard"] .kc-dashboard-tabs button')].map((x) => x.textContent));
  pr('PC-Manager: Reiter „📋 Verkaufstafel“ steht hinter den vorhandenen Dashboard-Reitern', reiter.join('|') === 'Übersicht|Umsatz- und Kundenanalyse|Mengen und Bestand|📋 Verkaufstafel', reiter.join('|'));
  const vorOeffnen = await m.evaluate(() => window.KCVerkaufstafel._zustand.vollstaendig);
  pr('PC-Manager: vor dem Öffnen holt die Tafel nichts (nur wenn der Reiter offen ist)', vorOeffnen === false);
  await m.click('[data-kc-dashboard="verkaufstafel"]'); await m.waitForTimeout(1500);
  const an = await m.evaluate(() => {
    const t = document.getElementById('kcVerkaufstafel'); const zeilen = {};
    t.querySelectorAll('tbody tr').forEach((tr) => { const k = tr.querySelector('th')?.textContent.trim(); if (k && tr.querySelector('td')) zeilen[k] = [...tr.querySelectorAll('td')].map((x) => x.textContent.trim()); });
    return { aktiv: t.classList.contains('active'), uebersichtAus: !document.querySelector('[data-kc-dashboard-page="overview"]').classList.contains('active'), text: t.innerText, zeilen,
      abschnitte: [...t.querySelectorAll('.kc-vt-abschnitt th')].map((x) => x.textContent), kopf: [...t.querySelectorAll('thead th')].map((x) => x.textContent), sortKnopf: t.querySelectorAll('.kc-tablecore-sort').length };
  });
  const z = an.zeilen; const g = (k) => (z[k] || []).at(-1);
  pr('Reiter zeigt die Tafel, Übersicht ist zu', an.aktiv && an.uebersichtAus);
  pr('Abschnitte Speisen, Getränke, Pfand', an.abschnitte.join('|') === 'Speisen|Getränke|Pfand (Stück)', an.abschnitte.join('|'));
  pr('ein Markttag (heute) plus Gesamt-Spalte', an.kopf.length === 3 && an.kopf[2] === 'Gesamt', an.kopf.join('|'));
  pr('keine Sortierknöpfe der Tabellen-Hilfe (Abschnitte bleiben zusammen)', an.sortKnopf === 0, String(an.sortKnopf));
  pr('Grünkohl 3,5 (3 ganze + 1 halbe)', g('Grünkohl') === '3,5', JSON.stringify(z['Grünkohl']));
  pr('Glühwein rot 2, Feuerzangenbowle 1, Eierlikörpunsch 0 nach Storno', g('Glühwein rot') === '2' && g('Feuerzangenbowle') === '1' && g('Eierlikörpunsch') === '0', [g('Glühwein rot'), g('Feuerzangenbowle'), g('Eierlikörpunsch')].join('/'));
  pr('Pfand-Tasten stehen nicht bei den Getränken', !z['Glaspfand'] && !z['Glasrückgabe']);
  pr('Glas ausgegeben 4 (2 Glühwein + 1 Feuerzangenbowle + 1 Taste; Storno Eierlikör hebt sich auf)', g('Glas: ausgegeben') === '4', JSON.stringify(z['Glas: ausgegeben']));
  pr('Glas zurück 4 (2 Rückgaben + 1 aus „Glas + Feuerzange“ + 1 Pfand behalten)', g('Glas: zurück') === '4', JSON.stringify(z['Glas: zurück']));
  pr('Glas noch draußen 0; Feuerzange 1 raus, 1 zurück, 0 draußen', g('Glas: noch draußen') === '0' && g('Feuerzange: ausgegeben') === '1' && g('Feuerzange: zurück') === '1' && g('Feuerzange: noch draußen') === '0');
  pr('Kopf: Stand mit Uhrzeit, nicht veraltet, ½-Hinweis', /Stand \d\d:\d\d:\d\d/.test(an.text) && !/VERALTET/.test(an.text) && /½ Portion = 0,5/.test(an.text), an.text.slice(0, 200));
  if (bild) await (await m.$('#kcVerkaufstafel')).screenshot({ path: bild });
  // andere Reiter funktionieren weiter
  await m.click('[data-kc-dashboard="inventory"]'); await m.waitForTimeout(300);
  const zurueck = await m.evaluate(() => ({ inv: document.querySelector('[data-kc-dashboard-page="inventory"]').classList.contains('active'), vt: document.getElementById('kcVerkaufstafel').classList.contains('active'),
    knopf: document.querySelector('[data-kc-dashboard="verkaufstafel"]').classList.contains('active') }));
  pr('vorhandener Reiter „Mengen und Bestand“ öffnet weiter, Tafel geht zu', zurueck.inv && !zurueck.vt && !zurueck.knopf);
  // Dienst weg -> Zahlen bleiben, Hinweis + VERALTET
  dienst.modus = 'weg';
  await m.click('[data-kc-dashboard="verkaufstafel"]'); await m.waitForTimeout(1200);
  const weg = await m.evaluate(() => { const t = document.getElementById('kcVerkaufstafel'); return { text: t.innerText, tabelle: !!t.querySelector('table') }; });
  pr('Dienst weg: Tabelle bleibt, VERALTET und „nicht erreichbar“', weg.tabelle && /VERALTET/.test(weg.text) && /Mini-PC-Dienst nicht erreichbar/.test(weg.text), weg.text.slice(0, 200));
  pr('beim zweiten Abruf holt die Tafel nur Neues (seit=)', String(dienst.abrufe.at(-1)).includes('seit='), dienst.abrufe.join(' '));
  pr('keine JS-Fehler im PC-Manager', !ohneLaerm(js).length, ohneLaerm(js).join('|').slice(0, 300));
  await ctx.close();
}

async function ohneDienst(b) {
  const ctx = await b.newContext({ viewport: { width: 1360, height: 900 } }); await nurOrtlich(ctx);
  const m = await ctx.newPage(); m.on('dialog', (d) => d.dismiss());
  await ctx.route((u) => u.hostname === '127.0.0.1' && u.port === '47392', (route) => route.abort('connectionrefused'));
  await m.goto(`http://127.0.0.1:${PORT}/pc-manager/index.html`); await m.waitForTimeout(3500);
  await m.evaluate(() => { window.managerUnlocked = true; document.body.classList.remove('manager-locked'); document.querySelectorAll('dialog[open]').forEach((d) => d.close()); document.getElementById('kcKasseninfoOverlay')?.remove(); });
  await m.evaluate(() => document.querySelector('[data-view="dashboard"]')?.click());
  await m.click('[data-kc-dashboard="verkaufstafel"]'); await m.waitForTimeout(1200);
  const r = await m.evaluate(() => { const t = document.getElementById('kcVerkaufstafel'); return { text: t.innerText, tabelle: !!t.querySelector('table') }; });
  pr('ohne Dienst von Anfang an: nur Hinweis, keine Tabelle mit Nullen', !r.tabelle && /Mini-PC-Dienst nicht erreichbar/.test(r.text) && /Kasse bucht davon unabhängig weiter/.test(r.text), r.text.slice(0, 200));
  await ctx.close();
}

(async () => {
  if (pw) {
    await new Promise((r) => server.listen(PORT, r)); const b = await pw.chromium.launch();
    try {
      const k = await echteBons(b);
      pr('Kasse: Testverkäufe gebucht (5 Bons inkl. Pfand behalten und Storno), automatische Pfandregel', k.bons.length === 5 && k.bons.some((x) => x.type === 'reversal') && k.bons.some((x) => x.method === 'pfand-trinkgeld'), `${k.bons.length} Bons, Regel ${k.master}`);
      pr('Kasse: keine JS-Fehler', !k.js.length, k.js.join('|').slice(0, 200));
      await manager(b, k.bons, process.env.BILD || '');
      await ohneDienst(b);
    } finally { await b.close(); server.close(); }
  }
  console.log(f ? `\n${f} FEHLER` : '\nVerkaufstafel: alles bestanden'); process.exit(f ? 1 : 0);
})().catch((err) => { console.error(err); process.exit(1); });
