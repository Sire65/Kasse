/* r140 (20.12.2026) – Nachprüfung von r139, Paket E „Restpunkte“. Aufruf: node tests/restpunkte-e.test.cjs
   Prüft (ohne die Korrekturen jeweils rot):
   E1  KC-MANAGER-PFAND-STORNO           Pfand ausgegeben/zurückgezahlt nach Storno: Einordnung nach der Originalzeile, Stück mit Vorzeichen
   E2  KC-KASSE-VERKAUFSBERICHT-WIE-MANAGER  Verkaufsbericht der Kasse: Zusätze mit, Gutscheinzeilen nicht, Storno interner Bons nicht
   E3  KC-KASSE-STORNO-SPEICHER-VOLL      Storno bei vollem Speicher: Bonnummer weiter, Folgeschritte vorgemerkt und nachgetragen, Meldung sichtbar
   E4  KC-MWST-DARSTELLUNG-AN-KASSE       MwSt-Darstellung (receipt.vat) geht an die Kassen, je Feld nur bei Änderung
   E5  KC-KASSE-TRINKGELD-SPEICHER-VOLL   kein „gespeichert“/„verbucht“ und kein grüner Haken bei vollem Speicher
   E6  KC-KASSE-BELEGFOTO-…               Wiederherstellung wartet auf die Fotos; Lesefehler sichtbar
   E7  KC-MANAGER-ERINNERUNG-LEER         leeres Feld „Erinnerung … Sekunden“ = 30
   E8  Trinkgeld-Herkunft lesbar in Einzelliste und Export
   E9  Lieferanten-Zuordnung erst nach erfolgreichem Speichern des Artikels
   E10 Fern-Löschen: Fotoablage gibt nach, vorgemerkte Einträge werden verworfen
   E11 CI-Auslösung · E12 Version Zeiterfassung = Build-Tag = Manifest (kein REL-005)
   Nachtrag (r140, Wunsch Betreiber): Reklamation – Bonnummer bei vollem Speicher (KC-KASSE-REKLAMATION-BONNUMMER),
   Divers-Satz/MwSt-Darstellung in der .kcpos-Datei (KC-DIVERS-SATZ-KCPOS), Spenden beim Fern-Löschen */
'use strict';
const { ohneUebungszwang } = require('./hilfe-kasse-browser.cjs');   // r167: Schulungskasse bucht sonst nur Übungsbons
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');

