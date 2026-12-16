// KC-KASSE-SUPERGAU-PRUEFUNG, Fall 4 und 10 (16.12.2026): Verkäufe bei Ausfall halten und danach nachsenden.
// Geprüft wird die ECHTE Datei der Kasse (pos/kc-sync-live-event.js und die Kopie der Schulungskasse) – nicht mehr die
// alte Datei shared/kc-resilience.js, die keine Seite mehr lädt.
//   1. Kassen-PC weg: jeder Verkauf wird vorgemerkt, die Kasse zeigt eine Warnung
//   2. zwei verschiedene Bons mit gleicher Bon-Nummer warten beide (vorher ging der zweite verloren)
//   3. derselbe Bon wird nicht doppelt vorgemerkt
//   4. Kassen-PC wieder da: alles kommt an, jeder Bon genau einmal, die Warteliste ist leer
//   5. Antwort geht verloren: der Bon bleibt vorgemerkt und wird mit DERSELBEN einmaligen Nummer erneut gesendet
//   6. Einträge, die noch nach alter Art (Bon-Nummer) warten, werden nach der Ankunft abgehakt
//   7. mehr als 500 wartende Buchungen: sichtbare Warnung und Merker, nie stilles Verwerfen
//   8. Buchungen ohne einmalige Nummer (Stempeluhr usw.) laufen wie bisher
// Aufruf: node tests/supergau-nachsenden.test.cjs
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const W = path.join(__dirname, '..');
let fehler = 0; const pruefe = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) fehler++; };

function kasse(datei) {
  const speicher = new Map();
  const netz = { an: false, antwortVerloren: false, angekommen: [], hinweise: [] };
  const localStorage = { getItem: (k) => (speicher.has(k) ? speicher.get(k) : null), setItem: (k, v) => { speicher.set(k, String(v)); }, removeItem: (k) => { speicher.delete(k); } };
  const fetch = async (url, opt = {}) => {
    if (!String(url).includes('/kc-sync-record-event')) return { ok: true, json: async () => ({}) };   // Lebenszeichen: hier ohne Belang
    if (!netz.an) throw new Error('Kassen-PC nicht erreichbar');
    const inhalt = JSON.parse(opt.body);
    netz.angekommen.push(inhalt);
    if (netz.antwortVerloren) throw new Error('Antwort verloren');
    return { ok: true, json: async () => ({ recorded: true, eventId: 'e' + netz.angekommen.length }) };
  };
  const fenster = {
    setSystemHint: (text, art) => netz.hinweise.push({ text, art }),
    notify: (art, text) => netz.hinweise.push({ text, art }),
    KCSyncConnection: { config: {}, buildUrl: (p) => 'http://kassen-pc.test:47401' + p },
  };
  const kontext = {
    window: fenster, document: { hidden: false, readyState: 'complete', addEventListener() {}, getElementById: () => null },
    navigator: { userAgent: 'Test' }, localStorage, fetch, console, crypto: {}, TextEncoder, btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    AbortSignal, JSON, Date, Math, Number, String, Promise,
    setInterval: () => 0,                                         // die 30-Sekunden-Takte löst der Test selbst aus
    setTimeout: (fn, ms) => { if (ms <= 2000) setImmediate(fn); return 0; },   // die zwei schnellen Wiederholungen sofort, Start-Zeitgeber nie
  };
  vm.runInNewContext(fs.readFileSync(path.join(W, datei), 'utf8'), kontext, { filename: datei });
  return { netz, liste: () => JSON.parse(localStorage.getItem('kc_sync_offene_buchungen_v1') || '[]'), localStorage,
    melde: (p, art = 'sale') => fenster.KCSyncLiveEvent.recordReliable(art, p), nachreichen: fenster.KCSyncNachreichen };
}
const bon = (nr, id) => ({ transactionId: id, bon: nr, bonNumber: nr, registerId: 'KASSE-01', type: 'sale', total: 4, time: '2026-12-16T10:00:00.000Z' });
const nummern = (k) => k.netz.angekommen.map((x) => x.payload.transactionId || x.payload.id);

