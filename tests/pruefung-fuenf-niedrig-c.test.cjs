/* r160 (22.12.2026) – Korrekturen N3, N13, N18 aus PRUEFUNG_FUENF.md (NIEDRIG). Aufruf: node tests/pruefung-fuenf-niedrig-c.test.cjs
   N3  Storno-Bon ohne „STORNO zu Bon X“, Nachdruck nicht als Kopie gekennzeichnet.
   N13 Einzellisten Helfer/Personal: Storno bei der falschen Gruppe/Person, Wert Preis × Menge statt gebuchtem Betrag.
   N18 Import-Kern verwarf Storno-Verweis, Grund, Kunde, Gutscheinnummer → leere references.csv aus dem Manager-Speicher. */
'use strict';
const { ohneUebungszwang } = require('./hilfe-kasse-browser.cjs');   // r167: Schulungskasse bucht sonst nur Übungsbons
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => { try { return fs.readFileSync(path.join(W, d), 'utf8'); } catch (e) { return ''; } };
const GRENZE = setTimeout(() => { console.log('FEHLER  Zeitlimit (6 min) überschritten'); process.exit(1); }, 6 * 60 * 1000); GRENZE.unref();
const zeilen = (text) => String(text || '').split(/\r?\n/).filter((z) => z.trim()).length - 1;

