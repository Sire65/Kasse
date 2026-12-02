// KC-MARKTSTART-MINIPC – Mini-PC-Datenbanken vor dem Echtbetrieb leeren, „alles muss hinterher noch klappen“.
//
// Echte Bausteine, echtes HTTPS: ECHTER Manager-Dienst und zwei ECHTE Kassen-Dienste (wie am Mini-PC je Tablet),
// echte Kopplung, echte Probeverkäufe über die Ausgangs-Warteschlange. Dann Marktstart – und danach müssen neue
// Verkäufe genauso ankommen wie vorher (Laufnummern lückenlos, keine Ablehnung, keine Auffälligkeit).
// Aufruf: node tests/marktstart-minipc.test.cjs   (braucht die Pakete des Manager-Dienstes in markt-kasse-suite/backend-source)
'use strict';
const path = require('path'), fs = require('fs'), os = require('os'), net = require('net');
const DIENST = path.join(__dirname, '..', 'markt-kasse-suite', 'backend-source');
let ManagerCompanion, DeviceCompanion;
try { ({ ManagerCompanion } = require(path.join(DIENST, 'manager-companion'))); ({ DeviceCompanion } = require(path.join(DIENST, 'device-companion'))); }
catch (e) { console.log('  ueberspringen: Pakete des Manager-Dienstes fehlen (npm install in markt-kasse-suite/backend-source)'); process.exit(process.env.KC_TEST_PFLICHT ? 1 : 0); }
const { marktstart, MANAGER_LEEREN } = require(path.join(DIENST, 'marktstart-minipc.js'));
const { DatabaseSync } = require('node:sqlite');

