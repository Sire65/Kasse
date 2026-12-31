/* Einundzwanzigste Prüfung (31.12.2026, r203): Dauertest zu den Funden.
   1 KC-FERNMODUS-QUELLE: Anderer Stand gewählt -> Statistik und Wechsel-Register beginnen von vorn, nichts vom vorigen Stand bleibt.
   2 KC-PCM-KOPFZEILE-BREITE: Kopfzeile des PC-Managers passt auch mit „Verbindungen prüfen“ ab 900 px, auf breitem Bildschirm unverändert.
   3 KC-KOPFZEILE-KNOPF-BLEIBT: Der Knopf „Verbindungen prüfen“ verschwindet nicht mehr alle paar Sekunden. */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), vm = require('vm');
const W = path.join(__dirname, '..'), lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');
let n = 0, f = 0; const pr = (t, ok, info = '') => { n++; if (!ok) f++; console.log(`${ok ? '✅' : '❌'} ${t}${ok || !info ? '' : ' – ' + info}`); };
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };

async function standWechsel(datei, name, feld, zeile) {
  let quelle = 'fern:A', mitten = null; const abrufe = [];
  const w = { AbortSignal, Intl, Date, console, setTimeout, KCFernmodus: { quelle: () => quelle } }; w.window = w; w.global = w;
  vm.runInContext(lies(datei), vm.createContext(w), { filename: datei });
  const M = w[name], Z = M._zustand || M.zustand;
  const holen = async (url) => {
    const s = quelle; abrufe.push(`${s}${/seit=/.test(url) ? '+seit' : ''}`);
    if (mitten) { quelle = mitten; mitten = null; }
    if (s === 'fern:kaputt') return { ok: false, status: 503, json: async () => ({}) };
    // Stand B war zuletzt vor Stand A gemeldet: mit dem „seit“ von A käme von B nichts.
    return { ok: true, status: 200, json: async () => ({ [feld]: /seit=/.test(url) ? [] : [zeile(s)], tage: [], bis: s === 'fern:B' ? '2026-12-01T00:00:00Z' : '2026-12-31T00:00:00Z', vollstaendig: true }) };
  };
  const drin = () => [...Z[feld].values()].map((x) => x.kasse).join();
  await M.laden(holen); await M.laden(holen);
  pr(`${name}: gleicher Stand holt danach nur Neues`, abrufe.join() === 'fern:A,fern:A+seit' && drin() === 'fern:A', abrufe.join());
  quelle = 'fern:B'; await M.laden(holen);
  pr(`${name}: anderer Stand – alle Werte neu, keine vom vorigen`, abrufe.at(-1) === 'fern:B' && drin() === 'fern:B' && Z.bis === '2026-12-01T00:00:00Z', `${abrufe.at(-1)} ${drin()}`);
  mitten = 'fern:A'; await M.laden(holen);
  pr(`${name}: Wechsel, während eine Antwort unterwegs ist – sie wird verworfen`, drin() === 'fern:A' && Z.geholt > 0, drin());
  quelle = ''; await M.laden(holen);
  pr(`${name}: Quelle noch unbekannt – vorhandene Werte bleiben`, drin() === 'fern:A', drin());
  quelle = 'fern:kaputt'; await M.laden(holen);
  pr(`${name}: neuer Stand nicht lesbar – keine alten Werte, Fehler sichtbar`, drin() === '' && Z.geholt === 0 && !!Z.fehler, `${drin()} ${Z.fehler}`);
  delete w.KCFernmodus; await M.laden(holen);
  pr(`${name}: ohne Fernmodus (Schulung) kein Skriptfehler`, Z.laedt === false);
}

