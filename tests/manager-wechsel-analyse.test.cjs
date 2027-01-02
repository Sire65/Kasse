/* KC-PCM-WECHSEL-ANALYSE (31.12.2026): Warum dauert der Wechsel der Warengruppe gerade lange?
 *  1. Tablet: Abschnitte, Warengruppe, „kurz davor“, Bilder; Größe je Meldung, Wiederholung, nie ein Fehler im Klick.
 *  2. Mini-PC: Prüfen, einmal speichern, Uhr, Warteschlange, 90 Tage; Stand-Brücke; Fernmodus.
 *  3. Rechnung im PC-Manager: Ursachen-Regeln, Filter, ältere Kassen = „unbekannt“.
 *  4. Browser: echte Kasse misst (auch späte Bilder) -> echter Mini-PC-Speicher -> echter PC-Manager zeigt das Register.
 * Aufruf: node tests/manager-wechsel-analyse.test.cjs   (Bildschirmfoto: BILD=/pfad/bild.png) */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), http = require('http');
const W = path.join(__dirname, '..'), DIENST = path.join(W, 'markt-kasse-suite/backend-source/manager-companion');
const lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');
let rot = 0; const p = (n, ok, z = '') => { console.log(`${ok ? '  OK  ' : 'FEHLER'}  ${n}${!ok && z !== '' ? '  [' + z + ']' : ''}`); if (!ok) rot++; };
const J = JSON.stringify;

function tablet() {
  let uhr = 100000; const wand = Date.parse('2026-12-12T17:00:00Z') - uhr; // Tablet-Uhr läuft mit
  const lauscher = {}, bilder = [], uhren = new Map(); let nr = 0, bon = false, beobachter = null;
  const flaeche = { children: [], imgs: [], getElementsByTagName: () => flaeche.imgs };
  const document = { hidden: false, body: { classList: { contains: () => bon } }, getElementById: (i) => (i === 'productGrid' ? flaeche : null),
    addEventListener: (n, f, einfang) => { (lauscher[n] = lauscher[n] || []).push({ f, einfang }); } };
  class Uhrzeit extends Date { static now() { return wand + uhr; } }
  const w = { document, Date: Uhrzeit, performance: { now: () => uhr }, setInterval: () => 1, setTimeout: (f, ms) => { uhren.set(++nr, { f, ms }); return nr; }, clearTimeout: (n) => uhren.delete(n),
    addEventListener() {}, requestAnimationFrame: (f) => bilder.push(f), MutationObserver: function (f) { beobachter = f; this.observe = () => {}; } };
  w.window = w; vm.runInContext(lies('pos/kc-haenger-messung.js'), vm.createContext(w));
  const knopf = (cat) => ({ tagName: 'BUTTON', parentNode: { id: 'categories' }, classList: { contains: () => false }, getAttribute: () => cat });
  const bild = (fertig) => { const l = {}; return { complete: fertig, l, addEventListener: (n, f) => { l[n] = f; }, removeEventListener: (n) => { delete l[n]; } }; };
  const feuern = (hoechstens) => { for (const [n, u] of [...uhren]) if (u.ms <= hoechstens) { uhren.delete(n); u.f(); } };
  return { w, M: w.KCHaengerMessung, document, bild, feuern, lauscher,
    vor: (ms) => { uhr += ms; }, bon: (an) => { bon = an; beobachter && beobachter(); }, sicht: (an) => { document.hidden = !an; (lauscher.visibilitychange || []).forEach((l) => l.f()); },
    tippe(cat, { warten = 0, rechnen = 0, zeichnen = 0, imgs = [], kacheln = 3 } = {}) {
      const ts = uhr; uhr += warten; const e = { target: knopf(cat), timeStamp: ts };
      lauscher.click.filter((l) => l.einfang).forEach((l) => l.f(e)); uhr += rechnen; flaeche.imgs = imgs; flaeche.children = Array(kacheln);
      lauscher.click.filter((l) => !l.einfang).forEach((l) => l.f(e)); uhr += zeichnen; bilder.splice(0).forEach((f) => f()); feuern(0);
    } };
}

