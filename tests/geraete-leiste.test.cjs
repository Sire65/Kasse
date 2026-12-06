/* KC-PCM-LIVE-LEDS Stufe 1 (06.12.2026): Geräte-Leiste im Live-Monitor und klein auf der Startseite des PC-Managers.
 *
 * Wunsch Hansi: waagerecht, je Gerät oben die Verbindungs-LED, darunter die gelbe Datenverkehr-LED. Grün verbunden,
 * grün blinkend Bildschirm aus, Blau Wartung, Grau nicht verbunden, Rot keine Verbindung. Gelb flackert nur echt.
 *
 * Der Test liefert die Daten auf denselben Wegen wie der Mini-PC im Betrieb: HTTP (/kassen-verbindungen) und
 * WebSocket (/live-monitor). Geprüft wird, was auf dem Bildschirm steht.
 * Aufruf: node tests/geraete-leiste.test.cjs
 */
const http = require('http'), fs = require('fs'), path = require('path'), vm = require('vm');
const WURZEL = path.resolve(__dirname, '..');
let ok = 0, rot = 0;
const p = (n, b, z = '') => { b ? ok++ : rot++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '   [' + z + ']' : ''}`); };
const lies = (d) => fs.readFileSync(path.join(WURZEL, d), 'utf8');

// ---------------------------------------------------------------- 1. Regeln (reine Funktionen)
const kiste = { console };
vm.runInNewContext(lies('pc-manager/kc-geraete-leiste.js'), kiste);
const { kasseZustand, miniPcZustand } = kiste.KCGeraeteLeiste;
const k = (o) => kasseZustand({ dienst: true, gekoppelt: true, ...o }).farbe;
p('Kasse: vor der ersten Antwort nie grün („prüft …“)', kasseZustand({ dienst: null }).farbe === 'pruefen');
p('Kasse: Lebenszeichen frisch → grün', k({ lebenszeichen: { zuletztGehoertVorSek: 4 } }) === 'gruen');
p('Kasse: Bildschirm aus → grün blinkend', k({ lebenszeichen: { zuletztGehoertVorSek: 400, standby: true } }) === 'gruen-blink');
p('Kasse: Trainingsmodus → blau (Wartung)', k({ lebenszeichen: { zuletztGehoertVorSek: 4 }, training: true }) === 'blau');
p('Kasse: gekoppelt, heute noch nicht gemeldet → grau', k({ lebenszeichen: null }) === 'grau');
p('Kasse: nicht gekoppelt → grau', k({ gekoppelt: false }) === 'grau');
p('Kasse: war da, Lebenszeichen bleibt aus → rot', k({ lebenszeichen: { zuletztGehoertVorSek: 200 } }) === 'rot');
p('Kasse: Mini-PC antwortet nicht → rot', kasseZustand({ dienst: false }).farbe === 'rot');
p('Kasse zu Hause: Stand-Spiegel zu alt → unbekannt, nicht grün', k({ fernmodus: { sekundenAlt: 300 }, lebenszeichen: { zuletztGehoertVorSek: 1 } }) === 'pruefen');
p('Mini-PC: antwortet → grün, antwortet nicht → rot, prüft → nicht grün',
  miniPcZustand({ dienst: true }).farbe === 'gruen' && miniPcZustand({ dienst: false }).farbe === 'rot' && miniPcZustand({ dienst: null }).farbe === 'pruefen');
p('Mini-PC zu Hause: frisch → grün „über Internet“, zu alt → rot',
  miniPcZustand({ dienst: true, fernmodus: { sekundenAlt: 20 } }).wort === 'über Internet' && miniPcZustand({ dienst: true, fernmodus: { sekundenAlt: 200 } }).farbe === 'rot');

// ---------------------------------------------------------------- 2. statisch
for (const d of ['pc-manager', 'schulung/pc-manager']) {
  const h = lies(d + '/index.html');
  p(`${d}: Leiste geladen (Skript nach dem Live-Monitor, Stil dazu)`, h.indexOf('kc-geraete-leiste.js?build=1.0.0') > h.indexOf('kc-live-monitor.js?build=0.2.0') && h.includes('kc-geraete-leiste.css?build=1.0.0'));
  p(`${d}: dieselben Dateien wie im PC-Manager`, ['kc-geraete-leiste.js', 'kc-geraete-leiste.css', 'kc-live-monitor.js'].every((f) => lies(d + '/' + f) === lies('pc-manager/' + f)));
}
for (const d of ['pos', 'schulung/pos']) {
  p(`${d}: Lebenszeichen meldet den Trainingsmodus, Seite + Zwischenspeicher 0.6.0`, lies(d + '/kc-sync-live-event.js').includes('training: (typeof state') && lies(d + '/index.html').includes('kc-sync-live-event.js?build=0.6.0') && lies(d + '/service-worker.js').includes('"./kc-sync-live-event.js?build=0.6.0"'));
}
p('kein Zufall im Flackern (Regel 5)', !/Math\.random/.test(lies('pc-manager/kc-geraete-leiste.js')));

// ---------------------------------------------------------------- 3. im Browser
let playwright, wsPfad;
try { playwright = require('playwright'); wsPfad = require.resolve('ws', { paths: [path.resolve(WURZEL, 'markt-kasse-suite', 'backend-source')] }); }
catch (e) { console.log('  ueberspringen (Browserteil): Playwright oder ws fehlt (npm install in markt-kasse-suite/backend-source)'); fertig(); }
const { WebSocketServer } = require(wsPfad);
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' };

function fertig() {
  console.log(`\nGeräte-Leiste (KC-PCM-LIVE-LEDS): ${ok}/${ok + rot} bestanden`);
  process.exit(rot ? 1 : 0);
}

(async () => {
  const web = http.createServer((q, r) => {
    const f = path.join(WURZEL, decodeURIComponent(q.url.split('?')[0]));
    fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end('x'); } r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); });
  });
  await new Promise((r) => web.listen(8798, '127.0.0.1', r));
  let dienstAn = true;
  const KASSEN = [
    { kasse: 'KASSE-01', gekoppelt: true }, { kasse: 'KASSE-02', gekoppelt: true }, { kasse: 'KASSE-03', gekoppelt: true }, { kasse: 'KASSE-05', gekoppelt: true }];
  const LEBENSZEICHEN = [
    { registerId: 'KASSE-01', zuletztGehoertVorSek: 3, standby: false },
    { registerId: 'KASSE-02', zuletztGehoertVorSek: 300, standby: true },
    { registerId: 'KASSE-05', zuletztGehoertVorSek: 200, standby: false }];
  const dienst = http.createServer((q, r) => {
    r.setHeader('Access-Control-Allow-Origin', '*');
    if (!dienstAn) { r.writeHead(503); return r.end('x'); }
    if (q.url.startsWith('/kassen-verbindungen')) { r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end(JSON.stringify({ managerLaeuft: true, kassen: KASSEN, lebenszeichen: LEBENSZEICHEN })); }
    if (q.url.startsWith('/live-event-log')) { r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end(JSON.stringify({ events: [] })); }
    r.writeHead(404); r.end('x');
  });
  await new Promise((r) => dienst.listen(47392, '127.0.0.1', r));
  const wss = new WebSocketServer({ noServer: true }); const offen = new Set();
  dienst.on('upgrade', (req, socket, head) => { if (!req.url.startsWith('/live-monitor')) return socket.destroy(); wss.handleUpgrade(req, socket, head, (ws) => { offen.add(ws); ws.on('close', () => offen.delete(ws)); }); });
  const sende = (evt) => { for (const ws of offen) ws.send(JSON.stringify(evt)); };

  const b = await playwright.chromium.launch();
  const pg = await b.newPage({ viewport: { width: 1366, height: 900 } });
  const fehler = []; pg.on('pageerror', (e) => fehler.push(e.message));
  await pg.addInitScript(() => {
    localStorage.setItem('kcm_registers', JSON.stringify([
      { id: 'KASSE-01', name: 'Kasse 1', operator: 'Team', active: true }, { id: 'KASSE-02', name: 'Kasse 2', operator: 'Team', active: true },
      { id: 'KASSE-03', name: 'Kasse 3', operator: 'Team', active: true }, { id: 'KASSE-04', name: 'Kasse 4', operator: 'Team', active: true },
      { id: 'KASSE-05', name: 'Kasse 5', operator: 'Team', active: true }, { id: 'KASSE-09', name: 'Alt', operator: 'Team', active: false }]));
    // Impulse zählen: jedes Aufleuchten einer gelben LED
    window.__impulse = {};
    new MutationObserver((m) => m.forEach((x) => { const t = x.target; if (t.classList?.contains('kc-gl-verkehr') && t.classList.contains('an') && !(x.oldValue || '').includes(' an')) {
      const g = t.closest('.kc-gl-geraet'); if (!g || !g.closest('#kcGeraeteLeiste')) return; window.__impulse[g.dataset.schluessel] = (window.__impulse[g.dataset.schluessel] || 0) + 1; } }))
      .observe(document, { subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
  });
  await pg.goto('http://127.0.0.1:8798/pc-manager/index.html');
  await pg.waitForTimeout(8000);
  await pg.evaluate(() => { document.body.classList.remove('manager-locked'); document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) {} }); });

  // Startseite: kleine Leiste
  const klein = await pg.evaluate(() => [...document.querySelectorAll('#kcGeraeteLeisteKlein .kc-gl-geraet')].map((g) => g.querySelector('.kc-gl-name').textContent + ':' + g.dataset.farbe));
  p('Startseite: kleine Leiste mit Mini-PC und allen aktiven Kassen, ohne deaktivierte', klein.length === 6 && /^Mini-PC/.test(klein[0]) && !klein.some((x) => /Alt/.test(x)), klein.join(' '));
  const kleinHoehe = await pg.evaluate(() => document.getElementById('kcGeraeteLeisteKlein').getBoundingClientRect().height);
  p('Startseite: kleine Leiste ist eine Zeile (kein unnötiger Platz)', kleinHoehe < 70, Math.round(kleinHoehe) + ' px');

  // Live-Monitor
  await pg.evaluate(() => document.querySelector('#kcGeraeteLeisteKlein .kc-gl-mehr').click());
  await pg.waitForTimeout(2500);
  p('„Live-Monitor ›“ auf der Startseite öffnet den Live-Monitor', await pg.evaluate(() => !document.querySelector('[data-view-panel="live-monitor"]').hidden));
  const farben = await pg.evaluate(() => Object.fromEntries([...document.querySelectorAll('#kcGeraeteLeiste .kc-gl-geraet')].map((g) => [g.querySelector('.kc-gl-name').textContent, g.dataset.farbe])));
  p('Mini-PC grün', farben['Mini-PC'] === 'gruen', JSON.stringify(farben));
  p('Kasse 1 grün (Lebenszeichen frisch)', farben['Kasse 1'] === 'gruen');
  p('Kasse 2 grün blinkend (Bildschirm aus)', farben['Kasse 2'] === 'gruen-blink' && await pg.evaluate(() => getComputedStyle(document.querySelector('#kcGeraeteLeiste [data-schluessel="kasse:kasse-02"] .kc-gl-status')).animationName === 'kcGlBlink'));
  p('Kasse 3 grau (gekoppelt, noch nicht gemeldet)', farben['Kasse 3'] === 'grau');
  p('Kasse 4 grau (nicht gekoppelt)', farben['Kasse 4'] === 'grau');
  p('Kasse 5 rot (war da, Lebenszeichen bleibt aus)', farben['Kasse 5'] === 'rot');

  // Ausrichtung
  const lage = await pg.evaluate(() => {
    const r = (e) => e.getBoundingClientRect();
    const spalten = [...document.querySelectorAll('#kcGeraeteLeiste .kc-gl-geraet')];
    return {
      namen: spalten.map((g) => g.querySelector('.kc-gl-name').textContent),
      oben: spalten.map((g) => Math.round(r(g.querySelector('.kc-gl-status')).top)),
      links: spalten.map((g) => Math.round(r(g).left)),
      untereinander: spalten.every((g) => { const a = r(g.querySelector('.kc-gl-status')), c = r(g.querySelector('.kc-gl-verkehr')); return c.top >= a.bottom && Math.abs((a.left + a.right) / 2 - (c.left + c.right) / 2) < 1; }),
      gleichHoch: Math.abs(r(document.getElementById('kcLiveGaugeBox')).height - r(document.getElementById('kcGeraeteLeiste')).height) < 2,
      rechtsVomInstrument: r(document.getElementById('kcGeraeteLeiste')).left > r(document.getElementById('kcLiveGaugeBox')).right,
      ueberlauf: document.getElementById('kcGeraeteLeiste').scrollWidth > document.getElementById('kcGeraeteLeiste').clientWidth,
    };
  });
  p('Reihenfolge: Mini-PC, dann Kassen wie in der Kassenverwaltung', lage.namen.join(',') === 'Mini-PC,Kasse 1,Kasse 2,Kasse 3,Kasse 4,Kasse 5', lage.namen.join(','));
  p('waagerecht: alle Verbindungs-LEDs auf einer Höhe, Spalten von links nach rechts', new Set(lage.oben).size === 1 && lage.links.every((x, i) => !i || x > lage.links[i - 1]), lage.oben.join(','));
  p('je Gerät: gelbe LED genau unter der Verbindungs-LED', lage.untereinander);
  p('Leiste rechts neben dem Zeigerinstrument, gleich hoch, kein Überlauf', lage.rechtsVomInstrument && lage.gleichHoch && !lage.ueberlauf);

  // Datenverkehr: nur echt
  await pg.evaluate(() => { window.__impulse = {}; });
  await pg.waitForTimeout(3000);
  p('ohne Meldungen leuchtet keine gelbe LED (die eigenen Abfragen zählen nicht)', await pg.evaluate(() => Object.keys(window.__impulse).length === 0 && !document.querySelector('#kcGeraeteLeiste .kc-gl-geraet .kc-gl-verkehr.an')));
  sende({ type: 'heartbeat', receivedAt: new Date().toISOString(), payload: { registerId: 'KASSE-02' } });
  await pg.waitForTimeout(600);
  let imp = await pg.evaluate(() => window.__impulse);
  p('1 Lebenszeichen von Kasse 2 → genau 1 Impuls bei Kasse 2 und beim Mini-PC, keiner bei Kasse 1', imp['kasse:kasse-02'] === 1 && imp['mini-pc'] === 1 && !imp['kasse:kasse-01'], JSON.stringify(imp));
  await pg.evaluate(() => { window.__impulse = {}; });
  for (let i = 0; i < 10; i++) sende({ type: 'sale', receivedAt: new Date().toISOString(), payload: { registerId: 'KASSE-01', operator: 'Team', due: 4, method: 'bar' } });
  await pg.waitForTimeout(2000);
  imp = await pg.evaluate(() => window.__impulse);
  p('10 Verkäufe von Kasse 1 → 10 Impulse bei Kasse 1 (nacheinander, nicht verschluckt)', imp['kasse:kasse-01'] === 10 && imp['mini-pc'] === 10, JSON.stringify(imp));
  p('nach dem Verkehr sind alle gelben wieder aus', await pg.evaluate(() => !document.querySelector('#kcGeraeteLeiste .kc-gl-geraet .kc-gl-verkehr.an')));

  // Wartung: Trainingsmodus aus dem Lebenszeichen
  sende({ type: 'heartbeat', receivedAt: new Date().toISOString(), payload: { registerId: 'KASSE-01', training: true } });
  await pg.waitForTimeout(2500);
  p('Kasse 1 im Trainingsmodus → blau (Wartung)', await pg.evaluate(() => document.querySelector('#kcGeraeteLeiste [data-schluessel="kasse:kasse-01"]').dataset.farbe === 'blau'));
  sende({ type: 'heartbeat', receivedAt: new Date().toISOString(), payload: { registerId: 'KASSE-01', training: false } });
  await pg.waitForTimeout(2500);
  p('Training beendet → wieder grün', await pg.evaluate(() => document.querySelector('#kcGeraeteLeiste [data-schluessel="kasse:kasse-01"]').dataset.farbe === 'gruen'));

  // Klick auf eine Kasse → Kasseninfo wie in der Kopfzeile
  await pg.click('#kcGeraeteLeiste [data-schluessel="kasse:kasse-01"]');
  await pg.waitForTimeout(300);
  p('Klick auf eine Kasse öffnet die Kasseninfo', await pg.evaluate(() => !!document.getElementById('kcKasseninfoOverlay')));
  await pg.evaluate(() => document.getElementById('kcKasseninfoOverlay')?.remove());

  // Mini-PC fällt aus
  dienstAn = false;
  await pg.waitForTimeout(7500);
  const aus = await pg.evaluate(() => [...document.querySelectorAll('#kcGeraeteLeiste .kc-gl-geraet')].map((g) => g.dataset.farbe));
  p('Mini-PC antwortet nicht → Mini-PC und alle Kassen rot (nie grün)', aus.every((f) => f === 'rot'), aus.join(','));
  p('Startseite zeigt dasselbe', await pg.evaluate(() => [...document.querySelectorAll('#kcGeraeteLeisteKlein .kc-gl-geraet')].every((g) => g.dataset.farbe === 'rot')));
  await pg.locator('#kcLiveGaugeRow').screenshot({ path: path.join(require('os').tmpdir(), 'kc-geraete-leiste-test.png') }).catch(() => {});

  // Schulungs-PC-Manager lädt ohne Fehler
  const pg2 = await b.newPage({ viewport: { width: 1366, height: 900 } });
  const fehler2 = []; pg2.on('pageerror', (e) => fehler2.push(e.message));
  await pg2.goto('http://127.0.0.1:8798/schulung/pc-manager/index.html');
  await pg2.waitForTimeout(6000);
  p('Schulungs-PC-Manager: kleine Leiste da, keine Seitenfehler', await pg2.evaluate(() => !!document.querySelector('#kcGeraeteLeisteKlein .kc-gl-geraet')) && !fehler2.filter((e) => /geraete|Geraete|KCLive/.test(e)).length, fehler2.slice(0, 2).join(' | '));

  p('keine Skriptfehler im PC-Manager', fehler.length === 0, fehler.slice(0, 2).join(' | ') || 'keine');
  await b.close();
  [web, dienst].forEach((s) => { try { s.closeAllConnections && s.closeAllConnections(); } catch (e) {} s.close(); });
  fertig();
})().catch((e) => { console.error(e); process.exit(1); });
