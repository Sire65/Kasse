'use strict';
// KASSE-STATISTIK Fernmodus (05.12.2026, Fund Hansi: PC-Manager zu Hause, Reiter „📈 Statistik“ – „kein Werte da“).
// Zu Hause gibt es keinen Mini-PC-Dienst; der Fernmodus lehnte GET /kassen-statistik mit „nur_am_stand“ ab.
// Geprueft wird:
//  1. Migration kc_stand_statistik: nur Admins der Organisation, nur lesen, kein anon, Pruefregister, Antwort wie der Dienst,
//  2. Fernmodus leitet GET /kassen-statistik auf kc_stand_statistik um (seit/limit durchgereicht, Standalter mitgegeben),
//  3. der Reiter zeigt zu Hause „vom Stand über Supabase“ und markiert die Werte als veraltet, wenn der Stand still ist –
//     auch wenn der Abruf selbst frisch ist (Regel 11).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const W = path.join(__dirname, '..');
const lies = (p) => fs.readFileSync(path.join(W, p), 'utf8');
let rot = 0;
const p = (name, ok, info) => { if (!ok) rot++; console.log(`${ok ? 'OK    ' : 'FEHLER'}  ${name}${info && !ok ? ' - ' + info : ''}`); };

(async () => {
  try {
    // ---------- 1. Migration ----------
    const sql = lies('supabase/migrations/20261205_kc_kassen_statistik_lesen.sql');
    p('Migration: nur Admins der Organisation (kc_stand__admin_org), Stand der eigenen Organisation',
      /v_org text := public\.kc_stand__admin_org\(\)/.test(sql) && /raise exception 'nur_fuer_admins'/.test(sql) && /where id = p_stand and org_id = v_org/.test(sql));
    p('Migration: nur lesen (stable, keine insert/update/delete)', /language plpgsql stable security definer set search_path = ''/.test(sql) && !/\b(insert into public\.kc_kassen|update public\.kc_kassen|delete from)\b/i.test(sql));
    p('Migration: kein anon, nur authenticated + service_role', /revoke all on function public\.kc_stand_statistik\(uuid, timestamptz, integer\) from public, anon;/.test(sql)
      && /grant execute on function public\.kc_stand_statistik\(uuid, timestamptz, integer\) to authenticated, service_role;/.test(sql));
    p('Migration: im Pruefregister', /'kc_stand_statistik', 'function', 'security_definer_authenticated_execute'/.test(sql));
    p('Migration: Antwort in der Form des Mini-PC-Dienstes (camelCase, bis, vollstaendig)',
      ['sekVerbunden', 'sekStandby', 'sekWeg', 'antwortTypischMs', 'akkuMin', 'geaendertUm', "'start'", 'erstesFenster', "'bis'", "'vollstaendig'", 'sekundenSeitMeldung'].every((w) => sql.includes(w)));
    p('Migration: Seitengrenze nie mitten in einem Zeitstempel', /f\.geaendert_am <= v_f_letzter/.test(sql) && /if v_f_voll and v_f_letzter < v_bis then v_bis := v_f_letzter/.test(sql));

    // ---------- 2. Fernmodus ----------
    const src = lies('pc-manager/kc-fernmodus.js');
    const aufrufe = [];
    let standStill = 30;
    const ctx = {
      console, JSON, Math, Date, Promise, Map, URLSearchParams, Error, TypeError, Response, AbortSignal,
      localStorage: { getItem: () => JSON.stringify({ standId: 'S1', name: 'Weihnachtsmarkt' }), setItem() {} },
      document: { body: null, hidden: false, addEventListener() {}, removeEventListener() {}, getElementById: () => null },
      setTimeout: (f, ms) => (ms >= 10000 ? 0 : setTimeout(f, 0)), clearTimeout,
    };
    ctx.window = ctx;
    ctx.fetch = async (url) => (String(url).includes('/kc-kassen-start/modus') ? new Response(JSON.stringify({ modus: 'zuhause' })) : new Response('{}'));
    ctx.WebSocket = function () {};
    ctx.KCSupabase = {
      istAngemeldet: () => true,
      rufeFunktionAuf: async (name, args) => {
        aufrufe.push([name, args]);
        if (name === 'kc_stand_statistik') return { fensterMinuten: 5, fenster: [{ kasse: 'KASSE-01', start: '2026-12-05T10:00:00+00:00', tag: '2026-12-05', sekVerbunden: 300, geaendertUm: 'g1' }],
          tage: [], bis: 'g1', vollstaendig: true, sekundenSeitMeldung: standStill };
        if (name === 'kc_stand_liste') return [{ standId: 'S1', name: 'Weihnachtsmarkt', sekundenSeitMeldung: 1 }];
        throw new Error('unerwartet ' + name);
      },
    };
    vm.createContext(ctx);
    vm.runInContext(src, ctx);
    await ctx.KCFernmodus.bestimmeModus();
    aufrufe.length = 0;
    const a = await ctx.fetch('http://127.0.0.1:47392/kassen-statistik?limit=5000&seit=g0');
    const d = await a.json();
    const st = aufrufe.find(([n]) => n === 'kc_stand_statistik');
    p('Fernmodus: /kassen-statistik nicht mehr „nur am Stand“, sondern 200', a.status === 200, a.status);
    p('Fernmodus: liest kc_stand_statistik mit Stand, seit und limit', st && st[1].p_stand === 'S1' && st[1].p_seit === 'g0' && st[1].p_limit === 5000, JSON.stringify(st));
    p('Fernmodus: Antwort wie vom Dienst plus fernmodus.sekundenSeitMeldung', d.fenster.length === 1 && d.bis === 'g1' && d.vollstaendig === true && d.fernmodus.sekundenSeitMeldung === 30 && !!d.abgefragtUm, JSON.stringify(d));
    aufrufe.length = 0;
    await ctx.fetch('http://127.0.0.1:47392/kassen-statistik?limit=5000');
    p('Fernmodus: erster Abruf ohne seit -> p_seit null', aufrufe[0] && aufrufe[0][1].p_seit === null);
    p('Fernmodus: Build 1.0.3', lies('pc-manager/index.html').includes('kc-fernmodus.js?build=1.0.3'));

    // ---------- 3. Reiter zu Hause ----------
    const modulText = lies('shared/kc-kassen-statistik.js');
    const T = Date.parse('2026-12-05T10:00:00Z');
    const echt = Date.now;
    Date.now = () => T + 10 * 60000;
    try {
      const antwort = (still) => async () => ({ ok: true, status: 200, json: async () => ({ fensterMinuten: 5, abgefragtUm: new Date(T + 10 * 60000).toISOString(),
        fenster: [{ kasse: 'KASSE-01', start: new Date(T).toISOString(), tag: '2026-12-05', lebenszeichen: 20, sekVerbunden: 300, abgeschlossen: 1, geaendertUm: 'g1' }],
        tage: [], bis: 'g1', vollstaendig: true, fernmodus: { standName: 'Weihnachtsmarkt', sekundenSeitMeldung: still } }) });
      const fenster = { AbortSignal, URL, Intl, Date, Math, Number, String, Object, Array, Map, Set, JSON, encodeURIComponent, fetch: antwort(20) };
      fenster.window = fenster;
      vm.runInContext(modulText, vm.createContext(fenster), { filename: 'kc-kassen-statistik.js' });
      const S = fenster.KCKassenStatistik;
      await S.laden(antwort(20));
      const frisch = S.html('2026-12-05');
      p('Reiter zu Hause: Quelle „vom Stand über Supabase“, Stand meldet sich -> nicht veraltet', /vom Stand über Supabase/.test(frisch) && !/data-ksalt/.test(frisch) && /<svg/.test(frisch), frisch.replace(/<[^>]+>/g, ' ').slice(0, 200));
      await S.laden(antwort(45 * 60));
      const still = S.html('2026-12-05');
      p('Reiter zu Hause: Stand seit 45 Min. still -> „veraltet“ trotz frischem Abruf (Regel 11)', /data-ksalt/.test(still) && /Stand meldet sich seit 45 Min\. nicht/.test(still), still.replace(/<[^>]+>/g, ' ').slice(0, 220));
      await S.laden(antwort(null));
      p('Reiter zu Hause: Standzeit unbekannt -> veraltet', /data-ksalt/.test(S.html('2026-12-05')) && /Stand meldet sich nicht/.test(S.html('2026-12-05')));
      p('Modul 1.0.1, Schulung gleich, eingebunden mit 1.0.1', S.version === '1.0.1' && modulText === lies('schulung/shared/kc-kassen-statistik.js')
        && lies('pc-manager/index.html').includes('kc-kassen-statistik.js?build=1.0.1') && lies('schulung/pc-manager/index.html').includes('kc-kassen-statistik.js?build=1.0.1'));
    } finally { Date.now = echt; }
  } catch (e) { rot++; console.log('FEHLER  Abbruch: ' + (e && e.stack || e)); }
  console.log(rot ? `\n${rot} Pruefung(en) rot` : '\nAlle Pruefungen gruen');
  process.exit(rot ? 1 : 0);
})();
