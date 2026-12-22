/* r137 (20.12.2026) – dritte Prüfung, Paket B „Rechnen und MwSt“. Aufruf: node tests/rechnen-mwst-b.test.cjs
   Prüft (ohne die Korrekturen jeweils rot):
   1 KC-MWST-STORNO-INTERN      Storno eines Personal-/Helferbons mindert die MwSt nicht (Kern, X-Bericht, Bon ohne MwSt-Block)
   2 KC-DIVERS-SATZ-AN-KASSE    „Steuersatz für Divers“ aus der Bonvorlage des PC-Managers kommt an der Kasse an
   3 KC-KEIN-STILLES-19         Artikel ohne Steuersatz: kein still vorausgewählter Satz (Kasse und PC-Manager), Speichern verlangt eine Wahl
   4 KC-DSFINVK-TRINKGELD       Trinkgeld im Finanzamt-Export ist kein „Steuersatz unbekannt“
   5 KC-PFAND-STORNO            Storno einer Pfandrückgabe: X-Bericht zählt zurück, Export führt sie als PfandRueckzahlung
   6 KC-XBERICHT-REKLAMATION    Reklamation über den Warenkorb, Ersatz und „ohne Erstattung“ im X-Bericht, Storno zieht ab
   7 KC-KASSE-TAGESGRENZE       zwischen 0 und 1 Uhr: Verkaufszeiten, Datum der Umsatzliste und „Abschluss heute“ nach deutschem Tag */
'use strict';
const { ohneUebungszwang } = require('./hilfe-kasse-browser.cjs');   // r167: Schulungskasse bucht sonst nur Übungsbons
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');
const M = require('../cores/mwst-core/mwst-core.js');
const K = require('../cores/dsfinvk-export-core/dsfinvk-export-core.js'), V = require('../cores/dsfinvk-export-core/dsfinvk-vorgabe-2-4.js');
const F = require('./fixtures/dsfinvk-beispiel.js');
const c = (x) => Math.round(Number(x || 0) * 100);

