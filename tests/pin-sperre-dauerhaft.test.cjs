/* KC-PIN-SPERRE-DAUERHAFT (18.12.2026, Prüfung Punkt 13): Die PINs ließen sich beliebig oft probieren.
   - Kasse, Hauptverwalter: die Sperre (5 Versuche) lag nur im Arbeitsspeicher – nach Neuladen wieder 5 Versuche
   - PC-Manager, Master-PIN: gar keine Sperre
   - Tablet-PIN-Sperre: gar keine Sperre
   Jetzt überall: nach 5 Fehlversuchen 30 s Pause, bei weiterem Scheitern länger (höchstens 10 min), übersteht das Neuladen,
   die richtige PIN setzt zurück. Geprüft in Kasse/Schulungskasse und PC-Manager/Schulungs-Manager (ohne Server, Netzsperre). */
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const W = path.join(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
(async () => {
  const PORT = Number(process.env.P || 8973); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
  const kontext = async () => {
    const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } });
    await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
    await c.routeWebSocket(/.*/, (ws) => ws.close()); return c;
  };
  const js = [];
  try {
    // ---------------------------------------------------------------- Kasse: Hauptverwalter-PIN
    for (const seite of ['pos', 'schulung/pos']) {
      const c = await kontext();
      await c.addInitScript((hash) => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false, superAdminAccess: { active: true, owner: 'Test', pinHash: hash } })); }, sha('KCPIN1:4711'));
      const p = await c.newPage(); p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
      const lade = async () => { await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2600); await p.getByText('KASSE STARTEN').click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(300); };
      const versuch = (pin) => p.evaluate(async (wert) => { document.getElementById('servicePin').value = wert; document.getElementById('serviceError').textContent = ''; await serviceLogin(); return { text: document.getElementById('serviceError').textContent, rolle: state.role, sitzung: !!adminSession }; }, pin);
      await lade();
      let r; for (let i = 0; i < 5; i++) r = await versuch('0000');
      pr(`${seite}: Kasse – 5 falsche PINs, danach „PIN nicht richtig“`, /nicht richtig/.test(r.text) && !r.sitzung, r.text);
      r = await versuch('4711');
      pr(`${seite}: Kasse – gesperrt: auch die richtige PIN wird jetzt nicht angenommen`, /Zu viele Fehlversuche/.test(r.text) && !r.sitzung, r.text);
      await lade(); r = await versuch('4711');
      pr(`${seite}: Kasse – die Sperre übersteht das Neuladen (vorher: wieder 5 Versuche)`, /Zu viele Fehlversuche/.test(r.text) && !r.sitzung, r.text);
      // Wartezeit abgelaufen (Test stellt die gespeicherte Zeit zurück)
      const ablaufen = () => p.evaluate(() => { const st = JSON.parse(localStorage.getItem('kc_admin_sperre_v1')); st.bis = Date.now() - 1000; localStorage.setItem('kc_admin_sperre_v1', JSON.stringify(st)); });
      await ablaufen(); await lade();
      for (let i = 0; i < 5; i++) r = await versuch('0000');
      const dauer = await p.evaluate(() => Math.round((JSON.parse(localStorage.getItem('kc_admin_sperre_v1')).bis - Date.now()) / 1000));
      pr(`${seite}: Kasse – beim zweiten Mal dauert die Sperre länger (${dauer} s)`, dauer > 45 && dauer <= 60, String(dauer));
      await ablaufen(); await lade(); r = await versuch('4711');
      pr(`${seite}: Kasse – nach der Wartezeit öffnet die richtige PIN`, r.sitzung === true, JSON.stringify(r));
      pr(`${seite}: Kasse – der richtige Zugang setzt die Sperre zurück`, (await p.evaluate(() => localStorage.getItem('kc_admin_sperre_v1'))) === null);
      await p.evaluate(() => localStorage.setItem('kc_admin_sperre_v1', JSON.stringify({ versuche: 0, bis: Date.now() + 9e12, stufe: 99 }))); await lade();
      const kappe = await p.evaluate(() => Math.round((adminLockedUntil - Date.now()) / 60000));
      pr(`${seite}: Kasse – eine unsinnige gespeicherte Sperrzeit (Uhr verstellt) wird auf 10 Minuten begrenzt`, kappe <= 10, String(kappe));
      await c.close();
      // ---------------------------------------------------------------- Tablet-PIN-Sperre
      const c2 = await kontext();
      await c2.addInitScript((hash) => { if (!localStorage.getItem('kc_pin_lock_hash_v1')) { localStorage.setItem('kc_pin_lock_hash_v1', hash); localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01' })); } }, sha('2468'));
      const t = await c2.newPage(); t.on('pageerror', (e) => js.push(e.message)); t.on('dialog', (d) => d.accept().catch(() => {}));
      const zurSperre = async () => { await t.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); for (let i = 0; i < 30; i++) { if (await t.evaluate(() => !!document.getElementById('kcPinInput'))) return true; await t.evaluate(() => { const g = document.getElementById('fullscreenGate'); if (g && !g.hidden) (g.querySelector('button') || g).click(); const o = document.getElementById('kcStartupOk'); if (o) o.click(); [...document.querySelectorAll('button')].filter((x) => /KASSE STARTEN|Ohne Vollbild|Weiter/i.test(x.textContent)).forEach((x) => x.click()); }); await t.waitForTimeout(500); } return false; };
      const tippe = (pin) => t.evaluate(async (wert) => { document.getElementById('kcPinInput').value = wert; document.getElementById('kcPinSubmit').click(); await new Promise((r) => setTimeout(r, 350)); return { text: document.getElementById('kcPinError')?.textContent || '', frei: window.KCPinLock.isUnlocked(), da: !!document.getElementById('kcPinInput') }; }, pin);
      const da = await zurSperre();
      if (!da) { pr(`${seite}: Tablet-Sperre erscheint`, false); await c2.close(); continue; }
      let q; for (let i = 0; i < 5; i++) q = await tippe('1111');
      pr(`${seite}: Tablet-Sperre – nach 5 falschen PINs gesperrt`, /Zu viele Fehlversuche/.test(q.text) && !q.frei, q.text);
      q = await tippe('2468');
      pr(`${seite}: Tablet-Sperre – gesperrt: auch die richtige PIN wird nicht angenommen`, /Zu viele Fehlversuche/.test(q.text) && !q.frei, q.text);
      await zurSperre(); q = await tippe('2468');
      pr(`${seite}: Tablet-Sperre – die Sperre übersteht das Neuladen`, /Zu viele Fehlversuche/.test(q.text) && !q.frei, q.text);
      await t.evaluate(() => { const st = JSON.parse(localStorage.getItem('kc_pin_lock_sperre_v1')); st.bis = Date.now() - 1000; localStorage.setItem('kc_pin_lock_sperre_v1', JSON.stringify(st)); });
      q = await tippe('2468');
      pr(`${seite}: Tablet-Sperre – nach der Wartezeit öffnet die richtige PIN und setzt zurück`, q.frei && (await t.evaluate(() => localStorage.getItem('kc_pin_lock_sperre_v1'))) === null, JSON.stringify(q));
      await c2.close();
    }
    // ---------------------------------------------------------------- PC-Manager: Master-PIN
    for (const seite of ['pc-manager', 'schulung/pc-manager']) {
      const c = await kontext(); const p = await c.newPage(); const meld = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => { meld.push(d.message()); d.accept().catch(() => {}); });
      const lade = async () => { await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(4500); };
      const hinweis = () => p.evaluate(() => document.querySelector('.kc-manager-message strong')?.textContent || '');
      const versuch = async (pin) => { meld.length = 0; await p.fill('#authCode', pin); await p.evaluate(() => document.getElementById('authConfirm').click()); await p.waitForTimeout(1800); return { text: [...meld, await hinweis()].join(' | '), frei: await p.evaluate(() => managerUnlocked === true) }; };
      await lade();
      await p.fill('#authOwner', 'Test'); await p.fill('#authCode', '246813'); await p.fill('#authConfirmCode', '246813'); await p.evaluate(() => document.getElementById('authConfirm').click()); await p.waitForTimeout(2500);
      await lade();
      let r; for (let i = 0; i < 5; i++) r = await versuch('111111');
      pr(`${seite}: Manager – nach 5 falschen Master-PINs gesperrt (vorher: beliebig viele Versuche)`, /Zu viele Fehlversuche/.test(r.text) && !r.frei, r.text.slice(0, 120));
      r = await versuch('246813');
      pr(`${seite}: Manager – gesperrt: auch die richtige PIN wird nicht angenommen`, /Zu viele Fehlversuche/.test(r.text) && !r.frei, r.text.slice(0, 120));
      await lade(); r = await versuch('246813');
      pr(`${seite}: Manager – die Sperre übersteht das Neuladen`, /Zu viele Fehlversuche/.test(r.text) && !r.frei, r.text.slice(0, 120));
      await p.evaluate(() => { const st = JSON.parse(localStorage.getItem('kcm_manager_sperre_v1')); st.bis = Date.now() - 1000; localStorage.setItem('kcm_manager_sperre_v1', JSON.stringify(st)); });
      r = await versuch('246813');
      pr(`${seite}: Manager – nach der Wartezeit öffnet die richtige PIN und setzt zurück`, r.frei && (await p.evaluate(() => localStorage.getItem('kcm_manager_sperre_v1'))) === null, r.text.slice(0, 120));
      await c.close();
    }
    const fk = js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR|WebSocket|4739/.test(x));
    pr('keine JS-Fehler', !fk.length, fk.join('|').slice(0, 200));
  } finally { await b.close(); s.close(); }
  console.log(f ? `\n${f} FEHLER von ${n}` : `\nALLES OK (${n} Prüfungen)`); process.exit(f ? 1 : 0);
})();
