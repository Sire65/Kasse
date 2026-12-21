'use strict';
// PRÜFUNG FÜNF M15: Die Server-Funktion kc-finance-bridge darf Geld-Datensätze über correlation_id nicht still überschreiben.
// Der echte Funktionscode läuft hier in Node mit nachgestellter Datenbank. Kein Netz, keine echten Daten.
//  - Wiederholung mit gleichem Inhalt → OK mit dem bestehenden Datensatz, Status bleibt.
//  - Schon verarbeitet (weitergegeben, vom Manager übernommen, in die Verwaltung übernommen) und Inhalt anders → 409.
//  - Noch nicht verarbeitet → Korrektur wie bisher möglich, Status wird nie zurückgesetzt.
//  - ID einer anderen Organisation → 409, nichts geschrieben.
const fs = require('fs'), path = require('path'), vm = require('vm');
const { stripTypeScriptTypes } = require('node:module');
const W = path.join(__dirname, '..');
const lies = (p) => { try { return fs.readFileSync(path.join(W, p), 'utf8'); } catch (e) { return ''; } };
let rot = 0, gesamt = 0;
const p = (n, ok, info) => { gesamt++; if (!ok) rot++; console.log(`${ok ? 'OK    ' : 'FEHLER'}  ${n}${info ? ' - ' + info : ''}`); };
const quelle = lies('supabase/functions/kc-finance-bridge/index.ts');

function lade(db) {
  const js = stripTypeScriptTypes(quelle.replace(/^import \{ createClient \} from 'npm:@supabase\/supabase-js@2';/m, 'const createClient=globalThis.__createClient;'));
  let handler = null;
  const ctx = { Response, JSON, String, Number, Math, Array, Object, Promise, Date, RegExp, crypto: globalThis.crypto, console,
    Deno: { env: { get: () => 'x' }, serve: (h) => { handler = h; } }, __createClient: () => db };
  ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(js, ctx);
  return handler;
}
// Nachgestellte Datenbank mit select/eq/is/in/insert/update/upsert, einzigartiger correlation_id je Tabelle.
function fakeDb(start) {
  const t = JSON.parse(JSON.stringify(start));
  t.kc_core_user_links = [{ org_id: 'org1', person_id: 'p1', core_role: 'admin', active: true, user_id: 'u1' }];
  t.kc_communication_programs = [{ id: 'kc-money-butler', status: 'active', permissions: { canSend: true } }];
  let nextId = 100; const schreib = [];
  function q(name) {
    let rows = () => (t[name] || []); const filter = []; let op = 'select', werte = null;
    const passt = (r) => filter.every((f) => f(r));
    const run = () => {
      if (op === 'insert') {
        if ((t[name] || []).some((r) => r.correlation_id === werte.correlation_id)) return { data: null, error: { code: '23505', message: 'duplicate key value' } };
        const neu = { id: nextId++, ...werte }; (t[name] = t[name] || []).push(neu); schreib.push(['insert', name]); return { data: neu, error: null, liste: [neu] };
      }
      if (op === 'upsert') {
        const i = (t[name] || []).findIndex((r) => r.correlation_id === werte.correlation_id);
        schreib.push(['upsert', name]);
        if (i >= 0) { t[name][i] = { ...t[name][i], ...werte }; return { data: t[name][i], error: null, liste: [t[name][i]] }; }
        const neu = { id: nextId++, ...werte }; (t[name] = t[name] || []).push(neu); return { data: neu, error: null, liste: [neu] };
      }
      if (op === 'update') {
        const treffer = rows().filter(passt); treffer.forEach((r) => Object.assign(r, werte)); if (treffer.length) schreib.push(['update', name]);
        return { data: treffer[0] || null, error: null, liste: treffer };
      }
      const l = rows().filter(passt); return { data: l[0] || null, error: null, liste: l };
    };
    const api = {
      select() { return api; }, order() { return api; }, limit() { return api; },
      eq(k, v) { filter.push((r) => String(r[k]) === String(v)); return api; },
      in(k, v) { filter.push((r) => v.map(String).includes(String(r[k]))); return api; },
      is(k, v) { filter.push((r) => (r[k] ?? null) === v); return api; },
      lt(k, v) { filter.push((r) => String(r[k]) < String(v)); return api; },
      insert(w) { op = 'insert'; werte = w; return api; },
      upsert(w) { op = 'upsert'; werte = w; return api; },
      update(w) { op = 'update'; werte = w; return api; },
      maybeSingle() { const r = run(); return Promise.resolve({ data: r.data, error: r.error }); },
      single() { const r = run(); return Promise.resolve({ data: r.data, error: r.error || (r.data ? null : { message: 'no row' }) }); },
      then(res, rej) { const r = run(); return Promise.resolve({ data: r.liste || [], error: r.error }).then(res, rej); },
    };
    return api;
  }
  return { t, schreib, auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) }, from: (n) => q(n) };
}
async function rufe(db, body) {
  const h = lade(db);
  const a = await h(new Request('http://x/', { method: 'POST', headers: { authorization: 'Bearer gut', 'content-type': 'application/json' }, body: JSON.stringify(body) }));
  return { status: a.status, daten: await a.json() };
}
const TR = 'kc_finance_cash_transfers', CO = 'kc_finance_cash_counts', CR = 'kc_finance_closing_reports';
const uebergabe = (extra = {}) => ({ action: 'cash_transfer_create', registerId: 'KASSE-01', amount: 300, businessDate: '2026-12-21', correlationId: 'mb-cash-1', variables: { a: 1 }, ...extra });
const zaehlung = (extra = {}) => ({ action: 'cash_count_create', countId: 'c-1', registerId: 'KASSE-01', businessDate: '2026-12-21', actualCash: 480, ...extra });
const abschluss = (extra = {}) => ({ action: 'closing_report_upsert', correlationId: 'cl-1', registerId: 'KASSE-01', businessDate: '2026-12-21', expectedCash: 482, actualCash: 480, difference: -2, ...extra });

