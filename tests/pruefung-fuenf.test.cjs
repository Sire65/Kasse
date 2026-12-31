/* r143 (21.12.2026) – Korrekturen aus PRUEFUNG_FUENF.md. Aufruf: node tests/pruefung-fuenf.test.cjs
   Prüft (ohne die Korrekturen jeweils rot):
   H1  Kassen-Dienst 47391: Herkunft "null" und fremde Seiten abgelehnt (Token, Datenschlüssel, Buchung, Quittung,
       Gutscheinnummer), text/plain-POST abgelehnt, Bild-Aufruf ohne Origin abgelehnt; Kasse am PC, Tablet mit
       Schlüssel und Aufrufe ohne Browser unverändert
   H2  Manager-Dienst 47392 /zentral/*: "null" abgelehnt, Schreiben nur mit X-KC-Aktion; PC-Manager schickt den Kopf
   H3  Reklamation: scheitert das verbindliche Speichern, bleibt kein Phantom-Bon im Zwischenspeicher, Bonnummer steht;
       gesperrtes Zweitfenster zahlt nicht aus
   H5  Übungsbuchung „Auf Konto“: nicht im offenen Betrag, nicht in der Sammelrechnung
   H6  Finanzamt-Export: Demodaten (Bons, Abschlüsse, Trinkgeld, Entnahmen) fliegen vor dem Kern heraus, Zahl sichtbar
   M1  geparkter echter Bon lässt sich im Training nicht holen (und umgekehrt)
   M2  Holen bei vollem Speicher: Bon bleibt geparkt, Warenkorb unverändert
   M8  Service-Worker-Wechsel lädt nicht sofort neu, sondern über KCProgrammVersion in der Ruhepause */
