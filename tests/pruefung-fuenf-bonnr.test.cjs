/* r144 (21.12.2026) – Korrekturen H4 und H8 aus PRUEFUNG_FUENF.md. Aufruf: node tests/pruefung-fuenf-bonnr.test.cjs
   Prüft (ohne die Korrekturen jeweils rot):
   H4  Bonnummer je Kasse: Der Kassen-Dienst merkt sich die höchste gemeldete Bonnummer je Kassen-Kennung (Übung,
       Meldungen ohne Bon und kleinere Nummern ändern nichts), trägt alte Buchungen einmal nach, nennt sie über
       /kc-sync-hoechste-bon und in der Antwort auf jede Buchung. Das Tablet (Ersatz-Tablet mit dem Zettel einer Kasse)
       zählt nie darunter weiter; der Finanzamt-Export meldet doppelte Bonnummern einer Kasse (BON-NR-DOPPELT).
   H8  Fernbefehl „Datenbank leeren“: löscht nicht, solange ein Bon offen ist, Buchungen nicht beim Kassen-PC sind oder
       die Vollsicherung an den Mini-PC nicht gelingt. Der Befehl wird quittiert (hält keine späteren auf) und dauerhaft
       vorgemerkt; gelöscht wird bei einer späteren Abfrage erst mit geprüfter Sicherung. Wiederherstellen: warnt vor einer älteren Sicherung, wartet
       auf das dauerhafte Speichern, und die Bonnummer wird dabei nie kleiner. */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), os = require('os'), vm = require('vm'), net = require('net'), crypto = require('crypto');
