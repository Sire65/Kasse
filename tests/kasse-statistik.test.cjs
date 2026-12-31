'use strict';
// KASSE-STATISTIK Stufe 1 (05.12.2026): Antwortzeit am Tablet messen, 5-Minuten-Fenster je Kasse am Mini-PC.
// Geprueft wird:
//  1. die Kasse misst die Antwortzeit eines Lebenszeichens und meldet sie genau einmal im naechsten mit;
//     geht der Bildschirm waehrend der Anfrage aus, wird nicht gemessen,
//  2. der Mini-PC zaehlt je 5-Minuten-Fenster Lebenszeichen, Antwortzeit (typisch/max), Sekunden
//     verbunden/Standby/weg, Abbrueche, Standby-Wechsel, Akku-Minimum; Tagessumme; Nacht wird nicht gezaehlt,
//  3. Migration 28 legt die Tabellen an, /kassen-statistik?seit= liefert nur Neues, Aufbewahrung 90 Tage,
//  4. nur technische Werte (kein Bedienername), Schulungskasse gleich, Build 0.5.0 atomar in Seite + Zwischenspeicher,
//  6. Stufe 4: PC-Manager zeigt dieselbe Ansicht wie die Club-App (Gleichheitstest gegen die festgehaltene Kopie),
//     "Mini-PC-Dienst nicht erreichbar" statt OK, veraltete Werte markiert, Schulungs-Manager gleich.
//  7. Nachtrag Stufe 4: zu Hause (Fernmodus) liest der Reiter ueber die Lese-RPC kc_stand_statistik; Alter sichtbar, veraltet markiert.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const WURZEL = path.join(__dirname, '..');
const DIENST = path.join(WURZEL, 'markt-kasse-suite/backend-source/manager-companion');
const lies = (p) => fs.readFileSync(path.join(WURZEL, p), 'utf8');
let rot = 0;
const p = (name, ok, info) => { if (!ok) rot++; console.log(`${ok ? 'OK    ' : 'FEHLER'}  ${name}${info ? ' - ' + info : ''}`); };

// ---------- 1. Kasse im nachgebauten Browser ----------
function kasseLaufen() {
  const gesendet = [], zeitgeber = [], lauscher = {}, offen = [];
  let uhr = 1000;
  const document = {
    hidden: false, readyState: 'complete',
    getElementById: (id) => (id === 'registerName' ? { textContent: 'Kasse 1' } : null),
    addEventListener: (n, f) => { (lauscher[n] = lauscher[n] || []).push(f); },
  };
  const window = {
    navigator: { userAgent: 'Mozilla/5.0 (Linux; Android 14)', maxTouchPoints: 5 },
    isSecureContext: false,
    performance: { now: () => uhr },
    // Antwort kommt erst, wenn der Test sie freigibt (antworten()).
    fetch: (url, opt) => { gesendet.push(JSON.parse(opt.body)); return new Promise((res) => offen.push(res)); },
    setTimeout: (fn) => { zeitgeber.push(fn); return zeitgeber.length; },
    setInterval: (fn) => { zeitgeber.push(fn); return zeitgeber.length; },
    localStorage: { getItem: () => '[]' },
    document,
    state: { master: { operatorName: 'Erika Muster' } },
    KCSyncConnection: { config: { registerId: 'KASSE-01' }, kasseId: () => 'KASSE-01', buildUrl: (x) => 'http://127.0.0.1:47391' + x },
  };
  window.window = window;
  vm.runInContext(lies('pos/kc-sync-live-event.js'), vm.createContext(window), { filename: 'kc-sync-live-event.js' });
  const antworten = async (ms) => { uhr += ms; for (const r of offen.splice(0)) r({ ok: true }); await new Promise((r) => setImmediate(r)); };
  const sichtbar = (an) => { document.hidden = !an; for (const f of lauscher.visibilitychange || []) f(); };
  const ticken = () => { for (const fn of zeitgeber.slice()) fn(); };
  return { gesendet, antworten, sichtbar, ticken };
}

