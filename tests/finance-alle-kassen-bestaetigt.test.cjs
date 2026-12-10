'use strict';
// KC-FINANCE-ALLE-KASSEN-BESTAETIGT (10.12.2026, Fund Hansi: Kasse 1 hatte das Wechselgeld nicht bestätigt, die Übergabe stand trotzdem auf
// „✅ Von der Kasse bestätigt“). Eine Geldkassette für mehrere Kassen gilt erst als bestätigt, wenn jede Zielkasse bestätigt hat.
// Unbekannt (Manager-Dienst nicht abrufbar) ist nie „bestätigt“ (Regel 11). Einzelne Kasse wie bisher. Kein Netz.
const fs = require('fs'), path = require('path'), vm = require('vm');
const W = path.join(__dirname, '..');
const lies = (p) => fs.readFileSync(path.join(W, p), 'utf8');
let rot = 0;
const p = (n, ok, info) => { if (!ok) rot++; console.log(`${ok ? 'OK    ' : 'FEHLER'}  ${n}${info ? ' - ' + info : ''}`); };

function lade({ bestaetigungenNeu, alleBestaetigungen, dienstWeg = false, transfers }) {
  const markiert = [];
  const speicher = {};
  const fb = {
    listCashTransfers: async () => ({ ok: true, items: transfers }),
    markCashTransfer: async (id, status) => { markiert.push([id, status]); return { ok: true }; },
  };
  const win = {
    KCCommunicationClient: function () {}, createKCFinanceBridge: () => fb,
    KCSupabase: { holeZugriffsToken: async () => 't' },
  };
  const ctx = {
    window: win, console, URL, Date, JSON, Math, Set, Array, String, Number, Promise,
    setInterval: () => 0, setTimeout: () => 0, encodeURIComponent,
    localStorage: { getItem: (k) => speicher[k] ?? null, setItem: (k, v) => { speicher[k] = String(v); } },
    document: { getElementById: () => null, querySelectorAll: () => [] },
    fetch: async (url) => {
      if (dienstWeg) throw new Error('weg');
      if (/gelduebergaben-bestaetigungen-abholen/.test(url)) return { ok: true, json: async () => ({ abgefragtUm: '2026-12-10T12:00:00Z', bestaetigungen: bestaetigungenNeu }) };
      if (/cash-transfer-confirmations\?since=/.test(url)) return { ok: true, json: async () => ({ bestaetigungen: alleBestaetigungen }) };
      return { ok: false, json: async () => ({}) };
    },
  };
  vm.runInNewContext(lies('pc-manager/kc-finance-uebergaben.js'), ctx);
  return { api: win.KCFinanceUebergaben, markiert };
}
const kassette = { id: 'T1', status: 'manager_received', created_at: '2026-12-10T07:14:56Z', correlation_id: 'money-butler-cash-abc',
  payload: { cashPayload: { scope: 'split', registerIds: ['KASSE-01', 'KASSE-02'], total: 1120 } } };
const einzeln = { id: 'T2', status: 'manager_received', created_at: '2026-12-10T07:00:00Z', correlation_id: 'money-butler-cash-xyz',
  payload: { cashPayload: { scope: 'register', registerId: 'KASSE-01', total: 300 } } };
const b = (kasse, id = 'money-butler-cash-abc') => ({ registerId: kasse, amount: 560, transferId: `${id}#${kasse}`, confirmedAt: '2026-12-10T10:01:57Z' });

(async () => {
  p('Neue Fassung in Kasse und Schulung gleich', lies('pc-manager/kc-finance-uebergaben.js') === lies('schulung/pc-manager/kc-finance-uebergaben.js'));
  p('PC-Manager lädt die neue Fassung', lies('pc-manager/dev-quick-access.js').includes('kc-finance-uebergaben.js?build=1.3.0') && lies('schulung/pc-manager/dev-quick-access.js').includes('kc-finance-uebergaben.js?build=1.3.0'));

  // 1. Fall vom 10.12.: nur Kasse 2 bestätigt → nicht „bestätigt“
  let r = lade({ bestaetigungenNeu: [b('KASSE-02')], alleBestaetigungen: [b('KASSE-02')], transfers: [kassette] });
  await r.api.bestaetigungenAbholenUndMelden();
  p('Kassette: nur eine von zwei Kassen bestätigt → bleibt „wartet“', r.markiert.length === 0, JSON.stringify(r.markiert));

  // 2. danach bestätigt auch Kasse 1 → jetzt „bestätigt“
  r = lade({ bestaetigungenNeu: [b('KASSE-01')], alleBestaetigungen: [b('KASSE-02'), b('KASSE-01')], transfers: [kassette] });
  await r.api.bestaetigungenAbholenUndMelden();
  p('Kassette: beide Kassen bestätigt → „bestätigt“', JSON.stringify(r.markiert) === JSON.stringify([['T1', 'handed_to_register']]), JSON.stringify(r.markiert));

  // 3. Bestätigung einer ANDEREN Übergabe zählt nicht
  r = lade({ bestaetigungenNeu: [b('KASSE-02')], alleBestaetigungen: [b('KASSE-02'), b('KASSE-01', 'money-butler-cash-alt')], transfers: [kassette] });
  await r.api.bestaetigungenAbholenUndMelden();
  p('Bestätigung einer anderen Übergabe zählt nicht', r.markiert.length === 0);

  // 4. Manager-Dienst liefert die Liste nicht → nie „bestätigt“ (Regel 11)
  p('Liste nicht abrufbar → nicht bestätigt', (await lade({ bestaetigungenNeu: [], alleBestaetigungen: null, transfers: [] }).api.alleKassenBestaetigt(kassette)) === false);
  p('Manager-Dienst weg → nicht bestätigt', (await lade({ bestaetigungenNeu: [], alleBestaetigungen: [], dienstWeg: true, transfers: [] }).api.alleKassenBestaetigt(kassette)) === false);

  // 5. einzelne Kasse wie bisher: eine Bestätigung genügt
  r = lade({ bestaetigungenNeu: [b('KASSE-01', 'money-butler-cash-xyz')], alleBestaetigungen: [], transfers: [einzeln] });
  await r.api.bestaetigungenAbholenUndMelden();
  p('Einzelne Kasse: eine Bestätigung genügt (wie bisher)', JSON.stringify(r.markiert) === JSON.stringify([['T2', 'handed_to_register']]), JSON.stringify(r.markiert));

  console.log(rot ? `\n${rot} Fehler` : '\nKC-FINANCE-ALLE-KASSEN-BESTAETIGT: alle Pruefungen OK');
  process.exit(rot ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
