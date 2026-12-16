// KC-FEIERABEND (Desktop-Verknüpfung „KC Feierabend“): fährt den Stand-PC vor dem Hauptschalter sauber herunter.
// Fragt den laufenden Manager-Dienst (nur vom PC selbst, 127.0.0.1). Der Dienst prüft, ob alles übertragen ist,
// wartet höchstens 2 Minuten und fährt dann Windows herunter. Ist der Dienst nicht da, wird direkt heruntergefahren.
// Aufruf: runtime\node.exe starter\kc-feierabend-knopf.js   (Test: --port <n> --ja --ohne-windows)
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), readline = require('readline');
const { spawnSync } = require('child_process');

const args = process.argv.slice(2);
const arg = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const R = path.resolve(__dirname, '..');
const uhr = (iso) => (iso ? new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : '?');

function ports() {
  const liste = [];
  if (arg('--port')) liste.push(Number(arg('--port')));
  if (process.env.KC_SYNC_WEBSERVER_PORT) liste.push(Number(process.env.KC_SYNC_WEBSERVER_PORT));
  for (const ort of ['programm/aktuell', '.']) {
    try { const p = Number(JSON.parse(fs.readFileSync(path.join(R, ort, 'pc-manager', 'kassen-verbindungen.json'), 'utf8')).webserverPort); if (p) liste.push(p); } catch (e) { /* weiter */ }
  }
  liste.push(8090);
  return [...new Set(liste.filter((p) => Number.isInteger(p) && p > 0))];
}
function anfrage(port, aktion, daten) {
  return new Promise((ok, nein) => {
    const post = daten !== undefined;
    const q = http.request({ host: '127.0.0.1', port, path: `/kc-kassen-start/${aktion}`, method: post ? 'POST' : 'GET', timeout: 8000,
      headers: post ? { 'Content-Type': 'application/json', 'X-KC-Aktion': '1' } : {} }, (r) => {
      let t = ''; r.on('data', (c) => (t += c));
      r.on('end', () => { let d = {}; try { d = JSON.parse(t); } catch (e) { /* leer */ } if (r.statusCode >= 300) nein(new Error(d.fehler || `HTTP ${r.statusCode}`)); else ok(d); });
    });
    q.on('timeout', () => q.destroy(new Error('Zeitüberschreitung')));
    q.on('error', nein);
    q.end(post ? JSON.stringify(daten) : undefined);
  });
}
const frage = (text) => new Promise((ok) => { const rl = readline.createInterface({ input: process.stdin, output: process.stdout }); rl.question(text, (a) => { rl.close(); ok(String(a || '').trim()); }); });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
function windowsDirekt() {
  if (args.includes('--ohne-windows') || process.platform !== 'win32') { console.log('[Test] würde jetzt: shutdown /s /t 60'); return; }
  spawnSync('shutdown.exe', ['/s', '/t', '60', '/d', 'p:0:0', '/c', 'KC Feierabend: PC fährt in 1 Minute herunter. Danach Hauptschalter aus.'], { windowsHide: true });
}

(async () => {
  console.log('==============================================');
  console.log('  KC Feierabend – PC sauber herunterfahren');
  console.log('==============================================\n');
  let port = null, st = null;
  for (const p of ports()) { try { st = await anfrage(p, 'feierabend-status'); port = p; break; } catch (e) { /* nächster */ } }
  const ja = args.includes('--ja');

  if (!port) {
    console.log('Der KC-Dienst läuft nicht (schwarzes Fenster zu?). Nichts zu übertragen von hier aus.');
    const a = ja ? '' : await frage('\nPC trotzdem herunterfahren? [Enter = ja, N = nein]: ');
    if (/^n/i.test(a)) return;
    windowsDirekt();
    console.log('\nPC fährt in 1 Minute herunter. Wenn der Monitor schwarz ist: Hauptschalter aus.');
    await pause(args.includes('--ohne-windows') ? 0 : 8000);
    return;
  }

  if (st.plan && st.plan.phase !== 'fehler') {
    console.log(`Herunterfahren läuft bereits (${st.plan.phase === 'wartet' ? 'überträgt noch' : `Abschaltung um ${uhr(st.plan.abschaltungUm)} Uhr`}).`);
    const a = ja ? '' : await frage('\nA + Enter = ABBRECHEN und weiterarbeiten, nur Enter = so lassen: ');
    if (/^a/i.test(a)) { await anfrage(port, 'feierabend-abbrechen', { von: 'desktop' }); console.log('Abgebrochen. Der PC läuft weiter.'); await pause(3000); }
    return;
  }

  const pr = await anfrage(port, 'feierabend-pruefen', {}).catch(() => null);
  if (pr) for (const p of pr.punkte || []) console.log(`  ${p.ok ? '[OK]  ' : '[...] '} ${p.text}`);
  const a = ja ? '' : await frage('\nJetzt herunterfahren? [Enter = ja, N = nein]: ');
  if (/^n/i.test(a)) { console.log('Nichts geändert.'); await pause(2000); return; }

  st = await anfrage(port, 'feierabend-starten', { von: 'desktop' });
  console.log('\nGestartet. Letzte Buchungen werden übertragen (höchstens 2 Minuten) …');
  for (let i = 0; i < 90; i++) {
    if (st.plan && st.plan.phase === 'faehrt_herunter') {
      console.log(`\n>>> PC fährt um ${uhr(st.plan.abschaltungUm)} Uhr herunter.`);
      if (st.plan.allesUebertragen === false) console.log('    (Noch nicht alles nach Hause übertragen – geht nicht verloren, wird morgen nachgereicht.)');
      console.log('>>> Wenn der Monitor schwarz ist: Hauptschalter aus. Schönen Feierabend!');
      console.log('\nAbbrechen: dieses Fenster offen lassen und A + Enter drücken.');
      if (ja) return;
      const b = await frage('');
      if (/^a/i.test(b)) { await anfrage(port, 'feierabend-abbrechen', { von: 'desktop' }).catch(() => spawnSync('shutdown.exe', ['/a'])); console.log('Abgebrochen. Der PC läuft weiter.'); await pause(3000); }
      return;
    }
    if (!st.plan || st.plan.phase === 'fehler') { console.log(`\nFehler: ${(st.plan && st.plan.fehler) || 'abgebrochen'}`); break; }
    await pause(2000);
    st = await anfrage(port, 'feierabend-status').catch(() => st);
  }
  if (!ja) await frage('\nEnter zum Schließen: ');
})().catch(async (e) => { console.error(`Fehler: ${e.message}`); if (!args.includes('--ja')) await frage('\nEnter zum Schließen: '); process.exitCode = 1; });