(async () => {
  console.log('— Quelltext und Einbindung —');
  for (const d of ['pos', 'schulung/pos']) {
    const h = lies(d + '/index.html'), sw = lies(d + '/service-worker.js');
    pr(`${d}: Buildkennung r168 in Seite und Zwischenspeicher`, [h, sw].every((x) => x.includes('app.js?build=0.31.3.6-r190-update-ohne-haenger')));
  }
  for (const d of ['pc-manager', 'schulung/pc-manager']) {
    const h = lies(d + '/index.html');
    pr(`${d}: Import-Kern 0.5.10 und Sonderbuchungen 1.0.7 geladen`, h.includes('sales-import-core.js?build=0.5.10') && h.includes('kc-sonderbuchungen.js?build=1.0.7'));
  }
  pr('Import-Kern und Sonderbuchungen: Kasse und Schulung gleich', lies('cores/sales-import-core/sales-import-core.js') === lies('schulung/cores/sales-import-core/sales-import-core.js') && lies('pc-manager/kc-sonderbuchungen.js') === lies('schulung/pc-manager/kc-sonderbuchungen.js'));
  pr('Release-Manifest verlangt Import-Kern 0.5.10', ['latest-release-manifest.json', 'schulung/latest-release-manifest.json'].every((m) => JSON.parse(lies(m)).coreRequirements?.salesImportCore?.requiredVersion === '0.5.10' || lies(m).includes('"requiredVersion": "0.5.10"')));
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-fuenf-niedrig-c.test.cjs'));

  console.log('— N18 Import-Kern —');
  global.window = global;
  for (const kern of ['cores/sales-import-core/sales-import-core.js', 'schulung/cores/sales-import-core/sales-import-core.js']) {
    delete global.KCSalesImportCore; delete require.cache[require.resolve('../' + kern)]; require('../' + kern);
    const C = global.KCSalesImportCore;
    const F = require('./fixtures/dsfinvk-beispiel.js'), K = require('../cores/dsfinvk-export-core/dsfinvk-export-core.js'), V = require('../cores/dsfinvk-export-core/dsfinvk-vorgabe-2-4.js');
    const gespeichert = C.unpack(JSON.parse(C.stringifyStorage(F.BONS)));
    const st = gespeichert.find((b) => b.type === 'reversal') || {};
    pr(`${kern}: 0.5.10, Storno behält Verweis, Original-Bon und Grund (kompakter Speicher)`, C.VERSION === '0.5.10' && st.originalTransactionId === 'b01' && st.originalBon === '000001' && st.reason === 'Storno: falsch getippt', JSON.stringify([st.originalTransactionId, st.originalBon, st.reason]));
    const g = C.unpack(JSON.parse(C.stringifyStorage([{ transactionId: 'v1', bon: '9', time: '2026-12-21T10:00:00Z', registerId: 'K1', total: 5, due: 5, voucherCode: 'GS-9', accountId: 'A1', accountName: 'Verein', items: [] }])))[0];
    pr(`${kern}: Gutscheinnummer und Kundenkonto bleiben`, g.voucherCode === 'GS-9' && g.accountId === 'A1' && g.accountName === 'Verein');
    const ohne = C.unpack(JSON.parse(C.stringifyStorage([{ transactionId: 'p1', bon: '1', time: '2026-12-21T10:00:00Z', registerId: 'K1', total: 1, due: 1, items: [] }])))[0];
    pr(`${kern}: Bon ohne solche Felder bleibt schlank (keine leeren Felder)`, !('reason' in ohne) && !('originalTransactionId' in ohne) && !('voucherCode' in ohne));
    const alt = C.unpack({ format: 'KC_SALES_COMPACT_V1', a: [], r: [['K1', 'Kasse 1']], o: [''], m: ['cash'], y: ['sale'], d: [['x', '1', '2026-12-21T10:00:00Z', 0, 0, 0, 0, 0, 1, []]] })[0];
    pr(`${kern}: alter kompakter Speicher (ohne Stelle 13) wird weiter gelesen`, alt && alt.transactionId === 'x' && alt.total === 1);
    const baue = (bons) => { const r = K.baue({ vorgabe: V, bons, trinkgeld: F.TRINKGELD, entnahmen: F.ENTNAHMEN, abschluesse: F.ABSCHLUESSE, artikel: F.ARTIKEL, unternehmen: F.UNTERNEHMEN, von: F.VON, bis: F.BIS, jetzt: F.JETZT, quelle: 'Test' }); return Object.fromEntries(r.dateien.map((d) => [d.name, d.text])); };
    const direkt = zeilen(baue(F.BONS)['references.csv']), ausSpeicher = zeilen(baue(gespeichert)['references.csv']);
    pr(`${kern}: references.csv aus dem Manager-Speicher wie direkt (nicht leer)`, direkt > 0 && ausSpeicher === direkt, `${ausSpeicher}/${direkt}`);
  }

  let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); }
  if (pw) {
    const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
    const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, dd) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(dd); }); });
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
    const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
    try {
      for (const seite of ['pos', 'schulung/pos']) {
        console.log(`— ${seite}: N3 Bon-Druck —`);
        const ctx = await ohneUebungszwang(b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, timezoneId: 'Europe/Berlin' }));
        await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
        await ctx.route(/\/kc-sync-master-data(\?.*)?$/, (q) => q.fulfill({ status: 200, contentType: 'application/json', body: '{"vorhanden":false}' }));
        await ctx.route(/\/kc-sync-(record-event|hoechste-bon|sicherung|pending-command)(\?.*)?$/, (q) => q.abort());
        await ctx.routeWebSocket(/.*/, (ws) => ws.close());
        await ctx.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
        const p = await ctx.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (dl) => dl.accept().catch(() => {}));
        await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
        const r = await p.evaluate(async () => {
          const o = {}, seiten = [];
          const echtOpen = window.open;
          window.open = () => ({ document: { open() {}, write(h) { seiten.push(h); }, close() {} } });
          try {
            const zeit = new Date().toISOString(), rid = state.master.registerId;
            const verkauf = { transactionId: 'N3-V', bon: '000801', bonNumber: '000801', time: zeit, registerId: rid, type: 'sale', method: 'cash', total: 4, due: 4, items: [{ id: 'x', name: 'Test', price: 4, qty: 1, lineTotal: 4 }] };
            const storno = { transactionId: 'N3-S', bon: '000802', bonNumber: '000802', time: zeit, registerId: rid, type: 'reversal', method: 'cash', total: -4, due: -4, originalTransactionId: 'N3-V', originalBon: '000801', items: [{ id: 'x', name: 'Test', price: 4, qty: -1, lineTotal: -4 }] };
            const alt = _txCache; _txCache = [...alt, verkauf, storno];
            try {
              localStorage.removeItem('kc_bon_gedruckt_v1');
              printBonByNumber('000801'); printBonByNumber('000801'); openBonView('000802'); printBonByNumber('000802');
            } finally { _txCache = alt; }
            const text = (h) => h.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<script[\s\S]*?<\/script>/g, '');
            o.erst = /KOPIE – Nachdruck/.test(text(seiten[0] || ''));
            o.zweit = /KOPIE – Nachdruck/.test(text(seiten[1] || ''));
            o.stornoAnsicht = /STORNO zu Bon 000801/.test(text(seiten[2] || '')) && !/KOPIE – Nachdruck/.test(text(seiten[2] || ''));
            o.stornoDruck = /STORNO zu Bon 000801/.test(text(seiten[3] || ''));
            o.verkaufOhneStorno = !/STORNO zu Bon/.test(text(seiten[0] || ''));
            o.knopf = /kcBonGedruckt\(/.test(seiten[2] || '');
            localStorage.setItem('kc_bon_gedruckt_v1', '{kaputt');
            const alt2 = _txCache; _txCache = [...alt2, verkauf];
            try { openBonView('000801'); } finally { _txCache = alt2; }
            o.unlesbar = /KOPIE – Nachdruck/.test(text(seiten[4] || ''));
          } finally { window.open = echtOpen; }
          return o;
        });
        pr(`${seite}: erster Druck ohne KOPIE`, r.erst === false);
        pr(`${seite}: zweiter Druck desselben Bons „KOPIE – Nachdruck“`, r.zweit === true);
        pr(`${seite}: Storno-Bon zeigt „STORNO zu Bon 000801“ (Ansicht und Druck)`, r.stornoAnsicht === true && r.stornoDruck === true);
        pr(`${seite}: normaler Verkauf ohne Storno-Aufschrift`, r.verkaufOhneStorno === true);
        pr(`${seite}: Drucken-Knopf der Ansicht zählt den Druck mit`, r.knopf === true);
        pr(`${seite}: Zähler unlesbar → sicherheitshalber KOPIE`, r.unlesbar === true);
        pr(`${seite}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | '));
        await ctx.close();
      }
      for (const seite of ['pc-manager', 'schulung/pc-manager']) {
        console.log(`— ${seite}: N13 Einzellisten —`);
        const ctx = await ohneUebungszwang(b.newContext({ serviceWorkers: 'block', viewport: { width: 1400, height: 900 }, timezoneId: 'Europe/Berlin' }));
        await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
        await ctx.routeWebSocket(/.*/, (ws) => ws.close());
        const p = await ctx.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message));
        await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(3000);
        const r = await p.evaluate(() => {
          const z = '2026-12-21T15:00:00Z';
          const alt = sales;
          sales = [
            { transactionId: 'h1', bon: '1', time: z, registerId: 'KASSE-01', registerName: 'Kasse 1', operator: 'Anna', type: 'helfer', helperGroup: 'Bühne', method: 'helfer', total: 6, betraege: true,
              items: [{ id: 'g', name: 'Glühwein', qty: 2, price: 4, betrag: 6 }] },
            { transactionId: 'h1s', bon: '2', time: z, registerId: 'KASSE-01', registerName: 'Kasse 1', operator: 'Ben', type: 'reversal', originalType: 'helfer', originalTransactionId: 'h1', method: 'helfer', total: -6, betraege: true,
              items: [{ id: 'g', name: 'Glühwein', qty: -2, price: 4, betrag: -6 }] },
            { transactionId: 'p1', bon: '3', time: z, registerId: 'KASSE-01', registerName: 'Kasse 1', operator: 'Clara', type: 'personal', method: 'personal', total: 3, betraege: true,
              items: [{ id: 'k', name: 'Kakao', qty: 1, price: 3, betrag: 3 }] },
            { transactionId: 'p1s', bon: '4', time: z, registerId: 'KASSE-01', registerName: 'Kasse 1', operator: 'Dora', type: 'reversal', originalType: 'personal', originalTransactionId: 'p1', method: 'personal', total: -3, betraege: true,
              items: [{ id: 'k', name: 'Kakao', qty: -1, price: 3, betrag: -3 }] }];
          const tb = document.createElement('tbody');
          try {
            window.KCSonderbuchungen.tabelle('helfer', tb); const helfer = [...tb.querySelectorAll('tr')].map((x) => [...x.children].map((c) => c.textContent));
            window.KCSonderbuchungen.tabelle('personal', tb); const personal = [...tb.querySelectorAll('tr')].map((x) => [...x.children].map((c) => c.textContent));
            return { helfer, personal, version: window.KCSonderbuchungen.VERSION };
          } finally { sales = alt; }
        });
        const geld = (s) => Number(String(s).replace(/[^\d,-]/g, '').replace(',', '.'));
        const h = r.helfer, pe = r.personal;
        pr(`${seite}: Sonderbuchungen 1.0.7`, r.version === '1.0.7', r.version);
        pr(`${seite}: Helfer-Storno steht bei der Gruppe des Originals (Bühne)`, h.length === 2 && /^Storno · Bühne · Glühwein/.test(h[1][3]), JSON.stringify(h));
        pr(`${seite}: Helfer-Wert = gebuchter Betrag (6 € statt 2 × 4 €), Storno −6 €`, geld(h[0][5]) === 6 && geld(h[1][5]) === -6, JSON.stringify(h.map((x) => x[5])));
        pr(`${seite}: Personal-Storno steht bei der Person des Originals (Clara, nicht Dora)`, pe.length === 2 && /^Storno · Clara · Kakao/.test(pe[1][3]), JSON.stringify(pe.map((x) => x[3])));
        pr(`${seite}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | '));
        await ctx.close();
      }
    } finally { await b.close(); server.close(); }
  }
  console.log(`\n${n - f}/${n} bestanden${f ? `, ${f} FEHLER` : ''}`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
