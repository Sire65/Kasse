'use strict';
// KC-STEMPEL-WAECHTER (13.12.2026): Am 13.12. ging von 23:02 bis ca. 12:30 Uhr keine Stechuhr-Buchung nach Hause –
// ohne Meldung und ohne einen einzigen Sendeversuch; die Diensttafel der Club-App zeigte „an der Kasse gestempelt,
// noch nicht übertragen“. Erst ein Neustart des schwarzen Fensters half. Geprüft wird:
//  1. Ein Abgleich, der nie fertig wird, wird nach der Frist abgebrochen und gemeldet; der nächste läuft und überträgt.
//  2. Der abgebrochene Abgleich schreibt später weder Fehler/OK noch den gemeinsamen Anmeldestand und sendet nichts nach.
//  3. status().haengt: mit Stand-Zugang und zu lange kein Versuch → hängt; ohne Stand-Zugang nie (dort wartet das Fenster).
//  4. Wächter im Manager-Dienst: bei „hängt“ Meldung im schwarzen Fenster und sofort ein Abgleich.
//  5. PC-Manager-Text: „hängt“ steht zuerst und nie als OK (Kasse und Schulung gleich), Build stempel-v3.
// Aufruf: node tests/stempel-waechter.test.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {DatabaseSync} = require('node:sqlite');
const WURZEL = path.join(__dirname, '..');
const MC = path.join(WURZEL, 'markt-kasse-suite/backend-source/manager-companion');
const {TimeClockCloudQueue, FLUSH_FRIST_MS, HAENGT_NACH_MS} = require(path.join(MC, 'time-clock-cloud-queue'));
const {ManagerCompanion} = require(path.join(MC, 'index.js'));

const VERTRAG = 'KC_DP_STEMPEL_KASSE_V1';
const ZUGANG = {url:'https://beispiel.supabase.co', publishableKey:'sb_publishable_test', standId:'416e62ae-d36e-4f1d-ab03-a69baad39255', geheimnis:'a'.repeat(64), name:'Test'};
let rot = 0;
const pruefe = async (name, fn) => { try { await fn(); console.log('OK      ' + name); } catch (e) { rot++; console.log('FEHLER  ' + name + ' – ' + e.message); } };
const warte = (ms) => new Promise((r) => setTimeout(r, ms));

function neueDb() {
 const db = new DatabaseSync(':memory:');
 const schema = fs.readFileSync(path.join(MC, 'db.js'), 'utf8').match(/CREATE TABLE IF NOT EXISTS time_clock_events[\s\S]*?\);/)[0];
 db.exec(schema);
 if (!db.prepare('PRAGMA table_info(time_clock_events)').all().some(c => c.name === 'member_no')) db.exec('ALTER TABLE time_clock_events ADD COLUMN member_no TEXT');
 db.exec('CREATE TABLE master_data(id INTEGER PRIMARY KEY, revision INTEGER, settings_json TEXT)');
 db.prepare('INSERT INTO master_data VALUES (1, 1, ?)').run(JSON.stringify({zeiterfassung:{people:[{id:'kc-0016', credential:'KC-0016'}]}}));
 return db;
}
function buchung(db, id, zeit = '2026-12-13T10:30:00.000Z') {
 db.prepare(`INSERT INTO time_clock_events (event_id, person_id, member_no, person_type, kind, recorded_at, effective_at, register_id, event_name, source, received_at)
  VALUES (?, 'kc-0016', 'KC-0016', 'member', 'in', ?, ?, 'KASSE-01', 'WM-2026', 'birth', ?)`).run(id, zeit, zeit, zeit);
}
const people = (db) => () => JSON.parse(db.prepare('SELECT settings_json FROM master_data').get().settings_json).zeiterfassung.people;
const annehmen = async (events) => ({ok:true, contract:VERTRAG, accepted:events.map(e => e.id)});
const nie = () => new Promise(() => {}); // Abgleich, der nie fertig wird (wie am 13.12.)

