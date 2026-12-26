/* r157 (22.12.2026) – Korrektur M18 aus PRUEFUNG_FUENF.md. Aufruf: node tests/pruefung-fuenf-schulung-schreibsperre.test.cjs
 * Der Schulungs-Manager schreibt nichts mehr in die Vereinsdatenbank (Supabase/REST-Server): Eine Sperre an einer Stelle
 * (kc-schulung-schreibsperre.js, erstes Skript) lehnt schreibende Aufrufe an fremde https-Adressen ehrlich ab (403), außer
 * Anmeldung und lesenden Funktionen. Lesen bleibt. Aufträge an den Manager-Dienst sind seit r187 ebenfalls gesperrt. Titel und Kopf zeigen „SCHULUNG“.
 * Der echte PC-Manager bleibt unverändert. Netz zur Datenbank wird abgefangen – es geht nichts hinaus. */
'use strict';
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const W = path.resolve(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
let ok = 0, rot = 0; const pr = (n, b, z = '') => { b ? ok++ : rot++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '   [' + z + ']' : ''}`); };
const lies = (f) => fs.readFileSync(path.join(W, f), 'utf8');

console.log('— Quelltext und Einbindung —');
const h = lies('schulung/pc-manager/index.html'), echt = lies('pc-manager/index.html');
const ersteSkript = (x) => (/<script\b[^>]*src="([^"]+)"/.exec(x) || [])[1];
pr('Schulung: Sperre ist das erste Skript', ersteSkript(h) === 'kc-schulung-schreibsperre.js?build=1.1.0', ersteSkript(h));
pr('Schulung: Titel beginnt mit SCHULUNG', /<title>SCHULUNG · /.test(h));
pr('Echter PC-Manager: keine Sperre, Titel unverändert', !fs.existsSync(path.join(W, 'pc-manager/kc-schulung-schreibsperre.js')) && !echt.includes('kc-schulung-schreibsperre') && echt.includes('<title>KC MarktKasse · PC-Manager</title>'));
pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-fuenf-schulung-schreibsperre.test.cjs'));

(async () => {
  const web = http.createServer((q, r) => { const f = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end('x'); } r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
  await new Promise((r) => web.listen(8796, '127.0.0.1', r));
  const b = await chromium.launch();
  try {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    const draussen = [];
    // Alles nach draußen (https) abfangen und mitschreiben – es verlässt den Rechner nichts.
    await ctx.route(/^https:\/\//, (route) => { const q = route.request(); draussen.push(`${q.method()} ${new URL(q.url()).pathname}`); route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }); });
    const pg = await ctx.newPage();
    const js = []; pg.on('pageerror', (e) => js.push(e.message));
    await pg.goto('http://127.0.0.1:8796/schulung/pc-manager/index.html'); await pg.waitForTimeout(8000);
    const vorher = draussen.filter((x) => !x.startsWith('GET ') && !x.startsWith('HEAD ') && !/^POST \/auth\/v1\//.test(x) && !/^POST \/rest\/v1\/rpc\/(kc_pcm_tabellen|kc_zeiterfassung_zugaenge|kc_core_dashboard_data|kc_core_takte|kc_core_person_aenderungen_offen|kc_manager_inventory_recent|kc_manager_system_version|kc_manager_article_supplier_link)$/.test(x));
    pr('Beim Start geht kein schreibender Aufruf hinaus', vorher.length === 0, vorher.slice(0, 3).join(' | '));
    const r = await pg.evaluate(async () => {
      const SB = 'https://beispiel.supabase.co';
      const st = async (url, opt) => { const a = await fetch(url, opt); return { s: a.status, j: await a.json().catch(() => null) }; };
      const o = {};
      o.titel = document.title; o.marke = (document.getElementById('kcSchulungMarke') || {}).textContent || '';
      o.tabelleSchreiben = await st(SB + '/rest/v1/kc_manager_serving_materials?on_conflict=material_id', { method: 'POST', body: '[]', headers: { 'Content-Type': 'application/json' } });
      o.tabelleLoeschen = await st(SB + '/rest/v1/kc_manager_recipe_serving_materials?org_id=eq.x', { method: 'DELETE' });
      o.patch = await st(new Request(SB + '/rest/v1/kc_manager_state_sections?id=eq.1', { method: 'PATCH', body: '{}' }));
      o.rpcSchreiben = await st(SB + '/rest/v1/rpc/kc_manager_save_recipe', { method: 'POST', body: '{}' });
      o.rpcUnbekannt = await st(SB + '/rest/v1/rpc/kc_irgendwas_neues', { method: 'POST', body: '{}' });
      o.funktion = await st(SB + '/functions/v1/kicc-program-heartbeat', { method: 'POST', body: '{}' });
      o.restServer = await st('https://server.example/api/sync/push', { method: 'POST', body: '{}' });
      o.lesen = await st(SB + '/rest/v1/kc_manager_recipes?select=*');
      o.anmelden = await st(SB + '/auth/v1/token?grant_type=password', { method: 'POST', body: '{}' });
      o.rpcLesen = await st(SB + '/rest/v1/rpc/kc_pcm_tabellen', { method: 'POST', body: '{}' });
      o.dienst = window.KCSchulungSchreibsperre.pruefe('http://127.0.0.1:47392/remote-command/queue', { method: 'POST' });
      o.selbst = window.KCSchulungSchreibsperre.pruefe(location.origin + '/x', { method: 'POST' });
      o.liste = window.KCSchulungSchreibsperre.gesperrt().length;
      await new Promise((res) => setTimeout(res, 300));
      o.meldung = /Schulung: .*NICHT in die Vereinsdatenbank geschrieben/.test((document.getElementById('kcSchulungSperreHinweis') || {}).textContent || '') && !document.getElementById('kcSchulungSperreHinweis').hidden;
      return o;
    });
    pr('Titel und Kopf zeigen SCHULUNG', /^SCHULUNG · /.test(r.titel) && /SCHULUNG/.test(r.marke), `${r.titel} / ${r.marke}`);
    const gesperrt = (x) => x && x.s === 403 && x.j && x.j.code === 'KC_SCHULUNG_SCHREIBSPERRE';
    pr('Tabelle schreiben (Ausschankmaterial): gesperrt, ehrlich 403', gesperrt(r.tabelleSchreiben), JSON.stringify(r.tabelleSchreiben));
    pr('Tabelle löschen: gesperrt', gesperrt(r.tabelleLoeschen));
    pr('Arbeitsstand ändern (Request-Objekt, PATCH): gesperrt', gesperrt(r.patch));
    pr('Schreibende Funktion (Rezept speichern): gesperrt', gesperrt(r.rpcSchreiben));
    pr('Unbekannte Funktion gilt als schreibend: gesperrt', gesperrt(r.rpcUnbekannt));
    pr('Edge-Funktion: gesperrt', gesperrt(r.funktion));
    pr('Fremder REST-Server (sync/push): gesperrt', gesperrt(r.restServer));
    pr('Lesen bleibt möglich', r.lesen.s === 200);
    pr('Anmeldung bleibt möglich', r.anmelden.s === 200);
    pr('Lesende Funktion (kc_pcm_tabellen) bleibt möglich', r.rpcLesen.s === 200);
    pr('Auftrag an den Manager-Dienst gesperrt (r187), Seite selbst unberührt', !!r.dienst && r.dienst.ziel === 'dienst' && r.selbst === null, JSON.stringify(r.dienst));
    pr('Gesperrte Aufrufe kamen nie im Netz an', !draussen.some((x) => /kc_manager_serving_materials|kc_manager_recipe_serving|kc_manager_state_sections|kc_manager_save_recipe|kc_irgendwas_neues|kicc-program-heartbeat|sync\/push/.test(x)), draussen.filter((x) => !x.startsWith('GET')).slice(0, 4).join(' | '));
    pr('Sichtbarer Hinweis auf der Seite, Liste der Sperren geführt', r.meldung === true && r.liste >= 7, `${r.meldung} / ${r.liste}`);
    pr('keine Skriptfehler', js.length === 0, js.slice(0, 2).join(' | '));
    // Gegenseite: echter PC-Manager sperrt nicht
    const pg2 = await ctx.newPage();
    await pg2.goto('http://127.0.0.1:8796/pc-manager/index.html'); await pg2.waitForTimeout(5000);
    const e2 = await pg2.evaluate(async () => ({ sperre: !!window.KCSchulungSchreibsperre, titel: document.title }));
    pr('Echter PC-Manager: keine Sperre geladen, Titel ohne SCHULUNG', e2.sperre === false && !/SCHULUNG/.test(e2.titel), JSON.stringify(e2));
  } finally { await b.close(); web.close(); }
  console.log(`\n${ok}/${ok + rot} bestanden${rot ? `, ${rot} FEHLER` : ''}`);
  process.exit(rot ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