(async () => {
  // ---------- 1. Tablet ----------
  {
    const t = tablet(); t.vor(60000);
    p('Tablet: ohne Wechsel kein Zusatz im Lebenszeichen', t.M.nimm().w === undefined);
    t.tippe('Speisen', { warten: 700, rechnen: 30, zeichnen: 50, imgs: [t.bild(true)], kacheln: 7 });
    let r = t.M.nimm();
    p('Tablet: Abschnitte Warten 700 / Rechnen 30 / Zeichnen 50 / Bilder 0, Gruppe und Kacheln', J(r.w.l[0].slice(1)) === J(['Speisen', 7, 700, 30, 50, 0, '', 0]), J(r.w));
    p('Tablet: Zeitpunkt ist das Antippen auf der Tablet-Uhr', r.w.jetzt - r.w.l[0][0] === 780, String(r.w.jetzt - r.w.l[0][0]));
    p('Tablet: g / gMax wie bisher, einmal gemeldet', r.g === 1 && r.gMax === 780 && t.M.nimm().g === 0, J(r));
    const u = tablet(); u.vor(60000); const b1 = u.bild(false), b2 = u.bild(false);
    u.tippe('Kombi', { zeichnen: 40, imgs: [b1, u.bild(true), b2] });
    p('Tablet: Bilder fehlen noch -> noch keine Meldung', u.M.nimm().w === undefined);
    u.vor(900); b1.l.load(); u.vor(600); b2.l.error();
    r = u.M.nimm();
    p('Tablet: Bilder bis zum letzten Bild (1500 ms), gMax bleibt ohne Bilder', r.w.l[0][6] === 1500 && r.w.l[0][8] === 0, J(r));
    p('Tablet: Lauscher an den Bildern sind wieder weg', J(Object.keys(b1.l).concat(Object.keys(b2.l))) === '[]');
    u.tippe('A', { imgs: [u.bild(false)] }); u.vor(400); u.tippe('B'); const rl = u.M.nimm().w.l;
    p('Tablet: weitergetippt, bevor alles da war -> „mindestens“', rl.find((x) => x[1] === 'A')[8] === 1 && rl.find((x) => x[1] === 'A')[6] >= 400, J(rl));
    u.tippe('C', { imgs: [u.bild(false)] }); u.vor(30000); u.feuern(30000);
    p('Tablet: Bild kommt nie -> nach 30 s Schluss, „mindestens“', u.M.nimm().w.l.find((x) => x[1] === 'C')[8] === 1);
    const v = tablet(); v.vor(60000); v.bon(true); v.vor(500); v.bon(false); v.vor(200); v.tippe('nachBon'); v.vor(5000); v.sicht(false); v.vor(9000); v.sicht(true); v.vor(2000); v.tippe('nachWach'); v.vor(20000); v.tippe('normal');
    const vor = Object.fromEntries(v.M.nimm().w.l.map((x) => [x[1], x[7]]));
    p('Tablet: „kurz davor“ = Bon / Bildschirm wieder an / nichts', J(vor) === J({ nachBon: 'bon', nachWach: 'wach', normal: '' }), J(vor));
    const s = tablet(); s.vor(3000); s.tippe('X'); p('Tablet: kurz nach dem Laden = start', s.M.nimm().w.l[0][7] === 'start');
    const g = tablet(); g.vor(60000); for (let i = 0; i < 60; i++) { g.tippe('"Größe"'.repeat(12) + i, { warten: 5 }); g.vor(50); }
    const m1 = g.M.nimm(), m2 = g.M.nimm(), z1 = m1.w.l.map((x) => x[0]), z2 = m2.w.l.map((x) => x[0]);
    p('Tablet: je Meldung höchstens 12 Wechsel und 1800 Zeichen', m1.w.l.length <= 12 && J(m1.w).length < 1900, `${m1.w.l.length}/${J(m1.w).length}`);
    p('Tablet: zweite Meldung bringt zuerst noch nicht gesendete', z2.every((x) => !z1.includes(x)));
    const h = tablet(); h.vor(60000); h.tippe('E'); let oft = 0; for (let i = 0; i < 30; i++) { if (h.M.nimm().w) oft++; h.vor(15000); }
    p('Tablet: jeder Wechsel reist höchstens 8-mal mit, dann ist er weg', oft === 8, String(oft));
    const k = tablet(); let fehler = null; k.vor(60000); k.document.getElementById = () => { throw new Error('x'); };
    try { k.tippe('Z'); } catch (e) { fehler = e; } r = k.M.nimm();
    p('Tablet: Fehler in der Zusatzmessung stört weder Klick noch die bisherige Zählung', !fehler && r.g === 1 && r.w === undefined, J(r));
    p('Kasse: Verkaufscode app.js und Senden sind unberührt (kein Aufruf der neuen Messung)', !/WECHSEL-ANALYSE|einzeln\b.*KCHaenger/.test(lies('pos/app.js') + lies('pos/kc-sync-live-event.js')));
  }

  // ---------- 2. Mini-PC, Brücke, Fernmodus ----------
  let db = null, KassenStatistik = null;
  try { db = require(path.join(DIENST, 'db.js')).openManagerDb(':memory:'); ({ KassenStatistik } = require(path.join(DIENST, 'kassen-statistik.js'))); } catch (e) { console.log('Hinweis: Mini-PC-Teil übersprungen (' + e.message + ')'); }
  if (db) {
    const T = Date.parse('2026-12-12T17:00:00Z'); let jetzt = T; const st = new KassenStatistik(db, { jetzt: () => jetzt });
    const w = (dt, name, ex = [5, 0, 700, 30, 50]) => [T + dt, name, 7, ex[2], ex[3], ex[4], 0, 'bon', 0];
    const herz = (l, uhrDt = 0, dt = 0) => st.ereignis('heartbeat', 'KASSE-01', { tempo: { h: 0, b: 0, g: l.length, gMax: 90, w: { jetzt: T + dt + uhrDt, l } } }, T + dt);
    p('Mini-PC: vor der ersten Meldung leere Liste, vollständig', J(st.lesenWechsel()) === J({ wechsel: [], bis: null, vollstaendig: true }));
    st.ereignis('heartbeat', 'KASSE-01', { queueDepth: 27 }, T);
    herz([w(-3000, 'Speisen')]); herz([w(-3000, 'Speisen'), w(5000, 'Pfand')], 0, 15000); st.tick(T + 60000, { erzwingen: true });
    herz([w(-3000, 'Speisen')], 0, 70000); st.tick(T + 80000, { erzwingen: true });
    let l = st.lesenWechsel().wechsel;
    p('Mini-PC: wiederholte Meldungen zählen einmal', l.length === 2, J(l));
    p('Mini-PC: Werte, Warengruppe, Warteschlange, Berliner Tag', ((x) => x && x.wartenMs === 700 && x.rechnenMs === 30 && x.warteschlange === 27 && x.tag === '2026-12-12' && x.vorher === 'bon')(l.find((x) => x.gruppe === 'Speisen')), J(l));
    p('Mini-PC: nur Technik in der Tabelle', db.prepare("SELECT name FROM pragma_table_info('kassen_wechsel')").all().every((r) => !/operator|betrag|bon_|amount|article/i.test(r.name)));
    herz([[T + 100000 + 3600000, 'Uhr falsch', 1, 1, 1, 1, 0, '', 0]], 3600000 + 2000, 100000); st.tick(T + 120000, { erzwingen: true });
    l = st.lesenWechsel().wechsel.find((x) => x.gruppe === 'Uhr falsch');
    p('Mini-PC: Tablet-Uhr geht eine Stunde vor -> auf die richtige Zeit umgerechnet', l && Date.parse(l.zeit) === T + 98000, l && l.zeit);
    const vorher = st.lesenWechsel().wechsel.length;
    for (const mist of [null, 5, {}, { jetzt: 'x', l: [] }, { jetzt: T, l: 'x' }, { jetzt: T, l: [null, [], ['a'], [T, 'x', 1, -5, 1, 1, 0], [T, 'x', 1, 'a', 1, 1], [T - 9e6, 'alt', 1, 1, 1, 1, 0], [T + 9e6, 'zukunft', 1, 1, 1, 1, 0]] }])
      st.ereignis('heartbeat', 'KASSE-01', { tempo: { h: 0, b: 0, w: mist } }, T);
    st.tick(T + 130000, { erzwingen: true });
    p('Mini-PC: unsinnige Meldungen werden verworfen, nichts stürzt ab', st.lesenWechsel().wechsel.length === vorher);
    const alle = st.lesenWechsel(), blatt = []; let seit = null; for (let i = 0; i < 9; i++) { const d = st.lesenWechsel({ seit, limit: 1 }); blatt.push(...d.wechsel); seit = d.bis; if (d.vollstaendig) break; }
    p('Mini-PC: Blättern liefert alles genau einmal', new Set(blatt.map((x) => x.kennung)).size === alle.wechsel.length && blatt.length === alle.wechsel.length, `${blatt.length}/${alle.wechsel.length}`);
    // Brücke: Statistik und Wechsel getrennt, Fehler im einen stört das andere nicht
    const { StandBruecke } = require(path.join(W, 'markt-kasse-suite/backend-source/stand-bruecke.js')), os = require('os');
    const merkDatei = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'kcwa-')), 'merk.json'), rufe = []; let fehlt = true;
    const br = Object.assign(Object.create(StandBruecke.prototype), { manager: { _statistik: () => st }, merkDatei, _rpc: async (z, n, a) => { rufe.push([n, a]); if (fehlt && n === 'kc_stand_wechsel_melden') throw Object.assign(new Error('404'), { status: 404 }); } });
    const merk = {}; await br._statistikMelden({}, merk); await br._wechselMelden({}, merk);
    p('Brücke: Migration fehlt -> Statistik geht trotzdem hoch, Wechsel bleiben vorgemerkt', !!merk.statistikBis && !merk.wechselBis && br._wechselZuletzt > Date.now() + 50 * 60000);
    fehlt = false; br._wechselZuletzt = 0; await br._wechselMelden({}, merk); const n1 = rufe.length; br._wechselZuletzt = 0; await br._wechselMelden({}, merk);
    p('Brücke: danach alle Wechsel einmal, nichts doppelt', rufe[n1 - 1][1].p_wechsel.length === alle.wechsel.length && merk.wechselBis === alle.bis && rufe.length === n1);
    jetzt = T + 91 * 86400000; st.aufraeumen(90, jetzt);
    p('Mini-PC: nach 90 Tagen gelöscht', st.lesenWechsel().wechsel.length === 0);
  }
  {
    const sql = lies('supabase/migrations/20261231_kc_kassen_wechsel.sql'), kern = sql.split('-- Rückweg:')[0], fm = lies('pc-manager/kc-fernmodus.js'), ix = lies('markt-kasse-suite/backend-source/manager-companion/index.js');
    p('Migration: RLS an, Tabelle nur service_role', /enable row level security/.test(kern) && /revoke all on public\.kc_kassen_wechsel from public, anon, authenticated;/.test(kern));
    p('Migration: Melden prüft das Stand-Geheimnis, Lesen nur Admins und kein anon', /kc_stand__pruefe\(p_stand, p_geheimnis\)/.test(kern) && /kc_stand__admin_org\(\)/.test(kern) && /revoke all on function public\.kc_stand_wechsel\(uuid, timestamptz, integer\) from public, anon;/.test(kern));
    p('Migration: Unbekanntes bleibt null (kein greatest/coalesce auf 0)', !/greatest\(0|coalesce\(\(k->>'(bilderMs|warteschlange|artikel)/.test(kern.replace(/--.*$/gm, '')));
    p('Migration: ändert nichts Vorhandenes', !/alter table (?!public\.kc_kassen_wechsel )|drop |function public\.kc_stand_statistik/.test(kern));
    p('Mini-PC und Fernmodus kennen /kassen-wechsel', ix.includes("url.pathname === '/kassen-wechsel'") && fm.includes("pfad === '/kassen-wechsel'") && fm.includes("rpc('kc_stand_wechsel'"));
  }

  // ---------- 3. Rechnung ----------
  require(path.join(W, 'pc-manager/kc-wechsel-analyse.js')); const A = globalThis.KCWechselAnalyse;
  {
    const z = (min, ex) => ({ kasse: 'KASSE-01', kennung: min, zeit: new Date(Date.parse('2026-12-12T17:00:00Z') + min * 60000).toISOString(), tag: '2026-12-12', gruppe: 'Speisen', artikel: 7, wartenMs: 5, rechnenMs: 20, zeichnenMs: 30, bilderMs: 0, unvollstaendig: 0, vorher: null, warteschlange: 0, ...ex });
    const f = (min, ex) => ({ kasse: 'KASSE-01', tag: '2026-12-12', fenster_start: new Date(Date.parse('2026-12-12T17:00:00Z') + min * 60000).toISOString(), buchungen: 9, antwort_ms_max: 120, wechsel_anzahl: null, wechsel_ms_max: null, ...ex });
    const u = (ex, fe = {}) => A.zusammenstellen([z(1, ex)], [f(0, fe)])[0].u;
    p('Ursache: schnell -> keine', u({}) === '');
    for (const [name, ex, fe, soll] of [['Bon', { wartenMs: 1500, vorher: 'bon' }, {}, 'bon'], ['aufgewacht', { wartenMs: 1500, vorher: 'wach' }, {}, 'wach'], ['Warteschlange', { wartenMs: 1500, warteschlange: 40 }, {}, 'schlange'],
      ['überlastet (auch beim Rechnen)', { rechnenMs: 1500 }, {}, 'last'], ['Warteschlange unbekannt', { wartenMs: 1500, warteschlange: null }, {}, 'last'], ['Bilder + langsames WLAN', { bilderMs: 2500 }, { antwort_ms_max: 3000 }, 'wlan'],
      ['Bilder, WLAN unauffällig', { bilderMs: 2500 }, {}, 'bild'], ['Bilder, WLAN unbekannt', { bilderMs: 2500 }, { antwort_ms_max: null }, 'bild'], ['Zeichnen', { zeichnenMs: 1500 }, {}, 'zeichnen'], ['gemischt', { wartenMs: 400, zeichnenMs: 450, bilderMs: 450 }, {}, 'offen']])
      p(`Ursache: ${name} -> ${soll}`, u(ex, fe) === soll, u(ex, fe));
    const alt = A.zusammenstellen([], [f(0, { wechsel_anzahl: 4, wechsel_ms_max: 2100 }), f(5, { wechsel_anzahl: 0 }), f(10)]);
    p('Ältere Kasse: nur Höchstwert, „mindestens“, Ursache unbekannt, Abschnitte null', alt.length === 1 && alt[0].art === 'fenster' && alt[0].u === 'offen' && alt[0].mindestens && alt[0].warten === null && alt[0].schlange === null, J(alt));
    p('Einzelner Wechsel schon da -> kein doppelter Höchstwert', A.zusammenstellen([z(4, { wartenMs: 2000 })], [f(5, { wechsel_anzahl: 1, wechsel_ms_max: 2050 })]).length === 1);
    p('Einzelmeldung verloren -> der Höchstwert bleibt sichtbar', A.zusammenstellen([z(4)], [f(5, { wechsel_anzahl: 2, wechsel_ms_max: 2050 })]).length === 2);
    const l = A.zusammenstellen([z(1), z(70, { gruppe: 'Pfand', wartenMs: 1500 })], []);
    p('Filter: Uhrzeit (Berliner Zeit), Gruppe, Dauer, Ursache, Tag', A.filtern(l, { uv: '18:00', ub: '18:30' }).length === 1 && A.filtern(l, { gruppe: 'Pfand' }).length === 1 && A.filtern(l, { dauer: '1000' }).length === 1 && A.filtern(l, { ursache: 'last' }).length === 1 && A.filtern(l, { von: '2026-12-13' }).length === 0);
    p('Ohne Statistik: Buchungen und WLAN unbekannt (null), nicht 0', l[0].buch === null && l[0].antwort === null);
    p('Leere Auswahl wirft nicht', A.auswerten([]).laengster === null);
  }

  // ---------- 4. Browser ----------
  let pw = null; try { pw = require('playwright'); } catch (e) { console.log('Hinweis: Playwright fehlt – Browser-Teil übersprungen'); }
  if (pw && db) {
    const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
    let bildPause = 0;
    const srv = http.createServer((q, r) => { const f = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } const t = T[path.extname(f)] || 'application/octet-stream'; setTimeout(() => { r.writeHead(200, { 'Content-Type': t }); r.end(d); }, /^image\/(webp|png|jpeg)/.test(t) ? bildPause : 0); }); });
    await new Promise((r) => srv.listen(0, r)); const B = `http://127.0.0.1:${srv.address().port}`;
    const st = new KassenStatistik(require(path.join(DIENST, 'db.js')).openManagerDb(':memory:'));
    const b = await pw.chromium.launch();
    try {
      const ctx = await b.newContext({ viewport: { width: 1180, height: 820 }, serviceWorkers: 'block', hasTouch: true });
      const s = await ctx.newPage(), js = []; s.on('pageerror', (e) => js.push(e.message));
      await s.route((u) => u.port !== String(srv.address().port), (r) => r.abort());
      await s.addInitScript(() => localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })));
      await s.goto(`${B}/pos/index.html`); await s.waitForFunction(() => document.querySelectorAll('#categories button[data-cat]').length > 2, null, { timeout: 30000 }); await s.waitForTimeout(1500);
      const wechsle = (n) => s.evaluate(async (i) => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); const k = [...document.querySelectorAll('#categories button[data-cat]')].filter((x) => !x.classList.contains('active'))[i]; const cat = k.dataset.cat; k.click(); return cat; }, n);
      const wechselStart = Date.now(); bildPause = 1300; const g1 = await wechsle(0); await s.waitForTimeout(2200); const namen = [g1];
      for (let i = 1; i < 4; i++) { namen.push(await wechsle(i)); await s.waitForTimeout(2200); }
      const t = await s.evaluate(() => window.KCHaengerMessung.nimm());
      p('Kasse: vier Wechsel einzeln gemessen, Namen stimmen, g stimmt überein', t.g === 4 && t.w && J(t.w.l.map((x) => x[1])) === J(namen), J([t, namen]));
      p('Kasse: spät geladene Bilder werden jetzt erfasst (über 1 s), gMax sieht sie weiterhin nicht', t.w.l.some((x) => x[6] >= 1000) && t.gMax < 1000, J(t));
      p('Kasse: keine Skriptfehler', !js.filter((x) => !/fetch|net::|WebSocket/i.test(x)).length, js.join(' | ')); await ctx.close(); bildPause = 0;
      t.w.l.forEach((x) => { x[7] = ''; }); // der Test tippt kurz nach dem Laden – hier geht es um Bilder und WLAN
      // KC-TEST-FENSTERGRENZE (02.01.2027): Die Statistik zählt in 5-Minuten-Abschnitten. Lag die Grenze zwischen Wechsel und Meldung (08:24:5x /
      // 08:25), fehlte dem Abschnitt des Wechsels die WLAN-Zeit und der Test war rot. Im Betrieb meldet sich die Kasse laufend – hier auch.
      st.ereignis('heartbeat', 'KASSE-01', { queueDepth: 3, antwortMs: 1800 }, wechselStart);
      st.ereignis('heartbeat', 'KASSE-01', { queueDepth: 3, antwortMs: 1800, tempo: t }, Date.now()); st.tick(Date.now(), { erzwingen: true });
      const c2 = await b.newContext({ viewport: { width: 1360, height: 900 }, serviceWorkers: 'block' }), m = await c2.newPage(), jm = []; m.on('pageerror', (e) => jm.push(e.message)); m.on('dialog', (d) => d.dismiss());
      let art = 'gut'; const abrufe = [];
      await m.routeWebSocket(/.*/, (ws) => ws.close());
      await m.route((u) => u.port !== String(srv.address().port), (r) => {
        const u = new URL(r.request().url()); if (u.port === '47392' && /^\/kassen-/.test(u.pathname)) abrufe.push(u.pathname);
        const o = { headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json' };
        if (u.port !== '47392' || art === 'weg') return r.abort();
        if (u.pathname === '/kassen-wechsel') return art === 'alt' ? r.fulfill({ ...o, status: 404, body: '{}' }) : r.fulfill({ ...o, body: J(st.lesenWechsel({ seit: u.searchParams.get('seit') })) });
        if (u.pathname === '/kassen-statistik') return r.fulfill({ ...o, body: J(st.lesen({ seit: u.searchParams.get('seit') })) });
        return r.abort();
      });
      const oeffne = async () => { await m.goto(`${B}/pc-manager/index.html`); await m.waitForSelector('[data-kc-dashboard="wechsel"]', { state: 'attached', timeout: 30000 }); };
      await oeffne();
      p('PC-Manager: alte Register sind alle noch da, neues steht daneben', J(await m.$$eval('.kc-dashboard-tabs button', (k) => k.map((x) => x.dataset.kcDashboard).sort())) === J(['analysis', 'inventory', 'overview', 'verkaufstafel', 'wechsel']));
      p('PC-Manager: solange das Register zu ist, wird nichts abgefragt', !abrufe.includes('/kassen-wechsel'));
      const druck = (w) => m.evaluate((x) => document.querySelector(`#kcWechselAnalyse ${x}`).click(), w); // am Anmeldefenster vorbei
      const klick = (w) => m.evaluate((x) => document.querySelector(`[data-kc-dashboard="${x}"]`).click(), w);
      await klick('wechsel'); await m.waitForFunction(() => document.querySelectorAll('#kcWechselAnalyse circle').length === 4, null, { timeout: 8000 }).catch(() => {});
      const les = () => m.evaluate(() => { const f = document.querySelector('#kcWechselAnalyse'), q = (n) => f.querySelector(`[data-wa="${n}"]`); return { punkte: f.querySelectorAll('circle').length, zeilen: q('zeilen').children.length, fazit: q('fazit').textContent, stand: q('stand').textContent, gruende: q('gruende').textContent, offen: getComputedStyle(f).display !== 'none', andere: document.querySelectorAll('.kc-dashboard-page.active').length }; });
      let e = await les();
      p('PC-Manager: vier Punkte, vier Zeilen, nur dieses Register offen', e.punkte === 4 && e.zeilen === 4 && e.offen && e.andere === 1, J(e));
      p('PC-Manager: Ursache „Bilder kamen spät, WLAN war langsam“', /WLAN war langsam/.test(e.gruende) && /WLAN war langsam/.test(e.fazit), J(e));
      await m.selectOption('[data-wa="dauer"]', '1000'); const lang = await les(); await m.fill('[data-wa="von"]', '2020-01-01'); await m.fill('[data-wa="bis"]', '2020-01-02'); const leer = await les(); await druck('[data-wa="reset"]');
      p('PC-Manager: Filter Dauer wirkt auf Grafik und Tabelle', lang.punkte < 4 && lang.punkte === lang.zeilen && lang.punkte > 0, J(lang));
      p('PC-Manager: leere Auswahl heißt „Keine Werte“, nicht „alles gut“', /Keine Werte/.test(leer.fazit) && !/🟢/.test(leer.fazit), leer.fazit);
      await druck('[data-s="dauer"]'); const d = await m.$$eval('#kcWechselAnalyse tbody tr td:nth-child(5)', (z) => z.map((x) => x.textContent));
      p('PC-Manager: Sortieren nach Dauer, längster oben', /⚠️|❌/.test(d[0]) && !/⚠️|❌/.test(d[3]) && (await les()).zeilen === 4, J(d));
      if (process.env.BILD) { await m.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close())); await m.waitForTimeout(400); await m.locator('#kcWechselAnalyse').screenshot({ path: process.env.BILD }); }
      art = 'weg'; await druck('[data-wa="neu"]'); await m.waitForTimeout(500); e = await les();
      p('PC-Manager: Mini-PC weg -> Werte bleiben, VERALTET und Grund stehen da', e.punkte === 4 && /VERALTET/.test(e.stand) && /nicht erreichbar/.test(e.stand), J(e));
      await klick('overview'); p('PC-Manager: Übersicht öffnet weiter', await m.evaluate(() => document.querySelector('[data-kc-dashboard-page="overview"]').classList.contains('active') && !document.querySelector('#kcWechselAnalyse').classList.contains('active')));
      art = 'alt'; await oeffne(); await klick('wechsel'); await m.waitForTimeout(900); e = await les();
      p('PC-Manager: älteres Mini-PC-Programm -> Höchstwerte je 5 Min. und Hinweis', e.punkte === 1 && /noch zu alt/.test(e.stand) && /nur den längsten Wechsel je 5 Minuten/.test(e.fazit), J(e));
      p('PC-Manager: keine Skriptfehler durch das Register', !jm.filter((x) => /wechsel|kc-wa/i.test(x)).length, jm.join(' | '));
    } finally { await b.close(); srv.close(); }
  }
  console.log(rot ? `${rot} Prüfung(en) rot` : 'Wechsel-Analyse: alle Prüfungen grün'); process.exit(rot ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
