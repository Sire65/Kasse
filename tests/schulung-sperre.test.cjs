// KC-SCHULUNG-SPERRE (17.12.2026) - die Schulungskasse nach dem Markt sperren, mit PIN wieder oeffnen.
//   - vor dem Stichtag: Schulung laeuft wie bisher
//   - ab dem Stichtag ueber das Internet (https): nur noch die Meldung; falsche PIN bleibt gesperrt, richtige oeffnet
//   - am Stand / in Tests (http, 127.0.0.1): nie gesperrt
//   - Sperre aus: Schulung laeuft, die Sperrseite fuehrt zurueck in die Schulung
// Echter Browser (Chromium), Dateien direkt aus dem Repository, kein Netz nach aussen. Aufruf: node tests/schulung-sperre.test.cjs
'use strict';
const fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const { pinHash, lesen } = require('../tools/schulung-sperre.cjs');
let fehler = 0;
const pruefe = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) fehler++; };
const lies = (p) => fs.readFileSync(path.join(W, p), 'utf8');

// ---------- Entscheidung ohne Browser ----------
global.window = undefined;
require('../schulung/pos/kc-schulung-sperre.js');
const { entscheide, ausDemInternet } = globalThis.KCSchulungSperre;
const C = { id: 'S1', aktiv: true, ab: '2027-01-01T00:00:00+01:00' };
const VOR = Date.parse('2026-12-31T23:59:00+01:00'), NACH = Date.parse('2027-01-01T00:01:00+01:00');
pruefe('vor dem Stichtag: offen', entscheide(C, VOR, true, null).grund === 'noch-nicht');
pruefe('ab dem Stichtag über das Internet: gesperrt', entscheide(C, NACH, true, null).gesperrt === true);
pruefe('ab dem Stichtag am Stand (nicht Internet): offen', entscheide(C, NACH, false, null).grund === 'nicht-internet');
pruefe('PIN-Freigabe derselben Saison: offen', entscheide(C, NACH, true, { id: 'S1' }).grund === 'pin-freigabe');
pruefe('PIN-Freigabe einer alten Saison: gesperrt', entscheide(C, NACH, true, { id: 'S0' }).gesperrt === true);
pruefe('Sperre aus: offen', entscheide({ ...C, aktiv: false }, NACH, true, null).grund === 'aus');
pruefe('keine oder kaputte Einstellungen: offen (Schulung darf daran nicht hängen)', !entscheide(null, NACH, true, null).gesperrt && !entscheide({ ...C, ab: 'x' }, NACH, true, null).gesperrt);
pruefe('Internet = https und nicht der eigene Rechner', ausDemInternet({ protocol: 'https:', hostname: 'beispiel.github.io' }) && !ausDemInternet({ protocol: 'http:', hostname: '192.168.178.79' }) && !ausDemInternet({ protocol: 'https:', hostname: 'localhost' }) && !ausDemInternet({ protocol: 'http:', hostname: '127.0.0.1' }));

// ---------- Dateien passen zusammen ----------
const echt = lesen();
const marke = 'kc-schulung-sperre-config.js?build=' + echt.build;
pruefe('Fassung der Einstellungen steht gleich in index.html, Sperrseite und Service Worker', ['index.html', 'schulung-gesperrt.html', 'service-worker.js'].every((n) => lies('schulung/pos/' + n).includes(marke)), marke);
const sw = lies('schulung/pos/service-worker.js');
pruefe('Sperrseite und Sperrskript sind ohne Netz verfügbar (Offline-Liste)', sw.includes('"./schulung-gesperrt.html"') && sw.includes('"./kc-schulung-sperre.js?build=1.1.0"') && sw.includes('"../shared/kc-krypto.js?build=1.1.0"'));
const html = lies('schulung/pos/index.html');
pruefe('Sperrskript lädt vor dem Programm', html.indexOf('kc-schulung-sperre.js') > 0 && html.indexOf('kc-schulung-sperre.js') < html.indexOf('ladeNacheinander(['));
pruefe('Einstellungen: PIN nur als Prüfsumme, Stichtag lesbar', /^[0-9a-f]{64}$/.test(echt.pinHash) && echt.pinSalz.length >= 16 && !('pin' in echt) && !isNaN(Date.parse(echt.ab)));
pruefe('Echte Kasse (pos/) hat keine Sperre', !lies('pos/index.html').includes('kc-schulung-sperre'));

// ---------- Browser ----------
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('  Browserteil übersprungen: Playwright nicht installiert'); process.exit(fehler ? 1 : 0); }
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
const TESTPIN = '4711';
const testConfig = (aktiv) => { const c = { ...echt, aktiv, pinSalz: 'testsalz', pinHash: pinHash('testsalz', TESTPIN) }; return 'window.KC_SCHULUNG_SPERRE_CONFIG = ' + JSON.stringify(c) + ';'; };

