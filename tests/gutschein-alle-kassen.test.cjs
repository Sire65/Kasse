/* KC-GUTSCHEIN-ALLE-KASSEN (19.12.2026, zweite Prüfung Paket 4).
   1. Manager-Dienst: gemeldete Einlösungen mehrerer Kassen werden vereinigt (keine geht verloren), Guthaben neu berechnet,
      Übungsgutscheine werden nicht übernommen, /gutscheine/abfrage liefert einen einzelnen Gutschein.
   2. Kassen-Companion: /kc-sync-voucher-lookup reicht 200/404/503 ehrlich durch.
   3. Zwei Kassen im Browser: Kasse 2 löst einen Gutschein von Kasse 1 ein; Kasse 1 sieht danach den Restwert und kann ihn
      nicht mehr stornieren; ohne Kassen-PC sagt Kasse 2 das klar.
   4. PC-Manager-Übersicht: „Überzogen“, wenn an zwei Kassen zusammen zu viel eingelöst wurde.
   Ohne echten Server (Netzsperre). */
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), vm = require('vm');
const W = path.join(__dirname, '..'), BACKEND = path.join(W, 'markt-kasse-suite', 'backend-source');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { let p = path.join(W, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith(path.sep) || (fs.existsSync(p) && fs.statSync(p).isDirectory())) p = path.join(p, 'index.html'); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const LIVE = 47396;
const holen = (pfad, methode = 'GET', inhalt = null) => new Promise((res) => { const q = http.request({ host: '127.0.0.1', port: LIVE, path: pfad, method: methode, headers: { 'Content-Type': 'application/json' } }, (a) => { let b = ''; a.on('data', (c) => b += c); a.on('end', () => res({ status: a.statusCode, b })); }); q.on('error', (e) => res({ status: 0, b: String(e) })); if (inhalt) q.write(JSON.stringify(inhalt)); q.end(); });

(async () => {
  /* ---- 1. Manager-Dienst ---- */
  const { ManagerCompanion } = require(path.join(BACKEND, 'manager-companion', 'index.js'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-gs-alle-'));
  const mgr = new ManagerCompanion({ dbPath: path.join(dir, 'manager.sqlite') });
  const startLocal = mgr._setupLiveMonitor.bind(mgr); mgr._setupLiveMonitor = () => startLocal(LIVE);
  await mgr.start(8566);
  const jahr = new Date().getFullYear(), bis = new Date(jahr + 3, 11, 31).toISOString();
  const basis = { code: 'GS-TEST-1-0001-11', kind: 'gutschein', amount: 30, issuedAt: new Date().toISOString(), expiresAt: bis, registerId: 'KASSE-01' };
  try {
    const e1 = { id: 'r1', at: '2026-12-19T10:00:00.000Z', amount: 10, registerId: 'KASSE-02', bon: '000005' };
    const e2 = { id: 'r2', at: '2026-12-19T11:00:00.000Z', amount: 5, registerId: 'KASSE-03', bon: '000009' };
    await holen('/gutscheine/melden', 'POST', { gutscheine: [{ ...basis, balance: 30, redemptions: [] }] });
    await holen('/gutscheine/melden', 'POST', { gutscheine: [{ ...basis, balance: 20, redemptions: [e1] }] });
    await holen('/gutscheine/melden', 'POST', { gutscheine: [{ ...basis, balance: 25, redemptions: [e2] }] });
    await holen('/gutscheine/melden', 'POST', { gutscheine: [{ ...basis, balance: 30, redemptions: [] }] });   // Kasse 1, alter Stand
    mgr._ingestEvent ? null : null;
    const a = JSON.parse((await holen(`/gutscheine/abfrage?code=${basis.code.toLowerCase()}`)).b).gutschein;
    pr('Manager: Einlösungen zweier Kassen bleiben beide erhalten, auch wenn die ausstellende Kasse später ihren alten Stand meldet', a && a.redemptions.length === 2 && a.balance === 15 && a.amount === 30 && a.registerId === 'KASSE-01', JSON.stringify(a));
    await holen('/gutscheine/melden', 'POST', { gutscheine: [{ ...basis, balance: 20, redemptions: [e1] }] });
    const b2 = JSON.parse((await holen(`/gutscheine/abfrage?code=${basis.code}`)).b).gutschein;
    pr('Manager: dieselbe Einlösung zweimal gemeldet zählt einmal', b2.redemptions.length === 2 && b2.balance === 15);
    await holen('/gutscheine/melden', 'POST', { gutscheine: [{ ...basis, code: 'GS-TEST-1-0002-22', balance: 30, redemptions: [], training: true }] });
    pr('Manager: Übungsgutschein wird nicht übernommen', (await holen('/gutscheine/abfrage?code=GS-TEST-1-0002-22')).status === 404);
    pr('Manager: unbekannte Nummer → 404', (await holen('/gutscheine/abfrage?code=GS-GIBTS-NICHT')).status === 404);
    // Sync-Weg (verschlüsselter Kanal) führt genauso zusammen
    mgr._gutscheinZusammenfuehren({ ...basis, code: 'GS-TEST-1-0003-33', redemptions: [{ id: 'x1', at: '2026-12-19T12:00:00Z', amount: 20 }] }, new Date().toISOString(), null);
    mgr._gutscheinZusammenfuehren({ ...basis, code: 'GS-TEST-1-0003-33', redemptions: [{ id: 'x2', at: '2026-12-19T12:01:00Z', amount: 20 }] }, new Date().toISOString(), null);
    const u = mgr._gutscheinLesen('GS-TEST-1-0003-33');
    pr('Manager: zu viel eingelöst bleibt als negativer Rest sichtbar', u.balance === -10 && u.redemptions.length === 2, JSON.stringify(u));
    const quelle = fs.readFileSync(path.join(BACKEND, 'manager-companion', 'index.js'), 'utf8');
    pr('Manager: Sync-Weg nutzt dasselbe Zusammenführen und lässt Übungsgutscheine weg', /if \(ev\.type === 'voucher'\) \{\s*for \(const g of[^\n]*\n\s*if \(!g \|\| !g\.code \|\| g\.training === true\) continue;\s*this\._gutscheinZusammenfuehren\(g, jetzt, null\);/.test(quelle) && quelle.includes("url.pathname === '/api/v1/voucher-lookup'") && /voucher-lookup'\) \{\s*const auth = this\._authenticate\(req\);/.test(quelle));

    /* ---- 2. Kassen-Companion ---- */
    const { DeviceCompanion } = require(path.join(BACKEND, 'device-companion', 'index.js'));
    const dc = Object.create(DeviceCompanion.prototype);
    Object.defineProperty(dc, 'pinned', { value: { credentialId: 'c', fingerprint: 'f' } }); dc.knownManagerHost = 'x';
    let antwort; dc._request = async () => antwort;
    antwort = { gutschein: { code: 'A' } }; const d1 = await dc._gutscheinNachschlagen('A');
    antwort = { error: 'not_found' }; const d2 = await dc._gutscheinNachschlagen('A');
    dc._request = async () => { throw new Error('weg'); }; const d3 = await dc._gutscheinNachschlagen('A');
    dc._request = () => new Promise(() => {}); const d4 = await dc._gutscheinNachschlagen('A', 200);
    dc.knownManagerHost = null; const d5 = await dc._gutscheinNachschlagen('A');
    pr('Kassen-Companion: gefunden 200, unbekannt 404, Fehler/Zeitüberschreitung/kein Manager 503', d1.status === 200 && d1.gutschein.code === 'A' && d2.status === 404 && d3.status === 503 && d4.status === 503 && d5.status === 503, JSON.stringify([d1.status, d2.status, d3.status, d4.status, d5.status]));

    /* ---- 3. Zwei Kassen im Browser ---- */
    const PORT = Number(process.env.P || 8971); await new Promise((r) => s.listen(PORT, r));
    const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
    let pcErreichbar = true;
    const kasse = async (id) => {
      const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } });
      await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
      // Kassen-Companion nachgestellt: Nachschlagen und Melden gehen an den echten Manager-Dienst dieses Tests.
      await c.route(/\/kc-sync-voucher-lookup\?/, async (r) => { if (!pcErreichbar) return r.abort(); const code = new URL(r.request().url()).searchParams.get('code'); const a2 = await holen(`/gutscheine/abfrage?code=${encodeURIComponent(code)}`); r.fulfill({ status: a2.status, contentType: 'application/json', body: a2.b }); });
      await c.route(/\/kc-sync-record-event$/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"recorded":false}' }));
      await c.route(/:47392\/gutscheine\/(melden|abfrage)/, async (r) => { if (!pcErreichbar) return r.abort(); const u2 = new URL(r.request().url()); const a2 = await holen(u2.pathname + u2.search, r.request().method(), r.request().method() === 'POST' ? JSON.parse(r.request().postData() || '{}') : null); r.fulfill({ status: a2.status, contentType: 'application/json', body: a2.b }); });
      await c.routeWebSocket(/.*/, (ws) => ws.close());
      await c.addInitScript((rid) => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: rid, registerName: rid, pinLockEnabled: false })); }, id);
      const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
      await p.goto(`http://127.0.0.1:${PORT}/pos/index.html`); await p.waitForTimeout(2600); await p.getByText('KASSE STARTEN').click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(600);
      await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
      return { c, p, js };
    };
    const pruefenUeberOberflaeche = (p, code) => p.evaluate(async (c) => { KCGutscheinUI.oeffne(); document.getElementById('gsCode').value = c; document.getElementById('gsPruefen').click();
      for (let i = 0; i < 40 && /wird geprüft/.test(document.getElementById('gsPruefErgebnis').textContent); i++) await new Promise((r) => setTimeout(r, 100));
      return document.getElementById('gsPruefErgebnis').textContent; }, code);
    try {
      const k1 = await kasse('KASSE-01'), k2 = await kasse('KASSE-02');
      const code = await k1.p.evaluate(async () => { const g = KCGutschein.ausstellen(30, 'gutschein'); await KCGutschein.melden(); return g.code; });
      const zuerst = await pruefenUeberOberflaeche(k2.p, code);
      pr('Kasse 2 findet den Gutschein von Kasse 1 über den Kassen-PC', /Guthaben:\s*30,00/.test(zuerst) && !/nicht erreichbar/.test(zuerst), zuerst.slice(0, 120));
      const bezahlt = await k2.p.evaluate(async () => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); state.cart = []; addConfiguredProduct(PRODUCTS.find((x) => x.id === 'grot'), null); return +total().toFixed(2); });
      await pruefenUeberOberflaeche(k2.p, code);
      await k2.p.evaluate(async () => { document.getElementById('gsBuchen').click(); await new Promise((r) => setTimeout(r, 1200)); await KCGutschein.melden(); });
      const mg = JSON.parse((await holen(`/gutscheine/abfrage?code=${code}`)).b).gutschein;
      pr('Einlösung an Kasse 2 kommt beim Kassen-PC an', mg && Math.abs(mg.balance - (30 - bezahlt)) < 0.001 && mg.redemptions.length === 1 && mg.redemptions[0].registerId === 'KASSE-02', JSON.stringify(mg));
      pr('Kasse 2 zählt den fremden Gutschein nicht zu ihren offenen Verpflichtungen', await k2.p.evaluate(() => KCGutschein.offeneVerpflichtung() === 0));
      await k1.p.evaluate(async () => { await KCGutschein.melden(); });   // Kasse 1 meldet ihren alten Stand
      const nachK1 = JSON.parse((await holen(`/gutscheine/abfrage?code=${code}`)).b).gutschein;
      pr('alter Stand von Kasse 1 löscht die Einlösung von Kasse 2 nicht', nachK1.redemptions.length === 1 && Math.abs(nachK1.balance - (30 - bezahlt)) < 0.001);
      const k1Sicht = await pruefenUeberOberflaeche(k1.p, code);
      pr('Kasse 1 sieht danach den Restwert', k1Sicht.includes((30 - bezahlt).toFixed(2).replace('.', ',')), k1Sicht.slice(0, 120));
      const storno = await k1.p.evaluate(async (c) => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); KCGutscheinUI.oeffne(); KCGutscheinUI.zeichneListe(); return { knopf: !!document.querySelector(`[data-gs-storno="${c}"]`), direkt: KCGutschein.stornieren(c, 'x').ok }; }, code);
      pr('Kasse 1 kann den anderswo angebrochenen Gutschein nicht mehr stornieren', !storno.knopf && !storno.direkt, JSON.stringify(storno));
      // Ohne Kassen-PC
      pcErreichbar = false;
      const fremd = 'GS-' + jahr + '-7-0001-55';
      const offline = await pruefenUeberOberflaeche(k2.p, fremd);
      pr('ohne Kassen-PC: unbekannter Gutschein → klarer Hinweis statt „nicht gefunden“', /Kassen-PC ist gerade nicht erreichbar/.test(offline), offline.slice(0, 160));
      const eigen = await k1.p.evaluate(() => KCGutschein.ausstellen(12, 'gutschein').code);
      const offEigen = await pruefenUeberOberflaeche(k1.p, eigen);
      pr('ohne Kassen-PC: eigener Gutschein geht weiter, mit Hinweis auf den Stand dieser Kasse', /Guthaben:\s*12,00/.test(offEigen) && /Kassen-PC nicht erreichbar/.test(offEigen), offEigen.slice(0, 160));
      pcErreichbar = true;
      pr('Übungsgutscheine werden nicht gemeldet', fs.readFileSync(path.join(W, 'pos/kc-gutschein.js'), 'utf8').includes("const liste = lies().filter((g) => g.training !== true && (alles || stand[g.code] !== fingerabdruck(g)));"));
      pr('keine Skriptfehler', !k1.js.length && !k2.js.length, [...k1.js, ...k2.js].join(' | '));
    } finally { await b.close(); s.close(); }

    /* ---- 4. PC-Manager-Übersicht ---- */
    for (const d of ['pc-manager', 'schulung/pc-manager']) {
      const js = fs.readFileSync(path.join(W, d, 'kc-gutscheine-manager.js'), 'utf8');
      const m = js.match(/const abgelaufen = [^\n]*\n[\s\S]*?const zustand = [\s\S]*?'offen';/);
      const box = {}; vm.createContext(box); vm.runInContext(m[0] + ';this.z=zustand;', box);
      pr(`${d}: negativer Rest heißt „Überzogen“`, box.z({ amount: 30, balance: -10, expiresAt: bis, redemptions: [] }) === 'ueberzogen' && fs.readFileSync(path.join(W, d, 'index.html'), 'utf8').includes('<option value="ueberzogen">'));
    }
    for (const d of ['pos', 'schulung/pos']) pr(`${d}: kc-gutschein.js wie in der Kasse`, fs.readFileSync(path.join(W, d, 'kc-gutschein.js'), 'utf8') === fs.readFileSync(path.join(W, 'pos/kc-gutschein.js'), 'utf8'));
  } catch (e) { pr('Testlauf ohne Abbruch', false, e.stack.split('\n').slice(0, 2).join(' ')); }
  finally { try { await mgr.stop?.(); } catch (e) {} }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`); process.exit(f ? 1 : 0);
})();
