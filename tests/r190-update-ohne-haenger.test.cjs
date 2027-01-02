/* r190 (27.12.2026) – KC-UPDATE-OHNE-HAENGER: Das Umschalten auf ein Update bleibt nicht mehr fünf Minuten liegen.
   Ursache und Messung: UPDATE_UMSCHALTEN_URSACHE.md.  Aufruf: node tests/r190-update-ohne-haenger.test.cjs
   Mit echtem Service-Worker im Browser, Kasse und Schulungskasse. Die Seite schickt rund um die Bitte dicht an dicht Anfragen – so
   trifft eine davon den Augenblick, in dem der Browser den alten Service-Worker beendet.
   H1 Acht Wechsel unter diesen Anfragen: jeder in höchstens 5 Sekunden.
   H2 Keine angehaltene Anfrage geht verloren, danach ist fetch wieder das ursprüngliche.
   H3 Sagt der Service-Worker ab (zweites Fenster), geht es sofort weiter.
   H4 Bleibt der Wechsel aus (hängende Anfrage), geht es nach höchstens 3 Sekunden weiter.
   H5 Ein Wechsel vor wechselAbwarten() wird nicht verpasst.
   Zwei Fenster (r200, KC-UPDATE-ALLE-FENSTER): Das andere Fenster schickt dicht an dicht Anfragen, während dieses bittet.
   Z1 Sechs Wechsel, jeder in höchstens 5 Sekunden (vor r200 blieb jeder hängen).
   Z2 Im anderen Fenster geht keine Anfrage verloren, danach ist fetch wieder das ursprüngliche.
   Z3 Ein Fenster, das nicht antwortet (alter Stand, eingeschlafen), hält das Umschalten nicht auf (es ruht dabei, KC-TEST-FENSTER-STILL).
   Z4 Das andere Fenster schickt genau dann noch eine Anfrage ab, wenn die Bitte um Stillhalten eintrifft: 12 Wechsel ohne Hänger,
      und es bestätigt erst, wenn diese Anfrage angekommen ist.
   Gegenprobe (nur Anzeige, kein Fehler): dieselben Wechsel ohne das Anhalten – dort bleibt in der Regel einer hängen. */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..'), RUNDEN = 8;
const lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
let f = 0, n = 0;
const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z !== '' ? '  [' + z + ']' : ''}`); if (!b) f++; };
const ende = () => { console.log(`\n${n - f}/${n} bestanden${f ? `, ${f} FEHLER` : ''}`); process.exit(f ? 1 : 0); };
setTimeout(() => { console.log('FEHLER  Zeitlimit (8 min) überschritten'); process.exit(1); }, 480000).unref();
const HALTEN = 'const frei = anfragenHalten();';

async function umgebung(b, seite, ohneHalten) {
  const lage = { stand: 0 };
  const server = http.createServer((q, r) => {
    const url = q.url.split('?')[0], p = path.join(W, decodeURIComponent(url), url.endsWith('/') ? 'index.html' : '');
    const text = (t, s) => { r.writeHead(200, { 'Content-Type': t, 'Cache-Control': 'no-store' }); r.end(s); };
    if (/\/kc-sync-master-data$/.test(url)) return text('application/json', '{"vorhanden":false}');
    if (/\/haengt$/.test(url)) return undefined;                                   // antwortet nie
    if (/\/echo$/.test(url)) return text('text/plain', q.url.split('?')[1] || '');
    if (/\/service-worker\.js$/.test(url)) return text('text/javascript', fs.readFileSync(p, 'utf8').replace('./styles.css?', `./styles.css?test=${lage.stand}&`));
    if (ohneHalten && /\/kc-update-atomar\.js$/.test(url)) return text('text/javascript', fs.readFileSync(p, 'utf8').replace(HALTEN, 'const frei = () => {};'));
    fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const basis = `http://127.0.0.1:${server.address().port}/`;
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'Europe/Berlin' });
  await ctx.route('**/*', (q) => (q.request().url().startsWith(basis) ? q.continue() : q.abort())); await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  await ctx.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
  // Für Z3: ein Fenster, das die Bitte um Stillhalten nicht kennt.
  await ctx.addInitScript(() => navigator.serviceWorker.addEventListener('message', (e) => { if (window.__taub) e.stopImmediatePropagation(); else if (window.__spaet && e.data && e.data.type === 'KC_ANHALTEN') window.__spaet.push(fetch('echo?spaet').then((a) => a.text())); }));
  const oeffnen = async () => {
    const p = await ctx.newPage(); p.on('dialog', (d) => d.accept().catch(() => {}));
    await p.goto(`${basis}${seite}/index.html`);
    await p.waitForFunction(() => navigator.serviceWorker.controller && window.KCUpdateAtomar && window.KCProgrammVersion, null, { timeout: 60000 });
    await p.waitForTimeout(1500);
    // Die Kasse soll hier nicht von selbst umschalten oder neu laden – der Test bittet selbst.
    await p.evaluate(() => { KCProgrammVersion.neuLadenAnfordern = () => true; });
    return p;
  };
  // Neuen Stand laden, bis er vollständig wartet.
  const bereit = async (p) => {
    // Erst wenn der vorige Wechsel ganz fertig ist (alter Speicher aufgeräumt): „activate“ läuft rund 1 s nach dem Wechsel und löscht jeden
    // anderen Speicher – auch den eines Standes, der in dieser Sekunde schon lädt (UPDATE_UMSCHALTEN_URSACHE.md, „Weiterer Befund“).
    await p.evaluate(async () => { const bis = Date.now() + 15000; for (;;) { const r = await navigator.serviceWorker.getRegistration(), k = (await caches.keys()).filter((n) => /^kc-(bildrechner|schulung)-/.test(n)); if ((r.active && r.active.state === 'activated' && !r.installing && (r.waiting || k.length === 1)) || Date.now() > bis) return; await new Promise((x) => setTimeout(x, 50)); } });
    lage.stand++;
    // KC-TEST-UPDATE-SUCHE (r194): Rund 1,5 s nach dem Öffnen eines Fensters sucht der Browser selbst nach einem Update. Fällt update() in
    // diese Suche, hängt es sich an sie an und findet nur den alten Stand (27.12. auf GitHub einmal rot). Deshalb erneut suchen, bis der
    // Browser den neuen Stand gefunden hat – aber nur bis dahin: Ein gefundener und dann verworfener Stand bleibt ein Fehler.
    const e = await p.evaluate(async () => {
      const r = await navigator.serviceWorker.getRegistration(), bis = Date.now() + 60000, w = (ms) => new Promise((x) => setTimeout(x, ms));
      let gefunden = false, suchen = 0; r.addEventListener('updatefound', () => { gefunden = true; }, { once: true });
      while (!gefunden && Date.now() < bis) { suchen++; await r.update(); if (!gefunden) await w(200); }
      const neu = r.installing || r.waiting;
      while (neu && neu.state === 'installing' && Date.now() < bis) await w(50);
      return { da: !!neu && neu === r.waiting && !r.installing, gefunden, suchen, zustand: neu ? neu.state : '' };
    });
    if (!e.da) throw new Error('neuer Stand wurde nicht fertig geladen ' + JSON.stringify(e));
  };
  const zu = async () => { await ctx.close().catch(() => {}); server.closeAllConnections(); server.close(); };
  return { oeffnen, bereit, zu };
}

// Bitte um das Umschalten, davor und danach alle 1 ms eine Anfrage. Ergebnis: Dauer bis zum Wechsel (null = nicht in grenze ms).
const wechsel = (p, grenze) => p.evaluate(async (grenze) => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms)), echt = window.fetch, antworten = [];
  let da = 0; const t0 = performance.now(); let nr = 0, laeuft = true;
  navigator.serviceWorker.addEventListener('controllerchange', () => { da = performance.now(); }, { once: true });
  const schicken = (async () => { while (laeuft && nr < 120) { const i = ++nr; antworten.push(fetch('echo?' + i).then((a) => a.text()).then((t) => t === String(i), () => false)); await w(1); } })();
  await w(5);
  const antwort = await KCUpdateAtomar.umschalten();
  while (!da && performance.now() - t0 < grenze) await w(10);
  laeuft = false; await schicken;
  const ok = da ? (await Promise.all(antworten)).filter(Boolean).length : -1;
  return { antwort, ms: da ? Math.round(da - t0) : null, gesendet: nr, ok, fetchZurueck: window.fetch === echt };
}, grenze);

// KC-TEST-FENSTER-STILL (02.01.2027): Die Hintergrund-Abfragen eines Fensters anhalten (kc-sync-status, health …). Trifft eine davon genau die
// rund 15 ms des Wechsels, bleibt er hängen – der bekannte Rest für Fenster, die nicht stillhalten können (UPDATE_UMSCHALTEN_URSACHE.md).
// Ob sie trifft, ist Zufall; geprüft wird hier etwas anderes. Keine Anfrage geht verloren: „weiter“ schickt sie danach ab.
const still = (p) => p.evaluate(() => { const echt = window.fetch; let auf; const tor = new Promise((r) => { auf = r; }), halt = function (...a) { return tor.then(() => echt.apply(window, a)); }; window.fetch = halt; window.__weiter = () => { if (window.fetch === halt) window.fetch = echt; auf(); return window.fetch === echt; }; });
const weiter = (p) => p.evaluate(() => window.__weiter());