'use strict';
const { ohneUebungszwang } = require('./hilfe-kasse-browser.cjs');   // r167: Schulungskasse bucht sonst nur Übungsbons
const fs = require('fs'), path = require('path'), http = require('http'), os = require('os'), vm = require('vm'), net = require('net');
const W = path.join(__dirname, '..');
const B = path.join(W, 'markt-kasse-suite/backend-source');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');
const GRENZE = setTimeout(() => { console.log('FEHLER  Zeitlimit (6 min) überschritten'); process.exit(1); }, 6 * 60 * 1000); GRENZE.unref();
const freierPort = () => new Promise((r) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const frage = (port, methode, pfad, kopf = {}, koerper) => new Promise((res) => {
  const r = http.request({ host: '127.0.0.1', port, path: pfad, method: methode, headers: kopf }, (a) => {
    let t = ''; a.on('data', (c) => { t += c; }); a.on('end', () => res({ status: a.statusCode, acao: a.headers['access-control-allow-origin'], text: t }));
  });
  r.on('error', (e) => res({ status: 0, text: e.message })); if (koerper !== undefined) r.write(koerper); r.end();
});

(async () => {
  const H = require(path.join(B, 'manager-companion/herkunft.js'));
  console.log('— H1 Kassen-Dienst 47391 —');
  {
    const req = (adresse, kopf = {}, methode = 'GET') => ({ method: methode, headers: kopf, socket: { remoteAddress: adresse } });
    const T = (r, o) => (typeof H.kassenTor === 'function' ? H.kassenTor(r, o || {}) : { ok: 'fehlt', freigabe: 'fehlt' }); // alter Stand: kein Tor
    pr('H1 Tor: Loopback, Herkunft "null", ohne Schlüssel → 403', T(req('127.0.0.1', { origin: 'null' })).ok === false);
    pr('H1 Tor: Loopback, fremde Webseite, ohne Schlüssel → 403', T(req('127.0.0.1', { origin: 'https://boese.example' })).ok === false);
    pr('H1 Tor: Loopback, Bild-Aufruf ohne Origin (no-cors) → 403', T(req('127.0.0.1', { 'sec-fetch-mode': 'no-cors', 'sec-fetch-site': 'cross-site' })).ok === false);
    pr('H1 Tor: Loopback, Link einer fremden Seite (navigate, cross-site) → 403', T(req('127.0.0.1', { 'sec-fetch-mode': 'navigate', 'sec-fetch-site': 'cross-site' })).ok === false);
    pr('H1 Tor: Loopback, eingetippte Adresse (navigate, none) → erlaubt', T(req('127.0.0.1', { 'sec-fetch-mode': 'navigate', 'sec-fetch-site': 'none' })).ok === true);
    pr('H1 Tor: Loopback ohne Browser (Starter, Stand-Brücke) → erlaubt', T(req('127.0.0.1')).ok === true);
    pr('H1 Tor: Kasse am PC (http://127.0.0.1:8090) liest → erlaubt mit Freigabe', (() => { const t = T(req('127.0.0.1', { origin: 'http://127.0.0.1:8090' })); return t.ok && t.freigabe; })());
    pr('H1 Tor: Kasse am PC über eigene WLAN-Adresse → erlaubt', T(req('127.0.0.1', { origin: 'http://192.168.1.5:8090' }), { eigeneHosts: ['192.168.1.5'] }).ok === true);
    pr('H1 Tor: fremde Adresse im Stand-Netz ohne Schlüssel → 403', T(req('127.0.0.1', { origin: 'http://192.168.1.77:8090' }), { eigeneHosts: ['192.168.1.5'] }).ok === false);
    pr('H1 Tor: Kasse am PC schreibt text/plain → 415', (() => { const t = T(req('127.0.0.1', { origin: 'http://127.0.0.1:8090', 'content-type': 'text/plain' }, 'POST')); return !t.ok && t.status === 415; })());
    pr('H1 Tor: Kasse am PC schreibt JSON → erlaubt', T(req('127.0.0.1', { origin: 'http://127.0.0.1:8090', 'content-type': 'application/json' }, 'POST')).ok === true);
    pr('H1 Tor: Tablet im Netz mit Schlüssel, beliebige Herkunft → erlaubt mit Freigabe (unverändert)', (() => { const t = T(req('192.168.1.20', { origin: 'http://192.168.1.5:8080' }), { schluesselOk: true }); return t.ok && t.freigabe; })());
    pr('H1 Tor: Netz ohne Schlüssel → 403', T(req('192.168.1.20', { origin: 'http://192.168.1.5:8080' })).ok === false);

    let DeviceCompanion = null;
    try { ({ DeviceCompanion } = require(path.join(B, 'device-companion'))); } catch (e) { console.log('  Dienst-Teil übersprungen: ' + e.message.split('\n')[0]); }
    if (DeviceCompanion) {
      const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-fuenf-'));
      const dev = new DeviceCompanion({ dbPath: path.join(ordner, 'KASSE-01.sqlite') });
      const PORT = await freierPort();
      try {
        await dev.startLocalStatusServer(PORT);
        for (const [m, pfad, k] of [['GET', '/kc-sync-my-connection-info'], ['GET', '/kc-sync-datenschluessel'], ['GET', '/kc-sync-master-data'], ['GET', '/kc-sync-voucher-number'],
          ['POST', '/kc-sync-command-ack', '{"befehlId":1}'], ['POST', '/kc-sync-record-event', '{"type":"x","payload":{}}']]) {
          for (const o of ['null', 'https://boese.example']) {
            const a = await frage(PORT, m, pfad, { Origin: o, ...(k ? { 'Content-Type': 'text/plain' } : {}) }, k);
            pr(`H1 Dienst: ${o} ${m} ${pfad} → 403 ohne Freigabe`, a.status === 403 && a.acao === undefined && !/token/.test(a.text.replace('kasse_token_required', '')), JSON.stringify(a).slice(0, 140));
          }
        }
        const bild = await frage(PORT, 'GET', '/kc-sync-voucher-number', { 'Sec-Fetch-Mode': 'no-cors', 'Sec-Fetch-Site': 'cross-site', 'Sec-Fetch-Dest': 'image' });
        pr('H1 Dienst: <img src> einer fremden Seite verbraucht keine Gutscheinnummer (403)', bild.status === 403, JSON.stringify(bild).slice(0, 120));
        const plain = await frage(PORT, 'POST', '/kc-sync-record-event', { Origin: 'http://127.0.0.1:8090', 'Content-Type': 'text/plain' }, '{"type":"x","payload":{}}');
        pr('H1 Dienst: text/plain-POST auch von einer Seite dieses PCs → 415', plain.status === 415, JSON.stringify(plain).slice(0, 120));
        const amPc = await frage(PORT, 'GET', '/kc-sync-my-connection-info', { Origin: 'http://127.0.0.1:8090' });
        pr('H1 Dienst: Verbindungsinfo für die Seite am PC (127.0.0.1:8090) mit Freigabe', amPc.status === 200 && amPc.acao === 'http://127.0.0.1:8090' && /"token"/.test(amPc.text), JSON.stringify(amPc).slice(0, 120));
        const ohne = await frage(PORT, 'GET', '/kc-sync-status');
        pr('H1 Dienst: Aufruf ohne Browser (Starter) unverändert', ohne.status === 200 && ohne.acao === undefined);
        const vorab = await frage(PORT, 'OPTIONS', '/kc-sync-record-event', { Origin: 'null', 'Access-Control-Request-Method': 'POST' });
        pr('H1 Dienst: Vorabfrage von "null" bekommt keine Freigabe', vorab.acao === undefined);
        const vorabPc = await frage(PORT, 'OPTIONS', '/kc-sync-record-event', { Origin: 'http://localhost:8090', 'Access-Control-Request-Method': 'POST' });
        pr('H1 Dienst: Vorabfrage der Kasse am PC bekommt die Freigabe', vorabPc.status === 204 && vorabPc.acao === 'http://localhost:8090');
        const token = JSON.parse(amPc.text || '{}').token;
        const mitT = await frage(PORT, 'GET', '/kc-sync-status?token=' + encodeURIComponent(token || ''), { Origin: 'http://kasse-tablet.test' });
        pr('H1 Dienst: mit gültigem Schlüssel weiter erreichbar (Tablet-Weg)', mitT.status === 200, JSON.stringify(mitT).slice(0, 100));
      } finally { try { dev._statusServer && dev._statusServer.close(); } catch (e) { /* */ } try { dev.db && dev.db.close && dev.db.close(); } catch (e) { /* */ } }
    }
    for (const d of ['pos', 'schulung/pos']) pr(`H1 ${d}: „Sitzung freigeben“ schreibt als JSON`, /fetch\(releaseUrl, \{ method: 'POST', headers: \{ 'Content-Type': 'application\/json' \}/.test(lies(d + '/kc-sync-status-leds.js')));
  }

  console.log('— H2 Manager-Dienst /zentral/* —');
  {
    let MC = null; try { ({ ManagerCompanion: MC } = require(path.join(B, 'manager-companion/index.js'))); } catch (e) { console.log('  Dienst-Teil übersprungen: ' + e.message.split('\n')[0]); }
    pr('H2 Tor: /zentral/ ist keine Ausnahme mehr', H.tor({ method: 'GET', headers: { origin: 'null' }, socket: { remoteAddress: '127.0.0.1' } }, '/zentral/personen').ok === false);
    if (MC) {
      const PORT = await freierPort(); const dienst = new MC({ dbPath: ':memory:' }); await dienst._setupLiveMonitor(PORT);
      const nullP = await frage(PORT, 'GET', '/zentral/personen', { Origin: 'null' });
      pr('H2 Dienst: Herkunft "null" liest die Personenliste nicht (403)', nullP.status === 403 && nullP.acao === undefined, JSON.stringify(nullP).slice(0, 120));
      const nullS = await frage(PORT, 'POST', '/zentral/zeiten', { Origin: 'null', 'Content-Type': 'application/json' }, '{}');
      pr('H2 Dienst: Herkunft "null" schreibt keine Arbeitszeiten (403)', nullS.status === 403, JSON.stringify(nullS).slice(0, 120));
      const ohneKopf = await frage(PORT, 'POST', '/zentral/pseudonyme', { Origin: 'http://127.0.0.1:8090', 'Content-Type': 'application/json' }, '{}');
      pr('H2 Dienst: Seite am PC ohne X-KC-Aktion → 403', ohneKopf.status === 403 && /kopf_fehlt/.test(ohneKopf.text), JSON.stringify(ohneKopf).slice(0, 120));
      const mitKopf = await frage(PORT, 'POST', '/zentral/pseudonyme', { Origin: 'http://127.0.0.1:8090', 'Content-Type': 'application/json', 'X-KC-Aktion': '1' }, '{"pseudonyme":{}}');
      pr('H2 Dienst: Seite am PC mit X-KC-Aktion kommt durch (kein 403)', mitKopf.status !== 403 && mitKopf.acao === 'http://127.0.0.1:8090', JSON.stringify(mitKopf).slice(0, 120));
      const vor = await frage(PORT, 'OPTIONS', '/zentral/zeiten', { Origin: 'http://127.0.0.1:8090', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,x-kc-aktion' });
      pr('H2 Dienst: Vorabfrage erlaubt X-KC-Aktion', vor.status === 204 && vor.acao === 'http://127.0.0.1:8090');
      try { dienst._liveMonitorServer && dienst._liveMonitorServer.close(); } catch (e) { /* */ }
    }
    for (const d of ['pc-manager', 'schulung/pc-manager']) {
      const z = lies(d + '/kc-zentral.js');
      pr(`H2 ${d}: alle drei POSTs an /zentral/ mit X-KC-Aktion, Modul 0.1.1 geladen`, (z.match(/'X-KC-Aktion': '1'/g) || []).length === 3 && lies(d + '/index.html').includes('kc-zentral.js?build=0.1.1'));
    }
  }

  console.log('— H6 Finanzamt-Export ohne Demodaten —');
  for (const d of ['pc-manager', 'schulung/pc-manager']) {
    const kontext = { console, Map, Set, Math, Number, String, Object, Array, JSON, Date, AbortSignal, URLSearchParams, setTimeout };
    kontext.window = kontext; kontext.globalThis = kontext; kontext.location = { pathname: '/pc-manager/index.html' };
    kontext.document = { getElementById: () => null, addEventListener: () => {}, querySelector: () => null };
    let gefangen = null;
    kontext.KCDsfinvkExportCore = { VERSION: 'x', baue: (e) => { gefangen = e; return { bericht: { status: 'leer', befunde: [], abschluesse: [], zahlen: {} }, dateien: {} }; } };
    kontext.KCDsfinvkVorgabe = {};
    vm.createContext(kontext);
    const echt = { transactionId: 'E1', items: [], registerId: 'KASSE-01' }, demo = { transactionId: 'D1', items: [], registerId: 'KASSE-01', demo: true, source: 'demodaten' };
    vm.runInContext('var sales = ' + JSON.stringify([echt, demo]) + '; var closings = ' + JSON.stringify([{ closingId: 'Z1', registerId: 'KASSE-01' }, { closingId: 'ZD', registerId: 'KASSE-01', demo: true }])
      + '; var articles = []; var settings = {}; var managerTips = ' + JSON.stringify([{ id: 'T1', amount: 1 }, { id: 'TD', amount: 1, demo: true }]) + '; var cashWithdrawals = ' + JSON.stringify([{ withdrawalId: 'W1', amount: 1 }, { withdrawalId: 'WD', amount: 1, source: 'demodaten' }]) + ';', kontext);
    const quelle = lies(d + '/kc-dsfinvk-export.js');
    // eingabe() und managerDaten() sind intern - der Test greift über einen kleinen Zusatz am Ende der IIFE darauf zu.
    const offen = quelle.replace(/\}\)\(typeof window !== 'undefined' \? window : globalThis\);\s*$|\}\)\(window\);\s*$|\}\)\(this\);\s*$/, (m) => 'global.__eingabe = eingabe; global.__managerDaten = managerDaten;\n' + m);
    try {
      vm.runInContext(offen, kontext);
      const e = kontext.__eingabe(kontext.__managerDaten(), null, '2026-01-01', '2026-12-31');
      pr(`H6 ${d}: Demo-Bon, -Abschluss, -Trinkgeld, -Entnahme nicht im Export`, e.bons.length === 1 && e.bons[0].transactionId === 'E1' && e.abschluesse.length === 1 && e.trinkgeld.length === 1 && e.entnahmen.length === 1, JSON.stringify({ b: e.bons.length, a: e.abschluesse.length, t: e.trinkgeld.length, w: e.entnahmen.length }));
      pr(`H6 ${d}: Zahl der weggelassenen Demodaten steht in der Datenquelle (Prüfbericht)`, /4 Demodatensatz/.test(e.quelle), e.quelle);
      const d2 = kontext.__eingabe(kontext.__managerDaten(), { bons: [demo, echt], trinkgeld: [], entnahmen: [], tse: null }, '2026-01-01', '2026-12-31');
      pr(`H6 ${d}: auch Demo-Bons aus dem Manager-Dienst fliegen heraus`, d2.bons.every((x) => !x.demo));
    } catch (err) { pr(`H6 ${d}: Export-Adapter auswertbar`, false, err.message); }
    pr(`H6 ${d}: Modul 1.2.1 oder neuer geladen`, /const VERSION = '1\.(?:2\.[1-9]|[3-9]\.\d)'/.test(quelle) && /kc-dsfinvk-export\.js\?build=1\.(?:2\.[1-9]|[3-9]\.\d)/.test(lies(d + '/index.html')));
  }

  console.log('— M8 Neuladen nach Update —');
  for (const d of ['pos', 'schulung/pos']) {
    const app = lies(d + '/app.js'), i = app.indexOf('navigator.serviceWorker.addEventListener("controllerchange"'), stueck = app.slice(i, i + 1200);
    pr(`M8 ${d}: controllerchange lädt nicht sofort neu, sondern über KCProgrammVersion bzw. erst bei leerem Warenkorb`,
      i > 0 && stueck.includes('KCProgrammVersion.neuLadenAnfordern()') && stueck.includes('if(!state.cart.length&&!document.querySelector("dialog[open]"))window.location.reload()') && !/kcSwReloadDone=true;\s*window\.location\.reload\(\);/.test(stueck));
  }
  pr('M8 pos: KCProgrammVersion lädt erst in der Ruhepause (Bon leer)', /function ruhig\(\) \{ return bonLeer\(\)/.test(lies('pos/kc-programm-version.js')) && /if \(\(!neu && !angefordert\) \|\| laeuft \|\| !ruhig\(\)\) return;/.test(lies('pos/kc-programm-version.js')));

  console.log('— Kasse im Browser (H3, H5, M1, M2) —');
  let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); }
  if (pw) {
    const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
    const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, dd) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(dd); }); });
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
    const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
    try {
      for (const seite of ['pos', 'schulung/pos']) {
        console.log(`— ${seite} —`);
        const ctx = await ohneUebungszwang(b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, timezoneId: 'Europe/Berlin' }));
        await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
        await ctx.route(/\/kc-sync-master-data(\?.*)?$/, (q) => q.fulfill({ status: 200, contentType: 'application/json', body: '{"vorhanden":false}' }));
        await ctx.route(/\/kc-sync-pending-command(\?.*)?$/, (q) => q.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
        await ctx.routeWebSocket(/.*/, (ws) => ws.close());
        const p = await ctx.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (dl) => dl.accept().catch(() => {}));
        await p.addInitScript(() => {
          const orig = Storage.prototype.setItem;
          Storage.prototype.setItem = function (k, v) { if ((window.__voll || []).includes(k)) throw new DOMException('Speicher voll (Test)', 'QuotaExceededError'); return orig.call(this, k, v); };
          if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false }));
        });
        await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
        await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(800);
        const r = await p.evaluate(async () => {
          const out = { fehler: [] }, zu = () => document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
          const schritt = async (name, fn) => { try { await fn(); } catch (e) { out.fehler.push(name + ': ' + e.message); } zu(); };
          state.master.trainingMode = false; saveMaster();
          const P0 = PRODUCTS.find((x) => Number(x.price) > 0);
          // H3 Reklamation, verbindliches Speichern scheitert
          await schritt('h3', async () => {
            await _txHydrated;
            const vorher = readTransactions().length, bonVorher = state.master.nextBon;
            complaintArticles = new Map([[P0.id, 1]]); complaintReason = 'Test';
            const S = window.KCTransactionStore, alt = S.replaceAll; S.replaceAll = () => Promise.reject(new Error('IDB voll (Test)'));
            let geworfen = false; try { await recordComplaintRefund(Number(P0.price)); } catch (e) { geworfen = true; } finally { S.replaceAll = alt; }
            out.h3 = { geworfen, phantom: readTransactions().length - vorher, bonGleich: state.master.nextBon === bonVorher };
            // danach normal: Bon kommt genau einmal dazu
            complaintArticles = new Map([[P0.id, 1]]); complaintReason = 'Test';
            const rec = await recordComplaintRefund(Number(P0.price));
            out.h3danach = readTransactions().filter((t) => t.transactionId === rec.transactionId).length === 1 && readTransactions().length === vorher + 1;
            // gesperrtes Zweitfenster
            const F = window.KCKasseFenster; window.KCKasseFenster = { ...(F || {}), gesperrt: () => true }; // Original ist eingefroren
            complaintArticles = new Map([[P0.id, 1]]); complaintReason = 'Test';
            let sperre = false; const n0 = readTransactions().length; try { await recordComplaintRefund(Number(P0.price)); } catch (e) { sperre = /anderen Fenster/.test(e.message); } finally { window.KCKasseFenster = F; }
            out.h3sperre = sperre && readTransactions().length === n0;
          });
          // H5 Übungsbuchung auf Konto
          await schritt('h5', async () => {
            const konto = kcAccounts()[0]; if (!konto) throw new Error('kein Konto');
            const ev = kcEvents().filter((e) => e.accountId !== konto.id);
            const tag = new Date().toISOString();
            ev.push({ eventId: 'ECHT-1', accountId: konto.id, amount: 10, status: 'open', date: tag, training: false });
            ev.push({ eventId: 'UEB-1', accountId: konto.id, amount: 99, status: 'open', date: tag, training: true });
            kcWrite(KC_ACCOUNT_EVENTS_KEY, ev);
            out.h5offen = kcAccountOpenAmount(konto.id);
            const sel = el('invoiceAccount'); if (![...sel.options].some((o) => o.value === konto.id)) { const o = document.createElement('option'); o.value = konto.id; o.textContent = konto.name; sel.appendChild(o); }
            sel.value = konto.id; el('invoiceFrom').value = ''; el('invoiceUntil').value = '';
            kcCreateInvoice();
            const inv = kcInvoices().filter((x) => x.accountId === konto.id).pop() || {};
            out.h5rechnung = { total: inv.total, ids: inv.eventIds, uebung: (kcEvents().find((e) => e.eventId === 'UEB-1') || {}).status };
          });
          // M1 Parken umgeht nicht die Trainings-Sperre
          await schritt('m1', async () => {
            const A = window.KCAufbau; state.cart = []; addConfiguredProduct(P0, null); renderCart();
            A.parken(); const g = A.geparkte(); const id = g[g.length - 1].id;
            out.m1modus = g[g.length - 1].training === false;
            state.master.trainingMode = true;
            out.m1holenTraining = A.holen(id, false); out.m1korbLeer = state.cart.length === 0; out.m1nochGeparkt = A.geparkte().some((x) => x.id === id);
            state.master.trainingMode = false;
            out.m1holenEcht = A.holen(id, false) === true && state.cart.length === 1;
            state.cart = []; renderCart();
            // umgekehrt: Übungsbon im echten Betrieb
            state.master.trainingMode = true; addConfiguredProduct(P0, null); renderCart(); A.parken(); const g2 = A.geparkte(); const id2 = g2[g2.length - 1].id;
            state.master.trainingMode = false; out.m1uebungImEcht = A.holen(id2, false); out.m1korbLeer2 = state.cart.length === 0;
            state.master.trainingMode = true; A.holen(id2, false); state.cart = []; state.master.trainingMode = false; renderCart();
          });
          // M2 Holen bei vollem Speicher
          await schritt('m2', async () => {
            const A = window.KCAufbau; state.cart = []; addConfiguredProduct(P0, null); renderCart(); A.parken();
            const g = A.geparkte(), id = g[g.length - 1].id;
            window.__voll = ['kc.geparkte-bons.v1'];
            const erg = A.holen(id, false);
            window.__voll = [];
            out.m2 = { erg, korbLeer: state.cart.length === 0, nochGeparkt: A.geparkte().some((x) => x.id === id) };
            out.m2danach = A.holen(id, false) === true && !A.geparkte().some((x) => x.id === id) && state.cart.length === 1;
            state.cart = []; renderCart();
          });
          return out;
        });
        pr(`${seite}: keine Ablauffehler`, !r.fehler.length, r.fehler.join(' | '));
        pr(`H3 ${seite}: Speichern scheitert → Fehler, kein Phantom-Bon, Bonnummer steht`, r.h3 && r.h3.geworfen && r.h3.phantom === 0 && r.h3.bonGleich, JSON.stringify(r.h3));
        pr(`H3 ${seite}: danach normal gebucht, genau einmal`, r.h3danach === true);
        pr(`H3 ${seite}: gesperrtes Zweitfenster zahlt nicht aus`, r.h3sperre === true);
        pr(`H5 ${seite}: Übungsbuchung nicht im offenen Betrag`, r.h5offen === 10, String(r.h5offen));
        pr(`H5 ${seite}: Sammelrechnung nur mit der echten Buchung, Übungsbuchung bleibt offen`, r.h5rechnung && r.h5rechnung.total === 10 && JSON.stringify(r.h5rechnung.ids) === '["ECHT-1"]' && r.h5rechnung.uebung === 'open', JSON.stringify(r.h5rechnung));
        pr(`M1 ${seite}: geparkter Bon trägt den Modus`, r.m1modus === true);
        pr(`M1 ${seite}: echter Bon im Training nicht holbar, bleibt geparkt`, r.m1holenTraining === false && r.m1korbLeer && r.m1nochGeparkt, JSON.stringify({ h: r.m1holenTraining, k: r.m1korbLeer, g: r.m1nochGeparkt }));
        pr(`M1 ${seite}: im echten Betrieb wieder holbar`, r.m1holenEcht === true);
        pr(`M1 ${seite}: Übungsbon im echten Betrieb nicht holbar`, r.m1uebungImEcht === false && r.m1korbLeer2);
        pr(`M2 ${seite}: Speicher voll → nicht geholt, Korb leer, Bon weiter geparkt`, r.m2 && r.m2.erg === false && r.m2.korbLeer && r.m2.nochGeparkt, JSON.stringify(r.m2));
        pr(`M2 ${seite}: mit Platz genau einmal geholt`, r.m2danach === true);
        const laerm = js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR|4739|supabase|aborted|IDB voll \(Test\)|Speicher voll \(Test\)/i.test(x));
        pr(`${seite}: keine Skriptfehler`, !laerm.length, laerm.slice(0, 3).join(' | '));
        await ctx.close();
      }
    } finally { await b.close(); server.close(); }
  }
  for (const d of ['pos', 'schulung/pos']) pr(`${d}: Buildkennung r168 in Seite und Zwischenspeicher`, ['index.html', 'service-worker.js'].every((x) => lies(d + '/' + x).includes('app.js?build=0.31.3.6-r206-eine-rabattart')) && lies(d + '/index.html').includes('kc-oberflaechen-anwenden.js?build=0.9.30'));
  console.log(`\n${n - f}/${n} Prüfungen bestanden`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
