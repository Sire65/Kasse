// Startet den PC-Manager für die Bildschirmfotos: lokaler Webserver + Browser, alles andere gesperrt.
//
// Regeln (siehe README.md):
//  - Es wird NIE ein echter Server angesprochen. Alles außer dem lokalen Webserver wird im Browser abgefangen.
//  - Der Dienst am Stand-PC (127.0.0.1:47392) und die Cloud werden im Browser mit erfundenen Beispieldaten beantwortet.
//  - Die Uhr steht fest auf dem 18.12.2026, 17:30 Uhr.
'use strict';
const path = require('path'), fs = require('fs'), http = require('http'), crypto = require('crypto');
const { chromium } = require('playwright');
const D = require('./beispieldaten.cjs');

const TYPEN = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };

function webserver() {
  const server = http.createServer((q, r) => {
    const u = q.url.split('?')[0];
    if (u.startsWith('/kc-kassen-start/')) {
      const j = (s, d) => { r.writeHead(s, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(d)); };
      if (u.endsWith('/modus')) return j(200, { modus: 'stand' });
      return j(503, { fehler: 'kassen_start_nicht_verbunden' });
    }
    let f = path.join(D.WURZEL, decodeURIComponent(u));
    if (!f.startsWith(D.WURZEL)) { r.writeHead(403); return r.end(); }
    try { if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); } catch (e) { /* 404 unten */ }
    fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPEN[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); });
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

// Elemente, die im Handbuch bewusst nicht vorkommen (Entscheidung des Auftraggebers), werden nur für die Aufnahme ausgeblendet.
const AUSBLENDEN = `
  .kc-nav-admin, .sidebar [data-view="admin-center"], .sidebar [data-view="emergency"] { display: none !important; }
  *, *::before, *::after { caret-color: transparent !important; }
`;

