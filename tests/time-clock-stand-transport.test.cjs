'use strict';
// KC-STAND-STEMPEL (08.12.2026): Der Manager-Dienst überträgt Stechuhr-Buchungen mit dem Stand-Zugang selbst –
// ohne geöffnetes, angemeldetes PC-Manager-Fenster. Anlass: am 08.12.2026 blieb eine Kommen-Buchung (15:00, KASSE-01)
// nach einem Neustart des PC-Managers im Mini-PC liegen.
// Geprüft wird vor allem „nichts geht verloren“:
//  1. Transport: richtige Funktion, Stand-ID/Geheimnis im Aufruf, Fehler richtig eingeordnet,
//  2. ohne Stand-Zugang: unverändert (wartet auf das Fenster), Buchung bleibt gespeichert,
//  3. Netz weg / Server kennt den Weg noch nicht: Buchung bleibt gespeichert, nichts quittiert,
//  4. Server nimmt an: quittiert, nach Neustart nicht erneut gesendet,
//  5. Fenster-Weg und Dienst gleichzeitig: Buchung genau einmal gesendet,
//  6. neue Stempelung an der Kasse geht ohne 30-s-Wartezeit raus,
//  7. Verdrahtung und Datenbank-Vertrag (Quelltext).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {DatabaseSync} = require('node:sqlite');
const WURZEL = path.join(__dirname, '..');
const MC = path.join(WURZEL, 'markt-kasse-suite/backend-source/manager-companion');
const {TimeClockCloudQueue} = require(path.join(MC, 'time-clock-cloud-queue'));
const {standClockTransport} = require(path.join(MC, 'time-clock-stand-transport'));
const {ManagerCompanion} = require(path.join(MC, 'index.js'));

const ZUGANG = {url:'https://beispiel.supabase.co', publishableKey:'sb_publishable_test', standId:'416e62ae-d36e-4f1d-ab03-a69baad39255', geheimnis:'a'.repeat(64), name:'Test'};
const VERTRAG = 'KC_DP_STEMPEL_KASSE_V1';
const antwort = (status, daten) => ({ok:status >= 200 && status < 300, status, json:async () => daten});
let rot = 0;
const pruefe = async (name, fn) => { try { await fn(); console.log('OK      ' + name); } catch (e) { rot++; console.log('FEHLER  ' + name + ' – ' + e.message); } };

function neueDb() {
 const db = new DatabaseSync(':memory:');
 const schema = fs.readFileSync(path.join(MC, 'db.js'), 'utf8').match(/CREATE TABLE IF NOT EXISTS time_clock_events[\s\S]*?\);/)[0];
 db.exec(schema);
 if (!db.prepare('PRAGMA table_info(time_clock_events)').all().some(c => c.name === 'member_no')) db.exec('ALTER TABLE time_clock_events ADD COLUMN member_no TEXT');
 db.exec('CREATE TABLE master_data(id INTEGER PRIMARY KEY, revision INTEGER, settings_json TEXT)');
 db.prepare('INSERT INTO master_data VALUES (1, 1, ?)').run(JSON.stringify({zeiterfassung:{people:[{id:'kc-0016', credential:'KC-0016'}]}}));
 return db;
}
function buchung(db, id, kind = 'in', zeit = '2026-12-08T14:00:29.597Z') {
 db.prepare(`INSERT INTO time_clock_events (event_id, person_id, member_no, person_type, kind, recorded_at, effective_at, register_id, event_name, source, received_at)
  VALUES (?, 'kc-0016', 'KC-0016', 'member', ?, ?, ?, 'KASSE-01', 'WM-2026', 'birth', ?)`).run(id, kind, zeit, zeit, zeit);
}
// Nachgebauter Manager: echte Warteschlange, echte _stempelTakt/_stempelBald/_uebernehmeFachereignis.
function manager(db, zugang) {
 const m = Object.create(ManagerCompanion.prototype);
 m.db = db;
 m.timeClockCloud = new TimeClockCloudQueue({db,
  send:async () => { throw new Error('Bitte den PC-Manager bei Supabase anmelden, damit die Buchungen übertragen werden.'); },
  people:() => JSON.parse(db.prepare('SELECT settings_json FROM master_data').get().settings_json).zeiterfassung.people});
 m.standZugangQuelle = () => zugang;
 return m;
}
// Nachgebauter Server mit demselben Verhalten wie kc_internal.kc_dp_stempel__buchen (idempotent über die Buchungs-ID).
function server() {
 const s = {aufrufe:[], buchungen:new Map(), modus:'ok'};
 s.fetch = async (url, opt) => {
  const name = url.split('/rpc/')[1], body = JSON.parse(opt.body);
  s.aufrufe.push({name, body, headers:opt.headers});
  if (s.modus === 'offline') throw new TypeError('fetch failed');
  if (s.modus === 'fehlt') return antwort(404, {code:'PGRST202'});
  if (body.p_geheimnis !== ZUGANG.geheimnis) return antwort(403, {code:'28000'});
  if (name === 'kc_stand_stempel_stand') return antwort(200, {ok:true, contract:VERTRAG, events:[...s.buchungen.values()].map(e => ({member_no:e.credential, art:e.kind}))});
  for (const e of body.p_ereignisse) if (!e.credential) return antwort(400, {code:'P0002'});
  for (const e of body.p_ereignisse) if (!s.buchungen.has(e.id)) s.buchungen.set(e.id, e);
  return antwort(200, {ok:true, contract:VERTRAG, accepted:body.p_ereignisse.map(e => e.id)});
 };
 return s;
}

