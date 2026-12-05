'use strict';
// KASSE-STANDBY (05.12.2026): Bildschirm aus ist kein Verbindungsabbruch.
// Fund Hansi am Weihnachtsmarkt (Bildschirmfotos Club-App „Kassen live“): Kasse 1 5x, Kasse 2 1x
// „Verbindung verloren“ an einem Vormittag, die Buchungen liefen aber. Ursache: der Bildschirm des
// Tablets ging aus, Android hielt den Browser an, die Lebenszeichen blieben aus, der Mini-PC meldete
// nach 30 s einen Abbruch.
// Geprueft wird:
//  1. die Kasse meldet beim Dunkelwerden "screen_off" und schweigt danach (auch gedrosselte Zeitgeber),
//     beim Hellwerden geht sofort ein Lebenszeichen raus,
//  2. der Mini-PC meldet fuer eine Kasse im Standby KEIN "Verbindung verloren" und beim naechsten
//     Lebenszeichen "Bildschirm wieder an" (screen_on); ein echter Ausfall bei hellem Bildschirm
//     bleibt "Verbindung verloren",
//  3. PC-Manager zeigt die neuen Ereignisse, Kasse = Schulungskasse.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const WURZEL = path.join(__dirname, '..');
const lies = (p) => fs.readFileSync(path.join(WURZEL, p), 'utf8');
let rot = 0;
const p = (name, ok, info) => { if (!ok) rot++; console.log(`${ok ? 'OK    ' : 'FEHLER'}  ${name}${info ? ' - ' + info : ''}`); };

// ---------- 1. Kasse im nachgebauten Browser ----------
function kasseLaufen() {
  const gesendet = [], zeitgeber = [], lauscher = {};
  const document = {
    hidden: false, readyState: 'complete',
    getElementById: (id) => (id === 'registerName' ? { textContent: 'Kasse 1' } : null),
    addEventListener: (n, f) => { (lauscher[n] = lauscher[n] || []).push(f); },
  };
  const window = {
    navigator: { userAgent: 'Mozilla/5.0 (Linux; Android 14)', maxTouchPoints: 5 },
    isSecureContext: false,
    fetch: (url, opt) => { gesendet.push(JSON.parse(opt.body)); return Promise.resolve({ ok: true }); },
    setTimeout: (fn) => { zeitgeber.push(fn); return zeitgeber.length; },
    setInterval: (fn) => { zeitgeber.push(fn); return zeitgeber.length; },
    localStorage: { getItem: () => '[]' },
    document,
    KCSyncConnection: { config: { registerId: 'KASSE-01' }, kasseId: () => 'KASSE-01', buildUrl: (x) => 'http://127.0.0.1:47391' + x },
  };
  window.window = window;
  vm.runInContext(lies('pos/kc-sync-live-event.js'), vm.createContext(window), { filename: 'kc-sync-live-event.js' });
  const ticken = () => { for (const fn of zeitgeber.slice()) fn(); };
  const sichtbar = (an) => { document.hidden = !an; for (const f of lauscher.visibilitychange || []) f(); };
  return { gesendet, ticken, sichtbar };
}

const ManagerCompanion = (() => {
  try { return require('../markt-kasse-suite/backend-source/manager-companion/index.js').ManagerCompanion; }
  catch (e) { console.log('Hinweis: Manager-Dienst ohne Abhaengigkeiten nicht ladbar - nur Quelltext geprueft (' + e.message + ')'); return null; }
})();

