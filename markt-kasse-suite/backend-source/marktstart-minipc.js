// KC MarktKasse – Marktstart am Mini-PC: Test- und Bewegungsdaten in den Datenbanken des schwarzen
// Fensters kontrolliert leeren (Feature KC-MARKTSTART-MINIPC, Wunsch Hansi 02.12.2026:
// „Für den Echtbetrieb müssen die Datenbanken und Tabellen vorbereitet sein, leer sein, ohne Altlasten …
// Aber Vorsicht. Alles muss hinterher noch klappen.“)
//
// WARUM ES DIESE DATEI GIBT
// Die Seite market-start-reset/ leert nur den Speicher des Browsers, in dem sie geöffnet wird. Die
// Datenbanken des Mini-PCs (Manager-Dienst und je Tablet-Kasse ein Kassen-Dienst) erreicht sie nicht.
// Dort lagen Verkäufe, Abschlüsse, Geldübergaben, Gutscheine und Stempelzeiten aus den Probeläufen.
//
// WAS GELEERT WIRD (nur Bewegungsdaten)
//   Manager:  empfangene Kassen-Ereignisse, Abschlüsse, Geld-/Kassettenprotokolle, Geldfüllungen,
//             Gutscheine (ausgegebene Guthaben), Stempelzeiten, Ausverkauft-Markierungen, Fernbefehle,
//             Live-/Verbindungs-/Auffälligkeits-Protokolle.
//   Kassen:   bereits zugestellte (und nie zustellbare) Einträge der Ausgangs-Warteschlange.
// WAS BLEIBT (alles, was für „läuft danach weiter“ nötig ist)
//   Identität und Zertifikat des Managers, Kopplungen und Zugangsschlüssel der Tablets (QR-Zettel bleiben
//   gültig), Datenschlüssel der Kassen, Stammdaten (Artikel, Konten, Einstellungen), Dienstplan,
//   Gutschein-Signaturschlüssel und -Nummernvorrat, Admin-Protokoll (bekommt einen Eintrag dazu).
//
// DIE STELLE, AN DER ES SONST SCHIEFGINGE: die Laufnummern
// Jede Kasse zählt ihre Ereignisse fortlaufend (device_identity.sequence_number). Der Manager merkt sich je
// Kasse, bis zu welcher Nummer er lückenlos alles hat (last_acked_sequence) und rechnet diese Grenze aus den
// gespeicherten Ereignissen weiter. Die Laufnummern werden deshalb NIE zurückgesetzt. Stattdessen wird beim
// Leeren je Kasse festgehalten: „bis zur aktuellen Nummer ist alles erledigt“. Das nächste echte Ereignis
// (Nummer + 1) schließt dann nahtlos an. Ereignis-IDs sind Zufalls-UUIDs – es gibt keine Verwechslung mit
// gelöschten Ereignissen.
//
// SICHERHEIT (Ablauf nach AGENTS.md Regel 10)
//   1. Analyse + Vorschau (Standard, ändert nichts).
//   2. Sperren: schwarzes Fenster muss geschlossen sein; keine Kasse darf noch unzugestellte Verkäufe haben.
//   3. Wiederherstellungspunkt: vollständige Kopie jeder Datenbank (VACUUM INTO), geprüft auf Lesbarkeit und
//      Zeilenzahl, BEVOR etwas gelöscht wird.
//   4. Ausführung nur mit Eingabe des Bestätigungsworts MARKTSTART.
//   5. Je Datenbank eine Transaktion – entweder alles oder nichts.
//   6. Nachprüfung (Bewegungsdaten 0, Stammdaten unverändert, Datenbank intakt, Protokollkette gültig).
//   7. Eintrag im fälschungssicheren Admin-Protokoll des Managers + Protokolldatei neben der Sicherung.
//
// Aufruf:  node marktstart-minipc.js               Vorschau
//          node marktstart-minipc.js --ausfuehren  leeren (fragt nach MARKTSTART)
// Rückweg: Sicherungsordner wird am Ende genannt. Dateien von dort zurückkopieren (schwarzes Fenster zu).
'use strict';
const fs = require('fs');
const os = require('os');
const net = require('net');
const path = require('path');
const readline = require('readline');
const { openManagerDb } = require('./manager-companion/db');
const { openDeviceDb } = require('./device-companion/db');

const VERSION = '1.0.0';
const BESTAETIGUNG = 'MARKTSTART';
const MANAGER_DB_NAME = 'kc-sync-manager.sqlite';

