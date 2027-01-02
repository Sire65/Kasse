/* r176 (23.12.2026) – KC-KASSE-UPDATE-ATOMAR: Update der Kasse in einem Schritt (AGENTS.md Regel 16, Entscheidung Betreiber 23.12.2026).
   Mit echtem Service-Worker im Browser, Kasse und Schulungskasse.  Aufruf: node tests/r176-update-atomar.test.cjs
   U1 Neuer Stand lädt vollständig in einen eigenen Speicher und WARTET – die laufende Kasse behält den alten Speicher, kein Neuladen.
   U2 Solange das Update noch lädt, wird nicht umgeschaltet („laedt“).
   U3 Auf Bitte der Kasse schaltet der Service-Worker um: nur noch der neue Speicher, danach lädt die Kasse den neuen Stand.
   U4 Zwei Fenster derselben Kasse: umgeschaltet wird erst, wenn beide gebeten haben.
   U5 Unvollständiges Update (eine Datei fehlt) wird verworfen, der alte Stand bleibt ganz.
   U6 Übergang: ein Stand vor r176 (ohne kc-update-atomar.js im Speicher) wird einmalig wie früher sofort übernommen.
   U7 Die Kasse lädt in der Ruhepause selbst um (KCProgrammVersion): danach läuft der neue Stand, ohne Zwischenstand. */