// Zwei Fenster: „anderes“ hat schon gebeten und schickt jede Millisekunde eine Anfrage, „p“ bittet als letztes.
const wechselZwei = async (p, anderes, dicht) => {
  await anderes.evaluate(() => KCUpdateAtomar.umschalten());
  await anderes.evaluate((dicht) => { const echt = window.fetch, z = window.__z = { nr: 0, laeuft: dicht, antworten: [], echt }; (async () => { while (z.laeuft && z.nr < 1500) { const i = ++z.nr; z.antworten.push(fetch('echo?' + i).then((a) => a.text()).then((t) => t === String(i), () => false)); await new Promise((r) => setTimeout(r, 1)); } })(); }, dicht);
  await p.waitForTimeout(50);
  const r = await p.evaluate(async () => { const t = performance.now(); let da = 0; navigator.serviceWorker.addEventListener('controllerchange', () => { da = performance.now(); }, { once: true }); const antwort = await KCUpdateAtomar.umschalten(); while (!da && performance.now() - t < 5000) await new Promise((x) => setTimeout(x, 10)); return { antwort, ms: da ? Math.round(da - t) : null }; });
  const a = await anderes.evaluate(async (gewechselt) => { const z = window.__z; await new Promise((r) => setTimeout(r, 100)); z.laeuft = false; await new Promise((r) => setTimeout(r, 20)); return { gesendet: z.nr, ok: gewechselt ? (await Promise.all(z.antworten)).filter(Boolean).length : -1, zurueck: window.fetch === z.echt }; }, r.ms !== null);
  return { ...r, ...a };
};

