// KC-PCM-AUTO-ANMELDUNG (Manager-Dienst): Supabase-Zugang des PC-Managers nur auf dem Stand-PC.
// Erst testen, dann speichern · nie das Passwort zurück · Anmelden ohne Eintippen · Ablehnung klar erkennbar ·
// Entfernen löscht die Datei · der Webserver reicht die Aktionen nur vom PC selbst und mit X-KC-Aktion weiter.
// Aufruf: node tests/supabase-zugang.test.cjs
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const { fork } = require('child_process');
const B = path.join(__dirname, '..', 'markt-kasse-suite', 'backend-source');
const { SupabaseZugang, DATEI } = require(path.join(B, 'supabase-zugang.js'));
let fehler = 0; const ok = (b, t, z = '') => { console.log(`${b ? 'OK    ' : 'FEHLER'} ${t}${z ? '  [' + z + ']' : ''}`); if (!b) fehler++; };

const URL = 'https://ptblnpiroqftcvlsrhac.supabase.co', KEY = 'sb_publishable_TESTtestTEST1234';
const aufrufe = [];
async function fakeFetch(url, o) {
  aufrufe.push({ url, o });
  const b = JSON.parse(o.body);
  const antwort = (status, daten) => ({ ok: status < 300, status, json: async () => daten });
  if (b.password === 'richtig') return antwort(200, { access_token: 'AT-1', refresh_token: 'RT-1', expires_in: 3600, expires_at: 9999999999, token_type: 'bearer', user: { id: 'u1', email: b.email, role: 'authenticated' } });
  return antwort(400, { error: 'invalid_grant', error_description: 'Invalid login credentials' });
}