async function starte({ breite = 1360, hoehe = 860, entsperrt = true, angemeldet = true } = {}) {
  process.env.LANGUAGE = 'de'; process.env.LANG = 'de_DE.UTF-8';
  const server = await webserver();
  const basis = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: breite, height: hoehe }, deviceScaleFactor: 1.5, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  const stand = JSON.parse(fs.readFileSync(path.join(D.WURZEL, 'latest-release-manifest.json'), 'utf8')).stand || {};
  const daten = D.vorfuehrdaten();
  const gesperrt = new Set();
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
  const json = (route, d, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(d) });

  await ctx.routeWebSocket(/.*/, () => { /* Verbindung bleibt offen, es kommt nichts */ });
  await ctx.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === 'data:' || u.protocol === 'blob:') return route.continue();
    if (u.origin === basis) {
      // Die Ausweis-Liste des Programms wird durch erfundene Personen ersetzt.
      if (u.pathname.endsWith('/kc-mitgliedsdaten.js')) return route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body: 'window.KCMitgliedsdaten = ' + JSON.stringify(D.beispielPersonen()) + ';' });
      return route.continue();
    }
    if (u.hostname === '127.0.0.1' && u.port === '47392') {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': '*' } });
      const p = u.pathname;
      if (p === '/stand-geraete') return json(route, D.standGeraete(stand.kasseBuild || ''));
      if (p === '/kassen-verbindungen') return json(route, D.kassenVerbindungen(stand.kasseBuild || ''));
      if (p === '/live-event-log') return json(route, D.liveEreignisse());
      if (p === '/kassen-statistik') return json(route, D.kassenStatistik());
      if (p === '/verkaeufe-abholen') return json(route, { verkaeufe: daten.verkaeufe, anzahl: daten.verkaeufe.length, abgefragtUm: D.JETZT.toISOString() });
      if (p === '/gutscheine/liste') return json(route, D.gutscheine());
      if (p === '/kassenprotokoll/liste') return json(route, D.kassenprotokoll());
      if (p === '/sold-out-status-alle') return json(route, { ausverkauft: ['hering'] });
      if (p === '/zeiterfassung/liste') return json(route, { zeiten: [] });
      if (p === '/abschluesse/liste') return json(route, { abschluesse: [], vermerke: [] });
      if (p === '/master-data/push' || p === '/dienstplan/push') return json(route, { ok: true, kassen: 2 });
      gesperrt.add('Dienst ' + p);
      return json(route, { error: 'nicht_im_beispiel' }, 404);
    }
    if (angemeldet && /\.supabase\.co$/.test(u.hostname)) {
      // Cloud: wird nie erreicht. Der Browser bekommt leere Beispielantworten.
      if (/kc_manager_connection_probe/.test(u.pathname)) return json(route, [{ ok: true }]);
      if (/\/auth\/v1\/token/.test(u.pathname)) return json(route, { access_token: 'BEISPIEL', refresh_token: 'BEISPIEL', expires_in: 3600, expires_at: Math.floor(D.JETZT.getTime() / 1000) + 3600, user: { email: 'kasse@example.org' } });
      gesperrt.add('Cloud ' + u.pathname);
      return json(route, []);
    }
    gesperrt.add(u.origin + u.pathname);
    return route.abort('blockedbyclient');
  });

  // Master-PIN: eine zufällige, nur für diesen Lauf erzeugte Prüfsumme – es gibt keine feste PIN im Bausatz.
  const salz = crypto.randomBytes(16), pin = String(crypto.randomInt(100000, 1000000));
  const pinHash = crypto.pbkdf2Sync(pin, salz, 1000, 32, 'sha256').toString('base64');
  const speicher = {
    kcm_manager_security_v018: JSON.stringify({ version: 1, owner: 'Kassenteam', salt: salz.toString('base64'), iterations: 1000, pinHash, createdAt: '2026-12-01T00:00:00Z' }),
    kcm_sales: JSON.stringify(daten.verkaeufe), kcm_tips: JSON.stringify(daten.trinkgelder),
    kcm_closings: JSON.stringify(daten.abschluesse), kcm_cash_movements: JSON.stringify(daten.bewegungen),
  };
  if (entsperrt) speicher.kcm_manager_angemeldet_bleiben_v1 = JSON.stringify({ pinHash });
  if (angemeldet) speicher.kc_manager_supabase_session_v1 = JSON.stringify({ access_token: 'BEISPIEL', refresh_token: 'BEISPIEL', expires_at: Math.floor(D.JETZT.getTime() / 1000) + 3600, user: { email: 'kasse@example.org' } });
  await ctx.addInitScript((v) => { if (!sessionStorage.getItem('__handbuch')) { sessionStorage.setItem('__handbuch', '1'); for (const [k, w] of Object.entries(v)) localStorage.setItem(k, w); } }, speicher);

  const seite = await ctx.newPage();
  const fehler = [];
  seite.on('pageerror', (e) => fehler.push(e.message));
  seite.on('dialog', (d) => d.dismiss().catch(() => {}));
  await seite.clock.install({ time: D.JETZT });
  await seite.goto(basis + '/pc-manager/index.html');
  await seite.waitForFunction(() => !!document.querySelector('.sidebar [data-view="dashboard"]'));
  await seite.addStyleTag({ content: AUSBLENDEN });
  await seite.clock.runFor(4000);
  await seite.waitForTimeout(1500);

  const warte = async (ms = 1200) => { await seite.clock.runFor(ms); await seite.waitForTimeout(350); };
  const geheZu = async (ansicht) => {
    await seite.evaluate((v) => { const k = document.querySelector(`.sidebar [data-view="${v}"]`); if (!k) throw new Error('Ansicht fehlt: ' + v); k.click(); window.scrollTo(0, 0); document.querySelector('main.content')?.scrollTo?.(0, 0); }, ansicht);
    await warte(1800);
  };
  const ende = async () => { await browser.close(); server.close(); };
  return { seite, ctx, basis, stand, fehler, gesperrt, warte, geheZu, ende };
}

module.exports = { starte };
