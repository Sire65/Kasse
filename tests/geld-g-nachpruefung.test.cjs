/* r142 (21.12.2026) – Nachprüfung von Paket G (PR #241). Aufruf: node tests/geld-g-nachpruefung.test.cjs
   Prüft (ohne die Korrekturen jeweils rot):
   N1  Storno mit wartendem Nachtrag-Schritt des Bons (Gutschein-Abzug, Kontobelastung): erst nachtragen, sonst gesperrt;
       nichts kommt nach dem Storno noch durch
   N2  gutschreibenFuerBon vergleicht die Kasse: gleiche Bonnummer auf zwei Kassen → keine doppelte Gutschrift
   N3  MwSt-Auswertung folgt dem Bediener-Feld (Tippen) und zeigt die aktiven Filter
   N4  Verkaufstafel: siehe tests/manager-verkaufstafel.test.cjs (alte gekürzte Bons wieder mit Hinweis), hier die Kennung
       kcSchlank 2 am gekürzten Bon
   N5  Storno in einem zweiten Fenster derselben Kasse gesperrt
   N6  harte 8-KB-Grenze: gekürzter Bon über 7,8 KB wird nicht gesendet, sondern sichtbar gemeldet
   N7  mehrere Abschlüsse einer Kasse am Tag stehen unter „offene Abschlüsse“
   N8  Personal-Storno zählt bei der Person des Originals
   N9  Export-Kern: Abschluss ohne Geschäftstag nach deutschem Kalendertag
   N10 Storno: was während des Speicherns in den Umsatzspeicher kam, bleibt erhalten */
'use strict';
const { ohneUebungszwang } = require('./hilfe-kasse-browser.cjs');   // r167: Schulungskasse bucht sonst nur Übungsbons
const fs = require('fs'), path = require('path'), http = require('http'), vm = require('vm');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');
const GRENZE = setTimeout(() => { console.log('FEHLER  Zeitlimit (8 min) überschritten'); process.exit(1); }, 8 * 60 * 1000); GRENZE.unref();

