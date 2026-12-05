'use strict';
// KASSE-AKKU-LIVE (04.12.2026): Akkustand der Tablets im Lebenszeichen der Kasse.
// Anlass: am 04.12. ging Kasse 1 um 17:43 aus, vermutlich war der Akku leer.
// Geprueft wird:
//  1. die Kasse meldet Akkustand und "laedt ja/nein" aus der Batterie-Schnittstelle des Browsers,
//  2. ohne diese Schnittstelle (oder bei Fehler/ungueltigem Wert) meldet sie "unbekannt" - nie einen guten Wert,
//  3. der Mini-PC uebernimmt nur gepruefte Werte und gibt sie je Kasse in /kassen-verbindungen aus,
//  4. Kasse und Schulungskasse sind gleich, und Seite + Zwischenspeicher laden dieselbe neue Fassung (atomar).
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const WURZEL = path.join(__dirname, '..');
const lies = (p) => fs.readFileSync(path.join(WURZEL, p), 'utf8');
let rot = 0;
const p = (name, ok, info) => { if (!ok) rot++; console.log(`${ok ? 'OK    ' : 'FEHLER'}  ${name}${info ? ' - ' + info : ''}`); };

function normalisiereAkkuOderNull() {
  try { return require('../markt-kasse-suite/backend-source/manager-companion/index.js').normalisiereAkku; } catch (e) { return null; }
}

// ---------- 1./2. Kasse im nachgebauten Browser ----------
async function kasseLaufen(batterie, sicher) {
  const gesendet = [], zeitgeber = [];
  const navigator = { userAgent: 'Mozilla/5.0 (Linux; Android 14)', maxTouchPoints: 5 };
  if (batterie !== undefined) navigator.getBattery = batterie;
  const window = {
    navigator,
    isSecureContext: sicher,
    fetch: (url, opt) => { gesendet.push(JSON.parse(opt.body)); return Promise.resolve({ ok: true }); },
    setTimeout: (fn) => { zeitgeber.push(fn); return zeitgeber.length; },
    setInterval: (fn) => { zeitgeber.push(fn); return zeitgeber.length; },
    localStorage: { getItem: () => '[]' },
    document: { readyState: 'complete', getElementById: (id) => (id === 'registerName' ? { textContent: 'KASSE-01' } : null), addEventListener() {} },
    KCSyncConnection: { config: { registerId: 'KASSE-01' }, buildUrl: (x) => 'http://127.0.0.1:47391' + x },
  };
  window.window = window;
  const ctx = vm.createContext(window);
  vm.runInContext(lies('pos/kc-sync-live-event.js'), ctx, { filename: 'kc-sync-live-event.js' });
  for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r)); // getBattery()-Zusage abwarten
  for (const fn of zeitgeber.splice(0)) fn();
  return { herzen: gesendet.filter((e) => e.type === 'heartbeat'), window };
}

