// KC-KASSE-SICHERUNG-AN-PC (15.12.2026, Wunsch Hansi: „Knopf Sicherung an Mini-PC senden mit ID und Kassenname zur
// Unterscheidung“). Das Tablet schickt seine vollständige Sicherung an den eigenen Kassen-Dienst auf dem Mini-PC. Dort liegt
// sie als <Kassen-ID>_<Kassenname>_<Datum>_<Uhrzeit>.kcbak im Datenordner (tablet-kassen\tablet-sicherungen).
// Echter Kassen-Dienst + echte Kasse im Browser über eine Adresse wie am Tablet (http, kein https).
// Aufruf: node tests/sicherung-an-pc.test.cjs
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), net = require('net'), crypto = require('crypto');
const W = path.join(__dirname, '..'), B = path.join(W, 'markt-kasse-suite', 'backend-source');
let DeviceCompanion;
try { ({ DeviceCompanion } = require(path.join(B, 'device-companion'))); } catch (e) { console.log('  ueberspringen: Kassen-Dienst nicht ladbar (' + e.message.split('\n')[0] + ')'); process.exit(0); }
let fehler = 0; const pruefe = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) fehler++; };
const lies = (p) => fs.readFileSync(path.join(W, p), 'utf8');
const freierPort = () => new Promise((r) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const sende = (port, pfad, text) => new Promise((ok, nein) => {
  const q = http.request({ host: '127.0.0.1', port, path: pfad, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(text) } }, (a) => {
    let t = ''; a.on('data', (c) => { t += c; }); a.on('end', () => { let d = {}; try { d = JSON.parse(t); } catch (e) { /* leer */ } ok({ status: a.statusCode, d }); });
  });
  q.on('error', nein); q.end(text);
});
const sicherung = (id) => ({ format: 'KCB_BACKUP_1', formatVersion: 5, createdAt: new Date().toISOString(), config: { registerId: id }, transactions: [{ transactionId: 't1', total: 4 }, { transactionId: 't2', total: 3.5 }], trainingTransactions: [], voids: [], withdrawals: [], discountAudit: [], closings: [{ id: 'a1' }] });

// --- statisch: eine Fassung überall, Seite und Programm passen zusammen (Regel 16) ---
for (const d of ['pos', 'schulung/pos', 'rechner']) pruefe(d + ': Knopf „Sicherung an den Mini-PC senden“ steht in der Seite', lies(d + '/index.html').includes('id="sendBackupToPc"') && lies(d + '/index.html').includes('id="sendBackupToPcStatus"') && lies(d + '/index.html').includes('<progress id="sendBackupToPcBalken"'));
for (const d of ['pos', 'schulung/pos']) {
  const app = lies(d + '/app.js');
  pruefe(d + ': sendet mit Kassen-ID und Kassenname und vergleicht die Prüfsumme', app.includes('url.searchParams.set("registerId",kasseId)') && app.includes('url.searchParams.set("registerName",kasseName)') && app.includes('d.sha256!==await sha256Hex(text)'));
  pruefe(d + ': kein zweiter Sicherungsweg – dieselbe Sicherung wie die Datei', (app.match(/await baueVollsicherung\(\)/g) || []).length === 2 && (app.match(/format:"KCB_BACKUP_1"/g) || []).length === 1);
}