(async () => {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-sbz-'));
  const datei = path.join(ordner, DATEI);
  const z = new SupabaseZugang({ datenOrdner: ordner, holen: fakeFetch, log: () => {} });
  ok(!z.eingerichtet() && z.status().eingerichtet === false, 'Ohne Einrichtung: nichts eingerichtet');
  let f = null; try { await z.anmelden(); } catch (e) { f = e; }
  ok(f && f.nichtEingerichtet, 'Automatisch anmelden ohne Einrichtung: klar „nicht eingerichtet“');

  f = null; try { await z.einrichten({ email: 'kasse@example.org', passwort: 'falsch', url: URL, publishableKey: KEY }); } catch (e) { f = e; }
  ok(f && /lehnt E-Mail\/Passwort ab/.test(f.message) && !fs.existsSync(datei), 'Falsches Passwort: klare Meldung, nichts gespeichert', f && f.message);
  f = null; try { await z.einrichten({ email: 'kasse@example.org', passwort: 'richtig', url: 'https://boese.example.com', publishableKey: KEY }); } catch (e) { f = e; }
  ok(f && /Adresse ungültig/.test(f.message) && !fs.existsSync(datei), 'Fremde Adresse wird abgelehnt (Passwort geht nur an *.supabase.co)');

  const e1 = await z.einrichten({ email: 'kasse@example.org', passwort: 'richtig', url: URL, publishableKey: KEY });
  ok(e1.sitzung.access_token === 'AT-1' && e1.sitzung.refresh_token === 'RT-1' && e1.status.eingerichtet, 'Richtiges Passwort: getestet, gespeichert, Sitzung zurück');
  ok(fs.existsSync(datei) && JSON.parse(fs.readFileSync(datei, 'utf8')).passwort === 'richtig', 'Zugangsdaten liegen im Datenordner dieses PCs');
  if (process.platform !== 'win32') ok((fs.statSync(datei).mode & 0o077) === 0, 'Datei nur für den eigenen Benutzer lesbar');
  ok(!JSON.stringify(e1).includes('richtig') && !JSON.stringify(z.status()).includes('richtig'), 'Antwort/Status enthalten nie das Passwort');
  ok(e1.sitzung.user && !('role' in e1.sitzung.user), 'Nur nötige Benutzerangaben (id, E-Mail) gehen an den PC-Manager');

  // Neuer Dienst (= nächster Morgen nach Strom-aus): meldet sich allein an
  const morgen = new SupabaseZugang({ datenOrdner: ordner, holen: fakeFetch, log: () => {} });
  const a = await morgen.anmelden();
  ok(a.sitzung.access_token === 'AT-1' && morgen.status().letzteAnmeldung.ok, 'Nach Neustart: Anmeldung ohne Eintippen');
  const letzter = aufrufe[aufrufe.length - 1];
  ok(letzter.url === `${URL}/auth/v1/token?grant_type=password` && letzter.o.headers.apikey === KEY, 'Anmeldung geht an das eingetragene Supabase-Projekt');

  // Passwort wurde inzwischen geändert -> Ablehnung erkennbar (PC-Manager versucht es dann nicht endlos)
  const daten = JSON.parse(fs.readFileSync(datei, 'utf8')); daten.passwort = 'alt'; fs.writeFileSync(datei, JSON.stringify(daten));
  f = null; try { await morgen.anmelden(); } catch (e) { f = e; }
  ok(f && f.abgelehnt === true && morgen.status().letzteAnmeldung.ok === false, 'Geändertes Passwort: Ablehnung erkennbar, Status zeigt Fehler');

  // Kein Internet
  const offline = new SupabaseZugang({ datenOrdner: ordner, holen: async () => { throw new Error('ENOTFOUND'); }, log: () => {} });
  f = null; try { await offline.anmelden(); } catch (e) { f = e; }
  ok(f && !f.abgelehnt && /nicht erreichbar/.test(f.message), 'Ohne Internet: „nicht erreichbar“ (kein Sperren, später erneut)');

  z.entfernen(); ok(!fs.existsSync(datei) && !z.eingerichtet(), 'Entfernen löscht die gespeicherten Zugangsdaten');

  // ---- Webserver: Weiterleitung per IPC wie im echten Manager-Dienst ----
  await z.einrichten({ email: 'kasse@example.org', passwort: 'richtig', url: URL, publishableKey: KEY });
  const port = await new Promise((r) => { const t = require('net').createServer(); t.listen(0, '127.0.0.1', () => { const p = t.address().port; t.close(() => r(p)); }); });
  const web = fork(path.join(B, 'serve-frontend.js'), ['--port', String(port), '--root', path.join(__dirname, '..')], { cwd: B, stdio: ['ignore', 'pipe', 'pipe', 'ipc'], env: { ...process.env, KC_MODUS: 'stand' } });
  let bereit = false; web.stdout.on('data', (d) => { if (/läuft auf Port/.test(String(d))) bereit = true; });
  web.on('message', async (n) => {
    if (!n || n.art !== 'kassen-start') return;
    const antworte = (inhalt) => web.send({ art: 'kassen-start-antwort', anfrageId: n.anfrageId, ...inhalt });
    if (n.aktion === 'supabase-zugang-status') return antworte({ status: 200, daten: z.status() });
    if (n.aktion === 'supabase-auto-anmelden') { try { return antworte({ status: 200, daten: await z.anmelden() }); } catch (e) { return antworte({ status: 502, daten: { fehler: e.message } }); } }
    return antworte({ status: 404, daten: {} });
  });
  for (let i = 0; i < 100 && !bereit; i++) await new Promise((r) => setTimeout(r, 100));
  const anfrage = (pfad, methode, kopf = {}) => new Promise((res) => {
    const q = http.request({ host: '127.0.0.1', port, path: pfad, method: methode, headers: kopf }, (r) => { let t = ''; r.on('data', (c) => t += c); r.on('end', () => res({ status: r.statusCode, text: t })); });
    q.on('error', (e) => res({ status: 0, text: e.message })); if (methode === 'POST') q.end('{}'); else q.end();
  });
  if (bereit) {
    const s = await anfrage('/kc-kassen-start/supabase-zugang-status', 'GET');
    ok(s.status === 200 && JSON.parse(s.text).eingerichtet === true && !s.text.includes('richtig'), 'Webserver: Status abrufbar, ohne Passwort', s.text);
    const ohne = await anfrage('/kc-kassen-start/supabase-auto-anmelden', 'POST', { 'Content-Type': 'application/json' });
    ok(ohne.status === 403, 'Webserver: ohne X-KC-Aktion abgelehnt (Schutz vor fremden Webseiten)', String(ohne.status));
    const fremd = await anfrage('/kc-kassen-start/supabase-auto-anmelden', 'POST', { 'Content-Type': 'application/json', 'X-KC-Aktion': '1', Origin: 'http://boese.example.com' });
    ok(fremd.status === 403, 'Webserver: fremde Herkunft abgelehnt', String(fremd.status));
    const mit = await anfrage('/kc-kassen-start/supabase-auto-anmelden', 'POST', { 'Content-Type': 'application/json', 'X-KC-Aktion': '1' });
    ok(mit.status === 200 && JSON.parse(mit.text).sitzung.access_token === 'AT-1' && !mit.text.includes('richtig'), 'Webserver: automatische Anmeldung liefert Sitzung, nie das Passwort', mit.text.slice(0, 80));
    web.kill();
  } else ok(false, 'Webserver gestartet');

  // ---- Verdrahtung im Manager-Dienst ----
  const dienst = fs.readFileSync(path.join(B, 'run-manager-service.js'), 'utf8');
  ok(/new SupabaseZugang\(\{ datenOrdner \}\)/.test(dienst) && /\(stand\|router\|supabase(\|[a-z]+)*\)-/.test(dienst), 'Manager-Dienst: Zugang im Datenordner, Aktionen auch vor dem Kassenstart');
  ok(/'supabase-auto-anmelden'/.test(dienst) && /'supabase-zugang-einrichten'/.test(dienst) && /'supabase-zugang-entfernen'/.test(dienst), 'Manager-Dienst: alle Aktionen verdrahtet');
  ok(!fs.readFileSync(path.join(B, 'supabase-zugang.js'), 'utf8').match(/this\.log\([^)]*passwort/), 'Protokoll schreibt nie das Passwort');

  fs.rmSync(ordner, { recursive: true, force: true });
  console.log(fehler ? `\n${fehler} FEHLER` : '\nSupabase-Zugang (Auto-Anmeldung): alles bestanden'); process.exit(fehler ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
