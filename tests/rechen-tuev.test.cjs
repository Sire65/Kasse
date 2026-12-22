/* KC-RECHEN-TUEV (r131, 19.12.2026): Gesamtprüfung „rechnet die Kasse in allen Situationen richtig?“
   Spielt in der echten Kasse alle Buchungsfälle durch und prüft, dass Bon, X-Bericht/Abschluss, PC-Manager (Import-Kern)
   und Finanzamt-Export (DSFinV-K) auf den Cent dieselben Beträge und dieselbe Mehrwertsteuer ergeben.
   Fälle: Bar mit Rückgeld · Rabatt auf den Bon · Positionsrabatt · halbe Portion · Kombi mit 19 %/7 % · Feuerzangenbowle mit
   zweifachem Pfand · Pfandrückgabe (Auszahlung) · Gutschein-Verkauf und Teilzahlung · Aufrunden (Trinkgeld) · Storno ·
   Reklamation mit Auszahlung · Pfand als Spende · Personal · Helfer · Übung · Divers ohne und mit Steuersatz.
   Je Bon: MwSt je Satz (Netto + Steuer = Brutto, Steuer richtig gerundet), Summe der Sätze = Umsatz des Bons, Bon-Ansicht zeigt
   dieselben Zahlen, Rückgeld stimmt. Für alle Bons: Umsatz im Abschluss = Summe der Bons = Summe der Sätze = PC-Manager =
   Finanzamt-Export; erwarteter Kassenbestand = tatsächlich bewegtes Bargeld (unabhängig mitgezählt).
   Aufruf: node tests/rechen-tuev.test.cjs */
'use strict';
const { ohneUebungszwang } = require('./hilfe-kasse-browser.cjs');   // r167: Schulungskasse bucht sonst nur Übungsbons
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
let pw; try { pw = require('playwright'); } catch (e) { console.log('  übersprungen: Playwright fehlt'); process.exit(0); }
const S = require('../cores/sales-import-core/sales-import-core.js');
const M = require('../cores/mwst-core/mwst-core.js');
const K = require('../cores/dsfinvk-export-core/dsfinvk-export-core.js'), V = require('../cores/dsfinvk-export-core/dsfinvk-vorgabe-2-4.js');
const F = require('./fixtures/dsfinvk-beispiel.js');
const SEITE = process.env.SEITE || 'pos';
console.log(`— Rechen-TÜV: ${SEITE} —`);
{ const lies = (d) => fs.readFileSync(path.join(W, d), 'utf8'), kd = SEITE, md = SEITE.replace('pos', 'pc-manager');
  pr(`${kd}: Einstellung „Steuersatz für Divers“ an der Kasse`, /id="bonDiversSatz"/.test(lies(kd + '/index.html')) && lies(kd + '/app.js').includes('function kcDiversSatz(){'));
  pr(`${md}: Einstellung „Steuersatz für Divers“ in der Bonvorlage`, /id="rDivers"/.test(lies(md + '/index.html')) && lies(md + '/app.js').includes('diversSatz:el("rDivers")')); }
const c = (x) => Math.round(Number(x || 0) * 100);
const eur = (cent) => (cent / 100).toFixed(2).replace('.', ',');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });

