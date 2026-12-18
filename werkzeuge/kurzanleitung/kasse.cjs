// Kurzanleitung Bilderrechner – gemeinsamer Unterbau fuer die Bildschirmfotos.
// Startet einen kleinen Webserver NUR auf 127.0.0.1 (liefert das Repository aus), oeffnet die Kasse in Chromium,
// sperrt jede Anfrage, die nicht an localhost geht, und stellt die Uhr fest. Es wird nie ein echter Server angesprochen.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const WURZEL = path.join(__dirname, '..', '..');
const PORT = 8964;
const TYP = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ico': 'image/x-icon' };
// Feste Uhrzeit: Freitag, 11.12.2026, 15:10 Uhr (Markttag mit Buehnenprogramm, keine Happy Hour)
const UHR = new Date('2026-12-11T15:10:00+01:00');

function server() {
  const s = http.createServer((q, r) => {
    const p = path.normalize(path.join(WURZEL, decodeURIComponent(q.url.split('?')[0])));
    if (!p.startsWith(WURZEL)) { r.writeHead(403); return r.end(); }
    fs.readFile(p, (e, d) => {
      if (e) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { 'Content-Type': TYP[path.extname(p).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      r.end(d);
    });
  });
  return new Promise(ok => s.listen(PORT, '127.0.0.1', () => ok(s)));
}

// master = Grundeinstellung der Kasse (nur Beispielwerte), speicher = weitere localStorage-Eintraege
async function oeffnen(browser, { master = {}, speicher = {}, breite = 1280, hoehe = 800, seite = 'pos/index.html', uhr = UHR } = {}) {
  const ctx = await browser.newContext({ viewport: { width: breite, height: hoehe }, deviceScaleFactor: 2, hasTouch: true, locale: 'de-DE', timezoneId: 'Europe/Berlin', serviceWorkers: 'block' });
  const gesperrt = [];
  await ctx.route('**/*', route => {
    const u = route.request().url();
    if (/^(data:|blob:|about:)/.test(u) || /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u)) return route.continue();
    gesperrt.push(u); return route.abort();
  });
  const p = await ctx.newPage();
  const fehler = []; p.on('pageerror', e => fehler.push(e.message));
  await p.clock.install({ time: uhr });
  await p.addInitScript(() => { try { window.speechSynthesis.speak = () => {}; } catch (e) {} });
  // Kein echtes Vollbild: sonst laesst sich die Fenstergroesse fuer hohe Fenster nicht mehr aendern
  await p.addInitScript(() => { try { Element.prototype.requestFullscreen = function () { return Promise.resolve(); }; } catch (e) {} });
  await p.addInitScript(([m, sp]) => {
    if (sessionStorage.getItem('kurzanleitung-start')) return; sessionStorage.setItem('kurzanleitung-start', '1');
    localStorage.setItem('kc_master_v040', JSON.stringify(m));
    localStorage.setItem('kc_offers_v100', '[]');
    for (const k of Object.keys(sp)) localStorage.setItem(k, typeof sp[k] === 'string' ? sp[k] : JSON.stringify(sp[k]));
  }, [Object.assign({ registerId: 'KASSE-01', pinLockEnabled: false, trainingMode: true }, master), speicher]);
  await p.goto(`http://127.0.0.1:${PORT}/${seite}`);
  await warte(p, 3500);
  return { p, ctx, fehler, gesperrt };
}
// Die Uhr steht fest – Wartezeiten laufen deshalb ueber die gestellte Uhr UND echte Zeit (Bilder laden, Animationen).
async function warte(p, ms) { await p.clock.runFor(ms); await new Promise(r => setTimeout(r, Math.min(ms, 700))); }

module.exports = { server, oeffnen, warte, WURZEL, PORT, UHR, chromium };
