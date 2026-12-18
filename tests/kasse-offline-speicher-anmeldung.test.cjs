/* KC-KASSE-OFFLINE-ANMELDUNG: Die Kasse meldet ihren Offline-Speicher (Service-Worker) auch dann an, wenn das Programm
   erst NACH dem Lade-Ereignis der Seite startet. app.js wird erst geladen, wenn der Stammdaten-Abgleich fertig ist –
   dauert der länger als das Laden der Seite, verpasste die Anmeldung bisher das Ereignis und fand bei diesem Start
   nicht statt (Ursache des gelegentlich roten Super-GAU-Tests „Neustart ohne Kassen-PC“). */
'use strict';
const path = require('path'), fs = require('fs'), http = require('http');
const { chromium } = require('playwright');
const W = path.join(__dirname, '..');
let ok = 0, rot = 0;
const p = (n, g, i = '') => { if (g) ok++; else rot++; console.log(`${g ? '  OK   ' : 'FEHLER '} ${n}${g ? '' : ' – ' + i}`); };
const typen = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => { const f = path.join(W, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(W) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': typen[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const basis = 'http://127.0.0.1:' + srv.address().port;
  const b = await chromium.launch();
  for (const d of ['pos', 'schulung/pos']) {
    for (const spaet of [true, false]) {
      const c = await b.newContext({ viewport: { width: 1280, height: 800 } });
      const s = await c.newPage();
      await s.route((u) => !u.href.startsWith(basis + '/'), (r) => r.abort());
      // Stammdaten-Abgleich künstlich verzögern: „bereit“ wird erst 4 s NACH dem Lade-Ereignis der Seite fertig.
      if (spaet) await s.addInitScript(() => {
        let echt; window.__ladeEreignis = 0; window.addEventListener('load', () => { window.__ladeEreignis = Date.now(); });
        Object.defineProperty(window, 'KCMasterDataSync', { configurable: true, get: () => echt, set: (v) => {
          const orig = v && v.bereit;
          if (orig && typeof orig.then === 'function') v.bereit = new Promise((res) => { const fertig = () => { const warte = () => (window.__ladeEreignis ? setTimeout(res, 4000) : setTimeout(warte, 100)); warte(); }; orig.then(fertig, fertig); });
          echt = v; } });
      });
      await s.goto(`${basis}/${d}/index.html`);
      await s.waitForFunction(() => typeof completeSale === 'function', null, { timeout: 60000 }).catch(() => {});
      const lage = await s.evaluate(() => ({ app: typeof completeSale === 'function', nachLaden: document.readyState === 'complete', ladeEreignis: !!window.__ladeEreignis }));
      if (spaet) p(`${d}: Versuchsaufbau stimmt – das Lade-Ereignis war schon vorbei, als das Programm startete`, lage.ladeEreignis && lage.nachLaden, JSON.stringify(lage));
      // Bis zu 20 s nachsehen (eine Funktion mit „await“ taugt nicht als Wartebedingung – sie gälte sofort als erfüllt).
      const angemeldet = await s.evaluate(async () => { for (let i = 0; i < 80; i++) { if (await navigator.serviceWorker.getRegistration()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; });
      p(`${d}: Programm ${spaet ? 'startet erst nach dem Lade-Ereignis' : 'startet normal'} → Offline-Speicher wird angemeldet`, lage.app && angemeldet, JSON.stringify({ ...lage, angemeldet }));
      await c.close();
    }
    const q = fs.readFileSync(path.join(W, d, 'app.js'), 'utf8');
    p(`${d}: genau eine Anmeldung im Programm`, (q.match(/serviceWorker\.register\(/g) || []).length === 1);
  }
  await b.close(); srv.close();
  console.log(`\n${ok}/${ok + rot} Prüfungen bestanden`);
  process.exit(rot ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