// Erwartete Werte, von Hand gerechnet aus den Standardpreisen (Glühwein 3,50 + 2,00 Glaspfand, 19 % · Grünkohl 5,50, 7 % ·
// Feuerzangenbowle 5,00 + 2,00 + 2,00 Pfand, 19 % · Kombi Grünkohl + Glühwein 9,00 + 2,00 Pfand · Glasrückgabe −2,00, 19 % – Entgeltminderung § 17 UStG, r133).
const SOLL = {
  bar: { due: 11.00, saetze: { 19: 5.50, 7: 5.50 }, rueckgeld: 9.00 },
  kombi: { due: 11.00, saetze: { 19: 5.50, 7: 5.50 } },                 // 9,00 nach Einzelpreisen 3,50 : 5,50 geteilt, Pfand 19 %
  feuer: { due: 18.00, saetze: { 19: 18.00 } },
  halb: { due: 3.75, saetze: { 19: 3.75 } },                            // halber Glühwein 1,75 + volles Glaspfand 2,00
  rueckgabe: { due: -4.00, saetze: { 19: -4.00 } },
  teilzahlung: { due: 7.50, umsatz: 11.00, saetze: { 19: 5.50, 7: 5.50 } },
  aufrunden: { due: 5.50, saetze: { 7: 5.50 }, trinkgeld: 0.50 },
  storno: { due: -11.00, saetze: { 19: -5.50, 7: -5.50 } },
  reklamation: { due: -3.50, saetze: { 19: -3.50 } },
  spende: { due: -2.00, saetze: { 19: -2.00 } },
  diversOhne: { due: 4.00, ohne: 4.00 },
  diversMit: { due: 3.00, saetze: { 7: 3.00 } },
};

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
  const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
  let r;
  try {
    const ctx = await ohneUebungszwang(b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, timezoneId: 'Europe/Berlin' }));
    await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
    await ctx.routeWebSocket(/.*/, (ws) => ws.close());
    const p = await ctx.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
    await p.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
    await p.goto(`http://127.0.0.1:${PORT}/${SEITE}/index.html`); await p.waitForTimeout(2500);
    await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(800);
    r = await p.evaluate(async () => {
      const warte = (ms) => new Promise((x) => setTimeout(x, ms));
      const zu = () => document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
      zu();
      const P = (id) => PRODUCTS.find((x) => x.id === id);
      const kombiP = (typeof activePackageProducts === 'function' ? activePackageProducts() : []).find((x) => x.id === 'PKG-GK-GR') || (() => { const k = (typeof PACKAGES !== 'undefined' ? PACKAGES : []).find((x) => x.id === 'PKG-GK-GR'); return k ? { ...k, isPackage: true } : null; })();
      const fall = {}, fehler = [];
      let bargeld = 0; const bar = (x) => { bargeld = Math.round((bargeld + x) * 100) / 100; };
      const letzter = () => readTransactions().at(-1);
      const wagen = (ids) => { state.cart = []; resetDiscount(); state.given = 0; ids.forEach((id) => addConfiguredProduct(id === 'PKG-GK-GR' ? kombiP : P(id), null)); };
      const schritt = async (name, fn) => { try { const rec = await fn(); fall[name] = rec ? JSON.parse(JSON.stringify(rec)) : null; } catch (e) { fehler.push(name + ': ' + e.message); } zu(); };

      await schritt('bar', async () => { wagen(['grot', 'gruenkohl']); state.given = 20; const rec = await completeSale('cash', { silent: true }); bar(rec.given - rec.change); return rec; });
      await schritt('rabatt', async () => { wagen(['grot', 'gruenkohl']); state.discount = { percent: 10, reason: 'TÜV', note: '', keys: [] }; state.given = 20; const rec = await completeSale('cash', { silent: true }); bar(rec.given - rec.change); return rec; });
      await schritt('posRabatt', async () => { wagen(['grot', 'gruenkohl']); const it = state.cart.find((i) => i.id === 'gruenkohl'); it.positionDiscount = { percent: 50, reason: 'TÜV' }; state.given = 20; const rec = await completeSale('cash', { silent: true }); bar(rec.given - rec.change); return rec; });
      await schritt('halb', async () => { wagen(['grot']); state.selectedCartKey = state.cart[0].key; toggleSelectedHalfPortion(); state.given = 5; const rec = await completeSale('cash', { silent: true }); bar(rec.given - rec.change); return rec; });
      await schritt('kombi', async () => { if (!kombiP) throw new Error('Kombi PKG-GK-GR fehlt'); wagen(['PKG-GK-GR']); state.given = 11; const rec = await completeSale('cash', { silent: true }); bar(rec.given - rec.change); return rec; });
      await schritt('feuer', async () => { wagen(['feuer', 'feuer']); state.given = 20; const rec = await completeSale('cash', { silent: true }); bar(rec.given - rec.change); return rec; });
      await schritt('rueckgabe', async () => { wagen(['glasminus', 'glasminus']); const rec = await completeSale('cash-button-payout', { silent: true }); bar(rec.due); return rec; });
      await schritt('teilzahlung', async () => {
        const g = window.KCGutschein.ausstellen(3.5, 'gutschein'); bar(3.5);   // Gutschein-Verkauf: Bargeld, kein Umsatz
        wagen(['grot', 'gruenkohl']); const a = kcGutscheinAnrechnen(g.code, g.balance); if (!a.ok) throw new Error(a.grund);
        state.given = 10; const rec = await completeSale('cash', { silent: true }); bar(rec.given - rec.change); return rec;
      });
      await schritt('aufrunden', async () => { wagen(['gruenkohl']); state.given = 10; await applyRoundUp(6); const rec = letzter(); bar(6); return rec; });
      await schritt('storno', async () => { const orig = readTransactions().find((t) => t.transactionId === fall.bar.transactionId); const rec = await reverseCompletedTransaction(orig, 'Rechen-TÜV'); bar(rec.due); return rec; });
      await schritt('reklamation', async () => {
        state.cart = []; resetDiscount();
        withdrawalReason = 'Reklamation'; complaintReason = 'Geschmack'; complaintArticles = new Map([['grot', 1]]);
        el('withdrawAmount').value = '3.5'; if (el('withdrawNote')) el('withdrawNote').value = 'Rechen-TÜV';
        const vorher = readTransactions().length; await el('saveWithdrawal').onclick(); await warte(300);
        const rec = readTransactions().slice(vorher).find((t) => t.type === 'refund'); if (!rec) throw new Error('kein Reklamationsbon'); bar(-3.5); return rec;
      });
      await schritt('spende', async () => { wagen(['glasminus']); await pfandAlsSpendeVerbuchen(); return letzter(); });
      await schritt('personal', async () => { wagen(['grot']); internPfandEntfernen(); return completeSale('internal-personal', { type: 'personal' }); });
      await schritt('helfer', async () => { wagen(['gruenkohl']); internPfandEntfernen(); return completeSale('internal-helfer', { type: 'helfer', helperGroup: 'Aufbau' }); });
      await schritt('uebung', async () => { setTrainingMode(true); wagen(['grot']); state.given = 10; const rec = await completeSale('cash', { silent: true }); setTrainingMode(false); return rec; });
      await schritt('diversOhne', async () => { state.master.receipt = { ...(state.master.receipt || {}), diversSatz: '' }; state.cart = []; resetDiscount(); addDiversItem(4); state.given = 4; const rec = await completeSale('cash', { silent: true }); bar(rec.given - rec.change); return rec; });
      await schritt('diversMit', async () => { state.master.receipt = { ...(state.master.receipt || {}), diversSatz: '7' }; state.cart = []; resetDiscount(); addDiversItem(3); state.given = 3; const rec = await completeSale('cash', { silent: true }); bar(rec.given - rec.change); return rec; });

      // Ausgaben der Kasse zu jedem Bon
      const bonAnsicht = (rec) => { const html = bonSeite(rec, true), d = document.createElement('div'); d.innerHTML = html.slice(html.indexOf('<main'), html.indexOf('</main>') + 7);
        return { text: d.textContent.replace(/\s+/g, ' '), mwst: [...d.querySelectorAll('table.mwst tbody tr')].map((tr) => [...tr.children].map((x) => x.textContent.replace(/\s+/g, ' ').trim())) }; };
      const ansicht = {}, schlank = {};
      for (const [k, rec] of Object.entries(fall)) if (rec) { ansicht[k] = bonAnsicht(rec); schlank[k] = kcSchlankerBon(rec); }
      const snap = closingSnapshot();
      const xb = xBerichtAbschnitte(snap).find((a) => /Steuersatz/.test(a.titel));
      const alle = readTransactions();
      let abschluss = null; try { const x = createClosing(); abschluss = (x && x.closingId) ? x : safeArray(CLOSING_KEY).at(-1) || null; } catch (e) { fehler.push('Abschluss: ' + e.message); }
      return { fall, fehler, bargeld, ansicht, schlank, alle, snap: { totalSales: snap.totalSales, expectedCash: snap.expectedCash, staffTotal: snap.staffTotal, helperTotal: snap.helperTotal, tipTotal: snap.tipTotal, cashTips: snap.cashTips, voucherRedeemed: snap.voucherRedeemed, voucherSalesCash: snap.voucherSalesCash, cashOut: snap.cashOut }, xb: xb ? xb.zeilen : null, abschluss: abschluss ? JSON.parse(JSON.stringify(abschluss)) : null, abschlussFehler: typeof letzterAbschlussFehler !== 'undefined' ? letzterAbschlussFehler : '', uebungen: readTrainingTransactions().length, ohneSatz: PRODUCTS.filter((x) => x.active !== false && !x.isFreieZahlung && Number(x.price) !== 0 && (x.taxRate === undefined || x.taxRate === null || x.taxRate === '')).map((x) => x.name), js: [] };
    });
    r.js = js;
    await ctx.close();
  } finally { await b.close(); server.close(); }

  // ---- Auswertung ------------------------------------------------------------------------------------------------------
  pr('alle Buchungsfälle liefen durch', r.fehler.length === 0, r.fehler.join(' | '));
  const gutschein = (rec) => (rec.voucherPayments || []).reduce((s, v) => s + c(v.amount), 0);
  const umsatzBon = (rec) => c(rec.due) + gutschein(rec);
  const satzMap = (m) => Object.fromEntries(m.saetze.map((s) => [s.satz, c(s.brutto)]));
  const real = Object.entries(r.fall).filter(([, rec]) => rec && !rec.training && rec.type !== 'personal' && rec.type !== 'helfer');

  for (const [name, rec] of Object.entries(r.fall)) {
    if (!rec) { pr(`${name}: Bon vorhanden`, false); continue; }
    const m = M.bon(rec), soll = SOLL[name];
    const ok = m.saetze.every((s) => c(s.netto) + c(s.steuer) === c(s.brutto) && c(s.netto) === Math.round(c(s.brutto) * 100 / (100 + s.satz)));
    pr(`${name}: Netto + MwSt = Brutto, MwSt richtig gerundet`, ok, m.saetze.map((s) => `${s.satz}%:${s.brutto}/${s.netto}/${s.steuer}`).join(' '));
    pr(`${name}: Summe der Steuersätze = Umsatz des Bons (${eur(umsatzBon(rec))} €)`, c(m.brutto) === umsatzBon(rec) && m.saetze.reduce((s, x) => s + c(x.brutto), 0) + c(m.ohneSteuersatz) === umsatzBon(rec), `${m.brutto} / ohne ${m.ohneSteuersatz}`);
    if (soll) {
      pr(`${name}: Bonbetrag wie von Hand gerechnet (${soll.due.toFixed(2)} €)`, c(rec.due) === c(soll.due), String(rec.due));
      if (soll.saetze) pr(`${name}: MwSt-Sätze wie von Hand gerechnet`, JSON.stringify(satzMap(m)) === JSON.stringify(Object.fromEntries(Object.entries(soll.saetze).map(([k, v]) => [k, c(v)]))) && c(m.ohneSteuersatz) === 0, JSON.stringify(satzMap(m)) + ' ohne ' + m.ohneSteuersatz);
      if (soll.ohne !== undefined) pr(`${name}: ohne Steuersatz sichtbar ausgewiesen (${soll.ohne.toFixed(2)} €), nicht geraten`, c(m.ohneSteuersatz) === c(soll.ohne) && m.saetze.length === 0 && r.ansicht[name].mwst.some((z) => /ohne Steuersatz/.test(z[0])), JSON.stringify(r.ansicht[name].mwst));
      if (soll.umsatz !== undefined) pr(`${name}: Umsatz mit Gutschein = ganzer Bon (${soll.umsatz.toFixed(2)} €)`, umsatzBon(rec) === c(soll.umsatz), eur(umsatzBon(rec)));
      if (soll.rueckgeld !== undefined) pr(`${name}: Rückgeld ${soll.rueckgeld.toFixed(2)} €`, c(rec.change) === c(soll.rueckgeld) && c(rec.given) - c(rec.change) === c(rec.due), `${rec.given} − ${rec.change}`);
    }
    if (!rec.training && rec.type !== 'personal' && rec.type !== 'helfer' && r.ansicht[name]) {
      const a = r.ansicht[name], gesamt = a.mwst.find((z) => z[0] === 'Gesamt') || (a.mwst.length === 1 ? a.mwst[0] : null);
      pr(`${name}: Bon zeigt Summe und MwSt-Gesamt passend`, a.text.includes(eur(c(rec.due))) && (!gesamt || gesamt[3] === eur(c(m.brutto)) + ' €'), gesamt ? gesamt.join('|') : 'kein Block');
      // schlanker Bon (Meldung sehr großer Bons) rechnet gleich
      const ms = M.bon({ ...r.schlank[name], voucherPayments: rec.voucherPayments });
      pr(`${name}: schlanker Bon ergibt dieselbe MwSt`, JSON.stringify(satzMap(ms)) === JSON.stringify(satzMap(m)) && c(ms.ohneSteuersatz) === c(m.ohneSteuersatz), JSON.stringify(satzMap(ms)));
      // PC-Manager (Import-Kern) rechnet gleich
      const zeilen = S.bonZeilen(S.transaction(rec)), summe = zeilen.filter((z) => z.anteil !== 'gutschein').reduce((s, z) => s + c(z.betrag), 0);
      pr(`${name}: PC-Manager-Auswertung = Umsatz des Bons`, summe === umsatzBon(rec), `${eur(summe)} / ${eur(umsatzBon(rec))}`);
      const mi = M.bon(S.unpack(S.pack([S.transaction(rec)]))[0]);
      pr(`${name}: PC-Manager-Speicher ergibt dieselbe MwSt`, JSON.stringify(satzMap(mi)) === JSON.stringify(satzMap(m)), JSON.stringify(satzMap(mi)));
    }
  }
  // Personal, Helfer, Übung
  pr('Personal: 3,50 € ohne Pfand, nicht im Umsatz, eigenes Konto', r.fall.personal && c(r.fall.personal.due) === 350 && c(r.snap.staffTotal) === 350);
  pr('Helfer: 5,50 €, nicht im Umsatz, eigenes Konto', r.fall.helfer && c(r.fall.helfer.due) === 550 && c(r.snap.helperTotal) === 550);
  pr('Übung: nicht in den echten Bons', r.fall.uebung && r.fall.uebung.training === true && !r.alle.some((t) => t.transactionId === r.fall.uebung.transactionId) && r.uebungen >= 1);
  pr('Aufrunden: 0,50 € Trinkgeld, nicht im Umsatz', c(r.snap.tipTotal) === 50, String(r.snap.tipTotal));

  // Abschluss / X-Bericht
  const summeBons = real.reduce((s, [, rec]) => s + umsatzBon(rec), 0);
  const alleReal = r.alle.filter((t) => !t.training && t.type !== 'personal' && t.type !== 'helfer' && t.originalType !== 'personal' && t.originalType !== 'helfer');
  pr(`Abschluss: Umsatz = Summe aller Bons (${eur(summeBons)} €)`, c(r.snap.totalSales) === summeBons && alleReal.reduce((s, t) => s + umsatzBon(t), 0) === summeBons, `${r.snap.totalSales}`);
  const proSatz = {}; let ohne = 0;
  for (const [, rec] of real) { const m = M.bon(rec); m.saetze.forEach((s) => { proSatz[s.satz] = (proSatz[s.satz] || 0) + c(s.brutto); }); ohne += c(m.ohneSteuersatz); }
  pr('Abschluss: Summe der Steuersätze = Umsatz', Object.values(proSatz).reduce((a, x) => a + x, 0) + ohne === summeBons, JSON.stringify(proSatz) + ' ohne ' + ohne);
  const xbText = (r.xb || []).map((z) => z.slice(0, 2).join('=')).join(' · ');
  pr('X-Bericht: Brutto je Satz wie die Summe der Bons', !!r.xb && Object.entries(proSatz).every(([satz, cent]) => (r.xb || []).some((z) => new RegExp('^' + satz + ' % – Brutto$').test(z[0]) && String(z[1]).replace(/\s/g, ' ').includes(eur(cent)))), xbText);
  pr('X-Bericht: Betrag ohne Steuersatz sichtbar markiert (Divers ohne Einstellung)', !ohne || (r.xb || []).some((z) => /ohne Steuersatz/i.test(z[0]) && String(z[1]).includes(eur(ohne))), xbText);
  pr(`Kassenbestand: erwartet = tatsächlich bewegtes Bargeld (${r.bargeld.toFixed(2)} € + 0,50 € Trinkgeld)`, c(r.snap.expectedCash) === c(r.bargeld), `Kasse rechnet ${r.snap.expectedCash}, mitgezählt ${r.bargeld}`);

  // Tagesabschluss (Z-Bericht) der Kasse
  const ab = r.abschluss;
  pr('Tagesabschluss erstellt', !!ab, r.abschlussFehler || '');
  if (ab) {
    const abMwst = ab.mwst && Array.isArray(ab.mwst.saetze) ? Object.fromEntries(ab.mwst.saetze.map((s) => [s.satz, c(s.brutto)])) : null;
    pr('Tagesabschluss: MwSt je Satz wie die Summe der Bons', abMwst && JSON.stringify(abMwst) === JSON.stringify(Object.fromEntries(Object.entries(proSatz).map(([k, v]) => [Number(k), v]))), JSON.stringify(ab.mwst).slice(0, 200));
    const umsatzAb = ab.totalSales ?? ab.umsatz ?? ab.revenue;
    if (umsatzAb !== undefined) pr('Tagesabschluss: Umsatz = Summe der Bons', c(umsatzAb) === summeBons, String(umsatzAb));
    if (ab.expectedCash !== undefined) pr('Tagesabschluss: Soll-Bargeld = mitgezähltes Bargeld', c(ab.expectedCash) === c(r.bargeld), `${ab.expectedCash} / ${r.bargeld}`);
  }
  // PC-Manager (alle Bons) und Finanzamt-Export
  const zusammen = S.zusammensetzung(alleReal.flatMap((t) => S.bonZeilen(S.transaction(t))));
  pr('PC-Manager: Gesamtumsatz = Abschluss', c(zusammen.umsatz) === summeBons, `${zusammen.umsatz}`);
  const x = K.baue({ vorgabe: V, bons: r.alle, trinkgeld: [], entnahmen: [], abschluesse: ab ? [ab] : [], artikel: [], unternehmen: F.UNTERNEHMEN, von: '2000-01-01', bis: '2100-01-01', jetzt: F.JETZT, quelle: 'Rechen-TÜV' });
  const csv = (name) => { const t = x.dateien.find((d) => d.name === name).text.split('\r\n').filter(Boolean), k = t[0].split(';'); return t.slice(1).map((l) => { const w = l.split(';'); return Object.fromEntries(k.map((h, i) => [h, (w[i] || '').replace(/"/g, '')])); }); };
  const zahl = (v) => c(Number(String(v).replace(/\./g, '').replace(',', '.')));
  const tv = csv('transactions_vat.csv'), tx = csv('transactions.csv');
  const SL = { 1: 19, 2: 7, 5: 0 };
  // DSFinV-K-Regeln: Gutschein-Einlösung (MehrzweckgutscheinEinloesung) und Pfandspende (Einzahlung) sind keine Umsatzzeilen -
  // die Bonsumme UMS_BRUTTO ist der bezahlte Betrag. Verglichen werden deshalb die Umsatzzeilen je Steuersatz mit dem Bon.
  const L = csv('lines.csv'), LV = csv('lines_vat.csv'), KEIN_UMSATZ = /^(MehrzweckgutscheinEinloesung|Einzahlung|Auszahlung|Geldtransit|TrinkgeldAN|TrinkgeldAG)$/;
  for (const [name, rec] of real) {
    const id = String(rec.transactionId), m = M.bon(rec), pos = L.filter((z) => z.BON_ID === id).map((z) => ({ gv: z.GV_TYP, v: LV.find((q) => q.BON_ID === id && q.POS_ZEILE === z.POS_ZEILE) || {} }));
    const exp = {}; pos.filter((q) => !KEIN_UMSATZ.test(q.gv)).forEach((q) => { const satz = SL[q.v.UST_SCHLUESSEL] ?? 'ohne'; exp[satz] = (exp[satz] || 0) + zahl(q.v.POS_BRUTTO); });
    const soll = { ...satzMap(m) }; if (c(m.ohneSteuersatz)) soll.ohne = c(m.ohneSteuersatz);
    const sortiert = (o) => JSON.stringify(Object.fromEntries(Object.entries(o).filter(([, v]) => v !== 0).sort()));
    pr(`${name}: Finanzamt-Export: Umsatz je Steuersatz wie Bon`, sortiert(exp) === sortiert(soll), `Export ${sortiert(exp)} · Bon ${sortiert(soll)}`);
    const kopf = tx.find((z) => z.BON_ID === id), alleZeilen = pos.reduce((s2, q) => s2 + zahl(q.v.POS_BRUTTO), 0);
    pr(`${name}: Finanzamt-Export: Bonsumme = Summe der Zeilen = bezahlter Betrag`, kopf && zahl(kopf.UMS_BRUTTO) === alleZeilen && (alleZeilen === c(rec.due) || rec.method === 'pfand-spende'), kopf ? `${kopf.UMS_BRUTTO} / ${eur(alleZeilen)} / ${rec.due}` : 'fehlt');
  }
  if (process.env.ZEIGE) { const L = csv('lines.csv'), LV = csv('lines_vat.csv'); for (const nm of process.env.ZEIGE.split(',')) { const id = String(r.fall[nm].transactionId); console.log(nm, JSON.stringify(r.fall[nm].items.map((i) => [i.id, i.name, i.qty, i.price, i.lineTotal, i.taxRate])), r.fall[nm].method, r.fall[nm].due); L.filter((z) => z.BON_ID === id).forEach((z) => { const v = LV.find((q) => q.BON_ID === id && q.POS_ZEILE === z.POS_ZEILE) || {}; console.log('   ', z.ARTIKELTEXT, z.GV_TYP, v.UST_SCHLUESSEL, v.POS_BRUTTO); }); console.log('   ', JSON.stringify(csv('transactions.csv').find((q) => q.BON_ID === id)).slice(0, 300)); } }
  const steuerFehler = x.bericht.befunde.filter((q) => /STEUERSATZ-UNBEKANNT|NICHT-AUFGESCHLUESSELT|BON-OHNE-EINZELBETRAG/.test(q.code));
  pr('Finanzamt-Export: nur „Divers ohne Einstellung“ hat keinen Steuersatz', steuerFehler.every((q) => q.code === 'STEUERSATZ-UNBEKANNT' && (q.anzahl || 1) === 1), steuerFehler.map((q) => q.code + ':' + (q.anzahl || '')).join(' '));
  pr('keine Skriptfehler in der Kasse', !r.js.filter((x2) => !/Failed to fetch|Load failed|access control|net::ERR/.test(x2)).length, r.js.join(' | ').slice(0, 200));

  if (r.ohneSatz.length) console.log(`  HINWEIS  Artikel ohne Steuersatz (Bon zeigt „ohne Steuersatz-Angabe“, im PC-Manager eintragen): ${r.ohneSatz.join(', ')}`);
  console.log(`\n${SEITE}: ${n - f}/${n} Prüfungen bestanden`);
  let rc = f ? 1 : 0;
  if (!process.env.SEITE) { const k = require('child_process').spawnSync(process.execPath, [__filename], { env: { ...process.env, SEITE: 'schulung/pos' }, stdio: 'inherit' }); if (k.status !== 0) rc = 1; }
  process.exit(rc);
})().catch((e) => { console.error(e); process.exit(1); });