async function seite(browser, ursprung, zeit, aktiv = true) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', ignoreHTTPSErrors: true });
  await ctx.clock.install({ time: new Date(zeit) });
  await ctx.route(ursprung + '/**', (route) => {
    const rel = decodeURIComponent(new URL(route.request().url()).pathname);
    if (rel.endsWith('/kc-schulung-sperre-config.js')) return route.fulfill({ status: 200, contentType: 'text/javascript', body: testConfig(aktiv) });
    let f = path.join(W, rel);
    try { if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); } catch (e) { return route.fulfill({ status: 404, body: 'x' }); }
    route.fulfill({ status: 200, contentType: T[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  const p = await ctx.newPage();
  return { ctx, p };
}
const ort = (p) => new URL(p.url()).pathname.split('/').pop();
const warte = (p) => p.clock.runFor(1500).then(() => p.waitForLoadState('load')).catch(() => {});

(async () => {
  const b = await chromium.launch();
  const NETZ = 'https://schulung.test', STAND = 'http://127.0.0.1:8090';
  const START = '/schulung/pos/index.html?schulung=1';
  try {
    { const { ctx, p } = await seite(b, NETZ, '2026-12-31T12:00:00+01:00');
      await p.goto(NETZ + START); await warte(p);
      pruefe('Internet, 31.12.2026: Schulung läuft', ort(p) === 'index.html' && (await p.evaluate(() => KCSchulungSperre.stand().grund)) === 'noch-nicht' && (await p.locator('#moreBtn').count()) === 1);
      await p.clock.setFixedTime(new Date('2027-01-01T00:05:00+01:00')); await p.clock.runFor(61000); await p.waitForURL(/schulung-gesperrt\.html$/, { timeout: 5000 }).catch(() => {});
      pruefe('Tablet bleibt über Mitternacht an: Schulung sperrt sich von selbst', ort(p) === 'schulung-gesperrt.html');
      await ctx.close(); }

    { const { ctx, p } = await seite(b, NETZ, '2027-01-02T10:00:00+01:00');
      await p.goto(NETZ + START); await p.waitForURL(/schulung-gesperrt\.html$/, { timeout: 5000 }).catch(() => {});
      pruefe('Internet, 02.01.2027: statt der Kasse erscheint die Sperrseite', ort(p) === 'schulung-gesperrt.html');
      const text = await p.locator('main').innerText();
      pruefe('Meldung des Betreibers steht da', /Der Weihnachtsmarkt ist vorbei/.test(text) && /Schulungsversion nicht mehr/.test(text) && /neueste Version freigeschaltet/.test(text) && /schöne Zeit/.test(text));
      const standSoll = `Stand r${require('../tools/stand-setzen.cjs').kasseBuild().nummer}`;
      pruefe(`Programmstand steht auf der Sperrseite („${standSoll}“)`, await p.locator('#stand').isVisible() && (await p.locator('#stand').innerText()) === standSoll);
      pruefe('PIN-Feld erst nach Antippen', !(await p.locator('#pinForm').isVisible()));
      await p.click('#pinOeffnen'); await p.fill('#pinFeld', '0000'); await p.click('#pinOk'); await p.waitForFunction(() => !/^(|Wird geprüft …)$/.test(document.getElementById('pinMeldung').textContent));
      pruefe('falsche PIN: bleibt gesperrt, Meldung „PIN falsch“', ort(p) === 'schulung-gesperrt.html' && /PIN falsch/.test(await p.locator('#pinMeldung').innerText()));
      await p.goto(NETZ + '/schulung/index.html'); await p.waitForURL(/schulung-gesperrt\.html$/, { timeout: 5000 }).catch(() => {});
      pruefe('auch der Einstieg über schulung/ landet auf der Sperrseite', ort(p) === 'schulung-gesperrt.html');
      await p.click('#pinOeffnen'); await p.fill('#pinFeld', TESTPIN); await p.click('#pinOk'); await p.waitForURL(/index\.html\?schulung=1$/, { timeout: 5000 }).catch(() => {}); await warte(p);
      pruefe('richtige PIN: Schulung öffnet', ort(p) === 'index.html' && (await p.evaluate(() => KCSchulungSperre.stand().grund)) === 'pin-freigabe' && (await p.locator('#moreBtn').count()) === 1);
      await p.reload(); await warte(p);
      pruefe('Freigabe bleibt auf diesem Gerät erhalten', ort(p) === 'index.html');
      await ctx.close(); }

    { const { ctx, p } = await seite(b, STAND, '2027-01-02T10:00:00+01:00');
      await p.goto(STAND + START); await warte(p);
      pruefe('Stand-Netz/Test (http), 02.01.2027: nie gesperrt', ort(p) === 'index.html' && (await p.evaluate(() => KCSchulungSperre.stand().grund)) === 'nicht-internet');
      await ctx.close(); }

    { const { ctx, p } = await seite(b, NETZ, '2027-11-20T10:00:00+01:00', false);
      await p.goto(NETZ + '/schulung/pos/schulung-gesperrt.html'); await p.waitForURL(/index\.html\?schulung=1$/, { timeout: 5000 }).catch(() => {}); await warte(p);
      pruefe('Sperre aus (nächster Markt): Sperrseite führt zurück in die Schulung', ort(p) === 'index.html' && (await p.evaluate(() => KCSchulungSperre.stand().grund)) === 'aus');
      await ctx.close(); }
  } finally { await b.close(); }
  console.log(fehler ? `\n${fehler} FEHLER` : '\nAlles in Ordnung.');
  process.exit(fehler ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
