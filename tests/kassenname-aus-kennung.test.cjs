/* KC-KASSE-NAME-AUS-KENNUNG (08.12.2026, Wunsch Hansi): „Kassenname aus der Kennung vorbelegen – es darf nix verwechselt werden
   und alle Auswertungen müssen weiterhin stimmen.“
   Befund: Der Kassenname (Kopfzeile, Bon, X-Bericht) stand ab Werk auf jedem Tablet auf „Kasse 1“ – auch auf dem Tablet mit dem
   Zettel KASSE-02. Gezählt wird überall nach der Kennung (registerId), der Name ist nur Anzeige.
   Geprüft in Kasse UND Schulung:
   1) Regel: KASSE-02 + „Kasse 1“ → „Kasse 2“; leer → „Kasse 2“; eigener Name bleibt; passender Name bleibt; fremde Kennung → nichts.
   2) Die Kennung wird nie angefasst (Auswertungen zählen nach registerId).
   3) Im Browser: Tablet mit Zettel KASSE-02 und altem Stand „Kasse 1“ zeigt oben „Kasse 2“, speichert registerId KASSE-02.
   4) Eigener Name „Getränke“ bleibt nach dem Start stehen.
   Aufruf: node tests/kassenname-aus-kennung.test.cjs */
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0]).replace(/^\/Kasse/, '')); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0; const pr = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const read = (x) => fs.readFileSync(path.join(W, x), 'utf8');
const PORT = Number(process.env.P || 8983);

