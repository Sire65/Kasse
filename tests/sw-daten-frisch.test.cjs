// KC-SW-DATEN-FRISCH (13.12.2026, Prüfbericht Kassenverkehr Paket 1 / A1)
// Der Service Worker der Kasse (pos, Schulung, Bilderrechner) darf Datenantworten nicht im Programmspeicher festhalten:
//   - /kc-kassen-start/programm-version und /stand-meldungen kommen immer frisch (vorher: ewig die erste Antwort)
//   - kc-oberflaechen-vorlagen.json?build=<Zeit> liegt nur EINMAL im Speicher (vorher: bei jedem Start eine neue Kopie)
//   - ohne Netz: Vorlagen aus der einen Kopie, Programmdateien wie bisher aus dem Speicher
// Echter Browser (Chromium), eigener kleiner Webserver, ohne Netz nach außen. Aufruf: node tests/sw-daten-frisch.test.cjs
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const W = path.join(__dirname, '..');
let fehler = 0;
const pruefe = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) fehler++; };
const lies = (p) => fs.readFileSync(path.join(W, p), 'utf8');

// ---------- statisch ----------
const varianten = [['pos', 'kc-bildrechner-'], ['schulung/pos', 'kc-schulung-'], ['rechner', 'kc-rechner-']];
const ohneListe = (s) => s.replace(/const ASSETS=\[.*?\];/s, '').replace(/kc-(bildrechner|schulung|rechner)-/g, 'X-').split('\n').filter((z) => !z.startsWith('//')).join('\n');
for (const [d] of varianten) {
  const sw = lies(d + '/service-worker.js');
  pruefe(d + ': /kc-kassen-start/* wird nie abgelegt', /function kcNurNetz\(url\)\{return url\.pathname\.startsWith\("\/kc-kassen-start\/"\);\}/.test(sw) && /if\(kcNurNetz\(url\)\)return;/.test(sw));
  pruefe(d + ': Vorlagen unter festem Namen, ohne Netz aus dem Speicher', /kcVorlagenSchluessel\(url\)/.test(sw));
  pruefe(d + ': Mischstand-Schutz unverändert (genaue Fassung zuerst, alte nur ohne Netz)', sw.includes('caches.match(e.request).then(cached=>cached||fetch(e.request)') && sw.includes('caches.match(e.request,{ignoreSearch:true})'));
}
pruefe('Alle drei Service Worker haben dieselbe Logik (nur Liste und Speichername verschieden)', new Set(varianten.map(([d]) => ohneListe(lies(d + '/service-worker.js')))).size === 1);

let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('  Browserteil übersprungen: Playwright nicht installiert'); process.exit(fehler ? 1 : 0); }

