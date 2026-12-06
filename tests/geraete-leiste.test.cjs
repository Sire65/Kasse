/* KC-PCM-LIVE-LEDS Stufe 1 (06.12.2026): Geräte-Leiste im Live-Monitor und klein auf der Startseite des PC-Managers.
 *
 * Wunsch Hansi: waagerecht, je Gerät oben die Verbindungs-LED, darunter die gelbe Datenverkehr-LED. Grün verbunden,
 * grün blinkend Bildschirm aus, Blau Wartung, Grau nicht verbunden, Rot keine Verbindung. Gelb flackert nur echt.
 *
 * Der Test liefert die Daten auf denselben Wegen wie der Mini-PC im Betrieb: HTTP (/kassen-verbindungen) und
 * WebSocket (/live-monitor). Geprüft wird, was auf dem Bildschirm steht.
 * Stufe 2 (06.12.2026): Fernseher-Spalte (GET /stand-geraete), Wartung „Update“ (Lebenszeichen) und „gesperrt“ (Kopplung widerrufen).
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
const { kasseZustand, miniPcZustand, fernseherZustand } = kiste.KCGeraeteLeiste;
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

// Stufe 2: Wartung „Update“ und „gesperrt“
p('Kasse: Update wartet auf Ruhepause → blau „Update“', kasseZustand({ dienst: true, gekoppelt: true, lebenszeichen: { zuletztGehoertVorSek: 4 }, update: true }).wort === 'Update' && k({ lebenszeichen: { zuletztGehoertVorSek: 4 }, update: true }) === 'blau');
p('Kasse: Update gemeldet, aber Lebenszeichen alt → rot, nicht blau', k({ lebenszeichen: { zuletztGehoertVorSek: 200 }, update: true }) === 'rot');
p('Kasse: als verloren gesperrt → blau „gesperrt“ (nicht grau)', kasseZustand({ dienst: true, gekoppelt: false, gesperrt: true }).farbe === 'blau' && kasseZustand({ dienst: true, gekoppelt: false, gesperrt: true }).wort === 'gesperrt');
p('Kasse: gesperrt, aber neu gekoppelt → normal (grün)', k({ gesperrt: true, lebenszeichen: { zuletztGehoertVorSek: 3 } }) === 'gruen');
p('Kasse: gesperrt zählt nicht, wenn der Mini-PC nicht antwortet → rot', kasseZustand({ dienst: false, gekoppelt: false, gesperrt: true }).farbe === 'rot');
// Stufe 2: Fernseher
const tv = (fernseher, o = {}) => fernseherZustand({ dienst: true, geraete: { fernseher }, ...o });
const TV = { eingerichtet: true, laeuft: true, laeuftSeitSek: 600, wartetAufFernseher: false, vomNutzerGeschlossen: false, zuletztAbrufVorSek: 12 };
p('Fernseher: vor der ersten Antwort nie grün', fernseherZustand({ dienst: null }).farbe === 'pruefen');
p('Fernseher: Abruf frisch → grün „läuft“', tv(TV).farbe === 'gruen' && tv(TV).wort === 'läuft');
p('Fernseher: nicht eingerichtet → grau', tv({ ...TV, eingerichtet: false, laeuft: false, zuletztAbrufVorSek: null }).farbe === 'grau');
p('Fernseher: nicht eingerichtet, aber jemand holt die Präsentation → grün (echt)', tv({ ...TV, eingerichtet: false, laeuft: false }).farbe === 'gruen');
p('Fernseher: bewusst geschlossen → blau „geschlossen“ (Wartung)', tv({ ...TV, laeuft: false, vomNutzerGeschlossen: true, zuletztAbrufVorSek: 400 }).farbe === 'blau');
p('Fernseher: Fernseher aus (Wächter wartet) → grau „Fernseher aus“', tv({ ...TV, laeuft: false, wartetAufFernseher: true, zuletztAbrufVorSek: 900 }).wort === 'Fernseher aus' && tv({ ...TV, laeuft: false, wartetAufFernseher: true, zuletztAbrufVorSek: 900 }).farbe === 'grau');
p('Fernseher: Präsentation offen, Abruf bleibt aus → rot', tv({ ...TV, zuletztAbrufVorSek: 200 }).farbe === 'rot');
p('Fernseher: Präsentation läuft nicht (abgestürzt) → rot', tv({ ...TV, laeuft: false, zuletztAbrufVorSek: null, laeuftSeitSek: null }).farbe === 'rot');
p('Fernseher: gerade gestartet, noch kein Abruf → „startet …“, nicht grün', tv({ ...TV, laeuftSeitSek: 10, zuletztAbrufVorSek: null }).farbe === 'pruefen');
p('Fernseher: Mini-PC kennt /stand-geraete nicht (alte Version) → unbekannt, nicht grün', fernseherZustand({ dienst: true, geraete: null }).farbe === 'pruefen');
p('Fernseher: Mini-PC antwortet nicht → rot', fernseherZustand({ dienst: false }).farbe === 'rot');
p('Fernseher zu Hause (bis Stufe 4) → unbekannt, nicht grün', tv(TV, { fernmodus: { sekundenAlt: 10 } }).farbe === 'pruefen');

// ---------------------------------------------------------------- 1b. Mini-PC: GET /stand-geraete (echte Datenbank, echter Wächter)
{
  const { openManagerDb } = require('../markt-kasse-suite/backend-source/manager-companion/db.js');
  let ManagerCompanion = null;
  try { ({ ManagerCompanion } = require('../markt-kasse-suite/backend-source/manager-companion/index.js')); } catch (e) { console.log('  Hinweis: Manager-Dienst nicht ladbar (' + e.message + ')'); }
  if (ManagerCompanion) {
    const db = openManagerDb(':memory:');
    const neu = (id, label, revoked) => db.prepare("INSERT INTO credentials (credential_id, device_instance_id, register_label, revoked, issued_at, expires_at) VALUES (?, ?, ?, ?, '2026-12-06T08:00:00Z', '2027-12-06T08:00:00Z')").run(id, 'geraet-' + id, label, revoked);
    neu('a1', 'KASSE-01', 1); neu('a2', 'KASSE-01', 0);   // Routine: alter Schlüssel ersetzt → nicht gesperrt
    neu('b1', 'KASSE-04', 1); neu('b2', 'kasse-04', 1);   // „Gerät verloren“: alles widerrufen → gesperrt
    const m = { db };
    const sg = ManagerCompanion.prototype.standGeraete.call(m);
    p('Mini-PC: /stand-geraete nennt nur vollständig widerrufene Kassen als gesperrt', sg.kassenGesperrt.length === 1 && sg.kassenGesperrt[0].toUpperCase() === 'KASSE-04', JSON.stringify(sg.kassenGesperrt));
    p('Mini-PC: ohne Startprozess ist der Fernseher unbekannt (null), nicht „in Ordnung“', sg.fernseher === null && sg.managerLaeuft === true);
    const { Fernseher } = require('../markt-kasse-suite/backend-source/fernseher.js');
    const f = new Fernseher({ einstellungsDatei: '/gibt/es/nicht.json', datenOrdner: require('os').tmpdir(), webserverPort: 8090, log: () => {}, fehlerLog: () => {}, plattform: 'linux' });
    m.standGeraeteQuelle = () => ({ fernseher: f.geraeteZustand({ zuletztAbruf: new Date(Date.now() - 12000).toISOString() }) });
    const tv2 = ManagerCompanion.prototype.standGeraete.call(m).fernseher;
    p('Mini-PC: Fernseher-Zustand aus dem Wächter (nicht eingerichtet, Abruf vor 12 s)', tv2 && tv2.eingerichtet === false && tv2.laeuft === false && tv2.zuletztAbrufVorSek === 12, JSON.stringify(tv2));
    p('Mini-PC: /stand-geraete enthält keine Inhalte (nur Technik)', Object.keys(tv2).sort().join(',') === 'eingerichtet,laeuft,laeuftSeitSek,vomNutzerGeschlossen,wartetAufFernseher,zuletztAbruf,zuletztAbrufVorSek');
    db.close();
  }
  const sf = lies('markt-kasse-suite/backend-source/serve-frontend.js'), rm = lies('markt-kasse-suite/backend-source/run-manager-service.js');
  p('Webserver meldet jeden Abruf des Fernsehers dem Startprozess (nur Uhrzeit), Datei weiter höchstens alle 5 Min.', /process\.send\(\{ art: 'tv-abruf', zuletzt:/.test(sf) && sf.includes('if (jetztMs - tvAbrufGemerkt < 300000) return;'));
  p('Startprozess gibt Wächter + Abruf an den Manager-Dienst (/stand-geraete)', rm.includes("nachricht.art === 'tv-abruf'") && rm.includes('mgr.standGeraeteQuelle = () =>'));
}

// ---------------------------------------------------------------- 2. statisch
for (const d of ['pc-manager', 'schulung/pc-manager']) {
  const h = lies(d + '/index.html');
  p(`${d}: Leiste geladen (Skript nach dem Live-Monitor, Stil dazu)`, h.indexOf('kc-geraete-leiste.js?build=1.1.0') > h.indexOf('kc-live-monitor.js?build=0.3.0') && h.includes('kc-geraete-leiste.css?build=1.1.0') && h.indexOf('kc-live-monitor.js?build=0.3.0') > 0);
  p(`${d}: dieselben Dateien wie im PC-Manager`, ['kc-geraete-leiste.js', 'kc-geraete-leiste.css', 'kc-live-monitor.js'].every((f) => lies(d + '/' + f) === lies('pc-manager/' + f)));
}
for (const d of ['pos', 'schulung/pos']) {
  p(`${d}: Lebenszeichen meldet Trainingsmodus und wartendes Update, Seite + Zwischenspeicher 0.7.0`, lies(d + '/kc-sync-live-event.js').includes('training: (typeof state') && lies(d + '/kc-sync-live-event.js').includes('update: updateWartet() })') && lies(d + '/index.html').includes('kc-sync-live-event.js?build=0.7.0') && lies(d + '/service-worker.js').includes('"./kc-sync-live-event.js?build=0.7.0"'));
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
  let tvZustand = { eingerichtet: true, laeuft: true, laeuftSeitSek: 600, wartetAufFernseher: false, vomNutzerGeschlossen: false, zuletztAbruf: new Date(Date.now() - 8000).toISOString(), zuletztAbrufVorSek: 8 };
  let standGeraeteDa = true, geraeteAbrufe = 0;
  const dienst = http.createServer((q, r) => {
    r.setHeader('Access-Control-Allow-Origin', '*');
    if (!dienstAn) { r.writeHead(503); return r.end('x'); }
    if (q.url.startsWith('/stand-geraete')) {
      geraeteAbrufe++;
      if (!standGeraeteDa) { r.writeHead(404); return r.end('x'); }
      r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end(JSON.stringify({ managerLaeuft: true, fernseher: tvZustand, kassenGesperrt: ['kasse-04'] }));
    }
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
  p('Startseite: kleine Leiste mit Mini-PC, allen aktiven Kassen und Fernseher, ohne deaktivierte', klein.length === 7 && /^Mini-PC/.test(klein[0]) && /^Fernseher/.test(klein[6]) && !klein.some((x) => /Alt/.test(x)), klein.join(' '));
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
  p('Kasse 4 blau (als verloren gesperrt, Stufe 2)', farben['Kasse 4'] === 'blau' && await pg.evaluate(() => document.querySelector('#kcGeraeteLeiste [data-schluessel="kasse:kasse-04"] .kc-gl-wort').textContent === 'gesperrt'));
  p('Fernseher grün „läuft“ (Abruf vor 8 s)', farben['Fernseher'] === 'gruen');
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
  p('Reihenfolge: Mini-PC, Kassen wie in der Kassenverwaltung, Fernseher', lage.namen.join(',') === 'Mini-PC,Kasse 1,Kasse 2,Kasse 3,Kasse 4,Kasse 5,Fernseher', lage.namen.join(','));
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

  // Fernseher: jede neue Abfrage = 1 Impuls beim Fernseher und beim Mini-PC (Stufe 2)
  await pg.evaluate(() => { window.__impulse = {}; });
  await pg.waitForTimeout(6000);
  p('Fernseher: ohne neue Abfrage kein Impuls (der alte Wert zählt nicht)', !(await pg.evaluate(() => window.__impulse['fernseher'])));
  tvZustand = { ...tvZustand, zuletztAbruf: new Date().toISOString(), zuletztAbrufVorSek: 0 };
  await pg.waitForTimeout(6000);
  imp = await pg.evaluate(() => window.__impulse);
  p('Fernseher holt die Präsentation → genau 1 Impuls beim Fernseher und beim Mini-PC, keiner bei den Kassen', imp['fernseher'] === 1 && imp['mini-pc'] === 1 && !Object.keys(imp).some((x) => x.startsWith('kasse:')), JSON.stringify(imp));
  const farbeTv = () => pg.evaluate(() => document.querySelector('#kcGeraeteLeiste [data-schluessel="fernseher"]').dataset.farbe);
  tvZustand = { ...tvZustand, laeuft: false, laeuftSeitSek: null, vomNutzerGeschlossen: true, zuletztAbrufVorSek: 300 };
  await pg.waitForTimeout(6000);
  p('Fernsehbild bewusst geschlossen → blau (Wartung)', await farbeTv() === 'blau');
  tvZustand = { ...tvZustand, laeuft: true, laeuftSeitSek: 900, vomNutzerGeschlossen: false, zuletztAbrufVorSek: 200 };
  await pg.waitForTimeout(6000);
  p('Präsentation offen, Abruf bleibt aus → rot', await farbeTv() === 'rot');
  tvZustand = { ...tvZustand, eingerichtet: false, laeuft: false, laeuftSeitSek: null, zuletztAbruf: null, zuletztAbrufVorSek: null };
  await pg.waitForTimeout(6000);
  p('kein Fernseher eingerichtet → grau „nicht eingerichtet“', await farbeTv() === 'grau');
  standGeraeteDa = false;
  await pg.waitForTimeout(6000);
  p('Mini-PC mit älterer Version (kein /stand-geraete) → Fernseher unbekannt, Kassen unverändert', await farbeTv() === 'pruefen' && await pg.evaluate(() => document.querySelector('#kcGeraeteLeiste [data-schluessel="kasse:kasse-02"]').dataset.farbe === 'gruen-blink'));
  standGeraeteDa = true;
  const vorher = geraeteAbrufe; await pg.waitForTimeout(10500);
  p('/stand-geraete im Takt der Kopplung (alle 5 s), keine Dauerschleife', geraeteAbrufe - vorher >= 1 && geraeteAbrufe - vorher <= 3, String(geraeteAbrufe - vorher));

  // Wartung: Update wartet auf Ruhepause (Lebenszeichen, Stufe 2)
  sende({ type: 'heartbeat', receivedAt: new Date().toISOString(), payload: { registerId: 'KASSE-01', update: true } });
  await pg.waitForTimeout(2500);
  p('Kasse 1 meldet wartendes Update → blau „Update“', await pg.evaluate(() => { const g = document.querySelector('#kcGeraeteLeiste [data-schluessel="kasse:kasse-01"]'); return g.dataset.farbe === 'blau' && g.querySelector('.kc-gl-wort').textContent === 'Update'; }));
  sende({ type: 'heartbeat', receivedAt: new Date().toISOString(), payload: { registerId: 'KASSE-01', update: false } });
  await pg.waitForTimeout(2500);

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
