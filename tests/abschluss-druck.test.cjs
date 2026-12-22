/* KC-KASSE-ABSCHLUSS-DRUCK (18.12.2026, Prüfung Punkt 5): Der Ausdruck „Tagesabschluss“ zeigt die Zahlen des gespeicherten Abschlusses.
   Vorher: gespeicherter Abschluss mit Soll 104,00 EUR, auf dem Ausdruck fünfmal 0,00 EUR (es wurde der neue, leere Zeitraum gedruckt).
   Geprüft in Kasse und Schulungskasse (ohne echten Server, Netzsperre):
   - Verkäufe, Abschluss, Drucken: Barverkäufe und erwarteter Bestand auf dem Papier = gespeicherter Abschluss, nicht 0,00
   - ein Verkauf NACH dem Abschluss ändert den Ausdruck des Abschlusses nicht
   - ohne Abschlusscode wird wie bisher nichts gedruckt */
const { ohneUebungszwang } = require('./hilfe-kasse-browser.cjs');   // r167: Schulungskasse bucht sonst nur Übungsbons
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); }); });
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
(async () => {
  const PORT = Number(process.env.P || 8965); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
  try {
    for (const seite of ['pos', 'schulung/pos']) {
      const c = await ohneUebungszwang(b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } }));
      await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
      await c.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message));
      await p.addInitScript(() => localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', registerName: 'Kasse 1', pinLockEnabled: false })));
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
      await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(800);
      const r = await p.evaluate(async () => {
        document.querySelectorAll('dialog[open]').forEach((d) => d.close());
        const gedruckt = []; window.open = () => ({ document: { write: (h) => gedruckt.push(h), close() {} } });
        const zahlen = (html) => { const d = document.createElement('div'); d.innerHTML = html.slice(html.indexOf('<body>') + 6, html.indexOf('<img')); const dd = [...d.querySelectorAll('dd')].map((x) => x.textContent.replace(/\s/g, ' ')); const dt = [...d.querySelectorAll('dt')].map((x) => x.textContent); return Object.fromEntries(dt.map((k, i) => [k, dd[i]])); };
        const verkauf = async (id, k) => { state.cart = []; for (let i = 0; i < k; i++) addConfiguredProduct(PRODUCTS.find((x) => x.id === id), null); state.given = +grossTotal().toFixed(2); await completeSale('cash', { silent: true }); };
        // ohne Code: nichts drucken
        document.getElementById('closingPayload').value = ''; document.getElementById('printClosingCode').click(); const ohneCode = gedruckt.length;
        await verkauf('grot', 2); await verkauf('gruenkohl', 1);
        const sollVorher = closingSnapshot().expectedCash, barVorher = closingSnapshot().cashSales;
        const abschluss = createClosing({}); await new Promise((ok) => setTimeout(ok, 300));
        const gespeichert = JSON.parse(localStorage.getItem(CLOSING_KEY) || '[]').at(-1);
        const nachAbschluss = closingSnapshot().expectedCash;
        document.getElementById('printClosingCode').click(); const erster = zahlen(gedruckt.at(-1) || '');
        await verkauf('grot', 1);
        document.getElementById('printClosingCode').click(); const zweiter = zahlen(gedruckt.at(-1) || '');
        return { ohneCode, sollVorher, barVorher, hatAbschluss: !!abschluss, gespeichert: gespeichert && { expectedCash: gespeichert.expectedCash, cashSales: gespeichert.cashSales }, nachAbschluss, erster, zweiter, geld: money(sollVorher).replace(/\s/g, ' '), geldBar: money(barVorher).replace(/\s/g, ' '), kopf: /Tagesabschluss Kasse 1/.test(gedruckt.at(-1) || ''), fehler: typeof letzterAbschlussFehler === 'string' ? letzterAbschlussFehler : '' };
      });
      pr(`${seite}: ohne Abschlusscode wird nichts gedruckt`, r.ohneCode === 0);
      pr(`${seite}: Abschluss gespeichert mit Soll ${r.sollVorher} (zwei Verkäufe)`, r.hatAbschluss && r.sollVorher > 0 && r.gespeichert && r.gespeichert.expectedCash === r.sollVorher, JSON.stringify([r.gespeichert, r.fehler]));
      pr(`${seite}: neuer Zeitraum nach dem Abschluss ist leer (das stand vorher auf dem Papier)`, r.nachAbschluss === 0, String(r.nachAbschluss));
      pr(`${seite}: Ausdruck zeigt Barverkäufe und erwarteten Bestand des gespeicherten Abschlusses`, r.erster['Erwarteter Bestand'] === r.geld && r.erster['Barverkäufe'] === r.geldBar && r.kopf, JSON.stringify(r.erster));
      pr(`${seite}: ein Verkauf nach dem Abschluss ändert den Ausdruck nicht`, JSON.stringify(r.zweiter) === JSON.stringify(r.erster), JSON.stringify(r.zweiter));
      pr(`${seite}: keine JS-Fehler`, !js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR|4739/.test(x)).length, js.join('|').slice(0, 200));
      await c.close();
    }
  } finally { await b.close(); s.close(); }
  console.log(f ? `\n${f} FEHLER von ${n}` : `\nALLES OK (${n} Prüfungen)`); process.exit(f ? 1 : 0);
})();