console.log('— Kerne —');
{
  const verkauf = { transactionId: 'v1', type: 'sale', method: 'cash', due: 3.5, items: [{ id: 'grot', qty: 1, price: 3.5, lineTotal: 3.5, taxRate: 19 }] };
  const personal = { transactionId: 'p1', type: 'personal', method: 'internal-personal', due: 3.5, items: [{ id: 'grot', qty: 1, price: 3.5, lineTotal: 3.5, taxRate: 19 }] };
  const stornoP = { transactionId: 'p1s', type: 'reversal', originalType: 'personal', method: 'internal-personal', due: -3.5, items: [{ id: 'grot', qty: -1, price: 3.5, lineTotal: -3.5, taxRate: 19 }] };
  const stornoH = { ...stornoP, transactionId: 'h1s', originalType: 'helfer', method: 'internal-helfer' };
  const m = M.bons([verkauf, personal, stornoP, stornoH]);
  pr('MwSt-Kern 1.0.1: Storno von Personal-/Helferbon zählt nicht (nur der Verkauf: 3,50 € zu 19 %)', M.VERSION === '1.0.1' && m.bons === 1 && c(m.brutto) === 350 && c(m.steuer) === 56, JSON.stringify({ v: M.VERSION, bons: m.bons, brutto: m.brutto, steuer: m.steuer }));
  pr('MwSt-Kern: istIntern erkennt Personal, Helfer und deren Storno', typeof M.istIntern === 'function' && M.istIntern(personal) && M.istIntern(stornoP) && M.istIntern(stornoH) && !M.istIntern(verkauf));
  pr('Schulung hat denselben MwSt-Kern', lies('schulung/cores/mwst-core/mwst-core.js') === lies('cores/mwst-core/mwst-core.js'));

  // Finanzamt-Export
  const zeit = (m2) => `2026-12-05T1${m2}:00:00Z`;
  const bon = (id, m2, extra) => ({ transactionId: id, bon: 'KASSE-01-' + id, time: zeit(m2), registerId: 'KASSE-01', recordHash: 'x', depositRule: 'automatic', ...extra });
  const rueck = bon('R1', 1, { type: 'sale', method: 'cash-button-payout', due: -2, items: [{ id: 'glasminus', name: 'Glasrückgabe', category: 'Pfand', qty: 1, price: -2, lineTotal: -2, taxRate: 19 }] });
  const rueckSt = bon('R1S', 2, { type: 'reversal', method: 'cash-button-payout', due: 2, originalTransactionId: 'R1', items: [{ id: 'glasminus', name: 'Glasrückgabe', category: 'Pfand', qty: -1, price: -2, lineTotal: 2, taxRate: 19 }] });
  const pfandPlus = bon('P1', 3, { type: 'sale', method: 'cash', due: 2, items: [{ id: 'zangeplus', name: 'Feuerzangenpfand', category: 'Pfand', qty: 1, price: 2, lineTotal: 2, taxRate: 19 }] });
  const pfandPlusSt = bon('P1S', 4, { type: 'reversal', method: 'cash', due: -2, originalTransactionId: 'P1', items: [{ id: 'zangeplus', name: 'Feuerzangenpfand', category: 'Pfand', qty: -1, price: 2, lineTotal: -2, taxRate: 19 }] });
  const tipp = { id: 'T1', time: zeit(5), registerId: 'KASSE-01', operator: 'Hans', amount: 0.5, source: 'manual' };
  const abschluss = { closingId: 'Z1', registerId: 'KASSE-01', registerName: 'Kasse 1', createdAt: '2026-12-05T20:00:00Z', businessDate: '2026-12-05', transactionCount: 4 };
  const x = K.baue({ vorgabe: V, bons: [rueck, rueckSt, pfandPlus, pfandPlusSt], trinkgeld: [tipp], entnahmen: [], abschluesse: [abschluss], artikel: [], unternehmen: F.UNTERNEHMEN, von: '2026-12-01', bis: '2026-12-31', jetzt: F.JETZT, quelle: 'Paket B' });
  const csv = (name) => { const t = x.dateien.find((d) => d.name === name).text.split('\r\n').filter(Boolean), k = t[0].split(';'); return t.slice(1).map((l) => { const w = l.split(';'); return Object.fromEntries(k.map((h, i) => [h, (w[i] || '').replace(/"/g, '')])); }); };
  const L = csv('lines.csv'), LV = csv('lines_vat.csv');
  const zwei = (v) => (Math.round(Number(String(v || '0').replace(',', '.')) * 100) / 100).toFixed(2).replace('.', ',');
  const gv = (id) => L.filter((z) => z.BON_ID === id).map((z) => `${z.GV_TYP}:${zwei((LV.find((q) => q.BON_ID === id && q.POS_ZEILE === z.POS_ZEILE) || {}).POS_BRUTTO)}`).join(',');
  pr('Export-Kern 1.4.6, Schulung gleich', K.VERSION === '1.4.6' && lies('schulung/cores/dsfinvk-export-core/dsfinvk-export-core.js') === lies('cores/dsfinvk-export-core/dsfinvk-export-core.js'));
  pr('Export: Trinkgeld ist TrinkgeldAN (Schlüssel 5), kein „Steuersatz unbekannt“', gv('T1') === 'TrinkgeldAN:0,50' && !x.bericht.befunde.some((q) => q.code === 'STEUERSATZ-UNBEKANNT') && LV.find((q) => q.BON_ID === 'T1')?.UST_SCHLUESSEL === '5', JSON.stringify(x.bericht.befunde.filter((q) => q.stufe === 'fehler').map((q) => q.code + ':' + (q.anzahl || ''))));
  pr('Export: Pfandrückgabe = PfandRueckzahlung −2,00 · ihr Storno = PfandRueckzahlung +2,00 (nicht „Pfand“)', gv('R1') === 'PfandRueckzahlung:-2,00' && gv('R1S') === 'PfandRueckzahlung:2,00', `${gv('R1')} / ${gv('R1S')}`);
  pr('Export: Pfand-Verkauf = Pfand +2,00 · sein Storno = Pfand −2,00 (nicht „PfandRueckzahlung“)', gv('P1') === 'Pfand:2,00' && gv('P1S') === 'Pfand:-2,00', `${gv('P1')} / ${gv('P1S')}`);
  const bc = csv('businesscases.csv').map((z) => `${z.GV_TYP}:${z.UST_SCHLUESSEL}:${zwei(z.Z_UMS_BRUTTO)}`).sort().join(' ');
  pr('Export: Geschäftsvorfälle des Abschlusses heben sich auf (Pfand 0, PfandRueckzahlung 0, Trinkgeld 0,50)', bc === 'Pfand:1:0,00 PfandRueckzahlung:1:0,00 TrinkgeldAN:5:0,50', bc);
}

console.log('— Weg des Divers-Steuersatzes (Quelltext) —');
for (const d of ['pc-manager', 'schulung/pc-manager']) {
  const app = lies(d + '/app.js'), tc = lies(d + '/time-clock-manager.js'), wg = lies(d + '/kc-cash-measure-central-sync.js');
  pr(`${d}: alle drei Sendewege der Stammdaten nehmen die Bonvorgabe mit`, app.includes('settings: window.KCKassenEinstellungen(settings) }') && tc.includes('global.KCKassenEinstellungen(s)') && wg.includes('global.KCKassenEinstellungen(global.settings||{})'));
}
pr('Kasse und Schulungskasse: Abgleich übernimmt die Bonvorgabe', ['pos', 'schulung/pos'].every((d) => lies(d + '/kc-sync-master-data.js').includes("schluessel === 'bonVorgabe'")));
pr('Manager-Dienst lässt bonVorgabe durch (nicht VERBOTEN)', !/VERBOTEN = new Set\(\[[^\]]*bonVorgabe/.test(lies('markt-kasse-suite/backend-source/manager-companion/index.js')));
pr('Kasse: Tag des Layouts und des Fern-Abschlusses nach deutschem Tag', ['pos', 'schulung/pos'].every((d) => !lies(d + '/kc-layout-neu.js').includes("new Date().toISOString().slice(0, 10)") && !/s\.tx\[s\.tx\.length - 1\]\?\.time : ''\) \|\| ''\)\.slice\(0, 10\)/.test(lies(d + '/kc-abschluss-fern.js'))));

let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); console.log(`\n${n - f}/${n} Prüfungen bestanden`); process.exit(f ? 1 : 0); }
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const ohneLaerm = (js) => js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR|4739|supabase|aborted/i.test(x));

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
  const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
  try {
    for (const seite of ['pos', 'schulung/pos']) {
      console.log(`— ${seite} (Uhr: 20.12.2026, 0:30 Uhr deutscher Zeit) —`);
      const ctx = await ohneUebungszwang(b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, timezoneId: 'Europe/Berlin' }));
      await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
      let stamm = { vorhanden: false };
      await ctx.route(/\/kc-sync-master-data(\?.*)?$/, (q) => q.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(stamm) }));
      await ctx.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await ctx.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
      await p.clock.setFixedTime(new Date('2026-12-20T00:30:00+01:00'));
      await p.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
      await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(800);

      // 2 Divers-Satz vom PC-Manager: Abgleich wie im Betrieb (Antwort des Manager-Dienstes)
      const divers = {};
      const abgleich = async (vorgabe, standNr) => { stamm = { vorhanden: true, stand: 's' + standNr, groups: [], articles: [], settings: { bonVorgabe: vorgabe } }; await p.evaluate(() => window.KCMasterDataSync.aktualisieren()); return p.evaluate(() => ({ gespeichert: (JSON.parse(localStorage.getItem('kc_master_v040') || '{}').receipt || {}).diversSatz, aktiv: (state.master.receipt || {}).diversSatz, satz: kcSteuersatz('divers') })); };
      await p.evaluate(() => { state.master.receipt = { ...(state.master.receipt || {}), diversSatz: '19' }; saveMaster(); });
      divers.leerZuerst = await abgleich({ diversSatz: '' }, 1);
      divers.sieben = await abgleich({ diversSatz: '7' }, 2);
      await p.evaluate(() => { state.master.receipt = { ...(state.master.receipt || {}), diversSatz: '19' }; saveMaster(); });
      divers.ortsBleibt = await abgleich({ diversSatz: '7' }, 3);
      divers.null = await abgleich({ diversSatz: '0' }, 4);
      pr(`${seite}: leerer Divers-Satz beim ersten Empfang löscht den an der Kasse gesetzten nicht`, divers.leerZuerst.gespeichert === '19' && divers.leerZuerst.satz === 19, JSON.stringify(divers.leerZuerst));
      pr(`${seite}: Divers-Satz 7 % aus dem PC-Manager kommt an (gespeichert, aktiv, am Bon)`, divers.sieben.gespeichert === '7' && divers.sieben.aktiv === '7' && divers.sieben.satz === 7, JSON.stringify(divers.sieben));
      pr(`${seite}: an der Kasse geänderter Satz bleibt, solange der PC-Manager nichts ändert`, divers.ortsBleibt.gespeichert === '19' && divers.ortsBleibt.satz === 19, JSON.stringify(divers.ortsBleibt));
      pr(`${seite}: nächste Änderung im PC-Manager (0 %) gilt wieder`, divers.null.gespeichert === '0' && divers.null.satz === 0, JSON.stringify(divers.null));

      const r = await p.evaluate(async () => {
        const warte = (ms) => new Promise((x) => setTimeout(x, ms));
        const zu = () => document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
        zu();
        const P = (id) => PRODUCTS.find((x) => x.id === id), out = { fehler: [] };
        const wagen = (ids) => { state.cart = []; resetDiscount(); state.given = 0; ids.forEach((id) => addConfiguredProduct(P(id), null)); };
        const xb = () => { const a = xBerichtAbschnitte(closingSnapshot()); const z = {}; a.forEach((s) => s.zeilen.forEach((x) => { z[x[0]] = String(x[1]).replace(/\s/g, ' '); })); return z; };
        const mw = () => { const s = xBerichtAbschnitte(closingSnapshot()).find((a) => /Steuersatz/.test(a.titel)); return s ? s.zeilen.map((x) => x.slice(0, 2).join('=')).join(' · ') : ''; };
        const schritt = async (name, fn) => { try { await fn(); } catch (e) { out.fehler.push(name + ': ' + e.message); } zu(); };
        // 1 Storno von Personal-/Helferbons
        await schritt('mwst', async () => {
          wagen(['grot']); state.given = 10; await completeSale('cash', { silent: true });
          out.mwstVorher = mw();
          wagen(['grot']); internPfandEntfernen(); const pers = await completeSale('internal-personal', { type: 'personal' }); zu();
          wagen(['gruenkohl']); internPfandEntfernen(); const helf = await completeSale('internal-helfer', { type: 'helfer', helperGroup: 'Aufbau' }); zu();
          const sp = await reverseCompletedTransaction(readTransactions().find((t) => t.transactionId === pers.transactionId), 'Test');
          await reverseCompletedTransaction(readTransactions().find((t) => t.transactionId === helf.transactionId), 'Test');
          out.mwstNachher = mw();
          const html = bonSeite(sp, true); out.stornoBonMwst = /class="mwst"/.test(html) || /Steuer %/.test(html);
        });
        // 5 Storno einer Pfandrückgabe
        await schritt('pfand', async () => {
          out.pfandVorher = xb()['Pfand zurückgenommen'];
          wagen(['glasminus']); const rec = await completeSale('cash-button-payout', { silent: true }); zu();
          out.pfandMitRueckgabe = xb()['Pfand zurückgenommen'];
          await reverseCompletedTransaction(readTransactions().find((t) => t.transactionId === rec.transactionId), 'Test');
          out.pfandNachStorno = xb()['Pfand zurückgenommen'];
        });
        // 6 Reklamationen
        await schritt('reklamation', async () => {
          state.cart = []; resetDiscount();
          await kcReklamationBuchenPosten([{ id: 'grot', qty: 1 }], 'Geschmack', 'auszahlung', null);
          const rec = await completeSale('cash-button-payout', { silent: true }); zu();
          out.reklAuszahlung = xb()['Reklamationen erstattet'];
          await kcReklamationBuchenPosten([{ id: 'gruenkohl', qty: 1 }], 'Kalt', 'ersatz', null); zu();
          await kcReklamationBuchenPosten([{ id: 'grot', qty: 1 }], 'Sonstiges', 'nichts', null); zu();
          const z = xb(); out.reklErsatz = z['· Ersatz ausgegeben (ohne Geld)']; out.reklOhne = z['· Reklamation ohne Erstattung/Ersatz'];
          await reverseCompletedTransaction(readTransactions().find((t) => t.transactionId === rec.transactionId), 'Test');
          out.reklNachStorno = xb()['Reklamationen erstattet'];
        });
        // 3 Artikelformular der Kasse
        await schritt('artikel', async () => {
          out.formOhneSatz = productToForm({ id: 'x', name: 'Neu', category: 'Getränke' }).taxRate;
          out.formMitNull = productToForm({ id: 'y', taxRate: 0 }).taxRate;
          const feld = el('articleTaxRate'); out.leerOption = !!feld && [...feld.options].some((o) => o.value === '');
          if (feld) { feld.value = ''; out.gelesenLeer = readArticleForm().taxRate === undefined; feld.value = '0'; out.gelesenNull = readArticleForm().taxRate; }
          clearArticleForm(); out.neuLeer = el('articleTaxRate').value;
        });
        // 7 Tagesgrenze (Uhr steht auf 0:30 Uhr)
        await schritt('tag', async () => {
          const t = readTransactions().at(-1); out.bonZeit = t.time; out.heute = localBusinessDate(); out.dateOnly = dateOnly(t.time);
          out.verkaufszeiten = JSON.stringify(produktVerkaufszeiten('grot'));
          const alt = safeArray(CLOSING_KEY); alt.push({ closingId: 'GESTERN', registerId: state.master.registerId, createdAt: '2026-12-19T22:50:00.000Z' }); localStorage.setItem(CLOSING_KEY, JSON.stringify(alt));
          out.abschlussHeute = window.KCAbschlussSicherung.letzterAbschlussHeute()?.closingId || null;
        });
        await warte(10);
        return out;
      });
      pr(`${seite}: alle Buchungen liefen durch`, r.fehler.length === 0, r.fehler.join(' | '));
      pr(`${seite}: Storno von Personal-/Helferbon ändert die MwSt im X-Bericht nicht`, r.mwstVorher && r.mwstVorher === r.mwstNachher, `${r.mwstVorher} → ${r.mwstNachher}`);
      pr(`${seite}: Bon des Stornos eines Personalbons zeigt keinen MwSt-Block`, r.stornoBonMwst === false);
      pr(`${seite}: Pfandrückgabe zählt im X-Bericht, ihr Storno nimmt sie wieder heraus`, r.pfandVorher === '0,00 € (0 Stk.)' && /^2,00 €.*\(1 Stk\.\)$/.test(r.pfandMitRueckgabe) && r.pfandNachStorno === '0,00 € (0 Stk.)', `${r.pfandVorher} → ${r.pfandMitRueckgabe} → ${r.pfandNachStorno}`);
      pr(`${seite}: Reklamation über den Warenkorb steht im X-Bericht (3,50 €, 1 Vorgang)`, /^3,50 €.*\(1 Vorgang\)$/.test(r.reklAuszahlung || ''), r.reklAuszahlung);
      pr(`${seite}: Ersatz und „ohne Erstattung“ werden gezählt`, r.reklErsatz === '1 Vorgang' && r.reklOhne === '1 Vorgang', `${r.reklErsatz} / ${r.reklOhne}`);
      pr(`${seite}: Storno der Reklamation zieht sie wieder ab`, /^0,00 €.*\(0 Vorgänge\)$/.test(r.reklNachStorno || ''), r.reklNachStorno);
      pr(`${seite}: Artikelformular: ohne Satz bleibt leer, 0 % bleibt 0 %, „bitte wählen“ vorhanden`, r.formOhneSatz === '' && r.formMitNull === 0 && r.leerOption && r.gelesenLeer && r.gelesenNull === 0 && r.neuLeer === '', JSON.stringify({ a: r.formOhneSatz, b: r.formMitNull, o: r.leerOption, l: r.gelesenLeer, z: r.gelesenNull, neu: r.neuLeer }));
      pr(`${seite}: 0:30 Uhr – Bonzeit ist UTC-Vortag, Datum der Umsatzliste ist der deutsche Tag`, /^2026-12-19T23:30/.test(r.bonZeit) && r.heute === '2026-12-20' && r.dateOnly === '2026-12-20', `${r.bonZeit} ${r.heute} ${r.dateOnly}`);
      pr(`${seite}: 0:30 Uhr – Verkaufszeiten des Artikels zeigen die Verkäufe von heute`, /"label":"00:00–01:00","menge":[1-9]/.test(r.verkaufszeiten), r.verkaufszeiten);
      pr(`${seite}: 0:30 Uhr – Abschluss von gestern 23:50 Uhr gilt nicht als „heute“`, r.abschlussHeute === null, String(r.abschlussHeute));
      pr(`${seite}: keine Skriptfehler`, ohneLaerm(js).length === 0, ohneLaerm(js).join(' | ').slice(0, 300));
      await ctx.close();
    }

    // 3 PC-Manager: Steuerfeld ohne stillen Satz, Bonvorgabe beim Senden
    for (const seite of ['pc-manager', 'schulung/pc-manager']) {
      console.log(`— ${seite} —`);
      const ctx = await ohneUebungszwang(b.newContext({ serviceWorkers: 'block', viewport: { width: 1400, height: 900 } }));
      await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
      await ctx.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await ctx.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(3000);
      const r = await p.evaluate(() => {
        const out = {};
        const i = articles.findIndex((a) => a.id === 'gruenkohl'); delete articles[i].taxRate;
        loadArticle(i); out.feld = document.getElementById('aTax').value; out.ersteOption = document.getElementById('aTax').options[0]?.value; out.gelesen = readArticle().taxRate;
        const anzahl = articles.length; out.meldungen = []; window.alert = (m) => out.meldungen.push(String(m));   // der PC-Manager zeigt alert() als eigene Meldung
        document.querySelector('#articleToolbar button[data-cmd="save"]').click();
        out.ohneSatzGespeichert = articles[i].taxRate; out.anzahlGleich = articles.length === anzahl;
        loadArticle(articles.findIndex((a) => a.id === 'grot')); document.querySelector('#articleToolbar button[data-cmd="new"]').click();
        out.neuFeld = document.getElementById('aTax').value;
        receipt.diversSatz = '7'; out.vorgabe = window.KCKassenEinstellungen(settings).bonVorgabe; out.settingsUnveraendert = settings.bonVorgabe === undefined;
        return out;
      });
      pr(`${seite}: Artikel ohne Satz zeigt „– bitte wählen –“ (nicht 19 %) und liest keinen Satz`, r.feld === '' && r.ersteOption === '' && r.gelesen === undefined, JSON.stringify(r));
      pr(`${seite}: Speichern ohne Satz wird mit Hinweis abgelehnt, nichts still gesetzt`, r.ohneSatzGespeichert === undefined && r.anzahlGleich && r.meldungen.some((m) => /Steuersatz wählen/.test(m)), r.meldungen.join(' | '));
      pr(`${seite}: „Neu“ übernimmt nicht den Satz des zuletzt gezeigten Artikels`, r.neuFeld === '', r.neuFeld);
      pr(`${seite}: Stammdaten an die Kassen enthalten den Divers-Satz (settings.bonVorgabe), Einstellungen selbst bleiben unverändert`, r.vorgabe && r.vorgabe.diversSatz === '7' && r.settingsUnveraendert, JSON.stringify(r.vorgabe));
      pr(`${seite}: keine Skriptfehler`, ohneLaerm(js).length === 0, ohneLaerm(js).join(' | ').slice(0, 300));
      await ctx.close();
    }
  } catch (e) { pr('Testlauf ohne Abbruch', false, e.message.split('\n')[0]); } finally { await b.close(); server.close(); }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`); process.exit(f ? 1 : 0);
})();
