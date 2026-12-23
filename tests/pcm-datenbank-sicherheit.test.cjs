'use strict';
// KC-PCM-DB-TABELLENLISTE + KC-PCM-DB-SICHERHEIT (15.12.2026): Tabellenliste ohne geheimen Schlüssel, Ändern/Löschen nur nach Sicherheitsabfrage,
// nur wenn genau EINE Zeile getroffen wird, alter Stand als Recovery-Punkt im Gerät.
const fs = require('fs'), path = require('path'), vm = require('vm');
const W = path.join(__dirname, '..'), lies = (p) => fs.readFileSync(path.join(W, p), 'utf8');
let rot = 0; const p = (n, ok, z) => { if (!ok) rot++; console.log(`${ok ? 'OK    ' : 'FEHLER'}  ${n}${z ? ' - ' + z : ''}`); };

function seite({ treffer = 1, bestaetigen = true, eingabe = 'LÖSCHEN' } = {}) {
  const els = {}, aufrufe = [], gemerkt = {};
  const mk = (id) => (els[id] = els[id] || { id, value: '', innerHTML: '', textContent: '', className: '', addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] });
  mk('dbTabelle').value = 'kc_test'; mk('dbErgebnis'); mk('dbMeldung');
  const zeilen = [{ id: 7, name: 'Alt', wert: 1 }];
  const ctx = {
    console, JSON, Object, Array, String, Number, Date, Promise,
    document: { readyState: 'complete', getElementById: mk, querySelectorAll: () => [], addEventListener() {} },
    localStorage: { getItem: (k) => gemerkt[k] || null, setItem: (k, v) => { gemerkt[k] = v; } },
    confirm: (t) => { aufrufe.push(['confirm', t]); return bestaetigen; },
    prompt: (t) => { aufrufe.push(['prompt', t]); return eingabe; },
    KCSupabase: { istAngemeldet: () => true, listeTabellen: async () => ['kc_test'],
      rufeTabelleAuf: async (pfad, art, daten) => { aufrufe.push([art || 'GET', pfad, daten]); if (!art && /limit=2$/.test(pfad)) return Array(treffer).fill(zeilen[0]); if (!art) return zeilen.map((z) => ({ ...z })); return art === 'PATCH' ? [{ ...zeilen[0], ...daten }] : []; } },
  };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.runInContext(lies('pc-manager/kc-supabase-tabellen.js'), vm.createContext(ctx));
  // Zeile im Ergebnis „bearbeitet“: das Feld name bekommt einen neuen Wert
  els.dbErgebnis.querySelector = () => ({ querySelectorAll: () => [{ dataset: { dbCol: 'name' }, value: 'Neu' }, { dataset: { dbCol: 'wert' }, value: '1' }] });
  return { ctx, els, aufrufe, gemerkt };
}

