'use strict';
// PRÜFUNG FÜNF M13 (r149): Bestätigungen von Geldübergaben dürfen nicht verloren gehen.
// Vorher setzte der PC-Manager den Merker „zuletzt abgeholt“ VOR der Verarbeitung und verschluckte Fehler.
// War Supabase oder der Manager-Dienst kurz weg, blieb die Übergabe für immer auf „wartet auf Bestätigung“.
// Jetzt: Merker erst nach Erfolg, Fehler sichtbar (Regel 11), nächster Abruf versucht es erneut. Kein Netz, kein Browser.
const fs = require('fs'), path = require('path'), vm = require('vm');
const W = path.join(__dirname, '..');
const lies = (p) => { try { return fs.readFileSync(path.join(W, p), 'utf8'); } catch (e) { return ''; } };
const KEY = 'kcm_finance_letzte_bestaetigung_v1';
let rot = 0, gesamt = 0;
const p = (n, ok, info) => { gesamt++; if (!ok) rot++; console.log(`${ok ? 'OK    ' : 'FEHLER'}  ${n}${info ? ' - ' + info : ''}`); };

// Eine Umgebung, deren Verhalten pro Aufruf umgestellt werden kann (Zustand bleibt erhalten wie im echten Browser).
function umgebung(transfers) {
  const z = {
    speicher: {}, markiert: [], urls: [], feld: { textContent: '', className: '' },
    liste: 'ok', // ok | wirft | nichtok
    markieren: 'ok', // ok | wirft | nichtok
    dienst: 'ok', // ok | weg
    alleDienst: 'ok', // ok | weg   (Liste aller Bestätigungen für geteilte Kassetten)
    neu: [], alle: [], abgefragtUm: '2026-12-21T12:00:00Z',
  };
  const fb = {
    listCashTransfers: async () => {
      if (z.liste === 'wirft') throw new Error('Netz weg');
      if (z.liste === 'nichtok') return { ok: false, error: 'UNAUTHORIZED' };
      return { ok: true, items: transfers.filter((t) => t.status === 'manager_received') };
    },
    markCashTransfer: async (id, status) => {
      if (z.markieren === 'wirft') throw new Error('Netz weg');
      if (z.markieren === 'nichtok') return { ok: false, error: 'SERVER' };
      z.markiert.push([id, status]); const t = transfers.find((x) => x.id === id); if (t) t.status = status; return { ok: true };
    },
  };
  const win = { KCCommunicationClient: function () {}, createKCFinanceBridge: () => fb, KCSupabase: { holeZugriffsToken: async () => 't' } };
  const ctx = {
    window: win, console, URL, Date, JSON, Math, Set, Array, String, Number, Promise, Error,
    setInterval: () => 0, setTimeout: () => 0, encodeURIComponent,
    localStorage: { getItem: (k) => z.speicher[k] ?? null, setItem: (k, v) => { z.speicher[k] = String(v); } },
    document: { getElementById: (id) => (id === 'ftMeldung' ? z.feld : null), querySelectorAll: () => [] },
    fetch: async (url) => {
      z.urls.push(url);
      if (/gelduebergaben-bestaetigungen-abholen/.test(url)) {
        if (z.dienst === 'weg') throw new Error('Failed to fetch');
        return { ok: true, json: async () => ({ abgefragtUm: z.abgefragtUm, bestaetigungen: z.neu }) };
      }
      if (/cash-transfer-confirmations\?since=/.test(url)) {
        if (z.alleDienst === 'weg') throw new Error('Failed to fetch');
        return { ok: true, json: async () => ({ bestaetigungen: z.alle }) };
      }
      return { ok: false, json: async () => ({}) };
    },
  };
  vm.runInNewContext(lies('pc-manager/kc-finance-uebergaben.js'), ctx);
  z.api = win.KCFinanceUebergaben;
  z.merker = () => z.speicher[KEY];
  return z;
}
const einzeln = () => ({ id: 'T1', status: 'manager_received', created_at: '2026-12-21T08:00:00Z', correlation_id: 'mb-cash-1',
  payload: { cashPayload: { scope: 'register', registerId: 'KASSE-01', total: 300 } } });
