/* r136 Paket A „Sicherheit und Rechte“ (dritte Prüfung):
   KC-KASSENWART-SPERRE-ZENTRAL – auch nachträglich eingefügte Menüknöpfe (Live-Monitor, Verwaltung, Datenbank, Happy Hour,
     Programm …) und die Leiste unten öffnen für den Kassenwart nichts außer Dashboard/Abschluss/Kassenvorbereitung.
   KC-KASSENWART-ABBRECHEN – die PIN-Abfrage für die Hauptverwaltung lässt sich abbrechen (Knopf und Esc); der Kassenwart
     bleibt angemeldet, „angemeldet bleiben“ bleibt erhalten. Erst nach richtiger PIN wird es verworfen.
   KC-SICHERUNG-OHNE-TOKEN – die Klartext-Vollsicherung enthält kein Sync-Passwort/Token (Regel 15); beim Wiederherstellen
     bleibt das Token des PCs erhalten.
   Aufruf: node tests/sicherheit-rechte.test.cjs */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), os = require('os');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browserteil übersprungen'); }
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const ERLAUBT = ['closing', 'cashprep', 'dashboard'];
(async () => {
  if (!pw) { console.log('\n0/0 Prüfungen bestanden'); return; }
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
  const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
  try {
    for (const seite of ['pc-manager', 'schulung/pc-manager']) {
      const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1400, height: 900 } });
      await c.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
      await c.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
      await p.addInitScript(() => {
        if (sessionStorage.getItem('x')) return; sessionStorage.setItem('x', '1');
        localStorage.setItem('kcm_sync', JSON.stringify({ mode: 'local', role: 'cashier', token: 'GEHEIM-123' }));
        localStorage.setItem('kcm_manager_security_v018', JSON.stringify({ version: 1, owner: 'Test', salt: 'AAAA', iterations: 1, pinHash: 'H' }));
        localStorage.setItem('kcm_manager_angemeldet_bleiben_v1', JSON.stringify({ pinHash: 'H', owner: 'Test' }));
      });
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(3500);

      const r = await p.evaluate((ERLAUBT) => {
        const aktiv = () => document.querySelector('.view.active')?.dataset.viewPanel;
        // Die Schulung kennt „angemeldet bleiben“ nicht und startet immer gesperrt → dort wie nach dem Entsperren beginnen.
        const mitMerken = typeof managerRemember === 'function';
        if (!mitMerken) { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); managerUnlocked = true; document.body.classList.remove('manager-locked'); }
        const out = { mitMerken, start: { entsperrt: managerUnlocked, rolle: syncSettings.role }, gesperrt: [], durch: [] };
        const ansichten = [...new Set([...document.querySelectorAll('.nav[data-view]')].map((x) => x.dataset.view))];
        out.anzahl = ansichten.length;
        out.spaete = ['live-monitor', 'admin-center', 'datenbank', 'happyhour', 'fernverkehr', 'tvscreen'].filter((v) => ansichten.includes(v));
        for (const v of ansichten) {
          document.querySelector('.nav[data-view="closing"]').click();
          for (const knopf of document.querySelectorAll(`.nav[data-view="${v}"]`)) {
            knopf.click();
            const a = aktiv();
            if (ERLAUBT.includes(v)) continue;
            if (ERLAUBT.includes(a) && el('authDialog').open) out.gesperrt.push(v); else out.durch.push(`${v}→${a}`);
            el('authAbbrechen').click();
          }
        }
        // untere Leiste
        out.dock = [];
        for (const k of document.querySelectorAll('.kc-bottom-dock button')) { document.querySelector('.nav[data-view="closing"]').click(); k.click(); const a = aktiv(); if (!ERLAUBT.includes(a)) out.dock.push(`${k.title}→${a}`); if (el('authDialog').open) el('authAbbrechen').click(); }
        out.dockAnzahl = document.querySelectorAll('.kc-bottom-dock button').length;
        // Abbrechen per Knopf
        document.querySelector('.nav[data-view="articles"]').click();
        out.knopfSichtbar = !el('authAbbrechen').hidden;
        el('authAbbrechen').click();
        out.nachAbbruch = { offen: el('authDialog').open, gesperrt: document.body.classList.contains('manager-locked'), entsperrt: managerUnlocked, merken: !!localStorage.getItem('kcm_manager_angemeldet_bleiben_v1'), auftrag: pendingAuth === null, rolle: syncSettings.role, ansicht: aktiv() };
        // Abbrechen per Esc (cancel-Ereignis)
        document.querySelector('.nav[data-view="articles"]').click();
        el('authDialog').dispatchEvent(new Event('cancel', { cancelable: true }));
        out.nachEsc = { offen: el('authDialog').open, gesperrt: document.body.classList.contains('manager-locked') };
        // Sicherung ohne Token
        const s = fullBackupObject();
        out.sicherung = { token: s.syncSettings?.token, rolle: s.syncSettings?.role, imText: JSON.stringify(s).includes('GEHEIM-123'), lokal: syncSettings.token };
        // richtige PIN (wie im Bestätigen-Knopf: entsperren, dann Auftrag) → Hauptverwalter, gemerkte Anmeldung verworfen
        document.querySelector('.nav[data-view="articles"]').click();
        el('authDialog').close(); const fn = pendingAuth; pendingAuth = null; fn?.();
        out.nachPin = { rolle: syncSettings.role, ansicht: aktiv(), merken: !!localStorage.getItem('kcm_manager_angemeldet_bleiben_v1') };
        // Erstes Entsperren beim Start: kein Abbrechen-Knopf
        managerUnlocked = false; openManagerLock(); out.startSperreOhneAbbrechen = el('authAbbrechen').hidden;
        el('authDialog').dispatchEvent(new Event('cancel', { cancelable: true })); out.startSperreBleibt = el('authDialog').open;
        return out;
      }, ERLAUBT);

      pr(`${seite}: Ausgangslage Kassenwart, angemeldet`, r.start.rolle === 'cashier' && r.start.entsperrt === true, JSON.stringify(r.start));
      pr(`${seite}: nachträgliche Menüknöpfe sind da (sonst prüft der Test nichts)`, r.spaete.length >= 4, r.spaete.join(','));
      pr(`${seite}: kein Menüknopf öffnet etwas außer Dashboard/Abschluss/Kassenvorbereitung`, r.durch.length === 0 && r.gesperrt.length > 5, `gesperrt ${r.gesperrt.length}, durch: ${r.durch.join(',') || '–'}`);
      pr(`${seite}: Leiste unten öffnet nichts Gesperrtes`, r.dockAnzahl > 0 && r.dock.length === 0, `${r.dockAnzahl} Knöpfe; durch: ${r.dock.join(',') || '–'}`);
      pr(`${seite}: PIN-Abfrage hat „Abbrechen“`, r.knopfSichtbar);
      pr(`${seite}: Abbrechen → Fenster zu, nicht gesperrt, weiter angemeldet, Merken bleibt, Rolle bleibt`, !r.nachAbbruch.offen && !r.nachAbbruch.gesperrt && r.nachAbbruch.entsperrt && (r.nachAbbruch.merken || !r.mitMerken) && r.nachAbbruch.auftrag && r.nachAbbruch.rolle === 'cashier' && ERLAUBT.includes(r.nachAbbruch.ansicht), JSON.stringify(r.nachAbbruch));
      pr(`${seite}: Esc bricht ebenso ab`, !r.nachEsc.offen && !r.nachEsc.gesperrt, JSON.stringify(r.nachEsc));
      pr(`${seite}: nach richtiger PIN → Hauptverwalter, Artikel offen, gemerkte Anmeldung verworfen`, r.nachPin.rolle === 'superadmin' && r.nachPin.ansicht === 'articles' && (!r.nachPin.merken || !r.mitMerken), JSON.stringify(r.nachPin));
      pr(`${seite}: Sperre beim Start bleibt ohne Abbrechen (Knopf aus, Esc wirkungslos)`, r.startSperreOhneAbbrechen && r.startSperreBleibt);
      pr(`${seite}: Vollsicherung ohne Token (Regel 15), Rest der Einstellungen drin`, r.sicherung.token === '' && !r.sicherung.imText && r.sicherung.rolle === 'cashier' && r.sicherung.lokal === 'GEHEIM-123', JSON.stringify({ ...r.sicherung, lokal: r.sicherung.lokal ? '(gesetzt)' : '' }));

      // Wiederherstellen: Token des PCs bleibt
      const datei = path.join(os.tmpdir(), `kc-sicherung-${process.pid}-${seite.replace('/', '_')}.kcfullbackup`);
      const inhalt = await p.evaluate(async () => { syncSettings = { ...syncSettings, token: 'GEHEIM-123' }; const s = fullBackupObject(); s.syncSettings.url = 'https://wiederhergestellt.invalid'; s.checksum = await sha256Hex(JSON.stringify(s)); return JSON.stringify(s); });
      fs.writeFileSync(datei, inhalt);
      await p.evaluate(() => { window.__dl = 0; const a = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) { window.__dl++; return; } return a.call(this); }; });
      await p.setInputFiles('#restoreFile', datei); await p.evaluate(() => el('restoreBackup').click()); await p.waitForTimeout(1500);
      const w = await p.evaluate(() => ({ token: syncSettings.token, url: syncSettings.url, gespeichert: JSON.parse(localStorage.getItem('kcm_sync') || '{}').token }));
      fs.unlinkSync(datei);
      pr(`${seite}: Wiederherstellen übernimmt Einstellungen, Token des PCs bleibt`, w.url === 'https://wiederhergestellt.invalid' && w.token === 'GEHEIM-123' && w.gespeichert === 'GEHEIM-123', JSON.stringify({ url: w.url, token: w.token ? '(gesetzt)' : '', gespeichert: w.gespeichert ? '(gesetzt)' : '' }));
      pr(`${seite}: keine Skriptfehler`, !js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR/.test(x)).length, js.join(' | ').slice(0, 200));
      await c.close();
    }
  } finally { await b.close(); server.close(); }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
