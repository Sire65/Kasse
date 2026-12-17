'use strict';
// KC-KASSENPROTOKOLL (17.12.2026, Betreiber): Meldungen der Info-Zeile aller Kassen als Protokoll.
// Die Kasse schickt Bündel {registerId, z:[[ZeitMs, Art, Bediener, Text, Anzahl]], verloren?} (Meldungsart "register_log").
// Hier: eigene, schlanke Tabelle (eine Zeile je Meldung, kein JSON), Abfrage mit Filtern, Löschen alter Einträge
// nur auf ausdrückliche Bestätigung aus dem PC-Manager. Tabelle per CREATE TABLE IF NOT EXISTS (keine Schema-Version).
// Art: E = Erfolg, I = Hinweis, W = Warnung, F = Fehler.

const TAG_MS = 24 * 60 * 60 * 1000;
const AUFBEWAHRUNG_TAGE = 90;
const MAX_ZEILEN_JE_BUENDEL = 60, MAX_TEXT = 140, MAX_ANTWORT = 2000;
const ARTEN = new Set(['E', 'I', 'W', 'F']);

// Ereignis aus dem Text erkennen (Reihenfolge = Vorrang). Der Rest ist "sonst" und über die Textsuche zu finden.
const EREIGNISSE = [
  ['bon', /Bon wurde gelöscht|Geparkter Bon|geparkt|storn|aus dem Einkaufswagen entfernt|Reklamation/i],
  ['abschluss', /Tagesabschluss|Abschluss|Kassensturz|Kasse geöffnet|Kassenöffnung/i],
  ['bediener', /^Bedien(er|ung) |Persönliche Einstellungen|Einstellungen (für|der Kasse)|Ausweis nicht bekannt|eingestempelt|ausgestempelt/i],
  ['rabatt', /Rabatt|Preisänderung|Preisaktion| Preis auf |Normalpreise|Händler-Ausweis/i],
  ['geld', /Trinkgeld|Spende|AUSZAHLEN|Entnahme|Einlage|Wechselgeld|Gutschein|Wertmarke|Zahlbetrag|fehlen noch|Betrag/i],
  ['verbindung', /Sicherung|Verbindung|offline|online|Synchron|übertragen|Stammdaten|Darstellung aktualisiert|nicht aufbewahrt/i],
  ['geraet', /Akku|Scanner|Vollbild|Drucker|Kassenton|Tastatur|Kamera/i]
];
function ereignis(text) { for (const [k, r] of EREIGNISSE) if (r.test(text)) return k; return 'sonst'; }