console.log('— Kerne ohne Bildschirm —');
{
  // N9 Abschluss ohne Geschäftstag, erstellt 31.12. 23:30 UTC = 01.01. 00:30 deutscher Zeit → nicht im Zeitraum bis 31.12.
  const K = require('../cores/dsfinvk-export-core/dsfinvk-export-core.js'), V = require('../cores/dsfinvk-export-core/dsfinvk-vorgabe-2-4.js'), F = require('./fixtures/dsfinvk-beispiel.js');
  const basis = { vorgabe: V, bons: F.BONS, trinkgeld: F.TRINKGELD, entnahmen: F.ENTNAHMEN, abschluesse: F.ABSCHLUESSE, artikel: F.ARTIKEL, unternehmen: F.UNTERNEHMEN, von: F.VON, bis: F.BIS, jetzt: F.JETZT, quelle: 'Test' };
  const ohne = K.baue(basis).bericht.zahlen.abschluesse;
  const neujahr = { ...F.ABSCHLUESSE[0], closingId: 'N9', registerId: 'KASSE-03', registerName: 'Kasse 3', createdAt: '2026-12-31T23:30:00.000Z', periodStart: '2026-12-31T08:00:00.000Z', periodEnd: '2026-12-31T23:30:00.000Z' };
  delete neujahr.businessDate;
  const mit = K.baue({ ...basis, abschluesse: [...F.ABSCHLUESSE, neujahr] }).bericht.zahlen.abschluesse;
  pr('N9 Abschluss ohne Geschäftstag am 01.01. 00:30 (deutsche Zeit) gehört nicht in den Zeitraum bis 31.12.', mit === ohne, `ohne ${ohne}, mit ${mit}`);
  pr('N9 Export-Kern 1.5.1, Schulung byte-gleich', K.VERSION === '1.5.1' && lies('schulung/cores/dsfinvk-export-core/dsfinvk-export-core.js') === lies('cores/dsfinvk-export-core/dsfinvk-export-core.js'), K.VERSION);

  // N8 Personal-Storno durch Ben zählt bei Anna (Original)
  const kontext = { console, Map, Set, Math, Number, String, Object, Array, JSON, Date };
  kontext.window = kontext; kontext.globalThis = kontext;
  kontext.document = { getElementById: () => null, addEventListener: () => {} };
  vm.createContext(kontext);
  const orig = { transactionId: 'P1', registerId: 'KASSE-01', time: '2026-12-20T12:00:00.000Z', type: 'personal', operator: 'Anna', total: 3.5, items: [{ id: 'grot', name: 'Glühwein rot', qty: 1, price: 3.5 }] };
  const storno = { transactionId: 'P2', registerId: 'KASSE-01', time: '2026-12-20T12:05:00.000Z', type: 'reversal', originalType: 'personal', originalTransactionId: 'P1', operator: 'Ben', total: -3.5, items: [{ id: 'grot', name: 'Glühwein rot', qty: -1, price: 3.5 }] };
  vm.runInContext('var sales = ' + JSON.stringify([orig, storno]) + '; var managerTips = []; var cashWithdrawals = [];', kontext);
  vm.runInContext(lies('pc-manager/kc-sonderbuchungen.js'), kontext);
  const S = kontext.KCSonderbuchungen;
  try {
    const d = S.daten(), g = S.gruppiere(d.personal, S.personVon || ((t) => t.operator || 'Team'));
    pr('N8 Personal-Storno zählt bei Anna (eine Zeile, 0 Vorgänge, 0 €), keine Zeile für Ben', g.length === 1 && g[0].name === 'Anna' && g[0].vorgaenge === 0 && g[0].wert === 0, JSON.stringify(g.map((x) => [x.name, x.vorgaenge, x.wert])));
    pr('N8 Anzeige nutzt dieselbe Zuordnung', /gruppiere\(d\.personal, personVon\)/.test(lies('pc-manager/kc-sonderbuchungen.js')));
  } catch (e) { pr('N8 Sonderbuchungen auswertbar', false, e.message); }
  pr('N8 Sonderbuchungen 1.0.7, Schulung gleich, eingebunden', S.VERSION === '1.0.7' && lies('schulung/pc-manager/kc-sonderbuchungen.js') === lies('pc-manager/kc-sonderbuchungen.js')
    && ['pc-manager', 'schulung/pc-manager'].every((x) => lies(x + '/index.html').includes('kc-sonderbuchungen.js?build=1.0.7')));
  pr('N3 MwSt-Manager 1.0.3, Schulung gleich, eingebunden', lies('pc-manager/kc-mwst-manager.js').includes("const VERSION = '1.0.3'") && lies('schulung/pc-manager/kc-mwst-manager.js') === lies('pc-manager/kc-mwst-manager.js')
    && ['pc-manager', 'schulung/pc-manager'].every((x) => lies(x + '/index.html').includes('kc-mwst-manager.js?build=1.0.3')));
  pr('Schulung: kc-gutschein.js gleich', lies('schulung/pos/kc-gutschein.js') === lies('pos/kc-gutschein.js'));
  const yml = lies('.github/workflows/kassen-marktbetrieb.yml'), listen = yml.split('\n').filter((z) => /^\s+paths: \[/.test(z));
  pr('dieser Test in beiden paths-Listen und in der Laufliste', listen.length === 2 && listen.every((z) => z.includes("'tests/geld-g-nachpruefung.test.cjs'")) && yml.includes('node tests/geld-g-nachpruefung.test.cjs'));
}

let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); console.log(`\n${n - f}/${n} Prüfungen bestanden`); process.exit(f ? 1 : 0); }
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const ohneLaerm = (js) => js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR|4739|supabase|aborted/i.test(x));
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
      await p.clock.setFixedTime(new Date('2026-12-21T15:30:00+01:00'));
      await p.addInitScript(VOLL_SKRIPT);
      await p.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
      await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(800);
      await p.evaluate(() => {
        window.__hinweise = []; const alt = setSystemHint; setSystemHint = function (t, k) { window.__hinweise.push(`${k || 'ok'}:${t}`); return alt.apply(this, arguments); };
        state.master.trainingMode = false; saveMaster();
      });

      const r = await p.evaluate(async () => {
        const warte = (ms) => new Promise((x) => setTimeout(x, ms));
        const zu = () => document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
        const P = (id) => PRODUCTS.find((x) => x.id === id), out = { fehler: [] }, K = window.KCGutschein;
        const wagen = (ids, menge = 1) => { state.cart = []; resetDiscount(); state.given = 0; ids.forEach((id) => { for (let i = 0; i < menge; i++) addConfiguredProduct(P(id), null); }); renderCart(); };
        const schritt = async (name, fn) => { try { await fn(); } catch (e) { out.fehler.push(name + ': ' + e.message); } zu(); };
        const gs = (code) => (JSON.parse(localStorage.getItem('kc_vouchers_v1') || '[]').find((g) => g.code === code) || {});
        const gegenbons = (tx) => readTransactions().filter((t) => t.type === 'reversal' && t.originalTransactionId === tx).length;
        const original = (tx) => readTransactions().find((t) => t.transactionId === tx);

        // N1a Gutschein-Abzug wartet (Speicher voll), Storno während der Speicher noch voll ist: gesperrt, nichts gebucht
        await schritt('n1a', async () => {
          const C = K.ausstellen(20);
          wagen(['grot'], 6); kcGutscheinAnrechnen(C.code, 20); state.given = 20;
          window.__vollSetzen({ schluessel: ['kc_vouchers_v1'] });
          const bon = await completeSale('cash', { silent: true }); zu();
          kcNachtragVersuchen();   // die 20-s-Wiederholung läuft, Speicher noch voll: der Schritt muss dem Bon zugeordnet bleiben
          let fehler = null; try { await reverseCompletedTransaction(original(bon.transactionId), 'N1a gesperrt'); } catch (e) { fehler = e.message; }
          out.n1aGesperrt = { fehler, gegenbons: gegenbons(bon.transactionId) };
          // Platz wieder frei, aber der 20-s-Nachtrag ist noch nicht gelaufen: der Storno trägt erst nach, dann storniert er
          window.__vollSetzen(null);
          let fehler2 = null; try { await reverseCompletedTransaction(original(bon.transactionId), 'N1a'); } catch (e) { fehler2 = e.message; }
          kcNachtragVersuchen(); kcNachtragVersuchen();
          out.n1a = { fehler: fehler2, gegenbons: gegenbons(bon.transactionId), saldo: gs(C.code).balance, einloesungen: (gs(C.code).redemptions || []).map((x) => x.amount) };
        });
        // N1b Kontobelastung wartet (Speicher voll), danach Storno: die Kontobuchung ist am Ende storniert, nicht offen
        await schritt('n1b', async () => {
          const konto = kcAccounts().filter(kcAccountValid)[0]; if (!konto) throw new Error('kein Konto');
          kcSelectedAccountId = konto.id;
          wagen(['grot']); window.__vollSetzen({ schluessel: [KC_ACCOUNT_EVENTS_KEY] });
          const vorher = new Set(readTransactions().map((t) => t.transactionId));
          await kcPostAccount(); zu();
          const bon = readTransactions().find((t) => !vorher.has(t.transactionId));
          window.__vollSetzen(null);
          let fehler = null; try { await reverseCompletedTransaction(original(bon.transactionId), 'N1b'); } catch (e) { fehler = e.message; }
          kcNachtragVersuchen(); kcNachtragVersuchen();
          out.n1b = { fehler, gegenbons: gegenbons(bon.transactionId), status: kcEvents().filter((e) => e.transactionId === bon.transactionId).map((e) => e.status) };
        });
        // N2 gleiche Bonnummer auf zwei Kassen
        await schritt('n2', async () => {
          const A = K.ausstellen(30);
          K.einloesen(A.code, 5, { bon: '000777', id: 'N2-HIER' });
          const liste = JSON.parse(localStorage.getItem('kc_vouchers_v1'));
          liste.find((g) => g.code === A.code).redemptions.push({ id: 'N2-FREMD', at: new Date().toISOString(), amount: 7, registerId: 'KASSE-99', bon: '000777' });
          liste.find((g) => g.code === A.code).balance = 18; localStorage.setItem('kc_vouchers_v1', JSON.stringify(liste));
          const e = K.gutschreibenFuerBon('000777', { bon: '000900', id: 'N2-STORNO', registerId: state.master.registerId });
          out.n2 = { anzahl: e.length, saldo: gs(A.code).balance };
        });
        // N4 Kennung am gekürzten Bon
        await schritt('n4', async () => { out.n4 = kcSchlankerBon({ transactionId: 'N4', bon: '1', items: [{ id: 'grot', name: 'Glühwein rot', qty: 1, price: 3.5 }] }).kcSchlank; });
        // N5 zweites Fenster
        await schritt('n5', async () => {
          wagen(['grot']); state.given = 20; const bon = await completeSale('cash', { silent: true }); zu();
          const desc = Object.getOwnPropertyDescriptor(window, 'KCKasseFenster');
          Object.defineProperty(window, 'KCKasseFenster', { value: { gesperrt: () => true }, configurable: true, writable: true });
          let fehler = null; try { await reverseCompletedTransaction(original(bon.transactionId), 'N5'); } catch (e) { fehler = e.message; }
          if (desc) Object.defineProperty(window, 'KCKasseFenster', desc); else delete window.KCKasseFenster;
          out.n5 = { fehler, gegenbons: gegenbons(bon.transactionId) };
        });
        // N6 harte Grenze
        await schritt('n6', async () => {
          const gesendet = []; const S = window.KCSyncLiveEvent, alt = S.recordReliable;
          S.recordReliable = (typ, p) => { gesendet.push(JSON.stringify(p).length); return Promise.resolve(); };
          const zeile = (k, lang) => ({ id: 'art-' + k, name: ('Sehr langer Artikelname ' + k + ' ').repeat(lang), qty: 1, price: 1, lineTotal: 1, taxRate: 19, category: 'Getränke' });
          const bon = (anzahl, lang) => ({ transactionId: 'N6-' + anzahl, bon: 'N6', type: 'sale', method: 'cash', due: anzahl, items: Array.from({ length: anzahl }, (_, k) => zeile(k, lang)) });
          window.__hinweise = [];
          kcSicherMelden(bon(60, 6));   // passt nach dem Kürzen der Texte
          kcSicherMelden(bon(400, 1));  // passt auch gekürzt nicht
          S.recordReliable = alt;
          out.n6 = { gesendet, hinweis: window.__hinweise.filter((h) => /zu groß für die Meldung/.test(h)).length };
        });
        // N10 Nachladen während des Speicherns: der dazugekommene Bon bleibt
        await schritt('n10', async () => {
          wagen(['grot']); state.given = 20; const bon = await completeSale('cash', { silent: true }); zu();
          const St = window.KCTransactionStore, alt = St.replaceAll;
          const fremd = { ...cloneData(original(bon.transactionId)), transactionId: 'N10-DAZU', bon: 'N10', bonNumber: 'N10', recordHash: 'n10' };
          St.replaceAll = async (...a) => { _txCache = [..._txCache, fremd]; St.replaceAll = alt; return alt.apply(St, a); };
          let fehler = null; try { await reverseCompletedTransaction(original(bon.transactionId), 'N10'); } catch (e) { fehler = e.message; }
          St.replaceAll = alt; await warte(300);
          const dauerhaft = await St.getAll(St.STORE_SALES).catch(() => null);
          out.n10 = { fehler, dazu: readTransactions().some((t) => t.transactionId === 'N10-DAZU'), gegenbons: gegenbons(bon.transactionId),
            dauerhaft: Array.isArray(dauerhaft) ? dauerhaft.some((t) => t.transactionId === 'N10-DAZU') : null };
        });
        return out;
      });
      pr(`${seite}: N1 Storno, solange der Gutschein-Abzug nicht gespeichert ist (auch nach einer Wiederholung): gesperrt, kein Gegenbon`, /noch nicht alles gespeichert/.test(r.n1aGesperrt?.fehler || '') && r.n1aGesperrt.gegenbons === 0, JSON.stringify(r.n1aGesperrt));
      pr(`${seite}: N1 Storno nach freiem Platz: Abzug zuerst nachgetragen, Gutschein danach wieder 20,00, kein später Abzug`, r.n1a && !r.n1a.fehler && r.n1a.gegenbons === 1 && r.n1a.saldo === 20, JSON.stringify(r.n1a));
      pr(`${seite}: N1 Kontobelastung wartet: nach Storno ist die Kontobuchung storniert (nicht offen)`, r.n1b && !r.n1b.fehler && r.n1b.gegenbons === 1 && r.n1b.status.length === 1 && r.n1b.status[0] === 'void', JSON.stringify(r.n1b));
      pr(`${seite}: N2 gleiche Bonnummer auf fremder Kasse: nur die eigene Einlösung (5,00) gutgeschrieben`, r.n2 && r.n2.anzahl === 1 && r.n2.saldo === 23, JSON.stringify(r.n2));
      pr(`${seite}: N4 gekürzter Bon trägt kcSchlank 2`, r.n4 === 2, JSON.stringify(r.n4));
      pr(`${seite}: N5 Storno im zweiten Fenster: gesperrt, kein Gegenbon`, /anderen Fenster/.test(r.n5?.fehler || '') && r.n5.gegenbons === 0, JSON.stringify(r.n5));
      pr(`${seite}: N6 gekürzter Bon nie über 7,8 KB gesendet; zu großer sichtbar gemeldet`, r.n6 && r.n6.gesendet.length === 1 && r.n6.gesendet[0] <= 7800 && r.n6.hinweis === 1, JSON.stringify(r.n6));
      pr(`${seite}: N10 Storno: während des Speicherns dazugekommener Bon bleibt (Anzeige und dauerhaft)`, r.n10 && !r.n10.fehler && r.n10.dazu && r.n10.gegenbons === 1 && r.n10.dauerhaft === true, JSON.stringify(r.n10));
      pr(`${seite}: keine Ablauffehler im Test`, !r.fehler.length, r.fehler.join(' | '));
      pr(`${seite}: keine JS-Fehler`, !ohneLaerm(js).length, ohneLaerm(js).join(' | ').slice(0, 300));
      await ctx.close();
    }

    for (const seite of ['pc-manager', 'schulung/pc-manager']) {
      console.log(`— ${seite} —`);
      const ctx = await ohneUebungszwang(b.newContext({ serviceWorkers: 'block', viewport: { width: 1400, height: 900 }, timezoneId: 'Europe/Berlin' }));
      await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
      await ctx.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await ctx.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
      await p.clock.setFixedTime(new Date('2026-12-21T15:30:00+01:00'));
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(3000);
      const r = await p.evaluate(async () => {
        const out = { fehler: [] }; window.alert = () => {};
        const warte = (ms) => new Promise((x) => setTimeout(x, ms));
        const schritt = async (name, fn) => { try { await fn(); } catch (e) { out.fehler.push(name + ': ' + e.message); } };
        ['rRegister', 'rFrom', 'rTo', 'rOperator', 'rGroup', 'rPayment'].forEach((id) => { if (el(id)) el(id).value = ''; });
        const S = window.KCSalesImportCore, t = (o) => S.transaction({ registerId: 'KASSE-01', registerName: 'Kasse 1', time: '2026-12-20T14:00:00.000Z', method: 'cash', betraege: true, ...o });
        const mwst = () => [...document.querySelectorAll('#kcMwstAuswertung tbody tr')].map((tr) => tr.textContent.replace(/\s+/g, ' ').trim()).join(' / ');
        // N3 Bediener tippen → MwSt-Auswertung folgt; Filter sichtbar
        await schritt('n3', async () => {
          const gw = (op, id) => t({ transactionId: id, bon: id, operator: op, type: 'sale', total: 5.5, due: 5.5, items: [{ id: 'grot', name: 'Glühwein rot', qty: 1, price: 5.5, betrag: 5.5, taxRate: 19, lineTotal: 5.5 }] });
          sales = [gw('Anna', 'E1'), gw('Bernd', 'E2')];
          window.KCMwstManager.zeichneAuswertung(); out.n3Alle = mwst(); out.n3FilterAlle = el('kcMwstFilter')?.textContent || '';
          el('rOperator').value = 'ann'; el('rOperator').dispatchEvent(new Event('input')); await warte(50);
          out.n3Anna = mwst(); out.n3Filter = el('kcMwstFilter')?.textContent || '';
          el('rOperator').value = ''; el('rOperator').dispatchEvent(new Event('input'));
        });
        // N7 zwei Abschlüsse einer Kasse am Tag, eine Zählung → unter „offene Abschlüsse“
        await schritt('n7', async () => {
          const tag = '2026-12-19', zeit = (h) => `${tag}T${h}:00:00.000Z`;
          const ab = (id, h, soll) => ({ format: 'KC_CASH_CLOSING', version: 4, closingId: id, registerId: 'KASSE-01', registerName: 'KASSE-01', businessDate: tag, createdAt: zeit(h), time: zeit(h), expectedCash: soll });
          closings = [ab('C1', '16', 100), ab('C2', '18', 50)];
          cashCounts = [{ countId: 'Z1', registerId: 'KASSE-01', businessDate: tag, time: zeit('19'), total: 50, scope: 'single' }];
          renderClosings(); out.n7 = el('closingPairs').textContent.replace(/\s+/g, ' ');
          closings = []; cashCounts = [];
        });
        return out;
      });
      pr(`${seite}: N3 Bediener tippen: MwSt-Auswertung folgt (alle 11,00 → Anna 5,50)`, /11,00/.test(r.n3Alle || '') && /5,50/.test(r.n3Anna || '') && !/11,00/.test(r.n3Anna || ''), JSON.stringify([r.n3Alle, r.n3Anna]));
      pr(`${seite}: N3 aktive Filter sichtbar`, /Keine Filter/.test(r.n3FilterAlle || '') && /Aktive Filter:.*Bediener enthält „ann“/.test(r.n3Filter || ''), JSON.stringify([r.n3FilterAlle, r.n3Filter]));
      pr(`${seite}: N7 mehrdeutiger Abschluss steht unter „offene Abschlüsse“`, /mehrere Abschlüsse dieser Kasse am 2026-12-19/.test(r.n7 || ''), (r.n7 || '').slice(0, 200));
      pr(`${seite}: keine Ablauffehler im Test`, !r.fehler.length, r.fehler.join(' | '));
      pr(`${seite}: keine JS-Fehler`, !ohneLaerm(js).length, ohneLaerm(js).join(' | ').slice(0, 300));
      await ctx.close();
    }
  } finally { await b.close(); server.close(); }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
