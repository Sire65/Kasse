'use strict';
// KC-KASSE-WECHSEL-MESSUNG (15.12.2026, Wunsch Hansi: Mitglieder sagten, der Wechsel der Warengruppe habe manchmal länger
// gedauert – „bau die Messung für den Warengruppen-Wechsel ein“). Baut auf KC-KASSE-HAENGER-MESSUNG auf (gleicher Weg).
//  1. Tablet: Antippen eines Gruppenknopfs bis neu gezeichnet = ein Wechsel (g, gMax); schon gewählte Gruppe, andere Knöpfe,
//     dunkler Bildschirm zählen nicht; nimm() gibt einmal heraus; Fehler brechen nichts.
//  2. Mini-PC: Summe je Fenster, alte Kasse ohne g bleibt „unbekannt“ (null, nie 0), Stand-Brücke bekommt die Felder.
//  3. Migration: zwei Spalten, nur kc_stand_statistik_melden ersetzt, Rechte wie vorher, coalesce.
//  4. Einbau: Kasse, Schulung, Rechner laden 1.2.0; app.js unverändert genutzt.
//  5. Echte Kasse im Browser: Gruppenknopf antippen -> gezählt, Dauer gemessen, Kasse wechselt wie bisher.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');
const W = path.join(__dirname, '..');
const DIENST = path.join(W, 'markt-kasse-suite/backend-source/manager-companion');
const lies = (p) => fs.readFileSync(path.join(W, p), 'utf8');
let rot = 0;
const p = (name, ok, info) => { if (!ok) rot++; console.log(`${ok ? 'OK    ' : 'FEHLER'}  ${name}${info ? ' - ' + info : ''}`); };

function tablet(opt = {}) {
  let uhr = 1000;
  const lauscher = {}, bilder = [], spaeter = [];
  const document = { hidden: false, body: { classList: { contains: () => false } },
    addEventListener: (n, f, einfang) => { (lauscher[n] = lauscher[n] || []).push({ f, einfang }); } };
  const w = {
    document, performance: { now: () => uhr },
    setInterval: () => 1, setTimeout: (fn) => { spaeter.push(fn); return spaeter.length; },
    addEventListener() {}, MutationObserver: function () { this.observe = () => {}; },
  };
  if (!opt.ohneBild) w.requestAnimationFrame = (fn) => { bilder.push(fn); return bilder.length; };
  w.window = w;
  vm.runInContext(lies('pos/kc-haenger-messung.js'), vm.createContext(w), { filename: 'kc-haenger-messung.js' });
  const leiste = { id: 'categories' };
  const knopf = (aktiv) => ({ tagName: 'BUTTON', parentNode: leiste, classList: { contains: (k) => k === 'active' && !!aktiv } });
  // Antippen: Klick-Lauscher, dann „Arbeit“ der Kasse (dauer ms), dann Bildaufbau und der Schritt danach.
  const tippe = (ziel, dauer, extra = {}) => {
    const e = Object.assign({ target: ziel, timeStamp: uhr }, extra);
    (lauscher.click || []).forEach((l) => l.f(e));
    uhr += dauer;
    bilder.splice(0).forEach((f) => f());
    spaeter.splice(0).forEach((f) => f());
  };
  return { w, document, lauscher, knopf, leiste, tippe, vor: (ms) => { uhr += ms; } };
}

