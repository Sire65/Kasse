/* r193 – KC-WECHSELGELD-UEBERGABE-NR: Jede Geldübergabe hat eine Nummer, auch im Kurzcode. Aufruf: node tests/uebergabe-nummer.test.cjs
   Dieselbe Übergabe zählt über jeden Weg genau einmal, ohne Rückfrage; gleiche Beträge aus verschiedenen Übergaben buchen beide. */
'use strict';
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..'), T = JSON.stringify;
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z !== '' ? '  [' + String(z).slice(0, 600) + ']' : ''}`); if (!b) f++; };
setTimeout(() => { console.log('FEHLER  Zeitlimit (5 min) überschritten'); process.exit(1); }, 5 * 60 * 1000).unref();
const TYP = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
pr('Test läuft in der Kassen-Prüfung (CI)', fs.readFileSync(path.join(W, '.github/workflows/kassen-marktbetrieb.yml'), 'utf8').includes('node tests/uebergabe-nummer.test.cjs'));

// ---- Rechenregel ----
require('../shared/kc-wechselgeld-nummer.js'); const K = globalThis.KCWechselgeldNr;
{
  let falsch = 0, versuche = 0, rund = 0;
  for (let i = 0; i < 400; i++) {
    const id = `id-${i}`, betrag = (i * 2437 % 999999 + 1) / 100, kasse = 1 + i % 8, code = K.kurzcode(i % 2 ? 'topup' : 'opening', kasse, betrag, id), g = K.lies(code);
    if (g.total === betrag && g.kasseZiffer === String(kasse) && g.art === (i % 2 ? 'topup' : 'opening') && g.nummer === K.nummer(id) && K.nummer(`KURZCODE-${g.ziffern}-2027-01-04`) === g.nummer) rund++;
    for (let s = 0; s < code.length; s++) if (code[s] !== '-') for (let d = 0; d < 10; d++) if (String(d) !== code[s]) { versuche++; try { K.lies(code.slice(0, s) + d + code.slice(s + 1)); falsch++; } catch (e) { /* richtig abgelehnt */ } }
  }
  pr('Kurzcode: erzeugen und lesen ergibt dasselbe', rund === 400, rund);
  pr('Kurzcode: jede einzelne falsch getippte Ziffer wird erkannt', falsch === 0 && versuche > 40000, `${falsch} von ${versuche}`);
  pr('Alter Kurzcode ohne Nummer wird weiter gelesen', (() => { let q = 0; [...'21060000'].forEach((z, i) => { q += Number(z) * (i + 2); }); const g = K.lies(`2-1-060000-${q % 10}`); return g.total === 600 && g.nummer === '' && g.ziffern === '21060000'; })());
  pr('Über 9.999,99 € gibt es keinen Kurzcode', K.kurzcode('topup', 1, 10000, 'x') === null);
  pr('Geldkassette: jeder Anteil trägt die Nummer der Kassette', K.nummer('abc#KASSE-01') === K.nummer('abc') && /^\d{4}$/.test(K.nummer('abc')));
}
(async () => {
  const server = http.createServer((q, r) => { const d = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(d, (e, x) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYP[path.extname(d)] || 'application/octet-stream' }); r.end(x); }); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const B = `http://127.0.0.1:${server.address().port}/`;
  const b = await chromium.launch({ args: ['--no-proxy-server'] });
  const fenster = async () => { const c = await b.newContext({ serviceWorkers: 'block', timezoneId: 'Europe/Berlin', viewport: { width: 1280, height: 800 } }); await c.route('**/*', (q) => (q.request().url().startsWith(B) ? q.continue() : q.abort())); await c.routeWebSocket(/.*/, (x) => x.close()); const p = await c.newPage(); p.js = []; p.on('pageerror', (e) => p.js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {})); return p; };
  try {
    const geld = {};   // ordner -> was die App erzeugt
    // ---- PC-Manager und Money Butler: dieselbe Nummer überall, bis sich etwas ändert ----
    for (const ordner of ['pc-manager', 'schulung/pc-manager', 'money-butler', 'schulung/money-butler']) {
      const m = await fenster(), mb = ordner.endsWith('money-butler'); await m.goto(`${B}${ordner}/index.html`); await m.waitForSelector(mb ? '#generate' : '#generateCashQr', { state: 'attached' }); await m.waitForTimeout(2500);
      const r = await m.evaluate(async (mb) => {
        const warte = (ms) => new Promise((x) => setTimeout(x, ms)), $ = (i) => document.getElementById(i), feld = mb ? 'data-value' : 'data-denom';
        try { managerUnlocked = true; } catch (e) { /* */ }
        const id = mb ? { kasse: 'register', datum: 'effectiveDate', los: 'generate', code: 'payload', kurz: 'kurzcode', nr: 'handoverNr', neu: 'neueUebergabe' } : { kasse: 'cashRegister', datum: 'cashEffectiveDate', los: 'generateCashQr', code: 'cashQrPayload', kurz: 'cashKurzcode', nr: 'cashResultNr', neu: 'cashNeueUebergabe' };
        const wirf = (e) => { e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
        const setz = (wert, n) => { const d = document.querySelector(`[${feld}="${wert}"]`); d.value = n; wirf(d); }, kasse = (k) => { $(id.kasse).value = k; wirf($(id.kasse)); };
        const los = async () => { $(id.los).disabled = false; $(id.los).click(); await warte(200); const code = $(id.code).value; return { code, id: code && JSON.parse(decodeURIComponent(escape(atob(code.slice(7))))).transferId, kurz: $(id.kurz).textContent.trim(), nr: $(id.nr).textContent, knopf: !$(id.neu).hidden }; };
        if (mb) document.querySelector('[data-type="topup"]').click(); else $('cashType').value = 'topup';
        kasse('KASSE-01'); $(id.datum).value = localBusinessDate(); wirf($(id.datum)); setz(20, 3); await warte(100);
        const o = { a: await los() }; o.b = await los(); $(id.neu).click(); await warte(100); o.leer = !$(id.code).value && $(id.neu).hidden; o.c = await los(); setz(20, 4); setz(20, 3); o.d = await los();
        kasse('KASSETTE'); setz(20, 6); await warte(200); o.k = await los(); o.k2 = await los(); return o;
      }, mb);
      geld[ordner] = r; const nr = K.nummer(r.a.id);
      pr(`${ordner}: zweimal erzeugt = dieselbe Übergabe, Nummer in Anzeige und Kurzcode`, r.a.id && r.a.id === r.b.id && r.a.knopf && r.a.nr === nr && r.a.kurz === K.kurzcode('topup', '1', 60, r.a.id) && r.a.kurz.split('-')[3] === nr, T([r.a.kurz, r.a.nr, r.b.nr]));
      pr(`${ordner}: „weiteres Geld“ und jede Änderung geben eine neue Übergabe`, r.leer && new Set([r.a.id, r.c.id, r.d.id]).size === 3, T([r.leer, r.a.nr, r.c.nr, r.d.nr]));
      const kk = (r.k.kurz.match(/\d-\d-\d{6}-\d{4}-\d/g) || []).map((x) => K.lies(x));
      pr(`${ordner}: Geldkassette: zwei Kurzcodes, eine Nummer, Summe stimmt`, r.k.id === r.k2.id && kk.length === 2 && kk.every((x) => x.nummer === K.nummer(r.k.id)) && Math.round((kk[0].total + kk[1].total) * 100) === 12000, r.k.kurz);
      pr(`${ordner}: keine Skriptfehler`, !m.js.length, m.js.join(' | ')); await m.context().close();
    }

    // ---- Kasse: dieselbe Übergabe über jeden Weg genau einmal, ohne Frage ----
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
    const p = await kasse();
    for (const ordner of ['pc-manager', 'money-butler']) {
      const g = geld[ordner];
      const r = await p.evaluate(async (g) => {
        const o = {}, frage = () => !!document.getElementById('kcGleichesGeld'); let v = ein();
        o.kurz = [await kurz(g.a.kurz), ein() - v]; o.voll = [await lang(g.a.code), ein() - v, frage()]; o.kurz2 = [await kurz(g.a.kurz), ein() - v];
        o.anderes = [await kurz(g.c.kurz), ein() - v, frage()]; o.voll3 = [await lang(g.c.code), ein() - v, frage()];
        v = ein(); o.umgekehrt = [await lang(g.d.code), await kurz(g.d.kurz), ein() - v, frage()];
        const kk = g.k.kurz.match(/\d-\d-\d{6}-\d{4}-\d/g)[0]; v = ein(); await kurz(kk); o.kass = [Math.round(Number(kk.split('-')[2])), ein() - v]; o.kassVoll = [await lang(g.k.code), ein() - v, frage()]; return o;
      }, g);
      pr(`Kasse/${ordner}: Kurzcode bucht und nennt die Übergabe-Nummer`, r.kurz[1] === 6000 && r.kurz[0].includes(`Übergabe-Nr. ${g.a.nr}`), r.kurz[0]);
      pr(`Kasse/${ordner}: danach QR-Code und nochmal Kurzcode: abgelehnt, keine Frage`, /bereits eingelesen/.test(r.voll[0]) && r.voll[1] === 6000 && !r.voll[2] && r.kurz2[1] === 6000, T([r.voll, r.kurz2]));
      pr(`Kasse/${ordner}: zweite Nachfüllung mit gleichem Betrag bucht ohne Frage, auch nur einmal`, r.anderes[1] === 12000 && !r.anderes[2] && r.voll3[1] === 12000 && !r.voll3[2], T([r.anderes, r.voll3]));
      pr(`Kasse/${ordner}: erst QR-Code, dann Kurzcode: nur einmal`, r.umgekehrt[2] === 6000 && /bereits eingelesen/.test(r.umgekehrt[1]) && !r.umgekehrt[3], T(r.umgekehrt));
      pr(`Kasse/${ordner}: Geldkassette per Kurzcode und QR-Code: nur einmal`, r.kass[0] === r.kass[1] && r.kass[0] > 0 && r.kassVoll[1] === r.kass[0] && !r.kassVoll[2], T([r.kass, r.kassVoll]));
    }
    // Eingabefelder am Tablet: fünf Kästchen, alter Code mit leerer Nummer
    const felder = async (code) => { const t = code.split('-'), alt = t.length === 4; const w = { kcKurz1: t[0], kcKurz2: t[1], kcKurz3: t[2], kcKurzNr: alt ? '' : t[3], kcKurz4: t[t.length - 1] };
      return p.evaluate((w) => { for (const [k, v] of Object.entries(w)) { const e = document.getElementById(k); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); } return [document.getElementById('cashShortCodeInput').value, document.getElementById('applyCashShortCode').disabled, document.getElementById('kcKurzText').textContent]; }, w); };
    await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); document.getElementById('cashDepositDialog').showModal(); }); await p.waitForTimeout(500);
    const neu = K.kurzcode('topup', 1, 12.34, 'feld'), f1 = await felder(neu), f2 = await felder(neu.slice(0, -1) + (Number(neu.slice(-1)) + 1) % 10), alt = await p.evaluate(() => kz(15)), f3 = await felder(alt);
    pr('Eingabefelder: neuer Kurzcode mit Nummer', f1[0] === neu && !f1[1] && f1[2].includes(`Übergabe-Nr. ${K.nummer('feld')}`), T(f1));
    pr('Eingabefelder: falsche Prüfziffer bleibt gesperrt', f2[1] && /stimmt nicht/.test(f2[2]), T(f2));
    pr('Eingabefelder: alter Kurzcode ohne Nummer geht weiter', f3[0] === alt && !f3[1], T(f3));
    const eng = await p.evaluate(() => { const d = document.getElementById('cashDepositDialog'); return [d.scrollWidth, d.clientWidth]; }); pr('Eingabefelder passen ins Fenster', eng[0] <= eng[1] + 1, T(eng));
    pr('Kasse: keine Skriptfehler', !p.js.length, p.js.join(' | '));
    pr('Abschluss: Soll enthält jede Übergabe einmal', await p.evaluate(() => { const soll = ein(); return toCents(createClosing().payload.expectedCash) === soll && ein() === 0; })); await p.context().close();
    for (const d of ['pos', 'schulung/pos']) pr(`${d}: Rechenregel in Seite und Zwischenspeicher`, ['index.html', 'service-worker.js'].every((x) => fs.readFileSync(path.join(W, d, x), 'utf8').includes('../shared/kc-wechselgeld-nummer.js?build=1.0.0')));
    pr('Schulung: gleiche Rechenregel', fs.readFileSync(path.join(W, 'shared/kc-wechselgeld-nummer.js'), 'utf8') === fs.readFileSync(path.join(W, 'schulung/shared/kc-wechselgeld-nummer.js'), 'utf8'));
  } catch (e) { pr('Ablauf ohne Abbruch', false, String((e && e.stack) || e)); }
  finally { await b.close(); server.close(); }
  console.log(`\n${n - f}/${n} bestanden${f ? `, ${f} FEHLER` : ''}`); process.exit(f ? 1 : 0);
})();
