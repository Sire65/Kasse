/* r201 – KC-KASSE-FENSTER-PARKEN: Ein überzähliges Kassenfenster räumt sich weg und hält kein Update mehr auf.
   Mit echtem Service-Worker, zwei Fenster im selben Browser. Aufruf: node tests/kasse-fenster-parken.test.cjs [pos|schulung/pos]
   P1 leeres zweites Fenster wechselt auf kasse-offen.html, das erste verkauft weiter
   P2 ein Update schaltet mit geparktem Fenster um, ohne dass dieses gebeten hat (Gegenprobe: gesperrtes Fenster mit Bon hält es auf)
   P3 „Hier weiterarbeiten“ auf der Seite übernimmt die Kasse samt offenem Bon; das andere Fenster parkt, weil sein Bon angekommen ist
   P4 ein Bon, den das andere Fenster NICHT hat, bleibt stehen; „Hier weiterarbeiten“ bringt ihn mit
   P5 nie doppelt: ein im anderen Fenster kassierter Bon kommt nicht zurück
   P6 laufender Verkauf und nicht gespeicherte Einträge halten das Fenster
   P7 verdeckt schließt es sich nur, wenn die Kasse im anderen Fenster antwortet; sonst sagt es, dass sie sich nicht meldet */
'use strict';
const H = require('./hilfe-kasse-browser.cjs'), http = require('http'), fs = require('fs'), path = require('path'); const pr = H.pruefer(12);
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
const SEITEN = process.argv[2] ? [process.argv[2]] : ['pos', 'schulung/pos'];
pr('Test läuft in der Kassen-Prüfung (CI)', H.lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/kasse-fenster-parken.test.cjs'));
for (const d of ['pos', 'schulung/pos']) pr(`${d}: Seite liegt im Programmspeicher und zählt nicht als Kasse`, H.lies(d + '/service-worker.js').includes('"./kasse-offen.html?build=1.0.0"') && /kcFenster\(\)\{[^\n]*kasse-offen/.test(H.lies(d + '/service-worker.js')) && H.lies(d + '/kc-kasse-fenster.js').includes("'kasse-offen.html?build=1.0.0'"));
pr('Bilderrechner lädt die Seite nicht', !H.lies('rechner/service-worker.js').includes('/kasse-offen.html?'));

async function lauf(b, seite) {
  let stand = 0;
  const server = http.createServer((q, r) => {
    const url = q.url.split('?')[0], p = path.join(H.W, decodeURIComponent(url), url.endsWith('/') ? 'index.html' : '');
    const text = (t, s) => { r.writeHead(200, { 'Content-Type': t, 'Cache-Control': 'no-store' }); r.end(s); };
    if (/\/kc-sync-master-data$/.test(url)) return text('application/json', '{"vorhanden":false}');
    if (/\/service-worker\.js$/.test(url)) return text('text/javascript', fs.readFileSync(p, 'utf8').replace('./styles.css?', `./styles.css?test=${stand}&`));
    fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const basis = `http://127.0.0.1:${server.address().port}/`;
  const ctx = await H.ohneUebungszwang(b.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'Europe/Berlin' }));
  await ctx.route('**/*', (q) => (q.request().url().startsWith(basis) ? q.continue() : q.abort())); await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  await ctx.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
  const js = [];
  const fertig = async (p) => { await p.waitForFunction(() => window.KCBonRetten?.status().bereit && navigator.serviceWorker.controller, null, { timeout: 60000 }); await p.waitForTimeout(900); await p.evaluate(() => { KCProgrammVersion.neuLadenAnfordern = () => true; document.querySelectorAll('dialog[open]').forEach((d) => d.close()); }); };
  const adresse = `${basis}${seite}/index.html?test=1`;
  // von: Fenster, das es öffnet (wie ein Link in neuem Tab – nur so ein Fenster darf sich im Browser selbst schließen)
  const auf = async (von) => {
    let p; if (von) { [p] = await Promise.all([ctx.waitForEvent('page'), von.evaluate((u) => { window.open(u); }, adresse)]); } else p = await ctx.newPage();
    p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {})); if (!von) await p.goto(adresse); await fertig(p); return p;
  };
  const geparkt = (p, ms) => p.waitForFunction(() => window.KCKasseFenster?.geparkt === true, null, { timeout: ms }).then(() => true, () => false);
  const bon = (p) => p.evaluate(() => { const a = PRODUCTS.find((x) => x.active !== false && x.price > 0 && x.category === 'Speisen'); addConfiguredProduct(a, null); addConfiguredProduct(a, null); return total(); });
  const lage = (p) => p.evaluate(() => ({ g: KCKasseFenster.gesperrt(), h: KCKasseFenster.haelt(), summe: total(), bons: readTransactions().length, e: KCBonRetten.status().ergebnis }));
  const kasse = (p) => p.evaluate(async () => { state.given = total(); try { await completeSale('cash', { silent: true }); } catch (e) { return String(e.message); } return ''; });
  const uebernehmen = async (p) => { await Promise.all([p.waitForEvent('load'), p.click('#kcFensterUebernehmen')]); await fertig(p); };
  const update = async (p) => { stand++; await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(), bis = Date.now() + 60000; while (!r.waiting && Date.now() < bis) { if (!r.installing) await r.update().catch(() => {}); await new Promise((x) => setTimeout(x, 200)); } }); return p.evaluate(async () => { const a = await KCUpdateAtomar.umschalten(); return { a, da: a === 'umgeschaltet' && await KCUpdateAtomar.wechselAbwarten(5000) }; }); };
  try {
    const a = await auf(); let z = await auf();
    const l2 = await lage(z);
    const p1 = await geparkt(z, 20000); await kasse(a); await bon(a); const ohne = await kasse(a); const la = await lage(a);
    pr(`${seite}: P1 leeres zweites Fenster ist erst gesperrt, dann geparkt; das erste verkauft weiter`, l2.g && l2.h === '' && p1 && !la.g && ohne === '' && la.bons === 1, JSON.stringify({ l2, p1, la, ohne }));
    pr(`${seite}: P1 auf der Seite läuft keine Kasse, sie erklärt in klaren Worten`, await z.evaluate(() => typeof window.readTransactions === 'undefined' && /anderen Fenster/.test(document.body.innerText) && /Hier weiterarbeiten/.test(document.body.innerText)));
    const u1 = await update(a);
    pr(`${seite}: P2 Update schaltet um, das geparkte Fenster hält es nicht auf`, u1.a === 'umgeschaltet' && u1.da === true, JSON.stringify(u1));

    const summe = await bon(a); await uebernehmen(z); const lz = await lage(z), la3 = await lage(a);
    pr(`${seite}: P3 „Hier weiterarbeiten“ übernimmt die Kasse samt offenem Bon`, !lz.g && lz.e === 'zurueck' && lz.summe === summe && la3.g && lz.bons === 1 && z.url().endsWith('index.html?test=1'), JSON.stringify({ lz, la3 }));
    pr(`${seite}: P3 das andere Fenster parkt, sein Bon ist nachweislich angekommen`, await geparkt(a, 20000));
    const f5 = await kasse(z); const l5 = await lage(z);
    pr(`${seite}: P3 der übernommene Bon lässt sich einmal kassieren`, f5 === '' && l5.bons === 2, JSON.stringify(l5));

    // P4: Die Ablage fehlt (Speicher war voll) – das übernehmende Fenster kennt den Bon nicht.
    const s4 = await bon(z); await z.evaluate(() => { for (const k of ['kc_offener_bon_v1', 'kc_offener_bon_v1_uebung']) localStorage.removeItem(k); });
    await uebernehmen(a); const la4 = await lage(a); const blieb = !(await geparkt(z, 15000)), lz4 = await lage(z);
    pr(`${seite}: P4 ein Bon, den das andere Fenster nicht hat, bleibt stehen`, la4.summe === 0 && !la4.g && blieb && lz4.g && lz4.h === 'bon' && lz4.summe === s4, JSON.stringify({ la4, lz4 }));
    const u2 = await update(a);
    pr(`${seite}: P2 Gegenprobe – ein Fenster mit ungeklärtem Bon hält das Update auf`, u2.a === 'wartet', JSON.stringify(u2));
    await uebernehmen(z); const lz5 = await lage(z);
    pr(`${seite}: P4 „Hier weiterarbeiten“ bringt diesen Bon mit`, !lz5.g && lz5.e === 'zurueck' && lz5.summe === s4, JSON.stringify(lz5));
    pr(`${seite}: P4 danach parkt das leere Fenster`, await geparkt(a, 20000));

    // P5: z kassiert den Bon; seine Ablage taucht ohne Kennung wieder auf (altes Fenster hält ihn fest).
    await z.evaluate(() => { const k = Object.keys(localStorage).find((n) => n.startsWith('kc_offener_bon_v1')); sessionStorage.setItem('alt', JSON.stringify([k, localStorage.getItem(k)])); });
    await kasse(z); await z.evaluate(() => { const [k, v] = JSON.parse(sessionStorage.getItem('alt')); localStorage.setItem(k, v); });
    await z.reload(); await fertig(z); const lz6 = await lage(z);
    pr(`${seite}: P5 ein schon kassierter Bon kommt nicht zurück`, lz6.e === 'schon-kassiert' && lz6.summe === 0 && lz6.bons === 3, JSON.stringify(lz6));

    // P6: nur die Entscheidung, ohne echten Vorgang.
    const p6 = await auf(z); const h6 = await p6.evaluate(() => { const o = {}; state.saleInProgress = true; o.v = KCKasseFenster.haelt(); state.saleInProgress = false; kcReklamationNachtrag = { id: 'x' }; o.n = KCKasseFenster.haelt(); return o; });
    const blieb6 = !(await geparkt(p6, 14000)); await p6.evaluate(() => { kcReklamationNachtrag = null; });
    pr(`${seite}: P6 laufender Verkauf und nicht gespeicherte Einträge halten das Fenster, danach parkt es`, h6.v === 'verkauf' && h6.n === 'nachtrag' && blieb6 && await geparkt(p6, 8000), JSON.stringify(h6));

    // P7
    const verdecken = (p) => p.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    const offen = !p6.isClosed(); await p6.waitForTimeout(500);
    const zu = p6.waitForEvent('close', { timeout: 6000 }).then(() => true, () => false); await verdecken(p6).catch(() => {});
    pr(`${seite}: P7 sichtbar bleibt es offen, verdeckt schließt es sich selbst`, offen && await zu);
    await a.click('#kcFensterSchliessen'); await a.waitForTimeout(900);
    pr(`${seite}: P7 erlaubt der Browser das Schließen nicht, sagt die Seite, was zu tun ist`, !a.isClosed() && /Tab selbst schließen/.test(await a.evaluate(() => document.getElementById('meldung').textContent)));
    await z.close(); await verdecken(a); await a.waitForTimeout(17000);
    pr(`${seite}: P7 ohne Antwort der Kasse schließt es sich nicht und sagt das`, !a.isClosed() && /meldet sich gerade nicht/.test(await a.evaluate(() => document.getElementById('kcFensterSperreText').textContent)));
    pr(`${seite}: keine Skriptfehler`, !js.length, js.join(' | ').slice(0, 300));
  } finally { await ctx.close().catch(() => {}); server.closeAllConnections(); server.close(); }
}
(async () => {
  let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); return pr.ende(); }
  const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
  try { for (const s of SEITEN) { console.log(`— ${s} —`); await lauf(b, s); } } finally { await b.close(); }
  pr.ende();
})().catch((e) => { pr('Ablauf ohne Abbruch', false, String(e && e.stack || e).slice(0, 600)); pr.ende(); });
