'use strict';
// PRÜFUNG FÜNF M14 (r150): „Erneut senden“ im PC-Manager darf an der Kasse nie doppelt Wechselgeld buchen.
// Die Kasse erkennt eine Übergabe an ihrer Buchungs-ID (pos/kc-finance-transfer-kasse.js, buchungsId).
// Vorher schickte der Knopf ein Kurzpaket mit der nackten correlation_id. Die Automatik schickt dagegen das
// volle Paket, bei geteilten Kassetten „correlation_id#KASSE“. Also andere ID, also doppelte Buchung.
// Jetzt muss der Knopf Byte für Byte dasselbe schicken wie die Automatik. Kein Netz, kein Browser.
const fs = require('fs'), path = require('path'), vm = require('vm');
const W = path.join(__dirname, '..');
const lies = (p) => { try { return fs.readFileSync(path.join(W, p), 'utf8'); } catch (e) { return ''; } };
let rot = 0, gesamt = 0;
const p = (n, ok, info) => { gesamt++; if (!ok) rot++; console.log(`${ok ? 'OK    ' : 'FEHLER'}  ${n}${info ? ' - ' + info : ''}`); };
function checksum(text) { let h = 2166136261; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16).padStart(8, '0'); }
const HEUTE = '2026-12-21';

function umgebung(items, { mitIntake = true, dienstWeg = false } = {}) {
  const store = {}, posts = [], feld = { textContent: '', className: '' };
  class Client { constructor() {} async _request(fn, body) {
    if (body.action === 'cash_transfer_list') return { items };
    if (body.action === 'cash_transfer_mark') return { ok: true };
    if (body.action === 'cash_count_list') return { items: [] };
    return {};
  } }
  const fb = { listCashTransfers: async () => ({ ok: true, items: [] }), markCashTransfer: async () => ({ ok: true }) };
  const win = { KCSupabase: { holeZugriffsToken: () => 'tok' }, KCCommunicationClient: Client, createKCFinanceBridge: () => fb };
  const document = { getElementById: (id) => (id === 'ftMeldung' ? feld : null), querySelectorAll: () => [], addEventListener() {} };
  win.document = document;
  const ctx = vm.createContext({
    window: win, document, localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    checksum, isBusinessDate: (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || ''), localBusinessDate: () => HEUTE,
    queueCashTransferPayload: async () => {},
    fetch: async (url, o) => {
      if (/finance-transfer\/queue/.test(url)) {
        if (dienstWeg) throw new TypeError('Failed to fetch');
        posts.push(JSON.parse(o.body)); return { ok: true, status: 200 };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    },
    console: { warn() {}, info() {}, log() {} }, setInterval: () => 0, setTimeout: () => 0,
    Date, JSON, Math, Number, String, Array, Error, TypeError, Object, Set, Promise, URL, encodeURIComponent,
  });
  if (mitIntake) vm.runInContext(lies('pc-manager/kc-money-butler-cloud-intake.js'), ctx);
  vm.runInContext(lies('pc-manager/kc-finance-uebergaben.js'), ctx);
  return { win, store, posts, feld };
}
function paket(extra) {
  const o = { format: 'KC_CASH_TRANSFER', version: 4, type: 'opening', registerId: 'KASSE-01', effectiveDate: HEUTE, total: 300,
    breakdown: { 50: 4, 20: 5 }, transferId: 'mb-tx-1', note: '', time: '2026-12-21T07:00:00Z', confirmationRequested: true, ...extra };
  o.checksum = checksum(JSON.stringify(o)); return o;
}
const zeile = (cp, extra = {}) => ({ id: 'row-1', status: 'manager_received', amount: cp.total, register_id: cp.registerId || 'KASSE-01',
  business_date: cp.effectiveDate, correlation_id: 'money-butler-cash-abc', created_at: '2026-12-21T07:00:00Z', payload: { cashPayload: cp }, ...extra });
const FREI = 'kcm_finance_transfers_freigegeben_v1';

(async () => {
  const quelle = lies('pc-manager/kc-finance-uebergaben.js'), intake = lies('pc-manager/kc-money-butler-cloud-intake.js');
  p('PC-Manager und Schulung gleich (beide Dateien)', quelle && quelle === lies('schulung/pc-manager/kc-finance-uebergaben.js') && intake === lies('schulung/pc-manager/kc-money-butler-cloud-intake.js'));
  p('Knopf hat keinen eigenen Kurzweg mehr zur Kasse', !/finance-transfer\/queue/.test(quelle));
  p('Automatik bietet erneutSenden an', /erneutSenden/.test(intake) && /KCMoneyButlerCloudIntake=\{[^}]*erneutSenden/.test(intake));
  p('Bausteine neu geladen (Weitergabe 1.5.2, Übergaben 1.4.1)',
    lies('pc-manager/index.html').includes('kc-money-butler-cloud-intake.js?build=1.5.2') && lies('schulung/pc-manager/index.html').includes('kc-money-butler-cloud-intake.js?build=1.5.2')
    && lies('pc-manager/dev-quick-access.js').includes('kc-finance-uebergaben.js?build=1.4.2') && lies('schulung/pc-manager/dev-quick-access.js').includes('kc-finance-uebergaben.js?build=1.4.2')
    && lies('pc-manager/index.html').includes('dev-quick-access.js?build=0.29.28'));
  p('Buildkennung r168 in Seite', lies('pos/index.html').includes('0.31.3.6-r187-schulung-sendet-nicht'));
  p('Test steht in der CI-Liste', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-fuenf-erneut-senden.test.cjs'));

  // 1. Eine Kasse: Knopf schickt genau, was die Automatik schickt
  let cp = paket();
  let a = umgebung([zeile(cp)]);
  await a.win.KCMoneyButlerCloudIntake.poll();
  let k = umgebung([zeile(cp)]);
  await k.win.KCFinanceUebergaben.freigeben('row-1', zeile(cp));
  p('Eine Kasse: Automatik hat gesendet', a.posts.length === 1, String(a.posts.length));
  p('Eine Kasse: Knopf sendet dasselbe (ID und Paket)', k.posts.length === 1 && JSON.stringify(k.posts) === JSON.stringify(a.posts), JSON.stringify(k.posts[0] || {}).slice(0, 160));
  p('Eine Kasse: volles Paket mit Stückelung', !!k.posts[0]?.payload?.breakdown && k.posts[0]?.payload?.format === 'KC_CASH_TRANSFER');
  p('Eine Kasse: als weitergegeben gemerkt', !!JSON.parse(k.store[FREI] || '{}')['row-1']);
  p('Eine Kasse: grüne Meldung', /erneut gesendet/.test(k.feld.textContent) && /ok/.test(k.feld.className), k.feld.textContent);

  // 2. Geteilte Kassette: je Kasse „correlation_id#KASSE“ mit vollem Paket – wie die Automatik
  cp = paket({ scope: 'split', registerIds: ['KASSE-01', 'KASSE-02'], total: 600, breakdown: { 50: 8, 20: 10 }, split: { lose: {}, rollen: {} } });
  a = umgebung([zeile(cp)]); await a.win.KCMoneyButlerCloudIntake.poll();
  k = umgebung([zeile(cp)]); await k.win.KCFinanceUebergaben.freigeben('row-1', zeile(cp));
  p('Kassette: Automatik sendet an beide Kassen', a.posts.map((x) => x.transferId).join(',') === 'money-butler-cash-abc#KASSE-01,money-butler-cash-abc#KASSE-02', a.posts.map((x) => x.transferId).join(','));
  p('Kassette: Knopf sendet dasselbe (gleiche IDs je Kasse)', JSON.stringify(k.posts) === JSON.stringify(a.posts), k.posts.map((x) => x.transferId).join(','));
  p('Kassette: Paket behält die Aufteilung', k.posts.every((x) => x.payload?.scope === 'split' && Array.isArray(x.payload?.registerIds)));

  // 3. Vergangener Tag: nichts senden, rot melden
  cp = paket({ effectiveDate: '2026-12-20' });
  k = umgebung([zeile(cp)]); await k.win.KCFinanceUebergaben.freigeben('row-1', zeile(cp));
  p('Vergangener Tag: nichts gesendet, roter Hinweis', k.posts.length === 0 && /fehler/.test(k.feld.className) && /vergangenen Tag/.test(k.feld.textContent), k.feld.textContent);

  // 4. Manager-Dienst aus: rot, nicht als weitergegeben gemerkt
  cp = paket();
  k = umgebung([zeile(cp)], { dienstWeg: true }); await k.win.KCFinanceUebergaben.freigeben('row-1', zeile(cp));
  p('Dienst aus: Hinweis auf das schwarze Fenster', /schwarze Fenster/.test(k.feld.textContent) && /fehler/.test(k.feld.className), k.feld.textContent);
  p('Dienst aus: nicht als weitergegeben gemerkt', !JSON.parse(k.store[FREI] || '{}')['row-1']);

  // 5. Weitergabe-Baustein nicht geladen: kein Notweg mit Kurzpaket, sondern Hinweis
  k = umgebung([zeile(cp)], { mitIntake: false }); await k.win.KCFinanceUebergaben.freigeben('row-1', zeile(cp));
  p('Baustein fehlt: nichts gesendet, roter Hinweis', k.posts.length === 0 && /neu laden/.test(k.feld.textContent));

  // 6. Kaputter Datensatz (ohne Money-Butler-Paket): nichts senden
  k = umgebung([]); await k.win.KCFinanceUebergaben.freigeben('row-1', { id: 'row-1', register_id: 'KASSE-01', amount: 40, correlation_id: 'x', payload: {} });
  p('Ohne Money-Butler-Paket: nichts gesendet, Grund genannt', k.posts.length === 0 && /KC_CASH_TRANSFER/.test(k.feld.textContent), k.feld.textContent);

  console.log(`\n${gesamt - rot}/${gesamt} bestanden${rot ? `, ${rot} FEHLER` : ''}`);
  process.exit(rot ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
