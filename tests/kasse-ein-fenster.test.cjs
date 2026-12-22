/* KC-KASSE-EIN-FENSTER (18.12.2026, Prüfung Punkt 11): Zwei offene Fenster derselben Kasse vergaben dieselbe Bonnummer.
   Geprüft in Kasse und Schulungskasse (ohne echten Server, Netzsperre), zwei Fenster im selben Browser:
   - zweites Fenster wird gesperrt und bucht nichts; erstes arbeitet weiter
   - „Hier weiterarbeiten“ übernimmt: anderes Fenster gesperrt, dieses mit frischem Stand
   - Sicherheitsnetz: verpasst ein Fenster die Abfrage, sperrt es sich, sobald das andere einen Bon vergibt
   - nie zwei Bons mit derselben Nummer
   - einzelnes Fenster, Neuladen, Trainingsaufruf und andere Kassenkennung bleiben unberührt */
const { ohneUebungszwang } = require('./hilfe-kasse-browser.cjs');   // r167: Schulungskasse bucht sonst nur Übungsbons
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
(async () => {
  const PORT = Number(process.env.P || 8971); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
  const browser = async () => {
    const c = await ohneUebungszwang(b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } }));
    await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
    await c.routeWebSocket(/.*/, (ws) => ws.close());
    await c.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', registerName: 'Kasse 1', pinLockEnabled: false })); });
    return c;
  };
  const fehlerListe = [];
  const fenster = async (c, seite, anhang = '', vorab = null) => {
    const p = await c.newPage(); p.on('pageerror', (e) => fehlerListe.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
    if (vorab) await p.addInitScript(vorab);
    await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html${anhang}`); await p.waitForTimeout(2800);
    await p.getByText('KASSE STARTEN').click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(500);
    return p;
  };
  const gesperrt = (p) => p.evaluate(() => ({ sperre: !!document.getElementById('kcFensterSperre'), flag: window.KCKasseFenster?.gesperrt?.() === true }));
  const verkaufe = (p) => p.evaluate(async () => {
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    const vorher = readTransactions().length; state.cart = []; addConfiguredProduct(PRODUCTS.find((x) => x.id === 'grot'), null); state.given = +grossTotal().toFixed(2);
    try { await completeSale('cash', { silent: true }); } catch (e) { /* Meldung der Kasse */ }
    const alle = readTransactions(); return { gebucht: alle.length > vorher, bon: alle.length > vorher ? String(alle[alle.length - 1].bon) : null };
  });
  const alleBons = async (c, seite) => { const p = await fenster(c, seite); const r = await p.evaluate(() => readTransactions().map((t) => String(t.bon))); await p.close(); return r; };
  try {
    for (const seite of ['pos', 'schulung/pos']) {
      // --- 1: zweites Fenster
      let c = await browser();
      const a = await fenster(c, seite);
      pr(`${seite}: einzelnes Fenster ist nicht gesperrt`, !(await gesperrt(a)).sperre);
      const v1 = await verkaufe(a);
      await a.reload(); await a.waitForTimeout(2800); await a.getByText('KASSE STARTEN').click({ timeout: 1500 }).catch(() => {});
      pr(`${seite}: Neuladen sperrt nicht`, v1.gebucht && !(await gesperrt(a)).sperre);
      const zwei = await fenster(c, seite);
      const g2 = await gesperrt(zwei), g1 = await gesperrt(a);
      pr(`${seite}: zweites Fenster derselben Kasse wird gesperrt, das erste nicht`, g2.sperre && g2.flag && !g1.sperre, JSON.stringify({ zwei: g2, eins: g1 }));
      const vA = await verkaufe(a), vB = await verkaufe(zwei);
      pr(`${seite}: erstes Fenster verkauft weiter, das gesperrte bucht nichts`, vA.gebucht && !vB.gebucht, JSON.stringify({ vA, vB }));
      // --- 2: Übernahme
      await zwei.evaluate(() => document.getElementById('kcFensterUebernehmen').click()); await zwei.waitForTimeout(3500);
      await zwei.getByText('KASSE STARTEN').click({ timeout: 1500 }).catch(() => {}); await zwei.waitForTimeout(400);
      const u2 = await gesperrt(zwei), u1 = await gesperrt(a);
      pr(`${seite}: „Hier weiterarbeiten“ – dieses Fenster ist frei, das andere gesperrt`, !u2.sperre && u1.sperre && u1.flag, JSON.stringify({ zwei: u2, eins: u1 }));
      const wB = await verkaufe(zwei), wA = await verkaufe(a);
      pr(`${seite}: nach der Übernahme bucht nur das übernehmende Fenster, mit der nächsten Bonnummer`, wB.gebucht && !wA.gebucht && Number(wB.bon) === Number(vA.bon) + 1, JSON.stringify({ wB, wA, davor: vA.bon }));
      await zwei.close();
      await a.evaluate(() => document.getElementById('kcFensterUebernehmen').click()); await a.waitForTimeout(3500);
      await a.getByText('KASSE STARTEN').click({ timeout: 1500 }).catch(() => {}); await a.waitForTimeout(400);
      const xA = await verkaufe(a);
      pr(`${seite}: anderes Fenster geschlossen – „Hier weiterarbeiten“ gibt die Kasse wieder frei`, !(await gesperrt(a)).sperre && xA.gebucht && Number(xA.bon) === Number(wB.bon) + 1, JSON.stringify(xA));
      await a.close();
      let bons = await alleBons(c, seite);
      pr(`${seite}: keine Bonnummer doppelt (${bons.length} Bons)`, bons.length === 4 && new Set(bons).size === bons.length, bons.join(','));
      await c.close();
      // --- 3: Sicherheitsnetz – die Abfrage wird verpasst (Fenster antworten nicht aufeinander)
      c = await browser();
      // r162 (N6): der Abgleich läuft zusätzlich über einen BroadcastChannel - für die Nachstellung beide Wege stumm schalten
      const stumm = () => { const echt = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'kc_kasse_fenster_v1') return; return echt.call(this, k, v); }; if (window.BroadcastChannel) window.BroadcastChannel.prototype.postMessage = function () {}; };
      const x = await fenster(c, seite, '', stumm), y = await fenster(c, seite, '', stumm);
      pr(`${seite}: (Nachstellung) ohne Abfrage sind zunächst beide Fenster frei`, !(await gesperrt(x)).sperre && !(await gesperrt(y)).sperre);
      const sx = await verkaufe(x); await y.waitForTimeout(400);
      const gy = await gesperrt(y), sy = await verkaufe(y);
      pr(`${seite}: Sicherheitsnetz – nach einem Verkauf im anderen Fenster sperrt sich das veraltete Fenster`, sx.gebucht && gy.sperre && !sy.gebucht, JSON.stringify({ sx, gy, sy }));
      const text = await y.evaluate(() => document.getElementById('kcFensterSperre')?.textContent || '');
      pr(`${seite}: der Hinweis erklärt es in klaren Worten`, /anderen Fenster/.test(text) && /Bonnummer/.test(text) && /Hier weiterarbeiten/.test(text), text.slice(0, 120));
      await x.close(); await y.close();
      bons = await alleBons(c, seite);
      pr(`${seite}: auch hier keine Bonnummer doppelt`, bons.length === 1 && new Set(bons).size === bons.length, bons.join(','));
      await c.close();
      // --- 4: was NICHT gesperrt wird
      c = await browser();
      const haupt = await fenster(c, seite);
      const training = await fenster(c, seite, '?embeddedTraining=1');
      pr(`${seite}: Übungsaufruf (?embeddedTraining=1) neben der Kasse wird nicht gesperrt und sperrt nicht`, !(await gesperrt(training)).sperre && !(await gesperrt(haupt)).sperre);
      await training.close();
      const andere = await fenster(c, seite, '?kcRegisterId=KASSE-02');
      const kennung = await andere.evaluate(() => state.master.registerId);
      pr(`${seite}: andere Kassenkennung (${kennung}) wird nicht gesperrt`, kennung !== 'KASSE-01' ? !(await gesperrt(andere)).sperre && !(await gesperrt(haupt)).sperre : true);
      await c.close();
    }
    // --- 5: Kasse und Schulungskasse nebeneinander
    const c = await browser(); const k = await fenster(c, 'pos'), sch = await fenster(c, 'schulung/pos');
    pr('Kasse und Schulungskasse nebeneinander sperren sich nicht', !(await gesperrt(k)).sperre && !(await gesperrt(sch)).sperre);
    await c.close();
    const fk = fehlerListe.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR|4739/.test(x));
    pr('keine JS-Fehler', !fk.length, fk.join('|').slice(0, 200));
  } finally { await b.close(); s.close(); }
  console.log(f ? `\n${f} FEHLER von ${n}` : `\nALLES OK (${n} Prüfungen)`); process.exit(f ? 1 : 0);
})();
