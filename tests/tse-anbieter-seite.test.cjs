/* KC-PCM-TSE-ANBIETER: Seite „TSE-Anbieter“ im PC-Manager, echt im Browser gegen den TSE-Dienst
   (cloudflare/kc-tse-relay) mit Nachbau der fiskaly-API. Bilder: KC_TSA_SCREENSHOTS=<ordner>. */
try { require.resolve('playwright'); } catch (e) { console.log('  ueberspringen: Playwright nicht installiert'); process.exit(0); }
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const { pathToFileURL } = require('url');
const { erzeugeNachbau } = require('./tse-cloud-relay-fiskaly-nachbau.cjs');
const WURZEL = path.join(__dirname, '..'), RELAY = path.join(WURZEL, 'cloudflare', 'kc-tse-relay', 'src');
const BILDER = process.env.KC_TSA_SCREENSHOTS || '';
const SEITEN_PORT = 8761, RELAY_PORT = 8762, DIENST = `http://127.0.0.1:${RELAY_PORT}`;
const TSS_A = '0a000000-0000-4000-8000-00000000000a', TSS_B = '0b000000-0000-4000-8000-00000000000b', VERW = 'verwaltung-GEHEIM-9';
let fehler = 0; const pruefe = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) fehler++; };
const lies = (d) => fs.readFileSync(path.join(WURZEL, d), 'utf8');

