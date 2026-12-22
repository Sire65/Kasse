'use strict';
// KC-KASSENPROTOKOLL (17.12.2026, Wunsch Betreiber): Meldungen der Info-Zeile als Kassenprotokoll.
// Ganzer Weg: Kasse (merken, sparsam, bündeln) → Manager-Dienst (schlanke Tabelle, Filter, Löschen nur mit Bestätigung)
// → PC-Manager (Menüpunkt, Filter, „Wirklich löschen??“, zu Hause die Kopie). Echter Dienst, Datenbank im Speicher.
// Aufruf: node tests/kassenprotokoll.test.cjs
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const B = path.join(W, 'markt-kasse-suite', 'backend-source', 'manager-companion');
const { ManagerCompanion } = require(path.join(B, 'index.js'));
const KP = require(path.join(B, 'kassenprotokoll.js'));
const lies = (f) => fs.readFileSync(path.join(W, f), 'utf8');
let n = 0, fehler = 0; const p = (t, b, x) => { n++; if (!b) fehler++; console.log(`${b ? '  OK  ' : 'FEHLER'} ${t}${x ? `  [${x}]` : ''}`); };
const typen = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const f = path.join(W, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(W) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': typen[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const anfrage = (methode, pfad, daten, kopf = {}) => new Promise((ok) => {
  const q = http.request({ host: '127.0.0.1', port: 47392, path: pfad, method: methode, headers: { 'Content-Type': 'application/json', ...kopf } }, (r) => { let t = ''; r.on('data', (c) => { t += c; }); r.on('end', () => { let j = null; try { j = JSON.parse(t); } catch (e) {} ok({ status: r.statusCode, daten: j }); }); });
  q.on('error', () => ok({ status: 0, daten: null })); if (daten !== undefined) q.write(JSON.stringify(daten)); q.end();
});
const TAG = 24 * 60 * 60 * 1000;