// --- 1) und 2) Regel, direkt aus dem Programmtext beider Kassen
for (const d of ['pos', 'schulung/pos']) {
  const app = read(d + '/app.js');
  const a = app.indexOf('function kcNameAusKennung('), e = app.indexOf('if(kcKassennameAbgleichen())saveMaster();');
  pr(`${d}: Abgleich direkt nach der Kennung vom Kopplungs-Zettel`, a > 0 && e > a && app.indexOf('window.KCSyncConnection.config.registerId!==previousMaster.registerId)saveMaster();') < a);
  pr(`${d}: Abgleich auch beim Speichern der Einstellungen`, /kcKassennameAbgleichen\(\); \/\/ KC-KASSE-NAME-AUS-KENNUNG[^\n]*\n {2}state\.operatorConfirmedForSale/.test(app));
  const code = app.slice(a, e);
  pr(`${d}: Abgleich ändert nie die Kennung`, !/registerId\s*=/.test(code));
  const fall = (registerId, registerName) => { const state = { master: { registerId, registerName } };
    const r = new Function('state', code + '; return kcKassennameAbgleichen();')(state); return [r, state.master.registerName, state.master.registerId]; };
  const faelle = [
    ['KASSE-02', 'Kasse 1', true, 'Kasse 2', 'Werkseinstellung auf dem zweiten Tablet'],
    ['KASSE-03', 'Kasse 2', true, 'Kasse 3', 'Ersatz-Tablet mit Zettel KASSE-03 übernommen'],
    ['KASSE-02', '', true, 'Kasse 2', 'leer'],
    ['KASSE-02', undefined, true, 'Kasse 2', 'fehlt (alter Stand)'],
    ['KASSE-01', 'Kasse 1', false, 'Kasse 1', 'passt schon'],
    ['KASSE-02', 'Kasse 2', false, 'Kasse 2', 'passt schon'],
    ['KASSE-02', 'kasse 02', true, 'Kasse 2', 'Schreibweise „kasse 02“'],
    ['KASSE-02', 'Getränke', false, 'Getränke', 'eigener Name bleibt'],
    ['KASSE-02', 'Kasse Süd', false, 'Kasse Süd', 'eigener Name bleibt'],
    ['KASSETTE', 'Kasse 1', false, 'Kasse 1', 'keine Tablet-Kennung → nichts'],
    ['', 'Kasse 1', false, 'Kasse 1', 'ohne Kennung → nichts'],
  ];
  for (const [id, name, r, soll, wie] of faelle) {
    const [rr, n, i] = fall(id, name);
    pr(`${d}: ${id || '(leer)'} + ${JSON.stringify(name)} → ${JSON.stringify(soll)} (${wie})`, rr === r && n === soll && i === id, JSON.stringify([rr, n, i]));
  }
}
// Auswertungen zählen nach der Kennung, nicht nach dem Namen (Stichproben der Stellen, die gruppieren)
pr('Mini-PC-Verbindung: Kennung vom Zettel vor dem Namen (KASSE-EINE-KENNUNG)', /if \(config\.registerId\) return config\.registerId;/.test(read('pos/kc-sync-connection.js')));
pr('PC-Manager-Auswertung gruppiert nach registerId', /new Map\(sales\(\)\.map\(tx=>\[tx\.registerId,/.test(read('pc-manager/manager-sales-inventory-dashboard.js')));
pr('Stammdaten vom PC-Manager überschreiben Kennung und Name nicht', /NICHT_UEBERNEHMEN = new Set\(\['registerId', 'registerName'/.test(read('pos/kc-sync-master-data.js')));

// --- 3) und 4) im Browser
async function start(b, seite, alt, zettel) {
  const ctx = await b.newContext({ viewport: { width: 1024, height: 768 }, serviceWorkers: 'block' });
  await ctx.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' && new URL(r.request().url()).port === String(PORT) ? r.continue() : r.abort()));
  const p = await ctx.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message));
  await p.addInitScript((alt) => { if (!sessionStorage.getItem('kcTestGesetzt')) { sessionStorage.setItem('kcTestGesetzt', '1'); localStorage.setItem('kc_master_v040', JSON.stringify(alt)); } }, alt);
  await p.goto(`http://127.0.0.1:${PORT}/Kasse/${seite}/index.html${zettel ? `?kcRegisterId=${zettel}` : ''}`); await p.waitForTimeout(3500);
  const r = await p.evaluate(() => ({ kopf: document.getElementById('registerName')?.textContent?.trim(), gespeichert: JSON.parse(localStorage.getItem('kc_master_v040') || '{}') }));
  await ctx.close(); return { ...r, js };
}
(async () => {
  await new Promise((r) => s.listen(PORT, r)); const b = await pw.chromium.launch();
  try {
    for (const seite of ['pos', 'schulung/pos']) {
      const a = await start(b, seite, { registerId: 'KASSE-01', registerName: 'Kasse 1', pinLockEnabled: false }, 'KASSE-02');
      pr(`${seite}: Zettel KASSE-02, alter Name „Kasse 1“ → Kopfzeile „Kasse 2“`, a.kopf === 'Kasse 2', a.kopf);
      // r186 (KC-UEBUNG-SCHREIBT-NICHT-ECHT): Die Schulungskasse benutzt ihre Kennung, ändert aber die gemeinsam gespeicherte der echten Kasse nicht.
      const soll = seite === 'pos' ? ['KASSE-02', 'Kasse 2'] : ['KASSE-01', 'Kasse 1'];
      pr(`${seite}: gespeichert ist ${soll.join(' / ')}`, a.gespeichert.registerId === soll[0] && a.gespeichert.registerName === soll[1], JSON.stringify([a.gespeichert.registerId, a.gespeichert.registerName]));
      const c = await start(b, seite, { registerId: 'KASSE-02', registerName: 'Getränke', pinLockEnabled: false }, 'KASSE-02');
      pr(`${seite}: eigener Name „Getränke“ bleibt`, c.kopf === 'Getränke' && c.gespeichert.registerName === 'Getränke' && c.gespeichert.registerId === 'KASSE-02', c.kopf);
      const k = await start(b, seite, { registerId: 'KASSE-01', registerName: 'Kasse 1', pinLockEnabled: false }, null);
      pr(`${seite}: KASSE-01 ohne Zettel-Wechsel bleibt „Kasse 1“`, k.kopf === 'Kasse 1' && k.gespeichert.registerId === 'KASSE-01', k.kopf);
      const fehler = [...a.js, ...c.js, ...k.js].filter((m) => /kcNameAusKennung|kcKassennameAbgleichen/.test(m));
      pr(`${seite}: keine Skriptfehler aus dem Abgleich`, !fehler.length, fehler.join(' | '));
    }
  } finally { await b.close(); s.close(); }
  console.log(f ? `\n${f} FEHLER` : '\nAlle Prüfungen bestanden'); process.exit(f ? 1 : 0);
})();