(async () => {
  p('kein upsert mehr über correlation_id', !/upsert\([^)]*onConflict:'correlation_id'/.test(quelle));
  p('Regel steht als Kommentar an der Quelle', /KC-F-M15/.test(quelle));
  p('Test steht in der CI-Liste', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-fuenf-finance-bridge-schreiben.test.cjs'));

  // ---- Übergaben ----
  let db = fakeDb({});
  let r = await rufe(db, uebergabe());
  p('Übergabe neu: angelegt mit pending_manager', r.status === 200 && db.t[TR].length === 1 && db.t[TR][0].status === 'pending_manager', JSON.stringify(r.daten));
  db.t[TR][0].status = 'handed_to_register'; db.t[TR][0].handed_to_register_at = '2026-12-21T09:00:00Z';
  r = await rufe(db, uebergabe());
  p('Übergabe wiederholt (gleich): OK, Status bleibt „weitergegeben“', r.status === 200 && r.daten.ok && db.t[TR][0].status === 'handed_to_register', `${r.status} ${db.t[TR][0].status}`);
  r = await rufe(db, uebergabe({ amount: 999 }));
  p('Übergabe nach Weitergabe mit anderem Betrag: 409, nichts geändert', r.status === 409 && db.t[TR][0].amount === 300 && db.t[TR][0].status === 'handed_to_register', `${r.status} ${JSON.stringify(r.daten)}`);
  db = fakeDb({});
  await rufe(db, uebergabe());
  r = await rufe(db, uebergabe({ amount: 350 }));
  p('Übergabe noch offen: Korrektur möglich, bleibt pending_manager', r.status === 200 && db.t[TR][0].amount === 350 && db.t[TR][0].status === 'pending_manager', `${r.status} ${db.t[TR][0].amount}`);
  db = fakeDb({ [TR]: [{ id: 1, org_id: 'org2', correlation_id: 'mb-cash-1', register_id: 'X', amount: 10, status: 'pending_manager' }] });
  r = await rufe(db, uebergabe());
  p('Übergabe mit ID einer anderen Organisation: 409, nichts geschrieben', r.status === 409 && db.t[TR][0].org_id === 'org2' && db.t[TR][0].amount === 10 && db.schreib.length === 0, `${r.status} ${JSON.stringify(db.schreib)}`);

  // ---- Zählungen ----
  db = fakeDb({});
  r = await rufe(db, zaehlung());
  p('Zählung neu: angelegt', r.status === 200 && db.t[CO].length === 1);
  db.t[CO][0].status = 'manager_received'; db.t[CO][0].manager_received_at = '2026-12-21T22:00:00Z';
  r = await rufe(db, zaehlung());
  p('Zählung wiederholt (gleich): OK, bleibt übernommen', r.status === 200 && db.t[CO][0].status === 'manager_received');
  r = await rufe(db, zaehlung({ actualCash: 500 }));
  p('Zählung nach Übernahme mit anderem Betrag: 409, nichts geändert', r.status === 409 && db.t[CO][0].actual_cash === 480, String(r.status));
  db = fakeDb({});
  await rufe(db, zaehlung());
  r = await rufe(db, zaehlung({ actualCash: 470 }));
  p('Zählung noch nicht übernommen: Korrektur möglich', r.status === 200 && db.t[CO][0].actual_cash === 470);

  // ---- Abschlussberichte ----
  db = fakeDb({});
  r = await rufe(db, abschluss());
  p('Abschluss neu: angelegt', r.status === 200 && db.t[CR].length === 1);
  r = await rufe(db, abschluss({ actualCash: 482, difference: 0 }));
  p('Abschluss vor Übernahme: Nachzählung ändert Ist-Werte (wie bisher)', r.status === 200 && db.t[CR][0].actual_cash === 482 && db.t[CR][0].difference === 0);
  db.t[CR][0].verwaltung_imported_at = '2026-12-22T08:00:00Z';
  const vorher = db.schreib.length;
  r = await rufe(db, abschluss({ actualCash: 482, difference: 0, payload: { neu: true } }));
  p('Abschluss nach Übernahme, gleicher Betrag (Abgleich wiederholt): OK ohne Schreiben', r.status === 200 && r.daten.ok && db.schreib.length === vorher, `${r.status} ${db.schreib.length - vorher}`);
  r = await rufe(db, abschluss({ actualCash: 400, difference: -82 }));
  p('Abschluss nach Übernahme, anderer Betrag: 409, Verwaltungsstand bleibt', r.status === 409 && db.t[CR][0].actual_cash === 482 && db.t[CR][0].verwaltung_imported_at, String(r.status));
  db = fakeDb({ [CR]: [{ id: 1, org_id: 'org2', correlation_id: 'cl-1', register_id: 'K', business_date: '2026-12-21', expected_cash: 1, actual_cash: 1, difference: 0 }] });
  r = await rufe(db, abschluss());
  p('Abschluss mit ID einer anderen Organisation: 409, nichts geschrieben', r.status === 409 && db.schreib.length === 0 && db.t[CR][0].org_id === 'org2');

  // ---- Betragsvergleich robust (Datenbank liefert numeric als Text) ----
  db = fakeDb({ [TR]: [{ id: 1, org_id: 'org1', correlation_id: 'mb-cash-1', register_id: 'KASSE-01', amount: '300.00', business_date: '2026-12-21', status: 'handed_to_register' }] });
  r = await rufe(db, uebergabe());
  p('„300.00“ aus der Datenbank gleich 300: Wiederholung OK', r.status === 200 && db.t[TR][0].status === 'handed_to_register', String(r.status));

  console.log(`\n${gesamt - rot}/${gesamt} bestanden${rot ? `, ${rot} FEHLER` : ''}`);
  process.exit(rot ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
