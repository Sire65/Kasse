/* r141 (20.12.2026) – Paket F „Sicherheit“ (F2–F9; F1 steht in tests/fernbefehl-herkunft.test.cjs). Aufruf: node tests/sicherheit-f.test.cjs
   Prüft (ohne die Korrekturen jeweils rot):
   F2  KC-KASSE-FERNLOESCHEN-VOLLSTAENDIG  Fern-Löschen nimmt alle Kassendaten mit (alte Bon-Ablagen, Vorführ-Kopie, Konten, TSE, Geld-Übergaben …);
                                           „Gerät verloren“ zusätzlich die Zugänge. Kopplung bleibt beim normalen Löschen.
   F3  KC-FERNBEFEHL-QUITTUNG             Zwei Befehle kurz nacheinander gehen nicht mehr verloren; „zugestellt“ erst nach Quittung der Kasse.
   F4  KC-KASSE-DB-VERSIONSWECHSEL        Die Bon-Datenbank gibt bei einem Versionswechsel nach (kein Hängenbleiben in einem anderen Tab).
   F5  KC-KASSE-STAMMDATEN-MASKIEREN      Gruppenfarbe/-name und Helfergruppen aus den Stammdaten werden nicht als HTML ausgeführt.
   F6  KC-KASSE-MELDEFENSTER              recordReliable merkt vor dem ersten await vor und meldet, ob die Buchung gesichert ist;
                                           TSE-Signaturen gelten erst danach als gemeldet und gehen nicht doppelt hinaus.
   F7  KC-BARGELD-EINMAL / KC-BON-EINMAL  Nachgereichte (doppelt gemeldete) Bons, Trinkgelder und Entnahmen zählen nur einmal;
                                           Nachreichen läuft immer nur in einem Durchgang.
   F8  Versionskonstanten = ?build-Tags (Kasse, Schulung) und version-manifest.json auf dem aktuellen Betriebs-Build.
   F9  Test-Nachbau von Supabase: jede Tabelle mit RLS (AGENTS.md Regel 20). */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), os = require('os'), net = require('net');
const W = path.join(__dirname, '..');
const DIENST = path.join(W, 'markt-kasse-suite', 'backend-source');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const freierPort = () => new Promise((r) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });

// Zeitlimit für den ganzen Lauf: ein hängender Schritt (z. B. blockierte Datenbank im alten Stand) darf nicht ewig warten.
setTimeout(() => { console.log('FEHLER  Zeitlimit (8 Min.) überschritten – ein Schritt hängt'); console.log(`\n${n - f}/${n + 1} Prüfungen bestanden`); process.exit(1); }, 480000).unref();

