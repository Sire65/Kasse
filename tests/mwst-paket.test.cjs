/* KC-MWST-PAKET (19.12.2026): MwSt richtig rechnen und ausweisen - einstellbar.
   Teil 1 (ohne Browser): gemeinsamer MwSt-Kern - Rundung, Kombi nach Einzelpreisen, Rabatt anteilig, Storno, Gutschein, Personal,
     alte Bons ohne Satz (offen benannt, nie als 0 %), Summe stimmt immer auf den Cent.
   Teil 2 (Kasse + Schulungskasse): echter Verkauf → Bon mit MwSt-Zusammenfassung; „je Position“ und „ohne“ einstellbar;
     Einstellung an der Kasse; Speichern der Kasseneinstellungen löscht die Bonvorlage nicht mehr; X-Bericht mit Umsatz je Satz;
     Abschluss speichert die Aufteilung.
   Teil 3 (PC-Manager): Pfand-Artikel mit 0 % bleibt beim Bearbeiten 0 %; Steuersätze einstellbar; Pfand-Abgleich mit Vorschlag;
     Auswertung „Umsatz nach Steuersatz“. Ohne echten Server (Netzsperre). */
const { ohneUebungszwang } = require('./hilfe-kasse-browser.cjs');   // r167: Schulungskasse bucht sonst nur Übungsbons
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const M = require('../cores/mwst-core/mwst-core.js');
const lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');
const OHNE_ECHTSERVER = ['--no-proxy-server', '--host-resolver-rules=MAP *.supabase.co 0.0.0.0, MAP *.supabase.com 0.0.0.0, MAP *.workers.dev 0.0.0.0, MAP speed.cloudflare.com 0.0.0.0, MAP api.github.com 0.0.0.0'];
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { let p = path.join(W, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith(path.sep)) p = path.join(p, 'index.html'); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const tab = (r) => r.saetze.map((x) => `${x.satz}:${x.brutto.toFixed(2)}/${x.netto.toFixed(2)}/${x.steuer.toFixed(2)}`).join(' ') + (r.ohneSteuersatz ? ` ohne:${r.ohneSteuersatz.toFixed(2)}` : '');

console.log('— Teil 1: MwSt-Kern —');
{
  const a = M.bon({ due: 11, items: [{ id: 'g', qty: 1, price: 3.5, lineTotal: 5.5, taxRate: 19, deposits: [{ price: 2, taxRate: 19 }] }, { id: 'e', qty: 1, price: 5.5, lineTotal: 5.5, taxRate: 7 }] });
  pr('Glühwein 3,50 + Pfand 2,00 (19 %), Grünkohl 5,50 (7 %): 19 % 5,50/4,62/0,88 · 7 % 5,50/5,14/0,36', tab(a) === '19:5.50/4.62/0.88 7:5.50/5.14/0.36' && a.brutto === 11 && a.steuer === 1.24, tab(a));
  const k = M.bon({ due: 9.5, items: [{ id: 'PKG', qty: 1, price: 7.5, lineTotal: 9.5, isPackage: true, components: [{ id: 'gruenkohl', price: 5.5, taxRate: 7 }, { id: 'grot', price: 3.5, taxRate: 19 }], deposits: [{ price: 2, taxRate: 19, componentId: 'grot' }] }] });
  pr('Kombi Grünkohl + Glühwein 7,50 + Pfand: Aufteilung nach Einzelpreisen 5,50 : 3,50', tab(k) === '19:4.92/4.13/0.79 7:4.58/4.28/0.30' && k.brutto === 9.5, tab(k));
  const r = M.bon({ due: 9.9, items: [{ id: 'g', qty: 1, price: 3.5, lineTotal: 5.5, taxRate: 19, deposits: [{ price: 2, taxRate: 19 }] }, { id: 'e', qty: 1, price: 5.5, lineTotal: 5.5, taxRate: 7 }, { id: 'DISCOUNT', discountLine: true, lineTotal: -1.1 }] });
  pr('Rabatt 1,10 auf Ware mit 19 % und 7 %: anteilig nach Warenwert (Pfand bleibt ungemindert)', tab(r) === '19:5.07/4.26/0.81 7:4.83/4.51/0.32' && r.brutto === 9.9, tab(r));
  const pz = M.bon({ due: 9.4, items: [{ id: 'g', key: 'k1', qty: 2, price: 3.5, lineTotal: 11, taxRate: 19, deposits: [{ price: 2, taxRate: 19 }] }, { id: 'P', discountLine: true, lineTotal: -1.6, sourceItemKey: 'k1' }] });
  pr('Positionsrabatt mindert nur die rabattierte Ware', tab(pz) === '19:9.40/7.90/1.50', tab(pz));
  const st = M.bon({ type: 'reversal', due: -11, items: [{ id: 'REFUND-g', qty: -1, price: 3.5, lineTotal: -5.5, taxRate: 19, deposits: [{ price: 2, taxRate: 19 }] }, { id: 'REFUND-e', qty: -1, price: 5.5, lineTotal: -5.5, taxRate: 7 }] });
  pr('Storno: dieselbe Aufteilung mit Minus', tab(st) === '19:-5.50/-4.62/-0.88 7:-5.50/-5.14/-0.36', tab(st));
  const gs = M.bon({ due: 0, items: [{ id: 'g', qty: 1, price: 5.5, lineTotal: 5.5, taxRate: 7 }, { id: 'GS', category: 'Gutschein', voucherCredit: { code: 'X' }, lineTotal: -5.5, price: -5.5, qty: 1 }] });
  pr('Gutschein-Einlösung ist Zahlung: MwSt auf die Ware, nicht auf den Gutschein', tab(gs) === '7:5.50/5.14/0.36', tab(gs));
  const alt = M.bon({ due: 4, items: [{ id: 'x', qty: 1, price: 4 }] });
  pr('alter Bon ohne Satz: „ohne Steuersatz“, nie als 0 % gezählt', alt.saetze.length === 0 && alt.ohneSteuersatz === 4, tab(alt));
  const rest = M.bon({ due: 12, items: [{ id: 'g', qty: 1, price: 5.5, taxRate: 7 }] });
  pr('Differenz zwischen Zeilen und Bonbetrag wird offen benannt, nicht verteilt', rest.rest === 6.5 && rest.ohneSteuersatz === 6.5 && rest.brutto === 12, tab(rest));
  const viele = M.bons([{ due: 0.1, items: [{ id: 'a', qty: 1, price: 0.1, taxRate: 19 }] }, { due: 0.1, items: [{ id: 'a', qty: 1, price: 0.1, taxRate: 19 }] }, { due: 0.1, items: [{ id: 'a', qty: 1, price: 0.1, taxRate: 19 }] }, { training: true, due: 9, items: [{ id: 'a', qty: 1, price: 9, taxRate: 19 }] }, { type: 'personal', due: 0, items: [{ id: 'a', qty: 1, price: 9, taxRate: 19 }] }]);
  pr('Bericht: Steuer auf die Summe je Satz (3 × 0,10 → 0,30/0,25/0,05), ohne Übung und Personal', tab(viele) === '19:0.30/0.25/0.05' && viele.bons === 3, tab(viele));
  // Summe stimmt immer: viele zufällige Bons
  let ok = true, beispiel = '';
  for (let i = 0; i < 400 && ok; i++) {
    const items = []; let due = 0;
    for (let j = 0; j < 1 + (i % 6); j++) { const qty = 1 + ((i * 7 + j) % 4), pr1 = ((i * 13 + j * 31) % 900 + 50) / 100, dep = (i + j) % 3 === 0 ? 2 : 0, satz = [19, 7, 0][(i + j) % 3]; const lt = +(qty * (pr1 + dep)).toFixed(2); due += lt; items.push({ id: 'a' + j, key: 'k' + j, qty, price: pr1, lineTotal: lt, taxRate: satz, deposits: dep ? [{ price: dep, taxRate: satz }] : [] }); }
    if (i % 4 === 0) { const rb = -Math.round(due * 10) / 100; items.push({ id: 'DISCOUNT', discountLine: true, lineTotal: rb }); due += rb; }
    const r1 = M.bon({ due: +due.toFixed(2), items });
    const sum = Math.round(r1.saetze.reduce((a, x) => a + Math.round(x.brutto * 100), 0) + r1.ohneSteuersatz * 100);
    const netSteuer = r1.saetze.every((x) => Math.round(x.netto * 100) + Math.round(x.steuer * 100) === Math.round(x.brutto * 100));
    if (sum !== Math.round(due * 100) || !netSteuer || r1.ohneSteuersatz) { ok = false; beispiel = JSON.stringify({ due, r1: tab(r1) }); }
  }
  pr('400 gemischte Bons: Brutto je Satz ergibt auf den Cent den Bonbetrag, Netto + MwSt = Brutto', ok, beispiel);
  pr('Kern in Kasse, Schulung und PC-Manager eingebunden (Seite und Offline-Speicher)', ['pos/index.html', 'schulung/pos/index.html', 'pos/service-worker.js', 'schulung/pos/service-worker.js', 'pc-manager/index.html', 'schulung/pc-manager/index.html'].every((d) => lies(d).includes('mwst-core/mwst-core.js?build=' + M.VERSION)) && lies('schulung/cores/mwst-core/mwst-core.js') === lies('cores/mwst-core/mwst-core.js'));
}

(async () => {
  const PORT = Number(process.env.P || 8974); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: OHNE_ECHTSERVER });
  try {
    for (const seite of ['pos', 'schulung/pos']) {
      console.log(`— Teil 2: ${seite} —`);
      const c = await ohneUebungszwang(b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } }));
      await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
      await c.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
      await p.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
      await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(800);
      const r = await p.evaluate(async () => {
        document.querySelectorAll('dialog[open]').forEach((d) => d.close());
        const satz = (id) => PRODUCTS.find((x) => x.id === id)?.taxRate;
        const kombiP = (typeof activePackageProducts === 'function' ? activePackageProducts() : []).find((x) => x.id === 'PKG-GK-GR') || (() => { const k = (typeof PACKAGES !== 'undefined' ? PACKAGES : []).find((x) => x.id === 'PKG-GK-GR'); return k ? { ...k, isPackage: true } : null; })();
        const info = { grot: satz('grot'), gruenkohl: satz('gruenkohl'), kombi: !!kombiP, kombiPreis: kombiP?.price };
        const verkaufe = async (ids) => { state.cart = []; ids.forEach((id) => addConfiguredProduct(id === 'PKG-GK-GR' ? kombiP : PRODUCTS.find((x) => x.id === id), null)); state.given = +grossTotal().toFixed(2); await completeSale('cash', { silent: true }); return readTransactions().at(-1); };
        const bonText = (rec, druck = false) => { const html = bonSeite(rec, druck), d = document.createElement('div'); d.innerHTML = html.slice(html.indexOf('<main'), html.indexOf('</main>') + 7); const det = d.querySelector('#kcBonDetails'); return { html, mwst: [...d.querySelectorAll('table.mwst tbody tr')].map((tr) => [...tr.children].map((x) => x.textContent.replace(/\s+/g, ' ').trim()).join('|')), zeilen: [...d.querySelectorAll('table:not(.mwst) tr')].map((tr) => [...tr.children].map((x) => x.textContent.replace(/\s+/g, ' ').trim()).join('|')), knopf: !!d.querySelector('.kc-bon-details'), detailsZu: !!det && det.classList.contains('zu'), mwstInDetails: !!det && !!det.querySelector('table.mwst'), bedienerInDetails: !!det && /Bediener/.test(det.textContent), bedienerOben: /Bediener/.test(d.querySelector('.meta')?.textContent || '') }; };
        state.master.receipt = { ...(state.master.receipt || {}), vat: undefined };
        const rec = await verkaufe(['grot', 'gruenkohl']);
        const standard = bonText(rec);
        const druck = bonText(rec, true);
        state.master.receipt.vat = 'block'; const nurBlock = bonText(rec);
        state.master.receipt.vat = 'none'; const ohne = bonText(rec);
        state.master.receipt.vat = 'peritem';
        const recK = info.kombi ? await verkaufe(['PKG-GK-GR']) : null; const kombi = recK ? bonText(recK) : null;
        // Einstellung an der Kasse + Speicherfehler (Bonvorlage blieb nicht erhalten)
        state.master.receipt = { head1: 'Testverein', vat: 'peritem', printMode: 'nie' };
        openSettings(); await new Promise((x) => setTimeout(x, 100));
        const feld = document.getElementById('bonMwstModus'); const feldDa = !!feld;
        if (feld) feld.value = 'block';
        document.getElementById('saveTestSettings').click(); await new Promise((x) => setTimeout(x, 300));
        const nachSpeichern = JSON.stringify(state.master.receipt);
        const gespeichert = JSON.parse(localStorage.getItem('kc_master_v040') || '{}').receipt;
        // X-Bericht
        const xb = xBerichtAbschnitte(closingSnapshot()).find((a) => /Steuersatz/.test(a.titel));
        return { info, standard, druck, nurBlock, ohne, kombi, feldDa, nachSpeichern, gespeichert, xb: xb ? xb.zeilen.map((z) => z.slice(0, 2).join('=')) : null, kern: !!window.KCMwstCore };
      });
      pr(`${seite}: Testartikel mit Satz (Glühwein ${r.info.grot} %, Grünkohl ${r.info.gruenkohl} %)`, r.info.grot === 19 && r.info.gruenkohl === 7 && r.kern, JSON.stringify(r.info));
      const z = (x) => x.join(' / ').replace(/ /g, ' ');
      pr(`${seite}: Standard-Bon: MwSt-Block wie im Supermarkt (A= 19 % 4,62/0,88/5,50 · B= 7 % 5,14/0,36/5,50 · Gesamt 9,76/1,24/11,00)`, z(r.standard.mwst) === 'A= 19 %|4,62 €|0,88 €|5,50 € / B= 7 %|5,14 €|0,36 €|5,50 € / Gesamt|9,76 €|1,24 €|11,00 €', z(r.standard.mwst));
      pr(`${seite}: Standard-Bon: Buchstabe hinter dem Betrag (Glühwein A, Glaspfand A, Grünkohl B)`, r.standard.zeilen.some((x) => /Glühwein rot\|3,50 €\|A$/.test(x.replace(/ /g, ' '))) && r.standard.zeilen.some((x) => /Glaspfand\|2,00 €\|A$/.test(x.replace(/ /g, ' '))) && r.standard.zeilen.some((x) => /Grünkohl\|5,50 €\|B$/.test(x.replace(/ /g, ' '))), z(r.standard.zeilen));
      pr(`${seite}: Ansicht am Tablet: zuerst kurz, MwSt und Bediener unter „Details“`, r.standard.knopf && r.standard.detailsZu && r.standard.mwstInDetails && r.standard.bedienerInDetails && !r.standard.bedienerOben);
      pr(`${seite}: Druck: kein Details-Knopf, alles sichtbar (Druck-CSS öffnet die Details)`, !r.druck.knopf && !r.druck.detailsZu && r.druck.mwstInDetails && /@media print\{[^}]*\.kc-bon-details\{display:none!important\}\.details\.zu\{display:block!important\}/.test(r.druck.html.replace(/\s+/g, ' ').replace(/,\s*/g, ',')) || (!r.druck.knopf && !r.druck.detailsZu && r.druck.mwstInDetails && r.druck.html.includes('.details.zu{display:block!important}')), JSON.stringify({ k: r.druck.knopf, zu: r.druck.detailsZu }));
      pr(`${seite}: „nur MwSt-Block“: Block ja, keine Buchstaben an den Zeilen`, r.nurBlock.mwst.length === 3 && !r.nurBlock.zeilen.some((x) => /\|[A-D]$/.test(x)), z(r.nurBlock.zeilen));
      pr(`${seite}: „ohne MwSt-Ausweis“: kein Block, keine Buchstaben`, r.ohne.mwst.length === 0 && !r.ohne.zeilen.some((x) => /\|[A-D]$/.test(x)), z(r.ohne.zeilen));
      pr(`${seite}: Kombi Grünkohl + Glühwein: Zeile „A/B“, Block nach Einzelpreisen aufgeteilt`, r.kombi && r.kombi.mwst.length === 3 && /^A= 19 %/.test(r.kombi.mwst[0]) && /^B= 7 %/.test(r.kombi.mwst[1]) && r.kombi.zeilen.some((x) => /\|A\/B$/.test(x)), r.kombi ? z(r.kombi.mwst) + ' :: ' + z(r.kombi.zeilen) : 'keine Kombi');
      pr(`${seite}: Kasseneinstellung „MwSt auf dem Bon“ vorhanden und wird gespeichert`, r.feldDa && /"vat":"block"/.test(r.nachSpeichern), r.nachSpeichern);
      pr(`${seite}: Speichern der Kasseneinstellungen behält die Bonvorlage (Kopfzeile, Druckmodus)`, /"head1":"Testverein"/.test(r.nachSpeichern) && /"printMode":"nie"/.test(r.nachSpeichern) && r.gespeichert && r.gespeichert.head1 === 'Testverein', r.nachSpeichern + ' · gespeichert: ' + JSON.stringify(r.gespeichert));
      pr(`${seite}: X-Bericht: Umsatz nach Steuersatz mit Brutto, Netto, MwSt`, r.xb && r.xb.some((x) => /^19 % – Brutto=/.test(x)) && r.xb.some((x) => /^7 % – Brutto=/.test(x)) && r.xb.some((x) => /^MwSt gesamt=/.test(x)), JSON.stringify(r.xb));
      pr(`${seite}: keine JS-Fehler`, !js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR|4739/.test(x)).length, js.join('|').slice(0, 200));
      await c.close();
    }
    for (const seite of ['pc-manager', 'schulung/pc-manager']) {
      console.log(`— Teil 3: ${seite} —`);
      const c = await ohneUebungszwang(b.newContext({ serviceWorkers: 'block', viewport: { width: 1400, height: 900 } }));
      await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
      await c.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(3000);
      const r = await p.evaluate(async () => {
        const out = { modul: !!window.KCMwstManager, kern: !!window.KCMwstCore };
        // Pfand-Artikel mit 0 %: laden und speichern ändert den Satz nicht
        const i = articles.findIndex((a) => a.id === 'glasminus'); if (i >= 0) articles[i].taxRate = 0;   // Ausgangslage: Rückgabe mit 0 %
        out.glasVorher = articles[i]?.taxRate;
        if (i >= 0) { loadArticle(i); out.feld = document.getElementById('aTax').value; out.optionen = [...document.getElementById('aTax').options].map((o) => o.value); out.gelesen = readArticle().taxRate; }
        // Pfand-Abgleich
        const lage = KCMwstManager.pfandLage(); out.lage = lage.map((x) => `${x.a.id}:${x.ist}->${x.vorschlag}`);
        loadReceipt(); KCMwstManager.zeichneEinstellungen();
        out.box = !!document.getElementById('kcMwstEinstellungen'); out.angleichen = !!document.getElementById('kcMwstPfandAngleichen');
        document.getElementById('kcMwstPfandAngleichen')?.click(); await new Promise((x) => setTimeout(x, 100));
        out.glasNachher = articles.find((a) => a.id === 'glasminus')?.taxRate;
        // Steuersätze einstellbar
        document.getElementById('kcMwstErm').value = '7.5'; document.getElementById('kcMwstSpeichern').click(); await new Promise((x) => setTimeout(x, 100));
        out.saetze = KCMwstManager.saetze(); out.umstellKnopf = document.querySelector('[data-kc-umstellen]')?.textContent || '';
        loadArticle(articles.findIndex((a) => a.id === 'gruenkohl')); out.optionenNeu = [...document.getElementById('aTax').options].map((o) => o.value); out.gruenkohlFeld = document.getElementById('aTax').value;
        document.getElementById('kcMwstErm').value = '7'; document.getElementById('kcMwstSpeichern').click();
        // Auswertung
        sales.push({ transactionId: 'T-MW-1', bon: '1', time: new Date().toISOString(), registerId: 'KASSE-01', type: 'sale', method: 'cash', total: 11, due: 11, betraege: true, items: [{ id: 'grot', name: 'Glühwein', qty: 1, price: 3.5, betrag: 5.5, pfand: 2, taxRate: 19, pfandSatz: 19 }, { id: 'gruenkohl', name: 'Grünkohl', qty: 1, price: 5.5, betrag: 5.5, taxRate: 7 }] });
        KCMwstManager.zeichneAuswertung();
        out.auswertung = [...document.querySelectorAll('#kcMwstAuswertung tbody tr, #kcMwstAuswertung tfoot tr')].map((tr) => [...tr.children].map((x) => x.textContent.replace(/\s+/g, ' ').trim()).join('|'));
        return out;
      });
      pr(`${seite}: MwSt-Modul und Kern geladen`, r.modul && r.kern);
      pr(`${seite}: Pfand-Rückgabe mit 0 % wird beim Bearbeiten als 0 % gezeigt und gespeichert (nicht 19 %)`, r.glasVorher === 0 && r.feld === '0' && r.gelesen === 0, JSON.stringify({ v: r.glasVorher, feld: r.feld, gelesen: r.gelesen }));
      pr(`${seite}: Steuerfeld bietet 0 %, ermäßigt und normal`, ['0', '7', '19'].every((x) => r.optionen.includes(x)), r.optionen.join(','));
      pr(`${seite}: Pfand-Abgleich erkennt Rückgabe 0 % gegen kassiertes Pfand 19 % und schlägt 19 % vor`, r.box && r.lage.includes('glasminus:0->19') && r.angleichen, r.lage.join(' '));
      pr(`${seite}: „Vorschlag übernehmen“ stellt die Rückgabe auf 19 %`, r.glasNachher === 19, String(r.glasNachher));
      pr(`${seite}: Steuersätze einstellbar; vorhandene Artikel bleiben, Umstellen wird angeboten`, r.saetze.ermaessigt === 7.5 && /von 7 % auf 7,5 % umstellen/.test(r.umstellKnopf) && r.gruenkohlFeld === '7' && r.optionenNeu.includes('7.5') && r.optionenNeu.includes('7'), JSON.stringify({ s: r.saetze, k: r.umstellKnopf, o: r.optionenNeu, g: r.gruenkohlFeld }));
      pr(`${seite}: Auswertung „Umsatz nach Steuersatz“`, r.auswertung.some((x) => /^19 %\|5,50 €\|4,62 €\|0,88 €/.test(x.replace(/ /g, ' '))) && r.auswertung.some((x) => /^7 %\|5,50 €\|5,14 €\|0,36 €/.test(x.replace(/ /g, ' '))), r.auswertung.join(' / '));
      pr(`${seite}: keine JS-Fehler`, !js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR|4739|supabase/i.test(x)).length, js.join('|').slice(0, 300));
      await c.close();
    }
  } catch (e) { pr('Testlauf ohne Abbruch', false, e.message.split('\n')[0]); } finally { await b.close(); s.close(); }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`); process.exit(f ? 1 : 0);
})();
