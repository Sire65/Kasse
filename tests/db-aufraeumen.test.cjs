// KC-DB-AUFRAEUMEN (13.12.2026, Prüfbericht Kassenverkehr Paket 1 / A4)
// Tägliches, schonendes Aufräumen der Diagnosedaten im Mini-PC + Indizes für die häufigen Abfragen.
//   - received_events (Buchungen) werden NIE gelöscht, das Auditprotokoll auch nicht
//   - live_event_log nur, was die Stand-Brücke schon nach Hause geschickt hat (gesendetBis)
//   - Outbox der Kassen: nur 'acked'; pending / dead_letter / oversized nie
//   - in Portionen; ein Fehler stört den Betrieb nie
//   - Indizes OHNE neue Schema-Version: eine ältere Programmversion startet mit der Datenbank weiterhin (Rückweg)
// Ohne Netz. Aufruf: node tests/db-aufraeumen.test.cjs
'use strict';
const path = require('path'), fs = require('fs'), os = require('os');
const W = path.join(__dirname, '..');
const DIENST = path.join(W, 'markt-kasse-suite', 'backend-source');
let fehler = 0;
const pruefe = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) fehler++; };
const lies = (p) => fs.readFileSync(path.join(DIENST, p), 'utf8');

let ManagerCompanion, DeviceCompanion, StandBruecke, managerDb, deviceDb;
try {
  ({ ManagerCompanion } = require(path.join(DIENST, 'manager-companion')));
  ({ DeviceCompanion } = require(path.join(DIENST, 'device-companion')));
  ({ StandBruecke } = require(path.join(DIENST, 'stand-bruecke')));
  managerDb = require(path.join(DIENST, 'manager-companion', 'db.js'));
  deviceDb = require(path.join(DIENST, 'device-companion', 'db.js'));
} catch (e) { console.log('  übersprungen: Abhängigkeiten des Manager-Dienstes fehlen (' + e.message + ')'); process.exit(0); }
const { starteTaeglichesAufraeumen } = require(path.join(DIENST, 'aufraeumen-taeglich.js'));
const { DatabaseSync } = require('node:sqlite');

const tageAlt = (t) => new Date(Date.now() - t * 86400000).toISOString();