(async () => {
  for (const datei of ['pos/kc-sync-live-event.js', 'schulung/pos/kc-sync-live-event.js']) {
    const n = datei.split('/kc-')[0];
    // 1 – Kassen-PC weg
    let k = kasse(datei);
    await k.melde(bon(101, 'tx-a')); await k.melde(bon(102, 'tx-b')); await k.melde(bon(103, 'tx-c'));
    pruefe(`${n}: Kassen-PC weg – drei Verkäufe warten in der Liste`, k.liste().length === 3 && k.netz.angekommen.length === 0, String(k.liste().length));
    pruefe(`${n}: Kassen-PC weg – die Kasse zeigt eine Warnung`, k.netz.hinweise.some((h) => h.art === 'warn' && /nachgereicht/.test(h.text)));
    pruefe(`${n}: Lebenszeichen kennt die Länge der Warteliste`, k.nachreichen.offene() === 3);
    // 2 – gleiche Bon-Nummer, anderer Bon
    await k.melde(bon(101, 'tx-d'));
    pruefe(`${n}: zweiter Bon mit gleicher Bon-Nummer wird auch vorgemerkt`, k.liste().length === 4 && k.liste().some((x) => x.payload.transactionId === 'tx-d'), String(k.liste().length));
    // 3 – derselbe Bon noch einmal
    await k.melde(bon(102, 'tx-b'));
    pruefe(`${n}: derselbe Bon wird nicht doppelt vorgemerkt`, k.liste().length === 4);
    // 4 – Kassen-PC wieder da
    k.netz.an = true;
    const gesichert = await k.nachreichen.reicheNach();
    const gezaehlt = nummern(k).reduce((m, id) => m.set(id, (m.get(id) || 0) + 1), new Map());
    pruefe(`${n}: Kassen-PC wieder da – alle vier Bons kommen an, jeder genau einmal`, gesichert === 4 && ['tx-a', 'tx-b', 'tx-c', 'tx-d'].every((id) => gezaehlt.get(id) === 1), JSON.stringify([...gezaehlt]));
    pruefe(`${n}: danach ist die Warteliste leer`, k.liste().length === 0 && k.nachreichen.offene() === 0);
    pruefe(`${n}: die Kasse meldet die nachgereichten Buchungen`, k.netz.hinweise.some((h) => /4 nachgereichte Buchung/.test(h.text)));
    // 5 – Antwort geht verloren
    k = kasse(datei); k.netz.an = true; k.netz.antwortVerloren = true;
    await k.melde(bon(201, 'tx-e'));
    pruefe(`${n}: Antwort verloren – der Bon bleibt vorgemerkt (nichts gilt als angekommen ohne Bestätigung)`, k.liste().length === 1 && k.netz.angekommen.length === 3, `${k.liste().length}/${k.netz.angekommen.length}`);
    k.netz.antwortVerloren = false;
    await k.nachreichen.reicheNach();
    pruefe(`${n}: Antwort verloren – erneut gesendet mit derselben einmaligen Nummer, danach abgehakt`, k.liste().length === 0 && nummern(k).every((id) => id === 'tx-e') && k.netz.angekommen.length === 4);
    // 6 – Eintrag nach alter Art
    k = kasse(datei);
    k.localStorage.setItem('kc_sync_offene_buchungen_v1', JSON.stringify([{ kennung: 301, type: 'sale', payload: bon(301, 'tx-alt'), seit: '2026-12-15T10:00:00.000Z' }]));
    k.netz.an = true;
    await k.nachreichen.reicheNach();
    pruefe(`${n}: Eintrag nach alter Art wird gesendet und abgehakt (wartet nicht ewig)`, k.liste().length === 0 && nummern(k).join() === 'tx-alt', JSON.stringify(k.liste()));
    // 7 – Überlauf
    k = kasse(datei);
    k.localStorage.setItem('kc_sync_offene_buchungen_v1', JSON.stringify(Array.from({ length: 500 }, (_, i) => ({ kennung: 'tx-' + i, type: 'sale', payload: bon(1000 + i, 'tx-' + i), seit: '2026-12-15T10:00:00.000Z' }))));
    await k.melde(bon(1500, 'tx-neu'));
    pruefe(`${n}: mehr als 500 wartende – der neue Bon wird vorgemerkt, Länge bleibt 500`, k.liste().length === 500 && k.liste().some((x) => x.payload.transactionId === 'tx-neu'));
    pruefe(`${n}: mehr als 500 wartende – sichtbare Warnung und Merker statt stillem Verwerfen`,
      k.netz.hinweise.some((h) => h.art === 'warn' && /nicht an den Manager nachgemeldet/.test(h.text)) && !!k.localStorage.getItem('kc_sync_nachmeldung_luecke_v1'));
    // 8 – Buchung ohne einmalige Nummer
    k = kasse(datei);
    await k.melde({ id: 'stempel-1', person: 'x' }, 'time_clock'); await k.melde({ id: 'stempel-2', person: 'x' }, 'time_clock'); await k.melde({ id: 'stempel-1', person: 'x' }, 'time_clock');
    k.netz.an = true; await k.nachreichen.reicheNach();
    pruefe(`${n}: Buchungen ohne einmalige Nummer laufen wie bisher`, k.liste().length === 0 && nummern(k).sort().join() === 'stempel-1,stempel-2');
  }
  // Eine Fassung in Kasse und Schulungskasse, Seite und Offline-Liste passen dazu (Regel 16)
  pruefe('Kasse und Schulungskasse haben dieselbe Fassung', fs.readFileSync(path.join(W, 'pos/kc-sync-live-event.js'), 'utf8') === fs.readFileSync(path.join(W, 'schulung/pos/kc-sync-live-event.js'), 'utf8'));
  for (const d of ['pos', 'schulung/pos']) pruefe(`${d}: Seite und Offline-Liste laden die Fassung 0.9.0`,
    fs.readFileSync(path.join(W, d, 'index.html'), 'utf8').includes('kc-sync-live-event.js?build=0.9.0') && fs.readFileSync(path.join(W, d, 'service-worker.js'), 'utf8').includes('kc-sync-live-event.js?build=0.9.0'));
  console.log(fehler ? `\n${fehler} FEHLER` : '\nsupergau-nachsenden: alles in Ordnung');
  process.exit(fehler ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