(async () => {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-sicherung-'));
  const ablage = path.join(ordner, 'tablet-sicherungen');
  const STATUS = await freierPort(), WEB = await freierPort();
  const dev = new DeviceCompanion({ dbPath: path.join(ordner, 'KASSE-02.sqlite') });
  let browser = null, web = null;
  try {
    await dev.startLocalStatusServer(STATUS, { allowedOrigins: ['null', 'http://127.0.0.1', 'http://localhost', 'http://kasse-tablet.test'] });
    pruefe('Ablage liegt neben der Kassen-Datenbank (wird mit dem Datenordner gesichert)', dev.sicherungsOrdner === ablage);

    // ---------- 1. Der Kassen-Dienst allein ----------
    const text = JSON.stringify(sicherung('KASSE-02'));
    let a = await sende(STATUS, '/kc-sync-sicherung?registerId=KASSE-02&registerName=' + encodeURIComponent('Kasse 2 Glühwein'), text);
    pruefe('gültige Sicherung wird angenommen', a.status === 200 && a.d.ok === true, JSON.stringify(a.d).slice(0, 160));
    pruefe('Dateiname trägt Kassen-ID, Kassenname und Zeitpunkt', /^KASSE-02_Kasse_2_Gluehwein_\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d\.kcbak$/.test(a.d.datei || ''), a.d.datei);
    const datei = path.join(ablage, a.d.datei || 'x');
    pruefe('Datei liegt auf der Platte, Byte für Byte wie gesendet', fs.existsSync(datei) && fs.readFileSync(datei, 'utf8') === text);
    pruefe('Antwort nennt die Prüfsumme der Datei und die Zahlen', a.d.sha256 === crypto.createHash('sha256').update(text).digest('hex') && a.d.verkaeufe === 2 && a.d.abschluesse === 1 && a.d.bytes === Buffer.byteLength(text));
    a = await sende(STATUS, '/kc-sync-sicherung?registerId=KASSE-03&registerName=' + encodeURIComponent('Kasse 3'), JSON.stringify(sicherung('KASSE-03')));
    pruefe('zweite Kasse: eigene Datei, die erste bleibt', a.status === 200 && /^KASSE-03_Kasse_3_/.test(a.d.datei) && fs.existsSync(datei) && fs.readdirSync(ablage).length === 2);
    a = await sende(STATUS, '/kc-sync-sicherung?registerId=' + encodeURIComponent('../../boese') + '&registerName=' + encodeURIComponent('..\\..\\x'), text);
    pruefe('Kennung mit Pfadzeichen landet trotzdem nur in der Ablage', a.status === 200 && !/[\\/]|\.\./.test(a.d.datei.replace(/\.kcbak$/, '')) && fs.existsSync(path.join(ablage, a.d.datei)), a.d.datei);
    const vorher = fs.readdirSync(ablage).length;
    a = await sende(STATUS, '/kc-sync-sicherung?registerId=KASSE-02', '{"format":"ETWAS_ANDERES"}');
    const b = await sende(STATUS, '/kc-sync-sicherung?registerId=KASSE-02', 'kein json');
    pruefe('Unbrauchbares wird abgelehnt und nicht gespeichert', a.status === 400 && a.d.ok === false && b.status === 400 && fs.readdirSync(ablage).length === vorher);
    pruefe('keine halbe Datei bleibt liegen', !fs.readdirSync(ablage).some((n) => n.endsWith('.teil')));
    // Aufräumen: je Kasse bleiben die neuesten 30
    for (let i = 0; i < 33; i++) fs.writeFileSync(path.join(ablage, `KASSE-09_Alt_2026-01-01_00-00-${String(i).padStart(2, '0')}.kcbak`), '{}');
    const alt = Date.now() / 1000 - 86400; for (const n of fs.readdirSync(ablage).filter((x) => x.startsWith('KASSE-09_'))) fs.utimesSync(path.join(ablage, n), alt, alt);
    a = await sende(STATUS, '/kc-sync-sicherung?registerId=KASSE-09&registerName=Neu', JSON.stringify(sicherung('KASSE-09')));
    const neun = fs.readdirSync(ablage).filter((x) => x.startsWith('KASSE-09_'));
    pruefe('je Kasse bleiben 30 Sicherungen, die neue ist dabei, andere Kassen unberührt', neun.length === 30 && neun.includes(a.d.datei) && fs.existsSync(datei), String(neun.length));
    const ohne = new DeviceCompanion({});
    const P2 = await freierPort(); await ohne.startLocalStatusServer(P2);
    a = await sende(P2, '/kc-sync-sicherung?registerId=KASSE-02', text);
    pruefe('ohne Ablage: ehrliche Absage statt „gespeichert“', a.status === 503 && a.d.ok === false && a.d.reason === 'kein_speicherort');
    ohne._statusServer && ohne._statusServer.close();

    // ---------- 2. Die echte Kasse im Browser, Adresse wie am Tablet ----------
    let chromium = null; try { ({ chromium } = require('playwright')); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright nicht installiert'); }
    if (chromium) {
      const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg' };
      web = http.createServer((q, r) => { let f = path.join(W, decodeURIComponent(q.url.split('?')[0])); try { if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); } catch (e) { /* 404 unten */ }
        fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
      await new Promise((r) => web.listen(WEB, r));
      browser = await chromium.launch({ args: ['--host-resolver-rules=MAP kasse-tablet.test 127.0.0.1'] });
      const pg = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
      const basis = `http://kasse-tablet.test:${WEB}`;
      await pg.route((u) => !u.href.startsWith(basis + '/') && !u.href.startsWith(`http://127.0.0.1:${STATUS}/`), (r) => r.abort());
      await pg.goto(`${basis}/pos/index.html?kcHost=127.0.0.1&kcPort=${STATUS}&kcRegisterId=KASSE-02`); await pg.waitForTimeout(3500);
      const start = pg.getByText('KASSE STARTEN', { exact: true }); if (await start.count()) await start.first().click();
      for (let i = 0; i < 20 && !(await pg.locator('#kcPinLockOverlay').count()); i++) await pg.waitForTimeout(300);
      if (await pg.locator('#kcPinLockOverlay').count()) {for(let i=0;i<2&&await pg.locator('#kcPinLockOverlay').count();i++){if(i)await pg.waitForTimeout(300);for(const z of '1234')await pg.click(`[data-pin-taste="${z}"]`);await pg.click('#kcPinSubmit');}/* r127: neue PIN zweimal */ await pg.waitForTimeout(1500); }
      const zu = async () => { await pg.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close())); await pg.waitForTimeout(400); };
      const meldung = () => pg.evaluate(() => { const d = document.querySelector('#messageDialog'); return d && d.open ? d.textContent.replace(/\s+/g, ' ').trim() : ''; });
      await zu();
      pruefe('Tablet: Ausgangslage wie am Stand (kein https)', await pg.evaluate(() => window.isSecureContext === false));
      await pg.evaluate(() => { state.master.registerName = 'Kasse 2'; saveTransactions([...readTransactions(), { transactionId: 'tablet-verkauf-1', time: new Date().toISOString(), registerId: state.master.registerId, type: 'sale', payment: 'cash', paymentMethod: 'cash', total: 4, due: 4, items: [{ id: 'test', name: 'Test', qty: 1, price: 4, total: 4 }] }], false); });
      const davor = new Set(fs.readdirSync(ablage));
      // KC-KASSE-SICHERUNG-ZEITBALKEN: mitschreiben, was Statuszeile und Balken während des Sendens zeigen.
      pruefe('Zeitbalken: vor dem Senden unsichtbar', await pg.evaluate(() => el('sendBackupToPcBalken').hidden === true));
      await pg.evaluate(() => { window.__verlauf = []; const merke = () => window.__verlauf.push({ t: el('sendBackupToPcStatus').textContent, sichtbar: !el('sendBackupToPcBalken').hidden, wert: el('sendBackupToPcBalken').hasAttribute('value') ? el('sendBackupToPcBalken').value : null });
        new MutationObserver(merke).observe(el('sendBackupToPcStatus'), { childList: true, characterData: true, subtree: true }); });
      await pg.evaluate(() => el('sendBackupToPc').click());
      for (let i = 0; i < 40 && !(await meldung()); i++) await pg.waitForTimeout(250);
      let m = await meldung();
      pruefe('Tablet: Meldung „liegt auf dem Mini-PC“ mit Kassen-ID und Kassenname', /Sicherung liegt auf dem Mini-PC/.test(m) && /KASSE-02 · Kasse 2/.test(m) && /geprüft/.test(m), m.slice(0, 200));
      const neu = fs.readdirSync(ablage).filter((n) => !davor.has(n));
      pruefe('Mini-PC: genau eine neue Datei mit ID und Name im Dateinamen', neu.length === 1 && /^KASSE-02_Kasse_2_\d{4}-/.test(neu[0]), neu.join(','));
      if (neu.length === 1) {
        let s = null; try { s = JSON.parse(fs.readFileSync(path.join(ablage, neu[0]), 'utf8')); } catch (e) { /* unten FEHLER */ }
        pruefe('Mini-PC: die Datei ist die vollständige Sicherung mit dem Verkauf und Prüfsumme', s && s.format === 'KCB_BACKUP_1' && s.transactions.some((t) => t.transactionId === 'tablet-verkauf-1') && /^[0-9a-f]{64}$/.test(s.checksum || ''));
        // Dieselbe Datei lässt sich an der Kasse wieder einlesen.
        await zu(); await pg.setInputFiles('#backupImportFile', path.join(ablage, neu[0])); await pg.waitForTimeout(800);
        pruefe('Kasse nimmt die Datei vom Mini-PC beim Wiederherstellen an', await pg.evaluate(() => el('applyBackupImport').disabled === false), await meldung());
      }
      const verlauf = await pg.evaluate(() => window.__verlauf);
      const s1 = verlauf.findIndex((v) => /Schritt 1 von 3/.test(v.t)), s2 = verlauf.findIndex((v) => /Schritt 2 von 3.*\d+ %/.test(v.t)), s3 = verlauf.findIndex((v) => /Schritt 3 von 3/.test(v.t));
      pruefe('Zeitbalken: drei Schritte in der richtigen Reihenfolge, Balken dabei sichtbar', s1 >= 0 && s2 > s1 && s3 > s2 && verlauf.slice(s1, s3 + 1).every((v) => v.sichtbar), JSON.stringify(verlauf.map((v) => v.t.slice(0, 40))));
      pruefe('Zeitbalken: Prozent nur beim Senden (gemessen), sonst ohne Zahl', verlauf[s1] && verlauf[s1].wert === null && verlauf[s3] && verlauf[s3].wert === null && verlauf.filter((v) => /Schritt 2/.test(v.t)).every((v) => v.wert >= 0 && v.wert <= 100) && verlauf.some((v) => /100 % \(/.test(v.t) && v.wert === 100));
      pruefe('Zeitbalken: nach dem Senden wieder weg', await pg.evaluate(() => el('sendBackupToPcBalken').hidden === true));
      pruefe('Tablet: Zeile unter dem Knopf nennt die gesendete Datei', /Zuletzt gesendet/.test(await pg.textContent('#sendBackupToPcStatus')));
      await zu();
      // Mini-PC aus: ehrliche Absage, keine falsche Erfolgsmeldung
      await new Promise((r) => { dev._statusServer.closeAllConnections && dev._statusServer.closeAllConnections(); dev._statusServer.close(() => r()); });
      const anzahl = fs.readdirSync(ablage).length;
      await pg.evaluate(() => el('sendBackupToPc').click());
      for (let i = 0; i < 40 && !(await meldung()); i++) await pg.waitForTimeout(250);
      m = await meldung();
      pruefe('Mini-PC aus: „nicht gesendet“, Knopf wieder frei, nichts gespeichert', /Sicherung nicht gesendet/.test(m) && /nicht erreichbar/.test(m) && fs.readdirSync(ablage).length === anzahl && await pg.evaluate(() => el('sendBackupToPc').disabled === false && el('sendBackupToPcBalken').hidden === true), m.slice(0, 160));
      pruefe('Tablet: keine Skriptfehler', errs.length === 0, errs.join(' | ').slice(0, 200));
    }
  } catch (e) { console.error(e); fehler++; }
  finally {
    if (browser) await browser.close().catch(() => {});
    if (web) web.close();
    try { dev._statusServer && dev._statusServer.close(); } catch (e) { /* schon zu */ }
    try { dev.db.close(); } catch (e) { /* schon zu */ }
    fs.rmSync(ordner, { recursive: true, force: true });
  }
  console.log(fehler ? `\n${fehler} FEHLER` : '\nAlle Prüfungen bestanden.');
  process.exit(fehler ? 1 : 0);
})();
