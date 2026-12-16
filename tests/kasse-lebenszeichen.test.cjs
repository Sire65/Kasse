'use strict';
// KASSE-LEBENSZEICHEN (05.12.2026): "Verbindung pruefen" im PC-Manager meldete beide Kassen als "Verbindung abgerissen,
// zuletzt gehoert vor 2 Minuten", obwohl sie liefen (Bildschirmfoto Hansi am Weihnachtsmarkt).
// Ursache: die Seite las "zuletzt gehoert" aus dem Ereignisprotokoll (/live-event-log). Das Lebenszeichen alle 15 s steht
// dort absichtlich nicht drin - also zaehlte nur der letzte Verkauf, und nach 45 s ohne Verkauf hiess es "abgerissen".
// Geprueft wird:
//  1. der Mini-PC liefert in /kassen-verbindungen (Feld lebenszeichen), wann er jede Kasse zuletzt gehoert hat und ob sie im
//     Standby ist - diese Uebersicht spiegelt die Stand-Bruecke ohnehin, so stimmt es auch zu Hause im Fernmodus,
//  2. "Verbindung pruefen" nutzt das: Lebenszeichen frisch -> verbunden (auch ohne Verkauf), Standby -> kein Abbruch,
//     wirklich still -> abgerissen,
//     zu Hause: Spiegel aelter als 120 s -> "unbekannt" (nie OK),
//  3. mit einem aelteren Dienst ohne das Feld wird aus "lange kein Verkauf" nie mehr "abgerissen" (sondern "unbekannt"),
//     Standby und protokollierter Abbruch werden erkannt,
//  4. Schulungs-PC-Manager hat dieselbe Seite, Build-Kennung erhoeht.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const WURZEL = path.join(__dirname, '..');
const lies = (p) => fs.readFileSync(path.join(WURZEL, p), 'utf8');
let rot = 0;
const p = (name, ok, info) => { if (!ok) rot++; console.log(`${ok ? 'OK    ' : 'FEHLER'}  ${name}${info ? ' - ' + info : ''}`); };

const JETZT = Date.parse('2026-12-05T15:00:00Z');
const vor = (sek) => new Date(JETZT - sek * 1000).toISOString();

// "Verbindung pruefen" im nachgebauten Browser laufen lassen. antworten: Pfad -> Objekt (oder null = 404).
async function pruefen(antworten) {
  const window = {
    registers: [{ id: 'KASSE-01', name: 'Kasse 1' }, { id: 'KASSE-02', name: 'Kasse 2' }],
  };
  const document = {
    readyState: 'complete',
    getElementById: () => null,           // keine Seite -> starten() tut nichts
    querySelectorAll: () => [],
    addEventListener: () => {},
  };
  const kontext = vm.createContext({
    window, document, location: { hostname: '127.0.0.1', port: '8090' },
    AbortSignal: { timeout: () => undefined },
    Date: class extends Date { constructor(...a) { super(...(a.length ? a : [JETZT])); } static now() { return JETZT; } },
    fetch: async (url) => {
      const pfad = new URL(url, 'http://127.0.0.1:8090').pathname;
      const inhalt = antworten[pfad];
      if (inhalt === undefined || inhalt === null) return { ok: false, status: 404, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => inhalt };
    },
  });
  vm.runInContext(lies('pc-manager/kc-verbindung-pruefen.js'), kontext, { filename: 'kc-verbindung-pruefen.js' });
  const liste = await window.KCVerbindungPruefen.pruefungen();
  const kasse = (n) => liste.find((e) => e.titel.startsWith(n + ':'));
  return { liste, k1: kasse('Kasse 1'), k2: kasse('Kasse 2') };
}

const SOLD_OUT = { '/sold-out-status-alle': { artikel: [] } };
const verkauf = (id, sek) => ({ type: 'sale', receivedAt: vor(sek), payload: { registerId: id } });