// Manager: Tabellen mit Bewegungsdaten (werden geleert).
const MANAGER_LEEREN = [
  ['received_events', 'Kassen-Ereignisse (Verkäufe, Stornos, Abschlüsse …)'],
  ['closings', 'Tagesabschlüsse'],
  ['cash_transfer_log', 'Geldübergaben / Zählungen'],
  ['cash_protocol_log', 'Übergabeprotokolle (Belege)'],
  ['cash_transfer_queue', 'Geldfüllungen für Kassen (Warteschlange)'],
  ['finance_bridge_transfers', 'Geldübergaben Money Butler (Warteschlange)'],
  ['vouchers', 'Ausgegebene Gutscheine (Guthaben)'],
  ['time_clock_events', 'Stempelzeiten (Kommen/Gehen)'],
  ['sold_out_status', 'Ausverkauft-Markierungen'],
  ['remote_commands', 'Fernbefehle an Kassen'],
  ['dead_letter_actions', 'Bearbeitungen nicht zustellbarer Ereignisse'],
  ['sequence_anomalies', 'Auffälligkeiten der Laufnummern'],
  ['live_event_log', 'Live-Protokoll'],
  ['connection_quality_log', 'Verbindungsqualität'],
];
// Manager: Tabellen, die unverändert bleiben MÜSSEN (werden vor/nach verglichen).
const MANAGER_BEHALTEN = ['identity', 'credentials', 'pairing_tokens', 'register_data_keys', 'master_data', 'dienstplan',
  'voucher_secrets', 'voucher_numbers', 'certificate_history'];
// Kassen: Tabellen, die unverändert bleiben MÜSSEN.
const KASSE_BEHALTEN = ['device_identity', 'master_data_cache', 'dienstplan_cache', 'local_settings', 'voucher_number_stock'];

function datenWurzel(env = process.env) {
  if (env.KC_DATEN_WURZEL) return path.resolve(env.KC_DATEN_WURZEL);
  if (process.platform === 'win32' && env.LOCALAPPDATA) return path.join(env.LOCALAPPDATA, 'KC-MarktKasse');
  return path.join(os.homedir(), '.kc-marktkasse');
}

// Dieselben Pfade wie starter/kc-paket.js (Manager) und kassen-start.js (Tablet-Kassen).
function findePfade({ daten, managerDb, kassenOrdner, env = process.env } = {}) {
  const wurzel = daten ? path.resolve(daten) : datenWurzel(env);
  const manager = managerDb ? path.resolve(managerDb)
    : env.KC_SYNC_MANAGER_DB_PATH ? path.resolve(env.KC_SYNC_MANAGER_DB_PATH)
      : path.join(wurzel, 'manager', MANAGER_DB_NAME);
  const kassen = kassenOrdner ? path.resolve(kassenOrdner)
    : env.KC_KASSEN_DATEN ? path.resolve(env.KC_KASSEN_DATEN)
      : path.join(wurzel, 'tablet-kassen');
  let kassenDbs = [];
  try { kassenDbs = fs.readdirSync(kassen).filter((n) => /\.sqlite$/i.test(n)).sort().map((n) => ({ id: n.replace(/\.sqlite$/i, ''), pfad: path.join(kassen, n) })); }
  catch (e) { kassenDbs = []; }
  let ports = [];
  try {
    // Format von kassen-start.js: { kassen: { "KASSE-01": { port, zettel: { webserverPort, … } } } }
    const z = JSON.parse(fs.readFileSync(path.join(kassen, 'kassen-start.json'), 'utf8'));
    for (const k of Object.values((z && z.kassen) || {})) {
      if (!k) continue;
      ports.push(Number(k.port));
      if (k.zettel) ports.push(Number(k.zettel.webserverPort));
    }
    ports = ports.filter((n) => Number.isInteger(n) && n > 0);
  } catch (e) { /* keine Zuordnung – dann nur die Standardports */ }
  return { wurzel, manager, kassenOrdner: kassen, kassenDbs, kassenPorts: ports };
}

function portOffen(port, host = '127.0.0.1', ms = 400) {
  return new Promise((ok) => {
    const s = net.connect({ port, host });
    const fertig = (offen) => { s.destroy(); ok(offen); };
    s.setTimeout(ms, () => fertig(false));
    s.once('connect', () => fertig(true));
    s.once('error', () => fertig(false));
  });
}

