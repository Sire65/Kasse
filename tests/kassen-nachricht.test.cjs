// KC-KASSE-NACHRICHT (Wunsch Hansi 10.12.2026: „Meldung an die Kassen senden, z. B. ‚bitte an Abmelden denken‘ mit Bestätigungsbutton“).
//   1. statisch: Modul in Kasse und Schulung gleich und geladen, Fernbefehl leitet weiter, Rechner lädt es nicht, PC-Manager/Live-Monitor.
//   2. PC-Manager: Befehl „nachricht:{id,text}“ (Text gekürzt auf 200, leer → nichts).
//   3. ECHTER Manager-Dienst: Einreihen meldet „nachricht_gesendet“, zählt nicht als „zuletzt gesehen“, Kasse holt den Befehl unverändert ab.
//   4. Browser: Nachricht wartet, solange kassiert wird; dann pulsierendes Fenster, Text nie als HTML, „✓ Gelesen“ meldet zurück, Neustart-fest.
// Aufruf: node tests/kassen-nachricht.test.cjs
const fs = require('fs'), path = require('path'), vm = require('vm'), http = require('http');
const W = path.join(__dirname, '..'), read = (p) => fs.readFileSync(path.join(W, p), 'utf8');
let fehler = 0; const pruefe = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z !== '' ? '  [' + z + ']' : ''}`); if (!b) fehler++; };

const modul = read('pos/kc-kassen-nachricht.js');
pruefe('Modul: Kasse = Schulung', modul === read('schulung/pos/kc-kassen-nachricht.js'));
for (const d of ['pos', 'schulung/pos']) {
  pruefe(`${d}: Modul + Fernbefehl 1.3.0 geladen`, read(d + '/index.html').includes('kc-kassen-nachricht.js?build=1.1.0') && read(d + '/index.html').includes('kc-sync-remote-command.js?build=1.5.0'));
  pruefe(`${d}: Modul offline verfügbar`, read(d + '/service-worker.js').includes('"./kc-kassen-nachricht.js?build=1.1.0"'));
  pruefe(`${d}: Fernbefehl „nachricht:“ geht an das Modul, sonst „nicht möglich“`, /startsWith\('nachricht:'\)[\s\S]{0,400}KCKassenNachricht\?\.empfange\?\.\(daten\.befehl\)[\s\S]{0,200}'nachricht_status'/.test(read(d + '/kc-sync-remote-command.js')));
}
pruefe('Rechner lädt das Modul nicht', read('tools/rechner-bauen.cjs').includes("'kc-kassen-nachricht.js',") && !read('rechner/index.html').includes('kc-kassen-nachricht.js'));
const ac = read('pc-manager/kc-admin-center.js');
pruefe('PC-Manager: Admin-Center gleich in Schulung, neu geladen', ac === read('schulung/pc-manager/kc-admin-center.js') && ['pc-manager', 'schulung/pc-manager'].every((d) => read(d + '/index.html').includes('kc-admin-center.js?build=1.2.0')));
pruefe('PC-Manager: Vorlagen Abmelden / PC herunterfahren', ac.includes("'Bitte ans Abmelden denken (Zeiterfassung)'") && ac.includes("'Bitte heute Abend den PC herunterfahren'"));
const lm = read('pc-manager/kc-live-monitor.js');
for (const t of ['nachricht_gesendet', 'nachricht_angezeigt', 'nachricht_bestaetigt']) pruefe(`Live-Monitor: Zeile und Filter ${t}`, lm.includes(`${t}: [`) && lm.includes(`<option value="${t}">`));

// ---- 2. PC-Manager: Befehl bauen ----
const sb = { window: {}, document: { readyState: 'loading', addEventListener() {} }, localStorage: { getItem: () => null }, fetch: async () => ({ ok: true }), AbortSignal };
sb.window = sb; vm.runInNewContext(ac, sb);
const { nachrichtBefehl } = sb.KCAdminNachricht;
const b1 = nachrichtBefehl('  Bitte   heute Abend den PC herunterfahren ', new Date('2026-12-10T19:00:00Z'));
const d1 = JSON.parse(b1.slice(10));
pruefe('Befehl: „nachricht:“ + id + bereinigter Text', b1.startsWith('nachricht:') && /^n-/.test(d1.id) && d1.text === 'Bitte heute Abend den PC herunterfahren' && d1.um === '2026-12-10T19:00:00.000Z', b1);
pruefe('Befehl: höchstens 200 Zeichen', JSON.parse(nachrichtBefehl('x'.repeat(500)).slice(10)).text.length === 200);
pruefe('Befehl: leerer Text → nichts', nachrichtBefehl('   ') === null);

(async () => {
  // ---- 3. Manager-Dienst ----
  let ManagerCompanion = null;
  try { ({ ManagerCompanion } = require(path.join(W, 'markt-kasse-suite/backend-source/manager-companion'))); } catch (e) { console.log('  ueberspringen (Teil 3): Pakete des Manager-Dienstes fehlen'); }
  if (ManagerCompanion) {
    const dienst = new ManagerCompanion({ dbPath: ':memory:' });
    dienst.broadcastLiveEvent = () => {};
    const port = 47000 + Math.floor(Math.random() * 900);
    dienst._setupLiveMonitor(port);
    await new Promise((r) => setTimeout(r, 300));
    const senden = (koerper) => new Promise((ok) => { const q = http.request({ host: '127.0.0.1', port, path: '/remote-command/queue', method: 'POST', headers: { 'Content-Type': 'application/json' } }, (a) => { let d = ''; a.on('data', (c) => d += c); a.on('end', () => ok([a.statusCode, d])); }); q.end(JSON.stringify(koerper)); });
    const [st] = await senden({ registerId: 'KASSE-01', command: b1 });
    pruefe('Einreihen: angenommen', st === 200, st);
    const z = dienst.db.prepare("SELECT register_id, payload FROM live_event_log WHERE type = 'nachricht_gesendet'").all();
    const p = JSON.parse(z[0]?.payload || '{}');
    pruefe('„nachricht_gesendet“ mit Kasse, Text, Kennung, Quelle mini-pc', z.length === 1 && z[0].register_id === 'KASSE-01' && p.text === d1.text && p.nachrichtId === d1.id && p.quelle === 'mini-pc', JSON.stringify(z));
    await senden({ registerId: 'KASSE-01', command: 'reload_stammdaten' });
    pruefe('anderer Fernbefehl meldet keine Nachricht', dienst.db.prepare("SELECT COUNT(*) n FROM live_event_log WHERE type = 'nachricht_gesendet'").get().n === 1);
    dienst._authenticate = () => ({ ok: true, row: { register_label: 'kasse-01', device_instance_id: 'g1' } });
    let antwort = null; const res = { writeHead() {}, setHeader() {}, end(d) { antwort = JSON.parse(d); } };
    dienst._remoteCommandPoll({ headers: {}, socket: {} }, res);
    pruefe('Kasse holt den Befehl unverändert ab', antwort?.befehl === b1, antwort?.befehl);
    pruefe('zählt nicht als „zuletzt gesehen“ der Kasse', read('markt-kasse-suite/backend-source/manager-companion/index.js').includes("'nachricht_gesendet') GROUP BY register_id"));
    try { dienst._liveMonitorServer?.close?.(); dienst._wss?.close?.(); } catch (e) { /* egal */ }
  }

  // ---- 4. Browser ----
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('  ueberspringen (Teil 4): Playwright nicht installiert'); return ende(); }
  const browser = await chromium.launch();
  const seite = await browser.newPage();
  await seite.route('**/*', (r) => r.request().url().startsWith('http://kasse.test/') ? r.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body><h1>Kasse</h1></body></html>' }) : r.abort());
  await seite.goto('http://kasse.test/');
  const vorbereiten = async () => seite.evaluate((code) => {
    window.state = { cart: [{ id: 'A1' }], master: {}, discount: {} };
    window.gesendet = [];
    window.KCSyncConnection = { config: { registerId: 'KASSE-01' } };
    window.KCSyncLiveEvent = { send: (art, p) => window.gesendet.push([art, p]) };
    (0, eval)(code);
  }, modul);
  await vorbereiten();
  const befehl = 'nachricht:' + JSON.stringify({ id: 'n-test-1', text: 'Bitte ans <b>Abmelden</b> denken' });
  const ok = await seite.evaluate((b) => window.KCKassenNachricht.empfange(b), befehl);
  await seite.waitForTimeout(500);
  pruefe('empfangen und gemerkt', ok === true && await seite.evaluate(() => window.KCKassenNachricht.offene().length === 1));
  pruefe('während kassiert wird: kein Fenster', await seite.locator('#kcKassenNachricht').count() === 0);
  pruefe('ungültiger Befehl wird nicht angenommen', await seite.evaluate(() => window.KCKassenNachricht.empfange('nachricht:{kaputt') === false && window.KCKassenNachricht.empfange('sperren') === false));
  await seite.reload(); await vorbereiten(); // Neustart: Nachricht bleibt
  pruefe('überlebt einen Neustart', await seite.evaluate(() => window.KCKassenNachricht.offene().length === 1));
  await seite.evaluate(() => { window.state.cart = []; });
  await seite.waitForSelector('#kcKassenNachricht', { timeout: 6000 });
  pruefe('Warenkorb leer → Fenster erscheint', true);
  pruefe('Text wird nie als HTML eingesetzt', await seite.locator('#kcKassenNachricht .kc-kn-text').textContent() === 'Bitte ans <b>Abmelden</b> denken' && await seite.locator('#kcKassenNachricht .kc-kn-text b').count() === 0);
  pruefe('Fenster pulsiert', (await seite.locator('#kcKassenNachricht .kc-kn-ok').evaluate((e) => getComputedStyle(e).animationName)) === 'kcKnPuls');
  pruefe('„angezeigt“ gemeldet', await seite.evaluate(() => JSON.stringify(window.gesendet)) === JSON.stringify([['nachricht_angezeigt', { registerId: 'KASSE-01', nachrichtId: 'n-test-1', text: 'Bitte ans <b>Abmelden</b> denken' }]]));
  await seite.screenshot({ path: path.join(require('os').tmpdir(), 'kassen-nachricht.png') });
  await seite.click('#kcKassenNachricht .kc-kn-ok');
  await seite.waitForTimeout(300);
  const g = await seite.evaluate(() => window.gesendet);
  pruefe('„✓ Gelesen“: Fenster zu, gemeldet, nicht mehr offen', await seite.locator('#kcKassenNachricht').count() === 0 && g[1]?.[0] === 'nachricht_bestaetigt' && g[1][1].nachrichtId === 'n-test-1'
    && await seite.evaluate(() => window.KCKassenNachricht.offene().length === 0), JSON.stringify(g));
  await seite.evaluate((b) => window.KCKassenNachricht.empfange(b), befehl);
  await seite.waitForTimeout(500);
  pruefe('dieselbe Nachricht zweimal → nur einmal gezeigt (bis Gelesen)', await seite.locator('#kcKassenNachricht').count() === 1);
  await browser.close();
  ende();
})().catch((e) => { console.log('FEHLER', e.message); fehler++; ende(); });
function ende() { console.log(fehler ? `\n${fehler} FEHLER` : '\nKassen-Nachricht: alles OK'); process.exit(fehler ? 1 : 0); }
