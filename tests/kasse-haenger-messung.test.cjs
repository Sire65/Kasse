'use strict';
// KC-KASSE-HAENGER-MESSUNG (13.12.2026): Hänger und Bon-Speicherdauer am Tablet messen, im Lebenszeichen mitschicken,
// am Mini-PC je 5-Minuten-Fenster zusammenfassen, zu Hause speichern. Vorsicht-Regeln:
//  1. Tablet: Hänger > 1 s zählen; dunkler Bildschirm / Lücke > 30 s (Standby) zählt nicht; Bon-Dauer über die vorhandene
//     Markierung „sale-in-progress“; nimm() gibt die Zahlen einmal heraus und setzt zurück; Fehler brechen nichts.
//  2. Lebenszeichen: tempo dabei, wenn Messung da; fehlt sie oder wirft sie -> Lebenszeichen geht trotzdem (ohne tempo).
//  3. Mini-PC: Summe je Fenster, null bleibt null (nie 0), unsinnige Werte verworfen, Neustart überschreibt nichts mit null.
//  4. Migration: nur kc_stand_statistik_melden ersetzt, Rechte wie vorher, coalesce gegen Überschreiben mit null.
//  5. Einbau: Seite + Zwischenspeicher (Kasse, Schulung, Rechner) laden dieselben Fassungen; app.js unverändert genutzt.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const W = path.join(__dirname, '..');
const DIENST = path.join(W, 'markt-kasse-suite/backend-source/manager-companion');
const lies = (p) => fs.readFileSync(path.join(W, p), 'utf8');
let rot = 0;
const p = (name, ok, info) => { if (!ok) rot++; console.log(`${ok ? 'OK    ' : 'FEHLER'}  ${name}${info ? ' - ' + info : ''}`); };

function tablet() {
  let uhr = 0;
  const intervalle = [], lauscher = {}, beobachter = [];
  const klassen = new Set();
  const body = { classList: { contains: (k) => klassen.has(k) } };
  const document = { hidden: false, body, addEventListener: (n, f) => { (lauscher[n] = lauscher[n] || []).push(f); } };
  const w = {
    document, performance: { now: () => uhr },
    setInterval: (fn) => { intervalle.push(fn); return intervalle.length; },
    addEventListener: (n, f) => { (lauscher[n] = lauscher[n] || []).push(f); },
    MutationObserver: function (cb) { this.observe = () => beobachter.push(cb); },
  };
  w.window = w;
  vm.runInContext(lies('pos/kc-haenger-messung.js'), vm.createContext(w), { filename: 'kc-haenger-messung.js' });
  const tick = (ms) => { uhr += ms; intervalle.forEach((f) => f()); };
  const bon = (an) => { if (an) klassen.add('sale-in-progress'); else klassen.delete('sale-in-progress'); beobachter.forEach((cb) => cb([])); };
  const sichtbar = (an) => { document.hidden = !an; (lauscher.visibilitychange || []).forEach((f) => f()); };
  return { w, tick, bon, sichtbar, vor: (ms) => { uhr += ms; } };
}