// Alter Stand zum Vergleich (zeigt, dass der Fehler wirklich bestand)
let altSw = null; try { altSw = execFileSync('git', ['show', 'b5bb940:pos/service-worker.js'], { cwd: W, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { altSw = null; }

const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
async function lauf(swQuelle, name, erwartetFrisch) {
  let version = 0, meldung = 0, vorlagenAbrufe = 0, netzAus = false;
  const server = http.createServer((q, r) => {
    if (netzAus) { r.socket.destroy(); return; }
    const p = decodeURIComponent(q.url.split('?')[0]);
    if (p === '/kc-kassen-start/programm-version') { version++; r.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); return r.end(JSON.stringify({ version: 'v' + version })); }
    if (p === '/kc-kassen-start/stand-meldungen') { meldung++; r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end(JSON.stringify({ meldungen: meldung === 1 ? [{ titel: 'Router aus' }] : [] })); }
    if (p === '/pos/kc-oberflaechen-vorlagen.json') { vorlagenAbrufe++; r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end(JSON.stringify({ oberflaechen: [], nr: vorlagenAbrufe })); }
    if (p === '/pos/service-worker.js') { r.writeHead(200, { 'Content-Type': 'text/javascript' }); return r.end(swQuelle); }
    if (p === '/pos/__sw.html') { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end('<!doctype html><title>t</title><script>navigator.serviceWorker.register("service-worker.js")</script>'); }
    let f = path.join(W, p);
    fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); });
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const basis = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext();
  const pg = await ctx.newPage();
  try {
    await pg.goto(basis + '/pos/__sw.html');
    await pg.evaluate(() => navigator.serviceWorker.ready);
    await pg.reload(); // jetzt steuert der Service Worker die Seite
    await pg.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 30000 });
    const v = await pg.evaluate(async () => { const r = []; for (let i = 0; i < 3; i++) r.push((await (await fetch('/kc-kassen-start/programm-version', { cache: 'no-store' })).json()).version); return r; });
    const frisch = new Set(v).size === 3;
    if (erwartetFrisch) pruefe(name + ': Programmversion kommt jedes Mal frisch', frisch, v.join(','));
    else pruefe(name + ' (alter Stand, zum Vergleich): Programmversion hing an der ersten Antwort', !frisch, v.join(','));
    const m = await pg.evaluate(async () => { const r = []; for (let i = 0; i < 2; i++) r.push((await (await fetch('/kc-kassen-start/stand-meldungen', { cache: 'no-store' })).json()).meldungen.length); return r; });
    if (erwartetFrisch) pruefe(name + ': erledigte Stand-Meldung verschwindet', m[0] === 1 && m[1] === 0, m.join(','));
    await pg.evaluate(async () => { for (let i = 0; i < 4; i++) await fetch('kc-oberflaechen-vorlagen.json?build=' + (Date.now() + i)); });
    await pg.waitForTimeout(300);
    const kopien = await pg.evaluate(async () => { let n = 0; for (const k of await caches.keys()) { for (const r of await (await caches.open(k)).keys()) if (r.url.includes('kc-oberflaechen-vorlagen.json')) n++; } return n; });
    if (erwartetFrisch) pruefe(name + ': nach 4 Starts genau eine Vorlagen-Kopie im Speicher', kopien === 1, String(kopien));
    else pruefe(name + ' (alter Stand): Vorlagen-Kopien stapelten sich', kopien >= 4, String(kopien));
    const datenImSpeicher = await pg.evaluate(async () => { let n = 0; for (const k of await caches.keys()) { for (const r of await (await caches.open(k)).keys()) if (r.url.includes('/kc-kassen-start/')) n++; } return n; });
    if (erwartetFrisch) pruefe(name + ': keine /kc-kassen-start/-Antwort im Speicher', datenImSpeicher === 0, String(datenImSpeicher));
    if (erwartetFrisch) {
      netzAus = true;
      const offline = await pg.evaluate(async () => {
        const o = {};
        try { o.vorlagen = (await (await fetch('kc-oberflaechen-vorlagen.json?build=' + Date.now())).json()).nr; } catch (e) { o.vorlagen = 'fehler'; }
        try { await fetch('/kc-kassen-start/programm-version'); o.version = 'antwort'; } catch (e) { o.version = 'scheitert'; }
        try { o.app = (await fetch('./kc-sync-master-data.js?build=1.2.2')).status; } catch (e) { o.app = 'fehler'; }
        return o;
      });
      pruefe(name + ': ohne Netz kommen die Vorlagen aus der einen Kopie', typeof offline.vorlagen === 'number', String(offline.vorlagen));
      pruefe(name + ': ohne Netz scheitert die Versionsabfrage (kein Neuladen auf alter Antwort)', offline.version === 'scheitert', offline.version);
      pruefe(name + ': ohne Netz kommen Programmdateien wie bisher aus dem Speicher', offline.app === 200, String(offline.app));
    }
  } finally { await browser.close(); server.close(); }
}

(async () => {
  if (altSw) await lauf(altSw, 'pos', false);
  else console.log('  (alter Stand b5bb940 nicht im Verlauf - Vergleich übersprungen)');
  for (const [d] of varianten) await lauf(lies(d + '/service-worker.js'), d, true);
  console.log(fehler ? `\n${fehler} FEHLER` : '\nAlle Prüfungen bestanden.');
  process.exit(fehler ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
