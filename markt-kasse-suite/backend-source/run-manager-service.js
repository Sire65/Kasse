#!/usr/bin/env node
// KC Sync – Produktions-Startpunkt für Manager-Companion + lokalen KC-Webserver.
'use strict';
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const { ManagerCompanion } = require('./manager-companion');
const { KiccRuntimeTelemetry } = require('./kicc-runtime-telemetry');
const { TabletKassenStart, leseKassenKonfig, standardDatenOrdner, zettelWebserverPort } = require('./kassen-start');
const { meldung, erklaere, druckeKasten, SCHRITTE_FENSTER_NEU } = require('./fehlerhilfe');
const { sicherePortFrei, belegtFehler, programmName } = require('./port-freigabe');
const { StandBruecke } = require('./stand-bruecke');
const { RouterZaehler } = require('./router-zaehler');
const { SupabaseZugang } = require('./supabase-zugang');
const { Feierabend } = require('./feierabend');
const { Fernseher, findeBrowser } = require('./fernseher');
const { erstelleMiniPcZustand } = require('./minipc-zustand');
const { GeraeteNeustart } = require('./geraete-neustart');
const { starteTaeglichesAufraeumen } = require('./aufraeumen-taeglich');
const fs = require('fs');

// Start abbrechen - immer mit Kasten (Was / Ursache / Loesung), nie mit rohem Stacktrace.
function startAbbrechen(m) {
  druckeKasten(console.error, [m], 'START ABGEBROCHEN');
  console.error('[Marktag-Start] START ABGEBROCHEN - Ursache und Lösung stehen im Kasten oben.');
  process.exit(1);
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--db') out.dbPath = argv[++i];
    else if (argv[i] === '--port') out.port = Number(argv[++i]);
    else if (argv[i] === '--webserver-port') out.webserverPort = Number(argv[++i]);
    else if (argv[i] === '--frontend-root') out.frontendRoot = argv[++i];
    else if (argv[i] === '--kein-webserver') out.keinWebserver = true;
    else if (argv[i] === '--open-manager') out.openManager = true;
    else if (argv[i] === '--zuhause') out.zuhause = true;
  }
  return out;
}

function portIstFrei(port) {
  return new Promise((resolve) => {
    const test = require('net').createServer();
    test.once('error', () => resolve(false));
    test.once('listening', () => { test.close(() => resolve(true)); });
    test.listen(port, '0.0.0.0');
  });
}

// Tablet-Kassen: der Webserver-Port steht in jedem gedruckten QR-Zettel. Ist er kurz belegt
// (z. B. ein gerade schliessendes altes Fenster), wird bis zu 15 s auf ihn gewartet, bevor -
// mit unuebersehbarer Warnung - auf einen anderen Port ausgewichen wird.
async function warteAufPort(port, sekunden = 15) {
  for (let i = 0; i < sekunden; i++) {
    if (await portIstFrei(port)) return true;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

async function findeFreienPort(wunschPort) {
  for (let versuch = 0; versuch < 50; versuch++) {
    const kandidat = wunschPort + versuch;
    if (await portIstFrei(kandidat)) return kandidat;
  }
  throw new Error('Kein freier Port gefunden.');
}

function warteAufHttp(url, timeoutMs = 12000) {
  const ende = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const versuch = () => {
      if (Date.now() >= ende) return reject(new Error('Lokaler KC-Webserver antwortet nicht.'));
      const req = http.get(url, (res) => {
        res.resume();
        if ((res.statusCode || 500) < 500) resolve();
        else setTimeout(versuch, 250);
      });
      req.setTimeout(1200, () => req.destroy());
      req.on('error', () => setTimeout(versuch, 250));
    };
    versuch();
  });
}

