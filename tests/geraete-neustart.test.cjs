/* KC-PCM-LED-DETAILS Stufe 2 (12.12.2026): Neustart-Knöpfe im Infofenster der Geräte-LEDs – am Stand.
 *
 * Wunsch Hansi: unten Neustart-Knöpfe, nur aktiv, wenn es klemmt. Mini-PC: „Senden nach Hause neu anstoßen“ (nur die Stand-Brücke,
 * nie das ganze schwarze Fenster), „Router neu abfragen“. Kasse: „Kassen-Verbindung am Mini-PC neu starten“ (KC-Sync-Dienst der Kasse),
 * „Kasse neu laden“ (nur in der nächsten Ruhepause, nie mitten im Bezahlen). Fernseher: „Präsentation neu starten“, „An den Fernseher senden“.
 * Regel 10: Rückfrage mit Gerätenamen groß, Nachkontrolle bis 60 s („hat nicht geholfen – nächster Schritt“), jeder Neustart protokolliert.
 * Aufruf: node tests/geraete-neustart.test.cjs
 */
const http = require('http'), fs = require('fs'), path = require('path'), vm = require('vm'), os = require('os');
const WURZEL = path.resolve(__dirname, '..');
const B = path.join(WURZEL, 'markt-kasse-suite', 'backend-source');
let ok = 0, rot = 0;
const p = (n, b, z = '') => { b ? ok++ : rot++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '   [' + z + ']' : ''}`); };
const lies = (d) => fs.readFileSync(path.join(WURZEL, d), 'utf8');
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
function fertig() { console.log(`\nNeustart-Knöpfe Geräte-LEDs (KC-PCM-LED-DETAILS Stufe 2+3): ${ok}/${ok + rot} bestanden`); process.exit(rot ? 1 : 0); }

(async () => {
  // ---------------------------------------------------------------- 1. Baustein GeraeteNeustart
  const { GeraeteNeustart, AKTIONEN } = require(path.join(B, 'geraete-neustart.js'));
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-neustart-'));
  let uhr = Date.parse('2026-12-12T18:00:00Z');
  const aufrufe = [];
  const quellen = {
    standBruecke: { neuAnstossen: () => { aufrufe.push('anstossen'); return { neuGestartet: true, supabase: 'https://geheim.example' }; } },
    routerZaehler: { eingerichtet: () => true, jetztLesen: async () => { aufrufe.push('router'); return { letzter: { zeit: new Date(uhr).toISOString() }, fehler: null }; } },
    fernseher: { neuStarten: () => { aufrufe.push('tv'); return { neuGestartet: true, wartet: false }; } },
    kassenStart: { dienstNeuStarten: async (id) => { aufrufe.push('dienst:' + id); if (id === 'KAPUTT') throw new Error('kasse_unbekannt'); return { kasse: id, port: 47500 }; } },
    manager: { fernbefehlEinreihen: (id, b) => aufrufe.push(`befehl:${id}:${b}`) },
  };
  const gn = new GeraeteNeustart({ datenOrdner: ordner, quellen: () => quellen, log: () => {}, jetzt: () => uhr });
  p('Feste Liste: genau fünf Aktionen, harmlos nur anstoßen/Router/Präsentation', Object.keys(AKTIONEN).join(',') === 'stand-bruecke-anstossen,router-abfragen,fernseher-neustart,kassen-dienst-neustart,kasse-neu-laden'
    && Object.entries(AKTIONEN).filter(([, a]) => a.harmlos).map(([k]) => k).join(',') === 'stand-bruecke-anstossen,router-abfragen,fernseher-neustart');
  let e = await gn.ausfuehren({ aktion: 'rm -rf' });
  p('Unbekannte Aktion → 400, nichts ausgeführt', !e.ok && e.status === 400 && aufrufe.length === 0);
  e = await gn.ausfuehren({ aktion: 'stand-bruecke-anstossen' });
  p('Senden nach Hause anstoßen → nur Stand-Brücke, Ergebnis ohne Adressen (Regel 15)', e.ok && aufrufe[0] === 'anstossen' && e.ergebnis.neuGestartet === true && !JSON.stringify(e).includes('geheim'));
  e = await gn.ausfuehren({ aktion: 'stand-bruecke-anstossen' });
  p('Mehrfachklick: dieselbe Aktion binnen 30 s → 429 mit Wartezeit', !e.ok && e.status === 429 && e.wiederInSek === 30 && aufrufe.length === 1);
  uhr += 31000;
  e = await gn.ausfuehren({ aktion: 'stand-bruecke-anstossen' });
  p('Nach 30 s wieder möglich', e.ok && aufrufe.length === 2);
  e = await gn.ausfuehren({ aktion: 'router-abfragen' });
  p('Router neu abfragen → vorhandener Zähler (jetztLesen)', e.ok && e.ergebnis.gelesen === true && aufrufe.includes('router'));
  e = await gn.ausfuehren({ aktion: 'fernseher-neustart' });
  p('Präsentation neu starten → Fernseher.neuStarten', e.ok && aufrufe.includes('tv'));
  e = await gn.ausfuehren({ aktion: 'kassen-dienst-neustart', ziel: 'kasse-02' });
  p('Kassen-Verbindung neu starten → Dienst genau dieser Kasse (Name groß)', e.ok && aufrufe.includes('dienst:KASSE-02') && e.ziel === 'KASSE-02');
  e = await gn.ausfuehren({ aktion: 'kassen-dienst-neustart', ziel: '../../x' });
  p('Kasse mit ungültigem Namen → 400, kein Neustart', !e.ok && e.status === 400 && e.fehler === 'kasse_fehlt');
  e = await gn.ausfuehren({ aktion: 'kassen-dienst-neustart', ziel: 'KAPUTT' });
  p('Neustart scheitert → ok:false mit Grund (409), wirft nicht', !e.ok && e.status === 409 && e.fehler === 'kasse_unbekannt');
  e = await gn.ausfuehren({ aktion: 'kasse-neu-laden', ziel: 'KASSE-01' });
  p('Kasse neu laden → Fernbefehl neu_laden (die Kasse wartet auf die Ruhepause)', e.ok && aufrufe.includes('befehl:KASSE-01:neu_laden') && e.ergebnis.wartetAufRuhepause === true);
  e = await gn.ausfuehren({ aktion: 'kasse-neu-laden', ziel: 'KASSE-01', nurHarmlos: true, von: 'zuhause' });
  p('Nur-harmlos-Modus (für zu Hause): Kasse neu laden abgelehnt (403 nur_am_stand)', !e.ok && e.status === 403 && e.fehler === 'nur_am_stand');
  const prot = gn.protokoll(50);
  p('Protokoll: jeder Versuch eine Zeile, neueste zuerst, mit Gerät, wer und Ergebnis', prot.length === 8 && prot[0].von === 'zuhause' && prot[0].fehler === 'nur_am_stand' && prot[1].aktion === 'kasse-neu-laden' && prot[1].geraet === 'kasse:KASSE-01' && prot[1].von === 'stand'
    && prot.some((x) => x.ok === false && x.fehler === 'kasse_unbekannt'), String(prot.length));
  p('Protokoll: nur Technik – keine Beträge, keine Adressen', !/geheim|€|betrag|total/i.test(fs.readFileSync(path.join(ordner, 'geraete-neustarts.jsonl'), 'utf8')));
  const ohne = new GeraeteNeustart({ datenOrdner: ordner, quellen: () => { throw new ReferenceError('noch nicht angelegt'); }, log: () => {} });
  e = await ohne.ausfuehren({ aktion: 'fernseher-neustart' });
  p('Bausteine noch nicht angelegt → ehrlich „nicht möglich“, kein Absturz', !e.ok && e.fehler === 'fernseher_nicht_eingerichtet');

  // ---------------------------------------------------------------- 2. Stand-Brücke: neu anstoßen, nie zwei Schleifen
  {
    const { StandBruecke } = require(path.join(B, 'stand-bruecke.js'));
    const sb = new StandBruecke({ manager: {}, datenOrdner: path.join(ordner, 'nicht-vorhanden'), log() {}, fehlerLog() {} });
    let fehler = null; try { sb.neuAnstossen(); } catch (x) { fehler = x.message; }
    p('Stand-Brücke nicht eingerichtet → stand_nicht_eingerichtet', fehler === 'stand_nicht_eingerichtet');
    Object.defineProperty(sb, 'zugang', { value: { url: 'https://beispiel.invalid', publishableKey: 'sb_publishable_TEST', name: 'Test' } });
    sb.waechterTakt = 0;
    const schleifen = []; let beende = [];
    sb._schleife = (gen) => { schleifen.push(gen); return new Promise((r) => beende.push(r)); };
    sb._leitungBeenden = () => {};
    sb.start();
    p('Start: eine Sendeschleife', schleifen.length === 1 && sb._laeuft === true);
    sb.haengt = () => false;
    let s = sb.neuAnstossen();
    p('Läuft normal → nur wecken (sofort senden), keine zweite Schleife', s.neuGestartet === false && schleifen.length === 1);
    sb.haengt = () => true;
    s = sb.neuAnstossen();
    p('Hängt → neue Schleife mit neuer Nummer, Neustart vermerkt', s.neuGestartet === true && schleifen.length === 2 && schleifen[1] > schleifen[0] && !!sb.zustand.letzterNeustart);
    beende[0](); await warte(10);
    p('Die alte (hängende) Schleife endet später → setzt „läuft“ NICHT zurück (keine Doppelschleife beim Wächter)', sb._laeuft === true);
    beende[1](); await warte(10);
    p('Die aktuelle Schleife endet → „läuft“ zurückgesetzt', sb._laeuft === false);
    const quelle = lies('markt-kasse-suite/backend-source/stand-bruecke.js');
    p('Schleife: veraltete Runde überschreibt keinen Zustand (Schleifennummer geprüft)', /gen !== this\._schleifenNr\) return;/.test(quelle) && /gen === this\._schleifenNr/.test(quelle));
  }

  // ---------------------------------------------------------------- 3. Kassen-Dienst und Fernseher
  {
    const { TabletKassenStart: KassenStart } = require(path.join(B, 'kassen-start.js'));
    const schritte = [];
    const k = { id: 'KASSE-01', port: 47500, neustarts: 4, _neuversuch: setTimeout(() => schritte.push('alter Neuversuch!'), 50) };
    const fake = { kassen: [k], log: () => {}, _stoppeDienst: async (x) => { schritte.push('stop:' + x._absichtlich); }, _starteDienst: async () => schritte.push('start'),
      _entferne: (id) => schritte.push('entferne:' + id), _schreibeVerbindungsdatei: () => schritte.push('datei'), _dienstGescheitert: () => schritte.push('gescheitert') };
    const r = await KassenStart.prototype.dienstNeuStarten.call(fake, 'kasse-01');
    await warte(80);
    p('Kassen-Verbindung neu starten: absichtlich stoppen, starten, Meldung weg, Verbindungsdatei neu', schritte.join(',') === 'stop:true,start,entferne:dienst-KASSE-01,datei' && r.port === 47500 && k.neustarts === 0 && !k._absichtlich, schritte.join(','));
    let f = null; try { await KassenStart.prototype.dienstNeuStarten.call(fake, 'KASSE-09'); } catch (x) { f = x.message; }
    p('Unbekannte Kasse → kasse_unbekannt', f === 'kasse_unbekannt');
    k._neustartLaeuft = true; f = null;
    try { await KassenStart.prototype.dienstNeuStarten.call(fake, 'KASSE-01'); } catch (x) { f = x.message; }
    p('Zweiter Klick während des Neustarts → neustart_laeuft_schon', f === 'neustart_laeuft_schon');
    k._neustartLaeuft = false; schritte.length = 0; fake._starteDienst = async () => { throw new Error('port_belegt'); }; f = null;
    try { await KassenStart.prototype.dienstNeuStarten.call(fake, 'KASSE-01'); } catch (x) { f = x.message; }
    p('Start scheitert → Meldung „gescheitert“ wie beim normalen Start, Fehler zurück', f === 'port_belegt' && schritte.includes('gescheitert') && !k._neustartLaeuft);

    const { Fernseher } = require(path.join(B, 'fernseher.js'));
    const tv = new Fernseher({ einstellungsDatei: '/gibt/es/nicht.json', datenOrdner: ordner, webserverPort: 8090, log: () => {}, fehlerLog: () => {}, plattform: 'linux' });
    f = null; try { tv.neuStarten(); } catch (x) { f = x.message; }
    p('Fernseher nicht eingerichtet → fernseher_nicht_eingerichtet', f === 'fernseher_nicht_eingerichtet');
    tv.einstellungen.aktiv = true; f = null; try { tv.neuStarten(); } catch (x) { f = x.message; }
    p('Fernseher nur am Windows-Mini-PC', f === 'fernseher_nur_unter_windows');
    tv.plattform = 'win32'; tv._browser = 'edge.exe'; let getoetet = 0;
    tv._kind = { kill: () => getoetet++ }; tv.zustand.laeuft = true; tv._vomNutzerGeschlossen = true;
    const t = tv.neuStarten();
    p('Läuft → absichtlich schließen und danach neu öffnen (auch nach „vom Nutzer geschlossen“)', t.neuGestartet === true && getoetet === 1 && tv._absichtlichZu === true && tv._danachStarten === true && tv._vomNutzerGeschlossen === false);
  }

  // ---------------------------------------------------------------- 4. echter Manager-Dienst: Endpunkte
  {
    const { ManagerCompanion } = require(path.join(B, 'manager-companion'));
    const mc = new ManagerCompanion({ dbPath: ':memory:' });
    const PORT = 47398;
    mc._setupLiveMonitor(PORT);
    await warte(300);
    const anfrage = (pfad, methode, kopf = {}, koerper = '') => new Promise((res) => {
      const q = http.request({ host: '127.0.0.1', port: PORT, path: pfad, method: methode, headers: kopf }, (r) => { let t = ''; r.on('data', (c) => t += c); r.on('end', () => { let j = null; try { j = JSON.parse(t); } catch (x) { /* */ } res({ status: r.statusCode, j }); }); });
      q.on('error', (x) => res({ status: 0, j: { fehler: x.message } })); q.end(koerper);
    });
    let a = await anfrage('/geraete/neustart', 'POST', { 'Content-Type': 'application/json', 'X-KC-Aktion': '1' }, '{"aktion":"router-abfragen"}');
    p('Ohne Neustart-Baustein (altes Startprogramm) → 503 neustart_nicht_bereit', a.status === 503 && a.j?.error === 'neustart_nicht_bereit', String(a.status));
    mc.geraeteNeustart = new GeraeteNeustart({ datenOrdner: fs.mkdtempSync(path.join(os.tmpdir(), 'kc-neustart-mc-')), quellen: () => ({ manager: mc, routerZaehler: quellen.routerZaehler }), log: () => {} });
    a = await anfrage('/geraete/neustart', 'POST', { 'Content-Type': 'application/json' }, '{"aktion":"router-abfragen"}');
    p('POST ohne X-KC-Aktion → 403 (keine fremde Webseite kann Neustarts auslösen)', a.status === 403);
    a = await anfrage('/geraete/neustart', 'POST', { 'Content-Type': 'application/json', 'X-KC-Aktion': '1', Origin: 'http://boese.example.com' }, '{"aktion":"router-abfragen"}');
    p('Fremde Herkunft → 403', a.status === 403);
    a = await anfrage('/geraete/neustart', 'OPTIONS', { Origin: 'http://127.0.0.1:8090', 'Access-Control-Request-Headers': 'content-type,x-kc-aktion' });
    p('Vorabfrage aus dem PC-Manager (127.0.0.1) erlaubt', a.status === 204);
    a = await anfrage('/geraete/neustart', 'POST', { 'Content-Type': 'application/json', 'X-KC-Aktion': '1', Origin: 'http://127.0.0.1:8090' }, '{"aktion":"kasse-neu-laden","ziel":"KASSE-01"}');
    p('Kasse neu laden über den Dienst → ok', a.status === 200 && a.j?.ok === true, JSON.stringify(a.j));
    const zeile = mc.db.prepare("SELECT command FROM remote_commands WHERE register_id = 'KASSE-01'").all();
    p('Fernbefehl neu_laden liegt für die Kasse bereit (vorhandener Abholweg)', zeile.some((z) => z.command === 'neu_laden'), JSON.stringify(zeile));
    a = await anfrage('/geraete/neustart-protokoll?limit=5', 'GET');
    p('GET /geraete/neustart-protokoll liefert die Einträge', a.status === 200 && a.j?.eintraege?.[0]?.aktion === 'kasse-neu-laden');
    try { mc._liveMonitorServer?.close?.(); } catch (x) { /* */ }
  }

  // ---------------------------------------------------------------- 4b. Stufe 3: harmlose Knöpfe von zu Hause (Auftragsweg der Stand-Brücke)
  {
    const sbJs = require(path.join(B, 'stand-bruecke.js'));
    p('Stand-Brücke: /geraete/neustart-harmlos ist erlaubter Auftragspfad (und nur dieser neue)', sbJs.AUFTRAG_PFADE.has('/geraete/neustart-harmlos') && !sbJs.AUFTRAG_PFADE.has('/geraete/neustart'));
    const mig = lies('supabase/migrations/20261212_kc_stand_auftrag_geraete_neustart.sql');
    const liste = (t) => (t.match(/select array\[([\s\S]*?)\]/) || [, ''])[1].match(/'[^']+'/g).map((x) => x.slice(1, -1));
    const vorher = liste(lies('supabase/migrations/20261123_kc_stand_update_freigabe.sql')), jetztL = liste(mig);
    p('Migration: alle bisherigen Auftragspfade bleiben, genau einer kommt dazu', vorher.every((x) => jetztL.includes(x)) && jetztL.length === vorher.length + 1 && jetztL.includes('/geraete/neustart-harmlos'));
    p('Migration: Datenbank-Liste = Liste der Stand-Brücke', jetztL.length === sbJs.AUFTRAG_PFADE.size && jetztL.every((x) => sbJs.AUFTRAG_PFADE.has(x)));
    p('Migration: keine neue Tabelle, Rechte wieder entzogen', !/create table/i.test(mig) && /revoke all on function public\.kc_stand__auftrag_pfade\(\) from public, anon, authenticated/.test(mig));
    const { ManagerCompanion } = require(path.join(B, 'manager-companion'));
    const mc = new ManagerCompanion({ dbPath: ':memory:' });
    const PORT = 47397;
    mc._setupLiveMonitor(PORT);
    await warte(300);
    const fernAufrufe = [];
    mc.geraeteNeustart = new GeraeteNeustart({ datenOrdner: fs.mkdtempSync(path.join(os.tmpdir(), 'kc-neustart-fern-')), log: () => {},
      quellen: () => ({ manager: mc, routerZaehler: { eingerichtet: () => true, jetztLesen: async () => { fernAufrufe.push('router'); return { letzter: { zeit: new Date().toISOString() } }; } },
        kassenStart: { dienstNeuStarten: async () => { fernAufrufe.push('dienst'); return {}; } } }) });
    // genau der Aufruf, den die Stand-Brücke für einen Auftrag von zu Hause macht
    let r = await sbJs.lokal(PORT, 'POST', '/geraete/neustart-harmlos', { aktion: 'router-abfragen' });
    p('Auftrag von zu Hause (Stand-Brücke → Manager-Dienst): Router neu abfragen ausgeführt', r.status === 200 && r.json?.ok === true && fernAufrufe.includes('router'), String(r.status));
    r = await sbJs.lokal(PORT, 'POST', '/geraete/neustart-harmlos', { aktion: 'kassen-dienst-neustart', ziel: 'KASSE-01' });
    p('Von zu Hause: Kassen-Verbindung neu starten abgelehnt (403 nur_am_stand), nichts gestartet', r.status === 403 && r.json?.fehler === 'nur_am_stand' && !fernAufrufe.includes('dienst'));
    r = await sbJs.lokal(PORT, 'POST', '/geraete/neustart-harmlos', { aktion: 'kasse-neu-laden', ziel: 'KASSE-01' });
    p('Von zu Hause: Kasse neu laden abgelehnt, kein Fernbefehl eingereiht', r.status === 403 && mc.db.prepare("SELECT COUNT(*) AS n FROM remote_commands").get().n === 0);
    const mitOrigin = await new Promise((res) => {
      const q = http.request({ host: '127.0.0.1', port: PORT, path: '/geraete/neustart-harmlos', method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'http://127.0.0.1:8090' } }, (x) => { x.resume(); x.on('end', () => res(x.statusCode)); });
      q.end('{"aktion":"router-abfragen"}');
    });
    p('Browser (mit Origin-Kopf, auch vom eigenen PC) kann diesen Weg nicht nutzen → 403', mitOrigin === 403);
    const pr = mc.geraeteNeustart.protokoll(10);
    p('Protokoll: Aufträge von zu Hause als „zuhause“ vermerkt, abgelehnte auch', pr.length === 3 && pr.every((x) => x.von === 'zuhause') && pr.filter((x) => x.ok).length === 1 && pr.filter((x) => x.fehler === 'nur_am_stand').length === 2, JSON.stringify(pr.map((x) => x.aktion + ':' + x.ok)));
    const fm = lies('pc-manager/kc-fernmodus.js');
    p('Fernmodus: Hinweistext für den neuen Auftrag, Build 1.0.10', fm.includes("'/geraete/neustart-harmlos': 'Neustart-Knopf'") && lies('pc-manager/index.html').includes('kc-fernmodus.js?build=1.0.10'));
    try { mc._liveMonitorServer?.close?.(); } catch (x) { /* */ }
  }

  // ---------------------------------------------------------------- 5. Kasse: neu_laden nur in der Ruhepause
  {
    const rc = lies('pos/kc-sync-remote-command.js');
    p('pos und schulung/pos: Fernbefehl-Modul gleich', rc === lies('schulung/pos/kc-sync-remote-command.js'));
    p('neu_laden → KCProgrammVersion.neuLadenAnfordern (Ruhepause), sonst nur wenn kein Bon offen', /befehl === 'neu_laden'/.test(rc) && /neuLadenAnfordern/.test(rc) && /kasseBeschaeftigt\(\)\) stammdatenNeustartOffen = true/.test(rc));
    const pv = lies('pos/kc-programm-version.js');
    let neuGeladen = 0; const zuhoerer = {};
    const fenster = { addEventListener: (t, f) => { zuhoerer[t] = f; }, location: { reload: () => neuGeladen++ } };
    let ruheSeit = Date.now() - 3 * 60000;
    const ctx = { window: fenster, setTimeout: (f) => f(), setInterval: () => 0, fetch: async () => ({ ok: false }), navigator: {}, sessionStorage: { setItem() {} },
      Date: { now: () => Date.now() }, state: { cart: [{ id: 1 }] },
      document: { readyState: 'complete', hidden: false, querySelector: () => null, addEventListener() {} } };
    vm.createContext(ctx);
    vm.runInContext(pv.replace('let geladen = null, neu = null, letzteBedienung = Date.now()', 'let geladen = null, neu = null, letzteBedienung = ' + ruheSeit), ctx);
    const KV = fenster.KCProgrammVersion;
    KV.neuLadenAnfordern(); await warte(20);
    p('Bon offen → Kasse lädt NICHT neu (nie mitten im Bezahlen), Anforderung bleibt stehen', neuGeladen === 0 && KV.status().angefordert === true);
    ctx.state.cart = []; await KV.uebernehmen(); await warte(20);
    p('Bon leer, 2 Min. Ruhe → lädt neu', neuGeladen === 1);
    p('Build: kc-programm-version 1.2.0, Fernbefehl 1.7.0 in pos und schulung/pos', lies('pos/index.html').includes('kc-programm-version.js?build=1.3.0') && lies('pos/index.html').includes('kc-sync-remote-command.js?build=1.8.6')
      && lies('schulung/pos/index.html').includes('kc-sync-remote-command.js?build=1.8.6'));
  }

  // ---------------------------------------------------------------- 6. Infofenster: Regeln der Knöpfe (rein)
  const ctxGi = { window: {}, document: undefined }; ctxGi.window.window = ctxGi.window;
  vm.createContext(ctxGi); vm.runInContext(lies('pc-manager/kc-geraete-info.js').replace('(typeof window !== \'undefined\' ? window : globalThis)', '(window)'), ctxGi);
  const GI = ctxGi.window.KCGeraeteInfo;
  {
    const jetzt = Date.now(), iso = (ms) => new Date(ms).toISOString();
    const gruen = { farbe: 'gruen', wort: 'verbunden', hinweis: '' };
    const sg = (sb, router) => ({ dienstErreichbar: true, standGeraete: { geholtUm: jetzt, programmVersion: 'x', miniPc: { gestartetUm: iso(jetzt - 3600000), standBruecke: sb, router } } });
    let info = GI.miniPcInfo({ z: sg({ eingerichtet: true, verbunden: true, haengt: false, letzterErfolg: iso(jetzt - 5000), rueckstand: 0 }, { zeit: iso(jetzt - 600000) }), zustand: gruen, seit: null, jetzt });
    p('Mini-PC alles gut → beide Knöpfe grau mit Grund', info.knoepfe.length === 2 && info.knoepfe.every((k) => !k.aktiv && k.grund));
    info = GI.miniPcInfo({ z: sg({ eingerichtet: true, verbunden: true, haengt: true, letzterErfolg: iso(jetzt - 900000), rueckstand: 7 }, { zeit: iso(jetzt - 3 * 3600000) }), zustand: gruen, seit: null, jetzt });
    p('Senden hängt / Router lange nicht gelesen → beide Knöpfe aktiv', info.knoepfe.every((k) => k.aktiv));
    const fern = sg({ eingerichtet: true, haengt: true }, { zeit: iso(jetzt - 3 * 3600000) }); fern.fernmodus = true;
    info = GI.miniPcInfo({ z: fern, zustand: gruen, seit: null, jetzt });
    p('Zu Hause ohne Fernmodus-Baustein → Knöpfe grau („von zu Hause nicht verfügbar“)', info.knoepfe.every((k) => !k.aktiv && /nicht verfügbar/.test(k.grund)));
    ctxGi.window.KCFernmodus = { auftrag: async () => null };
    info = GI.miniPcInfo({ z: fern, zustand: gruen, seit: null, jetzt });
    p('Stufe 3: zu Hause sind die harmlosen Mini-PC-Knöpfe aktiv (Hinweis: kommt nur an, wenn der Mini-PC Aufträge abholt)', info.knoepfe.every((k) => k.aktiv) && /Aufträge abholt/.test(info.knoepfe[0].was));
    const zkFern = { dienstErreichbar: true, fernmodus: true, kassen: [{ kasse: 'KASSE-01', gekoppelt: true }], perRegister: new Map(), lebenszeichen: [] };
    info = GI.kasseInfo({ z: zkFern, zustand: { farbe: 'rot', wort: 'weg', hinweis: '' }, seit: null, registerId: 'KASSE-01', name: 'Kasse 1', jetzt });
    p('Stufe 3: Kassen-Knöpfe bleiben zu Hause grau („nur am Stand“)', info.knoepfe.every((k) => !k.aktiv && k.grund === 'nur am Stand'));
    delete ctxGi.window.KCFernmodus;
    const zk = (farbe) => ({ dienstErreichbar: true, kassen: [{ kasse: 'KASSE-01', gekoppelt: true }], perRegister: new Map(), lebenszeichen: [] });
    info = GI.kasseInfo({ z: zk(), zustand: { farbe: 'gruen', wort: 'verbunden', hinweis: '' }, seit: null, registerId: 'KASSE-01', name: 'Kasse 1', jetzt });
    p('Kasse verbunden → keine aktiven Neustart-Knöpfe', info.knoepfe.length === 2 && info.knoepfe.every((k) => !k.aktiv));
    info = GI.kasseInfo({ z: zk(), zustand: { farbe: 'rot', wort: 'weg', hinweis: '' }, seit: null, registerId: 'KASSE-01', name: 'Kasse 1', jetzt });
    p('Kasse weg → Kassen-Verbindung neu starten und Kasse neu laden aktiv, Ziel = Kasse', info.knoepfe.every((k) => k.aktiv && k.ziel === 'KASSE-01') && info.knoepfe.map((k) => k.aktion).join(',') === 'kassen-dienst-neustart,kasse-neu-laden');
    const nicht = { ...zk(), dienstErreichbar: false };
    info = GI.kasseInfo({ z: nicht, zustand: { farbe: 'rot', wort: 'weg', hinweis: '' }, seit: null, registerId: 'KASSE-01', name: 'Kasse 1', jetzt });
    p('Mini-PC antwortet nicht → keine Knöpfe aktiv (der Befehl käme nicht an)', info.knoepfe.every((k) => !k.aktiv));
    p('Nachkontrolle Stand-Brücke: zählt nur ein Senden NACH dem Knopfdruck', !GI.wiederGut('stand-bruecke-anstossen', { kopf: gruen }, sg({ verbunden: true, haengt: false, letzterErfolg: iso(jetzt - 60000) }), jetzt)
      && GI.wiederGut('stand-bruecke-anstossen', { kopf: gruen }, sg({ verbunden: true, haengt: false, letzterErfolg: iso(jetzt + 2000) }), jetzt));
    p('Nachkontrolle Kasse: LED wieder grün', GI.wiederGut('kassen-dienst-neustart', { kopf: { farbe: 'gruen' } }, {}, jetzt) && !GI.wiederGut('kassen-dienst-neustart', { kopf: { farbe: 'pruefen' } }, {}, jetzt));
    const h = GI.html({ titel: 'Kasse 2', kopf: { farbe: 'rot', wort: 'weg', hinweis: '' }, gruppen: [], knoepfe: [] }, { frage: { text: 'Kasse neu laden', was: 'x' } });
    p('Rückfrage zeigt den Gerätenamen groß (KASSE 2) und „Abbrechen“', /kc-gi-frage-name[^>]*>KASSE 2</.test(h) && /Abbrechen/.test(h));
    const hf = GI.html({ titel: 'Kasse 2', kopf: { farbe: 'rot', wort: 'weg', hinweis: '' }, gruppen: [], knoepfe: [] }, { lauf: { knopf: { text: 'Kasse neu laden', naechster: 'Am Tablet prüfen' }, start: jetzt - 61000, phase: 'fehlgeschlagen' } }, jetzt);
    p('Nach 60 s ohne Erfolg: „hat nicht geholfen“ + nächster Schritt', /hat nicht geholfen/.test(hf) && /Nächster Schritt/.test(hf) && /Am Tablet prüfen/.test(hf));
    const quelle = lies('pc-manager/kc-geraete-info.js');
    p('Kein Neustart des ganzen schwarzen Fensters, kein Update-Freigeben', !/update\/freigeben|neustart-alles|process\.exit/.test(quelle));
    p('pc-manager und schulung/pc-manager gleich (js + css)', quelle === lies('schulung/pc-manager/kc-geraete-info.js') && lies('pc-manager/kc-geraete-info.css') === lies('schulung/pc-manager/kc-geraete-info.css'));
    p('Build kc-geraete-info 1.3.0 in beiden PC-Managern', ['pc-manager/index.html', 'schulung/pc-manager/index.html'].every((d) => lies(d).includes('kc-geraete-info.js?build=1.3.1') && lies(d).includes('kc-geraete-info.css?build=1.2.0')) && GI.version === '1.3.1');
  }

  // ---------------------------------------------------------------- 7. im Browser: Rückfrage, Ausführen, Nachkontrolle, Protokoll
  let playwright, wsPfad;
  try { playwright = require('playwright'); wsPfad = require.resolve('ws', { paths: [B] }); }
  catch (x) { console.log('  ueberspringen (Browserteil): Playwright oder ws fehlt'); return fertig(); }
  const { WebSocketServer } = require(wsPfad);
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
  const web = http.createServer((q, r) => {
    const f = path.join(WURZEL, decodeURIComponent(q.url.split('?')[0]));
    fs.readFile(f, (x, d) => { if (x) { r.writeHead(404); return r.end('x'); } r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); });
  });
  await new Promise((r) => web.listen(8798, '127.0.0.1', r));
  const jetztB = Date.now();
  const STAND = { managerLaeuft: true, programmVersion: '2026.12.12-test', kassenGesperrt: [],
    fernseher: { eingerichtet: true, laeuft: true, laeuftSeitSek: 900, zuletztAbruf: new Date(jetztB - 6000).toISOString(), zuletztAbrufVorSek: 6, bildschirm: 'Fernseher', bildschirme: 2 },
    miniPc: { gestartetUm: new Date(jetztB - 7200000).toISOString(), system: null,
      standBruecke: { eingerichtet: true, verbunden: false, haengt: true, letzterErfolg: new Date(jetztB - 900000).toISOString(), rueckstand: 14 },
      router: { gesamtBytes: 1073741824, volumenGB: 100, zeit: new Date(jetztB - 600000).toISOString() }, feierabend: null } };
  const schritte = [];
  const gnB = new GeraeteNeustart({ datenOrdner: fs.mkdtempSync(path.join(os.tmpdir(), 'kc-neustart-b-')), log: () => {}, quellen: () => ({
    standBruecke: { neuAnstossen: () => { schritte.push('anstossen'); setTimeout(() => { STAND.miniPc.standBruecke = { eingerichtet: true, verbunden: true, haengt: false, letzterErfolg: new Date().toISOString(), rueckstand: 0 }; }, 600); return { neuGestartet: true }; } },
    kassenStart: { dienstNeuStarten: async (id) => { schritte.push('dienst:' + id); return { kasse: id }; } },
  }) });
  const dienst = http.createServer((q, r) => {
    const herkunft = q.headers.origin; if (herkunft) r.setHeader('Access-Control-Allow-Origin', herkunft);
    const j = (o, s = 200) => { r.writeHead(s, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(o)); };
    if (q.method === 'OPTIONS') { r.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS'); r.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-KC-Aktion'); r.writeHead(204); return r.end(); }
    if (q.url.startsWith('/test/router-gelesen')) { STAND.miniPc.router = { ...STAND.miniPc.router, zeit: new Date().toISOString(), fehler: null }; return j({ ok: true }); }
    if (q.url.startsWith('/geraete/neustart-protokoll')) return j({ eintraege: gnB.protokoll(50) });
    if (q.url.startsWith('/geraete/neustart') && q.method === 'POST' && q.headers['x-kc-test-fern']) schritte.push('direkt:');
    if (q.url.startsWith('/geraete/neustart') && q.method === 'POST') {
      if (q.headers['x-kc-aktion'] !== '1') return j({ error: 'herkunft_abgelehnt' }, 403);
      let t = ''; q.on('data', (c) => t += c); q.on('end', async () => { const d = JSON.parse(t || '{}'); const erg = await gnB.ausfuehren({ aktion: d.aktion, ziel: d.ziel, von: 'stand' }); j(erg, erg.status || 200); });
      return;
    }
    if (q.url.startsWith('/stand-geraete')) return j({ ...STAND, abgefragtUm: new Date().toISOString() });
    if (q.url.startsWith('/kassen-verbindungen')) return j({ managerLaeuft: true, kassen: [{ kasse: 'KASSE-01', gekoppelt: true }, { kasse: 'KASSE-02', gekoppelt: true }],
      lebenszeichen: [{ registerId: 'KASSE-01', zuletztGehoert: new Date(Date.now() - 3000).toISOString(), zuletztGehoertVorSek: 3, standby: false },
        { registerId: 'KASSE-02', zuletztGehoert: new Date(Date.now() - 600000).toISOString(), zuletztGehoertVorSek: 600, standby: false }] });
    if (q.url.startsWith('/kassen-statistik')) return j({ abgefragtUm: new Date().toISOString(), vollstaendig: true, tage: [], fenster: [] });
    if (q.url.startsWith('/live-event-log')) return j({ events: [] });
    r.writeHead(404); r.end('x');
  });
  await new Promise((r) => dienst.listen(47392, '127.0.0.1', r));
  const wss = new WebSocketServer({ noServer: true }); const offen = new Set();
  dienst.on('upgrade', (req, socket, head) => { if (!req.url.startsWith('/live-monitor')) return socket.destroy(); wss.handleUpgrade(req, socket, head, (ws) => { offen.add(ws); ws.on('close', () => offen.delete(ws)); }); });

  const b = await playwright.chromium.launch();
  try {
    const pg = await b.newPage({ viewport: { width: 1366, height: 900 } });
    const fehler = []; pg.on('pageerror', (x) => fehler.push(x.message));
    await pg.addInitScript(() => {
      localStorage.setItem('kcm_registers', JSON.stringify([{ id: 'KASSE-01', name: 'Kasse 1', operator: 'Team', active: true }, { id: 'KASSE-02', name: 'Kasse 2', operator: 'Team', active: true }]));
    });
    await pg.goto('http://127.0.0.1:8798/pc-manager/index.html');
    await pg.waitForTimeout(7000);
    await pg.evaluate(() => { document.body.classList.remove('manager-locked'); document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (x) {} }); });
    await pg.evaluate(() => document.querySelector('.nav[data-view="live-monitor"]')?.click());
    await pg.waitForTimeout(3000);

    // Mini-PC: Senden hängt → anstoßen
    await pg.click('#kcGeraeteLeiste [data-schluessel="mini-pc"]');
    await pg.waitForTimeout(500);
    const kn = await pg.evaluate(() => [...document.querySelectorAll('#kcGeraeteInfo [data-gi="knopf"]')].map((k) => ({ t: k.innerText, an: !k.disabled })));
    p('Mini-PC: „Senden nach Hause neu anstoßen“ aktiv (hängt), „Router neu abfragen“ grau (eben gelesen)', kn.length === 2 && kn[0].an && /anstoßen/.test(kn[0].t) && !kn[1].an && /Router/.test(kn[1].t), JSON.stringify(kn));
    await pg.click('#kcGeraeteInfo [data-gi="knopf"][data-i="0"]');
    await pg.waitForTimeout(200);
    const frage = await pg.evaluate(() => ({ name: document.querySelector('#kcGeraeteInfo .kc-gi-frage-name')?.innerText, gross: parseFloat(getComputedStyle(document.querySelector('#kcGeraeteInfo .kc-gi-frage-name') || document.body).fontSize), fokus: document.activeElement?.dataset?.gi }));
    p('Rückfrage: Gerätename groß (MINI-PC), Fokus auf „Abbrechen“, noch nichts ausgeführt', frage.name === 'MINI-PC' && frage.gross >= 28 && frage.fokus === 'nein' && schritte.length === 0, JSON.stringify(frage));
    await pg.screenshot({ path: path.join(os.tmpdir(), 'kc-geraete-neustart-frage.png') });
    await pg.click('#kcGeraeteInfo [data-gi="nein"]');
    await pg.waitForTimeout(100);
    p('Abbrechen → nichts passiert', schritte.length === 0 && await pg.evaluate(() => !document.querySelector('#kcGeraeteInfo .kc-gi-frage')));
    await pg.click('#kcGeraeteInfo [data-gi="knopf"][data-i="0"]');
    await pg.click('#kcGeraeteInfo [data-gi="ja"]');
    await pg.waitForTimeout(500);
    const lauf1 = await pg.evaluate(() => document.querySelector('#kcGeraeteInfo .kc-gi-lauf')?.dataset.phase);
    p('Ja → ausgeführt (nur Stand-Brücke), Nachkontrolle läuft', schritte[0] === 'anstossen' && lauf1 === 'kontrolle', lauf1);
    await pg.waitForTimeout(8000);
    const lauf2 = await pg.evaluate(() => ({ phase: document.querySelector('#kcGeraeteInfo .kc-gi-lauf')?.dataset.phase, text: document.querySelector('#kcGeraeteInfo .kc-gi-box')?.innerText || '' }));
    p('Nachkontrolle: Senden wieder ok → „geholfen“', lauf2.phase === 'ok' && /geholfen/.test(lauf2.text), lauf2.phase);
    p('Protokoll im Fenster: „Senden nach Hause angestoßen · am Stand“', /Letzte Neustarts \(1\)/.test(lauf2.text));
    await pg.click('#kcGeraeteInfo [data-gi="zu"]');

    // Kasse 2 weg → Kassen-Verbindung neu starten, hilft nicht → nächster Schritt
    await pg.click('#kcGeraeteLeiste [data-schluessel="kasse:kasse-02"]');
    await pg.waitForTimeout(400);
    await pg.click('#kcGeraeteInfo [data-gi="knopf"][data-i="0"]');
    await pg.waitForTimeout(100);
    p('Rückfrage Kasse: KASSE 2 groß', await pg.evaluate(() => document.querySelector('#kcGeraeteInfo .kc-gi-frage-name')?.innerText) === 'KASSE 2');
    await pg.click('#kcGeraeteInfo [data-gi="ja"]');
    await pg.waitForTimeout(800);
    p('Kassen-Verbindung von KASSE-02 neu gestartet', schritte.includes('dienst:KASSE-02'), schritte.join(','));
    await pg.evaluate(() => { const echt = Date.now.bind(Date); window.__echtNow = echt; Date.now = () => echt() + 61000; });
    await pg.waitForTimeout(2600);
    const k2 = await pg.evaluate(() => ({ phase: document.querySelector('#kcGeraeteInfo .kc-gi-lauf')?.dataset.phase, text: document.querySelector('#kcGeraeteInfo .kc-gi-box')?.innerText || '' }));
    p('Nach 60 s noch rot → „hat nicht geholfen“ + nächster Schritt', k2.phase === 'fehlgeschlagen' && /hat nicht geholfen/.test(k2.text) && /Nächster Schritt/.test(k2.text), k2.phase);
    await pg.screenshot({ path: path.join(os.tmpdir(), 'kc-geraete-neustart-nicht-geholfen.png') });
    await pg.click('#kcGeraeteInfo [data-gi="knopf"][data-i="0"]');
    await pg.click('#kcGeraeteInfo [data-gi="ja"]');
    await pg.waitForTimeout(600);
    const sperre = await pg.evaluate(() => ({ phase: document.querySelector('#kcGeraeteInfo .kc-gi-lauf')?.dataset.phase, text: document.querySelector('#kcGeraeteInfo .kc-gi-lauf')?.innerText || '' }));
    p('Sofort nochmal → vom Mini-PC abgelehnt („Gerade erst ausgeführt“), kein zweiter Neustart', sperre.phase === 'abgelehnt' && /Gerade erst/.test(sperre.text) && schritte.filter((x) => x === 'dienst:KASSE-02').length === 1, sperre.text);
    await pg.click('#kcGeraeteInfo [data-gi="zu"]');

    // Stufe 3: zu Hause (Fernmodus) – Router lange nicht gelesen → „Router neu abfragen“ über den Auftragsweg
    await pg.evaluate(() => { Date.now = window.__echtNow; });
    await pg.evaluate(() => {
      const M = window.KCLiveMonitor, orig = M.zustand.bind(M);
      M.zustand = () => ({ ...orig(), fernmodus: true });
      window.__auftraege = [];
      window.KCFernmodus = { auftrag: async (pfad, daten) => { window.__auftraege.push({ pfad, daten }); await fetch('http://127.0.0.1:47392/test/router-gelesen', { method: 'POST' }).catch(() => {});
        return new Response(JSON.stringify({ ok: true, ergebnis: { gelesen: true } }), { status: 200, headers: { 'Content-Type': 'application/json' } }); } };
    });
    STAND.miniPc.router = { gesamtBytes: 1073741824, volumenGB: 100, zeit: new Date(Date.now() - 3 * 3600000).toISOString() };
    await pg.waitForTimeout(6000);
    await pg.click('#kcGeraeteLeiste [data-schluessel="mini-pc"]');
    await pg.waitForTimeout(500);
    const knF = await pg.evaluate(() => [...document.querySelectorAll('#kcGeraeteInfo [data-gi="knopf"]')].map((k) => ({ t: k.innerText, an: !k.disabled })));
    p('Zu Hause: „Router neu abfragen“ aktiv (über 2 Std. alt)', knF[1] && knF[1].an, JSON.stringify(knF));
    await pg.click('#kcGeraeteInfo [data-gi="knopf"][data-i="1"]');
    await pg.click('#kcGeraeteInfo [data-gi="ja"]');
    await pg.waitForTimeout(500);
    const auf = await pg.evaluate(() => window.__auftraege);
    p('Zu Hause: Auftrag /geraete/neustart-harmlos {aktion: router-abfragen} über KCFernmodus.auftrag', auf.length === 1 && auf[0].pfad === '/geraete/neustart-harmlos' && auf[0].daten.aktion === 'router-abfragen', JSON.stringify(auf));
    p('Zu Hause: kein direkter Aufruf des Mini-PC-Dienstes', !schritte.some((x) => x.startsWith('direkt:')));
    await pg.waitForTimeout(7000);
    const fernL = await pg.evaluate(() => ({ phase: document.querySelector('#kcGeraeteInfo .kc-gi-lauf')?.dataset.phase, text: document.querySelector('#kcGeraeteInfo .kc-gi-lauf')?.innerText || '' }));
    p('Zu Hause: Nachkontrolle mit gespiegelten Werten → „geholfen“', fernL.phase === 'ok', JSON.stringify(fernL));
    await pg.click('#kcGeraeteInfo [data-gi="zu"]');
    await pg.click('#kcGeraeteLeiste [data-schluessel="kasse:kasse-02"]');
    await pg.waitForTimeout(400);
    const knK = await pg.evaluate(() => [...document.querySelectorAll('#kcGeraeteInfo [data-gi="knopf"]')].map((k) => ({ t: k.innerText, an: !k.disabled })));
    p('Zu Hause: Kassen-Knöpfe grau „nur am Stand“', knK.length === 2 && knK.every((k) => !k.an && /nur am Stand/.test(k.t)), JSON.stringify(knK));
    await pg.screenshot({ path: path.join(os.tmpdir(), 'kc-geraete-neustart-zuhause.png') });
    p('keine Skriptfehler', fehler.length === 0, fehler.join(' | ') || 'keine');
  } catch (x) { p('Browserteil ohne Ausnahme', false, x.message); }
  finally {
    await b.close();
    for (const ws of offen) ws.terminate(); dienst.close(); dienst.closeAllConnections(); web.close(); web.closeAllConnections();
  }
  fertig();
})().catch((x) => { p('ohne Ausnahme', false, x.stack); fertig(); });
