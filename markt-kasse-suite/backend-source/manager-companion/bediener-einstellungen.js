'use strict';
// KC-KASSE-PERSOENLICH (17.12.2026, Wunsch Betreiber): persoenliche Kassen-Einstellungen je Bediener.
//
// Ein Mitglied stellt an EINER Kasse unter MEHR ein, wie es arbeiten moechte (Ton, Kachelgroesse, Ansicht ...).
// Die Kasse meldet das ueber den zuverlaessigen Meldeweg (Ereignis "operator_prefs"); der Mini-PC merkt es sich
// hier und gibt es mit den Stammdaten an ALLE Kassen weiter (settings.operatorPrefs). Egal an welcher Kasse das
// Mitglied danach arbeitet - seine Einstellungen sind da.
//
// Bewusst so gebaut:
// - Eigene Tabelle, NICHT im Stammdatensatz des PC-Managers: ein "Stammdaten an alle Kassen" ueberschreibt sie nicht.
// - Tabelle per CREATE TABLE IF NOT EXISTS ohne neue Schema-Version (wie time_clock_shared_state): eine aeltere
//   Programmversion startet mit derselben Datenbank weiter (Rueckweg bleibt offen).
// - Es werden nur Bedien-Einstellungen gespeichert (Schalter, Zahlen, kurze Kennwoerter) - keine Namen ausser dem
//   Bediener-Kuerzel, keine Verkaufs- oder Personendaten. Strenge Grenzen, damit nichts anderes hineinpasst.
// - Der neueste Stand gewinnt (Zeitstempel der Kasse); ein aelteres, verspaetet eintreffendes Ereignis aendert nichts.

const MAX_SCHLUESSEL = 30;
const SCHLUESSEL = /^[a-zA-Z][a-zA-Z0-9]{0,39}$/;
const BEDIENER = /^[a-z0-9][a-z0-9_-]{0,79}$/i;

function tabelle(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS operator_prefs (
    operator_id TEXT PRIMARY KEY,
    prefs_json TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    register_id TEXT,
    received_at TEXT NOT NULL
  )`);
}

// Nur einfache Werte: Schalter, Zahlen, kurze Texte. Alles andere wird verworfen.
function saubereEinstellungen(roh) {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return null;
  const aus = {};
  let n = 0;
  for (const [k, v] of Object.entries(roh)) {
    if (!SCHLUESSEL.test(k)) continue;
    if (typeof v === 'boolean') aus[k] = v;
    else if (typeof v === 'number' && Number.isFinite(v)) aus[k] = v;
    else if (typeof v === 'string' && v.length <= 40) aus[k] = v;
    else continue;
    if (++n >= MAX_SCHLUESSEL) break;
  }
  return n ? aus : null;
}

// Ereignis der Kasse uebernehmen. Rueckgabe true, wenn sich der gemerkte Stand geaendert hat.
// payload: {operatorId, prefs:{...}|null, updatedAt, registerId}. prefs null = zurueck auf den Standard der Kasse.
function uebernehmen(db, payload, jetzt = new Date().toISOString(), wahl = {}) {
  const p = payload || {};
  const id = String(p.operatorId || '').trim();
  if (!BEDIENER.test(id)) return false;
  // Ohne gueltige Zeit laesst sich nicht entscheiden, welcher Stand der neuere ist: nicht uebernehmen.
  if (typeof p.updatedAt !== 'string' || Number.isNaN(Date.parse(p.updatedAt))) return false;
  let zeit = new Date(p.updatedAt).toISOString();
  // Geht die Uhr einer Kasse vor, darf ihr Stand spaetere Aenderungen nicht auf Dauer aussperren.
  const jetztMs = Date.parse(jetzt);
  if (!Number.isNaN(jetztMs) && Date.parse(zeit) > jetztMs + 5 * 60 * 1000) zeit = new Date(jetztMs).toISOString();
  tabelle(db);
  const alt = db.prepare('SELECT updated_at FROM operator_prefs WHERE operator_id = ?').get(id);
  // vomManager: Eingabe am PC-Manager (Stand-PC selbst). Sie ist immer die neueste Aenderung - auch wenn die
  // Uhr einer Kasse ein paar Minuten vorgeht und deren Stand deshalb eine spaetere Zeit traegt.
  if (wahl.vomManager && alt && alt.updated_at >= zeit) zeit = new Date(Date.parse(alt.updated_at) + 1).toISOString();
  if (alt && alt.updated_at >= zeit) return false; // aelter oder gleich: der gemerkte Stand bleibt
  const sauber = p.prefs === null ? null : saubereEinstellungen(p.prefs);
  if (p.prefs !== null && !sauber) return false;   // nichts Brauchbares geschickt: nichts aendern
  // Auch "zurueck auf Standard" bleibt als Eintrag stehen (leeres Objekt + Zeit), damit ein aelteres Ereignis
  // einer anderen Kasse die Ruecknahme nicht wieder aufhebt.
  db.prepare(`INSERT INTO operator_prefs (operator_id, prefs_json, updated_at, register_id, received_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(operator_id) DO UPDATE SET prefs_json=excluded.prefs_json, updated_at=excluded.updated_at,
      register_id=excluded.register_id, received_at=excluded.received_at`)
    .run(id, JSON.stringify(sauber || {}), zeit, p.registerId ? String(p.registerId).slice(0, 40) : null, jetzt);
  return true;
}

// Fuer die Stammdaten-Antwort: {bedienerId: {prefs:{...}, updatedAt}}. prefs leer = Standard der Kasse.
function alle(db) {
  tabelle(db);
  const aus = {};
  for (const z of db.prepare('SELECT operator_id, prefs_json, updated_at FROM operator_prefs').all()) {
    try { aus[z.operator_id] = { prefs: JSON.parse(z.prefs_json), updatedAt: z.updated_at }; } catch (e) { /* kaputter Eintrag: auslassen */ }
  }
  return aus;
}

// Fuer den PC-Manager: wie alle(), dazu die Kasse (oder "PC-MANAGER"), von der der Stand stammt.
function uebersicht(db) {
  tabelle(db);
  const aus = {};
  for (const z of db.prepare('SELECT operator_id, prefs_json, updated_at, register_id FROM operator_prefs').all()) {
    try { aus[z.operator_id] = { prefs: JSON.parse(z.prefs_json), updatedAt: z.updated_at, registerId: z.register_id || null }; } catch (e) { /* kaputter Eintrag: auslassen */ }
  }
  return aus;
}

// Eingabe aus dem PC-Manager: {eintraege:[{operatorId, prefs:{...}|null}]} (hoechstens 200). Rueckgabe {geaendert, abgelehnt}.
function vomManagerSetzen(db, daten, jetzt = new Date().toISOString()) {
  const liste = daten && Array.isArray(daten.eintraege) ? daten.eintraege.slice(0, 200) : null;
  if (!liste || !liste.length) return null;
  let geaendert = 0; const abgelehnt = [];
  for (const e of liste) {
    const ok = e && typeof e === 'object' && uebernehmen(db, { operatorId: e.operatorId, prefs: e.prefs === null ? null : e.prefs, updatedAt: jetzt, registerId: 'PC-MANAGER' }, jetzt, { vomManager: true });
    if (ok) geaendert++; else abgelehnt.push(String((e && e.operatorId) || '').slice(0, 80));
  }
  return { geaendert, abgelehnt };
}

module.exports = { uebersicht, vomManagerSetzen, tabelle, uebernehmen, alle, saubereEinstellungen };
