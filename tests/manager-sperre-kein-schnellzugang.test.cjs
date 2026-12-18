/* KC-MANAGER-SPERRE-OHNE-HINTERTUER (18.12.2026, Prüfung Punkt 12): Ein Doppelklick auf die Überschrift des PIN-Dialogs
   („Entwicklungs-Schnellzugang“ aus V0.29.19) öffnete den PC-Manager ohne PIN. Der Schnellzugang ist entfernt.
   Geprüft in PC-Manager und Schulungs-Manager (ohne echten Server, Netzsperre):
   - Doppelklick auf die Überschrift entsperrt nicht mehr – weder beim ersten Absichern noch bei gesetzter PIN
   - falsche PIN bleibt gesperrt, richtige PIN entsperrt wie bisher
   - die Zusatzmodule, die dieselbe Datei nachlädt, sind weiter alle da */
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
(async () => {
  const PORT = Number(process.env.P || 8972); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
  try {
    for (const seite of ['pc-manager', 'schulung/pc-manager']) {
      const quelle = fs.readFileSync(path.join(W, seite, 'dev-quick-access.js'), 'utf8');
      pr(`${seite}: Datei enthält keinen Schnellzugang mehr`, !/dblclick|managerUnlocked\s*=\s*true|unlockForDevelopment/.test(quelle));
      const erwartet = [...quelle.matchAll(/\['([^'?]+\.js)[^']*','(data-kc-[a-z-]+)'\]/g)].map((m) => m[2]);
      const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1400, height: 900 } });
      await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
      await c.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await c.newPage(); const js = []; const meldungen = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => { meldungen.push(d.message()); d.accept().catch(() => {}); });
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(4500);
      const lage = () => p.evaluate(() => ({ frei: managerUnlocked === true, gesperrt: document.body.classList.contains('manager-locked'), dialog: document.getElementById('authDialog').open, titel: document.getElementById('authTitle').textContent, hinweis: !!document.getElementById('devQuickAccessBadge'), tipp: document.getElementById('authTitle').title || '' }));
      const doppelklick = async () => { await p.dblclick('#authTitle', { timeout: 5000 }).catch(() => {}); await p.evaluate(() => document.getElementById('authTitle').dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }))); await p.waitForTimeout(400); };
      let l = await lage();
      pr(`${seite}: Manager startet gesperrt (erstes Absichern)`, !l.frei && l.gesperrt && l.dialog && /absichern/i.test(l.titel), JSON.stringify(l));
      await doppelklick(); l = await lage();
      pr(`${seite}: Doppelklick auf die Überschrift entsperrt NICHT (erstes Absichern)`, !l.frei && l.gesperrt && l.dialog && !l.hinweis, JSON.stringify(l));
      pr(`${seite}: kein Hinweis-Tipp mehr an der Überschrift`, !/Schnellzugang|Doppelklick/i.test(l.tipp), l.tipp);
      // PIN festlegen wie bisher
      await p.fill('#authOwner', 'Testverwalter'); await p.fill('#authCode', '246813'); await p.fill('#authConfirmCode', '246813');
      await p.evaluate(() => document.getElementById('authConfirm').click()); await p.waitForTimeout(2500); l = await lage();
      pr(`${seite}: PIN festlegen entsperrt wie bisher`, l.frei && !l.gesperrt && !l.dialog, JSON.stringify(l));
      const geladen = await p.evaluate((marken) => marken.filter((m) => !document.querySelector(`script[${m}]`)), erwartet);
      pr(`${seite}: alle ${erwartet.length} Zusatzmodule werden weiter geladen`, erwartet.length >= 10 && geladen.length === 0, geladen.join(','));
      // neu laden: gesperrt, Doppelklick hilft nicht, falsche PIN nicht, richtige PIN schon
      await p.reload(); await p.waitForTimeout(4500); l = await lage();
      pr(`${seite}: nach Neuladen gesperrt (PIN gesetzt)`, !l.frei && l.gesperrt && l.dialog && /entsperren/i.test(l.titel), JSON.stringify(l));
      await doppelklick(); l = await lage();
      pr(`${seite}: Doppelklick auf die Überschrift entsperrt NICHT (PIN gesetzt)`, !l.frei && l.gesperrt && l.dialog && !l.hinweis, JSON.stringify(l));
      await p.fill('#authCode', '111111'); await p.evaluate(() => document.getElementById('authConfirm').click()); await p.waitForTimeout(2500); l = await lage();
      pr(`${seite}: falsche PIN bleibt gesperrt`, !l.frei && l.gesperrt, JSON.stringify(l));
      await p.fill('#authCode', '246813'); await p.evaluate(() => document.getElementById('authConfirm').click()); await p.waitForTimeout(2500); l = await lage();
      pr(`${seite}: richtige PIN entsperrt`, l.frei && !l.gesperrt && !l.dialog, JSON.stringify(l));
      const fk = js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR|WebSocket/.test(x));
      pr(`${seite}: keine JS-Fehler`, !fk.length, fk.join('|').slice(0, 200));
      await c.close();
    }
  } finally { await b.close(); s.close(); }
  console.log(f ? `\n${f} FEHLER von ${n}` : `\nALLES OK (${n} Prüfungen)`); process.exit(f ? 1 : 0);
})();