(async () => {
  console.log('— Quelltext —');
  {
    // F8 Versionskonstanten
    const konst = (d, re) => (lies(d).match(re) || [])[1];
    const tag = (d, datei) => (lies(d).match(new RegExp(datei.replace(/\./g, '\\.') + '\\?build=([^"\'&]+)')) || [])[1];
    for (const ort of ['', 'schulung/']) {
      const html = ort + 'pos/index.html';
      const faelle = [
        ['shared/kc-artikelnummern-core.js', /var VERSION = '([^']+)'/],
        ['pos/kc-oberflaechen-anwenden.js', /const VERSION = '([^']+)'/],
        ['pos/kc-kopfzeile.js', /const VERSION = '([^']+)'/],
        ['pos/time-clock-pos.js', /const VERSION = '([^']+)'/],
        ['pos/kc-tse-relay.js', /const VERSION = '([^']+)'/],
      ];
      for (const [datei, re] of faelle) {
        const k = konst(ort + datei, re), t = tag(html, path.basename(datei));
        pr(`F8 ${ort || ''}${datei}: Versionskonstante = ?build-Tag in ${html}`, !!k && k === t, `Konstante ${k}, Tag ${t}`);
      }
      const vm = JSON.parse(lies(ort + 'pos/version-manifest.json'));
      const app = (lies(ort + 'pos/index.html').match(/app\.js\?build=([^"']+)/) || [])[1];
      pr(`F8 ${ort}pos/version-manifest.json: Betriebs-Build und Zeiterfassung aktuell`, vm.betriebsBuild === app && vm.timeClockVersion === tag(html, 'time-clock-pos.js'),
        `${vm.betriebsBuild} / ${app} · ${vm.timeClockVersion}`);
    }
    // F9 RLS im Nachbau
    for (const d of ['tests/supabase-nachbau/grundlage.sql', 'tests/supabase-nachbau/grundlage-leitung.sql']) {
      const sql = lies(d);
      const tabellen = [...sql.matchAll(/create table if not exists ([a-z_]+\.[a-z_]+)/gi)].map((m) => m[1]);
      const ohne = tabellen.filter((t) => !new RegExp(`alter table ${t.replace('.', '\\.')} enable row level security`, 'i').test(sql));
      pr(`F9 ${d}: jede Tabelle mit RLS`, tabellen.length > 0 && ohne.length === 0, ohne.join(', ') || tabellen.join(', '));
    }
    // F7 Kommentar
    pr('F7 der falsche Hinweis „Companion erkennt Dubletten an der Ereigniskennung“ ist korrigiert', !/Der Companion erkennt\s*\/\/\s*Dubletten an der Ereigniskennung/.test(lies('pos/kc-sync-live-event.js')));
    // F5 Konten-Regel maskiert (Kontoauswahl braucht Konten-Stammdaten; hier am Quelltext)
    for (const d of ['pos/app.js', 'schulung/pos/app.js']) pr(`F5 ${d}: erlaubte Gruppen eines Kontos maskiert`, /\(a\.allowedGroups\|\|\[\]\)\.map\(escapeHtml\)\.join/.test(lies(d)));
    // Schulung gleich
    for (const x of ['pos/kc-sync-remote-command.js', 'pos/kc-sync-live-event.js', 'pos/kc-tse-relay.js', 'pos/kc-transaction-store.js', 'pos/kc-meldeweg.js',
      'shared/kc-bargeld-statistik.js', 'shared/kc-uebergabeprotokoll.js', 'pc-manager/kc-lokaler-dienst-kopf.js']) {
      pr(`Schulung: ${x} gleich`, fs.existsSync(path.join(W, 'schulung', x)) && lies('schulung/' + x) === lies(x));
    }
    // CI
    const yml = lies('.github/workflows/kassen-marktbetrieb.yml'), listen = yml.split('\n').filter((z) => /^\s+paths: \[/.test(z));
    for (const t of ['tests/sicherheit-f.test.cjs', 'tests/fernbefehl-herkunft.test.cjs']) {
      pr(`CI: ${t} in beiden paths-Listen und in der Laufliste`, listen.length === 2 && listen.every((z) => z.includes(`'${t}'`)) && yml.includes('node ' + t));
    }
  }

  console.log('— Mini-PC (F7, F3) —');
  {
    // F7a Bargeld-Tagesstand
    const { bargeldTagesstand } = require(path.join(DIENST, 'manager-companion'));
    const jetzt = new Date('2026-12-20T15:00:00Z'), zeit = '2026-12-20T14:00:00.000Z';
    const tg = (id, amount) => ({ kcArt: 'trinkgeld', id, registerId: 'KASSE-01', time: zeit, amount, source: 'aufrunden' });
    const en = (withdrawalId, amount) => ({ kcArt: 'entnahme', id: withdrawalId, withdrawalId, registerId: 'KASSE-01', time: zeit, amount, reason: 'Bank' });
    const s = bargeldTagesstand([tg('T1', 1), tg('T1', 1), tg('T2', 2), en('W1', 50), en('W1', 50), en('W2', 20), { ...tg('T3', 0.5), id: undefined }, { ...tg('T3', 0.5), id: undefined }], jetzt);
    const k = s.tage['2026-12-20'] && s.tage['2026-12-20']['KASSE-01'];
    pr('F7 Bargeld-Tagesstand: doppelt gemeldetes Trinkgeld zählt einmal (1 + 2 = 3 €, 2 Stück; ohne Kennung wie bisher je Meldung)', k && k.trinkgeld === 4 && k.trinkgeldAnzahl === 4, JSON.stringify(k));
    pr('F7 Bargeld-Tagesstand: doppelt gemeldete Entnahme zählt einmal (50 + 20 = 70 €, 2 Stück)', k && k.entnahmen === 70 && k.entnahmenAnzahl === 2, JSON.stringify(k));

    // F7b Kassen-Statistik
    let openManagerDb = null, KassenStatistik = null;
    try { ({ openManagerDb } = require(path.join(DIENST, 'manager-companion', 'db.js'))); ({ KassenStatistik } = require(path.join(DIENST, 'manager-companion', 'kassen-statistik.js'))); } catch (e) { /* */ }
    if (openManagerDb) {
      const db = openManagerDb(':memory:'), T0 = Date.parse('2026-12-20T14:00:00Z');
      const st = new KassenStatistik(db, { jetzt: () => T0 });
      const bon = (id) => ({ transactionId: id, bon: id, time: new Date(T0 + 10000).toISOString(), total: 3.5 });
      st.buchung('KASSE-01', bon('B1'), T0 + 20000); st.buchung('KASSE-01', bon('B1'), T0 + 40000); st.buchung('KASSE-01', bon('B2'), T0 + 50000);
      st.tick(T0 + 60000, { erzwingen: true });
      const z = db.prepare("SELECT buchungen FROM kassen_statistik_fenster WHERE register_id='KASSE-01' AND fenster_start=?").get(new Date(T0).toISOString());
      pr('F7 Kassen-Statistik: nachgereichter Bon zählt einmal (B1, B1, B2 → 2 Buchungen)', z && z.buchungen === 2, JSON.stringify(z));
      // spät nachgereicht in ein schon geschriebenes Fenster
      const st2 = new KassenStatistik(db, { jetzt: () => T0 + 3600000 });
      st2.buchung('KASSE-01', bon('B2'), T0 + 3600000); st2.buchung('KASSE-01', bon('B3'), T0 + 3600000);
      const z2 = db.prepare("SELECT buchungen FROM kassen_statistik_fenster WHERE register_id='KASSE-01' AND fenster_start=?").get(new Date(T0).toISOString());
      pr('F7 Kassen-Statistik: auch nach Neustart des Dienstes kein Doppel (B2 erneut, B3 neu → 3)', z2 && z2.buchungen === 3, JSON.stringify(z2));
      try { db.close(); } catch (e) { /* */ }
    } else pr('F7 Kassen-Statistik (node:sqlite fehlt)', false);

    // F3 Fernbefehle mit Quittung: echter Manager-Dienst + echter Kassen-Companion
    let ManagerCompanion = null, DeviceCompanion = null;
    try { ({ ManagerCompanion } = require(path.join(DIENST, 'manager-companion'))); ({ DeviceCompanion } = require(path.join(DIENST, 'device-companion'))); } catch (e) { /* */ }
    if (ManagerCompanion && DeviceCompanion) {
      const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-f3-'));
      const HTTPS = await freierPort(), LIVE = await freierPort();
      const mgr = new ManagerCompanion({ dbPath: path.join(ordner, 'mgr.sqlite') });
      const live = mgr._setupLiveMonitor.bind(mgr); mgr._setupLiveMonitor = () => live(LIVE);
      await mgr.start(HTTPS);
      const dev = new DeviceCompanion({ dbPath: path.join(ordner, 'k1.sqlite') });
      try {
        await dev.pair({ pairingToken: mgr.issuePairingToken(), expectedFingerprint: mgr.identity.fingerprint, host: '127.0.0.1', port: HTTPS, registerLabel: 'KASSE-01' });
        const zugestellt = () => mgr.db.prepare("SELECT command, delivered FROM remote_commands WHERE register_id = 'KASSE-01' ORDER BY id").all().map((r) => `${r.command}:${r.delivered}`).join(',');
        mgr.fernbefehlEinreihen('KASSE-01', 'sperren');
        mgr.fernbefehlEinreihen('KASSE-01', 'datenbank_leeren');
        await dev._syncRemoteCommand();
        pr('F3 Abholen allein gilt nicht als zugestellt', zugestellt() === 'sperren:0,datenbank_leeren:0', zugestellt());
        const aus = typeof dev._befehlAushaendigen === 'function' ? (q, t) => dev._befehlAushaendigen(q, t) : () => ({ befehl: dev._wartenderBefehl || null });
        const a1 = aus(true, 1000);
        const a2 = aus(true, 2000);
        pr('F3 Kasse bekommt den ersten Befehl mit Kennung; der zweite wartet, bis der erste quittiert ist', a1.befehl === 'sperren' && Number.isInteger(a1.befehlId) && !a2.befehl, JSON.stringify([a1, a2]));
        const a3 = aus(true, 1000 + 61000);
        pr('F3 ohne Quittung nach 60 s derselbe Befehl noch einmal (Kasse neu geladen, bevor sie ihn ausführen konnte)', a3.befehl === 'sperren' && a3.befehlId === a1.befehlId, JSON.stringify(a3));
        if (typeof dev._befehlFertig === 'function') dev._befehlFertig(a1.befehlId);
        await warte(400);
        pr('F3 nach der Quittung der Kasse ist genau dieser Befehl zugestellt', zugestellt() === 'sperren:1,datenbank_leeren:0', zugestellt());
        await dev._syncRemoteCommand(); // Manager schickt den Erledigten nicht mehr, der offene bleibt einmal in der Schlange
        const a4 = aus(true, 70000);
        pr('F3 der zweite Befehl geht nicht verloren', a4.befehl === 'datenbank_leeren', JSON.stringify(a4));
        if (typeof dev._befehlFertig === 'function' && a4.befehlId != null) dev._befehlFertig(a4.befehlId);
        await warte(400);
        await dev._syncRemoteCommand();
        pr('F3 danach ist nichts mehr offen und nichts doppelt', zugestellt() === 'sperren:1,datenbank_leeren:1' && !aus(true, 200000).befehl, zugestellt());
        // ältere Kasse (ohne ?quittung=1): Aushändigen = zugestellt, wie bisher
        mgr.fernbefehlEinreihen('KASSE-01', 'neu_laden');
        await dev._syncRemoteCommand();
        const alt = aus(false, 300000); await warte(400);
        pr('F3 ältere Kasse ohne Quittung: Befehl kommt an und gilt wie bisher mit dem Aushändigen als zugestellt', alt.befehl === 'neu_laden' && alt.befehlId === undefined && /neu_laden:1/.test(zugestellt()), zugestellt());
        // älterer Kassen-Companion (ohne ?quittung=1): GET markiert wie bisher
        mgr.fernbefehlEinreihen('KASSE-01', 'entsperren');
        const antwort = await dev._request(dev.knownManagerHost, 'GET', '/api/v1/remote-command', undefined, { 'X-KC-Credential': dev.pinned.credentialId }, dev.pinned.fingerprint);
        pr('F3 älterer Kassen-Companion: Abholen wie bisher (ein Befehl, sofort zugestellt)', antwort.befehl === 'entsperren' && /entsperren:1/.test(zugestellt()), zugestellt());
      } catch (e) { pr('F3 Ablauf ohne Ausnahme', false, e.message); }
      finally {
        try { dev.stop && await dev.stop(); } catch (e) { /* */ } try { dev.db && dev.db.close(); } catch (e) { /* */ }
        try { await mgr.stop(); } catch (e) { /* */ } try { mgr.db.close(); } catch (e) { /* */ }
      }
    } else pr('F3 Dienste ladbar (npm-Pakete in markt-kasse-suite/backend-source)', false);
  }

  let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); console.log(`\n${n - f}/${n} Prüfungen bestanden`); process.exit(f ? 1 : 0); }
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
  const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
  const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
  try {
    for (const seite of ['pos', 'schulung/pos']) {
      console.log(`— ${seite} —`);
      const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, timezoneId: 'Europe/Berlin' });
      // r185 (KC-FERNBEFEHL-NUR-ECHT): Die Schulungskasse holt keine Fernbefehle mehr ab (siehe pruefung-fuenfzehn-kasse F3). Hier geht es
      // um das Modul selbst – die Kopie in schulung/pos/ wird deshalb ohne den festen Übungsmodus geprüft.
      await require('./hilfe-kasse-browser.cjs').ohneUebungszwang(ctx);
      await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
      let befehl = null, befehlId = 0; const abrufe = [], quittungen = [];
      await ctx.route(/\/kc-sync-master-data(\?.*)?$/, (q) => q.fulfill({ status: 200, contentType: 'application/json', body: '{"vorhanden":false}' }));
      await ctx.route(/\/kc-sync-pending-command(\?.*)?$/, (q) => {
        const mitQ = /[?&]quittung=1/.test(q.request().url()); abrufe.push(mitQ);
        const d = befehl ? (mitQ ? { befehl, befehlId } : { befehl }) : {}; befehl = null;
        return q.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(d) });
      });
      await ctx.route(/\/kc-sync-command-ack(\?.*)?$/, (q) => { if (q.request().method() === 'POST') { try { quittungen.push(JSON.parse(q.request().postData() || '{}').befehlId); } catch (e) { /* */ } }
        return q.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }, body: '{"ok":true}' }); });
      // Ohne Kassen-Companion: Meldungen kommen nicht an (Netz weg) – F6 prüft das Vormerken.
      await ctx.route(/\/kc-sync-(record-event|live-event)(\?.*)?$/, (q) => q.abort());
      await ctx.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await ctx.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
      await p.clock.setFixedTime(new Date('2026-12-20T15:30:00+01:00'));
      await p.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
      await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(800);

      // F5 Stammdaten mit HTML
      const f5 = await p.evaluate(() => {
        window.__xss = 0; const out = {};
        GROUPS.push({ id: 'XSS', name: 'XSS', shortName: 'X', sortOrder: 99, active: true, color: 'red"></span><img src=x onerror="window.__xss=1">' });
        try { renderGroupTable(); } catch (e) { out.fehler = e.message; }
        out.bildGruppe = !!el('groupTableBody').querySelector('img'); out.farbeText = el('groupTableBody').textContent.includes('<img src=x');
        GROUPS.pop(); try { renderGroupTable(); } catch (e) { /* */ }
        state.master.helperGroups = ['<img src=x onerror="window.__xss=2">Bühne'];
        state.cart = []; addConfiguredProduct(PRODUCTS.find((x) => Number(x.price) > 0), null); renderCart();
        try { openSonder(); } catch (e) { out.sonderFehler = e.message; }
        state.cart = []; renderCart();
        out.bildHelfer = !!el('helferGruppen').querySelector('img'); out.helferText = el('helferGruppen').textContent;
        document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
        delete state.master.helperGroups;
        return out;
      });
      await p.waitForTimeout(300);
      const xss = await p.evaluate(() => window.__xss);
      pr(`${seite}: F5 Gruppenfarbe mit HTML wird nicht ausgeführt, sondern als Text gezeigt`, !f5.bildGruppe && f5.farbeText && !xss, JSON.stringify(f5));
      pr(`${seite}: F5 Helfergruppe mit HTML wird nicht ausgeführt`, !f5.bildHelfer && /<img/.test(f5.helferText || '') && !xss, JSON.stringify(f5));
      pr(`${seite}: F5 gültige Farben bleiben (#hex, rgb(), Name), Unsinn wird verworfen`, await p.evaluate(() => typeof kcFarbeSicher === 'function' && kcFarbeSicher('#173765') === '#173765' && kcFarbeSicher('rgb(1, 2, 3)') === 'rgb(1, 2, 3)'
        && kcFarbeSicher('red') === 'red' && kcFarbeSicher('red;background:url(x)') === '' && kcFarbeSicher('') === ''));

      // F6 recordReliable: vor dem ersten await vorgemerkt, Rückgabe sagt, ob gesichert
      const f6 = await p.evaluate(async () => {
        const out = {}, K = 'kc_sync_offene_buchungen_v1';
        localStorage.removeItem(K);
        // Mit Zugangsschlüssel wie im Betrieb: früher wurde damit ERST verschlüsselt (await) und dann vorgemerkt.
        const cfg = window.KCSyncConnection && window.KCSyncConnection.config; const tokenVorher = cfg ? cfg.token : undefined;
        if (cfg) cfg.token = 'f6-testschluessel';
        const lauf = window.KCSyncLiveEvent.recordReliable('sale', { transactionId: 'F6-A', bon: 'F6-A', total: 1 });
        out.sofort = JSON.parse(localStorage.getItem(K) || '[]').some((x) => x.kennung === 'F6-A');
        out.ergebnis = await lauf;
        if (cfg) cfg.token = tokenVorher;
        // Speicher voll: weder angekommen noch vormerkbar → false
        const orig = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k, v) { if (k === K) throw new DOMException('voll', 'QuotaExceededError'); return orig.call(this, k, v); };
        try { out.voll = await window.KCSyncLiveEvent.recordReliable('sale', { transactionId: 'F6-B', bon: 'F6-B', total: 1 }); } finally { Storage.prototype.setItem = orig; }
        // Nachreichen: gleichzeitige Aufrufe = ein Durchgang
        const zaehler = { n: 0 }; const altFetch = window.fetch;
        window.fetch = function (u, o) { if (String(u).includes('kc-sync-record-event')) { zaehler.n++; return new Promise((r) => setTimeout(() => r(new Response('{"recorded":true}', { headers: { 'Content-Type': 'application/json' } })), 150)); } return altFetch.apply(this, arguments); };
        try { await Promise.all([KCSyncNachreichen.reicheNach(), KCSyncNachreichen.reicheNach(), KCSyncNachreichen.reicheNach()]); } finally { window.fetch = altFetch; }
        out.nachreichenSendungen = zaehler.n; out.offenDanach = KCSyncNachreichen.offene();
        return out;
      });
      pr(`${seite}: F6 Buchung ist gleich beim Aufruf (vor dem ersten await) vorgemerkt`, f6.sofort === true, JSON.stringify(f6));
      pr(`${seite}: F6 Rückgabe: true = sicher vorgemerkt, false = Speicher voll (nichts gesichert)`, f6.ergebnis === true && f6.voll === false, JSON.stringify(f6));
      pr(`${seite}: F7 dreimal gleichzeitig nachreichen → die eine offene Buchung geht genau einmal hinaus`, f6.nachreichenSendungen === 1 && f6.offenDanach === 0, JSON.stringify(f6));

      const f6t = await p.evaluate(async () => {
        const out = {}, warte = (ms) => new Promise((r) => setTimeout(r, ms));
        if (!window.KCTseRelay) return { fehlt: true };
        const LAGER = 'kc_tse_signaturen_v1';
        const gemeldet = () => KCTseRelay.status('F6-T').gemeldet === true;   // r197: Signaturliste in der IndexedDB, Umzug beim Laden
        localStorage.setItem(LAGER, JSON.stringify({ 'F6-T': { status: 'signiert', signatur: 'abc', signaturzaehler: 1, transaktionsnummer: 1, tseSeriennummer: 'S1', signiertAm: new Date().toISOString(), kasseId: 'KASSE-01' } }));
        await KCTseRelay.neuLaden();
        const vorher = state.master.tseEntwicklungAktiv; state.master.tseEntwicklungAktiv = true;
        const alt = window.KCSyncLiveEvent.recordReliable; const aufrufe = []; let antwort = null, freigeben = null;
        window.KCSyncLiveEvent.recordReliable = (t, d) => { aufrufe.push(d.id); return new Promise((r) => { freigeben = r; }); };
        try {
          out.erste = KCTseRelay.signaturenMelden();
          out.waehrend = gemeldet();
          out.zweite = KCTseRelay.signaturenMelden();
          freigeben && freigeben(false); await warte(50);
          out.nachFalse = gemeldet();
          out.dritte = KCTseRelay.signaturenMelden();
          freigeben && freigeben(true); await warte(50);
          out.nachTrue = gemeldet();
          out.vierte = KCTseRelay.signaturenMelden();
        } finally { window.KCSyncLiveEvent.recordReliable = alt; state.master.tseEntwicklungAktiv = vorher; await KCTseRelay.allesLoeschen(); }
        out.aufrufe = aufrufe.length;
        return out;
      });
      const tseAktiv = f6t.erste === 1;
      pr(`${seite}: F6 TSE-Signatur gilt erst als gemeldet, wenn recordReliable sie gesichert hat`, tseAktiv && f6t.waehrend === false && f6t.nachFalse === false && f6t.nachTrue === true, JSON.stringify(f6t));
      pr(`${seite}: F6 solange die Meldung unterwegs ist, geht sie nicht doppelt hinaus; danach nicht mehr`, tseAktiv && f6t.zweite === 0 && f6t.dritte === 1 && f6t.vierte === 0 && f6t.aufrufe === 2, JSON.stringify(f6t));

      // F4 Versionswechsel der Bon-Datenbank wird nicht blockiert
      const f4 = await p.evaluate(async () => {
        await KCTransactionStore.openDb();
        return new Promise((fertig) => {
          const r = indexedDB.open('kc_pos_transactions_v1', 999); let blockiert = false;
          r.onblocked = () => { blockiert = true; };
          r.onsuccess = () => { r.result.close(); fertig({ ok: true, blockiert }); };
          r.onerror = () => fertig({ ok: false, blockiert, fehler: String(r.error) });
          setTimeout(() => fertig({ ok: false, blockiert, zeit: true }), 3000);
        });
      });
      pr(`${seite}: F4 Bon-Datenbank gibt bei einem Versionswechsel nach (nicht blockiert)`, f4.ok && !f4.blockiert, JSON.stringify(f4));
      // aufräumen: Datenbank zurück, damit die Seite weiterarbeitet
      await p.evaluate(() => new Promise((r) => { const d = indexedDB.deleteDatabase('kc_pos_transactions_v1'); d.onsuccess = d.onerror = d.onblocked = () => r(); }));

      // F2 + F3 Fern-Löschen mit Quittung
      const NACHTRAG = ['kc_transactions_v040', 'kc_transactions_v030', 'kc_transactions_v020', 'kc_training_transactions_v040', 'kc_transactions_vor_vorfuehrung', 'kc_vorfuehrdaten_aktiv',
        'kc_admin_changes_v017', 'kc_admin_audit_v017', 'kc_account_events_v029', 'kc_account_invoices_v029', 'kc_account_sync_snapshot_v029', 'kc_tse_signaturen_v1', 'kc_tse_offen_v1',
        'kc_pos_exchange_used', 'kc_wechselgeld_gemeldet_v1', 'kc_finance_transfer_verarbeitet_v1', 'kc_finance_transfer_bestaetigt_v1', 'kc_kassenprotokoll_v1', 'kc_kassen_nachricht_v1', 'kc_sync_nachmeldung_luecke_v1'];
      const ZUGANG = ['kc_tse_relay_token_v1', 'kc_datenschluessel_sitzung_v1', 'kc_account_master_v029', 'kc_accounts_v1', 'kc_time_clock_zugaenge_eingang_v1', 'kc_time_clock_zugaenge_stand_v1'];
      const befuellen = () => p.evaluate(([a, z]) => { [...a, ...z].forEach((k) => localStorage.setItem(k, '["F2"]')); localStorage.setItem('kc_sync_connection_v1', JSON.stringify({ registerId: 'KASSE-01', token: 'test' })); }, [NACHTRAG, ZUGANG]);
          // Übrig = noch die Testdaten darin (was die Kasse nach dem Neuladen frisch anlegt, z. B. ihr neues Protokoll, zählt nicht).
      const reste = () => p.evaluate((ks) => ks.filter((k) => { const v = localStorage.getItem(k); return v !== null && (v === '["F2"]' || k === 'kc_sync_connection_v1'); }), [...NACHTRAG, ...ZUGANG, 'kc_sync_connection_v1']);
      const vorhanden = () => p.evaluate((ks) => ks.filter((k) => localStorage.getItem(k) !== null), [...ZUGANG, 'kc_sync_connection_v1']);
      // r144 (PRUEFUNG_FUENF H8): „Datenbank leeren“ löscht erst in der Ruhe, wenn alle Buchungen beim Kassen-PC sind und eine
      // Vollsicherung geprüft auf dem Mini-PC liegt. Der Test stellt beides bereit (spätere Routen haben Vorrang).
      await ctx.route(/\/kc-sync-record-event(\?.*)?$/, (q) => q.fulfill({ status: 200, contentType: 'application/json', body: '{"recorded":true}' }));
      await ctx.route(/\/kc-sync-sicherung(\?.*)?$/, (q) => q.fulfill({ status: 200, contentType: 'application/json',
        body: JSON.stringify({ ok: true, datei: 'test.json', ordner: 'Sicherungen', verkaeufe: 0, abschluesse: 0, sha256: require('crypto').createHash('sha256').update(q.request().postData() || '', 'utf8').digest('hex') }) }));
      await p.evaluate(() => { state.cart = []; document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } }); });
      await befuellen();
      befehlId = 41; befehl = 'datenbank_leeren';
      await p.waitForEvent('load', { timeout: 30000 }).catch(() => null); await p.waitForTimeout(1500);
      const r1 = await reste(), da1 = await vorhanden();
      pr(`${seite}: F2 Fern-Löschen nimmt alle Kassendaten mit`, NACHTRAG.every((k) => !r1.includes(k)), r1.filter((k) => NACHTRAG.includes(k)).join(', ') || 'alles weg');
      pr(`${seite}: F2 Kopplung und Zugänge bleiben beim normalen Löschen (Kasse arbeitet weiter)`, ZUGANG.every((k) => da1.includes(k)) && da1.includes('kc_sync_connection_v1'), da1.join(', '));
      pr(`${seite}: F3 Kasse holt mit ?quittung=1 ab und quittiert den Befehl vor dem Neuladen`, abrufe.some(Boolean) && quittungen.includes(41), JSON.stringify({ abrufe: abrufe.slice(-3), quittungen }));
      await befuellen();
      befehlId = 42; befehl = 'geraet_verloren';
      await p.waitForEvent('load', { timeout: 30000 }).catch(() => null); await p.waitForTimeout(1500);
      const r2 = await reste();
      pr(`${seite}: F2 „Gerät verloren“: auch Zugänge, Konten und Kopplung weg`, r2.length === 0, r2.join(', ') || 'alles weg');
      pr(`${seite}: F3 auch „Gerät verloren“ wird quittiert`, quittungen.includes(42), JSON.stringify(quittungen));
      await p.evaluate(() => { localStorage.removeItem('kc_geraet_gesperrt_v1'); });
      pr(`${seite}: keine Skriptfehler`, js.filter((x) => !/Failed to fetch|Load failed|net::ERR|aborted|4739/i.test(x)).length === 0, js.slice(0, 2).join(' | '));
      await ctx.close();
    }
  } finally { await b.close(); server.close(); }
  console.log(`\nPaket F Sicherheit (r141): ${n - f}/${n} Prüfungen bestanden`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
