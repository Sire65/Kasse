/* RECHNER-001 – KC Bilderrechner ohne Speicherung.
 *
 * Prueft:
 *  A) rechner/ ist aus dem aktuellen pos/ gebaut (keine veraltete Kopie, keine eigene app.js).
 *  B) Im Rechner werden die Module fuer Kassenvorgaenge nicht geladen, die Sperre laedt zuerst.
 *  C) Im Browser: Warenkorb rechnen und abschliessen -> KEIN Verkauf in localStorage oder
 *     IndexedDB, keine Bonnummer hochgezaehlt, Altdaten einer Kasse unsichtbar und unberuehrt.
 *  D) Kommen/Gehen (Stempeluhr) und Stammdaten duerfen weiter gespeichert werden.
 *  E) Zum Vergleich: die Kasse (pos/) speichert denselben Verkauf weiterhin.
 */
const fs = require('fs'), path = require('path'), http = require('http');
const WURZEL = path.join(__dirname, '..');
const bau = require('../tools/rechner-bauen.cjs');
let fehler = 0;
const pruefe = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) fehler++; };

// ---------- A/B: Quelltext ----------
const erzeugt = bau.baue();
for (const [n, t] of Object.entries(erzeugt)) {
  const p = path.join(WURZEL, 'rechner', n);
  pruefe(`rechner/${n} ist aktuell gebaut`, fs.existsSync(p) && fs.readFileSync(p, 'utf8') === t);
}
const idx = fs.readFileSync(path.join(WURZEL, 'rechner/index.html'), 'utf8');
pruefe('Keine eigene app.js im Rechner (dieselbe Datei wie die Kasse)', !fs.existsSync(path.join(WURZEL, 'rechner/app.js')) && /<base href="\.\.\/pos\/">/.test(idx) && /'app\.js\?build=/.test(idx));
const ersteSkripte = [...idx.matchAll(/<script[^>]*src="([^"]+)"/g)].map((m) => m[1]);
pruefe('Speichersperre ist das allererste Skript', /rechner-speichersperre\.js/.test(ersteSkripte[0] || ''), ersteSkripte[0]);
pruefe('Umsatzspeicher der Kasse ersetzt', !/kc-transaction-store\.js/.test(idx) && /rechner-umsatzspeicher\.js/.test(idx));
for (const m of bau.NICHT_LADEN) pruefe(`${m} wird im Rechner nicht geladen`, !idx.includes(m));
pruefe('Rechner-Modus laedt nach app.js', idx.indexOf("'app.js?") < idx.indexOf('rechner-modus.js'));
const sw = fs.readFileSync(path.join(WURZEL, 'rechner/service-worker.js'), 'utf8');
pruefe('Eigener Offline-Speicher (kc-rechner-*), raeumt keine Kasse auf', !sw.includes('kc-bildrechner-') && sw.includes('"kc-rechner-"'));
const sperre = fs.readFileSync(path.join(WURZEL, 'rechner/rechner-speichersperre.js'), 'utf8');
pruefe('Sperre hat keinen Schalter/keine Ausnahme fuer Umsatzdaten', !/kc_transactions|kc_closings|kc_voids|kc_tip|kc_cash_withdrawals|kc_vouchers|kc_sync_offene|kc_tse_/.test(sperre.split('const NUR_LESEN')[0]));

// ---------- C/D/E: Browser ----------
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { console.log('  Browserteil uebersprungen: Playwright nicht installiert'); abschluss(); }
if (chromium) {
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
  const s = http.createServer((q, r) => { const p = path.join(WURZEL, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end('x'); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
  (async () => {
    await new Promise((r) => s.listen(8873, '127.0.0.1', r));
    const b = await chromium.launch();
    const ALT_BON = { transactionId: 'alt-kasse-1', bon: '000041', bonNumber: '000041', due: 9.5, time: '2026-11-20T10:00:00Z' };

    async function lauf(pfad) {
      const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
      const p = await ctx.newPage();
      const seitenfehler = [];
      p.on('pageerror', (e) => seitenfehler.push(e.message));
      await p.addInitScript((alt) => {
        // Rohes Lesen am Rechner vorbei - NUR fuer diese Pruefung, um echte Speicherinhalte zu sehen.
        const echt = Storage.prototype.getItem;
        window.__rohLesen = (k) => echt.call(localStorage, k);
        if (sessionStorage.getItem('i')) return;
        sessionStorage.setItem('i', '1');
        localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false, nextBon: 42 }));
        localStorage.setItem('kc_offers_v100', '[]');
        localStorage.setItem('kc_transactions_v040', JSON.stringify([alt]));   // Altdaten einer Kasse
        localStorage.setItem('kc_cash_withdrawals_v018', JSON.stringify([{ withdrawalId: 'w1', amount: 5 }]));
      }, ALT_BON);
      await p.goto('http://127.0.0.1:8873' + pfad);
      await p.waitForTimeout(2500);
      await p.evaluate(() => { const k = [...document.querySelectorAll('button')].find((x) => /KASSE STARTEN/i.test(x.textContent)); if (k) k.click(); });
      await p.waitForTimeout(500);
      await p.evaluate(() => { const k = [...document.querySelectorAll('button')].find((x) => /^OK$/.test(x.textContent.trim()) && x.offsetParent); if (k) k.click(); });
      await p.waitForTimeout(500);
      const vorher = await p.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = window.__rohLesen(k); } return o; });
      const imRechnerSichtbar = await p.evaluate(() => ({ tx: readTransactions().length, rohTx: localStorage.getItem('kc_transactions_v040') }));
      await p.evaluate(() => { const pr = productsForSale().find((x) => x.id === 'grot') || productsForSale()[0]; addConfiguredProduct(pr, null); addConfiguredProduct(pr, null); });
      await p.waitForTimeout(200);
      const summe = await p.evaluate(() => total());
      await p.evaluate(() => document.getElementById('payBtn').click());
      await p.waitForTimeout(1500);
      const nachher = await p.evaluate(async () => {
        const ls = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); ls[k] = window.__rohLesen(k); }
        let dbs = []; try { dbs = (await indexedDB.databases()).map((d) => d.name); } catch (e) { dbs = ['?']; }
        const sichtbar = (id) => { const n = document.getElementById(id); const c = n && getComputedStyle(n); return !!(n && c.display !== 'none' && c.visibility !== 'hidden' && c.pointerEvents !== 'none' && n.getClientRects().length); };
        return {
          ls, dbs, warenkorbLeer: state.cart.length === 0, txImSpeicher: readTransactions().length,
          kennzeichen: (() => { const n = document.getElementById('kcRechnerKennzeichen'); return !!(n && getComputedStyle(n).display !== 'none' && n.getClientRects().length); })(), personal: sichtbar('staffBtn'), bezahlen: sichtbar('payBtn'),
          ausgeblendet: ['staffBtn', 'keepAsTipBtn', 'accountChargeBtn', 'complaintBtn', 'trainingModeTopBtn'].filter(sichtbar), speicherText: /Speicherung auf diesem Ger|lokal gespeichert/.test(document.body.innerText),
          store: !!window.KCTransactionStore?.RECHNER_OHNE_SPEICHERUNG, tse: typeof window.KCTseRelay, gutschein: typeof window.KCGutschein,
          stempeluhr: typeof window.KCTimeClockCore, verworfen: window.KCRechnerSperre?.verworfen?.() || null
        };
      });
      return { p, ctx, seitenfehler, vorher, nachher, summe, imRechnerSichtbar };
    }

    // ---- Rechner ----
    console.log('== /rechner/index.html');
    const r = await lauf('/rechner/index.html');
    const roh = (k) => r.p.evaluate((key) => window.__rohLesen(key), k);
    pruefe('Keine Seitenfehler im Rechner', r.seitenfehler.length === 0, r.seitenfehler.slice(0, 3).join(' | '));
    pruefe('Rechnen funktioniert (Summe > 0, Warenkorb danach leer)', r.summe > 0 && r.nachher.warenkorbLeer, `Summe ${r.summe}`);
    pruefe('Altdaten einer Kasse sind im Rechner unsichtbar', r.imRechnerSichtbar.tx === 0 && r.imRechnerSichtbar.rohTx === null, JSON.stringify(r.imRechnerSichtbar));
    pruefe('Kein Verkauf im Arbeitsspeicher nach Abschluss', r.nachher.txImSpeicher === 0);
    const neueSchluessel = Object.keys(r.nachher.ls).filter((k) => !(k in r.vorher));
    const darf = await r.p.evaluate((ks) => ks.map((k) => [k, window.KCRechnerSperre.darfSchreiben(k)]), neueSchluessel);
    pruefe('Nur freigegebene Schluessel neu im Speicher', darf.every(([, ok]) => ok), JSON.stringify(darf.filter(([, ok]) => !ok)));
    const geaendert = Object.keys(r.vorher).filter((k) => r.vorher[k] !== r.nachher.ls[k]);
    const geaendertVerboten = await r.p.evaluate((ks) => ks.filter((k) => k.startsWith('kc_') && !window.KCRechnerSperre.darfSchreiben(k)), geaendert);
    pruefe('Kein gesperrter Schluessel veraendert', geaendertVerboten.length === 0, JSON.stringify(geaendertVerboten));
    const kasseVorher = r.vorher.kc_transactions_v040, kasseJetzt = await roh('kc_transactions_v040');
    pruefe('Altdaten der Kasse unveraendert (nicht geloescht, nichts angehaengt)', kasseVorher === kasseJetzt && JSON.parse(kasseJetzt).length === 1);
    pruefe('Bonnummer nicht hochgezaehlt (Einstellungen nur lesend)', r.vorher.kc_master_v040 === (await roh('kc_master_v040')));
    pruefe('Keine Umsatz-Datenbank (IndexedDB) angelegt', !r.nachher.dbs.some((n) => /kc_pos_transactions/.test(String(n))), JSON.stringify(r.nachher.dbs));
    pruefe('Keine Meldewarteschlange fuer Verkaeufe', (await roh('kc_sync_offene_buchungen_v1')) === null);
    pruefe('Umsatzspeicher ist der Rechner-Speicher', r.nachher.store);
    pruefe('TSE-Relay und Gutschein nicht geladen', r.nachher.tse === 'undefined' && r.nachher.gutschein === 'undefined');
    pruefe('Kennzeichen "keine Speicherung" sichtbar, BEZAHLEN da', r.nachher.kennzeichen && r.nachher.bezahlen);
    pruefe('Personal, Trinkgeld, Konto, Reklamation ausgeblendet', r.nachher.ausgeblendet.length === 0, JSON.stringify(r.nachher.ausgeblendet));
    pruefe('Kein Text "Speicherung auf diesem Geraet"/"lokal gespeichert"', !r.nachher.speicherText);
    pruefe('Stempeluhr (Kommen/Gehen) geladen', r.nachher.stempeluhr !== 'undefined');
    await r.p.evaluate(() => localStorage.setItem('kc_time_clock_events_v1', JSON.stringify([{ kind: 'in', personId: 'test' }])));
    pruefe('Kommen/Gehen darf gespeichert werden', /"kind":"in"/.test(await roh('kc_time_clock_events_v1') || ''));
    await r.p.evaluate(() => localStorage.setItem('kc_closings', '[1]'));
    pruefe('Abschluss darf NICHT gespeichert werden', (await roh('kc_closings')) === null);
    await r.ctx.close();

    // ---- Kasse zum Vergleich ----
    console.log('== /pos/index.html (Vergleich, unveraendert)');
    const k = await lauf('/pos/index.html');
    pruefe('Kasse: keine Seitenfehler', k.seitenfehler.length === 0, k.seitenfehler.slice(0, 3).join(' | '));
    pruefe('Kasse speichert den Verkauf weiterhin', k.nachher.txImSpeicher >= 2 && k.nachher.dbs.includes('kc_pos_transactions_v1'), `${k.nachher.txImSpeicher} Vorgaenge`);
    pruefe('Kasse: Speichersperre ist dort NICHT aktiv', k.nachher.verworfen === null);
    await k.ctx.close();

    await b.close(); s.close();
    abschluss();
  })().catch((e) => { console.error(e); process.exit(1); });
}

function abschluss() {
  console.log(fehler ? `\n${fehler} Fehler` : '\nAlles OK');
  process.exit(fehler ? 1 : 0);
}
