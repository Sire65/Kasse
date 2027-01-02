// KC-SCHULUNG-SPERRE-FRISCH (02.01.2027, Betreiber: „Das Passwort von gestern nimmt er nicht mehr“): Ein gesperrtes Tablet mit altem
// Stand muss eine neue PIN sofort annehmen und sich selbst aktualisieren. Echter Programmspeicher (Service Worker) über https auf
// diesem Rechner, kein Netz nach außen. Aufruf: node tests/schulung-sperre-neue-pin.test.cjs
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), https = require('https');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { pinHash, lesen } = require('../tools/schulung-sperre.cjs');
const W = path.join(__dirname, '..'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-sperre-'));
let fehler = 0, n = 0;
const pruefe = (t, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${t}${z ? '  [' + z + ']' : ''}`); if (!b) fehler++; };
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const echt = lesen(), JAHR = { id: 'S1', aktiv: true, ab: '2020-01-01T00:00:00+01:00' };
const STAENDE = {
  alt: { build: '9.0.0', ...JAHR, pin: '1111' },
  neu: { build: '9.0.1', ...JAHR, pin: '2222' },
  saison: { build: '9.0.2', ...JAHR, id: 'S2', pin: '3333' },
  aus: { build: '9.0.3', ...JAHR, aktiv: false, pin: '3333' }
};
const DATEI = 'kc-schulung-sperre-config.js', SEITE = 'schulung-gesperrt.html', LAGER = 'kc.schulung.sperre.freigabe.v1';
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', TMP + '/k.pem', '-out', TMP + '/z.pem', '-days', '2', '-subj', '/CN=schulung.test'], { stdio: 'ignore' });
let stand = 'alt', netz = true;
const server = https.createServer({ key: fs.readFileSync(TMP + '/k.pem'), cert: fs.readFileSync(TMP + '/z.pem') }, (q, r) => {
  if (!netz) return q.socket.destroy();
  let f = path.join(W, decodeURIComponent(new URL(q.url, 'https://x').pathname)); if (f.endsWith(path.sep)) f += 'index.html';
  const s = STAENDE[stand], name = path.basename(f);
  let d; try { d = fs.readFileSync(f); } catch (e) { r.writeHead(404); return r.end(); }
  if (name === DATEI) d = 'window.KC_SCHULUNG_SPERRE_CONFIG = ' + JSON.stringify({ ...echt, ...s, pin: undefined, pinSalz: 'salz', pinHash: pinHash('salz', s.pin) }, null, 2) + ';\n';
  else if (/\.(html|js)$/.test(name)) d = String(d).split(`${DATEI}?build=${echt.build}`).join(`${DATEI}?build=${s.build}`);
  r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'max-age=600' }); r.end(d);
});
async function geraet(name, tun) {
  const c = await chromium.launchPersistentContext(path.join(TMP, name), { ignoreHTTPSErrors: true, viewport: { width: 1280, height: 800 },
    args: ['--ignore-certificate-errors', '--host-resolver-rules=MAP schulung.test 127.0.0.1', '--proxy-server=direct://'] });
  const p = c.pages()[0], B = `https://schulung.test:${server.address().port}/schulung/pos/`;
  const G = { p, ort: () => new URL(p.url()).pathname.split('/').pop(), fassung: () => p.evaluate(() => window.KC_SCHULUNG_SPERRE_CONFIG?.build).catch(() => ''),
    bis: async (f, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await Promise.resolve(f()).catch(() => false)) return true; await new Promise((x) => setTimeout(x, 200)); } return false; },
    start: () => p.goto(B + 'index.html?schulung=1').catch(() => {}),
    pin: async (w) => { if (!(await p.isVisible('#pinForm'))) await p.click('#pinOeffnen'); await p.fill('#pinFeld', w); await p.click('#pinOk'); } };
  try {
    // Dezember: Schulung mit altem Stand eingerichtet, danach gesperrt
    stand = 'alt'; netz = true;
    await p.goto(B + SEITE); await p.evaluate((l) => localStorage.setItem(l, '{"id":"S1"}'), LAGER); await G.start();
    await G.bis(() => p.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.active && !!navigator.serviceWorker.controller), 30000);
    await p.evaluate((l) => localStorage.removeItem(l), LAGER);
    await tun(G);
  } catch (e) { pruefe(name + ': ' + String(e.message).split('\n')[0], false); } finally { await c.close(); }
}
const gesperrt = (G) => G.bis(() => G.ort() === SEITE), offen = (G) => G.bis(() => G.ort() === 'index.html', 9000);

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  await geraet('a', async (G) => {
    stand = 'neu'; await G.start(); await gesperrt(G);
    pruefe('Tablet mit altem Stand: Sperrseite kommt noch aus dem Speicher', (await G.fassung()) === '9.0.0', await G.fassung());
    await G.pin('1111'); await G.bis(() => G.p.evaluate(() => /falsch/.test(document.getElementById('pinMeldung').textContent)), 8000);
    pruefe('Alte PIN gilt mit Internet sofort nicht mehr', G.ort() === SEITE);
    await G.pin('2222');
    pruefe('Neue PIN öffnet sofort, ohne Neustart', await offen(G), G.ort());
    await G.p.waitForTimeout(5000);
    pruefe('Keine Kopien der frischen Abfrage im Programmspeicher', (await G.p.evaluate(async () => { let z = 0; for (const k of await caches.keys()) z += (await (await caches.open(k)).keys()).filter((r) => r.url.includes('?frisch=')).length; return z; })) === 0);
  });
  await geraet('b', async (G) => {
    stand = 'neu'; await G.start(); await gesperrt(G);
    pruefe('Sperrseite stellt sich offen gelassen selbst auf den neuen Stand um', await G.bis(async () => (await G.fassung()) === '9.0.1', 40000), await G.fassung());
    netz = false; await G.p.reload().catch(() => {});
    await G.pin('2222');
    pruefe('Ohne Netz gilt die gespeicherte PIN', await offen(G), G.ort());
  });
  await geraet('c', async (G) => {
    stand = 'saison'; await G.start(); await gesperrt(G); await G.pin('3333');
    pruefe('Neue Saison und neue PIN: alter Stand sperrt nicht gleich wieder', await offen(G) && await G.p.waitForTimeout(2000).then(() => G.ort() === 'index.html'), G.ort());
  });
  await geraet('d', async (G) => {
    stand = 'aus'; await G.start();
    pruefe('Sperre im Internet aufgehoben: Schulung öffnet ohne PIN', await G.bis(async () => G.ort() === 'index.html' && (await G.p.evaluate(() => !KCSchulungSperre.stand().gesperrt)), 15000), G.ort());
  });
  server.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log(`\n${n - fehler}/${n} bestanden`); process.exit(fehler ? 1 : 0);
})();