(async () => {
  for (const d of ['pos', 'schulung/pos']) {
    pr(`${d}: Service-Worker bittet vor dem Umschalten alle Fenster stillzuhalten (KC-UPDATE-ALLE-FENSTER)`, /await kcAlleAnhalten\(e\.source&&e\.source\.id\);\s*await self\.skipWaiting\(\);/.test(lies(d + '/service-worker.js')) && lies(d + '/kc-update-atomar.js').includes("'KC_ANHALTEN'") && (lies(d + '/kc-update-atomar.js').match(/frei\.angekommen\.then\(/g) || []).length === 2);
    const u = lies(d + '/kc-update-atomar.js');
    pr(`${d}: kc-update-atomar.js 1.2.0 hält Anfragen beim Umschalten an (KC-UPDATE-OHNE-HAENGER)`, u.includes("version: '1.2.0'") && u.includes(HALTEN) && u.includes('KC-UPDATE-OHNE-HAENGER') && ['index.html', 'service-worker.js'].every((x) => lies(`${d}/${x}`).includes('kc-update-atomar.js?build=1.2.0')));
  }
  pr('Bilderrechner lädt dieselbe Fassung', ['index.html', 'service-worker.js'].every((x) => lies('rechner/' + x).includes('kc-update-atomar.js?build=1.2.0')));
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/r190-update-ohne-haenger.test.cjs'));
  let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); return ende(); }
  const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
  try {
    for (const seite of ['pos', 'schulung/pos']) {
      console.log(`— ${seite} —`);
      const u = await umgebung(b, seite, false), p = await u.oeffnen(), e = [];
      for (let i = 0; i < RUNDEN; i++) { await u.bereit(p); const r = await wechsel(p, 5000); e.push(r); if (r.ms === null) break; }
      pr(`${seite}: H1 ${RUNDEN} Wechsel unter dichten Anfragen, jeder in höchstens 5 Sekunden`, e.length === RUNDEN && e.every((r) => r.antwort === 'umgeschaltet' && r.ms !== null), e.map((r) => r.ms).join(', ') + ' ms');
      pr(`${seite}: H2 keine angehaltene Anfrage verloren, fetch danach wieder das ursprüngliche`, e.every((r) => r.ok === r.gesendet && r.fetchZurueck), e.map((r) => `${r.ok}/${r.gesendet}`).join(', '));

      await u.bereit(p);
      const h5 = await p.evaluate(async () => { const a = await KCUpdateAtomar.umschalten(); await new Promise((r) => setTimeout(r, 2500)); const t = performance.now(); return { a, w: await KCUpdateAtomar.wechselAbwarten(1500), ms: Math.round(performance.now() - t) }; });
      pr(`${seite}: H5 ein schon geschehener Wechsel wird nicht verpasst`, h5.a === 'umgeschaltet' && h5.w === true && h5.ms < 500, JSON.stringify(h5));

      // Seit r201 räumt sich ein leeres zweites Fenster weg (KC-KASSE-FENSTER-PARKEN). Zwei volle Kassenfenster gibt es nur noch, wenn im
      // zweiten ein Bon liegt, den das erste nicht hat – genau so ein Fenster steht hier.
      const p2 = await u.oeffnen();
      const haelt = await p2.evaluate(() => { addConfiguredProduct(PRODUCTS.find((x) => x.active !== false && x.price > 0 && x.category === 'Speisen'), null); return KCKasseFenster.haelt(); });
      pr(`${seite}: zweites Fenster ist gesperrt und hält einen eigenen Bon`, haelt === 'bon', haelt);
      await u.bereit(p);
      const h3 = await p.evaluate(async () => { const echt = window.fetch, a = await KCUpdateAtomar.umschalten(); return { a, zurueck: window.fetch === echt, haelt: KCUpdateAtomar.status().haelt }; });
      pr(`${seite}: H3 Absage wegen zweitem Fenster – Anfragen laufen sofort weiter`, h3.a === 'wartet' && h3.zurueck && !h3.haelt, JSON.stringify(h3));
      const zw = []; for (let i = 0; i < 6; i++) { await u.bereit(p); const r = await wechselZwei(p, p2, true); zw.push(r); if (r.ms === null) break; }
      pr(`${seite}: Z1 zwei Fenster, das andere fragt dicht an dicht: 6 Wechsel, jeder in höchstens 5 Sekunden`, zw.length === 6 && zw.every((r) => r.antwort === 'umgeschaltet' && r.ms !== null), zw.map((r) => r.ms).join(', ') + ' ms');
      pr(`${seite}: Z2 im anderen Fenster keine Anfrage verloren, fetch danach wieder das ursprüngliche`, zw.every((r) => r.gesendet > 20 && r.ok === r.gesendet && r.zurueck), zw.map((r) => `${r.ok}/${r.gesendet}`).join(', '));
      // Ein eingeschlafenes Fenster antwortet nicht und fragt auch nichts ab.
      await p2.evaluate(() => { window.__taub = true; }); await still(p2); await u.bereit(p); const z3 = await wechselZwei(p, p2, false); await weiter(p2);
      pr(`${seite}: Z3 ein Fenster ohne Antwort hält das Umschalten nicht auf`, z3.antwort === 'umgeschaltet' && z3.ms !== null && z3.ms >= 900 && z3.ms < 3000, JSON.stringify(z3));
      await p2.evaluate(() => { window.__taub = false; window.__spaet = []; }); const z4 = [];
      for (let i = 0; i < 12; i++) { await u.bereit(p); const r = await wechselZwei(p, p2, false); z4.push(r); if (r.ms === null) break; }
      const spaet = await p2.evaluate(async (alle) => (alle ? (await Promise.all(window.__spaet)).filter((t) => t === 'spaet').length : -1), z4.every((r) => r.ms !== null));
      pr(`${seite}: Z4 Anfrage im letzten Augenblick: 12 Wechsel ohne Hänger, keine Anfrage verloren`, z4.length === 12 && z4.every((r) => r.ms !== null) && spaet === 12, `${z4.map((r) => r.ms).join(', ')} ms, ${spaet} Anfragen`);
      await p2.close(); await u.bereit(p);

      const h4 = await p.evaluate(async () => {
        const echt = window.fetch; echt('haengt').catch(() => {}); await new Promise((r) => setTimeout(r, 300));
        const t = performance.now(), a = await KCUpdateAtomar.umschalten(), angehalten = window.fetch !== echt;
        const text = await fetch('echo?weiter').then((x) => x.text()); return { a, angehalten, text, ms: Math.round(performance.now() - t), zurueck: window.fetch === echt };
      });
      pr(`${seite}: H4 Wechsel bleibt aus – Anfragen laufen nach höchstens 3 Sekunden weiter`, h4.a === 'umgeschaltet' && h4.angehalten && h4.text === 'weiter' && h4.ms >= 2500 && h4.ms < 4500 && h4.zurueck, JSON.stringify(h4));
      await u.zu();
    }
    const g = await umgebung(b, 'pos', true), p = await g.oeffnen(); let haengt = 0, i = 0;
    while (i < RUNDEN && !haengt) { i++; await g.bereit(p); const r = await wechsel(p, 5000); if (r.antwort === 'umgeschaltet' && r.ms === null) haengt = i; }
    console.log(`  Gegenprobe ohne das Anhalten: ${haengt ? `Wechsel ${haengt} blieb hängen – der Test trifft den Fall` : `kein Hänger in ${RUNDEN} Wechseln (kommt vor, hängt vom Augenblick ab)`}`);
    await g.zu();
  } catch (e) { pr('Ablauf ohne Abbruch', false, String(e && e.stack || e).slice(0, 400)); }
  finally { await b.close(); }
  ende();
})();
