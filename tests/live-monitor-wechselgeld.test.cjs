/* KC-PCM-WECHSELGELD-LIVE (08.12.2026, Wunsch Hansi „Bestätigung des Wechselgelds an der Kasse auch im Live-Monitor“). Geprueft:
   1. statisch: Live-Monitor 0.7.0 in PC-Manager und Schulung gleich, Pfad wird am Stand gespiegelt und zu Hause gelesen.
   2. Echter Manager-Dienst: GET /cash-transfer-confirmations?since=… liefert die neuen Bestätigungen (auch nach mehr als 200 alten).
   3. Live-Monitor im Browser: „🪙 Wechselgeld ✓ 577,50 € (12:21)“ je Kasse, Summe bei mehreren, gleiche Übergabe nur einmal,
      anderer Tag zählt nicht, ohne Bestätigung „noch nicht bestätigt“, Dienst nicht erreichbar → „unbekannt“ (Regel 11). */
const path = require('path'), fs = require('fs'), os = require('os'), http = require('http');
const W = path.join(__dirname, '..'), BACKEND = path.join(W, 'markt-kasse-suite', 'backend-source');
let fehler = 0;
const pruefe = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z && !b ? '  [' + z + ']' : ''}`); if (!b) fehler++; };
const read = (f) => fs.readFileSync(path.join(W, f), 'utf8');

// ---------- 1. statisch ----------
const lm = read('pc-manager/kc-live-monitor.js');
pruefe('Live-Monitor 0.7.0', lm.includes("version: '0.7.0'"));
pruefe('Live-Monitor in Schulung identisch', lm === read('schulung/pc-manager/kc-live-monitor.js'));
for (const d of ['pc-manager', 'schulung/pc-manager']) pruefe(`${d}: Build 0.7.0 in der Seite`, read(d + '/index.html').includes('kc-live-monitor.js?build=0.7.0'));
pruefe('Stand-Brücke spiegelt /cash-transfer-confirmations', read('markt-kasse-suite/backend-source/stand-bruecke.js').includes("['/cash-transfer-confirmations', '/cash-transfer-confirmations']"));
pruefe('Fernmodus liest /cash-transfer-confirmations aus dem Spiegel', /const SPIEGEL = \[[^\]]*'\/cash-transfer-confirmations'/.test(read('pc-manager/kc-fernmodus.js')));
pruefe('Live-Monitor schreibt nichts an den Dienst (nur GET)', !/WECHSELGELD_URL[^\n]*method:\s*'(POST|PUT|DELETE)'/.test(lm));

(async () => {
  // ---------- 2. echter Manager-Dienst ----------
  let dienstGeprueft = false;
  try { for (const m of ['ws', 'selfsigned', 'bonjour-service']) require.resolve(m, { paths: [BACKEND] }); dienstGeprueft = true; }
  catch (e) { console.log('  ueberspringen: Dienst-Teil – einmal "npm install" in markt-kasse-suite/backend-source'); }
  if (dienstGeprueft) {
    const { ManagerCompanion } = require(path.join(BACKEND, 'manager-companion'));
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-wechselgeld-'));
    const mgr = new ManagerCompanion({ dbPath: path.join(dir, 'manager.sqlite') });
    const startLocal = mgr._setupLiveMonitor.bind(mgr); mgr._setupLiveMonitor = () => startLocal(47395);
    await mgr.start(8564);
    try {
      const ins = mgr.db.prepare('INSERT INTO received_events (event_id, device_instance_id, sequence_number, type, payload, received_at) VALUES (?, ?, ?, ?, ?, ?)');
      const alt = new Date(Date.now() - 10 * 86400000);
      for (let i = 0; i < 210; i++) { const t = new Date(alt.getTime() + i * 1000).toISOString(); ins.run('alt' + i, 'g1', i + 1, 'cash_transfer_confirmed', JSON.stringify({ registerId: 'KASSE-01', amount: 1, transferId: 'alt' + i, confirmedAt: t }), t); }
      const neu = new Date().toISOString();
      ins.run('neu1', 'g1', 999, 'cash_transfer_confirmed', JSON.stringify({ registerId: 'KASSE-01', amount: 577.5, transferId: 'heute#KASSE-01', confirmedAt: neu }), neu);
      const seit = new Date(Date.now() - 3 * 86400000).toISOString();
      const antwort = await new Promise((res) => http.get(`http://127.0.0.1:47395/cash-transfer-confirmations?since=${encodeURIComponent(seit)}`, (a) => { let b = ''; a.on('data', (c) => b += c); a.on('end', () => res({ status: a.statusCode, b })); }).on('error', (e) => res({ status: 0, b: String(e) })));
      let j = null; try { j = JSON.parse(antwort.b); } catch (e) { /* */ }
      pruefe('Dienst: antwortet 200', antwort.status === 200, antwort.b.slice(0, 120));
      pruefe('Dienst: mit „since“ kommt die heutige Bestätigung trotz 210 alter', j && j.bestaetigungen.length === 1 && j.bestaetigungen[0].amount === 577.5, antwort.b.slice(0, 200));
    } finally { try { await mgr.stop?.(); } catch (e) { /* */ } }
  }

  // ---------- 3. Live-Monitor im Browser ----------
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('  ueberspringen: Playwright nicht installiert'); return ende(); }
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const server = http.createServer((q, res) => {
    let f = path.join(W, decodeURIComponent(q.url.split('?')[0]));
    try { if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); } catch (e) { res.writeHead(404); return res.end(); }
    fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
  });
  await new Promise((res) => server.listen(0, '127.0.0.1', res));
  const port = server.address().port;
  const browser = await chromium.launch({ args: ['--no-proxy-server'] });
  try {
    for (const fall of ['daten', 'nichtErreichbar']) {
      const seite = await browser.newPage();
      const info = await seite.evaluate(() => {
        const z = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const heute = z(new Date(Date.now() - 6 * 3600000)), gestern = z(new Date(Date.now() - 30 * 3600000));
        return { heute, gestern, jetzt: new Date().toISOString(), vorher: new Date(Date.now() - 60000).toISOString() };
      });
      let abrufMitSince = false;
      await seite.route('**/*', (rt) => {
        const u = new URL(rt.request().url());
        if (u.hostname === '127.0.0.1' && String(u.port) === String(port)) return rt.continue();
        if (u.port === '47392' && u.pathname === '/cash-transfer-confirmations') {
          if (u.searchParams.get('since')) abrufMitSince = true;
          if (fall === 'nichtErreichbar') return rt.fulfill({ status: 503, body: 'weg' });
          return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ bestaetigungen: [
            { registerId: 'KASSE-01', amount: 577.5, transferId: 't1#KASSE-01', businessDate: info.heute, confirmedAt: info.vorher, receivedAt: info.vorher },
            { registerId: 'kasse-01', amount: 100, transferId: 't2#KASSE-01', businessDate: info.heute, confirmedAt: info.jetzt, receivedAt: info.jetzt },
            { registerId: 'KASSE-01', amount: 100, transferId: 't2#KASSE-01', businessDate: info.heute, confirmedAt: info.jetzt, receivedAt: info.jetzt }, // doppelt
            { registerId: 'KASSE-01', amount: 999, transferId: 'alt#KASSE-01', businessDate: info.gestern, confirmedAt: info.jetzt, receivedAt: info.jetzt }, // anderer Tag
            { registerId: 'KASSE-03', amount: 200, transferId: 't3#KASSE-03', confirmedAt: info.jetzt, receivedAt: info.jetzt }, // ohne businessDate → nach Uhrzeit
          ] }) });
        }
        if (u.port === '47392' && u.pathname === '/abschluesse/liste') return rt.fulfill({ status: 200, contentType: 'application/json', body: '{"abschluesse":[]}' });
        if (u.port === '47392' && u.pathname === '/kassen-verbindungen') return rt.fulfill({ status: 200, contentType: 'application/json',
          body: JSON.stringify({ kassen: [{ kasse: 'KASSE-01', gekoppelt: true }, { kasse: 'KASSE-02', gekoppelt: true }, { kasse: 'KASSE-03', gekoppelt: true }] }) });
        return rt.abort();
      });
      await seite.addInitScript(() => { try { localStorage.setItem('kcm_registers', JSON.stringify([{ id: 'KASSE-01', name: 'Kasse 1', active: true }, { id: 'KASSE-02', name: 'Kasse 2', active: true }, { id: 'KASSE-03', name: 'Kasse 3', active: true }])); } catch (e) { /* */ } });
      await seite.goto(`http://127.0.0.1:${port}/pc-manager/index.html`, { waitUntil: 'domcontentloaded' });
      await seite.waitForFunction(() => window.KCLiveMonitor && window.KCLiveMonitor.version === '0.7.0', null, { timeout: 15000 });
      await seite.waitForFunction(() => window.KCLiveMonitor.zustand().wechselgeld.geholtUm > 0, null, { timeout: 15000 });
      const z = await seite.evaluate(() => ['KASSE-01', 'KASSE-02', 'KASSE-03'].map((k) => window.KCLiveMonitor.wechselgeldHeute(k)));
      if (fall === 'daten') {
        pruefe('Browser: Kasse 1 Summe 677,50 € (2×), doppelte Übergabe und anderer Tag zählen nicht', z[0].stand === 'bestaetigt' && z[0].summe === 677.5 && z[0].anzahl === 2 && /Wechselgeld ✓ 677,50\s€ \(2×, zuletzt \d\d:\d\d\)/.test(z[0].text), JSON.stringify(z[0]));
        pruefe('Browser: Kasse 2 ohne Bestätigung → „noch nicht bestätigt“', z[1].stand === 'offen' && z[1].text === 'Wechselgeld noch nicht bestätigt', JSON.stringify(z[1]));
        pruefe('Browser: Kasse 3 ohne Markttag → nach Uhrzeit heute, „200,00 € (hh:mm)“', z[2].stand === 'bestaetigt' && /Wechselgeld ✓ 200,00\s€ \(\d\d:\d\d\)/.test(z[2].text), JSON.stringify(z[2]));
        pruefe('Browser: Abfrage nur der letzten Tage („since“)', abrufMitSince);
        const html = await seite.evaluate(() => { const c = document.getElementById('kcLiveStatusList'); return c ? c.innerHTML : null; });
        if (html !== null) pruefe('Browser: Statusliste zeigt 🪙 je Kasse', /data-kc-wechselgeld="bestaetigt"/.test(html) && /data-kc-wechselgeld="offen"/.test(html), html.slice(0, 200));
        await seite.evaluate(() => window.KCLiveMonitor.zeigeKasseninfo('KASSE-01'));
        const box = await seite.evaluate(() => document.getElementById('kcKasseninfoOverlay')?.textContent || '');
        pruefe('Browser: Kasseninfo-Fenster zeigt „Wechselgeld (heute)“', /Wechselgeld \(heute\)\s*🪙\s*✓ 677,50/.test(box), box.slice(0, 300));
      } else {
        pruefe('Browser: Dienst nicht erreichbar → „unbekannt“, nie „nicht bestätigt“ (Regel 11)', z.every((x) => x.stand === 'unbekannt' && !/nicht bestätigt/.test(x.text)), JSON.stringify(z));
      }
      await seite.close();
    }
  } finally { await browser.close(); server.close(); }
  ende();
})().catch((e) => { console.error(e); fehler++; ende(); });
function ende() { console.log(fehler ? `\n${fehler} Fehler` : '\nAlle Prüfungen bestanden'); process.exit(fehler ? 1 : 0); }