(async () => {
  // ---------- 1. Tablet ----------
  {
    const t = tablet();
    const M = t.w.KCHaengerMessung;
    p('Tablet: Fassung 1.2.0, hört nur zu (Klick: Anfang in der Einfangphase, 1.2.0 auch am Ende)', M && M.version === '1.2.0' && (t.lauscher.click || []).length === 2 && t.lauscher.click[0].einfang === true && t.lauscher.click[1].einfang === false);
    let r = M.nimm();
    p('Tablet: ohne Wechsel -> 0 Wechsel (gemessen, nicht unbekannt)', r && r.g === 0 && r.gMax === null, JSON.stringify(r));
    t.tippe(t.knopf(false), 120); t.tippe(t.knopf(false), 1850); t.tippe(t.knopf(false), 60);
    r = M.nimm();
    p('Tablet: drei Wechsel gezählt, längster 1850 ms', r && r.g === 3 && r.gMax === 1850, JSON.stringify(r));
    p('Tablet: Hänger und Bons bleiben daneben unverändert im Ergebnis', r && r.h === 0 && r.hMax === null && r.b === 0 && r.bMax === null);
    r = M.nimm();
    p('Tablet: nimm() gibt jede Messung nur einmal heraus', r && r.g === 0 && r.gMax === null, JSON.stringify(r));
    const symbol = { tagName: 'SPAN', parentNode: t.knopf(false) };
    t.tippe(symbol, 200);
    p('Tablet: Symbol im Gruppenknopf getroffen -> zählt', M.nimm().g === 1);
    t.tippe(t.knopf(true), 200);
    p('Tablet: schon gewählte Gruppe angetippt -> kein Wechsel', M.nimm().g === 0);
    t.tippe({ tagName: 'BUTTON', parentNode: { id: 'productGrid' } }, 200); t.tippe({ tagName: 'DIV', parentNode: null }, 200); t.tippe(null, 200);
    p('Tablet: andere Knöpfe / Flächen zählen nicht', M.nimm().g === 0);
    t.document.hidden = true; t.tippe(t.knopf(false), 200); t.document.hidden = false;
    p('Tablet: dunkler Bildschirm -> nicht gemessen', M.nimm().g === 0);
    t.tippe(t.knopf(false), 300000);
    p('Tablet: unsinnige Dauer (über 2 Min.) wird verworfen', M.nimm().g === 0);
    t.vor(400); t.tippe(t.knopf(false), 100, { timeStamp: t.w.performance.now() - 400 });
    r = M.nimm();
    p('Tablet: Wartezeit vor der Bearbeitung zählt mit (Zeitpunkt des Antippens)', r.g === 1 && r.gMax === 500, JSON.stringify(r));
    t.tippe(t.knopf(false), 100, { timeStamp: 1765800000000 });
    r = M.nimm();
    p('Tablet: Zeitpunkt auf fremder Uhr -> ab Bearbeitung gemessen (nie negativ/unsinnig)', r.g === 1 && r.gMax === 100, JSON.stringify(r));
    const alt = tablet({ ohneBild: true });
    alt.tippe(alt.knopf(false), 250);
    r = alt.w.KCHaengerMessung.nimm();
    p('Tablet: Browser ohne requestAnimationFrame misst trotzdem', r.g === 1 && r.gMax === 250, JSON.stringify(r));
    const wirft = tablet();
    let geworfen = null;
    try { wirft.tippe({ get tagName() { throw new Error('kaputt'); } }, 10); } catch (e) { geworfen = e; }
    p('Tablet: Fehler in der Messung bricht den Klick nicht ab', geworfen === null && wirft.w.KCHaengerMessung.nimm().g === 0);
    const src = lies('pos/kc-haenger-messung.js').replace(/\/\/.*$/gm, '');
    p('Tablet: nur Technik (ab 1.2.0 mit Name der Warengruppe) – keine Beträge, Bons, Artikel, Namen', !/state\.|cart|operator|betrag|amount|items|dataset|textContent|innerText|\.title/i.test(src));
    p('Tablet: Klick wird nur beobachtet (kein preventDefault / stopPropagation)', !/preventDefault|stopPropagation|stopImmediatePropagation/.test(src));
    p('Tablet: alter Browser – kein ?. / ?? / => / let/const im Ablauf', !/\?\.|\?\?|=>|\blet\b|\bconst\b/.test(src));
  }

  // ---------- 2. Mini-PC ----------
  let openManagerDb = null, KassenStatistik = null, gueltigesTempo = null;
  try {
    ({ openManagerDb } = require(path.join(DIENST, 'db.js')));
    ({ KassenStatistik, gueltigesTempo } = require(path.join(DIENST, 'kassen-statistik.js')));
  } catch (e) { console.log('Hinweis: node:sqlite nicht verfügbar – nur Quelltext geprüft (' + e.message + ')'); }
  if (gueltigesTempo) {
    const alt = gueltigesTempo({ h: 1, hMax: 1500, b: 2, bMax: 300 });
    p('Mini-PC: Kasse mit älterer Messung (ohne g) bleibt gültig, Wechsel „unbekannt“', alt && alt.h === 1 && alt.g === null && alt.gMax === null, JSON.stringify(alt));
    const neu = gueltigesTempo({ h: 0, hMax: null, b: 0, bMax: null, g: 4, gMax: 700 });
    p('Mini-PC: g / gMax übernommen', neu && neu.g === 4 && neu.gMax === 700, JSON.stringify(neu));
    const zuLang = gueltigesTempo({ h: 0, b: 0, g: 2, gMax: 999999 }), unsinn = gueltigesTempo({ h: 0, b: 0, g: -3, gMax: 50 });
    p('Mini-PC: unsinnige Wechsel-Werte werden zu „unbekannt“', zuLang && zuLang.g === 2 && zuLang.gMax === null && unsinn && unsinn.g === null && unsinn.gMax === null, JSON.stringify([zuLang, unsinn]));
  }
  if (openManagerDb) {
    const db = openManagerDb(':memory:');
    const T0 = Date.parse('2026-12-15T15:00:00Z');
    const s = (sek) => T0 + sek * 1000;
    const st = new KassenStatistik(db, { jetzt: () => T0 });
    st.ereignis('heartbeat', 'KASSE-01', { antwortMs: 90, tempo: { h: 0, hMax: null, b: 1, bMax: 300, g: 2, gMax: 180 } }, s(0));
    st.ereignis('heartbeat', 'KASSE-01', { antwortMs: 95, tempo: { h: 1, hMax: 1400, b: 0, bMax: null, g: 3, gMax: 2100 } }, s(20));
    st.ereignis('heartbeat', 'KASSE-01', { antwortMs: 80, tempo: { h: 0, hMax: null, b: 0, bMax: null, g: 0, gMax: null } }, s(40));
    st.ereignis('heartbeat', 'KASSE-02', { antwortMs: 100, tempo: { h: 2, hMax: 1200, b: 1, bMax: 250 } }, s(10)); // Kasse mit Messung 1.0.0
    st.ereignis('heartbeat', 'KASSE-03', { antwortMs: 100 }, s(10));                                             // Kasse ganz ohne Messung
    st.ereignis('heartbeat', 'KASSE-04', { antwortMs: 100, tempo: { h: 0, hMax: null, b: 0, bMax: null, g: 0, gMax: null } }, s(10));
    st.tick(s(60), { erzwingen: true });
    const z = (k) => db.prepare('SELECT * FROM kassen_statistik_fenster WHERE register_id=? AND fenster_start=?').get(k, new Date(T0).toISOString());
    const a = z('KASSE-01'), b = z('KASSE-02'), c = z('KASSE-03'), d = z('KASSE-04');
    p('Mini-PC: Kasse 1 – 5 Wechsel, längster 2100 ms', a && a.wechsel_anzahl === 5 && a.wechsel_ms_max === 2100, JSON.stringify(a));
    p('Mini-PC: Hänger und Bons daneben wie bisher', a && a.haenger_anzahl === 1 && a.haenger_ms_max === 1400 && a.speichern_anzahl === 1 && a.speichern_ms_max === 300 && a.lebenszeichen === 3);
    p('Mini-PC: Kasse mit älterer Messung – Hänger da, Wechsel „unbekannt“ (null, nie 0)', b && b.haenger_anzahl === 2 && b.wechsel_anzahl === null && b.wechsel_ms_max === null, JSON.stringify(b));
    p('Mini-PC: Kasse ohne Messung bleibt ganz „unbekannt“', c && c.haenger_anzahl === null && c.wechsel_anzahl === null, JSON.stringify(c));
    p('Mini-PC: gemessen und kein Wechsel -> 0 (nicht unbekannt), längster leer', d && d.wechsel_anzahl === 0 && d.wechsel_ms_max === null, JSON.stringify(d));
    const st2 = new KassenStatistik(db, { jetzt: () => s(70) }); // Neustart mitten im Fenster
    st2.ereignis('heartbeat', 'KASSE-01', { antwortMs: 70 }, s(70));
    st2.tick(s(80), { erzwingen: true });
    const a2 = z('KASSE-01');
    p('Mini-PC: Neustart ohne neue Messung überschreibt die Werte nicht mit null', a2 && a2.wechsel_anzahl === 5 && a2.wechsel_ms_max === 2100, JSON.stringify(a2));
    const f = st.lesen({}).fenster.find((x) => x.kasse === 'KASSE-01');
    p('Mini-PC: Stand-Brücke bekommt wechselAnzahl und wechselMaxMs (und die bisherigen Felder)', f && f.wechselAnzahl === 5 && f.wechselMaxMs === 2100 && f.haengerAnzahl === 1 && f.speichernAnzahl === 1, JSON.stringify(f));
    const spalten = db.prepare("SELECT name FROM pragma_table_info('kassen_statistik_fenster')").all().map((r) => r.name).join(',');
    p('Mini-PC: nur technische Spalten (keine Gruppe, kein Name, Betrag, Bon)', !/operator|name|betrag|bon|amount|gruppe|categor/i.test(spalten.replace('register_id', '')), spalten);
    // Ältere Datenbank, die schon die vier Hänger-Spalten hat: die zwei neuen kommen beim ersten Gebrauch dazu.
    const db2 = openManagerDb(':memory:');
    for (const sp of ['haenger_anzahl', 'haenger_ms_max', 'speichern_anzahl', 'speichern_ms_max']) db2.exec(`ALTER TABLE kassen_statistik_fenster ADD COLUMN ${sp} INTEGER`);
    const st3 = new KassenStatistik(db2, { jetzt: () => T0 });
    st3.ereignis('heartbeat', 'KASSE-01', { tempo: { h: 0, hMax: null, b: 0, bMax: null, g: 1, gMax: 90 } }, s(0));
    st3.tick(s(60), { erzwingen: true });
    const e = db2.prepare('SELECT * FROM kassen_statistik_fenster WHERE register_id=?').get('KASSE-01');
    p('Mini-PC: bestehende Datenbank bekommt die zwei Spalten beim ersten Gebrauch', e && e.wechsel_anzahl === 1 && e.wechsel_ms_max === 90, JSON.stringify(e));
  }

  // ---------- 3. Migration ----------
  {
    const sql = lies('supabase/migrations/20261215_kc_kassen_statistik_wechsel.sql'), vorher = lies('supabase/migrations/20261213_kc_kassen_statistik_tempo.sql');
    p('Migration: zwei Spalten, nullable, ohne Standardwert, Prüfregel >= 0', ['wechsel_anzahl', 'wechsel_ms_max'].every((sp) => new RegExp(`add column if not exists ${sp} integer;`).test(sql)) && !/default/i.test(sql.split('create or replace')[0]) && /kc_kassen_statistik_fenster_wechsel_check/.test(sql));
    p('Migration: nur kc_stand_statistik_melden ersetzt, Prüfung des Stand-Geheimnisses bleibt', (sql.match(/create or replace function/g) || []).length === 1 && /v := public\.kc_stand__pruefe\(p_stand, p_geheimnis\)/.test(sql) && /security definer set search_path = ''/.test(sql));
    p('Migration: Rechte wie vorher (revoke public, execute für anon/authenticated/service_role)', /revoke all on function public\.kc_stand_statistik_melden\(uuid, text, jsonb, jsonb\) from public;/.test(sql) && /grant execute on function public\.kc_stand_statistik_melden\(uuid, text, jsonb, jsonb\) to anon, authenticated, service_role;/.test(sql));
    p('Migration: Fenster ohne Messwerte überschreibt nichts mit null (coalesce)', /wechsel_anzahl = coalesce\(excluded\.wechsel_anzahl, z\.wechsel_anzahl\)/.test(sql) && /wechsel_ms_max = coalesce\(excluded\.wechsel_ms_max, z\.wechsel_ms_max\)/.test(sql));
    p('Migration: Hänger, Bons, Buchungen und alle bisherigen Felder weiter übernommen', /haenger_anzahl = coalesce\(excluded\.haenger_anzahl, z\.haenger_anzahl\)/.test(sql) && /speichern_ms_max = coalesce\(excluded\.speichern_ms_max, z\.speichern_ms_max\)/.test(sql) && /buchungen = excluded\.buchungen/.test(sql) && /delete from public\.kc_kassen_statistik_fenster where stand_id = v\.id and fenster_start < now\(\) - interval '90 days'/.test(sql));
    // Die Funktion ist die vom 13.12. plus genau die Wechsel-Zeilen: ohne diese Zeilen muss sie wörtlich gleich sein.
    const rumpf = (t) => t.slice(t.indexOf('create or replace function'), t.indexOf('-- Rückweg:'));
    const ohneWechsel = rumpf(sql).replace(', wechsel_anzahl, wechsel_ms_max)\n', ')\n')
      .replace(/,\n\s*case when jsonb_typeof\(k->'wechselAnzahl'\)[^\n]*\n\s*case when jsonb_typeof\(k->'wechselMaxMs'\)[^\n]*end\)/, ')')
      .replace(/,\n\s*wechsel_anzahl = coalesce[^\n]*;/, ';');
    p('Migration: sonst wörtlich die Funktion vom 13.12. (nichts nebenbei geändert)', ohneWechsel === rumpf(vorher));
    p('Migration: kein Abschalten von RLS, keine neue Tabelle, keine Rechteänderung an Tabellen', !/disable row level security|create table|grant .* on table|drop /i.test(sql.split('-- Rückweg:')[0]));
  }

  // ---------- 4. Einbau ----------
  for (const d of ['pos', 'schulung/pos']) {
    const html = lies(d + '/index.html'), sw = lies(d + '/service-worker.js');
    p(`${d}: Seite und Zwischenspeicher laden kc-haenger-messung.js 1.2.0 (atomar, kein 1.0.0 mehr)`, html.includes('kc-haenger-messung.js?build=1.2.0') && sw.includes('"./kc-haenger-messung.js?build=1.2.0"') && !html.includes('kc-haenger-messung.js?build=1.0.0') && !sw.includes('kc-haenger-messung.js?build=1.0.0'));
    p(`${d}: app.js – Gruppenknöpfe liegen direkt in #categories, gewählte Gruppe trägt „active“`, /el\("categories"\)\.innerHTML=categories\(\)\.map/.test(lies(d + '/app.js')) && /<button class="\$\{c===state\.activeCategory\?"active":""\}" data-cat=/.test(lies(d + '/app.js')));
  }
  p('Schulung: identische Fassung', lies('pos/kc-haenger-messung.js') === lies('schulung/pos/kc-haenger-messung.js'));
  p('Rechner neu gebaut (1.2.0)', lies('rechner/index.html').includes('kc-haenger-messung.js?build=1.2.0') && lies('rechner/service-worker.js').includes('kc-haenger-messung.js?build=1.2.0'));
  p('Lebenszeichen reicht die Zahlen unverändert durch (kein Umbau am Sender nötig)', /tempo: nimmTempo\(\)/.test(lies('pos/kc-sync-live-event.js')) && /KCHaengerMessung\?\.nimm\?\.\(\) \|\| undefined/.test(lies('pos/kc-sync-live-event.js')));

  // ---------- 5. Echte Kasse im Browser ----------
  let pw = null;
  try { pw = require('playwright'); } catch (e) { console.log('Hinweis: playwright nicht verfügbar – Browser-Teil übersprungen (' + e.message + ')'); }
  if (pw) {
    const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
    const srv = http.createServer((q, r) => { const f = path.join(W, decodeURIComponent(q.url.split('?')[0]).replace(/^\/Kasse/, '')); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
    const PORT = Number(process.env.P || 8987);
    await new Promise((r) => srv.listen(PORT, r));
    const b = await pw.chromium.launch();
    try {
      for (const seite of ['pos', 'schulung/pos']) for (const touch of [true, false]) {
        const wie = `${seite} ${touch ? 'Finger' : 'Maus'}`;
        const ctx = await b.newContext({ viewport: { width: 1180, height: 820 }, serviceWorkers: 'block', hasTouch: touch });
        const s = await ctx.newPage(); const js = []; s.on('pageerror', (e) => js.push(e.message));
        await s.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
        await s.goto(`http://127.0.0.1:${PORT}/Kasse/${seite}/index.html`); await s.waitForTimeout(3500);
        await s.evaluate(() => { const g = document.getElementById('fullscreenGate'); if (g) g.hidden = true; document.querySelectorAll('dialog[open]').forEach((d) => d.close());
          [...document.querySelectorAll('body *')].filter((e) => /Startklar-Prüfung öffnen/.test(e.textContent) && getComputedStyle(e).position === 'fixed').forEach((e) => { e.style.display = 'none'; }); });
        const mitte = (auswahl) => s.evaluate((a) => { const k = [...document.querySelectorAll('#categories button[data-cat]')].filter((x) => (a === 'aktiv') === x.classList.contains('active'))[a === 'aktiv' ? 0 : 0];
          if (!k) return null; k.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const r = k.getBoundingClientRect(); return { cat: k.dataset.cat, x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, auswahl);
        const tippen = (t) => (touch ? s.touchscreen.tap(t.x, t.y) : s.mouse.click(t.x, t.y));
        const werte = () => s.evaluate(() => { const w = window.KCHaengerMessung._werte(); return { g: w.g, gMax: w.gMax }; });
        const aktiv = () => s.evaluate(() => document.querySelector('#categories button.active')?.dataset.cat || null);
        p(`${wie}: Messung 1.2.0 geladen`, await s.evaluate(() => window.KCHaengerMessung?.version) === '1.2.0');
        const vorher = await werte();
        const ziel = await mitte('andere');
        if (!ziel) { p(`${wie}: zweite Warengruppe vorhanden`, false); await ctx.close(); continue; }
        await tippen(ziel); await s.waitForTimeout(400);
        const nach1 = await werte();
        p(`${wie}: Kasse wechselt wie bisher zur angetippten Gruppe`, await aktiv() === ziel.cat, `${ziel.cat} / ${await aktiv()}`);
        p(`${wie}: ein Wechsel gezählt, Dauer gemessen (0–5000 ms)`, nach1.g === vorher.g + 1 && nach1.gMax >= 0 && nach1.gMax < 5000, JSON.stringify(nach1));
        const gleich = await mitte('aktiv');
        await tippen(gleich); await s.waitForTimeout(300);
        p(`${wie}: gewählte Gruppe noch einmal angetippt -> nicht gezählt`, (await werte()).g === nach1.g);
        const kachel = await s.evaluate(() => { const k = document.querySelector('#productGrid .product-tile'); if (!k) return null; const r = k.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
        if (kachel) { await tippen(kachel); await s.waitForTimeout(300); p(`${wie}: Artikel antippen ist kein Wechsel`, (await werte()).g === nach1.g); }
        const ziel2 = await mitte('andere');
        await tippen(ziel2); await s.waitForTimeout(400);
        const heraus = await s.evaluate(() => window.KCHaengerMessung.nimm());
        p(`${wie}: zweiter Wechsel gezählt; nimm() liefert g und gMax fürs Lebenszeichen`, heraus && heraus.g === nach1.g + 1 && typeof heraus.gMax === 'number' && typeof heraus.h === 'number' && typeof heraus.b === 'number', JSON.stringify(heraus));
        p(`${wie}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | '));
        await ctx.close();
      }
    } finally { await b.close(); srv.close(); }
  }

  console.log(rot ? `${rot} Prüfung(en) rot` : 'Wechsel-Messung: alle Prüfungen grün');
  process.exit(rot ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