const wach = setInterval(() => {}, 1000); // die Frist-Uhr ist unref (wie im Dienst): im Test hält dieser Takt Node wach
(async () => {
 await pruefe('0 Fristen: Abgleich höchstens 2 Min., „hängt“ nach 7 Min. ohne Versuch (Takt mit Stand-Zugang: 5 Min.)', () => {
  assert.equal(FLUSH_FRIST_MS, 120000); assert.equal(HAENGT_NACH_MS, 7 * 60000);
 });

 await pruefe('1 Hängender Abgleich wird abgebrochen, gemeldet – der nächste überträgt', async () => {
  const db = neueDb(); buchung(db, 'h-1');
  const haenger = [];
  const q = new TimeClockCloudQueue({db, send:nie, people:people(db), flushFrist:60, onHaenger:(x) => haenger.push(x)});
  const t0 = Date.now();
  const r = await q.flush({send:nie, readState:null, weg:'stand'});
  assert.ok(Date.now() - t0 < 1000, 'Abbruch nach der Frist');
  assert.equal(r.ok, false); assert.equal(r.haengt, true);
  assert.match(q.status().error, /hing länger als .* abgebrochen .* neu angestoßen/);
  assert.ok(q.lastHangAt && haenger.length === 1 && haenger[0].weg === 'stand');
  assert.equal(q.busy, null, 'busy wieder frei');
  assert.equal(q.pending().length, 1, 'Buchung bleibt gespeichert');
  const r2 = await q.flush({send:annehmen, readState:null, weg:'stand'});
  assert.equal(r2.ok, true); assert.equal(q.pending().length, 0, 'nächster Abgleich überträgt');
  assert.equal(q.status().error, null);
 });

 await pruefe('2 Abgebrochener Abgleich schreibt später nichts mehr fest und sendet nichts nach', async () => {
  const db = neueDb(); buchung(db, 'v-1'); buchung(db, 'v-2', '2026-12-13T11:00:00.000Z');
  let freigeben; const gesendet = [];
  // erster Abgleich: Sammelversand bleibt stecken, bis „freigeben“; danach würde er Einzelsendungen + Anmeldestand machen
  const langsam = (events) => { gesendet.push(events.map(e => e.id).join(',')); return new Promise((res) => { freigeben = () => res({ok:true, contract:VERTRAG, accepted:[]}); }); };
  const staende = [];
  const q = new TimeClockCloudQueue({db, send:nie, people:people(db), flushFrist:60});
  const r = await q.flush({send:langsam, readState:async () => { staende.push('alt'); return {contract:VERTRAG, events:[{member_no:'ALT'}]}; }, weg:'stand'});
  assert.equal(r.haengt, true);
  const r2 = await q.flush({send:annehmen, readState:async () => ({contract:VERTRAG, events:[{member_no:'NEU'}]}), weg:'stand'});
  assert.equal(r2.ok, true);
  const vorher = {fehler:q.lastError, ok:q.lastOkAt, stand:db.prepare('SELECT payload FROM time_clock_shared_state').get().payload};
  freigeben(); await warte(30);
  assert.deepEqual(gesendet, ['v-1,v-2'], 'keine Einzelsendungen aus dem alten Abgleich');
  assert.deepEqual(staende, [], 'alter Abgleich liest/schreibt den Anmeldestand nicht mehr');
  assert.equal(db.prepare('SELECT payload FROM time_clock_shared_state').get().payload, vorher.stand);
  assert.equal(q.lastError, vorher.fehler); assert.equal(q.lastOkAt, vorher.ok);
 });

 await pruefe('3 status().haengt: nur mit Stand-Zugang, nach zu langer Zeit ohne Versuch; nie beim Beenden', async () => {
  const db = neueDb();
  const q = new TimeClockCloudQueue({db, send:nie, people:people(db), haengtNachMs:50});
  const jetzt = Date.now();
  assert.equal(q.haengt(jetzt + 1000), false, 'ohne Stand-Zugang nie');
  q.standWeg = 'aktiv';
  assert.equal(q.haengt(jetzt), false, 'frisch gestartet');
  assert.equal(q.haengt(jetzt + 1000), true, 'zu lange kein Versuch');
  await q.flush({send:annehmen, readState:null, weg:'stand'});
  assert.equal(q.haengt(), false, 'nach einem Versuch nicht mehr');
  const s = q.status(); assert.equal(typeof s.haengt, 'boolean'); assert.ok(s.lastAttemptAt);
  q.stopping = true; assert.equal(q.haengt(Date.now() + 10000), false);
 });

 await pruefe('4 Wächter im Manager-Dienst: Meldung im schwarzen Fenster und sofort ein Abgleich', async () => {
  const db = neueDb();
  const m = Object.create(ManagerCompanion.prototype);
  m.db = db;
  m.timeClockCloud = new TimeClockCloudQueue({db, send:nie, people:people(db), haengtNachMs:50});
  m.standZugangQuelle = () => ZUGANG;
  const aufrufe = [];
  const echtesFetch = globalThis.fetch, echtesError = console.error, fenster = [];
  globalThis.fetch = async (url, opt) => { const name = url.split('/rpc/')[1]; aufrufe.push(name);
   return {ok:true, status:200, json:async () => name === 'kc_stand_stempel_stand' ? {ok:true, contract:VERTRAG, events:[]} : {ok:true, contract:VERTRAG, accepted:JSON.parse(opt.body).p_ereignisse.map(e => e.id)}}; };
  console.error = (t) => fenster.push(String(t));
  try {
   await m._stempelTakt(); // erster Takt: Anmeldestand fällig
   assert.deepEqual(aufrufe, ['kc_stand_stempel_stand']);
   await m._stempelTakt(); // nichts offen, nicht fällig: kein Aufruf
   assert.deepEqual(aufrufe, ['kc_stand_stempel_stand']);
   m.timeClockCloud.lastAttemptAt = new Date(Date.now() - 60000).toISOString(); // seit einer Minute (> 50 ms) kein Versuch
   await m._stempelTakt();
   assert.deepEqual(aufrufe, ['kc_stand_stempel_stand', 'kc_stand_stempel_stand'], 'Wächter stößt sofort an');
   assert.ok(fenster.some((t) => /Wächter: Übertragung ins Stempelbuch war angehalten/.test(t)), fenster.join(' | '));
  } finally { globalThis.fetch = echtesFetch; console.error = echtesError; }
  const quelle = fs.readFileSync(path.join(MC, 'index.js'), 'utf8');
  assert.match(quelle, /onHaenger:\(\{frist\}\) => \{ try \{ console\.error\(`\[Stempel-Übertrag\] Übertragung ins Stempelbuch hing/);
 });

 await pruefe('5 PC-Manager-Text: „hängt“ zuerst und rot, kurzer Hänger als Hinweis (Kasse und Schulung gleich)', () => {
  for (const datei of ['pc-manager/time-clock-supabase-sync.js', 'schulung/pc-manager/time-clock-supabase-sync.js']) {
   delete require.cache[require.resolve(path.join(WURZEL, datei))];
   const {tcStatusText} = require(path.join(WURZEL, datei));
   const jetzt = Date.parse('2026-12-13T11:30:00Z');
   const a = tcStatusText({pending:0, standWeg:'aktiv', haengt:true, lastAttemptAt:'2026-12-13T11:10:00Z', lastOkWeg:'stand', lastOkAt:'2026-12-13T11:10:00Z'}, false, jetzt);
   assert.ok(a.warn && /^❌ Übertragung ins Stempelbuch hängt – letzter Versuch 12:10/.test(a.text) && /schwarzes Fenster/.test(a.text), datei + ': ' + a.text);
   const b = tcStatusText({pending:0, standWeg:'aktiv', haengt:false, lastHangAt:'2026-12-13T11:20:00Z'}, false, jetzt);
   assert.ok(/Um 12:20 hing die Übertragung kurz/.test(b.text), datei + ': ' + b.text);
   const c = tcStatusText({pending:0, standWeg:'aktiv', haengt:false, lastHangAt:'2026-12-13T09:00:00Z'}, false, jetzt);
   assert.ok(!/hing/.test(c.text) && !c.warn, datei + ': ' + c.text);
  }
  for (const d of ['pc-manager', 'schulung/pc-manager']) assert.match(fs.readFileSync(path.join(WURZEL, d, 'index.html'), 'utf8'), /time-clock-supabase-sync\.js\?build=stempel-v3/);
 });

 clearInterval(wach);
 if (rot) { console.log(`\n${rot} Prüfung(en) rot.`); process.exit(1); }
 console.log('\nKC-STEMPEL-WAECHTER: alle Prüfungen grün.');
})();
