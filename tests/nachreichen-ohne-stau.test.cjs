/* KC-NACHREICHEN-OHNE-STAU + KC-GUTSCHEIN-MELDEN-STUECKWEISE (19.12.2026, zweite Prüfung Paket 4).
   1. Eine vom Kassen-PC abgelehnte Buchung hält die übrigen nicht mehr auf: sie rückt ans Ende, nach 5 Ablehnungen in die
      Problemliste (nichts wird gelöscht). Keine Antwort (Netz weg, Fehlerseite) zählt nicht als Ablehnung.
   2. Kassen-Companion lehnt zu große Buchungen ehrlich ab (413) statt die Verbindung abzuwürgen.
   3. Problemliste zählt bei Feierabend und Startklar mit und wird beim Löschen aus der Ferne mitgelöscht.
   4. Gutscheine werden nur geändert und in Paketen zu höchstens 40 gemeldet; einmal am Tag alles.
   Ohne echten Server (Netzsperre). */
const { ohneUebungszwang } = require('./hilfe-kasse-browser.cjs');   // r167: Schulungskasse bucht sonst nur Übungsbons
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { let p = path.join(W, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith(path.sep) || (fs.existsSync(p) && fs.statSync(p).isDirectory())) p = path.join(p, 'index.html'); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };

