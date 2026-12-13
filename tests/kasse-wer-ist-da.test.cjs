/* „🧑‍🍳 Wer ist da?“ im Dienstplan-Fenster der Kasse (07.12.2026, Betreiber: „unter Dienstplan als eigener Button, für alle“).
   1. Rechenteil mit Beispieldaten: Kürzel ↔ Stempel, Lämpchen 50 %/20 %, komplett rot über der Zeit, „nur Plan“ nie grün, Gehen fehlt (Kommen von gestern),
      Ankunfts-Balken, Ablöse/Lücke, Bereitschaft zählt nicht, stornierte Stempel zählen nicht.
   2. Echte Kasse im Browser (Kasse und Schulung): 🧑‍🍳-Knopf im Dienstplan-Fenster öffnet die Tafel, Daten kommen vom (nachgebildeten) Companion,
      ohne Companion steht „nur Stempel dieser Kasse“. Keine echten Daten, kein Netz nach draußen. */
const fs = require('fs'), path = require('path'), vm = require('vm'), http = require('http');
const W = path.join(__dirname, '..');
let f = 0; const pr = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const quelle = fs.readFileSync(path.join(W, 'pos/kc-wer-ist-da.js'), 'utf8');
pr('Kasse und Schulung haben dieselbe Tafel', quelle === fs.readFileSync(path.join(W, 'schulung/pos/kc-wer-ist-da.js'), 'utf8') &&
  fs.readFileSync(path.join(W, 'pos/kc-wer-ist-da.css'), 'utf8') === fs.readFileSync(path.join(W, 'schulung/pos/kc-wer-ist-da.css'), 'utf8'));
