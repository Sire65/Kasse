/* KC-DIAGNOSE-ZUHAUSE (r204, Wunsch Betreiber 31.12.2026): „Verbindungen prüfen“ sagt zu Hause verständlich, was los ist.
   Kein „schwarzes Fenster“, kein „HTTP 503“, kein „in Ordnung“ bei alten Werten, keine Sekunden-Millionen; einziger Stand wird nach dem Anmelden sofort gewählt. */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..');
let n = 0, f = 0; const pr = (t, ok, info = '') => { n++; if (!ok) f++; console.log(`${ok ? '✅' : '❌'} ${t}${ok || !info ? '' : ' – ' + info}`); };
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
(async () => {
  pr('Schulung hat dieselbe Datei', fs.readFileSync(path.join(W, 'pc-manager/kc-verbindungsdiagnose.js'), 'utf8') === fs.readFileSync(path.join(W, 'schulung/pc-manager/kc-verbindungsdiagnose.js'), 'utf8'));
  const server = http.createServer((q, r) => {
    const u = q.url.split('?')[0];
    if (u === '/kc-kassen-start/modus') { r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end('{"modus":"zuhause"}'); }
    fs.readFile(path.join(W, decodeURIComponent(u)), (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(u)] || 'application/octet-stream' }); r.end(d); });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const basis = `http://127.0.0.1:${server.address().port}/`;
  const b = await require('playwright').chromium.launch({ args: ['--no-proxy-server'] });
  try {
    const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 950 }, timezoneId: 'Europe/Berlin' });
    await c.route('**/*', (q) => (q.request().url().startsWith(basis) ? q.continue() : q.request().url().includes('/rest/v1/') ? q.fulfill({ status: 200, body: '{}', headers: { 'Access-Control-Allow-Origin': '*' } }) : q.abort())); await c.routeWebSocket(/.*/, (x) => x.close());
    const p = await c.newPage(), js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
    await p.goto(basis + 'pc-manager/index.html'); await p.waitForFunction(() => window.KCVerbindungsdiagnose && window.KCFernmodus && window.KCSupabase, null, { timeout: 30000 }); await p.waitForTimeout(2500);
    // Lage: was die Datenbank über den Stand sagt
    await p.evaluate(() => {
      managerUnlocked = true; document.body.classList.remove('manager-locked'); document.querySelectorAll('dialog[open]').forEach((d) => d.close());
      window.lage = { an: false, staende: [], sek: 0, k1: 0, k2: null, weg: false }; localStorage.removeItem('kc_fernmodus_stand');
      KCSupabase.istAngemeldet = () => lage.an;
      KCSupabase.rufeFunktionAuf = async (name) => {
        if (lage.weg) throw new Error('Failed to fetch');
        if (name === 'kc_stand_liste') return lage.staende.map((s) => ({ standId: s, name: 'Markt ' + s, sekundenSeitMeldung: lage.sek }));
        if (name === 'kc_stand_spiegel') return { vorhanden: !lage.leer, sekundenAlt: lage.sek, sekundenSeitMeldung: lage.sek, inhalt: lage.leer ? null : { managerLaeuft: true, kassen: registers.slice(0, 2).map((r, i) => ({ kasse: r.id, gekoppelt: true, zuletztGemeldetVorSek: [lage.k1, lage.k2][i] })) } };
        return null;
      };
    });
    const miss = (l) => p.evaluate(async (l) => {
      Object.assign(lage, { weg: false, leer: false }, l);
      if (l.stand !== undefined) { if (l.stand) KCFernmodus.waehleStand({ standId: l.stand, name: 'Markt ' + l.stand }); else for (const k of Object.keys(localStorage)) if (/"standId"/.test(localStorage.getItem(k))) localStorage.removeItem(k); }
      if (!document.getElementById('kcdiagDialog')?.open) KCVerbindungsdiagnose.oeffne();
      await KCVerbindungsdiagnose.pruefeAlles();
      const z = [...document.querySelectorAll('.kcdiag-zeile')].map((x) => ({ titel: x.querySelector('b').textContent, wort: x.querySelector('.kcdiag-wort').textContent, zeichen: x.querySelector('.kcdiag-zeichen').textContent, text: x.textContent.replace(/\s+/g, ' ') }));
      return { z, stand: z[0], k1: z[1], k2: z[2], alles: document.getElementById('kcdiagListe').textContent, bericht: KCVerbindungsdiagnose.berichtAlsText() };
    }, l);
    const sauber = (r) => !/schwarze|HTTP 503|undefined|NaN|null|Port 47392|vor \d{4,} s/.test(r.alles + r.bericht);

    let r = await miss({ stand: '' });
    pr('nicht angemeldet: sagt genau das und was zu tun ist', r.stand.wort === 'nicht angemeldet' && /→ .*anmelden/.test(r.stand.text) && sauber(r), JSON.stringify(r.stand));
    pr('oben steht, dass der PC-Manager zu Hause läuft, auch im Bericht', /läuft zu Hause/.test(r.alles) && /läuft zu Hause/.test(r.bericht));
    pr('Kassen sind dann „unbekannt“, nicht gestört', r.k1.wort === 'unbekannt' && r.k2.wort === 'unbekannt', JSON.stringify(r.k1));
    r = await miss({ an: true, staende: ['A', 'B'] });
    pr('zwei Stände: „kein Stand ausgewählt“ statt HTTP 503', r.stand.wort === 'kein Stand ausgewählt' && sauber(r), JSON.stringify(r.stand));
    await p.waitForTimeout(5200);
    r = await miss({ staende: ['A'], sek: 1129934, k1: 100 });
    pr('ein einziger Stand wird sofort selbst gewählt', /Markt A/.test(r.stand.titel), JSON.stringify(r.stand));
    pr('Stand seit 13 Tagen aus: „offline“ mit Datum, nicht „in Ordnung“', r.stand.wort === 'offline' && r.stand.zeichen !== '✓' && /\d{2}\.\d{2}\.\d{4}, \d{2}:\d{2} Uhr \(vor 13 Tagen\)/.test(r.stand.text) && sauber(r), JSON.stringify(r.stand));
    pr('… Kassen dann „derzeit unbekannt“', r.k1.wort === 'derzeit unbekannt' && /vor 13 Tagen/.test(r.k1.text) && r.k2.wort === 'derzeit unbekannt', JSON.stringify([r.k1, r.k2]));
    pr('… Bericht nennt dieselben Worte', /Markt A.*: offline/.test(r.bericht) && /derzeit unbekannt/.test(r.bericht), r.bericht);
    pr('… Meldung unten rechts in Tagen statt Stunden', /vor 13 Tagen/.test(await p.evaluate(() => document.getElementById('kcFernmodusBanner')?.textContent || '')));
    if (process.env.KC_BILD) await p.locator('#kcdiagDialog').screenshot({ path: process.env.KC_BILD });
    r = await miss({ stand: 'B', sek: 5, k1: 8, k2: 5000 });
    pr('Stand läuft: „online“, Kasse 1 „online“, Kasse 2 „meldet sich nicht“', r.stand.wort === 'online' && r.stand.zeichen === '✓' && r.k1.wort === 'online' && r.k2.wort === 'meldet sich nicht' && /vor 83 Min/.test(r.k2.text) && sauber(r), JSON.stringify(r.z.slice(0, 3)));
    r = await miss({ stand: 'C', sek: 300, k1: 0 });
    pr('kurze Lücke: „meldet sich verzögert“', r.stand.wort === 'meldet sich verzögert' && r.stand.zeichen === '!', JSON.stringify(r.stand));
    r = await miss({ stand: 'D', leer: true });
    pr('Stand hat nie etwas hochgeladen: „noch nichts gemeldet“', r.stand.wort === 'noch nichts gemeldet' && sauber(r), JSON.stringify(r.stand));
    r = await miss({ stand: 'E', weg: true });
    pr('kein Internet zu Hause: „nicht abrufbar“ mit Rat', r.stand.wort === 'nicht abrufbar' && /→ Internet an diesem Rechner/.test(r.stand.text) && sauber(r), JSON.stringify(r.stand));
    pr('Langsam heißt „sehr langsam“, nicht „gestört“', await p.evaluate(async () => {
      const echt = window.fetch; window.fetch = async (...a) => { if (String(a[0]).startsWith('kc-live-monitor.css')) await new Promise((x) => setTimeout(x, 400)); return echt(...a); };
      await KCVerbindungsdiagnose.pruefeAlles(); window.fetch = echt;
      return [...document.querySelectorAll('.kcdiag-zeile')].some((x) => /PC-Manager auf diesem Rechner/.test(x.textContent) && x.querySelector('.kcdiag-wort').textContent === 'sehr langsam');
    }));
    pr('keine Skriptfehler', !js.filter((x) => !/Failed to fetch|Load failed|net::ERR/.test(x)).length, js.join(' | ').slice(0, 200));
  } finally { await b.close(); server.close(); }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`); process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
