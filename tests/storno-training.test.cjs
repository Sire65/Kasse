/* KC-KASSE-STORNO-TRAINING (18.12.2026, Prüfung Punkt 1): Ein Trainingsbon darf keinen echten Gegenbon erzeugen.
   Vorher: Storno eines Trainingsbons schrieb einen Gegenbon mit echter Bonnummer in die echten Verkäufe (Minus-Umsatz im Abschluss).
   Geprüft in Kasse und Schulungskasse (ohne echten Server, Netzsperre):
   - echter Verkauf, dann Trainingsverkauf; Storno des Trainingsbons wird abgelehnt (auch über den Knopf-Weg des Hauptverwalters)
   - echte Verkäufe, nächste Bonnummer und Soll-Bargeld bleiben unverändert
   - Storno eines echten Bons geht weiter wie bisher */
const { ohneUebungszwang } = require('./hilfe-kasse-browser.cjs');   // r167: Schulungskasse bucht sonst nur Übungsbons
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const OHNE_ECHTSERVER = ['--no-proxy-server', '--host-resolver-rules=MAP *.supabase.co 0.0.0.0, MAP *.supabase.com 0.0.0.0, MAP *.workers.dev 0.0.0.0, MAP speed.cloudflare.com 0.0.0.0, MAP api.github.com 0.0.0.0'];
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); }); });
let f = 0; const pr = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
(async () => {
  const PORT = Number(process.env.P || 8961); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: OHNE_ECHTSERVER });
  try {
    for (const seite of ['pos', 'schulung/pos']) {
      const c = await ohneUebungszwang(b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } }));
      await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
      await c.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message));
      await p.addInitScript(() => localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })));
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
      await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(800);
      const n = seite;
      const r = await p.evaluate(async () => {
        document.querySelectorAll('dialog[open]').forEach((d) => d.close());
        const verkauf = async () => { state.cart = []; addConfiguredProduct(PRODUCTS.find((x) => x.id === 'grot'), null); state.given = +grossTotal().toFixed(2); await completeSale('cash', { silent: true }); };
        state.master.trainingMode = false; await verkauf();
        const echt = readTransactions().at(-1);
        state.master.trainingMode = true; await verkauf();
        const training = readTrainingTransactions().at(-1);
        const vorher = { anzahl: readTransactions().length, nextBon: state.master.nextBon, soll: closingSnapshot().expectedCash };
        let abgelehnt = '';
        try { await reverseCompletedTransaction(training, 'Test'); } catch (e) { abgelehnt = e.message; }
        // Knopf-Weg des Hauptverwalters: Trainingsbon suchen und stornieren
        let knopfMeldung = '';
        try {
          state.role = 'superadmin'; adminSession = { expires: Date.now() + 600000 };
          window.prompt = () => 'Test';
          requestCompletedReversal(training.bon); await new Promise((ok) => setTimeout(ok, 200));
          const ja = document.getElementById('confirmYes') || [...document.querySelectorAll('dialog[open] button')].find((x) => /ja|storn|best/i.test(x.textContent));
          if (ja) ja.click(); await new Promise((ok) => setTimeout(ok, 500));
          knopfMeldung = (document.getElementById('messageTitle')?.textContent || '') + ' · ' + (document.getElementById('messageText')?.textContent || document.getElementById('messageDialog')?.textContent || '');
        } catch (e) { knopfMeldung = 'Ausnahme: ' + e.message; }
        document.querySelectorAll('dialog[open]').forEach((d) => d.close());
        const nachher = { anzahl: readTransactions().length, nextBon: state.master.nextBon, soll: closingSnapshot().expectedCash, gegenbons: readTransactions().filter((x) => x.type === 'reversal').length };
        // echter Bon lässt sich weiter stornieren
        state.master.trainingMode = false; let echtOk = null;
        try { echtOk = await reverseCompletedTransaction(echt, 'Fehlbuchung'); } catch (e) { echtOk = { fehler: e.message }; }
        return { trainingBon: training.bon, trainingFlag: training.training, abgelehnt, knopfMeldung, vorher, nachher, echtOk: { type: echtOk.type, due: echtOk.due, training: echtOk.training, fehler: echtOk.fehler }, echtDue: echt.due, sollEnde: closingSnapshot().expectedCash };
      });
      pr(`${n}: Trainingsbon hat T-Nummer und Trainingskennzeichen`, /^T-/.test(r.trainingBon) && r.trainingFlag === true, r.trainingBon);
      pr(`${n}: Storno des Trainingsbons wird abgelehnt`, /Trainingsbon/.test(r.abgelehnt), r.abgelehnt);
      pr(`${n}: auch über den Knopf-Weg kommt die Ablehnung`, /Trainingsbon|abgelehnt/i.test(r.knopfMeldung), r.knopfMeldung.slice(0, 160));
      pr(`${n}: echte Verkäufe, Bonnummer und Soll-Bargeld unverändert`, r.vorher.anzahl === r.nachher.anzahl && r.vorher.nextBon === r.nachher.nextBon && r.vorher.soll === r.nachher.soll && r.nachher.gegenbons === 0, JSON.stringify([r.vorher, r.nachher]));
      pr(`${n}: Storno eines echten Bons geht wie bisher`, r.echtOk.type === 'reversal' && r.echtOk.due === -r.echtDue && r.echtOk.training === false, JSON.stringify(r.echtOk));
      pr(`${n}: keine JS-Fehler`, !js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR|4739/.test(x)).length, js.join('|').slice(0, 200));
      await c.close();
    }
  } finally { await b.close(); s.close(); }
  console.log(f ? `\n${f} FEHLER` : '\nALLES OK'); process.exit(f ? 1 : 0);
})();