(async () => {
  // Funktionen sind im Modul gekapselt – über den Quelltext prüfen und das Verhalten über einen kleinen Nachbau
  const src = lies('pc-manager/kc-supabase-tabellen.js');
  p('Ändern: erst genau EINE Zeile prüfen, dann Rückfrage mit alt → neu', /const n=await genauEine\(q\);if\(n!==1\)return msg/.test(src.slice(src.indexOf('async function save'))) && /⚠️ Wirklich in der Datenbank ändern\?/.test(src) && /„\$\{kurz\(original\[k\]\)\}“ → „\$\{kurz\(v\)\}“/.test(src));
  p('Löschen: genau EINE Zeile, LÖSCHEN eintippen, sonst nichts', /async function del\(i\)\{const q=filter\(rows\[i\]\);[\s\S]*?const n=await genauEine\(q\);if\(n!==1\)/.test(src) && /toUpperCase\(\)!=='LÖSCHEN'\)return msg\('Nicht gelöscht/.test(src));
  p('Recovery-Punkt: alter Stand vor Ändern/Löschen im Gerät gesichert', /rueckweg\('geaendert',original\);try\{const r=await api\(\)\.rufeTabelleAuf\(`\$\{table\}\?\$\{q\}`,'PATCH'/.test(src) && /rueckweg\('geloescht',rows\[i\]\);try\{await api\(\)\.rufeTabelleAuf\(`\$\{table\}\?\$\{q\}`,'DELETE'\)/.test(src));
  p('Schulung: identische Datenbank-Seite', src === lies('schulung/pc-manager/kc-supabase-tabellen.js'));
  for (const d of ['pc-manager', 'schulung/pc-manager']) {
    const st = lies(d + '/kc-manager-supabase-status.js');
    p(`${d}: Tabellenliste zuerst über kc_pcm_tabellen (kein geheimer Schlüssel)`, /const liste = await rufeFunktionAuf\('kc_pcm_tabellen', \{\}\);/.test(st) && !/sb_secret_|SERVICE_ROLE_KEY\s*=/.test(st));
    p(`${d}: neue Fassungen werden geladen`, lies(d + '/index.html').includes(`kc-manager-supabase-status.js?v=${d === 'pc-manager' ? '2026-12-23' : '2026-12-15'}`) && lies(d + '/dev-quick-access.js').includes("'kc-supabase-tabellen.js?build=1.2.0'"));
  }
  const sql = lies('supabase/migrations/20261215_kc_pcm_tabellen.sql');
  p('Migration: SECURITY INVOKER, nur Namen, nur authenticated', /security invoker set search_path = ''/.test(sql) && /revoke all on function public\.kc_pcm_tabellen\(\) from public, anon;/.test(sql) && /grant execute on function public\.kc_pcm_tabellen\(\) to authenticated;/.test(sql) && !/security definer/i.test(sql));

  // Verhalten im Nachbau: genauEine/rueckweg/save/del mit gefälschter Oberfläche ausführen
  const verhalten = async (opt, aktion) => {
    const s = seite(opt);
    const kern = 'const global=globalThis;' + src.slice(src.indexOf("'use strict';") + 13, src.indexOf('function start(){')) + `\n;globalThis.__t={save,del,setze:(t,r)=>{table=t;rows=r}};`;
    vm.runInContext(kern, vm.createContext(s.ctx));
    s.ctx.__t.setze('kc_test', [{ id: 7, name: 'Alt', wert: 1 }]);
    await s.ctx.__t[aktion](0);
    return s;
  };
  let s = await verhalten({ treffer: 1, bestaetigen: true }, 'save');
  p('Verhalten: Ändern bestätigt → PATCH genau einmal, Rückweg gesichert', s.aufrufe.filter((a) => a[0] === 'PATCH').length === 1 && s.aufrufe.some((a) => a[0] === 'confirm' && /„Alt“ → „Neu“/.test(a[1])) && /geaendert/.test(s.gemerkt.kc_db_rueckweg || ''));
  s = await verhalten({ treffer: 1, bestaetigen: false }, 'save');
  p('Verhalten: Ändern abgebrochen → kein PATCH', !s.aufrufe.some((a) => a[0] === 'PATCH'));
  s = await verhalten({ treffer: 2, bestaetigen: true }, 'save');
  p('Verhalten: mehrere Treffer → keine Rückfrage, kein PATCH', !s.aufrufe.some((a) => a[0] === 'PATCH' || a[0] === 'confirm'));
  s = await verhalten({ treffer: 1, eingabe: 'ja' }, 'del');
  p('Verhalten: Löschen ohne „LÖSCHEN“ → kein DELETE', !s.aufrufe.some((a) => a[0] === 'DELETE'));
  s = await verhalten({ treffer: 1, eingabe: 'löschen' }, 'del');
  p('Verhalten: Löschen mit „löschen“ → DELETE genau einmal, Kopie gesichert', s.aufrufe.filter((a) => a[0] === 'DELETE').length === 1 && /geloescht/.test(s.gemerkt.kc_db_rueckweg || ''));
  s = await verhalten({ treffer: 2, eingabe: 'LÖSCHEN' }, 'del');
  p('Verhalten: Löschen bei mehreren Treffern → keine Rückfrage, kein DELETE', !s.aufrufe.some((a) => a[0] === 'DELETE' || a[0] === 'prompt'));
  console.log(rot ? `${rot} Prüfung(en) rot` : 'PC-Manager Datenbank-Sicherheit: alle Prüfungen grün');
  process.exit(rot ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
