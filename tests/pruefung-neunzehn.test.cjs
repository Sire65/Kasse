/* r192 – Korrekturen aus der neunzehnten Prüfung. Aufruf: node tests/pruefung-neunzehn.test.cjs
   1) KC-WECHSELGELD-GLEICHES-GELD: gleiche Nachfüllung per Kurzcode und auf anderem Weg -> Rückfrage, ohne Antwort keine Buchung.
   2) KC-WECHSELGELD-EINE-KENNUNG: QR-Code und Direktversand derselben Übergabe tragen im PC-Manager dieselbe ID.
   3) KC-WECHSELGELD-SPEICHER-VOLL: gebucht oder nicht gebucht – die Meldung stimmt und ist deutsch. */
'use strict';
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..'), T = JSON.stringify;
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z !== '' ? '  [' + String(z).slice(0, 600) + ']' : ''}`); if (!b) f++; };
setTimeout(() => { console.log('FEHLER  Zeitlimit (5 min) überschritten'); process.exit(1); }, 5 * 60 * 1000).unref();
const TYP = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
pr('Test läuft in der Kassen-Prüfung (CI)', fs.readFileSync(path.join(W, '.github/workflows/kassen-marktbetrieb.yml'), 'utf8').includes('node tests/pruefung-neunzehn.test.cjs'));

(async () => {
  const server = http.createServer((q, r) => { const d = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(d, (e, x) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYP[path.extname(d)] || 'application/octet-stream' }); r.end(x); }); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const B = `http://127.0.0.1:${server.address().port}/`;
  const b = await chromium.launch({ args: ['--no-proxy-server'] });
  const fenster = async () => { const c = await b.newContext({ serviceWorkers: 'block', timezoneId: 'Europe/Berlin', viewport: { width: 1280, height: 800 } }); await c.route('**/*', (q) => (q.request().url().startsWith(B) ? q.continue() : q.abort())); await c.routeWebSocket(/.*/, (x) => x.close()); const p = await c.newPage(); p.js = []; p.on('pageerror', (e) => p.js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {})); return p; };
  try {
    // ---- PC-Manager: eine Übergabe = eine Kennung ----
    const codes = {};
    for (const ordner of ['pc-manager', 'schulung/pc-manager']) {
      const m = await fenster(); const q = [];
      await m.route(/47392\/api\/v1\/cash-transfer\/queue/, (r) => { if (r.request().method() === 'POST') q.push(r.request().postDataJSON().payload); return r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }, contentType: 'application/json', body: '{"queued":true}' }); });
      await m.goto(`${B}${ordner}/index.html`); await m.waitForSelector('#generateCashQr', { state: 'attached' }); await m.waitForTimeout(2500);
      const r = await m.evaluate(async () => {
        const warte = (ms) => new Promise((x) => setTimeout(x, ms)), lies = () => JSON.parse(decodeURIComponent(escape(atob(el('cashQrPayload').value.slice(7)))));
        try { managerUnlocked = true; } catch (e) { /* */ }
        const setz = (wert, anzahl) => { const d = document.querySelector(`[data-denom="${wert}"]`); d.value = anzahl; d.dispatchEvent(new Event('input', { bubbles: true })); };
        const qr = async () => { el('generateCashQr').click(); await warte(120); return lies(); }, senden = async () => { el('sendCashDirect').click(); await warte(400); return el('sendCashDirectResult').textContent; };
        const kasse = (k) => { el('cashRegister').value = k; el('cashRegister').dispatchEvent(new Event('input', { bubbles: true })); el('cashRegister').dispatchEvent(new Event('change', { bubbles: true })); };
        const o = {}; kasse('KASSE-01'); el('cashType').value = 'topup'; el('cashEffectiveDate').value = localBusinessDate(); setz(20, 3); o.vorher = el('cashNeueUebergabe').hidden;
        const a = await qr(); o.code = el('cashQrPayload').value; o.kurz = el('cashKurzcode').textContent.trim(); o.t1 = await senden(); o.t2 = await senden(); const a2 = await qr(); o.gleich = [a.transferId, a2.transferId]; o.knopf = !el('cashNeueUebergabe').hidden;
        el('cashNeueUebergabe').click(); o.weg = el('cashNeueUebergabe').hidden && !el('cashQrPayload').value; const a3 = await qr(); o.code3 = el('cashQrPayload').value; o.neu = a3.transferId; o.neuTotal = a3.total;
        setz(20, 4); setz(20, 3); o.getippt = (await qr()).transferId; o.pruef = checksum(JSON.stringify((({ checksum: c, ...rest }) => rest)(lies()))) === lies().checksum;
        kasse('KASSETTE'); const k1 = await qr(); await senden(); const k2 = await qr(); o.kassette = [k1.transferId, k2.transferId, k1.scope]; return o;
      });
      const ids = q.map((x) => x.transferId); codes[ordner] = { r, q };
      const ueb = ordner.startsWith('schulung');   // die Schulung sendet bewusst nichts
      pr(`${ordner}: ${ueb ? 'QR-Code behält seine Kennung, gesendet wird nichts' : 'QR-Code und zweimal Direktversand tragen dieselbe Kennung'}`, r.gleich[0] === r.gleich[1] && (ueb ? !ids.length : ids[0] === r.gleich[0] && ids[1] === ids[0]), T([r.gleich, ids.slice(0, 2)]));
      if (!ueb) pr(`${ordner}: zweites Senden sagt, dass es nur einmal zählt`, /wird von der Kasse/.test(r.t1) && /war schon gesendet/.test(r.t2), r.t2);
      pr(`${ordner}: „weiteres Geld“ und jede Änderung beginnen eine neue Übergabe`, r.vorher && r.knopf && r.weg && r.neu !== r.gleich[0] && r.neuTotal === 60 && r.getippt !== r.neu && r.pruef, T(r).slice(0, 300));
      pr(`${ordner}: Geldkassette ebenso`, r.kassette[0] === r.kassette[1] && r.kassette[0] !== r.getippt && r.kassette[2] === 'split' && (ueb || ids[2] === r.kassette[0] && ids[3] === r.kassette[0]), T(r.kassette));
      pr(`${ordner}: keine Skriptfehler`, !m.js.length, m.js.join(' | ')); await m.context().close();
    }

    // ---- Kasse ----
    const kasse = async () => {
      const p = await fenster(); await p.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
      await p.goto(`${B}pos/index.html`); await p.waitForFunction(() => window.KCGutschein && window.KCMengenfenster && window.KCAufbau, null, { timeout: 60000 }); await p.waitForTimeout(1800);
      await p.addStyleTag({ content: '#fullscreenGate{display:none!important}' });
      await p.evaluate(() => {
        document.querySelectorAll('dialog[open]').forEach((d) => d.close());
        window.warte = (ms) => new Promise((x) => setTimeout(x, ms)); window.ein = () => toCents(closingSnapshot().cashIn);
        window.lang = async (code) => { el('cashDepositPayload').value = code; el('applyCashDeposit').disabled = false; el('applyCashDeposit').click(); await warte(80); return el('cashDepositResult').textContent; };
        window.kurz = async (code) => { el('cashShortCodeInput').value = code; el('applyCashShortCode').disabled = false; el('applyCashShortCode').click(); await warte(80); return el('cashShortCodeResult').textContent; };
        window.antwort = async (w) => { const d = document.getElementById('kcGleichesGeld'); if (!d) return null; const t = d.innerText; d.querySelector(`[data-wahl="${w}"]`).click(); await warte(80); return t; };
        window.mach = (total, art = 'topup') => { const q = { format: 'KC_CASH_TRANSFER', version: 4, transferId: crypto.randomUUID(), registerId: 'KASSE-01', type: art, time: new Date().toISOString(), effectiveDate: localBusinessDate(), breakdown: { [total]: 1 }, looseTotal: total, rollTotal: 0, total }; q.checksum = payloadChecksum(JSON.stringify(q)); return 'KCASH1:' + btoa(JSON.stringify(q)); };
        window.kz = (total) => { const z = '21' + String(total * 100).padStart(6, '0'); let q = 0; for (let i = 0; i < 8; i++) q += Number(z[i]) * (i + 2); return `2-1-${z.slice(2)}-${q % 10}`; };
      }); return p;
    };
    const p = await kasse(); const c = codes['pc-manager'];
    const a = await p.evaluate(async ({ code, code3, k }) => {
      const o = {}; await kurz(k); o.nachKurz = ein(); await lang(code); o.offen = ein(); o.frage = await antwort('spaeter'); o.spaeter = [ein(), el('cashDepositResult').textContent];
      await lang(code); await antwort('dasselbe'); o.dasselbe = [ein(), el('cashDepositResult').textContent]; o.nochmal = [await lang(code), !!document.getElementById('kcGleichesGeld'), ein()];
      await lang(code3); await antwort('weiteres'); o.weiteres = [ein(), el('cashDepositResult').textContent]; o.kurzNochmal = [await kurz(k), ein()]; return o;
    }, { code: c.r.code, code3: c.r.code3, k: await p.evaluate(() => kz(60)) });   // alter Kurzcode ohne Übergabe-Nummer (neue: tests/uebergabe-nummer.test.cjs)
    pr('Kasse: Kurzcode, dann QR-Code: Rückfrage, noch nichts gebucht', a.nachKurz === 6000 && a.offen === 6000 && /dasselbe Geld/.test(a.frage) && /60,00/.test(a.frage), T(a.frage));
    pr('Kasse: „Später“ bucht nichts und sagt es', a.spaeter[0] === 6000 && /nichts gebucht/.test(a.spaeter[1]), T(a.spaeter));
    pr('Kasse: „dasselbe Geld“ bucht nicht noch einmal, danach keine neue Frage', a.dasselbe[0] === 6000 && /Dasselbe Geld/.test(a.dasselbe[1]) && /bereits eingelesen/.test(a.nochmal[0]) && !a.nochmal[1] && a.nochmal[2] === 6000, T([a.dasselbe, a.nochmal]));
    pr('Kasse: „weiteres Geld“ bucht', a.weiteres[0] === 12000 && /gespeichert/.test(a.weiteres[1]) && /bereits/.test(a.kurzNochmal[0]) && a.kurzNochmal[1] === 12000, T([a.weiteres, a.kurzNochmal]));
    const u = await p.evaluate(async () => { const o = {}; let v = ein(); await lang(mach(35)); await kurz(kz(35)); o.umgekehrt = !!(await antwort('dasselbe')) && ein() - v; v = ein(); await lang(mach(40)); await lang(mach(40)); o.zweiVolle = [!!document.getElementById('kcGleichesGeld'), ein() - v]; v = ein(); await lang(mach(41)); await kurz(kz(42)); o.andererBetrag = [!!document.getElementById('kcGleichesGeld'), ein() - v]; return o; });
    pr('Kasse: umgekehrte Reihenfolge fragt auch', u.umgekehrt === 3500, T(u.umgekehrt));
    pr('Kasse: verschiedene Übergaben und andere Beträge buchen wie bisher ohne Frage', T(u.zweiVolle) === '[false,8000]' && T(u.andererBetrag) === '[false,8300]', T(u));
    const s = await p.evaluate(async () => {
      const orig = Storage.prototype.setItem, voll = (k) => { Storage.prototype.setItem = function (a, v) { if (this === localStorage && k.includes(a)) throw new DOMException('Failed to execute setItem', 'QuotaExceededError'); return orig.call(this, a, v); }; }, frei = () => { Storage.prototype.setItem = orig; };
      const o = {}; let v = ein(); const c1 = mach(51); voll(['kc_cash_movements']); o.nicht = [await lang(c1), ein() - v]; frei(); o.dann = [await lang(c1), ein() - v];
      v = ein(); const c2 = mach(52); voll(['kc_cash_used_transfers', 'kc_cash_import_audit']); o.gebucht = [await lang(c2), ein() - v, kcNachtragOffen() > 0]; frei(); kcNachtragVersuchen(); o.nachtrag = [kcNachtragOffen(), safeArray('kc_cash_used_transfers').length === new Set(safeArray('kc_cash_used_transfers')).size, safeArray('kc_cash_import_audit').at(-1).result, ein() - v, await lang(c2)]; return o;
    });
    pr('Speicher voll: nicht gebucht, deutsche Meldung, danach klappt es', /Speicher dieses Tablets ist voll.*NICHT gebucht/.test(s.nicht[0]) && s.nicht[1] === 0 && /gespeichert/.test(s.dann[0]) && s.dann[1] === 5100, T([s.nicht, s.dann]));
    pr('Speicher voll nach der Buchung: „gespeichert“, Rest wird nachgetragen', /gespeichert/.test(s.gebucht[0]) && s.gebucht[1] === 5200 && s.gebucht[2] && s.nachtrag[0] === 0 && s.nachtrag[1] && s.nachtrag[2] === 'accepted' && s.nachtrag[3] === 5200 && /bereits eingelesen/.test(s.nachtrag[4]), T([s.gebucht, s.nachtrag]));
    pr('Abschluss: Soll enthält jede Übergabe einmal', await p.evaluate(() => { const soll = ein(); return toCents(createClosing().payload.expectedCash) === soll && ein() === 0; }));
    pr('Kasse: keine Skriptfehler', !p.js.length, p.js.join(' | ')); await p.context().close();

    // ---- Direktübergabe vom Büro: 15-Sekunden-Abholung ----
    const d = await kasse(); let wartet = null; const quitt = [];
    await d.route(/\/kc-sync-cash-transfer(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: T({ ok: true, pending: wartet }) }));
    await d.route(/\/kc-sync-cash-transfer-ack/, (r) => { if (r.request().method() === 'POST') { quitt.push(r.request().postDataJSON().transferId); wartet = null; } return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }, body: '{"ok":true}' }); });
    const hole = (ms = 40000) => d.waitForSelector('#kcGleichesGeld', { timeout: ms }).then(() => true, () => false);
    await d.evaluate(() => kurz(kz(60))); wartet = { transferId: c.q[0].transferId, payload: c.q[0] };
    const gefragt = await hole(); const vor = await d.evaluate(() => ein()); await d.evaluate(() => antwort('dasselbe')); await d.waitForTimeout(500);
    pr('Direktübergabe nach Kurzcode: fragt nach; „dasselbe Geld“ wird quittiert, nicht gebucht', gefragt && vor === 6000 && (await d.evaluate(() => ein())) === 6000 && quitt.length === 1, T([gefragt, vor, quitt]));
    const drei = JSON.parse(Buffer.from(c.r.code3.slice(7), 'base64').toString('utf8')); await d.evaluate(() => { state.cart = []; addConfiguredProduct(PRODUCTS.find((q) => q.id === 'grot'), null); renderCart(); KCMengenfenster.zu(); }); wartet = { transferId: drei.transferId, payload: drei };
    const mitten = await hole(18000); await d.evaluate(() => { state.cart = []; renderCart(); }); const danach = await hole(); await d.evaluate(() => antwort('weiteres')); await d.waitForTimeout(500);
    pr('Direktübergabe: nie mitten im Bon fragen; „weiteres Geld“ bucht und quittiert', !mitten && danach && (await d.evaluate(() => ein())) === 12000 && quitt.length === 2, T([mitten, danach, quitt.length]));
    // Kassenfüllung mit Bestätigung („Übernehmen“): dieselbe Rückfrage
    let fuellung = null; const fquitt = []; const kopf = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
    await d.route(/\/kc-sync-finance-transfer(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: kopf, body: T({ ok: true, pending: fuellung }) }));
    await d.route(/\/kc-sync-finance-transfer-ack/, (r) => { if (r.request().method() === 'POST') { fquitt.push(r.request().postDataJSON().transferId); fuellung = null; } return r.fulfill({ status: 200, contentType: 'application/json', headers: kopf, body: '{"ok":true}' }); });
    const fuell = async (wahl) => {
      const q = await d.evaluate(() => JSON.parse(atob(mach(77).slice(7)))); fuellung = { transferId: q.transferId, payload: q };
      await d.evaluate(() => KCFinanceTransferKasse.pruefeAufUebergabe()); await d.waitForSelector('#kcFinanceTransferUebernehmen', { timeout: 30000 }); await d.evaluate(() => document.getElementById('kcFinanceTransferUebernehmen').click());
      const da = await hole(5000); await d.evaluate((w) => antwort(w), wahl); await d.waitForTimeout(6000); const r = [da, await d.evaluate(() => ein()), fquitt.length, await d.evaluate(() => !!document.getElementById('kcFinanceTransferOverlay'))];
      await d.evaluate(() => document.getElementById('kcFinanceTransferSpaeter')?.click()); return r;
    };
    await d.evaluate(() => kurz(kz(77))); const f0 = await d.evaluate(() => ein()); const fs1 = await fuell('spaeter'), fd = await fuell('dasselbe'), fw = await fuell('weiteres');
    pr('Kassenfüllung mit Bestätigung: „später“ lässt sie stehen, „dasselbe“ quittiert ohne Buchung, „weiteres“ bucht', T(fs1) === T([true, f0, 0, true]) && T(fd) === T([true, f0, 1, false]) && T(fw) === T([true, f0 + 7700, 2, false]), T([f0, fs1, fd, fw]));
    pr('Direktübergabe: keine Skriptfehler', !d.js.length, d.js.join(' | ')); await d.context().close();
  } catch (e) { pr('Ablauf ohne Abbruch', false, String((e && e.stack) || e)); }
  finally { await b.close(); server.close(); }
  console.log(`\n${n - f}/${n} bestanden${f ? `, ${f} FEHLER` : ''}`); process.exit(f ? 1 : 0);
})();
