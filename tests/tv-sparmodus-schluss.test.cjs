/* Fernseher-Sparmodus und Schlussfolie (03.12.2026, Betreiber: „auf der letzten Folie ist nicht mehr das Feuerwerk und
   Lasershow“). Echter Browser, Fernseher-Rahmen tv-player/fernseher.html?spar=1 mit der eingebauten Präsentation:
   - normale Folie: Dauer-Effekte (Schnee/Regen/Funken) bleiben aus
   - Schlussfolie: Feuerwerk und Lasershow sichtbar und animiert */
'use strict';
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0; const pr = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
(async () => {
  const PORT = Number(process.env.P || 8993); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: ['--host-resolver-rules=MAP * 0.0.0.0, EXCLUDE localhost, EXCLUDE 127.0.0.1'] });
  try {
    const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 720 } });
    await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
    const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message));
    // 04.12.2026: Die Schlussfolie erscheint nur am letzten Abend (13.12.2026 ab 16:00, bis 09.12. ab 17:00) - Uhr auf 16:15 stellen: Feuerwerk und Lasershow gleich ab Beginn
    await p.clock.install({ time: new Date('2026-12-13T15:15:00Z') });
    await p.goto(`http://127.0.0.1:${PORT}/tv-player/fernseher.html?spar=1&eingebaut=version-a`); await p.waitForTimeout(4000);
    const rahmen = () => p.frames().find((x) => /weihnachtsmarkt-2026-version-a\.html/.test(x.url()));
    const fr = rahmen();
    pr('Fernseher-Rahmen lädt die Präsentation im Sparmodus', !!fr && await fr.evaluate(() => !!document.getElementById('kcSparmodus')));
    // Effekte auf einer normalen Folie mit Wetter-Effekt erzwingen (?wetter-Test geht hier nicht – direkt prüfen, was sichtbar ist)
    const sicht = () => fr.evaluate(() => {
      const st = (sel) => [...document.querySelectorAll(sel)].map((e) => getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden');
      const anim = (sel) => [...document.querySelectorAll(sel)].some((e) => getComputedStyle(e).animationName !== 'none');
      return { schluss: document.documentElement.classList.contains('kcSchluss'), fx: st('.tvFx'), burst: st('.tvFireworkBurst'), burstAnim: anim('.tvFireworkBurst i, .tvFireworkBurst'),
        laser: st('.tvFx.laser-show, .laser-show'), titel: (document.querySelector('#tvStage [data-original-role=title]') || {}).innerText || '' };
    });
    // Schneefall erzwingen, damit auf der nächsten normalen Folie wirklich ein Dauer-Effekt im Dokument steht
    await fr.evaluate(() => { window.KC_WETTER_ART = 'heavy-snow'; document.getElementById('tvNext').click(); }); await p.waitForTimeout(800);
    const normal = await sicht();
    pr('normale Folie mit Schnee-Effekt: keine Schlussfolien-Markierung, Effekt im Dokument, aber ausgeblendet', !normal.schluss && normal.fx.length > 0 && normal.fx.every((x) => !x), JSON.stringify({ fx: normal.fx.length, titel: normal.titel }));
    // zur Schlussfolie springen
    for (let k = 0; k < 120; k++) { if ((await sicht()).schluss) break; await fr.evaluate(() => document.getElementById('tvNext').click()); await p.waitForTimeout(60); }
    await p.waitForTimeout(800);
    const ende = await sicht();
    pr('Schlussfolie erreicht und markiert (html.kcSchluss)', ende.schluss, ende.titel);
    pr('Schlussfolie: Feuerwerk sichtbar und animiert', ende.burst.length > 0 && ende.burst.every(Boolean) && ende.burstAnim, `${ende.burst.length} Raketen`);
    pr('Schlussfolie: Lasershow sichtbar', ende.laser.length > 0 && ende.laser.every(Boolean));
    await fr.evaluate(() => document.getElementById('tvNext').click()); await p.waitForTimeout(800);
    const danach = await sicht();
    pr('danach (nächster Durchgang): Markierung weg, Effekte wieder aus', !danach.schluss && danach.fx.length > 0 && danach.fx.every((x) => !x), `${danach.fx.length} Effekt-Ebenen`);
    pr('keine JS-Fehler', !js.length, js.join('|').slice(0, 200));
    await c.close();
  } finally { await b.close(); s.close(); }
  console.log(`\nSparmodus/Schlussfolie: ${f ? f + ' FEHLER' : 'alles OK'}`); process.exit(f ? 1 : 0);
})();
