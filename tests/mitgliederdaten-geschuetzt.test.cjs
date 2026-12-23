// KC-PCM-MITGLIEDERDATEN (r172): Angaben für die Ausweise kommen nach der Anmeldung aus Supabase.
// Echter PC-Manager im Browser, Supabase nachgebaut, alle Personen erfunden. Aufruf: node tests/mitgliederdaten-geschuetzt.test.cjs
'use strict';
const path = require('path'), fs = require('fs'), http = require('http'), cp = require('child_process');
const W = path.join(__dirname, '..'), lies = (f) => fs.readFileSync(path.join(W, f), 'utf8');
let fehler = 0;
const p = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z !== '' ? '  [' + z + ']' : ''}`); if (!b) fehler++; };

// ---------- 1. Repository ----------
for (const d of ['pc-manager', 'schulung/pc-manager']) p(`${d}: Datei mit den Mitgliederdaten ist weg und wird nicht geladen`, !fs.existsSync(path.join(W, d, 'kc-mitgliedsdaten.js')) && !lies(d + '/index.html').includes('kc-mitgliedsdaten.js'));
p('PC-Manager lädt den neuen Baustein, vor den Ausweisen', /kc-mitgliederdaten-laden\.js\?build=1\.0\.0"><\/script>\s*<script src="kc-mitgliedsausweise\.js\?build=0\.2\.0"/.test(lies('pc-manager/index.html')));
p('Schulung lädt keine echten Mitgliederdaten', !lies('schulung/pc-manager/index.html').includes('kc-mitgliederdaten-laden') && !fs.existsSync(path.join(W, 'schulung/pc-manager/kc-mitgliederdaten-laden.js')));
p('Ausweise und Verwaltung in der Schulung gleich', ['kc-mitgliedsausweise.js', 'kc-admin-center.js'].every((f) => lies('pc-manager/' + f) === lies('schulung/pc-manager/' + f)));
let liste = []; try { liste = cp.execSync('git ls-files -co --exclude-standard', { cwd: W, maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'] }).toString().split('\n'); } catch (e) { /* ohne git */ }
const verdacht = liste.filter((f) => /\.(js|json|html|csv)$/.test(f) && !/^(tests|.*node_modules)\//.test(f) && fs.existsSync(path.join(W, f))
  && /['"]?(telefon|phone|mobil)['"]?\s*:\s*['"]\+?[\d][\d\s/-]{6,}['"]/i.test(lies(f)));
p('Keine Programmdatei enthält Telefonnummern von Personen', liste.length > 100 && verdacht.length === 0, liste.length + ' Dateien ' + verdacht.join(', '));

// ---------- 2. Browser ----------
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('  ueberspringen: Playwright nicht installiert'); process.exit(fehler ? 1 : 0); }
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const server = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u.startsWith('/kc-kassen-start/')) { r.writeHead(503, { 'Content-Type': 'application/json' }); return r.end('{}'); }
  fs.readFile(path.join(W, u), (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(u)] || 'application/octet-stream' }); r.end(d); });
});
const token = (sub) => 'x.' + Buffer.from(JSON.stringify({ sub })).toString('base64url') + '.y';
const sitzung = (sub) => ({ access_token: token(sub), refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: sub, email: 'test@example.org' } });
const MITGL = [
  { person_id: 'a', member_number: 'KC-0001', membership_status: 'active', membership_type: 'regular', club_function: null, board_function: null },
  { person_id: 'b', member_number: 'KC-0002', membership_status: 'active', membership_type: 'guest', club_function: 'Helferin', board_function: null }];
const LEUTE = [
  { person_id: 'a', display_name: 'Berta Beispiel', given_name: 'Berta', family_name: 'Beispiel', street: 'Musterweg 1', postal_code: '00001', city: 'Musterstadt', phone: '000 111111' },
  { person_id: 'b', display_name: '<b>Emil</b> Erfunden', given_name: 'Emil', family_name: 'Erfunden', street: 'Musterweg 2', postal_code: '00001', city: 'Musterstadt', phone: '000 222222' }];

(async () => {
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const basis = `http://127.0.0.1:${server.address().port}`;
  const b = await chromium.launch();
  try {
    const c = await b.newContext({ viewport: { width: 1280, height: 900 } });
    let modus = 'gut'; const abfragen = [], js = [];
    await c.route((u) => u.hostname !== '127.0.0.1', async (r) => {
      const u = r.request().url();
      if (!/\/rest\/v1\/kc_core_/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
      abfragen.push({ u, auth: r.request().headers().authorization });
      if (modus === 'netz') return r.abort('internetdisconnected');
      if (modus === '503') return r.fulfill({ status: 503, contentType: 'text/html', body: '<html>Störung</html>' });
      if (modus === 'nein') return r.fulfill({ status: 403, contentType: 'application/json', body: '{"message":"permission denied"}' });
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(modus === 'leer' ? [] : u.includes('memberships') ? MITGL : LEUTE) });
    });
    const s = await c.newPage(); s.on('pageerror', (e) => js.push(e.message));
    const start = async (sub) => {
      await s.goto(basis + '/pc-manager/index.html'); await s.waitForFunction(() => window.KCAusweise && window.KCSupabase);
      await s.evaluate((x) => { x ? localStorage.setItem('kc_manager_supabase_session_v1', JSON.stringify(x)) : localStorage.removeItem('kc_manager_supabase_session_v1'); }, sub ? sitzung(sub) : null);
      abfragen.length = 0;
      await s.reload(); await s.waitForFunction(() => window.KCAusweise && window.KCSupabase && document.getElementById('kcAusweisListe'));
      await s.evaluate(() => { window.normalizeManagerOperatorProfiles = () => [{ id: 'kc-0001', memberNo: 'KC-0001', code: 'TEST1' }, { id: 'kc-0002', memberNo: 'KC-0002', code: 'TEST2' }]; document.querySelectorAll('dialog[open]').forEach((d) => d.close()); document.body.classList.remove('manager-locked'); });
    };
    const zeigen = async () => { await s.evaluate(() => { document.querySelectorAll('[data-view-panel]').forEach((x) => { const an = x.dataset.viewPanel === 'settings'; x.classList.toggle('active', an); x.hidden = !an; x.style.display = an ? 'block' : 'none'; }); window.KCAusweise.zeichne(); }); };
    const warte = (q) => s.waitForFunction((x) => window.KCMitgliederdaten.stand().quelle === x, q, { timeout: 5000 }).then(() => true, () => false);
    const text = () => s.evaluate(() => document.getElementById('kcAusweisListe').innerText);
    const druck = () => s.evaluate(() => { let html = null; const o = window.open; window.open = () => ({ document: { write: (t) => { html = t; }, close() {} } }); window.KCAusweise.drucke(null); window.open = o; return html; });

    // ohne Anmeldung
    await start(null); await zeigen(); await warte('keine');
    p('Ohne Anmeldung: keine Abfrage, Hinweis auf die Anmeldung', abfragen.length === 0 && /Bitte oben in der Kopfzeile auf „Supabase“ tippen/.test(await text()));
    p('Ohne Angaben wird kein Ausweis ohne Namen gedruckt', (await druck()) === null);

    // angemeldet
    await start('konto-1'); await s.waitForTimeout(500);
    p('Programmstart lädt keine Mitgliederdaten', abfragen.length === 0, abfragen.length);
    await zeigen(); p('Ausweise geöffnet: aus Supabase geladen', await warte('supabase'));
    let t = await text();
    p('Ausweis zeigt Name, Anschrift und Telefon', /Berta Beispiel/.test(t) && /Musterweg 1, 00001 Musterstadt/.test(t) && /000 111111/.test(t));
    p('Funktion aus der Verwaltung', /Helferin/.test(t));
    p('Namen werden nicht als HTML ausgeführt', /<b>Emil<\/b> Erfunden/.test(t));
    p('Quelle und Uhrzeit stehen dabei', /geladen am \d\d\.\d\d\.\d{4}/.test(t));
    p('Abfrage mit Anmeldung, nur nötige Felder, ohne Ausgetretene', abfragen.length === 2 && abfragen.every((a) => a.auth === 'Bearer ' + token('konto-1')) && !abfragen.some((a) => /birth_date|email|select=\*/.test(a.u)) && abfragen[0].u.includes('membership_status=neq.former'), abfragen.length);
    const h = await druck();
    p('Druck enthält die Angaben', !!h && h.includes('Berta Beispiel') && h.includes('Musterweg 1'));
    await s.evaluate(() => document.getElementById('kcAusweisBlock').scrollIntoView());
    await s.screenshot({ path: path.join(require('os').tmpdir(), 'kc-ausweise-geladen.png') });

    // was liegt auf dem PC?
    await s.waitForTimeout(300);
    const ablage = await s.evaluate(() => new Promise((ok) => { const a = indexedDB.open('kc_mitgliederdaten_v1'); a.onsuccess = () => { const g = a.result.transaction('ablage').objectStore('ablage').get('kopie'); g.onsuccess = async () => { const k = g.result; a.result.close(); if (!k) return ok(null);
      let raus = false; try { await crypto.subtle.exportKey('raw', k.key); raus = true; } catch (e) { /* gewollt */ }
      ok({ felder: Object.keys(k).sort().join(), klar: new TextDecoder('latin1').decode(k.inhalt), raus, algo: k.key.algorithm.name + k.key.algorithm.length }); }; }; }));
    p('Kopie auf dem PC ist verschlüsselt (AES-256-GCM), Schlüssel nicht auslesbar', !!ablage && ablage.algo === 'AES-GCM256' && !ablage.raus && !/Berta|Musterweg|111111/.test(ablage.klar), ablage?.felder);
    p('Nichts davon in localStorage oder sessionStorage', !(await s.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage))).match(/Berta Beispiel|Musterweg/));

    // ohne Netz
    for (const [m, name] of [['netz', 'Ohne Internet'], ['503', 'Supabase gestört']]) {
      modus = m; await start('konto-1'); await zeigen(); const ok = await warte('speicher'); t = await text();
      p(`${name}: Ausweise aus der Kopie, als älterer Stand markiert`, ok && /Berta Beispiel/.test(t) && /Ohne Verbindung: Angaben vom/.test(t));
    }
    p('Druck ohne Internet geht', (await druck())?.includes('Berta Beispiel') === true);
    modus = 'netz'; await start('konto-2'); await zeigen(); await warte('keine');
    p('Anderes Konto kann die Kopie nicht lesen', !/Berta/.test(await text()) && await s.evaluate(() => window.KCMitgliederdaten.stand().grund === 'netz'));
    modus = 'nein'; await start('konto-1'); await zeigen(); await warte('keine');
    p('Abgelehnte Abfrage: Kopie springt nicht ein', !/Berta/.test(await text()) && await s.evaluate(() => window.KCMitgliederdaten.stand().grund === 'abgelehnt'));
    const alt = async (tage) => s.evaluate((n) => new Promise((ok) => { const a = indexedDB.open('kc_mitgliederdaten_v1'); a.onsuccess = () => { const x = a.result.transaction('ablage', 'readwrite'), st = x.objectStore('ablage'); st.get('kopie').onsuccess = (e) => { const k = e.target.result; k.um = Date.now() - n * 864e5; st.put(k, 'kopie'); }; x.oncomplete = () => { a.result.close(); ok(); }; }; }), tage);
    const anzahl = () => s.evaluate(() => new Promise((ok) => { const a = indexedDB.open('kc_mitgliederdaten_v1'); a.onupgradeneeded = () => a.result.createObjectStore('ablage'); a.onsuccess = () => { const g = a.result.transaction('ablage').objectStore('ablage').count(); g.onsuccess = () => { a.result.close(); ok(g.result); }; }; }));
    await alt(31); modus = 'netz'; await start('konto-1'); await zeigen(); await warte('keine');
    p('Kopie älter als 30 Tage: gelöscht', (await anzahl()) === 0 && !/Berta/.test(await text()));
    modus = 'gut'; await start('konto-1'); await zeigen(); await warte('supabase'); await s.waitForTimeout(300);
    const vorher = await anzahl(); modus = 'leer'; await s.click('[data-ausweis-laden]'); await warte('keine'); await s.waitForTimeout(300);
    p('Leserecht entzogen: Kopie gelöscht, Hinweis', vorher === 1 && (await anzahl()) === 0 && /darf die Mitgliederverwaltung nicht lesen/.test(await text()));

    // Mitglieder-Nachrichten + Abmelden
    modus = 'gut'; await start('konto-1');
    await s.evaluate(() => window.KCMitgliederdaten.laden()); await s.waitForTimeout(300);
    p('Mitglieder-Nachrichten: Klarname neben dem Pseudonym', await s.evaluate(() => { const o = window.KCTimeClockManager; window.KCTimeClockManager = { kassenPaket: () => ({ people: [{ id: 'KC-0001', displayName: 'Muster-Pseudonym', type: 'member' }] }) }; const l = window.KCAdminNachricht.empfaengerListe(); window.KCTimeClockManager = o; return l[0]?.klar === 'Berta Beispiel'; }));
    await zeigen(); const da = await anzahl();
    s.on('dialog', (d) => d.accept());
    await s.evaluate(() => document.getElementById('kcSupabaseLedGroup').click()); await s.click('#kcSupabaseLogoutBtn'); await s.waitForTimeout(500);
    p('Abmelden löscht Angaben und Kopie', da === 1 && (await anzahl()) === 0 && await s.evaluate(() => Object.keys(window.KCMitgliedsdaten).length === 0) && !/Berta/.test(await text()));
    p('Keine JavaScript-Fehler', js.length === 0, js.join(' | ').slice(0, 300));

    // Schulung
    await s.goto(basis + '/schulung/pc-manager/index.html'); await s.waitForFunction(() => window.KCAusweise && document.getElementById('kcAusweisListe'));
    await s.evaluate((x) => localStorage.setItem('kc_manager_supabase_session_v1', JSON.stringify(x)), sitzung('konto-1')); abfragen.length = 0;
    await s.reload(); await s.waitForFunction(() => window.KCAusweise && document.getElementById('kcAusweisListe'));
    await zeigen(); await s.waitForTimeout(500);
    p('Schulung: keine Abfrage, Hinweis „ohne echte Namen“', abfragen.length === 0 && /Schulung: Ausweise ohne echte Namen/.test(await text()));
  } finally { await b.close(); server.close(); }
  console.log(fehler ? `\n${fehler} FEHLER` : '\nMitgliederdaten geschützt: alles bestanden'); process.exit(fehler ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
