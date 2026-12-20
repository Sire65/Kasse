/* KC-SEC-FERNBEFEHL-HERKUNFT (r141, Paket F1): Fremde Webseiten im Browser des Stand-PCs dürfen über den lokalen Kanal
   des Manager-Dienstes (47392) weder Befehle auslösen noch Daten lesen.
   Vorher: Origin wurde zurückgespiegelt, der Körper unabhängig vom Content-Type per JSON.parse gelesen. Ein einfacher
   text/plain-POST von jeder Webseite genügte für {"registerId":"KASSE-01","command":"datenbank_leeren"}.
   Teil 1: Dienst direkt (Node). Teil 2: echter Browser – fremde Seite (127.0.0.2) gegen PC-Manager-Seite (127.0.0.1). */
'use strict';
const path = require('path'), http = require('http'), fs = require('fs');
const B = path.join(__dirname, '../markt-kasse-suite/backend-source/manager-companion');
const { ManagerCompanion } = require(path.join(B, 'index.js'));
const H = require(path.join(B, 'herkunft.js'));
const WebSocket = require(path.join(__dirname, '../markt-kasse-suite/backend-source/node_modules/ws'));
let ok = 0, rot = 0;
const p = (n, g, i = '') => { if (g) ok++; else rot++; console.log(`${g ? '  OK   ' : 'FEHLER '} ${n}${g ? '' : ' – ' + i}`); };
const PORT = 47413, SEITEN_PORT = 47414;
const PC = `http://127.0.0.1:${SEITEN_PORT}`, FREMD = 'https://boese.example';

const frage = (methode, pfad, koepfe = {}, koerper) => new Promise((res) => {
  const r = http.request({ host: '127.0.0.1', port: PORT, path: pfad, method: methode, headers: koepfe }, (a) => {
    let t = ''; a.on('data', (c) => { t += c; }); a.on('end', () => res({ status: a.statusCode, acao: a.headers['access-control-allow-origin'], erlaubt: a.headers['access-control-allow-headers'] || '', text: t }));
  });
  r.on('error', (e) => res({ status: 0, text: e.message })); if (koerper) r.write(koerper); r.end();
});
const ws = (origin) => new Promise((res) => {
  const s = new WebSocket(`ws://127.0.0.1:${PORT}/live-monitor`, origin ? { origin } : {});
  const t = setTimeout(() => { try { s.terminate(); } catch (e) { /* */ } res('zeit'); }, 3000);
  s.on('open', () => { clearTimeout(t); s.close(); res('offen'); });
  s.on('error', () => { clearTimeout(t); res('abgelehnt'); });
});

