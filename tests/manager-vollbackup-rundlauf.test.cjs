/* KC-MANAGER-VOLLBACKUP-RUNDLAUF (18.12.2026, Prüfung Punkt 8): Das „Vollbackup“ des PC-Managers war nicht voll.
   Es fehlten u. a. Konten, Rezepte, Bestand, Wechselgeld-Bewegungen und das Bargeld-Protokoll.
   Geprüft in PC-Manager und Schulungs-Manager (ohne echten Server, Netzsperre), über die echten Knöpfe:
   - Gerät A: Ablagen gefüllt, „Sicherung erstellen“ -> Datei
   - Gerät B (frisch): Datei wählen, „Sicherung prüfen und wiederherstellen“ -> Rückfrage -> alles ist da
   - Rückfrage abgelehnt -> nichts wird überschrieben
   - alte Sicherung (Version 4, ohne Zusatz-Ablagen) lässt sich weiter einspielen und lässt die Zusatz-Ablagen stehen */
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const W = path.join(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const ABLAGEN = { kcm_accounts: [{ id: 'k1', name: 'Testkonto', type: 'personal' }, { id: 'k2', name: 'Zweites', type: 'helfer' }], kcm_recipes_v1: [{ id: 'r1', name: 'Testrezept' }], kcm_manager_stock_v1: { grot: 12 }, kcm_manager_stock_ledger_v1: [{ id: 'l1', menge: 12 }], kcm_cash_movements: [{ id: 'm1', type: 'opening', amount: 150 }], kcm_cash_audit: [{ id: 'a1' }, { id: 'a2' }], kcm_consumables_v1: [{ id: 'c1' }] };
(async () => {
  const PORT = Number(process.env.P || 8969); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-vollbackup-'));
  const manager = async (seite, vorab) => {
    const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1400, height: 900 }, acceptDownloads: true });
    await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
    await c.routeWebSocket(/.*/, (ws) => ws.close());
    const p = await c.newPage(); const js = []; const fragen = []; const k = { c, p, js, fragen, annehmen: true };
    p.on('pageerror', (e) => js.push(e.message));
    p.on('dialog', (d) => { fragen.push(d.message()); (k.annehmen ? d.accept() : d.dismiss()).catch(() => {}); });
    await p.addInitScript((v) => { if (!localStorage.getItem('kc_test_vorab')) { localStorage.setItem('kc_test_vorab', '1'); Object.entries(v || {}).forEach(([key, wert]) => localStorage.setItem(key, JSON.stringify(wert))); } }, vorab);
    await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(4500);
    return k;
  };
  const lies = (k) => k.p.evaluate((keys) => Object.fromEntries(keys.map((key) => [key, localStorage.getItem(key)])), Object.keys(ABLAGEN));
  const anzahl = (roh, key) => { try { const v = JSON.parse(roh[key] || 'null'); return Array.isArray(v) ? v.length : v ? Object.keys(v).length : 0; } catch (e) { return -1; } };
  const stelleWiederHer = async (k, datei) => {
    await k.p.setInputFiles('#restoreFile', datei);
    await k.p.evaluate(() => document.getElementById('restoreBackup').click());
    await k.p.waitForTimeout(5500);
    return k.p.evaluate(() => document.getElementById('restoreStatus')?.textContent || '');
  };
  try {
    for (const seite of ['pc-manager', 'schulung/pc-manager']) {
      const a = await manager(seite, ABLAGEN);
      const [dl] = await Promise.all([a.p.waitForEvent('download', { timeout: 20000 }), a.p.evaluate(() => document.getElementById('oneClickBackup').click())]);
      const datei = path.join(tmp, `${seite.replace('/', '_')}.kcfullbackup`); await dl.saveAs(datei);
      const sicherung = JSON.parse(fs.readFileSync(datei, 'utf8'));
      const quelle = await lies(a);
      pr(`${seite}: Sicherung erstellt, Version 5 mit Zusatz-Ablagen`, sicherung.format === 'KC_FULL_BACKUP' && sicherung.version === 5 && !!sicherung.zusatzAblagen, `Version ${sicherung.version}`);
      pr(`${seite}: Konten, Rezepte, Bestand, Wechselgeld, Bargeld-Protokoll stehen in der Sicherung`, Object.keys(ABLAGEN).every((key) => typeof sicherung.zusatzAblagen?.[key] === 'string'), Object.keys(ABLAGEN).filter((key) => typeof sicherung.zusatzAblagen?.[key] !== 'string').join(','));
      const artikelA = await a.p.evaluate(() => articles.length);
      await a.c.close();
      // Gerät B: frisch
      const k = await manager(seite, null);
      const vorher = await lies(k);
      k.annehmen = false; await stelleWiederHer(k, datei); const abgelehnt = await lies(k);
      pr(`${seite}: vor dem Überschreiben kommt eine Rückfrage`, k.fragen.some((t) => /ersetz|überschr/i.test(t)), k.fragen.join(' | ').slice(0, 140));
      pr(`${seite}: Rückfrage abgelehnt -> nichts überschrieben`, JSON.stringify(abgelehnt) === JSON.stringify(vorher));
      k.annehmen = true; await stelleWiederHer(k, datei); const nach = await lies(k);
      pr(`${seite}: Konten zurück`, nach.kcm_accounts === quelle.kcm_accounts && /Testkonto/.test(nach.kcm_accounts || '') && /Zweites/.test(nach.kcm_accounts || ''), `${anzahl(nach, 'kcm_accounts')} (Quelle ${anzahl(quelle, 'kcm_accounts')})`);
      pr(`${seite}: Rezepte, Bestand und Verbrauchsmaterial zurück`, nach.kcm_recipes_v1 === quelle.kcm_recipes_v1 && nach.kcm_manager_stock_v1 === quelle.kcm_manager_stock_v1 && nach.kcm_manager_stock_ledger_v1 === quelle.kcm_manager_stock_ledger_v1 && nach.kcm_consumables_v1 === quelle.kcm_consumables_v1);
      pr(`${seite}: Wechselgeld-Bewegungen und Bargeld-Protokoll zurück`, nach.kcm_cash_movements === quelle.kcm_cash_movements && nach.kcm_cash_audit === quelle.kcm_cash_audit && anzahl(nach, 'kcm_cash_movements') > 0 && anzahl(nach, 'kcm_cash_audit') === 2, `${anzahl(nach, 'kcm_cash_movements')} · ${anzahl(nach, 'kcm_cash_audit')} (Quelle ${anzahl(quelle, 'kcm_cash_movements')} · ${anzahl(quelle, 'kcm_cash_audit')})`);
      const artikelB = await k.p.evaluate(() => articles.length);
      pr(`${seite}: Artikel wie bisher zurück (${artikelB})`, artikelB === artikelA && artikelB > 0);
      // alte Sicherung ohne Zusatz-Ablagen: einspielbar, Zusatz-Ablagen bleiben stehen
      const alt = JSON.parse(JSON.stringify(sicherung)); delete alt.zusatzAblagen; delete alt.checksum; alt.version = 4; alt.checksum = crypto.createHash('sha256').update(JSON.stringify(alt)).digest('hex');
      const altDatei = path.join(tmp, `${seite.replace('/', '_')}-alt.kcfullbackup`); fs.writeFileSync(altDatei, JSON.stringify(alt, null, 2));
      await stelleWiederHer(k, altDatei); const nachAlt = await lies(k);
      pr(`${seite}: alte Sicherung (Version 4) lässt Rezepte, Bestand und Konten stehen`, nachAlt.kcm_recipes_v1 === quelle.kcm_recipes_v1 && nachAlt.kcm_manager_stock_v1 === quelle.kcm_manager_stock_v1 && /Testkonto/.test(nachAlt.kcm_accounts || '') && nachAlt.kcm_cash_audit === quelle.kcm_cash_audit, `${anzahl(nachAlt, 'kcm_accounts')} Konten`);
      // beschädigte Datei: Fehlermeldung, nichts geändert
      const kaputt = JSON.parse(JSON.stringify(sicherung)); kaputt.zusatzAblagen.kcm_recipes_v1 = '[]';
      const kaputtDatei = path.join(tmp, `${seite.replace('/', '_')}-kaputt.kcfullbackup`); fs.writeFileSync(kaputtDatei, JSON.stringify(kaputt, null, 2));
      const meldung = await stelleWiederHer(k, kaputtDatei); const nachKaputt = await lies(k);
      pr(`${seite}: veränderte Datei wird abgelehnt (Prüfsumme)`, /Prüfsumme/.test(meldung) && nachKaputt.kcm_recipes_v1 === quelle.kcm_recipes_v1, meldung.slice(0, 80));
      const fk = k.js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR|WebSocket/.test(x));
      pr(`${seite}: keine JS-Fehler`, !fk.length, fk.join('|').slice(0, 200));
      await k.c.close();
    }
  } finally { await b.close(); s.close(); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} }
  console.log(f ? `\n${f} FEHLER von ${n}` : `\nALLES OK (${n} Prüfungen)`); process.exit(f ? 1 : 0);
})();
