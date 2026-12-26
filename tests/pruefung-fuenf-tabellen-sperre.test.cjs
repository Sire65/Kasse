'use strict';
// PRÜFUNG FÜNF M16 (r153, AGENTS Regel 19): PC-Manager → Datenbank zeigt keine Tabellen mit Mitglieder-Nachrichten,
// Chat-Inhalten oder Anlagen. Sie werden nicht gelistet, nicht geladen, nicht geändert und nicht gelöscht, auch wenn
// ihr Name von Hand gesetzt wird. Die Server-Funktion kc_pcm_tabellen nutzt dieselbe Sperrliste.
// Kein Netz. Es werden keine echten Tabelleninhalte gelesen, nur Namen und Attrappen.
const fs = require('fs'), path = require('path'), vm = require('vm');
const W = path.join(__dirname, '..');
const lies = (p) => { try { return fs.readFileSync(path.join(W, p), 'utf8'); } catch (e) { return ''; } };
let rot = 0, gesamt = 0;
const p = (n, ok, z) => { gesamt++; if (!ok) rot++; console.log(`${ok ? 'OK    ' : 'FEHLER'}  ${n}${z ? ' - ' + z : ''}`); };

const NAMEN = ['kc_manager_articles', 'kc_finance_cash_transfers', 'kc_club_haendlerausweise', 'kc_core_user_links',
  'kc_member_messages', 'kc_chat_threads', 'club_nachrichten', 'kc_message_attachments', 'kc_anlagen', 'kc_mitteilungen', 'kc_postfach', 'kc_dm_conversations'];
const ERLAUBT = NAMEN.slice(0, 4), GESPERRT = NAMEN.slice(4);

function seite(tabelleGewaehlt) {
  const els = {}, aufrufe = [];
  const mk = (id) => (els[id] = els[id] || { id, value: '', innerHTML: '', textContent: '', className: '', addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] });
  mk('dbTabelle').value = tabelleGewaehlt || ''; mk('dbErgebnis'); mk('dbMeldung');
  const ctx = {
    console, JSON, Object, Array, String, Number, Date, Promise, RegExp, encodeURIComponent,
    document: { readyState: 'complete', getElementById: mk, querySelectorAll: () => [], addEventListener() {} },
    localStorage: { getItem: () => null, setItem() {} },
    confirm: () => true, prompt: () => 'LÖSCHEN',
    KCSupabase: { istAngemeldet: () => true, listeTabellen: async () => NAMEN.slice(),
      rufeTabelleAuf: async (pfad, art) => { aufrufe.push([art || 'GET', pfad]); return art ? [] : [{ id: 1, x: 'a' }]; } },
  };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.runInContext(lies('pc-manager/kc-supabase-tabellen.js'), vm.createContext(ctx));
  return { ctx, els, aufrufe };
}

(async () => {
  const src = lies('pc-manager/kc-supabase-tabellen.js');
  p('PC-Manager und Schulung gleich', src && src === lies('schulung/pc-manager/kc-supabase-tabellen.js'));
  p('Neue Fassung 1.2.0 wird geladen (Schnellzugang 0.29.28)', ['pc-manager', 'schulung/pc-manager'].every((d) => lies(d + '/dev-quick-access.js').includes("'kc-supabase-tabellen.js?build=1.2.0'")) && lies('pc-manager/index.html').includes('dev-quick-access.js?build=0.29.28'));
  p('Buildkennung r168 in Seite', lies('pos/index.html').includes('0.31.3.6-r187-schulung-sendet-nicht'));
  p('Test steht in der CI-Liste', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-fuenf-tabellen-sperre.test.cjs'));

  // Sperrliste in PC-Manager und Server-Funktion gleich
  const js = (src.match(/const GESPERRT=\/(\([^/]+\))\/i;/) || [])[1];
  const sql = lies('supabase/migrations/20261221_kc_pcm_tabellen_sperrliste.sql');
  const sq = (sql.match(/table_name !~\* '(\([^']+\))'/) || [])[1];
  p('Sperrliste im PC-Manager vorhanden', !!js, js);
  p('Server-Funktion nutzt dieselbe Sperrliste', !!sq && sq === js, sq);
  p('Server-Funktion bleibt SECURITY INVOKER, nur authenticated, keine Inhalte', /security invoker set search_path = ''/.test(sql) && !/security definer/i.test(sql)
    && /revoke all on function public\.kc_pcm_tabellen\(\) from public, anon;/.test(sql) && /grant execute on function public\.kc_pcm_tabellen\(\) to authenticated;/.test(sql) && !/create table/i.test(sql));

  // Liste
  let s = seite('');
  const opt = s.els.dbTabelle;
  await s.ctx.KCSupabaseTabellen.tabellenListeLaden();
  const html = opt.innerHTML;
  p('Liste: normale Tabellen bleiben sichtbar', ERLAUBT.every((t) => html.includes(t)), ERLAUBT.filter((t) => !html.includes(t)).join(','));
  p('Liste: Nachrichten-, Chat- und Anlagen-Tabellen fehlen', GESPERRT.every((t) => !html.includes(t)), GESPERRT.filter((t) => html.includes(t)).join(','));
  p('Liste: Hinweis, wie viele gesperrt sind', /8 Tabelle\(n\) mit Nachrichten, Chat oder Anlagen sind hier gesperrt/.test(s.els.dbMeldung.textContent), s.els.dbMeldung.textContent);

  // Laden einer gesperrten Tabelle (Name von Hand gesetzt)
  for (const t of ['kc_member_messages', 'KC_CHAT_THREADS']) {
    s = seite(t);
    await s.ctx.KCSupabaseTabellen.zeilenLaden();
    p(`Laden ${t}: keine Abfrage an die Datenbank`, s.aufrufe.length === 0, JSON.stringify(s.aufrufe));
    p(`Laden ${t}: rote Meldung`, /gesperrt/.test(s.els.dbMeldung.textContent) && /fehler/.test(s.els.dbMeldung.className));
  }
  // Laden einer erlaubten Tabelle unverändert
  s = seite('kc_manager_articles');
  await s.ctx.KCSupabaseTabellen.zeilenLaden();
  p('Laden einer normalen Tabelle wie bisher', s.aufrufe.length === 1 && /^kc_manager_articles\?select=\*&limit=100$/.test(s.aufrufe[0][1]), JSON.stringify(s.aufrufe));

  // Ändern/Löschen: auch wenn intern eine gesperrte Tabelle gesetzt wäre, geht nichts hinaus
  const kern = 'const global=globalThis;' + src.slice(src.indexOf("'use strict';") + 13, src.indexOf('function start(){')) + '\n;globalThis.__t={save,del,setze:(t,r)=>{table=t;rows=r}};';
  for (const aktion of ['save', 'del']) {
    s = seite('');
    s.els.dbErgebnis.querySelector = () => ({ querySelectorAll: () => [{ dataset: { dbCol: 'x' }, value: 'b' }] });
    vm.runInContext(kern, vm.createContext(s.ctx));
    s.ctx.__t.setze('kc_member_messages', [{ id: 1, x: 'a' }]);
    await s.ctx.__t[aktion](0);
    p(`${aktion === 'save' ? 'Ändern' : 'Löschen'} in gesperrter Tabelle: keine Anfrage`, s.aufrufe.length === 0, JSON.stringify(s.aufrufe));
  }

  console.log(`\n${gesamt - rot}/${gesamt} bestanden${rot ? `, ${rot} FEHLER` : ''}`);
  process.exit(rot ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