function browserOeffnen(url, pos = null) {
  try {
    let command, args;
    if (process.platform === 'win32') {
      // 25.11.2026 (Befund Mini-PC: „PC-Manager wird geöffnet“ – aber nichts ging auf): „start“ über cmd versagte still,
      // wenn der Starter das Programm startet. Darum zuerst Edge/Chrome direkt, neues Fenster auf dem Hauptbildschirm
      // (oben links = kleiner Monitor, nicht der Fernseher). Nur ohne Edge/Chrome der alte Weg.
      const browser = findeBrowser();
      if (browser) {
        // 26.11.2026: auf dem Bildschirm OHNE Präsentation (auch wenn Windows den Fernseher zur Hauptanzeige gemacht hat)
        const x = pos ? pos.x + 40 : 40, y = pos ? pos.y + 40 : 40;
        const kind = spawn(browser, ['--new-window', `--window-position=${x},${y}`, '--window-size=1280,900', url], { detached: true, stdio: 'ignore' });
        kind.on('error', () => { try { spawn('cmd.exe', ['/d', '/c', 'start', '""', url], { detached: true, stdio: 'ignore', windowsVerbatimArguments: true }).unref(); } catch (e) { /* */ } });
        kind.unref();
        return true;
      }
      command = 'cmd.exe';
      args = ['/d', '/s', '/c', 'start', '', url];
    } else if (process.platform === 'darwin') {
      command = 'open';
      args = [url];
    } else {
      command = 'xdg-open';
      args = [url];
    }
    const child = spawn(command, args, { detached: true, stdio: 'ignore' });
    child.unref();
    return true;
  } catch {
    return false;
  }
}

