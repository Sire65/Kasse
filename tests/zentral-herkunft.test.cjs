/* KC-SEC-ZENTRAL-HERKUNFT: /zentral/* des Manager-Dienstes antwortet nur dem PC-Manager auf diesem PC, keiner fremden Webseite. */
'use strict';
const path = require('path'), http = require('http'), fs = require('fs');
const B = path.join(__dirname, '../markt-kasse-suite/backend-source/manager-companion');
const { ManagerCompanion } = require(path.join(B, 'index.js'));
const H = require(path.join(B, 'herkunft.js'));
let ok = 0, rot = 0;
const p = (n, g, i = '') => { if (g) ok++; else rot++; console.log(`${g ? '  OK   ' : 'FEHLER '} ${n}${g ? '' : ' – ' + i}`); };
const PORT = 47411;
const frage = (methode, pfad, origin, koerper) => new Promise((res) => {
  const r = http.request({ host: '127.0.0.1', port: PORT, path: pfad, method: methode, headers: { ...(origin !== undefined ? { Origin: origin } : {}), ...(koerper ? { 'Content-Type': 'application/json' } : {}) } }, (a) => {
    let t = ''; a.on('data', (c) => { t += c; }); a.on('end', () => res({ status: a.statusCode, acao: a.headers['access-control-allow-origin'], text: t }));
  });
  r.on('error', (e) => res({ status: 0, text: e.message })); if (koerper) r.write(koerper); r.end();
});
(async () => {
  for (const o of [undefined, null, '', 'null', 'http://127.0.0.1:8090', 'http://localhost:8090', 'http://127.0.0.1', 'https://localhost:8443', 'http://[::1]:8090']) p(`erlaubt: ${JSON.stringify(o)}`, H.lokal(o) === true);
  for (const o of ['https://example.com', 'http://192.168.1.20:8090', 'http://127.0.0.1.example.com', 'http://localhost.example.com', 'http://example.com@127.0.0.1', 'http://127.0.0.1:8090/pfad', 'file://', 'ftp://127.0.0.1', 'http://127.0.0.2', 'x'.repeat(300), 42]) p(`fremd: ${JSON.stringify(String(o).slice(0, 40))}`, H.lokal(o) === false);

  const dienst = new ManagerCompanion({ dbPath: ':memory:' }); await dienst._setupLiveMonitor(PORT);
  const fremd = 'https://boese.example';
  for (const [m, pfad, k] of [['GET', '/zentral/zustand'], ['GET', '/zentral/personen'], ['POST', '/zentral/zeiten', '{}'], ['POST', '/zentral/pseudonyme', '{}'], ['POST', '/zentral/einrichten', '{}'], ['OPTIONS', '/zentral/personen']]) {
    const a = await frage(m, pfad, fremd, k);
    p(`fremde Webseite: ${m} ${pfad} → 403 ohne Freigabe`, a.status === 403 && a.acao === undefined && /nur_am_pc_selbst|fremde_herkunft/.test(a.text), JSON.stringify(a));
  }
  const stand = await frage('GET', '/zentral/zustand', 'http://192.168.1.20:8090');
  p('Seite von einem anderen Gerät im Stand-Netz: 403', stand.status === 403 && stand.acao === undefined);
  // r143 (PRUEFUNG_FUENF H2): "null" (Sandbox-Rahmen einer fremden Seite) ist für /zentral/* jetzt fremd - F1-Tor
  for (const m of ['GET /zentral/zustand', 'GET /zentral/personen', 'POST /zentral/zeiten']) {
    const [mm, pf] = m.split(' '); const a = await frage(mm, pf, 'null', mm === 'POST' ? '{}' : undefined);
    p(`Herkunft "null": ${m} → 403 ohne Freigabe`, a.status === 403 && a.acao === undefined, JSON.stringify(a));
  }
  for (const o of ['http://127.0.0.1:8090', 'http://localhost:8090', undefined]) {
    const a = await frage('GET', '/zentral/zustand', o);
    p(`PC-Manager (${o === undefined ? 'ohne Herkunft' : o}): Zustand wird beantwortet`, a.status === 200 && (o === undefined ? a.acao === undefined : a.acao === o) && a.text.startsWith('{'), JSON.stringify(a).slice(0, 200));
  }
  const vor = await frage('OPTIONS', '/zentral/zeiten', 'http://127.0.0.1:8090');
  p('PC-Manager: Vorabfrage für Senden weiter erlaubt', vor.status === 204 && vor.acao === 'http://127.0.0.1:8090');
  // r141 (F1, KC-SEC-FERNBEFEHL-HERKUNFT): seitdem lehnt der ganze Kanal fremde Webseiten ab (tests/fernbefehl-herkunft.test.cjs)
  const andere = await frage('GET', '/kassen-verbindungen', fremd);
  p('andere Wege des Dienstes: fremde Webseite seit r141 ebenfalls abgelehnt', andere.status === 403 && andere.acao === undefined, JSON.stringify(andere).slice(0, 120));
  for (const d of ['pc-manager', 'schulung/pc-manager']) p(`${d}: PC-Manager ruft den Dienst über 127.0.0.1 oder localhost`, /127\.0\.0\.1|localhost/.test(fs.readFileSync(path.join(__dirname, '..', d, 'kc-zentral.js'), 'utf8')));
  console.log(`\n${ok}/${ok + rot} Prüfungen bestanden`);
  process.exit(rot ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
