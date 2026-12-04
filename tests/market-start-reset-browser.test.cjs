// KC-MARKTSTART-MINIPC (Browser-Seite): market-start-reset/ wirklich im Browser ausführen.
// Altlasten (inkl. der seit dem ersten Bau dazugekommenen Warteschlangen, Gutscheine, Stempelzeiten) müssen weg sein,
// Stammdaten/Einstellungen/Kopplung müssen bleiben, und solange Vorführdaten geladen sind, ist das Leeren gesperrt.
// Aufruf: node tests/market-start-reset-browser.test.cjs
'use strict';
try { require.resolve('playwright'); } catch (e) { console.log('  ueberspringen: Playwright nicht installiert'); process.exit(0); }
const path = require('path'), fs = require('fs'), http = require('http');
const { chromium } = require('playwright');
const W = path.join(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => { let f = path.join(W, decodeURIComponent(q.url.split('?')[0])); try { if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); } catch (e) { /* */ }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
let fehler = 0, ok = 0;
const pruefe = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z !== '' ? '  [' + z + ']' : ''}`); if (b) ok++; else fehler++; };

const ALTLAST = ['kc_transactions_v040', 'kc_closings', 'kc_tip_records', 'kc_sync_offene_buchungen_v1', 'kc_sync_outbox_v1', 'kc_sync_ack_v1',
  'kc_vouchers_v1', 'kc_ausverkauft_v1', 'kc_time_clock_events_v1', 'kc_account_events_v029', 'kc_uebergabeprotokolle_v1', 'kc_bargeld_uebergaben_v1',
  'kcm_sales', 'kcm_closings', 'kcm_time_clock_events_v1', 'kcm_event_participation_v1', 'kcm_versendete_abschluesse_v1'];
const BLEIBT = ['kc_products_v050', 'kc_master_v040', 'kc_sync_connection_v1', 'kc_kartenschluessel_v1', 'kc_time_clock_people_v1', 'kc_account_master_v029',
  'kcm_articles', 'kcm_settings', 'kcm_accounts', 'kcm_time_clock_people_v1', 'kc_bon_number_v040'];

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const basis = `http://127.0.0.1:${server.address().port}`;
  const b = await chromium.launch();
  try {
    const c = await b.newContext(); const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message));
    await p.goto(basis + '/market-start-reset/index.html');
    // Speicher wie nach den Probeläufen füllen (gleiche Herkunft wie die Kasse)
    await p.evaluate(async ({ ALTLAST, BLEIBT }) => {
      for (const k of ALTLAST) localStorage.setItem(k, JSON.stringify([{ id: 'test-' + k }]));
      for (const k of BLEIBT) localStorage.setItem(k, JSON.stringify({ bleibt: k }));
      localStorage.setItem('kc_vorfuehrdaten_aktiv', '1');
      await new Promise((ok, nein) => { const q = indexedDB.open('kc_pos_transactions_v1', 1);
        q.onupgradeneeded = (e) => { const db = e.target.result; db.createObjectStore('transactions', { keyPath: 'transactionId' }); db.createObjectStore('trainingTransactions', { keyPath: 'transactionId' }); };
        q.onsuccess = () => { const db = q.result; const tx = db.transaction(['transactions', 'trainingTransactions'], 'readwrite');
          tx.objectStore('transactions').put({ transactionId: 'T-1', total: 5.5 }); tx.objectStore('trainingTransactions').put({ transactionId: 'TR-1', total: 3 });
          tx.oncomplete = () => { db.close(); ok(); }; tx.onerror = () => nein(tx.error); };
        q.onerror = () => nein(q.error); });
    }, { ALTLAST, BLEIBT });
    await p.reload(); await p.waitForTimeout(800);

    // Vorführdaten geladen -> gesperrt
    const status1 = await p.locator('#status').innerText();
    await p.fill('#confirmText', 'MARKTSTART 2026');
    pruefe('Vorführdaten geladen: Hinweis und Knopf gesperrt', /Vorführdaten/.test(status1) && await p.locator('#executeBtn').isDisabled(), status1.slice(0, 80));
    await p.evaluate(() => document.getElementById('executeBtn').click());
    pruefe('Gesperrt heißt: nichts gelöscht', await p.evaluate(() => localStorage.getItem('kc_sync_offene_buchungen_v1') !== null));

    // Vorführdaten entfernt (wie über den Knopf) -> Vorschau, Bestätigen, Ausführen
    await p.evaluate(() => localStorage.removeItem('kc_vorfuehrdaten_aktiv'));
    await p.click('#previewBtn'); await p.waitForTimeout(500);
    const vorschau = await p.locator('#previewDetails').innerText();
    pruefe('Vorschau nennt die neuen Ablagen (Warteschlange, Gutscheine, Stempel)', /kc_sync_offene_buchungen_v1/.test(vorschau) && /kc_vouchers_v1/.test(vorschau) && /kcm_time_clock_events_v1/.test(vorschau));
    pruefe('Vorschau zählt den Verkauf in der Datenbank', (await p.locator('#posSales').innerText()).trim() !== '0');
    await p.fill('#confirmText', 'falsch');
    pruefe('Falsches Wort: Knopf bleibt gesperrt', await p.locator('#executeBtn').isDisabled());
    await p.fill('#confirmText', 'MARKTSTART 2026');
    await p.click('#executeBtn'); await p.waitForTimeout(1200);
    const nach = await p.evaluate(({ ALTLAST, BLEIBT }) => ({ rest: ALTLAST.filter((k) => localStorage.getItem(k) !== null), fehlt: BLEIBT.filter((k) => localStorage.getItem(k) === null) }), { ALTLAST, BLEIBT });
    pruefe('Alle Altlasten im Browser entfernt', !nach.rest.length, nach.rest.join(','));
    pruefe('Stammdaten, Einstellungen, Kopplung, Kartenschlüssel bleiben', !nach.fehlt.length, nach.fehlt.join(','));
    const idb = await p.evaluate(() => new Promise((ok) => { const q = indexedDB.open('kc_pos_transactions_v1', 1); q.onsuccess = () => { const db = q.result; const tx = db.transaction(['transactions', 'trainingTransactions']);
      let n = 0, offen = 2; for (const s of ['transactions', 'trainingTransactions']) { const r = tx.objectStore(s).count(); r.onsuccess = () => { n += r.result; if (!--offen) { db.close(); ok(n); } }; } }; }));
    pruefe('Verkaufsdatenbank (IndexedDB) leer', idb === 0, String(idb));
    pruefe('Protokolleintrag auf dem Gerät', await p.evaluate(() => JSON.parse(localStorage.getItem('kc_market_start_local_audit_v1') || '[]').length === 1));
    pruefe('Keine Programmfehler', !js.length, js.join(' | '));
  } catch (e) { console.log('ABBRUCH:', e && e.stack || e); fehler++; }
  await b.close(); server.close();
  console.log(`\nMarktstart Browser-Seite: ${ok}/${ok + fehler} bestanden`);
  process.exit(fehler ? 1 : 0);
})();