(async () => {
 const echtesFetch = globalThis.fetch;
 try {
  await pruefe('1a Transport ohne Stand-Zugang: keiner', () => {
   assert.equal(standClockTransport({zugang:null}), null);
   assert.equal(standClockTransport({zugang:{...ZUGANG, geheimnis:''}}), null);
  });
  await pruefe('1b Transport ruft kc_stand_stempel_melden mit Stand-ID und Geheimnis', async () => {
   const s = server();
   const t = standClockTransport({zugang:ZUGANG, fetchImpl:s.fetch});
   const r = await t.send([{id:'X', kind:'in', credential:'KC-0016'}]);
   assert.deepEqual(r.accepted, ['X']);
   assert.equal(s.aufrufe[0].name, 'kc_stand_stempel_melden');
   assert.equal(s.aufrufe[0].body.p_stand, ZUGANG.standId);
   assert.equal(s.aufrufe[0].body.p_geheimnis, ZUGANG.geheimnis);
   assert.equal(s.aufrufe[0].headers.Authorization, 'Bearer ' + ZUGANG.publishableKey, 'kein Personen-Token nötig');
   assert.equal((await t.readState()).contract, VERTRAG);
   assert.equal(s.aufrufe[1].name, 'kc_stand_stempel_stand');
  });
  await pruefe('1c Fehler-Einordnung: Mitgliedsnummer unbekannt = Einzelbuchung, Zugang/fehlende Funktion = alles behalten', async () => {
   const mit = (status, code) => standClockTransport({zugang:ZUGANG, fetchImpl:async () => antwort(status, {code})});
   await assert.rejects(mit(400, 'P0002').send([]), e => e.eventRejected === true);
   await assert.rejects(mit(403, '28000').send([]), e => !e.eventRejected && /Stand-Zugang wird abgelehnt/.test(e.message));
   await assert.rejects(mit(404, 'PGRST202').send([]), e => !e.eventRejected && e.fehlt === true);
   await assert.rejects(mit(500, 'XX000').send([]), e => !e.eventRejected);
  });

  await pruefe('2 ohne Stand-Zugang: wie bisher, nichts gesendet, Buchung bleibt', async () => {
   const db = neueDb(); buchung(db, 'ZEIT-A');
   const s = server(); globalThis.fetch = s.fetch;
   const m = manager(db, null);
   const r = await m._stempelTakt();
   assert.equal(r.ok, false);
   assert.match(r.error, /anmelden/);
   assert.equal(s.aufrufe.length, 0);
   assert.equal(m.timeClockCloud.pending().length, 1);
  });

  await pruefe('3a Netz weg: Buchung bleibt gespeichert, nichts quittiert; danach kommt sie an', async () => {
   const db = neueDb(); buchung(db, 'ZEIT-B');
   const s = server(); s.modus = 'offline'; globalThis.fetch = s.fetch;
   const m = manager(db, ZUGANG);
   const r = await m._stempelTakt();
   assert.equal(r.ok, false);
   assert.equal(m.timeClockCloud.pending().length, 1);
   assert.equal(db.prepare('SELECT count(*) n FROM time_clock_cloud_receipts').get().n, 0);
   s.modus = 'ok';
   const r2 = await m._stempelTakt();
   assert.equal(r2.ok, true);
   assert.equal(r2.acknowledged, 1);
   assert.equal(m.timeClockCloud.pending().length, 0);
   assert.ok(s.buchungen.has('ZEIT-B'));
   assert.equal(s.buchungen.get('ZEIT-B').credential, 'KC-0016');
  });
  await pruefe('3b Server kennt den Stand-Weg noch nicht: Buchung bleibt, eine Stunde Pause, Fenster-Weg bleibt möglich', async () => {
   const db = neueDb(); buchung(db, 'ZEIT-C');
   const s = server(); s.modus = 'fehlt'; globalThis.fetch = s.fetch;
   const m = manager(db, ZUGANG);
   await m._stempelTakt();
   assert.equal(m.timeClockCloud.pending().length, 1);
   assert.ok(m._standStempelPauseBis > Date.now() + 50 * 60 * 1000);
   const n = s.aufrufe.length;
   await m._stempelTakt();
   assert.equal(s.aufrufe.length, n, 'in der Pause kein erneuter Versuch über den Stand-Weg');
   // Fenster-Weg (Planer-Anmeldung) funktioniert weiterhin über dieselbe Warteschlange
   const fenster = {send:async ev => ({ok:true, contract:VERTRAG, accepted:ev.map(e => e.id)})};
   assert.equal((await m.timeClockCloud.flush(fenster)).acknowledged, 1);
   assert.equal(m.timeClockCloud.pending().length, 0);
  });
  await pruefe('3c falsches Geheimnis: Buchung bleibt gespeichert', async () => {
   const db = neueDb(); buchung(db, 'ZEIT-D');
   const s = server(); globalThis.fetch = s.fetch;
   const m = manager(db, {...ZUGANG, geheimnis:'b'.repeat(64)});
   const r = await m._stempelTakt();
   assert.equal(r.ok, false);
   assert.match(r.error, /Stand-Zugang wird abgelehnt/);
   assert.equal(m.timeClockCloud.pending().length, 1);
  });

  await pruefe('4 angenommen + Neustart: nicht erneut gesendet; ohne Offenes kein Datenverbrauch', async () => {
   const db = neueDb(); buchung(db, 'ZEIT-E');
   const s = server(); globalThis.fetch = s.fetch;
   let m = manager(db, ZUGANG);
   await m._stempelTakt();
   assert.equal(m.timeClockCloud.pending().length, 0);
   const n = s.aufrufe.length;
   await m._stempelTakt();
   assert.equal(s.aufrufe.length, n, 'nichts offen, Anmeldestand nicht fällig: kein Aufruf');
   m = manager(db, ZUGANG); // Neustart des Dienstes
   m._standStempelStandZuletzt = Date.now();
   await m._stempelTakt();
   assert.equal(s.aufrufe.filter(a => a.name === 'kc_stand_stempel_melden').length, 1, 'quittierte Buchung nie doppelt');
  });
  await pruefe('4b Anmeldestand vom Server kommt auch ohne Fenster an der Kasse an', async () => {
   const db = neueDb(); buchung(db, 'ZEIT-F');
   const s = server(); globalThis.fetch = s.fetch;
   const m = manager(db, ZUGANG);
   await m._stempelTakt();
   const stand = db.prepare('SELECT payload FROM time_clock_shared_state WHERE id=1').get();
   assert.ok(stand && /KC-0016/.test(stand.payload));
   assert.equal(db.prepare('SELECT revision FROM master_data').get().revision, 2);
  });

  await pruefe('5 Fenster-Weg und Dienst gleichzeitig: Buchung genau einmal gesendet und quittiert', async () => {
   const db = neueDb(); buchung(db, 'ZEIT-G');
   const s = server(); globalThis.fetch = s.fetch;
   const m = manager(db, ZUGANG);
   let fensterSendungen = 0;
   const fenster = {send:async ev => { fensterSendungen++; return {ok:true, contract:VERTRAG, accepted:ev.map(e => e.id)}; }};
   await Promise.all([m._stempelTakt(), m.timeClockCloud.flush(fenster), m._stempelTakt()]);
   const dienstSendungen = s.aufrufe.filter(a => a.name === 'kc_stand_stempel_melden').length;
   assert.equal(dienstSendungen + fensterSendungen, 1);
   assert.equal(m.timeClockCloud.pending().length, 0);
  });

  await pruefe('6 neue Stempelung von der Kasse geht ohne 30-s-Wartezeit raus', async () => {
   const db = neueDb();
   const s = server(); globalThis.fetch = s.fetch;
   const m = manager(db, ZUGANG);
   m._standStempelStandZuletzt = Date.now();
   m._uebernehmeFachereignis({type:'time_clock', payload:{id:'ZEIT-H', personId:'kc-0016', credential:'KC-0016', kind:'in',
    effectiveAt:'2026-12-08T16:00:00Z', recordedAt:'2026-12-08T16:00:00Z', registerId:'KASSE-01', eventId:'WM-2026'}});
   assert.equal(m.timeClockCloud.pending().length, 1, 'zuerst lokal gespeichert');
   await new Promise(r => setTimeout(r, 2200));
   await m.timeClockCloud.busy;
   assert.ok(s.buchungen.has('ZEIT-H'));
   assert.equal(m.timeClockCloud.pending().length, 0);
  });

  await pruefe('7a Verdrahtung: Dienst nutzt den Stand-Zugang der Stand-Brücke, Takt und Sofort-Senden aktiv', () => {
   const run = fs.readFileSync(path.join(WURZEL, 'markt-kasse-suite/backend-source/run-manager-service.js'), 'utf8');
   assert.match(run, /mgr\.standZugangQuelle = \(\) => standBruecke\.zugang;/);
   const idx = fs.readFileSync(path.join(MC, 'index.js'), 'utf8');
   assert.match(idx, /setInterval\(\(\) => this\._stempelTakt\(\), 30000\)/);
   assert.equal((idx.match(/this\._stempelBald\(\)/g) || []).length, 2, 'beide Eingänge für Stempelungen lösen das Senden aus');
   assert.match(idx, /\/zeiterfassung\/cloud-senden/, 'Fenster-Weg bleibt bestehen');
  });
  await pruefe('7b Datenbank-Vertrag: Stand-Weg prüft das Geheimnis, alter Weg behält die Planer-Prüfung, ein Kern', () => {
   const sql = fs.readFileSync(path.join(WURZEL, 'supabase/migrations/20261208_kc_stand_stempel.sql'), 'utf8');
   for (const fn of ['kc_stand_stempel_melden', 'kc_stand_stempel_stand']) {
    const teil = sql.slice(sql.indexOf('create or replace function public.' + fn), sql.indexOf('$function$;', sql.indexOf('create or replace function public.' + fn)));
    assert.match(teil, /public\.kc_stand__pruefe\(p_stand, p_geheimnis\)/, fn + ' prüft den Stand');
   }
   for (const fn of ['kc_dp_stempel_kasse_melden', 'kc_dp_stempel_kasse_stand']) {
    const teil = sql.slice(sql.indexOf('create or replace function public.' + fn), sql.indexOf('$function$;', sql.indexOf('create or replace function public.' + fn)));
    assert.match(teil, /Planer-Anmeldung erforderlich/, fn + ' behält die Planer-Prüfung');
   }
   assert.match(sql, /revoke all on function kc_internal\.kc_dp_stempel__buchen\(text, jsonb\) from public, anon, authenticated/);
   assert.match(sql, /A stale replay can never restore a cancelled booking/);
   assert.ok(fs.existsSync(path.join(WURZEL, 'docs/stechuhr/rueckweg-stand-stempel.sql')), 'Rückweg liegt bei');
  });
  // KC-STAND-STEMPEL-ANZEIGE (09.12.2026): PC-Manager zeigt Weg, letzten Abgleich und Alter offener Buchungen (Regel 11)
  await pruefe('8a Status: Weg „Stand“, letzter Abgleich und keine offene Buchung nach Erfolg', async () => {
   const s = server(); globalThis.fetch = s.fetch;
   const db = neueDb(); buchung(db, 'anz-1');
   const m = manager(db, ZUGANG);
   const vorher = m.timeClockCloud.status();
   assert.equal(vorher.pending, 1); assert.equal(vorher.oldestPendingAt, '2026-12-08T14:00:29.597Z'); assert.equal(vorher.lastOkAt, null);
   await m._stempelTakt();
   const st = m.timeClockCloud.status();
   assert.equal(st.pending, 0); assert.equal(st.oldestPendingAt, null); assert.equal(st.standWeg, 'aktiv'); assert.equal(st.lastOkWeg, 'stand'); assert.ok(st.lastOkAt);
  });
  await pruefe('8b Status: ohne Stand-Zugang „aus“, Netz weg → kein „bestätigt“', async () => {
   const s = server(); s.modus = 'offline'; globalThis.fetch = s.fetch;
   const db = neueDb(); buchung(db, 'anz-2');
   const ohne = manager(db, null); await ohne._stempelTakt();
   assert.equal(ohne.timeClockCloud.status().standWeg, 'aus');
   const mit = manager(db, ZUGANG); await mit._stempelTakt();
   const st = mit.timeClockCloud.status();
   assert.equal(st.pending, 1); assert.equal(st.lastOkAt, null, 'fehlgeschlagen ist nie bestätigt'); assert.ok(st.error);
  });
  await pruefe('8c Status: fehlende Datenbank-Funktion → „pausiert“', async () => {
   const s = server(); s.modus = 'fehlt'; globalThis.fetch = s.fetch;
   const db = neueDb(); buchung(db, 'anz-3');
   const m = manager(db, ZUGANG); await m._stempelTakt();
   assert.equal(m.timeClockCloud.status().standWeg, 'pausiert');
  });
  await pruefe('8d PC-Manager-Text: Weg, Alter, Anmeldung nur ohne Stand-Zugang (Kasse und Schulung gleich)', () => {
   for (const datei of ['pc-manager/time-clock-supabase-sync.js', 'schulung/pc-manager/time-clock-supabase-sync.js']) {
    const {tcStatusText} = require(path.join(WURZEL, datei));
    const jetzt = Date.parse('2026-12-08T15:00:00Z');
    const a = tcStatusText({pending:0, standWeg:'aktiv', lastOkWeg:'stand', lastOkAt:'2026-12-08T14:59:00Z'}, false, jetzt);
    assert.ok(!a.warn && /zentral bestätigt/.test(a.text) && /Mini-PC mit Stand-Zugang/.test(a.text) && /zuletzt 15:59/.test(a.text) && !/anmelden/.test(a.text), datei + ': ' + a.text);
    const b = tcStatusText({pending:1, oldestPendingAt:'2026-12-08T14:40:00Z', standWeg:'aktiv'}, false, jetzt);
    assert.ok(b.warn && /seit 20 Min\./.test(b.text) && !/Bitte oben rechts/.test(b.text), datei + ': ' + b.text);
    const c = tcStatusText({pending:2, oldestPendingAt:'2026-12-08T14:58:00Z', standWeg:'aus'}, false, jetzt);
    assert.ok(c.warn && /2 Buchung\(en\) lokal gesichert/.test(c.text) && /Bitte oben rechts bei Supabase anmelden/.test(c.text), datei + ': ' + c.text);
    const d = tcStatusText({pending:1, standWeg:'pausiert'}, false, jetzt);
    assert.ok(d.warn && /pausiert/.test(d.text) && /anmelden/.test(d.text), datei + ': ' + d.text);
    const e = tcStatusText({pending:0}, true, jetzt); // älterer Manager-Dienst ohne neue Felder: nichts behaupten
    assert.ok(!e.warn && !/Stand-Zugang|zuletzt/.test(e.text), datei + ': ' + e.text);
   }
   for (const d of ['pc-manager', 'schulung/pc-manager']) assert.match(fs.readFileSync(path.join(WURZEL, d, 'index.html'), 'utf8'), /time-clock-supabase-sync\.js\?build=stempel-v2/);
  });
 } finally {
  globalThis.fetch = echtesFetch;
 }
 console.log(rot ? `\n${rot} Prüfung(en) FEHLGESCHLAGEN` : '\nAlle Prüfungen bestanden.');
 process.exit(rot ? 1 : 0);
})();