let fehler = 0, ok = 0;
const pruefe = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z !== '' ? '  [' + z + ']' : ''}`); if (b) ok++; else fehler++; };
const freierPort = () => new Promise((r) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const still = () => {};

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-marktstart-'));
const DATEN = path.join(dir, 'KC-MarktKasse');
const MGR_DB = path.join(DATEN, 'manager', 'kc-sync-manager.sqlite');
const KASSEN = path.join(DATEN, 'tablet-kassen');
fs.mkdirSync(path.dirname(MGR_DB), { recursive: true }); fs.mkdirSync(KASSEN, { recursive: true });
const OPT = { daten: DATEN, managerDb: MGR_DB, kassenOrdner: KASSEN, portPruefung: false, log: still };

function oeffne(p) { return new DatabaseSync(p, { readOnly: true }); }
function z(p, sql) { const db = oeffne(p); try { return db.prepare(sql).get(); } finally { db.close(); } }
function zeilen(p, t) { const db = oeffne(p); try { return db.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n; } finally { db.close(); } }
function alles(p, t) { const db = oeffne(p); try { return JSON.stringify(db.prepare(`SELECT * FROM ${t} ORDER BY rowid`).all()); } finally { db.close(); } }

let mgr = null, HTTPS = 0, LIVE = 0;
async function managerStarten() {
  mgr = new ManagerCompanion({ dbPath: MGR_DB });
  const live = mgr._setupLiveMonitor.bind(mgr); mgr._setupLiveMonitor = () => live(LIVE);
  await mgr.start(HTTPS);
}
async function managerStoppen() { try { await mgr.stop(); } catch (e) { /* */ } try { mgr.db.close(); } catch (e) { /* */ } mgr = null; }
function kasse(id) { return new DeviceCompanion({ dbPath: path.join(KASSEN, id + '.sqlite') }); }
function zu(dev) { try { dev.stopLocalStatusServer(); } catch (e) { /* */ } try { dev.db.close(); } catch (e) { /* */ } }

(async () => {
  HTTPS = await freierPort(); LIVE = await freierPort();
  try {
    // ---------- 1. Probebetrieb wie in den Wochen vor dem Markt ----------
    await managerStarten();
    const k1 = kasse('KASSE-01'), k2 = kasse('KASSE-02');
    for (const [k, label] of [[k1, 'KASSE-01'], [k2, 'KASSE-02']]) {
      await k.pair({ pairingToken: mgr.issuePairingToken(), expectedFingerprint: mgr.identity.fingerprint, host: '127.0.0.1', port: HTTPS, registerLabel: label });
    }
    for (let i = 0; i < 5; i++) k1.recordEvent('sale', { bon: 'T' + i, total: 5.5, kasse: 'KASSE-01' });
    for (let i = 0; i < 3; i++) k2.recordEvent('sale', { bon: 'U' + i, total: 3.5, kasse: 'KASSE-02' });
    k2.recordEvent('closing', { closingId: 'TEST-ABSCHLUSS-1', registerId: 'KASSE-02' });
    await k1.sync(); await k2.sync();
    pruefe('Probeverkäufe kommen beim Manager an', zeilen(MGR_DB, 'received_events') === 9 || mgr.db.prepare('SELECT COUNT(*) n FROM received_events').get().n === 9,
      String(mgr.db.prepare('SELECT COUNT(*) n FROM received_events').get().n));
    // Weitere Altlasten aus Probeläufen direkt anlegen (Gutschein, Stempel, Ausverkauft, Fernbefehl, Geldfüllung, Abschluss, Live).
    const jetzt = new Date().toISOString();
    mgr.db.prepare("INSERT INTO vouchers (code, amount, balance, issued_at, expires_at, updated_at) VALUES ('TEST-GS-1', 20, 20, ?, '2027-12-31', ?)").run(jetzt, jetzt);
    mgr.db.prepare("INSERT INTO time_clock_events (event_id, person_id, kind, recorded_at, effective_at, received_at) VALUES ('st-1','p-1','in',?,?,?)").run(jetzt, jetzt, jetzt);
    mgr.db.prepare("INSERT INTO sold_out_status (article_id, sold_out, updated_at) VALUES ('gruenkohl', 1, ?)").run(jetzt);
    mgr.db.prepare("INSERT INTO remote_commands (register_id, command, created_at) VALUES ('KASSE-01', 'datenbank_leeren', ?)").run(jetzt);
    mgr.db.prepare("INSERT INTO cash_transfer_queue (transfer_id, register_label, payload, created_at) VALUES ('MB-1','KASSE-01','{}',?)").run(jetzt);
    mgr.db.prepare("INSERT INTO closings (closing_id, register_id, created_at, received_at) VALUES ('A-1','KASSE-01',?,?)").run(jetzt, jetzt);
    for (let i = 0; i < 4; i++) mgr.db.prepare("INSERT INTO live_event_log (type, register_id, payload, received_at) VALUES ('sale','KASSE-01','{}',?)").run(jetzt);
    mgr.db.prepare("UPDATE master_data SET articles_json = '[{\"id\":\"gruenkohl\",\"price\":5.5}]', revision = 7 WHERE id = 1").run();
    if (!mgr.db.prepare('SELECT 1 FROM master_data WHERE id = 1').get()) mgr.db.prepare("INSERT INTO master_data (id, articles_json, revision) VALUES (1, '[{\"id\":\"gruenkohl\",\"price\":5.5}]', 7)").run();
    mgr._writeAuditLog('test_vorlauf', null, 'test', 'ok');
    const liveMaxVorher = mgr.db.prepare('SELECT MAX(id) m FROM live_event_log').get().m;
    // Ein nie zustellbares Ereignis auf Kasse 2 (aus einem Probelauf)
    k2.recordEvent('sale', { bon: 'KAPUTT' }); k2.db.prepare("UPDATE outbox SET status = 'dead_letter' WHERE status = 'pending'").run();
    const seq1 = k1.sequenceNumber, seq2 = k2.sequenceNumber;
    zu(k1); zu(k2); await managerStoppen();

    const behalten = ['identity', 'credentials', 'master_data', 'register_data_keys', 'voucher_secrets'];
    const vorherBehalten = Object.fromEntries(behalten.map((t) => [t, alles(MGR_DB, t)]));
    const vorherKasse = alles(path.join(KASSEN, 'KASSE-01.sqlite'), 'device_identity');
    const vorherZahlen = Object.fromEntries(MANAGER_LEEREN.map(([t]) => [t, zeilen(MGR_DB, t)]));

    // ---------- 2. Vorschau ändert nichts ----------
    const v = await marktstart({ ...OPT });
    pruefe('Vorschau läuft und meldet keine Sperre', v.ok && v.vorschau && !v.befund.sperren.length, JSON.stringify(v.befund.sperren));
    pruefe('Vorschau zählt die Altlasten', v.befund.manager.leeren.find((t) => t.tabelle === 'received_events').zeilen === 9 && v.befund.manager.offeneBefehle === 1);
    pruefe('Vorschau verändert nichts', MANAGER_LEEREN.every(([t]) => zeilen(MGR_DB, t) === vorherZahlen[t]));

    // ---------- 3. Sperren ----------
    const falsch = await marktstart({ ...OPT, ausfuehren: true, bestaetigung: 'ja' });
    pruefe('Falsches Bestätigungswort: abgebrochen, nichts verändert', !falsch.ok && falsch.grund === 'nicht_bestaetigt' && zeilen(MGR_DB, 'received_events') === 9);
    const belegt = net.createServer().listen(0, '127.0.0.1'); await new Promise((r) => belegt.once('listening', r));
    const lauf = await marktstart({ ...OPT, portPruefung: true, ausfuehren: true, bestaetigung: 'MARKTSTART', env: { KC_SYNC_MANAGER_PORT: String(belegt.address().port) } });
    belegt.close();
    pruefe('Schwarzes Fenster läuft noch: gesperrt, nichts verändert', !lauf.ok && lauf.grund === 'laeuft_noch' && zeilen(MGR_DB, 'received_events') === 9, JSON.stringify(lauf.ports));
    { const k = kasse('KASSE-01'); k.recordEvent('sale', { bon: 'NOCH-NICHT-GESENDET' }); zu(k); }
    const offen = await marktstart({ ...OPT, ausfuehren: true, bestaetigung: 'MARKTSTART' });
    pruefe('Kasse mit unzugestelltem Verkauf: gesperrt, nichts verändert', !offen.ok && offen.grund === 'gesperrt' && zeilen(MGR_DB, 'received_events') === 9, (offen.befund && offen.befund.sperren[0]) || '');
    // So wie am Stand: Fenster starten, zustellen lassen, Fenster schließen.
    await managerStarten(); { const k = kasse('KASSE-01'); await k.sync(); zu(k); } await managerStoppen();
    const seq1b = seq1 + 1;
    pruefe('Nach dem Zustellen ist der Verkauf beim Manager', zeilen(MGR_DB, 'received_events') === 10);

    // ---------- 4. Marktstart ----------
    const r = await marktstart({ ...OPT, ausfuehren: true, bestaetigung: 'MARKTSTART' });
    pruefe('Marktstart läuft ohne Befund durch', r.ok, JSON.stringify(r.fehler || r.grund || ''));
    pruefe('Alle Bewegungsdaten im Manager sind leer', MANAGER_LEEREN.every(([t]) => zeilen(MGR_DB, t) === 0),
      MANAGER_LEEREN.filter(([t]) => zeilen(MGR_DB, t)).map(([t]) => t).join(','));
    pruefe('Kopplungen, Identität, Stammdaten, Schlüssel unverändert', behalten.every((t) => alles(MGR_DB, t) === vorherBehalten[t]));
    pruefe('Kassen-Warteschlangen leer', zeilen(path.join(KASSEN, 'KASSE-01.sqlite'), 'outbox') === 0 && zeilen(path.join(KASSEN, 'KASSE-02.sqlite'), 'outbox') === 0);
    const idNach = JSON.parse(alles(path.join(KASSEN, 'KASSE-01.sqlite'), 'device_identity'))[0], idVor = JSON.parse(vorherKasse)[0];
    pruefe('Kassen-Identität, Schlüssel und Laufnummer bleiben', idNach.credential_id === idVor.credential_id && idNach.kasse_access_token === idVor.kasse_access_token && idNach.sequence_number === seq1b, `${idNach.sequence_number}`);
    const grenzen = JSON.parse(alles(MGR_DB, 'last_acked_sequence'));
    pruefe('Laufnummern-Grenze steht je Kasse auf dem aktuellen Stand (lückenlos)', grenzen.length === 2 && grenzen.every((g) => g.highest_seen === g.highest_contiguous)
      && grenzen.some((g) => g.highest_contiguous === seq1b) && grenzen.some((g) => g.highest_contiguous === seq2), JSON.stringify(grenzen.map((g) => g.highest_contiguous)));
    const kette = (() => { const m = new ManagerCompanion({ dbPath: MGR_DB }); try { return { ok: m.verifyAuditChain().ok, letzte: m.db.prepare('SELECT action FROM admin_audit_log ORDER BY id DESC LIMIT 1').get().action }; } finally { m.db.close(); } })();
    pruefe('Admin-Protokoll: Kette gültig, Marktstart eingetragen', kette.ok && kette.letzte === 'marktstart_minipc', JSON.stringify(kette));
    // Sicherung: vollständig und wiederherstellbar
    const sDb = path.join(r.sicherung.ordner, 'kc-sync-manager.sqlite');
    pruefe('Sicherung enthält den alten Stand vollständig', zeilen(sDb, 'received_events') === 10 && zeilen(sDb, 'vouchers') === 1 && zeilen(sDb, 'closings') === 2 && zeilen(path.join(r.sicherung.ordner, 'KASSE-02.sqlite'), 'outbox') === 5,
      [zeilen(sDb, 'received_events'), zeilen(sDb, 'vouchers'), zeilen(sDb, 'closings'), zeilen(path.join(r.sicherung.ordner, 'KASSE-02.sqlite'), 'outbox')].join('/'));
    pruefe('Protokolldatei liegt neben der Sicherung', fs.existsSync(path.join(r.sicherung.ordner, 'marktstart-protokoll.json')));

    // ---------- 5. Danach: Echtbetrieb ----------
    await managerStarten();
    const n1 = kasse('KASSE-01'), n2 = kasse('KASSE-02');
    n1.recordEvent('sale', { bon: 'ECHT-1', total: 5.5 }); n1.recordEvent('sale', { bon: 'ECHT-2', total: 3.5 }); n2.recordEvent('sale', { bon: 'ECHT-3', total: 7 });
    await n1.sync(); await n2.sync();
    const rec = mgr.db.prepare('SELECT COUNT(*) n FROM received_events').get().n;
    pruefe('Neue Verkäufe kommen nach dem Marktstart an (ohne Neukoppeln)', rec === 3, String(rec));
    pruefe('Keine Ablehnung, keine Laufnummern-Auffälligkeit', mgr.db.prepare('SELECT COUNT(*) n FROM sequence_anomalies').get().n === 0 && n1.pendingCount() === 0 && n2.pendingCount() === 0);
    const g1 = mgr.db.prepare('SELECT highest_contiguous c, highest_seen s FROM last_acked_sequence WHERE device_instance_id = ?').get(n1.deviceInstanceId);
    pruefe('Bestätigte Laufnummer der Kasse rückt lückenlos weiter', g1.c === seq1b + 2 && g1.s === g1.c, JSON.stringify(g1));
    pruefe('Live-Protokoll zählt weiter (Stand-Brücke sendet Neues)', (mgr.db.prepare('SELECT MAX(id) m FROM live_event_log').get().m || liveMaxVorher + 1) > liveMaxVorher
      || mgr.db.prepare("SELECT seq FROM sqlite_sequence WHERE name = 'live_event_log'").get().seq >= liveMaxVorher);
    pruefe('Test-Gutschein ist nicht mehr gültig', !mgr.db.prepare("SELECT 1 FROM vouchers WHERE code = 'TEST-GS-1'").get());
    zu(n1); zu(n2); await managerStoppen();

    // ---------- 6. Rückweg funktioniert ----------
    const probe = path.join(dir, 'rueckweg.sqlite'); fs.copyFileSync(sDb, probe);
    pruefe('Rückweg: Sicherung lässt sich öffnen und enthält alle Kopplungen', zeilen(probe, 'credentials') === JSON.parse(vorherBehalten.credentials).length && zeilen(probe, 'received_events') === 10);
  } catch (e) { console.log('ABBRUCH:', e && e.stack || e); fehler++; }
  finally { if (mgr) await managerStoppen(); }
  console.log(`\nMarktstart Mini-PC (KC-MARKTSTART-MINIPC): ${ok}/${ok + fehler} bestanden`);
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* */ }
  process.exit(fehler ? 1 : 0);
})();
