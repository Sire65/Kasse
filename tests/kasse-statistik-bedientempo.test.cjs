// KC-PCM-STATISTIK-BEDIENTEMPO (22.12.2026): Der Statistik-Reiter im PC-Manager zeigt die Bedienung am Tablet –
// Wechsel der Warengruppe (KC-KASSE-WECHSEL-MESSUNG), Hänger und Bon-Speicherung (KC-KASSE-HAENGER-MESSUNG).
// Vorher standen die Zahlen nur in der Tabelle des Mini-PCs. Geprüft wird mit dem echten Modul und dem echten
// Mini-PC-Baustein (kassen-statistik.js, eigene leere Datenbank). Unbekannt ist nie 0 und nie OK (Regel 11).
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const lies = (d) => fs.readFileSync(path.join(ROOT, d), 'utf8');
let ok = 0, fehler = 0;
const p = (name, bed, info = '') => { if (bed) { ok++; console.log('OK      ' + name); } else { fehler++; console.log('FEHLER  ' + name + (info ? ' - ' + info : '')); } };

(async () => {
  const T = Date.parse('2026-12-22T15:00:00Z'), echteJetzt = Date.now;
  Date.now = () => T;
  try {
    let antwort = null;
    const holen = async () => antwort();
    const neu = () => {
      const fz = { AbortSignal, URL, Intl, Date, Math, Number, String, Object, Array, Map, Set, JSON, encodeURIComponent, fetch: holen };
      fz.window = fz;
      vm.runInContext(lies('shared/kc-kassen-statistik.js'), vm.createContext(fz), { filename: 'kc-kassen-statistik.js' });
      return fz.KCKassenStatistik;
    };
    const fen = (kasse, start, extra = {}) => ({ kasse, start, tag: '2026-12-22', lebenszeichen: 20, antwortTypischMs: 150, antwortMaxMs: 400, antwortAnzahl: 18,
      sekVerbunden: 300, sekStandby: 0, sekWeg: 0, abbrueche: 0, standbyWechsel: 0, akkuMin: 80, abgeschlossen: 1, geaendertUm: '2026-12-22T14:56:00+00:00', buchungen: 4, ...extra });
    const mit = (fenster, extra = {}) => async () => ({ ok: true, status: 200, json: async () => ({ abgefragtUm: 'x', fensterMinuten: 5, fenster, tage: [], bis: 'b', vollstaendig: true, ...extra }) });
    const text = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const zeile = (h, kasse) => text((h.match(new RegExp(`<tr data-kstempo-kasse="${kasse}">[^]*?</tr>`)) || [''])[0]);

    // ---------- 1. Modul: Felder, Summen, Anzeige ----------
    let S = neu();
    p('Modul Build 1.2.0, Kasse und Schulung gleich', S.version === '1.2.0' && lies('shared/kc-kassen-statistik.js') === lies('schulung/shared/kc-kassen-statistik.js'));
    for (const d of ['pc-manager/index.html', 'schulung/pc-manager/index.html'])
      p(`${d} lädt das Modul 1.2.0`, lies(d).includes('../shared/kc-kassen-statistik.js?build=1.2.0') && !lies(d).includes('kc-kassen-statistik.js?build=1.1.0'));
    const x = S.ausDienst(fen('KASSE-01', '2026-12-22T14:00:00+00:00', { wechselAnzahl: 7, wechselMaxMs: 420, haengerAnzahl: 0, haengerMaxMs: null, speichernAnzahl: 3, speichernMaxMs: 90 }));
    p('ausDienst übernimmt die sechs Felder', x.wechsel_anzahl === 7 && x.wechsel_ms_max === 420 && x.haenger_anzahl === 0 && x.haenger_ms_max === null && x.speichern_anzahl === 3 && x.speichern_ms_max === 90);
    const leer = S.ausDienst(fen('KASSE-01', '2026-12-22T14:00:00+00:00'));
    p('Fehlende Felder bleiben null, nie 0', leer.wechsel_anzahl === null && leer.wechsel_ms_max === null && leer.haenger_anzahl === null && leer.speichern_anzahl === null);
    p('Tagessummen (ohne start) bekommen keine Tempo-Felder', !('wechsel_anzahl' in S.ausDienst({ kasse: 'KASSE-01', tag: '2026-12-22', fenster: 3 })));

    antwort = mit([
      fen('KASSE-01', '2026-12-22T14:00:00+00:00', { wechselAnzahl: 7, wechselMaxMs: 420, haengerAnzahl: 0, haengerMaxMs: null, speichernAnzahl: 3, speichernMaxMs: 90 }),
      fen('KASSE-01', '2026-12-22T14:05:00+00:00', { wechselAnzahl: 5, wechselMaxMs: 1800, haengerAnzahl: 2, haengerMaxMs: 3400, speichernAnzahl: 4, speichernMaxMs: 120, buchungen: 9 }),
      fen('KASSE-01', '2026-12-22T14:10:00+00:00'),                                                             // ohne Messung
      fen('KASSE-02', '2026-12-22T14:00:00+00:00', { haengerAnzahl: 0, haengerMaxMs: null, speichernAnzahl: 2, speichernMaxMs: 60 }),  // Messung 1.0.0: kein Wechsel
      fen('KASSE-03', '2026-12-22T14:00:00+00:00'),                                                             // gar keine Messung
    ]);
    await S.laden(holen);
    const d = S.tagesDaten('2026-12-22');
    const su = S.tempoSumme(d.fenster), k1 = su.find((s) => s.kasse === 'KASSE-01'), k2 = su.find((s) => s.kasse === 'KASSE-02'), k3 = su.find((s) => s.kasse === 'KASSE-03');
    p('Summe Kasse 1: 12 Wechsel, längster 1800 ms; 2 Hänger, längster 3400 ms; 7 Bons, längster 120 ms',
      k1.wechsel === 12 && k1.wechselMax === 1800 && k1.haenger === 2 && k1.haengerMax === 3400 && k1.speichern === 7 && k1.speichernMax === 120, JSON.stringify(k1));
    p('Summe Kasse 2: Wechsel unbekannt (null), Hänger 0 gemessen', k2.wechsel === null && k2.wechselMax === null && k2.haenger === 0 && k2.speichern === 2, JSON.stringify(k2));
    p('Summe Kasse 3: alles unbekannt (null)', k3.wechsel === null && k3.haenger === null && k3.speichern === null, JSON.stringify(k3));
    const h = S.html('2026-12-22');
    p('Seite hat den Abschnitt „Bedienung am Tablet“ mit einer Zeile je Kasse', /Bedienung am Tablet/.test(h) && /data-kstempo="3"/.test(h));
    p('Abschnitt steht zwischen „Langsame Momente“ und „Verbindung weg“', h.indexOf('Langsame Momente') < h.indexOf('Bedienung am Tablet') && h.indexOf('Bedienung am Tablet') < h.indexOf('Verbindung weg ↔'));
    p('Kasse 1: Wechsel 12× · längster 1,8 s mit ⚠️', /12× · längster 1,8 s ⚠️/.test(zeile(h, 'KASSE-01')), zeile(h, 'KASSE-01'));
    p('Kasse 1: Hänger 2× · längster 3,4 s mit ❌', /2× · längster 3,4 s ❌/.test(zeile(h, 'KASSE-01')), zeile(h, 'KASSE-01'));
    p('Kasse 1: Bon speichern 7× · längster 120 ms ohne Marke', /7× · längster 120 ms(?! [⚠❌])/.test(zeile(h, 'KASSE-01')), zeile(h, 'KASSE-01'));
    p('Kasse 2: Wechsel „unbekannt“, Hänger „0×“ (gemessen)', /Kasse 2 unbekannt 0× 2× · längster 60 ms/.test(zeile(h, 'KASSE-02')), zeile(h, 'KASSE-02'));
    p('Kasse 3: dreimal „unbekannt“, keine 0 (Regel 11)', (zeile(h, 'KASSE-03').match(/unbekannt/g) || []).length === 3 && !/0×/.test(zeile(h, 'KASSE-03')), zeile(h, 'KASSE-03'));
    const lang = text((h.match(/<table data-kstempo-langsam="\d+">[^]*?<\/table>/) || [''])[0]);
    p('Liste der langsamen Zeiten: genau das Fenster 15:05–15:10 von Kasse 1 mit Buchungen', /data-kstempo-langsam="1"/.test(h) && /15:05–15:10 Kasse 1 5× · 1,8 s ⚠️ 2× · 3,4 s ❌ 4× · 120 ms 9/.test(lang), lang);
    p('Erklärung der Messung steht darunter, kein „keine Messung“-Hinweis', /Das Tablet misst selbst/.test(h) && !/data-kstempo-fehlt/.test(h));

    // ruhiger Tag: Messung da, nichts langsam
    S = neu();
    antwort = mit([fen('KASSE-01', '2026-12-22T14:00:00+00:00', { wechselAnzahl: 3, wechselMaxMs: 300, haengerAnzahl: 0, haengerMaxMs: null, speichernAnzahl: 1, speichernMaxMs: 80 })]);
    await S.laden(holen);
    const ruhig = S.html('2026-12-22');
    p('Ruhiger Tag: „Keine langsame Bedienung gemessen“, keine Liste', /data-kstempo-ruhig/.test(ruhig) && !/data-kstempo-langsam/.test(ruhig));

    // gar keine Messung: sichtbar unbekannt, nie „keine langsame Bedienung“
    S = neu();
    antwort = mit([fen('KASSE-01', '2026-12-22T14:00:00+00:00')]);
    await S.laden(holen);
    const ohne = S.html('2026-12-22');
    p('Ohne Messung: Hinweis „keine Messung … heißt nicht, dass die Bedienung schnell war“, kein „Keine langsame Bedienung“',
      /data-kstempo-fehlt/.test(ohne) && /heißt nicht, dass die Bedienung schnell war/.test(ohne) && !/data-kstempo-ruhig/.test(ohne) && /Kasse oder Mini-PC noch ohne die Messung/.test(ohne));
    S = neu();
    antwort = mit([fen('KASSE-01', '2026-12-22T14:00:00+00:00')], { fernmodus: { sekundenAlt: 60, sekundenSeitMeldung: 20, standName: 'Stand' } });
    await S.laden(holen);
    p('Zu Hause ohne Messung: Hinweis nennt die Supabase-Migration zum Lesen', /nach der Supabase-Migration zum Lesen/.test(S.html('2026-12-22')));

    // kein Tag mit Werten: kein Abschnitt, bestehende Meldung bleibt
    S = neu();
    antwort = mit([]);
    await S.laden(holen);
    p('Tag ohne Werte: kein Abschnitt, Meldung wie bisher', !/Bedienung am Tablet/.test(S.html('2026-12-22')) && /Für diesen Tag gibt es keine Werte vom Mini-PC/.test(S.html('2026-12-22')));

    // Schadtext im Kassennamen wird entschärft
    S = neu();
    antwort = mit([fen('<img src=x onerror=1>', '2026-12-22T14:00:00+00:00', { wechselAnzahl: 1, wechselMaxMs: 100 })]);
    await S.laden(holen);
    p('Kassenname wird entschärft (kein rohes HTML)', !/<img src=x/.test(S.html('2026-12-22')));

    // ---------- 2. Kette vom Mini-PC-Baustein bis zur Anzeige ----------
    const DIENST = path.join(ROOT, 'markt-kasse-suite/backend-source/manager-companion');
    let openManagerDb = null, KassenStatistik = null;
    try { ({ openManagerDb } = require(path.join(DIENST, 'db.js'))); ({ KassenStatistik } = require(path.join(DIENST, 'kassen-statistik.js'))); } catch (e) { openManagerDb = null; }
    // Ohne Datenbank wäre die Kette nicht geprüft – das zählt als Fehler, nicht als OK.
    p('Mini-PC-Baustein und node:sqlite verfügbar', !!openManagerDb && !!KassenStatistik);
    if (openManagerDb && KassenStatistik) {
      const db = openManagerDb(':memory:');
      const T0 = Date.parse('2026-12-22T14:00:00Z'), s = (sek) => T0 + sek * 1000;
      const st = new KassenStatistik(db, { jetzt: () => T0 });
      st.ereignis('heartbeat', 'KASSE-01', { antwortMs: 90, tempo: { h: 0, hMax: null, b: 1, bMax: 300, g: 2, gMax: 180 } }, s(0));
      st.ereignis('heartbeat', 'KASSE-01', { antwortMs: 95, tempo: { h: 1, hMax: 1400, b: 0, bMax: null, g: 3, gMax: 2100 } }, s(20));
      st.ereignis('heartbeat', 'KASSE-02', { antwortMs: 100, tempo: { h: 2, hMax: 1200, b: 1, bMax: 250 } }, s(10)); // Messung 1.0.0, ohne Wechsel
      st.ereignis('heartbeat', 'KASSE-03', { antwortMs: 100 }, s(10));                                             // ohne Messung
      st.tick(s(60), { erzwingen: true });
      const gelesen = st.lesen({});
      p('Mini-PC liefert die Fenster der drei Kassen', gelesen && Array.isArray(gelesen.fenster) && gelesen.fenster.length === 3, JSON.stringify(gelesen).slice(0, 300));
      S = neu();
      antwort = async () => ({ ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(gelesen)) });
      await S.laden(holen);
      const k = S.html('2026-12-22');
      p('Kette: Kasse 1 zeigt 5 Wechsel, längster 2,1 s ⚠️ und 1 Hänger, längster 1,4 s', /5× · längster 2,1 s ⚠️ 1× · längster 1,4 s ⚠️ 1× · längster 300 ms/.test(zeile(k, 'KASSE-01')), zeile(k, 'KASSE-01'));
      p('Kette: Kasse 2 zeigt Wechsel „unbekannt“, Hänger 2×', /Kasse 2 unbekannt 2× · längster 1,2 s/.test(zeile(k, 'KASSE-02')), zeile(k, 'KASSE-02'));
      p('Kette: Kasse 3 zeigt dreimal „unbekannt“', (zeile(k, 'KASSE-03').match(/unbekannt/g) || []).length === 3, zeile(k, 'KASSE-03'));
      db.close();
    }

    // ---------- 3. Lese-Migration für zu Hause ----------
    const mig = lies('supabase/migrations/20261222_kc_kassen_statistik_tempo_lesen.sql'), vor = lies('supabase/migrations/20261212_kc_kassen_statistik_buchungen.sql');
    const fn = (t) => t.slice(t.indexOf('create or replace function public.kc_stand_statistik(p_stand uuid'), t.indexOf('grant execute on function public.kc_stand_statistik(uuid, timestamptz, integer) to authenticated;'));
    const zusatz = ",\n      'haengerAnzahl', f.haenger_anzahl, 'haengerMaxMs', f.haenger_ms_max, 'speichernAnzahl', f.speichern_anzahl, 'speichernMaxMs', f.speichern_ms_max,\n      'wechselAnzahl', f.wechsel_anzahl, 'wechselMaxMs', f.wechsel_ms_max)";
    p('Migration: Funktion wörtlich wie am 12.12., nur die sechs Felder dazu', fn(mig) === fn(vor).replace("'buchungen', f.buchungen)", "'buchungen', f.buchungen" + zusatz) && fn(mig) !== fn(vor));
    p('Migration: Rechte unverändert (nicht public/anon, nur authenticated), Admin-Prüfung bleibt',
      /revoke all on function public\.kc_stand_statistik\(uuid, timestamptz, integer\) from public, anon;/.test(mig) && /grant execute on function public\.kc_stand_statistik\(uuid, timestamptz, integer\) to authenticated;/.test(mig) && /nur_fuer_admins/.test(mig) && /kc_stand__admin_org\(\)/.test(mig));
    p('Migration: legt keine Tabelle an, schaltet RLS nicht ab', !/create table|alter table|disable row level security|drop /i.test(mig.replace(/^--.*$/gm, '')));
  } finally { Date.now = echteJetzt; }
  console.log(`\n${ok}/${ok + fehler} bestanden`);
  process.exit(fehler ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
