/* r195 – drei Teile. Aufruf: node tests/r195-manager-und-update.test.cjs
   KC-UPDATE-DOPPELT: Ein Update räumt nie den Speicher eines noch neueren Standes weg.
   KC-ARTIKELSEITE-BREITE: Die Artikelseite passt ohne Querrollen.   KC-PCM-SICHERUNG-ERINNERUNG: Hinweis auf fällige Vollsicherung. */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), vm = require('vm');
const W = path.join(__dirname, '..'), lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z !== '' ? '  [' + String(z).slice(0, 500) + ']' : ''}`); if (!b) f++; };
setTimeout(() => { console.log('FEHLER  Zeitlimit (4 min) überschritten'); process.exit(1); }, 240000).unref();
pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/r195-manager-und-update.test.cjs'));

// Service-Worker mit nachgebautem Speicher: install und activate wirklich ausführen, Reihenfolge von Hand bestimmt.
async function swProbe(datei, vorsatz, ohneZettel = false) {
  const speicher = new Map(), reg = { active: {}, installing: null, waiting: null, scope: 'http://x/' };
  const url = (r) => new URL(typeof r === 'string' ? r : r.url, 'http://x/').href;
  class Anfrage { constructor(u) { this.url = url(u); } }
  const caches = {
    keys: async () => [...speicher.keys()], delete: async (k) => speicher.delete(k),
    open: async (k) => { if (!speicher.has(k)) speicher.set(k, new Map()); const m = speicher.get(k); return { add: async (r) => { m.set(url(r), 'x'); }, put: async (r, a) => { if (ohneZettel) throw new Error('voll'); m.set(url(r), a); }, match: async (r) => m.get(url(r)), keys: async () => [...m.keys()].map((u) => ({ url: u })), delete: async (r) => m.delete(url(r)) }; }
  };
  const laden = (stand) => {
    const h = {}, self = { registration: reg, location: { origin: 'http://x' }, addEventListener: (t, fn) => { h[t] = fn; }, skipWaiting: async () => {}, clients: { matchAll: async () => [{ url: 'http://x/', id: '1' }], claim: async () => {} } };
    vm.runInNewContext(lies(datei).replace('/styles.css?', `/styles.css?test=${stand}&`), { self, caches, Request: Anfrage, Response, URL, console, Map, Date, JSON, Promise });
    return (t) => { let p; h[t]({ waitUntil: (x) => { p = x; } }); return p; };
  };
  const namen = () => [...speicher.keys()].filter((k) => k.startsWith(vorsatz));
  const a = laden('A'); await a('install'); await a('activate'); const [nameA] = namen();
  if (ohneZettel) { const x = laden('X'); const e = await x('install').then(() => '', (y) => String(y)); await x('activate'); pr(`${datei}: ohne Merkzettel läuft das Update wie früher`, !e && namen().length === 1 && namen()[0] !== nameA, e); return; }
  const b = laden('B'); reg.waiting = null; await b('install'); const nameB = namen().find((k) => k !== nameA);
  const c = laden('C'); reg.installing = {}; await c('install'); const nameC = namen().find((k) => k !== nameA && k !== nameB);   // C lädt schon, bevor B aufräumt
  await b('activate'); const nachB = namen();
  pr(`${datei}: der Speicher des neueren Standes bleibt, der alte geht`, nameC && nachB.includes(nameB) && nachB.includes(nameC) && !nachB.includes(nameA), nachB.length);
  const groesse = speicher.get(nameC).size;
  reg.installing = null; await c('activate');
  pr(`${datei}: danach bleibt nur der neueste, vollständig und ohne Merkzettel`, namen().join() === nameC && speicher.get(nameC).size === groesse - 1 && ![...speicher.get(nameC).keys()].some((u) => u.includes('__kc')), `${speicher.get(nameC).size} Dateien`);
  // Rest eines abgebrochenen Updates wird weiter weggeräumt.
  speicher.set(vorsatz + 'rest', new Map()); const d = laden('D'); await d('install'); await d('activate');
  pr(`${datei}: Reste abgebrochener Updates werden weggeräumt`, namen().length === 1 && !namen().includes(vorsatz + 'rest') && !namen().includes(nameC));
}

const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };
(async () => {
  await swProbe('pos/service-worker.js', 'kc-bildrechner-'); await swProbe('schulung/pos/service-worker.js', 'kc-schulung-'); await swProbe('rechner/service-worker.js', 'kc-rechner-');
  await swProbe('pos/service-worker.js', 'kc-bildrechner-', true);
  let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); return; }
  const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const B = `http://127.0.0.1:${server.address().port}/`, b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
  try {
    for (const seite of ['pc-manager', 'schulung/pc-manager']) {
      const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 900 }, timezoneId: 'Europe/Berlin', acceptDownloads: true });
      await c.route('**/*', (q) => (q.request().url().startsWith(B) ? q.continue() : q.abort())); await c.routeWebSocket(/.*/, (x) => x.close());
      const p = await c.newPage(), js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
      const los = async () => { await p.waitForTimeout(2500); await p.evaluate(() => { managerUnlocked = true; document.body.classList.remove('manager-locked'); document.querySelectorAll('dialog[open]').forEach((d) => d.close()); }); };
      await p.goto(`${B}${seite}/index.html`); await los();
      await p.evaluate(() => document.querySelector('[data-view="articles"]').click()); await p.waitForTimeout(300);
      const breit = [];
      for (const w of [900, 1024, 1180, 1280, 1366, 1600]) { await p.setViewportSize({ width: w, height: 900 }); await p.waitForTimeout(100); const z = await p.evaluate(() => { const i = document.querySelector('.content'); return document.querySelector('[data-view-panel="articles"]').offsetParent ? i.scrollWidth - i.clientWidth : 999; }); if (z > 0) breit.push(`${w}: ${z}`); }
      pr(`${seite}: Artikelseite von 900 bis 1600 px ohne Querrollen`, !breit.length, breit.join(' | '));
      if (seite === 'pc-manager') {
        const lage = () => p.evaluate(() => { document.querySelector('[data-view="dashboard"]').click(); KCSicherungErinnerung.zeichnen(); const h = document.getElementById('kcSicherungHinweis'); return { da: !!h && !h.hidden && !!h.offsetParent, text: h ? h.firstChild.textContent : '', stand: document.getElementById('kcSicherungStand').textContent }; });
        const alt = (tage) => p.evaluate((t) => { localStorage.removeItem('kcm_sicherung_erinnern_ab_v1'); localStorage.setItem('kcm_letzte_sicherung_v1', new Date(Date.now() - t * 86400000).toISOString()); }, tage);
        const nie = await lage(); pr('Sicherung: unbekannt wird als unbekannt gemeldet', nie.da && /noch keine Vollsicherung bekannt/.test(nie.text) && /noch keine/.test(nie.stand), JSON.stringify(nie));
        await p.click('#kcSicherungSpaeter'); pr('Sicherung: „Morgen erinnern“ blendet aus, der Stand bleibt sichtbar', !(await lage()).da && /noch keine/.test((await lage()).stand));
        await alt(6); pr('Sicherung: nach 6 Tagen noch kein Hinweis', !(await lage()).da);
        await alt(7); const w = await lage(); pr('Sicherung: nach 7 Tagen Hinweis mit Datum', w.da && /vor 7 Tagen/.test(w.text), w.text);
        await alt(-3); pr('Sicherung: Datum in der Zukunft gilt als unbekannt', (await lage()).da);
        await p.click('#kcSicherungOeffnen'); const [datei] = await Promise.all([p.waitForEvent('download'), p.click('#oneClickBackup')]); await p.waitForTimeout(200);
        const danach = await lage(); pr('Sicherung: nach „Sicherung erstellen“ ist der Hinweis weg, Stand „heute“', /\.kcfullbackup$/.test(datei.suggestedFilename()) && !danach.da && /\(heute\)/.test(danach.stand), JSON.stringify(danach));
      }
      pr(`${seite}: keine Skriptfehler`, !js.length, js.join(' | ')); await c.close();
    }
  } finally { await b.close(); server.close(); }
})().catch((e) => pr('Ablauf ohne Abbruch', false, String(e && e.stack || e))).then(() => { console.log(`\n${n - f}/${n} bestanden${f ? `, ${f} FEHLER` : ''}`); process.exit(f ? 1 : 0); });