// r197: keine festen Wartezeiten mehr – der Test wartet auf Ereignisse (Seite bereit, Zustand des Service-Workers, gehaltene Datei).
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..');
const lies = (d) => { try { return fs.readFileSync(path.join(W, d), 'utf8'); } catch (e) { return ''; } };
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
let f = 0, n = 0;
const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z !== '' ? '  [' + z + ']' : ''}`); if (!b) f++; };
setTimeout(() => { console.log('FEHLER  Zeitlimit (10 min) überschritten'); process.exit(1); }, 600000).unref();
const warte = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  // —— Programmtext ——
  for (const d of ['pos', 'schulung/pos']) {
    const sw = lies(d + '/service-worker.js'), h = lies(d + '/index.html');
    pr(`${d}: Service-Worker übernimmt nicht mehr bedingungslos (skipWaiting nur nach Prüfung oder auf Bitte)`, sw.includes('if(await kcSofortUmschalten())await self.skipWaiting();') && (sw.match(/skipWaiting\(\)/g) || []).length === 2 && sw.includes('KC_UMSCHALTEN'));
    pr(`${d}: kc-update-atomar.js 1.2.0 und kc-programm-version.js 1.3.0 in Seite und Zwischenspeicher`, ['kc-update-atomar.js?build=1.2.0', 'kc-programm-version.js?build=1.3.0'].every((k) => h.includes(k) && sw.includes(k)));
    pr(`${d}: Versions-Modul lädt nicht mehr nach festen 8 Sekunden neu, sondern wartet auf das vollständige Update`, lies(d + '/kc-programm-version.js').includes('A.installAbwarten(60000)') && lies(d + '/kc-programm-version.js').includes("e === 'laedt' || e === 'wartet'"));
  }
  pr('Bilderrechner baut auf demselben Service-Worker auf', lies('rechner/service-worker.js').includes('kcSofortUmschalten') && lies('rechner/index.html').includes('kc-update-atomar.js?build=1.2.0'));
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/r176-update-atomar.test.cjs'));
  pr('Beschreibung vorhanden', lies('ENTSCHEIDUNGEN_23_12.md').includes('KC-KASSE-UPDATE-ATOMAR'));

  let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); return ende(); }
  // Der Server liefert je nach „stand“ einen anderen Service-Worker: gleiche Dateien, andere Kennung -> anderer Speichername.
  const lage = { stand: 'A', fehlt: false, halten: null };   // halten: Zusage, auf die der Server vor kc-reklamation.js wartet (Update „lädt noch“)
  const server = http.createServer(async (q, r) => {
    const url = q.url.split('?')[0], p = path.join(W, decodeURIComponent(url));
    if (/\/kc-sync-master-data$/.test(url)) { r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end('{"vorhanden":false}'); }
    if (/\/service-worker\.js$/.test(url)) {
      let s = fs.readFileSync(p, 'utf8');
      const marke = /"\.\/kc-update-atomar\.js\?build=1\.2\.0", ?/;
      if (lage.stand === 'ALT') s = s.replace(marke, '').replace('./styles.css?', './styles.css?alt=1&');                      // Stand vor r176: Kennzeichen fehlt
      else if (lage.stand !== 'A') s = s.replace('./styles.css?', `./styles.css?test=${lage.stand}&`);
      r.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-store' }); return r.end(s);
    }
    if (/\/index\.html$/.test(url) || /\/$/.test(url)) {
      const s = fs.readFileSync(/\/$/.test(url) ? path.join(p, 'index.html') : p, 'utf8').replace('<head>', `<head><meta name="kc-test-stand" content="${lage.stand}">`)
        .replace(lage.stand === 'ALT' ? /<script src="kc-update-atomar\.js[^"]*"><\/script>/ : /$^/, '');   // Stand vor r176 lädt die Datei nicht – sonst legt der alte Service-Worker sie beim Abruf in seinen Speicher
      r.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' }); return r.end(s);
    }
    if (lage.fehlt && /\/kc-reklamation\.js$/.test(url)) { r.writeHead(404); return r.end(); }
    if (lage.halten && /\/kc-reklamation\.js$/.test(url)) await lage.halten;
    fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const basis = `http://127.0.0.1:${server.address().port}/`, b = await pw.chromium.launch({ args: ['--no-proxy-server'] });

  const oeffnen = async (ctx, seite) => {
    const p = await ctx.newPage(); p.on('dialog', (d) => d.accept().catch(() => {}));
    await p.goto(basis + seite + '/index.html'); await bereit(p);
    return p;
  };
  // Seite bereit: Programm geladen, Umsatzspeicher offen, Service-Worker angemeldet.
  const bereit = async (p) => {
    await p.waitForFunction(() => typeof state !== 'undefined' && typeof _txHydrated !== 'undefined' && window.KCProgrammVersion && window.KCUpdateAtomar && navigator.serviceWorker.getRegistration().then((x) => !!x), null, { timeout: 30000, polling: 100 })
      .catch((e) => { if (lage.stand !== 'ALT') throw e; });   // Stand vor r176: ohne KCUpdateAtomar
    await p.evaluate(async () => { await _txHydrated; });
  };
  const zustand = (p) => p.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration(), namen = (await caches.keys()).filter((k) => /^kc-(bildrechner|schulung)-/.test(k));
    return { wartet: !!(reg && reg.waiting), laedt: !!(reg && reg.installing), aktiv: !!(reg && reg.active), fuehrt: !!navigator.serviceWorker.controller, speicher: namen, stand: document.querySelector('meta[name="kc-test-stand"]')?.content || '', marke: window.__kcTestMarke || '' };
  });
  const bis = async (p, bedingung, ms = 60000) => { const ende = Date.now() + ms; let z; for (;;) { z = await zustand(p).catch(() => null); if (z && bedingung(z)) return z; if (Date.now() > ende) return z; await warte(400); } };
  const neuerKontext = async () => { const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'Europe/Berlin' }); await ctx.route('**/*', (q) => (q.request().url().startsWith(basis) ? q.continue() : q.abort())); await ctx.routeWebSocket(/.*/, (ws) => ws.close());
    await ctx.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); }); return ctx; };
  // Erste Einrichtung mit Stand „start“: warten, bis der Service-Worker die Seite führt (clients.claim).
  const einrichten = async (ctx, seite, start) => { Object.assign(lage, { stand: start, fehlt: false, halten: null }); const p = await oeffnen(ctx, seite); const z = await bis(p, (x) => x.fuehrt && x.aktiv && !x.laedt && x.speicher.length === 1); return { p, z }; };
  const update = (p) => p.evaluate(async () => { window.__kcTestMarke = 'nicht-neu-geladen'; window.__kcWechsel = 0; navigator.serviceWorker.addEventListener('controllerchange', () => { window.__kcWechsel++; });
    const reg = await navigator.serviceWorker.getRegistration(), bis = Date.now() + 30000;
    // KC-TEST-UPDATE-SUCHE (r194): trifft update() die eigene Suche des Browsers nach dem Öffnen, findet es nur den alten Stand – erneut suchen.
    let gefunden = false; reg.addEventListener('updatefound', () => { gefunden = true; window.__kcNeu = reg.installing; }, { once: true });
    while (!gefunden && Date.now() < bis) { await reg.update(); if (!gefunden) await new Promise((r) => setTimeout(r, 200)); }
  });
  // KC-TEST-FENSTER-STILL (02.01.2027): Hintergrund-Abfragen der Seite anhalten. Ein Stand vor r176 kann sie beim Wechsel nicht selbst
  // zurückhalten; trifft eine genau diesen Augenblick, hängt der Wechsel (UPDATE_UMSCHALTEN_URSACHE.md). Das ist Zufall und nicht Inhalt von U6.
  const still = (p) => p.evaluate(() => { window.fetch = () => new Promise(() => {}); });
  // Ende des Ladens: der neue Service-Worker ist fertig („installed“ und weiter) oder verworfen („redundant“).
  const geladen = (p) => p.evaluate(() => new Promise((r) => { const w = window.__kcNeu, sag = () => { if (w.state !== 'installing') r(w.state); }; w.addEventListener('statechange', sag); sag(); }));
  // Eine Runde durch die Auftragsliste des Browsers: ein unverlangtes Umschalten wäre danach sichtbar.
  const runde = (p) => p.evaluate(async () => { const reg = await navigator.serviceWorker.getRegistration(); await reg.update(); await reg.update(); });

  try {
    for (const seite of ['pos', 'schulung/pos']) {
      console.log(`— ${seite} —`);
      // U1–U3
      let ctx = await neuerKontext(), { p, z } = await einrichten(ctx, seite, 'A');
      pr(`${seite}: erste Einrichtung – Service-Worker führt die Kasse, ein Speicher`, z.fuehrt && z.speicher.length === 1 && z.stand === 'A', JSON.stringify(z));
      const alt = z.speicher[0];
      let freigeben; Object.assign(lage, { stand: 'B', halten: new Promise((r) => { freigeben = r; }) }); await update(p);
      const waehrend = await zustand(p), antwortLaedt = await p.evaluate(() => KCUpdateAtomar.umschalten()); freigeben(); lage.halten = null;
      pr(`${seite}: U2 solange das Update lädt, wird nicht umgeschaltet`, waehrend.laedt && antwortLaedt === 'laedt', `${JSON.stringify(waehrend.laedt)} ${antwortLaedt}`);
      const fertig = await geladen(p); await runde(p); const w = await zustand(p), wechsel = await p.evaluate(() => window.__kcWechsel);
      pr(`${seite}: U1 neuer Stand vollständig geladen und wartet – zwei Speicher, alter bleibt`, w.wartet && w.speicher.length === 2 && w.speicher.includes(alt) && fertig === 'installed' && wechsel === 0, `${fertig} ${wechsel} ${JSON.stringify(w)}`);
      pr(`${seite}: U1 die laufende Kasse wurde nicht neu geladen und läuft mit dem alten Stand`, w.marke === 'nicht-neu-geladen' && w.stand === 'A' && w.fuehrt);
      const altDatei = await p.evaluate(async () => { const a = await fetch('styles.css?nachgeladen=' + Date.now()); await a.text(); return a.ok; });
      pr(`${seite}: U1 die alte Seite kann weiter Dateien holen (kein Abriss)`, altDatei === true);
      const antwort = await p.evaluate(async () => { const e = await KCUpdateAtomar.umschalten(); if (e === 'umgeschaltet') await KCUpdateAtomar.wechselAbwarten(10000); return e; });
      const nach = await bis(p, (x) => !x.wartet && x.speicher.length === 1, 15000);
      pr(`${seite}: U3 auf Bitte der Kasse wird in einem Schritt umgeschaltet – nur noch der neue Speicher`, antwort === 'umgeschaltet' && nach.speicher.length === 1 && nach.speicher[0] !== alt && !nach.wartet, `${antwort} ${JSON.stringify(nach)}`);
      const vorNeuladen = await zustand(p); await p.reload(); await bereit(p); const neu = await bis(p, (x) => x.stand === 'B' && x.fuehrt && x.speicher.length === 1, 15000);
      pr(`${seite}: U3 die Seite wird erst NACH dem Umschalten neu geladen`, vorNeuladen.marke === 'nicht-neu-geladen' && vorNeuladen.speicher.length === 1);
      pr(`${seite}: U3 nach dem Neuladen läuft der neue Stand`, neu.stand === 'B' && neu.fuehrt && neu.speicher.length === 1, JSON.stringify(neu));
      // U5 unvollständiges Update
      Object.assign(lage, { stand: 'C', fehlt: true, langsam: 0 }); await update(p);
      const u5 = await geladen(p), u5b = await bis(p, (x) => !x.laedt && x.speicher.length === 1, 15000);
      pr(`${seite}: U5 unvollständiges Update wird verworfen, der alte Stand bleibt ganz`, u5 === 'redundant' && !u5b.wartet && !u5b.laedt && u5b.speicher.length === 1 && u5b.speicher[0] === neu.speicher[0] && u5b.marke === 'nicht-neu-geladen', `${u5} ${JSON.stringify(u5b)}`);
      // U7 die Kasse schaltet in der Ruhepause selbst um und lädt neu
      Object.assign(lage, { stand: 'D', fehlt: false, halten: null });
      await p.evaluate(() => { window.__kcTestMarke = 'nicht-neu-geladen'; const echt = Date.now.bind(Date); Date.now = () => echt() + 5 * 60000; state.cart = []; document.querySelectorAll('dialog[open]').forEach((d) => d.close()); KCProgrammVersion.neuLadenAnfordern(); });
      const u7 = await bis(p, (x) => x.stand === 'D' && x.fuehrt && x.speicher.length === 1 && !x.wartet, 90000);
      pr(`${seite}: U7 Ruhepause: Update geladen, umgeschaltet, neu geladen – neuer Stand, ein Speicher`, !!u7 && u7.stand === 'D' && u7.speicher.length === 1 && u7.marke === '', JSON.stringify(u7));
      await ctx.close();

      // U4 zwei Fenster
      ctx = await neuerKontext(); ({ p, z } = await einrichten(ctx, seite, 'A'));
      const p2 = await oeffnen(ctx, seite); await bis(p2, (x) => x.fuehrt);
      Object.assign(lage, { stand: 'B' }); await update(p); await geladen(p);
      await bis(p, (x) => x.wartet && !x.laedt);
      const erst = await p.evaluate(() => KCUpdateAtomar.umschalten()), dazwischen = await zustand(p);
      pr(`${seite}: U4 ein Fenster bittet – es wird noch nicht umgeschaltet (zweites Fenster offen)`, erst === 'wartet' && dazwischen.wartet && dazwischen.speicher.length === 2, `${erst} ${JSON.stringify(dazwischen.speicher)}`);
      const zweit = await p2.evaluate(() => KCUpdateAtomar.umschalten()), danach = await bis(p, (x) => !x.wartet && x.speicher.length === 1, 15000);
      pr(`${seite}: U4 beide Fenster haben gebeten – jetzt wird umgeschaltet`, zweit === 'umgeschaltet' && !danach.wartet && danach.speicher.length === 1, `${zweit} ${JSON.stringify(danach)}`);
      await ctx.close();

      // U6 Übergang von einem Stand vor r176
      ctx = await neuerKontext(); ({ p, z } = await einrichten(ctx, seite, 'ALT'));
      const hatMarke = await p.evaluate(async () => { for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) if (r.url.includes('kc-update-atomar.js')) return true; return false; });
      await still(p); Object.assign(lage, { stand: 'B' }); await update(p);
      const u6 = await bis(p, (x) => !x.laedt && !x.wartet && x.speicher.length === 1 && x.speicher[0] !== z.speicher[0], 60000);
      pr(`${seite}: U6 alter Stand ohne Kennzeichen wird einmalig wie früher sofort übernommen (keine hängende Kasse)`, hatMarke === false && !!u6 && !u6.wartet && u6.speicher.length === 1 && u6.speicher[0] !== z.speicher[0], `${hatMarke} ${JSON.stringify(u6)}`);
      await ctx.close();
    }
  } catch (e) { pr('Ablauf ohne Abbruch', false, String(e && e.stack || e).slice(0, 400)); }
  finally { await b.close(); server.close(); }
  ende();
  function ende() { console.log(`\n${n - f}/${n} bestanden${f ? `, ${f} FEHLER` : ''}`); process.exit(f ? 1 : 0); }
})();
