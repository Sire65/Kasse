/* r186 – Korrektur aus der sechzehnten Prüfung, PC-Manager. Aufruf: node tests/pruefung-sechzehn-manager.test.cjs
   KC-SCHULUNGS-MANAGER-EIGENE-ABLAGE: Üben im Schulungs-PC-Manager (Öffnen mit Vorführdaten, Preis, Einstellungen, Sicherung einspielen, Speicher leeren)
   ändert den echten PC-Manager nicht; Geübtes bleibt im Fenster bis zu dessen Ende erhalten. */
'use strict';
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z !== '' ? '  [' + z + ']' : ''}`); if (!b) f++; };
setTimeout(() => { console.log('FEHLER  Zeitlimit (8 min) überschritten'); process.exit(1); }, 8 * 60 * 1000).unref();
const lies = (d) => fs.readFileSync(path.join(W, d), 'utf8'), T = JSON.stringify;
const TYP = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };

(async () => {
  const seite = lies('schulung/pc-manager/index.html'), skripte = [...seite.matchAll(/<script[^>]*src="([^"?]+)/g)].map((x) => x[1]);
  pr('Schulungs-PC-Manager lädt die eigene Ablage vor allen Modulen (nur die Schreibsperre davor)', skripte[1] === 'kc-schulung-eigene-ablage.js', skripte.slice(0, 3).join());
  pr('Echter PC-Manager hat keine eigene Ablage', !lies('pc-manager/index.html').includes('kc-schulung-eigene-ablage') && !fs.existsSync(path.join(W, 'pc-manager/kc-schulung-eigene-ablage.js')));
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-sechzehn-manager.test.cjs'));

  const server = http.createServer((q, r) => { const d = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(d, (e, x) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYP[path.extname(d)] || 'application/octet-stream' }); return r.end(x); }); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const B = `http://127.0.0.1:${server.address().port}/`;
  const b = await chromium.launch();
  try {
    const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, acceptDownloads: true }), js = [];
    await ctx.route('**/*', (q) => (q.request().url().startsWith(B) ? q.continue() : q.abort())); await ctx.routeWebSocket(/.*/, (ws) => ws.close());
    const bereit = async (p) => { await p.waitForFunction(() => typeof articles !== 'undefined' && articles.length > 0 && typeof saveAll === 'function' && !!window.KCManagerMessages, null, { timeout: 60000 }); await p.waitForTimeout(2500); await p.evaluate(() => { try { managerUnlocked = true; } catch (e) { /* */ } document.querySelectorAll('dialog[open]').forEach((x) => { try { x.close(); } catch (e) { /* */ } }); }); };
    const auf = async (d) => { const p = await ctx.newPage(); p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (x) => x.accept().catch(() => {})); await p.goto(`${B}${d}/index.html`); await bereit(p); return p; };
    const stand = () => ({ preis: articles.find((a) => a.id === 'grot')?.price, verein: settings.clubName, kopf: receipt.head1, abschluesse: closings.length, verkaeufe: sales.length, gesperrt: !!window.KCManagerFenster?.gesperrt?.() });
    const speicher = () => JSON.stringify(Object.keys(localStorage).filter((k) => k !== 'kc_manager_fenster_v1' && !/^fs3\.|datenfluss|supabase/.test(k)).sort().map((k) => [k, localStorage.getItem(k)]));

    const e = await auf('pc-manager');
    await e.evaluate(() => { articles.find((a) => a.id === 'grot').price = 3.7; articles.find((a) => a.id === 'grot').basePrice = 3.7; settings.clubName = 'Echter Verein'; closings.push({ id: 'ECHT-1', registerId: 'KASSE-01', createdAt: new Date().toISOString() }); saveAll(); });
    const s0 = await e.evaluate(speicher), v0 = await e.evaluate(stand);

    // 1. Beide offen: Einstellen üben
    const s = await auf('schulung/pc-manager'); const start = await s.evaluate(stand);
    pr('Übung beginnt mit Artikeln und Angaben des echten PC-Managers, dazu die Vorführdaten', start.preis === 3.7 && start.verein === 'Echter Verein' && start.abschluesse > 1 && start.verkaeufe > 1000, T(start));
    pr('Öffnen allein (lädt Vorführdaten) ändert Verkäufe und Abschlüsse des echten PC-Managers nicht', await e.evaluate(speicher) === s0 && v0.abschluesse === 1 && v0.verkaeufe === 0, T(v0));
    const ge = await s.evaluate(() => { const a = articles.find((x) => x.id === 'grot'); a.price = 1; a.basePrice = 1; settings.clubName = 'Übungsverein'; closings.length = 0; receipt.head1 = 'Übungskopf'; localStorage.setItem('kc_packages_v100', '[]'); return saveAll(); });
    await s.waitForTimeout(500);
    pr('Geübtes wird gespeichert, der Speicher des echten PC-Managers bleibt Zeichen für Zeichen gleich', ge === true && await e.evaluate(speicher) === s0);
    pr('Der offene echte PC-Manager wird durch die Übung nicht angehalten', (await e.evaluate(stand)).gesperrt === false);
    await e.evaluate(() => { settings.clubName = 'Echter Verein 2'; saveAll(); }); await s.waitForTimeout(500);
    pr('Speichert der echte PC-Manager, läuft die Übung weiter und behält ihren Stand', T(await s.evaluate(stand)) === T({ preis: 1, verein: 'Übungsverein', kopf: 'Übungskopf', abschluesse: 0, verkaeufe: start.verkaeufe, gesperrt: false }), T(await s.evaluate(stand)));
    await s.reload(); await bereit(s); const neu = await s.evaluate(stand);
    pr('Geübtes übersteht das Neuladen der Übung', neu.preis === 1 && neu.verein === 'Übungsverein' && neu.abschluesse === 0, T(neu));

    // 2. Sicherung einspielen üben
    const s1 = await e.evaluate(speicher);
    const datei = await s.evaluate(async () => { const o = fullBackupObject(); o.settings = { ...o.settings, clubName: 'Aus Sicherung' }; o.checksum = await sha256Hex(JSON.stringify(o)); return JSON.stringify(o); });
    await s.setInputFiles('#restoreFile', { name: 'x.kcfullbackup', mimeType: 'application/json', buffer: Buffer.from(datei) });
    const laden = s.waitForEvent('load', { timeout: 30000 }).then(() => true, () => false); await s.evaluate(() => { document.getElementById('restoreBackup').onclick(); });
    const neuGeladen = await laden; await bereit(s); const w = await s.evaluate(stand);
    pr('Geübte Wiederherstellung wirkt in der Übung', neuGeladen && w.verein === 'Aus Sicherung', T([neuGeladen, w]));
    pr('… und ändert den echten PC-Manager nicht', await e.evaluate(speicher) === s1);

    // 3. Verhalten der Ablage selbst
    const a = await s.evaluate(() => { const o = {}; localStorage.setItem('kcm_x', '1'); o.neu = [localStorage.getItem('kcm_x'), Object.keys(localStorage).includes('kcm_x'), localStorage.kcm_x, 'kcm_x' in localStorage];
      localStorage.removeItem('kcm_x'); o.weg = [localStorage.getItem('kcm_x'), Object.keys(localStorage).includes('kcm_x')]; const k = []; for (let i = 0; i < localStorage.length; i++) k.push(localStorage.key(i)); o.gleich = k.sort().join() === Object.keys(localStorage).sort().join() && localStorage.key(k.length) === null;
      localStorage.clear(); o.leer = localStorage.getItem('kcm_articles') === null && !Object.keys(localStorage).some((x) => x.startsWith('kcm_')); return o; });
    pr('Lesen, Löschen, Aufzählen und Leeren arbeiten wie gewohnt', T(a) === T({ neu: ['1', true, '1', true], weg: [null, false], gleich: true, leer: true }), T(a));
    pr('Auch Leeren in der Übung lässt den echten PC-Manager unberührt', await e.evaluate(speicher) === s1);
    await e.close(); const e2 = await auf('pc-manager'), v2 = await e2.evaluate(stand);
    pr('Echter PC-Manager nach Neustart: Preis, Angaben und Abschluss wie vorher', v2.preis === v0.preis && v2.verein === 'Echter Verein 2' && v2.kopf === v0.kopf && v2.abschluesse === 1 && v2.verkaeufe === 0, T(v2));

    // 4. Neues Übungsfenster beginnt wieder mit dem echten Stand
    await s.close(); const s3 = await auf('schulung/pc-manager'), frisch = await s3.evaluate(stand);
    pr('Neues Übungsfenster beginnt wieder mit dem echten Stand', frisch.preis === 3.7 && frisch.verein === 'Echter Verein 2' && frisch.abschluesse > 1, T(frisch));
    pr('keine Skriptfehler', js.length === 0, js.slice(0, 2).join(' | '));
  } finally { await b.close(); server.close(); }
  console.log(`\n${n - f}/${n} bestanden`); process.exit(f ? 1 : 0);
})().catch((e) => { console.log('FEHLER  Testlauf abgebrochen', e); process.exit(1); });