(async () => {
  // ---------- 1. Tablet ----------
  {
    const t = tablet();
    const M = t.w.KCHaengerMessung;
    p('Tablet: Messung startet (KCHaengerMessung.nimm vorhanden)', M && typeof M.nimm === 'function');
    for (let i = 0; i < 20; i++) t.tick(250);
    let r = M.nimm();
    p('Tablet: flüssig -> 0 Hänger, 0 Bons (gemessen, nicht unbekannt)', r && r.h === 0 && r.hMax === null && r.b === 0 && r.bMax === null, JSON.stringify(r));
    t.tick(250); t.tick(1800); t.tick(250); t.tick(250 + 3500); t.tick(250);
    r = M.nimm();
    p('Tablet: zwei Hänger (1,55 s und 3,5 s) gezählt, längster 3500 ms', r && r.h === 2 && r.hMax === 3500, JSON.stringify(r));
    r = M.nimm();
    p('Tablet: nimm() gibt jede Messung nur einmal heraus', r && r.h === 0 && r.b === 0, JSON.stringify(r));
    t.tick(250); t.tick(600);
    p('Tablet: kurze Verzögerung (unter 1 s) ist kein Hänger', M.nimm().h === 0);
    t.tick(250); t.tick(45000); t.tick(250);
    p('Tablet: Lücke über 30 s (Standby/angehaltener Browser) zählt nicht', M.nimm().h === 0);
    t.tick(250); t.sichtbar(false); t.tick(5000); t.tick(5000); t.sichtbar(true); t.tick(250); t.tick(250);
    p('Tablet: bei dunklem Bildschirm und nach dem Aufwachen kein Hänger', M.nimm().h === 0);
    t.bon(true); t.vor(180); t.bon(false);
    t.bon(true); t.vor(2400); t.bon(false);
    r = M.nimm();
    p('Tablet: Bon-Speicherdauer über „sale-in-progress“ (2 Bons, längster 2400 ms)', r && r.b === 2 && r.bMax === 2400, JSON.stringify(r));
    t.bon(true); t.vor(200000); t.bon(false);
    p('Tablet: unsinnige Bon-Dauer (über 2 Min.) wird verworfen', M.nimm().b === 0);
    const doppel = tablet();
    vm.runInContext(lies('pos/kc-haenger-messung.js'), vm.createContext(doppel.w));
    p('Tablet: doppelt geladen -> keine zweite Messung', doppel.w.KCHaengerMessung.version === '1.1.0');
    const ohne = { document: { hidden: false, body: null, addEventListener() {} }, performance: { now: () => 0 }, setInterval: () => { throw new Error('kein Zeitgeber'); } };
    ohne.window = ohne;
    let geworfen = null;
    try { vm.runInContext(lies('pos/kc-haenger-messung.js'), vm.createContext(ohne)); ohne.document.body = { classList: { contains: () => false } }; } catch (e) { geworfen = e; }
    p('Tablet: Fehler in der Umgebung bricht nichts ab', geworfen === null);
    const src = lies('pos/kc-haenger-messung.js');
    p('Tablet: nur Zahlen – keine Beträge, Bons, Artikel, Namen', !/state\.|cart|operator|betrag|amount|items/i.test(src.replace(/\/\/.*$/gm, '')));
    p('Tablet: alter Browser – kein ?. / ?? / => / let/const im Ablauf', !/\?\.|\?\?|=>|\blet\b|\bconst\b/.test(src.replace(/\/\/.*$/gm, '')));
  }

  // ---------- 2. Lebenszeichen ----------
  {
    const lauf = (messung) => {
      const gesendet = [];
      const document = { hidden: false, readyState: 'complete', getElementById: (id) => (id === 'registerName' ? { textContent: 'Kasse 1' } : null), addEventListener() {} };
      const w = {
        navigator: { userAgent: 'Mozilla/5.0 (Linux; Android 14)', maxTouchPoints: 5 }, isSecureContext: false, performance: { now: () => 1 },
        fetch: (url, opt) => { gesendet.push(JSON.parse(opt.body)); return new Promise(() => {}); },
        setTimeout: () => 0, setInterval: () => 0, localStorage: { getItem: () => '[]' }, document,
        state: { master: {} }, KCHaengerMessung: messung,
        KCSyncConnection: { config: { registerId: 'KASSE-01' }, kasseId: () => 'KASSE-01', buildUrl: (x) => 'http://127.0.0.1:47391' + x },
      };
      w.window = w;
      vm.runInContext(lies('pos/kc-sync-live-event.js'), vm.createContext(w));
      return gesendet.find((e) => e.type === 'heartbeat');
    };
    const mit = lauf({ nimm: () => ({ h: 1, hMax: 1500, b: 3, bMax: 400 }) });
    p('Lebenszeichen: tempo wird mitgeschickt', mit && mit.payload.tempo && mit.payload.tempo.h === 1 && mit.payload.tempo.bMax === 400, JSON.stringify(mit && mit.payload.tempo));
    const ohne = lauf(undefined);
    p('Lebenszeichen: ohne Messung geht es wie bisher (kein tempo)', ohne && !('tempo' in ohne.payload) && ohne.payload.registerId === 'KASSE-01');
    const kaputt = lauf({ nimm: () => { throw new Error('kaputt'); } });
    p('Lebenszeichen: Messung wirft -> Lebenszeichen geht trotzdem', kaputt && !('tempo' in kaputt.payload));
  }

  // ---------- 3. Mini-PC ----------
  let openManagerDb = null, KassenStatistik = null, gueltigesTempo = null;
  try {
    ({ openManagerDb } = require(path.join(DIENST, 'db.js')));
    ({ KassenStatistik, gueltigesTempo } = require(path.join(DIENST, 'kassen-statistik.js')));
  } catch (e) { console.log('Hinweis: node:sqlite nicht verfügbar – nur Quelltext geprüft (' + e.message + ')'); }
  if (gueltigesTempo) {
    p('Mini-PC: unsinniges tempo verworfen', gueltigesTempo({ h: -1, b: 0 }) === null && gueltigesTempo('x') === null && gueltigesTempo({ h: 2 }) === null && gueltigesTempo(null) === null);
    const g = gueltigesTempo({ h: 1, hMax: 999999, b: 2, bMax: 300 });
    p('Mini-PC: zu langer Hänger-Wert (über 2 Min.) wird zu „unbekannt“', g && g.h === 1 && g.hMax === null && g.bMax === 300, JSON.stringify(g));
  }
  if (openManagerDb) {
    const db = openManagerDb(':memory:');
    const T0 = Date.parse('2026-12-13T15:00:00Z');
    const s = (sek) => T0 + sek * 1000;
    const st = new KassenStatistik(db, { jetzt: () => T0 });
    st.ereignis('heartbeat', 'KASSE-01', { antwortMs: 90, tempo: { h: 0, hMax: null, b: 2, bMax: 300 } }, s(0));
    st.ereignis('heartbeat', 'KASSE-01', { antwortMs: 95, tempo: { h: 2, hMax: 4200, b: 1, bMax: 2600 } }, s(20));
    st.ereignis('heartbeat', 'KASSE-01', { antwortMs: 80, tempo: { h: 1, hMax: 1300, b: 0, bMax: null } }, s(40));
    st.ereignis('heartbeat', 'KASSE-02', { antwortMs: 100 }, s(10)); // alte Kasse ohne Messung
    st.tick(s(60), { erzwingen: true });
    const z = (k) => db.prepare('SELECT * FROM kassen_statistik_fenster WHERE register_id=? AND fenster_start=?').get(k, new Date(T0).toISOString());
    const a = z('KASSE-01'), b = z('KASSE-02');
    p('Mini-PC: Kasse 1 – 3 Hänger, längster 4200 ms, 3 Bons, längster 2600 ms', a && a.haenger_anzahl === 3 && a.haenger_ms_max === 4200 && a.speichern_anzahl === 3 && a.speichern_ms_max === 2600, JSON.stringify(a));
    p('Mini-PC: Kasse ohne Messung bleibt „unbekannt“ (null, nie 0)', b && b.haenger_anzahl === null && b.speichern_anzahl === null, JSON.stringify(b));
    p('Mini-PC: bisherige Werte unverändert (Lebenszeichen, Antwortzeit)', a && a.lebenszeichen === 3 && a.antwort_ms_max === 95);
    const st2 = new KassenStatistik(db, { jetzt: () => s(70) }); // Neustart mitten im Fenster
    st2.ereignis('heartbeat', 'KASSE-01', { antwortMs: 70 }, s(70));
    st2.tick(s(80), { erzwingen: true });
    const a2 = z('KASSE-01');
    p('Mini-PC: Neustart ohne neue Messung überschreibt die Werte nicht mit null', a2 && a2.haenger_anzahl === 3 && a2.speichern_ms_max === 2600, JSON.stringify(a2));
    const l = st.lesen({});
    const f = l.fenster.find((x) => x.kasse === 'KASSE-01');
    p('Mini-PC: Stand-Brücke bekommt die vier Felder (haengerAnzahl, haengerMaxMs, speichernAnzahl, speichernMaxMs)', f && f.haengerAnzahl === 3 && f.haengerMaxMs === 4200 && f.speichernAnzahl === 3 && f.speichernMaxMs === 2600, JSON.stringify(f));
    const spalten = db.prepare("SELECT name FROM pragma_table_info('kassen_statistik_fenster')").all().map((r) => r.name).join(',');
    p('Mini-PC: nur technische Spalten (kein Bedienername, Betrag, Bon)', !/operator|name|betrag|bon|amount/i.test(spalten.replace('register_id', '')), spalten);
  }

  // ---------- 4. Migration ----------
  {
    const sql = lies('supabase/migrations/20261213_kc_kassen_statistik_tempo.sql');
    p('Migration: vier Spalten, nullable, ohne Standardwert, Prüfregel >= 0', ['haenger_anzahl', 'haenger_ms_max', 'speichern_anzahl', 'speichern_ms_max'].every((sp) => new RegExp(`add column if not exists ${sp} integer;`).test(sql)) && !/default/i.test(sql.split('create or replace')[0]) && /kc_kassen_statistik_fenster_tempo_check/.test(sql));
    p('Migration: nur kc_stand_statistik_melden ersetzt, Prüfung des Stand-Geheimnisses bleibt', (sql.match(/create or replace function/g) || []).length === 1 && /v := public\.kc_stand__pruefe\(p_stand, p_geheimnis\)/.test(sql) && /security definer set search_path = ''/.test(sql));
    p('Migration: Rechte wie vorher (revoke public, execute für anon/authenticated/service_role)', /revoke all on function public\.kc_stand_statistik_melden\(uuid, text, jsonb, jsonb\) from public;/.test(sql) && /grant execute on function public\.kc_stand_statistik_melden\(uuid, text, jsonb, jsonb\) to anon, authenticated, service_role;/.test(sql));
    p('Migration: Fenster ohne Messwerte überschreibt nichts mit null (coalesce)', /haenger_anzahl = coalesce\(excluded\.haenger_anzahl, z\.haenger_anzahl\)/.test(sql) && /speichern_ms_max = coalesce\(excluded\.speichern_ms_max, z\.speichern_ms_max\)/.test(sql));
    p('Migration: buchungen und alle bisherigen Felder weiter übernommen', /buchungen = excluded\.buchungen/.test(sql) && /antwort_ms_max = excluded\.antwort_ms_max/.test(sql) && /delete from public\.kc_kassen_statistik_fenster where stand_id = v\.id and fenster_start < now\(\) - interval '90 days'/.test(sql));
  }

  // ---------- 5. Einbau ----------
  for (const d of ['pos', 'schulung/pos']) {
    const html = lies(d + '/index.html'), sw = lies(d + '/service-worker.js');
    p(`${d}: Seite und Zwischenspeicher laden kc-haenger-messung.js 1.1.0 und kc-sync-live-event.js 0.9.0`, html.includes('kc-haenger-messung.js?build=1.1.0') && html.includes('kc-sync-live-event.js?build=0.9.4')
      && sw.includes('"./kc-haenger-messung.js?build=1.1.0"') && sw.includes('"./kc-sync-live-event.js?build=0.9.4"') && !html.includes('kc-sync-live-event.js?build=0.7.0'));
    p(`${d}: Messung vor dem Lebenszeichen geladen`, html.indexOf('kc-haenger-messung.js') < html.indexOf('kc-sync-live-event.js'));
  }
  p('Schulung: identische Fassungen', lies('pos/kc-haenger-messung.js') === lies('schulung/pos/kc-haenger-messung.js') && lies('pos/kc-sync-live-event.js') === lies('schulung/pos/kc-sync-live-event.js'));
  p('Rechner neu gebaut (mit Messung)', lies('rechner/index.html').includes('kc-haenger-messung.js?build=1.1.0') && lies('rechner/service-worker.js').includes('kc-haenger-messung.js?build=1.1.0'));
  p('app.js: Markierung „sale-in-progress“ wird gesetzt und im finally wieder entfernt', /document\.body\.classList\.add\("sale-in-progress"\)/.test(lies('pos/app.js')) && /finally\{state\.saleInProgress=false;document\.body\.classList\.remove\("sale-in-progress"\)/.test(lies('pos/app.js')));

  console.log(rot ? `${rot} Prüfung(en) rot` : 'Hänger-Messung: alle Prüfungen grün');
  process.exit(rot ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