(async () => {
  try {
    const k = kasseLaufen();
    k.ticken();
    p('Kasse: bei hellem Bildschirm Lebenszeichen', k.gesendet.some((e) => e.type === 'heartbeat'));
    k.gesendet.length = 0;
    k.sichtbar(false);
    const aus = k.gesendet.filter((e) => e.type === 'screen_off');
    p('Kasse: Bildschirm aus -> genau ein "screen_off" mit Kassen-Kennung', aus.length === 1 && aus[0].payload.registerId === 'KASSE-01', JSON.stringify(aus));
    k.gesendet.length = 0;
    k.ticken(); k.ticken();
    p('Kasse: im Standby keine Lebenszeichen (auch nicht aus gedrosselten Zeitgebern)', k.gesendet.length === 0, JSON.stringify(k.gesendet.map((e) => e.type)));
    k.sichtbar(true);
    p('Kasse: Bildschirm wieder an -> sofort ein Lebenszeichen', k.gesendet.length === 1 && k.gesendet[0].type === 'heartbeat', JSON.stringify(k.gesendet.map((e) => e.type)));

    // ---------- 2. Mini-PC ----------
    const quelle = lies('markt-kasse-suite/backend-source/manager-companion/index.js');
    p('Mini-PC: screen_off setzt die Kasse in den Standby, alles andere zaehlt als Lebenszeichen',
      /if \(ereignis\.type === 'screen_off'\) this\._kasseImStandby\(ereignis\.payload\.registerId\);\s*else this\._markKasseGesehen\(ereignis\.payload\.registerId\);/.test(quelle));
    if (ManagerCompanion) {
      const P = ManagerCompanion.prototype, log = [];
      const m = { _protokolliereVerbindungsEreignis: (t, id) => log.push(`${t}:${id}`) };
      const echt = Date.now;
      let uhr = 1_000_000; Date.now = () => uhr;
      try {
        P._markKasseGesehen.call(m, 'KASSE-01'); P._markKasseGesehen.call(m, 'KASSE-02');
        p('Mini-PC: erstes Lebenszeichen -> "Verbindung wieder da"', log.join() === 'connection_regained:KASSE-01,connection_regained:KASSE-02', log.join());
        log.length = 0;
        uhr += 5000; P._kasseImStandby.call(m, 'KASSE-01');
        uhr += 12 * 60000; P._pruefeVerbindungen.call(m);
        p('Mini-PC: 12 Min. Standby -> kein "Verbindung verloren" fuer Kasse 1', !log.includes('connection_lost:KASSE-01'), log.join());
        p('Mini-PC: Kasse 2 ohne Abmeldung still -> weiterhin "Verbindung verloren"', log.includes('connection_lost:KASSE-02'), log.join());
        log.length = 0;
        P._markKasseGesehen.call(m, 'KASSE-01'); P._markKasseGesehen.call(m, 'KASSE-02');
        p('Mini-PC: nach Standby "Bildschirm wieder an", nach Ausfall "Verbindung wieder da"', log.join() === 'screen_on:KASSE-01,connection_regained:KASSE-02', log.join());
        log.length = 0;
        P._markKasseGesehen.call(m, 'KASSE-01');
        uhr += 31000; P._pruefeVerbindungen.call(m);
        p('Mini-PC: wieder wach und dann still (heller Bildschirm) -> "Verbindung verloren" wie bisher', log.join() === 'connection_lost:KASSE-01,connection_lost:KASSE-02', log.join());
        log.length = 0;
        P._kasseImStandby.call(m, 'KASSE-01'); P._markKasseGesehen.call(m, 'KASSE-01');
        p('Mini-PC: Standby nach Abbruch, dann Lebenszeichen -> "Bildschirm wieder an" (kein doppeltes Ereignis)', log.join() === 'screen_on:KASSE-01', log.join());
      } finally { Date.now = echt; }
    }

    // ---------- 3. PC-Manager, Schulungskasse, atomar ----------
    const mon = lies('pc-manager/kc-live-monitor.js');
    p('PC-Manager: zeigt "Bildschirm aus (Standby)" und "Bildschirm wieder an"', mon.includes("'🌙 Bildschirm aus (Standby)'") && mon.includes("'☀️ Bildschirm wieder an'") && mon.includes('<option value="screen_off">'));
    p('Schulungskasse hat denselben Sender', lies('pos/kc-sync-live-event.js') === lies('schulung/pos/kc-sync-live-event.js'));
    p('Schulungs-PC-Manager hat denselben Live-Monitor', mon === lies('schulung/pc-manager/kc-live-monitor.js'));
    for (const d of ['pos', 'schulung/pos']) {
      p(`${d}: Seite und Zwischenspeicher laden kc-sync-live-event.js 0.5.0`, lies(d + '/index.html').includes('kc-sync-live-event.js?build=0.5.0') && lies(d + '/service-worker.js').includes('"./kc-sync-live-event.js?build=0.5.0"'));
    }
  } catch (e) { rot++; console.log('FEHLER  Abbruch: ' + (e && e.stack || e)); }
  console.log(rot ? `\n${rot} Pruefung(en) rot` : '\nAlle Pruefungen gruen');
  process.exit(rot ? 1 : 0);
})();
