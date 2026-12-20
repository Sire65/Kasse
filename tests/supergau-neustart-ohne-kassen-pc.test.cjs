// KC-KASSE-SUPERGAU-PRUEFUNG, Fall 5 und 9 (16.12.2026): Kassen-PC (Mini-PC) am Stand fällt aus.
//
// WARUM ES DIESEN TEST GIBT
// Die Tablets öffnen die Kasse über http://<Kassen-PC>:8090. Für den Browser ist das keine „sichere“ Adresse – er gibt
// dort keinen Offline-Speicher für das Programm frei (kein Service Worker). Nachgestellt am 16.12.2026: Ist der
// Kassen-PC aus und die Seite wird neu geladen, bleibt der Bildschirm leer. Am PC selbst (127.0.0.1) startet die Kasse
// dagegen auch ohne Kassen-Dienst.
//
// Geprüft wird im echten Browser mit echten Verkäufen (completeSale), über beide Adressen:
//   Tablet-Adresse  – Kasse offen, Kassen-PC fällt aus: weiter kassieren geht, die Kasse warnt, sie lädt sich NICHT selbst
//                     neu, der Browser fragt vor dem Neuladen nach. PC wieder da: Neuladen geht, kein Verkauf fehlt.
//                     Hartes Neuladen ohne Kassen-PC: bekannte Lücke – wird als LUECKE gemeldet, nie als OK.
//   PC-Adresse      – Neustart ohne Kassen-Dienst: Kasse startet aus dem Offline-Speicher, Verkäufe sind da.
//   Fall 5          – zwei Kassen, eine fällt aus: die andere kassiert weiter, jede Bon-Kennung ist einmalig.
// Aufruf: node tests/supergau-neustart-ohne-kassen-pc.test.cjs
'use strict';
try { require.resolve('playwright'); } catch (e) { console.log('NICHT_GEPRUEFT|Playwright nicht installiert – Fall 5 und 9 sind damit NICHT geprüft'); process.exit(3); }
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
let fehler = 0; const luecken = [];
const pruefe = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) fehler++; };
const lies = (p) => fs.readFileSync(path.join(W, p), 'utf8');

// Der „Kassen-PC“: liefert die Dateien aus und lässt sich hart ausschalten und wieder einschalten.
function kassenPc(port) {
  let server = null; const leitungen = new Set();
  const an = () => new Promise((fertig) => {
    server = http.createServer((q, r) => {
      let f = path.join(W, decodeURIComponent(q.url.split('?')[0]));
      try { if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); } catch (e) { /* 404 unten */ }
      fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); });
    });
    server.on('connection', (c) => { leitungen.add(c); c.on('close', () => leitungen.delete(c)); });
    server.listen(port, fertig);
  });
  const aus = () => new Promise((fertig) => { leitungen.forEach((c) => c.destroy()); server.close(() => fertig()); });
  return { an, aus };
}
async function oeffne(browser, basis, seite) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const pg = await ctx.newPage();
  pg._fehler = []; pg.on('pageerror', (e) => pg._fehler.push(e.message));
  await pg.route((u) => !u.href.startsWith(basis + '/'), (r) => r.abort());   // nur der eigene „Kassen-PC“, nie echte Server
  await pg.goto(`${basis}/${seite}/index.html`);
  await bereit(pg);
  return pg;
}
async function bereit(pg) {
  await pg.waitForFunction(() => typeof completeSale === 'function' && typeof PRODUCTS !== 'undefined' && !!window.KCTransactionStore, null, { timeout: 30000 });
  await pg.getByText('KASSE STARTEN', { exact: true }).first().click({ timeout: 3000 }).catch(() => {});
  await pg.waitForTimeout(1500);
}
// Ein echter Barverkauf über den echten Abschlussweg der Kasse.
const verkaufe = (pg) => pg.evaluate(async () => {
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  state.master.trainingMode = false; state.cart = [];
  addConfiguredProduct(PRODUCTS.find((x) => Number(x.price) > 0), null);
  state.given = +grossTotal().toFixed(2);
  const rec = await completeSale('cash', { silent: true });
  return rec ? { id: rec.transactionId, kasse: rec.registerId, bon: rec.bon } : null;
});
const hatBons = (pg, ids) => pg.evaluate((liste) => { const da = new Set(readTransactions().map((t) => t.transactionId)); return liste.every((id) => da.has(id)); }, ids);
// Dauerhaft gespeichert? Direkt in der Datenbank des Browsers nachsehen, nicht im Arbeitsspeicher der Seite.
const dauerhaft = (pg, ids) => pg.evaluate(async (liste) => {
  for (let i = 0; i < 20; i++) {
    const zeilen = await window.KCTransactionStore.getAll(window.KCTransactionStore.STORE_SALES);
    const da = new Set(zeilen.map((t) => t.transactionId));
    if (liste.every((id) => da.has(id))) return true;
    await new Promise((f) => setTimeout(f, 250));
  }
  return false;
}, ids);
const merkeHinweise = (pg) => pg.evaluate(() => { window.__hinweise = []; const alt = window.setSystemHint; window.setSystemHint = (t, a) => { window.__hinweise.push({ t: String(t), a }); try { alt(t, a); } catch (e) { /* */ } }; });
const vorNeuladenGefragt = (pg) => pg.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; });

