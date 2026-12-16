/* KC-PCM-BARGELD-TAGESSTAND (07.12.2026, Wunsch Hansi „Entnahme, Trinkgeld etc. auch anzeigen, dann brauche ich nicht auf den
   Tagesabschluss warten“). Geprueft:
   1. Rechnung bargeldTagesstand: Summen je Kasse und Markttag (06:00-06:00), Training raus, Storno zieht ab, Reklamation mit 0 € zaehlt
      nicht als Entnahme, Pfand-Trinkgeld nicht im Kassen-Trinkgeld, keine Notizen/Gruende in der Antwort.
   2. Echter Manager-Dienst: GET /bargeld/tagesstand liest received_events (nur kcArt-Meldungen, normale Bons nie).
   3. Stand-Brücke spiegelt den Pfad, Fernmodus liest ihn zu Hause.
   4. Live-Monitor im Browser: „💶 Entnahmen … · Trinkgeld …“ je Kasse, ohne Daten „unbekannt“ (Regel 11). */
const path = require('path'), fs = require('fs'), os = require('os'), http = require('http');
const W = path.join(__dirname, '..'), BACKEND = path.join(W, 'markt-kasse-suite', 'backend-source');
let fehler = 0;
const pruefe = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z && !b ? '  [' + z + ']' : ''}`); if (!b) fehler++; };
const read = (f) => fs.readFileSync(path.join(W, f), 'utf8');

// ---------- 3. statisch ----------
pruefe('Stand-Brücke spiegelt /bargeld/tagesstand', read('markt-kasse-suite/backend-source/stand-bruecke.js').includes("['/bargeld/tagesstand', '/bargeld/tagesstand']"));
pruefe('Fernmodus liest /bargeld/tagesstand aus dem Spiegel', /const SPIEGEL = \[[^\]]*'\/bargeld\/tagesstand'/.test(read('pc-manager/kc-fernmodus.js')));
for (const d of ['pc-manager', 'schulung/pc-manager']) pruefe(`${d}: Live-Monitor 0.8.0 geladen`, read(d + '/index.html').includes('kc-live-monitor.js?build=0.9.0'));
pruefe('Live-Monitor in Schulung identisch', read('pc-manager/kc-live-monitor.js') === read('schulung/pc-manager/kc-live-monitor.js'));

(async () => {
  for (const m of ['ws', 'selfsigned', 'bonjour-service']) {
    try { require.resolve(m, { paths: [BACKEND] }); } catch (e) { console.log(`  ueberspringen: ${m} fehlt - einmal "npm install" in markt-kasse-suite/backend-source`); return ende(); }
  }
  const { ManagerCompanion, bargeldTagesstand } = require(path.join(BACKEND, 'manager-companion'));

  // ---------- 1. Rechnung ----------
  // 07.12.2026 12:00 deutscher Zeit = 11:00 UTC; Markttag 07.12. läuft bis 08.12. 05:59 deutscher Zeit (04:59 UTC)
  const jetzt = new Date('2026-12-08T04:30:00Z');
  const t = (iso) => iso;
  const daten = [
    { kcArt: 'trinkgeld', id: 'a', registerId: 'KASSE-01', registerName: 'Kasse 1', amount: 2.5, source: 'aufrunden', time: t('2026-12-07T11:00:00Z'), note: 'GEHEIM-NOTIZ' },
    { kcArt: 'trinkgeld', id: 'b', registerId: 'kasse-01', amount: 1, source: 'pfand-behalten', time: t('2026-12-07T12:00:00Z') },
    { kcArt: 'trinkgeld', id: 'c', registerId: 'KASSE-01', amount: -0.5, source: 'aufrunden-storno', time: t('2026-12-07T13:00:00Z') },
    { kcArt: 'entnahme', withdrawalId: 'w1', registerId: 'KASSE-01', amount: 50.5, reason: 'GEHEIM-GRUND', time: t('2026-12-07T15:00:00Z') },
    { kcArt: 'entnahme', withdrawalId: 'w2', registerId: 'KASSE-01', amount: 0, reason: 'Reklamation', time: t('2026-12-07T16:00:00Z') },
    { kcArt: 'entnahme', withdrawalId: 'w3', registerId: 'KASSE-02', amount: 20, time: t('2026-12-08T04:00:00Z') }, // 05:00 deutsch → noch 07.12.
    { kcArt: 'trinkgeld', id: 'd', registerId: 'KASSE-02', amount: 5, time: t('2026-12-07T04:59:00Z'), source: 'manual' }, // 05:59 deutsch → 06.12.
    { kcArt: 'trinkgeld', id: 'e', registerId: 'KASSE-02', amount: 99, time: t('2026-12-07T14:00:00Z'), training: true },
    { transactionId: 'x', registerId: 'KASSE-01', due: 12, method: 'cash', time: t('2026-12-07T14:00:00Z') },
    { kcArt: 'trinkgeld', id: 'f', registerId: 'KASSE-01', amount: 7, time: t('2026-11-01T14:00:00Z') }, // älter als 14 Tage
  ];
  const r = bargeldTagesstand(daten, jetzt);
  const k1 = r.tage['2026-12-07']?.['KASSE-01'], k2 = r.tage['2026-12-07']?.['KASSE-02'], k2v = r.tage['2026-12-06']?.['KASSE-02'];
  pruefe('Markttag jetzt = 07.12. (vor 06:00 zählt zum Vortag)', r.markttag === '2026-12-07', r.markttag);
  pruefe('Kasse 1 Trinkgeld 3,00 € (inkl. Pfand, minus Storno), 3 Meldungen', k1 && k1.trinkgeld === 3 && k1.trinkgeldAnzahl === 3, JSON.stringify(k1));
  pruefe('Kasse 1 Trinkgeld in der Kasse 2,00 € (ohne Pfand, wie Tagesabschluss)', k1 && k1.trinkgeldKasse === 2, JSON.stringify(k1));
  pruefe('Kasse 1 Entnahmen 50,50 €, Reklamation mit 0 € zählt nicht', k1 && k1.entnahmen === 50.5 && k1.entnahmenAnzahl === 1, JSON.stringify(k1));
  pruefe('Kasse 2: Entnahme 05:00 nachts gehört zum 07.12.', k2 && k2.entnahmen === 20 && k2.trinkgeld === 0, JSON.stringify(k2));
  pruefe('Kasse 2: Trinkgeld 05:59 am 07.12. gehört zum 06.12.', k2v && k2v.trinkgeld === 5, JSON.stringify(r.tage['2026-12-06']));
  pruefe('Training nie mitgezählt', !JSON.stringify(r).includes('99'));
  pruefe('Ältere Tage (>14) fallen weg', !r.tage['2026-11-01']);
  pruefe('Keine Notizen, Gründe oder Kennungen in der Antwort', !/GEHEIM|withdrawalId|"note"|"reason"/.test(JSON.stringify(r)));

  // ---------- 2. echter Manager-Dienst ----------
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-bargeld-'));
  const mgr = new ManagerCompanion({ dbPath: path.join(dir, 'manager.sqlite') });
  const startLocal = mgr._setupLiveMonitor.bind(mgr); mgr._setupLiveMonitor = () => startLocal(47394);
  await mgr.start(8563);
  try {
    const jetztIso = new Date().toISOString();
    const ins = mgr.db.prepare('INSERT INTO received_events (event_id, device_instance_id, sequence_number, type, payload, received_at) VALUES (?, ?, ?, ?, ?, ?)');
    ins.run('e1', 'g1', 1, 'sale', JSON.stringify({ kcArt: 'entnahme', withdrawalId: 'w1', registerId: 'KASSE-01', amount: 12.5, time: jetztIso }), jetztIso);
    ins.run('e2', 'g1', 2, 'sale', JSON.stringify({ kcArt: 'trinkgeld', id: 't1', registerId: 'KASSE-01', amount: 1.5, source: 'stimmt-so', time: jetztIso }), jetztIso);
    ins.run('e3', 'g1', 3, 'sale', JSON.stringify({ transactionId: 'bon1', registerId: 'KASSE-01', due: 30, method: 'cash', time: jetztIso, items: [] }), jetztIso);
    ins.run('e4', 'g1', 4, 'sale', '{kaputt', jetztIso);
    const antwort = await new Promise((res) => http.get('http://127.0.0.1:47394/bargeld/tagesstand', (a) => { let b = ''; a.on('data', (c) => b += c); a.on('end', () => res({ status: a.statusCode, b })); }).on('error', (e) => res({ status: 0, b: String(e) })));
    let j = null; try { j = JSON.parse(antwort.b); } catch (e) { /* */ }
    const kk = j && j.tage && j.tage[j.markttag] && j.tage[j.markttag]['KASSE-01'];
    pruefe('Dienst: /bargeld/tagesstand antwortet 200', antwort.status === 200, antwort.b.slice(0, 120));
    pruefe('Dienst: Entnahme 12,50 € und Trinkgeld 1,50 € heute', kk && kk.entnahmen === 12.5 && kk.trinkgeld === 1.5, JSON.stringify(j));
    // inhaltlich prüfen – nicht die ganze Antwort nach „30“ durchsuchen: der Zeitstempel abgefragtUm enthält um hh:30 oder :30 Sek. auch „30“
    pruefe('Dienst: normaler Bon (30 €) und defekter Satz stören nicht', !!kk && !Object.values(kk).includes(30) && Object.keys(j.tage).length === 1 && Object.keys(j.tage[j.markttag]).length === 1, JSON.stringify(j && j.tage));
  } finally { try { await mgr.stop?.(); } catch (e) { /* */ } }

  // ---------- 4. Live-Monitor im Browser ----------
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
    for (const mitDaten of [true, false]) {
      const seite = await browser.newPage();
      const markttag = await seite.evaluate(() => { const d = new Date(Date.now() - 6 * 3600000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
      let abrufe = 0;
      await seite.route('**/*', (rt) => {
        const u = new URL(rt.request().url());
        if (u.hostname === '127.0.0.1' && String(u.port) === String(port)) return rt.continue();
        if (u.port === '47392' && u.pathname === '/bargeld/tagesstand') {
          abrufe++;
          if (!mitDaten) return rt.fulfill({ status: 404, body: 'nicht da' }); // alter Mini-PC
          return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ markttag, tage: { [markttag]: { 'KASSE-01': { entnahmen: 50.5, entnahmenAnzahl: 2, trinkgeld: 28.5, trinkgeldAnzahl: 9 } } } }) });
        }
        if (u.port === '47392' && u.pathname === '/abschluesse/liste') return rt.fulfill({ status: 200, contentType: 'application/json', body: '{"abschluesse":[]}' });
        if (u.port === '47392' && u.pathname === '/kassen-verbindungen') return rt.fulfill({ status: 200, contentType: 'application/json',
          body: JSON.stringify({ kassen: [{ kasse: 'KASSE-01', gekoppelt: true }, { kasse: 'KASSE-02', gekoppelt: true }] }) });
        return rt.abort();
      });
      await seite.addInitScript(() => { try { localStorage.setItem('kcm_registers', JSON.stringify([{ id: 'KASSE-01', name: 'Kasse 1', active: true }, { id: 'KASSE-02', name: 'Kasse 2', active: true }])); } catch (e) { /* */ } });
      await seite.goto(`http://127.0.0.1:${port}/pc-manager/index.html`, { waitUntil: 'domcontentloaded' });
      await seite.waitForFunction(() => window.KCLiveMonitor && window.KCLiveMonitor.version === '0.9.0', null, { timeout: 15000 });
      await seite.waitForFunction(() => window.KCLiveMonitor.zustand().bargeld.geholtUm > 0, null, { timeout: 15000 });
      const z = await seite.evaluate(() => ({ k1: window.KCLiveMonitor.bargeldHeute('KASSE-01'), k2: window.KCLiveMonitor.bargeldHeute('KASSE-02') }));
      if (mitDaten) {
        pruefe('Browser: Kasse 1 „Entnahmen 50,50 € (2×) · Trinkgeld 28,50 €“', z.k1.stand === 'da' && /Entnahmen 50,50\s€ \(2×\) · Trinkgeld 28,50\s€/.test(z.k1.text), z.k1.text);
        pruefe('Browser: Kasse 2 ohne Meldungen → „keine / keins“', z.k2.stand === 'leer' && /Entnahmen keine · Trinkgeld keins/.test(z.k2.text), z.k2.text);
        const html = await seite.evaluate(() => { const c = document.getElementById('kcLiveStatusList'); return c ? c.innerHTML : null; });
        if (html !== null) pruefe('Browser: Statusliste zeigt 💶 je Kasse', /data-kc-bargeld="da"/.test(html) && /data-kc-bargeld="leer"/.test(html), html.slice(0, 200));
        pruefe('Browser: Abruf über den Manager-Dienst-Pfad', abrufe >= 1);
      } else {
        pruefe('Browser: alter Mini-PC (404) → „unbekannt“, nie „keine“ (Regel 11)', z.k1.stand === 'unbekannt' && z.k2.stand === 'unbekannt' && !/keine/.test(z.k1.text), JSON.stringify(z));
      }
      await seite.close();
    }
  } finally { await browser.close(); server.close(); }
  ende();
})().catch((e) => { console.error(e); fehler++; ende(); });
function ende() { console.log(fehler ? `\n${fehler} Fehler` : '\nAlle Prüfungen bestanden'); process.exit(fehler ? 1 : 0); }
