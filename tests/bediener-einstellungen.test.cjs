'use strict';
// KC-KASSE-PERSOENLICH – Teil im Manager-Dienst (Mini-PC): persönliche Einstellungen je Bedienung
// annehmen, merken und mit den Stammdaten an ALLE Kassen geben. Echter Manager-Dienst, Datenbank im Speicher.
// Aufruf: node tests/bediener-einstellungen.test.cjs
const path = require('path');
const B = path.join(__dirname, '..', 'markt-kasse-suite', 'backend-source', 'manager-companion');
const { ManagerCompanion } = require(path.join(B, 'index.js'));
const M = require(path.join(B, 'bediener-einstellungen.js'));
let fehler = 0, n = 0; const ok = (b, t, z = '') => { n++; console.log(`${b ? 'OK    ' : 'FEHLER'} ${t}${z ? '  [' + z + ']' : ''}`); if (!b) fehler++; };

const dienst = new ManagerCompanion({ dbPath: ':memory:' });
const db = dienst.db;
dienst._authenticate = () => ({ ok: true });
const stammdaten = (seit) => { let aus = null; dienst._json = (res, status, inhalt) => { aus = inhalt; }; dienst._masterDataGet({}, {}, seit === undefined ? null : new URL('http://x/api/v1/master-data?seit=' + seit)); return aus; };
const revision = () => (db.prepare('SELECT revision FROM master_data WHERE id = 1').get() || {}).revision;
const melde = (payload) => dienst._uebernehmeFachereignis({ type: 'operator_prefs', payload });

// ---------- 1. Ohne Stammdaten: merken ja, aber keine leeren Stammdaten erfinden ----------
melde({ operatorId: 'einhorn', prefs: { ton: 'aus', spalten: '4' }, updatedAt: '2026-12-01T08:00:00.000Z', registerId: 'KASSE-01' });
ok(db.prepare('SELECT COUNT(*) AS n FROM master_data').get().n === 0, 'Ohne Stammdaten wird KEINE leere Stammdaten-Zeile angelegt (Kassen behalten ihre Artikel)');
ok(M.alle(db).einhorn && M.alle(db).einhorn.prefs.spalten === '4', 'Gemerkt ist es trotzdem');

// ---------- 2. Mit Stammdaten: Revision steigt, alle Kassen bekommen es ----------
db.prepare("INSERT INTO master_data (id, groups_json, articles_json, packages_json, settings_json, revision, updated_at) VALUES (1, '[]', ?, '[]', ?, 7, '2026-12-01T07:00:00.000Z')")
  .run(JSON.stringify([{ id: 'a1', name: 'Bratwurst' }]), JSON.stringify({ showTip: true, operatorPrefs: { alt: { prefs: { ton: 'an' }, updatedAt: '2020' } } }));
let s = stammdaten();
ok(s.revision === 7 && s.articles.length === 1 && s.settings.showTip === true, 'Stammdaten kommen wie bisher (Artikel, Einstellungen)');
ok(s.settings.operatorPrefs && s.settings.operatorPrefs.einhorn.prefs.ton === 'aus' && s.settings.operatorPrefs.einhorn.updatedAt === '2026-12-01T08:00:00.000Z', 'Einstellungen von einhorn reisen in den Stammdaten mit', JSON.stringify(s.settings.operatorPrefs));
ok(!s.settings.operatorPrefs.alt, 'Maßgeblich ist die eigene Tabelle – ein alter Eintrag aus den Einstellungen wird nicht verteilt');
melde({ operatorId: 'fuchs', prefs: { kopf: 'klein', erinnerungZeit: '45' }, updatedAt: '2026-12-01T09:00:00.000Z', registerId: 'KASSE-02' });
ok(revision() === 8, 'Neue Einstellung: Revision steigt – jede Kasse holt neu', String(revision()));
ok(stammdaten(7).unveraendert !== true && stammdaten(8).unveraendert === true, 'Kasse mit altem Stand bekommt alles, Kasse mit neuem Stand „unverändert“');
ok(stammdaten().settings.operatorPrefs.fuchs.prefs.kopf === 'klein' && stammdaten().settings.operatorPrefs.einhorn, 'Beide Bedienungen stehen drin');