// Der Zeitgeber hält den Prozess absichtlich nicht offen (unref) - im Dienst laufen ohnehin Server. Im Test hält ihn das hier offen,
// sonst endete der Test mitten im Lauf scheinbar erfolgreich.
const offenHalten = setInterval(() => {}, 1000);
let fertig = false;
process.on('exit', (c) => { if (!fertig && c === 0) { console.log('FEHLER  Test vorzeitig beendet'); process.exitCode = 1; } });
(async () => {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-aufr-'));
  try {
    // ---------- Schema-Version und Rückweg ----------
    pruefe('Manager-Schema bleibt Version 29 (kein neuer Migrationsschritt)', managerDb.SCHEMA_VERSION === 29);
    pruefe('Kassen-Schema bleibt Version 11', deviceDb.SCHEMA_VERSION === 11);

    // ---------- Manager ----------
    const mgrPfad = path.join(ordner, 'mgr.sqlite');
    const mgr = new ManagerCompanion({ dbPath: mgrPfad });
    const db = mgr.db;
    const idx = (t) => db.prepare(`PRAGMA index_list(${t})`).all().map((r) => r.name);
    pruefe('Index received_events (type, received_at) angelegt', idx('received_events').includes('idx_received_events_type_zeit'));
    pruefe('Index live_event_log (register_id, received_at) angelegt', idx('live_event_log').includes('idx_live_event_log_kasse_zeit'));
    pruefe('user_version unverändert 29', db.prepare('PRAGMA user_version').get().user_version === 29);
    const plan = (sql, ...a) => db.prepare('EXPLAIN QUERY PLAN ' + sql).all(...a).map((r) => r.detail).join(' | ');
    const p1 = plan("SELECT event_id, device_instance_id, payload, received_at FROM received_events WHERE type = 'sale' AND received_at > ? ORDER BY received_at ASC", tageAlt(1));
    pruefe('/verkaeufe-abholen?seit= nutzt den neuen Index', /idx_received_events_type_zeit/.test(p1), p1);
    const p2 = plan("SELECT register_id, MAX(received_at) AS zuletzt FROM live_event_log WHERE type NOT IN ('wechselgeld_geschickt', 'wechselgeld_bestaetigt', 'nachricht_gesendet') GROUP BY register_id");
    pruefe('/kassen-verbindungen nutzt den neuen Index', /idx_live_event_log_kasse_zeit/.test(p2), p2);

    // Testdaten: alt (über der Frist) und frisch
    const ins = {
      ev: db.prepare("INSERT INTO received_events (event_id, device_instance_id, sequence_number, type, payload, received_at) VALUES (?, 'd1', ?, 'sale', '{}', ?)"),
      live: db.prepare("INSERT INTO live_event_log (type, register_id, payload, received_at) VALUES ('heartbeat', 'KASSE-01', '{}', ?)"),
      lag: db.prepare("INSERT INTO connection_quality_log (register_id, lag_ms, recorded_at) VALUES ('KASSE-01', 20, ?)"),
      anom: db.prepare("INSERT INTO sequence_anomalies (device_instance_id, event_id, sequence_number, expected_sequence, kind, detected_at) VALUES ('d1', 'e', 1, 1, 'gap', ?)"),
      dead: db.prepare("INSERT INTO dead_letter_actions (device_instance_id, event_id, action, at) VALUES ('d1', 'e', 'retry', ?)"),
    };
    for (let i = 0; i < 20; i++) ins.ev.run('alt-' + i, i + 1, tageAlt(200));
    for (let i = 0; i < 10; i++) ins.live.run(tageAlt(40));        // ids 1..10 alt
    for (let i = 0; i < 5; i++) ins.live.run(tageAlt(1));          // ids 11..15 frisch
    for (let i = 0; i < 7; i++) ins.lag.run(tageAlt(8)); for (let i = 0; i < 3; i++) ins.lag.run(tageAlt(1));
    for (let i = 0; i < 4; i++) ins.anom.run(tageAlt(100)); ins.anom.run(tageAlt(5));
    for (let i = 0; i < 2; i++) ins.dead.run(tageAlt(100)); ins.dead.run(tageAlt(5));
    const audit = db.prepare('SELECT COUNT(*) n FROM admin_audit_log').get().n;
    const zahl = (t, w = '1=1') => db.prepare(`SELECT COUNT(*) n FROM ${t} WHERE ${w}`).get().n;

    // Stand-Brücke hat erst bis id 6 nach Hause geschickt
    const logs = [];
    const lauf = starteTaeglichesAufraeumen({ name: 'Test-Manager', log: (m) => logs.push(m), ersteNachMs: 3600000, portion: 3, pauseMs: 1,
      schritt: (portion) => mgr.pruneOperationalData(90, 30, 7, 90, { maxZeilen: portion, liveEventBisId: 6 }) });
    const summe = await lauf.einmal();
    lauf.stopp();
    pruefe('Buchungen (received_events) bleiben alle, auch 200 Tage alte', zahl('received_events') === 20);
    pruefe('Auditprotokoll unangetastet', db.prepare('SELECT COUNT(*) n FROM admin_audit_log').get().n === audit);
    pruefe('live_event_log: alte, schon gesendete (id ≤ 6) entfernt', zahl('live_event_log', 'id <= 6') === 0);
    pruefe('live_event_log: alte, NOCH NICHT gesendete (id 7–10) bleiben', zahl('live_event_log', 'id BETWEEN 7 AND 10') === 4);
    pruefe('live_event_log: frische bleiben', zahl('live_event_log', 'id > 10') === 5);
    pruefe('Antwortzeiten älter als 7 Tage entfernt, frische bleiben', zahl('connection_quality_log') === 3);
    pruefe('Sequenz-Auffälligkeiten / Dead-Letter-Vermerke älter als 90 Tage entfernt', zahl('sequence_anomalies') === 1 && zahl('dead_letter_actions') === 1);
    pruefe('in Portionen (höchstens 3 je Tabelle und Schritt) bis alles erledigt war', summe && summe.prunedLiveEvents === 6 && summe.prunedLag === 7 && summe.prunedAnomalies === 4, JSON.stringify(summe));
    pruefe('Ergebnis wird im Fenster gemeldet', logs.some((m) => /Test-Manager: 19 alte Diagnose-Zeile/.test(m)), logs.join(' / '));
    // ohne Stand-Brücke (null): keine Grenze für live_event_log
    mgr.pruneOperationalData(90, 30, 7, 90, { maxZeilen: 100, liveEventBisId: null });
    pruefe('ohne eingerichtete Stand-Brücke: alte Ereignisse nach Frist entfernt', zahl('live_event_log', 'id BETWEEN 7 AND 10') === 0 && zahl('live_event_log') === 5);
    // bisheriger Aufruf ohne opt: unverändert
    ins.live.run(tageAlt(40));
    const r = mgr.pruneOperationalData();
    pruefe('Aufruf ohne Zusatz wirkt wie bisher', r.prunedLiveEvents === 1 && 'prunedStatistikFenster' in r);
    mgr.db.close();

    // Rückweg: ältere Programmversion (prüft nur user_version ≤ 29) öffnet die Datenbank weiterhin
    const roh = new DatabaseSync(mgrPfad);
    pruefe('Rückweg: user_version der Datenbank weiterhin 29 – alte Programmversion startet', roh.prepare('PRAGMA user_version').get().user_version === 29);
    roh.close();
    const wieder = managerDb.openManagerDb(mgrPfad); // zweites Öffnen: Indizes schon da, kein Fehler
    pruefe('erneutes Öffnen mit vorhandenen Indizes ohne Fehler', !!wieder); wieder.close();

    // ---------- Kassen-Dienst ----------
    const dev = new DeviceCompanion({ dbPath: path.join(ordner, 'k.sqlite') });
    const dz = (w) => dev.db.prepare(`SELECT COUNT(*) n FROM outbox WHERE ${w}`).get().n;
    pruefe('Teilindex über wartende Ereignisse angelegt', dev.db.prepare('PRAGMA index_list(outbox)').all().some((x) => x.name === 'idx_outbox_pending'));
    const dp = dev.db.prepare("EXPLAIN QUERY PLAN SELECT * FROM outbox WHERE status = 'pending' ORDER BY sequence_number").all().map((x) => x.detail).join(' | ');
    pruefe('sync() liest wartende Ereignisse über den Teilindex', /idx_outbox_pending/.test(dp), dp);
    const oi = dev.db.prepare("INSERT INTO outbox (event_id, sequence_number, type, payload, created_at_device, status) VALUES (?, ?, 'sale', '{}', ?, ?)");
    let s = 1;
    for (let i = 0; i < 7; i++) oi.run('a' + i, s++, tageAlt(40), 'acked');
    oi.run('p-alt', s++, tageAlt(40), 'pending'); oi.run('d-alt', s++, tageAlt(40), 'dead_letter'); oi.run('o-alt', s++, tageAlt(40), 'oversized');
    oi.run('a-neu', s++, tageAlt(2), 'acked');
    const dl = starteTaeglichesAufraeumen({ name: 'Test-Kasse', log: () => {}, ersteNachMs: 3600000, portion: 2, pauseMs: 1, schritt: (portion) => dev.pruneAcked(30, { maxZeilen: portion }) });
    const ds = await dl.einmal(); dl.stopp();
    pruefe('Outbox: alte bestätigte entfernt (in Portionen zu 2)', dz("status = 'acked'") === 1 && ds.pruned === 7, JSON.stringify(ds));
    pruefe('Outbox: wartende / nicht zustellbare / zu große bleiben, egal wie alt', dz("status IN ('pending','dead_letter','oversized')") === 3);
    pruefe('Kassen-Datenbank: user_version unverändert 11', dev.db.prepare('PRAGMA user_version').get().user_version === 11);
    dev.db.close();

    // ---------- Stand-Brücke: gesendetBis ----------
    const sbOrdner = path.join(ordner, 'stand'); fs.mkdirSync(sbOrdner);
    const sb = new StandBruecke({ manager: { db: null }, datenOrdner: sbOrdner, log: () => {}, fehlerLog: () => {} });
    pruefe('Stand-Brücke ohne Zugang: keine Grenze (null)', sb.gesendetBis() === null);
    const standId = '11111111-2222-3333-4444-555555555555';
    fs.writeFileSync(path.join(sbOrdner, 'stand-zugang.json'), JSON.stringify({ url: 'https://x.invalid', publishableKey: 'k', standId, geheimnis: 'a'.repeat(64) }));
    pruefe('Stand-Brücke mit Zugang, noch nichts gesendet: 0 (nichts aus live_event_log löschen)', sb.gesendetBis() === 0);
    fs.writeFileSync(path.join(sbOrdner, 'stand-bruecke-merk.json'), JSON.stringify({ standId, gesendetBis: 1234, erledigt: {} }));
    pruefe('Stand-Brücke: gesendetBis aus der Merkdatei', sb.gesendetBis() === 1234);
    fs.writeFileSync(path.join(sbOrdner, 'stand-bruecke-merk.json'), JSON.stringify({ standId: 'anderer', gesendetBis: 999, erledigt: {} }));
    pruefe('Stand-Brücke: Merkdatei eines anderen Stands zählt nicht (0)', sb.gesendetBis() === 0);

    // ---------- Zeitgeber ----------
    const fl = [];
    const kaputt = starteTaeglichesAufraeumen({ name: 'Kaputt', log: (m) => fl.push(m), ersteNachMs: 3600000, schritt: () => { throw new Error('database is locked'); } });
    const kr = await kaputt.einmal(); kaputt.stopp();
    pruefe('Fehler beim Aufräumen: gemeldet, nicht weitergeworfen', kr === null && fl.some((m) => /übersprungen \(database is locked\)/.test(m)));
    const zweimal = starteTaeglichesAufraeumen({ name: 'Doppelt', log: () => {}, ersteNachMs: 3600000, pauseMs: 20, portion: 1, schritt: () => ({ x: 1 }), maxRunden: 3 });
    const [a1, a2] = await Promise.all([zweimal.einmal(), zweimal.einmal()]); zweimal.stopp();
    pruefe('nie zwei Läufe gleichzeitig', a1 && a1.x === 3 && a2 === null);

    // ---------- Verdrahtung ----------
    pruefe('Manager-Dienst startet das tägliche Aufräumen mit Grenze der Stand-Brücke', /starteTaeglichesAufraeumen\(\{ name: 'Manager-Datenbank'[\s\S]*liveEventBisId: standBruecke\.gesendetBis\(\)/.test(lies('run-manager-service.js')));
    pruefe('Kassen-Dienst startet das tägliche Aufräumen (nur bestätigte, 30 Tage)', /starteTaeglichesAufraeumen\(\{ name: 'Kassen-Datenbank'[\s\S]*dev\.pruneAcked\(30, \{ maxZeilen: portion \}\)/.test(lies('run-device-companion.js')));
    pruefe('Zeitgeber hält den Prozess nie am Leben (unref)', (lies('aufraeumen-taeglich.js').match(/\.unref\(\)/g) || []).length >= 3);
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
  fertig = true; clearInterval(offenHalten);
  console.log(fehler ? `\n${fehler} FEHLER` : '\nAlle Prüfungen bestanden.');
  process.exit(fehler ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