(async () => {
  try {
    let lauscher = {};
    const akku = { level: 0.12, charging: false, addEventListener: (n, f) => { lauscher[n] = f; } };
    const mit = await kasseLaufen(() => Promise.resolve(akku));
    p('Kasse: beide Lebenszeichen tragen den Akkustand', mit.herzen.length >= 2 && mit.herzen.every((h) => h.payload.akku), `${mit.herzen.length} Lebenszeichen`);
    const a0 = mit.herzen[0]?.payload.akku || {}, a1 = mit.herzen[mit.herzen.length - 1]?.payload.akku || {};
    p('Kasse: Lebenszeichen vor der ersten Messung sagt "noch nicht gemessen" (unbekannt)', a0.unbekannt === true && a0.stand === null && a0.grund === 'noch_nicht_gemessen', JSON.stringify(a0));
    p('Kasse: 12 % und "laedt nicht" aus der Batterie-Schnittstelle', a1.stand === 12 && a1.laedt === false && !a1.unbekannt && typeof a1.gemessenUm === 'string', JSON.stringify(a1));
    akku.level = 0.5; akku.charging = true; lauscher.chargingchange && lauscher.chargingchange();
    const a2 = mit.window.KCSyncLiveEvent.akku();
    p('Kasse: Wechsel auf "laedt" wird sofort uebernommen', a2.stand === 50 && a2.laedt === true, JSON.stringify(a2));

    const ohne = await kasseLaufen(undefined);
    const u1 = ohne.herzen[ohne.herzen.length - 1]?.payload.akku || {};
    p('Kasse ohne Batterie-Schnittstelle (z. B. iPad): "unbekannt", kein Prozentwert', u1.unbekannt === true && u1.stand === null && u1.laedt === null && u1.grund === 'nicht_unterstuetzt', JSON.stringify(u1));

    const http = await kasseLaufen(undefined, false);
    const uh = http.herzen[http.herzen.length - 1]?.payload.akku || {};
    p('Kasse ueber http (Chrome gibt den Akku dort nicht heraus): "unbekannt", Grund keine_sichere_seite', uh.unbekannt === true && uh.stand === null && uh.grund === 'keine_sichere_seite', JSON.stringify(uh));
    const hn = normalisiereAkkuOderNull();
    if (hn) p('Mini-PC: Grund keine_sichere_seite wird durchgereicht', hn({ unbekannt: true, grund: 'keine_sichere_seite' }, 'x').grund === 'keine_sichere_seite');

    const fehl = await kasseLaufen(() => Promise.reject(new Error('verweigert')));
    const u2 = fehl.herzen[fehl.herzen.length - 1]?.payload.akku || {};
    p('Kasse: verweigerte Schnittstelle -> "unbekannt"', u2.unbekannt === true && u2.stand === null && u2.grund === 'nicht_verfuegbar', JSON.stringify(u2));

    const kaputt = await kasseLaufen(() => Promise.resolve({ level: NaN, charging: undefined }));
    const u3 = kaputt.herzen[kaputt.herzen.length - 1]?.payload.akku || {};
    p('Kasse: ungueltiger Wert -> "unbekannt"', u3.unbekannt === true && u3.stand === null && u3.grund === 'wert_ungueltig', JSON.stringify(u3));

    // ---------- 3. Mini-PC ----------
    const quelle = lies('markt-kasse-suite/backend-source/manager-companion/index.js');
    let normalisiereAkku = null, ManagerCompanion = null;
    try { ({ normalisiereAkku, ManagerCompanion } = require('../markt-kasse-suite/backend-source/manager-companion/index.js')); }
    catch (e) { console.log('Hinweis: Manager-Dienst ohne Abhaengigkeiten nicht ladbar - nur Quelltext geprueft (' + e.message + ')'); }
    if (normalisiereAkku) {
      const t = '2026-12-04T16:40:00.000Z';
      const n = (a) => JSON.stringify(normalisiereAkku(a, t));
      p('Mini-PC: gueltiger Wert bleibt', n({ stand: 14.6, laedt: false, gemessenUm: 'x' }) === JSON.stringify({ stand: 15, laedt: false, gemeldetUm: t }), n({ stand: 14.6, laedt: false }));
      p('Mini-PC: aeltere Kasse ohne Akku-Feld -> unbekannt (kasse_meldet_nicht)', normalisiereAkku(undefined, t).unbekannt === true && normalisiereAkku(undefined, t).grund === 'kasse_meldet_nicht');
      p('Mini-PC: Wert ausserhalb 0..100 -> unbekannt', normalisiereAkku({ stand: 140, laedt: false }, t).unbekannt === true && normalisiereAkku({ stand: -1, laedt: true }, t).stand === null);
      p('Mini-PC: fehlendes "laedt" -> unbekannt (nie als ok angenommen)', normalisiereAkku({ stand: 80 }, t).unbekannt === true);
      p('Mini-PC: fremder Grundtext wird nicht durchgereicht', normalisiereAkku({ unbekannt: true, grund: '<b>x</b>' }, t).grund === 'unbekannt');
      const m = { };
      ManagerCompanion.prototype._merkeAkku.call(m, 'cred_1', { stand: 9, laedt: false }, t);
      const k1 = ManagerCompanion.prototype._akkuFuer.call(m, 'cred_1'), k2 = ManagerCompanion.prototype._akkuFuer.call(m, 'cred_2');
      p('Mini-PC: Akku je Kopplung gemerkt', k1.stand === 9 && k1.laedt === false && k1.gemeldetUm === t, JSON.stringify(k1));
      p('Mini-PC: Kasse ohne Lebenszeichen -> unbekannt (keine_meldung)', k2.unbekannt === true && k2.grund === 'keine_meldung' && k2.stand === null, JSON.stringify(k2));
    }
    p('Mini-PC: Lebenszeichen merkt den Akku je Kopplung', /ereignis\.type === 'heartbeat'\) this\._merkeAkku\(auth\.row\.credential_id, ereignis\.payload\.akku/.test(quelle));
    p('Mini-PC: /kassen-verbindungen gibt den Akku je Kasse aus', /akku: this\._akkuFuer\(z\.credential_id\)/.test(quelle));
    p('Stand-Bruecke: /kassen-verbindungen wird weiter gespiegelt (Akku geht mit hoch)', /\['\/kassen-verbindungen', '\/kassen-verbindungen'\]/.test(lies('markt-kasse-suite/backend-source/stand-bruecke.js')));

    // ---------- 4. Kasse = Schulungskasse, atomar ----------
    p('Schulungskasse hat denselben Sender', lies('pos/kc-sync-live-event.js') === lies('schulung/pos/kc-sync-live-event.js'));
    for (const d of ['pos', 'schulung/pos']) {
      p(`${d}: Seite und Zwischenspeicher laden kc-sync-live-event.js 0.4.0`, lies(d + '/index.html').includes('kc-sync-live-event.js?build=0.4.0') && lies(d + '/service-worker.js').includes('"./kc-sync-live-event.js?build=0.4.0"'));
    }
  } catch (e) { rot++; console.log('FEHLER  Abbruch: ' + (e && e.stack || e)); }
  console.log(rot ? `\n${rot} Pruefung(en) rot` : '\nAlle Pruefungen gruen');
  process.exit(rot ? 1 : 0);
})();