const kassette = () => ({ id: 'T2', status: 'manager_received', created_at: '2026-12-21T08:00:00Z', correlation_id: 'mb-cash-2',
  payload: { cashPayload: { scope: 'split', registerIds: ['KASSE-01', 'KASSE-02'], total: 600 } } });
const b = (kasse, id) => ({ registerId: kasse, amount: 300, transferId: `${id}#${kasse}`, confirmedAt: '2026-12-21T10:00:00Z' });

(async () => {
  const quelle = lies('pc-manager/kc-finance-uebergaben.js');
  p('PC-Manager und Schulung gleich', quelle && quelle === lies('schulung/pc-manager/kc-finance-uebergaben.js'));
  p('PC-Manager lädt Fassung 1.4.1', lies('pc-manager/dev-quick-access.js').includes('kc-finance-uebergaben.js?build=1.4.2')
    && lies('schulung/pc-manager/dev-quick-access.js').includes('kc-finance-uebergaben.js?build=1.4.2'));
  p('Schnellzugang neu geladen (0.29.28)', lies('pc-manager/index.html').includes('dev-quick-access.js?build=0.29.28'));
  p('kein verschlucktes .catch(() => null) mehr', !/catch\(\(\)\s*=>\s*null\)/.test(quelle));
  p('Buildkennung r168 in Seite', lies('pos/index.html').includes('0.31.3.6-r187-schulung-sendet-nicht'));
  p('Test steht in der CI-Liste', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-fuenf-finance-bestaetigung.test.cjs'));

  // 1. Supabase-Liste wirft → Merker bleibt, roter Hinweis, nächster Abruf holt nach
  let z = umgebung([einzeln()]);
  z.neu = [b('KASSE-01', 'mb-cash-1')]; z.liste = 'wirft';
  await z.api.bestaetigungenAbholenUndMelden();
  p('Liste nicht abrufbar: Merker NICHT weitergesetzt', z.merker() === undefined, String(z.merker()));
  p('Liste nicht abrufbar: roter Hinweis sichtbar', /fehler/.test(z.feld.className) && /erneut versucht/.test(z.feld.textContent), z.feld.textContent);
  p('Liste nicht abrufbar: nichts markiert', z.markiert.length === 0);
  z.liste = 'ok';
  await z.api.bestaetigungenAbholenUndMelden();
  p('Nächster Abruf: Übergabe jetzt bestätigt', JSON.stringify(z.markiert) === JSON.stringify([['T1', 'handed_to_register']]), JSON.stringify(z.markiert));
  p('Nächster Abruf: Merker gesetzt', z.merker() === '2026-12-21T12:00:00Z', String(z.merker()));

  // 2. Liste antwortet „nicht ok“ (z. B. abgemeldet)
  z = umgebung([einzeln()]); z.neu = [b('KASSE-01', 'mb-cash-1')]; z.liste = 'nichtok';
  await z.api.bestaetigungenAbholenUndMelden();
  p('Liste „nicht ok“: Merker bleibt, Hinweis nennt Grund', z.merker() === undefined && /UNAUTHORIZED/.test(z.feld.textContent), z.feld.textContent);

  // 3. Status setzen scheitert (Antwort nicht ok, dann Ausnahme)
  for (const art of ['nichtok', 'wirft']) {
    z = umgebung([einzeln()]); z.neu = [b('KASSE-01', 'mb-cash-1')]; z.markieren = art;
    await z.api.bestaetigungenAbholenUndMelden();
    p(`Status setzen „${art}“: Merker bleibt`, z.merker() === undefined, String(z.merker()));
    p(`Status setzen „${art}“: Hinweis sichtbar`, /fehler/.test(z.feld.className));
    z.markieren = 'ok';
    await z.api.bestaetigungenAbholenUndMelden();
    p(`Status setzen „${art}“: zweiter Versuch klappt`, z.markiert.length === 1 && z.merker() === '2026-12-21T12:00:00Z');
  }

  // 4. Geteilte Kassette, Liste aller Bestätigungen nicht abrufbar → unbekannt, nicht weiter
  z = umgebung([kassette()]);
  z.neu = [b('KASSE-01', 'mb-cash-2'), b('KASSE-02', 'mb-cash-2')]; z.alle = z.neu; z.alleDienst = 'weg';
  await z.api.bestaetigungenAbholenUndMelden();
  p('Kassette, Stand unbekannt: nicht bestätigt, Merker bleibt', z.markiert.length === 0 && z.merker() === undefined);
  z.alleDienst = 'ok';
  await z.api.bestaetigungenAbholenUndMelden();
  p('Kassette, Stand wieder abrufbar: einmal bestätigt, Merker gesetzt', JSON.stringify(z.markiert) === JSON.stringify([['T2', 'handed_to_register']]) && z.merker() === '2026-12-21T12:00:00Z', JSON.stringify(z.markiert));

  // 5. Geteilte Kassette, erst eine Kasse bestätigt → kein Fehler, Merker darf weiter (die zweite Bestätigung prüft neu)
  z = umgebung([kassette()]);
  z.neu = [b('KASSE-01', 'mb-cash-2')]; z.alle = [b('KASSE-01', 'mb-cash-2')];
  await z.api.bestaetigungenAbholenUndMelden();
  p('Kassette halb bestätigt: wartet weiter, kein roter Hinweis', z.markiert.length === 0 && !/fehler/.test(z.feld.className));
  p('Kassette halb bestätigt: Merker weitergesetzt', z.merker() === '2026-12-21T12:00:00Z');
  z.neu = [b('KASSE-02', 'mb-cash-2')]; z.alle = [b('KASSE-01', 'mb-cash-2'), b('KASSE-02', 'mb-cash-2')]; z.abgefragtUm = '2026-12-21T12:05:00Z';
  await z.api.bestaetigungenAbholenUndMelden();
  p('Zweite Kasse bestätigt: Kassette bestätigt', z.markiert.length === 1 && z.merker() === '2026-12-21T12:05:00Z');
  p('Merker wird beim Abruf mitgeschickt', z.urls.some((u) => u.includes('seit=2026-12-21T12%3A00%3A00Z')));

  // 6. Manager-Dienst aus → Merker bleibt, kein Absturz
  z = umgebung([einzeln()]); z.speicher[KEY] = '2026-12-21T09:00:00Z'; z.dienst = 'weg';
  await z.api.bestaetigungenAbholenUndMelden();
  p('Manager-Dienst aus: Merker unverändert', z.merker() === '2026-12-21T09:00:00Z');

  // 7. Nichts Neues → Merker geht weiter, kein Hinweis
  z = umgebung([einzeln()]); z.neu = [];
  await z.api.bestaetigungenAbholenUndMelden();
  p('Nichts Neues: Merker weiter, kein Hinweis', z.merker() === '2026-12-21T12:00:00Z' && z.feld.textContent === '');

  // 8. Alte Schnittstelle bleibt: alleKassenBestaetigt liefert weiter true/false
  z = umgebung([kassette()]); z.alle = [b('KASSE-01', 'mb-cash-2')];
  p('alleKassenBestaetigt bleibt true/false', (await z.api.alleKassenBestaetigt(kassette())) === false && (await z.api.alleKassenBestaetigt(einzeln())) === true);

  console.log(`\n${gesamt - rot}/${gesamt} bestanden${rot ? `, ${rot} FEHLER` : ''}`);
  process.exit(rot ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
