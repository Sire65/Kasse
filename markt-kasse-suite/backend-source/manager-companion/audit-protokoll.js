'use strict';
// KC-PROTOKOLL-LUECKENLOS (M19, r197): nummeriertes Änderungsprotokoll der Kassen, Gegenstück zu cores/audit-core/audit-core.js.
// Eine Kasse schickt Bündel {registerId, kette, bis, e:[[nr, vorher, pruefsumme, text]]} (Meldungsart "audit_log").
//   kette = Kennung der Zählung auf dem Gerät (neu nach „Datenbank leeren“ oder neuem Gerät), bis = höchste dort vergebene Nummer.
//   pruefsumme = SHA-256 über vorherige Prüfsumme + Zeilenumbruch + text. text ist der Eintrag, genau so gerechnet und gespeichert.
// Hier wird nichts gelöscht (Frist noch offen, Betreiber 28.12.2026) und nie überschrieben: Kommt dieselbe Nummer mit anderem
// Inhalt, bleibt der erste Stand, und der Widerspruch wird als Befund festgehalten.
const { createHash } = require('crypto');
const MAX_ANTWORT = 1000, MAX_LUECKEN = 20;
const kurz = (v, max) => String(v == null ? '' : v).slice(0, max);
const summe = (vorher, text) => createHash('sha256').update(vorher + '\n' + text, 'utf8').digest('hex');