async function laeuftNoch({ kassenPorts = [], env = process.env } = {}) {
  const ports = [...new Set([Number(env.KC_SYNC_MANAGER_PORT) || 8543, 47392, Number(env.KC_SYNC_WEBSERVER_PORT) || 8090,
    47500, 47501, 47502, 47503, ...kassenPorts])];
  const offen = [];
  for (const p of ports) if (await portOffen(p)) offen.push(p);
  return offen;
}

function tabelleDa(db, name) { return !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name); }
function zahl(db, name, where = '') { return tabelleDa(db, name) ? db.prepare(`SELECT COUNT(*) AS n FROM ${name} ${where}`).get().n : 0; }
// Inhalts-Abdruck einer Tabelle: weist nach, dass sie Zeile für Zeile unverändert geblieben ist.
function abdruck(db, name) {
  if (!tabelleDa(db, name)) return 'fehlt';
  const crypto = require('crypto');
  const h = crypto.createHash('sha256');
  for (const r of db.prepare(`SELECT * FROM ${name} ORDER BY rowid`).all()) h.update(JSON.stringify(r));
  return h.digest('hex');
}
function intakt(db) { return db.prepare('PRAGMA integrity_check').get().integrity_check === 'ok'; }

// ---------- Analyse (ändert nichts) ----------
function analysiere(pfade) {
  const befund = { manager: null, kassen: [], sperren: [], hinweise: [] };
  if (!fs.existsSync(pfade.manager)) {
    befund.sperren.push(`Manager-Datenbank nicht gefunden: ${pfade.manager}`);
  } else {
    const db = openManagerDb(pfade.manager);
    try {
      const leeren = MANAGER_LEEREN.map(([t, text]) => ({ tabelle: t, text, zeilen: zahl(db, t) }));
      const offeneBefehle = zahl(db, 'remote_commands', 'WHERE delivered = 0');
      const geraete = tabelleDa(db, 'last_acked_sequence') ? db.prepare('SELECT device_instance_id, highest_seen, highest_contiguous FROM last_acked_sequence').all() : [];
      befund.manager = { pfad: pfade.manager, leeren, offeneBefehle, geraete, kopplungen: zahl(db, 'credentials', 'WHERE revoked = 0'), artikelStand: zahl(db, 'master_data') };
      if (offeneBefehle) befund.hinweise.push(`${offeneBefehle} Fernbefehl(e) an Kassen sind noch nicht abgeholt – sie werden mit gelöscht und daher nie ausgeführt.`);
    } finally { db.close(); }
  }
  for (const k of pfade.kassenDbs) {
    const db = openDeviceDb(k.pfad);
    try {
      const id = db.prepare('SELECT device_instance_id, sequence_number, credential_id FROM device_identity WHERE id = 1').get() || {};
      const offen = zahl(db, 'outbox', "WHERE status = 'pending'");
      const zugestellt = zahl(db, 'outbox', "WHERE status = 'acked'");
      const unzustellbar = zahl(db, 'outbox', "WHERE status NOT IN ('pending','acked')");
      befund.kassen.push({ id: k.id, pfad: k.pfad, geraet: id.device_instance_id || null, laufnummer: id.sequence_number || 0, gekoppelt: !!id.credential_id, offen, zugestellt, unzustellbar });
      if (offen) befund.sperren.push(`${k.id}: ${offen} Ereignis(se) noch nicht beim Manager angekommen. Schwarzes Fenster starten, warten bis alle Kassen-LEDs grün sind, Fenster schließen, dann erneut versuchen.`);
      if (unzustellbar) befund.hinweise.push(`${k.id}: ${unzustellbar} nie zustellbare(s) Ereignis(se) aus den Probeläufen – werden mit geleert (in der Sicherung erhalten).`);
    } finally { db.close(); }
  }
  if (!pfade.kassenDbs.length) befund.hinweise.push(`Keine Tablet-Kassen-Datenbanken gefunden in ${pfade.kassenOrdner}.`);
  return befund;
}

function druckeVorschau(befund, log) {
  log('');
  log('================================================================');
  log(` KC MARKTSTART – MINI-PC ${VERSION}: VORSCHAU (es wurde nichts verändert)`);
  log('================================================================');
  if (befund.manager) {
    log(`Manager-Datenbank: ${befund.manager.pfad}`);
    log('  Wird geleert:');
    for (const t of befund.manager.leeren) log(`    ${String(t.zeilen).padStart(7)}  ${t.text}`);
    log(`  Bleibt erhalten: ${befund.manager.kopplungen} gültige Kassen-Kopplung(en), Stammdaten, Dienstplan, Schlüssel, Admin-Protokoll.`);
  }
  for (const k of befund.kassen) {
    log(`Kasse ${k.id}: Laufnummer ${k.laufnummer} (bleibt), ${k.gekoppelt ? 'gekoppelt (bleibt)' : 'NICHT gekoppelt'}, Warteschlange: ${k.zugestellt} zugestellt / ${k.unzustellbar} unzustellbar werden geleert, ${k.offen} offen`);
  }
  for (const h of befund.hinweise) log(`  Hinweis: ${h}`);
  for (const s of befund.sperren) log(`  !! GESPERRT: ${s}`);
  log('');
}