(async () => {
  // --- statisch: eine Fassung, Seite und Offline-Liste passen dazu (Regel 16) ---
  const pv = lies('pos/kc-programm-version.js'), fb = lies('pos/kc-sync-remote-command.js');
  pruefe('Programm-Update lädt nur neu, wenn der Kassen-PC antwortet', pv.includes('if (!offlineFaehig() && !(await pcAntwortet())) { laeuft = false; return; }') && pv.includes('async function sicherNeuLaden()'));
  pruefe('Stammdaten-Neustart nutzt denselben Schutz', fb.includes('async function ladeNeuWennMoeglich()') && fb.includes('else if (!(await ladeNeuWennMoeglich())) stammdatenNeustartOffen = true;'));
  pruefe('Sicherheits-Befehle (sperren, leeren, verloren) laden weiter ohne Umweg neu', (fb.match(/^\s+location\.reload\(\);$/gm) || []).length === 3, String((fb.match(/^\s+location\.reload\(\);$/gm) || []).length));
  pruefe('Fernbefehle: Kasse und Schulungskasse haben dieselbe Fassung', fb === lies('schulung/pos/kc-sync-remote-command.js'));
  for (const d of ['pos', 'rechner']) pruefe(`${d}: Seite und Offline-Liste laden Programm-Version 1.2.0 und Fernbefehl 1.7.0`,
    ['kc-programm-version.js?build=1.2.0', 'kc-sync-remote-command.js?build=1.7.3'].every((x) => lies(d + '/index.html').includes(x) && lies(d + '/service-worker.js').includes(x)));
  pruefe('schulung/pos: Seite und Offline-Liste laden Fernbefehl 1.7.0', ['index.html', 'service-worker.js'].every((x) => lies('schulung/pos/' + x).includes('kc-sync-remote-command.js?build=1.7.3')));

  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP kasse-tablet.test 127.0.0.1'] });
  try {
    // ===== Tablet-Adresse: http, nicht localhost – wie am Stand =====
    {
      const PORT = 8931, basis = `http://kasse-tablet.test:${PORT}`, pc = kassenPc(PORT);
      await pc.an();
      const pg = await oeffne(browser, basis, 'pos');
      pruefe('Tablet: Ausgangslage wie am Stand (keine sichere Adresse, kein Offline-Speicher fürs Programm)', await pg.evaluate(() => window.isSecureContext === false && !('serviceWorker' in navigator)));
      await pg.waitForFunction(() => !!window.KCProgrammVersion, null, { timeout: 15000 });
      await pg.evaluate(() => window.KCProgrammVersion.abfragen());
      pruefe('Tablet: Kassen-PC läuft – als erreichbar erkannt, keine Rückfrage beim Neuladen',
        await pg.evaluate(() => window.KCProgrammVersion.status().pcErreichbar === true) && !(await vorNeuladenGefragt(pg)));
      const v1 = await verkaufe(pg);
      await merkeHinweise(pg);

      await pc.aus();                                            // ---- Kassen-PC fällt aus ----
      const v2 = await verkaufe(pg);
      pruefe('Tablet ohne Kassen-PC: weiter kassieren geht', !!v1 && !!v2 && await hatBons(pg, [v1.id, v2.id]));
      pruefe('Tablet ohne Kassen-PC: beide Verkäufe liegen dauerhaft auf dem Tablet', await dauerhaft(pg, [v1.id, v2.id]));
      pruefe('Tablet ohne Kassen-PC: der Verkauf wartet in der Liste zum Nachsenden', await pg.evaluate((id) => JSON.parse(localStorage.getItem('kc_sync_offene_buchungen_v1') || '[]').some((x) => x.payload && x.payload.transactionId === id), v2.id));
      await pg.evaluate(() => window.KCProgrammVersion.abfragen());
      pruefe('Tablet ohne Kassen-PC: als NICHT erreichbar erkannt', await pg.evaluate(() => window.KCProgrammVersion.status().pcErreichbar === false));
      pruefe('Tablet ohne Kassen-PC: Warnung „nicht neu laden, Tablet anlassen“', await pg.evaluate(() => window.__hinweise.some((h) => h.a === 'warn' && /Kassen-PC nicht erreichbar/.test(h.t) && /NICHT neu laden/.test(h.t))));
      pruefe('Tablet ohne Kassen-PC: der Browser fragt vor dem Neuladen oder Schließen nach', await vorNeuladenGefragt(pg));
      await pg.evaluate(() => { window.__nochDa = true; });
      const geladen = await pg.evaluate(() => window.KCProgrammVersion.sicherNeuLaden());
      await pg.waitForTimeout(800);
      pruefe('Tablet ohne Kassen-PC: die Kasse lädt sich nicht selbst neu (Bildschirm bleibt)', geladen === false && await pg.evaluate(() => window.__nochDa === true && typeof completeSale === 'function').catch(() => false));

      await pc.an();                                             // ---- Kassen-PC wieder da ----
      await pg.evaluate(() => window.KCProgrammVersion.abfragen());
      pruefe('Tablet, Kassen-PC wieder da: Entwarnung, keine Rückfrage mehr',
        await pg.evaluate(() => window.KCProgrammVersion.status().pcErreichbar === true && window.__hinweise.some((h) => /wieder erreichbar/.test(h.t))) && !(await vorNeuladenGefragt(pg)));
      await Promise.all([pg.waitForNavigation({ timeout: 20000 }).catch(() => null), pg.evaluate(() => { window.KCProgrammVersion.sicherNeuLaden(); })]);
      await bereit(pg);
      pruefe('Tablet, Kassen-PC wieder da: Neuladen geht, kein Verkauf fehlt', await pg.evaluate(() => window.__nochDa !== true) && await hatBons(pg, [v1.id, v2.id]));
      pruefe('Tablet: keine Skriptfehler', pg._fehler.length === 0, pg._fehler.slice(0, 2).join(' | '));

      // ---- bekannte Lücke: hartes Neuladen (von Hand, Akku leer, Browser beendet), während der Kassen-PC aus ist ----
      await pc.aus();
      await pg.reload({ timeout: 15000 }).catch(() => {});
      await pg.waitForTimeout(1500);
      const kasseDa = await pg.evaluate(() => typeof completeSale === 'function').catch(() => false);
      if (kasseDa) pruefe('Tablet: hartes Neuladen ohne Kassen-PC bringt die Kasse zurück (Lücke geschlossen – bitte die Liste in scripts/supergau-audit.mjs anpassen)', true);
      else luecken.push('9|Tablet-Adresse (http): Wird die Seite neu geladen, während der Kassen-PC aus ist, bleibt der Bildschirm leer, bis der PC wieder läuft. Die Verkäufe bleiben auf dem Tablet. Abhilfe braucht eine sichere Adresse (https) am Kassen-PC.');
      await pc.an();
      await pg.goto(`${basis}/pos/index.html`); await bereit(pg);
      pruefe('Tablet: nach dem Ausfall und Neustart des Kassen-PCs sind alle Verkäufe noch da', await hatBons(pg, [v1.id, v2.id]));
      await pg.context().close(); await pc.aus();
    }

    // ===== PC-Adresse: 127.0.0.1 – der Browser gibt den Offline-Speicher frei =====
    {
      const PORT = 8932, basis = `http://127.0.0.1:${PORT}`, pc = kassenPc(PORT);
      await pc.an();
      const pg = await oeffne(browser, basis, 'pos');
      // Der Offline-Speicher übernimmt die Seite erst, wenn er alle Programmdateien abgelegt hat (über 200 Dateien).
      // Das dauert auf langsamen Rechnern (GitHub) länger als hier – deshalb auf das Ereignis warten, nicht auf die Uhr.
      await pg.waitForFunction(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller), null, { timeout: 240000 }).catch(() => {});
      const swStand = await pg.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return r ? `installing=${r.installing?.state || '-'} waiting=${r.waiting?.state || '-'} active=${r.active?.state || '-'}` : 'keine Anmeldung'; });
      pruefe('PC-Adresse: Offline-Speicher fürs Programm ist aktiv', await pg.evaluate(() => !!navigator.serviceWorker.controller), swStand);
      const abgelegt = await pg.waitForFunction(async () => {
        for (const name of await caches.keys()) { const c = await caches.open(name); if (await c.match('./index.html') && (await c.keys()).length > 150) return true; }
        return false;
      }, null, { timeout: 60000, polling: 500 }).then(() => true).catch(() => false);
      pruefe('PC-Adresse: die Programmdateien liegen im Offline-Speicher', abgelegt);
      const v = await verkaufe(pg);
      pruefe('PC-Adresse: Verkauf liegt dauerhaft im Browser', !!v && await dauerhaft(pg, [v.id]));
      await pc.aus();
      await pg.evaluate(() => window.KCProgrammVersion.abfragen());
      pruefe('PC-Adresse ohne Kassen-Dienst: keine Rückfrage nötig (Neustart ist hier ungefährlich)', !(await vorNeuladenGefragt(pg)));
      await pg.reload({ timeout: 20000 }).catch(() => {});
      let da = false; try { await bereit(pg); da = true; } catch (e) { /* bleibt false */ }
      pruefe('PC-Adresse ohne Kassen-Dienst: Neustart bringt die Kasse aus dem Offline-Speicher zurück', da);
      pruefe('PC-Adresse ohne Kassen-Dienst: der Verkauf ist nach dem Neustart da', da && await hatBons(pg, [v.id]));
      await pg.context().close();
    }

    // ===== Fall 5: zwei Kassen, eine fällt aus =====
    {
      const PORT = 8933, basis = `http://127.0.0.1:${PORT}`, pc = kassenPc(PORT);
      await pc.an();
      const a = await oeffne(browser, basis, 'pos'), b = await oeffne(browser, basis, 'pos');   // getrennte Browser-Speicher = zwei Geräte
      const a1 = await verkaufe(a), b1 = await verkaufe(b);
      await a.context().close();                                 // Kasse A fällt aus
      const b2 = await verkaufe(b), b3 = await verkaufe(b);
      const ids = [a1, b1, b2, b3].map((x) => x && x.id);
      pruefe('Fall 5: jede Bon-Kennung ist einmalig, auch über zwei Kassen', ids.every(Boolean) && new Set(ids).size === 4);
      pruefe('Fall 5: die zweite Kasse kassiert nach dem Ausfall der ersten weiter', await hatBons(b, [b1.id, b2.id, b3.id]) && await dauerhaft(b, [b1.id, b2.id, b3.id]));
      pruefe('Fall 5: die zweite Kasse führt nur ihre eigenen Bons', !(await hatBons(b, [a1.id])));
      await b.context().close(); await pc.aus();
    }
  } finally { await browser.close(); }

  for (const l of luecken) console.log('LUECKE|' + l);
  console.log(fehler ? `\n${fehler} FEHLER` : `\nsupergau-neustart-ohne-kassen-pc: geprüft, ${luecken.length} bekannte Lücke(n) gemeldet`);
  process.exit(fehler ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
