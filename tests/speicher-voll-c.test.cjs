/* r138 (20.12.2026) – dritte Prüfung, Paket C „Datenverlust bei vollem Speicher“. Aufruf: node tests/speicher-voll-c.test.cjs
   Prüft (ohne die Korrekturen jeweils rot):
   1 KC-KASSE-BELEGFOTO-INDEXEDDB      Belegfotos liegen nicht mehr in localStorage, sondern in einer eigenen IndexedDB-Ablage;
                                       12 Fotos à ~1 MB füllen den Speicher nicht mehr; alte Fotos werden beim Start umgelagert;
                                       die Vollsicherung enthält die Fotos weiter; Fernlöschen löscht die Fotoablage mit
   2 KC-KASSE-PARKEN-SPEICHER-VOLL     Parken bei vollem Speicher: Warenkorb bleibt, Fehler sichtbar, kein „Bon geparkt“
   3 KC-KASSE-SPEICHER-VOLL-SICHTBAR   „Stimmt so“ bei vollem Speicher: Trinkgeld geht nicht verloren, Fehler sichtbar, wird nachgetragen
   4 KC-KASSE-REKLAMATION-NICHT-DOPPELT Reklamation (alter Weg) bei vollem Speicher: nichts gebucht; scheitert nur das Protokoll,
                                       bucht erneutes Tippen kein zweites Mal */
'use strict';
const { ohneUebungszwang } = require('./hilfe-kasse-browser.cjs');   // r167: Schulungskasse bucht sonst nur Übungsbons
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');

console.log('— Quelltext —');
for (const d of ['pos', 'schulung/pos']) {
  pr(`${d}: Fernlöschen löscht auch die Belegfoto-Ablage`, lies(d + '/kc-sync-remote-command.js').includes("indexedDB.deleteDatabase('kc_belegfotos_v1')"));
}
pr('Schulung: Parken gleich wie Kasse', lies('schulung/pos/kc-oberflaechen-anwenden.js') === lies('pos/kc-oberflaechen-anwenden.js'));

let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); console.log(`\n${n - f}/${n} Prüfungen bestanden`); process.exit(f ? 1 : 0); }
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const ohneLaerm = (js) => js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR|4739|supabase|aborted/i.test(x));

