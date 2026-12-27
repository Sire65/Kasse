/* r196 – Befunde T1 bis T11 aus PRUEFUNG_ACHT.md. Nur gegen Nachbauten, mit einer echten TSE ist damit nichts bewiesen.
   Aufruf: node tests/tse-pruefung-acht.test.cjs */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), { spawn } = require('child_process'), { pathToFileURL } = require('url');
const { erzeugeNachbau } = require('./tse-cloud-relay-fiskaly-nachbau.cjs'); const H = require('./hilfe-kasse-browser.cjs'); const pr = H.pruefer(4);
const W = path.join(__dirname, '..'), DIENST = path.join(W, 'cloudflare', 'kc-tse-relay'), TSS_A = '0a000000-0000-4000-8000-00000000000a', TSS_B = '0b000000-0000-4000-8000-00000000000b';
pr('Test läuft in der Kassen-Prüfung (CI)', H.lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/tse-pruefung-acht.test.cjs'));

async function dienstTeil() {
  const lade = (d) => import(pathToFileURL(path.join(DIENST, 'src', d)));
  const { erzeugeBearbeiter } = await lade('index.js'), { kassenKennung } = await lade('kennungen.js'), { pruefeListe } = await lade('konfig-speicher.js');
  const A = erzeugeNachbau({ apiKey: 'key-a', tssId: TSS_A, kassen: [await kassenKennung(TSS_A, 'K1')] }), B = erzeugeNachbau({ apiKey: 'key-b', tssId: TSS_B, kassen: [await kassenKennung(TSS_B, 'K1')] });
  const fetchFn = (a, o = {}) => (a.endsWith('/auth') ? (JSON.parse(o.body).api_key === 'key-a' ? A : B) : a.includes(TSS_A) ? A : B).fetchFn(a, o);
  const kv = new Map(); let uhr = Date.now(), kvWeg = '', lfd = 0;
  const env = { RELAY_TOKEN: 'kasse', VERWALTUNG_TOKEN: 'verwaltung', KONFIG_SCHLUESSEL: 's1', TSE_KONFIG: {
    get: async (k) => { if (kvWeg.includes('lesen') && k.startsWith('tx:')) throw new Error('KV'); return kv.has(k) ? kv.get(k) : null; }, put: async (k, v) => { if (kvWeg.includes('schreiben') && k.startsWith('tx:')) throw new Error('KV'); kv.set(k, String(v)); } } };
  const neu = (e = env) => erzeugeBearbeiter(e, { fetchFn, jetzt: () => uhr }); let d = neu();
  const ruf = async (pfad, { m = 'GET', body, token = 'verwaltung', ip = '1.1.1.1', bei = d } = {}) => { const r = await bei(new Request('https://relay.test' + pfad, { method: m, headers: { Authorization: 'Bearer ' + token, 'CF-Connecting-IP': ip }, body: body ? JSON.stringify(body) : undefined }), null); return { http: r.status, daten: await r.json() }; };
  const id = () => `${String(++lfd).padStart(8, '0')}-0000-4000-8000-000000000000`;
  const VD = 'Beleg^1.00_0.00_0.00_0.00_0.00^1.00:Bar', sign = (tx, vd = VD, o = {}) => ruf('/signieren', { m: 'POST', token: 'kasse', body: { transaktionId: tx, kasseId: 'K1', vorgangsart: 'Kassenbeleg-V1', vorgangsdaten: vd }, ...o });
  const f = (n, tss, aktiv = true) => ({ id: n, art: 'fiskaly', name: n, aktiv, umgebung: 'TEST', einstellung: { tssId: tss }, geheim: { apiKey: n === 'a' ? 'key-a' : 'key-b', apiSecret: 'test_secret' } });
  const put = (liste, mehr = {}) => ruf('/verwaltung/anbieter', { m: 'PUT', body: { anbieter: liste, ...mehr } });
  await put([f('a', TSS_A), f('b', TSS_B)]);

  // T2
  A.zustand.modus = 'netz_weg'; const t1 = id(); const r1 = await sign(t1); A.zustand.modus = 'ok'; uhr += 31000;
  await put([f('a', TSS_A), f('b', TSS_B, false)]); const w1 = await sign(t1);
  pr('T2: signierter Vorgang wird nicht noch einmal signiert, wenn der Ersatzanbieter ausgeschaltet ist', r1.daten.anbieter === 'b' && w1.http === 503 && !A.zustand.tx.has(t1), JSON.stringify(w1.daten));
  await put([f('a', TSS_A), f('b', TSS_B)]);
  A.zustand.modus = 'netz_weg'; kvWeg = 'schreiben'; const t2 = id(), r2 = await sign(t2);
  pr('T2: Merker lässt sich nicht schreiben – der Ersatzanbieter signiert nicht', r2.http === 503 && r2.daten.grund === 'merker_nicht_verfuegbar' && !B.zustand.tx.has(t2)); kvWeg = ''; A.zustand.modus = 'ok'; uhr += 31000;
  kvWeg = 'lesen'; const t3 = id(), r3 = await sign(t3); pr('T2: Merker nicht lesbar – es wird nicht signiert', r3.http === 503 && !A.zustand.tx.has(t3)); kvWeg = '';
  A.zustand.modus = 'netz_weg'; B.zustand.modus = 'antwort_weg'; const t4 = id(); await sign(t4); A.zustand.modus = B.zustand.modus = 'ok'; uhr += 31000; const w4 = await sign(t4);
  pr('T2: Antwort des Ersatzanbieters verloren – die Wiederholung bleibt bei ihm', w4.daten.anbieter === 'b' && !A.zustand.tx.has(t4), JSON.stringify(w4.daten).slice(0, 90));
  A.zustand.modus = B.zustand.modus = 'stoerung'; const t5 = id(); await sign(t5); A.zustand.modus = B.zustand.modus = 'ok'; uhr += 31000;
  pr('T2: beide gestört, nichts signiert – danach wieder der erste Anbieter', (await sign(t5)).daten.anbieter === 'a');

  // T5: nach dem Anmelden höchstens zwei Aufrufe nacheinander
  const frisch = neu(); A.zustand.verzoegerungMs = 150; const start = Date.now(); const r5 = await sign(id(), VD, { bei: frisch }); const dauer = Date.now() - start; A.zustand.verzoegerungMs = 0;
  pr('T5: erster Vorgang braucht drei statt vier Anbieter-Zeiten', r5.http === 200 && !!r5.daten.tse.publicKey && dauer < 4 * 150 - 20, dauer + ' ms');

  // T10
  const t6 = id(), r6 = await sign(t6), anders = await sign(t6, VD.replaceAll('1.00', '2.00')), gleich = await sign(t6);
  pr('T10: gleiche Kennung mit anderen Daten bekommt keine Signatur, mit gleichen dieselbe', anders.http === 422 && anders.daten.grund === 'vorgang_mit_anderen_daten_signiert' && !anders.daten.signatur && gleich.daten.signatur === r6.daten.signatur && gleich.daten.vorgangsdaten === VD, JSON.stringify(anders.daten));

  // T7, T8
  const stick = (adresse, geheim) => ({ id: 's', art: 'relay', name: 's', aktiv: true, umgebung: 'TEST', einstellung: { adresse }, geheim }), alt = pruefeListe([stick('https://a.test', { token: 'geheim' })]).liste;
  pr('T7: neue Adresse verlangt das Passwort neu, gleiche Adresse behält es', pruefeListe([stick('https://b.test', {})], alt).fehler === 'geheimnis_neu_eingeben' && pruefeListe([stick('https://a.test', {})], alt).liste[0].geheim.token === 'geheim' && !pruefeListe([stick('https://b.test', { token: 'x' })], alt).fehler);
  const arten = []; for (const art of ['constructor', 'toString', '__proto__', '']) arten.push((await put([{ id: 'x', art, umgebung: 'TEST', aktiv: true }])).daten.grund);
  pr('T8: „constructor“ und „toString“ sind unbekannte Arten, kein Absturz', arten.every((g) => g === 'art_unbekannt'), arten.join());

  // T9
  A.zustand.modus = B.zustand.modus = 'netz_weg'; const kaputt = neu(); await ruf('/health', { bei: kaputt }); const vor = A.zustand.aufrufe.length; await ruf('/health', { bei: kaputt }); const dazwischen = A.zustand.aufrufe.length;
  A.zustand.modus = B.zustand.modus = 'ok'; uhr += 11000; const wieder = await ruf('/health', { bei: kaputt });
  pr('T9: Ausfall wird 10 Sekunden gemerkt, danach neu gefragt', vor === dazwischen && wieder.daten.tseVerfuegbar === true);
  for (let i = 0; i < 10; i++) await ruf('/verwaltung/anbieter', { token: 'falsch' + i, ip: '9.9.9.9' });
  const zu = await ruf('/verwaltung/anbieter', { ip: '9.9.9.9' }), andere = await ruf('/verwaltung/anbieter', { ip: '8.8.8.8' }), kasse = await sign(id(), VD, { ip: '9.9.9.9' }); uhr += 5 * 60000 + 1; const auf = await ruf('/verwaltung/anbieter', { ip: '9.9.9.9' });
  pr('T9: nach 10 falschen Passwörtern 5 Minuten Sperre – nur die Verwaltung, nur dieser Absender', zu.http === 429 && andere.http === 200 && kasse.http === 200 && auf.http === 200, [zu.http, andere.http, kasse.http, auf.http].join());

  // T6
  const fremd = neu({ ...env, KONFIG_SCHLUESSEL: 's2' }), h = await ruf('/health', { bei: fremd }), g = await ruf('/verwaltung/anbieter', { bei: fremd }), s6 = await sign(id(), VD, { bei: fremd });
  pr('T6: unlesbare Einstellungen – health und Signieren sagen es, die Verwaltung bleibt offen', h.http === 503 && h.daten.ok === false && s6.http === 503 && g.http === 200 && g.daten.quelle === 'unlesbar' && g.daten.gesamt.verfuegbar === false);
  const vorher = kv.get('anbieter-konfig-v1'), ohne = await ruf('/verwaltung/anbieter', { m: 'PUT', body: { anbieter: [f('a', TSS_A)] }, bei: fremd }), zur = await ruf('/verwaltung/anbieter/zuruecksetzen', { m: 'POST', bei: fremd });
  pr('T6: Ersetzen nur mit Bestätigung, kein Zurück auf einen unlesbaren Stand', ohne.http === 409 && ohne.daten.grund === 'einstellungen_unlesbar' && zur.http === 409 && kv.get('anbieter-konfig-v1') === vorher);
  const mit = await ruf('/verwaltung/anbieter', { m: 'PUT', body: { anbieter: [f('a', TSS_A)], bestaetigeUnlesbar: true }, bei: fremd });
  pr('T6: mit Bestätigung neu eingetragen, danach verfügbar', mit.http === 200 && (await ruf('/health', { bei: fremd })).daten.tseVerfuegbar === true);
}

// T3: das echte Einrichtungsprogramm gegen einen kleinen Nachbau; die Verbindung bricht an jeder Stelle einmal ab.
async function einrichtungTeil() {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-tse-')), tss = new Map(); let abbruch = '', pukWeg = false;
  const s = http.createServer((q, r) => { let t = ''; q.on('data', (c) => { t += c; }); q.on('end', () => {
    const b = t ? JSON.parse(t) : {}, was = `${q.method} ${q.url.replace(/[0-9a-f-]{36}/, 'X')}${b.state ? ' ' + b.state : ''}`, aus = (c, x) => { r.writeHead(c, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(x)); };
    if (was === abbruch && !pukWeg) return q.socket.destroy();
    const id = (q.url.match(/[0-9a-f-]{36}/) || [])[0], da = tss.get(id);
    let a = {};
    if (q.url === '/auth') a = { access_token: 't' };
    else if (q.method === 'PUT') { if (da) a = { state: da.state }; else { tss.set(id, { state: 'CREATED', puk: 'puk-' + id }); a = { state: 'CREATED', admin_puk: 'puk-' + id }; } }
    else if (q.url.endsWith('/admin')) { if (b.admin_puk !== da.puk) return aus(401, {}); da.pin = b.new_admin_pin; }
    else if (q.url.endsWith('/admin/auth')) { if (da.pin !== b.admin_pin) return aus(401, {}); }
    else if (q.method === 'PATCH') { da.state = b.state; a = { state: da.state, serial_number: 's' }; } else if (q.method === 'GET') a = { state: da.state, serial_number: 's' };
    if (was === abbruch && pukWeg) return q.socket.destroy();
    aus(200, a); }); });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const lauf = (o, ...arg) => new Promise((f) => { let t = ''; const k = spawn(process.execPath, [path.join(DIENST, 'einrichten.mjs'), 'tse-anlegen', ...arg], { env: { PATH: process.env.PATH, FISKALY_API_KEY: 'k', FISKALY_API_SECRET: 's', TSE_ADMIN_PIN: '123456', FISKALY_BASIS_ADRESSE: `http://127.0.0.1:${s.address().port}`, KC_TSE_ORDNER: o } }); k.stdout.on('data', (c) => { t += c; }); k.stderr.on('data', (c) => { t += c; }); k.on('close', (code) => f({ code, t })); });
  const schlecht = [];
  for (const stelle of ['PUT /tss/X', 'PATCH /tss/X UNINITIALIZED', 'PATCH /tss/X/admin', 'POST /tss/X/admin/auth', 'PATCH /tss/X INITIALIZED']) {
    const o = path.join(ordner, String(schlecht.length) + stelle.replace(/\W/g, '')), vor = tss.size; abbruch = stelle; const a = await lauf(o); abbruch = ''; const b = await lauf(o);
    if (a.code === 0 || b.code !== 0 || tss.size - vor !== 1 || [...tss.values()].pop().state !== 'INITIALIZED') schlecht.push(stelle + ': ' + b.t.slice(0, 200));
  }
  pr('T3: Abbruch an jeder Stelle – der zweite Lauf beendet dieselbe TSE', !schlecht.length, schlecht.join(' | '));
  const o = path.join(ordner, 'puk'); let n = tss.size; const gut = await lauf(o), datei = path.join(o, 'tse-test.json');
  pr('T3: PUK steht in einer Datei nur für den eigenen Benutzer, nicht auf dem Bildschirm', gut.code === 0 && /^puk-/.test(JSON.parse(fs.readFileSync(datei, 'utf8')).puk) && (fs.statSync(datei).mode & 0o77) === 0 && !/puk-[0-9a-f]/.test(gut.t));
  const noch = await lauf(o); pr('T3: keine zweite TSE aus Versehen', noch.code !== 0 && tss.size === n + 1 && /--weitere/.test(noch.t));
  const o2 = path.join(ordner, 'verloren'); n = tss.size; pukWeg = true; abbruch = 'PUT /tss/X'; await lauf(o2); abbruch = ''; const v = await lauf(o2);
  pr('T3: PUK unterwegs verloren – klare Meldung statt neuer TSE', v.code !== 0 && tss.size === n + 1 && /kein zweites Mal/.test(v.t), v.t.slice(-160));
  s.close(); fs.rmSync(ordner, { recursive: true, force: true });
}

async function kassenTeil() {
  await H.mitKasse(['pos'], async (p, seite, js) => {
    const ok = await p.evaluate(() => { const e = KCTseRelay.adresseErlaubt; return { gut: ['https://x.workers.dev', 'http://192.168.8.10:8765', 'http://10.0.0.2', 'http://172.16.0.1', 'http://127.0.0.1:1', 'http://localhost:1', 'http://minipc:8765', 'http://kasse.local'].filter((a) => !e(a)), schlecht: ['http://x.workers.dev', 'http://8.8.8.8', 'http://172.32.0.1', 'http://192.168.1.1.boese.de', 'ftp://192.168.8.10', 'unsinn'].filter(e) }; });
    pr('T11: http nur im eigenen Netz, sonst https', !ok.gut.length && !ok.schlecht.length, JSON.stringify(ok));
    const r = await p.evaluate(async () => {
      const gesendet = [], echt = window.fetch; let umgebung = 'TEST';
      window.fetch = async (u, o) => { const a = String(u); if (!a.startsWith('http://192.168.99.9')) return echt(u, o); const j = (s, b) => new Response(JSON.stringify(b), { status: s }); if (a.endsWith('/health')) return j(200, { ok: true, tseVerfuegbar: true }); if (a.includes('/warteschlange')) return j(200, { ok: true, offen: [] }); const d = JSON.parse(o.body); gesendet.push(d.transaktionId); return d.vorgangsdaten ? j(200, { ok: true, signatur: 'S', signaturzaehler: 1, transaktionsnummer: 1, tseSeriennummer: 'T', umgebung }) : j(422, { ok: false, grund: 'vorgangsdaten_fehlen' }); };
      const alt = new Date(Date.now() - 7200000).toISOString(), e = (id, vd) => ({ transaktionId: id, kasseId: 'K', vorgangsart: 'Kassenbeleg-V1', startzeit: alt, endzeit: alt, betragCent: 1, seit: alt, versuche: 1, letzterVersuch: alt, letzterFehler: 'x', ...(vd ? { vorgangsdaten: vd } : {}) });
      localStorage.setItem('kc_tse_offen_v1', JSON.stringify([...Array.from({ length: 25 }, (_, i) => e('entnahme-' + i)), e('verkauf-1', 'Beleg^x')]));
      state.master.tseRelayAdresse = 'http://192.168.99.9'; state.master.tseEntwicklungAktiv = true;
      await KCTseRelay.nachtragen(); await KCTseRelay.nachtragen(); const zwei = gesendet.length; await KCTseRelay.nachtragen();
      const rec = { transactionId: 'verkauf-1', registerId: 'K', time: alt, items: [], due: 1, bon: 1 }, a = KCTseRelay.belegAngaben(rec), text = digitalBonText(rec), druck = kcBonTse(rec, String);
      const aus = { zwei, drei: gesendet.length, offen: KCTseRelay.offene().length, status: KCTseRelay.status('verkauf-1')?.status, test: a.test, qr: a.qr, text: text.includes('TESTUMGEBUNG'), druck: druck.includes('TESTUMGEBUNG') };
      umgebung = 'LIVE'; localStorage.setItem('kc_tse_offen_v1', JSON.stringify([e('verkauf-2', 'Beleg^x')])); await KCTseRelay.nachtragen(); const l = { ...rec, transactionId: 'verkauf-2' };
      aus.live = KCTseRelay.status('verkauf-2')?.status === 'signiert' && !digitalBonText(l).includes('TESTUMGEBUNG') && !KCTseRelay.belegAngaben(l).test; state.master.tseEntwicklungAktiv = false; window.fetch = echt; return aus;
    });
    pr('T1: 25 abgelehnte Entnahmen halten einen Verkauf nicht mehr auf und bleiben sichtbar offen', r.status === 'signiert' && r.zwei === 26 && r.offen === 25, JSON.stringify(r));
    pr('T1: Abgelehntes wird nicht in jeder Runde neu geschickt', r.drei === r.zwei);
    pr('T4: Test-Signatur steht als solche auf Bon und digitalem Bon, ohne amtlichen QR-Code', r.test === true && r.qr === null && r.text && r.druck);
    pr('T4: Signatur aus dem Echtbetrieb ohne Testhinweis', r.live === true);
    pr('Kasse: keine Skriptfehler', !js.length, js.join(' | '));
  });
}
Promise.allSettled([dienstTeil(), einrichtungTeil(), kassenTeil()]).then((e) => { e.filter((x) => x.status === 'rejected').forEach((x) => pr('Ablauf ohne Abbruch', false, String(x.reason && x.reason.stack || x.reason).slice(0, 500))); pr.ende(); });