console.log('— Quelltext und Kern —');
{
  // E1 Import-Kern
  const S = require('../cores/sales-import-core/sales-import-core.js');
  const t = (o) => S.transaction({ registerId: 'KASSE-01', time: '2026-12-20T14:00:00.000Z', method: 'cash', ...o });
  const gw = { id: 'grot', name: 'Glühwein rot', category: 'Heißgetränke', price: 3.5, qty: 1, deposits: [{ id: 'glas', name: 'Glaspfand', price: 2 }], lineTotal: 5.5 };
  const rueck = { id: 'glasminus', name: 'Glasrückgabe', category: 'Pfand', price: -2, qty: 1, lineTotal: -2 };
  const storno = (it) => ({ ...it, qty: -it.qty, lineTotal: -it.lineTotal });
  const bons = [
    t({ transactionId: 'A', bon: '000001', type: 'sale', total: 5.5, items: [gw] }),
    t({ transactionId: 'B', bon: '000002', type: 'reversal', originalType: 'sale', total: -5.5, items: [storno(gw)] }),
    t({ transactionId: 'C', bon: '000003', type: 'sale', total: -2, items: [rueck] }),
    t({ transactionId: 'D', bon: '000004', type: 'reversal', originalType: 'sale', total: 2, items: [storno(rueck)] })
  ];
  const z = S.zusammensetzung(bons.flatMap((b) => S.bonZeilen(b)));
  pr('E1 Glühwein mit Pfand + Storno und Rückgabe + Storno: Pfand ausgegeben 0 € / 0 Stück, zurückgezahlt 0 € / 0 Stück', z.pfandAus === 0 && z.pfandAusStk === 0 && z.pfandZurueck === 0 && z.pfandZurueckStk === 0 && z.umsatz === 0,
    `aus ${z.pfandAus} / ${z.pfandAusStk} Stk, zurück ${z.pfandZurueck} / ${z.pfandZurueckStk} Stk`);
  const z2 = S.zusammensetzung([bons[0], bons[2]].flatMap((b) => S.bonZeilen(b)));
  pr('E1 ohne Storno unverändert: 2,00 € / 1 Stück ausgegeben, −2,00 € / 1 Stück zurück', z2.pfandAus === 2 && z2.pfandAusStk === 1 && z2.pfandZurueck === -2 && z2.pfandZurueckStk === 1, JSON.stringify(z2));
  pr('E1 Import-Kern 0.5.10, Schulung byte-gleich, PC-Manager laden 0.5.10', S.VERSION === '0.5.10' && lies('schulung/cores/sales-import-core/sales-import-core.js') === lies('cores/sales-import-core/sales-import-core.js')
    && ['pc-manager', 'schulung/pc-manager'].every((d) => lies(d + '/index.html').includes('sales-import-core.js?build=0.5.10')), S.VERSION);
  const kernSoll = ['latest-release-manifest.json', 'schulung/latest-release-manifest.json'].map((d) => JSON.parse(lies(d)).components?.salesImportCore?.requiredVersion)
    .concat(['latest-release-manifest.js', 'schulung/latest-release-manifest.js'].map((d) => (lies(d).match(/salesImportCore: Object\.freeze\(\{ requiredVersion: '([^']+)'/) || [])[1]));
  pr('E1 Release-Manifest verlangt den neuen Import-Kern (kein REL-005)', kernSoll.every((v) => v === S.VERSION), kernSoll.join(' / '));

  // E11 CI
  const yml = lies('.github/workflows/kassen-marktbetrieb.yml'), zeilen = yml.split('\n');
  const listen = zeilen.filter((z) => /^\s+paths: \[/.test(z));
  const fehlt = (x) => listen.filter((z) => !z.includes(`'${x}'`)).length;
  pr('E11 paths-Listen (pull_request und push) enthalten schulung/shared/kc-cash-measure-settings.js', listen.length === 2 && fehlt('schulung/shared/kc-cash-measure-settings.js') === 0);
  pr('E11 tests/haendlerausweis.test.cjs in beiden paths-Listen', listen.length === 2 && fehlt('tests/haendlerausweis.test.cjs') === 0);
  pr('E11 dieser Test in beiden paths-Listen und in der Laufliste', listen.length === 2 && fehlt('tests/restpunkte-e.test.cjs') === 0 && yml.includes('node tests/restpunkte-e.test.cjs'));

  // E12 Zeiterfassung
  for (const [d, m] of [['pc-manager', 'latest-release-manifest'], ['schulung/pc-manager', 'schulung/latest-release-manifest']]) {
    const ist = (lies(d + '/time-clock-manager.js').match(/const VERSION = '([^']+)'/) || [])[1];
    const tag = (lies(d + '/index.html').match(/time-clock-manager\.js\?build=([^"']+)/) || [])[1];
    const json = JSON.parse(lies(m + '.json')).components?.timeClockManager?.requiredVersion;
    const js = (lies(m + '.js').match(/timeClockManager: Object\.freeze\(\{ requiredVersion: '([^']+)'/) || [])[1];
    pr(`E12 ${d}: Zeiterfassung Kennung = Build-Tag = Manifest (kein REL-005)`, ist && ist === tag && ist === json && ist === js, `Kennung ${ist}, Tag ${tag}, Manifest ${json}/${js}`);
  }
  pr('E12 Zeiterfassung in der Schulung byte-gleich', lies('schulung/pc-manager/time-clock-manager.js') === lies('pc-manager/time-clock-manager.js'));

  // gleich in der Schulung
  for (const x of ['pos/kc-sync-remote-command.js', 'pos/kc-sync-master-data.js', 'pc-manager/kc-supplier-link.js', 'pc-manager/kc-sonderbuchungen.js']) pr(`Schulung: ${x} gleich`, lies('schulung/' + x) === lies(x));
  pr('E10 Fern-Löschen verwirft vorgemerkte Einträge vor dem Löschen', /kcNachtragVerwerfen\(\);[\s\S]{0,200}deleteDatabase\('kc_pos_transactions_v1'\)/.test(lies('pos/kc-sync-remote-command.js')));
}

let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); console.log(`\n${n - f}/${n} Prüfungen bestanden`); process.exit(f ? 1 : 0); }
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const ohneLaerm = (js) => js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR|4739|supabase|aborted/i.test(x));

// Speicher voll: setItem wirft für die gewählten Schlüssel. Optional nur, solange ein „Ballast“-Schlüssel noch da ist.
const VOLL_SKRIPT = () => {
  const orig = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) {
    const c = window.__voll;
    if (c && c.schluessel.includes(k) && (!c.solange || orig && localStorage.getItem(c.solange) !== null)) throw new DOMException('Speicher voll (Test)', 'QuotaExceededError');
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
      let stamm = { vorhanden: false }, befehl = null;
      await ctx.route(/\/kc-sync-master-data(\?.*)?$/, (q) => q.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(stamm) }));
      await ctx.route(/\/kc-sync-pending-command(\?.*)?$/, (q) => { const d = befehl ? { befehl } : {}; befehl = null; return q.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(d) }); });
      // r144 (PRUEFUNG_FUENF H8): „Datenbank leeren“ löscht erst, wenn alle Buchungen beim Kassen-PC sind und eine Vollsicherung
      // geprüft auf dem Mini-PC liegt. Der Test stellt beides bereit (Kassen-PC nimmt Buchungen an, Mini-PC bestätigt die Sicherung).
      await ctx.route(/\/kc-sync-record-event(\?.*)?$/, (q) => q.fulfill({ status: 200, contentType: 'application/json', body: '{"recorded":true}' }));
      await ctx.route(/\/kc-sync-sicherung(\?.*)?$/, (q) => q.fulfill({ status: 200, contentType: 'application/json',
        body: JSON.stringify({ ok: true, datei: 'test.json', ordner: 'Sicherungen', verkaeufe: 0, abschluesse: 0, sha256: require('crypto').createHash('sha256').update(q.request().postData() || '', 'utf8').digest('hex') }) }));
      await ctx.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await ctx.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
      await p.clock.setFixedTime(new Date('2026-12-20T15:30:00+01:00'));
      await p.addInitScript(VOLL_SKRIPT);
      await p.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
      await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(800);

      // E4 MwSt-Darstellung vom PC-Manager (Antwort des Manager-Dienstes wie im Betrieb)
      const abgleich = async (vorgabe, nr) => { stamm = { vorhanden: true, stand: 's' + nr, groups: [], articles: [], settings: { bonVorgabe: vorgabe } }; await p.evaluate(() => window.KCMasterDataSync.aktualisieren()); return p.evaluate(() => { const r = (JSON.parse(localStorage.getItem('kc_master_v040') || '{}').receipt || {}); return { vat: r.vat, divers: r.diversSatz, aktiv: kcBonMwstModus(), druck: r.autoPrint }; }); };
      await p.evaluate(() => { state.master.receipt = { ...(state.master.receipt || {}), vat: 'peritem', diversSatz: '19', autoPrint: 'never' }; saveMaster(); });
      const v1 = await abgleich({ diversSatz: '19', vat: 'block' }, 1);
      await p.evaluate(() => { state.master.receipt = { ...(state.master.receipt || {}), vat: 'none' }; saveMaster(); });
      const v2 = await abgleich({ diversSatz: '19', vat: 'block' }, 2);
      const v3 = await abgleich({ diversSatz: '19', vat: 'peritem' }, 3);
      const v4 = await abgleich({ diversSatz: '19', vat: 'quatsch' }, 4);
      pr(`${seite}: E4 MwSt-Darstellung „nur Block“ aus dem PC-Manager kommt an (gespeichert und aktiv)`, v1.vat === 'block' && v1.aktiv === 'block', JSON.stringify(v1));
      pr(`${seite}: E4 übrige Bon-Felder der Kasse bleiben (Divers-Satz, Bondruck)`, v1.divers === '19' && v1.druck === 'never', JSON.stringify(v1));
      pr(`${seite}: E4 an der Kasse geänderte Darstellung bleibt, solange der PC-Manager sie nicht ändert`, v2.vat === 'none', JSON.stringify(v2));
      pr(`${seite}: E4 nächste Änderung im PC-Manager gilt; ungültiger Wert wird nicht übernommen`, v3.vat === 'peritem' && v4.vat === 'peritem', JSON.stringify([v3, v4]));

      await p.evaluate(() => {
        window.__hinweise = []; const alt = setSystemHint; setSystemHint = function (t, k) { window.__hinweise.push(`${k || 'ok'}:${t}`); return alt.apply(this, arguments); };
        window.__meldungen = []; const altM = showMessage; showMessage = function (t, g, x) { window.__meldungen.push(`${t}|${x || ''}`); return altM.apply(this, arguments); };
        window.__haken = 0; const altH = kcGruenerHakenZeigen; kcGruenerHakenZeigen = function () { window.__haken++; return altH.apply(this, arguments); };
        state.master.trainingMode = false; saveMaster();
      });

      const r = await p.evaluate(async () => {
        const warte = (ms) => new Promise((x) => setTimeout(x, ms));
        const zu = () => document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
        const P = (id) => PRODUCTS.find((x) => x.id === id), out = { fehler: [] };
        const wagen = (ids, option = null) => { state.cart = []; resetDiscount(); state.given = 0; ids.forEach((id) => addConfiguredProduct(P(id), option)); renderCart(); };
        const schritt = async (name, fn) => { try { await fn(); } catch (e) { out.fehler.push(name + ': ' + e.message); } zu(); };
        const iso = new Date().toISOString();
        // E2 Verkaufsbericht
        await schritt('bericht', async () => {
          const preis = Number(P('grot').price); out.preis = preis;
          wagen(['grot'], { id: 'rum', name: 'Schuss Rum', price: 1, icon: 'R' }); state.given = 20; await completeSale('cash', { silent: true }); zu();
          wagen(['grot']); state.given = 20; const mitGutschein = await completeSale('cash', { silent: true }); zu();
          // Gutschein-Zahlzeile wie im gebuchten Bon (Teilzahlung mit Gutschein) und ein Storno eines Personalbons
          const rows = readTransactions().map((t) => (t.transactionId === mitGutschein.transactionId ? { ...t, items: [...t.items, { key: 'gutschein:E2', id: 'VOUCHER-E2', name: 'Gutschein E2', price: -2, qty: 1, lineTotal: -2, category: 'Gutschein', voucherCredit: { code: 'E2' } }] } : t));
          const gl = { id: 'grot', name: P('grot').name, category: P('grot').category, price: preis, qty: 1, lineTotal: preis, deposits: [] };
          rows.push({ transactionId: 'E2-PERS', bon: '900001', time: iso, registerId: state.master.registerId, type: 'personal', method: 'personal', total: preis, items: [gl] });
          rows.push({ transactionId: 'E2-PERS-ST', bon: '900002', time: iso, registerId: state.master.registerId, type: 'reversal', originalType: 'personal', method: 'personal', total: -preis, items: [{ ...gl, qty: -1, lineTotal: -preis }] });
          saveTransactions(rows);
          el('salesDateMode').value = 'day'; if (el('salesDateSingle')) el('salesDateSingle').value = '2026-12-20'; el('salesGroupFilter').value = '';
          el('salesReportType').value = 'articles'; const art = buildSalesReport();
          out.artGrot = (art.rows.find((x) => x[0] === P('grot').name) || [])[4]; out.artGutschein = art.rows.some((x) => /Gutschein/.test(x[0]));
          el('salesReportType').value = 'transactions'; const ein = buildSalesReport();
          out.einzelSumme = ein.rows.reduce((s, x) => s + Number(x[7]), 0); out.einzelGutschein = ein.rows.some((x) => /Gutschein/.test(x[4]));
          out.einzelRum = (ein.rows.find((x) => Number(x[7]) > preis) || [])[6];
          el('salesReportType').value = 'groups'; const gr = buildSalesReport();
          out.gruppen = gr.rows.map((x) => `${x[0]}=${x[2]}`).join(' · ');
        });
        // E3 Storno bei vollem Speicher
        await schritt('storno', async () => {
          wagen(['grot']); state.given = 20; const bon = await completeSale('cash', { silent: true }); zu();
          saveTipRecord(1, 'aufrunden', bon.bon);
          const wl = safeArray(WITHDRAWAL_KEY); wl.push({ withdrawalId: 'E3-W', time: iso, registerId: state.master.registerId, amount: 3, amountCents: 300, reason: 'Reklamation', complaint: { refundTransactionId: bon.transactionId } }); localStorage.setItem(WITHDRAWAL_KEY, JSON.stringify(wl));
          localStorage.setItem(KC_ACCOUNT_EVENTS_KEY, JSON.stringify([{ eventId: 'E3-K', transactionId: bon.transactionId, status: 'open', amount: 5 }]));
          const original = { ...readTransactions().find((x) => x.transactionId === bon.transactionId), method: 'account-charge' };
          window.__hinweise = []; window.__meldungen = [];
          window.__vollSetzen({ schluessel: ['kc_tip_records', WITHDRAWAL_KEY, KC_ACCOUNT_EVENTS_KEY, 'kc_master_v040'] });
          let rec = null; try { rec = await reverseCompletedTransaction(original, 'Test E3'); } catch (e) { out.stornoFehler = e.message; }
          out.stornoBon = rec && rec.bon; out.naechsterBon = bonText();
          out.tippSumme = tipRecords().filter((t) => t.bonNumber === bon.bon || t.originalBon === bon.bon).reduce((s, t) => s + Number(t.amount || 0), 0);
          out.offen = kcNachtragOffen();
          out.meldung = [...window.__hinweise, ...window.__meldungen].filter((m) => /NICHT dauerhaft gespeichert/.test(m)).join(' | ');
          window.__vollSetzen(null); kcNachtragVersuchen();
          out.nachOffen = kcNachtragOffen();
          out.entnahmeGegen = safeArray(WITHDRAWAL_KEY).filter((w) => w.reversalOf === 'E3-W').length;
          out.konto = (JSON.parse(localStorage.getItem(KC_ACCOUNT_EVENTS_KEY) || '[]')[0] || {}).status;
          out.tippGespeichert = JSON.parse(localStorage.getItem('kc_tip_records') || '[]').filter((t) => t.originalBon === bon.bon).length;
          out.masterBon = JSON.parse(localStorage.getItem('kc_master_v040') || '{}').nextBon; out.memBon = state.master.nextBon;
          // nächster Verkauf bekommt eine neue Nummer
          wagen(['grot']); state.given = 20; const danach = await completeSale('cash', { silent: true }); zu(); out.danachBon = danach.bon;
        });
        // E3b Bonnummer nach dem Verkauf nicht speicherbar: sichtbar
        await schritt('bonnummer', async () => {
          wagen(['grot']); state.given = 20; window.__hinweise = []; window.__meldungen = [];
          window.__vollSetzen({ schluessel: ['kc_master_v040'] });
          const v = await completeSale('cash', { silent: true }); out.verkaufOk = !!v;
          out.bonNrMeldung = [...window.__hinweise, ...window.__meldungen].filter((m) => /Bonnummer.*NICHT dauerhaft gespeichert/.test(m)).length;
          window.__vollSetzen(null); kcNachtragVersuchen(); out.bonNrNachgetragen = JSON.parse(localStorage.getItem('kc_master_v040') || '{}').nextBon === state.master.nextBon;
        });
        // Nachtrag: Reklamation, Bonnummer nicht speicherbar
        await schritt('reklamation', async () => {
          const erst = () => readTransactions().filter((t) => t.method === 'complaint-refund');
          zu(); state.cart = []; resetDiscount(); renderCart(); openWithdrawal(); withdrawalReason = 'Reklamation'; complaintReason = 'Qualität'; complaintArticles = new Map([['grot', 1]]); el('withdrawAmount').value = String(P('grot').price);
          const vorher = erst().length; window.__hinweise = []; window.__meldungen = [];
          window.__vollSetzen({ schluessel: ['kc_master_v040'] });
          try { el('saveWithdrawal').disabled = false; await el('saveWithdrawal').onclick(); } catch (e) { out.rekWirft = e.message; }
          window.__vollSetzen(null);
          const bon = erst().at(-1) || {};
          out.rekGebucht = erst().length - vorher; out.rekBon = bon.bon; out.rekNaechster = bonText();
          out.rekProtokoll = safeArray(WITHDRAWAL_KEY).filter((w) => w.complaint && w.complaint.refundTransactionId === bon.transactionId).length;
          out.rekMeldung = [...window.__hinweise, ...window.__meldungen].filter((m) => /Reklamationsbon \d+ .*NICHT nochmal auszahlen.*NICHT dauerhaft gespeichert/.test(m)).length;
          kcNachtragVersuchen(); out.rekNachgetragen = JSON.parse(localStorage.getItem('kc_master_v040') || '{}').nextBon === state.master.nextBon;
          zu();
        });
        // Nachtrag: .kcpos-Datei mit bonVorgabe
        await schritt('kcpos', async () => {
          state.master.receipt = { ...(state.master.receipt || {}), diversSatz: '19', vat: 'peritem', head1: 'Kopf bleibt' }; state.master.bonVorgabe = { diversSatz: '19', vat: 'peritem' };
          const roh = { format: 'KC_POS_CONFIG', version: 2, settings: { clubName: 'KC', bonVorgabe: { diversSatz: '7', vat: 'block' } }, register: { id: state.master.registerId } };
          const a = normalizeIncomingConfig(roh).master; out.kcpos = { divers: a.receipt?.diversSatz, vat: a.receipt?.vat, kopf: a.receipt?.head1 };
          state.master.receipt = { ...a.receipt, vat: 'none' }; state.master.bonVorgabe = a.bonVorgabe;
          const b = normalizeIncomingConfig(roh).master; out.kcposOrt = b.receipt?.vat;
          const c = normalizeIncomingConfig({ ...roh, settings: { clubName: 'KC' } }).master; out.kcposAlt = c.receipt?.vat;
        });
        // E5 Trinkgeld bei vollem Speicher
        await schritt('trinkgeld', async () => {
          state.cart = []; renderCart(); window.__hinweise = []; window.__haken = 0;
          window.__vollSetzen({ schluessel: ['kc_tip_records'] });
          el('tipBtn').click(); await warte(100); el('tipCustomAmount').value = '1,50'; saveManualTip(1.5); zu();
          setGiven(2); el('tipBtn').click(); await warte(200); zu();
          out.tippHinweise = window.__hinweise.slice(); out.tippHaken = window.__haken;
          window.__vollSetzen(null); kcNachtragVersuchen();
        });
        // E6b Belegfoto nicht lesbar
        await schritt('fotolesen', async () => {
          window.__hinweise = []; const alt = kcBelegfotoHolen; kcBelegfotoHolen = async () => { throw new Error('Test: Lesefehler'); };
          await kcEntnahmenMitFotos([{ withdrawalId: 'E6-L', receiptAttachment: { name: 'x.jpg', ablage: 'indexeddb' } }]);
          kcBelegfotoHolen = alt;
          out.lesefehler = window.__hinweise.filter((h) => /^error:.*Belegfoto/.test(h)).join(' | ');
        });
        // E10a Fotoablage gibt beim Löschen nach
        await schritt('fotoablage', async () => {
          await kcBelegfotoAblegen('E10-F', { name: 'a.jpg', type: 'image/jpeg', size: 4, data: 'data:image/jpeg;base64,AAAA' });
          out.loeschen = await new Promise((ja) => { const q = indexedDB.deleteDatabase('kc_belegfotos_v1'); let blockiert = false; q.onblocked = () => { blockiert = true; }; q.onsuccess = () => ja(blockiert ? 'erst nach Blockade' : 'ok'); setTimeout(() => ja(blockiert ? 'blockiert' : 'hängt'), 3000); });
          out.fotoDanach = await kcBelegfotoAblegen('E10-G', { name: 'b.jpg', type: 'image/jpeg', size: 4, data: 'data:image/jpeg;base64,AAAA' }).then(() => 'ok', (e) => e.message);
        });
        // E6a Wiederherstellung mit Foto, dessen Ablage scheitert
        await schritt('wiederherstellen', async () => {
          const s = await baueVollsicherung();
          s.withdrawals = [...(s.withdrawals || []), { withdrawalId: 'E6-W', time: iso, registerId: state.master.registerId, amount: 1, reason: 'Einkauf', receiptAvailable: true, receiptAttachment: { name: 'b.jpg', type: 'image/jpeg', size: 4, data: 'data:image/jpeg;base64,AAAA' } }];
          const altA = kcBelegfotoAblegen; kcBelegfotoAblegen = async () => { await warte(300); throw new Error('Test: Fotoablage voll'); };
          state.role = 'superadmin'; pendingBackupImport = s; window.__meldungen = [];
          el('applyBackupImport').disabled = false; el('applyBackupImport').onclick(); el('confirmAction').click();
          await warte(800); kcBelegfotoAblegen = altA;
          out.wiederher = window.__meldungen.join(' | ');
        });
        return out;
      });
      pr(`${seite}: Ablauf ohne Abbruch`, !r.fehler.length, r.fehler.join(' | '));
      const soll = (x) => (Math.round(x * 100) / 100).toFixed(2);
      pr(`${seite}: E2 Artikelumsatz mit Zusatz (Schuss Rum), ohne Storno eines Personalbons`, r.artGrot === soll(2 * r.preis + 1), `${r.artGrot}, erwartet ${soll(2 * r.preis + 1)}`);
      pr(`${seite}: E2 Gutschein-Zahlzeile ist kein Umsatz (keine Zeile, kein Minus)`, !r.artGutschein && !r.einzelGutschein && !/Gutschein/.test(r.gruppen || ''), r.gruppen);
      pr(`${seite}: E2 Einzelumsätze: Summe und Einzelpreis mit Zusatz`, soll(r.einzelSumme) === soll(2 * r.preis + 1) && r.einzelRum === soll(r.preis + 1), `${soll(r.einzelSumme)} · ${r.einzelRum}`);
      pr(`${seite}: E3 Storno bei vollem Speicher bricht nicht ab`, !r.stornoFehler && !!r.stornoBon, r.stornoFehler || r.stornoBon);
      pr(`${seite}: E3 nächste Bonnummer ist nicht die des Gegenbons`, r.stornoBon && r.naechsterBon !== r.stornoBon && r.danachBon !== r.stornoBon, `Gegenbon ${r.stornoBon}, danach ${r.danachBon}`);
      pr(`${seite}: E3 Trinkgeld-Gegenbuchung zählt sofort (kein Überschuss im Abschluss)`, r.tippSumme === 0, String(r.tippSumme));
      pr(`${seite}: E3 Fehler sichtbar gemeldet`, /Storno .* ist gebucht/.test(r.meldung || ''), r.meldung);
      pr(`${seite}: E3 nach dem Freigeben nachgetragen: Reklamationsauszahlung neutralisiert, Kontobuchung storniert, Trinkgeld und Bonnummer gespeichert`,
        r.offen > 0 && r.nachOffen === 0 && r.entnahmeGegen === 1 && r.konto === 'void' && r.tippGespeichert === 1 && r.masterBon === r.memBon,
        JSON.stringify({ offen: r.offen, nach: r.nachOffen, w: r.entnahmeGegen, k: r.konto, t: r.tippGespeichert, m: [r.masterBon, r.memBon] }));
      pr(`${seite}: E3 Verkauf: nicht speicherbare Bonnummer wird sichtbar gemeldet und nachgetragen`, r.verkaufOk && r.bonNrMeldung > 0 && r.bonNrNachgetragen, JSON.stringify({ ok: r.verkaufOk, m: r.bonNrMeldung, n: r.bonNrNachgetragen }));
      pr(`${seite}: Reklamation bei nicht speicherbarer Bonnummer: gebucht, Protokoll da, kein „nicht gebucht“`, r.rekGebucht === 1 && r.rekProtokoll === 1 && !r.rekWirft, JSON.stringify({ g: r.rekGebucht, p: r.rekProtokoll, w: r.rekWirft }));
      pr(`${seite}: Reklamation: nächste Bonnummer neu, Meldung „NICHT nochmal auszahlen“, Bonnummer nachgetragen`, r.rekBon && r.rekNaechster !== r.rekBon && r.rekMeldung > 0 && r.rekNachgetragen, JSON.stringify({ bon: r.rekBon, n: r.rekNaechster, m: r.rekMeldung, t: r.rekNachgetragen }));
      pr(`${seite}: .kcpos-Datei bringt Divers-Satz und MwSt-Darstellung mit, übrige Bon-Felder bleiben`, r.kcpos && r.kcpos.divers === '7' && r.kcpos.vat === 'block' && r.kcpos.kopf === 'Kopf bleibt', JSON.stringify(r.kcpos));
      pr(`${seite}: .kcpos: an der Kasse geänderte Darstellung bleibt bei gleicher Vorgabe; alte Datei ohne Vorgabe ändert nichts`, r.kcposOrt === 'none' && r.kcposAlt === 'none', `${r.kcposOrt} / ${r.kcposAlt}`);
      pr(`${seite}: E5 Trinkgeld bei vollem Speicher: kein „gespeichert“/„verbucht“, kein grüner Haken`, !(r.tippHinweise || []).some((h) => /Trinkgeld (gespeichert|sofort verbucht)/.test(h)) && r.tippHaken === 0 && (r.tippHinweise || []).some((h) => /^error:.*NICHT dauerhaft/.test(h)),
        `${(r.tippHinweise || []).join(' | ').slice(0, 200)} · Haken ${r.tippHaken}`);
      pr(`${seite}: E6 Belegfoto nicht lesbar: sichtbare Warnung`, !!r.lesefehler, r.lesefehler);
      pr(`${seite}: E6 Wiederherstellung meldet das nicht gespeicherte Foto (nicht „vollständig ersetzt“)`, /Wiederherstellung unvollständig.*Belegfoto/.test(r.wiederher || '') && !/vollständig ersetzt/.test(r.wiederher || ''), (r.wiederher || '').slice(0, 200));
      pr(`${seite}: E10 Fotoablage gibt beim Fern-Löschen nach (nicht blockiert) und ist danach wieder nutzbar`, r.loeschen === 'ok' && r.fotoDanach === 'ok', `${r.loeschen} · ${r.fotoDanach}`);
      pr(`${seite}: keine Skriptfehler`, ohneLaerm(js).length === 0, ohneLaerm(js).join(' | ').slice(0, 300));

      // E10b Fern-Löschen: vorgemerktes Trinkgeld darf danach nicht wieder auftauchen.
      // Der Speicher ist voll, bis das Löschen Platz schafft (kc_voids_v040 steht auf der Löschliste).
      await p.evaluate(() => {
        localStorage.setItem('kc_voids_v040', '[]'); localStorage.removeItem('kc_tip_records');
        window.__vollSetzen({ schluessel: ['kc_tip_records'], solange: 'kc_voids_v040' });
        saveTipRecord(2, 'manual', null, 'E10');
        window.__vollSetzen(null); localStorage.setItem('kc_donation_records', JSON.stringify([{ id: 'SP-E10', amount: 1 }]));
        window.__vollSetzen({ schluessel: ['kc_tip_records'], solange: 'kc_voids_v040' });
      });
      const vorgemerkt = await p.evaluate(() => kcNachtragOffen());
      // r144 (H8): gelöscht wird nur in der Ruhe - kein Bon, kein offenes Fenster (hier die Meldung „Speicher voll“)
      await p.evaluate(() => { state.cart = []; document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } }); });
      befehl = 'datenbank_leeren';
      await p.waitForEvent('load', { timeout: 30000 }).catch(() => null); await p.waitForTimeout(1500);
      const nachher = await p.evaluate(() => ({ tipps: localStorage.getItem('kc_tip_records'), voids: localStorage.getItem('kc_voids_v040'), spenden: localStorage.getItem('kc_donation_records') }));
      pr(`${seite}: Fern-Löschen löscht auch die Spenden`, nachher.spenden === null, String(nachher.spenden));
      pr(`${seite}: E10 Fern-Löschen: vorgemerktes Trinkgeld wird nicht wieder hineingeschrieben`, vorgemerkt > 0 && nachher.voids === null && (nachher.tipps === null || JSON.parse(nachher.tipps).length === 0), JSON.stringify({ vorgemerkt, ...nachher }));
      await ctx.close();
    }

    for (const seite of ['pc-manager', 'schulung/pc-manager']) {
      console.log(`— ${seite} —`);
      const ctx = await ohneUebungszwang(b.newContext({ serviceWorkers: 'block', viewport: { width: 1400, height: 900 }, timezoneId: 'Europe/Berlin' }));
      await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
      await ctx.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await ctx.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
      await p.clock.setFixedTime(new Date('2026-12-20T15:30:00+01:00'));
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(3000);
      if (!(await p.evaluate(() => !!window.KCSupplierLink))) await p.addScriptTag({ url: `/${seite}/kc-supplier-link.js` }).catch(() => null);
      await p.waitForTimeout(300);
      const r = await p.evaluate(async () => {
        const out = { fehler: [] }; window.alert = () => {};
        const warte = (ms) => new Promise((x) => setTimeout(x, ms));
        const schritt = async (name, fn) => { try { await fn(); } catch (e) { out.fehler.push(name + ': ' + e.message); } };
        ['rRegister', 'rFrom', 'rTo', 'rOperator', 'rGroup', 'rPayment'].forEach((id) => { if (el(id)) el(id).value = ''; });
        // E1 Dashboard und Zusammensetzung
        await schritt('pfand', () => {
          const S = window.KCSalesImportCore, t = (o) => S.transaction({ registerId: 'KASSE-01', registerName: 'Kasse 1', time: '2026-12-20T14:00:00.000Z', method: 'cash', betraege: true, ...o });
          const gw = { id: 'grot', name: 'Glühwein rot', category: 'Heißgetränke', price: 3.5, qty: 1, deposits: [{ id: 'glas', name: 'Glaspfand', price: 2 }], lineTotal: 5.5 };
          const rk = { id: 'glasminus', name: 'Glasrückgabe', category: 'Pfand', price: -2, qty: 1, lineTotal: -2 };
          const st = (it) => ({ ...it, qty: -it.qty, lineTotal: -it.lineTotal });
          sales = [t({ transactionId: 'A', bon: '000001', type: 'sale', total: 5.5, items: [gw] }), t({ transactionId: 'B', bon: '000002', type: 'reversal', originalType: 'sale', total: -5.5, items: [st(gw)] }),
            t({ transactionId: 'C', bon: '000003', type: 'sale', total: -2, items: [rk] }), t({ transactionId: 'D', bon: '000004', type: 'reversal', originalType: 'sale', total: 2, items: [st(rk)] })];
          renderDashboard();
          out.kpiPfand = el('kpiDeposit').textContent.trim();
          out.zusammen = (el('umsatzZusammensetzung')?.textContent || '').replace(/\s+/g, ' ');
        });
        // E4 Stammdaten an die Kassen
        await schritt('vat', () => { receipt.vat = 'block'; out.vorgabe = window.KCKassenEinstellungen(settings).bonVorgabe; receipt.vat = 'summary'; out.vorgabeAlt = window.KCKassenEinstellungen(settings).bonVorgabe; receipt.vat = 'peritem'; });
        // Nachtrag: .kcpos-Datei enthält die bonVorgabe
        await schritt('kcpos', async () => {
          let datei = null; encryptObject = async (obj) => ({ klar: obj }); download = (name, text) => { datei = JSON.parse(text).klar; };
          managerUnlocked = true; receipt.diversSatz = '7'; receipt.vat = 'block';
          el('configPassword').value = 'test'; if (el('configRegister') && !el('configRegister').value && el('configRegister').options.length) el('configRegister').selectedIndex = 0;
          await el('createConfig').onclick(); await warte(300);
          out.kcpos = datei ? datei.settings?.bonVorgabe || null : 'keine Datei'; out.kcposSettings = datei ? datei.settings?.diversSatz === undefined : null;
          receipt.vat = 'peritem';
        });
        // E7 leeres Erinnerungsfeld
        await schritt('erinnerung', () => { el('sAbschlussErinnerung').value = ''; el('saveSettings').click(); out.erinnerung = settings.abschlussErinnerungSek; el('sAbschlussErinnerung').value = '0'; el('saveSettings').click(); out.erinnerungNull = settings.abschlussErinnerungSek; });
        // E8 Trinkgeld-Einzelliste und Export
        await schritt('trinkgeld', () => {
          managerTips = [{ id: 'T1', time: '2026-12-20T13:00:00.000Z', registerId: 'KASSE-01', registerName: 'Kasse 1', amount: 1, source: 'aufrunden' }, { id: 'T2', time: '2026-12-20T13:05:00.000Z', registerId: 'KASSE-01', registerName: 'Kasse 1', amount: -1, source: 'aufrunden-storno' }];
          el('rDataType').value = 'tips'; renderReport();
          out.tippListe = el('reportBody').textContent.replace(/\s+/g, ' ');
          out.tippExport = JSON.stringify(exportRows());
          el('rDataType').value = 'sales'; renderReport();
        });
        // E9 Lieferant erst nach gespeichertem Artikel
        await schritt('lieferant', async () => {
          out.lieferantGeladen = !!window.KCSupplierLink;
          const i = articles.findIndex((a) => a.id === 'grot'); loadArticle(i); await warte(200);
          const code = el('aId').value, sel = document.getElementById('kcSupplierSelect');
          const opt = [...(sel?.options || [])].find((o) => o.value && o.value !== sel.value); if (opt) sel.value = opt.value;
          const links = () => JSON.parse(localStorage.getItem('kcm_supplier_links_v1') || '{}')[code]?.supplier_ref_id || null;
          const vorher = links(); out.lieferantAuswahl = opt?.value || null;
          const tax = el('aTax'), alt = tax.value; tax.value = ''; if (tax.value !== '') { const leer = new Option('– bitte wählen –', ''); tax.add(leer, 0); tax.value = ''; }
          document.querySelector('#articleToolbar [data-cmd="save"]').click(); await warte(300);
          out.lieferantAbgelehnt = links(); out.lieferantVorher = vorher;
          tax.value = alt; document.querySelector('#articleToolbar [data-cmd="save"]').click(); await warte(300);
          out.lieferantGespeichert = links();
        });
        return out;
      });
      pr(`${seite}: Ablauf ohne Abbruch`, !r.fehler.length, r.fehler.join(' | '));
      pr(`${seite}: E1 Kachel „Pfandrückgaben“ nach Storno 0`, r.kpiPfand === '0', r.kpiPfand);
      pr(`${seite}: E1 Zusammensetzung: Pfand ausgegeben und zurückgezahlt je 0 Stück`, (r.zusammen.match(/(^|[^\d.,−-])0 Stück/g) || []).length === 2 && !/(\d[\d.]*[1-9]|[1-9]) Stück/.test(r.zusammen), (r.zusammen.match(/Pfand ausgegeben.{0,60}|Pfand zurückgezahlt.{0,60}/g) || []).join(' / '));
      pr(`${seite}: E4 Stammdaten an die Kassen enthalten die MwSt-Darstellung (nur gültige Werte)`, r.vorgabe && r.vorgabe.vat === 'block' && !(r.vorgabeAlt && 'vat' in r.vorgabeAlt), JSON.stringify([r.vorgabe, r.vorgabeAlt]));
      pr(`${seite}: .kcpos-Datei enthält Divers-Satz und MwSt-Darstellung (settings.bonVorgabe)`, r.kcpos && r.kcpos.diversSatz === '7' && r.kcpos.vat === 'block', JSON.stringify(r.kcpos));
      pr(`${seite}: E7 leeres Feld „Erinnerung … Sekunden“ = 30, ausdrücklich 0 bleibt 0`, r.erinnerung === 30 && r.erinnerungNull === 0, `${r.erinnerung} / ${r.erinnerungNull}`);
      pr(`${seite}: E8 Trinkgeld-Einzelliste lesbar („Aufrunden (Storno)“)`, /Trinkgeld · Aufrunden \(Storno\)/.test(r.tippListe || '') && !/aufrunden-storno/.test(r.tippListe || ''), (r.tippListe || '').slice(0, 160));
      pr(`${seite}: E8 CSV-/Excel-Export ohne rohen Namen`, /Aufrunden \(Storno\)/.test(r.tippExport || '') && !/aufrunden-storno/.test(r.tippExport || ''), (r.tippExport || '').slice(0, 160));
      pr(`${seite}: E9 abgelehnter Artikel (kein Steuersatz): Lieferant NICHT gespeichert`, r.lieferantGeladen && r.lieferantAuswahl && r.lieferantAbgelehnt === r.lieferantVorher, JSON.stringify({ g: r.lieferantGeladen, a: r.lieferantAuswahl, v: r.lieferantVorher, abgelehnt: r.lieferantAbgelehnt }));
      pr(`${seite}: E9 gespeicherter Artikel: Lieferant gespeichert`, r.lieferantGespeichert === r.lieferantAuswahl, String(r.lieferantGespeichert));
      pr(`${seite}: keine Skriptfehler`, ohneLaerm(js).length === 0, ohneLaerm(js).join(' | ').slice(0, 300));
      await ctx.close();
    }
  } catch (e) { pr('Testlauf ohne Abbruch', false, e.message.split('\n')[0]); } finally { await b.close(); server.close(); }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`); process.exit(f ? 1 : 0);
})();
