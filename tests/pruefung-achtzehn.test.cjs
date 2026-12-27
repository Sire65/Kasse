/* r191 – Korrekturen aus der achtzehnten Prüfung. Aufruf: node tests/pruefung-achtzehn.test.cjs
   1) KC-ABSCHLUSS-UHR-VORGEGANGEN: Uhr ging vor und wurde zwischen zwei Verkäufen zurückgestellt – der nächste Abschluss zählt
      nichts ein zweites Mal (Bons, Wechselgeld, Entnahme, Trinkgeld, Spende, Gutschein verkauft/storniert) und lässt nichts weg.
   2) KC-VERBINDUNG-KOPIEREN-RUECKMELDUNG: „Kopieren“ im PC-Manager sagt, ob es geklappt hat. */
'use strict';
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..'), T = JSON.stringify;
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z !== '' ? '  [' + z + ']' : ''}`); if (!b) f++; };
setTimeout(() => { console.log('FEHLER  Zeitlimit (5 min) überschritten'); process.exit(1); }, 5 * 60 * 1000).unref();
const TYP = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
pr('Test läuft in der Kassen-Prüfung (CI)', fs.readFileSync(path.join(W, '.github/workflows/kassen-marktbetrieb.yml'), 'utf8').includes('node tests/pruefung-achtzehn.test.cjs'));

(async () => {
  const server = http.createServer((q, r) => { const d = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(d, (e, x) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYP[path.extname(d)] || 'application/octet-stream' }); r.end(x); }); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const B = `http://127.0.0.1:${server.address().port}/`;
  const b = await chromium.launch({ args: ['--no-proxy-server'] });
  const fenster = async () => { const c = await b.newContext({ serviceWorkers: 'block', timezoneId: 'Europe/Berlin', viewport: { width: 1280, height: 800 } }); await c.route('**/*', (q) => (q.request().url().startsWith(B) ? q.continue() : q.abort())); await c.routeWebSocket(/.*/, (x) => x.close()); const p = await c.newPage(); p.js = []; p.on('pageerror', (e) => p.js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {})); return p; };
  try {
    const p = await fenster();
    // Stellbare Uhr: nur Date wird verschoben, sonst läuft die echte Kasse. Start: 11 Uhr.
    await p.addInitScript(() => {
      if (location.protocol === 'about:') return;
      const E = Date, start = new E(2027, 0, 9, 11, 0, 0) - E.now(); window.kcVor = 0;
      window.Date = class extends E { constructor(...a) { if (a.length) super(...a); else super(E.now() + start + window.kcVor * 60000); } static now() { return E.now() + start + window.kcVor * 60000; } };
      if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false }));
    });
    for (const minuten of [0, 10, 60]) {
      await p.context().clearCookies(); await p.goto(`${B}pos/index.html`); await p.evaluate(() => { localStorage.clear(); indexedDB.databases?.().then((l) => l.forEach((d) => indexedDB.deleteDatabase(d.name))); });
      await p.goto('about:blank'); await p.goto(`${B}pos/index.html`); await p.waitForFunction(() => window.KCGutschein && window.KCMengenfenster && window.KCAufbau, null, { timeout: 60000 }); await p.waitForTimeout(1800);
      const r = await p.evaluate(async (minuten) => {
        const zu = () => { KCMengenfenster.zu(); document.querySelectorAll('dialog[open]').forEach((d) => d.close()); };
        const verkauf = async () => { state.cart = []; addConfiguredProduct(PRODUCTS.find((q) => q.id === 'grot'), null); renderCart(); zu(); const t = toCents(total()); setGiven(total()); await completeSale('cash-button-direct', { silent: true }); return t; };
        const dazu = (schluessel, zeile) => { const l = safeArray(schluessel); l.push(zeile); localStorage.setItem(schluessel, JSON.stringify(l)); };
        const alles = async () => {   // je Art ein Vorgang: Soll = Verkauf + 100 Wechselgeld - 7 Entnahme + 1 Trinkgeld + 20 Gutschein (10 storniert)
          const t = await verkauf(), zeit = new Date().toISOString(), id = crypto.randomUUID();
          dazu('kc_cash_movements', { transferId: `w-${id}`, type: 'topup', registerId: 'KASSE-01', total: 100, importedAt: zeit, effectiveDate: localBusinessDate() });
          dazu(WITHDRAWAL_KEY, { withdrawalId: `e-${id}`, time: zeit, registerId: 'KASSE-01', amount: 7, reason: 'Test', training: false });
          saveTipRecord(1, 'manual'); saveDonationRecord(3, 'manual'); KCGutschein.ausstellen(20, 'gutschein');
          const g = KCGutschein.ausstellen(10, 'gutschein'); KCGutschein.stornieren(g.code, 'Test');
          return t + 10000 - 700 + 100 + 2000;
        };
        const schluss = (soll) => { const s = closingSnapshot(), c = createClosing().payload; return { soll, ist: toCents(c.expectedCash), bons: c.transactionCount, spenden: s.donations.length, wg: s.movements.length, en: s.withdrawals.length, tg: s.tips.length, nach: kcAbdeckungLesen()[c.closingId]?.nach }; };
        const o = {}; let e = 0;
        for (let i = 0; i < 2; i++) { e += await alles(); window.kcVor += 2; }
        window.kcVor -= minuten; e += await verkauf(); window.kcVor += 1;
        o.erster = schluss(e); const s = closingSnapshot(); o.danach = [s.tx.length, s.movements.length, s.withdrawals.length, s.tips.length, s.donations.length, toCents(s.expectedCash)];
        window.kcVor += 120; o.zweiter = schluss(await alles()); window.kcVor += 60; o.dritter = schluss(await verkauf());
        o.summe = [safeArray(CLOSING_KEY).reduce((x, c) => x + c.transactionCount, 0), readTransactions().length];
        // Nach dem Zurücksetzen beginnt die Bonnummer neu: ein neuer Bon mit alter Nummer muss trotzdem zählen.
        window.kcVor += 60; state.master.nextBon = Number(readTransactions()[0].bon); o.vierter = schluss(await verkauf());
        return o;
      }, minuten);
      const g = (x) => x.soll === x.ist, w = `Uhr ${minuten} min zurück`;
      pr(`${w}: erster Abschluss enthält alles`, g(r.erster) && r.erster.bons === 3 && r.erster.spenden === 2, T(r.erster));
      pr(`${w}: gleich danach ist nichts mehr offen`, T(r.danach) === '[0,0,0,0,0,0]', T(r.danach));
      pr(`${w}: zweiter und dritter Abschluss zählen nur Neues`, g(r.zweiter) && r.zweiter.bons === 1 && r.zweiter.spenden === 1 && r.zweiter.wg === 1 && r.zweiter.en === 1 && r.zweiter.tg === 1 && g(r.dritter) && r.dritter.bons === 1, T([r.zweiter, r.dritter]));
      pr(`${w}: jeder Bon steht in genau einem Abschluss`, r.summe[0] === r.summe[1], T(r.summe));
      pr(`${w}: neuer Bon mit wiederverwendeter Nummer zählt`, g(r.vierter) && r.vierter.bons === 1, T(r.vierter));
      if (!minuten) pr('Uhr richtig: es wird nichts zusätzlich vermerkt', T(r.erster.nach) === '{}' && T(r.zweiter.nach) === '{}', T(r.erster.nach));
    }
    pr('Kasse: keine Skriptfehler', !p.js.length, p.js.join(' | ')); await p.context().close();

    for (const ordner of ['pc-manager', 'schulung/pc-manager']) {
      const m = await fenster(); await m.route('**/kassen-verbindungen.json*', (q) => q.fulfill({ contentType: 'application/json', body: T({ kassen: [{ id: 'KASSE-01', name: 'Kasse 1', port: 8571, token: 'test' }] }) })); await m.goto(`${B}${ordner}/index.html`); await m.waitForSelector('#vbAdressen', { state: 'attached' }); await m.waitForTimeout(2000);
      const klick = (art) => m.evaluate(async (art) => {
        let kopiert = null; const zwischen = art === 'geht' ? { writeText: async (t) => { kopiert = t; } } : { writeText: async () => { throw new Error('gesperrt'); } };
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: art === 'fehlt' ? undefined : zwischen }); document.execCommand = () => art === 'fehlt';
        document.querySelectorAll('dialog[open]').forEach((d) => d.close()); try { managerUnlocked = true; } catch (e) { /* */ } document.querySelector('[data-view="verbindung"]').click(); await new Promise((r) => setTimeout(r, 900));
        const k = document.querySelector('#vbAdressen button'); if (!k) return null; k.click(); await new Promise((r) => setTimeout(r, 200));
        return { text: k.textContent, richtig: kopiert === k.previousElementSibling.value, markiert: document.activeElement === k.previousElementSibling };
      }, art);
      const a = await klick('geht'), c = await klick('fehlt'), d = await klick('gesperrt');
      pr(`${ordner}: „Kopieren“ meldet Erfolg und kopiert die Adresse`, a?.text === 'Kopiert ✓' && a.richtig, T(a));
      pr(`${ordner}: ohne Zwischenablage geht es über das markierte Feld`, c?.text === 'Kopiert ✓', T(c));
      pr(`${ordner}: gesperrt – die Adresse ist markiert und der Knopf sagt, was zu tun ist`, d?.text === 'Bitte Strg+C drücken' && d.markiert, T(d));
      pr(`${ordner}: keine Skriptfehler`, !m.js.length, m.js.join(' | ')); await m.context().close();
    }
  } catch (e) { pr('Ablauf ohne Abbruch', false, String((e && e.stack) || e).slice(0, 500)); }
  finally { await b.close(); server.close(); }
  console.log(`\n${n - f}/${n} bestanden${f ? `, ${f} FEHLER` : ''}`); process.exit(f ? 1 : 0);
})();
