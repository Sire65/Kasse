/* r142 (20.12.2026) – Paket G „Geld und Auswertungen“. Aufruf: node tests/geld-g.test.cjs
   Prüft (ohne die Korrekturen jeweils rot):
   G1  Storno mit Teilzahlung (Gutschein A) und Rest per Gutschein B: A bekommt nur die Teilzahlung zurück, nicht doppelt
   G2  Ersatz-Reklamation ohne gebuchten Bon: Fehler, kein Protokoll, kein „gebucht“
   G3  Kontobuchung bei vollem Speicher: sichtbar gemeldet, nachgetragen, nur einmal
   G4  Gutscheine bei vollem Speicher: Ausstellen abgelehnt (nicht gedruckt/kassiert), Einlösen und Gutschrift nachgetragen,
       nie doppelt; Stornieren meldet den Fehler
   G5  .kcpos-Datei schickt die Artikel mit Pfandteilen der Pfandgruppen (kassenArtikel)
   G6  gekürzter Bon behält Gutschein-Kennzeichen, Teilzahlungen und Pfand-Kennung
   G7  Personal-/Helfer-Summen, Helfergruppe und „Rabatte gewährt“ sinken beim Storno (Kasse); Stück/Leihglas/Vorgänge im PC-Manager
   G8  Storno speichert verbindlich, bevor Gegenbuchungen laufen; Doppeltipp storniert nicht doppelt
   G9  Reklamationsprotokoll bei vollem Speicher: sichtbar, nachgetragen, nur einmal
   G10 „Jetzt holen“ ergänzt originalType bei schon gespeicherten Gegenbons
   G11 Auswertungen: Analyse-Tabelle = Kachel, mehrere Abschlüsse mit einer Zählung kein „Stimmt“, Zeile „Kassette gemeinsam“
       bleibt, MwSt-Auswertung mit Bediener-Filter, Finanzamt-Export nimmt den deutschen Tag
   G12 die sechs früher roten Tests stehen in der Laufliste */
'use strict';
const { ohneUebungszwang } = require('./hilfe-kasse-browser.cjs');   // r167: Schulungskasse bucht sonst nur Übungsbons
const fs = require('fs'), path = require('path'), http = require('http'), vm = require('vm');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');
const GRENZE = setTimeout(() => { console.log('FEHLER  Zeitlimit (8 min) überschritten'); process.exit(1); }, 8 * 60 * 1000); GRENZE.unref();

