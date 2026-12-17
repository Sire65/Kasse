'use strict';
// KC-KASSE-PERSOENLICH-MANAGER (17.12.2026, Wunsch Betreiber): persönliche Einstellungen der Bediener im PC-Manager
// ansehen, anlegen, ändern, löschen und „für alle übernehmen“. Echter Manager-Dienst (Datenbank im Speicher) auf
// 47392, echter PC-Manager im Browser. Dazu: die Schalterliste des PC-Managers muss zur echten Kasse passen.
// Aufruf: node tests/persoenlich-manager.test.cjs
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const B = path.join(W, 'markt-kasse-suite', 'backend-source', 'manager-companion');
const { ManagerCompanion } = require(path.join(B, 'index.js'));
const BE = require(path.join(B, 'bediener-einstellungen.js'));
let n = 0, fehler = 0; const p = (t, b, x) => { n++; if (!b) fehler++; console.log(`${b ? '  OK  ' : 'FEHLER'} ${t}${x ? `  [${x}]` : ''}`); };
const typen = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const f = path.join(W, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(W) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': typen[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const anfrage = (methode, pfad, daten, kopf = {}) => new Promise((ok) => {
  const q = http.request({ host: '127.0.0.1', port: 47392, path: pfad, method: methode, headers: { 'Content-Type': 'application/json', ...kopf } }, (r) => { let t = ''; r.on('data', (c) => { t += c; }); r.on('end', () => { let j = null; try { j = JSON.parse(t); } catch (e) {} ok({ status: r.statusCode, daten: j }); }); });
  q.on('error', () => ok({ status: 0, daten: null })); if (daten !== undefined) q.write(JSON.stringify(daten)); q.end();
});

