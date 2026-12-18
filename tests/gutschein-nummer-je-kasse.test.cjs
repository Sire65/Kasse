/* KC-KASSE-GUTSCHEIN-NUMMER (18.12.2026, Prüfung Punkt 3): Gutscheinnummern sind über alle Kassen eindeutig.
   Vorher: jedes Tablet zählte für sich ab 0001 – Kasse 1 und Kasse 2 stellten beide GS-2026-0001-57 aus.
   Geprüft in Kasse und Schulungskasse (ohne echten Server, Netzsperre):
   - Kasse 1 und Kasse 2 stellen verschiedene Nummern aus (GS-<Jahr>-<Kasse>-<lfd>-<Prüfzeichen>), fortlaufend
   - ein alter Gutschein (GS-<Jahr>-0001-xx) bleibt auffindbar und einlösbar, neue Nummern kollidieren nicht damit
   - nach dem Leeren der Gutscheinliste (Marktstart) wird keine Nummer ein zweites Mal vergeben
   - Kasse ohne Nummer in der Kennung bekommt eine feste Ersatznummer 900–999 */
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); }); });
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
(async () => {
  const PORT = Number(process.env.P || 8963); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
  const jahr = new Date().getFullYear();
  const kasse = async (seite, registerId, vorher) => {
    const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } });
    await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
    await c.routeWebSocket(/.*/, (ws) => ws.close());
    const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message));
    await p.addInitScript(([id, alt]) => { if (!localStorage.getItem('kc_master_v040')) { localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: id, pinLockEnabled: false })); if (alt) localStorage.setItem('kc_vouchers_v1', JSON.stringify(alt)); } }, [registerId, vorher || null]);
    await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
    await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(600);
    return { c, p, js };
  };
  try {
    for (const seite of ['pos', 'schulung/pos']) {
      const alt = [{ code: `GS-${jahr}-0001-57`, kind: 'gutschein', amount: 50, balance: 50, issuedAt: new Date().toISOString(), expiresAt: new Date(jahr + 3, 11, 31).toISOString(), registerId: 'KASSE-01', training: false, redemptions: [] }];
      const k1 = await kasse(seite, 'KASSE-01', alt), k2 = await kasse(seite, 'KASSE-02'), k0 = await kasse(seite, 'STAND');
      const stelleAus = (k, betrag) => k.p.evaluate((x) => window.KCGutschein.ausstellen(x, 'gutschein').code, betrag);
      const a1 = await stelleAus(k1, 50), a2 = await stelleAus(k1, 10), b1 = await stelleAus(k2, 5), b2 = await stelleAus(k2, 5);
      const muster = new RegExp(`^GS-${jahr}-\\d+-\\d{4}-\\d{2}$`);
      pr(`${seite}: neue Nummern haben die Form GS-<Jahr>-<Kasse>-<lfd>-<Prüfzeichen>`, [a1, a2, b1, b2].every((x) => muster.test(x)), [a1, a2, b1, b2].join(' '));
      pr(`${seite}: Kasse 1 und Kasse 2 vergeben verschiedene Nummern`, new Set([a1, a2, b1, b2]).size === 4 && a1.startsWith(`GS-${jahr}-1-0001-`) && b1.startsWith(`GS-${jahr}-2-0001-`) && a2.startsWith(`GS-${jahr}-1-0002-`));
      const fremd = await k2.p.evaluate((code) => !!window.KCGutschein.finde(code), a1);
      pr(`${seite}: der Gutschein von Kasse 1 wird an Kasse 2 nicht mit einem fremden verwechselt`, fremd === false);
      const altOk = await k1.p.evaluate((code) => { const g = window.KCGutschein.finde(code); const r = window.KCGutschein.einloesen(code, 20, { bon: 'TEST' }); return { da: !!g, ok: r.ok, rest: r.rest, anzahl: window.KCGutschein.alle().length }; }, alt[0].code);
      pr(`${seite}: alter Gutschein bleibt auffindbar und einlösbar (50 → Rest 30)`, altOk.da && altOk.ok && altOk.rest === 30 && altOk.anzahl === 3, JSON.stringify(altOk));
      // Marktstart leert die Gutscheinliste – die Zählung darf nicht wieder bei 0001 beginnen
      const nachLeeren = await k1.p.evaluate(() => { localStorage.removeItem('kc_vouchers_v1'); return window.KCGutschein.ausstellen(5, 'gutschein').code; });
      pr(`${seite}: nach dem Leeren der Liste wird keine Nummer doppelt vergeben`, nachLeeren.startsWith(`GS-${jahr}-1-0003-`) && ![a1, a2].includes(nachLeeren), nachLeeren);
      // Neustart der Kasse: Zählung läuft weiter
      await k1.p.reload(); await k1.p.waitForTimeout(2500);
      const nachNeustart = await stelleAus(k1, 5);
      pr(`${seite}: nach Neustart läuft die Zählung weiter`, nachNeustart.startsWith(`GS-${jahr}-1-0004-`), nachNeustart);
      const o1 = await stelleAus(k0, 5); await k0.p.reload(); await k0.p.waitForTimeout(2500); const o2 = await stelleAus(k0, 5);
      pr(`${seite}: Kasse ohne Nummer bekommt eine feste Ersatznummer 900–999`, new RegExp(`^GS-${jahr}-9\\d\\d-0001-\\d{2}$`).test(o1) && o2.split('-')[2] === o1.split('-')[2] && o2.split('-')[3] === '0002', `${o1} ${o2}`);
      const fehler = [...k1.js, ...k2.js, ...k0.js].filter((x) => !/Failed to fetch|Load failed|access control|net::ERR|4739/.test(x));
      pr(`${seite}: keine JS-Fehler`, !fehler.length, fehler.join('|').slice(0, 200));
      await k1.c.close(); await k2.c.close(); await k0.c.close();
    }
  } finally { await b.close(); s.close(); }
  console.log(f ? `\n${f} FEHLER von ${n}` : `\nALLES OK (${n} Prüfungen)`); process.exit(f ? 1 : 0);
})();
