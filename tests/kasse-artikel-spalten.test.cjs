/* KC-KASSE-ARTIKEL-SPALTEN (15.12.2026, Betreiber: „Buttons im Artikel-Bereich etwas kleiner, damit mehr ins
   Sichtfeld kommen und das Scrollen weniger wird … flexibel und voreinstellbar, ob 3 oder 4“).
   Geprüft in Kasse und Schulungskasse, auf großem Tablet (1280×800) und kleinerem Bildschirm (1024×768):
   - Voreinstellung 3 nebeneinander (wie bisher): bei 11 Getränken muss gescrollt werden
   - Einstellung „4“ über das echte Einstellungsfenster gespeichert: 4 nebeneinander, alle 11 ohne Scrollen sichtbar,
     Kacheln bleiben tippbar groß, nichts ragt aus der Fläche
   - „Automatisch“: 4 auf dem großen Tablet, 3 auf dem kleineren Bildschirm
   - die Wahl bleibt nach dem Speichern erhalten und steht beim nächsten Öffnen im Fenster */
const { ohneUebungszwang } = require('./hilfe-kasse-browser.cjs');   // r167: Schulungskasse bucht sonst nur Übungsbons
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const OHNE_ECHTSERVER = ['--no-proxy-server', '--host-resolver-rules=MAP *.supabase.co 0.0.0.0, MAP *.supabase.com 0.0.0.0, MAP *.workers.dev 0.0.0.0, MAP speed.cloudflare.com 0.0.0.0, MAP api.github.com 0.0.0.0'];
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0; const pr = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
(async () => {
  const PORT = Number(process.env.P || 8995); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: OHNE_ECHTSERVER });
  try {
    for (const seite of ['pos', 'schulung/pos']) for (const [w, h] of [[1280, 800], [1024, 768]]) {
      const c = await ohneUebungszwang(b.newContext({ serviceWorkers: 'block', viewport: { width: w, height: h } }));
      await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
      await c.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message));
      await p.addInitScript(() => localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })));
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
      await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(800);
      const n = `${seite} ${w}x${h}`;
      const zu = () => p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
      const getraenke = async () => { await p.evaluate(() => { state.activeCategory = 'Getränke'; renderCategories(); renderProducts(); }); await p.waitForTimeout(600); };
      const lage = () => p.evaluate(() => { const g = document.getElementById('productGrid'), f = g.getBoundingClientRect(), k = [...g.querySelectorAll('.product-tile-wrap')].map((x) => x.getBoundingClientRect());
        return { anzahl: k.length, spalten: new Set(k.map((r) => Math.round(r.left))).size, breite: Math.round(k[0].width), sichtbar: k.filter((r) => r.top >= f.top - 1 && r.bottom <= f.bottom + 1).length, scrollt: g.scrollHeight > g.clientHeight + 2, ragtRaus: k.some((r) => r.right > f.right + 1 || r.left < f.left - 1), wahl: state.master.articleColumns }; });
      // über das echte Einstellungsfenster wählen und speichern
      const stelleEin = async (wert) => { await zu(); await p.evaluate((v) => { openSettings(); document.getElementById('articleColumnsSelect').value = v; document.getElementById('saveTestSettings').click(); }, wert); await p.waitForTimeout(700); await zu(); await getraenke(); };
      await zu(); await getraenke();
      const d = await lage();
      pr(`${n}: Voreinstellung 3 nebeneinander, 11 Getränke – es muss gescrollt werden`, d.wahl === '3' && d.anzahl === 11 && d.spalten === 3 && d.scrollt && d.sichtbar < 11, JSON.stringify(d));
      const optionen = await p.evaluate(() => [...document.getElementById('articleColumnsSelect').options].map((o) => o.value).join(','));
      pr(`${n}: Einstellung „Artikel nebeneinander“ mit 3 / 4 / Automatisch`, optionen === '3,4,auto', optionen);

      await stelleEin('4'); const v = await lage();
      pr(`${n}: „4“ gespeichert → 4 nebeneinander, alle 11 ohne Scrollen sichtbar`, v.wahl === '4' && v.spalten === 4 && v.sichtbar === 11 && !v.scrollt, JSON.stringify(v));
      pr(`${n}: Kacheln kleiner als vorher, aber mindestens 110 px breit, nichts ragt heraus`, v.breite < d.breite && v.breite >= 110 && !v.ragtRaus, `${d.breite} → ${v.breite}`);
      const gemerkt = await p.evaluate(() => { openSettings(); const x = document.getElementById('articleColumnsSelect').value; document.querySelectorAll('dialog[open]').forEach((q) => q.close()); return x + '/' + JSON.parse(localStorage.getItem('kc_master_v040')).articleColumns; });
      pr(`${n}: Wahl bleibt gespeichert und steht wieder im Einstellungsfenster`, gemerkt === '4/4', gemerkt);

      await stelleEin('auto'); const au = await lage();
      pr(`${n}: „Automatisch“ → ${w >= 1280 ? '4 (breit genug)' : '3 (Kacheln würden zu klein)'}`, au.spalten === (w >= 1280 ? 4 : 3) && au.breite >= 150, JSON.stringify(au));

      await stelleEin('3'); const z = await lage();
      pr(`${n}: zurück auf „3“ → wieder wie vorher`, z.spalten === 3 && z.breite === d.breite, JSON.stringify(z));
      pr(`${n}: keine Skriptfehler`, js.length === 0, js.join(' | ').slice(0, 200));
      await c.close();
    }
    for (const d of ['pos', 'schulung/pos']) pr(`${d}: Buildkennungen in Seite und Zwischenspeicher`, ['index.html', 'service-worker.js'].every((x) => { const t = fs.readFileSync(path.join(W, d, x), 'utf8'); return t.includes('app.js?build=0.31.3.6-r187-schulung-sendet-nicht') && t.includes('kc-oberflaechen-anwenden.js?build=0.9.29'); }));
  } finally { await b.close(); s.close(); }
  console.log(f ? `FEHLER: ${f}` : 'PASS kasse-artikel-spalten'); process.exit(f ? 1 : 0);
})();