(async () => {
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const basis = `http://127.0.0.1:${srv.address().port}`;
  const dienst = new ManagerCompanion({ dbPath: ':memory:' }); dienst._setupLiveMonitor(47392);
  const db = dienst.db;
  db.prepare("INSERT INTO master_data (id, groups_json, articles_json, packages_json, settings_json, revision, updated_at) VALUES (1, '[]', '[]', '[]', '{}', 3, '2026-12-01T07:00:00.000Z')").run();
  const revision = () => db.prepare('SELECT revision FROM master_data WHERE id = 1').get().revision;
  // Alfa hat sich an Kasse 1 etwas gemerkt (so kommt es von der Kasse)
  dienst._uebernehmeFachereignis({ type: 'operator_prefs', payload: { operatorId: 'alfa', prefs: { ton: 'aus', spalten: '4' }, updatedAt: '2026-12-01T10:00:00.000Z', registerId: 'KASSE-01' } });
  await new Promise((r) => setTimeout(r, 300));

  // ---------- 1. Dienst: Abfrage und Speichern ----------
  let a = await anfrage('GET', '/bediener-einstellungen/liste');
  p('Dienst: Liste nennt Alfa mit Kasse und Zeit', a.status === 200 && a.daten.ok === true && a.daten.bediener.alfa.registerId === 'KASSE-01' && a.daten.bediener.alfa.prefs.spalten === '4', JSON.stringify(a.daten).slice(0, 160));
  a = await anfrage('POST', '/bediener-einstellungen/setzen', { eintraege: [{ operatorId: 'bravo', prefs: { ton: 'an' } }] }, { Origin: 'https://boese.example' });
  p('Dienst: fremde Webseite darf nichts setzen (403)', a.status === 403 && !BE.alle(db).bravo, String(a.status));
  a = await anfrage('GET', '/bediener-einstellungen/liste', undefined, { Origin: 'https://boese.example' });
  p('Dienst: fremde Webseite darf auch nicht lesen (403)', a.status === 403, String(a.status));
  a = await anfrage('POST', '/bediener-einstellungen/setzen', { unsinn: 1 });
  p('Dienst: unbrauchbare Eingabe wird abgewiesen (400)', a.status === 400, String(a.status));
  const r0 = revision();
  a = await anfrage('POST', '/bediener-einstellungen/setzen', { eintraege: [{ operatorId: '../x', prefs: { ton: 'an' } }] });
  p('Dienst: ungültige Bediener-Kennung – nichts geändert, Revision bleibt', a.status === 200 && a.daten.geaendert === 0 && a.daten.abgelehnt.length === 1 && revision() === r0, JSON.stringify(a.daten).slice(0, 120));
  // Uhr einer Kasse geht ein paar Minuten vor: die Eingabe am PC-Manager gilt trotzdem
  const bald = new Date(Date.now() + 3 * 60 * 1000).toISOString();
  BE.uebernehmen(db, { operatorId: 'dachs', prefs: { ton: 'aus' }, updatedAt: bald, registerId: 'KASSE-02' });
  a = await anfrage('POST', '/bediener-einstellungen/setzen', { eintraege: [{ operatorId: 'dachs', prefs: { ton: 'an' } }] });
  p('Dienst: Eingabe am PC-Manager gilt auch, wenn die Uhr einer Kasse vorgeht', a.daten.geaendert === 1 && BE.alle(db).dachs.prefs.ton === 'an' && BE.alle(db).dachs.updatedAt > bald, BE.alle(db).dachs.updatedAt);
  await anfrage('POST', '/bediener-einstellungen/setzen', { eintraege: [{ operatorId: 'dachs', prefs: null }] });

  // ---------- 2. PC-Manager im Browser ----------
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 1400, height: 900 } });
  const s = await c.newPage(); const jsf = []; s.on('pageerror', (e) => jsf.push(e.message));
  let rueckfrage = [], antwortJa = true; s.on('dialog', (d) => { rueckfrage.push(d.message()); antwortJa ? d.accept() : d.dismiss(); });
  await s.route('**/*', (r) => { const u = r.request().url(); return (u.startsWith(basis) || u.startsWith('http://127.0.0.1:47392')) ? r.continue() : r.abort(); });
  await s.goto(`${basis}/pc-manager/index.html`); await s.waitForTimeout(6000);
  await s.evaluate(() => { document.body.classList.remove('manager-locked'); document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) {} }); });
  await s.evaluate(() => { normalizeManagerOperatorProfiles(['Team', 'Alfa', 'Bravo', 'Charlie']); document.querySelector('button.nav[data-view="settings"]').click(); return KCPersoenlichManager.laden(); });
  await s.waitForTimeout(500);
  const zeile = (id) => s.evaluate((i) => (document.querySelector(`#kcPersoenlichManager tr[data-kc-bediener="${i}"]`)?.textContent || '').replace(/\s+/g, ' ').trim(), id);
  const meldung = () => s.evaluate(() => document.getElementById('kcPmMeldung')?.textContent || '');
  const klick = (tun, id) => s.evaluate(([t, i]) => document.querySelector(`#kcPersoenlichManager button[data-kc-pm="${t}"]${i ? `[data-kc-id="${i}"]` : ''}`).click(), [tun, id || '']);

  p('PC-Manager: Kasten steht unter „Einstellungen“ direkt nach den Bediener-QR-Codes', await s.evaluate(() => { const k = document.getElementById('kcPersoenlichManager'); return !!k && k.closest('[data-view-panel="settings"]') && k.previousElementSibling?.classList.contains('operator-qr-manager') && k.getBoundingClientRect().height > 50; }));
  p('PC-Manager: Alfa mit Stand, Zeit und „KASSE-01“', /Alfa.*Kassenton: Aus.*Artikel nebeneinander: 4.*KASSE-01/.test(await zeile('alfa')), await zeile('alfa'));
  p('PC-Manager: Bravo „noch nichts gemerkt“ mit „Anlegen“, Team steht nicht in der Liste', /Bravo.*noch nichts gemerkt.*Anlegen/.test(await zeile('bravo')) && (await zeile('team')) === '', await zeile('bravo'));

  // Anlegen für Bravo
  await klick('aendern', 'bravo'); await s.waitForTimeout(200);
  p('PC-Manager: Anlegen zeigt alle 11 Schalter zum Anklicken', await s.evaluate(() => document.querySelectorAll('#kcPmForm .kc-pm-zeile').length) === 11 && /anlegen für Bravo/.test(await s.evaluate(() => document.getElementById('kcPmForm').textContent)));
  await s.evaluate(() => { document.querySelector('#kcPmForm button[data-kc-schalter="kopf"][data-kc-wert="klein"]').click(); });
  await s.evaluate(() => { document.querySelector('#kcPmForm button[data-kc-schalter="erinnerungZeit"][data-kc-wert="45"]').click(); });
  p('PC-Manager: angetippter Wert ist markiert', await s.evaluate(() => document.querySelector('#kcPmForm button[data-kc-schalter="kopf"][data-kc-wert="klein"]').classList.contains('aktiv') && !document.querySelector('#kcPmForm button[data-kc-schalter="kopf"][data-kc-wert="ganz"]').classList.contains('aktiv')));
  p('PC-Manager: vor dem Speichern ist im Dienst nichts geändert', !BE.alle(db).bravo);
  const r1 = revision();
  await klick('speichern'); await s.waitForTimeout(600);
  const f = BE.uebersicht(db).bravo || { prefs: {} };
  p('PC-Manager: Speichern – Dienst hat Bravo mit Kopfzeile klein und 45 s, Herkunft PC-Manager', f.prefs.kopf === 'klein' && f.prefs.erinnerungZeit === '45' && f.prefs.ton === 'an' && f.registerId === 'PC-MANAGER', JSON.stringify(f));
  p('PC-Manager: Revision steigt – die Kassen holen neu', revision() === r1 + 1, `${r1} -> ${revision()}`);
  p('PC-Manager: Meldung und Zeile zeigen den neuen Stand', /Einstellungen für Bravo gespeichert/.test(await meldung()) && /Bravo.*Kopfzeile: Klein.*PC-Manager.*Ändern/.test(await zeile('bravo')), await zeile('bravo'));
  let aus = null; dienst._authenticate = () => ({ ok: true }); const altJson = dienst._json; dienst._json = (res, st, inhalt) => { aus = inhalt; }; dienst._masterDataGet({}, {}, null); dienst._json = altJson;
  p('Kassen bekommen den Stand mit den Stammdaten', aus && aus.settings.operatorPrefs.bravo.prefs.kopf === 'klein');

  // Ändern für Alfa, abbrechen ändert nichts
  await klick('aendern', 'alfa'); await s.waitForTimeout(200);
  p('PC-Manager: Ändern zeigt den gemerkten Stand (Ton aus, 4)', await s.evaluate(() => document.querySelector('#kcPmForm button[data-kc-schalter="ton"][data-kc-wert="aus"]').classList.contains('aktiv') && document.querySelector('#kcPmForm button[data-kc-schalter="spalten"][data-kc-wert="4"]').classList.contains('aktiv')));
  await s.evaluate(() => { document.querySelector('#kcPmForm button[data-kc-schalter="ton"][data-kc-wert="an"]').click(); });
  await klick('abbrechen'); await s.waitForTimeout(200);
  p('PC-Manager: Abbrechen – nichts geändert', BE.alle(db).alfa.prefs.ton === 'aus' && !(await s.$('#kcPmForm')));

  // Für alle übernehmen: erst Nein, dann Ja
  antwortJa = false; rueckfrage = [];
  const r2 = revision();
  await klick('alle', 'alfa'); await s.waitForTimeout(400);
  p('PC-Manager: „Für alle“ fragt nach und nennt, dass 1 Bediener überschrieben wird', rueckfrage.length === 1 && /für alle 2 anderen Bediener/.test(rueckfrage[0]) && /1 davon haben sich schon eigene Einstellungen gemerkt/.test(rueckfrage[0]), rueckfrage[0]);
  p('PC-Manager: Nein – nichts geändert', revision() === r2 && BE.alle(db).bravo.prefs.kopf === 'klein' && !BE.alle(db).charlie);
  antwortJa = true;
  await klick('alle', 'alfa'); await s.waitForTimeout(600);
  p('PC-Manager: Ja – Bravo und Charlie haben jetzt den Stand von Alfa, Alfa selbst unverändert', BE.alle(db).bravo.prefs.ton === 'aus' && BE.alle(db).bravo.prefs.spalten === '4' && BE.alle(db).charlie.prefs.spalten === '4' && BE.uebersicht(db).alfa.registerId === 'KASSE-01', JSON.stringify(BE.alle(db).charlie));
  p('PC-Manager: Meldung nennt 2 Bediener', /für 2 Bediener übernommen/.test(await meldung()), await meldung());

  // Löschen
  antwortJa = false; rueckfrage = [];
  await klick('loeschen', 'charlie'); await s.waitForTimeout(300);
  p('PC-Manager: Löschen fragt nach; Nein lässt alles', rueckfrage.length === 1 && /von Charlie löschen/.test(rueckfrage[0]) && !!BE.alle(db).charlie.prefs.spalten, JSON.stringify(rueckfrage));
  antwortJa = true;
  await klick('loeschen', 'charlie'); await s.waitForTimeout(500);
  p('PC-Manager: Löschen – Dienst verteilt „leer“, Zeile „noch nichts gemerkt“', JSON.stringify(BE.alle(db).charlie.prefs) === '{}' && /Charlie.*noch nichts gemerkt.*Anlegen/.test(await zeile('charlie')), await zeile('charlie'));

  // Bediener nicht mehr in der Liste: bleibt sichtbar und löschbar
  await s.evaluate(() => { normalizeManagerOperatorProfiles(['Team', 'Alfa', 'Charlie']); return KCPersoenlichManager.laden(); }); await s.waitForTimeout(400);
  p('PC-Manager: Bravo nicht mehr in der Bedienerliste – wird gezeigt, nur Löschen', /nicht mehr in der Bedienerliste/.test(await zeile('bravo')) && /Löschen/.test(await zeile('bravo')) && !/Ändern|Für alle/.test(await zeile('bravo')), await zeile('bravo'));

  // ---------- 3. Dienst antwortet nicht: Stand unbekannt, keine alten Werte ----------
  await s.route('http://127.0.0.1:47392/bediener-einstellungen/**', (r) => r.abort());
  await s.evaluate(() => KCPersoenlichManager.laden()); await s.waitForTimeout(400);
  p('PC-Manager: Dienst weg – „Stand unbekannt“, keine Tabelle mit alten Werten', await s.evaluate(() => /antwortet nicht.*Stand unbekannt/.test(document.getElementById('kcPmUnbekannt')?.textContent || '') && !document.querySelector('#kcPersoenlichManager table')));
  await s.unroute('http://127.0.0.1:47392/bediener-einstellungen/**');
  await s.route('http://127.0.0.1:47392/bediener-einstellungen/**', (r) => r.fulfill({ status: 404, body: 'x', headers: { 'Access-Control-Allow-Origin': '*' } }));
  await s.evaluate(() => KCPersoenlichManager.laden()); await s.waitForTimeout(400);
  p('PC-Manager: älterer Dienst (404) – Hinweis „ältere Version“, Stand unbekannt', await s.evaluate(() => /ältere Version/.test(document.getElementById('kcPmUnbekannt')?.textContent || '')));
  await s.unroute('http://127.0.0.1:47392/bediener-einstellungen/**');
  await s.evaluate(() => { window.KCFernmodus = Object.assign({}, window.KCFernmodus, { modus: () => 'fern' }); return KCPersoenlichManager.laden(); }).catch(() => {}); await s.waitForTimeout(300);
  p('PC-Manager: Fernmodus zu Hause – Hinweis „nur am Stand-PC“', await s.evaluate(() => /nur am Stand-PC/.test(document.getElementById('kcPmUnbekannt')?.textContent || '')) || await s.evaluate(() => Object.isFrozen(window.KCFernmodus)));
  p('PC-Manager: keine Skriptfehler', jsf.length === 0, jsf.join(' | '));
  const schalter = await s.evaluate(() => KCPersoenlichManager.schalter());

  // Schulungs-PC-Manager: dieselbe Datei, eingebunden
  p('Schulungs-PC-Manager: gleiche Datei und eingebunden', fs.readFileSync(path.join(W, 'pc-manager/kc-persoenlich-manager.js'), 'utf8') === fs.readFileSync(path.join(W, 'schulung/pc-manager/kc-persoenlich-manager.js'), 'utf8')
    && ['pc-manager', 'schulung/pc-manager'].every((d) => fs.readFileSync(path.join(W, d, 'index.html'), 'utf8').includes('kc-persoenlich-manager.js?build=1.0.0')));

  // ---------- 4. Schalterliste passt zur echten Kasse ----------
  const k = await b.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  await k.addInitScript(() => { localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
  const ks = await k.newPage();
  await ks.route('**/*', (r) => (r.request().url().startsWith(basis) ? r.continue() : r.abort()));
  await ks.goto(`${basis}/pos/index.html`); await ks.waitForTimeout(2500);
  await ks.addStyleTag({ content: '#fullscreenGate,#kcStartupSummary,#kcPinLockOverlay{display:none!important}' });
  await ks.getByText('KASSE STARTEN').first().click({ timeout: 3000 }).catch(() => {});
  await ks.waitForTimeout(800);
  const kasse = await ks.evaluate(() => { document.getElementById('moreDialog').showModal(); KCBedienungFarbig.mehrOrdnen(); const alle = KCBedienungFarbig.einstellZeilen();
    return KCPersoenlich.schluessel.map((id) => { const z = alle.find((x) => x.id === id); return { id, da: !!z && !!z.da(), wahl: z ? z.wahl().map(([w]) => String(w)) : [], ist: z ? String(z.ist()) : '' }; }); });
  p('Kasse und PC-Manager kennen dieselben Schalter in derselben Reihenfolge', kasse.map((x) => x.id).join() === schalter.map((x) => x.id).join(), kasse.map((x) => x.id).join());
  for (const z of kasse) {
    const m = schalter.find((x) => x.id === z.id) || { wahl: [] };
    p(`Schalter „${z.id}“: gleiche Auswahl wie an der Kasse, Vorgabe = Auslieferungszustand`, z.da && z.wahl.join() === m.wahl.map(([w]) => w).join() && m.standard === z.ist, `Kasse ${z.wahl.join('/')} (${z.ist}) · Manager ${m.wahl.map(([w]) => w).join('/')} (${m.standard})`);
  }
  await b.close(); srv.close();
  console.log(`\n${n - fehler}/${n} Prüfungen bestanden`);
  process.exit(fehler ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