function tabelle(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS audit_protokoll (
    kette TEXT NOT NULL, nr INTEGER NOT NULL, kasse TEXT NOT NULL, ts INTEGER NOT NULL,
    vorher TEXT NOT NULL, pruefsumme TEXT NOT NULL, text TEXT NOT NULL, echt INTEGER NOT NULL, empfangen TEXT NOT NULL,
    PRIMARY KEY (kette, nr));
  CREATE INDEX IF NOT EXISTS idx_audit_protokoll_ts ON audit_protokoll (ts);
  CREATE TABLE IF NOT EXISTS audit_protokoll_kette (
    kette TEXT PRIMARY KEY, kasse TEXT NOT NULL, bis INTEGER NOT NULL, erste TEXT NOT NULL, letzte TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS audit_protokoll_befund (
    kette TEXT NOT NULL, nr INTEGER NOT NULL, pruefsumme TEXT NOT NULL, text TEXT NOT NULL, empfangen TEXT NOT NULL,
    PRIMARY KEY (kette, nr, pruefsumme));`);
}

function uebernehmen(db, payload, jetztMs = Date.now()) {
  const p = payload || {}, kasse = kurz(p.registerId, 40).trim(), kette = kurz(p.kette, 64).trim();
  if (!kasse || !kette || !Array.isArray(p.e)) return 0;
  tabelle(db);
  const jetzt = new Date(jetztMs).toISOString();
  const rein = db.prepare('INSERT OR IGNORE INTO audit_protokoll (kette, nr, kasse, ts, vorher, pruefsumme, text, echt, empfangen) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
  const da = db.prepare('SELECT pruefsumme, text FROM audit_protokoll WHERE kette = ? AND nr = ?');
  let neu = 0, hoch = 0;
  for (const z of p.e.slice(0, 200)) {
    if (!Array.isArray(z)) continue;
    const nr = Number(z[0]), v = String(z[1]), h = String(z[2]), t = String(z[3]);
    if (!Number.isInteger(nr) || nr < 1 || t.length > 8192 || v.length > 64 || h.length > 64) continue;
    let e = null; try { e = JSON.parse(t); } catch (x) { /* echt = 0 */ }
    // echt: Prüfsumme stimmt, und der Eintrag nennt dieselbe Nummer und Zählung wie das Bündel
    const echt = !!e && e.nr === nr && e.kette === kette && summe(v, t) === h ? 1 : 0;
    const ts = e && Number.isFinite(Date.parse(e.time)) ? Date.parse(e.time) : jetztMs;
    if (Number(rein.run(kette, nr, kasse, ts, v, h, t, echt, jetzt).changes)) neu++;
    else { const alt = da.get(kette, nr); if (alt && (alt.pruefsumme !== h || alt.text !== t)) db.prepare('INSERT OR IGNORE INTO audit_protokoll_befund VALUES (?, ?, ?, ?, ?)').run(kette, nr, h, t, jetzt); }
    hoch = Math.max(hoch, nr);
  }
  const bis = Math.max(hoch, Number.isInteger(p.bis) && p.bis > 0 ? p.bis : 0);
  if (bis) db.prepare(`INSERT INTO audit_protokoll_kette (kette, kasse, bis, erste, letzte) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(kette) DO UPDATE SET bis = MAX(bis, excluded.bis), letzte = MAX(letzte, excluded.letzte), erste = MIN(erste, excluded.erste)`).run(kette, kasse, bis, p.erste || jetzt, p.letzte || jetzt);
  return neu;
}

// Prüfergebnis je Zählung. zustand: 'lueckenlos' | 'luecke' | 'veraendert'. Kassen ohne Protokoll: 'unbekannt' – nie als in Ordnung.
function stand(db) {
  tabelle(db);
  const ketten = db.prepare('SELECT kette, kasse, bis, erste, letzte FROM audit_protokoll_kette ORDER BY kasse, erste, kette').all().map((k) => {
    const n = db.prepare('SELECT COUNT(*) AS n, MAX(nr) AS hoch, SUM(CASE WHEN echt = 0 THEN 1 ELSE 0 END) AS falsch FROM audit_protokoll WHERE kette = ?').get(k.kette);
    const luecken = db.prepare(`SELECT nr, davor FROM (SELECT nr, LAG(nr, 1, 0) OVER (ORDER BY nr) AS davor FROM audit_protokoll WHERE kette = ?) WHERE nr <> davor + 1 ORDER BY nr LIMIT ?`).all(k.kette, MAX_LUECKEN).map((z) => [z.davor + 1, z.nr - 1]);
    if ((n.hoch || 0) < k.bis) luecken.push([(n.hoch || 0) + 1, k.bis]);
    const veraendert = db.prepare(`SELECT nr FROM audit_protokoll WHERE kette = ? AND echt = 0
      UNION SELECT a.nr FROM audit_protokoll a JOIN audit_protokoll b ON b.kette = a.kette AND b.nr = a.nr - 1 WHERE a.kette = ? AND a.vorher <> b.pruefsumme
      UNION SELECT nr FROM audit_protokoll WHERE kette = ? AND nr = 1 AND vorher <> 'ANFANG'
      UNION SELECT nr FROM audit_protokoll_befund WHERE kette = ? ORDER BY nr LIMIT ?`).all(k.kette, k.kette, k.kette, k.kette, MAX_LUECKEN).map((z) => z.nr);
    return { kette: k.kette, kasse: k.kasse, anzahl: n.n, bis: k.bis, fehlend: k.bis - n.n, luecken, veraendert, erste: k.erste, letzte: k.letzte,
      zustand: veraendert.length ? 'veraendert' : luecken.length ? 'luecke' : 'lueckenlos' };
  });
  // Mehrere Zählungen derselben Kasse: Die Reihenfolge zeigt, wo eine neu begonnen hat (Datenbank geleert, anderes Gerät).
  const zuletzt = new Map(); ketten.forEach((k) => { k.neubeginnNach = zuletzt.has(k.kasse) ? zuletzt.get(k.kasse) : null; zuletzt.set(k.kasse, k.bis); });
  const gekoppelt = db.prepare("SELECT DISTINCT register_label AS k FROM credentials WHERE revoked = 0 AND register_label <> ''").all().map((z) => z.k);
  const bekannt = new Set(ketten.map((k) => k.kasse));
  return { ok: true, geprueftUm: new Date().toISOString(), ketten, unbekannt: gekoppelt.filter((k) => !bekannt.has(k)).sort() };
}

function liste(db, filter = {}) {
  tabelle(db);
  const wo = [], werte = [], zahl = (v) => (v !== undefined && v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
  if (zahl(filter.von) !== null) { wo.push('ts >= ?'); werte.push(zahl(filter.von)); }
  if (zahl(filter.bis) !== null) { wo.push('ts < ?'); werte.push(zahl(filter.bis)); }
  if (filter.kasse) { wo.push('kasse = ?'); werte.push(kurz(filter.kasse, 40)); }
  if (filter.suche) { wo.push("text LIKE ? ESCAPE '\\'"); werte.push('%' + kurz(filter.suche, 60).replace(/[\\%_]/g, (c) => '\\' + c) + '%'); }
  const b = wo.length ? ' WHERE ' + wo.join(' AND ') : '', limit = Math.min(MAX_ANTWORT, Math.max(1, Math.round(Number(filter.limit) || MAX_ANTWORT)));
  const zeilen = db.prepare(`SELECT kette, nr, kasse, ts, text, echt FROM audit_protokoll${b} ORDER BY ts DESC, kette, nr DESC LIMIT ?`).all(...werte, limit)
    .map((z) => { let e = null; try { e = JSON.parse(z.text); } catch (x) { /* unlesbar */ } return { kette: z.kette, nr: z.nr, kasse: z.kasse, ts: z.ts, echt: z.echt === 1, eintrag: e }; });
  const gesamt = db.prepare(`SELECT COUNT(*) AS n FROM audit_protokoll${b}`).get(...werte).n;
  return { ok: true, zeilen, gesamt, abgeschnitten: gesamt > zeilen.length, kassen: db.prepare('SELECT DISTINCT kasse FROM audit_protokoll ORDER BY kasse').all().map((z) => z.kasse) };
}

// Für die Vollsicherung des PC-Managers, seitenweise (rowid = Reihenfolge des Eingangs).
function exportieren(db, { ab = 0, limit = 500 } = {}) {
  tabelle(db);
  const n = Math.min(1000, Math.max(1, Number(limit) || 500));
  const z = db.prepare('SELECT rowid AS r, kette, kasse, nr, vorher, pruefsumme, text FROM audit_protokoll WHERE rowid > ? ORDER BY rowid LIMIT ?').all(Number(ab) || 0, n);
  return { ok: true, ketten: db.prepare('SELECT kette, kasse, bis, erste, letzte FROM audit_protokoll_kette ORDER BY kette').all().map((k) => ({ ...k })), zeilen: z.map((x) => [x.kette, x.kasse, x.nr, x.vorher, x.pruefsumme, x.text]), weiterAb: z.length === n ? z[z.length - 1].r : null };
}
function zurueckspielen(db, daten) {
  tabelle(db);
  const gruppen = new Map(); let abgelehnt = 0, neu = 0;
  for (const z of Array.isArray(daten && daten.zeilen) ? daten.zeilen : []) {
    if (!Array.isArray(z) || z.length !== 6 || summe(String(z[3]), String(z[5])) !== z[4]) { abgelehnt++; continue; }
    if (!gruppen.has(z[0])) gruppen.set(z[0], []); gruppen.get(z[0]).push(z);
  }
  const kopf = new Map((Array.isArray(daten && daten.ketten) ? daten.ketten : []).map((k) => [k.kette, k]));
  const iso = (v) => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? v.slice(0, 40) : undefined);
  for (const [kette, z] of gruppen) for (let i = 0; i < z.length; i += 200) {
    const k = kopf.get(kette) || {};
    neu += uebernehmen(db, { registerId: z[0][1], kette, bis: k.bis, erste: iso(k.erste), letzte: iso(k.letzte), e: z.slice(i, i + 200).map((x) => [x[2], x[3], x[4], x[5]]) });
  }
  return { ok: true, neu, abgelehnt };
}

module.exports = { tabelle, uebernehmen, stand, liste, exportieren, zurueckspielen, summe };
