/* KC-PROTOKOLL-LUECKENLOS (M19, r197): nummeriertes Änderungsprotokoll. Ganzer Weg: Kasse (Nummer, Prüfsumme, Absturz, zwei Fenster, voller
   Speicher) → echter Manager-Dienst (Lücke, Änderung, Neubeginn, unbekannt) → PC-Manager (Anzeige, Sicherung).
   Aufruf: node tests/protokoll-lueckenlos.test.cjs */
'use strict';
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..'), B = path.join(W, 'markt-kasse-suite/backend-source/manager-companion');
const { ManagerCompanion } = require(path.join(B, 'index.js')), AP = require(path.join(B, 'audit-protokoll.js'));
let n = 0, fehler = 0; const p = (t, b, x) => { n++; if (!b) fehler++; console.log(`${b ? '  OK  ' : 'FEHLER'} ${t}${!b && x !== undefined ? `  [${typeof x === 'string' ? x : JSON.stringify(x)}]` : ''}`); };
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const f = path.join(W, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(W) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const anfrage = (methode, pfad, daten, kopf = {}) => new Promise((ok) => { const q = http.request({ host: '127.0.0.1', port: 47392, path: pfad, method: methode, headers: { 'Content-Type': 'application/json', ...kopf } }, (r) => { let t = ''; r.on('data', (c) => { t += c; }); r.on('end', () => { let j = null; try { j = JSON.parse(t); } catch (e) { /* */ } ok({ status: r.statusCode, daten: j }); }); }); q.on('error', () => ok({ status: 0 })); if (daten) q.write(JSON.stringify(daten)); q.end(); });
function kette(id, anzahl) { let v = 'ANFANG'; const e = []; for (let nr = 1; nr <= anzahl; nr++) { const t = JSON.stringify({ nr, kette: id, auditId: id + nr, time: new Date(Date.now() - (anzahl - nr) * 1000).toISOString(), actor: 'B-X', action: 'login', result: 'success' }), h = AP.summe(v, t); e.push([nr, v, h, t]); v = h; } return e; }

(async () => {
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const basis = `http://127.0.0.1:${srv.address().port}`;
  const dienst = new ManagerCompanion({ dbPath: ':memory:' }); dienst._setupLiveMonitor(47392); const db = dienst.db;
  await new Promise((r) => setTimeout(r, 300));

  console.log('— Dienst —');
  const z = (id) => AP.stand(db).ketten.find((k) => k.kette === id), a = kette('a', 10);
  AP.uebernehmen(db, { registerId: 'K1', kette: 'a', bis: 10, e: a.slice(0, 4) });
  p('noch nicht alles angekommen: Lücke bis zur höchsten Nummer', z('a').zustand === 'luecke' && JSON.stringify(z('a').luecken) === '[[5,10]]', z('a'));
  AP.uebernehmen(db, { registerId: 'K1', kette: 'a', bis: 10, e: a.slice(6) });
  p('Lücke mitten drin nennt die Nummern', JSON.stringify(z('a').luecken) === '[[5,6]]' && z('a').fehlend === 2, z('a'));
  AP.uebernehmen(db, { registerId: 'K1', kette: 'a', bis: 10, e: a });
  p('nachgereicht: lückenlos, nichts doppelt', z('a').zustand === 'lueckenlos' && z('a').anzahl === 10, z('a'));
  AP.uebernehmen(db, { registerId: 'K1', kette: 'a', bis: 10, e: [[3, a[2][1], a[2][2], a[2][3].replace('login', 'logout')]] });
  p('gleiche Nummer mit anderem Inhalt: verändert gemeldet, erster Stand bleibt', z('a').zustand === 'veraendert' && z('a').veraendert.join() === '3' && AP.liste(db, {}).zeilen.find((x) => x.nr === 3).eintrag.action === 'login', z('a'));
  const b = kette('b', 3); AP.uebernehmen(db, { registerId: 'K1', kette: 'b', bis: 3, e: [b[0], [2, b[1][1], b[1][2], b[1][3].replace('success', 'x')], b[2]] });
  p('falsche Prüfsumme: verändert', z('b').zustand === 'veraendert' && z('b').veraendert.join() === '2', z('b'));
  p('zweite Zählung derselben Kasse: Neubeginn mit letzter Nummer davor', z('b').neubeginnNach === 10 && z('a').neubeginnNach === null);
  const c = kette('c', 4); AP.uebernehmen(db, { registerId: 'K2', kette: 'c', bis: 4, e: c });
  const neu3 = JSON.stringify({ ...JSON.parse(c[2][3]), action: 'gefälscht' }); db.prepare("UPDATE audit_protokoll SET text = ?, pruefsumme = ? WHERE kette = 'c' AND nr = 3").run(neu3, AP.summe(c[2][1], neu3));
  p('Eintrag samt Prüfsumme ausgetauscht: der Nachfolger passt nicht mehr', z('c').zustand === 'veraendert' && z('c').veraendert.join() === '4', z('c'));
  db.prepare("INSERT INTO credentials (credential_id, device_instance_id, register_label, revoked, issued_at, expires_at) VALUES ('x','y','K9',0,'2026-01-01','2030-01-01')").run();
  p('gekoppelte Kasse ohne Protokoll: unbekannt', AP.stand(db).unbekannt.join() === 'K9', AP.stand(db).unbekannt);
  p('unbrauchbare Bündel werden ausgelassen', AP.uebernehmen(db, null) === 0 && AP.uebernehmen(db, { registerId: 'K1', kette: 'q', e: [['x'], 5, [0, '', '', '']] }) === 0 && !z('q'));
  const r1 = await anfrage('GET', '/audit-protokoll/stand', null, { Origin: 'https://boese.example' }), r2 = await anfrage('GET', '/audit-protokoll/stand');
  p('fremde Webseite: 403, lokal: 200', r1.status === 403 && r2.status === 200 && r2.daten.ketten.length === 3, [r1.status, r2.status]);
  ['audit_protokoll', 'audit_protokoll_kette', 'audit_protokoll_befund'].forEach((t) => db.exec('DELETE FROM ' + t));

  const br = await chromium.launch({ args: ['--no-proxy-server'] });
  let seq = 0; const pakete = []; let annehmen = true;
  const kontext = async () => {
    const k = await br.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
    await k.route('**/*', (r) => (r.request().url().startsWith(basis) || r.request().url().startsWith('http://127.0.0.1:47392') ? r.continue() : r.abort()));
    await k.route('**/kc-sync-record-event*', (r) => {
      if (!annehmen) return r.abort();
      const e = JSON.parse(r.request().postData()); if (e.type === 'audit_log') { pakete.push(e.payload); const id = 'ev' + (++seq); db.prepare('INSERT INTO received_events (event_id, device_instance_id, sequence_number, type, payload, received_at) VALUES (?,?,?,?,?,?)').run(id, 'd', seq, e.type, JSON.stringify(e.payload), new Date().toISOString()); dienst._uebernehmeFachereignis({ eventId: id, ...e }); }
      return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"recorded":true}' });
    });
    return k;
  };
  const oeffnen = async (k, ordner = 'pos') => { const s = await k.newPage(); s.js = []; s.on('pageerror', (e) => s.js.push(e.message)); s.on('dialog', (x) => x.accept().catch(() => {})); await s.goto(`${basis}/${ordner}/index.html`); await s.waitForFunction(() => window.KCAuditCore && window.KCAuditSenden && typeof appendAdminAudit === 'function'); await s.waitForTimeout(1500); return s; };

  console.log('— Kasse —');
  const kc = await kontext();
  await kc.addInitScript(() => { if (localStorage.getItem('test_da')) return; localStorage.setItem('test_da', '1');
    localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-07', pinLockEnabled: false, operatorName: 'Zacharias', operatorProfiles: [{ id: 'zacharias', name: 'Zacharias' }] }));
    localStorage.setItem('kc_audit_events_v021', JSON.stringify([{ auditId: 'alt-1', action: 'login', actor: 'Alt' }])); localStorage.setItem('kc_admin_audit_v017', JSON.stringify([{ auditId: 'alt-1', action: 'login' }, { auditId: 'alt-2', action: 'logout' }])); });
  let s = await oeffnen(kc); await s.waitForTimeout(4000);
  const alt = await s.evaluate(async () => { const x = await KCAuditCore.exportJson(); return { alt: x.alt.map((r) => r.auditId).sort(), n: x.eintraege.length, weg: [localStorage.getItem('kc_audit_events_v021'), localStorage.getItem('kc_admin_audit_v017')] }; });
  p('Einträge von früher ziehen um, ohne Nummer, die alten Listen sind leer', alt.alt.join() === 'alt-1,alt-2' && alt.weg.every((x) => x === null), alt);
  const r = await s.evaluate(async () => {
    const vor = (await KCAuditCore.stand()).bis;
    state.master.operatorName = 'Zacharias';
    recordAdminChange('article', 'update', 'a1', { id: 'a1', name: 'Glühwein', price: 3, active: true }, { id: 'a1', name: 'Glühwein', price: 3.5, active: true });
    recordAdminChange('settings', 'update', 'pos-settings', { operatorProfiles: [{ name: 'Zacharias' }], serverToken: 'geheim1', pin: '1234', rushMode: false }, { operatorProfiles: [], serverToken: 'geheim2', pin: '9999', rushMode: true });
    recordAdminChange('account', 'update', 'k1', { name: 'Erika Muster', limit: 5 }, { name: 'Erika Beispiel', limit: 5 });
    recordAdminChange('article', 'update', 'gross', { a: 'x' }, Object.fromEntries(Array.from({ length: 80 }, (_, i) => ['feld' + i, '"'.repeat(400)])));
    for (let i = 0; i < 300; i++) appendAdminAudit('test', 'success', { message: 'Nr ' + i });
    const x = await KCAuditCore.exportJson(); return { vor, bis: x.bis, wartend: x.wartend.length, pr: await KCAuditCore.pruefen(), e: x.eintraege.slice(vor).map((z) => JSON.parse(z[3])), roh: JSON.stringify(x.eintraege), max: Math.max(...x.eintraege.map((z) => JSON.stringify(z[3]).length)) };
  });
  p('304 Einträge auf einmal: fortlaufend nummeriert, Kette stimmt', r.bis === r.vor + 304 && r.wartend === 0 && r.pr.ok === true && r.e.every((e, i) => e.nr === r.vor + i + 1) && r.e[303].metadata.details === 'Nr 299', [r.vor, r.bis, r.wartend, r.pr]);
  p('Artikel: nur der geänderte Preis mit vorher und nachher', JSON.stringify([r.e[0].before, r.e[0].after]) === '[{"price":3},{"price":3.5}]', r.e[0]);
  // Prüfsummen und Zufallskennungen enthalten zufällig auch einmal „1234“ oder „9999“ – sie zählen nicht als Inhalt.
  const ohneZufall = r.roh.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{64}/g, '#');
  p('kein Name, keine PIN, kein Schlüssel im Protokoll; Kennung steht drin', !/Zacharias|zacharias|Erika|1234|9999|geheim/.test(ohneZufall) && /^B-[0-9A-F]{10}$/.test(r.e[0].actor) && r.e[1].after.rushMode === true, r.e[1]);
  p('sehr große Änderung: gekürzt mit Feldnamen, passt in eine Meldung', r.e[3].after.gekuerzt === true && r.e[3].after.felder.includes('feld7') && r.max < 7000, r.max);
  const voll = await s.evaluate(async () => {
    const o = Storage.prototype.setItem; let warf = false; const meldung = []; const m = KCMessageCore.add; KCMessageCore.add = function (t) { meldung.push(t); return m.apply(this, arguments); };
    Storage.prototype.setItem = function (k, v) { if (String(k).startsWith('kc_audit_ein')) throw new Error('voll'); return o.call(this, k, v); };
    try { appendAdminAudit('login', 'success'); } catch (e) { warf = true; } finally { Storage.prototype.setItem = o; KCMessageCore.add = m; }
    return { warf, sichtbar: /Verwaltungsprotokoll/.test(meldung.join(' ') + document.body.textContent) };
  });
  p('voller Speicher: die Anmeldung läuft weiter, die Meldung ist sichtbar', !voll.warf && voll.sichtbar, voll);
  // Absturz: Eintrag steht im Eingang, bekam aber noch keine Nummer. Und: schon nummeriert, aber noch im Eingang.
  const vorAbsturz = await s.evaluate(async () => { const x = await KCAuditCore.exportJson(), l = JSON.parse(x.eintraege.at(-1)[3]);
    localStorage.setItem('kc_audit_ein_v1:kasse:000000009001:' + l.auditId, JSON.stringify(l)); localStorage.setItem('kc_audit_ein_v1:kasse:000000009002:neu', JSON.stringify({ auditId: 'neu', time: new Date().toISOString(), action: 'absturz' })); return x.bis; });
  await s.reload(); await s.waitForFunction(() => window.KCAuditCore && typeof appendAdminAudit === 'function'); await s.waitForTimeout(2500);
  const nach = await s.evaluate(async () => ({ s: await KCAuditCore.stand(), p: await KCAuditCore.pruefen(), l: KCAuditCore.read().some((x) => x.action === 'absturz') }));
  p('nach einem Absturz: Eintrag nachgeholt, keiner doppelt', nach.s.bis === vorAbsturz + 1 && nach.s.wartend === 0 && nach.p.ok && nach.l, [vorAbsturz, nach]);
  // zwei Fenster schreiben gleichzeitig in dieselbe Ablage
  const f1 = await kc.newPage(), f2 = await kc.newPage(); for (const f of [f1, f2]) { await f.goto(`${basis}/pos/version-manifest.json`); await f.addScriptTag({ url: `${basis}/cores/audit-core/audit-core.js` }); }
  await Promise.all([f1, f2].map((f) => f.evaluate(async () => { for (let i = 0; i < 60; i++) { KCAuditCore.append({ action: 'fenster' }); if (i % 7 === 0) await new Promise((r) => setTimeout(r, 5)); } await KCAuditCore.fertig(); })));
  const zwei = await f1.evaluate(async () => { await new Promise((r) => setTimeout(r, 500)); return { s: await KCAuditCore.stand(), p: await KCAuditCore.pruefen(), n: (await KCAuditCore.exportJson()).eintraege.filter((z) => z[3].includes('"fenster"')).length }; });
  p('zwei Fenster gleichzeitig: alle 120 Einträge, Kette stimmt', zwei.n === 120 && zwei.p.ok && zwei.s.wartend === 0, zwei); await f1.close(); await f2.close();

  console.log('— Senden —');
  await s.evaluate(() => { state.master.auditProtokoll = undefined; return KCAuditSenden.senden(); });
  p('alter Dienst ohne Ankündigung: nichts gesendet', pakete.length === 0);
  annehmen = false; await s.evaluate(() => { state.master.auditProtokoll = true; return KCAuditSenden.senden(); });
  p('ohne Verbindung: nichts gilt als gesendet', (await s.evaluate(async () => (await KCAuditCore.stand()).gesendetBis)) === 0);
  annehmen = true; const bis = await s.evaluate(async () => { for (let i = 0; i < 40; i++) if (!(await KCAuditSenden.senden())) break; const x = await KCAuditCore.stand(); return [x.gesendetBis, x.bis]; });
  let st = AP.stand(db).ketten;
  p('alles angekommen: Dienst sagt lückenlos', bis[0] === bis[1] && st.length === 1 && st[0].kasse === 'KASSE-07' && st[0].zustand === 'lueckenlos' && st[0].bis === bis[1], [bis, st]);
  p('jedes Bündel unter der Grenze des Dienstes, Ereignis-Eingang ohne Inhalt', Math.max(...pakete.map((x) => JSON.stringify(x).length)) <= 8192 && db.prepare("SELECT COUNT(*) AS n FROM received_events WHERE payload <> '{}'").get().n === 0);
  db.exec('DELETE FROM audit_protokoll WHERE nr IN (5, 6)');
  p('im PC-Manager verloren: Lücke wird genannt', JSON.stringify(AP.stand(db).ketten[0].luecken) === '[[5,6]]');
  await s.evaluate(() => document.getElementById('auditErneutSenden').click()); await s.waitForFunction(() => /^(Übergeben|Nicht|Noch)/.test(document.getElementById('auditErneutStatus').textContent));
  p('Knopf „Protokoll noch einmal senden“ füllt die Lücke', AP.stand(db).ketten[0].zustand === 'lueckenlos', AP.stand(db).ketten[0]);
  const bak = await s.evaluate(async () => { renderAdminChangeStatus(); await new Promise((r) => setTimeout(r, 1500)); return { t: document.getElementById('adminChangeCount').textContent, n: (await baueVollsicherung()).protokoll.eintraege.length }; });
  p('Anzeige an der Kasse und Sicherung der Kasse', /Protokoll lückenlos: Nr\. 1 bis \d+/.test(bak.t) && bak.n === bis[1], bak);
  await s.evaluate(async () => { const o = await new Promise((r) => { const q = indexedDB.open(KCAuditCore.DB_NAME); q.onsuccess = () => r(q.result); }); await new Promise((r) => { const t = o.transaction('eintraege', 'readwrite'); t.objectStore('eintraege').delete(20); t.oncomplete = r; }); o.close(); });
  const loch = await s.evaluate(() => KCAuditCore.pruefen());
  p('auf der Kasse gelöschter Eintrag fällt auf', loch.ok === false && loch.nr === 20, loch);
  await s.evaluate(async () => { await KCAuditCore.allesLoeschen(); appendAdminAudit('login', 'success'); await KCAuditCore.fertig(); await KCAuditSenden.senden(); });
  st = AP.stand(db).ketten; p('Datenbank geleert: neue Zählung, im PC-Manager als Neubeginn, Altes bleibt', st.length === 2 && st.some((k) => k.neubeginnNach === bis[1]) && AP.liste(db, {}).gesamt > bis[1], st);
  p('Kasse ohne Skriptfehler', !s.js.length, s.js); await kc.close();

  console.log('— Schulung —');
  const ks = await kontext(), sch = await oeffnen(ks, 'schulung/pos'), vorS = pakete.length;
  const schul = await sch.evaluate(async () => { state.master.auditProtokoll = true; appendAdminAudit('login', 'success'); await KCAuditCore.fertig(); await KCAuditSenden.senden(); return { a: KCAuditCore.APP, n: (await KCAuditCore.stand()).bis }; });
  p('Schulungskasse: eigene Ablage, sendet nichts', schul.a === 'schulung-kasse' && schul.n > 0 && pakete.length === vorS, schul); await ks.close();

  console.log('— PC-Manager —');
  const km = await kontext(), m = await km.newPage(); const mjs = []; m.on('pageerror', (e) => mjs.push(e.message));
  await m.goto(`${basis}/pc-manager/index.html`); await m.waitForFunction(() => window.KCAuditManager && document.getElementById('apVon').value); await m.waitForTimeout(1500);
  const ui = await m.evaluate(async () => { settings.operatorProfiles = [{ id: 'zacharias', name: 'Zacharias' }]; await KCAuditManager.laden(); const o = { stand: document.getElementById('apStand').textContent, z: document.getElementById('apZeilen').textContent };
    document.getElementById('apSuche').value = '"article"'; await KCAuditManager.laden(); o.artikel = document.getElementById('apZeilen').textContent; settings.operatorProfiles = []; await KCAuditManager.laden(); o.ohne = document.getElementById('apZeilen').textContent; return o; });
  p('Anzeige: lückenlos, Neubeginn, unbekannte Kasse', /KASSE-07 ✓ Lückenlos: Nr\. 1 bis \d+/.test(ui.stand) && /Zählung neu begonnen/.test(ui.stand) && /K9 Unbekannt/.test(ui.stand), ui.stand);
  p('Name kommt aus der Bedienerliste, Änderung ist lesbar', /Zacharias \(B-/.test(ui.artikel) && /Artikel geändert/.test(ui.artikel) && /price: 3 → 3.5/.test(ui.artikel), ui.artikel.slice(0, 300));
  p('Person gelöscht: nur noch die Kennung', !/Zacharias/.test(ui.ohne) && /Name nicht hinterlegt/.test(ui.ohne));
  const sich = await m.evaluate(async () => (await kcmMitProtokoll(fullBackupObject())).auditProtokoll), vorR = JSON.stringify(AP.stand(db).ketten);
  ['audit_protokoll', 'audit_protokoll_kette'].forEach((t) => db.exec('DELETE FROM ' + t));
  const kaputt = JSON.parse(JSON.stringify(sich)); kaputt.zeilen[0][5] = kaputt.zeilen[0][5].replace('"nr"', '"xx"');
  const t1 = await m.evaluate((x) => KCAuditManager.ausSicherung(x), kaputt), t2 = await m.evaluate((x) => KCAuditManager.ausSicherung(x), sich);
  p('Vollsicherung enthält das Protokoll; zurückgespielt ist der Stand derselbe', sich.zeilen.length > 400 && JSON.stringify(AP.stand(db).ketten) === vorR, [t1, t2, vorR.slice(0, 300), JSON.stringify(AP.stand(db).ketten).slice(0, 300)]);
  p('verfälschter Eintrag aus einer Sicherung wird abgelehnt', /1 mit falscher Prüfsumme abgelehnt/.test(t1), t1);
  await m.route('**/audit-protokoll/**', (x) => x.abort());
  const aus = await m.evaluate(async () => { await KCAuditManager.laden(); return { t: document.getElementById('apStand').textContent, z: document.getElementById('apZeilen').textContent, s: (await kcmMitProtokoll(fullBackupObject())).auditProtokoll.fehlt }; });
  p('Dienst weg: Stand unbekannt, keine alten Zeilen, Sicherung nennt das Fehlen', /Stand unbekannt/.test(aus.t) && !aus.z && /antwortet nicht/.test(aus.s), aus);
  p('PC-Manager ohne Skriptfehler', !mjs.length, mjs);
  await br.close(); srv.close();
  console.log(fehler ? `\n${fehler} von ${n} Prüfungen FEHLGESCHLAGEN` : `\nALLES OK (${n} Prüfungen)`); process.exit(fehler ? 1 : 0);
})().catch((e) => { console.error('ABBRUCH', e); process.exit(1); });