pr('alte Tablets: kein .at(), kein flex-gap, kein inset', !/\.at\(/.test(quelle) && !/(^|[;{\s])gap\s*:/.test(fs.readFileSync(path.join(W, 'pos/kc-wer-ist-da.css'), 'utf8')) && !/inset\s*:/.test(fs.readFileSync(path.join(W, 'pos/kc-wer-ist-da.css'), 'utf8')));
pr('kein eigener Abruf (nur Daten von Ampel und Dienstplan)', !/fetch\(|XMLHttpRequest|WebSocket/.test(quelle));

// ---------- 1. Rechenteil ----------
const win = {}; const ctx = { window: win, document: { readyState: 'complete', getElementById: () => null, addEventListener() {} }, Date, Math, Map, Set, String, Number, JSON, isFinite, setInterval: () => 0, clearInterval() {} };
win.addEventListener = () => {}; vm.createContext(ctx); vm.runInContext(quelle, ctx);
const I = win.KCWerIstDa._intern;
const zwei = (n) => String(n).padStart(2, '0');
const T = new Date(2026, 11, 12, 13, 30).getTime(), H = 3600000, M = 60000; // Sa 12.12. 13:30 Ortszeit
const tag = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`; };
const hm = (ms) => { const d = new Date(ms); return `${zwei(d.getHours())}:${zwei(d.getMinutes())}`; };
const schicht = (wer, vonStd, bisStd, area = 'Theke') => ({ pseudonym: wer, date: tag(T + vonStd * H), start: hm(T + vonStd * H), end: hm(T + bisStd * H), area });
let nr = 0; const st = (pid, kind, std, extra = {}) => ({ id: 'e' + (++nr), personId: pid, kind, effectiveAt: new Date(T + std * H).toISOString(), source: 'qr', ...extra });
const personen = [{ id: 'team', name: 'Team' }, { id: 'kc-0001', name: 'Maja' }, { id: 'kc-0002', name: 'Heidi' }, { id: 'kc-0003', name: 'Thomas' }, { id: 'kc-0004', name: 'Paul' }, { id: 'kc-0005', name: 'Sabine' }, { id: 'kc-0006', name: 'Grill-Gerd' }];
const schichten = [schicht('Maja', -0.5, 3.5), schicht('Heidi', -2, 0.25, 'Grill'), schicht('Paul', -0.75, 3), schicht('Sabine', 0.5, 4, 'Grill'), schicht('Grill-Gerd', -3, -0.5, 'Grill'), schicht('Hans', 0, 2, 'Bereitschaft')];
const ereignisse = [st('kc-0001', 'in', -0.5), st('kc-0002', 'in', -2.1, { source: 'manager' }), st('kc-0003', 'in', -26.5), st('kc-0006', 'in', -3), st('kc-0004', 'in', -0.6, { voidedAt: '2026-12-12T12:00:00Z' })];
const zeilen = I.zeilenBauen(schichten, ereignisse, personen, T), wer = (n) => zeilen.find((z) => z.name === n), o = (n, t = T) => I.einordnen(wer(n), t);
pr('Kürzel aus dem Plan und Stempel derselben Person landen in einer Zeile', wer('Maja').dienste.length === 1 && wer('Maja').stand.an === true);
pr('Bereitschaft ist kein Dienst am Stand', !wer('Hans'));
pr('Stechuhr, viel Zeit übrig → grün', o('Maja').art === 'anwesend' && o('Maja').led === 'gruen');
pr('Grenzen 50 % / 20 %', I.farbe(0.51) === 'gruen' && I.farbe(0.5) === 'gelb' && I.farbe(0.21) === 'gelb' && I.farbe(0.2) === 'rot' && I.farbton(1) === 120 && I.farbton(0.5) === 50 && I.farbton(0) === 0);
pr('kurz vor Ende → rot', o('Heidi').led === 'rot' && wer('Heidi').stand.quelle === 'manager');
pr('über der geplanten Zeit → komplett rot', o('Grill-Gerd').art === 'ueberzeit' && o('Grill-Gerd').led === 'rot' && o('Grill-Gerd').ueberMin === 30);
pr('Kommen von gestern ohne Gehen → „Gehen fehlt“, grau', o('Thomas').art === 'gehen_fehlt' && o('Thomas').led === 'grau');
pr('stornierter Stempel zählt nicht → nur Plan, grau, ab 15 Min. ❗', o('Paul').art === 'nur_plan' && o('Paul').led === 'grau' && o('Paul').warn === true);
pr('kommt: Ankunfts-Balken füllt sich in 2 Std.', o('Sabine').art === 'kommt' && Math.abs(o('Sabine').ankunft - 0.75) < 1e-9 && o('Sabine').inMin === 30);
const abl = I.abloeser(zeilen);
pr('Ablöse im selben Bereich', (abl(wer('Heidi'), o('Heidi').d) || {}).name === 'Sabine');
pr('Lücke ohne Nachfolger, nicht am Tagesende', (() => { const z2 = I.zeilenBauen([schicht('Maja', -1, 1), schicht('Paul', -1, 2.5, 'Küche')], [], personen, T); const a = I.abloeser(z2); return a(z2.find((z) => z.name === 'Maja'), z2.find((z) => z.name === 'Maja').dienste[0])?.luecke === true; })());
const h = I.html(zeilen, T, { lokal: false, stempelStand: T, planStand: 'heute' });
pr('Anzeige: Herkunft, Gehen fehlt, Abschnitte', h.includes('⏱️ Stechuhr') && h.includes('✍️ nachgetragen') && h.includes('🗓️ nur Plan') && h.includes('Gehen nicht gestempelt') && h.includes('⏳ Als Nächstes kommt') && h.includes('+30 Min. über der Zeit'));
pr('ohne Verbindung deutlich markiert', I.html(zeilen, T, { lokal: true }).includes('nur Stempel dieser Kasse'));
pr('nur-Plan-Balken grau gestrichelt', /\.wid-plan i\{background:repeating-linear-gradient\(90deg,#9e9e9e/.test(fs.readFileSync(path.join(W, 'pos/kc-wer-ist-da.css'), 'utf8')));

// ---------- statisch ----------
for (const base of ['pos', 'schulung/pos']) {
  const html = fs.readFileSync(path.join(W, base, 'index.html'), 'utf8'), sw = fs.readFileSync(path.join(W, base, 'service-worker.js'), 'utf8');
  const dlg = html.slice(html.indexOf('<dialog id="dienstplanDialog">'), html.indexOf('</dialog>', html.indexOf('<dialog id="dienstplanDialog">')));
  pr(`${base}: 🧑‍🍳-Knopf im Dienstplan-Fenster, eigenes Fenster`, dlg.includes('id="werIstDaBtn"') && html.includes('<dialog id="werIstDaDialog">'));
  pr(`${base}: geladen und offline gespeichert`, html.includes('kc-wer-ist-da.js?build=0.1.0') && sw.includes('"./kc-wer-ist-da.js?build=0.1.0"') && sw.includes('"./kc-wer-ist-da.css?build=0.1.0"') &&
    html.indexOf('kc-wer-ist-da.js') > html.indexOf('kc-dienstplan-kasse.js?build=0.5.0') && sw.includes('"./kc-dienstplan-kasse.js?build=0.5.0"') && sw.includes('"./kc-team-praesenz.js?build=0.1.2"'));
}

// ---------- 2. Browser ----------
(async () => {
  let pw; try { pw = require('playwright'); } catch (e) { console.log('  --    playwright fehlt – Browser-Teil übersprungen'); return ende(); }
  const T2 = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
  const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T2[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
  const PORT = Number(process.env.P || 8997); await new Promise((r) => s.listen(PORT, r));
  const OHNE_ECHTSERVER = ['--no-proxy-server', '--host-resolver-rules=MAP *.supabase.co 0.0.0.0, MAP *.supabase.com 0.0.0.0, MAP *.workers.dev 0.0.0.0, MAP speed.cloudflare.com 0.0.0.0, MAP api.github.com 0.0.0.0'];
  const b = await pw.chromium.launch({ args: OHNE_ECHTSERVER });
  // Feste Uhrzeit 12:00 heute (Seite und Test gleich): Plan und Stempel liegen rund um „jetzt“ – kurz nach Mitternacht fiel
  // „vor 1 Std. gekommen“ sonst auf den Vortag (CI-Lauf 00:22 → „Gehen fehlt“ statt „da“).
  const mittag = new Date(); mittag.setHours(12, 0, 0, 0);
  const jetzt = mittag.getTime(), heute = tag(jetzt), um = (std) => hm(jetzt + std * H);
  const plan = { schichten: [{ pseudonym: 'Maja', date: heute, start: um(-1), end: um(3), area: 'Theke' }, { pseudonym: 'Heidi', date: heute, start: um(-0.5), end: um(2), area: 'Grill' }], revision: 3 };
  const team = { ereignisse: [{ id: 'x1', personId: 'kc-0001', kind: 'in', effectiveAt: new Date(jetzt - H).toISOString(), source: 'qr' }] };
  try {
    for (const [seite, mitCompanion] of [['pos', true], ['pos', false], ['schulung/pos', false]]) {
      const c = await b.newContext({ viewport: { width: 1180, height: 820 }, serviceWorkers: 'block' });
      await c.clock.setFixedTime(jetzt);
      await c.route('**/*', (r) => { const u = r.request().url();
        if (mitCompanion && /\/kc-sync-dienstplan(\?|$)/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(plan) });
        if (mitCompanion && /\/kc-sync-team-status(\?|$)/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(team) });
        return u.startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort(); });
      await c.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message));
      await p.addInitScript(() => localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-03', pinLockEnabled: false })));
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
      await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(800);
      await p.evaluate(() => window.KCTeamPraesenz && window.KCTeamPraesenz.aktualisieren());
      await p.evaluate(() => window.KCDienstplanKasse.oeffnen()); await p.waitForTimeout(600);
      await p.click('#werIstDaBtn'); await p.waitForTimeout(400);
      const r = await p.evaluate(() => ({ offen: document.getElementById('werIstDaDialog').open, text: document.getElementById('werIstDaInhalt').innerText }));
      const name = `${seite}${mitCompanion ? ' mit Companion' : ' ohne Companion'}`;
      pr(`${name}: Knopf öffnet die Tafel ohne Fehler`, r.offen && !js.length, js.join(' | '));
      if (mitCompanion) pr(`${name}: Maja da (Stechuhr), Heidi nur Plan, Stempel aller Kassen`, /Maja/.test(r.text) && /Stechuhr/.test(r.text) && /Heidi/.test(r.text) && /nur Plan/.test(r.text) && /Stempel aller Kassen/.test(r.text), r.text.slice(0, 200));
      else pr(`${name}: ohne Verbindung deutlich markiert`, /nur Stempel dieser Kasse/.test(r.text), r.text.slice(0, 120));
      await p.click('#werIstDaGrossBtn'); pr(`${name}: ⛶ Groß schaltet um`, await p.evaluate(() => document.getElementById('werIstDaDialog').classList.contains('wid-gross')));
      await c.close();
    }
  } finally { await b.close(); s.close(); }
  ende();
})().catch((e) => { console.error(e); process.exit(1); });
function ende() { console.log(f ? `\n${f} FEHLER` : '\nAlle Prüfungen bestanden.'); process.exit(f ? 1 : 0); }
