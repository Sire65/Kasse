// KC-PCM-LIVE-EINFACH (10.12.2026, Befund Hansi am Stand-PC: „Warum kommt jede Buchung 2 x im Live Monitor“).
// In Supabase stand jedes Ereignis nur einmal - doppelt war nur die Anzeige. Ursache: beim Wiederverbinden (Bildschirm wieder an)
// war die alte WebSocket-Verbindung noch im Schließen; ihr spätes onclose startete eine zweite neue Verbindung, die erste neue
// blieb offen -> jedes Ereignis kam über zwei Verbindungen an. Dieser Test stellt genau das nach (nachgebauter WebSocket im
// echten PC-Manager im Browser, ohne Netz nach außen) und prüft außerdem: Verlauf + live kein Doppel, Wiederverbinden geht weiter.
// Aufruf: node tests/live-monitor-einfach.test.cjs
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(W, p), 'utf8');
let fehler = 0;
const pruefe = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) fehler++; };

// --- statisch ---
const lm = read('pc-manager/kc-live-monitor.js');
pruefe('Schulung und echter PC-Manager nutzen denselben Live-Monitor', read('schulung/pc-manager/kc-live-monitor.js') === lm);
pruefe('Version 0.7.5', lm.includes("version: '0.7.5'"));
for (const d of ['pc-manager', 'schulung/pc-manager']) pruefe(`${d}: Build 0.7.5 in der Seite`, read(d + '/index.html').includes('kc-live-monitor.js?build=0.7.5'));
pruefe('alte Verbindung wird abgehängt, nur die neueste darf neu verbinden', lm.includes("s.onclose = () => { if (s === ws) scheduleReconnect(); };") && lm.includes('if (s !== ws) return;'));

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('  ueberspringen: Playwright nicht installiert'); return ende(); }
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const server = http.createServer((q, res) => {
    let f = path.join(W, decodeURIComponent(q.url.split('?')[0]));
    try { if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); } catch (e) { res.writeHead(404); return res.end(); }
    fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const browser = await chromium.launch({ args: ['--no-proxy-server'] });
  try {
    const seite = await browser.newPage();
    const errs = []; seite.on('pageerror', (e) => errs.push(e.message));
    const vorher = new Date(Date.now() - 60000).toISOString();
    const verlaufsEreignis = { type: 'sale', receivedAt: vorher, payload: { registerId: 'KASSE-01', operator: 'Test', total: 3 } };
    await seite.route('**/*', (rt) => {
      const u = new URL(rt.request().url());
      if (u.hostname === '127.0.0.1' && String(u.port) === String(port)) return rt.continue();
      if (u.port === '47392' && u.pathname === '/live-event-log') return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ events: [verlaufsEreignis] }) });
      if (u.port === '47392' && u.pathname === '/kassen-verbindungen') return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ kassen: [{ kasse: 'KASSE-01', gekoppelt: true }] }) });
      if (u.port === '47392') return rt.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
      return rt.abort();
    });
    // Nachgebauter WebSocket: wir bestimmen, wann eine Verbindung auf- und zugeht.
    await seite.addInitScript(() => {
      try { localStorage.setItem('kcm_registers', JSON.stringify([{ id: 'KASSE-01', name: 'Kasse 1', active: true }])); } catch (e) { /* */ }
      window.__ws = [];
      class FakeWS {
        constructor(url) { this.url = url; this.readyState = 0; window.__ws.push(this);
          setTimeout(() => { if (this.readyState === 0) { this.readyState = 1; this.onopen && this.onopen({}); } }, 10); }
        send() {}
        close() { if (this.readyState >= 2) return; this.readyState = 2; setTimeout(() => { this.readyState = 3; this.onclose && this.onclose({}); }, 10); }
        // Server schließt, Ende kommt verzögert (wie nach Standby/Bildschirm aus)
        langsamWeg(ms) { this.readyState = 2; setTimeout(() => { this.readyState = 3; this.onclose && this.onclose({}); }, ms); }
      }
      FakeWS.CONNECTING = 0; FakeWS.OPEN = 1; FakeWS.CLOSING = 2; FakeWS.CLOSED = 3;
      window.WebSocket = FakeWS;
      window.__senden = (evt) => { const d = JSON.stringify(evt); window.__ws.filter((w) => w.url.includes('/live-monitor') && w.readyState === 1).forEach((w) => w.onmessage && w.onmessage({ data: d })); };
      window.__offen = () => window.__ws.filter((w) => w.url.includes('/live-monitor') && w.readyState === 1).length;
    });
    await seite.goto(`http://127.0.0.1:${port}/pc-manager/index.html`, { waitUntil: 'domcontentloaded' });
    await seite.waitForFunction(() => window.KCLiveMonitor && window.KCLiveMonitor.version === '0.7.5', null, { timeout: 15000 });
    await seite.waitForFunction(() => window.__offen() === 1, null, { timeout: 10000 });
    // Live-Monitor-Seite öffnen (lädt den Verlauf)
    await seite.evaluate(() => document.querySelector('.nav[data-view="live-monitor"]')?.click());
    const zahl = () => seite.evaluate(() => { const t = document.getElementById('kcLiveCounter')?.textContent || ''; const m = t.match(/(\d+) Ereignis/); return m ? Number(m[1]) : -1; });
    await seite.waitForFunction(() => /1 Ereignis in dieser Sitzung/.test(document.getElementById('kcLiveCounter')?.textContent || ''), null, { timeout: 10000 });
    pruefe('Verlauf geladen: 1 Ereignis', (await zahl()) === 1);

    // 1. Dasselbe Ereignis kommt noch einmal live (während/nach dem Nachladen) → nicht doppelt
    await seite.evaluate((e) => window.__senden(e), verlaufsEreignis);
    await seite.waitForTimeout(200);
    pruefe('Ereignis aus dem Verlauf kommt nochmal live → bleibt 1', (await zahl()) === 1, String(await zahl()));

    // 2. Genau der Befund: alte Verbindung im Schließen, Bildschirm wieder an, spätes onclose der alten Verbindung
    await seite.evaluate(() => { const w = window.__ws.filter((x) => x.url.includes('/live-monitor')).pop(); w.langsamWeg(400); document.dispatchEvent(new Event('visibilitychange')); });
    await seite.waitForTimeout(2500); // länger als der Wiederverbindungs-Takt (1,2 s)
    const offen = await seite.evaluate(() => window.__offen());
    pruefe('nach „Bildschirm wieder an“: genau EINE offene Verbindung', offen === 1, `offen: ${offen}`);
    const jetzt = new Date().toISOString();
    await seite.evaluate((t) => window.__senden({ type: 'sale', receivedAt: t, payload: { registerId: 'KASSE-01', operator: 'Pumuckl', total: 3 } }), jetzt);
    await seite.waitForTimeout(200);
    pruefe('eine Buchung erscheint genau einmal (vorher 2×)', (await zahl()) === 2, String(await zahl()));

    // 3. Doppelt gesendet (z. B. zwei Wege) → trotzdem einmal; ein anderes Ereignis gleicher Art → zählt
    await seite.evaluate((t) => window.__senden({ type: 'sale', receivedAt: t, payload: { registerId: 'KASSE-01', operator: 'Pumuckl', total: 3 } }), jetzt);
    await seite.evaluate(() => window.__senden({ type: 'sale', receivedAt: new Date(Date.now() + 5).toISOString(), payload: { registerId: 'KASSE-01', operator: 'Pumuckl', total: 3 } }));
    await seite.waitForTimeout(200);
    pruefe('gleiches Ereignis zweimal → einmal; neue Buchung (andere Zeit) → zählt', (await zahl()) === 3, String(await zahl()));

    // 4. Normales Wiederverbinden funktioniert weiter
    await seite.evaluate(() => window.__ws.filter((x) => x.url.includes('/live-monitor') && x.readyState === 1).forEach((w) => w.langsamWeg(10)));
    await seite.waitForFunction(() => window.__offen() === 1, null, { timeout: 5000 }).catch(() => {});
    pruefe('Verbindung weg → verbindet von selbst neu (eine Verbindung)', (await seite.evaluate(() => window.__offen())) === 1);
    await seite.evaluate(() => window.__senden({ type: 'storno', receivedAt: new Date().toISOString(), payload: { registerId: 'KASSE-01', total: -3 } }));
    await seite.waitForTimeout(200);
    pruefe('nach dem Neuverbinden kommen Ereignisse an', (await zahl()) === 4, String(await zahl()));
    pruefe('keine Seitenfehler', errs.length === 0, errs.slice(0, 2).join(' | '));
    await seite.close();
  } finally { await browser.close(); server.close(); }
  ende();
})().catch((e) => { console.error(e); fehler++; ende(); });
function ende() { console.log(fehler ? `\n${fehler} Fehler` : '\nLive-Monitor ohne Doppel (KC-PCM-LIVE-EINFACH): alle Prüfungen bestanden'); process.exit(fehler ? 1 : 0); }