(async () => {
  /* ---- Quelltext ---- */
  const dc = lies('markt-kasse-suite/backend-source/device-companion/index.js');
  pr('Kassen-Companion: zu große Buchung → 413 „zu_gross“, kein Verbindungsabbruch', /recordBody\.length > 192 \* 1024\) \{ zuGross = true;/.test(dc) && dc.includes("res.writeHead(413, { 'Content-Type': 'application/json' });\n            res.end(JSON.stringify({ recorded: false, error: 'zu_gross' }));") && !/recordBody\.length > 65536\) req\.destroy\(\)/.test(dc));
  for (const d of ['pos', 'schulung/pos']) {
    const rc = lies(d + '/kc-sync-remote-command.js'), sk = lies(d + '/startklar.html');
    pr(`${d}: Löschen aus der Ferne nimmt Problemliste und Gutschein-Meldestand mit`, rc.includes("'kc_sync_problem_buchungen_v1',") && rc.includes("'kc_voucher_gemeldet_v1',"));
    pr(`${d}: Startklar zählt die Problemliste mit`, sk.includes("(lies('kc_sync_problem_buchungen_v1', []) || []).length"));
    pr(`${d}: kc-sync-live-event.js und kc-gutschein.js wie in der Kasse`, lies(d + '/kc-sync-live-event.js') === lies('pos/kc-sync-live-event.js') && lies(d + '/kc-gutschein.js') === lies('pos/kc-gutschein.js'));
  }
  pr('Feierabend zählt die Problemliste mit', lies('pos/kc-feierabend.js').includes("return anzahl('kc_sync_offene_buchungen_v1') + anzahl('kc_sync_problem_buchungen_v1');"));

  /* ---- Browser ---- */
  const PORT = Number(process.env.P || 8972); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
  try {
    for (const seite of ['pos', 'schulung/pos']) {
      const c = await ohneUebungszwang(b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } }));
      await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
      // Nachgestellter Kassen-Companion: Verhalten je Lauf umschaltbar.
      let modus = 'normal'; const gutscheinPakete = [];
      const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'POST, GET, OPTIONS' };
      await c.route(/\/kc-sync-record-event(\?|$)/, (r0) => {
        if (r0.request().method() === 'OPTIONS') return r0.fulfill({ status: 204, headers: CORS });
        const r = { request: () => r0.request(), abort: () => r0.abort(), fulfill: (o) => r0.fulfill({ ...o, headers: { ...CORS, ...(o.headers || {}) } }) };
        let k = {}; try { k = JSON.parse(r.request().postData() || '{}'); } catch (e) { k = {}; }
        if (k.type === 'voucher') { gutscheinPakete.push((k.payload?.gutscheine || []).length); return r.fulfill({ status: 200, contentType: 'application/json', body: '{"recorded":true}' }); }
        if (modus === 'weg') return r.abort();
        if (modus === 'fehlerseite') return r.fulfill({ status: 502, contentType: 'text/html', body: '<html>Bad Gateway</html>' });
        if (k.payload?.transactionId === 'A') return r.fulfill({ status: 413, contentType: 'application/json', body: '{"recorded":false,"error":"zu_gross"}' });
        return r.fulfill({ status: 200, contentType: 'application/json', body: '{"recorded":true}' });
      });
      await c.routeWebSocket(/.*/, (ws) => ws.close());
      await c.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', registerName: 'Kasse 1', pinLockEnabled: false })); });
      const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2600); await p.getByText('KASSE STARTEN').click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(600);
      const lage = () => p.evaluate(() => ({ offen: JSON.parse(localStorage.getItem('kc_sync_offene_buchungen_v1') || '[]').map((x) => `${x.payload.transactionId}:${x.ablehnungen || 0}`), probleme: JSON.parse(localStorage.getItem('kc_sync_problem_buchungen_v1') || '[]').map((x) => `${x.payload.transactionId}:${x.letzterGrund}`) }));
      await p.evaluate(() => { const e = (id) => ({ kennung: id, type: 'sale', payload: { transactionId: id, bon: id }, seit: new Date().toISOString() });
        localStorage.setItem('kc_sync_offene_buchungen_v1', JSON.stringify([e('A'), e('B'), e('C')])); localStorage.removeItem('kc_sync_problem_buchungen_v1'); });
      modus = 'weg'; const r0 = await p.evaluate(() => KCSyncNachreichen.reicheNach()); const l0 = await lage();
      pr(`${seite}: Netz weg – nichts abgehakt, nichts als Ablehnung gezählt`, r0 === 0 && l0.offen.join() === 'A:0,B:0,C:0', JSON.stringify(l0));
      modus = 'fehlerseite'; await p.evaluate(() => KCSyncNachreichen.reicheNach()); const l0b = await lage();
      pr(`${seite}: Fehlerseite ohne Antwort des Companions gilt als „nicht erreichbar“`, l0b.offen.join() === 'A:0,B:0,C:0', JSON.stringify(l0b));
      modus = 'normal'; const r1 = await p.evaluate(() => KCSyncNachreichen.reicheNach()); const l1 = await lage();
      pr(`${seite}: abgelehnte Buchung A hält B und C nicht auf`, r1 === 2 && l1.offen.join() === 'A:1' && !l1.probleme.length, JSON.stringify(l1));
      for (let i = 0; i < 4; i++) await p.evaluate(() => KCSyncNachreichen.reicheNach());
      const l2 = await lage();
      const hinweis = await p.evaluate(() => document.body.innerText.includes('vom Kassen-PC abgelehnt') || JSON.stringify(window.KCMessageCore?.list?.() || '').includes('vom Kassen-PC abgelehnt'));
      pr(`${seite}: nach 5 Ablehnungen in der Problemliste, nicht gelöscht, mit Grund`, !l2.offen.length && l2.probleme.join() === 'A:zu_gross' && await p.evaluate(() => KCSyncNachreichen.probleme() === 1), JSON.stringify(l2));
      pr(`${seite}: Statuszeile nennt die abgelehnten Buchungen`, hinweis);
      // neue Buchung läuft normal durch, Problemfall bleibt
      await p.evaluate(() => localStorage.setItem('kc_sync_offene_buchungen_v1', JSON.stringify([{ kennung: 'D', type: 'sale', payload: { transactionId: 'D' }, seit: new Date().toISOString() }])));
      await p.evaluate(() => KCSyncNachreichen.reicheNach()); const l3 = await lage();
      pr(`${seite}: spätere Buchungen gehen weiter durch`, !l3.offen.length && l3.probleme.join() === 'A:zu_gross', JSON.stringify(l3));

      /* Gutscheine stückweise */
      gutscheinPakete.length = 0;
      await p.evaluate(async () => { localStorage.removeItem('kc_voucher_gemeldet_v1'); localStorage.removeItem('kc_vouchers_v1'); for (let i = 0; i < 90; i++) KCGutschein.ausstellen(5, 'gutschein'); await new Promise((r) => setTimeout(r, 400)); });
      await p.waitForTimeout(300); gutscheinPakete.length = 0;
      await p.evaluate(async () => { localStorage.removeItem('kc_voucher_gemeldet_v1'); await KCGutschein.melden(); });
      const erst = [...gutscheinPakete];
      pr(`${seite}: 90 Gutscheine gehen in Paketen zu höchstens 40`, erst.join() === '40,40,10', erst.join());
      gutscheinPakete.length = 0; await p.evaluate(() => KCGutschein.melden()); 
      pr(`${seite}: unverändert → keine weitere Meldung`, gutscheinPakete.length === 0, gutscheinPakete.join());
      // Einlösen meldet nach 200 ms von selbst - genau dieser eine Gutschein, danach nichts mehr.
      gutscheinPakete.length = 0;
      await p.evaluate(async () => { const g = KCGutschein.alle()[3]; KCGutschein.einloesen(g.code, 2, { bon: 'x' }); await new Promise((r) => setTimeout(r, 700)); await KCGutschein.melden(); });
      pr(`${seite}: nur der geänderte Gutschein wird gemeldet`, gutscheinPakete.join() === '1', gutscheinPakete.join());
      gutscheinPakete.length = 0; await p.evaluate(async () => { const st = JSON.parse(localStorage.getItem('kc_voucher_gemeldet_v1')); st._alles = Date.now() - 25 * 3600000; localStorage.setItem('kc_voucher_gemeldet_v1', JSON.stringify(st)); await KCGutschein.melden(); });
      pr(`${seite}: einmal am Tag alles`, gutscheinPakete.join() === '40,40,10', gutscheinPakete.join());
      pr(`${seite}: keine Skriptfehler`, js.length === 0, js.join(' | '));
      await c.close();
    }
  } catch (e) { pr('Testlauf ohne Abbruch', false, e.message.split('\n')[0]); } finally { await b.close(); s.close(); }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`); process.exit(f ? 1 : 0);
})();
