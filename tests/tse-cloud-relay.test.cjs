/* KC-TSE-CLOUD-RELAY: Cloud-Relay (cloudflare/kc-tse-relay) gegen einen Nachbau der fiskaly-API.
   Teil 1 prueft die Schnittstelle des Dienstes direkt. Teil 2 laesst die echte Kasse im Browser
   einen Verkauf abschliessen und prueft, dass Signatur, Stammdaten und Pruef-QR-Code ankommen.
   Mit einer echten TSE ist damit nichts bewiesen. */
const http = require('http'), fs = require('fs'), path = require('path');
const { pathToFileURL } = require('url');
const { erzeugeNachbau } = require('./tse-cloud-relay-fiskaly-nachbau.cjs');
const WURZEL = path.join(__dirname, '..');
const RELAY = path.join(WURZEL, 'cloudflare', 'kc-tse-relay', 'src');
const TSS = '0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d';
const TOKEN = 'relay-geheim-456';
let fehler = 0; const pruefe = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) fehler++; };

(async () => {
  const { erzeugeBearbeiter } = await import(pathToFileURL(path.join(RELAY, 'index.js')));
  const { kassenKennung, vorgangsKennung, istUuid } = await import(pathToFileURL(path.join(RELAY, 'kennungen.js')));
  const kasse1 = await kassenKennung(TSS, 'KASSE-01');
  const nachbau = erzeugeNachbau({ tssId: TSS, kassen: [kasse1] });
  const env = { TSE_ANBIETER: 'fiskaly', FISKALY_UMGEBUNG: 'TEST', FISKALY_API_KEY: 'test_key', FISKALY_API_SECRET: 'test_secret', FISKALY_TSS_ID: TSS, RELAY_TOKEN: TOKEN };
  const neu = (e = env) => erzeugeBearbeiter(e, { fetchFn: nachbau.fetchFn });
  let dienst = neu();
  const ruf = async (pfad, { methode = 'GET', body, token = TOKEN, herkunft, d = dienst } = {}) => {
    const kopf = {}; if (token) kopf.Authorization = 'Bearer ' + token; if (body) kopf['Content-Type'] = 'application/json'; if (herkunft) kopf.Origin = herkunft;
    const r = await d(new Request('https://relay.test' + pfad, { method: methode, headers: kopf, body: body ? JSON.stringify(body) : undefined }), null);
    return { http: r.status, kopf: r.headers, daten: r.status === 204 ? null : await r.json() };
  };
  const anfrage = (id, mehr = {}) => ({ transaktionId: id, kasseId: 'KASSE-01', vorgangsart: 'Kassenbeleg-V1', startzeit: '2026-12-23T10:00:00.000Z', endzeit: '2026-12-23T10:00:05.000Z', betragCent: 1250, vorgangsdaten: 'Beleg^5.50_7.00_0.00_0.00_0.00^12.50:Bar', ...mehr });
  const z = nachbau.zustand;

  // ---------------- Teil 1: Schnittstelle ----------------
  {
    const h = await ruf('/health', { token: null });
    pruefe('health: ohne Passwort, TSE verfügbar, Testumgebung sichtbar', h.http === 200 && h.daten.ok === true && h.daten.tseVerfuegbar === true && h.daten.warteschlangeLaenge === 0 && h.daten.umgebung === 'TEST', JSON.stringify(h.daten));
    pruefe('health verrät keine Zugangsdaten', !/test_key|test_secret|relay-geheim/.test(JSON.stringify(h.daten)));
    const o = await ruf('/signieren', { methode: 'OPTIONS', token: null, herkunft: 'http://192.168.8.10:8080' });
    pruefe('Preflight (OPTIONS) mit CORS-Köpfen', o.http === 204 && o.kopf.get('Access-Control-Allow-Origin') === '*' && /Authorization/.test(o.kopf.get('Access-Control-Allow-Headers')));
    pruefe('ohne Passwort: 401', (await ruf('/signieren', { methode: 'POST', body: anfrage('a'), token: null })).http === 401);
    pruefe('falsches Passwort: 401', (await ruf('/warteschlange', { token: 'falsch' })).http === 401);
    pruefe('401 löst keinen Aufruf bei fiskaly aus', !z.aufrufe.some((a) => /\/tx\//.test(a.pfad)));
  }
  const id1 = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  {
    const r = await ruf('/signieren', { methode: 'POST', body: anfrage(id1) });
    const d = r.daten;
    pruefe('signieren: 200 mit Signatur, Zähler und Nummer als Zahl', r.http === 200 && d.ok === true && !!d.signatur && Number.isInteger(d.signaturzaehler) && Number.isInteger(d.transaktionsnummer) && d.tseSeriennummer === 'nachbau-serie-0001', JSON.stringify(d).slice(0, 200));
    pruefe('Zeiten der TSE als ISO-Text', /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(d.tseStartzeit) && /Z$/.test(d.tseEndzeit), d.tseStartzeit);
    pruefe('Stammdaten vollständig, Zertifikat auf zwei Felder geteilt', d.tse.signaturAlgorithmus === 'ecdsa-plain-SHA384' && d.tse.zeitformat === 'unixTime' && d.tse.vorgangsdatenKodierung === 'UTF-8' && d.tse.publicKey === 'PUBKEYnachbau' && d.tse.zertifikat.length === 1000 && d.tse.zertifikat2.length === 700);
    const ende = z.aufrufe.filter((a) => a.methode === 'PUT' && a.body.state === 'FINISHED').pop();
    pruefe('fiskaly bekommt genau den Text der Kasse (raw, Base64)', ende && ende.body.schema.raw.process_type === 'Kassenbeleg-V1' && Buffer.from(ende.body.schema.raw.process_data, 'base64').toString() === 'Beleg^5.50_7.00_0.00_0.00_0.00^12.50:Bar');
    pruefe('Vorgangskennung der Kasse wird unverändert verwendet', ende && ende.pfad.endsWith('/tx/' + id1) && ende.body.client_id === kasse1);
    pruefe('Antwort kennzeichnet die Testumgebung', d.umgebung === 'TEST');

    for (const art of ['gleich', 'konflikt']) {
      z.doppelt = art;
      const vorher = z.zaehler;
      const w = await ruf('/signieren', { methode: 'POST', body: anfrage(id1) });
      pruefe(`Wiederholung (${art}): dieselbe Signatur, nicht neu signiert`, w.http === 200 && w.daten.signatur === d.signatur && w.daten.signaturzaehler === d.signaturzaehler && z.zaehler === vorher, `${w.http} ${JSON.stringify(w.daten).slice(0, 120)}`);
    }
    z.doppelt = 'gleich';
  }
  {
    // Abbruch zwischen Beginnen und Beenden: der naechste Versuch beendet denselben Vorgang.
    const id = 'bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee';
    z.tx.set(id, { id, number: ++z.nummer, state: 'ACTIVE', client: kasse1, revision: 1, start: Math.floor(Date.now() / 1000) });
    const r = await ruf('/signieren', { methode: 'POST', body: anfrage(id) });
    pruefe('halb fertiger Vorgang wird beendet statt doppelt angelegt', r.http === 200 && !!r.daten.signatur && z.tx.get(id).revision === 2 && r.daten.transaktionsnummer === z.tx.get(id).number);
    const alt = await ruf('/signieren', { methode: 'POST', body: anfrage('legacy-4711') });
    pruefe('Kennung ohne UUID-Form wird gleichbleibend umgerechnet', alt.http === 200 && istUuid(await vorgangsKennung('legacy-4711')) && z.tx.has(await vorgangsKennung('legacy-4711')));
  }
  {
    const ohne = anfrage('cccccccc-bbbb-4ccc-8ddd-eeeeeeeeeeee'); delete ohne.vorgangsdaten;
    const vorher = z.aufrufe.length;
    const r = await ruf('/signieren', { methode: 'POST', body: ohne });
    pruefe('ohne Vorgangsdaten: 422, nichts wird signiert oder geraten', r.http === 422 && r.daten.grund === 'vorgangsdaten_fehlen' && z.aufrufe.length === vorher);
    pruefe('fremde Vorgangsart: 400', (await ruf('/signieren', { methode: 'POST', body: anfrage('x', { vorgangsart: 'Bestellung-V1' }) })).http === 400);
    pruefe('unlesbare Anfrage: 400', (await dienst(new Request('https://relay.test/signieren', { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN }, body: '{kaputt' }), null)).status === 400);
    const fremd = await ruf('/signieren', { methode: 'POST', body: anfrage('dddddddd-bbbb-4ccc-8ddd-eeeeeeeeeeee', { kasseId: 'KASSE-99' }) });
    pruefe('nicht angemeldete Kasse: 409 mit klarem Grund', fremd.http === 409 && fremd.daten.grund === 'kasse_nicht_an_tse_angemeldet', JSON.stringify(fremd.daten));
  }
  {
    const id = 'eeeeeeee-bbbb-4ccc-8ddd-eeeeeeeeeeee';
    for (const modus of ['netz_weg', 'stoerung']) {
      z.modus = modus;
      const r = await ruf('/signieren', { methode: 'POST', body: anfrage(id) });
      pruefe(`fiskaly ${modus}: 503 tse_nicht_erreichbar`, r.http === 503 && r.daten.ok === false && r.daten.grund === 'tse_nicht_erreichbar' && r.daten.inWarteschlangeGestellt === false, JSON.stringify(r.daten));
    }
    z.modus = 'netz_weg';
    const h = await ruf('/health', { token: null, d: neu() });
    pruefe('health bei Ausfall: Dienst ok, TSE NICHT verfügbar', h.http === 200 && h.daten.ok === true && h.daten.tseVerfuegbar === false);
    z.modus = 'ok';
    const r = await ruf('/signieren', { methode: 'POST', body: anfrage(id) });
    pruefe('nach dem Ausfall: Nachtragen gelingt', r.http === 200 && !!r.daten.signatur);
    z.tokenGueltig = false;
    const t = await ruf('/signieren', { methode: 'POST', body: anfrage('ffffffff-bbbb-4ccc-8ddd-eeeeeeeeeeee') });
    pruefe('abgelaufener fiskaly-Zugang wird einmal erneuert', t.http === 200 && !!t.daten.signatur);
    z.tssZustand = 'DISABLED';
    const aus = await ruf('/health', { token: null, d: neu() });
    pruefe('TSE außer Betrieb: health meldet nicht verfügbar', aus.daten.tseVerfuegbar === false && aus.daten.grund === 'tse_zustand_disabled', JSON.stringify(aus.daten));
    z.tssZustand = 'INITIALIZED';
  }
  {
    const ws = await ruf('/warteschlange'), v = await ruf('/warteschlange/verarbeiten', { methode: 'POST' });
    pruefe('Warteschlange: leer, nichts zu verarbeiten', ws.http === 200 && Array.isArray(ws.daten.offen) && ws.daten.offen.length === 0 && v.daten.verarbeitet === 0 && v.daten.weiterhinOffen === 0);
    pruefe('unbekannter Pfad: 404', (await ruf('/irgendwas')).http === 404);
    const leer = neu({ ...env, FISKALY_API_SECRET: '' });
    const h = await ruf('/health', { token: null, d: leer }), s = await ruf('/signieren', { methode: 'POST', body: anfrage('x1'), d: leer });
    pruefe('nicht eingerichtet: TSE nicht verfügbar, signieren 503', h.daten.tseVerfuegbar === false && s.http === 503 && s.daten.grund === 'tse_nicht_eingerichtet');
    const unb = neu({ ...env, TSE_ANBIETER: 'gibtsnicht' });
    pruefe('unbekannter Anbieter: nie als verfügbar gemeldet', (await ruf('/health', { token: null, d: unb })).daten.tseVerfuegbar === false);
    pruefe('ohne hinterlegtes Passwort ist alles gesperrt', (await ruf('/warteschlange', { token: '', d: neu({ ...env, RELAY_TOKEN: '' }) })).http === 401);
    const eng = neu({ ...env, ERLAUBTE_HERKUNFT: 'https://kasse.example' });
    const ja = await ruf('/health', { token: null, d: eng, herkunft: 'https://kasse.example' }), nein = await ruf('/health', { token: null, d: eng, herkunft: 'https://fremd.example' });
    pruefe('eingeschränkte Herkunft: nur die erlaubte bekommt den CORS-Kopf', ja.kopf.get('Access-Control-Allow-Origin') === 'https://kasse.example' && nein.kopf.get('Access-Control-Allow-Origin') === null);
    const quellen = fs.readdirSync(RELAY, { recursive: true }).filter((f) => /\.js$/.test(f)).map((f) => fs.readFileSync(path.join(RELAY, f), 'utf8')).join('\n') + fs.readFileSync(path.join(RELAY, '..', 'wrangler.toml'), 'utf8');
    pruefe('keine Zugangsdaten im Quelltext oder in wrangler.toml', !/api_secret\s*[:=]\s*['"][^'"]+['"]/i.test(quellen) && !/^\s*(RELAY_TOKEN|FISKALY_API_KEY|FISKALY_API_SECRET)\s*=/m.test(quellen));
  }

  // ---------------- Teil 2: echte Kasse im Browser -> Relay -> Nachbau ----------------
  let chromium; try { chromium = require('playwright').chromium; } catch (e) { console.log('  Teil 2 übersprungen: Playwright nicht installiert'); if (fehler) process.exit(1); return; }
  const KASSE_PORT = 8751, RELAY_PORT = 8752;
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
  const seiten = http.createServer((q, r) => { const p = path.join(WURZEL, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end('x'); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
  dienst = neu();
  const relay = http.createServer((q, r) => {
    const teile = []; q.on('data', (c) => teile.push(c)); q.on('end', async () => {
      const body = Buffer.concat(teile);
      const antwort = await dienst(new Request(`http://127.0.0.1:${RELAY_PORT}${q.url}`, { method: q.method, headers: q.headers, body: body.length ? body : undefined }), null);
      r.writeHead(antwort.status, Object.fromEntries(antwort.headers)); r.end(Buffer.from(await antwort.arrayBuffer()));
    });
  });
  await new Promise((r) => seiten.listen(KASSE_PORT, r)); await new Promise((r) => relay.listen(RELAY_PORT, '127.0.0.1', r));
  const b = await chromium.launch();
  try {
    const master = { registerId: 'KASSE-01', pinLockEnabled: false, tseEntwicklungAktiv: true, tseRelayAdresse: `http://127.0.0.1:${RELAY_PORT}` };
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => console.log('PAGEERROR:', e.message));
    await p.addInitScript(([m, t]) => { if (!sessionStorage.getItem('kc_test_init')) { sessionStorage.setItem('kc_test_init', '1'); localStorage.setItem('kc_master_v040', JSON.stringify(m)); localStorage.setItem('kc_offers_v100', '[]'); localStorage.setItem('kc_tse_relay_token_v1', t); } }, [master, TOKEN]);
    await p.goto(`http://127.0.0.1:${KASSE_PORT}/pos/index.html`); await p.waitForTimeout(1400);
    await p.evaluate(() => { const k = [...document.querySelectorAll('button')].find((x) => /KASSE STARTEN/i.test(x.textContent)); if (k) k.click(); });
    await p.waitForTimeout(1200);
    const test = await p.evaluate(() => KCTseRelay.verbindungTesten());
    pruefe('Kasse: „Verbindung testen“ erreicht das Cloud-Relay', test.ok === true && test.tseVerfuegbar === true && test.warteschlangeLaenge === 0, JSON.stringify(test));
    const verkaufe = async () => {
      await p.evaluate(() => document.querySelector('.product-tile')?.click()); await p.waitForTimeout(250);
      await p.evaluate(() => new Promise((fertig, fehl) => { const vorher = readTransactions().length, t0 = performance.now(); document.getElementById('payBtn').click(); const warte = () => { if (readTransactions().length > vorher && state.cart.length === 0 && !state.saleInProgress) return fertig(); if (performance.now() - t0 > 5000) return fehl(new Error('Verkauf nicht abgeschlossen')); setTimeout(warte, 5); }; warte(); }));
      const rec = await p.evaluate(() => { const r = readTransactions(); return r[r.length - 1]; });
      await p.evaluate(() => { const d = document.getElementById('messageDialog'); if (d?.open) d.close(); document.getElementById('kcBonFrage')?.remove(); });
      return rec;
    };
    const rec = await verkaufe();
    await p.waitForTimeout(900);
    const e = await p.evaluate((id) => KCTseRelay.status(id), rec.transactionId);
    pruefe('Kasse: Verkauf wird über das Cloud-Relay signiert', e && e.status === 'signiert' && !!e.signatur && e.tseSeriennummer === 'nachbau-serie-0001' && Number.isFinite(e.signaturzaehler) && Number.isFinite(e.transaktionsnummer), JSON.stringify(e).slice(0, 200));
    pruefe('Kasse: Zeiten der TSE stehen an der Signatur', e && /Z$/.test(e.startzeit) && e.startzeit !== rec.startTime, e && e.startzeit);
    const stamm = await p.evaluate(() => JSON.parse(localStorage.getItem('kc_tse_stamm_v1') || '{}')['nachbau-serie-0001']);
    pruefe('Kasse: Stammdaten für den Finanzamt-Export vollständig', stamm && ['signaturAlgorithmus', 'zeitformat', 'vorgangsdatenKodierung', 'publicKey', 'zertifikat', 'zertifikat2'].every((f) => !!stamm[f]) && (stamm.zertifikat + stamm.zertifikat2).length === 1700, JSON.stringify(stamm || {}).slice(0, 160));
    const bon = await p.evaluate((r) => KCTseRelay.belegAngaben(r), rec);
    // r196 (PRUEFUNG_ACHT T4): Signatur der Testumgebung ohne amtlichen QR-Code. Dieselbe Signatur ohne die Kennzeichnung „TEST“ bekommt ihn.
    pruefe('Kasse: Bon bekommt TSE-Angaben, Testumgebung ohne Prüf-QR-Code', bon && !bon.ausfall && bon.test === true && bon.qr === null && !!bon.pruefwert, JSON.stringify(bon));
    const echt = await p.evaluate(async (r) => { const { umgebung, ...e } = KCTseRelay.status(r.transactionId), r2 = { ...r, transactionId: r.transactionId + '-echt' }; localStorage.setItem('kc_tse_signaturen_v1', JSON.stringify({ [r2.transactionId]: { ...e, gemeldet: true } })); await KCTseRelay.neuLaden(); return KCTseRelay.belegAngaben(r2); }, rec);
    pruefe('Kasse: Prüf-QR-Code im Echtbetrieb', typeof echt.qr === 'string' && echt.qr.startsWith('V0;KASSE-01;Kassenbeleg-V1;Beleg^') && echt.qr.endsWith(';PUBKEYnachbau'), echt.qr);
    pruefe('Kasse: nichts offen', (await p.evaluate(() => KCTseRelay.offene().length)) === 0);
    pruefe('Kasse: Bon-Prüfkette bleibt gültig', (await p.evaluate(async () => inspectLedger(readTransactions(), 'Umsatz'))).status === 'pass');

    // fiskaly faellt aus: Verkauf laeuft weiter, Vorgang bleibt offen, wird spaeter nachgetragen.
    z.modus = 'netz_weg';
    const rec2 = await verkaufe();
    await p.waitForTimeout(900);
    pruefe('Ausfall: Verkauf abgeschlossen, Vorgang als ausstehend geführt', rec2.type === 'sale' && (await p.evaluate((id) => KCTseRelay.status(id).status, rec2.transactionId)) === 'ausstehend' && (await p.evaluate(() => KCTseRelay.offene().length)) === 1);
    pruefe('Ausfall: Bon weist den Ausfall aus', (await p.evaluate((r) => KCTseRelay.belegAngaben(r), rec2)).ausfall === true);
    z.modus = 'ok'; dienst = neu();
    await p.waitForTimeout(4200); // Fenster, in dem der erste Versuch noch als "in Arbeit" gilt
    const runde = await p.evaluate(() => KCTseRelay.nachtragen());
    pruefe('Nachtragen über die Kasse: Signatur kommt nach', runde && runde.erreichbar && runde.signiert === 1 && (await p.evaluate((id) => KCTseRelay.status(id).status, rec2.transactionId)) === 'signiert', JSON.stringify(runde));
    pruefe('jeder Vorgang genau einmal signiert', [...z.tx.values()].filter((t) => t.state === 'FINISHED' && [rec.transactionId, rec2.transactionId].includes(t.id)).length === 2);
    await ctx.close();
  } finally { await b.close(); seiten.close(); relay.closeAllConnections?.(); relay.close(); }
  console.log(fehler ? `\n${fehler} FEHLER` : '\nAlle Prüfpunkte bestanden.');
  process.exit(fehler ? 1 : 0);
})().catch((e) => { console.error('Testlauf abgebrochen:', e); process.exit(1); });