(async () => {
  // --- Regeln der Herkunft ---
  for (const o of ['http://127.0.0.1:8090', 'http://localhost:8090', 'https://localhost:8443', 'http://[::1]:8090']) p(`amPc: ${o}`, H.amPc(o) === true);
  for (const o of [undefined, '', 'null', 'https://example.com', 'http://192.168.1.20:8090', 'http://127.0.0.2', 'http://127.0.0.1.example.com', 'http://127.0.0.1:8090/pfad']) p(`amPc fremd: ${JSON.stringify(o)}`, H.amPc(o) === false);

  const dienst = new ManagerCompanion({ dbPath: ':memory:' }); await dienst._setupLiveMonitor(PORT);
  const befehle = () => dienst.db.prepare('SELECT COUNT(*) AS n FROM remote_commands').get().n;
  const angriff = JSON.stringify({ registerId: 'KASSE-01', command: 'datenbank_leeren' });

  // --- Schreibende Wege: fremde Seite mit einfachem Text-POST (kein Preflight im Browser) ---
  const SCHREIBEN = [['/remote-command/queue', angriff], ['/master-data/push', '{"articles":[]}'], ['/kassen/datenschluessel', '{"registerId":"KASSE-01","dataKey":"a","cardKey":"b"}'],
    ['/kassen/kopplung-widerrufen', '{"registerId":"KASSE-01"}'], ['/dienstplan/push', '{}'], ['/api/v1/cash-transfer/queue', '{}'], ['/api/v1/finance-transfer/queue', '{}'],
    ['/bargeld/uebergabe', '{}'], ['/bargeld/protokoll', '{}'], ['/gutscheine/melden', '{"gutscheine":[]}'], ['/zeiterfassung/melden', '{"ereignisse":[]}'],
    ['/sold-out-status/setzen', '{"articleId":"x","soldOut":true}'], ['/kassenprotokoll/alt-loeschen', '{}'], ['/bediener-einstellungen/setzen', '{}']];
  for (const [pfad, k] of SCHREIBEN) {
    const a = await frage('POST', pfad, { Origin: FREMD, 'Content-Type': 'text/plain' }, k);
    p(`fremde Webseite: POST ${pfad} (text/plain) → 403 ohne Freigabe`, a.status === 403 && a.acao === undefined && /fremde_herkunft/.test(a.text), JSON.stringify(a).slice(0, 160));
    const n = await frage('POST', pfad, { Origin: 'null', 'Content-Type': 'text/plain' }, k);
    p(`Sandbox-Rahmen (Origin null): POST ${pfad} → 403`, n.status === 403 && n.acao === undefined, JSON.stringify(n).slice(0, 160));
  }
  p('kein Befehl wurde eingereiht', befehle() === 0, String(befehle()));

  // --- Vorabfrage ---
  const vf = await frage('OPTIONS', '/remote-command/queue', { Origin: FREMD, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,x-kc-aktion' });
  p('fremde Webseite: Vorabfrage → 403 ohne Freigabe', vf.status === 403 && vf.acao === undefined, JSON.stringify(vf));
  const vp = await frage('OPTIONS', '/remote-command/queue', { Origin: PC, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,x-kc-aktion' });
  p('PC-Manager: Vorabfrage erlaubt Content-Type und X-KC-Aktion', vp.status === 204 && vp.acao === PC && /X-KC-Aktion/.test(vp.erlaubt) && /Content-Type/.test(vp.erlaubt), JSON.stringify(vp));
  const vz = await frage('OPTIONS', '/zentral/zeiten', { Origin: PC });
  p('PC-Manager: Vorabfrage /zentral erlaubt X-KC-Aktion (alle POST des PC-Managers tragen ihn)', vz.status === 204 && /X-KC-Aktion/.test(vz.erlaubt), JSON.stringify(vz));

  // --- PC-Manager-Seite: nur mit Kopf und JSON ---
  const ohneKopf = await frage('POST', '/remote-command/queue', { Origin: PC, 'Content-Type': 'application/json' }, angriff);
  p('Seite dieses PCs ohne X-KC-Aktion → 403', ohneKopf.status === 403 && /kopf_fehlt/.test(ohneKopf.text), JSON.stringify(ohneKopf));
  const text = await frage('POST', '/remote-command/queue', { Origin: PC, 'Content-Type': 'text/plain', 'X-KC-Aktion': '1' }, angriff);
  p('Seite dieses PCs mit Kopf, aber text/plain → 415', text.status === 415 && /nur_json/.test(text.text), JSON.stringify(text));
  p('noch immer kein Befehl eingereiht', befehle() === 0, String(befehle()));
  const richtig = await frage('POST', '/remote-command/queue', { Origin: PC, 'Content-Type': 'application/json; charset=utf-8', 'X-KC-Aktion': '1' }, JSON.stringify({ registerId: 'KASSE-01', command: 'sperren' }));
  p('PC-Manager mit Kopf und JSON → eingereiht', richtig.status === 200 && richtig.acao === PC && /eingereiht/.test(richtig.text) && befehle() === 1, JSON.stringify(richtig));

  // --- Ohne Browser (Stand-Bruecke, Starter): unverändert ---
  const bruecke = await frage('POST', '/remote-command/queue', { 'Content-Type': 'application/json' }, JSON.stringify({ registerId: 'KASSE-02', command: 'entsperren' }));
  p('Stand-Brücke (ohne Origin) wie bisher → eingereiht', bruecke.status === 200 && befehle() === 2, JSON.stringify(bruecke));
  const harmlos = await frage('POST', '/geraete/neustart-harmlos', { Origin: PC, 'Content-Type': 'application/json' }, '{}');
  p('/geraete/neustart-harmlos behält eigene Regel (mit Origin 403 nur_stand_bruecke)', harmlos.status === 403 && /nur_stand_bruecke/.test(harmlos.text), JSON.stringify(harmlos));

  // --- Lesende Wege ---
  for (const pfad of ['/verkaeufe-abholen', '/bargeld/tagesstand', '/kassen-verbindungen', '/gutscheine/liste', '/abschluesse/liste', '/zeiterfassung/liste', '/live-event-log', '/kassen-statistik']) {
    const a = await frage('GET', pfad, { Origin: FREMD });
    p(`fremde Webseite: GET ${pfad} → 403 ohne Freigabe`, a.status === 403 && a.acao === undefined, JSON.stringify(a).slice(0, 160));
    const b = await frage('GET', pfad, { Origin: PC });
    p(`PC-Manager: GET ${pfad} → beantwortet`, b.status === 200 && b.acao === PC, JSON.stringify(b).slice(0, 160));
  }
  const gesund = await frage('GET', '/health', { Origin: FREMD });
  p('/health bleibt für jeden offen (Kopfzeile der Kasse, nur Kennung und Uhrzeit)', gesund.status === 200 && gesund.acao === '*');

  // --- Live-Monitor (WebSocket) ---
  p('Live-Monitor: fremde Webseite wird abgewiesen', (await ws(FREMD)) === 'abgelehnt');
  p('Live-Monitor: Origin null wird abgewiesen', (await ws('null')) === 'abgelehnt');
  p('Live-Monitor: PC-Manager verbindet', (await ws(PC)) === 'offen');
  p('Live-Monitor: ohne Browser verbindet (Werkzeuge auf dem PC)', (await ws(undefined)) === 'offen');

  // --- Teil 2: echter Browser ---
  const kopfJs = fs.readFileSync(path.join(__dirname, '../pc-manager/kc-lokaler-dienst-kopf.js'), 'utf8');
  p('schulung/pc-manager: Kopf-Datei byte-gleich', kopfJs === fs.readFileSync(path.join(__dirname, '../schulung/pc-manager/kc-lokaler-dienst-kopf.js'), 'utf8'));
  for (const d of ['pc-manager', 'schulung/pc-manager']) {
    const html = fs.readFileSync(path.join(__dirname, '..', d, 'index.html'), 'utf8');
    const kopf = html.indexOf('kc-lokaler-dienst-kopf.js'), fern = html.indexOf('kc-fernmodus.js');
    p(`${d}/index.html lädt die Kopf-Datei${fern >= 0 ? ' vor dem Fernmodus' : ''}`, kopf > 0 && (fern < 0 || kopf < fern));
  }
  const seiten = http.createServer((req, res) => {
    if (req.url.startsWith('/kopf.js')) { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end(kopfJs); }
    res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<!doctype html><title>t</title>');
  });
  await new Promise((r) => seiten.listen(SEITEN_PORT, '0.0.0.0', r));
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ timezoneId: 'Europe/Berlin' });
    // fremde Seite (anderer Ursprung, z. B. eine geöffnete Webseite): einfacher Text-POST wie beim Angriff
    const fremd = await ctx.newPage(); await fremd.goto(`http://127.0.0.2:${SEITEN_PORT}/`);
    const vorher = befehle();
    const erg = await fremd.evaluate(async ([port, k]) => {
      const r = [];
      try { await fetch(`http://127.0.0.1:${port}/remote-command/queue`, { method: 'POST', mode: 'no-cors', body: k }); r.push('gesendet'); } catch (e) { r.push('fehler'); }
      try { const a = await fetch(`http://127.0.0.1:${port}/verkaeufe-abholen`); r.push(a.status); } catch (e) { r.push('gesperrt'); }
      try { await fetch(`http://127.0.0.1:${port}/remote-command/queue`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-KC-Aktion': '1' }, body: k }); r.push('durch'); } catch (e) { r.push('vorabfrage_abgelehnt'); }
      return r;
    }, [PORT, angriff]);
    await new Promise((r) => setTimeout(r, 300));
    p('Browser, fremde Seite: Text-POST löst keinen Befehl aus', befehle() === vorher, `${vorher} → ${befehle()}`);
    p('Browser, fremde Seite: Verkäufe nicht lesbar', erg[1] === 'gesperrt', JSON.stringify(erg));
    p('Browser, fremde Seite: Kopf mitgeschickt → Vorabfrage abgelehnt', erg[2] === 'vorabfrage_abgelehnt', JSON.stringify(erg));
    // PC-Manager-Seite mit Kopf-Datei: Aufrufer schicken ihren POST wie immer (ohne eigenen Kopf)
    const pc = await ctx.newPage(); await pc.goto(`${PC}/`); await pc.evaluate((port) => { window.KC_SYNC_LIVE_MONITOR_PORT = port; }, PORT); await pc.addScriptTag({ url: '/kopf.js' });
    const st = await pc.evaluate(async (port) => {
      const a = await fetch(`http://127.0.0.1:${port}/remote-command/queue`, { method: 'POST', body: JSON.stringify({ registerId: 'KASSE-03', command: 'sperren' }) });
      const b = await fetch(`http://127.0.0.1:${port}/verkaeufe-abholen`);
      return [a.status, b.status, typeof window.KCLokalerDienstKopf.kennzeichnen];
    }, PORT);
    p('Browser, PC-Manager: POST ohne eigenen Kopf geht durch (Kopf-Datei setzt X-KC-Aktion und JSON)', st[0] === 200 && befehle() === vorher + 1, JSON.stringify(st));
    p('Browser, PC-Manager: Verkäufe lesbar', st[1] === 200, JSON.stringify(st));
  } finally { await browser.close(); seiten.close(); }

  console.log(`\n${ok}/${ok + rot} Prüfungen bestanden`);
  process.exit(rot ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