function tabelle(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS register_log (
    id INTEGER PRIMARY KEY,
    ts INTEGER NOT NULL,
    kasse TEXT NOT NULL,
    bediener TEXT NOT NULL DEFAULT '',
    typ TEXT NOT NULL,
    kat TEXT NOT NULL,
    text TEXT NOT NULL,
    n INTEGER NOT NULL DEFAULT 1,
    UNIQUE (kasse, ts, text)
  )`);
  db.exec('CREATE INDEX IF NOT EXISTS register_log_ts ON register_log (ts)');
}
const sauber = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, max);

// Bündel einer Kasse übernehmen. Rückgabe: Anzahl neu gespeicherter Zeilen.
function uebernehmen(db, payload, jetztMs = Date.now()) {
  const p = payload || {};
  const kasse = sauber(p.registerId, 40);
  if (!kasse || !Array.isArray(p.z)) return 0;
  tabelle(db);
  const rein = db.prepare('INSERT OR IGNORE INTO register_log (ts, kasse, bediener, typ, kat, text, n) VALUES (?, ?, ?, ?, ?, ?, ?)');
  let neu = 0;
  for (const z of p.z.slice(0, MAX_ZEILEN_JE_BUENDEL)) {
    if (!Array.isArray(z)) continue;
    let ts = Number(z[0]);
    const text = sauber(z[3], MAX_TEXT);
    if (!text) continue;
    // Uhr der Kasse offensichtlich falsch: Empfangszeit nehmen, damit die Zeile im richtigen Tag steht.
    if (!Number.isFinite(ts) || ts > jetztMs + TAG_MS || ts < jetztMs - 120 * TAG_MS) ts = jetztMs;
    const typ = ARTEN.has(z[1]) ? z[1] : 'I';
    const n = Math.min(9999, Math.max(1, Math.round(Number(z[4]) || 1)));
    neu += Number(rein.run(Math.round(ts), kasse, sauber(z[2], 40), typ, ereignis(text), text, n).changes) || 0;
  }
  const verloren = Math.round(Number(p.verloren) || 0);
  if (verloren > 0) {
    const text = `${Math.min(verloren, 99999)} ältere Meldungen wurden an der Kasse nicht aufbewahrt (ohne Verbindung, Speicher voll)`;
    neu += Number(rein.run(jetztMs, kasse, '', 'W', 'verbindung', text, 1).changes) || 0;
  }
  return neu;
}

// Abfrage für den PC-Manager. filter: {von, bis (ms), kasse, bediener, typ, kat, suche, limit}
// Zeile: [id, ts, kasse, bediener, typ, kat, text, n] – neueste zuerst.
function liste(db, filter = {}, jetztMs = Date.now()) {
  tabelle(db);
  const wo = [], werte = [];
  const zahl = (v) => (v !== undefined && v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
  if (zahl(filter.von) !== null) { wo.push('ts >= ?'); werte.push(zahl(filter.von)); }
  if (zahl(filter.bis) !== null) { wo.push('ts < ?'); werte.push(zahl(filter.bis)); }
  if (filter.kasse) { wo.push('kasse = ?'); werte.push(sauber(filter.kasse, 40)); }
  if (filter.bediener) { wo.push('bediener = ?'); werte.push(sauber(filter.bediener, 40)); }
  if (filter.typ && ARTEN.has(filter.typ)) { wo.push('typ = ?'); werte.push(filter.typ); }
  if (filter.kat) { wo.push('kat = ?'); werte.push(sauber(filter.kat, 20)); }
  if (filter.suche) { wo.push("text LIKE ? ESCAPE '\\'"); werte.push('%' + sauber(filter.suche, 60).replace(/[\\%_]/g, (c) => '\\' + c) + '%'); }
  const bedingung = wo.length ? ' WHERE ' + wo.join(' AND ') : '';
  const limit = Math.min(MAX_ANTWORT, Math.max(1, Math.round(Number(filter.limit) || MAX_ANTWORT)));
  const zeilen = db.prepare(`SELECT id, ts, kasse, bediener, typ, kat, text, n FROM register_log${bedingung} ORDER BY ts DESC, id DESC LIMIT ?`).all(...werte, limit)
    .map((z) => [z.id, z.ts, z.kasse, z.bediener, z.typ, z.kat, z.text, z.n]);
  const gesamt = db.prepare(`SELECT COUNT(*) AS n FROM register_log${bedingung}`).get(...werte).n;
  const alt = db.prepare('SELECT COUNT(*) AS n, MIN(ts) AS von FROM register_log WHERE ts < ?').get(jetztMs - AUFBEWAHRUNG_TAGE * TAG_MS);
  const alles = db.prepare('SELECT COUNT(*) AS n, MIN(ts) AS von, MAX(ts) AS bis FROM register_log').get();
  return {
    ok: true, zeilen, gesamt, abgeschnitten: gesamt > zeilen.length,
    kassen: db.prepare('SELECT DISTINCT kasse FROM register_log ORDER BY kasse').all().map((z) => z.kasse),
    bediener: db.prepare("SELECT DISTINCT bediener FROM register_log WHERE bediener <> '' ORDER BY bediener").all().map((z) => z.bediener),
    bestand: { anzahl: alles.n, aeltesteMs: alles.von || null, neuesteMs: alles.bis || null },
    alt: { tage: AUFBEWAHRUNG_TAGE, anzahl: alt.n, aeltesteMs: alt.von || null },
  };
}

// Kleine Kopie für zu Hause (Spiegel der Stand-Brücke): die letzten 7 Tage, höchstens 1500 Einträge, ohne Zeitstempel
// der Abfrage – bleibt der Inhalt gleich, lädt die Brücke nichts hoch.
function spiegel(db, jetztMs = Date.now()) {
  const tagesanfang = new Date(jetztMs); tagesanfang.setHours(0, 0, 0, 0);
  const a = liste(db, { von: tagesanfang.getTime() - 6 * TAG_MS, limit: 1500 }, jetztMs);
  return { ok: true, spiegel: { tage: 7, hoechstens: 1500 }, zeilen: a.zeilen, gesamt: a.gesamt, abgeschnitten: a.abgeschnitten, kassen: a.kassen, bediener: a.bediener, bestand: a.bestand, alt: a.alt };
}

// Einträge löschen, die älter als 90 Tage sind – nur mit ausdrücklicher Bestätigung. Das Löschen selbst wird protokolliert.
function altLoeschen(db, daten, jetztMs = Date.now()) {
  if (!daten || daten.bestaetigt !== true) return { ok: false, error: 'bestaetigung_fehlt' };
  tabelle(db);
  const grenze = jetztMs - AUFBEWAHRUNG_TAGE * TAG_MS;
  const geloescht = Number(db.prepare('DELETE FROM register_log WHERE ts < ?').run(grenze).changes) || 0;
  if (geloescht) {
    db.prepare('INSERT OR IGNORE INTO register_log (ts, kasse, bediener, typ, kat, text, n) VALUES (?, ?, ?, ?, ?, ?, 1)')
      .run(jetztMs, 'PC-MANAGER', '', 'I', 'sonst', `Kassenprotokoll: ${geloescht} Einträge älter als ${AUFBEWAHRUNG_TAGE} Tage gelöscht`);
  }
  return { ok: true, geloescht, rest: db.prepare('SELECT COUNT(*) AS n FROM register_log WHERE ts < ?').get(grenze).n };
}

module.exports = { tabelle, uebernehmen, liste, spiegel, altLoeschen, ereignis, AUFBEWAHRUNG_TAGE };
