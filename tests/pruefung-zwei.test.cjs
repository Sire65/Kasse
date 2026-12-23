/* KC-PRUEFUNG-ZWEI (19.12.2026, r125): die fünf wichtigsten Befunde der zweiten Prüfung von Kasse und PC-Manager.
   1. KC-KASSE-TRAINING-LEERER-BON: Trainingsmodus lässt sich nur bei leerem Bon umschalten (vorher: echter Bon wurde Übungsbon).
   2. KC-GUTSCHEIN-UEBUNG: Ein im Training ausgestellter Gutschein gilt nicht im echten Verkauf und zählt nicht als Verpflichtung.
   3. KC-KASSE-UPDATE-GANZ: Ein Update des Offline-Speichers wird nur übernommen, wenn alle Dateien angekommen sind.
   4. KC-MANAGER-STORNO-URSPRUNG: Storno eines Personal-/Helferbons verändert Umsatz und Bestand der Analyse nicht.
   5. KC-GESCHAEFTSJAHR-EHRLICH: Der Jahreswechsel-Assistent verspricht keine neue Bonnummer mehr, die es nie gab.
   Ohne echten Server (Netzsperre). */
const { ohneUebungszwang } = require('./hilfe-kasse-browser.cjs');   // r167: Schulungskasse bucht sonst nur Übungsbons
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), vm = require('vm');
const W = path.join(__dirname, '..');
const lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');
const OHNE_ECHTSERVER = ['--no-proxy-server', '--host-resolver-rules=MAP *.supabase.co 0.0.0.0, MAP *.supabase.com 0.0.0.0, MAP *.workers.dev 0.0.0.0, MAP speed.cloudflare.com 0.0.0.0, MAP api.github.com 0.0.0.0'];
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };

/* ---- 3. Offline-Speicher: Installation mit nachgestelltem Speicher ---- */
async function swLauf(datei, { frueher, fehlschlag }) {
  const speicher = new Map(); if (frueher) speicher.set(frueher, new Set(['alt']));
  const h = {}; let uebersprungen = false;
  const caches = {
    open: async (k) => { if (!speicher.has(k)) speicher.set(k, new Set()); const set = speicher.get(k); return { add: async (req) => { if (fehlschlag(String(req.url))) throw new Error('kein Netz'); set.add(String(req.url)); }, keys: async () => [], delete: async () => true, put: async () => {} }; },
    keys: async () => [...speicher.keys()], delete: async (k) => speicher.delete(k), match: async () => undefined,
  };
  const self = { addEventListener: (art, fn) => { h[art] = fn; }, skipWaiting: async () => { uebersprungen = true; }, clients: { claim: async () => {}, matchAll: async () => [] /* r176: keine Kasse offen -> sofort übernehmen */ }, registration: { active: frueher ? {} : null, scope: 'http://x/pos/' }, location: { href: 'http://x/pos/service-worker.js' } };
  const box = { self, caches, console: { warn() {}, log() {}, error() {} }, Request: function (url) { this.url = url; }, URL, Response: { error: () => ({}) }, fetch: async () => { throw new Error('kein Netz'); }, setTimeout, location: self.location };
  vm.createContext(box); vm.runInContext(lies(datei) + '\n;this.__CACHE=CACHE;this.__ASSETS=ASSETS;', box);
  let fehler = null, warte = null; h.install({ waitUntil: (p) => { warte = p; } });
  try { await warte; } catch (e) { fehler = e; }
  return { fehler, uebersprungen, neu: speicher.has(box.__CACHE), alt: frueher ? speicher.has(frueher) : null, cache: box.__CACHE, assets: box.__ASSETS };
}

