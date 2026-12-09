'use strict';
// KC-STECHUHR-GEMEINSAMER-STAND (09.12.2026): Ein Stempel an Kasse 2 aendert im Manager nur den
// gemeinsamen Stempelstand (sharedState), nicht Paketkennung oder Personenzahl. Die Kasse muss das
// Paket trotzdem neu uebernehmen, sonst schlaegt sie bei derselben Person erneut "Kommen" vor.
const fs = require('fs');
const vm = require('vm');
let f = 0;
const pr = (t, ok, d) => { console.log(`${ok ? 'OK ' : 'FEHLER'} ${t}${ok ? '' : ' - ' + (d || '')}`); if (!ok) f++; };

async function lauf(datei) {
  const quelle = fs.readFileSync(datei, 'utf8');
  const speicher = new Map();
  const localStorage = { getItem: (k) => (speicher.has(k) ? speicher.get(k) : null), setItem: (k, v) => speicher.set(k, String(v)), removeItem: (k) => speicher.delete(k) };
  let antwort = null; let meldungen = 0;
  const win = {
    localStorage, addEventListener() {}, dispatchEvent: (e) => { if (e.type === 'kc-zeiterfassung-zugaenge') meldungen++; },
  };
  const ctx = vm.createContext({
    window: win, localStorage, console, JSON, Promise, Array, Object, String, Map, Set,
    AbortSignal: { timeout: () => undefined }, setInterval: () => 0,
    CustomEvent: class { constructor(type) { this.type = type; } },
    fetch: async () => ({ ok: true, json: async () => JSON.parse(JSON.stringify(antwort)) }),
  });
  vm.runInContext(quelle, ctx);
  const sync = win.KCMasterDataSync;
  const paket = (shared) => ({ vorhanden: true, settings: { zeiterfassung: {
    schema: 'KC_TIME_CLOCK_CONFIG_V1', packageId: 'P1', people: [{ id: 'a', credential: 'KC-0007' }], sharedState: shared } } });

  antwort = paket([]); await sync.aktualisieren();
  const nach1 = meldungen;
  pr(`${datei}: erstes Paket wird uebernommen`, nach1 === 1, String(nach1));

  await sync.aktualisieren();
  pr(`${datei}: unveraendertes Paket loest keine erneute Uebernahme aus`, meldungen === nach1, String(meldungen));

  antwort = paket([{ personId: 'a', kind: 'in', at: '2026-12-09T13:00:00.000Z', registerId: 'K2' }]);
  await sync.aktualisieren();
  pr(`${datei}: neuer Stempel einer anderen Kasse wird uebernommen`, meldungen === nach1 + 1, String(meldungen));
  const eingang = JSON.parse(localStorage.getItem('kc_time_clock_zugaenge_eingang_v1') || 'null');
  pr(`${datei}: Eingang enthaelt den gemeinsamen Stand`, eingang && eingang.sharedState && eingang.sharedState.length === 1, JSON.stringify(eingang));

  await sync.aktualisieren();
  pr(`${datei}: derselbe Stand wird nicht doppelt uebernommen`, meldungen === nach1 + 1, String(meldungen));
}

(async () => {
  for (const d of ['pos/kc-sync-master-data.js', 'schulung/pos/kc-sync-master-data.js']) await lauf(d);
  console.log(f ? `\n${f} FEHLER` : '\nAlles OK'); process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
