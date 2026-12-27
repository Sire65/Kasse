// KC-PCM-AUTO-ANMELDUNG + KC-PCM-ANGEMELDET-BLEIBEN: echter PC-Manager im Browser.
//  1. Morgens nach Strom-aus: keine Sitzung im Browser -> PC-Manager meldet sich über den Manager-Dienst selbst an.
//  2. Sitzung nicht mehr erneuerbar (Strom weg mitten im Erneuern) -> automatische Neuanmeldung statt „rot“.
//  3. Mehrere gleichzeitige Abfragen erneuern den Schlüssel nur EINMAL (Supabase sperrt sonst die Sitzung).
//  4. Anmelden mit „Auf diesem PC angemeldet bleiben“ geht an den Manager-Dienst; das Passwort landet nie im Browser-Speicher.
//  5. Master-PIN: mit „angemeldet bleiben“ startet der Manager ohne PIN-Abfrage; ohne bleibt die Sperre; neue PIN hebt es auf;
//     Schloss-Knopf sperrt wieder.
// Aufruf: node tests/pc-manager-auto-anmeldung-browser.test.cjs
'use strict';
try { require.resolve('playwright'); } catch (e) { console.log('  ueberspringen: Playwright nicht installiert'); process.exit(0); }
const path = require('path'), fs = require('fs'), http = require('http'), crypto = require('crypto');
const { chromium } = require('playwright');
const W = path.join(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let zugang = { eingerichtet: true, email: 'kasse@example.org' }; const dienst = { auto: 0, einrichten: [], entfernen: 0 };
const server = http.createServer((q, r) => {
  const u = q.url.split('?')[0];
  if (u.startsWith('/kc-kassen-start/')) {
    const a = u.slice('/kc-kassen-start/'.length); let body = ''; q.on('data', (c) => body += c);
    q.on('end', () => {
      const j = (s, d) => { r.writeHead(s, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(d)); };
      if (a === 'supabase-zugang-status') return j(200, zugang);
      if (a === 'supabase-auto-anmelden') { dienst.auto++; return zugang.eingerichtet ? j(200, { status: zugang, sitzung: { access_token: 'AT-AUTO', refresh_token: 'RT-AUTO', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'u1', email: zugang.email } } }) : j(404, { fehler: 'nicht_eingerichtet' }); }
      if (a === 'supabase-zugang-einrichten') { const d = JSON.parse(body); dienst.einrichten.push(d); zugang = { eingerichtet: true, email: d.email }; return j(200, { status: zugang, sitzung: { access_token: 'AT-NEU', refresh_token: 'RT-NEU', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'u1', email: d.email } } }); }
      if (a === 'supabase-zugang-entfernen') { dienst.entfernen++; zugang = { eingerichtet: false, email: null }; return j(200, zugang); }
      if (a === 'modus') return j(200, { modus: 'stand' });
      return j(503, { fehler: 'kassen_start_nicht_verbunden' });
    });
    return;
  }
  let f = path.join(W, decodeURIComponent(u)); try { if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); } catch (e) { /* */ }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); });
});
let fehler = 0;
const pruefe = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z !== '' ? '  [' + z + ']' : ''}`); if (!b) fehler++; };

const PIN = '135790', SALZ = crypto.randomBytes(16);
const PIN_HASH = crypto.pbkdf2Sync(PIN, SALZ, 1000, 32, 'sha256').toString('base64');
const SICHERHEIT = { version: 1, owner: 'Test', salt: SALZ.toString('base64'), iterations: 1000, pinHash: PIN_HASH, createdAt: '2026-12-01T00:00:00Z' };

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const basis = `http://127.0.0.1:${server.address().port}`;
  const b = await chromium.launch();
  const sb = { refresh: 0, password: 0, probe: 0, refreshOk: true };
  async function neueSeite(vorher) {
    const c = await b.newContext(); const p = await c.newPage();
    await c.route(/supabase\.co\//, async (route) => {
      const url = route.request().url();
      if (/grant_type=refresh_token/.test(url)) { sb.refresh++; await new Promise((r) => setTimeout(r, 150));
        return sb.refreshOk ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ access_token: 'AT-R' + sb.refresh, refresh_token: 'RT-R' + sb.refresh, expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { email: 'kasse@example.org' } }) })
          : route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error_description: 'Invalid Refresh Token: Already Used' }) }); }
      if (/grant_type=password/.test(url)) { sb.password++; return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ access_token: 'AT-PW', refresh_token: 'RT-PW', expires_in: 3600, user: { email: 'x@example.org' } }) }); }
      if (/kc_manager_connection_probe/.test(url)) { sb.probe++; const auth = route.request().headers().authorization || '';
        return /AT-ALT/.test(auth) ? route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'JWT expired' }) }) : route.fulfill({ status: 200, contentType: 'application/json', body: '[{"ok":true}]' }); }
      return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });
    await c.addInitScript((v) => { if (!sessionStorage.getItem('__vorbereitet')) { sessionStorage.setItem('__vorbereitet', '1'); for (const [k, w] of Object.entries(v)) { if (w === null) localStorage.removeItem(k); else localStorage.setItem(k, w); } } }, vorher);
    const fehlerJs = []; p.on('pageerror', (e) => fehlerJs.push(e.message));
    await p.goto(basis + '/pc-manager/index.html'); await p.waitForTimeout(1500);
    return { c, p, fehlerJs };
  }
  const session = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('kc_manager_supabase_session_v1') || 'null'));
  try {
    // 1. Morgens: keine Sitzung im Browser -> selbst angemeldet
    let { c, p, fehlerJs } = await neueSeite({ kcm_manager_security_v018: JSON.stringify(SICHERHEIT), kc_manager_supabase_session_v1: null });
    await p.waitForFunction(() => window.KCSupabase?.istAngemeldet?.(), null, { timeout: 8000 }).catch(() => {});
    let s = await session(p);
    pruefe('Ohne Sitzung: PC-Manager meldet sich über den Manager-Dienst selbst an', s?.access_token === 'AT-AUTO' && dienst.auto >= 1, JSON.stringify(s)?.slice(0, 60));
    pruefe('Dabei kein Passwort im Browser-Speicher', !(await p.evaluate(() => JSON.stringify(localStorage))).includes('passwort'));
    pruefe('Supabase-Ampel grün', await p.evaluate(() => document.getElementById('kcSupabaseStatusLed')?.classList.contains('kc-live-gruen')));
    pruefe('Ohne „angemeldet bleiben“: Master-PIN wird weiter abgefragt', await p.evaluate(() => document.getElementById('authDialog').open && document.body.classList.contains('manager-locked')));
    pruefe('Keine JavaScript-Fehler (1)', fehlerJs.length === 0, fehlerJs.join(' | ').slice(0, 200));
    await c.close();

    // 2. Alte Sitzung, Erneuern scheitert -> automatische Neuanmeldung
    sb.refreshOk = false; const autoVorher = dienst.auto;
    ({ c, p, fehlerJs } = await neueSeite({ kc_manager_supabase_session_v1: JSON.stringify({ access_token: 'AT-ALT', refresh_token: 'RT-ALT', expires_at: Math.floor(Date.now() / 1000) - 60 }) }));
    await p.waitForFunction(() => JSON.parse(localStorage.getItem('kc_manager_supabase_session_v1') || '{}').access_token === 'AT-AUTO', null, { timeout: 8000 }).catch(() => {});
    s = await session(p);
    pruefe('Erneuern gescheitert (Strom weg beim Erneuern): automatisch neu angemeldet', s?.access_token === 'AT-AUTO' && dienst.auto > autoVorher, JSON.stringify(s)?.slice(0, 60));

    // 3. Viele gleichzeitige Abfragen -> nur eine Erneuerung
    sb.refreshOk = true;
    // Schlüssel scheint noch gültig (expires_at in der Zukunft), Supabase meldet aber „JWT expired“ -> alle 5 Abfragen + Startprobe
    // wollen gleichzeitig erneuern. Erwartet: genau EINE Erneuerung.
    await p.evaluate(() => localStorage.setItem('kc_manager_supabase_session_v1', JSON.stringify({ access_token: 'AT-ALT', refresh_token: 'RT-ALT2', expires_at: Math.floor(Date.now() / 1000) + 3000 })));
    const vorher = sb.refresh;
    await p.reload(); await p.waitForFunction(() => !!window.KCSupabase);
    const erg = await p.evaluate(() => Promise.allSettled([1, 2, 3, 4, 5].map(() => window.KCSupabase.rufeFunktionAuf('kc_manager_connection_probe', {}))));
    await p.waitForTimeout(800);
    pruefe('Gleichzeitige Abfragen erneuern den Schlüssel genau einmal', sb.refresh - vorher === 1 && erg.every((x) => x.status === 'fulfilled'), `${sb.refresh - vorher} Erneuerungen, ${erg.filter((x) => x.status === 'fulfilled').length}/5 ok`);
    // KC-PCM-ERNEUERUNG-EINMAL (r195): Eine „abgelaufen“-Antwort kommt erst an, wenn der neue Schlüssel schon da ist -> nicht noch einmal erneuern.
    await p.evaluate(() => localStorage.setItem('kc_manager_supabase_session_v1', JSON.stringify({ access_token: 'AT-ALT', refresh_token: 'RT-ALT3', expires_at: Math.floor(Date.now() / 1000) + 3000 })));
    await p.reload({ waitUntil: 'commit' }); const vorSpaet = sb.refresh; await p.waitForFunction(() => !!window.KCSupabase);
    const spaet = await p.evaluate(async () => {
      const echt = window.fetch; let nr = 0;
      window.fetch = async (u, o) => { const a = await echt(u, o); if (String(u).includes('kc_manager_connection_probe') && String(o?.headers?.Authorization).includes('AT-ALT') && ++nr === 1) await new Promise((r) => setTimeout(r, 1500)); return a; };
      const e = await Promise.allSettled([1, 2].map(() => window.KCSupabase.rufeFunktionAuf('kc_manager_connection_probe', {}))); window.fetch = echt;
      return { nr, ok: e.filter((x) => x.status === 'fulfilled').length };
    });
    pruefe('Späte „abgelaufen“-Antwort löst keine zweite Erneuerung aus', spaet.nr >= 1 && spaet.ok === 2 && sb.refresh - vorSpaet === 1, `${sb.refresh - vorSpaet} Erneuerungen, ${JSON.stringify(spaet)}`);
    await c.close();

    // 4. Anmelden mit „angemeldet bleiben“
    zugang = { eingerichtet: false, email: null };
    ({ c, p, fehlerJs } = await neueSeite({ kc_manager_supabase_session_v1: null, kcm_manager_security_v018: JSON.stringify(SICHERHEIT), kcm_manager_angemeldet_bleiben_v1: JSON.stringify({ pinHash: PIN_HASH }) }));
    await p.click('#kcSupabaseLedGroup');
    pruefe('Anmeldefenster bietet „Auf diesem PC angemeldet bleiben“ (vorausgewählt)', await p.isChecked('#kcSupabaseMerken'));
    await p.fill('#kcSupabaseEmail', 'kasse@example.org'); await p.fill('#kcSupabasePasswort', 'GeheimTest1');
    const pwVorher = sb.password;
    await p.click('#kcSupabaseLoginBtn'); await p.waitForTimeout(800);
    s = await session(p);
    pruefe('Anmeldung über den Manager-Dienst eingerichtet (einmal, mit Projektangaben)', dienst.einrichten.length === 1 && dienst.einrichten[0].url.endsWith('.supabase.co') && s?.access_token === 'AT-NEU' && sb.password === pwVorher);
    pruefe('Passwort steht nirgends im Browser-Speicher', !(await p.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage))).includes('GeheimTest1'));
    pruefe('Info zeigt „Automatische Anmeldung … eingerichtet“', /Automatische Anmeldung an diesem PC eingerichtet/.test(await p.textContent('#kcSupabaseLoginBereich')));
    p.once('dialog', (d) => d.accept());
    await p.click('#kcSupabaseLogoutBtn'); await p.waitForTimeout(400);
    pruefe('Abmelden löscht auch die automatische Anmeldung', dienst.entfernen === 1 && !(await session(p)));
    pruefe('Keine JavaScript-Fehler (4)', fehlerJs.length === 0, fehlerJs.join(' | ').slice(0, 200));
    await p.keyboard.press('Escape');

    // 5. Master-PIN angemeldet bleiben
    pruefe('Mit „angemeldet bleiben“: Manager startet ohne PIN-Abfrage', await p.evaluate(() => !document.getElementById('authDialog').open && !document.body.classList.contains('manager-locked')));
    pruefe('Schloss-Knopf sichtbar', await p.isVisible('#managerLockNow'));
    await p.click('#managerLockNow');
    pruefe('Schloss-Knopf sperrt sofort und hebt „angemeldet bleiben“ auf', await p.evaluate(() => document.getElementById('authDialog').open && !localStorage.getItem('kcm_manager_angemeldet_bleiben_v1')));
    await p.fill('#authCode', PIN); await p.check('#authRemember'); await p.click('#authConfirm'); await p.waitForTimeout(600);
    pruefe('PIN + Häkchen: entsperrt und gemerkt', await p.evaluate((h) => !document.getElementById('authDialog').open && JSON.parse(localStorage.getItem('kcm_manager_angemeldet_bleiben_v1')).pinHash === h, PIN_HASH));
    await p.reload(); await p.waitForTimeout(1200);
    pruefe('Nach Neustart (Strom aus/an): keine PIN-Abfrage', await p.evaluate(() => !document.getElementById('authDialog').open));
    await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('kcm_manager_security_v018')); s.pinHash = 'ANDERS'; localStorage.setItem('kcm_manager_security_v018', JSON.stringify(s)); });
    await p.reload(); await p.waitForTimeout(1200);
    pruefe('Neue Master-PIN: Merkung ungültig, PIN wird wieder abgefragt', await p.evaluate(() => document.getElementById('authDialog').open));
    await c.close();
  } finally { await b.close(); server.close(); }
  console.log(fehler ? `\n${fehler} FEHLER` : '\nPC-Manager Auto-Anmeldung (Browser): alles bestanden'); process.exit(fehler ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