console.log('— Quelltext und Kerne —');
{
  // G11f Finanzamt-Export: Beleg um 00:30 deutscher Zeit am Folgetag gehört nicht in den Zeitraum bis 31.12.
  const K = require('../cores/dsfinvk-export-core/dsfinvk-export-core.js'), V = require('../cores/dsfinvk-export-core/dsfinvk-vorgabe-2-4.js'), F = require('./fixtures/dsfinvk-beispiel.js');
  const basis = { vorgabe: V, bons: F.BONS, trinkgeld: F.TRINKGELD, entnahmen: F.ENTNAHMEN, abschluesse: F.ABSCHLUESSE, artikel: F.ARTIKEL, unternehmen: F.UNTERNEHMEN, von: F.VON, bis: F.BIS, jetzt: F.JETZT, quelle: 'Test' };
  const anzahl = (x) => (x.bericht.befunde.find((b) => b.code === 'BELEG-OHNE-ABSCHLUSS') || {}).anzahl || 0;
  const ohne = anzahl(K.baue(basis));
  const neujahr = { ...F.BONS[F.BONS.length - 1], transactionId: 'G11F', id: 'G11F', bon: '000099', bonNumber: '000099', time: '2026-12-31T23:30:00.000Z', endTime: '2026-12-31T23:30:00.000Z', startTime: '2026-12-31T23:30:00.000Z' };
  const mit = anzahl(K.baue({ ...basis, bons: [...F.BONS, neujahr] }));
  pr('G11f Beleg am 01.01. 00:30 (deutsche Zeit) zählt nicht als „ohne Abschluss“ im Zeitraum bis 31.12.', mit === ohne, `vorher ${ohne}, mit Neujahrsbeleg ${mit}`);
  pr('G11f Export-Kern 1.5.1, Schulung byte-gleich, PC-Manager laden 1.5.1', K.VERSION === '1.5.1' && lies('schulung/cores/dsfinvk-export-core/dsfinvk-export-core.js') === lies('cores/dsfinvk-export-core/dsfinvk-export-core.js')
    && ['pc-manager', 'schulung/pc-manager'].every((d) => lies(d + '/index.html').includes('dsfinvk-export-core.js?build=1.5.1')), K.VERSION);

  // G7 PC-Manager Sonderbuchungen (ohne Bildschirm)
  const kontext = { console, Map, Set, Math, Number, String, Object, Array, JSON, Date };
  kontext.window = kontext; kontext.globalThis = kontext;
  kontext.document = { getElementById: () => null, addEventListener: () => {} };
  vm.createContext(kontext);
  const orig = { transactionId: 'H1', registerId: 'KASSE-01', time: '2026-12-20T12:00:00.000Z', type: 'helfer', helperGroup: 'Aufbau', total: 7, items: [{ id: 'grot', name: 'Glühwein rot', qty: 2, price: 3.5, leih: 1 }] };
  const storno = { transactionId: 'H2', registerId: 'KASSE-01', time: '2026-12-20T12:05:00.000Z', type: 'reversal', originalType: 'helfer', originalTransactionId: 'H1', total: -7, items: [{ id: 'grot', name: 'Glühwein rot', qty: -2, price: 3.5, leih: 1 }] };
  vm.runInContext('var sales = ' + JSON.stringify([orig, storno]) + '; var managerTips = []; var cashWithdrawals = [];', kontext);
  vm.runInContext(lies('pc-manager/kc-sonderbuchungen.js'), kontext);
  const S = kontext.KCSonderbuchungen;
  try {
    const d = S.daten(), g = S.gruppiere(d.helfer, S.gruppeVon);
    pr('G7 PC-Manager: Helferbon + Storno → Wert 0, Vorgänge 0, Leihgläser 0', d.helferWert === 0 && S.anzahl(d.helfer) === 0 && d.leihglaeser === 0, JSON.stringify({ wert: d.helferWert, vorg: S.anzahl(d.helfer), leih: d.leihglaeser }));
    pr('G7 PC-Manager: Storno zählt bei der Gruppe des Originals (Aufbau: 0 Stück, 0 Vorgänge)', g.length === 1 && g[0].name === 'Aufbau' && g[0].stueck === 0 && g[0].vorgaenge === 0, JSON.stringify(g.map((x) => [x.name, x.stueck, x.vorgaenge])));
  } catch (e) { pr('G7 PC-Manager: Sonderbuchungen mit Storno auswertbar', false, e.message); }
  pr('G7 Sonderbuchungen 1.0.7 eingebunden, Schulung gleich', S.VERSION === '1.0.7' && lies('schulung/pc-manager/kc-sonderbuchungen.js') === lies('pc-manager/kc-sonderbuchungen.js')
    && ['pc-manager', 'schulung/pc-manager'].every((x) => lies(x + '/index.html').includes('kc-sonderbuchungen.js?build=1.0.7')));

  // G11a Verkaufstafel: gekürzter Bon mit Pfand-Kennung zählt als Glas
  require('../pc-manager/kc-verkaufstafel.js'); const VT = globalThis.KCVerkaufstafel;
  // Nachprüfung: gekürzte Bons ab r142 tragen kcSchlank 2 (kein Hinweis), ältere (true) weiter mit Hinweis
  { const gekuerzt = (k) => VT.berechne([{ transactionId: 'VT' + k, time: '2026-12-20T12:00:00Z', type: 'sale', kcSchlank: k, items: [{ id: 'grot', name: 'Glühwein rot', category: 'Getränke', price: 3.5, qty: 1, deposits: [{ id: 'glass', name: 'Glaspfand', price: 2 }] }] }], { ab: '2026-12-04' }).schlank;
    pr('G11a Verkaufstafel 1.0.1: gekürzter Bon ab r142 ohne Hinweis, älterer mit Hinweis', VT && VT.VERSION === '1.0.1' && gekuerzt(2) === 0 && gekuerzt(true) === 1 && lies('pc-manager/index.html').includes('kc-verkaufstafel.js?build=1.0.1'), `${gekuerzt(2)}/${gekuerzt(true)}`); }

  // Versionen und Einbindung
  pr('G11b Dashboard 0.1.3 = Manifest (kein REL-005), Schulung gleich', ['latest-release-manifest.json', 'schulung/latest-release-manifest.json'].every((m) => JSON.parse(lies(m)).components.managerSalesInventoryDashboard.requiredVersion === '0.1.3')
    && ['latest-release-manifest.js', 'schulung/latest-release-manifest.js'].every((m) => lies(m).includes("managerSalesInventoryDashboard: Object.freeze({ requiredVersion: '0.1.3'"))
    && lies('pc-manager/manager-sales-inventory-dashboard.js').includes('const VERSION="0.1.3"') && lies('schulung/pc-manager/manager-sales-inventory-dashboard.js') === lies('pc-manager/manager-sales-inventory-dashboard.js')
    && ['pc-manager', 'schulung/pc-manager'].every((x) => lies(x + '/index.html').includes('manager-sales-inventory-dashboard.js?build=0.1.3')));
  pr('G11e MwSt-Manager 1.0.3 mit Bediener-Filter, Schulung gleich', lies('pc-manager/kc-mwst-manager.js').includes("const VERSION = '1.0.4'") && lies('schulung/pc-manager/kc-mwst-manager.js') === lies('pc-manager/kc-mwst-manager.js')
    && ['pc-manager', 'schulung/pc-manager'].every((x) => lies(x + '/index.html').includes('kc-mwst-manager.js?build=1.0.4')));
  pr('G5 .kcpos-Datei (Kasse und Schulung) nutzt kassenArtikel', ['pc-manager/app.js', 'schulung/pc-manager/app.js'].every((x) => lies(x).includes('groups,articles:kassenArtikel(articles),accounts}')));
  for (const x of ['pos/kc-gutschein.js', 'pos/kc-reklamation.js', 'pos/kc-layout-neu.js']) pr(`Schulung: ${x} gleich`, lies('schulung/' + x) === lies(x));

  // CI: dieser Test und die sechs früher roten
  const yml = lies('.github/workflows/kassen-marktbetrieb.yml'), listen = yml.split('\n').filter((z) => /^\s+paths: \[/.test(z));
  const sechs = ['reklamation-mehrere-artikel', 'account-masterdata-path', 'manager-an-kasse-kette', 'bar-qr-konto-frei', 'artikelinfo-allergene', 'pin-sperre-tablet'];
  pr('G12 dieser Test in beiden paths-Listen und in der Laufliste', listen.length === 2 && listen.every((z) => z.includes("'tests/geld-g.test.cjs'")) && yml.includes('node tests/geld-g.test.cjs'));
  pr('G12 die sechs früher roten Tests in beiden paths-Listen und in der Laufliste', sechs.every((t) => listen.every((z) => z.includes(`'tests/${t}.test.cjs'`)) && yml.includes(`node tests/${t}.test.cjs`)), sechs.filter((t) => !yml.includes(`node tests/${t}.test.cjs`)).join(','));
}

let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); console.log(`\n${n - f}/${n} Prüfungen bestanden`); process.exit(f ? 1 : 0); }
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const ohneLaerm = (js) => js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR|4739|supabase|aborted|IDB voll \(Test\)/i.test(x));
const VOLL_SKRIPT = () => {
  const orig = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) {
    const c = window.__voll;
    if (c && c.schluessel.includes(k)) throw new DOMException('Speicher voll (Test)', 'QuotaExceededError');
    return orig.call(this, k, v);
  };
  window.__vollSetzen = (c) => { window.__voll = c; };
};

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
  const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
  try {
    for (const seite of ['pos', 'schulung/pos']) {
      console.log(`— ${seite} —`);
      const ctx = await ohneUebungszwang(b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, timezoneId: 'Europe/Berlin' }));
      await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
      await ctx.route(/\/kc-sync-master-data(\?.*)?$/, (q) => q.fulfill({ status: 200, contentType: 'application/json', body: '{"vorhanden":false}' }));
      await ctx.route(/\/kc-sync-pending-command(\?.*)?$/, (q) => q.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
      await ctx.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await ctx.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
      await p.clock.setFixedTime(new Date('2026-12-20T15:30:00+01:00'));
      await p.addInitScript(VOLL_SKRIPT);
      await p.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
      await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(800);
      await p.evaluate(() => {
        window.__hinweise = []; const alt = setSystemHint; setSystemHint = function (t, k) { window.__hinweise.push(`${k || 'ok'}:${t}`); return alt.apply(this, arguments); };
        window.__meldungen = []; const altM = showMessage; showMessage = function (t, g, x) { window.__meldungen.push(`${t}|${x || ''}`); return altM.apply(this, arguments); };
        state.master.trainingMode = false; saveMaster();
      });

      const r = await p.evaluate(async () => {
        const warte = (ms) => new Promise((x) => setTimeout(x, ms));
        const zu = () => document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
        const P = (id) => PRODUCTS.find((x) => x.id === id), out = { fehler: [] }, K = window.KCGutschein;
        const wagen = (ids, menge = 1) => { state.cart = []; resetDiscount(); state.given = 0; ids.forEach((id) => { for (let i = 0; i < menge; i++) addConfiguredProduct(P(id), null); }); renderCart(); };
        const schritt = async (name, fn) => { try { await fn(); } catch (e) { out.fehler.push(name + ': ' + e.message); } zu(); };
        const gs = (code) => (JSON.parse(localStorage.getItem('kc_vouchers_v1') || '[]').find((g) => g.code === code) || {});
        const voll = (txt) => [...window.__hinweise, ...window.__meldungen].filter((m) => /NICHT dauerhaft gespeichert/.test(m) && (!txt || m.includes(txt))).length;
        const leeren = () => { window.__hinweise = []; window.__meldungen = []; };

        // G1 Storno: Teilzahlung A + Rest Gutschein B
        await schritt('g1', async () => {
          const A = K.ausstellen(20), B = K.ausstellen(20);
          K.einloesen(A.code, 5, { bon: 'FRUEHER' });   // A: Rest 15
          wagen(['grot'], 6); const offen = total(); out.g1Offen = offen;
          kcGutscheinAnrechnen(A.code, 15);
          const rest = +total().toFixed(2);
          const bon = await completeSale('voucher', { silent: true }); zu();
          K.einloesen(B.code, rest, { bon: bon.bon });  // wie kc-gutschein.js buchen()
          out.g1Vorher = [gs(A.code).balance, gs(B.code).balance];
          await reverseCompletedTransaction(readTransactions().find((t) => t.transactionId === bon.transactionId), 'Test G1');
          out.g1Nachher = [gs(A.code).balance, gs(B.code).balance]; out.g1Rest = rest;
        });
        // G1/G4 dasselbe bei vollem Gutscheinspeicher: nachgetragen, nie doppelt
        await schritt('g1voll', async () => {
          const A = K.ausstellen(20), B = K.ausstellen(20);
          wagen(['grot'], 6); kcGutscheinAnrechnen(A.code, 20); const rest = +total().toFixed(2);
          const bon = await completeSale('voucher', { silent: true }); zu(); K.einloesen(B.code, rest, { bon: bon.bon });
          leeren(); window.__vollSetzen({ schluessel: ['kc_vouchers_v1'] });
          let fehler = null; try { await reverseCompletedTransaction(readTransactions().find((t) => t.transactionId === bon.transactionId), 'Test G1 voll'); } catch (e) { fehler = e.message; }
          out.g1vFehler = fehler; out.g1vMeldung = voll('Gutschein'); out.g1vWaehrend = [gs(A.code).balance, gs(B.code).balance];
          window.__vollSetzen(null); kcNachtragVersuchen(); kcNachtragVersuchen();
          out.g1vNachher = [gs(A.code).balance, gs(B.code).balance];
        });
        // G4 Teilzahlung bei vollem Speicher: Bon gebucht, Abzug nachgetragen, einmal
        await schritt('g4einloesen', async () => {
          const C = K.ausstellen(20);
          wagen(['grot'], 6); kcGutscheinAnrechnen(C.code, 20); state.given = 20;
          leeren(); window.__vollSetzen({ schluessel: ['kc_vouchers_v1'] });
          const bon = await completeSale('cash', { silent: true }); zu();
          out.g4Bon = !!bon; out.g4Meldung = voll('Gutschein'); out.g4Offen = kcNachtragOffen(); out.g4Waehrend = gs(C.code).balance;
          window.__vollSetzen(null); kcNachtragVersuchen(); kcNachtragVersuchen();
          out.g4Nachher = gs(C.code).balance; out.g4Einloesungen = (gs(C.code).redemptions || []).length;
        });
        // G4 Ausstellen und Stornieren bei vollem Speicher
        await schritt('g4ausstellen', async () => {
          const vorher = JSON.parse(localStorage.getItem('kc_vouchers_v1') || '[]').length;
          const D = K.ausstellen(10);
          window.__vollSetzen({ schluessel: ['kc_vouchers_v1'] });
          const g = K.ausstellen(10); const st = K.stornieren(D.code, 'Test');
          window.__vollSetzen(null);
          out.g4Ausgestellt = g.gespeichert; out.g4Anzahl = JSON.parse(localStorage.getItem('kc_vouchers_v1') || '[]').length - vorher;
          out.g4Storno = st; out.g4DNoch = gs(D.code).balance;
          // über die Oberfläche: Meldung „NICHT ausgestellt“, kein Druck
          let gedruckt = 0; const altOpen = window.open; window.open = () => { gedruckt++; return null; };
          document.getElementById('gutscheinBtn')?.click?.(); await warte(200);
          if (typeof window.KCGutscheinUI?.oeffne === 'function') window.KCGutscheinUI.oeffne();
          const feld = document.getElementById('gsFreiBetrag'); if (feld) feld.value = '10';
          window.__vollSetzen({ schluessel: ['kc_vouchers_v1'] });
          document.getElementById('gsAusstellen')?.click(); await warte(100);
          document.getElementById('confirmAction')?.click(); await warte(300);
          window.__vollSetzen(null); window.open = altOpen;
          out.g4Ui = (document.getElementById('gsErgebnis')?.textContent || '').replace(/\s+/g, ' ').slice(0, 160); out.g4Gedruckt = gedruckt;
        });
        // G2 Ersatz-Reklamation, completeSale liefert keinen Bon
        await schritt('g2', async () => {
          const vorher = safeArray(WITHDRAWAL_KEY).length;
          state.saleInProgress = true;
          let fehler = null; try { await kcReklamationBuchenPosten([{ id: 'gruenkohl', qty: 1 }], 'Kalt', 'ersatz', null); } catch (e) { fehler = e.message; }
          state.saleInProgress = false;
          out.g2Fehler = fehler; out.g2Protokolle = safeArray(WITHDRAWAL_KEY).length - vorher;
        });
        // G9 Reklamationsprotokoll bei vollem Speicher (Ersatz und Bon mit Minus-Zeile)
        await schritt('g9', async () => {
          leeren(); window.__vollSetzen({ schluessel: [WITHDRAWAL_KEY] });
          let fehler = null; try { await kcReklamationBuchenPosten([{ id: 'gruenkohl', qty: 1 }], 'Kalt', 'ersatz', null); } catch (e) { fehler = e.message; }
          let fehler2 = null; try { kcReklamationProtokollSchreiben([{ withdrawalId: 'G9-AUS', reason: 'Reklamation', amount: 0, registerId: state.master.registerId, complaint: { outcome: 'auszahlung' } }], { time: new Date().toISOString(), transactionId: 'G9-TX', bon: 'G9' }); } catch (e) { fehler2 = e.message; }
          out.g9Fehler = [fehler, fehler2]; out.g9Meldung = voll('Reklamationsprotokoll');
          window.__vollSetzen(null); kcNachtragVersuchen(); kcNachtragVersuchen();
          const l = safeArray(WITHDRAWAL_KEY);
          out.g9Ersatz = l.filter((w) => w.complaint?.outcome === 'ersatz' && w.complaint?.refundTransactionId).length;
          out.g9Aus = l.filter((w) => w.withdrawalId === 'G9-AUS').length;
        });
        // G3 Kontobuchung bei vollem Speicher
        await schritt('g3', async () => {
          const konto = kcAccounts().filter(kcAccountValid)[0]; if (!konto) throw new Error('kein Konto');
          kcSelectedAccountId = konto.id; const vorher = kcEvents().length;
          wagen(['grot']); leeren(); window.__vollSetzen({ schluessel: [KC_ACCOUNT_EVENTS_KEY] });
          await kcPostAccount(); zu();
          out.g3Meldung = voll('Kontobuchung'); out.g3Waehrend = kcEvents().length - vorher;
          window.__vollSetzen(null); kcNachtragVersuchen(); kcNachtragVersuchen();
          out.g3Nachher = kcEvents().length - vorher;
        });
        // G6 gekürzter Bon
        await schritt('g6', async () => {
          const rec = { transactionId: 'G6', bon: '1', type: 'sale', method: 'cash', due: 0, voucherPayments: [{ code: 'GS-G6', amount: 6 }],
            items: [{ id: 'grot', name: 'Glühwein rot', qty: 1, price: 4, lineTotal: 6, deposits: [{ id: 'glass', name: 'Glaspfand', price: 2, taxRate: 19 }] },
              { id: 'VOUCHER-GS-G6', name: 'Gutschein GS-G6', qty: 1, price: -6, lineTotal: -6, category: 'Gutschein', voucherCredit: { code: 'GS-G6' }, lockedQuantity: true }] };
          const s = kcSchlankerBon(rec);
          out.g6 = { vp: s.voucherPayments, vc: s.items[1].voucherCredit, dep: s.items[0].deposits[0] };
          out.g6Schlank = s;
        });
        // G7 Kasse: Personal/Helfer/Rabatt nach Storno
        await schritt('g7', async () => {
          const xb = () => { const a = xBerichtAbschnitte(closingSnapshot()); const z = {}; a.forEach((s) => s.zeilen.forEach((x) => { z[x[0]] = String(x[1]).replace(/\s/g, ' '); })); return z; };
          const s0 = closingSnapshot(), r0 = xb()['Rabatte gewährt'];
          wagen(['grot']); internPfandEntfernen(); const pers = await completeSale('internal-personal', { type: 'personal' }); zu();
          wagen(['gruenkohl']); internPfandEntfernen(); const helf = await completeSale('internal-helfer', { type: 'helfer', helperGroup: 'Aufbau' }); zu();
          wagen(['grot']); state.discount = { percent: 10, reason: 'Test', note: '', keys: [] }; state.given = 20; const rab = await completeSale('cash', { silent: true }); zu();
          const s1 = closingSnapshot(); out.g7Mit = { staff: s1.staffCount - s0.staffCount, helfer: s1.helperCount - s0.helperCount, rabatt: xb()['Rabatte gewährt'] };
          for (const x of [pers, helf, rab]) await reverseCompletedTransaction(readTransactions().find((t) => t.transactionId === x.transactionId), 'Test G7');
          const s2 = closingSnapshot();
          out.g7Nach = { staff: s2.staffCount - s0.staffCount, staffTotal: +(s2.staffTotal - s0.staffTotal).toFixed(2), helfer: s2.helperCount - s0.helperCount, helferTotal: +(s2.helperTotal - s0.helperTotal).toFixed(2),
            aufbau: (s2.helperBreakdown.find((g) => g.name === 'Aufbau') || {}).amount, ohneGruppe: (s2.helperBreakdown.find((g) => g.name === 'Helfer') || {}).amount, rabatt: xb()['Rabatte gewährt'], rabatt0: r0 };
        });
        // G8 Storno: verbindlich speichern, Doppeltipp
        await schritt('g8', async () => {
          wagen(['grot']); state.given = 20; const bon = await completeSale('cash', { silent: true }); zu();
          saveTipRecord(1, 'aufrunden', bon.bon);
          const original = readTransactions().find((t) => t.transactionId === bon.transactionId);
          const S = window.KCTransactionStore, altRA = S.replaceAll;
          S.replaceAll = () => Promise.reject(new Error('IDB voll (Test)'));
          let fehler = null; try { await reverseCompletedTransaction(original, 'Test G8'); } catch (e) { fehler = e.message; }
          S.replaceAll = altRA;
          await warte(300);
          out.g8Fehler = fehler; out.g8Gegenbon = readTransactions().filter((t) => t.type === 'reversal' && t.originalTransactionId === bon.transactionId).length;
          out.g8Trinkgeld = tipRecords().filter((t) => t.originalBon === bon.bon).length;
          const [a, c] = await Promise.allSettled([reverseCompletedTransaction(original, 'Test G8 a'), reverseCompletedTransaction(original, 'Test G8 b')]);
          out.g8Doppel = [a.status, c.status]; out.g8Gegenbons = readTransactions().filter((t) => t.type === 'reversal' && t.originalTransactionId === bon.transactionId).length;
        });
        return out;
      });
      pr(`${seite}: G1 Storno: Gutschein A bekommt nur die Teilzahlung zurück (15,00), B wieder voll (20,00)`, r.g1Nachher && r.g1Nachher[0] === 15 && r.g1Nachher[1] === 20, JSON.stringify({ vorher: r.g1Vorher, nachher: r.g1Nachher, rest: r.g1Rest }));
      pr(`${seite}: G4 Gutschrift bei vollem Speicher sichtbar gemeldet und nachgetragen (A 20, B 20), nicht doppelt`, r.g1vMeldung > 0 && r.g1vNachher && r.g1vNachher[0] === 20 && r.g1vNachher[1] === 20, JSON.stringify({ meldung: r.g1vMeldung, waehrend: r.g1vWaehrend, nachher: r.g1vNachher, fehler: r.g1vFehler }));
      pr(`${seite}: G4 Teilzahlung bei vollem Speicher: Bon gebucht, sichtbar, Abzug nachgetragen (Guthaben 0, 1 Einlösung)`, r.g4Bon && r.g4Meldung > 0 && r.g4Waehrend === 20 && r.g4Nachher === 0 && r.g4Einloesungen === 1, JSON.stringify({ m: r.g4Meldung, offen: r.g4Offen, w: r.g4Waehrend, n: r.g4Nachher, e: r.g4Einloesungen }));
      pr(`${seite}: G4 Ausstellen bei vollem Speicher: nicht gespeichert, gemeldet`, r.g4Ausgestellt === false && r.g4Anzahl === 1, JSON.stringify({ g: r.g4Ausgestellt, anzahl: r.g4Anzahl }));
      pr(`${seite}: G4 Oberfläche: „NICHT ausgestellt“, kein Druck`, /NICHT ausgestellt/.test(r.g4Ui || '') && r.g4Gedruckt === 0, JSON.stringify({ ui: r.g4Ui, druck: r.g4Gedruckt }));
      pr(`${seite}: G4 Stornieren bei vollem Speicher: abgelehnt, Gutschein bleibt gültig`, r.g4Storno && r.g4Storno.ok === false && r.g4Storno.nichtGespeichert === true && r.g4DNoch === 10, JSON.stringify({ s: r.g4Storno && { ok: r.g4Storno.ok, ng: r.g4Storno.nichtGespeichert }, d: r.g4DNoch }));
      pr(`${seite}: G2 Ersatz ohne Bon: Fehlermeldung, kein Protokoll`, /Ersatz-Bon konnte nicht gebucht werden/.test(r.g2Fehler || '') && r.g2Protokolle === 0, JSON.stringify({ f: r.g2Fehler, p: r.g2Protokolle }));
      pr(`${seite}: G9 Reklamationsprotokoll bei vollem Speicher: kein Abbruch, sichtbar, nachgetragen, je einmal`, !r.g9Fehler[0] && !r.g9Fehler[1] && r.g9Meldung >= 2 && r.g9Ersatz >= 1 && r.g9Aus === 1, JSON.stringify(r.g9Fehler.concat([r.g9Meldung, r.g9Ersatz, r.g9Aus])));
      pr(`${seite}: G3 Kontobuchung bei vollem Speicher: sichtbar, nachgetragen, genau einmal`, r.g3Meldung > 0 && r.g3Waehrend === 0 && r.g3Nachher === 1, JSON.stringify({ m: r.g3Meldung, w: r.g3Waehrend, n: r.g3Nachher }));
      pr(`${seite}: G6 gekürzter Bon: Teilzahlungen, Gutschein-Kennzeichen, Pfand-Kennung`, r.g6 && r.g6.vp?.[0]?.code === 'GS-G6' && r.g6.vc?.code === 'GS-G6' && r.g6.dep?.id === 'glass' && r.g6.dep?.name === 'Glaspfand', JSON.stringify(r.g6));
      { const imp = r.g6Schlank ? require('../cores/sales-import-core/sales-import-core.js').transaction(r.g6Schlank) : null, g = imp ? imp.items.map((i) => !!i.gutschein) : null;
        pr(`${seite}: G6 Import-Kern erkennt die Gutscheinzeile im gekürzten Bon`, Array.isArray(g) && g[1] === true && g[0] === false, JSON.stringify(g)); }
      pr(`${seite}: G7 vor Storno: 1 Personal, 1 Helfer, Rabatt gewährt`, r.g7Mit && r.g7Mit.staff === 1 && r.g7Mit.helfer === 1 && r.g7Mit.rabatt !== '0,00 €', JSON.stringify(r.g7Mit));
      pr(`${seite}: G7 nach Storno: Personal und Helfer 0 (Anzahl und Summe), Gruppe Aufbau 0, Rabatt wie vorher`, r.g7Nach && r.g7Nach.staff === 0 && r.g7Nach.staffTotal === 0 && r.g7Nach.helfer === 0 && r.g7Nach.helferTotal === 0 && r.g7Nach.aufbau === 0 && r.g7Nach.ohneGruppe === undefined && r.g7Nach.rabatt === r.g7Nach.rabatt0, JSON.stringify(r.g7Nach));
      pr(`${seite}: G8 Speichern des Gegenbons schlägt fehl: Storno abgelehnt, keine Gegenbuchung`, !!r.g8Fehler && r.g8Gegenbon === 0 && r.g8Trinkgeld === 0, JSON.stringify({ f: r.g8Fehler, g: r.g8Gegenbon, t: r.g8Trinkgeld }));
      pr(`${seite}: G8 Doppeltipp: genau ein Gegenbon`, r.g8Gegenbons === 1 && r.g8Doppel.filter((x) => x === 'fulfilled').length === 1, JSON.stringify({ d: r.g8Doppel, n: r.g8Gegenbons }));
      pr(`${seite}: keine Ablauffehler im Test`, !r.fehler.length, r.fehler.join(' | '));
      pr(`${seite}: keine JS-Fehler`, !ohneLaerm(js).length, ohneLaerm(js).join(' | ').slice(0, 300));
      await ctx.close();
    }

    // PC-Manager
    for (const seite of ['pc-manager']) {
      console.log(`— ${seite} —`);
      const ctx = await ohneUebungszwang(b.newContext({ serviceWorkers: 'block', viewport: { width: 1400, height: 900 }, timezoneId: 'Europe/Berlin' }));
      await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
      await ctx.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await ctx.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
      await p.clock.setFixedTime(new Date('2026-12-20T15:30:00+01:00'));
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(3000);
      const r = await p.evaluate(async () => {
        const out = { fehler: [] }; window.alert = () => {};
        const warte = (ms) => new Promise((x) => setTimeout(x, ms));
        const schritt = async (name, fn) => { try { await fn(); } catch (e) { out.fehler.push(name + ': ' + e.message); } };
        ['rRegister', 'rFrom', 'rTo', 'rOperator', 'rGroup', 'rPayment'].forEach((id) => { if (el(id)) el(id).value = ''; });
        const S = window.KCSalesImportCore, t = (o) => S.transaction({ registerId: 'KASSE-01', registerName: 'Kasse 1', time: '2026-12-20T14:00:00.000Z', method: 'cash', betraege: true, ...o });
        // G5 .kcpos-Datei
        await schritt('kcpos', async () => {
          let datei = null; encryptObject = async (obj) => ({ klar: obj }); download = (name, text) => { datei = JSON.parse(text).klar; };
          managerUnlocked = true; el('configPassword').value = 'test'; if (el('configRegister') && !el('configRegister').value && el('configRegister').options.length) el('configRegister').selectedIndex = 0;
          // Artikel, dessen Pfand nur über die Pfandgruppe kommt (keine eigenen Pfandteile)
          depositGroups.push({ id: 'G5-GLAS', name: 'Glas', amount: 2 });
          articles.push({ id: 'g5art', name: 'G5 Becher', category: 'Getränke', price: 3, active: true, depositGroupIds: ['G5-GLAS'], depositComponents: [] });
          const mitGruppe = articles.find((a) => a.id === 'g5art');
          out.g5Artikel = mitGruppe ? mitGruppe.id : null;
          await el('createConfig').onclick(); await warte(300);
          const x = datei && mitGruppe ? datei.articles.find((a) => a.id === mitGruppe.id) : null;
          out.g5Pfand = x ? (x.depositComponents || []).reduce((s, k) => s + Number(k.price || 0), 0) : null;
          out.g5Erwartet = mitGruppe ? (kassenArtikel([mitGruppe])[0].depositComponents || []).reduce((s, k) => s + Number(k.price || 0), 0) : null;
        });
        // G10 Jetzt holen ergänzt originalType
        await schritt('g10', async () => {
          const pers = t({ transactionId: 'G10-P', bon: '000010', type: 'personal', method: 'internal-personal', total: 3.5, items: [{ id: 'grot', name: 'Glühwein rot', qty: 1, price: 3.5, lineTotal: 3.5 }] });
          const alt = t({ transactionId: 'G10-S', bon: '000011', type: 'reversal', method: 'internal-personal', total: -3.5, items: [{ id: 'grot', name: 'Glühwein rot', qty: -1, price: 3.5, lineTotal: -3.5 }] });
          delete alt.originalType; sales = [pers, alt];
          const roh = { transactionId: 'G10-S', bon: '000011', time: '2026-12-20T14:00:00.000Z', registerId: 'KASSE-01', registerName: 'Kasse 1', type: 'reversal', originalType: 'personal', originalTransactionId: 'G10-P', method: 'internal-personal', total: -3.5, due: -3.5, items: [{ id: 'grot', name: 'Glühwein rot', qty: -1, price: 3.5, lineTotal: -3.5 }] };
          const e = window.KCManagerVerkaeufe.uebernehmen([roh], '2026-12-01');
          out.g10 = { ergaenzt: e.ergaenzt, typ: (sales.find((x) => x.transactionId === 'G10-S') || {}).originalType, anzahl: sales.length };
        });
        // G11b Analyse-Tabelle = Betrag laut Kasse
        await schritt('g11b', async () => {
          const gw = { id: 'grot', name: 'Glühwein rot', category: 'Getränke', price: 3.5, qty: 1, deposits: [{ id: 'glass', name: 'Glaspfand', price: 2 }], lineTotal: 5.5 };
          const liste = [t({ transactionId: 'G11B', bon: '000020', type: 'sale', total: 5.5, due: 5.5, items: [gw] })];
          localStorage.setItem('kcm_sales', S.stringifyStorage ? S.stringifyStorage(liste) : JSON.stringify(liste));
          window.KCManagerSalesInventoryDashboard.renderAnalysis(); await warte(100);
          const zeilen = [...document.querySelectorAll('#kcAnaTable tr')].map((tr) => tr.lastElementChild?.textContent.replace(/\s/g, ' ').trim());
          out.g11b = { zeilen, kachel: el('kcAnaRevenue')?.textContent.replace(/\s/g, ' ').trim() };
        });
        // G11c/d Abschlüsse und Zählungen
        await schritt('g11cd', async () => {
          const tag = '2026-12-19', zeit = (h) => `${tag}T${h}:00:00.000Z`;
          const ab = (id, kasse, h, soll) => ({ format: 'KC_CASH_CLOSING', version: 4, closingId: id, registerId: kasse, registerName: kasse, businessDate: tag, createdAt: zeit(h), time: zeit(h), expectedCash: soll });
          closings = [ab('C1', 'KASSE-01', '16', 100), ab('C2', 'KASSE-01', '18', 50)];
          cashCounts = [{ countId: 'Z1', registerId: 'KASSE-01', businessDate: tag, time: zeit('19'), total: 50, scope: 'single' }];
          out.g11c = closingRows().map((x) => [x.closing.closingId, x.diff, !!x.mehrdeutig]);
          renderClosings(); out.g11cText = el('closingBody').textContent.replace(/\s+/g, ' ');
          // Kassette KASSE-02 + KASSE-03, danach neuere Einzelzählung für KASSE-03 (zuletzt gelistet)
          closings = [ab('K2', 'KASSE-02', '16', 100), ab('K3', 'KASSE-03', '17', 80)];
          cashCounts = [{ countId: 'KZ', scope: 'combined', registers: ['KASSE-02', 'KASSE-03'], businessDate: tag, time: zeit('19'), total: 180 }, { countId: 'EZ', registerId: 'KASSE-03', businessDate: tag, time: zeit('20'), total: 80, scope: 'single' }];
          const rows = closingRows(); out.g11d = rows.map((x) => [x.closing.closingId, !!x.kassette, x.kassette ? [x.kassette.erste, x.kassette.letzte] : null]);
          renderClosings(); out.g11dText = el('closingBody').textContent.replace(/\s+/g, ' ');
          closings = []; cashCounts = [];
        });
        // G11e MwSt mit Bediener-Filter
        await schritt('g11e', async () => {
          const gw = (op, id) => t({ transactionId: id, bon: id, operator: op, type: 'sale', total: 5.5, due: 5.5, items: [{ id: 'grot', name: 'Glühwein rot', qty: 1, price: 5.5, betrag: 5.5, taxRate: 19, lineTotal: 5.5 }] });
          sales = [gw('Anna', 'E1'), gw('Bernd', 'E2')];
          el('rOperator').value = 'ann'; window.KCMwstManager.zeichneAuswertung();
          out.g11e = [...document.querySelectorAll('#kcMwstAuswertung tbody tr')].map((tr) => tr.textContent.replace(/\s+/g, ' ').trim()).join(' / ');
          out.g11eHinweis = (document.querySelector('#kcMwstAuswertung .kc-mwst-hinweis')?.textContent || '');
          el('rOperator').value = '';
        });
        return out;
      });
      pr(`${seite}: G5 .kcpos-Datei: Artikel mit Pfandgruppe trägt das Pfand (wie Push)`, r.g5Artikel && r.g5Pfand > 0 && r.g5Pfand === r.g5Erwartet, JSON.stringify({ a: r.g5Artikel, pfand: r.g5Pfand, soll: r.g5Erwartet }));
      pr(`${seite}: G10 Jetzt holen ergänzt originalType (nicht doppelt)`, r.g10 && r.g10.typ === 'personal' && r.g10.ergaenzt === 1 && r.g10.anzahl === 2, JSON.stringify(r.g10));
      pr(`${seite}: G11b Analyse-Tabelle zeigt den Betrag laut Kasse (5,50 mit Pfand) wie die Kachel`, r.g11b && r.g11b.zeilen.some((z) => /^5,50/.test(z || '')) && /^5,50/.test(r.g11b.kachel || ''), JSON.stringify(r.g11b));
      pr(`${seite}: G11c eine Zählung, zwei Abschlüsse derselben Kasse: kein Vergleich, kein „Stimmt“`, r.g11c && r.g11c.every((x) => x[1] === null && x[2]) && /mehrere Abschlüsse an diesem Tag – kein Vergleich/.test(r.g11cText) && !/Stimmt/.test(r.g11cText), JSON.stringify(r.g11c));
      pr(`${seite}: G11d Kasse durch Einzelzählung ersetzt: Zeile „Kassette gemeinsam“ bleibt`, /Kassette gemeinsam · /.test(r.g11dText || ''), JSON.stringify(r.g11d));
      pr(`${seite}: G11e MwSt-Auswertung beachtet den Bediener-Filter (nur Anna: 5,50)`, /5,50/.test(r.g11e || '') && !/11,00/.test(r.g11e || '') && /Bediener werden berücksichtigt/.test(r.g11eHinweis || ''), r.g11e);
      pr(`${seite}: keine Ablauffehler im Test`, !r.fehler.length, r.fehler.join(' | '));
      pr(`${seite}: keine JS-Fehler`, !ohneLaerm(js).length, ohneLaerm(js).join(' | ').slice(0, 300));
      await ctx.close();
    }
  } finally { await b.close(); server.close(); }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
