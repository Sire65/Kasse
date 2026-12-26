/* r187 – KC-SCHULUNG-SENDET-NICHT, KC-SCHULUNG-TV-EIGENE-ABLAGE. Aufruf: node tests/schulung-sendet-nicht.test.cjs
   1. Aufträge aus dem Schulungs-PC-Manager (Fernbefehl, Stammdaten, Geldübergabe …) erreichen den Manager-Dienst nicht, Lesen geht weiter.
   2. Der Money Butler der Schulung sendet keine Übergabe und keine Zählung an die Vereinsdatenbank, auch nicht mit Zugriffstoken.
   3. TV-Designer der Schulung: Geübtes bleibt in der Übung, der echte TV-Designer behält seine Präsentation.
   Gegenprobe jeweils mit dem echten PC-Manager. Alle Netzaufrufe werden abgefangen, es geht nichts hinaus. */
'use strict';
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z !== '' ? '  [' + z + ']' : ''}`); if (!b) f++; };
setTimeout(() => { console.log('FEHLER  Zeitlimit (5 min) überschritten'); process.exit(1); }, 5 * 60 * 1000).unref();
const lies = (d) => fs.readFileSync(path.join(W, d), 'utf8'), T = JSON.stringify;
const TYP = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const DIENST = 'http://127.0.0.1:47392', PROJEKT = 'fs3.visualDesigner.project', OBERFLAECHEN = 'kc.kassenoberflaechen.v1';

(async () => {
  const skripte = (d) => [...lies(d).matchAll(/<script[^>]*src="([^"?]+)/g)].map((x) => x[1].split('/').pop());
  pr('Money Butler der Schulung: Sperre und eigene Ablage vor allen anderen Skripten', T(skripte('schulung/money-butler/index.html').slice(0, 2)) === T(['kc-schulung-schreibsperre.js', 'kc-schulung-eigene-ablage.js']));
  for (const d of ['index.html', 'KC_TV_START.html']) pr(`TV-Designer der Schulung, ${d}: eigene Ablage zuerst`, skripte('schulung/pc-manager/tv-designer/' + d)[0] === 'kc-schulung-eigene-ablage.js');
  pr('Echte Programme laden beides nicht', ['money-butler/index.html', 'pc-manager/index.html', 'pc-manager/tv-designer/index.html', 'pc-manager/tv-designer/KC_TV_START.html'].every((d) => !lies(d).includes('kc-schulung-schreibsperre') && !lies(d).includes('kc-schulung-eigene-ablage')));
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/schulung-sendet-nicht.test.cjs'));

  const server = http.createServer((q, r) => { const d = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(d, (e, x) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYP[path.extname(d)] || 'application/octet-stream' }); return r.end(x); }); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const B = `http://127.0.0.1:${server.address().port}/`;
  const b = await chromium.launch();
  try {
    const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1400, height: 900 } }), js = [], hinaus = [];
    const kopf = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
    await ctx.route('**/*', (q) => {
      const a = q.request(), u = a.url(); if (/^(blob|data):/.test(u) || (u.startsWith(B) && !u.includes('/kc-kassen-start/'))) return q.continue();
      if (!['GET', 'HEAD', 'OPTIONS'].includes(a.method())) hinaus.push(`${a.method()} ${new URL(u).pathname}`);
      return q.fulfill({ status: 200, headers: kopf, contentType: 'application/json', body: '{"id":"x","eingereiht":true}' });
    });
    await ctx.routeWebSocket(/.*/, (ws) => ws.close());
    const auf = async (d, warte) => { const p = await ctx.newPage(); p.on('pageerror', (e) => js.push(`${d}: ${e.message}`)); p.on('dialog', (x) => x.accept().catch(() => {})); await p.goto(B + d); await p.waitForFunction(warte, null, { timeout: 60000 }); return p; };
    const manager = () => typeof articles !== 'undefined' && articles.length > 0 && !!window.KCManagerMessages;
    const butler = () => !!window.KCMoneyButlerCommunicator;

    // 1. Aufträge an den Manager-Dienst
    const s = await auf('schulung/pc-manager/index.html', manager); await s.waitForTimeout(2500);
    pr('Schulungs-PC-Manager sendet beim Öffnen nichts', hinaus.length === 0, hinaus.join()); hinaus.length = 0;
    const wege = ['/remote-command/queue', '/master-data/push', '/dienstplan/push', '/sold-out-status/setzen', '/kassen/kopplung-widerrufen', '/geraete/neustart', '/api/v1/finance-transfer/queue', '/api/v1/cash-transfer/queue', '/zeiterfassung/cloud-senden', '/bediener-einstellungen/setzen'];
    const senden = (p, liste) => p.evaluate(async ([D, w]) => { const o = []; for (const x of w) { const a = await fetch(x.startsWith('/kc-') ? x : D + x, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }); o.push([x, a.status, (await a.json().catch(() => ({}))).code || '']); } return o; }, [DIENST, liste]);
    const r1 = await senden(s, [...wege, '/kc-kassen-start/tv-programm']);
    pr('Alle Aufträge an Manager- und Stand-Dienst ehrlich abgelehnt (403)', r1.every((x) => x[1] === 403 && x[2] === 'KC_SCHULUNG_SCHREIBSPERRE'), T(r1.filter((x) => x[1] !== 403)));
    await s.evaluate(async () => { document.querySelector('#kcSchulungSperreHinweis').hidden = true; await window.KCUebergabeprotokoll?.melden?.({ id: 'x' }, 'test'); await window.KCBargeldStatistik?.melden?.({ id: 'x' }, 'test'); });
    pr('Keiner davon hat die Seite verlassen', hinaus.length === 0, hinaus.join());
    const hinweis = await s.evaluate(() => { const e = document.querySelector('#kcSchulungSperreHinweis'); return e.hidden ? '' : e.textContent; });
    pr('Die Bedienperson sieht, dass nichts gesendet wurde', /wurde NICHT gesendet – aus der Schulung geht nichts an die echten Kassen/.test(hinweis), hinweis);
    pr('Lesen beim Manager-Dienst bleibt möglich', await s.evaluate(async (D) => (await fetch(D + '/abschluesse/liste')).status, DIENST) === 200);

    // 2. Money Butler: Übergabe und Zählung mit eingetragenem Zugriffstoken
    const TOKEN = 'kc_money_butler_communication_token_v1';
    const abschicken = (p, praefix, daten) => p.evaluate(async ([v, d]) => { document.getElementById('payload').value = v + btoa(unescape(encodeURIComponent(JSON.stringify(d)))); window.KC_COMMUNICATION_ACCESS_TOKEN = 'uebungstoken'; const erg = await window.KCMoneyButlerCommunicator.senden(); return [!!erg, document.getElementById('commSendStatus').textContent]; }, [praefix, daten]);
    const uebergabe = { format: 'KC_CASH_TRANSFER', transferId: 'U-1', registerId: 'KASSE-01', type: 'initial', total: 10, effectiveDate: '2026-12-26' };
    const zaehlung = { format: 'KC_CASH_COUNT', countId: 'Z-1', registerId: 'KASSE-01', effectiveDate: '2026-12-26', total: 10 };
    const m = await auf('schulung/money-butler/index.html', butler); hinaus.length = 0;
    const u = await abschicken(m, 'KCASH1:', uebergabe), z = await abschicken(m, 'KCOUNT1:', zaehlung);
    pr('Geübte Übergabe und Zählung: nicht gesendet, mit klarer Meldung', !u[0] && !z[0] && [u, z].every((x) => /Nicht gesendet: Schulung:/.test(x[1])), T([u, z]));
    pr('… und nichts ging an die Vereinsdatenbank', hinaus.length === 0, hinaus.join());
    await m.evaluate((k) => localStorage.setItem(k, 'geuebt'), TOKEN);
    const rahmen = s.frames().find((x) => x.url().includes('/schulung/money-butler/')) || await (async () => { await s.evaluate(() => { const i = document.getElementById('moneyButlerIntegrated'); i.loading = 'eager'; i.scrollIntoView(); }); await s.waitForTimeout(3000); return s.frames().find((x) => x.url().includes('/schulung/money-butler/')); })();
    pr('Money Butler als Rahmen im Schulungs-PC-Manager ist ebenfalls gesperrt', !!rahmen && await rahmen.evaluate(() => !!window.KCSchulungSchreibsperre && window.KCSchulungEigeneAblage.getrennt()));

    // 3. TV-Designer
    const e = await auf('pc-manager/tv-designer/index.html', () => typeof project !== 'undefined' && project.slides.length > 5);
    pr('Geübtes Zugriffstoken steht nicht im echten Speicher', await e.evaluate((k) => localStorage.getItem(k), TOKEN) === null);
    await e.evaluate(([p, o]) => { project.name = 'Echte Präsentation'; document.getElementById('saveBtn').click(); writeAutosave(true); localStorage.setItem(o, '{"echt":1}'); }, [PROJEKT, OBERFLAECHEN]);
    const speicher = () => JSON.stringify(Object.keys(localStorage).filter((k) => /^(fs3\.|kc\.)/.test(k)).sort().map((k) => [k, localStorage.getItem(k)]));
    const echt = await ctx.newPage(); await echt.goto(B + 'package.json'); const s0 = await echt.evaluate(speicher); await e.close(); const s1 = await echt.evaluate(() => JSON.parse(localStorage.getItem('fs3.visualDesigner.project')).name);
    const [d] = await Promise.all([ctx.waitForEvent('page'), s.evaluate(() => document.getElementById('tvDashEdit').click())]); d.on('pageerror', (x) => js.push('Designer: ' + x.message)); d.on('dialog', (x) => x.accept().catch(() => {}));
    await d.waitForFunction(() => typeof project !== 'undefined' && !!window.KCSchulungEigeneAblage && document.readyState === 'complete'); await d.waitForTimeout(1500);
    await d.evaluate(() => document.getElementById('loadBtn').click()); await d.waitForTimeout(300);
    pr('Übung im TV-Designer beginnt mit der echten Präsentation', await d.evaluate(() => project.name) === 'Echte Präsentation' && s1 === 'Echte Präsentation', await d.evaluate(() => project.name));
    await d.evaluate((o) => { project.name = 'Geübte Präsentation'; project.slides.length = 1; document.getElementById('saveBtn').click(); createSnapshot('Übung'); writeAutosave(true); localStorage.setItem(o, '{"geuebt":1}'); }, OBERFLAECHEN);
    const nameIn = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k)).name, PROJEKT);
    pr('Geübtes ist im Designer gespeichert und im Schulungs-PC-Manager zu sehen', await nameIn(d) === 'Geübte Präsentation' && await nameIn(s) === 'Geübte Präsentation');
    const [v] = await Promise.all([ctx.waitForEvent('page'), d.evaluate(() => { localStorage.setItem('fs3.kcTvPresentation', JSON.stringify(project)); window.open('KC_TV_START.html'); })]); await v.waitForLoadState();
    pr('TV-Vorführung aus der Übung zeigt die geübte Präsentation', await v.evaluate(() => JSON.parse(localStorage.getItem('fs3.kcTvPresentation')).name) === 'Geübte Präsentation'); await v.close();
    pr('Echte Präsentation, Projektstände und Kassenoberflächen bleiben Zeichen für Zeichen gleich', await echt.evaluate(speicher) === s0);
    await s.reload(); await s.waitForFunction(manager, null, { timeout: 60000 });
    pr('Geübtes übersteht das Neuladen des Schulungs-PC-Managers', await nameIn(s) === 'Geübte Präsentation' && await nameIn(d) === 'Geübte Präsentation');
    await s.close(); await d.evaluate(() => { project.name = 'Weiter geübt'; document.getElementById('saveBtn').click(); }); await d.reload(); await d.waitForTimeout(1500);
    pr('Wird der Schulungs-PC-Manager geschlossen, bleibt die Übung im Designer erhalten', await nameIn(d) === 'Weiter geübt', await nameIn(d));
    pr('… und die echte Präsentation unverändert', await echt.evaluate(speicher) === s0); await d.close();
    const e2 = await auf('pc-manager/tv-designer/index.html', () => typeof project !== 'undefined');
    pr('Echter TV-Designer hat danach seine Präsentation', await nameIn(e2) === 'Echte Präsentation'); await e2.close();

    // 4. Gegenprobe: das echte Programm sendet weiterhin
    const p = await auf('pc-manager/index.html', manager); hinaus.length = 0; const r2 = await senden(p, ['/remote-command/queue', '/master-data/push']);
    pr('Gegenprobe: der echte PC-Manager sendet Aufträge weiterhin', r2.every((x) => x[1] === 200) && ['/remote-command/queue', '/master-data/push'].every((x) => hinaus.includes('POST ' + x)), T(r2));
    pr('keine Skriptfehler', js.length === 0, js.slice(0, 3).join(' | '));
  } finally { await b.close(); server.close(); }
  console.log(`\n${n - f}/${n} bestanden`); process.exit(f ? 1 : 0);
})().catch((e) => { console.log('FEHLER  Testlauf abgebrochen', e); process.exit(1); });