(async () => {
  const zeit = '2026-12-20T10:00:00Z', tag = '2026-12-20';
  await standWechsel('shared/kc-kassen-statistik.js', 'KCKassenStatistik', 'fenster', (s) => ({ kasse: s, start: zeit, tag }));
  await standWechsel('pc-manager/kc-wechsel-analyse.js', 'KCWechselAnalyse', 'wechsel', (s) => ({ kasse: s, kennung: 1, zeit, tag }));
  pr('Schulung hat dieselben Dateien', ['shared/kc-kassen-statistik.js', 'pc-manager/kc-kassen-statistik-manager.js', 'pc-manager/styles.css'].every((d) => lies(d) === lies('schulung/' + d)));

  const server = http.createServer((q, r) => fs.readFile(path.join(W, decodeURIComponent(q.url.split('?')[0])), (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(q.url.split('?')[0])] || 'application/octet-stream' }); r.end(d); }));
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const basis = `http://127.0.0.1:${server.address().port}/`;
  const b = await require('playwright').chromium.launch({ args: ['--no-proxy-server'] });
  try {
    for (const seite of ['pc-manager', 'schulung/pc-manager']) {
      const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
      await c.route('**/*', (q) => (q.request().url().startsWith(basis) ? q.continue() : q.abort())); await c.routeWebSocket(/.*/, (x) => x.close());
      const p = await c.newPage(), js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
      await p.goto(basis + seite + '/index.html');
      await p.waitForSelector('.header-meta .kc-live-led-group', { state: 'attached', timeout: 30000 }); await p.waitForTimeout(2000);
      await p.evaluate(() => { managerUnlocked = true; document.body.classList.remove('manager-locked'); document.querySelectorAll('dialog[open]').forEach((d) => d.close()); });
      await p.waitForSelector('#kcLiveLedGroups #kcdiagOeffnen', { timeout: 15000 });
      const knopf = await p.evaluate(() => new Promise((fertig) => {
        const k = document.getElementById('kcdiagOeffnen'), ort = document.getElementById('kcLiveLedGroups'); let weg = 0;
        const m = new MutationObserver(() => { if (!k.isConnected) weg++; }); m.observe(ort, { childList: true });
        registers.push({ id: 'KASSE-T', name: 'Testkasse', active: true });
        setTimeout(() => { const da = !!ort.querySelector('[data-register-id="KASSE-T"]'), hinten = ort.lastElementChild === k; registers.pop();
          setTimeout(() => { m.disconnect(); fertig({ weg, da, hinten, entfernt: !ort.querySelector('[data-register-id="KASSE-T"]') }); }, 4500); }, 4500);
      }));
      pr(`${seite}: Knopf „Verbindungen prüfen“ bleibt stehen`, knopf.weg === 0 && knopf.hinten, JSON.stringify(knopf));
      pr(`${seite}: neue Kasse bekommt Lämpchen, gelöschte verliert sie`, knopf.da && knopf.entfernt, JSON.stringify(knopf));
      const breit = [];
      for (const x of [900, 960, 1000, 1024, 1100, 1200, 1280, 1366, 1600, 1920]) {
        await p.setViewportSize({ width: x, height: 900 }); await p.waitForTimeout(150);
        breit.push(await p.evaluate((x) => {
          const kopf = document.querySelector('.header').getBoundingClientRect(), meta = document.querySelector('.header-meta').getBoundingClientRect();
          return { x, zuBreit: Math.round(meta.right - document.documentElement.clientWidth), raus: Math.round(Math.max(kopf.top - meta.top, meta.bottom - kopf.bottom)), hoch: Math.round(kopf.height) };
        }, x));
      }
      pr(`${seite}: Kopfzeile mit „Verbindungen prüfen“ passt von 900 bis 1920 px`, breit.every((y) => y.zuBreit <= 0 && y.raus <= 0), JSON.stringify(breit));
      pr(`${seite}: auf breitem Bildschirm (ab 1600 px) bleibt die Kopfzeile 84 px hoch`, breit.filter((y) => y.x >= 1600).every((y) => y.hoch === 84), JSON.stringify(breit.slice(-2)));
      if (seite === 'pc-manager') {
        const r = await p.evaluate(() => { let m = 0; window.addEventListener('kc-stand-gewechselt', () => m++); KCFernmodus.waehleStand({ standId: 'x', name: 'Test' }); return { m, q: KCFernmodus.quelle(), modus: KCFernmodus.modus() }; });
        pr('Fernmodus meldet den Stand-Wechsel und nennt seine Quelle', r.m === 1 && r.q === (r.modus === 'fern' ? 'fern:x' : r.modus === 'lokal' ? 'lokal' : ''), JSON.stringify(r));
      }
      pr(`${seite}: keine Skriptfehler`, !js.filter((x) => !/Failed to fetch|Load failed|net::ERR/.test(x)).length, js.join(' | ').slice(0, 200));
      await c.close();
    }
  } finally { await b.close(); server.close(); }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`); process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