(async () => {
  try {
    // ---------- 1. Mini-PC ----------
    const quelle = lies('markt-kasse-suite/backend-source/manager-companion/index.js');
    p('Mini-PC: /kassen-verbindungen liefert lebenszeichen', quelle.includes('lebenszeichen: this._kassenLebenszeichen(jetzt).kassen,'));
    p('Stand-Bruecke spiegelt /kassen-verbindungen (also auch die Lebenszeichen)', lies('markt-kasse-suite/backend-source/stand-bruecke.js').includes("['/kassen-verbindungen', '/kassen-verbindungen'],"));
    p('Mini-PC: Lebenszeichen weiterhin NICHT im Ereignisprotokoll (Datenmenge)', quelle.includes("if (ereignis.type !== 'heartbeat') {\n      try {\n        this.db.prepare('INSERT INTO live_event_log"));
    let ManagerCompanion = null;
    try { ({ ManagerCompanion } = require('../markt-kasse-suite/backend-source/manager-companion/index.js')); }
    catch (e) { console.log('Hinweis: Manager-Dienst ohne Abhaengigkeiten nicht ladbar - nur Quelltext geprueft (' + e.message + ')'); }
    if (ManagerCompanion) {
      const P = ManagerCompanion.prototype;
      const m = { _protokolliereVerbindungsEreignis: () => {} };
      const echt = Date.now;
      let uhr = JETZT - 60000; Date.now = () => uhr;
      try {
        p('Mini-PC: ohne Meldungen leere Liste (nicht "verbunden")', P._kassenLebenszeichen.call(m, JETZT).kassen.length === 0);
        P._markKasseGesehen.call(m, 'KASSE-01');            // Lebenszeichen vor 60 s
        uhr = JETZT - 10000; P._markKasseGesehen.call(m, 'KASSE-01');   // ... und vor 10 s
        uhr = JETZT - 300000; P._kasseImStandby.call(m, 'KASSE-02');
        const l = P._kassenLebenszeichen.call(m, JETZT);
        const k1 = l.kassen.find((k) => k.registerId === 'KASSE-01'), k2 = l.kassen.find((k) => k.registerId === 'KASSE-02');
        p('Mini-PC: Kasse 1 zuletzt gehoert vor 10 s, nicht im Standby', k1 && k1.zuletztGehoertVorSek === 10 && k1.standby === false, JSON.stringify(k1));
        p('Mini-PC: Kasse 2 im Standby seit 5 Min.', k2 && k2.standby === true && k2.zuletztGehoertVorSek === 300, JSON.stringify(k2));
        uhr = JETZT; P._markKasseGesehen.call(m, 'KASSE-02');
        p('Mini-PC: nach dem naechsten Lebenszeichen nicht mehr im Standby', P._kassenLebenszeichen.call(m, JETZT).kassen.find((k) => k.registerId === 'KASSE-02').standby === false);
      } finally { Date.now = echt; }
    }

    // ---------- 2. Verbindung pruefen mit neuem Dienst ----------
    {
      const r = await pruefen({ ...SOLD_OUT,
        '/live-event-log': { events: [verkauf('KASSE-01', 120), verkauf('KASSE-02', 125)] },
        '/kassen-verbindungen': { kassen: [], lebenszeichen: [
          { registerId: 'KASSE-01', zuletztGehoert: vor(8), zuletztGehoertVorSek: 8, standby: false },
          { registerId: 'KASSE-02', zuletztGehoert: vor(240), zuletztGehoertVorSek: 240, standby: true },
        ] } });
      p('Fund Hansi: letzter Verkauf vor 2 Min., Lebenszeichen frisch -> "verbunden"', r.k1?.stufe === 'gut' && r.k1.titel === 'Kasse 1: verbunden', JSON.stringify(r.k1));
      p('Standby -> gruen "Bildschirm aus (Standby)", kein Abbruch', r.k2?.stufe === 'gut' && r.k2.titel.includes('Standby') && !/abgerissen/.test(r.k2.titel), JSON.stringify(r.k2));
    }
    {
      const r = await pruefen({ ...SOLD_OUT,
        '/live-event-log': { events: [verkauf('KASSE-01', 30)] },
        '/kassen-verbindungen': { kassen: [], lebenszeichen: [{ registerId: 'KASSE-01', zuletztGehoert: vor(130), zuletztGehoertVorSek: 130, standby: false }] } });
      p('Echt still (Lebenszeichen 130 s alt, heller Bildschirm) -> "Verbindung abgerissen"', r.k1?.stufe === 'warnung' && r.k1.titel === 'Kasse 1: Verbindung abgerissen' && /2 Minute/.test(r.k1.text), JSON.stringify(r.k1));
      p('Nie gemeldete Kasse -> "noch nicht gemeldet" (nicht OK)', r.k2?.stufe === 'warnung' && r.k2.titel.includes('noch nicht gemeldet'), JSON.stringify(r.k2));
    }

    // ---------- 2b. zu Hause im Fernmodus (Spiegel vom Stand) ----------
    {
      const r = await pruefen({ ...SOLD_OUT,
        '/live-event-log': { events: [verkauf('KASSE-01', 400)] },
        '/kassen-verbindungen': { kassen: [], fernmodus: { sekundenAlt: 50, sekundenSeitMeldung: 20 }, lebenszeichen: [
          { registerId: 'KASSE-01', zuletztGehoert: vor(60), zuletztGehoertVorSek: 10, standby: false },
          { registerId: 'KASSE-02', zuletztGehoert: vor(110), zuletztGehoertVorSek: 60, standby: false },
        ] } });
      p('Fernmodus: Spiegel 50 s alt, Lebenszeichen beim Spiegeln 10 s -> verbunden, Alter genannt', r.k1?.stufe === 'gut' && r.k1.titel === 'Kasse 1: verbunden' && /50 Sekunde\(n\) alt/.test(r.k1.text), JSON.stringify(r.k1));
      p('Fernmodus: beim Spiegeln schon 60 s still -> abgerissen', r.k2?.stufe === 'warnung' && r.k2.titel === 'Kasse 2: Verbindung abgerissen', JSON.stringify(r.k2));
    }
    {
      const r = await pruefen({ ...SOLD_OUT,
        '/live-event-log': { events: [] },
        '/kassen-verbindungen': { kassen: [], fernmodus: { sekundenAlt: 600 }, lebenszeichen: [
          { registerId: 'KASSE-01', zuletztGehoert: vor(605), zuletztGehoertVorSek: 5, standby: false },
          { registerId: 'KASSE-02', zuletztGehoert: vor(900), zuletztGehoertVorSek: 300, standby: true },
        ] } });
      p('Fernmodus: Spiegel 10 Min. alt -> "unbekannt", nie "verbunden"', r.k1?.stufe === 'warnung' && r.k1.titel === 'Kasse 1: Verbindung unbekannt' && r.k2?.stufe === 'warnung', JSON.stringify([r.k1, r.k2]));
    }

    // ---------- 3. aelterer Dienst ohne Feld lebenszeichen ----------
    {
      const r = await pruefen({ ...SOLD_OUT,
        '/live-event-log': { events: [verkauf('KASSE-01', 120), { type: 'screen_off', receivedAt: vor(100), payload: { registerId: 'KASSE-02' } }, verkauf('KASSE-02', 200)] } });
      p('Alter Dienst: 2 Min. kein Verkauf -> "unbekannt", nicht "abgerissen" und nicht OK', r.k1?.stufe === 'warnung' && r.k1.titel === 'Kasse 1: Verbindung unbekannt', JSON.stringify(r.k1));
      p('Alter Dienst: letztes Ereignis screen_off -> Standby', r.k2?.stufe === 'gut' && r.k2.titel.includes('Standby'), JSON.stringify(r.k2));
    }
    {
      const r = await pruefen({ ...SOLD_OUT,
        '/live-event-log': { events: [{ type: 'connection_lost', receivedAt: vor(60), payload: { registerId: 'KASSE-01' } }, verkauf('KASSE-01', 100), verkauf('KASSE-02', 10)] } });
      p('Alter Dienst: protokollierter Abbruch -> "Verbindung abgerissen"', r.k1?.stufe === 'warnung' && r.k1.titel === 'Kasse 1: Verbindung abgerissen', JSON.stringify(r.k1));
      p('Alter Dienst: Verkauf vor 10 s -> verbunden', r.k2?.stufe === 'gut', JSON.stringify(r.k2));
    }

    // ---------- 4. Schulung, Build ----------
    p('Schulungs-PC-Manager hat dieselbe Pruefseite', lies('pc-manager/kc-verbindung-pruefen.js') === lies('schulung/pc-manager/kc-verbindung-pruefen.js'));
    for (const d of ['pc-manager', 'schulung/pc-manager']) {
      p(`${d}: laedt kc-verbindung-pruefen.js 0.2.0`, lies(d + '/index.html').includes('kc-verbindung-pruefen.js?build=0.2.0'));
    }
  } catch (e) { rot++; console.log('FEHLER  Abbruch: ' + (e && e.stack || e)); }
  console.log(rot ? `\n${rot} Pruefung(en) rot` : '\nAlle Pruefungen gruen');
  process.exit(rot ? 1 : 0);
})();
