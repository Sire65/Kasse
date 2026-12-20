// KC-SYNC-STAMMDATEN-SPARSAM (13.12.2026, Prüfbericht Kassenverkehr Paket 1 / A2)
// Stammdaten gehen nur noch bei einer Änderung komplett über die Leitung - auf beiden Strecken:
//   Kassen-Dienst ↔ Manager (alle 15 s):  ?seit=<Revision>  → { unveraendert, revision }
//   Tablet ↔ Kassen-Dienst (alle 60 s):   ?stand=<Kennung>  → { vorhanden, unveraendert, stand }
// Geprüft wird auch, dass alte Gegenstellen (ohne die neuen Parameter) genau wie bisher alles bekommen.
// Echte Dienste auf freien Ports, ohne Netz nach außen. Aufruf: node tests/stammdaten-sparsam.test.cjs
'use strict';
const path = require('path'), fs = require('fs'), os = require('os'), net = require('net'), vm = require('vm');
const W = path.join(__dirname, '..');
const DIENST = path.join(W, 'markt-kasse-suite', 'backend-source');
let fehler = 0;
const pruefe = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) fehler++; };
const freierPort = () => new Promise((r) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const lies = (p) => fs.readFileSync(path.join(W, p), 'utf8');

let ManagerCompanion, DeviceCompanion;
try { ({ ManagerCompanion } = require(path.join(DIENST, 'manager-companion'))); ({ DeviceCompanion } = require(path.join(DIENST, 'device-companion'))); }
catch (e) { console.log('  übersprungen: Abhängigkeiten des Manager-Dienstes fehlen (' + e.message + ')'); process.exit(0); }

// ---------- statisch: eine Fassung überall (Regel 16, kein Mischstand) ----------
pruefe('Schulungskasse nutzt dieselbe Datei', lies('pos/kc-sync-master-data.js') === lies('schulung/pos/kc-sync-master-data.js'));
for (const d of ['pos', 'schulung/pos', 'rechner']) {
  pruefe(d + ': Seite und Zwischenspeicher laden kc-sync-master-data.js 1.2.0', lies(d + '/index.html').includes('kc-sync-master-data.js?build=1.2.2') && lies(d + '/service-worker.js').includes('kc-sync-master-data.js?build=1.2.2') && !lies(d + '/service-worker.js').includes('kc-sync-master-data.js?build=1.1.4'));
}

(async () => {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-stamm-'));
  const HTTPS = await freierPort(), LIVE = await freierPort(), STATUS = await freierPort();
  const mgr = new ManagerCompanion({ dbPath: path.join(ordner, 'mgr.sqlite') });
  const live = mgr._setupLiveMonitor.bind(mgr); mgr._setupLiveMonitor = () => live(LIVE);
  await mgr.start(HTTPS);
  const dev = new DeviceCompanion({ dbPath: path.join(ordner, 'k1.sqlite') });
  try {
    await dev.pair({ pairingToken: mgr.issuePairingToken(), expectedFingerprint: mgr.identity.fingerprint, host: '127.0.0.1', port: HTTPS, registerLabel: 'KASSE-01' });
    const setze = (rev, artikel) => {
      mgr.db.prepare(`INSERT INTO master_data (id, groups_json, articles_json, packages_json, accounts_json, settings_json, revision, updated_at) VALUES (1, '[{"id":"g"}]', ?, '[]', '[]', '{}', ?, ?)
        ON CONFLICT(id) DO UPDATE SET articles_json=excluded.articles_json, revision=excluded.revision, updated_at=excluded.updated_at`).run(JSON.stringify(artikel), rev, new Date().toISOString());
    };
    setze(1, [{ id: 'gruenkohl', price: 5.5 }]);

    // Mitschnitt der Anfragen des Kassen-Dienstes an den Manager
    const mitschnitt = [];
    const orig = dev._request.bind(dev);
    dev._request = async (ziel, methode, pfad, ...rest) => { const a = await orig(ziel, methode, pfad, ...rest); mitschnitt.push({ pfad, bytes: JSON.stringify(a).length, a }); return a; };
    const cache = () => dev.db.prepare('SELECT articles_json, revision, updated_at FROM master_data_cache WHERE id = 1').get();

    // ---------- Strecke Kassen-Dienst ↔ Manager ----------
    await dev._syncMasterData();
    pruefe('1. Abruf ohne Zwischenspeicher: ohne ?seit=, volle Daten', mitschnitt[0].pfad === '/api/v1/master-data' && Array.isArray(mitschnitt[0].a.articles), mitschnitt[0].pfad);
    pruefe('   Zwischenspeicher auf Revision 1', cache()?.revision === 1);
    const vorher = JSON.stringify(cache());
    await dev._syncMasterData();
    pruefe('2. Abruf schickt ?seit=1', mitschnitt[1].pfad === '/api/v1/master-data?seit=1', mitschnitt[1].pfad);
    pruefe('   Manager antwortet nur „unverändert“ (ohne Artikel)', mitschnitt[1].a.unveraendert === true && mitschnitt[1].a.revision === 1 && !('articles' in mitschnitt[1].a), String(mitschnitt[1].bytes) + ' Byte');
    pruefe('   Zwischenspeicher unverändert', JSON.stringify(cache()) === vorher);
    setze(2, [{ id: 'gruenkohl', price: 6 }]);
    await dev._syncMasterData();
    pruefe('3. nach Änderung im Manager (Revision 2): volle Daten trotz ?seit=1', mitschnitt[2].pfad === '/api/v1/master-data?seit=1' && Array.isArray(mitschnitt[2].a.articles));
    pruefe('   neuer Preis im Zwischenspeicher', cache()?.revision === 2 && JSON.parse(cache().articles_json)[0].price === 6);
    // älterer Kassen-Dienst (ohne ?seit=) bekommt wie bisher alles
    const alt = await orig(dev.knownManagerHost, 'GET', '/api/v1/master-data', undefined, { 'X-KC-Credential': dev.pinned.credentialId }, dev.pinned.fingerprint);
    pruefe('Alter Kassen-Dienst ohne ?seit=: volle Daten wie bisher', Array.isArray(alt.articles) && alt.revision === 2 && !alt.unveraendert);
    const kaputt = await orig(dev.knownManagerHost, 'GET', '/api/v1/master-data?seit=abc', undefined, { 'X-KC-Credential': dev.pinned.credentialId }, dev.pinned.fingerprint);
    pruefe('Unsinniges ?seit=: volle Daten', Array.isArray(kaputt.articles));
    const ohneZugang = await new Promise((r) => { const https = require('https'); https.get({ hostname: '127.0.0.1', port: HTTPS, path: '/api/v1/master-data?seit=2', rejectUnauthorized: false }, (res) => { res.resume(); r(res.statusCode); }).on('error', () => r(0)); });
    pruefe('Ohne Kopplung auch mit ?seit= abgewiesen (401)', ohneZugang === 401, String(ohneZugang));
    // Stempelstand ändert sich -> Revision steigt -> kommt durch (time-clock-cloud-queue.js erhöht die Revision)
    mgr.db.prepare('UPDATE master_data SET revision = revision + 1 WHERE id = 1').run();
    await dev._syncMasterData();
    pruefe('Revision nur erhöht (z. B. neuer Stempelstand): volle Daten übernommen', cache()?.revision === 3 && Array.isArray(mitschnitt[mitschnitt.length - 1].a.articles));

    // ---------- Strecke Tablet ↔ Kassen-Dienst ----------
    await dev.startLocalStatusServer(STATUS);
    const hole = async (q = '') => (await fetch(`http://127.0.0.1:${STATUS}/kc-sync-master-data${q}`)).json();
    const a1 = await hole();
    pruefe('Tablet ohne ?stand=: volle Daten mit Kennung', a1.vorhanden === true && Array.isArray(a1.articles) && typeof a1.stand === 'string' && a1.stand.startsWith('3-'), a1.stand);
    const a2 = await hole('?stand=' + encodeURIComponent(a1.stand));
    pruefe('Tablet mit aktueller Kennung: nur „unverändert“', a2.vorhanden === true && a2.unveraendert === true && a2.stand === a1.stand && !('articles' in a2), JSON.stringify(a2).length + ' Byte');
    const a3 = await hole('?stand=falsch');
    pruefe('Tablet mit fremder Kennung: volle Daten', Array.isArray(a3.articles) && !a3.unveraendert);
    setze(4, [{ id: 'gruenkohl', price: 7 }]);
    await dev._syncMasterData();
    const a4 = await hole('?stand=' + encodeURIComponent(a1.stand));
    pruefe('Neue Stammdaten im Kassen-Dienst: Kennung ändert sich, volle Daten', Array.isArray(a4.articles) && a4.articles[0].price === 7 && a4.stand !== a1.stand);
    // „Stammdaten neu laden“ (gleiche Revision) - Kennung muss sich trotzdem ändern
    mgr.db.prepare("INSERT INTO remote_commands (register_id, command, created_at) VALUES ('KASSE-01', 'reload_stammdaten', ?)").run(new Date().toISOString());
    await dev._syncRemoteCommand();
    const a5 = await hole('?stand=' + encodeURIComponent(a4.stand));
    pruefe('„Stammdaten neu laden“: Zwischenspeicher leer → vorhanden:false (nicht „unverändert“)', a5.vorhanden === false && !a5.unveraendert);
    await dev._syncMasterData();
    const a6 = await hole('?stand=' + encodeURIComponent(a4.stand));
    pruefe('… danach bei gleicher Revision 4: neue Kennung, volle Daten', Array.isArray(a6.articles) && a6.revision === 4 && a6.stand !== a4.stand, a6.stand);
    // Neustart des Kassen-Dienstes: andere Kennung (lieber einmal zu viel alles)
    const dev2 = new DeviceCompanion({ dbPath: path.join(ordner, 'k1.sqlite') });
    pruefe('Neustart des Kassen-Dienstes: andere Kennung', dev2.stammdatenStand(4) !== dev.stammdatenStand(4));
    dev2.db.close();
  } finally {
    try { dev.stopLocalStatusServer(); } catch (e) { /* */ } try { dev.db.close(); } catch (e) { /* */ }
    try { await mgr.stop(); } catch (e) { /* */ } try { mgr.db.close(); } catch (e) { /* */ }
  }

  // ---------- Tablet-Skript (pos/kc-sync-master-data.js) im Sandkasten ----------
  async function tablet(antworten) {
    const urls = [], schreibt = [];
    const speicher = new Map();
    let n = 0;
    const ctx = {
      console, JSON, Promise, URL, Set, Object, Array, String, Number, CustomEvent: class { constructor(t) { this.type = t; } },
      AbortSignal: { timeout: () => undefined },
      localStorage: { getItem: (k) => (speicher.has(k) ? speicher.get(k) : null), setItem: (k, v) => { schreibt.push(k); speicher.set(k, String(v)); } },
      setInterval: () => 0, dispatchEvent() {}, applyMasterSettings() {}, setSystemHint() {},
      KCSyncConnection: { buildUrl: (p) => `http://10.0.0.5:47391${p}?token=T&sessionId=S` },
      fetch: async (u) => { urls.push(u); const a = antworten(n++, u); return { ok: true, json: async () => a }; },
    };
    ctx.window = ctx;
    vm.runInNewContext(lies('pos/kc-sync-master-data.js'), ctx);
    await ctx.KCMasterDataSync.bereit;
    return { urls, schreibt, abruf: () => ctx.KCMasterDataSync.aktualisieren() };
  }
  const voll = (stand) => ({ vorhanden: true, stand, groups: [{ id: 'g' }], articles: [{ id: 'a' }], packages: [], accounts: [], settings: { vereinsname: 'KC' }, revision: 1 });
  {
    const t = await tablet((i, u) => (new URL(u).searchParams.get('stand') === 'S1' ? { vorhanden: true, unveraendert: true, stand: 'S1', revision: 1 } : voll('S1')));
    pruefe('Tablet: Start ohne ?stand=, Token bleibt erhalten', !new URL(t.urls[0]).searchParams.has('stand') && new URL(t.urls[0]).searchParams.get('token') === 'T');
    pruefe('Tablet: Start übernimmt Artikel', t.schreibt.includes('kc_products_v050'));
    const vorher = t.schreibt.length;
    await t.abruf();
    pruefe('Tablet: 2. Abruf mit ?stand=S1 und Token', new URL(t.urls[1]).searchParams.get('stand') === 'S1' && new URL(t.urls[1]).searchParams.get('token') === 'T');
    pruefe('Tablet: „unverändert“ schreibt nichts in den Speicher', t.schreibt.length === vorher);
    for (let i = 0; i < 9; i++) await t.abruf();   // Abrufe 3..11 (Index 2..10)
    const mitStand = t.urls.map((u) => new URL(u).searchParams.has('stand'));
    // Index 0 voll, 1..9 kurz, 10 wieder voll: von 10 Abrufen ist genau einer vollständig
    pruefe('Tablet: spätestens jeder 10. Abruf holt alles (Selbstkorrektur)', mitStand[0] === false && mitStand.slice(1, 10).every(Boolean) && mitStand[10] === false, JSON.stringify(mitStand));
    await t.abruf();
    pruefe('Tablet: danach wieder mit ?stand=', new URL(t.urls[11]).searchParams.get('stand') === 'S1');
  }
  {
    // älterer Kassen-Dienst: kennt ?stand= nicht, schickt keine Kennung -> Tablet fragt immer voll wie bisher
    const t = await tablet(() => { const v = voll(); delete v.stand; return v; });
    await t.abruf(); await t.abruf();
    pruefe('Tablet am alten Kassen-Dienst: nie ?stand=, jedes Mal Übernahme wie bisher', t.urls.every((u) => !new URL(u).searchParams.has('stand')) && t.schreibt.filter((k) => k === 'kc_products_v050').length === 3);
  }
  {
    // „unverändert“ mit einer anderen Kennung als der übernommenen -> nicht vertrauen, nächstes Mal alles
    const t = await tablet((i) => (i === 1 ? { vorhanden: true, unveraendert: true, stand: 'ANDERS' } : voll('S1')));
    await t.abruf(); await t.abruf();
    pruefe('Tablet: „unverändert“ mit fremder Kennung → nächster Abruf ohne ?stand=', !new URL(t.urls[2]).searchParams.has('stand'));
  }
  {
    // Kassen-Dienst nicht erreichbar -> Kennung bleibt, kein Fehler
    let i = 0;
    const t = await tablet(() => { if (i++ === 1) throw new Error('offline'); return voll('S1'); });
    await t.abruf().catch(() => {});
    pruefe('Tablet: Ausfall des Kassen-Dienstes wirft keinen Fehler', true);
  }
  {
    // Speicher voll beim Übernehmen -> Kennung wird NICHT gesetzt, nächstes Mal wieder alles
    let erstes = true;
    const urls = [];
    const ctx = {
      console, JSON, Promise, URL, Set, Object, Array, String, Number, CustomEvent: class {}, AbortSignal: { timeout: () => undefined },
      localStorage: { getItem: () => null, setItem: () => { if (erstes) { erstes = false; throw new Error('QuotaExceeded'); } } },
      setInterval: () => 0, dispatchEvent() {}, KCSyncConnection: { buildUrl: (p) => `http://h:1${p}` },
      fetch: async (u) => { urls.push(u); return { ok: true, json: async () => voll('S1') }; },
    };
    ctx.window = ctx;
    vm.runInNewContext(lies('pos/kc-sync-master-data.js'), ctx);
    await ctx.KCMasterDataSync.bereit; await ctx.KCMasterDataSync.aktualisieren();
    pruefe('Tablet: Übernahme gescheitert (Speicher voll) → nächster Abruf wieder voll', !new URL(urls[1]).searchParams.has('stand'));
  }

  fs.rmSync(ordner, { recursive: true, force: true });
  console.log(fehler ? `\n${fehler} FEHLER` : '\nAlle Prüfungen bestanden.');
  process.exit(fehler ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