// ---------- Wiederherstellungspunkt ----------
function sichere(pfade, befund, zeitstempel) {
  const ordner = path.join(pfade.wurzel, 'marktstart-sicherung', zeitstempel);
  fs.mkdirSync(ordner, { recursive: true });
  const kopien = [];
  const liste = [{ art: 'manager', pfad: pfade.manager, oeffne: openManagerDb }, ...befund.kassen.map((k) => ({ art: k.id, pfad: k.pfad, oeffne: openDeviceDb }))];
  for (const d of liste) {
    const ziel = path.join(ordner, d.art === 'manager' ? MANAGER_DB_NAME : path.basename(d.pfad));
    const db = d.oeffne(d.pfad);
    let quellZahlen;
    try {
      quellZahlen = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map((r) => [r.name, zahl(db, r.name)]);
      db.exec(`VACUUM INTO '${ziel.replace(/'/g, "''")}'`);
    } finally { db.close(); }
    // Sicherung prüfen: öffnet, ist intakt, hat dieselben Zeilenzahlen.
    const { DatabaseSync } = require('node:sqlite');
    const pruef = new DatabaseSync(ziel, { readOnly: true });
    try {
      if (!intakt(pruef)) throw new Error(`Sicherung ${ziel} ist nicht intakt`);
      for (const [t, n] of quellZahlen) if (zahl(pruef, t) !== n) throw new Error(`Sicherung ${ziel}: Tabelle ${t} hat ${zahl(pruef, t)} statt ${n} Zeilen`);
    } finally { pruef.close(); }
    kopien.push(ziel);
  }
  // Der Anker der Admin-Protokollkette wird beim Leeren fortgeschrieben – den alten Stand mitsichern.
  const anker = pfade.manager + '.audit-anchor.json';
  if (fs.existsSync(anker)) { const z = path.join(ordner, path.basename(anker)); fs.copyFileSync(anker, z); kopien.push(z); }
  return { ordner, kopien };
}

// ---------- Ausführung ----------
function leereManager(db, kassen) {
  const vorher = Object.fromEntries(MANAGER_BEHALTEN.map((t) => [t, abdruck(db, t)]));
  const geloescht = {};
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const [t] of MANAGER_LEEREN) if (tabelleDa(db, t)) geloescht[t] = db.prepare(`DELETE FROM ${t}`).run().changes;
    // Laufnummern-Grenze je Kasse auf den aktuellen Stand setzen: alles bis hierher gilt als erledigt.
    // Nie verkleinern – nur nachziehen (höchste gesehene Nummer bzw. Laufnummer der Kasse, falls größer).
    const laufnummer = new Map(kassen.filter((k) => k.geraet).map((k) => [k.geraet, k.laufnummer]));
    const zeilen = db.prepare('SELECT device_instance_id, highest_seen, highest_contiguous FROM last_acked_sequence').all();
    const setze = db.prepare('UPDATE last_acked_sequence SET highest_seen = ?, highest_contiguous = ? WHERE device_instance_id = ?');
    for (const r of zeilen) {
      const grenze = Math.max(r.highest_seen, r.highest_contiguous, laufnummer.get(r.device_instance_id) || 0);
      setze.run(grenze, grenze, r.device_instance_id);
      laufnummer.delete(r.device_instance_id);
    }
    // Kassen, die schon Ereignisse gezählt haben, deren Grenze der Manager aber noch nicht kennt (alle unzustellbar):
    const neu = db.prepare('INSERT INTO last_acked_sequence (device_instance_id, highest_seen, highest_contiguous) VALUES (?, ?, ?)');
    for (const [geraet, n] of laufnummer) if (n > 0) neu.run(geraet, n, n);
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  return { vorher, geloescht };
}

