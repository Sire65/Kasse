/* r161 (22.12.2026) – Sicherheits-Korrekturen N9, N10, N11 aus PRUEFUNG_FUENF.md. Aufruf: node tests/pruefung-fuenf-sicherheit.test.cjs
   N9  Hash der Hauptverwalter-PIN stand in der Vollsicherung des Tablets (Datei und Mini-PC).
   N10 Text persönlicher Mitglieder-Nachrichten blieb nach der Zustellung im Befehl liegen (Mini-PC dauerhaft, Cloud 14 Tage).
   N11 Kassenschlüssel blieb als ?kcToken=… in Adresszeile und Verlauf.
   Die Prüfung arbeitet nur mit eigenen Test-Nachrichten in einer leeren Test-Datenbank (Regel 19). */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => { try { return fs.readFileSync(path.join(W, d), 'utf8'); } catch (e) { return ''; } };
const GRENZE = setTimeout(() => { console.log('FEHLER  Zeitlimit (6 min) überschritten'); process.exit(1); }, 6 * 60 * 1000); GRENZE.unref();

(async () => {
  console.log('— Quelltext und Einbindung —');
  for (const d of ['pos', 'schulung/pos']) {
    const h = lies(d + '/index.html'), sw = lies(d + '/service-worker.js');
    pr(`${d}: Buildkennung r168 in Seite und Zwischenspeicher`, [h, sw].every((x) => x.includes('app.js?build=0.31.3.6-r187-schulung-sendet-nicht')));
    pr(`${d}: Verbindungsmodul 0.3.1 in Seite und Zwischenspeicher`, [h, sw].every((x) => x.includes('kc-sync-connection.js?build=0.3.2')));
  }
  pr('Verbindungsmodul: Kasse und Schulung gleich', lies('pos/kc-sync-connection.js') === lies('schulung/pos/kc-sync-connection.js'));
  const mig = lies('supabase/migrations/20261222_kc_stand_auftrag_nachricht_entfernen.sql');
  pr('Cloud: Auslöser entfernt den Nachrichtentext beim Erledigen, ohne neue Tabelle', /before update of erledigt_am on public\.kc_stand_auftrag/.test(mig)
    && /'nachricht:\[entfernt\]'/.test(mig) && !/create table/i.test(mig) && /set search_path = ''/.test(mig));
  pr('Cloud: schon erledigte Aufträge werden einmalig bereinigt', /update public\.kc_stand_auftrag set erledigt_am = erledigt_am/.test(mig));
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-fuenf-sicherheit.test.cjs'));

  console.log('— N10 Mini-PC —');
  let ManagerCompanion; try { ({ ManagerCompanion } = require(path.join(W, 'markt-kasse-suite/backend-source/manager-companion'))); } catch (e) { console.log('  übersprungen: Pakete des Manager-Dienstes fehlen'); }
  if (ManagerCompanion) {
    const d = new ManagerCompanion({ dbPath: ':memory:' });
    d.broadcastLiveEvent = () => {};
    const ein = (k, c, geliefert) => d.db.prepare('INSERT INTO remote_commands (register_id, command, created_at, delivered) VALUES (?, ?, ?, ?)').run(k, c, new Date().toISOString(), geliefert ? 1 : 0).lastInsertRowid;
    const TEXT = 'TESTTEXT-N10';
    const befehl = 'nachricht:' + JSON.stringify({ id: 'n-test-1', text: TEXT, an: { nr: ['KC-0001'] } });
    const alt = ein('KASSE-01', befehl, true);            // vor diesem Stand zugestellt
    const offen = ein('KASSE-02', befehl, false);          // noch nicht abgeholt
    const anderer = ein('KASSE-01', 'reload_stammdaten', true);
    const roh = (id) => d.db.prepare('SELECT command FROM remote_commands WHERE id = ?').get(id).command;
    d._nachrichtTextNachZustellungEntfernen();
    pr('zugestellte Nachricht: Text weg, Kennung bleibt', !roh(alt).includes(TEXT) && roh(alt) === 'nachricht:' + JSON.stringify({ id: 'n-test-1', entfernt: true }), roh(alt));
    pr('noch nicht zugestellte Nachricht bleibt vollständig (die Kasse braucht sie)', roh(offen) === befehl);
    pr('andere Befehle unverändert', roh(anderer) === 'reload_stammdaten');
    d._authenticate = () => ({ ok: true, row: { register_label: 'KASSE-02' } });
    let antwort = null; const res = { writeHead() {}, setHeader() {}, end(x) { antwort = x; } };
    d._json = (r, s, o) => { antwort = o; };
    d._remoteCommandPoll({ headers: {} }, res, new URL('http://x/?quittung=1'));
    pr('Abholen mit Quittung: Kasse bekommt den vollen Text', antwort && antwort.befehle && antwort.befehle[0] && antwort.befehle[0].befehl === befehl);
    pr('… und vor der Quittung bleibt er liegen', roh(offen) === befehl);
    d._remoteCommandAck({ headers: {} }, res, { befehlId: Number(offen) });
    pr('nach der Quittung ist der Text weg', !roh(offen).includes(TEXT), roh(offen));
    const alt2 = ein('KASSE-03', befehl.replace('n-test-1', 'n-test-2'), false);
    d._authenticate = () => ({ ok: true, row: { register_label: 'KASSE-03' } });
    d._remoteCommandPoll({ headers: {} }, res, new URL('http://x/'));
    pr('altes Abholen ohne Quittung: Kasse bekommt den Text, danach ist er weg', antwort && antwort.befehl && antwort.befehl.includes(TEXT) && !roh(alt2).includes(TEXT));
    pr('„gelesen“ wird weiter an die anderen Kassen verteilt (Kennung reicht)', d._nachrichtGelesenVerteilen({ nachrichtId: 'n-test-1', schluessel: 'KC-0001', registerId: 'KASSE-01' }) === 1);
    pr('Manager-Dienst bereinigt beim Start', /this\._nachrichtTextNachZustellungEntfernen\(\);\s+\/\/ KC-F-N10/.test(lies('markt-kasse-suite/backend-source/manager-companion/index.js')));
    try { d.db.close(); } catch (e) { /* egal */ }
  }

  let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); }
  if (pw) {
    const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
    const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, dd) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(dd); }); });
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
    const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
    try {
      for (const seite of ['pos', 'schulung/pos']) {
        console.log(`— ${seite}: N11 Schlüssel aus der Adresse, N9 Sicherung —`);
        const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, timezoneId: 'Europe/Berlin' });
        await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
        await ctx.routeWebSocket(/.*/, (ws) => ws.close());
        await ctx.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-02', pinLockEnabled: false })); });
        const p = await ctx.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (dl) => dl.accept().catch(() => {}));
        await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html?kcPort=47501&kcToken=Geheim-N11&kcRegisterId=KASSE-02#x`); await p.waitForTimeout(2500);
        const r = await p.evaluate(async () => {
          const o = { adresse: location.href, gespeichert: JSON.parse(localStorage.getItem('kc_sync_connection_v1') || '{}') };
          const eigene = { active: true, pinHash: 'HASH-DES-GERAETS', credentialId: 'c-1' };
          state.master.superAdminAccess = eigene;
          const s = await baueVollsicherung(), text = JSON.stringify(s);
          o.ohneHash = !text.includes('HASH-DES-GERAETS') && !('superAdminAccess' in (s.config.master || {})) && s.config.ohneVerwalterFreigabe === true;
          o.restGleich = s.config.master.registerId === state.master.registerId;
          o.geraetBehaeltSeine = state.master.superAdminAccess === eigene;
          applyConfig(configOhneEingebetteteBilder(s.config));
          o.nachZurueck = state.master.superAdminAccess && state.master.superAdminAccess.pinHash === 'HASH-DES-GERAETS';
          const neue = { active: true, pinHash: 'HASH-NEU' };
          applyConfig(configOhneEingebetteteBilder({ ...s.config, master: { ...s.config.master, superAdminAccess: neue } }));
          o.paketGewinnt = state.master.superAdminAccess && state.master.superAdminAccess.pinHash === 'HASH-NEU';
          return o;
        });
        const u = new URL(r.adresse);
        pr(`${seite}: Schlüssel nicht mehr in der Adresse, Rest bleibt`, !u.searchParams.has('kcToken') && u.searchParams.get('kcPort') === '47501' && u.searchParams.get('kcRegisterId') === 'KASSE-02' && u.hash === '#x', r.adresse.replace(/Geheim-N11/, '***'));
        pr(`${seite}: Schlüssel liegt im Gerätespeicher`, r.gespeichert.token === 'Geheim-N11' && r.gespeichert.port === 47501);
        pr(`${seite}: Sicherung ohne PIN-Hash und ohne superAdminAccess`, r.ohneHash === true);
        pr(`${seite}: übrige Einstellungen in der Sicherung`, r.restGleich === true);
        pr(`${seite}: Sichern nimmt dem Gerät die Freigabe nicht weg`, r.geraetBehaeltSeine === true);
        pr(`${seite}: Zurückspielen behält die eigene Freigabe`, r.nachZurueck === true);
        pr(`${seite}: Freigabepaket mit neuer Freigabe gewinnt weiter`, r.paketGewinnt === true);
        await p.reload(); await p.waitForTimeout(1500);
        const neu = await p.evaluate(() => ({ adresse: location.href, token: (JSON.parse(localStorage.getItem('kc_sync_connection_v1') || '{}')).token }));
        pr(`${seite}: nach Neuladen weiter verbunden (Schlüssel aus dem Speicher)`, neu.token === 'Geheim-N11' && !neu.adresse.includes('Geheim-N11'));
        pr(`${seite}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | '));
        await p.goBack().catch(() => null); await p.waitForTimeout(300);
        pr(`${seite}: Zurück im Verlauf führt nicht zur Adresse mit Schlüssel`, !p.url().includes('Geheim-N11'), p.url().replace(/Geheim-N11/, '***'));
        await ctx.close();
        const ctx2 = await b.newContext({ serviceWorkers: 'block' });
        await ctx2.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
        await ctx2.routeWebSocket(/.*/, (ws) => ws.close());
        await ctx2.addInitScript(() => { const echt = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'kc_sync_connection_v1') throw new Error('voll'); return echt.call(this, k, v); }; });
        const p2 = await ctx2.newPage();
        await p2.goto(`http://127.0.0.1:${PORT}/${seite}/index.html?kcPort=47501&kcToken=Geheim-N11&kcRegisterId=KASSE-02`); await p2.waitForTimeout(2000);
        pr(`${seite}: Speicher voll → Schlüssel bleibt in der Adresse (Kasse sonst nach Neuladen ohne Verbindung)`, (await p2.evaluate(() => location.href)).includes('kcToken=Geheim-N11'));
        await ctx2.close();
      }
    } finally { await b.close(); server.close(); }
  }
  console.log(`\n${n - f}/${n} bestanden${f ? `, ${f} FEHLER` : ''}`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