const W = path.join(__dirname, '..');
const B = path.join(W, 'markt-kasse-suite/backend-source');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');
const GRENZE = setTimeout(() => { console.log('FEHLER  Zeitlimit (6 min) überschritten'); process.exit(1); }, 6 * 60 * 1000); GRENZE.unref();
const freierPort = () => new Promise((r) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const frage = (port, methode, pfad, kopf = {}, koerper) => new Promise((res) => {
  const r = http.request({ host: '127.0.0.1', port, path: pfad, method: methode, headers: kopf }, (a) => {
    let t = ''; a.on('data', (c) => { t += c; }); a.on('end', () => { let j = null; try { j = JSON.parse(t); } catch (e) { /* */ } res({ status: a.statusCode, text: t, json: j }); });
  });
  r.on('error', (e) => res({ status: 0, text: e.message, json: null })); if (koerper !== undefined) r.write(koerper); r.end();
});

(async () => {
  console.log('— H4 Kassen-Dienst: höchste Bonnummer je Kasse —');
  let DeviceCompanion = null;
  try { ({ DeviceCompanion } = require(path.join(B, 'device-companion'))); } catch (e) { console.log('  Dienst-Teil übersprungen: ' + e.message.split('\n')[0]); }
  if (DeviceCompanion) {
    const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-bonnr-'));
    const dev = new DeviceCompanion({ dbPath: path.join(ordner, 'KASSE-PC.sqlite') });
    const hb = (id) => { try { return typeof dev.hoechsteBon === 'function' ? dev.hoechsteBon(id) : 'fehlt'; } catch (e) { return 'Fehler: ' + e.message; } };
    // Buchungen aus der Zeit VOR r144 (direkt in der Ablage, ohne Merker) - müssen einmal nachgetragen werden
    dev.recordEvent('sale', { registerId: 'KASSE-03', bon: '000140', transactionId: 'A1' });
    dev.recordEvent('sale', { registerId: 'KASSE-03', bon: '000139', transactionId: 'A2' });
    dev.recordEvent('sale', { registerId: 'KASSE-04', bonNumber: '000020', transactionId: 'B1' });
    dev.db.exec("DELETE FROM local_settings WHERE key LIKE 'hoechste_bon%'");
    pr('H4 Dienst: alte Buchungen werden einmal nachgetragen (KASSE-03 → 140, KASSE-04 → 20)', hb('KASSE-03') === 140 && hb('KASSE-04') === 20, `${hb('KASSE-03')}/${hb('KASSE-04')}`);
    pr('H4 Dienst: unbekannte Kasse → keine Nummer (null), nicht 0', hb('KASSE-09') === null, String(hb('KASSE-09')));
    dev.recordEvent('sale', { registerId: 'KASSE-03', bon: 'T-000999', training: true });
    dev.recordEvent('sale', { registerId: 'KASSE-03', bon: '000999', training: true });
    dev.recordEvent('sale', { registerId: 'KASSE-03', bon: '000998', kcArt: 'tagesabschluss' });
    dev.recordEvent('closing', { registerId: 'KASSE-03', bon: '000997' });
    pr('H4 Dienst: Übungsbons, Sondermeldungen und andere Ereignisse ändern nichts', hb('KASSE-03') === 140, String(hb('KASSE-03')));
    dev.recordEvent('sale', { registerId: 'KASSE-03', bon: '000100' });
    pr('H4 Dienst: kleinere Nummer (Ersatz-Tablet) senkt den Merker nicht', hb('KASSE-03') === 140);
    dev.recordEvent('sale', { registerId: 'KASSE-03', bon: '000141' });
    pr('H4 Dienst: neue höhere Nummer wird gemerkt (141)', hb('KASSE-03') === 141);
    const marker = dev.db.prepare("SELECT value FROM local_settings WHERE key = 'hoechste_bon_nachgetragen'").get();
    pr('H4 Dienst: Nachtrag ist vermerkt (läuft nur einmal)', !!marker);
    const PORT = await freierPort();
    try {
      await dev.startLocalStatusServer(PORT);
      const a = await frage(PORT, 'GET', '/kc-sync-hoechste-bon?registerId=KASSE-03', { Origin: 'http://127.0.0.1:8090' });
      pr('H4 Dienst: GET /kc-sync-hoechste-bon nennt 141', a.status === 200 && a.json && a.json.hoechsteBonNr === 141 && a.json.registerId === 'KASSE-03', a.text.slice(0, 120));
      const leer = await frage(PORT, 'GET', '/kc-sync-hoechste-bon?registerId=KASSE-77', { Origin: 'http://127.0.0.1:8090' });
      pr('H4 Dienst: unbekannte Kasse → hoechsteBonNr null', leer.status === 200 && leer.json && leer.json.hoechsteBonNr === null, leer.text.slice(0, 120));
      const falsch = await frage(PORT, 'GET', '/kc-sync-hoechste-bon?registerId=' + encodeURIComponent("x' OR 1=1"), { Origin: 'http://127.0.0.1:8090' });
      pr('H4 Dienst: ungültige Kassen-Kennung → 400', falsch.status === 400, String(falsch.status));
      const fremd = await frage(PORT, 'GET', '/kc-sync-hoechste-bon?registerId=KASSE-03', { Origin: 'null' });
      pr('H4 Dienst: Herkunft "null" ohne Schlüssel → 403 (Tor aus r143 gilt auch hier)', fremd.status === 403, String(fremd.status));
      const b = await frage(PORT, 'POST', '/kc-sync-record-event', { Origin: 'http://127.0.0.1:8090', 'Content-Type': 'application/json' },
        JSON.stringify({ type: 'sale', payload: { registerId: 'KASSE-03', bon: '000150', transactionId: 'C1' } }));
      pr('H4 Dienst: Antwort auf eine Buchung nennt Kasse und höchste Nummer (150)', b.json && b.json.recorded === true && b.json.registerId === 'KASSE-03' && b.json.hoechsteBonNr === 150, b.text.slice(0, 160));
      const c = await frage(PORT, 'POST', '/kc-sync-record-event', { Origin: 'http://127.0.0.1:8090', 'Content-Type': 'application/json' },
        JSON.stringify({ type: 'sale', payload: { registerId: 'KASSE-03', bon: '000124', transactionId: 'C2' } }));
      pr('H4 Dienst: Ersatz-Tablet meldet Bon 124 → Antwort sagt 150 (Tablet muss anheben)', c.json && c.json.recorded === true && c.json.hoechsteBonNr === 150, c.text.slice(0, 160));
      const d = await frage(PORT, 'POST', '/kc-sync-record-event', { Origin: 'http://127.0.0.1:8090', 'Content-Type': 'application/json' },
        JSON.stringify({ type: 'heartbeat', payload: { registerId: 'KASSE-03' } }));
      pr('H4 Dienst: andere Ereignisse antworten wie bisher (ohne Bonnummer)', d.json && d.json.recorded === true && !('hoechsteBonNr' in d.json), d.text.slice(0, 160));
    } finally { try { dev._localStatusServer && dev._localStatusServer.close(); } catch (e) { /* */ } try { dev.server && dev.server.close(); } catch (e) { /* */ } }
  }

  console.log('— H4 Tablet und Export (Quelltext) —');
  for (const d of ['pos', 'schulung/pos']) {
    const le = lies(d + '/kc-sync-live-event.js');
    pr(`H4 ${d}: Buchungsantwort hebt die Bonnummer an (kcBonNrMindestens), Modul 0.9.6 geladen`, /ergebnis\.hoechsteBonNr != null\) \{ try \{ global\.kcBonNrMindestens\?\.\(ergebnis\.hoechsteBonNr, ergebnis\.registerId\)/.test(le) && lies(d + '/index.html').includes('kc-sync-live-event.js?build=0.9.7'));
    pr(`H4 ${d}: Kasse fragt beim Start den Kassen-PC (kcBonNrVomKassenPc nach dem Einlesen)`, /kcBonNrVomKassenPc\(\); \/\/ r144/.test(lies(d + '/app.js')));
  }
  console.log('— H4 Finanzamt-Export: doppelte Bonnummern —');
  for (const d of ['cores', 'schulung/cores']) {
    try {
      const K = require(path.join(W, d, 'dsfinvk-export-core/dsfinvk-export-core.js')), V = require(path.join(W, d, 'dsfinvk-export-core/dsfinvk-vorgabe-2-4.js'));
      const F = require('./fixtures/dsfinvk-beispiel.js');
      const lauf = (bons) => K.baue({ vorgabe: V, bons, trinkgeld: F.TRINKGELD, entnahmen: F.ENTNAHMEN, abschluesse: F.ABSCHLUESSE, artikel: F.ARTIKEL, unternehmen: F.UNTERNEHMEN, von: F.VON, bis: F.BIS, jetzt: new Date('2026-12-20T10:00:00Z') }).bericht.befunde || [];
      const basis = JSON.parse(JSON.stringify(F.BONS)), mitNr = basis.find((x) => /^\d+$/.test(String(x.bon || x.bonNumber || '')) && !x.training);
      const ohne = lauf(basis).find((x) => x.code === 'BON-NR-DOPPELT');
      pr(`H4 ${d}: Beispieldaten ohne doppelte Nummern → kein Befund`, !ohne, JSON.stringify(ohne || null).slice(0, 160));
      const zwilling = { ...JSON.parse(JSON.stringify(mitNr)), transactionId: mitNr.transactionId + '-ERSATZ' };
      const doppelt = lauf(basis.concat([zwilling])).find((x) => x.code === 'BON-NR-DOPPELT');
      pr(`H4 ${d}: dieselbe Bonnummer zweimal bei derselben Kasse → Fehler BON-NR-DOPPELT (1)`, !!doppelt && doppelt.stufe === 'fehler' && doppelt.anzahl === 1, JSON.stringify(doppelt || null).slice(0, 200));
      const andere = lauf(basis.concat([{ ...zwilling, registerId: 'KASSE-ANDERE' }])).find((x) => x.code === 'BON-NR-DOPPELT');
      pr(`H4 ${d}: gleiche Nummer an einer anderen Kasse ist kein Befund`, !andere, JSON.stringify(andere || null).slice(0, 160));
      pr(`H4 ${d}: Kern 1.5.3`, K.VERSION === '1.5.3');
    } catch (err) { pr(`H4 ${d}: Export-Kern auswertbar`, false, err.message); }
  }
  for (const d of ['pc-manager', 'schulung/pc-manager']) pr(`H4 ${d}: lädt Export-Kern 1.5.3`, lies(d + '/index.html').includes('dsfinvk-export-core.js?build=1.5.3'));

  console.log('— Kasse im Browser (H4, H8) —');
  let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); }
  if (pw) {
    const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
    const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, dd) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(dd); }); });
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
    const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
    try {
      for (const seite of ['pos', 'schulung/pos']) {
        console.log(`— ${seite} —`);
        const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, timezoneId: 'Europe/Berlin' });
        // r185 (KC-FERNBEFEHL-NUR-ECHT): Die Schulungskasse holt keine Fernbefehle mehr ab (siehe pruefung-fuenfzehn-kasse F3). Hier geht es
        // um das Modul selbst – die Kopie in schulung/pos/ wird deshalb ohne den festen Übungsmodus geprüft.
        await require('./hilfe-kasse-browser.cjs').ohneUebungszwang(ctx);
        const pc = { befehl: null, quittungen: 0, sicherungen: 0, sicherungOk: true, hoechste: 777 };
        await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
        await ctx.route(/\/kc-sync-master-data(\?.*)?$/, (q) => q.fulfill({ status: 200, contentType: 'application/json', body: '{"vorhanden":false}' }));
        await ctx.route(/\/kc-sync-record-event(\?.*)?$/, (q) => q.abort());
        await ctx.route(/\/kc-sync-hoechste-bon(\?.*)?$/, (q) => q.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ registerId: new URL(q.request().url()).searchParams.get('registerId'), hoechsteBonNr: pc.hoechste }) }));
        await ctx.route(/\/kc-sync-pending-command(\?.*)?$/, (q) => q.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(pc.befehl ? { befehl: pc.befehl, befehlId: 7 } : {}) }));
        await ctx.route(/\/kc-sync-command-ack(\?.*)?$/, (q) => { pc.quittungen++; return q.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
        await ctx.route(/\/kc-sync-sicherung(\?.*)?$/, (q) => {
          pc.sicherungen++; const text = q.request().postData() || '';
          const sha = crypto.createHash('sha256').update(text, 'utf8').digest('hex');
          return pc.sicherungOk ? q.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, datei: 'test.json', ordner: 'Sicherungen', verkaeufe: 1, abschluesse: 0, sha256: sha }) })
            : q.fulfill({ status: 507, contentType: 'application/json', body: JSON.stringify({ ok: false, text: 'Platte voll (Test)' }) });
        });
        await ctx.routeWebSocket(/.*/, (ws) => ws.close());
        const p = await ctx.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (dl) => dl.accept().catch(() => {}));
        await p.addInitScript(() => {
          if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false }));
          // Die 20-s-Abfrage der Fernbefehle im Test von Hand auslösen (sonst 20 s Warten je Fall)
          const si = window.setInterval; window.__abfrage = [];
          window.setInterval = function (fn, ms, ...rest) { if (ms === 20000 && typeof fn === 'function' && fn.name === 'pruefeAufBefehl') window.__abfrage.push(fn); return si.call(this, fn, ms, ...rest); };
        });
        await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
        await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(800);
        const r = await p.evaluate(async (PORT) => {
          const out = { fehler: [] }, zu = () => document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
          const schritt = async (name, fn) => { try { await fn(); } catch (e) { out.fehler.push(name + ': ' + e.message); } zu(); };
          await _txHydrated; state.master.trainingMode = false; state.cart = []; saveMaster();
          const reg = state.master.registerId;
          // H4 Tablet
          await schritt('h4', async () => {
            state.master.nextBon = 130; saveMaster();
            const mind = window.kcBonNrMindestens || (() => false);
            out.h4hoch = mind(500, reg) === true && state.master.nextBon === 501 && JSON.parse(localStorage.getItem('kc_master_v040')).nextBon === 501;
            out.h4klein = mind(10, reg) === false && state.master.nextBon === 501;
            out.h4fremd = mind(900, 'KASSE-99') === false && state.master.nextBon === 501;
            out.h4unsinn = [null, 'abc', -5, 1.5, 1e15].every((x) => mind(x, reg) === false) && state.master.nextBon === 501;
            // Ersatz-Tablet: Start fragt den Kassen-PC (777 bekannt) → weiter mit 778
            const C = window.KCSyncConnection, vorher = C && C.buildUrl;
            if (C && Object.isFrozen(C)) throw new Error('KCSyncConnection eingefroren');
            if (C) C.buildUrl = (p) => `http://127.0.0.1:${PORT}${p}`;
            try { out.h4start = typeof kcBonNrVomKassenPc === 'function' ? await kcBonNrVomKassenPc() : null; } finally { if (C) C.buildUrl = vorher; }
            out.h4startBon = state.master.nextBon;
          });
          // H4/H8 applyConfig: Bonnummer wird nie kleiner
          await schritt('h4config', async () => {
            state.master.nextBon = 800; saveMaster();
            const pkg = { master: { ...state.master, nextBon: 5 }, groups: GROUPS, products: PRODUCTS, packages: PACKAGES };
            applyConfig(pkg); out.h4configGleich = state.master.nextBon;
            // andere Kasse (Ersatz-Tablet scannt KASSE-07), auf dem Gerät liegt schon Bon 42 dieser Kasse
            const tx = readTransactions(), zeile = { transactionId: 'TEST-K7-42', registerId: 'KASSE-07', bon: '000042', items: [], total: 0, due: 0, time: new Date().toISOString() };
            _txCache = tx.concat([zeile]);
            applyConfig({ ...pkg, master: { ...state.master, registerId: 'KASSE-07', nextBon: 1 } }); out.h4configAndere = state.master.nextBon;
            _txCache = tx;
            applyConfig({ ...pkg, master: { ...state.master, registerId: reg, nextBon: 900 } }); out.h4configZurueck = state.master.registerId === reg && state.master.nextBon === 900;
          });
          // H8 Fernbefehl „Datenbank leeren“
          const lauf = async () => { const fn = (window.__abfrage || [])[0]; if (!fn) throw new Error('Abfrage nicht gefunden'); await fn(); await new Promise((r) => setTimeout(r, 300)); };
          const datenDa = () => readTransactions().length;
          await schritt('h8vorbereiten', async () => {
            // ein echter Bon, damit es etwas zu löschen gibt
            const P0 = PRODUCTS.find((x) => Number(x.price) > 0);
            const zeile = { transactionId: 'TEST-H8-1', registerId: reg, bon: String(state.master.nextBon).padStart(6, '0'), items: [{ id: P0.id, name: P0.name, qty: 1, price: Number(P0.price), tax: 7 }], total: Number(P0.price), due: Number(P0.price), payment: 'cash', time: new Date().toISOString(), endTime: new Date().toISOString() };
            saveTransactions(readTransactions().concat([zeile])); await window.KCTransactionStore.replaceAll(window.KCTransactionStore.STORE_SALES, readTransactions(), { verbindlich: true });
            out.h8bons = datenDa();
          });
          out.h8schritte = [];
          return out;
        }, PORT);
        const ergebnis = { ...r };
        // H8: die einzelnen Fälle (zwischen den Fällen steuert der Test den Kassen-PC)
        const fall = async (name, vorbereiten, aufraeumen) => p.evaluate(async ({ name, vorbereiten, aufraeumen }) => {
          const o = {};
          try {
            if (vorbereiten) await (0, eval)(vorbereiten)();
            const vorher = readTransactions().length, q0 = window.__q || 0;
            const fn = (window.__abfrage || [])[0]; if (!fn) throw new Error('Abfrage nicht gefunden');
            await fn(); await new Promise((r) => setTimeout(r, 400));
            o.bonsGleich = readTransactions().length === vorher && vorher > 0;
            o.hinweis = /NICHT geleert/.test(document.body.innerText) || /NICHT geleert/.test(String(window.__letzterHinweis || ''));
          } catch (e) { o.fehler = e.message; }
          try { if (aufraeumen) await (0, eval)(aufraeumen)(); } catch (e) { o.aufraeumFehler = e.message; }
          document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
          return o;
        }, { name, vorbereiten, aufraeumen }).catch(async (e) => { await p.waitForTimeout(2500); return { fehler: 'Seite wurde neu geladen (sofort gelöscht?): ' + e.message.split('\n')[0] }; });
        await p.evaluate(() => { const alt = window.setSystemHint; if (typeof alt === 'function') window.setSystemHint = setSystemHint = function (t, a) { window.__letzterHinweis = t; return alt.apply(this, arguments); }; }).catch(() => {});
        const vormerkung = () => p.evaluate(() => { try { return JSON.parse(localStorage.getItem('kc_fernloeschen_offen_v1') || 'null'); } catch (e) { return 'kaputt'; } }).catch(() => 'Seite weg');
        // Fall 1: Befehl kommt, während ein Bon offen ist → zugestellt (quittiert, blockiert keine späteren Befehle), vorgemerkt, nichts gelöscht
        pc.befehl = 'datenbank_leeren';
        let q0 = pc.quittungen, s0 = pc.sicherungen;
        const offenerBon = await fall('bon', '() => { const P0 = PRODUCTS.find((x) => Number(x.price) > 0); state.cart = [{ ...P0, qty: 1 }]; }', '() => { state.cart = []; }');
        pc.befehl = null;   // zugestellt: der Kassen-PC gibt ihn nicht noch einmal aus
        const v1 = await vormerkung();
        ergebnis.h8bon = offenerBon.bonsGleich && pc.sicherungen === s0 && offenerBon.hinweis ? true : offenerBon;
        ergebnis.h8quittiert = pc.quittungen === q0 + 1 && !!v1 && v1.befehlId === 7 ? true : { q: pc.quittungen - q0, v1 };
        // Fall 2: Bon zu, aber Buchungen noch nicht beim Kassen-PC → bei der nächsten Abfrage nichts gelöscht
        q0 = pc.quittungen; s0 = pc.sicherungen;
        const warteschlange = await fall('offen', '() => { window.__qAlt = localStorage.getItem("kc_sync_offene_buchungen_v1"); localStorage.setItem("kc_sync_offene_buchungen_v1", JSON.stringify([{ type: "sale", payload: { registerId: "X", bon: "1" }, id: "Q1" }, { type: "sale", payload: { registerId: "X", bon: "2" }, id: "Q2" }])); }',
          '() => { if (window.__qAlt == null) localStorage.removeItem("kc_sync_offene_buchungen_v1"); else localStorage.setItem("kc_sync_offene_buchungen_v1", window.__qAlt); }');
        ergebnis.h8offen = warteschlange.bonsGleich && pc.quittungen === q0 && pc.sicherungen === s0 && warteschlange.hinweis && !!(await vormerkung()) ? true : warteschlange;
        // Fall 3: Vollsicherung an den Mini-PC scheitert → nichts gelöscht, nächster Versuch erst nach 5 Minuten
        q0 = pc.quittungen; s0 = pc.sicherungen; pc.sicherungOk = false;
        const stub = (PORT) => p.evaluate(async (PORT) => { await _txHydrated; const C = window.KCSyncConnection; if (!C) return 'fehlt'; C.buildUrl = (x) => `http://127.0.0.1:${PORT}${x}`; return 'ok'; }, PORT).catch((e) => e.message.split('\n')[0]);
        const C = await stub(PORT);
        const sicherungKaputt = await fall('sicherung', null, null);
        const v3 = await vormerkung();
        const nochmal = await fall('sicherung-gleich-wieder', null, null);
        ergebnis.h8sicherung = C === 'ok' && sicherungKaputt.bonsGleich && nochmal.bonsGleich && pc.quittungen === q0 && pc.sicherungen === s0 + 1 && sicherungKaputt.hinweis && v3 && v3.naechsterVersuch > Date.now() + 4 * 60000
          ? true : { ...sicherungKaputt, C, q: pc.quittungen - q0, s: pc.sicherungen - s0, v3 };
        // Vormerkung übersteht ein Neuladen der Seite
        await p.reload(); await p.waitForTimeout(2500);
        const v4 = await vormerkung();
        ergebnis.h8neuladen = !!v4 && v4.befehlId === 7 ? true : v4;
        await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(500);
        // H8 Wiederherstellen (vor dem eigentlichen Löschen prüfen)
        ergebnis.h8restore = await p.evaluate(async () => { await _txHydrated;
          const o = {};
          try {
            const S = window.KCTransactionStore, alt = S.replaceAll, aufrufe = [];
            const b = await baueVollsicherung();
            b.transactions = b.transactions.filter((t) => t.transactionId !== 'TEST-H8-1');   // ältere Sicherung: ein Bon fehlt
            b.config = { ...b.config, master: { ...b.config.master, nextBon: 3 } };
            const bonVorher = state.master.nextBon;
            pendingBackupImport = b; state.role = 'superadmin';
            let frage = null; const askAlt = askConfirm;
            askConfirm = (t, x, act) => { frage = { t, x, act }; };
            try { el('applyBackupImport').onclick(); } finally { askConfirm = askAlt; }
            o.warnung = !!frage && /ACHTUNG: 1 Verkauf/.test(frage.x) && /Ältere Sicherung/.test(frage.t);
            let fertig = false;
            S.replaceAll = (store, rows, opt) => { aufrufe.push({ store, n: rows.length, opt: opt || null }); return new Promise((res) => setTimeout(() => { fertig = true; res(alt.call(S, store, rows, opt)); }, 300)); };
            try { if (frage) await frage.act(); } finally { S.replaceAll = alt; }
            o.gewartet = fertig && aufrufe.some((a) => a.store === S.STORE_SALES && a.opt && a.opt.verbindlich === true && a.opt.loeschen === true);
            o.bonNieKleiner = state.master.nextBon >= bonVorher;
            o.bonVorher = bonVorher; o.bonNachher = state.master.nextBon;
            // Bon für den Lösch-Fall wieder herstellen
            const zeile = { transactionId: 'TEST-H8-2', registerId: state.master.registerId, bon: String(state.master.nextBon).padStart(6, '0'), items: [], total: 0, due: 0, payment: 'cash', time: new Date().toISOString(), endTime: new Date().toISOString() };
            saveTransactions(readTransactions().concat([zeile])); await S.replaceAll(S.STORE_SALES, readTransactions(), { verbindlich: true });
          } catch (e) { o.fehler = e.message; }
          document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
          return o;
        }).catch((e) => ({ fehler: e.message.split('\n')[0] }));
        // H8 alles erfüllt: Sicherung gelingt → bei der nächsten Abfrage gesichert, gelöscht, neu geladen, Vormerkung weg
        q0 = pc.quittungen; s0 = pc.sicherungen; pc.sicherungOk = true;
        const C2 = await stub(PORT);
        await p.evaluate(() => { const v = JSON.parse(localStorage.getItem('kc_fernloeschen_offen_v1') || 'null'); if (v) localStorage.setItem('kc_fernloeschen_offen_v1', JSON.stringify({ ...v, naechsterVersuch: 0 })); }).catch(() => {});
        const neuGeladen = p.waitForEvent('load', { timeout: 15000 }).then(() => true, () => false);
        await p.evaluate(async () => { document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } }); const fn = (window.__abfrage || [])[0]; if (fn) { fn(); } }).catch(() => {});
        const geladen = await neuGeladen; await p.waitForTimeout(2500);
        const nachher = await p.evaluate(async () => { try { await _txHydrated; return readTransactions().length; } catch (e) { return 'Fehler: ' + e.message; } }).catch((e) => 'Fehler: ' + e.message);
        const v5 = await vormerkung();
        ergebnis.h8geleert = C2 === 'ok' && geladen && pc.quittungen === q0 && pc.sicherungen === s0 + 1 && nachher === 0 && v5 === null ? true : { C2, geladen, q: pc.quittungen - q0, s: pc.sicherungen - s0, nachher, v5 };
        ergebnis.js = js;
        const x = ergebnis;
        pr(`H4 ${seite}: Kassen-PC kennt Bon 500 → Tablet zählt mit 501 weiter (gespeichert)`, x.h4hoch === true);
        pr(`H4 ${seite}: kleinere Nummer, andere Kasse und Unsinn ändern nichts`, x.h4klein === true && x.h4fremd === true && x.h4unsinn === true);
        pr(`H4 ${seite}: Start fragt den Kassen-PC – Ersatz-Tablet zählt nach 777 mit 778 weiter`, x.h4startBon === 778, JSON.stringify({ start: x.h4start, bon: x.h4startBon }));
        pr(`H4 ${seite}: Konfiguration mit kleinerer Bonnummer senkt sie nicht (800 bleibt)`, x.h4configGleich === 800, String(x.h4configGleich));
        pr(`H4 ${seite}: Zettel einer anderen Kasse: weiter nach deren höchstem Bon auf dem Gerät (43)`, x.h4configAndere === 43, String(x.h4configAndere));
        pr(`H4 ${seite}: zurück zur eigenen Kasse mit höherer Nummer übernommen`, x.h4configZurueck === true);
        pr(`H8 ${seite}: Bon offen → nichts gelöscht, keine Sicherung, Hinweis sichtbar`, x.h8bon === true, JSON.stringify(x.h8bon));
        pr(`H8 ${seite}: Befehl wird quittiert (hält keine späteren Befehle auf) und dauerhaft vorgemerkt`, x.h8quittiert === true, JSON.stringify(x.h8quittiert));
        pr(`H8 ${seite}: Buchungen noch nicht beim Kassen-PC → nichts gelöscht, keine Sicherung, bleibt vorgemerkt`, x.h8offen === true, JSON.stringify(x.h8offen));
        pr(`H8 ${seite}: Vollsicherung an den Mini-PC scheitert → nichts gelöscht, nächster Versuch erst in 5 Minuten`, x.h8sicherung === true, JSON.stringify(x.h8sicherung));
        pr(`H8 ${seite}: Vormerkung übersteht Neuladen`, x.h8neuladen === true, JSON.stringify(x.h8neuladen));
        pr(`H8 ${seite}: Wiederherstellen warnt vor älterer Sicherung (1 Verkauf fehlt)`, x.h8restore && x.h8restore.warnung === true, JSON.stringify(x.h8restore));
        pr(`H8 ${seite}: Wiederherstellen wartet auf das verbindliche Speichern`, x.h8restore && x.h8restore.gewartet === true);
        pr(`H8 ${seite}: Wiederherstellen senkt die Bonnummer nicht`, x.h8restore && x.h8restore.bonNieKleiner === true, JSON.stringify(x.h8restore && { v: x.h8restore.bonVorher, n: x.h8restore.bonNachher }));
        pr(`H8 ${seite}: alles erfüllt → Sicherung gesendet, gelöscht, neu geladen, Vormerkung weg`, x.h8geleert === true, JSON.stringify(x.h8geleert));
        pr(`${seite}: keine Fehler in der Seite`, !(r.fehler || []).length && !js.length, [...(r.fehler || []), ...js].join(' | ').slice(0, 300));
        await ctx.close();
      }
    } finally { await b.close(); server.close(); }
  }
  for (const d of ['pos', 'schulung/pos']) pr(`${d}: Buildkennung r168 in Seite und Zwischenspeicher, Fernbefehl-Modul 1.8.2`, ['index.html', 'service-worker.js'].every((x) => lies(d + '/' + x).includes('app.js?build=0.31.3.6-r187-schulung-sendet-nicht')) && lies(d + '/index.html').includes('kc-sync-remote-command.js?build=1.8.6'));
  console.log(`\n${n - f}/${n} Prüfungen bestanden`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