function leereKasse(pfad) {
  const db = openDeviceDb(pfad);
  try {
    const vorher = Object.fromEntries(KASSE_BEHALTEN.map((t) => [t, abdruck(db, t)]));
    db.exec('BEGIN IMMEDIATE');
    let geloescht;
    try {
      // Erneut prüfen (zwischen Vorschau und Ausführung darf nichts Neues dazugekommen sein).
      if (zahl(db, 'outbox', "WHERE status = 'pending'")) throw new Error('Kasse hat inzwischen wieder offene Ereignisse');
      geloescht = db.prepare("DELETE FROM outbox WHERE status <> 'pending'").run().changes;
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    const nachher = Object.fromEntries(KASSE_BEHALTEN.map((t) => [t, abdruck(db, t)]));
    const unveraendert = KASSE_BEHALTEN.every((t) => vorher[t] === nachher[t]);
    return { geloescht, unveraendert, intakt: intakt(db), rest: zahl(db, 'outbox') };
  } finally { db.close(); }
}

function frage(text) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((ok) => rl.question(text, (a) => { rl.close(); ok(String(a || '').trim()); }));
}

async function marktstart({ ausfuehren = false, bestaetigung = null, daten, managerDb, kassenOrdner, portPruefung = true,
  env = process.env, log = console.log, jetzt = new Date() } = {}) {
  const pfade = findePfade({ daten, managerDb, kassenOrdner, env });
  if (portPruefung) {
    const offen = await laeuftNoch({ kassenPorts: pfade.kassenPorts, env });
    if (offen.length) {
      log('');
      log('!! GESPERRT: Das schwarze Fenster (KC MarktKasse) läuft noch – Ports ' + offen.join(', ') + ' sind belegt.');
      log('!!   Lösung: Schwarzes Fenster schließen (oben rechts X), 10 Sekunden warten, dann erneut starten.');
      return { ok: false, grund: 'laeuft_noch', ports: offen };
    }
  }
  const befund = analysiere(pfade);
  druckeVorschau(befund, log);
  if (!ausfuehren) { log('Vorschau beendet. Zum Leeren: KC_Marktstart_MiniPC.cmd und dort MARKTSTART eingeben.'); return { ok: true, vorschau: true, befund }; }
  if (befund.sperren.length) { log('Abgebrochen – es wurde NICHTS verändert.'); return { ok: false, grund: 'gesperrt', befund }; }

  const eingabe = bestaetigung != null ? bestaetigung : await frage(`Zum Leeren genau ${BESTAETIGUNG} eingeben (alles andere bricht ab): `);
  if (eingabe !== BESTAETIGUNG) { log('Abgebrochen – es wurde NICHTS verändert.'); return { ok: false, grund: 'nicht_bestaetigt', befund }; }

  const zeitstempel = jetzt.toISOString().replace(/[-:]/g, '').replace(/\..*$/, '').replace('T', '-');
  log('[1/4] Sicherung wird angelegt und geprüft …');
  const sicherung = sichere(pfade, befund, zeitstempel);
  log(`      Sicherung: ${sicherung.ordner}`);

  // Reihenfolge mit Absicht: zuerst die Kassen. Dort werden nur bereits zugestellte bzw. nie zustellbare
  // Einträge entfernt – bricht danach etwas ab, ist nichts Wirksames halb erledigt.
  log('[2/4] Kassen-Datenbanken werden geleert …');
  const ergebnisKassen = befund.kassen.map((k) => ({ id: k.id, ...leereKasse(k.pfad) }));

  log('[3/4] Manager-Datenbank wird geleert …');
  // Über den Manager-Dienst selbst öffnen: so schreibt derselbe Code wie im Betrieb den Protokolleintrag.
  const { ManagerCompanion } = require('./manager-companion');
  const mgr = new ManagerCompanion({ dbPath: pfade.manager });
  let ergebnisManager, kette, nachManager;
  try {
    const ketteVorher = mgr.verifyAuditChain();
    ergebnisManager = leereManager(mgr.db, befund.kassen);
    const summe = Object.values(ergebnisManager.geloescht).reduce((a, b) => a + b, 0) + ergebnisKassen.reduce((a, k) => a + k.geloescht, 0);
    mgr._writeAuditLog('marktstart_minipc', null, 'lokal', JSON.stringify({ geloescht: summe, sicherung: path.basename(sicherung.ordner), kassen: ergebnisKassen.map((k) => k.id) }));
    kette = { vorher: ketteVorher, nachher: mgr.verifyAuditChain() };
    log('[4/4] Nachprüfung …');
    nachManager = {
      rest: Object.fromEntries(MANAGER_LEEREN.map(([t]) => [t, zahl(mgr.db, t)])),
      unveraendert: MANAGER_BEHALTEN.every((t) => ergebnisManager.vorher[t] === abdruck(mgr.db, t)),
      intakt: intakt(mgr.db),
      grenzen: mgr.db.prepare('SELECT device_instance_id, highest_seen, highest_contiguous FROM last_acked_sequence').all(),
    };
  } finally { try { mgr.db.close(); } catch (e) { /* schon zu */ } }

  const fehler = [];
  if (!nachManager.intakt) fehler.push('Manager-Datenbank meldet einen Fehler bei der Integritätsprüfung');
  if (!nachManager.unveraendert) fehler.push('Stammdaten/Kopplungen im Manager haben sich verändert');
  if (Object.values(nachManager.rest).some((n) => n)) fehler.push('Im Manager sind noch Bewegungsdaten übrig');
  if (nachManager.grenzen.some((g) => g.highest_seen !== g.highest_contiguous)) fehler.push('Laufnummern-Grenze nicht lückenlos');
  for (const k of ergebnisKassen) {
    if (!k.intakt) fehler.push(`${k.id}: Integritätsprüfung fehlgeschlagen`);
    if (!k.unveraendert) fehler.push(`${k.id}: Identität/Stammdaten haben sich verändert`);
    if (k.rest) fehler.push(`${k.id}: Warteschlange nicht leer`);
  }
  if (kette.vorher.ok && !kette.nachher.ok) fehler.push('Admin-Protokollkette nach dem Eintrag ungültig');

  const protokoll = { feature: 'KC-MARKTSTART-MINIPC', version: VERSION, zeit: jetzt.toISOString(), rechner: os.hostname(), sicherung: sicherung.ordner,
    vorschau: befund, manager: { geloescht: ergebnisManager.geloescht, grenzen: nachManager.grenzen }, kassen: ergebnisKassen,
    adminProtokoll: kette, fehler };
  fs.writeFileSync(path.join(sicherung.ordner, 'marktstart-protokoll.json'), JSON.stringify(protokoll, null, 2));

  log('');
  if (fehler.length) {
    log('!! NACHPRÜFUNG MIT BEFUND:');
    for (const f of fehler) log('!!   ' + f);
    log(`!! Rückweg: schwarzes Fenster geschlossen lassen und die Dateien aus ${sicherung.ordner} zurückkopieren.`);
    return { ok: false, grund: 'nachpruefung', fehler, sicherung, protokoll };
  }
  log('================================================================');
  log(' FERTIG – Mini-PC ist leer und bereit für den Echtbetrieb.');
  log('================================================================');
  log(`  Geleert: ${Object.values(ergebnisManager.geloescht).reduce((a, b) => a + b, 0)} Einträge im Manager, ${ergebnisKassen.reduce((a, k) => a + k.geloescht, 0)} in den Kassen.`);
  log('  Kopplungen, QR-Zettel, Stammdaten und Dienstplan sind unverändert.');
  log(`  Sicherung und Protokoll: ${sicherung.ordner}`);
  log('  Jetzt: schwarzes Fenster wieder starten (KC_Manager_Start.cmd), Kassen öffnen, LEDs grün,');
  log('         Dashboard im PC-Manager zeigt 0,00 €.');
  log('  Wichtig: Die Seite „Marktstart 2026 vorbereiten“ gehört VOR dieses Werkzeug auf jedes Tablet und');
  log('         in den PC-Manager. Wurde sie dort noch nicht ausgeführt: Kassen-App schließen, Seite ausführen,');
  log('         danach dieses Werkzeug noch einmal laufen lassen (sonst melden Tablets alte Testverkäufe nach).');
  return { ok: true, sicherung, protokoll };
}

if (require.main === module) {
  const argv = process.argv.slice(2);
  const wert = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
  marktstart({ ausfuehren: argv.includes('--ausfuehren'), daten: wert('--daten'), managerDb: wert('--manager-db'), kassenOrdner: wert('--kassen-ordner') })
    .then((r) => { process.exitCode = r.ok ? 0 : 1; })
    .catch((e) => {
      console.log('');
      console.log('!! ABGEBROCHEN: ' + (e && e.message ? e.message : e));
      console.log('!! Wurde schon eine Sicherung angelegt, steht ihr Ordner oben. Bei Fragen den Betreuer rufen.');
      process.exitCode = 1;
    });
}

module.exports = { VERSION, marktstart, analysiere, findePfade, MANAGER_LEEREN, MANAGER_BEHALTEN, KASSE_BEHALTEN, BESTAETIGUNG };
