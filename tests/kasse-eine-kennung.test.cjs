'use strict';
// KASSE-EINE-KENNUNG (04.12.2026): jede Meldung einer Kasse an den Mini-PC traegt DIESELBE Kennung.
// Befund 04.12.: Verkaeufe kamen als "KASSE-01" (Kopplungs-Zettel), Kommen/Gehen und das erste
// Lebenszeichen nach dem Laden als "Kasse 1" (Name in der Kopfzeile - ab Werk auf JEDEM Tablet
// "Kasse 1"). Der Mini-PC sah ein zweites Geraet "Kasse 1" und meldete 30 s nach jedem Stempeln
// "Verbindung verloren": 19 der 23 Abbrueche des Tages waren solche Fehlalarme.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const WURZEL = path.join(__dirname, '..');
const lies = (p) => fs.readFileSync(path.join(WURZEL, p), 'utf8');
let rot = 0;
const p = (name, ok, info) => { if (!ok) rot++; console.log(`${ok ? 'OK    ' : 'FEHLER'}  ${name}${info ? ' - ' + info : ''}`); };

function seite({ url, gespeichert = {}, kopf = 'Kasse 1' }) {
  const speicher = { ...gespeichert }, gesendet = [], zeitgeber = [];
  const window = {
    location: new URL(url), localStorage: { getItem: (k) => (k in speicher ? speicher[k] : null), setItem: (k, v) => { speicher[k] = String(v); } },
    crypto: { randomUUID: () => 'geraet-1' }, URL, URLSearchParams,
    navigator: { userAgent: 'Mozilla/5.0 (iPad)', maxTouchPoints: 5 },
    fetch: (u, o) => { gesendet.push(JSON.parse(o.body)); return Promise.resolve({ ok: true }); },
    setTimeout: (fn) => { zeitgeber.push(fn); return 1; }, setInterval: (fn) => { zeitgeber.push(fn); return 1; },
    document: { readyState: 'complete', getElementById: (id) => (id === 'registerName' ? { textContent: kopf } : null), addEventListener() {} },
  };
  window.window = window;
  const ctx = vm.createContext(window);
  vm.runInContext(lies('pos/kc-sync-connection.js'), ctx, { filename: 'kc-sync-connection.js' });
  vm.runInContext(lies('pos/kc-sync-live-event.js'), ctx, { filename: 'kc-sync-live-event.js' });
  for (const fn of zeitgeber.splice(0)) fn();
  return { window, herzen: gesendet.filter((e) => e.type === 'heartbeat') };
}

try {
  // Tablet KASSE-02, Kopfzeile ab Werk "Kasse 1", app.js (state) noch nicht geladen
  const t2 = seite({ url: 'http://192.168.1.5:8080/pos/index.html?kcPort=47393&kcToken=x&kcRegisterId=KASSE-02' });
  p('Kopplungs-Zettel bestimmt die Kennung (KASSE-02), nicht die Kopfzeile', t2.window.KCSyncConnection.kasseId() === 'KASSE-02');
  const ids = [...new Set(t2.herzen.map((h) => h.payload.registerId))];
  p('beide Lebenszeichen melden KASSE-02 - auch vor dem Laden von app.js', ids.length === 1 && ids[0] === 'KASSE-02', JSON.stringify(ids));

  // Wiederaufruf ohne Zettel-Parameter: gespeicherte Kopplung gilt weiter
  const wieder = seite({ url: 'http://192.168.1.5:8080/pos/index.html', gespeichert: { kc_sync_connection_v1: JSON.stringify({ registerId: 'KASSE-02', port: 47393 }) } });
  p('ohne Parameter: gespeicherte Kopplung (KASSE-02)', wieder.window.KCSyncConnection.kasseId() === 'KASSE-02');

  // Ohne Kopplung (Rechner, Windows-Kasse): gespeicherte Stammdaten-Kennung, sonst null - nie der Kopfzeilen-Name
  const ohne = seite({ url: 'http://127.0.0.1:8080/pos/index.html', gespeichert: { kc_master_v040: JSON.stringify({ registerId: 'KASSE-03' }) } });
  p('ohne Kopplung: Stammdaten-Kennung', ohne.window.KCSyncConnection.kasseId() === 'KASSE-03');
  const leer = seite({ url: 'http://127.0.0.1:8080/pos/index.html' });
  p('ohne Kopplung und Stammdaten: keine erfundene Kennung (null)', leer.window.KCSyncConnection.kasseId() === null);

  // Stechuhr und Lebenszeichen nutzen die eine Kennung
  for (const d of ['pos', 'schulung/pos']) {
    p(`${d}: Stechuhr nimmt die Kennung der Kopplung`, /const registerId = \(\) => global\.KCSyncConnection\?\.kasseId\?\.\(\) \|\|/.test(lies(d + '/time-clock-pos.js')));
  }
  for (const f of ['kc-sync-connection.js', 'time-clock-pos.js', 'kc-sync-live-event.js']) p(`Schulungskasse gleich: ${f}`, lies('pos/' + f) === lies('schulung/pos/' + f));
  for (const d of ['pos', 'schulung/pos', 'rechner']) {
    const html = lies(d + '/index.html'), sw = lies(d + '/service-worker.js');
    p(`${d}: Seite und Zwischenspeicher laden dieselben neuen Fassungen`, ['kc-sync-connection.js?build=0.3.1', 'time-clock-pos.js?build=stempel-v11', 'kc-sync-live-event.js?build=0.9.7'].every((x) => html.includes(x) && sw.includes(x)));
  }

  // Mini-PC: Kasse der Kopplung ist massgeblich (faengt auch noch zwischengespeicherte alte Kassen-Staende ab)
  const m = lies('markt-kasse-suite/backend-source/manager-companion/index.js');
  p('Mini-PC: Live-Meldung bekommt die Kennung der Kopplung, gemeldeter Wert bleibt als registerIdGemeldet', /const kennung = auth\.row\.register_label \|\| null;/.test(m) && /registerId: kennung, \.\.\.\(gemeldet \? \{ registerIdGemeldet:/.test(m));
  p('Mini-PC: Umschreiben passiert vor Anzeige und Verbindungsueberwachung', m.indexOf('const kennung = auth.row.register_label') < m.indexOf('this.broadcastLiveEvent(ereignis);\n    this._json(res, 200, { received: true });'));
} catch (e) { rot++; console.log('FEHLER  Abbruch: ' + (e && e.stack || e)); }
console.log(rot ? `\n${rot} Pruefung(en) rot` : '\nAlle Pruefungen gruen');
process.exit(rot ? 1 : 0);
