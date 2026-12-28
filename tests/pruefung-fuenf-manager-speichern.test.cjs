/* r147 (21.12.2026) – Korrektur M9 aus PRUEFUNG_FUENF.md. Aufruf: node tests/pruefung-fuenf-manager-speichern.test.cjs
   Prüft (ohne die Korrektur rot):
   M9  PC-Manager: saveAll schreibt jede Ablage einzeln abgesichert, Abschlüsse/Zählungen/Geld zuerst, Verkäufe zuletzt. Ist der
       Speicher voll, bleiben die eingelesenen Abschlüsse gespeichert, und oben steht sichtbar, was NICHT gespeichert wurde.
       Zwei Fenster: das zweite sperrt sich und speichert nichts; „Hier weiterarbeiten“ übernimmt; schreibt ein anderes Fenster
       den Manager-Stand, sperrt sich dieses (Stand veraltet). */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => { try { return fs.readFileSync(path.join(W, d), 'utf8'); } catch (e) { return ''; } };
const GRENZE = setTimeout(() => { console.log('FEHLER  Zeitlimit (5 min) überschritten'); process.exit(1); }, 5 * 60 * 1000); GRENZE.unref();

(async () => {
  console.log('— Quelltext und Einbindung —');
  for (const d of ['pc-manager', 'schulung/pc-manager']) {
    const h = lies(d + '/index.html');
    pr(`${d}: Fenstersperre vor app.js geladen`, h.includes('<script src="kc-manager-fenster.js?build=1.0.0"></script><script src="kc-nummernwechsel.js?build=1.0.0"></script><script src="app.js?build=20261228-protokoll'));
    pr(`${d}: Verzehraufstellung 1.0.1 (meldet „nicht gespeichert“)`, h.includes('kc-verzehraufstellung.js?build=1.0.1') && /saveAll\(\) === false/.test(lies(d + '/kc-verzehraufstellung.js')));
    const a = lies(d + '/app.js'), s = a.slice(a.indexOf('function saveAll(){'), a.indexOf('function kcmSpeicherHinweis('));
    pr(`${d}: saveAll – jede Ablage einzeln abgesichert, Abschlüsse vor Verkäufen`, /for\(const \[schluessel,wert\] of ablagen\)\{try\{localStorage\.setItem/.test(s) && s.indexOf('"kcm_closings"') > 0 && s.indexOf('"kcm_closings"') < s.indexOf('"kcm_sales"'));
    pr(`${d}: saveAll – gesperrtes Fenster speichert nicht; Start-Speichern nicht verschoben`, /if\(window\.KCManagerFenster\?\.gesperrt\?\.\(\)\)\{/.test(s) && !/setTimeout\(saveAll/.test(s));
    pr(`${d}: alle 31 Ablagen weiter dabei`, (s.match(/\["kcm_[a-z_]+",\(\)=>/g) || []).length === 31);
  }
  pr('Fenstersperre: Kasse und Schulung gleich', !!lies('pc-manager/kc-manager-fenster.js') && lies('pc-manager/kc-manager-fenster.js') === lies('schulung/pc-manager/kc-manager-fenster.js'));
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-fuenf-manager-speichern.test.cjs'));

  let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); }
  if (pw) {
    const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
    const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, dd) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(dd); }); });
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
    const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
    const neuerKontext = async () => {
      const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } });
      await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
      await ctx.routeWebSocket(/.*/, (ws) => ws.close());
      return ctx;
    };
    const seite = async (ctx, adresse, js) => { const p = await ctx.newPage(); p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (dl) => dl.accept().catch(() => {})); await p.goto(adresse); await p.waitForTimeout(2500); return p; };
    try {
      for (const d of ['pc-manager', 'schulung/pc-manager']) {
        const URL_M = `http://127.0.0.1:${PORT}/${d}/index.html`;
        console.log(`— ${d}: Speicher voll —`);
        let ctx = await neuerKontext(); const js = [];
        const a = await seite(ctx, URL_M, js);
        // r175: Die Schulung füllt beim Start Vorführdaten ein und lädt neu – die Fenster-Entscheidung fällt dann später als nach 2,5 s.
        // Der Test wartete nicht darauf und schlug gelegentlich fehl. Jetzt wartet er, bis die Entscheidung gefallen ist.
        await a.waitForFunction(() => window.KCManagerFenster?.entschieden?.() === true, null, { timeout: 15000 }).catch(() => {});
        const start = await a.evaluate(() => ({ frei: window.KCManagerFenster?.entschieden?.() === true && !window.KCManagerFenster.gesperrt(), gespeichert: localStorage.getItem('kcm_settings') !== null && localStorage.getItem('kcm_closings') !== null })).catch(() => ({}));
        pr(`${d}: einziges Fenster arbeitet und speichert beim Start wie bisher`, start.frei && start.gespeichert, JSON.stringify(start));
        const voll = await a.evaluate(() => {
          const o = {};
          const echt = Storage.prototype.setItem;
          Storage.prototype.setItem = function (k, v) { if (k === 'kcm_sales' || k === 'kcUebung:kcm_sales' /* r186: eigene Ablage der Schulung */) { const e = new Error('Speicher voll (Test)'); e.name = 'QuotaExceededError'; throw e; } return echt.call(this, k, v); };
          try {
            closings.push({ closingId: 'TEST-VOLL-1', registerId: 'KASSE-01', createdAt: new Date().toISOString(), format: 'KC_CASH_CLOSING' });
            cashCounts.push({ countId: 'TEST-ZAEHL-1', registerId: 'KASSE-01' });
            try { o.rueck = saveAll(); } catch (e) { o.wurf = e.message; }
            o.abschluss = (JSON.parse(localStorage.getItem('kcm_closings') || '[]')).some((c) => c.closingId === 'TEST-VOLL-1');
            o.zaehlung = (JSON.parse(localStorage.getItem('kcm_cashcounts') || '[]')).some((c) => c.countId === 'TEST-ZAEHL-1');
            const box = document.getElementById('kcmSpeicherFehler'); o.hinweis = box ? box.textContent : '';
            o.sichtbar = !!box && box.getBoundingClientRect().height > 0;
          } finally { Storage.prototype.setItem = echt; }
          try { o.rueck2 = saveAll(); } catch (e) { o.wurf2 = e.message; }
          o.hinweisWeg = !document.getElementById('kcmSpeicherFehler');
          return o;
        }).catch((e) => ({ fehler: e.message.split('\n')[0] }));
        pr(`${d}: Speicher voll – saveAll wirft nicht, meldet false`, voll.rueck === false && !voll.wurf, JSON.stringify(voll).slice(0, 160));
        pr(`${d}: Speicher voll – eingelesener Abschluss und Zählung trotzdem gespeichert`, voll.abschluss === true && voll.zaehlung === true, JSON.stringify(voll).slice(0, 160));
        pr(`${d}: Speicher voll – sichtbarer Hinweis „NICHT gespeichert: Verkäufe“`, voll.sichtbar && /NICHT gespeichert/.test(voll.hinweis) && /Verkäufe/.test(voll.hinweis), voll.hinweis);
        pr(`${d}: danach normal gespeichert – Hinweis verschwindet`, voll.rueck2 === true && voll.hinweisWeg, JSON.stringify(voll).slice(0, 160));

        console.log(`— ${d}: zwei Fenster —`);
        // Der Manager speichert schon beim Start (saveAll) - es schreibt nur zurück, was das Fenster gerade gelesen hat. Ein zweites
        // Fenster darf den gespeicherten Stand dabei nicht verändern, und das erste Fenster arbeitet weiter.
        const STAND = ['kcm_closings', 'kcm_cashcounts', 'kcm_sales', 'kcm_settings', 'kcm_articles', 'kcm_accounts', 'kcm_groups'];
        const standVorher = await a.evaluate((k) => k.map((x) => localStorage.getItem(x)), STAND);
        const b2 = await seite(ctx, URL_M, js);
        await b2.waitForTimeout(1000);
        const standNachher = await a.evaluate((k) => k.map((x) => localStorage.getItem(x)), STAND);
        pr(`${d}: gespeicherter Manager-Stand bleibt beim Öffnen des zweiten Fensters gleich`, JSON.stringify(standVorher) === JSON.stringify(standNachher));
        const zwei = await b2.evaluate(() => {
          const o = { gesperrt: !!window.KCManagerFenster?.gesperrt?.(), wand: !!document.getElementById('kcmFensterSperre') };
          const vorher = localStorage.getItem('kcm_settings');
          try { settings.__zweitesFenster = 1; o.rueck = saveAll(); } catch (e) { o.wurf = e.message; }
          o.unveraendert = localStorage.getItem('kcm_settings') === vorher;
          return o;
        }).catch((e) => ({ fehler: e.message.split('\n')[0] }));
        pr(`${d}: zweites Fenster ist gesperrt (Hinweis über dem Bildschirm)`, zwei.gesperrt && zwei.wand, JSON.stringify(zwei));
        pr(`${d}: gesperrtes Fenster überschreibt den Stand nicht`, zwei.rueck === false && zwei.unveraendert, JSON.stringify(zwei));
        const ersteFrei = await a.evaluate(() => !window.KCManagerFenster.gesperrt()).catch(() => false);
        pr(`${d}: erstes Fenster arbeitet weiter`, ersteFrei);
        await b2.evaluate(() => document.getElementById('kcmFensterUebernehmen').click()).catch(() => {});   // Knopf drücken
        await b2.waitForEvent('load', { timeout: 15000 }).catch(() => {}); await b2.waitForTimeout(2500);   // lädt mit frischem Stand neu (Hintergrund-Tab: etwas langsamer)
        const nachher = { a: await a.evaluate(() => window.KCManagerFenster.gesperrt()).catch(() => 'weg'), b: await b2.evaluate(() => window.KCManagerFenster.gesperrt()).catch(() => 'weg') };
        pr(`${d}: „Hier weiterarbeiten“ übernimmt: zweites frei, erstes gesperrt`, nachher.a === true && nachher.b === false, JSON.stringify(nachher));
        await ctx.close();

        console.log(`— ${d}: Stand von anderswo geändert —`);
        ctx = await neuerKontext();
        const c = await seite(ctx, URL_M, js);
        await ctx.route(/\/__fremd\.html$/, (q) => q.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>fremd</title>' }));
        const fremd = await seite(ctx, `http://127.0.0.1:${PORT}/__fremd.html`, []);   // ein anderes Programm derselben Herkunft
        await fremd.evaluate(() => localStorage.setItem('kcm_closings', JSON.stringify([{ closingId: 'VON-ANDERSWO' }]))).catch(() => {});
        await c.waitForTimeout(500);
        const netz = await c.evaluate(() => ({ gesperrt: window.KCManagerFenster.gesperrt(), text: document.getElementById('kcmFensterSperreText')?.textContent || '', rueck: saveAll(), fremdBleibt: /VON-ANDERSWO/.test(localStorage.getItem('kcm_closings') || '') })).catch((e) => ({ fehler: e.message.split('\n')[0] }));
        if (d === 'schulung/pc-manager') {   // r186 (KC-SCHULUNGS-MANAGER-EIGENE-ABLAGE): Die Übung hat ihren eigenen Stand – sie läuft weiter und überschreibt den echten nicht.
          const echterStand = await fremd.evaluate(() => localStorage.getItem('kcm_closings'));
          pr(`${d}: anderes Fenster schreibt den echten Manager-Stand → Übung läuft weiter, der echte Stand bleibt`, netz.gesperrt === false && netz.rueck === true && echterStand === JSON.stringify([{ closingId: 'VON-ANDERSWO' }]), JSON.stringify([netz, echterStand]).slice(0, 200));
        } else pr(`${d}: anderes Fenster schreibt den Manager-Stand → dieses sperrt sich und schreibt nicht zurück`, netz.gesperrt === true && /anderen Fenster/.test(netz.text) && netz.rueck === false && netz.fremdBleibt, JSON.stringify(netz).slice(0, 200));
        pr(`${d}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | '));
        await ctx.close();
      }
    } finally { await b.close(); server.close(); }
  }
  console.log(`\n${n - f}/${n} bestanden${f ? `, ${f} FEHLER` : ''}`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
