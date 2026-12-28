/* KC-TSE-SIGNATUREN-IDB (r197): Signaturliste der TSE in der IndexedDB statt im localStorage. Nur gegen einen Nachbau geprüft.
   Umzug, Neustart, Absturz vor dem Speichern, voller Speicher, viele Signaturen, Fern-Löschen, ohne TSE keine Datenbank.
   Aufruf: node tests/tse-signaturen-ablage.test.cjs */
'use strict';
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..'); let n = 0, f = 0; const p = (t, b, x) => { n++; if (!b) f++; console.log(`${b ? '  OK  ' : 'FEHLER'} ${t}${b ? '' : '  [' + JSON.stringify(x) + ']'}`); };
const srv = http.createServer((q, r) => { const d = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(d, (e, i) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' }[path.extname(d)] || 'application/octet-stream' }); r.end(i); }); });
(async () => {
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); const basis = `http://127.0.0.1:${srv.address().port}`, b = await chromium.launch({ args: ['--no-proxy-server'] });
  let geht = true, zaehler = 0, anfragen = 0;
  const oeffnen = async (aktiv, vorbelegung = {}) => {
    const k = await b.newContext({ serviceWorkers: 'block' });
    await k.route('**/*', (r) => (r.request().url().startsWith(basis) ? r.continue() : r.abort()));
    await k.route('http://tse.local/**', (r) => { const kopf = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }; if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: kopf }); const u = r.request().url();
      if (!geht) return r.abort(); if (u.endsWith('/health')) return r.fulfill({ json: { ok: true, tseVerfuegbar: true }, headers: kopf }); if (!u.endsWith('/signieren')) return r.fulfill({ json: { ok: true, offen: [] }, headers: kopf });
      anfragen++; return r.fulfill({ json: { ok: true, signatur: 'SIG-' + JSON.parse(r.request().postData()).transaktionId, signaturzaehler: ++zaehler, transaktionsnummer: zaehler, tseSeriennummer: 'S1' }, headers: kopf }); });
    await k.addInitScript((v) => { if (localStorage.getItem('da')) return; localStorage.setItem('da', '1'); for (const [s, w] of Object.entries(v)) localStorage.setItem(s, typeof w === 'string' ? w : JSON.stringify(w)); },
      { kc_master_v040: { registerId: 'KASSE-01', pinLockEnabled: false, tseEntwicklungAktiv: aktiv, tseRelayAdresse: 'http://tse.local' }, kc_tse_relay_token_v1: 't', ...vorbelegung });
    const s = await k.newPage(); s.js = []; s.on('pageerror', (e) => s.js.push(e.message)); await s.goto(`${basis}/pos/index.html`); await s.waitForFunction(() => window.KCTseRelay && typeof state !== 'undefined'); await s.evaluate(() => KCTseRelay.bereit()); return s;
  };
  const neu = async (s) => { await s.reload(); await s.waitForFunction(() => window.KCTseRelay && typeof state !== 'undefined'); await s.evaluate(() => KCTseRelay.bereit()); };
  const bon = (id) => ({ transactionId: id, dueCents: 350, due: 3.5, time: new Date().toISOString(), registerId: 'KASSE-01', items: [], method: 'cash' });
  const fertig = (s, id) => s.waitForFunction((i) => KCTseRelay.status(i)?.status === 'signiert', id, { timeout: 8000 }).then(() => s.evaluate(() => KCTseRelay.bereit()));

  const ohne = await oeffnen(false);
  p('ohne TSE: keine Datenbank, keine Angaben auf dem Bon', await ohne.evaluate(async (r) => !(await indexedDB.databases()).some((d) => d.name === 'kc_tse_v1') && KCTseRelay.belegAngaben(r) === null, bon('x'))); await ohne.context().close();

  const alt = {}; for (let i = 0; i < 3000; i++) alt['alt-' + i] = { status: 'signiert', signatur: 'A' + i, signaturzaehler: i, tseSeriennummer: 'S0', gemeldet: true }; alt['wartet'] = { status: 'ausstehend', seit: 'x' };
  const s = await oeffnen(true, { kc_tse_signaturen_v1: alt, kc_tse_offen_v1: [{ transaktionId: 'alt-7', seit: 'x', letzterVersuch: new Date().toISOString() }] });
  const u = await s.evaluate(() => ({ alt: localStorage.getItem('kc_tse_signaturen_v1'), n: Object.values(KCTseRelay.signaturen()).filter((e) => e.status === 'signiert').length, e: KCTseRelay.status('alt-2999')?.signatur, offen: KCTseRelay.offene().length }));
  p('Umzug: 3.000 alte Signaturen übernommen, alte Liste weg, Signiertes nicht mehr offen', u.alt === null && u.n === 3000 && u.e === 'A2999' && u.offen === 0, u);
  const z = await s.evaluate((r) => { const t = performance.now(); KCTseRelay.signiereVorgang(r); return performance.now() - t; }, bon('b1')); await fertig(s, 'b1');
  p('Verkauf wartet nicht (unter 50 ms), Signatur ist da, nichts offen', z < 50 && (await s.evaluate(() => JSON.parse(localStorage.getItem('kc_tse_offen_v1')).length)) === 0, z);
  await neu(s); p('nach dem Neustart: alte und neue Signaturen da', await s.evaluate(() => KCTseRelay.status('b1')?.signatur === 'SIG-b1' && KCTseRelay.status('alt-0')?.signatur === 'A0'));

  // Speichern scheitert: Der Vorgang bleibt auf der Nachtrage-Liste, der nächste Versuch speichert.
  await s.evaluate(() => { window.echtPut = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function () { throw new Error('voll'); }; });
  await s.evaluate((r) => KCTseRelay.signiereVorgang(r), bon('b2')); await fertig(s, 'b2');
  const v = await s.evaluate(() => ({ roh: JSON.parse(localStorage.getItem('kc_tse_offen_v1')).map((e) => e.transaktionId), bon: KCTseRelay.belegAngaben({ transactionId: 'b2' })?.pruefwert }));
  p('Speichern scheitert: Vorgang bleibt vorgemerkt, der Bon hat die Signatur trotzdem', v.roh.join() === 'b2' && v.bon === 'SIG-b2', v);
  await neu(s); await s.evaluate(() => KCTseRelay.nachtragen()); await s.evaluate(async () => { for (let i = 0; i < 40 && KCTseRelay.offene().length; i++) await new Promise((r) => setTimeout(r, 200)); if (KCTseRelay.offene().length) { await new Promise((r) => setTimeout(r, 5000)); await KCTseRelay.nachtragen(); } await KCTseRelay.bereit(); });
  p('Absturz vor dem Speichern: nach dem Neustart wird die Signatur neu geholt', await s.evaluate(() => KCTseRelay.status('b2')?.signatur === 'SIG-b2' && KCTseRelay.offene().length === 0));
  await s.evaluate(() => { window.echtPut = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function () { throw new Error('voll'); }; }); await s.evaluate((r) => KCTseRelay.signiereVorgang(r), bon('b3')); await fertig(s, 'b3');
  const vorher = anfragen; await s.evaluate(async () => { IDBObjectStore.prototype.put = window.echtPut; await KCTseRelay.nachtragen(); await KCTseRelay.bereit(); });
  p('Speicher wieder frei: gespeichert ohne zweite Anfrage an die TSE', anfragen === vorher && await s.evaluate(() => JSON.parse(localStorage.getItem('kc_tse_offen_v1')).length === 0));
  geht = false; await s.evaluate((r) => KCTseRelay.signiereVorgang(r), bon('b4')); await s.waitForTimeout(500);
  p('Dienst weg: ausstehend, der Bon nennt den Ausfall', await s.evaluate(() => KCTseRelay.status('b4').status === 'ausstehend' && KCTseRelay.belegAngaben({ transactionId: 'b4' }).ausfall === true));
  await s.evaluate(async () => { await KCTseRelay.allesLoeschen(); });
  p('Fern-Löschen: Datenbank und Arbeitskopie leer', await s.evaluate(async () => !(await indexedDB.databases()).some((d) => d.name === 'kc_tse_v1') && KCTseRelay.status('b1') === null && KCTseRelay.status('alt-0') === null));
  p('keine Skriptfehler', !s.js.length, s.js);
  await b.close(); srv.close(); console.log(f ? `\n${f} von ${n} Prüfungen FEHLGESCHLAGEN` : `\nALLES OK (${n} Prüfungen)`); process.exit(f ? 1 : 0);
})().catch((e) => { console.error('ABBRUCH', e); process.exit(1); });