(async () => {
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const basis = `http://127.0.0.1:${srv.address().port}`;
  const dienst = new ManagerCompanion({ dbPath: ':memory:' }); dienst._setupLiveMonitor(47392);
  const db = dienst.db;
  await new Promise((r) => setTimeout(r, 300));
  const jetzt = Date.now();
  const anzahl = () => db.prepare('SELECT COUNT(*) AS n FROM register_log').get().n;

  // ---------- 1. Manager-Dienst ----------
  KP.tabelle(db);
  let neu = KP.uebernehmen(db, { registerId: 'KASSE-01', z: [
    [jetzt - 5000, 'W', 'Einhorn', 'Bon wurde gelöscht', 1], [jetzt - 4000, 'E', 'Einhorn', 'Bediener Einhorn per Taste bestätigt', 1],
    [jetzt - 3000, 'F', 'Einhorn', 'Trinkgeld konnte nicht gespeichert werden', 3], [jetzt - 2000, 'I', '', '10 % Rabatt · − 2,00 €', 1],
    [jetzt - 1000, 'X', 'Einhorn', '  Sicherung\nübertragen  ', 1], [jetzt - 500, 'E', 'Einhorn', '', 1], 'unsinn'] });
  p('Dienst: Bündel übernommen (leere und kaputte Zeilen ausgelassen)', neu === 5 && anzahl() === 5, String(neu));
  const z = (text) => db.prepare('SELECT * FROM register_log WHERE text = ?').get(text);
  p('Dienst: Ereignis wird aus dem Text erkannt', z('Bon wurde gelöscht').kat === 'bon' && z('Bediener Einhorn per Taste bestätigt').kat === 'bediener' && z('Trinkgeld konnte nicht gespeichert werden').kat === 'geld' && z('10 % Rabatt · − 2,00 €').kat === 'rabatt' && z('Sicherung übertragen').kat === 'verbindung');
  p('Dienst: Zähler bleibt, unbekannte Art wird Hinweis, Steuerzeichen raus', z('Trinkgeld konnte nicht gespeichert werden').n === 3 && z('Sicherung übertragen').typ === 'I');
  p('Dienst: dasselbe Bündel noch einmal – nichts doppelt', KP.uebernehmen(db, { registerId: 'KASSE-01', z: [[jetzt - 5000, 'W', 'Einhorn', 'Bon wurde gelöscht', 1]] }) === 0 && anzahl() === 5);
  KP.uebernehmen(db, { registerId: 'KASSE-02', z: [[jetzt + 400 * TAG, 'W', 'Fuchs', 'Akku bei 15 %', 1], [jetzt - 2 * TAG, 'E', 'Fuchs', 'Tagesabschluss abc gespeichert', 1], [1, 'E', 'Fuchs', 'x'.repeat(300), 1]], verloren: 37 });
  p('Dienst: falsche Uhr der Kasse (Zukunft/1970) → Empfangszeit; Text höchstens 140 Zeichen', Math.abs(z('Akku bei 15 %').ts - Date.now()) < 60000 && z('x'.repeat(140)) && Math.abs(z('x'.repeat(140)).ts - Date.now()) < 60000);
  p('Dienst: „verloren“ wird als Warnung vermerkt', !!db.prepare("SELECT 1 FROM register_log WHERE kasse='KASSE-02' AND typ='W' AND text LIKE '37 ältere Meldungen%'").get());
  p('Dienst: ohne Kasse oder ohne Zeilen wird nichts gespeichert', KP.uebernehmen(db, { z: [[jetzt, 'E', '', 'a', 1]] }) === 0 && KP.uebernehmen(db, { registerId: 'KASSE-01' }) === 0 && KP.uebernehmen(db, null) === 0);
  const viele = []; for (let i = 0; i < 200; i++) viele.push([jetzt - 10 * TAG - i, 'E', 'Igel', 'Eintrag ' + i, 1]);
  p('Dienst: höchstens 60 Zeilen je Bündel', KP.uebernehmen(db, { registerId: 'KASSE-03', z: viele }) === 60);
  // Filter
  let l = KP.liste(db, {});
  p('Dienst: Liste neueste zuerst, mit Kassen- und Bedienerliste', l.ok && l.zeilen[0][1] >= l.zeilen[1][1] && l.kassen.join() === 'KASSE-01,KASSE-02,KASSE-03' && l.bediener.join() === 'Einhorn,Fuchs,Igel', l.kassen.join());
  p('Dienst: Filter Kasse / Bediener / Art / Ereignis / Text / Tag', KP.liste(db, { kasse: 'KASSE-01' }).gesamt === 5 && KP.liste(db, { bediener: 'Fuchs' }).gesamt === 3 && KP.liste(db, { typ: 'F' }).gesamt === 1
    && KP.liste(db, { kat: 'bon' }).gesamt === 1 && KP.liste(db, { suche: 'rabatt' }).gesamt === 1 && KP.liste(db, { von: jetzt - 3 * TAG, bis: jetzt - TAG }).gesamt === 1 && KP.liste(db, { suche: '%' }).gesamt === 2);
  p('Dienst: Begrenzung meldet „abgeschnitten“', KP.liste(db, { limit: 3 }).zeilen.length === 3 && KP.liste(db, { limit: 3 }).abgeschnitten === true);
  // Ereignis-Eingang bleibt schlank
  db.prepare('INSERT INTO received_events (event_id, device_instance_id, sequence_number, type, payload, received_at) VALUES (?, ?, ?, ?, ?, ?)').run('ev-kp-1', 'dev-1', 1, 'register_log', JSON.stringify({ registerId: 'KASSE-01', z: [[jetzt - 100, 'E', 'Einhorn', 'Rabatt entfernt', 1]] }), new Date().toISOString());
  dienst._uebernehmeFachereignis({ eventId: 'ev-kp-1', type: 'register_log', payload: { registerId: 'KASSE-01', z: [[jetzt - 100, 'E', 'Einhorn', 'Rabatt entfernt', 1]] } });
  p('Dienst: Meldung „register_log“ landet im Protokoll; im Ereignis-Eingang bleibt kein Inhalt liegen (sparsam)', !!z('Rabatt entfernt') && db.prepare("SELECT payload FROM received_events WHERE event_id='ev-kp-1'").get().payload === '{}');
  db.prepare("INSERT INTO master_data (id, groups_json, articles_json, packages_json, settings_json, revision, updated_at) VALUES (1, '[]', '[]', '[]', '{}', 1, '2026-12-01T07:00:00.000Z')").run();
  let aus = null; dienst._authenticate = () => ({ ok: true }); const altJson = dienst._json; dienst._json = (res, st, inhalt) => { aus = inhalt; }; dienst._masterDataGet({}, {}, null); dienst._json = altJson;
  p('Dienst: Stammdaten sagen der Kasse, dass das Protokoll angenommen wird', aus && aus.settings.kassenprotokoll === true);
  // Alt-Einträge und Löschen
  KP.uebernehmen(db, { registerId: 'KASSE-03', z: [[jetzt - 100 * TAG, 'E', 'Igel', 'alt eins', 1], [jetzt - 95 * TAG, 'W', 'Igel', 'alt zwei', 1], [jetzt - 89 * TAG, 'E', 'Igel', 'noch nicht alt', 1]] });
  l = KP.liste(db, {});
  p('Dienst: 2 Einträge älter als 90 Tage werden gemeldet – nichts wird von selbst gelöscht', l.alt.anzahl === 2 && l.alt.tage === 90 && !!z('alt eins'));
  let a = await anfrage('POST', '/kassenprotokoll/alt-loeschen', { bestaetigt: true }, { Origin: 'https://boese.example' });
  p('Dienst: fremde Webseite darf nicht löschen (403)', a.status === 403 && !!z('alt eins'), String(a.status));
  a = await anfrage('POST', '/kassenprotokoll/alt-loeschen', {});
  p('Dienst: Löschen ohne Bestätigung wird abgewiesen (400)', a.status === 400 && a.daten.error === 'bestaetigung_fehlt' && !!z('alt eins'), JSON.stringify(a.daten));
  a = await anfrage('GET', '/kassenprotokoll/liste?kat=bon');
  p('Dienst: Abfrage über den Kanal mit Filter', a.status === 200 && a.daten.ok && a.daten.zeilen.length === 1 && a.daten.zeilen[0][6] === 'Bon wurde gelöscht');
  a = await anfrage('GET', '/kassenprotokoll/spiegel');
  const a2 = await anfrage('GET', '/kassenprotokoll/spiegel');
  p('Dienst: Kopie für zu Hause – nur die letzten 7 Tage, ohne Abfragezeit (gleicher Inhalt = kein neuer Upload)', a.daten.spiegel.tage === 7 && a.daten.zeilen.every((x) => x[1] > jetzt - 7 * TAG) && !a.daten.zeilen.some((x) => /^Eintrag /.test(x[6])) && JSON.stringify(a.daten) === JSON.stringify(a2.daten), String(a.daten.zeilen.length));

  // ---------- 2. Kasse ----------
  const b = await chromium.launch();
  const kc = await b.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  await kc.addInitScript(() => { localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-09', pinLockEnabled: false, kassenprotokoll: true, operatorProfiles: [{ id: 'team', name: 'Team' }, { id: 'alfa', name: 'Alfa' }] })); });
  const ks = await kc.newPage(); const kjs = []; ks.on('pageerror', (e) => kjs.push(e.message));
  const gesendet = []; let verbindung = true;
  await ks.route('**/*', (r) => (r.request().url().startsWith(basis) ? r.continue() : r.abort()));
  await ks.route('**/kc-sync-record-event*', (r) => { if (!verbindung) return r.abort(); gesendet.push(JSON.parse(r.request().postData() || '{}')); return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ recorded: true }) }); });
  await ks.goto(`${basis}/pos/index.html`); await ks.waitForTimeout(2500);
  await ks.addStyleTag({ content: '#fullscreenGate,#kcStartupSummary,#kcPinLockOverlay{display:none!important}' });
  await ks.getByText('KASSE STARTEN').first().click({ timeout: 3000 }).catch(() => {});
  await ks.waitForTimeout(800);
  await ks.evaluate(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); });
  const wartend = () => ks.evaluate(() => KCKassenprotokoll.wartend());
  const vorher = (await wartend()).length;
  p('Kasse: Modul geladen und in die Info-Zeile eingehängt', await ks.evaluate(() => !!window.KCKassenprotokoll && KCMessageCore.add.kcProtokoll === true));
  await ks.evaluate(() => { confirmOperator(normalizeOperatorProfiles().find((x) => x.id === 'alfa')); document.querySelectorAll('dialog[open]').forEach((d) => d.close()); });
  await ks.evaluate(() => { setSystemHint('Bon wurde gelöscht', 'warn'); });
  let w = (await wartend()).slice(vorher);
  p('Kasse: Meldung der Info-Zeile wird gemerkt – mit Zeit, Art und Bediener', w.some((x) => x[3] === 'Bon wurde gelöscht' && x[1] === 'W' && x[2] === 'Alfa' && Math.abs(x[0] - Date.now()) < 60000) && w.some((x) => /Bediener Alfa per Taste bestätigt/.test(x[3])), JSON.stringify(w).slice(0, 200));
  p('Kasse: die Info-Zeile zeigt die Meldung wie bisher', /Bon wurde gelöscht/.test(await ks.evaluate(() => document.getElementById('notificationBar').textContent)));
  const stand1 = (await wartend()).length;
  await ks.evaluate(() => { const a = productsForSale().filter((x) => !x.optionGroup && Number(x.price) > 0)[0]; addConfiguredProduct(a); addConfiguredProduct(a); renderCart(); setSystemHint('Artikelseite 2 von 3'); setSystemHint('Verkauf abgeschlossen · bereit für den nächsten Verkauf'); });
  p('Kasse: Bedien-Routine (Artikel, Menge, Blättern, Verkauf abgeschlossen) wird NICHT gespeichert', (await wartend()).length === stand1, JSON.stringify((await wartend()).slice(stand1)));
  await ks.evaluate(() => { setSystemHint('Cola wurde dem Einkaufswagen hinzugefügt', 'error'); });
  p('Kasse: als Fehler oder Warnung wird auch so etwas immer gespeichert', (await wartend()).length === stand1 + 1);
  await ks.evaluate(() => { for (let i = 0; i < 4; i++) setSystemHint('Zuerst eine Einkaufswagenzeile antippen', 'warn'); });
  w = await wartend();
  p('Kasse: viermal dieselbe Meldung = eine Zeile mit Zähler 4', w.length === stand1 + 2 && w[w.length - 1][4] === 4, JSON.stringify(w[w.length - 1]));
  await ks.evaluate(() => { setSystemHint('A'.repeat(400), 'warn'); });
  p('Kasse: Text höchstens 140 Zeichen', (await wartend()).pop()[3].length === 140);
  await ks.evaluate(() => { state.master.trainingMode = true; setSystemHint('Im Testmodus etwas gelöscht', 'warn'); state.master.trainingMode = false; });
  p('Kasse: im Testmodus wird nichts protokolliert', !(await wartend()).some((x) => /Testmodus etwas/.test(x[3])));
  p('Kasse: vor dem Takt ist nichts gesendet', gesendet.filter((g) => g.type === 'register_log').length === 0);
  // Dienst alt (kein Kennzeichen) → nichts senden
  await ks.evaluate(() => { state.master.kassenprotokoll = undefined; return KCKassenprotokoll.senden(); }); await ks.waitForTimeout(300);
  p('Kasse: älterer Dienst am Stand-PC – nichts gesendet, alles bleibt liegen', gesendet.filter((g) => g.type === 'register_log').length === 0 && (await wartend()).length >= 4);
  verbindung = false;
  await ks.evaluate(() => { state.master.kassenprotokoll = true; return KCKassenprotokoll.senden(); }); await ks.waitForTimeout(300);
  const offen = (await wartend()).length;
  p('Kasse: ohne Verbindung bleibt alles liegen', offen >= 4 && gesendet.length === 0);
  verbindung = true;
  await ks.waitForTimeout(3200);
  await ks.evaluate(() => KCKassenprotokoll.senden()); await ks.waitForTimeout(500);
  const buendel = gesendet.filter((g) => g.type === 'register_log');
  p('Kasse: nachgesendet als ein Bündel „register_log“ mit Kassenkennung', buendel.length === 1 && buendel[0].payload.registerId === 'KASSE-09' && buendel[0].payload.z.length === offen && (await wartend()).length === 0, `${buendel.length} Bündel, ${buendel[0] && buendel[0].payload.z.length} Zeilen`);
  p('Kasse: Bündel bleibt unter 8 KB', buendel.every((g) => JSON.stringify(g.payload).length <= 8192), String(JSON.stringify((buendel[0] || {}).payload || {}).length));
  // viele Meldungen: mehrere Bündel, begrenzt; Speicher begrenzt
  await ks.evaluate(() => { for (let i = 0; i < 520; i++) setSystemHint('Prüfwarnung Nummer ' + i, 'warn'); });
  p('Kasse: merkt sich höchstens 400 wartende Meldungen und zählt die verlorenen', (await wartend()).length === 400 && await ks.evaluate(() => KCKassenprotokoll.verloren()) === 120);
  await ks.waitForTimeout(3200);
  await ks.evaluate(() => KCKassenprotokoll.senden()); await ks.waitForTimeout(800);
  const b2 = gesendet.filter((g) => g.type === 'register_log').slice(1);
  p('Kasse: je Takt höchstens 4 Bündel zu je höchstens 25 Zeilen (Verkäufe haben Vorrang)', b2.length === 4 && b2.every((g) => g.payload.z.length <= 25 && JSON.stringify(g.payload).length <= 8192) && b2[0].payload.verloren === 120 && !b2[1].payload.verloren && (await wartend()).length === 300, `${b2.length} Bündel`);
  p('Kasse: keine Skriptfehler', kjs.length === 0, kjs.join(' | '));
  // Übergabe an den echten Dienst
  const vorDienst = anzahl();
  gesendet.filter((g) => g.type === 'register_log').forEach((g, i) => dienst._uebernehmeFachereignis({ eventId: 'ev-k-' + i, type: g.type, payload: g.payload }));
  p('Ganzer Weg: was die Kasse sendet, steht im Protokoll des Dienstes', anzahl() > vorDienst + 100 && KP.liste(db, { kasse: 'KASSE-09', suche: 'Bon wurde gelöscht' }).gesamt === 1 && KP.liste(db, { kasse: 'KASSE-09', bediener: 'Alfa', kat: 'bediener' }).gesamt >= 1, `${vorDienst} -> ${anzahl()}`);
  await kc.close();

  // ---------- 3. PC-Manager ----------
  const c = await b.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });
  const s = await c.newPage(); const jsf = []; s.on('pageerror', (e) => jsf.push(e.message));
  let rueckfrage = [], antwortJa = false; s.on('dialog', (d) => { rueckfrage.push(d.message()); antwortJa ? d.accept() : d.dismiss(); });
  await s.route('**/*', (r) => { const u = r.request().url(); return (u.startsWith(basis) || u.startsWith('http://127.0.0.1:47392')) ? r.continue() : r.abort(); });
  await s.goto(`${basis}/pc-manager/index.html`); await s.waitForTimeout(6000);
  await s.evaluate(() => { document.body.classList.remove('manager-locked'); document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) {} }); });
  p('PC-Manager: Menüpunkt „Kassenprotokoll“ steht bei „Auswertung & Daten“ nach „Auswertungen“', await s.evaluate(() => { const k = document.querySelector('button.nav[data-view="kassenprotokoll"]'); return !!k && k.previousElementSibling?.dataset.view === 'reports' && k.closest('.nav-group')?.dataset.navGroup === 'data'; }));
  await s.evaluate(() => document.querySelector('button.nav[data-view="kassenprotokoll"]').click()); await s.waitForTimeout(700);
  const zeilen = () => s.evaluate(() => [...document.querySelectorAll('#kpZeilen tr')].map((t) => t.textContent.replace(/\s+/g, ' ').trim()));
  const standText = () => s.evaluate(() => document.getElementById('kpStand').textContent);
  const setze = async (id, wert) => { await s.evaluate(([i, v]) => { const e = document.getElementById(i); e.value = v; e.dispatchEvent(new Event(i === 'kpSuche' ? 'input' : 'change', { bubbles: true })); }, [id, wert]); await s.waitForTimeout(i18(id)); };
  const i18 = (id) => (id === 'kpSuche' ? 900 : 500);
  p('PC-Manager: Ansicht ist sichtbar, voreingestellt ist heute', await s.evaluate(() => document.querySelector('[data-view-panel="kassenprotokoll"]').classList.contains('active') && document.getElementById('kpVon').value === document.getElementById('kpBis').value && !!document.getElementById('kpVon').value));
  let zl = await zeilen();
  p('PC-Manager: heutige Einträge mit Zeit, Kasse, Bediener, Art, Ereignis, Meldung', zl.some((t) => /KASSE-01.*Einhorn.*Warnung.*Bon \/ Storno.*Bon wurde gelöscht/.test(t)) && zl.some((t) => /Fehler.*Trinkgeld konnte nicht gespeichert werden × 3/.test(t)), zl[0]);
  p('PC-Manager: ältere Tage sind heute nicht dabei', !zl.some((t) => /Tagesabschluss abc/.test(t)));
  await setze('kpKasse', 'KASSE-02');
  zl = await zeilen();
  p('PC-Manager: Filter Kasse', zl.length >= 2 && zl.every((t) => /KASSE-02/.test(t)), String(zl.length));
  await setze('kpKasse', ''); await setze('kpArt', 'F');
  zl = await zeilen();
  p('PC-Manager: Filter Art „Fehler“', zl.length === 2 && zl.every((t) => /Fehler/.test(t)) && zl.some((t) => /Trinkgeld konnte nicht/.test(t)), zl.join(' | ').slice(0, 200));
  await setze('kpArt', ''); await setze('kpEreignis', 'bon');
  p('PC-Manager: Filter Ereignis „Bon / Storno“', (await zeilen()).length === 2 && (await zeilen()).every((t) => /Bon wurde gelöscht/.test(t)), (await zeilen()).join(' | ').slice(0, 200));
  await setze('kpEreignis', ''); await setze('kpBediener', 'Fuchs');
  p('PC-Manager: Filter Bediener', (await zeilen()).length >= 1 && (await zeilen()).every((t) => /Fuchs/.test(t)));
  await setze('kpBediener', ''); await setze('kpSuche', 'rabatt');
  p('PC-Manager: Suche im Text', (await zeilen()).length === 2 && (await zeilen()).every((t) => /Rabatt/i.test(t)), (await zeilen()).join(' | ').slice(0, 160));
  await setze('kpSuche', 'gibt es bestimmt nicht');
  p('PC-Manager: leere Auswahl sagt das ausdrücklich', /Keine Einträge für diese Auswahl/.test((await zeilen())[0]) && /^0 Einträge/.test(await standText()));
  await setze('kpSuche', '');
  const tag = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  await setze('kpVon', tag(jetzt - 2 * TAG)); await setze('kpBis', tag(jetzt - 2 * TAG));
  p('PC-Manager: Filter Tag (vorgestern)', (await zeilen()).length === 1 && /Tagesabschluss abc gespeichert/.test((await zeilen())[0]), (await zeilen())[0]);
  await setze('kpVon', ''); await setze('kpBis', '');
  p('PC-Manager: ohne Tag – Gesamtbestand wird genannt', /insgesamt aufbewahrt: \d+/.test(await standText()), await standText());
  const [dl] = await Promise.all([s.waitForEvent('download', { timeout: 5000 }).catch(() => null), s.evaluate(() => document.getElementById('kpSpeichern').click())]);
  const csv = dl ? fs.readFileSync(await dl.path(), 'utf8') : '';
  p('PC-Manager: „Als Tabelle speichern“ liefert die gezeigten Einträge', /"Zeit";"Kasse";"Bediener";"Art";"Ereignis";"Meldung";"Anzahl"/.test(csv) && /Bon wurde gelöscht/.test(csv) && /^kassenprotokoll-.*\.csv$/.test(dl ? dl.suggestedFilename() : ''), dl ? dl.suggestedFilename() : 'kein Download');
  // Alt-Einträge
  p('PC-Manager: meldet 2 Einträge älter als 90 Tage – gelöscht ist nichts', /2 Einträge sind älter als 90 Tage/.test(await s.evaluate(() => document.getElementById('kpAlt').textContent)) && !!z('alt eins'));
  antwortJa = false; rueckfrage = [];
  await s.evaluate(() => document.getElementById('kpAltLoeschen').click()); await s.waitForTimeout(500);
  p('PC-Manager: Sicherheitsabfrage „Wirklich löschen??“ nennt Anzahl und dass es endgültig ist (nur EINE Rückfrage)', rueckfrage.length === 1 && /^Wirklich löschen\?\?/.test(rueckfrage[0]) && /2 Einträge/.test(rueckfrage[0]) && /nicht rückgängig/.test(rueckfrage[0]), rueckfrage.join(' || ').slice(0, 120));
  p('PC-Manager: Nein – nichts gelöscht', !!z('alt eins') && !!z('alt zwei'));
  antwortJa = true;
  await s.evaluate(() => document.getElementById('kpAltLoeschen').click()); await s.waitForTimeout(900);
  p('PC-Manager: Ja – nur die Einträge älter als 90 Tage sind weg', !z('alt eins') && !z('alt zwei') && !!z('noch nicht alt') && !!z('Bon wurde gelöscht'));
  p('PC-Manager: Meldung „2 alte Einträge gelöscht“, Hinweis verschwindet, Löschen steht selbst im Protokoll', /2 alte Einträge gelöscht/.test(await s.evaluate(() => document.getElementById('kpMeldung').textContent)) && await s.evaluate(() => document.getElementById('kpAlt').hidden) && !!db.prepare("SELECT 1 FROM register_log WHERE kasse='PC-MANAGER' AND text LIKE 'Kassenprotokoll: 2 Einträge älter als 90 Tage gelöscht'").get());
  // Dienst weg
  await s.route('http://127.0.0.1:47392/kassenprotokoll/**', (r) => r.abort());
  await s.evaluate(() => KCKassenprotokollManager.laden()); await s.waitForTimeout(400);
  p('PC-Manager: Dienst antwortet nicht – „Stand unbekannt“, keine alten Zeilen', /antwortet nicht.*Stand unbekannt/.test(await standText()) && (await zeilen()).length === 0 && await s.evaluate(() => document.getElementById('kpTabelle').hidden));
  await s.unroute('http://127.0.0.1:47392/kassenprotokoll/**');
  await s.route('http://127.0.0.1:47392/kassenprotokoll/**', (r) => r.fulfill({ status: 404, body: 'x', headers: { 'Access-Control-Allow-Origin': '*' } }));
  await s.evaluate(() => KCKassenprotokollManager.laden()); await s.waitForTimeout(400);
  p('PC-Manager: älterer Dienst – Hinweis „ältere Version“', /ältere Version/.test(await standText()));
  await s.unroute('http://127.0.0.1:47392/kassenprotokoll/**');
  // Zu Hause: Antwort ist die Kopie (so liefert sie der Fernmodus aus dem Spiegel), Filter greifen im PC-Manager
  const kopie = (await anfrage('GET', '/kassenprotokoll/spiegel')).daten;
  await s.route('http://127.0.0.1:47392/kassenprotokoll/liste**', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ ...kopie, fernmodus: { sekundenAlt: 600 } }) }));
  await setze('kpEreignis', 'bon');
  p('Zu Hause: Kopie wird gezeigt, Filter wirkt im PC-Manager, Alter der Kopie steht dabei', (await zeilen()).length === 2 && /Kopie vom Stand: die letzten 7 Tage, höchstens 1500 Einträge · Stand vor 10 Minuten/.test(await standText()), await standText());
  await s.unroute('http://127.0.0.1:47392/kassenprotokoll/liste**');
  await s.route('http://127.0.0.1:47392/kassenprotokoll/liste**', (r) => r.fulfill({ status: 503, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ error: 'stand_hat_noch_nichts_gemeldet' }) }));
  await s.evaluate(() => KCKassenprotokollManager.laden()); await s.waitForTimeout(400);
  p('Zu Hause: Stand hat noch nichts hochgeladen – „Stand unbekannt“ mit Grund', /noch nicht hochgeladen.*Stand unbekannt/.test(await standText()));
  p('PC-Manager: keine Skriptfehler', jsf.length === 0, jsf.join(' | '));
  await b.close();

  // ---------- 4. Einbindung ----------
  const bruecke = lies('markt-kasse-suite/backend-source/stand-bruecke.js'), fm = lies('pc-manager/kc-fernmodus.js');
  const mig = fs.readdirSync(path.join(W, 'supabase/migrations')).sort().filter((f) => /create or replace function public\.kc_stand__spiegel_pfade\(\)/.test(lies('supabase/migrations/' + f))).pop();
  p('Zu Hause: Stand-Brücke spiegelt die Kopie höchstens alle 15 Minuten; Fernmodus und Cloud-Liste kennen den Pfad', /\['\/kassenprotokoll\/liste', '\/kassenprotokoll\/spiegel', 3 \* FUENF_MINUTEN\]/.test(bruecke) && fm.includes("'/kassenprotokoll/liste'") && lies('supabase/migrations/' + mig).includes("'/kassenprotokoll/liste'"), mig);
  p('Zu Hause: Löschen ist kein Auftrag aus der Ferne', !/kassenprotokoll/.test(bruecke.slice(bruecke.indexOf('AUFTRAG_PFADE'), bruecke.indexOf('MAX_SPIEGEL_BYTES'))) && !/AUFTRAG = \[[^\]]*kassenprotokoll/.test(fm));
  // r167 (N25): Die Schulungskasse lädt dieselben Module wie die Kasse. Dass sie nichts aufzeichnet, prüft schulung-angleichen.test.cjs im Browser.
  p('Kasse und Schulungskasse laden dasselbe Modul', lies('pos/index.html').includes("'kc-kassenprotokoll.js?build=1.0.0'") && lies('pos/service-worker.js').includes('"./kc-kassenprotokoll.js?build=1.0.0"') && lies('schulung/pos/index.html').includes("'kc-kassenprotokoll.js?build=1.0.0'") && lies('schulung/pos/kc-kassenprotokoll.js') === lies('pos/kc-kassenprotokoll.js'));
  p('Schulungs-PC-Manager: gleiche Datei und eingebunden', lies('pc-manager/kc-kassenprotokoll-manager.js') === lies('schulung/pc-manager/kc-kassenprotokoll-manager.js') && ['pc-manager', 'schulung/pc-manager'].every((d) => lies(d + '/index.html').includes('kc-kassenprotokoll-manager.js?build=1.0.0') && lies(d + '/index.html').includes('data-view-panel="kassenprotokoll"')));
  srv.close();
  console.log(`\n${n - fehler}/${n} Prüfungen bestanden`);
  process.exit(fehler ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