// Speicher-voll-Simulation: setItem wirft für gewählte Schlüssel einen QuotaExceededError.
// window.__voll = { schluessel: Set-Liste, abSchreibvorgang: n (erst ab dem n-ten Schreiben dieses Schlüssels) }
const VOLL_SKRIPT = () => {
  const orig = Storage.prototype.setItem; const zaehler = {};
  Storage.prototype.setItem = function (k, v) {
    const c = window.__voll;
    if (c && c.schluessel.includes(k)) { zaehler[k] = (zaehler[k] || 0) + 1; if (zaehler[k] >= (c.ab || 1)) throw new DOMException('Speicher voll (Test)', 'QuotaExceededError'); }
    return orig.call(this, k, v);
  };
  window.__vollSetzen = (c) => { window.__voll = c; Object.keys(zaehler).forEach((k) => delete zaehler[k]); };
};

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
  const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
  try {
    for (const seite of ['pos', 'schulung/pos']) {
      console.log(`— ${seite} —`);
      const ctx = await ohneUebungszwang(b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, timezoneId: 'Europe/Berlin' }));
      await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
      await ctx.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await ctx.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
      await p.clock.setFixedTime(new Date('2026-12-20T15:30:00+01:00'));
      await p.addInitScript(VOLL_SKRIPT);
      await p.addInitScript(() => { window.addEventListener('unhandledrejection', (e) => { (window.__unbehandelt = window.__unbehandelt || []).push(String(e.reason && e.reason.message || e.reason)); }); });
      await p.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
      await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(800);

      // Vorbereitung: Hinweise mitschreiben, Testmodus aus (Reklamationen sind dort gesperrt)
      await p.evaluate(() => {
        window.__hinweise = []; const alt = setSystemHint; setSystemHint = function (t, k) { window.__hinweise.push(`${k || 'ok'}:${t}`); return alt.apply(this, arguments); };
        window.__meldungen = []; const altN = window.notify; if (typeof notify === 'function') { notify = function (k, t) { window.__meldungen.push(`${k}:${t}`); try { return altN.apply(this, arguments); } catch (e) { return null; } }; }
        state.master.trainingMode = false; saveMaster();
      });

      // 1 Belegfotos: 12 Entnahmen mit je ~1 MB Foto (zusammen mehr als localStorage fasst)
      const foto = await p.evaluate(async () => {
        const zu = () => document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
        const ids = [], fehler = [];
        for (let i = 0; i < 12; i++) {
          zu(); openWithdrawal();
          const knopf = [...document.querySelectorAll('[data-withdraw-reason]')].find((x) => x.dataset.withdrawReason !== 'Reklamation' && x.dataset.withdrawReason !== 'Direktbezahlung Aushilfe');
          knopf.click();
          withdrawalReceiptAvailable = true; withdrawalReceiptAttachment = { name: `beleg${i}.jpg`, type: 'image/jpeg', size: 750000, data: 'data:image/jpeg;base64,' + String(i % 10).repeat(1000000) };
          el('withdrawAmount').value = '1'; el('withdrawNote').value = 'Foto ' + i;
          const vorher = safeArray(WITHDRAWAL_KEY).length;
          el('saveWithdrawal').disabled = false; await el('saveWithdrawal').onclick();
          const w = safeArray(WITHDRAWAL_KEY); if (w.length === vorher + 1) ids.push(w.at(-1).withdrawalId); else fehler.push(i + ':' + (window.__hinweise.at(-1) || ''));
        }
        zu();
        const roh = localStorage.getItem(WITHDRAWAL_KEY) || '';
        const letzte = safeArray(WITHDRAWAL_KEY).at(-1) || {};
        let ausDb = null; try { ausDb = typeof kcBelegfotoHolen === 'function' ? await kcBelegfotoHolen(letzte.withdrawalId) : null; } catch (e) { ausDb = null; }
        let sicherung = null; try { const s = await baueVollsicherung(); const w = (s.withdrawals || []).find((x) => x.withdrawalId === letzte.withdrawalId); sicherung = !!(w && w.receiptAttachment && w.receiptAttachment.data && w.receiptAttachment.data.length > 1000000); } catch (e) { sicherung = 'Fehler: ' + e.message; }
        return { gespeichert: ids.length, fehler, rohLaenge: roh.length, verweis: letzte.receiptAttachment || null, dbLaenge: ausDb && ausDb.data ? ausDb.data.length : 0, sicherung };
      });
      pr(`${seite}: 12 Entnahmen mit je ~1 MB Belegfoto alle gespeichert (vorher war nach wenigen Fotos der Speicher voll)`, foto.gespeichert === 12, JSON.stringify({ gespeichert: foto.gespeichert, fehler: foto.fehler }));
      pr(`${seite}: in localStorage nur noch ein kleiner Verweis, kein Foto`, foto.rohLaenge < 20000 && foto.verweis && foto.verweis.ablage === 'indexeddb' && !foto.verweis.data, `${foto.rohLaenge} Zeichen · ${JSON.stringify(foto.verweis)}`);
      pr(`${seite}: Foto vollständig in der eigenen IndexedDB-Ablage`, foto.dbLaenge === 'data:image/jpeg;base64,'.length + 1000000, String(foto.dbLaenge));
      pr(`${seite}: Vollsicherung enthält das Foto weiterhin`, foto.sicherung === true, String(foto.sicherung));

      // 1b alte Fotos (wie bisher in localStorage) werden beim Start umgelagert
      await p.evaluate(() => { const w = safeArray(WITHDRAWAL_KEY).map((x) => (x.receiptAttachment && x.receiptAttachment.data ? { ...x, receiptAttachment: null } : x)); /* Platz für den alten Stand schaffen */ w.push({ withdrawalId: 'ALT-FOTO-1', time: new Date().toISOString(), registerId: state.master.registerId, amount: 2, amountCents: 200, reason: 'Einkauf', receiptAvailable: true, receiptAttachment: { name: 'alt.jpg', type: 'image/jpeg', size: 300000, data: 'data:image/jpeg;base64,' + 'Z'.repeat(400000) } }); localStorage.setItem(WITHDRAWAL_KEY, JSON.stringify(w)); });
      await p.reload(); await p.waitForTimeout(2500);
      const alt = await p.evaluate(async () => {
        if (window.__kcBelegfotosAusgelagert) await window.__kcBelegfotosAusgelagert;
        const w = safeArray(WITHDRAWAL_KEY).find((x) => x.withdrawalId === 'ALT-FOTO-1') || {};
        let db = null; try { db = typeof kcBelegfotoHolen === 'function' ? await kcBelegfotoHolen('ALT-FOTO-1') : null; } catch (e) { db = null; }
        return { verweis: w.receiptAttachment || null, db: db && db.data ? db.data.length : 0, roh: (localStorage.getItem(WITHDRAWAL_KEY) || '').length };
      });
      pr(`${seite}: altes Foto aus localStorage beim Start in die Fotoablage umgelagert`, alt.verweis && alt.verweis.ablage === 'indexeddb' && !alt.verweis.data && alt.db === 'data:image/jpeg;base64,'.length + 400000 && alt.roh < 20000, JSON.stringify({ ...alt, verweis: alt.verweis && { ...alt.verweis, data: alt.verweis.data ? alt.verweis.data.length : undefined } }));

      await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(500);
      await p.evaluate(() => {
        window.__hinweise = []; const alt = setSystemHint; setSystemHint = function (t, k) { window.__hinweise.push(`${k || 'ok'}:${t}`); return alt.apply(this, arguments); };
        window.__meldungen = []; const altN = window.notify; if (typeof notify === 'function') { notify = function (k, t) { window.__meldungen.push(`${k}:${t}`); try { return altN.apply(this, arguments); } catch (e) { return null; } }; }
        state.master.trainingMode = false; saveMaster();
      });

      // 2 Parken bei vollem Speicher
      const park = await p.evaluate(() => {
        const zu = () => document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } }); zu();
        state.cart = []; resetDiscount(); addConfiguredProduct(PRODUCTS.find((x) => x.id === 'grot'), null); renderCart();
        const vorher = window.KCAufbau.geparkte().length; window.__meldungen = [];
        window.__vollSetzen({ schluessel: ['kc.geparkte-bons.v1'] });
        let erg; try { erg = window.KCAufbau.parken(); } catch (e) { erg = 'wirft: ' + e.message; }
        window.__vollSetzen(null);
        const r = { erg, korb: state.cart.length, geparkt: window.KCAufbau.geparkte().length - vorher, meldungen: window.__meldungen.slice() };
        state.cart = []; resetDiscount(); renderCart();
        return r;
      });
      pr(`${seite}: Parken bei vollem Speicher – Warenkorb bleibt stehen`, park.korb === 1 && park.erg === false, JSON.stringify(park));
      pr(`${seite}: Parken bei vollem Speicher – Fehler sichtbar, kein „Bon geparkt“`, park.meldungen.some((m) => /^error:.*NICHT geparkt/.test(m)) && !park.meldungen.some((m) => /Bon geparkt/.test(m)), park.meldungen.join(' | '));

      // 3 „Stimmt so“ bei vollem Trinkgeld-Speicher
      const tipp = await p.evaluate(async () => {
        const warte = (ms) => new Promise((x) => setTimeout(x, ms));
        const zu = () => document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } }); zu();
        state.cart = []; resetDiscount(); addConfiguredProduct(PRODUCTS.find((x) => x.id === 'grot'), null); renderCart();
        const due = total(); state.given = Math.ceil(due) + 1; updateChange(); const erwartet = Math.round((state.given - due) * 100) / 100;
        const vorherBons = readTransactions().length, vorherTipps = tipRecords().length;
        window.__hinweise = []; window.__unbehandelt = [];
        window.__vollSetzen({ schluessel: ['kc_tip_records'] });
        el('exactCashBtn').click(); await warte(1500); zu();
        const imSpeicherVoll = JSON.parse(localStorage.getItem('kc_tip_records') || '[]').length;
        const r = { bons: readTransactions().length - vorherBons, tipps: tipRecords().length - vorherTipps, betrag: (tipRecords().at(-1) || {}).amount, erwartet,
          hinweise: window.__hinweise.slice(), unbehandelt: window.__unbehandelt.slice(), imSpeicherVoll };
        window.__vollSetzen(null);
        if (typeof kcNachtragVersuchen === 'function') kcNachtragVersuchen();
        r.nachgetragen = JSON.parse(localStorage.getItem('kc_tip_records') || '[]').length - imSpeicherVoll;
        r.nachherTipps = tipRecords().length - vorherTipps;
        return r;
      });
      pr(`${seite}: „Stimmt so“ bei vollem Speicher – Bon gebucht, Trinkgeld zählt weiter mit (kein Überschuss im Abschluss)`, tipp.bons === 1 && tipp.tipps === 1 && tipp.betrag === tipp.erwartet, JSON.stringify({ bons: tipp.bons, tipps: tipp.tipps, betrag: tipp.betrag, erwartet: tipp.erwartet }));
      pr(`${seite}: „Stimmt so“ bei vollem Speicher – kein ungefangener Fehler, Meldung sichtbar und nicht von „verbucht“ überschrieben`, !tipp.unbehandelt.length && /^error:.*NICHT dauerhaft gespeichert/.test(tipp.hinweise.at(-1) || ''), JSON.stringify({ u: tipp.unbehandelt, h: tipp.hinweise.slice(-2) }));
      pr(`${seite}: Trinkgeld wird nachgetragen, sobald wieder Platz ist – genau einmal`, tipp.nachgetragen === 1 && tipp.nachherTipps === 1, JSON.stringify({ nachgetragen: tipp.nachgetragen, nachher: tipp.nachherTipps }));

      // 4 Reklamation über den alten Weg (Entnahmefenster) bei vollem Speicher
      const rek = await p.evaluate(async () => {
        const zu = () => document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
        const erstattungen = () => readTransactions().filter((t) => t.method === 'complaint-refund').length;
        const vorbereiten = () => { zu(); state.cart = []; resetDiscount(); renderCart(); openWithdrawal(); withdrawalReason = 'Reklamation'; complaintReason = 'Qualität'; complaintArticles = new Map([['grot', 1]]); el('withdrawAmount').value = String(PRODUCTS.find((x) => x.id === 'grot').price); };
        const r = { vorher: erstattungen() };
        // a) Speicher von Anfang an voll: es darf nichts gebucht werden
        vorbereiten(); window.__hinweise = [];
        window.__vollSetzen({ schluessel: [WITHDRAWAL_KEY] });
        try { el('saveWithdrawal').disabled = false; await el('saveWithdrawal').onclick(); } catch (e) { r.wirftA = e.message; }
        window.__vollSetzen(null);
        r.nachA = erstattungen() - r.vorher; r.hinweisA = window.__hinweise.at(-1) || '';
        // b) erst das Protokoll nach der Buchung scheitert (3. Schreiben); danach erneut tippen
        const basis = erstattungen();
        vorbereiten(); window.__hinweise = [];
        window.__vollSetzen({ schluessel: [WITHDRAWAL_KEY], ab: 3 });
        try { el('saveWithdrawal').disabled = false; await el('saveWithdrawal').onclick(); } catch (e) { r.wirftB = e.message; }
        window.__vollSetzen(null);
        r.nachB1 = erstattungen() - basis; r.hinweisB1 = window.__hinweise.at(-1) || '';
        if (!el('withdrawDialog').open) vorbereiten();
        try { el('saveWithdrawal').disabled = false; await el('saveWithdrawal').onclick(); } catch (e) { r.wirftB2 = e.message; }
        r.nachB2 = erstattungen() - basis; r.hinweisB2 = window.__hinweise.at(-1) || '';
        const bon = readTransactions().filter((t) => t.method === 'complaint-refund').at(-1) || {};
        r.protokolle = safeArray(WITHDRAWAL_KEY).filter((w) => w.reason === 'Reklamation' && w.complaint && w.complaint.refundTransactionId === bon.transactionId).length;
        zu();
        return r;
      });
      pr(`${seite}: Reklamation bei vollem Speicher – nichts gebucht, Fehler sichtbar`, rek.nachA === 0 && /^error:.*NICHT gebucht/.test(rek.hinweisA), JSON.stringify({ nach: rek.nachA, h: rek.hinweisA, w: rek.wirftA }));
      pr(`${seite}: Reklamation – Protokoll scheitert nach der Buchung: Meldung „NICHT nochmal auszahlen“`, rek.nachB1 === 1 && /NICHT nochmal auszahlen/.test(rek.hinweisB1), JSON.stringify({ nach: rek.nachB1, h: rek.hinweisB1 }));
      pr(`${seite}: erneutes Tippen bucht KEIN zweites Mal, trägt nur das Protokoll nach (genau 1 Protokoll zum Bon)`, rek.nachB2 === 1 && rek.protokolle === 1, JSON.stringify({ nach: rek.nachB2, protokolle: rek.protokolle, h: rek.hinweisB2 }));

      const echt = ohneLaerm(js);
      pr(`${seite}: keine Seitenfehler`, !echt.length, echt.slice(0, 3).join(' | '));
      await ctx.close();
    }
  } finally { await b.close(); server.close(); }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