// KS-04: ZU HAUSE nur den PC-Manager bereitstellen - kein Manager-Dienst, keine Kassen. Der
// PC-Manager liest dann den Stand über Supabase (Fernmodus, pc-manager/kc-fernmodus.js).
async function zuhauseStarten(args, frontendRoot) {
  console.log('==============================================================');
  console.log(' KC MARKTKASSE - PC-MANAGER ZU HAUSE (liest den Stand über Supabase)');
  console.log('==============================================================');
  const wunschPort = args.webserverPort || 8090;
  const frei = await sicherePortFrei(wunschPort, { log: console.log, wofuer: 'Webserver' });
  const port = frei.frei ? wunschPort : await findeFreienPort(wunschPort);
  const web = spawn(process.execPath, ['serve-frontend.js', '--port', String(port), '--root', frontendRoot],
    { cwd: __dirname, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, KC_MODUS: 'zuhause' } });
  web.stdout.on('data', (d) => process.stdout.write(`[Webserver] ${d}`));
  web.stderr.on('data', (d) => process.stderr.write(`[Webserver] ${d}`));
  const url = `http://127.0.0.1:${port}/pc-manager/index.html`;
  try { await warteAufHttp(url); }
  catch (e) {
    startAbbrechen(meldung('webserver', 'PC-Manager-Webseite startet nicht', `Der Webserver auf Port ${port} antwortet nicht.`,
      [...SCHRITTE_FENSTER_NEU.slice(0, 3), 'Bleibt der Fehler: Foto von diesem Fenster an den Betreuer schicken.'], e.message));
  }
  console.log('');
  console.log(`PC-Manager: ${url}`);
  console.log('Fernmodus: Live-Monitor, Kassen, Ausverkauft, Abschlüsse … kommen vom Stand über Supabase.');
  console.log('Unten rechts im PC-Manager steht, wie aktuell die Daten sind.');
  console.log('[Zuhause-Start] BEREIT. Dieses Fenster offen lassen, solange der PC-Manager benutzt wird.');
  if (args.openManager) browserOeffnen(url);
  const ende = () => { try { web.kill('SIGTERM'); } catch (e) { /* */ } process.exit(0); };
  process.on('SIGINT', ende); process.on('SIGTERM', ende);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.zuhause) {
    const paketRoot0 = path.resolve(__dirname, '..', '..');
    return zuhauseStarten(args, path.resolve(args.frontendRoot || process.env.KC_FRONTEND_ROOT || paketRoot0));
  }
  const paketRoot = path.resolve(__dirname, '..', '..');
  const frontendRoot = path.resolve(args.frontendRoot || process.env.KC_FRONTEND_ROOT || paketRoot);
  const dbPath = args.dbPath || process.env.KC_SYNC_MANAGER_DB_PATH || path.join(__dirname, 'kc-sync-manager.sqlite');
  const port = args.port || Number(process.env.KC_SYNC_MANAGER_PORT) || 8543;
  const telemetry = new KiccRuntimeTelemetry({
    programId: 'kc-pc-manager',
    name: 'KC PC Manager',
    version: process.env.KC_PC_MANAGER_VERSION || null,
    build: process.env.KC_PC_MANAGER_BUILD || null
  });

  console.log('==============================================================');
  console.log(' KC MARKTKASSE - PC MANAGER STARTROUTINE');
  console.log('==============================================================');
  console.log(`[KC Start] Paket: ${paketRoot}`);
  console.log(`[KC Start] Web-Wurzel: ${frontendRoot}`);
  // KS-03: belegte Ports freiraeumen - alte Kassenfenster werden beendet (ohne Adminrechte),
  // fremde Programme nur benannt. Erst danach die Datenbank oeffnen, damit kein altes Fenster
  // gleichzeitig hineinschreibt.
  const managerPort = await sicherePortFrei(port, { log: console.log, wofuer: 'Manager-Dienst' });
  if (!managerPort.frei) startAbbrechen(erklaere(belegtFehler(port, managerPort), { was: 'Manager-Dienst starten', port }));
  const livePort = await sicherePortFrei(47392, { log: console.log, wofuer: 'Live-Kanal' });
  console.log(`[KC Sync Manager] Öffne Datenbank: ${dbPath}`);

  let mgr;
  try {
    mgr = new ManagerCompanion({ dbPath });
  } catch (err) {
    telemetry.update({ status: 'OFFLINE', errorCount: 1, message: `Startfehler: ${err.message}` });
    await telemetry.send().catch(()=>{});
    startAbbrechen(erklaere(err, { was: 'Manager-Datenbank öffnen', pfad: dbPath }));
  }

  try {
    const started = performance.now();
    await mgr.start(port);
    telemetry.update({ status: 'ONLINE', latencyMs: performance.now() - started, message: `Manager HTTPS aktiv · Port ${mgr.port}` });
    console.log(`[KC Sync Manager] HTTPS-Server läuft auf https://0.0.0.0:${mgr.port}`);
  } catch (err) {
    telemetry.update({ status: 'OFFLINE', errorCount: 1, message: `Manager-Start: ${err.message}` });
    await telemetry.send().catch(()=>{});
    startAbbrechen(erklaere(err, { was: 'Manager-Dienst starten', port }));
  }

  // Tablet-Kassen (KS-01): Kassenliste vorab lesen - ein Fehler darin darf den Manager nicht
  // aufhalten, wird aber unuebersehbar gemeldet.
  const datenOrdner = standardDatenOrdner();
  let kassenKonfigFehler = null;
  let tabletKassenVorhanden = false;
  const kassenListe = process.env.KC_KASSEN_LISTE ? path.resolve(process.env.KC_KASSEN_LISTE) : path.join(__dirname, 'markttag-kassen.json');
  try { tabletKassenVorhanden = leseKassenKonfig(kassenListe).kassen.length > 0; }
  catch (e) { kassenKonfigFehler = e.kcMeldung || erklaere(e, { was: 'Kassenliste lesen' }); }

  let webserverProzess = null;
  let kassenStart = null;
  let fernseher = null;
  // KC-PCM-LIVE-LEDS Stufe 2: Geräte am Stand für die Geräte-Leiste im PC-Manager (GET /stand-geraete am Manager-Dienst).
  let tvZuletztAbruf = null;
  // KC-PCM-LED-DETAILS Stufe 1: Werte des Mini-PCs für das Infofenster (Version/Laufzeit, nach Hause, Router, Prozessor, Speicher,
  // Platte, Feierabend). Die Bausteine werden erst weiter unten angelegt – vorher ist der jeweilige Wert null (unbekannt).
  const miniPcZustand = erstelleMiniPcZustand({ gestartetUm: Date.now() - Math.round(process.uptime() * 1000), datenOrdner: standardDatenOrdner(),
    quellen: () => {
      const q = {}; // const-Variablen vor ihrer Zeile werfen beim Lesen - darum jede einzeln
      try { q.standBruecke = standBruecke; } catch (e) { q.standBruecke = null; }
      try { q.routerZaehler = routerZaehler; } catch (e) { q.routerZaehler = null; }
      try { q.feierabend = feierabend; } catch (e) { q.feierabend = null; }
      return q;
    } });
  mgr.standGeraeteQuelle = () => ({
    fernseher: fernseher ? fernseher.geraeteZustand({ zuletztAbruf: tvZuletztAbruf }) : { eingerichtet: false, laeuft: false, zuletztAbruf: tvZuletztAbruf, zuletztAbrufVorSek: tvZuletztAbruf ? Math.max(0, Math.round((Date.now() - Date.parse(tvZuletztAbruf)) / 1000)) : null },
    miniPc: miniPcZustand(),
  });
  // Stand-Brücke (KS-04): Buchungen/Übersichten nach Hause (Supabase), Aufträge von zu Hause an die Kassen.
  const standBruecke = new StandBruecke({ manager: mgr, datenOrdner, version: process.env.KC_PC_MANAGER_VERSION || null });
  // KC-PCM-LIVE-LEDS Stufe 3: Uploads nach Hause und Aufträge von zu Hause lassen die Mini-PC-LED flackern (nur Größe).
  standBruecke.verkehrMelden = (bytes) => { try { mgr.verkehr.notiere('mini-pc', bytes); } catch (e) { /* nachrangig */ } };
  // KC-DB-AUFRAEUMEN (A4): Diagnosedaten nach den Fristen in pruneOperationalData (90/30/7 Tage) - 10 Minuten nach dem Start, dann
  // täglich, in Portionen. Buchungen (received_events) nie; live_event_log nur, was die Stand-Brücke schon nach Hause geschickt hat.
  starteTaeglichesAufraeumen({ name: 'Manager-Datenbank', log: console.log,
    schritt: (portion) => mgr.pruneOperationalData(90, 30, 7, 90, { maxZeilen: portion, liveEventBisId: standBruecke.gesendetBis() }) });
  // KC-STAND-STEMPEL (08.12.2026): Stechuhr-Buchungen mit dem Stand-Zugang selbst übertragen (ohne PC-Manager-Fenster).
  mgr.standZugangQuelle = () => standBruecke.zugang;
  // 4G-Datenverbrauch des Stand-Routers (nur wenn im PC-Manager eingerichtet) - geht mit der Stand-Brücke nach Hause.
  const routerZaehler = new RouterZaehler({ datenOrdner });
  standBruecke.routerZaehler = routerZaehler;
  routerZaehler.start();
  // KC-PCM-AUTO-ANMELDUNG: Supabase-Anmeldung des PC-Managers ohne Eintippen (Zugangsdaten nur im Datenordner dieses PCs).
  const supabaseZugang = new SupabaseZugang({ datenOrdner });
  // KC-FEIERABEND: sauber herunterfahren, bevor der Hauptschalter umgelegt wird (Knopf + Sicherheitsnetz per Uhrzeit).
  const feierabend = new Feierabend({ datenOrdner, standBruecke,
    kassen: () => (kassenStart ? kassenStart.kassen.map((k) => ({ id: k.id, name: k.name, port: k.port })) : []) });
  mgr.feierabend = feierabend;
  // KC-PCM-LED-DETAILS Stufe 2: Neustart-Knöpfe im Infofenster (POST /geraete/neustart am Manager-Dienst, feste Aktionsliste, Protokoll).
  // kassenStart und fernseher entstehen erst später – sie werden bei jedem Aufruf frisch gelesen.
  mgr.geraeteNeustart = new GeraeteNeustart({ datenOrdner, quellen: () => ({ standBruecke, routerZaehler, fernseher, kassenStart, manager: mgr }) });
  // KC-KASSE-AUSGABE-TABLET: Auswahl am Ausgabe-Tablet mit den Namen der Tablet-Kassen (gekoppelt bleibt die Quelle).
  const ausgabeGekoppelt = mgr.ausgabe.kassenListe;
  mgr.ausgabe.kassenListe = () => {
    const namen = new Map((kassenStart ? kassenStart.kassen : []).map((k) => [String(k.id).toUpperCase(), k.name || k.id]));
    return ausgabeGekoppelt().map((x) => ({ id: x.id, name: namen.get(String(x.id).toUpperCase()) || x.id }));
  }; // für den Feierabend-Knopf an den Tablets (manager-companion: /api/v1/feierabend)
  const startWarnungen = []; // Meldungen {titel, ursache, loesung[]}
  if (mgr.liveMonitorFehler) {
    const m = erklaere(livePort.frei ? new Error(mgr.liveMonitorFehler) : belegtFehler(47392, livePort), { was: 'Live-Kanal starten', port: 47392 });
    startWarnungen.push({ ...m, titel: `${m.titel} – im PC-Manager bleiben Kassen-LEDs und Live-Verkäufe leer (Kassieren geht trotzdem)` });
  }
  if (!args.keinWebserver) {
    const wunschPort = args.webserverPort || Number(process.env.KC_SYNC_WEBSERVER_PORT) || zettelWebserverPort(datenOrdner) || 8090;
    let webserverPort;
    const webPort = await sicherePortFrei(wunschPort, { log: console.log, wofuer: 'Webserver' });
    if (webPort.frei || (tabletKassenVorhanden && await warteAufPort(wunschPort))) webserverPort = wunschPort;
    else webserverPort = await findeFreienPort(wunschPort);
    if (tabletKassenVorhanden && webserverPort !== wunschPort) {
      const von = webPort.besitzer;
      const fremd = von && webPort.grund === 'fremd';
      startWarnungen.push(meldung('webport', `Port ${wunschPort} ist belegt – die QR-Zettel der Tablets funktionieren so NICHT`,
        `${fremd ? `Das Programm „${programmName(von)}“ (Prozess ${von.pid}) benutzt Port ${wunschPort}; es gehört nicht zum Kassensystem und wird deshalb nicht automatisch beendet.` : `Ein anderes Programm benutzt Port ${wunschPort}.`} Der Webserver läuft deshalb auf ${webserverPort}, die Zettel zeigen aber auf ${wunschPort}.`,
        fremd ? [`„${programmName(von)}“ beenden: Task-Manager (Strg + Umschalt + Esc) → „Details“ → „${programmName(von)}“ (PID ${von.pid}) → „Task beenden“.`, 'Dann das schwarze Fenster schließen und neu starten.'] : SCHRITTE_FENSTER_NEU));
    }
    webserverProzess = spawn(
      process.execPath,
      ['serve-frontend.js', '--port', String(webserverPort), '--root', frontendRoot],
      { cwd: __dirname, stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
        // KS-05: Ort des TV-Pakets und der Stand-Meldungen für die Tablets (Datenordner, nicht Programmordner)
        env: { ...process.env, KC_TV_PAKET_DATEI: path.join(datenOrdner, 'tv-paket.kctv'), KC_STAND_MELDUNGEN_DATEI: path.join(datenOrdner, 'stand-meldungen.json'), KC_TV_PROGRAMM_DATEI: path.join(datenOrdner, 'tv-programm.html') } }
    );
    // KC-PCM-LIVE-LEDS Stufe 2: jeder Abruf des Fernsehers (serve-frontend.js) – nur die Uhrzeit, nur im Speicher.
    webserverProzess.on('message', (nachricht) => {
      if (nachricht && nachricht.art === 'tv-abruf' && typeof nachricht.zuletzt === 'string' && !Number.isNaN(Date.parse(nachricht.zuletzt))) {
        tvZuletztAbruf = nachricht.zuletzt;
        try { mgr.verkehr.notiere('fernseher', Number(nachricht.bytes) || 0); } catch (e) { /* Stufe 3: Anzeige nachrangig */ }
      }
    });
    // Aktionen aus dem PC-Manager (QR-Zettel gedruckt, neuer Schluessel) kommen ueber den
    // Webserver (nur vom PC selbst) per IPC hier an.
    webserverProzess.on('message', async (nachricht) => {
      if (!nachricht || nachricht.art !== 'kassen-start') return;
      const antworte = (inhalt) => { try { webserverProzess.send({ art: 'kassen-start-antwort', anfrageId: nachricht.anfrageId, ...inhalt }); } catch (e) { /* Webserver weg */ } };
      try {
        if (!kassenStart && !/^(stand|router|supabase|feierabend)-/.test(nachricht.aktion)) return antworte({ status: 503, daten: { fehler: 'kassen_start_noch_nicht_bereit' } });
        if (nachricht.aktion === 'status') return antworte({ status: 200, daten: kassenStart.status() });
        if (nachricht.aktion === 'gedruckt') return antworte({ status: 200, daten: kassenStart.zettelGedruckt(nachricht.ids) });
        // KC-KASSE-AUSGABE-TABLET (07.12.2026): Ausgabe-Tablets im Stand-WLAN (Schlüssel vom QR-Zettel) und QR-Zettel im PC-Manager.
        if (nachricht.aktion === 'ausgabe-abfrage' || nachricht.aktion === 'ausgabe-erledigt') {
          const d = nachricht.daten || {};
          if (!kassenStart.ausgabeSchluesselGueltig(d.schluessel)) return antworte({ status: 403, daten: { fehler: 'ausgabe_schluessel_ungueltig' } });
          if (nachricht.aktion === 'ausgabe-erledigt') mgr.ausgabe.erledigtMelden(d.kasse, d.bon, 'ausgabe');
          return antworte({ status: 200, daten: mgr.ausgabe.tabletAbfrage(d.tabletId, d.filter) });
        }
        if (nachricht.aktion === 'ausgabe-gedruckt') return antworte({ status: 200, daten: kassenStart.ausgabeGedruckt() });
        if (nachricht.aktion === 'neuer-ausgabe-schluessel') return antworte({ status: 200, daten: kassenStart.neuerAusgabeSchluessel() });
        if (nachricht.aktion === 'neuer-schluessel') return antworte({ status: 200, daten: await kassenStart.neuerSchluessel(nachricht.id) });
        if (nachricht.aktion === 'stand-status') return antworte({ status: 200, daten: standBruecke.status() });
        if (nachricht.aktion === 'fernseher-sicherstellen') return antworte({ status: 200, daten: { geoeffnet: fernseher ? fernseher.sicherstellen() : false } });
        if (nachricht.aktion === 'stand-einrichten') return antworte({ status: 200, daten: standBruecke.einrichten(nachricht.daten || {}) });
        if (nachricht.aktion === 'stand-abmelden') return antworte({ status: 200, daten: standBruecke.abmelden() });
        if (nachricht.aktion === 'router-status') return antworte({ status: 200, daten: routerZaehler.status() });
        if (nachricht.aktion === 'router-jetzt') return antworte({ status: 200, daten: await routerZaehler.jetztLesen() });
        if (nachricht.aktion === 'router-einrichten') return antworte({ status: 200, daten: await routerZaehler.einrichten(nachricht.daten || {}) });
        if (nachricht.aktion === 'router-volumen') return antworte({ status: 200, daten: routerZaehler.volumenSetzen((nachricht.daten || {}).volumenGB) });
        if (nachricht.aktion === 'router-entfernen') return antworte({ status: 200, daten: routerZaehler.entfernen() });
        if (/^feierabend-/.test(nachricht.aktion)) {
          const d = nachricht.daten || {}, von = d.von === 'desktop' ? 'desktop' : 'pc-manager';
          try {
            if (nachricht.aktion === 'feierabend-status') return antworte({ status: 200, daten: { ...feierabend.status(), protokoll: feierabend.protokoll(10) } });
            if (nachricht.aktion === 'feierabend-pruefen') return antworte({ status: 200, daten: await feierabend.pruefen() });
            if (nachricht.aktion === 'feierabend-starten') return antworte({ status: 200, daten: await feierabend.starten({ von }) });
            if (nachricht.aktion === 'feierabend-abbrechen') return antworte({ status: 200, daten: feierabend.abbrechen({ von }) });
            if (nachricht.aktion === 'feierabend-verschieben') return antworte({ status: 200, daten: feierabend.verschieben({ von, minuten: d.minuten }) });
            if (nachricht.aktion === 'feierabend-einstellungen') return antworte({ status: 200, daten: feierabend.einstellungenSetzen({ sicherheitsnetz: d.sicherheitsnetz, uhrzeit: d.uhrzeit }) });
          } catch (e) { return antworte({ status: 400, daten: { fehler: e.message } }); }
        }
        if (nachricht.aktion === 'supabase-zugang-status') return antworte({ status: 200, daten: supabaseZugang.status() });
        if (nachricht.aktion === 'supabase-zugang-entfernen') return antworte({ status: 200, daten: supabaseZugang.entfernen() });
        if (nachricht.aktion === 'supabase-zugang-einrichten' || nachricht.aktion === 'supabase-auto-anmelden') {
          try {
            return antworte({ status: 200, daten: nachricht.aktion === 'supabase-auto-anmelden' ? await supabaseZugang.anmelden() : await supabaseZugang.einrichten(nachricht.daten || {}) });
          } catch (e) {
            return antworte({ status: e.nichtEingerichtet ? 404 : e.abgelehnt ? 401 : 502, daten: { fehler: e.message, status: supabaseZugang.status() } });
          }
        }
        return antworte({ status: 404, daten: { fehler: 'aktion_unbekannt' } });
      } catch (e) {
        return antworte({ status: 400, daten: { fehler: String(e && e.message || e) } });
      }
    });
    webserverProzess.stdout.on('data', (d) => process.stdout.write(`[Webserver] ${d}`));
    webserverProzess.stderr.on('data', (d) => {
      telemetry.update({ status: 'DEGRADED', errorCount: Number(telemetry.state.errorCount || 0) + 1, message: 'PC-Manager-Webserver meldet Fehler' });
      process.stderr.write(`[Webserver] ${d}`);
    });
    webserverProzess.on('exit', (code) => {
      if (code && code !== 0) telemetry.update({ status: 'DEGRADED', errorCount: Number(telemetry.state.errorCount || 0) + 1, message: `PC-Manager-Webserver beendet · Code ${code}` });
    });

    const managerUrl = `http://127.0.0.1:${webserverPort}/pc-manager/index.html`;
    try { await warteAufHttp(managerUrl); }
    catch (e) {
      startAbbrechen(meldung('webserver', 'PC-Manager-Webseite startet nicht',
        `Der Webserver auf Port ${webserverPort} antwortet nicht – meist blockiert ein Virenscanner „node.exe“ oder der Port ist belegt.`,
        [...SCHRITTE_FENSTER_NEU.slice(0, 3), 'Meldet der Virenscanner etwas: „node.exe“ zulassen.', 'Bleibt der Fehler: Foto von diesem Fenster an den Betreuer schicken.'], e.message));
    }
    telemetry.update({ status: 'ONLINE', message: `Manager + PC-Manager-Webserver aktiv · ${webserverPort}` });

    // Tablet-Kassen starten: feste Ports, dauerhafte Schluessel, Kopplung nur wenn noetig.
    let kassenStatus = null;
    if (kassenKonfigFehler) {
      startWarnungen.push(kassenKonfigFehler);
    } else {
      try {
        const ks = new TabletKassenStart({ manager: mgr, backendDir: __dirname, frontendRoot, datenOrdner, konfigDatei: kassenListe });
        kassenStatus = await ks.start({ webserverPort });
        kassenStart = ks;
        standBruecke.kassenStart = ks; // KC-STAND-KASSEN-QR: Kassen-QR-Codes für den Adminbereich der Club-App
        // (Meldungen der Kassen kommen live dazu - siehe Stand-Meldungen unten)
      } catch (e) {
        const m = e.kcMeldung || erklaere(e, { was: 'Tablet-Kassen starten' });
        startWarnungen.push({ ...m, titel: `Tablet-Kassen NICHT gestartet – ${m.titel}` });
        telemetry.update({ status: 'DEGRADED', errorCount: Number(telemetry.state.errorCount || 0) + 1, message: `Tablet-Kassen: ${e.message}` });
      }
    }

    console.log('');
    console.log('-------------------- START BEREIT ----------------------------');
    console.log(`PC-Manager:   ${managerUrl}`);
    console.log(`Kasse lokal:  http://127.0.0.1:${webserverPort}/pos/index.html`);
    console.log(`Money Butler: http://127.0.0.1:${webserverPort}/money-butler/index.html`);
    console.log('--------------------------------------------------------------');
    if (kassenStatus && kassenStatus.aktiv) {
      console.log(`Tablet-Kassen (PC-Adresse ${kassenStatus.lanAdresse || 'UNBEKANNT'}, ${kassenStatus.adressGrund || ''}):`);
      for (const k of kassenStatus.kassen) {
        const zettel = { gueltig: 'QR-Zettel gueltig', veraltet: 'QR-ZETTEL VERALTET - neu drucken', nicht_gedruckt: 'QR-Zettel noch nicht gedruckt' }[k.zettel] || k.zettel;
        console.log(`  ${k.id.padEnd(10)} Port ${k.port}  Dienst: ${k.dienst === 'laeuft' ? 'laeuft' : 'STEHT'}  ${zettel}`);
      }
      console.log(`QR-Zettel drucken: http://127.0.0.1:${webserverPort}/pc-manager/kassen-zettel.html`);
    }
    // KS-05: Fernseher - Präsentation im Vollbild (Edge-Kiosk), PC-Manager nicht davor, wenn nur ein Bildschirm
    fernseher = new Fernseher({ einstellungsDatei: process.env.KC_STAND_EINSTELLUNGEN || path.join(__dirname, 'stand-einstellungen.json'), datenOrdner, webserverPort });
    const tv = fernseher.start();
    if (tv.meldung) startWarnungen.push(tv.meldung);
    if (fernseher.einstellungen.aktiv) console.log(`Fernseher-Präsentation: ${fernseher.url}`);

    standBruecke.start();
    feierabend.start();
    const fa = feierabend.status();
    console.log(fa.sicherheitsnetz.aktiv ? `Feierabend: Sicherheitsnetz aktiv – der PC fährt spätestens um ${fa.einstellungen.uhrzeit} Uhr selbst herunter (vorher Warnung).` : 'Feierabend: Sicherheitsnetz aus.');
    const sb = standBruecke.status();
    console.log(sb.eingerichtet
      ? `Verbindung nach Hause (Supabase): eingerichtet für Stand „${sb.standName}“ – Buchungen gehen laufend nach Hause.`
      : 'Verbindung nach Hause (Supabase): nicht eingerichtet (nur nötig, wenn der PC-Manager zu Hause mitlesen soll).');
    console.log('--------------------------------------------------------------');
    // Alle aktuellen Meldungen: feste vom Start + laufende der Kassen und der Verbindung nach Hause.
    const alleMeldungen = () => {
      const liste = [...startWarnungen, ...(kassenStart ? kassenStart.meldungen : [])];
      const sbm = standBruecke.status().meldung; if (sbm) liste.push(sbm);
      for (const m of feierabend.meldungen()) liste.push(m);
      const gesehen = new Set();
      return liste.filter((m) => { const k = m.schluessel || m.titel; if (gesehen.has(k)) return false; gesehen.add(k); return true; });
    };
    // Für die Tablets (falls nur der Fernseher als Bildschirm dient): alle 10 s aktualisiert.
    const meldungenDatei = path.join(datenOrdner, 'stand-meldungen.json');
    const meldungenSchreiben = () => {
      try {
        const m = alleMeldungen().map((x) => ({ titel: x.titel, ursache: x.ursache, loesung: x.loesung }));
        fs.mkdirSync(datenOrdner, { recursive: true });
        fs.writeFileSync(`${meldungenDatei}.tmp`, JSON.stringify({ stand: new Date().toISOString(), meldungen: m }));
        fs.renameSync(`${meldungenDatei}.tmp`, meldungenDatei);
      } catch (e) { /* Anzeige auf den Tablets ist Zusatz */ }
    };
    meldungenSchreiben();
    const meldungenTakt = setInterval(meldungenSchreiben, 10000); if (meldungenTakt.unref) meldungenTakt.unref();

    const startMeldungen = alleMeldungen();
    if (startMeldungen.length) {
      druckeKasten(console.log, startMeldungen, 'ACHTUNG');
      console.log(`[Marktag-Start] BEREIT MIT WARNUNGEN (${startMeldungen.length}) - Ursache und Lösung stehen im Kasten oben.`);
    } else {
      console.log('[Marktag-Start] ALLES BEREIT');
    }
    console.log('Dieses Fenster während des Betriebs geöffnet lassen.');
    console.log('Beenden mit Strg+C.');
    console.log('');

    if (args.openManager && tv.gestartet && tv.einBildschirm) {
      console.log('[KC Start] PC-Manager wird NICHT automatisch geöffnet (nur ein Bildschirm, dort läuft die Präsentation). Von Hand: ' + managerUrl);
    } else if (args.openManager) {
      const ok = browserOeffnen(managerUrl, fernseher && fernseher.bedienBildschirm ? fernseher.bedienBildschirm() : null);
      console.log(ok ? '[KC Start] PC-Manager wird im Standardbrowser geöffnet.' : '[KC Start] Browser konnte nicht automatisch geöffnet werden.');
    }
  }

  telemetry.start();
  let stopping = false;
  async function shutdown(signal) {
    if (stopping) return;
    stopping = true;
    console.log(`[KC Sync Manager] ${signal} empfangen, beende sauber …`);
    telemetry.update({ status: 'OFFLINE', message: `Beendet: ${signal}` });
    await telemetry.send().catch(()=>{});
    telemetry.stop();
    try { standBruecke.stop(); } catch {}
    try { feierabend.stop(); } catch {}
    try { fernseher?.stop(); } catch {}
    try { await kassenStart?.stop(); } catch {}
    try { mgr.server?.close(); } catch {}
    try { webserverProzess?.kill('SIGTERM'); } catch {}
    console.log('[KC Sync Manager] Beendet.');
    process.exit(0);
  }
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('uncaughtException', async (err) => {
    telemetry.update({ status: 'OFFLINE', errorCount: Number(telemetry.state.errorCount || 0) + 1, message: `Uncaught: ${err.message}` });
    await telemetry.send().catch(()=>{});
    druckeKasten(console.error, [erklaere(err, { was: 'Laufender Betrieb' })], 'PROGRAMM BEENDET');
    console.error('[KC Sync Manager] Das Programm wurde beendet. Tablets kassieren offline weiter; nach dem Neustart werden die Bons nachgereicht.');
    process.exit(1);
  });

  console.log('[KC Sync Manager] Läuft.');
}

main().catch((e) => startAbbrechen(erklaere(e, { was: 'Start' })));
