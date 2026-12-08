// KC-PCM-ABSCHLUSS-LIVE (07.12.2026, Wunsch Hansi „Tagesabschluss an Kasse 1 usw. durchgeführt – im Live-Monitor am Stand-PC und zu Hause“).
// Der Live-Monitor zeigt je Kasse „📒 Tagesabschluss ✓ 20:20 (Bediener)“ / „noch nicht gemacht“ / „unbekannt“ – gelesen aus /abschluesse/liste
// (am Stand Manager-Dienst, zu Hause derselbe Pfad über den Fernmodus-Spiegel). Nur lesen, keine zweite Abschlussliste.
// Teil 1 rechnet die Zuordnung mit Beispieldaten, Teil 2 prüft die echte Seite im Browser (ohne Netz nach außen).
// Aufruf: node tests/live-monitor-abschluss.test.cjs
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(W, p), 'utf8');
let fehler = 0;
const pruefe = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) fehler++; };

// --- statisch ---
const lm = read('pc-manager/kc-live-monitor.js');
pruefe('Schulung und echter PC-Manager nutzen denselben Live-Monitor', read('schulung/pc-manager/kc-live-monitor.js') === lm);
for (const d of ['pc-manager', 'schulung/pc-manager']) pruefe(`${d}: neue Build-Kennung in der Seite`, read(d + '/index.html').includes('kc-live-monitor.js?build=0.7.1'));
pruefe('Version 0.7.1', lm.includes("version: '0.7.1'"));
pruefe('liest nur /abschluesse/liste vom Manager-Dienst (zu Hause über den Fernmodus)', /const ABSCHLUSS_URL = `http:\/\/\$\{WS_HOST\}:\$\{WS_PORT\}\/abschluesse\/liste`/.test(lm)
  && read('pc-manager/kc-fernmodus.js').includes("'/abschluesse/liste'"));
const teil = lm.slice(lm.indexOf('// KC-PCM-ABSCHLUSS-LIVE (07.12.2026'), lm.indexOf('  async function holeStandGeraete'));
pruefe('nur lesen: kein POST, kein Speichern', !/method:\s*'POST'|localStorage|ingestClosing/.test(teil));

