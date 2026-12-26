// KC-KASSE-MITGLIEDER-NACHRICHT (Wunsch Hansi 11.12.2026: „Mitgliedern eine Nachricht senden, wenn sie sich an der Kasse anmelden –
// einzeln, alle, Gruppen“; Konzept KONZEPT_MITGLIEDER_NACHRICHT.md).
//   1. statisch: Kasse/Schulung 1.1.0, Fernbefehl „nachricht_gelesen:“ vor „nachricht:“, Admin-Center/Live-Monitor gleich in Schulung.
//   2. PC-Manager: Befehl mit „an“ (alle / Nummern / Pseudonyme), niemand gewählt → nichts, Ablauf, Empfänger- und Gruppenliste.
//   3. ECHTER Manager-Dienst: persönliche Nachricht ohne Text im Protokoll; gelesen an Kasse 1 → „nachricht_gelesen:“ nur an Kasse 2.
//   4. Browser: wartet auf die Anmeldung des Empfängers, „Für <Pseudonym>“, alle = jeder einmal, anderswo gelesen, Ablauf, Vorrang Kasse.
// Aufruf: node tests/mitglieder-nachricht.test.cjs
const fs = require('fs'), path = require('path'), vm = require('vm');
const W = path.join(__dirname, '..'), read = (p) => fs.readFileSync(path.join(W, p), 'utf8');
let fehler = 0; const pruefe = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z !== '' ? '  [' + z + ']' : ''}`); if (!b) fehler++; };

// ---- 1. statisch ----
const modul = read('pos/kc-kassen-nachricht.js');
pruefe('Modul 1.1.0, Kasse = Schulung', modul.includes("BUILD = '1.1.0'") && modul === read('schulung/pos/kc-kassen-nachricht.js'));
for (const d of ['pos', 'schulung/pos']) {
  const rc = read(d + '/kc-sync-remote-command.js');
  pruefe(`${d}: „nachricht_gelesen:“ wird VOR „nachricht:“ geprüft und an das Modul gegeben`,
    rc.indexOf("startsWith('nachricht_gelesen:')") > 0 && rc.indexOf("startsWith('nachricht_gelesen:')") < rc.indexOf("startsWith('nachricht:')") && rc.includes('KCKassenNachricht?.gelesenAnderswo?.(daten.befehl)'));
  pruefe(`${d}: neue Builds geladen und offline`, read(d + '/index.html').includes('kc-kassen-nachricht.js?build=1.1.0') && read(d + '/service-worker.js').includes('"./kc-sync-remote-command.js?build=1.8.4"'));
}
pruefe('Fernbefehl Kasse = Schulung', read('pos/kc-sync-remote-command.js') === read('schulung/pos/kc-sync-remote-command.js'));
const ac = read('pc-manager/kc-admin-center.js');
pruefe('Verwaltung (kc-admin-center) 1.2.1 in beiden PC-Managern, gleich', ac === read('schulung/pc-manager/kc-admin-center.js') && ['pc-manager', 'schulung/pc-manager'].every((d) => read(d + '/index.html').includes('kc-admin-center.js?build=1.2.3')));
pruefe('Admin-Center: Wahl „An die Kasse“ / „An Mitglieder“', ac.includes('value="kasse"') && ac.includes('value="mitglieder"') && ac.includes('Alle, die sich anmelden'));
pruefe('Dienstplan-Brücke gibt den letzten Plan heraus (nur Pseudonyme)', read('pc-manager/kc-dienstplan-manager.js').includes('letzteSchichten: () => letzteSchichten.slice()'));
const lm = read('pc-manager/kc-live-monitor.js');
pruefe('Live-Monitor 0.8.0: persönliche Nachricht ohne Text, „für <Pseudonym>“', lm.includes("version: '0.9.1'") && lm.includes('function nachrichtPersoenlich') && lm === read('schulung/pc-manager/kc-live-monitor.js'));
const mc = read('markt-kasse-suite/backend-source/manager-companion/index.js');
pruefe('Manager-Dienst: Gelesen wird nach Live-Meldung verteilt', /ereignis\.type === 'nachricht_bestaetigt' && ereignis\.payload\.persoenlich\) this\._nachrichtGelesenVerteilen/.test(mc));
const wf = read('.github/workflows/kassen-marktbetrieb.yml');
pruefe('Test läuft im Ablauf „Kassen-Marktbetrieb“', wf.includes('node tests/mitglieder-nachricht.test.cjs') && wf.includes("'tests/mitglieder-nachricht.test.cjs'"));

// ---- 2. PC-Manager ----
const leute = [
  { id: 'kc-0007', type: 'member', displayName: 'Einhorn', credential: 'KC-0007', active: true },
  { id: 'kc-0001', type: 'member', displayName: 'Maja', credential: 'KC-0001', active: true },
  { id: 'h-1', type: 'helper', displayName: 'Flitzer', credential: 'TC-abc', active: true },
  { id: 'kc-0009', type: 'member', displayName: 'Tigger', credential: 'KC-0009', active: false },
];
const speicher = {};
const sb = { window: {}, document: { readyState: 'loading', addEventListener() {} }, localStorage: { getItem: (k) => speicher[k] ?? null, setItem: (k, v) => { speicher[k] = String(v); } },
  fetch: async () => ({ ok: true }), AbortSignal, console,
  KCTimeClockManager: { kassenPaket: () => ({ people: leute }) },
  KCMitgliedsdaten: { 'KC-0007': { name: 'Testname Sieben' } },
  KCDienstplanManager: { letzteSchichten: () => [] } };
sb.window = sb; vm.runInNewContext(ac, sb);
const N = sb.KCAdminNachricht;
const jetzt = new Date('2026-12-11T15:00:00');
const roh = (b) => JSON.parse(b.slice(10));
pruefe('ohne Empfänger: Nachricht an die Kasse wie bisher (kein „an“)', !('an' in roh(N.nachrichtBefehl('Hallo', jetzt))));
const bAlle = roh(N.nachrichtBefehl('Danke!', jetzt, { an: { alle: true }, tage: 3 }));
pruefe('alle: an.alle, von Kassenwart, Ablauf 3 Tage', bAlle.an.alle === true && bAlle.von === 'Kassenwart' && Date.parse(bAlle.bis) - jetzt.getTime() === 3 * 864e5, JSON.stringify(bAlle));
const bNr = roh(N.nachrichtBefehl('Bitte melden', jetzt, { an: { nr: ['kc-0007', 'KC-0007', 'Unsinn'], ps: [' Flitzer '] }, tage: 0 }));
pruefe('einzeln: Nummern bereinigt/eindeutig, Pseudonym ohne Nummer', JSON.stringify(bNr.an) === JSON.stringify({ nr: ['KC-0007'], ps: ['Flitzer'] }), JSON.stringify(bNr.an));
const bis0 = new Date(bNr.bis);
pruefe('„nur heute“ = bis 23:59 Uhr', bis0.getHours() === 23 && bis0.getMinutes() === 59 && bis0.getDate() === jetzt.getDate());
pruefe('niemand ausgewählt → nichts senden (nie still an alle)', N.nachrichtBefehl('x', jetzt, { an: { nr: [], ps: [] } }) === null);
const liste = N.empfaengerListe();
pruefe('Empfängerliste: aktive Personen, Nummer bzw. Pseudonym, Klarname nur im Manager', liste.length === 3 && liste.find((p) => p.key === 'KC-0007')?.klar === 'Testname Sieben' && liste.some((p) => p.key === 'ps:flitzer') && !liste.some((p) => p.nr === 'KC-0009'), JSON.stringify(liste));
const heute = `${jetzt.getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`;
const heuteEcht = (() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })();
sb.KCDienstplanManager.letzteSchichten = () => [{ date: heuteEcht, pseudonym: 'Einhorn', area: 'Ausschank' }, { date: heuteEcht, pseudonym: 'Unbekannt', area: 'Küche' }, { date: '2020-01-01', pseudonym: 'Maja', area: 'Küche' }];
speicher.kcm_nachricht_gruppen_v1 = JSON.stringify([{ name: 'Aufbau', keys: ['KC-0001'] }]);
const g = N.gruppenListe(liste);
const gid = (id) => g.find((x) => x.id === id);
pruefe('Gruppen: Vereinsmitglieder / Helfer', JSON.stringify(gid('art:mitglied')?.keys) === JSON.stringify(['KC-0007', 'KC-0001']) && JSON.stringify(gid('art:helfer')?.keys) === JSON.stringify(['ps:flitzer']), JSON.stringify(g));
pruefe('Gruppen: heute im Dienst (nur heute) und je Bereich', JSON.stringify(gid('dienst:heute')?.keys) === JSON.stringify(['KC-0007', 'ps:unbekannt']) && JSON.stringify(gid('dienst:Ausschank')?.keys) === JSON.stringify(['KC-0007']) && !!gid('dienst:Küche'));
pruefe('Gruppen: eigene gespeicherte Gruppe', gid('eigen:Aufbau')?.eigen === true && gid('eigen:Aufbau').keys[0] === 'KC-0001');
N.wahl.alle = false; N.wahl.personen.clear(); ['KC-0007', 'ps:flitzer'].forEach((k) => N.wahl.personen.add(k));
pruefe('Auswahl → an {nr, ps}', JSON.stringify(N.anAusWahl()) === JSON.stringify({ nr: ['KC-0007'], ps: ['flitzer'] }), JSON.stringify(N.anAusWahl()));
void heute;

(async () => {
  // ---- 3. Manager-Dienst ----
  let ManagerCompanion = null;
  try { ({ ManagerCompanion } = require(path.join(W, 'markt-kasse-suite/backend-source/manager-companion'))); } catch (e) { console.log('  ueberspringen (Teil 3): Pakete des Manager-Dienstes fehlen'); }
  if (ManagerCompanion) {
    const http = require('http');
    const dienst = new ManagerCompanion({ dbPath: ':memory:' });
    dienst.broadcastLiveEvent = () => {};
    const port = 47000 + Math.floor(Math.random() * 900);
    dienst._setupLiveMonitor(port);
    await new Promise((r) => setTimeout(r, 300));
    const senden = (koerper) => new Promise((ok) => { const q = http.request({ host: '127.0.0.1', port, path: '/remote-command/queue', method: 'POST', headers: { 'Content-Type': 'application/json' } }, (a) => { a.resume(); a.on('end', () => ok(a.statusCode)); }); q.end(JSON.stringify(koerper)); });
    const befehl = N.nachrichtBefehl('Geheimer Text', new Date(), { an: { nr: ['KC-0007', 'KC-0001'] }, tage: 7 });
    const id = roh(befehl).id;
    for (const k of ['KASSE-01', 'KASSE-02']) await senden({ registerId: k, command: befehl });
    const z = dienst.db.prepare("SELECT payload FROM live_event_log WHERE type = 'nachricht_gesendet'").all().map((x) => JSON.parse(x.payload));
    pruefe('Protokoll: persönlich, an 2 Mitglieder, OHNE Text', z.length === 2 && z.every((p) => p.persoenlich === true && p.empfaenger === '2' && !('text' in p) && p.nachrichtId === id), JSON.stringify(z));
    await senden({ registerId: 'KASSE-03', command: 'reload_stammdaten' });
    dienst._authenticate = () => ({ ok: true, row: { register_label: 'KASSE-01', device_instance_id: 'g1', credential_id: 'c1' } });
    const res = { writeHead() {}, setHeader() {}, end() {} };
    dienst._liveEvent({ headers: {}, socket: {} }, res, { type: 'nachricht_bestaetigt', payload: { registerId: 'KASSE-01', nachrichtId: id, persoenlich: true, fuer: 'Einhorn', nr: 'KC-0007', schluessel: 'KC-0007' } });
    const neu = dienst.db.prepare("SELECT register_id, command FROM remote_commands WHERE command LIKE 'nachricht_gelesen:%'").all();
    pruefe('gelesen an Kasse 1 → nur Kasse 2 erfährt es (nicht Kasse 1, nicht Kasse 3)', neu.length === 1 && neu[0].register_id === 'KASSE-02' && neu[0].command === 'nachricht_gelesen:' + JSON.stringify({ id, k: 'KC-0007' }), JSON.stringify(neu));
    dienst._liveEvent({ headers: {}, socket: {} }, res, { type: 'nachricht_bestaetigt', payload: { registerId: 'KASSE-01', nachrichtId: 'n-andere', text: 'x' } });
    pruefe('Nachricht an die Kasse (nicht persönlich) verteilt nichts', dienst.db.prepare("SELECT COUNT(*) n FROM remote_commands WHERE command LIKE 'nachricht_gelesen:%'").get().n === 1);
    pruefe('ungültige Kennung wird nicht in die Abfrage übernommen', dienst._nachrichtGelesenVerteilen({ nachrichtId: 'x"%', schluessel: 'KC-0007' }) === 0);
    try { dienst._liveMonitorServer?.close?.(); dienst._wss?.close?.(); } catch (e) { /* egal */ }
  }

  // ---- 4. Browser ----
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('  ueberspringen (Teil 4): Playwright nicht installiert'); return ende(); }
  const browser = await chromium.launch();
  const seite = await browser.newPage();
  await seite.route('**/*', (r) => r.request().url().startsWith('http://kasse.test/') ? r.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body><h1>Kasse</h1></body></html>' }) : r.abort());
  await seite.goto('http://kasse.test/');
  const vorbereiten = async () => seite.evaluate((code) => {
    window.state = { cart: [], master: { operatorName: 'Team', operatorProfiles: [{ id: 'team', name: 'Team' }, { id: 'kc-0007', name: 'Einhorn', memberNo: 'KC-0007' }, { id: 'kc-0001', name: 'Maja', memberNo: 'KC-0001' }, { id: 'flitzer', name: 'Flitzer' }] }, discount: {} };
    window.gesendet = [];
    window.KCSyncConnection = { config: { registerId: 'KASSE-01' } };
    window.KCSyncLiveEvent = { send: (art, p) => window.gesendet.push([art, p]) };
    (0, eval)(code);
  }, modul);
  await vorbereiten();
  const B = (o) => 'nachricht:' + JSON.stringify(o);
  const anmelden = (name) => seite.evaluate((n) => { window.state.master.operatorName = n; window.KCKassenNachricht.pruefe(); }, name);
  const fenster = () => seite.locator('#kcKassenNachricht');
  const gelesen = async () => { await seite.click('#kcKassenNachricht .kc-kn-ok'); await seite.waitForTimeout(200); };

  pruefe('ungültiges „an“ wird abgelehnt', await seite.evaluate((b) => window.KCKassenNachricht.empfange(b), B({ id: 'n-x', text: 'x', an: { nr: ['quatsch'] } })) === false);
  await seite.evaluate((b) => window.KCKassenNachricht.empfange(b), B({ id: 'n-1', text: 'Bitte <i>melden</i>', an: { nr: ['KC-0007'] }, von: 'Clubleitung' }));
  await seite.waitForTimeout(300);
  pruefe('„Team“ angemeldet: persönliche Nachricht wartet', await fenster().count() === 0 && await seite.evaluate(() => window.KCKassenNachricht.offene().length === 1));
  await anmelden('Maja');
  pruefe('anderer Bediener (Maja): nichts', await fenster().count() === 0);
  await seite.evaluate(() => { window.state.cart = [{ id: 'A' }]; });
  await anmelden('Einhorn');
  pruefe('Einhorn angemeldet, aber es wird kassiert: noch nichts', await fenster().count() === 0);
  await seite.evaluate(() => { window.state.cart = []; window.KCKassenNachricht.pruefe(); });
  pruefe('Kasse frei: „Nachricht für Einhorn“, von Clubleitung, Text nie als HTML', await fenster().count() === 1
    && await seite.locator('#kcKassenNachricht .kc-kn-titel').textContent() === 'Nachricht für Einhorn'
    && await seite.locator('#kcKassenNachricht .kc-kn-von').textContent() === 'von Clubleitung'
    && await seite.locator('#kcKassenNachricht .kc-kn-text').textContent() === 'Bitte <i>melden</i>' && await seite.locator('#kcKassenNachricht .kc-kn-text i').count() === 0);
  await seite.screenshot({ path: path.join(require('os').tmpdir(), 'mitglieder-nachricht.png') });
  pruefe('„angezeigt“ ohne Text, mit Pseudonym und Nummer', await seite.evaluate(() => JSON.stringify(window.gesendet)) === JSON.stringify([['nachricht_angezeigt', { registerId: 'KASSE-01', nachrichtId: 'n-1', persoenlich: true, fuer: 'Einhorn', nr: 'KC-0007', schluessel: 'KC-0007' }]]));
  await gelesen();
  pruefe('„✓ Gelesen“: gemeldet (ohne Text), einziger Empfänger → Nachricht erledigt', await fenster().count() === 0
    && await seite.evaluate(() => window.gesendet[1][0] === 'nachricht_bestaetigt' && !('text' in window.gesendet[1][1]) && window.KCKassenNachricht.offene().length === 0));

  // alle: jeder genau einmal
  await seite.evaluate((b) => window.KCKassenNachricht.empfange(b), B({ id: 'n-alle', text: 'Danke an alle!', an: { alle: true } }));
  await seite.waitForTimeout(200);
  pruefe('alle: Einhorn (noch angemeldet) sieht sie', await fenster().count() === 1);
  await gelesen();
  await anmelden('Einhorn');
  pruefe('alle: Einhorn nicht noch einmal', await fenster().count() === 0);
  await anmelden('Flitzer');
  pruefe('alle: Flitzer (ohne Mitgliedsnummer) sieht sie', await fenster().count() === 1 && await seite.locator('#kcKassenNachricht .kc-kn-titel').textContent() === 'Nachricht für Flitzer');
  await gelesen();
  await anmelden('Team');
  pruefe('alle: „Team“ sieht sie nie, sie bleibt bis zum Ablauf', await fenster().count() === 0 && await seite.evaluate(() => window.KCKassenNachricht.offene().some((n) => n.id === 'n-alle')));

  // anderswo gelesen (Pseudonym) + Neustart
  await seite.evaluate((b) => window.KCKassenNachricht.empfange(b), B({ id: 'n-ps', text: 'Für Maja und Flitzer', an: { nr: ['KC-0001'], ps: ['Flitzer'] } }));
  await seite.reload(); await vorbereiten();
  pruefe('überlebt einen Neustart', await seite.evaluate(() => window.KCKassenNachricht.offene().some((n) => n.id === 'n-ps')));
  pruefe('„nachricht_gelesen:“ wird angenommen', await seite.evaluate(() => window.KCKassenNachricht.gelesenAnderswo('nachricht_gelesen:' + JSON.stringify({ id: 'n-ps', k: 'KC-0001' }))
    && window.KCKassenNachricht.gelesenAnderswo('nachricht_gelesen:' + JSON.stringify({ id: 'n-alle', k: 'KC-0001' }))) === true); // Maja hat auch „alle“ schon anderswo gelesen
  await anmelden('Maja');
  pruefe('an anderer Kasse gelesen → hier nicht mehr', await fenster().count() === 0);
  await anmelden('Flitzer');
  pruefe('der andere Empfänger sieht sie weiterhin', await fenster().count() === 1);
  await gelesen();
  pruefe('beide gelesen → erledigt', await seite.evaluate(() => !window.KCKassenNachricht.offene().some((n) => n.id === 'n-ps')));

  // Ablauf und Vorrang der Nachricht an die Kasse
  await anmelden('Team');
  await seite.evaluate((b) => window.KCKassenNachricht.empfange(b), B({ id: 'n-alt', text: 'zu spät', an: { nr: ['KC-0007'] }, bis: '2020-01-01T00:00:00Z' }));
  await anmelden('Einhorn');
  pruefe('abgelaufen → nie gezeigt und still entfernt', await fenster().count() === 0 && await seite.evaluate(() => !window.KCKassenNachricht.offene().some((n) => n.id === 'n-alt')));
  await anmelden('Team');
  await seite.evaluate((bs) => bs.forEach((b) => window.KCKassenNachricht.empfange(b)), [B({ id: 'n-p2', text: 'persönlich', an: { nr: ['KC-0007'] } }), B({ id: 'n-k', text: 'An die Kasse' })]);
  await seite.waitForTimeout(200);
  await gelesen(); // „An die Kasse“ kommt zuerst (auch bei „Team“)
  await anmelden('Einhorn');
  pruefe('Nachricht an die Kasse zuerst, danach die persönliche', await seite.locator('#kcKassenNachricht .kc-kn-text').textContent() === 'persönlich');
  await browser.close();
  ende();
})().catch((e) => { console.log('FEHLER', e.message); fehler++; ende(); });
function ende() { console.log(fehler ? `\n${fehler} FEHLER` : '\nMitglieder-Nachricht: alles OK'); process.exit(fehler ? 1 : 0); }