(async () => {
  // ---- Einbindung (ohne Browser) ----
  const seite = lies('pc-manager/index.html'), modul = lies('pc-manager/kc-tse-anbieter.js');
  pruefe('Seite eingebunden: Menüpunkt, Bereich, Skript, Stil', seite.includes('data-view="tseanbieter"') && seite.includes('data-view-panel="tseanbieter"') && seite.includes('kc-tse-anbieter.js?build=1.0.0') && seite.includes('kc-tse-anbieter.css?build=1.0.0'));
  pruefe('Schulungs-Manager hat die Seite nicht (echte Zugangsdaten gehören nicht in die Übung)', !lies('schulung/pc-manager/index.html').includes('tseanbieter') && !fs.existsSync(path.join(WURZEL, 'schulung/pc-manager/kc-tse-anbieter.js')));
  pruefe('Modul legt nur die Adresse ab, kein Passwort und keine Zugangsdaten', (modul.match(/localStorage\.setItem\(/g) || []).length === 1 && /localStorage\.setItem\(LAGER_ADRESSE, adresse\)/.test(modul) && !/sessionStorage|indexedDB|document\.cookie/.test(modul));
  pruefe('kein Anbieter fest im Modul', !/fiskaly/i.test(modul.replace(/^\s*\/\/.*$/gm, '')));
  pruefe('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/tse-anbieter-seite.test.cjs'));

  const { erzeugeBearbeiter } = await import(pathToFileURL(path.join(RELAY, 'index.js')));
  const A = erzeugeNachbau({ apiKey: 'key-a', apiSecret: 'secret-a-GEHEIM', tssId: TSS_A }), B = erzeugeNachbau({ apiKey: 'key-b', apiSecret: 'secret-b-GEHEIM', tssId: TSS_B });
  const fetchFn = (adresse, opt = {}) => (adresse.endsWith('/auth') ? (JSON.parse(opt.body).api_key === 'key-a' ? A : B) : adresse.includes(TSS_A) ? A : B).fetchFn(adresse, opt);
  const kv = new Map();
  const env = { RELAY_TOKEN: 'kasse-x', VERWALTUNG_TOKEN: VERW, KONFIG_SCHLUESSEL: 'ablage-schluessel', TSE_KONFIG: { get: async (k) => (kv.has(k) ? kv.get(k) : null), put: async (k, v) => { kv.set(k, String(v)); } } };
  let dienst = erzeugeBearbeiter(env, { fetchFn });
  const gesehen = []; // alles, was der Dienst an den Browser zurückgibt
  const relay = http.createServer((q, r) => { const t = []; q.on('data', (c) => t.push(c)); q.on('end', async () => {
    const body = Buffer.concat(t);
    const a = await dienst(new Request(DIENST + q.url, { method: q.method, headers: q.headers, body: body.length ? body : undefined }), null);
    const text = Buffer.from(await a.arrayBuffer()); gesehen.push(text.toString());
    r.writeHead(a.status, Object.fromEntries(a.headers)); r.end(text);
  }); });
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
  const seiten = http.createServer((q, r) => { const p = path.join(WURZEL, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end('x'); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
  await new Promise((r) => seiten.listen(SEITEN_PORT, r)); await new Promise((r) => relay.listen(RELAY_PORT, '127.0.0.1', r));
  const b = await chromium.launch();
  try {
    const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: 'block' });
    const p = await ctx.newPage();
    const seitenfehler = []; p.on('pageerror', (e) => seitenfehler.push(e.message));
    const dialoge = []; let antwortDialog = true; p.on('dialog', (d) => { dialoge.push(d.message()); antwortDialog ? d.accept() : d.dismiss(); });
    await ctx.route('**/*', (q) => (/^http:\/\/127\.0\.0\.1:(8761|8762)\//.test(q.request().url()) ? q.continue() : q.abort()));
    await ctx.routeWebSocket(/.*/, (ws) => ws.close());
    await p.addInitScript(() => { if (!sessionStorage.getItem('x')) { sessionStorage.setItem('x', '1'); localStorage.setItem('kcm_sync', JSON.stringify({ mode: 'local', role: 'superadmin' })); } });
    await p.goto(`http://127.0.0.1:${SEITEN_PORT}/pc-manager/index.html`); await p.waitForTimeout(3000);
    await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); managerUnlocked = true; document.body.classList.remove('manager-locked'); });
    const vorher = seitenfehler.length;
    await p.evaluate(() => document.querySelector('[data-view="tseanbieter"]').click()); await p.waitForTimeout(300);
    const txt = (id) => p.evaluate((i) => document.getElementById(i).textContent, id);
    const sichtbar = (id) => p.evaluate((i) => { const e = document.getElementById(i); return !!e && !e.hidden && e.offsetParent !== null; }, id);
    const bild = async (name) => { if (BILDER) await p.screenshot({ path: path.join(BILDER, name), fullPage: true }); };
    pruefe('Seite öffnet sich über den Menüpunkt', await sichtbar('kcTsaVerbinden') && /TSE-Anbieter/.test(await p.evaluate(() => document.querySelector('[data-view-panel="tseanbieter"] h1').textContent)));
    pruefe('vor dem Verbinden: Zustand „unbekannt“, nicht „verfügbar“', /unbekannt/i.test(await txt('kcTsaGesamt')) && !(await sichtbar('kcTsaBereich')));
    pruefe('Hinweis „nicht für den Echtbetrieb freigegeben“ sichtbar', await p.evaluate(() => /nicht für den Echtbetrieb freigegeben/.test(document.querySelector('[data-view-panel="tseanbieter"] .kc-tsa-hinweis').textContent)));

    await p.fill('#kcTsaAdresse', 'http://192.168.8.20:8080'); await p.fill('#kcTsaPasswort', VERW); await p.click('#kcTsaVerbinden'); await p.waitForTimeout(200);
    pruefe('Adresse ohne https wird abgelehnt, nichts wird gesendet', /https/.test(await txt('kcTsaMeldung')) && gesehen.length === 0);
    await p.fill('#kcTsaAdresse', DIENST); await p.fill('#kcTsaPasswort', 'falsch'); await p.click('#kcTsaVerbinden'); await p.waitForTimeout(600);
    pruefe('falsches Passwort: klare Meldung, Bereich bleibt zu', /Passwort stimmt nicht/.test(await txt('kcTsaMeldung')) && !(await sichtbar('kcTsaBereich')));
    await p.fill('#kcTsaPasswort', VERW); await p.click('#kcTsaVerbinden'); await p.waitForTimeout(800);
    pruefe('verbunden: Bereich offen, Passwortfeld geleert', await sichtbar('kcTsaBereich') && (await p.inputValue('#kcTsaPasswort')) === '');
    pruefe('ohne Anbieter: „Kein Anbieter eingeschaltet“, nicht „verfügbar“', /Kein Anbieter eingeschaltet/.test(await txt('kcTsaGesamt')));
    pruefe('Auswahl der Arten kommt vom Dienst', (await p.evaluate(() => [...document.getElementById('kcTsaArt').options].map((o) => o.value).join())) === 'fiskaly,relay');
    await bild('1-verbunden.png');

    // ersten Anbieter eintragen
    const fuelle = (i, feld, wert) => p.fill(`[data-tsa-anbieter]:nth-of-type(${i + 1}) [data-tsa-feld="${feld}"]`, wert);
    await p.selectOption('#kcTsaArt', 'fiskaly'); await p.click('#kcTsaNeu');
    await fuelle(0, 'tssId', TSS_A); await fuelle(0, 'apiKey', 'key-a'); await fuelle(0, 'apiSecret', 'secret-a-GEHEIM');
    await p.check('[data-tsa-aktiv="0"]');
    pruefe('Speichern ist gesperrt, solange nicht geprüft wurde', await p.isDisabled('#kcTsaSpeichern'));
    pruefe('Geheimfelder sind Passwortfelder', (await p.getAttribute('[data-tsa-feld="apiSecret"]', 'type')) === 'password' && (await p.getAttribute('[data-tsa-feld="tssId"]', 'type')) === 'text');
    await p.click('#kcTsaPruefen'); await p.waitForTimeout(700);
    pruefe('Prüfen zeigt die Auswirkung und speichert nichts', /noch nicht gespeichert: 1 eingeschaltet, davon 1 erreichbar · Testumgebung/.test(await txt('kcTsaMeldung')) && !kv.has('anbieter-konfig-v1') && !(await p.isDisabled('#kcTsaSpeichern')), await txt('kcTsaMeldung'));
    await p.fill('[data-tsa-name="0"]', 'fiskaly Hauptkonto');
    pruefe('Änderung nach dem Prüfen sperrt das Speichern wieder', await p.isDisabled('#kcTsaSpeichern'));
    await p.click('#kcTsaPruefen'); await p.waitForTimeout(700); await p.click('#kcTsaSpeichern'); await p.waitForTimeout(1200);
    pruefe('Speichern: vom Dienst bestätigt, TSE verfügbar, Testumgebung genannt', /Gespeichert und vom Dienst bestätigt/.test(await txt('kcTsaMeldung')) && /TSE verfügbar.*fiskaly Hauptkonto.*Testumgebung/.test(await txt('kcTsaGesamt')) && kv.has('anbieter-konfig-v1'), await txt('kcTsaGesamt'));
    pruefe('nach dem Speichern: Geheimfelder leer, „hinterlegt“ als Hinweis', (await p.inputValue('[data-tsa-feld="apiSecret"]')) === '' && /hinterlegt/.test(await p.getAttribute('[data-tsa-feld="apiSecret"]', 'placeholder')));
    pruefe('Protokoll zeigt die Änderung', /Anbieter gespeichert/.test(await txt('kcTsaProtokoll')) && /fiskaly Hauptkonto \(Test, ein\)/.test(await txt('kcTsaProtokoll')));

    // zweiten Anbieter als Ersatz, Reihenfolge, Ausfall
    await p.click('#kcTsaNeu');
    await p.fill('[data-tsa-name="1"]', 'fiskaly Ersatzkonto'); await fuelle(1, 'tssId', TSS_B); await fuelle(1, 'apiKey', 'key-b'); await fuelle(1, 'apiSecret', 'secret-b-GEHEIM'); await p.check('[data-tsa-aktiv="1"]');
    await p.click('#kcTsaPruefen'); await p.waitForTimeout(700); await p.click('#kcTsaSpeichern'); await p.waitForTimeout(1200);
    pruefe('zweiter Anbieter gespeichert, ohne die Zugangsdaten des ersten neu einzugeben', /2 eingeschaltet, davon 2 erreichbar/.test(await txt('kcTsaMeldung')) && (await p.evaluate(() => document.querySelectorAll('.kc-tsa-marke.ok').length)) === 2, await txt('kcTsaMeldung'));
    await bild('2-zwei-anbieter.png');
    A.zustand.modus = 'netz_weg'; dienst = erzeugeBearbeiter(env, { fetchFn });
    await p.fill('#kcTsaPasswort', VERW); await p.click('#kcTsaVerbinden'); await p.waitForTimeout(900);
    pruefe('Ausfall des ersten: Seite zeigt Ersatzbetrieb und den ausgefallenen Anbieter rot', /Ersatzbetrieb.*fiskaly Ersatzkonto/.test(await txt('kcTsaGesamt')) && (await p.evaluate(() => document.querySelector('[data-tsa-anbieter="fiskaly"] .kc-tsa-marke.fehler')?.textContent)) === 'nicht erreichbar', await txt('kcTsaGesamt'));
    await bild('3-ersatzbetrieb.png');
    await p.click('[data-tsa-runter="0"]'); await p.click('#kcTsaPruefen'); await p.waitForTimeout(700); await p.click('#kcTsaSpeichern'); await p.waitForTimeout(1200);
    pruefe('Reihenfolge geändert: Ersatzkonto steht vorn und signiert regulär', (await p.evaluate(() => [...document.querySelectorAll('[data-tsa-anbieter]')].map((e) => e.dataset.tsaAnbieter).join())) === 'fiskaly-2,fiskaly' && /TSE verfügbar.*fiskaly Ersatzkonto/.test(await txt('kcTsaGesamt')));
    A.zustand.modus = 'ok';

    // Schranken
    const stand = kv.get('anbieter-konfig-v1');
    await p.selectOption('[data-tsa-umgebung="0"]', 'LIVE'); await p.click('#kcTsaPruefen'); await p.waitForTimeout(600);
    pruefe('Test und Echtbetrieb gemischt: verständliche Ablehnung', /Testumgebung und Echtbetrieb dürfen nicht gleichzeitig/.test(await txt('kcTsaMeldung')) && await p.isDisabled('#kcTsaSpeichern'));
    await p.selectOption('[data-tsa-umgebung="1"]', 'LIVE'); await p.click('#kcTsaPruefen'); await p.waitForTimeout(700);
    antwortDialog = false; dialoge.length = 0; await p.click('#kcTsaSpeichern'); await p.waitForTimeout(500);
    pruefe('abgebrochenes Eintragen: keine Erfolgsmeldung des PC-Managers', !(await p.evaluate(() => KCManagerMessages.history().slice(-1)[0]?.message || '')).includes('erfolgreich gespeichert'));
    pruefe('Echtbetrieb: Rückfrage; bei „Abbrechen“ wird nichts gespeichert', dialoge.length === 1 && /ECHTBETRIEB/.test(dialoge[0]) && /kostenpflichtig/.test(dialoge[0]) && kv.get('anbieter-konfig-v1') === stand);
    antwortDialog = true;
    await p.selectOption('[data-tsa-umgebung="0"]', 'TEST'); await p.selectOption('[data-tsa-umgebung="1"]', 'TEST');
    dialoge.length = 0; await p.click('#kcTsaZurueck'); await p.waitForTimeout(1200);
    pruefe('Vorherigen Stand wiederherstellen: Rückfrage, alte Reihenfolge ist zurück', dialoge.length === 1 && (await p.evaluate(() => [...document.querySelectorAll('[data-tsa-anbieter]')].map((e) => e.dataset.tsaAnbieter).join())) === 'fiskaly,fiskaly-2' && /wiederhergestellt/.test(await txt('kcTsaProtokoll')));

    // Geheimnisse
    const lager = await p.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
    pruefe('Browser-Speicher: weder Passwort noch Zugangsdaten, nur die Adresse', !/GEHEIM|key-a|key-b/.test(lager) && lager.includes(DIENST));
    pruefe('Dienst hat dem Browser nie ein Geheimnis zurückgegeben', !/GEHEIM|ablage-schluessel|kasse-x/.test(gesehen.join('|')) && gesehen.length > 10);
    pruefe('Seitenquelltext zeigt keine Geheimnisse', !/GEHEIM/.test(await p.content()));
    // gesperrter PC-Manager: Verbinden verlangt erst die Master-PIN
    await p.click('#kcTsaTrennen'); const n0 = gesehen.length;
    await p.evaluate(() => { managerUnlocked = false; }); await p.fill('#kcTsaPasswort', VERW); await p.evaluate(() => document.getElementById('kcTsaVerbinden').click()); await p.waitForTimeout(500);
    pruefe('gesperrter PC-Manager: Verbinden fragt die Master-PIN, nichts wird gesendet', (await p.evaluate(() => el('authDialog').open)) && gesehen.length === n0);
    await p.evaluate(() => { el('authDialog').close(); pendingAuth = null; managerUnlocked = true; document.body.classList.remove('manager-locked'); });
    await p.click('#kcTsaTrennen');
    pruefe('Trennen: Bereich zu, Passwort aus dem Arbeitsspeicher', !(await sichtbar('kcTsaBereich')) && (await p.evaluate(() => KCTseAnbieter.zustand().passwort)) === '' && /unbekannt/i.test(await txt('kcTsaGesamt')));
    pruefe('keine Skriptfehler durch die Seite', seitenfehler.length === vorher, seitenfehler.slice(vorher).join(' | '));
    await ctx.close();
    // Rolle Kassenwart: die Ansicht lässt sich nicht öffnen
    const c2 = await b.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: 'block' });
    await c2.route('**/*', (q) => (/^http:\/\/127\.0\.0\.1:(8761|8762)\//.test(q.request().url()) ? q.continue() : q.abort())); await c2.routeWebSocket(/.*/, (ws) => ws.close());
    const k = await c2.newPage(); k.on('dialog', (d) => d.accept().catch(() => {}));
    await k.addInitScript(() => { if (!sessionStorage.getItem('x')) { sessionStorage.setItem('x', '1'); localStorage.setItem('kcm_sync', JSON.stringify({ mode: 'local', role: 'cashier' })); } });
    await k.goto(`http://127.0.0.1:${SEITEN_PORT}/pc-manager/index.html`); await k.waitForTimeout(3000);
    const kw = await k.evaluate(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); managerUnlocked = true; document.body.classList.remove('manager-locked'); document.querySelector('.nav[data-view="tseanbieter"]').click(); return { ansicht: document.querySelector('.view.active')?.dataset.viewPanel, pin: el('authDialog').open }; });
    pruefe('Kassenwart: Seite bleibt zu, Master-PIN wird verlangt', kw.ansicht !== 'tseanbieter' && kw.pin === true, JSON.stringify(kw));
    await c2.close();
  } finally { await b.close(); seiten.close(); relay.closeAllConnections?.(); relay.close(); }
  console.log(fehler ? `\n${fehler} FEHLER` : '\nAlle Prüfpunkte bestanden.');
  process.exit(fehler ? 1 : 0);
})().catch((e) => { console.error('Testlauf abgebrochen:', e); process.exit(1); });
