'use strict';
// Gemeinsamer Start für fotos.cjs und bauen.cjs: lokaler Webserver (Port ab 8900) und Chromium ohne Netz.
// PFLICHT (KC-TESTS-OHNE-ECHTSERVER): Kein Aufruf darf einen echten Server erreichen. Deshalb
//   1. Chromium ohne Proxy und mit Namensauflösung der bekannten Dienste auf 0.0.0.0,
//   2. jede Anfrage, die nicht an localhost/127.0.0.1 geht oder data:/blob:/file: ist, wird abgebrochen.
const http = require('http'), fs = require('fs'), path = require('path');
const WURZEL = path.join(__dirname, '..', '..');
const SPERRE = '--host-resolver-rules=MAP *.supabase.co 0.0.0.0, MAP *.supabase.com 0.0.0.0, MAP *.workers.dev 0.0.0.0, MAP *.github.io 0.0.0.0, MAP api.github.com 0.0.0.0';
const ERLAUBT = (u) => /^(data:|blob:|file:)/.test(u) || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(u);
const ARTEN = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.cjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };

function server() {
  const s = http.createServer((q, r) => {
    const roh = decodeURIComponent(q.url.split('?')[0]);
    const p = path.normalize(path.join(WURZEL, roh));
    if (!p.startsWith(WURZEL)) { r.writeHead(403); return r.end(); }
    fs.readFile(p, (e, d) => {
      if (e) { r.writeHead(404); return r.end('nicht da'); }
      r.writeHead(200, { 'Content-Type': ARTEN[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d);
    });
  });
  return new Promise((ok, nein) => {
    let port = 8900;
    const versuch = () => { s.once('error', (e) => { if (e.code === 'EADDRINUSE' && port < 8999) { port++; versuch(); } else nein(e); }); s.listen(port, '127.0.0.1', () => ok({ s, port })); };
    versuch();
  });
}

async function browser() {
  const { chromium } = require('playwright');
  return chromium.launch({ args: ['--no-proxy-server', SPERRE] });
}

async function sperreNetz(seite, protokoll) {
  await seite.route('**/*', (r) => {
    const u = r.request().url();
    if (ERLAUBT(u)) return r.continue();
    if (protokoll) protokoll.push(u);
    return r.abort();
  });
}

module.exports = { WURZEL, server, browser, sperreNetz, ERLAUBT };
