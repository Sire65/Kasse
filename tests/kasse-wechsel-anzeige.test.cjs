'use strict';
// KC-KASSE-WECHSEL-ANZEIGE (22.12.2026): Der Statistik-Reiter im PC-Manager zeigt die Wechsel der Warengruppe je Kasse.
// Geprüft: Summe und längster Wechsel, „unbekannt“ statt 0 bei fehlender Messung, Anzeige am Stand und zu Hause (Fernmodus),
// Migration (nur zwei Lese-Felder dazu), keine sichtbaren „Admin“-Texte mehr in den umbenannten Stellen.
const fs = require('fs'), path = require('path'), vm = require('vm');
const lies = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let rot = 0; const p = (n, ok, i = '') => { if (!ok) rot++; console.log(`${ok ? 'OK    ' : 'FEHLER'}  ${n}${!ok && i ? ' - ' + i : ''}`); };
const w = { fetch: async () => { throw new Error('nie'); } }; w.window = w;
vm.runInContext(lies('shared/kc-kassen-statistik.js'), vm.createContext(Object.assign(w, { AbortSignal, Intl, Date, console })));
const S = w.KCKassenStatistik;
const f = (kasse, start, x = {}) => ({ kasse, start, tag: '2026-12-21', lebenszeichen: 20, sekVerbunden: 300, ...x });
const antwort = (fenster, fern) => async () => ({ ok: true, status: 200, json: async () => ({ abgefragtUm: 'x', fenster, tage: [], bis: 'b' + Math.random(), vollstaendig: true, ...(fern ? { fernmodus: fern } : {}) }) });
(async () => {
  await S.laden(antwort([
    f('KASSE-01', '2026-12-21T17:00:00.000Z', { wechselAnzahl: 5, wechselMaxMs: 2100 }), f('KASSE-01', '2026-12-21T17:05:00.000Z', { wechselAnzahl: 3, wechselMaxMs: 90 }),
    f('KASSE-01', '2026-12-21T17:10:00.000Z', { wechselAnzahl: null, wechselMaxMs: null }), f('KASSE-02', '2026-12-21T17:00:00.000Z'), f('KASSE-03', '2026-12-21T17:00:00.000Z', { wechselAnzahl: 0, wechselMaxMs: null })]));
  const s = S.wechselSumme(S.tagesDaten('2026-12-21').fenster), h = S.html('2026-12-21');
  p('Kasse 1: 8 Wechsel, längster 2100 ms im ersten Fenster', s['KASSE-01'].anzahl === 8 && s['KASSE-01'].maxMs === 2100 && s['KASSE-01'].maxStart === '2026-12-21T17:00:00.000Z', JSON.stringify(s['KASSE-01']));
  p('Kasse 2 ohne Messung bleibt unbekannt (null, nie 0)', s['KASSE-02'].anzahl === null && s['KASSE-02'].gemessen === 0);
  p('Kasse 3 gemessen und kein Wechsel -> 0', s['KASSE-03'].anzahl === 0 && s['KASSE-03'].maxMs === null);
  const zeile = (k) => (h.slice(h.indexOf('data-kswechsel')).match(new RegExp('<tr><td><b>' + k + '</b>[\\s\\S]*?</tr>')) || [''])[0];
  p('Anzeige: Überschrift, 8×, 2,1 s, deutsche Uhrzeit 18:00–18:05, Lücke genannt', h.includes('Wechsel der Warengruppe') && ['8×', '2,1 s', '18:00–18:05', '2 von 3 Zeitfenstern'].every((x) => zeile('Kasse 1').includes(x)), zeile('Kasse 1'));
  p('Anzeige: ohne Messung „unbekannt“, kein 0×', (zeile('Kasse 2').match(/unbekannt/g) || []).length === 2 && !zeile('Kasse 2').includes('0×'), zeile('Kasse 2'));
  p('Anzeige: gemessen ohne Wechsel 0×, längster „–“', zeile('Kasse 3').includes('0×') && zeile('Kasse 3').includes('<td>–</td>'), zeile('Kasse 3'));
  p('Tag ganz ohne Messung: „keine Messung“, keine Tabelle', /data-kswechsel="unbekannt"/.test(S.wechselHtml([{ kasse: 'KASSE-01' }])) && !/<table/.test(S.wechselHtml([{ kasse: 'KASSE-01' }])));
  p('Kassenkennung wird maskiert', !S.wechselHtml([{ kasse: '<img src=x>', wechsel_anzahl: 1, wechsel_ms_max: 5, fenster_start: '2026-12-21T17:00:00Z' }]).includes('<img'));
  await S.laden(antwort([f('KASSE-01', '2026-12-21T17:15:00.000Z', { wechselAnzahl: 4, wechselMaxMs: 3000 })], { sekundenAlt: 60, sekundenSeitMeldung: 5 }));
  const z = S.html('2026-12-21'); p('Zu Hause (Fernmodus): gleiche Anzeige mit den neuen Werten', z.includes('data-ksfern') && z.includes('12×') && z.includes('3 s'));
  const alt = lies('supabase/migrations/20261212_kc_kassen_statistik_buchungen.sql'), neu = lies('supabase/migrations/20261222_kc_kassen_statistik_wechsel_lesen.sql');
  const fn = (q) => { const a = q.indexOf('create or replace function public.kc_stand_statistik('); return q.slice(a, q.indexOf('to authenticated;', a)); };
  p('Migration: Lese-Funktion wörtlich gleich, nur zwei Felder dazu', fn(neu).replace(",\n      'wechselAnzahl', f.wechsel_anzahl, 'wechselMaxMs', f.wechsel_ms_max)", ')') === fn(alt) && fn(alt).length > 1000);
  p('Migration: nur diese eine Funktion, keine Tabelle geändert, Rückweg genannt', (neu.match(/create or replace function/g) || []).length === 1 && !/^\s*(alter|drop|delete|update|insert)\b/im.test(neu) && /-- Rückweg:/.test(neu));
  p('Schulungs-Manager hat dasselbe Modul', lies('shared/kc-kassen-statistik.js') === lies('schulung/shared/kc-kassen-statistik.js'));
  for (const [d, weg] of [['pc-manager/index.html', /Admincode|nur Admin kennt/], ['pc-manager/manager-navigation-extras-v011.js', /Admin-Bereich/], ['pc-manager/kc-person-change-intake.js', /Admin-B|\(Admin\)/],
    ['pc-manager/kc-stand-bruecke-manager.js', /Router-Admin|Admin-Konto|kein Admin/], ['shared/manager-mirror.js', /Cloud-Admin|Admin-E-Mail/], ['pos/index.html', /Admincode/]]) p(`${d}: umbenannte Texte ohne „Admin“`, !weg.test(lies(d)));
  p('Kasse und PC-Manager nennen den Code gleich: „Verwaltungscode“', lies('pos/index.html').includes('Verwaltungscode') && lies('pc-manager/index.html').includes('Verwaltungscode'));
  if (rot) { console.log(`\n${rot} Prüfung(en) rot`); process.exit(1); } console.log('\nWechsel-Anzeige: alle Prüfungen grün');
})().catch((e) => { console.error(e); process.exit(1); });