(async () => {
  try {
    const k = kasseLaufen();
    // Beim Laden geht sofort ein Lebenszeichen raus (heartbeat()); es hat noch keine Messung.
    const erstes = k.gesendet.find((e) => e.type === 'heartbeat');
    p('Kasse: erstes Lebenszeichen ohne Messung (antwortMs null)', erstes && erstes.payload.antwortMs === null, JSON.stringify(erstes && erstes.payload));
    await k.antworten(180);
    k.gesendet.length = 0;
    k.ticken();
    const hb = k.gesendet.filter((e) => e.type === 'heartbeat');
    p('Kasse: naechstes Lebenszeichen meldet die gemessene Antwortzeit (180 ms)', hb.some((e) => e.payload.antwortMs === 180), JSON.stringify(hb.map((e) => e.payload.antwortMs)));
    p('Kasse: der Messwert wird genau einmal gemeldet', hb.filter((e) => e.payload.antwortMs === 180).length === 1, JSON.stringify(hb.map((e) => e.payload.antwortMs)));
    // Bildschirm geht aus, waehrend Anfragen offen sind -> die Pause des Browsers ist keine Antwortzeit.
    k.gesendet.length = 0;
    k.ticken();              // Lebenszeichen unterwegs ...
    k.sichtbar(false);       // ... Bildschirm aus ...
    await k.antworten(45000); // ... Antwort kommt erst nach 45 s Pause an
    k.sichtbar(true);        // Bildschirm an -> sofort ein Lebenszeichen
    await k.antworten(90);
    k.ticken();
    const gemeldet = k.gesendet.filter((e) => e.type === 'heartbeat').map((e) => e.payload.antwortMs);
    p('Kasse: Bildschirm waehrend der Anfrage aus -> keine Messung (keine 45 s)', !gemeldet.includes(45000), JSON.stringify(gemeldet));
    p('Kasse: nach dem Aufwachen wird wieder gemessen (90 ms)', gemeldet.includes(90), JSON.stringify(gemeldet));

    // ---------- 2./3. Mini-PC ----------
    let openManagerDb = null, KassenStatistik = null, SCHEMA_VERSION = null;
    try {
      ({ openManagerDb, SCHEMA_VERSION } = require(path.join(DIENST, 'db.js')));
      ({ KassenStatistik } = require(path.join(DIENST, 'kassen-statistik.js')));
    } catch (e) { console.log('Hinweis: node:sqlite nicht verfuegbar - nur Quelltext geprueft (' + e.message + ')'); }
    if (openManagerDb) {
      const db = openManagerDb(':memory:');
      p('Migration: Schema 28 mit beiden Statistik-Tabellen', SCHEMA_VERSION >= 28
        && ['kassen_statistik_fenster', 'kassen_statistik_tag'].every((t) => db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t)));
      const T0 = Date.parse('2026-12-05T10:00:00Z'); // 11:00 Berlin, Fenstergrenze
      const st = new KassenStatistik(db, { jetzt: () => T0 });
      const s = (sek) => T0 + sek * 1000;
      // Kasse 1: 0-120 s verbunden, Lebenszeichen alle 15 s mit Antwortzeiten, 120 s Bildschirm aus, 240 s wieder an.
      const antworten = [120, 200, 150, 900, 140, 160, 130, 170];
      antworten.forEach((ms, i) => st.ereignis('heartbeat', 'KASSE-01', { antwortMs: ms, akku: { stand: 80 - i, laedt: false }, operator: 'Erika Muster' }, s(i * 15)));
      st.ereignis('screen_off', 'KASSE-01', { akku: { stand: 70, laedt: false } }, s(120));
      st.ereignis('heartbeat', 'KASSE-01', { antwortMs: 999999, akku: { unbekannt: true, grund: 'keine_sichere_seite' } }, s(240));
      // Kasse 2: verbunden ab 0, Abbruch bei 60 s, 30 Min. spaeter immer noch weg, dann Feierabend.
      st.ereignis('heartbeat', 'KASSE-02', { antwortMs: 3500 }, s(0));
      st.ereignis('connection_lost', 'KASSE-02', {}, s(60));
      st.tick(s(300), { erzwingen: true });
      const f1 = db.prepare("SELECT * FROM kassen_statistik_fenster WHERE register_id='KASSE-01' AND fenster_start=?").get(new Date(T0).toISOString());
      p('Fenster Kasse 1: 9 Lebenszeichen, 8 Antwortzeiten (unsinnige 999999 ms verworfen)', f1 && f1.lebenszeichen === 9 && f1.antwort_anzahl === 8, JSON.stringify(f1));
      p('Fenster Kasse 1: typisch = Median 155 ms, langsamste 900 ms', f1 && f1.antwort_ms_typisch === 155 && f1.antwort_ms_max === 900);
      p('Fenster Kasse 1: 180 s verbunden, 120 s Standby, 0 s weg, 1 Standby-Wechsel', f1 && f1.sek_verbunden === 180 && f1.sek_standby === 120 && f1.sek_weg === 0 && f1.standby_wechsel === 1, f1 && `${f1.sek_verbunden}/${f1.sek_standby}/${f1.sek_weg}`);
      p('Fenster Kasse 1: Akku-Minimum 70 % (unbekannter Akku zaehlt nicht als Wert)', f1 && f1.akku_min === 70);
      p('Fenster Kasse 1: Tag nach Berliner Zeit', f1 && f1.tag === '2026-12-05');
      const f2 = db.prepare("SELECT * FROM kassen_statistik_fenster WHERE register_id='KASSE-02' AND fenster_start=?").get(new Date(T0).toISOString());
      p('Fenster Kasse 2: 60 s verbunden, 240 s weg, 1 Abbruch, langsamste 3500 ms', f2 && f2.sek_verbunden === 60 && f2.sek_weg === 240 && f2.abbrueche === 1 && f2.antwort_ms_max === 3500, JSON.stringify(f2));
      // Die Nacht: Kasse 2 bleibt weg, Kasse 1 still verbunden? Nein - Kasse 1 meldet weiter. Kasse 2 nach 30 Min. nicht mehr gezaehlt.
      st.tick(s(3 * 3600), { erzwingen: true });
      const weg2 = db.prepare("SELECT SUM(sek_weg) AS w FROM kassen_statistik_fenster WHERE register_id='KASSE-02'").get().w;
      p('Kasse 2: "weg" zaehlt hoechstens 30 Minuten (Feierabend verfaelscht die Verfuegbarkeit nicht)', weg2 === 1800, String(weg2));
      const spaet = db.prepare("SELECT COUNT(*) AS n FROM kassen_statistik_fenster WHERE register_id='KASSE-02' AND fenster_start >= ?").get(new Date(s(3600)).toISOString()).n;
      p('Kasse 2: danach keine leeren Fenster mehr', spaet === 0, String(spaet));
      const tag = db.prepare("SELECT * FROM kassen_statistik_tag WHERE register_id='KASSE-01' AND tag='2026-12-05'").get();
      const summe = db.prepare("SELECT SUM(sek_verbunden) AS v, SUM(lebenszeichen) AS l FROM kassen_statistik_fenster WHERE register_id='KASSE-01'").get();
      p('Tagessumme Kasse 1 = Summe der Fenster', tag && tag.sek_verbunden === summe.v && tag.lebenszeichen === summe.l && tag.sek_standby === 120 && tag.antwort_ms_max === 900, JSON.stringify(tag));
      const offenesFenster = db.prepare("SELECT abgeschlossen FROM kassen_statistik_fenster WHERE register_id='KASSE-01' AND fenster_start=?").get(new Date(T0).toISOString());
      p('Vergangenes Fenster ist als abgeschlossen markiert', offenesFenster && offenesFenster.abgeschlossen === 1);
      // Nur technische Werte
      const spalten = db.prepare("SELECT name FROM pragma_table_info('kassen_statistik_fenster')").all().map((r) => r.name).join(',');
      p('Nur technische Werte gespeichert (kein Bedienername, kein Betrag)', !/operator|name|betrag|bon|amount/i.test(spalten.replace('register_id', '')), spalten);
      // Lesen fuer Bruecke: seit
      const alles = st.lesen();
      p('/kassen-statistik: liefert Fenster und Tage mit Merker "bis"', alles.fenster.length > 0 && alles.tage.length === 2 && typeof alles.bis === 'string' && alles.fensterMinuten === 5);
      const nichts = st.lesen({ seit: alles.bis });
      p('/kassen-statistik?seit=<bis>: nichts Neues -> leer', nichts.fenster.length === 0 && nichts.tage.length === 0);
      // Aufbewahrung
      const geloescht = st.aufraeumen(90, s(0) + 91 * 24 * 3600 * 1000);
      const tageNoch = db.prepare('SELECT COUNT(*) AS n FROM kassen_statistik_tag').get().n;
      p('Aufbewahrung: Fenster nach 90 Tagen weg, Tagessummen bleiben', geloescht > 0 && db.prepare('SELECT COUNT(*) AS n FROM kassen_statistik_fenster').get().n === 0 && tageNoch === 2);
      db.close();
    }
    const q = lies('markt-kasse-suite/backend-source/manager-companion/index.js');
    p('Mini-PC: jedes Live-Ereignis und connection_lost gehen in die Statistik, Prueftakt schreibt',
      q.includes("this._statistikEreignis(ereignis.type, ereignis.payload.registerId, ereignis.payload);")
      && q.includes("if (type === 'connection_lost') this._statistikEreignis(type, registerId, {});")
      && q.includes('this._pruefeVerbindungen(); this._statistikTick();')
      && q.includes("url.pathname === '/kassen-statistik'"));

    // ---------- 5. Stufe 2: Stand-Bruecke laedt nur Neues hoch, Supabase-Migration ----------
    if (openManagerDb) {
      const os = require('os');
      const { StandBruecke } = require(path.join(WURZEL, 'markt-kasse-suite/backend-source/stand-bruecke.js'));
      const db = openManagerDb(':memory:');
      // Eigene Uhr fuer diesen Abschnitt: auf einem schnellen Rechner liefen beide Meldungen sonst in derselben
      // Millisekunde - dann gibt es beim zweiten Mal nichts Neues, Supabase wird gar nicht gerufen und der
      // simulierte Fehler kommt nie an (main 05.12.2026, 14:30). Vor jedem Fehlerfall: 1 s weiter + neues Lebenszeichen.
      const echteUhr = Date.now;
      let uhr = echteUhr();
      Date.now = () => uhr;
      const weiter = () => { uhr += 1000; st.ereignis('heartbeat', 'KASSE-01', { antwortMs: 160 }, uhr); };
      const st = new KassenStatistik(db);
      const jetzt = Date.now();
      // 10.12.2026: Lief der Test in der ersten Minute nach Mitternacht (Berliner Zeit), lag
      // "vor 60 s" noch am Vortag -> zwei Tagessummen statt einer, die Pruefung schlug fehl
      // (CI-Lauf 00:00:33). Das Lebenszeichen liegt deshalb nie vor dem Beginn des heutigen Tages.
      const berlin = new Date(jetzt).toLocaleString('sv-SE', { timeZone: 'Europe/Berlin' }).split(' ')[1].split(':').map(Number);
      const tagesbeginn = jetzt - ((berlin[0] * 3600 + berlin[1] * 60 + berlin[2]) * 1000 + new Date(jetzt).getMilliseconds());
      st.ereignis('heartbeat', 'KASSE-01', { antwortMs: 150 }, Math.max(jetzt - 60000, tagesbeginn));
      st.tick(jetzt, { erzwingen: true });
      const aufrufe = [];
      let fehler = null;
      const b = Object.create(StandBruecke.prototype);
      const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-statistik-'));
      Object.assign(b, { manager: { _statistik: () => st }, merkDatei: path.join(ordner, 'merk.json'), log: () => {},
        _rpc: async (z, name, args) => { if (fehler) throw fehler; aufrufe.push({ name, args }); return { fenster: args.p_fenster.length, tage: args.p_tage.length }; } });
      const z = { standId: 'S1', geheimnis: 'G' }, merk = { standId: 'S1', gesendetBis: 0, erledigt: {} };
      await b._statistikMelden(z, merk);
      p('Bruecke: meldet Fenster und Tage mit Stand-Geheimnis', aufrufe.length === 1 && aufrufe[0].name === 'kc_stand_statistik_melden' && aufrufe[0].args.p_geheimnis === 'G'
        && aufrufe[0].args.p_fenster.some((f) => f.kasse === 'KASSE-01' && f.antwortMaxMs === 150) && aufrufe[0].args.p_tage.length === 1);
      p('Bruecke: Merker statistikBis in der Merkstelle gesichert', typeof merk.statistikBis === 'string' && JSON.parse(fs.readFileSync(b.merkDatei, 'utf8')).statistikBis === merk.statistikBis);
      await b._statistikMelden(z, merk);
      p('Bruecke: hoechstens alle 5 Minuten', aufrufe.length === 1);
      b._statistikZuletzt = 0;
      const vorher = merk.statistikBis;
      weiter();
      fehler = Object.assign(new Error('offline'), { status: 503 });
      await b._statistikMelden(z, merk);
      p('Bruecke: Netz weg -> Merker bleibt, naechste Runde versucht es wieder', merk.statistikBis === vorher && b._statistikZuletzt === 0);
      weiter();
      fehler = Object.assign(new Error('fehlt'), { status: 404 });
      await b._statistikMelden(z, merk);
      p('Bruecke: Funktion fehlt in Supabase -> kein Dauerversuch', b._statistikZuletzt > Date.now());
      Date.now = echteUhr;
      fs.rmSync(ordner, { recursive: true, force: true });
      db.close();
    }
    const sql = lies('supabase/migrations/20261205_kc_kassen_statistik.sql');
    p('Migration: RLS an, keine Rechte fuer anon/authenticated auf den Tabellen, nur service_role',
      (sql.match(/enable row level security/g) || []).length === 2 && /revoke all on public\.kc_kassen_statistik_fenster, public\.kc_kassen_statistik_tag from public, anon, authenticated/.test(sql)
      && !/grant select[^;]*kc_kassen_statistik_(fenster|tag)[^;]*to (anon|authenticated)/.test(sql));
    p('Migration: Melden prueft zuerst das Stand-Geheimnis, raeumt 90 Tage auf, steht im Pruefregister',
      /v := public\.kc_stand__pruefe\(p_stand, p_geheimnis\)/.test(sql) && /interval '90 days'/.test(sql) && /security_definer_anon_execute/.test(sql));
    p('Migration: nur technische Spalten', !/(betrag|bon|operator|name|artikel)\b/i.test(sql.replace(/--.*$/gm, '').replace(/object_name|name text|v\.name|\(name,|v\(name/g, '')));

    // ---------- 6. Stufe 4: PC-Manager, gleiche Darstellung wie die Club-App ----------
    {
      const modulText = lies('shared/kc-kassen-statistik.js');
      const kopie = lies('tests/fixtures/clubapp-kassenlive-kst.js').split('\n').slice(4).join('\n');
      const block = modulText.split('// ==== KOPIE-ANFANG')[1]?.split('\n').slice(1).join('\n').split('// ==== KOPIE-ENDE ====')[0];
      p('Stufe 4: Zeichenblock im Modul ist Zeichen fuer Zeichen die Club-App-Kopie (fc8018d)', !!block && block.replace(/[ \n]+$/, '') === kopie.replace(/\n+$/, ''), block ? `${block.length}/${kopie.length} Zeichen` : 'Markierung fehlt');
      // Gegen die echte Club-App, wenn sie daneben liegt (KC_CLUBAPP=Pfad oder ../kc-clubapp): weicht 4.15.0 ab, wird es hier rot.
      const club = [process.env.KC_CLUBAPP, path.join(WURZEL, '..', 'kc-clubapp'), path.join(WURZEL, '..', 'sire65', 'kc-clubapp')].filter(Boolean)
        .map((d) => path.join(d, 'teile/kassenlive.js')).find((f) => fs.existsSync(f));
      if (club) {
        const echt = fs.readFileSync(club, 'utf8');
        const kstBlock = kopie.split('\n').slice(5).join('\n');
        p('Stufe 4: Club-App (daneben ausgecheckt) hat denselben Zeichenblock', echt.includes(kstBlock), club);
      } else console.log('Hinweis: kc-clubapp nicht daneben ausgecheckt - Vergleich mit der festgehaltenen Kopie genuegt');
      p('Stufe 4: Schulungs-Manager hat dieselben Dateien', modulText === lies('schulung/shared/kc-kassen-statistik.js')
        && lies('pc-manager/kc-kassen-statistik-manager.js') === lies('schulung/pc-manager/kc-kassen-statistik-manager.js')
        && lies('pc-manager/kc-kassen-statistik.css') === lies('schulung/pc-manager/kc-kassen-statistik.css'));
      for (const d of ['pc-manager', 'schulung/pc-manager']) {
        const h = lies(d + '/index.html');
        const iLive = h.indexOf('<script src="kc-live-monitor.js'), iMod = h.indexOf('../shared/kc-kassen-statistik.js?build=1.3.1'), iMgr = h.indexOf('kc-kassen-statistik-manager.js?build=1.0.1');
        p(`${d}: laedt Modul 1.3.1 und Reiter 1.0.1 nach dem Live-Monitor, Stil dazu`, iLive > 0 && iMod > iLive && iMgr > iMod && h.includes('kc-kassen-statistik.css?build=1.0.0'));
      }
      p('Stufe 4: kc-live-monitor.js unveraendert (Reiter kommt von aussen)', !/kassen-statistik|KCKassenStatistik/.test(lies('pc-manager/kc-live-monitor.js')));

      // Modul im nachgebauten Browser, Dienst als Fake (nie der echte)
      const fensterDienst = (kasse, start, x = {}) => ({ kasse, start, tag: '2026-12-05', lebenszeichen: 20, antwortTypischMs: 150, antwortMaxMs: 900, antwortAnzahl: 18,
        sekVerbunden: 240, sekStandby: 60, sekWeg: 0, abbrueche: 0, standbyWechsel: 1, akkuMin: 64, abgeschlossen: 1, geaendertUm: start, ...x });
      const T = Date.parse('2026-12-05T15:00:00Z');
      const iso = (min) => new Date(T + min * 60000).toISOString();
      const seite1 = [fensterDienst('KASSE-01', iso(0)), fensterDienst('KASSE-01', iso(5), { antwortTypischMs: 1400, antwortMaxMs: 4200, akkuMin: null }),
        fensterDienst('KASSE-02', iso(0), { sekVerbunden: 60, sekWeg: 240, abbrueche: 1, antwortTypischMs: null, antwortMaxMs: null, antwortAnzahl: 0 })];
      const seite2 = [fensterDienst('KASSE-02', iso(5), { sekVerbunden: 300, sekStandby: 0, standbyWechsel: 0 })];
      const tageDienst = [{ kasse: 'KASSE-01', tag: '2026-12-04', fenster: 100, lebenszeichen: 2000, antwortTypischMs: 160, antwortMaxMs: 2500, antwortAnzahl: 1900,
        sekVerbunden: 27000, sekStandby: 2400, sekWeg: 600, abbrueche: 3, standbyWechsel: 12, akkuMin: 22, erstesFenster: iso(-1440), letztesFenster: iso(-900), geaendertUm: iso(-900) }];
      const abrufe = [];
      let modus = 'ok';
      const holen = async (url) => {
        abrufe.push(url);
        if (modus === 'weg') throw new TypeError('Failed to fetch');
        const seit = new URL(url).searchParams.get('seit');
        const d = !seit ? { fenster: seite1, tage: tageDienst, bis: iso(0), vollstaendig: false }
          : seit === iso(0) ? { fenster: seite2, tage: [], bis: iso(5), vollstaendig: true } : { fenster: [], tage: [], bis: seit, vollstaendig: true };
        return { ok: true, status: 200, json: async () => ({ abgefragtUm: iso(7), fensterMinuten: 5, ...d }) };
      };
      const fenster = { AbortSignal, URL, Intl, Date, Math, Number, String, Object, Array, Map, Set, JSON, encodeURIComponent, fetch: holen };
      fenster.window = fenster;
      // Uhr auf den Markttag stellen, damit "heute" der 05.12. ist
      const echteJetzt = Date.now;
      Date.now = () => T + 8 * 60000;
      try {
        vm.runInContext(modulText, vm.createContext(fenster), { filename: 'kc-kassen-statistik.js' });
        const S = fenster.KCKassenStatistik;
        const leer = S.html('');
        p('Stufe 4: vor dem ersten Abruf "wird geladen", kein OK', /wird vom Mini-PC-Dienst geladen/.test(leer) && !/✅/.test(leer));
        modus = 'weg';
        await S.laden(holen);
        const fehlt = S.html('');
        p('Stufe 4: Dienst laeuft nicht -> "Mini-PC-Dienst nicht erreichbar", nie OK (Regel 11)', /Mini-PC-Dienst nicht erreichbar/.test(fehlt) && !/✅|<svg/.test(fehlt), fehlt.replace(/<[^>]+>/g, ' ').slice(0, 160));
        modus = 'ok';
        await S.laden(holen);
        p('Stufe 4: blaettert, bis der Dienst "vollstaendig" meldet (seit=<bis>)', abrufe.length === 3 && /seit=/.test(abrufe[2]) && S.zustand.fenster.size === 4 && S.zustand.bis === iso(5), abrufe.join(' | '));
        await S.laden(holen);
        p('Stufe 4: danach nur Neues (seit=<bis>)', decodeURIComponent(abrufe[3]).includes('seit=' + iso(5)) && S.zustand.fenster.size === 4);
        const a = S.ausDienst(seite1[1]);
        p('Stufe 4: ausDienst setzt camelCase in die Spalten der Club-App um, unbekannter Akku bleibt null', a.fenster_start === iso(5) && a.sek_verbunden === 240 && a.antwort_ms_typisch === 1400 && a.antwort_ms_max === 4200 && a.akku_min === null && a.standby_wechsel === 1);
        const s2 = S.ausDienst(seite1[2]);
        p('Stufe 4: fehlende Antwortzeit bleibt null (keine 0 ms)', s2.antwort_ms_typisch === null && s2.antwort_ms_max === null);
        const t = S.ausDienst(tageDienst[0]);
        p('Stufe 4: Tagessumme mit fenster/erstes_fenster/letztes_fenster', t.fenster === 100 && t.erstes_fenster === iso(-1440) && t.letztes_fenster === iso(-900) && t.fenster_start === undefined);

        // Gleiche Bilder: Club-App-Kopie mit Club-Server-Spalten (snake_case, so wie Supabase sie liefert) gegen das Modul
        const club = { Intl, Date, Math, Number, String, Object, Array };
        vm.runInContext(lies('tests/fixtures/clubapp-kassenlive-kst.js') + '\n;this.k={kstSumme,kstAchse,kstLeisteSvg,kstAntwortSvg,kstAkkuSvg,kstBalkenHtml,kstTabelleHtml,kstTageHtml};', vm.createContext(club));
        const snake = (z) => ({ kasse: z.kasse, fenster_start: z.start, lebenszeichen: z.lebenszeichen, antwort_ms_typisch: z.antwortTypischMs, antwort_ms_max: z.antwortMaxMs,
          antwort_anzahl: z.antwortAnzahl, sek_verbunden: z.sekVerbunden, sek_standby: z.sekStandby, sek_weg: z.sekWeg, abbrueche: z.abbrueche, standby_wechsel: z.standbyWechsel, akku_min: z.akkuMin });
        const snakeTag = (z) => ({ kasse: z.kasse, tag: z.tag, sek_verbunden: z.sekVerbunden, sek_standby: z.sekStandby, sek_weg: z.sekWeg, abbrueche: z.abbrueche, standby_wechsel: z.standbyWechsel,
          antwort_ms_typisch: z.antwortTypischMs, antwort_ms_max: z.antwortMaxMs, akku_min: z.akkuMin });
        const alleDienst = [...seite1, ...seite2];
        const C = club.k, M = S.kst, sw = S.SCHWELLEN;
        const fc = alleDienst.map(snake), fm = alleDienst.map(S.ausDienst);
        const ac = C.kstAchse(fc, {}), am = M.kstAchse(fm, {});
        const nurK = (l, k) => l.filter((f) => f.kasse === k);
        const vergleiche = [
          ['Tabelle', C.kstTabelleHtml(C.kstSumme(fc), sw), M.kstTabelleHtml(M.kstSumme(fm), sw)],
          ['Balken weg/dunkel', C.kstBalkenHtml(C.kstSumme(fc)), M.kstBalkenHtml(M.kstSumme(fm))],
          ['Markttage', C.kstTageHtml(tageDienst.map(snakeTag), sw), M.kstTageHtml(tageDienst.map(S.ausDienst), sw)],
          ...['KASSE-01', 'KASSE-02'].flatMap((k) => [
            [`Tagesleiste ${k}`, C.kstLeisteSvg(nurK(fc, k), [], ac), M.kstLeisteSvg(nurK(fm, k), [], am)],
            [`Antwortzeit ${k}`, C.kstAntwortSvg(nurK(fc, k), ac, sw), M.kstAntwortSvg(nurK(fm, k), am, sw)],
            [`Akku ${k}`, C.kstAkkuSvg(nurK(fc, k), ac), M.kstAkkuSvg(nurK(fm, k), am)]]),
        ];
        for (const [n, c, m] of vergleiche) p(`Stufe 4: ${n} gleich wie in der Club-App`, c === m && c.length > 50, c === m ? '' : `Club ${c.length} / PC ${m.length}`);

        const voll = S.html('2026-12-05');
        p('Stufe 4: Ansicht zeigt Ueberblick, Tagesleiste, Antwortzeit, Akku und Markttage je Kasse', ['Überblick 05.12.2026', 'Tagesleiste', 'Antwortzeit', 'Akku', 'Markttage im Vergleich', 'Kasse 1', 'Kasse 2'].every((x) => voll.includes(x))
          && (voll.match(/<svg/g) || []).length === 6);
        p('Stufe 4: Antwortzeit gelb ab 1 s, rot ab 3 s (4,2 s rot markiert)', voll.includes('#dc3c3d" fill-opacity=".9"') && voll.includes('⚠️ ab 1 s, ❌ ab 3 s'));
        p('Stufe 4: unbekannter Akku steht als Luecke da, nicht als Wert', !/Akku 0 %/.test(voll));
        p('Stufe 4: nur Technik - keine Betraege, keine Buchungsstriche', !/€|EUR|Strich oben = Buchung|y1="2" y2="10"/.test(voll), (voll.match(/.{20}(€|EUR).{20}/) || [''])[0]);
        p('Stufe 4: Kopfzeile nennt die Quelle, nicht veraltet', /vom Mini-PC-Dienst · Stand/.test(voll) && !/data-ksalt/.test(voll));
        p('Stufe 4: anderer Tag ohne Fenster -> "keine Werte", Markttage bleiben', /keine Werte vom Mini-PC/.test(S.html('2026-12-03')) && /04\.12\.2026/.test(S.html('2026-12-03')));
        modus = 'weg';
        await S.laden(holen);
        const alt = S.html('2026-12-05');
        p('Stufe 4: Dienst faellt aus -> alte Werte bleiben sichtbar, als "veraltet" und "nicht erreichbar" markiert', /data-ksalt/.test(alt) && /Mini-PC-Dienst nicht erreichbar/.test(alt) && /<svg/.test(alt));
        modus = 'ok';
        await S.laden(holen);
        Date.now = () => T + 30 * 60000;
        p('Stufe 4: letzter Abruf aelter als 15 Min. -> "veraltet"', /data-ksalt/.test(S.html('2026-12-05')));
      } finally { Date.now = echteJetzt; }
    }

    // ---------- 7. Nachtrag Stufe 4: zu Hause im Fernmodus (Festlegung Hansi 05.12.2026: Weg b, Lese-RPC) ----------
    {
      const sqlF = lies('supabase/migrations/20261205_kc_kassen_statistik_fernmodus.sql');
      const ohneKommentar = sqlF.replace(/--.*$/gm, '');
      p('Fernmodus-Migration: Lesen nur angemeldete Admins des eigenen Vereins (wie kc_stand_spiegel), nicht ueber das Stand-Geheimnis',
        /v_org text := public\.kc_stand__admin_org\(\)/.test(sqlF) && /raise exception 'nur_fuer_admins'/.test(sqlF)
        && /from public\.kc_stand where id = p_stand and org_id = v_org/.test(sqlF) && !/kc_stand__pruefe|p_geheimnis/.test(ohneKommentar));
      p('Fernmodus-Migration: nur authenticated, kein anon; security definer mit leerem search_path',
        /revoke all on function public\.kc_stand_statistik\(uuid, timestamptz, integer\) from public, anon;/.test(sqlF)
        && /grant execute on function public\.kc_stand_statistik\(uuid, timestamptz, integer\) to authenticated;/.test(sqlF)
        && !/to [^;]*anon/.test(ohneKommentar.replace(/from public, anon/g, '')) && /security definer set search_path = ''/.test(sqlF));
      p('Fernmodus-Migration: im Pruefregister, Rueckweg beschrieben, Tabellen-Rechte unveraendert',
        /'kc_stand_statistik', 'security_definer_authenticated_execute'/.test(sqlF) && /-- Rückweg:[\s\S]*drop function if exists public\.kc_stand_statistik/.test(sqlF)
        && !/grant [^;]*on (table )?public\.kc_kassen_statistik_(fenster|tag)/.test(ohneKommentar));
      p('Fernmodus-Migration: Seitengrenze nie mitten in einem Zeitstempel, hoechstens 5000 Zeilen, Alter des Hochladens',
        /offset v_lim - 1 limit 1/.test(sqlF) && /f\.geaendert_am <= v_fgrenze/.test(sqlF) && /least\(greatest\(coalesce\(p_limit, 5000\), 1\), 5000\)/.test(sqlF)
        && /'sekundenAlt'/.test(sqlF) && /'vollstaendig', v_fgrenze is null and v_tgrenze is null/.test(sqlF));
      p('Fernmodus-Migration: liefert dieselben camelCase-Felder wie der Mini-PC-Dienst, nur Technik',
        ['kasse', 'start', 'tag', 'lebenszeichen', 'antwortTypischMs', 'antwortMaxMs', 'antwortAnzahl', 'sekVerbunden', 'sekStandby', 'sekWeg', 'abbrueche', 'standbyWechsel', 'akkuMin', 'abgeschlossen', 'geaendertUm', 'erstesFenster', 'letztesFenster']
          .every((x) => sqlF.includes(`'${x}'`)) && !/(betrag|bon|operator|artikel|payload)\b/i.test(sqlF.split('as $$')[1].split('end $$;')[0].replace(/--.*$/gm, '')));

      // Fernmodus im nachgebauten Browser: /kassen-statistik geht an die Lese-RPC, nicht an den Spiegel
      const fernSrc = lies('pc-manager/kc-fernmodus.js');
      const aufrufe = [];
      let rpcModus = 'ok';
      const fctx = {
        console, JSON, Math, Date, Promise, Map, URLSearchParams, Error, TypeError, Response, AbortSignal,
        localStorage: { getItem: () => JSON.stringify({ standId: 'S1', name: 'Weihnachtsmarkt' }), setItem() {} },
        document: { body: null, hidden: false, addEventListener() {}, removeEventListener() {}, getElementById: () => null },
        setTimeout: (f, ms) => (ms >= 10000 ? 0 : setTimeout(f, 0)), clearTimeout,
      };
      fctx.window = fctx;
      fctx.fetch = async (url) => (String(url).includes('/kc-kassen-start/modus') ? new Response(JSON.stringify({ modus: 'zuhause' })) : new Response('{}'));
      fctx.WebSocket = function () {};
      fctx.KCSupabase = {
        istAngemeldet: () => true,
        rufeFunktionAuf: async (name, args) => {
          aufrufe.push([name, args]);
          if (name === 'kc_stand_liste') return [{ standId: 'S1', name: 'Weihnachtsmarkt', sekundenSeitMeldung: 1 }];
          if (name !== 'kc_stand_statistik') throw new Error('unerwartet ' + name);
          if (rpcModus === 'fehlt') throw new Error('Could not find the function public.kc_stand_statistik(p_limit, p_seit, p_stand) in the schema cache');
          if (rpcModus === 'netz') throw new Error('Failed to fetch');
          return { abgefragtUm: 'x', fensterMinuten: 5, fenster: [{ kasse: 'KASSE-01', start: '2026-12-05T10:00:00+00:00', tag: '2026-12-05', sekVerbunden: 300 }], tage: [],
            bis: '2026-12-05T10:01:00.5+00:00', vollstaendig: true, zuletztHochgeladen: '2026-12-05T10:01:00.5+00:00', sekundenAlt: 240, zuletztGemeldet: 'y', sekundenSeitMeldung: 20 };
        },
      };
      vm.createContext(fctx);
      vm.runInContext(fernSrc, fctx);
      await fctx.KCFernmodus.bestimmeModus();
      aufrufe.length = 0;
      const ant = await fctx.fetch('http://127.0.0.1:47392/kassen-statistik?limit=5000&seit=2026-12-05T09%3A00%3A00Z');
      const daten = await ant.json();
      p('Fernmodus: /kassen-statistik -> Lese-RPC kc_stand_statistik mit Stand, seit und limit (kein Spiegel)',
        ant.status === 200 && aufrufe.length === 1 && aufrufe[0][0] === 'kc_stand_statistik' && aufrufe[0][1].p_stand === 'S1'
        && aufrufe[0][1].p_seit === '2026-12-05T09:00:00Z' && aufrufe[0][1].p_limit === 5000, JSON.stringify(aufrufe));
      p('Fernmodus: Antwort im Format des Mini-PC-Dienstes plus fernmodus.sekundenAlt (Alter des Hochladens)',
        daten.fenster.length === 1 && daten.bis === '2026-12-05T10:01:00.5+00:00' && daten.vollstaendig === true
        && daten.fernmodus.sekundenAlt === 240 && daten.fernmodus.sekundenSeitMeldung === 20 && daten.sekundenAlt === undefined, JSON.stringify(daten.fernmodus));
      await fctx.fetch('http://127.0.0.1:47392/kassen-statistik?limit=99999');
      p('Fernmodus: ohne seit -> p_seit null, limit hoechstens 5000', aufrufe[1][1].p_seit === null && aufrufe[1][1].p_limit === 5000);
      rpcModus = 'fehlt';
      const fehlt = await fctx.fetch('http://127.0.0.1:47392/kassen-statistik?limit=5000');
      const fehltD = await fehlt.json();
      p('Fernmodus: Migration fehlt -> 503 mit klarem Hinweis, keine leere Statistik', fehlt.status === 503 && fehltD.error === 'statistik_fehlt_in_supabase' && /Migration/.test(fehltD.hinweis) && !fehltD.fenster);
      rpcModus = 'netz';
      const netz = await fctx.fetch('http://127.0.0.1:47392/kassen-statistik?limit=5000');
      p('Fernmodus: Supabase nicht erreichbar -> 503 mit Hinweis', netz.status === 503 && /nicht lesbar/.test((await netz.json()).hinweis));
      p('Fernmodus: Spiegel-Liste unveraendert (Statistik wird nicht gespiegelt)', !/'\/kassen-statistik'\]/.test(fernSrc.match(/const SPIEGEL = \[[\s\S]*?\];/)[0])
        && !lies('markt-kasse-suite/backend-source/stand-bruecke.js').includes("['/kassen-statistik'"));

      // Darstellung zu Hause: Quelle und Alter sichtbar, veraltet markiert
      const T = Date.parse('2026-12-05T15:00:00Z');
      const echteJetzt = Date.now;
      Date.now = () => T;
      try {
        let antwort = null;
        const holen = async () => antwort();
        const fz = { AbortSignal, URL, Intl, Date, Math, Number, String, Object, Array, Map, Set, JSON, encodeURIComponent, fetch: holen };
        fz.window = fz;
        vm.runInContext(lies('shared/kc-kassen-statistik.js'), vm.createContext(fz), { filename: 'kc-kassen-statistik.js' });
        const S = fz.KCKassenStatistik;
        const fen = { kasse: 'KASSE-01', start: '2026-12-05T14:50:00+00:00', tag: '2026-12-05', lebenszeichen: 20, antwortTypischMs: 150, antwortMaxMs: 400, antwortAnzahl: 18,
          sekVerbunden: 300, sekStandby: 0, sekWeg: 0, abbrueche: 0, standbyWechsel: 0, akkuMin: 80, abgeschlossen: 1, geaendertUm: '2026-12-05T14:56:00+00:00' };
        const mit = (fern, extra = {}) => async () => ({ ok: true, status: 200, json: async () => ({ abgefragtUm: 'x', fensterMinuten: 5, fenster: [fen], tage: [], bis: 'b', vollstaendig: true, fernmodus: fern, ...extra }) });
        antwort = mit({ sekundenAlt: 240, sekundenSeitMeldung: 20, standName: 'Weihnachtsmarkt' });
        await S.laden(holen);
        const frisch = S.html('2026-12-05');
        p('Zu Hause: Kopfzeile nennt Stand + Supabase und das Alter (vor 4 Min.), nicht veraltet',
          /data-ksfern/.test(frisch) && /vom Stand „Weihnachtsmarkt“ über Supabase/.test(frisch) && /zuletzt hochgeladen vor <b data-kshochgeladen="240">4 Min\.<\/b>/.test(frisch) && !/data-ksalt/.test(frisch), frisch.match(/<p class="ks-hinweis[^]*?<\/p>/)[0].replace(/<[^>]+>/g, ''));
        p('Zu Hause: dieselben Diagramme wie am Stand', (frisch.match(/<svg/g) || []).length === 3 && /Überblick 05\.12\.2026/.test(frisch));
        Date.now = () => T + 12 * 60000;
        p('Zu Hause: Alter waechst mit der Zeit seit dem Abruf; ueber 15 Min. -> veraltet', /data-kshochgeladen="960"/.test(S.html('2026-12-05')) && /data-ksalt/.test(S.html('2026-12-05')));
        Date.now = () => T;
        antwort = mit({ sekundenAlt: 3600, sekundenSeitMeldung: 900 });
        await S.laden(holen);
        const alt = S.html('2026-12-05');
        p('Zu Hause: Hochladen 1 Std. her, Stand still -> veraltet + „Stand meldet sich seit … nicht“', /data-ksalt/.test(alt) && /Stand meldet sich seit 15 Min\. nicht/.test(alt) && /1 Std\. 00 Min\./.test(alt));
        antwort = mit({ sekundenAlt: null, sekundenSeitMeldung: null }, { fenster: [] });
        await S.laden(holen);
        const nie = S.html('2026-12-05');
        p('Zu Hause: noch nie hochgeladen -> unbekannt, veraltet markiert, nie OK (Regel 11)', /noch keine Statistik hochgeladen/.test(nie) && /data-ksalt/.test(nie) && /noch nie gemeldet/.test(nie));
        antwort = async () => ({ ok: false, status: 503, json: async () => ({ error: 'statistik_fehlt_in_supabase', hinweis: 'Statistik zu Hause noch nicht eingerichtet (Supabase-Migration kc_stand_statistik fehlt)' }) });
        await S.laden(holen);
        const ohne = S.html('2026-12-05');
        p('Zu Hause: Hinweis des Fernmodus steht da statt „Mini-PC-Dienst“, alte Werte veraltet', /Supabase-Migration kc_stand_statistik fehlt/.test(ohne) && /data-ksalt/.test(ohne));
        antwort = async () => ({ ok: true, status: 200, json: async () => ({ fenster: [fen], tage: [], bis: 'c', vollstaendig: true }) });
        await S.laden(holen);
        p('Am Stand (ohne fernmodus): Kopfzeile wie bisher „vom Mini-PC-Dienst“', /vom Mini-PC-Dienst · Stand/.test(S.html('2026-12-05')) && !/data-ksfern/.test(S.html('2026-12-05')));
      } finally { Date.now = echteJetzt; }
      p('Schulungs-Manager hat dasselbe Modul', lies('shared/kc-kassen-statistik.js') === lies('schulung/shared/kc-kassen-statistik.js'));
      p('PC-Manager laedt Fernmodus 1.0.10', lies('pc-manager/index.html').includes('kc-fernmodus.js?build=1.0.10'));
    }

    // ---------- 8. KICC-F-118 Auslastung: Buchungen je 5-Minuten-Fenster (12.12.2026, Wunsch Hansi nach dem 11.12.) ----------
    if (openManagerDb) {
      const { istBuchung, bonZeitMs } = require(path.join(DIENST, 'kassen-statistik.js'));
      const db = openManagerDb(':memory:');
      p('Auslastung: kein eigener Schema-Schritt fuer buchungen (Rueckweg auf die alte Mini-PC-Version bleibt moeglich)', !/\bbuchungen\b/.test(lies('markt-kasse-suite/backend-source/manager-companion/db.js')));
      const T0 = Date.parse('2026-12-11T17:00:00Z'); // 18:00 Berlin
      let jetzt = T0 + 60000;
      const st = new KassenStatistik(db, { jetzt: () => jetzt });
      const spalte = () => db.prepare("SELECT 1 FROM pragma_table_info('kassen_statistik_fenster') WHERE name='buchungen'").get();
      // Zeile aus der Zeit vor dem Update (ohne Spalte geschrieben) - spaeter muss sie "unbekannt" bleiben
      const alt = new KassenStatistik(db, { jetzt: () => T0 - 590000 });
      alt._buchungsSpalte = false; // so schrieb die Version vor dem Update
      alt.ereignis('heartbeat', 'KASSE-03', { antwortMs: 150 }, T0 - 600000);
      alt.tick(T0 - 590000, { erzwingen: true });
      const ohneSpalte = !spalte();
      st.ereignis('heartbeat', 'KASSE-01', { antwortMs: 150 }, T0 - 600000);
      p('Auslastung: Spalte buchungen wird beim ersten Gebrauch angelegt', ohneSpalte && st.buchung('KASSE-01', { time: new Date(T0 + 10000).toISOString() }) === true && !!spalte());
      const bon = (sek, x = {}) => ({ id: 'B' + sek, time: new Date(T0 + sek * 1000).toISOString(), registerId: 'Kasse 1', due: 12.5, operator: 'Erika Muster', items: [{ name: 'Glühwein' }], ...x });
      for (const sek of [20, 40, 70, 200]) st.buchung('KASSE-01', bon(sek));
      st.buchung('KASSE-01', bon(90, { training: true }));
      st.buchung('KASSE-01', bon(95, { kcArt: 'trinkgeld' }));
      st.buchung('KASSE-01', bon(310)); // naechstes Fenster (18:05)
      st.ereignis('heartbeat', 'KASSE-01', { antwortMs: 2100 }, T0 + 30000);
      jetzt = T0 + 400000;
      st.tick(jetzt, { erzwingen: true });
      const zeile = (k, ms) => db.prepare('SELECT * FROM kassen_statistik_fenster WHERE register_id=? AND fenster_start=?').get(k, new Date(ms).toISOString());
      const f1 = zeile('KASSE-01', T0), f2 = zeile('KASSE-01', T0 + 300000);
      p('Auslastung: 5 Buchungen im Fenster 18:00 (Schulung und Trinkgeld zaehlen nicht), 1 im Fenster 18:05', f1 && f1.buchungen === 5 && f2 && f2.buchungen === 1, JSON.stringify({ f1: f1 && f1.buchungen, f2: f2 && f2.buchungen }));
      p('Auslastung: nur die Zahl gespeichert - kein Betrag, Bediener, Artikel', !/12\.5|Erika|Glühwein/.test(JSON.stringify(db.prepare('SELECT * FROM kassen_statistik_fenster').all())));
      p('Auslastung: Fenster ohne Bon -> 0 (bekannt), Fenster vor dem Update -> null (unbekannt, nie 0)',
        zeile('KASSE-01', T0 - 600000).buchungen === 0 && zeile('KASSE-03', T0 - 600000).buchungen === null);
      // Nachgereichter Bon (Tablet war offline) fuer ein laengst geschriebenes Fenster: landet nach Bon-Zeit im richtigen Fenster
      const vorher = zeile('KASSE-01', T0).geaendert_um;
      jetzt = T0 + 1800000;
      st.tick(jetzt, { erzwingen: true });
      p('Auslastung: geschriebene, abgeschlossene Fenster verlassen den Speicher', !st.fenster.has(`KASSE-01|${T0}`));
      st.buchung('KASSE-01', bon(250), jetzt);
      const nach = zeile('KASSE-01', T0);
      p('Auslastung: nachgereichter Bon zaehlt im richtigen Fenster (6), geaendert_um neu fuer die Stand-Bruecke', nach.buchungen === 6 && nach.geaendert_um > vorher && nach.lebenszeichen === f1.lebenszeichen && nach.antwort_ms_max === 2100);
      st.buchung('KASSE-03', bon(-590), jetzt);
      p('Auslastung: nachgereichter Bon fuer ein Fenster vor dem Update bleibt unbekannt (nicht 1)', zeile('KASSE-03', T0 - 600000).buchungen === null);
      st.buchung('KASSE-02', bon(400), jetzt);
      const neu2 = zeile('KASSE-02', T0 + 300000);
      p('Auslastung: Bon einer Kasse ohne Lebenszeichen im Fenster -> Zeile mit 1 Buchung und 0 s (Verbindung "keine Daten")', neu2 && neu2.buchungen === 1 && neu2.sek_verbunden === 0 && neu2.antwort_ms_max === null && neu2.abgeschlossen === 1);
      // Neustart mitten im Fenster: die schon gezaehlten Buchungen gehen nicht verloren
      jetzt = T0 + 1810000;
      st.buchung('KASSE-01', bon(1805));
      st.tick(jetzt, { erzwingen: true });
      const neustart = new KassenStatistik(db, { jetzt: () => jetzt });
      neustart.ereignis('heartbeat', 'KASSE-01', { antwortMs: 140 }, T0 + 1815000);
      neustart.buchung('KASSE-01', bon(1820));
      neustart.tick(T0 + 1830000, { erzwingen: true });
      p('Auslastung: Neustart des Mini-PCs mitten im Fenster -> Zaehlung laeuft weiter (2, nicht 1)', zeile('KASSE-01', T0 + 1800000).buchungen === 2);
      const l = neustart.lesen();
      p('/kassen-statistik: liefert buchungen je Fenster (null bleibt null)', l.fenster.some((f) => f.kasse === 'KASSE-01' && f.buchungen === 6) && l.fenster.some((f) => f.kasse === 'KASSE-03' && f.buchungen === null));
      p('Auslastung: Bon-Zeit unlesbar oder weit in der Zukunft -> Empfangszeit', bonZeitMs('Unsinn', T0) === T0 && bonZeitMs(new Date(T0 + 3600000).toISOString(), T0) === T0 && bonZeitMs(new Date(T0 - 60000).toISOString(), T0) === T0 - 60000);
      p('Auslastung: was zaehlt', istBuchung({ type: 'sale' }) && istBuchung({ type: 'refund' }) && !istBuchung({ training: true }) && !istBuchung({ kcArt: 'entnahme' }) && !istBuchung(null));
      // Stand-Bruecke reicht das Feld unveraendert durch
      const aufrufe = [];
      const { StandBruecke } = require(path.join(WURZEL, 'markt-kasse-suite/backend-source/stand-bruecke.js'));
      const os = require('os');
      const b = Object.create(StandBruecke.prototype);
      const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-statistik-b-'));
      Object.assign(b, { manager: { _statistik: () => neustart }, merkDatei: path.join(ordner, 'merk.json'), log: () => {}, _rpc: async (z, name, args) => { aufrufe.push(args); return {}; } });
      await b._statistikMelden({ standId: 'S1', geheimnis: 'G' }, {});
      p('Bruecke: laedt buchungen mit hoch', aufrufe.length === 1 && aufrufe[0].p_fenster.some((f) => f.buchungen === 6), JSON.stringify(aufrufe[0] && aufrufe[0].p_fenster.map((f) => f.buchungen)));
      fs.rmSync(ordner, { recursive: true, force: true });
      db.close();
    }
    {
      const q = lies('markt-kasse-suite/backend-source/manager-companion/index.js');
      p('Mini-PC: jeder NEU gespeicherte Bon (sicherer Sync-Kanal) geht nach dem COMMIT in die Zaehlung, Kasse = Kopplung',
        q.includes("if (ev.type === 'sale') neueBons.push(ev.payload || {});") && q.indexOf("if (ev.type === 'sale') neueBons.push") > q.indexOf('if (findEvent.get(ev.eventId)) { duplicates.push(ev.eventId); continue; }')
        && q.indexOf('this._statistik()?.buchung(') > q.indexOf("this.db.exec('COMMIT');") && q.includes('const kasse = auth.row.register_label || null;'));
      const sql = lies('supabase/migrations/20261212_kc_kassen_statistik_buchungen.sql');
      const ohne = sql.replace(/--.*$/gm, '');
      p('Migration 20261212: Spalte buchungen ohne Standardwert (null = unbekannt), nicht negativ', /add column if not exists buchungen integer;/.test(sql) && !/buchungen integer (not null|default)/.test(sql) && /check \(buchungen is null or buchungen >= 0\)/.test(sql));
      p('Migration 20261212: Melden prueft weiter zuerst das Stand-Geheimnis und uebernimmt buchungen (fehlt das Feld -> null)',
        /v := public\.kc_stand__pruefe\(p_stand, p_geheimnis\)/.test(sql) && /case when jsonb_typeof\(k->'buchungen'\) = 'number' then greatest\(0, \(k->>'buchungen'\)::integer\) end/.test(sql) && /buchungen = excluded\.buchungen;/.test(sql));
      p('Migration 20261212: Fernmodus liefert buchungen, Lesen weiter nur Admins des eigenen Vereins, kein anon',
        /'buchungen', f\.buchungen/.test(sql) && /v_org text := public\.kc_stand__admin_org\(\)/.test(sql) && /revoke all on function public\.kc_stand_statistik\(uuid, timestamptz, integer\) from public, anon;/.test(sql)
        && !/grant [^;]*on (table )?public\.kc_kassen_statistik_(fenster|tag)/.test(ohne) && !/disable row level security/.test(ohne));
      p('Migration 20261212: nur die Zahl - keine Betraege, Bons, Artikel, Namen', !/(betrag|operator|artikel|payload)\b/i.test(ohne) && !/'bon'|bonnummer/i.test(ohne));
      p('Migration 20261212: Rueckweg beschrieben', /-- Rückweg:[\s\S]*drop column if exists buchungen/.test(sql));
    }
    {
      // PC-Manager: dieselbe Auslastungs-Ansicht wie die Club-App (Gleichheitstest mit Beispiel 11.12.)
      const club = { Intl, Date, Math, Number, String, Object, Array };
      vm.runInContext(lies('tests/fixtures/clubapp-kassenlive-kst.js') + '\n;this.k={kstAchse,kstAntwortSvg,kstLangsamHtml,kstFazit,kstFazitHtml,kstBuchMax};', vm.createContext(club));
      const fz = { AbortSignal, URL, Intl, Date, Math, Number, String, Object, Array, Map, Set, JSON, encodeURIComponent };
      fz.window = fz;
      vm.runInContext(lies('shared/kc-kassen-statistik.js'), vm.createContext(fz), { filename: 'kc-kassen-statistik.js' });
      const S = fz.KCKassenStatistik, C = club.k, M = S.kst, sw = S.SCHWELLEN;
      p('Auslastung: Modul Build 1.3.1', S.version === '1.3.1');
      const d = (kasse, utc, x = {}) => ({ kasse, start: `2026-12-11T${utc}:00.000Z`, tag: '2026-12-11', lebenszeichen: 20, antwortTypischMs: 180, antwortMaxMs: 600, antwortAnzahl: 19,
        sekVerbunden: 300, sekStandby: 0, sekWeg: 0, abbrueche: 0, standbyWechsel: 0, akkuMin: 70, abgeschlossen: 1, geaendertUm: 'x', buchungen: 5, ...x });
      const dienst = [d('KASSE-01', '11:00', { antwortMaxMs: 90000, buchungen: 1 }), d('KASSE-02', '16:00', { antwortMaxMs: 105000, buchungen: 2 }),
        d('KASSE-01', '17:00', { antwortMaxMs: 2100, buchungen: 6 }), d('KASSE-01', '17:05', { antwortMaxMs: 1900 }), d('KASSE-02', '17:00', { buchungen: null, antwortMaxMs: 3200 }), d('KASSE-02', '17:05', { buchungen: undefined })];
      const fm = dienst.map(S.ausDienst);
      p('Auslastung: ausDienst uebernimmt buchungen, fehlend/null bleibt null (nie 0)', fm[0].buchungen === 1 && fm[4].buchungen === null && fm[5].buchungen === null);
      const snake = (z) => ({ kasse: z.kasse, fenster_start: z.start, lebenszeichen: z.lebenszeichen, antwort_ms_typisch: z.antwortTypischMs, antwort_ms_max: z.antwortMaxMs, antwort_anzahl: z.antwortAnzahl,
        sek_verbunden: z.sekVerbunden, sek_standby: z.sekStandby, sek_weg: z.sekWeg, abbrueche: z.abbrueche, standby_wechsel: z.standbyWechsel, akku_min: z.akkuMin, buchungen: z.buchungen ?? null });
      const fc = dienst.map(snake);
      const ac = C.kstAchse(fc, {}), am = M.kstAchse(fm, {});
      const nurK = (l, k) => l.filter((f) => f.kasse === k);
      for (const [n, c, m] of [['Langsame Momente', C.kstLangsamHtml(fc, sw), M.kstLangsamHtml(fm, sw)], ['Tages-Fazit', C.kstFazitHtml(C.kstFazit(fc, sw)), M.kstFazitHtml(M.kstFazit(fm, sw))],
        ...['KASSE-01', 'KASSE-02'].map((k) => [`Antwortzeit mit Buchungsbalken ${k}`, C.kstAntwortSvg(nurK(fc, k), ac, sw, C.kstBuchMax(fc)), M.kstAntwortSvg(nurK(fm, k), am, sw, M.kstBuchMax(fm))])]) {
        p(`Auslastung: ${n} gleich wie in der Club-App`, c === m && c.length > 50, c === m ? '' : `Club ${c.length} / PC ${m.length}`);
      }
      const fzt = M.kstFazit(fm, sw);
      p('Auslastung: Beispiel 11.12. -> rot „langsam ohne viel Betrieb → WLAN oder Mini-PC pruefen“', fzt.stufe === 'technik' && /WLAN oder Mini-PC prüfen/.test(fzt.text), JSON.stringify(fzt));
      p('Auslastung: ohne Buchungszahl nie gruen (Regel 11)', M.kstFazit(fm.map((f) => ({ ...f, buchungen: null })), sw).stufe === 'unbekannt');
      const T = Date.parse('2026-12-11T18:00:00Z'), echteJetzt = Date.now;
      Date.now = () => T;
      try {
        await S.laden(async () => ({ ok: true, status: 200, json: async () => ({ abgefragtUm: 'x', fensterMinuten: 5, fenster: dienst, tage: [], bis: 'b', vollstaendig: true }) }));
        const h = S.html('2026-12-11');
        p('PC-Manager: Fazit oben, Balken im Antwortzeit-Diagramm, Liste der langsamen Momente', h.indexOf('data-ksfazit="technik"') > 0 && h.indexOf('data-ksfazit') < h.indexOf('Überblick')
          && /Buchungen \(Balken je 5 Min\.\)/.test(h) && /data-kslangsam="3"/.test(h) && /12:00–12:05<\/td><td>Kasse 1/.test(h), (h.match(/data-kslangsam="\d+"/) || [''])[0]);
        p('PC-Manager: weiterhin keine Betraege und keine Buchungsstriche in der Tagesleiste', !/€|EUR|Strich oben = Buchung|y1="2" y2="10"/.test(h));
      } finally { Date.now = echteJetzt; }
    }

    // ---------- 4. Schulungskasse, atomar ----------
    p('Schulungskasse hat denselben Sender', lies('pos/kc-sync-live-event.js') === lies('schulung/pos/kc-sync-live-event.js'));
    for (const d of ['pos', 'schulung/pos']) {
      p(`${d}: Seite und Zwischenspeicher laden kc-sync-live-event.js 0.9.0`, lies(d + '/index.html').includes('kc-sync-live-event.js?build=0.9.7') && lies(d + '/service-worker.js').includes('"./kc-sync-live-event.js?build=0.9.7"'));
    }
    p('Rechner neu gebaut (0.9.0)', lies('rechner/index.html').includes('kc-sync-live-event.js?build=0.9.7'));
  } catch (e) { rot++; console.log('FEHLER  Abbruch: ' + (e && e.stack || e)); }
  console.log(rot ? `\n${rot} Pruefung(en) rot` : '\nAlle Pruefungen gruen');
  process.exit(rot ? 1 : 0);
})();