// ---------- 3. Neuester Stand gewinnt ----------
melde({ operatorId: 'einhorn', prefs: { ton: 'an' }, updatedAt: '2026-11-30T08:00:00.000Z', registerId: 'KASSE-03' });
ok(revision() === 8 && M.alle(db).einhorn.prefs.ton === 'aus', 'Ältere Meldung (verspätet nachgesendet) überschreibt nichts, Revision bleibt');
melde({ operatorId: 'einhorn', prefs: { ton: 'aus', spalten: '4' }, updatedAt: '2026-12-01T08:00:00.000Z', registerId: 'KASSE-01' });
ok(revision() === 8, 'Dieselbe Meldung doppelt: keine neue Revision');
melde({ operatorId: 'einhorn', prefs: { ton: 'an', spalten: '3' }, updatedAt: '2026-12-01T10:00:00.000Z', registerId: 'KASSE-03' });
ok(revision() === 9 && M.alle(db).einhorn.prefs.ton === 'an' && M.alle(db).einhorn.prefs.spalten === '3', 'Neuere Meldung ersetzt die alte');

// ---------- 4. Nur einfache Schalterwerte, nichts Fremdes ----------
melde({ operatorId: '../x', prefs: { ton: 'an' }, updatedAt: '2026-12-01T11:00:00.000Z' });
melde({ operatorId: '', prefs: { ton: 'an' }, updatedAt: '2026-12-01T11:00:00.000Z' });
melde({ operatorId: 'igel', prefs: { ton: 'an' } });
melde(null);
ok(Object.keys(M.alle(db)).sort().join() === 'einhorn,fuchs' && revision() === 9, 'Ungültige Kennung, fehlende Zeit, leere Meldung: nichts gespeichert', Object.keys(M.alle(db)).join());
melde({ operatorId: 'igel', prefs: { ton: 'aus', 'mit leer': 'x', verschachtelt: { a: 1 }, liste: [1], lang: 'x'.repeat(41), zahl: 30, ja: true }, updatedAt: '2026-12-01T11:00:00.000Z' });
ok(JSON.stringify(M.alle(db).igel.prefs) === JSON.stringify({ ton: 'aus', zahl: 30, ja: true }), 'Nur einfache Werte mit sauberem Namen bleiben übrig', JSON.stringify(M.alle(db).igel.prefs));
const viele = {}; for (let i = 0; i < 60; i++) viele['k' + i] = 'an';
melde({ operatorId: 'igel', prefs: viele, updatedAt: '2026-12-01T12:00:00.000Z' });
ok(Object.keys(M.alle(db).igel.prefs).length <= 30, 'Höchstens 30 Einstellungen je Bedienung');

// Uhr einer Kasse geht ein Jahr vor: Stand wird angenommen, sperrt aber spätere Änderungen nicht aus
M.uebernehmen(db, { operatorId: 'dachs', prefs: { ton: 'aus' }, updatedAt: '2027-12-01T12:00:00.000Z' }, '2026-12-01T12:00:00.000Z');
ok(M.alle(db).dachs.updatedAt === '2026-12-01T12:00:00.000Z', 'Zeit aus der Zukunft (falsche Uhr) wird auf jetzt gesetzt', M.alle(db).dachs.updatedAt);
ok(M.uebernehmen(db, { operatorId: 'dachs', prefs: { ton: 'an' }, updatedAt: '2026-12-01T12:10:00.000Z' }, '2026-12-01T12:10:05.000Z') === true && M.alle(db).dachs.prefs.ton === 'an', 'Danach gewinnt wieder die neuere Änderung');

// ---------- 5. Löschen ----------
melde({ operatorId: 'fuchs', prefs: null, updatedAt: '2026-12-01T13:00:00.000Z', registerId: 'KASSE-02' });
ok(JSON.stringify(stammdaten().settings.operatorPrefs.fuchs.prefs) === '{}', 'Löschen: leerer Stand wird verteilt (jede Kasse weiß: nichts mehr gemerkt)');
melde({ operatorId: 'fuchs', prefs: { kopf: 'klein' }, updatedAt: '2026-12-01T09:30:00.000Z' });
ok(JSON.stringify(M.alle(db).fuchs.prefs) === '{}', 'Ein älterer Stand holt das Gelöschte nicht zurück');

// ---------- 6. Bestehendes bleibt ----------
db.exec('DELETE FROM operator_prefs');
ok(JSON.stringify(stammdaten().settings.operatorPrefs) === '{}', 'Auch ohne Einträge kommt die (leere) Liste mit – daran erkennt die Kasse den aktuellen Dienst');
ok(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name='operator_prefs'").get().n === 1, 'Eigene Tabelle operator_prefs');
ok(JSON.parse(db.prepare('SELECT settings_json FROM master_data WHERE id=1').get().settings_json).showTip === true && stammdaten().articles[0].name === 'Bratwurst', 'Stammdaten des PC-Managers bleiben unangetastet');

try { dienst.db.close(); } catch (e) {}
console.log(`\n${n - fehler}/${n} Prüfungen bestanden`);
process.exit(fehler ? 1 : 0);