(async () => {
  for (const [ordner, vorsatz] of [['pos', 'kc-bildrechner-'], ['schulung/pos', 'kc-schulung-'], ['rechner', null]]) {
    const datei = ordner + '/service-worker.js';
    const ganz = await swLauf(datei, { frueher: null, fehlschlag: () => false });
    const v = vorsatz || ganz.cache.slice(0, ganz.cache.lastIndexOf('-') + 1);
    pr(`${ordner}: alle Dateien der Offline-Liste gibt es wirklich`, ganz.assets.every((a) => fs.existsSync(path.join(W, ordner, a.split('?')[0]))), `${ganz.assets.length} Dateien`);
    const update = await swLauf(datei, { frueher: v + 'alt', fehlschlag: () => false });
    pr(`${ordner}: vollständiges Update wird übernommen`, !update.fehler && update.uebersprungen && update.neu);
    const halb = await swLauf(datei, { frueher: v + 'alt', fehlschlag: (u) => /app\.js/.test(u) });
    pr(`${ordner}: unvollständiges Update wird NICHT übernommen, alter Speicher bleibt, halber neuer ist weg`, !!halb.fehler && !halb.uebersprungen && halb.alt === true && halb.neu === false, String(halb.fehler && halb.fehler.message));
    const erst = await swLauf(datei, { frueher: null, fehlschlag: (u) => /app\.js/.test(u) });
    pr(`${ordner}: Ersteinrichtung mit Lücke arbeitet wie bisher mit dem, was da ist`, !erst.fehler && erst.uebersprungen && erst.neu);
  }

  /* ---- 4. Analyse-Kern ---- */
  for (const ordner of ['cores', 'schulung/cores']) {
    const box = { window: { KCReleaseManifest: { register() {} } } }; vm.createContext(box);
    vm.runInContext(lies(ordner + '/sales-inventory-analysis-core/sales-inventory-analysis-core.js'), box);
    const core = box.window.KCSalesInventoryAnalysisCore;
    const artikel = [{ id: 'feuer', name: 'Feuerzangenbowle', category: 'Getränke' }];
    const zeile = (qty) => [{ id: 'feuer', name: 'Feuerzangenbowle', qty, price: 5 }];
    const bons = [
      { id: 'v1', time: '2026-12-19T12:00:00', registerId: 'K1', items: zeile(1) },
      { id: 'p1', time: '2026-12-19T12:05:00', registerId: 'K1', type: 'personal', items: zeile(1) },
      { id: 's1', time: '2026-12-19T12:06:00', registerId: 'K1', type: 'storno', originalType: 'personal', items: zeile(-1) },
      { id: 'h1', time: '2026-12-19T12:07:00', registerId: 'K1', type: 'storno', originalType: 'helfer', items: zeile(-1) },
    ];
    const a = core.analyze(bons, artikel, {});
    pr(`${ordner}: Storno eines Personal-/Helferbons verändert Umsatz und Kundenzahl nicht`, a.revenue === 5 && a.customers === 1, `Umsatz ${a.revenue}, Kunden ${a.customers}`);
    const lager = core.calculateStock([{ id: 'zucker', name: 'Zucker', unit: 'Stück', initial: 20, min: 3, reserve: 3, perSale: { feuer: 3 } }], [], bons, 1);
    pr(`${ordner}: ... und bucht keinen Verbrauch zurück`, lager[0].used === 3, `verbraucht ${lager[0].used}`);
    const echt = core.analyze([bons[0], { id: 's2', time: '2026-12-19T12:10:00', registerId: 'K1', type: 'storno', originalType: 'sale', items: zeile(-1) }], artikel, {});
    pr(`${ordner}: Storno eines normalen Verkaufs zählt weiter`, echt.revenue === 0, `Umsatz ${echt.revenue}`);
  }

  /* ---- 5. Jahreswechsel-Assistent und schlanker Bon (Quelltext) ---- */
  for (const d of ['pc-manager', 'schulung/pc-manager']) {
    const js = lies(d + '/app.js'), html = lies(d + '/index.html');
    pr(`${d}: Assistent schreibt keine toten Bonnummern-Schlüssel mehr`, !js.includes('localStorage.setItem("kc_bon_number_v040"') && !js.includes('localStorage.setItem("kc_bon_counter"'));
    pr(`${d}: Assistent sagt, dass die Bonnummern der Kassen weiterlaufen`, js.includes('Die Bonnummern der Kassen laufen fortlaufend weiter') && html.includes('Die Bonnummern der Kassen laufen fortlaufend weiter') && !js.includes('wurde gestartet. Nächste Bonnummer:'));
    pr(`${d}: Feld „Erste Bonnummer“ ist nicht mehr sichtbar, bleibt aber für den Ablauf vorhanden`, html.includes('<label style="display:none">Erste Bonnummer<input id="newBonStart"'));
  }
  for (const d of ['pos', 'schulung/pos']) pr(`${d}: schlanker Bon trägt originalType mit`, lies(d + '/app.js').includes('"originalTransactionId","originalBon","originalType"')); // r178: dahinter folgen complaintOfIds/-Bons

  /* ---- 1. und 2. in der Kasse ---- */
  const PORT = Number(process.env.P || 8967); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: OHNE_ECHTSERVER });
  try {
    for (const seite of ['pos', 'schulung/pos']) {
      const c = await ohneUebungszwang(b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } }));
      await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
      await c.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message));
      await p.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
      await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(800);
      const r = await p.evaluate(async () => {
        document.querySelectorAll('dialog[open]').forEach((d) => d.close());
        const aus = {}; const start = state.master.trainingMode === true;
        state.master.rushMode = false; state.cart = []; renderCart();
        addConfiguredProduct(PRODUCTS.find((x) => x.id === 'grot'), null);
        aus.gesperrt = setTrainingMode(!start) === false && (state.master.trainingMode === true) === start && state.cart.length === 1;
        aus.hinweis = document.body.innerText.includes('Erst den offenen Bon abschließen oder verwerfen');
        // Stoßzeiten-Knopf darf den Übungs-Bon nicht still zum echten Bon machen
        state.master.trainingMode = true; document.getElementById('rushModeBtn').onclick();
        aus.stoss = state.master.trainingMode === true && !state.master.rushMode && state.cart.length === 1;
        state.cart = []; renderCart(); state.master.trainingMode = false; saveMaster();
        aus.leerAn = setTrainingMode(true) === true && state.master.trainingMode === true;
        const g = KCGutschein.ausstellen(50, 'gutschein'); aus.uebung = g.training === true;
        aus.imTraining = KCGutschein.uebungsSperre(g) === '';
        aus.leerAus = setTrainingMode(false) === true && state.master.trainingMode === false;
        aus.sperre = KCGutschein.uebungsSperre(g);
        const e = KCGutschein.einloesen(g.code, 12.5, { bon: 'TEST' });
        aus.abgelehnt = e.ok === false && KCGutschein.finde(g.code).balance === 50; aus.grund = e.grund;
        aus.verpflichtung = KCGutschein.offeneVerpflichtung();
        // Gutschein-Zeile im Bon: Abschluss wird abgelehnt
        addConfiguredProduct(PRODUCTS.find((x) => x.id === 'grot'), null);
        state.cart.push({ key: 'gutschein:' + g.code, id: 'VOUCHER-' + g.code, name: 'Gutschein', price: -1, normalPrice: -1, qty: 1, option: null, deposits: [], lockedQuantity: true, voucherCredit: { code: g.code } });
        aus.bon = kcGutscheinZeilenPruefen('cash'); state.cart = []; renderCart();
        const echt = KCGutschein.ausstellen(10, 'gutschein');
        aus.echt = echt.training === false && KCGutschein.einloesen(echt.code, 4, { bon: 'TEST2' }).ok === true && KCGutschein.offeneVerpflichtung() === 6;
        return aus;
      });
      pr(`${seite}: Trainingsmodus lässt sich mit offenem Bon nicht umschalten, der Bon bleibt`, r.gesperrt, JSON.stringify(r));
      pr(`${seite}: die Kasse sagt, was zu tun ist`, r.hinweis);
      pr(`${seite}: Stoßzeiten beenden das Training nicht, solange ein Übungs-Bon offen ist`, r.stoss);
      pr(`${seite}: mit leerem Bon geht das Umschalten wie bisher`, r.leerAn && r.leerAus);
      pr(`${seite}: Übungs-Gutschein gilt im Training, im echten Verkauf nicht`, r.uebung && r.imTraining && /Übungs-Gutschein/.test(r.sperre) && r.abgelehnt, r.grund);
      pr(`${seite}: Übungs-Gutschein als Zeile im Bon verhindert den Abschluss`, /Übungs-Gutschein/.test(r.bon), r.bon);
      pr(`${seite}: Übungs-Gutschein zählt nicht als offene Verpflichtung, ein echter Gutschein geht wie bisher`, r.verpflichtung === 0 && r.echt, String(r.verpflichtung));
      pr(`${seite}: keine Skriptfehler`, js.length === 0, js.join(' | '));
      await c.close();
    }
  } catch (e) { pr('Testlauf ohne Abbruch', false, e.message.split('\n')[0]); } finally { await b.close(); s.close(); }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`); process.exit(f ? 1 : 0);
})();