// --- Teil 1: Zuordnung mit Beispieldaten ---
(async () => {
  let antwort = null;
  const fetchStub = async () => { if (antwort instanceof Error) throw antwort; return antwort; };
  const M = new Function('WS_HOST', 'WS_PORT', 'fetch', 'renderStatusList', teil + '; return { holeAbschluesse, abschlussHeute, markttagHeute };')('127.0.0.1', 47392, fetchStub, () => {});
  const ok = (daten) => ({ ok: true, status: 200, json: async () => daten });
  const lokal = (j, m, t, h, min) => new Date(j, m - 1, t, h, min);
  pruefe('Markttag: 20:00 = heute', M.markttagHeute(lokal(2026, 12, 7, 20, 0)) === '2026-12-07');
  pruefe('Markttag: 01:30 nach Mitternacht = Vortag', M.markttagHeute(lokal(2026, 12, 8, 1, 30)) === '2026-12-07');
  pruefe('Markttag: ab 06:00 neuer Tag', M.markttagHeute(lokal(2026, 12, 8, 6, 0)) === '2026-12-08');

  pruefe('vor dem ersten Abruf: unbekannt, nie „nicht gemacht“ (Regel 11)', M.abschlussHeute('KASSE-01').stand === 'unbekannt');
  antwort = ok({ abschluesse: [
    { registerId: 'KASSE-01', businessDate: '2026-12-07', createdAt: lokal(2026, 12, 7, 20, 20).toISOString(), status: 'fertig', operator: 'Maja' },
    { registerId: 'KASSE-01', businessDate: '2026-12-06', createdAt: lokal(2026, 12, 6, 20, 15).toISOString(), status: 'fertig', operator: 'Team' },
    { registerId: 'KASSE-02', businessDate: '2026-12-07', createdAt: lokal(2026, 12, 7, 20, 30).toISOString(), status: 'entwurf' },
    { registerId: 'KASSE-03', businessDate: '2026-12-07', createdAt: 'kaputt' }] });
  await M.holeAbschluesse();
  const heute = lokal(2026, 12, 7, 21, 0);
  const k1 = M.abschlussHeute('KASSE-01', heute);
  pruefe('Kasse 1: fertig mit Uhrzeit und Bediener', k1.stand === 'fertig' && /^Tagesabschluss ✓ 20:20 \(Maja\)$/.test(k1.text), k1.text);
  pruefe('Groß-/Kleinschreibung der Kassen-ID egal', M.abschlussHeute('kasse-01', heute).stand === 'fertig');
  pruefe('Kasse 2: nur Entwurf → noch nicht gemacht', M.abschlussHeute('KASSE-02', heute).stand === 'offen');
  pruefe('Kasse 3: ungültige Zeit zählt nicht', M.abschlussHeute('KASSE-03', heute).stand === 'offen');
  pruefe('gestriger Abschluss zählt nicht für heute', M.abschlussHeute('KASSE-01', lokal(2026, 12, 8, 12, 0)).stand === 'offen');
  pruefe('nach Mitternacht noch der Abschluss des Markttags', M.abschlussHeute('KASSE-01', lokal(2026, 12, 8, 1, 0)).stand === 'fertig');
  antwort = new Error('weg'); await M.holeAbschluesse();
  pruefe('Dienst/Spiegel nicht erreichbar → unbekannt', M.abschlussHeute('KASSE-01', heute).stand === 'unbekannt');
  antwort = { ok: false, status: 503, json: async () => ({}) }; await M.holeAbschluesse();
  pruefe('HTTP-Fehler → unbekannt', M.abschlussHeute('KASSE-01', heute).stand === 'unbekannt');
  antwort = ok({ irgendwas: [] }); await M.holeAbschluesse();
  pruefe('Antwort ohne Liste → unbekannt', M.abschlussHeute('KASSE-01', heute).stand === 'unbekannt');
  antwort = ok({ abschluesse: [{ registerId: 'KASSE-01', businessDate: M.markttagHeute(), createdAt: new Date().toISOString(), operator: '<b>x</b>' }] });
  await M.holeAbschluesse();

  // --- Teil 2: echte Seite im Browser ---
  let chromium;
  try { ({ chromium } = require('playwright')); } catch (e) { console.log('  ueberspringen (Browser): Playwright nicht installiert'); return ende(); }
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const server = http.createServer((q, r) => {
    let f = path.join(W, decodeURIComponent(q.url.split('?')[0]));
    try { if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); } catch (e) { r.writeHead(404); return r.end(); }
    fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const browser = await chromium.launch({ args: ['--no-proxy-server'] });
  try {
    const seite = await browser.newPage();
    const jetztIso = new Date().toISOString();
    const markttag = await seite.evaluate(() => { const d = new Date(Date.now() - 6 * 3600000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
    let abschlussAbrufe = 0;
    await seite.route('**/*', (r) => {
      const u = new URL(r.request().url());
      if (u.hostname === '127.0.0.1' && String(u.port) === String(port)) return r.continue();
      if (u.port === '47392' && u.pathname === '/abschluesse/liste') { abschlussAbrufe++; return r.fulfill({ status: 200, contentType: 'application/json',
        body: JSON.stringify({ abschluesse: [{ registerId: 'KASSE-01', businessDate: markttag, createdAt: jetztIso, status: 'fertig', operator: '<b>Maja</b>' }] }) }); }
      if (u.port === '47392' && u.pathname === '/kassen-verbindungen') return r.fulfill({ status: 200, contentType: 'application/json',
        body: JSON.stringify({ kassen: [{ kasse: 'KASSE-01', gekoppelt: true }, { kasse: 'KASSE-02', gekoppelt: true }] }) });
      return r.abort();
    });
    await seite.addInitScript(() => { try { localStorage.setItem('kcm_registers', JSON.stringify([{ id: 'KASSE-01', name: 'Kasse 1', active: true }, { id: 'KASSE-02', name: 'Kasse 2', active: true }])); } catch (e) { /* */ } });
    await seite.goto(`http://127.0.0.1:${port}/pc-manager/index.html`, { waitUntil: 'domcontentloaded' });
    await seite.waitForFunction(() => window.KCLiveMonitor && window.KCLiveMonitor.version === '0.7.1', null, { timeout: 15000 });
    await seite.waitForFunction(() => Array.isArray(window.KCLiveMonitor.zustand().abschluesse.liste), null, { timeout: 15000 });
    const z = await seite.evaluate(() => ({ k1: window.KCLiveMonitor.abschlussHeute('KASSE-01'), k2: window.KCLiveMonitor.abschlussHeute('KASSE-02') }));
    pruefe('Browser: Kasse 1 fertig, Kasse 2 noch nicht gemacht', z.k1.stand === 'fertig' && z.k2.stand === 'offen', JSON.stringify(z));
    // Statusliste (falls die Live-Monitor-Seite sie zeichnet): Bedienername wird nicht als HTML ausgeführt
    const html = await seite.evaluate(() => { const c = document.getElementById('kcLiveStatusList'); return c ? c.innerHTML : null; });
    if (html !== null) {
      pruefe('Browser: Statusliste zeigt den Abschluss je Kasse', /data-kc-abschluss="fertig"/.test(html) && /data-kc-abschluss="offen"/.test(html), html.slice(0, 160));
      pruefe('Browser: Bedienername wird nicht als HTML ausgeführt', !/<b>Maja<\/b>/.test(html) && /&lt;b&gt;Maja/.test(html));
    } else console.log('  hinweis: Statusliste noch nicht gezeichnet – Rechnung oben geprüft');
    pruefe('Browser: Abruf über den Manager-Dienst-Pfad', abschlussAbrufe >= 1);
  } finally { await browser.close(); server.close(); }
  ende();
})().catch((e) => { console.error(e); fehler++; ende(); });
function ende() { console.log(fehler ? `\n${fehler} Fehler` : '\nAlle Prüfungen bestanden'); process.exit(fehler ? 1 : 0); }
