/* KC-PCM-LED-DETAILS Stufe 1 (12.12.2026): Infofenster der Geräte-Leiste – nur ansehen.
 *
 * Wunsch Hansi: Klick auf eine LED öffnet ein Infofenster: oben der Zustand in Klartext und seit wann, in der Mitte die Messwerte.
 * Mini-PC: Version, läuft seit, Verbindung nach Hause (hängt?), zuletzt gesendet, Rückstand, Router (4G, zuletzt gelesen),
 * Prozessor, Speicher, Platte, Feierabend. Kasse: verbunden/Standby/weg seit wann, Antwortzeit jetzt + heute (typisch, Spitze),
 * Akku, Version, letzte Buchung (nur Uhrzeit), angemeldete Person; ganz weg → „nicht erreichbar – am Tablet prüfen“ + Anleitung.
 * Fernseher: Präsentation läuft, Bildschirm, zuletzt abgefragt, Fernseher erkannt.
 * Regel 11: unbekannt nie grün, veraltete Werte markiert. Keine Beträge, Bons oder Nachrichteninhalte.
 * Aufruf: node tests/geraete-info.test.cjs
 */
const http = require('http'), fs = require('fs'), path = require('path'), vm = require('vm'), os = require('os');
const WURZEL = path.resolve(__dirname, '..');
let ok = 0, rot = 0;
const p = (n, b, z = '') => { b ? ok++ : rot++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '   [' + z + ']' : ''}`); };
const lies = (d) => fs.readFileSync(path.join(WURZEL, d), 'utf8');
function fertig() { console.log(`\nInfofenster Geräte-Leiste (KC-PCM-LED-DETAILS): ${ok}/${ok + rot} bestanden`); process.exit(rot ? 1 : 0); }

// ---------------------------------------------------------------- 1. Mini-PC: Werte für /stand-geraete (Feld miniPc)
const mz = require('../markt-kasse-suite/backend-source/minipc-zustand.js');
{
  let n = 0;
  const kerne = () => (n++ === 0 ? [{ times: { user: 100, nice: 0, sys: 0, idle: 900, irq: 0 } }] : [{ times: { user: 400, nice: 0, sys: 100, idle: 1400, irq: 0 } }]);
  const cpu = mz.cpuMesser(kerne);
  const erst = cpu(), dann = cpu();
  p('Prozessor: erste Messung ohne Vergleich → unbekannt (null), nicht 0 %', erst === null);
  p('Prozessor: Anteil aus dem Unterschied der Rechenzeiten (400 von 900 → 44 %)', dann === 44, String(dann));
  p('Speicher: belegt in % und frei/gesamt in MB', JSON.stringify(mz.speicher({ frei: () => 2 * 1048576 * 1024, gesamt: () => 8 * 1048576 * 1024 })) === '{"freiMB":2048,"gesamtMB":8192,"belegtProzent":75}');
  p('Speicher: unlesbar → null', mz.speicher({ frei: () => { throw new Error('x'); }, gesamt: () => 0 }) === null);
  const pl = mz.platte('/x', () => ({ bavail: 25, bsize: 1073741824, blocks: 100 }));
  p('Platte: frei in GB und %', pl && pl.freiGB === 25 && pl.gesamtGB === 100 && pl.freiProzent === 25, JSON.stringify(pl));
  p('Platte: ohne statfs (alte Node-Version) → null, nicht „voll“ oder „leer“', mz.platte('/x', undefined) === null || mz.platte('/x', null) === null);
  const sb = { status: () => ({ eingerichtet: true, verbunden: true, haengt: true, letzterErfolg: '2026-12-12T17:51:00Z', letzterVersuch: '2026-12-12T17:51:00Z', rueckstand: 12,
    standId: '00000000-0000-0000-0000-000000000000', supabase: 'https://geheim.example', standName: 'Weihnachtsmarkt', leitung: true, meldung: { titel: 'Senden hing', ursache: 'x' } }) };
  const k = mz.standBrueckeKurz(sb);
  p('Verbindung nach Hause: hängt, zuletzt gesendet, Rückstand übernommen', k.haengt === true && k.rueckstand === 12 && k.letzterErfolg === '2026-12-12T17:51:00Z' && k.meldung === 'Senden hing');
  p('Verbindung nach Hause: keine Stand-ID, keine Supabase-Adresse (Regel 15)', !('standId' in k) && !('supabase' in k) && !JSON.stringify(k).includes('geheim'));
  const fa = mz.feierabendKurz({ status: () => ({ einstellungen: { sicherheitsnetz: true, uhrzeit: '22:30' }, sicherheitsnetz: { naechsteAbschaltung: '2026-12-12T21:30:00Z', verschoben: null }, plan: null }) });
  p('Feierabend: Uhrzeit und Sicherheitsnetz', fa.uhrzeit === '22:30' && fa.sicherheitsnetz === true && fa.laeuft === false);
  const f = mz.erstelleMiniPcZustand({ gestartetUm: Date.now() - 3600000, datenOrdner: os.tmpdir(), cpu: () => 12,
    quellen: () => ({ standBruecke: sb, routerZaehler: { kurz: () => ({ gesamtBytes: 5 * 1073741824, volumenGB: 100, zeit: '2026-12-12T20:00:00Z', fehler: null }) }, feierabend: { status: () => { throw new Error('kaputt'); } } }) });
  const w = f();
  p('Mini-PC-Zustand: läuft seit (Startzeit + Sekunden)', Math.abs(w.laeuftSeitSek - 3600) <= 1 && typeof w.gestartetUm === 'string');
  p('Mini-PC-Zustand: Prozessor, Speicher und Platte gemessen', w.system.cpuProzent === 12 && w.system.speicher && w.system.speicher.gesamtMB > 0 && (w.system.platte === null || w.system.platte.gesamtGB > 0));
  p('Mini-PC-Zustand: Router aus dem vorhandenen Zähler (kurz)', w.router && w.router.volumenGB === 100);
  p('Mini-PC-Zustand: eine kaputte Quelle (Feierabend) → nur sie null, der Rest bleibt', w.feierabend === null && w.standBruecke && w.standBruecke.haengt === true);
  const ohne = mz.erstelleMiniPcZustand({ gestartetUm: Date.now(), quellen: () => { throw new ReferenceError('noch nicht angelegt'); } })();
  p('Mini-PC-Zustand: Bausteine noch nicht angelegt (Start) → null, kein Absturz', ohne.standBruecke === null && ohne.router === null && ohne.feierabend === null);

  const { ManagerCompanion } = require('../markt-kasse-suite/backend-source/manager-companion');
  const m = { db: { prepare: () => ({ all: () => [] }) }, standGeraeteQuelle: () => ({ fernseher: null, miniPc: w }) };
  const sg = ManagerCompanion.prototype.standGeraete.call(m);
  p('GET /stand-geraete trägt das Feld miniPc (geht mit dem vorhandenen Spiegel nach Hause)', sg.miniPc === w && sg.managerLaeuft === true);
  p('GET /stand-geraete ohne Quelle → miniPc null (unbekannt)', ManagerCompanion.prototype.standGeraete.call({ db: m.db }).miniPc === null);
  const rms = lies('markt-kasse-suite/backend-source/run-manager-service.js');
  p('Startprozess: miniPc aus Stand-Brücke, Router-Zähler und Feierabend (keine neue Abfrage, keine Bibliothek)', rms.includes("require('./minipc-zustand')") && rms.includes('miniPc: miniPcZustand()'));
  const sbJs = require('../markt-kasse-suite/backend-source/stand-bruecke.js');
  p('Spiegel nach Hause enthält /stand-geraete schon (Stufe 4) – keine zusätzliche Supabase-Anfrage', sbJs.SPIEGEL.some((s) => s[0] === '/stand-geraete'));
  p('Stufe 1 erlaubt von zu Hause noch keine neuen Aufträge', !['/stand-bruecke/neu-anstossen', '/router/neu-abfragen', '/fernseher/neu-starten'].some((x) => sbJs.AUFTRAG_PFADE.has(x)));
  const { Fernseher } = require('../markt-kasse-suite/backend-source/fernseher.js');
  const tv = new Fernseher({ einstellungsDatei: '/gibt/es/nicht.json', datenOrdner: os.tmpdir(), webserverPort: 8090, log: () => {}, fehlerLog: () => {}, plattform: 'linux' });
  tv.zustand.laeuft = true; tv.zustand.ziel = 'Samsung TV (1920×1080)'; tv.zustand.bildschirme = 2;
  const tz = tv.geraeteZustand({});
  p('Fernseher: welcher Bildschirm und wie viele Bildschirme', tz.bildschirm === 'Samsung TV (1920×1080)' && tz.bildschirme === 2, JSON.stringify(tz));
  tv.zustand.laeuft = false; tv.zustand.bildschirme = 0;
  const tz2 = tv.geraeteZustand({});
  p('Fernseher: läuft nicht / nichts gesehen → Bildschirm null (unbekannt)', tz2.bildschirm === null && tz2.bildschirme === null);
}

// ---------------------------------------------------------------- 2. Regeln des Infofensters (reine Funktionen)
const kiste = { console, Date, Intl, Map, Set };
vm.runInNewContext(lies('pc-manager/kc-geraete-info.js'), kiste);
const GI = kiste.KCGeraeteInfo;
const jetzt = Date.parse('2026-12-12T20:00:00Z');
const gruen = { farbe: 'gruen', wort: 'verbunden', hinweis: 'x' };
const wert = (info, name) => { for (const g of info.gruppen) for (const z of g.zeilen) if (z.name === name) return z; return null; };
{
  const miniPc = { gestartetUm: '2026-12-12T15:00:00Z', system: { cpuProzent: 7, speicher: { freiMB: 4096, gesamtMB: 8192, belegtProzent: 50 }, platte: { freiGB: 40.5, gesamtGB: 120, freiProzent: 34 } },
    standBruecke: { eingerichtet: true, verbunden: true, haengt: true, letzterErfolg: '2026-12-12T19:50:00Z', rueckstand: 7 },
    router: { gesamtBytes: 50 * 1073741824, volumenGB: 100, zeit: '2026-12-12T19:30:00Z' }, feierabend: { uhrzeit: '22:30', sicherheitsnetz: true } };
  const z = { dienstErreichbar: true, standGeraete: { programmVersion: '2026.12.12-1', miniPc, geholtUm: jetzt - 3000 } };
  const i = GI.miniPcInfo({ z, zustand: gruen, seit: { seit: jetzt - 600000, erstesMal: false }, jetzt });
  p('Mini-PC: Version und „läuft seit“', wert(i, 'Version').wert === '2026.12.12-1' && /seit|vor 5 Std/.test(wert(i, 'Läuft seit').wert) && /vor 5 Std/.test(wert(i, 'Läuft seit').wert), wert(i, 'Läuft seit').wert);
  p('Mini-PC: Stand-Brücke hängt → „hängt – wird neu angestoßen“ in Rot, nie „verbunden“', wert(i, 'Verbindung nach Hause').wert === 'hängt – wird neu angestoßen' && wert(i, 'Verbindung nach Hause').ton === 'rot');
  p('Mini-PC: zuletzt gesendet und Rückstand', /vor 10 Min/.test(wert(i, 'Zuletzt gesendet').wert) && wert(i, 'Rückstand').wert === '7 Ereignis(se) warten');
  p('Mini-PC: Router 4G-Verbrauch und zuletzt gelesen', /50,00 GB von 100 GB \(50 %\)/.test(wert(i, '4G-Verbrauch').wert) && /vor 30 Min/.test(wert(i, 'Zuletzt gelesen').wert) && !wert(i, 'Zuletzt gelesen').alt);
  p('Mini-PC: Prozessor, Arbeitsspeicher, Festplatte', wert(i, 'Prozessor').wert === '7 % ausgelastet' && /50 % belegt/.test(wert(i, 'Arbeitsspeicher').wert) && /40,5 GB \(34 %\)/.test(wert(i, 'Festplatte frei').wert));
  p('Mini-PC: Feierabend-Uhrzeit', wert(i, 'Abschalten um').wert === '22:30 Uhr (Sicherheitsnetz an)');
  p('Mini-PC: Kopf sagt seit wann', /^seit /.test(i.kopf.seit) && /vor 10 Min/.test(i.kopf.seit), i.kopf.seit);
  const erstes = GI.miniPcInfo({ z, zustand: gruen, seit: { seit: jetzt - 5000, erstesMal: true }, jetzt });
  p('Kopf beim ersten Blick: „vorher unbekannt“ statt erfundener Uhrzeit', /vorher unbekannt/.test(erstes.kopf.seit));
  const alt = GI.miniPcInfo({ z: { ...z, standGeraete: { ...z.standGeraete, geholtUm: jetzt - 60000 } }, zustand: gruen, seit: null, jetzt });
  p('Am Stand: Werte älter als 20 s → „veraltet“ markiert', wert(alt, 'Prozessor').alt && /veraltet/.test(alt.quelle));
  const routerAlt = GI.miniPcInfo({ z: { ...z, standGeraete: { ...z.standGeraete, miniPc: { ...miniPc, router: { ...miniPc.router, zeit: '2026-12-12T15:00:00Z' } } } }, zustand: gruen, seit: null, jetzt });
  p('Router zuletzt vor 5 Std. gelesen → „veraltet“', wert(routerAlt, 'Zuletzt gelesen').alt);
  const leer = GI.miniPcInfo({ z: { dienstErreichbar: true, standGeraete: { programmVersion: null, geholtUm: jetzt } }, zustand: gruen, seit: null, jetzt });
  p('Älterer Mini-PC ohne miniPc → alles „unbekannt“ (null), nichts grün, Hinweis aufs Update', wert(leer, 'Prozessor').wert === null && wert(leer, 'Prozessor').ton === null && leer.fehltNeu === true);
  const html = GI.html(leer);
  p('Unbekannt steht als „unbekannt“ da, nicht als 0', (html.match(/>unbekannt</g) || []).length >= 4 && !/>0 %/.test(html));
  const weg = GI.miniPcInfo({ z: { dienstErreichbar: false, standGeraete: null }, zustand: { farbe: 'rot', wort: 'keine Verbindung', hinweis: 'x' }, seit: null, jetzt });
  p('Mini-PC antwortet nicht → Anleitung (schwarzes Fenster), keine Werte', weg.anleitung.length >= 2 && /schwarze Fenster/.test(weg.anleitung.join(' ')) && /keine Werte/.test(weg.quelle));
  const fern = GI.miniPcInfo({ z: { dienstErreichbar: true, fernmodus: { sekundenAlt: 200 }, standGeraete: { programmVersion: 'v', miniPc, geholtUm: jetzt } }, zustand: gruen, seit: null, jetzt });
  p('Zu Hause: Stand älter als 120 s → Werte „veraltet“, Verbindung „keine Meldung“ in Rot', wert(fern, 'Prozessor').alt && wert(fern, 'Verbindung nach Hause').wert === 'keine Meldung' && wert(fern, 'Verbindung nach Hause').ton === 'rot');
  const fernFrisch = GI.miniPcInfo({ z: { dienstErreichbar: true, fernmodus: { sekundenAlt: 20 }, standGeraete: { programmVersion: 'v', miniPc, geholtUm: jetzt } }, zustand: gruen, seit: null, jetzt });
  p('Zu Hause: frisch → Werte mit Alter („Stand vor 20 s“)', !wert(fernFrisch, 'Prozessor').alt && /Stand vor 20 s/.test(fernFrisch.quelle) && /über das Internet/.test(fernFrisch.quelle));
}
{
  const per = new Map([['KASSE-01', { akku: { stand: 64, laedt: false, gemessenUm: new Date(jetzt - 60000).toISOString() }, antwortMs: 140, antwortUm: jetzt - 10000, version: '0.7.0', operator: 'Anna', standbySeit: null }],
    ['KASSE-02', { standbySeit: jetzt - 1200000, akku: { stand: null, unbekannt: true, grund: 'nicht_unterstuetzt' } }]]);
  const lz = new Map([['KASSE-01', { zuletztGehoert: new Date(jetzt - 4000).toISOString() }], ['KASSE-05', { zuletztGehoert: new Date(jetzt - 900000).toISOString() }]]);
  const z = { dienstErreichbar: true, perRegister: per, lebenszeichen: lz };
  const k1 = GI.kasseInfo({ z, zustand: gruen, seit: { seit: jetzt - 3600000, erstesMal: false }, registerId: 'KASSE-01', name: 'Kasse 1',
    statistik: { antwort_ms_typisch: 180, antwort_ms_max: 2400 }, letzteBuchungMs: jetzt - 120000, jetzt });
  p('Kasse: Antwortzeit jetzt, heute typisch und Spitze', wert(k1, 'Jetzt').wert === '140 ms' && wert(k1, 'Heute typisch').wert === '180 ms' && wert(k1, 'Heute Spitze').wert === '2,4 s' && wert(k1, 'Heute Spitze').ton === 'warn');
  p('Kasse: Akku und Version', wert(k1, 'Akku').wert === '64 % · lädt nicht' && wert(k1, 'Version').wert === '0.7.0');
  p('Kasse: letzte Buchung nur als Uhrzeit, angemeldete Person', /^\d\d:\d\d Uhr$/.test(wert(k1, 'Letzte Buchung').wert) && wert(k1, 'Angemeldet').wert === 'Anna');
  p('Kasse: Kasseninfo (mit Geld) bleibt per Knopf erreichbar', k1.kasseninfo === true && GI.html(k1).includes('data-gi="kasseninfo"'));
  const k1html = GI.html(k1);
  p('Kasse: im Infofenster keine Beträge, keine Bons (kein €, kein EUR, kein „Bon“)', !/€|EUR|\bBon\b|Betrag/.test(k1html));
  const k2 = GI.kasseInfo({ z, zustand: { farbe: 'gruen-blink', wort: 'Bildschirm aus', hinweis: 'x' }, seit: { seit: jetzt - 5000, erstesMal: true }, registerId: 'kasse-02', name: 'Kasse 2', statistik: null, letzteBuchungMs: null, jetzt });
  p('Kasse Standby: „Bildschirm aus seit …“ aus der Standby-Meldung (genau)', /^Bildschirm aus seit .*vor 20 Min/.test(k2.kopf.seit), k2.kopf.seit);
  p('Kasse: Akku nicht meldbar → so gesagt; Antwortzeit unbekannt → „unbekannt“', wert(k2, 'Akku').wert === 'kann das Tablet nicht melden' && wert(k2, 'Akku').ton === null && wert(k2, 'Jetzt').wert === null && wert(k2, 'Heute typisch').wert === null);
  const k5 = GI.kasseInfo({ z, zustand: { farbe: 'rot', wort: 'keine Verbindung', hinweis: 'x' }, seit: null, registerId: 'KASSE-05', name: 'Kasse 5', statistik: null, letzteBuchungMs: null, jetzt });
  p('Kasse weg: „nicht erreichbar – am Tablet prüfen“ mit Anleitung', k5.warnung === 'nicht erreichbar – am Tablet prüfen' && k5.anleitung.length >= 4 && /WLAN/.test(k5.anleitung.join(' ')));
  p('Kasse weg: seit wann = letztes Lebenszeichen', /^kein Lebenszeichen seit .*vor 15 Min/.test(k5.kopf.seit), k5.kopf.seit);
  p('Kasse weg: „Kasse neu laden“ nur wenn niemand bezahlt (Anleitung)', /niemand bezahlt/.test(k5.anleitung.join(' ')));
  const kAlt = GI.kasseInfo({ z: { ...z, perRegister: new Map([['KASSE-01', { antwortMs: 300, antwortUm: jetzt - 600000 }]]) }, zustand: gruen, seit: null, registerId: 'KASSE-01', name: 'K', statistik: { antwort_ms_typisch: 100, antwort_ms_max: 200, alt: true }, letzteBuchungMs: null, jetzt });
  p('Kasse: alte Antwortzeit und alte Tagesstatistik → „veraltet“', wert(kAlt, 'Jetzt').alt && wert(kAlt, 'Heute typisch').alt);
  const kMini = GI.kasseInfo({ z: { dienstErreichbar: false }, zustand: { farbe: 'rot', wort: 'keine Verbindung', hinweis: 'x' }, seit: null, registerId: 'KASSE-01', name: 'K', statistik: null, letzteBuchungMs: null, jetzt });
  p('Kasse rot, weil der Mini-PC nicht antwortet → Hinweis auf den Mini-PC, nicht aufs Tablet', !kMini.warnung && /Mini-PC/.test(kMini.anleitung.join(' ')));
}
{
  const g = (fernseher, o = {}) => ({ dienstErreichbar: true, standGeraete: { abgefragtUm: new Date(jetzt).toISOString(), geholtUm: jetzt, fernseher }, ...o });
  const t = GI.fernseherInfo({ z: g({ eingerichtet: true, laeuft: true, laeuftSeitSek: 3600, wartetAufFernseher: false, zuletztAbruf: new Date(jetzt - 12000).toISOString(), bildschirm: 'Samsung (1920×1080)', bildschirme: 2 }), zustand: gruen, seit: null, jetzt });
  p('Fernseher: Präsentation läuft seit, Bildschirm, zuletzt abgefragt, erkannt', /^ja, seit \d\d:\d\d Uhr$/.test(wert(t, 'Präsentation läuft').wert) && wert(t, 'Bildschirm').wert === 'Samsung (1920×1080)'
    && /vor 12 s/.test(wert(t, 'Zuletzt abgefragt').wert) && wert(t, 'Fernseher erkannt').wert === 'ja (2 Bildschirme)');
  const aus = GI.fernseherInfo({ z: g({ eingerichtet: true, laeuft: false, wartetAufFernseher: true, zuletztAbruf: null, bildschirm: null, bildschirme: 1 }), zustand: { farbe: 'grau', wort: 'Fernseher aus', hinweis: 'x' }, seit: null, jetzt });
  p('Fernseher aus: „nein – kein zweiter Bildschirm“, Anleitung HDMI', /^nein – kein zweiter Bildschirm/.test(wert(aus, 'Fernseher erkannt').wert) && /HDMI/.test(aus.anleitung.join(' ')) && wert(aus, 'Zuletzt abgefragt').wert === 'noch nie');
  const altMini = GI.fernseherInfo({ z: g({ eingerichtet: true, laeuft: true, laeuftSeitSek: 60, zuletztAbruf: new Date(jetzt - 5000).toISOString() }), zustand: gruen, seit: null, jetzt });
  p('Fernseher: älterer Mini-PC ohne Bildschirm-Angabe → „Mini-PC-Update nötig“, nicht geraten', /Update nötig/.test(wert(altMini, 'Bildschirm').wert));
  const nichts = GI.fernseherInfo({ z: { dienstErreichbar: true, standGeraete: null }, zustand: { farbe: 'pruefen', wort: 'unbekannt', hinweis: 'x' }, seit: null, jetzt });
  p('Fernseher ohne Angaben → unbekannt, nicht grün', wert(nichts, 'Präsentation').wert === null);
}
p('Stufe 2: Knöpfe nur mit Rückfrage (Gerätename groß), Nachkontrolle 60 s, Protokoll', /NACHKONTROLLE_MS = 60000/.test(lies('pc-manager/kc-geraete-info.js')) && /toUpperCase\(\)/.test(lies('pc-manager/kc-geraete-info.js')) && lies('pc-manager/kc-geraete-info.js').includes('/geraete/neustart-protokoll') && !lies('pc-manager/kc-geraete-info.js').includes('update/freigeben'));

// ---------------------------------------------------------------- 3. statisch
for (const d of ['pc-manager', 'schulung/pc-manager']) {
  const h = lies(d + '/index.html');
  p(`${d}: Infofenster nach Live-Monitor und Leiste geladen (Build 1.3.0), Stil dazu`, h.indexOf('kc-geraete-info.js?build=1.3.1') > h.indexOf('kc-geraete-leiste.js?build=1.4.0') && h.indexOf('kc-geraete-leiste.js?build=1.4.0') > h.indexOf('kc-live-monitor.js?build=0.9.1') && h.includes('kc-geraete-info.css?build=1.2.0'));
  p(`${d}: dieselben Dateien wie im PC-Manager`, ['kc-geraete-info.js', 'kc-geraete-info.css', 'kc-geraete-leiste.js', 'kc-live-monitor.js'].every((f) => lies(d + '/' + f) === lies('pc-manager/' + f)));
}

// ---------------------------------------------------------------- 4. im Browser
let playwright, wsPfad;
try { playwright = require('playwright'); wsPfad = require.resolve('ws', { paths: [path.resolve(WURZEL, 'markt-kasse-suite', 'backend-source')] }); }
catch (e) { console.log('  ueberspringen (Browserteil): Playwright oder ws fehlt'); fertig(); return; }
const { WebSocketServer } = require(wsPfad);
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const berlinTag = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));

(async () => {
  const web = http.createServer((q, r) => {
    const f = path.join(WURZEL, decodeURIComponent(q.url.split('?')[0]));
    fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end('x'); } r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); });
  });
  await new Promise((r) => web.listen(8799, '127.0.0.1', r));
  const jetztB = Date.now();
  const STAND = { managerLaeuft: true, abgefragtUm: new Date(jetztB).toISOString(), programmVersion: '2026.12.12-test', kassenGesperrt: [],
    fernseher: { eingerichtet: true, laeuft: true, laeuftSeitSek: 900, wartetAufFernseher: false, vomNutzerGeschlossen: false, zuletztAbruf: new Date(jetztB - 6000).toISOString(), zuletztAbrufVorSek: 6, bildschirm: 'Fernseher (1920×1080)', bildschirme: 2 },
    miniPc: { gestartetUm: new Date(jetztB - 7200000).toISOString(), system: { cpuProzent: 9, speicher: { freiMB: 3000, gesamtMB: 8000, belegtProzent: 63 }, platte: { freiGB: 55, gesamtGB: 230, freiProzent: 24 } },
      standBruecke: { eingerichtet: true, verbunden: true, haengt: false, letzterErfolg: new Date(jetztB - 8000).toISOString(), rueckstand: 0 },
      router: { gesamtBytes: 12 * 1073741824, volumenGB: 100, zeit: new Date(jetztB - 1800000).toISOString() }, feierabend: { uhrzeit: '22:30', sicherheitsnetz: true } } };
  let fenster = 0;
  const dienst = http.createServer((q, r) => {
    r.setHeader('Access-Control-Allow-Origin', '*');
    const j = (o) => { r.writeHead(200, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(o)); };
    if (q.url.startsWith('/stand-geraete')) return j({ ...STAND, abgefragtUm: new Date().toISOString() });
    if (q.url.startsWith('/kassen-verbindungen')) return j({ managerLaeuft: true, kassen: [{ kasse: 'KASSE-01', gekoppelt: true }, { kasse: 'KASSE-02', gekoppelt: true }],
      lebenszeichen: [{ registerId: 'KASSE-01', zuletztGehoert: new Date(Date.now() - 3000).toISOString(), zuletztGehoertVorSek: 3, standby: false },
        { registerId: 'KASSE-02', zuletztGehoert: new Date(Date.now() - 600000).toISOString(), zuletztGehoertVorSek: 600, standby: false }] });
    if (q.url.startsWith('/kassen-statistik')) {
      fenster++;
      const start = new Date(jetztB - 600000).toISOString();
      return j({ abgefragtUm: new Date().toISOString(), vollstaendig: true, bis: start, tage: [],
        fenster: [{ kasse: 'KASSE-01', tag: berlinTag(jetztB), start, lebenszeichen: 10, antwortTypischMs: 210, antwortMaxMs: 1800, sekVerbunden: 300, abgeschlossen: true }] });
    }
    if (q.url.startsWith('/live-event-log')) return j({ events: [] });
    r.writeHead(404); r.end('x');
  });
  await new Promise((r) => dienst.listen(47392, '127.0.0.1', r));
  const wss = new WebSocketServer({ noServer: true }); const offen = new Set();
  dienst.on('upgrade', (req, socket, head) => { if (!req.url.startsWith('/live-monitor')) return socket.destroy(); wss.handleUpgrade(req, socket, head, (ws) => { offen.add(ws); ws.on('close', () => offen.delete(ws)); }); });
  const sende = (evt) => { for (const ws of offen) ws.send(JSON.stringify(evt)); };

  const b = await playwright.chromium.launch();
  try {
    const pg = await b.newPage({ viewport: { width: 1366, height: 900 } });
    const fehler = []; pg.on('pageerror', (e) => fehler.push(e.message));
    await pg.addInitScript(() => {
      localStorage.setItem('kcm_registers', JSON.stringify([{ id: 'KASSE-01', name: 'Kasse 1', operator: 'Team', active: true }, { id: 'KASSE-02', name: 'Kasse 2', operator: 'Team', active: true }]));
    });
    await pg.goto('http://127.0.0.1:8799/pc-manager/index.html');
    await pg.waitForTimeout(7000);
    await pg.evaluate(() => { document.body.classList.remove('manager-locked'); document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) {} }); });
    sende({ type: 'heartbeat', receivedAt: new Date().toISOString(), payload: { registerId: 'KASSE-01', operator: 'Anna', version: '0.7.0', akku: { stand: 81, laedt: true, gemessenUm: new Date().toISOString() }, antwortMs: 95 } });
    sende({ type: 'sale', receivedAt: new Date(Date.now() - 60000).toISOString(), payload: { registerId: 'KASSE-01', total: 12.5, items: [{ name: 'Glühwein', price: 4 }] } });
    await pg.waitForTimeout(6000);

    // Mini-PC (Startseite, kleine Leiste)
    await pg.evaluate(() => document.querySelector('#kcGeraeteLeisteKlein [data-schluessel="mini-pc"]').click());
    await pg.waitForTimeout(400);
    const mini = await pg.evaluate(() => { const b = document.querySelector('#kcGeraeteInfo .kc-gi-box'); return b ? { text: b.innerText, rolle: b.getAttribute('role'), modal: b.getAttribute('aria-modal'), fokus: document.activeElement?.dataset?.gi } : null; });
    p('Klick auf die Mini-PC-LED öffnet das Infofenster (Dialog, Fokus auf „Schließen“)', !!mini && mini.rolle === 'dialog' && mini.modal === 'true' && mini.fokus === 'zu');
    p('Mini-PC: erster Zustand nach „prüft …“ → „vorher unbekannt“, keine erfundene Uhrzeit', !!mini && /vorher unbekannt/.test(mini.text));
    p('Mini-PC: großer Name, Zustand, Version, läuft seit, nach Hause, Router, Rechner, Feierabend', !!mini && /Mini-PC/.test(mini.text) && /verbunden/.test(mini.text) && /2026\.12\.12-test/.test(mini.text)
      && /vor 2 Std/.test(mini.text) && /nichts offen/.test(mini.text) && /12,00 GB von 100 GB/.test(mini.text) && /9 % ausgelastet/.test(mini.text) && /55 GB/.test(mini.text) && /22:30 Uhr/.test(mini.text), mini && mini.text.slice(0, 400).replace(/\n/g, ' | '));
    await pg.screenshot({ path: path.join(os.tmpdir(), 'kc-geraete-info-minipc.png') });
    await pg.keyboard.press('Escape');
    await pg.waitForTimeout(200);
    p('Escape schließt das Fenster', await pg.evaluate(() => !document.getElementById('kcGeraeteInfo')));

    // Kasse 1 (Live-Monitor, große Leiste)
    await pg.evaluate(() => document.querySelector('.nav[data-view="live-monitor"]')?.click());
    await pg.waitForTimeout(2500);
    await pg.click('#kcGeraeteLeiste [data-schluessel="kasse:kasse-01"]');
    await pg.waitForTimeout(2600);   // ein Takt Auffrischen + Statistik geladen
    const k1 = await pg.evaluate(() => document.querySelector('#kcGeraeteInfo .kc-gi-box')?.innerText || '');
    p('Kasse 1: verbunden, Antwortzeit jetzt (95 ms), heute typisch 210 ms und Spitze 1,8 s', /verbunden/.test(k1) && /95 ms/.test(k1) && /210 ms/.test(k1) && /1,8 s/.test(k1), k1.replace(/\n/g, ' | ').slice(0, 500));
    p('Kasse 1: Akku 81 % lädt, Version 0.7.0, Anna angemeldet, letzte Buchung als Uhrzeit', /81 % · lädt/.test(k1) && /0\.7\.0/.test(k1) && /Anna/.test(k1) && /Letzte Buchung\s*\n?\s*\d\d:\d\d Uhr/.test(k1));
    p('Kasse 1: keine Beträge, keine Artikel aus der Buchung', !/12,5|12\.5|€|Glühwein/.test(k1));
    p('Statistik: höchstens einmal je Minute geladen (kein Dauerabruf)', fenster <= 2, String(fenster));
    await pg.screenshot({ path: path.join(os.tmpdir(), 'kc-geraete-info-kasse.png') });
    await pg.click('#kcGeraeteInfo [data-gi="zu"]');

    // Kasse 2: weg
    await pg.click('#kcGeraeteLeiste [data-schluessel="kasse:kasse-02"]');
    await pg.waitForTimeout(400);
    const k2 = await pg.evaluate(() => ({ text: document.querySelector('#kcGeraeteInfo .kc-gi-box')?.innerText || '', alarm: !!document.querySelector('#kcGeraeteInfo [role="alert"]') }));
    p('Kasse 2 weg: „nicht erreichbar – am Tablet prüfen“ + Anleitung, seit dem letzten Lebenszeichen', k2.alarm && /nicht erreichbar – am Tablet prüfen/.test(k2.text) && /WLAN/.test(k2.text) && /kein Lebenszeichen seit/.test(k2.text));
    await pg.screenshot({ path: path.join(os.tmpdir(), 'kc-geraete-info-weg.png') });
    await pg.click('#kcGeraeteInfo', { position: { x: 5, y: 5 } });
    await pg.waitForTimeout(200);
    p('Klick neben das Fenster schließt es', await pg.evaluate(() => !document.getElementById('kcGeraeteInfo')));

    // Fernseher
    await pg.click('#kcGeraeteLeiste [data-schluessel="fernseher"]');
    await pg.waitForTimeout(400);
    const tv = await pg.evaluate(() => document.querySelector('#kcGeraeteInfo .kc-gi-box')?.innerText || '');
    // Start der Präsentation liegt 15 Min zurück: kurz nach Mitternacht zeigt die Anzeige richtig das Datum mit
    // („seit 19.12., 23:46 Uhr“) – vorher war der Test zwischen 00:00 und 00:15 rot.
    p('Fernseher: läuft, Bildschirm, zuletzt abgefragt, erkannt', /ja, seit (\d\d\.\d\d\., )?\d\d:\d\d Uhr/.test(tv) && /Fernseher \(1920×1080\)/.test(tv) && /vor \d+ s/.test(tv) && /ja \(2 Bildschirme\)/.test(tv), tv.replace(/\n/g, ' | ').slice(0, 300));
    await pg.click('#kcGeraeteInfo [data-gi="zu"]');

    // Mini-PC fällt aus: Fenster offen lassen, es frischt auf und wird rot, nie grün
    await pg.evaluate(() => document.querySelector('#kcGeraeteLeiste [data-schluessel="mini-pc"]').click());
    for (const ws of offen) ws.terminate(); dienst.close(); dienst.closeAllConnections();
    await pg.waitForTimeout(9000);
    const ausfall = await pg.evaluate(() => ({ farbe: document.querySelector('#kcGeraeteInfo .kc-gi-box')?.dataset.farbe, text: document.querySelector('#kcGeraeteInfo .kc-gi-box')?.innerText || '' }));
    p('Mini-PC fällt aus, Fenster offen → frischt auf: rot, Anleitung, keine Werte (nie grün)', ausfall.farbe === 'rot' && /schwarze Fenster/.test(ausfall.text) && /keine Werte vor/.test(ausfall.text), ausfall.farbe);
    p('keine Skriptfehler im PC-Manager', fehler.length === 0, fehler.join(' | ') || 'keine');

    // Schulungs-PC-Manager lädt das Fenster ohne Fehler
    const pg2 = await b.newPage(); const f2 = []; pg2.on('pageerror', (e) => f2.push(e.message));
    await pg2.goto('http://127.0.0.1:8799/schulung/pc-manager/index.html');
    await pg2.waitForTimeout(4000);
    p('Schulungs-PC-Manager: Infofenster geladen, keine Seitenfehler', await pg2.evaluate(() => window.KCGeraeteInfo?.version === '1.3.1') && f2.length === 0, f2.join(' | '));
  } finally { await b.close(); web.close(); try { dienst.close(); } catch (e) { /* */ } }
  fertig();
})().catch((e) => { console.error(e); process.exit(1); });
