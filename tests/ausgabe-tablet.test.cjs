/* KC-KASSE-AUSGABE-TABLET (Wunsch Hansi 07.12.2026): zweites Tablet im Stand-WLAN zeigt die Bons zum Fertigmachen.
 *
 * Entscheidungen, die hier geprüft werden:
 *   - Zuordnung frei wählbar: das Ausgabe-Tablet zeigt eine bestimmte Kasse oder alle.
 *   - Bon automatisch nach BAR ans Ausgabe-Tablet; nach „✓ AUSGEGEBEN“ kommt der nächste von selbst.
 *   - Der grüne Knopf bleibt: mit verbundenem Ausgabe-Tablet „📲 AN AUSGABE · n offen“, ohne wie bisher „🍽️ FERTIGMACHEN“.
 *   - Verbunden = meldet sich regelmäßig beim Stand-PC. Fällt es aus, schaltet die Kasse von selbst zurück.
 *   - Ausgegeben an einer Stelle gilt auch an der anderen. Kassieren hängt nie davon ab.
 *
 * Teil 1: Sammelstelle (ausgabe-stelle.js) mit nachgestellter Uhr.
 * Teil 2: der ganze Weg ECHT – run-manager-service.js wie KC_Manager_Start.cmd, echte Kassen-Dienste, echter Webserver,
 *         Browser als Kassen-Tablet (Adresse vom QR-Zettel) und als Ausgabe-Tablet (Adresse vom Ausgabe-Zettel).
 * Aufruf: node tests/ausgabe-tablet.test.cjs */
'use strict';
const path = require('path'), fs = require('fs'), os = require('os'), http = require('http');
const { spawn } = require('child_process');
const WURZEL = path.join(__dirname, '..');
const BACKEND = path.join(WURZEL, 'markt-kasse-suite', 'backend-source');
const lies = (p) => fs.readFileSync(path.join(WURZEL, p), 'utf8');
let rot = 0;
const p = (n, b, z = '') => { if (!b) { rot++; notiere('TEST', 'FEHLER: ' + n); } console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z !== '' ? '   [' + z + ']' : ''}`); };
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
async function bis(fn, ms = 15000, takt = 250) { const ende = Date.now() + ms; let w; while (Date.now() < ende) { w = await fn(); if (w) return w; await warte(takt); } return w; }

// ---------------- KC-TEST-AUSGABE-VERLAUF (31.12.2026) ----------------
// Am 27.12. (PR #283) kam auf GitHub etwa 25 s nichts am Ausgabe-Tablet an, und im Protokoll stand nur „null“. Deshalb schreibt der
// Test mit, wer wann was gefragt und welche Antwort er bekommen hat - ausgegeben wird das nur, wenn etwas rot ist. So lässt sich
// unterscheiden: Tablet fragt nicht / Stand-PC antwortet langsam / Kassen-Dienst erreicht den Stand-PC nicht.
// Das Repo ist öffentlich: keine Schlüssel, keine Bon-Inhalte - nur Aktion, Status, Dauer und Anzahl.
const verlauf = [], START = Date.now();
function notiere(wer, was, dauer = null) { verlauf.push({ t: Date.now() - START, wer, was, dauer }); }
const ohneSchluessel = (z) => String(z).replace(/([?&#][\w-]+=)[^\s&"']+/g, '$1***').replace(/[A-Za-z0-9_+=-]{20,}/g, (w) => (/\d/.test(w) ? '***' : w)).slice(0, 200);
function beobachte(seite, wer, pfad) {
  const start = new Map();
  const aktion = (q) => { let a = ''; try { a = q.postDataJSON().aktion || ''; } catch (e) { /* ohne Inhalt */ } return a || new URL(q.url()).pathname.split('/').pop(); };
  seite.on('request', (q) => { if (q.url().includes(pfad)) start.set(q, Date.now()); });
  const ende = (q, was) => { if (!start.has(q)) return; notiere(wer, `${aktion(q)} -> ${was}`, Date.now() - start.get(q)); start.delete(q); };
  seite.on('requestfailed', (q) => ende(q, `keine Antwort (${(q.failure() || {}).errorText || 'unbekannt'})`));
  seite.on('requestfinished', async (q) => {
    if (!start.has(q)) return;
    const dauer = Date.now() - start.get(q), a = aktion(q); start.delete(q);
    let was = '?';
    try { const r = await q.response(); was = String(r.status()); const j = await r.json().catch(() => null);
      if (j) was += (Array.isArray(j.bons) ? `, ${j.bons.length} Bons` : '') + ('verbunden' in j ? `, Tablet verbunden: ${j.verbunden ? 'ja' : 'nein'}` : '') + (Array.isArray(j.fehlend) && j.fehlend.length ? `, ${j.fehlend.length} fehlend` : '') + (j.error || j.fehler ? `, ${j.error || j.fehler}` : '');
    } catch (e) { was += ' (Antwort nicht lesbar)'; }
    notiere(wer, `${a} -> ${was}`, dauer);
  });
  return () => { for (const [q, s] of start) notiere(wer, `${aktion(q)} -> noch offen`, Date.now() - s); };
}
function verlaufAusgeben() {
  console.log('\n--- Verlauf (Sekunden seit Teststart; gleiche Zeilen zusammengefasst; nur bei Rot) ---');
  const zeilen = [];
  for (const e of verlauf.slice().sort((a, b) => a.t - b.t)) {
    const v = [...zeilen].reverse().find((x) => x.wer === e.wer);
    if (v && v.was === e.was) { v.n++; v.bis = e.t; v.max = Math.max(v.max, e.dauer || 0); } else zeilen.push({ ...e, n: 1, bis: e.t, max: e.dauer || 0 });
  }
  const s = (ms) => (ms / 1000).toFixed(1);
  zeilen.slice(0, 150).forEach((z) => console.log(`${s(z.t).padStart(6)}${z.n > 1 ? `–${s(z.bis)}` : ''}  ${z.wer}: ${z.was}${z.n > 1 ? `  ×${z.n}` : ''}${z.dauer !== null ? `  (${z.n > 1 ? 'höchstens ' : ''}${z.max} ms)` : ''}`));
  if (zeilen.length > 150) console.log(`… ${zeilen.length - 150} weitere Zeilen weggelassen`);
}

// ---------------- Teil 1: Sammelstelle ----------------
function teil1() {
  const { AusgabeStelle, teilePruefen, TABLET_FRISCH_MS, MAX_JE_KASSE } = require('../markt-kasse-suite/backend-source/manager-companion/ausgabe-stelle.js');
  let jetzt = Date.parse('2026-12-07T15:00:00Z');
  const st = new AusgabeStelle({ uhr: () => jetzt, kassenListe: () => [{ id: 'KASSE-01', name: 'Kasse 1' }, { id: 'KASSE-02' }] });
  const teile = [{ n: 'Glühwein', q: 2, s: 'g' }, { n: 'Bratwurst', q: 1, s: 's', preis: 4.5 }, { n: '', q: 1, s: 'g' }, { n: 'X', q: -1 }];
  p('Teile: nur Name/Menge/Spalte, leere und negative fallen weg', JSON.stringify(teilePruefen(teile)) === JSON.stringify([{ n: 'Glühwein', q: 2, s: 'g' }, { n: 'Bratwurst', q: 1, s: 's' }]));
  p('Ohne Ausgabe-Tablet: Bon angenommen, nicht verbunden', JSON.stringify(st.bonMelden('kasse-01', { bon: '17', teile, kasseName: 'Kasse 1' })) === JSON.stringify({ angenommen: true, verbunden: false }));
  p('Abgleich ohne Tablet: nicht verbunden, nichts erledigt/fehlend', JSON.stringify(st.abgleich('KASSE-01', ['17'])) === JSON.stringify({ verbunden: false, tablets: 0, erledigt: [], fehlend: [] }));
  const a = st.tabletAbfrage('tab-a', 'ALLE');
  p('Ausgabe-Tablet „alle“ sieht den Bon samt Kassenname', a.bons.length === 1 && a.bons[0].bon === '17' && a.bons[0].kasse === 'KASSE-01' && a.bons[0].kasseName === 'Kasse 1', JSON.stringify(a.bons));
  p('Auswahl: gekoppelte Kassen mit Zahl offener Bons', JSON.stringify(a.kassen) === JSON.stringify([{ id: 'KASSE-01', name: 'Kasse 1', offen: 1 }, { id: 'KASSE-02', name: 'KASSE-02', offen: 0 }]), JSON.stringify(a.kassen));
  p('Keine Preise beim Ausgabe-Tablet', !JSON.stringify(a).includes('preis'));
  p('Jetzt verbunden (Tablet zuständig für alle)', st.abgleich('KASSE-01', ['17']).verbunden === true && st.verbunden('KASSE-02') === true);
  st.tabletAbfrage('tab-a', 'KASSE-02');
  p('Tablet nur für Kasse 2: Kasse 1 nicht verbunden, Kasse 2 schon', st.verbunden('KASSE-01') === false && st.verbunden('KASSE-02') === true);
  p('Tablet nur für Kasse 2 sieht keine Bons von Kasse 1', st.tabletAbfrage('tab-a', 'KASSE-02').bons.length === 0);
  st.tabletAbfrage('tab-a', 'ALLE');
  jetzt += TABLET_FRISCH_MS + 1000;
  p('Tablet meldet sich nicht mehr: nach 15 s nicht verbunden', st.verbunden('KASSE-01') === false);
  st.tabletAbfrage('tab-a', 'ALLE');
  st.erledigtMelden('KASSE-01', '17', 'ausgabe');
  const ab = st.abgleich('KASSE-01', ['17']);
  p('Am Tablet ausgegeben -> Abgleich der Kasse meldet „erledigt“', JSON.stringify(ab.erledigt) === '["17"]' && ab.verbunden, JSON.stringify(ab));
  p('Erledigter Bon kommt nicht wieder (Nachmelden abgelehnt)', st.bonMelden('KASSE-01', { bon: '17', teile }).erledigt === true && st.tabletAbfrage('tab-a', 'ALLE').bons.length === 0);
  p('Unbekannter Bon (z. B. nach Neustart des Stand-PCs) -> „fehlend“', JSON.stringify(st.abgleich('KASSE-01', ['18']).fehlend) === '["18"]');
  st.bonMelden('KASSE-02', { bon: '17', teile });
  p('Gleiche Bonnummer an anderer Kasse ist ein eigener Bon', st.tabletAbfrage('tab-a', 'ALLE').bons.length === 1 && st.abgleich('KASSE-02', ['17']).erledigt.length === 0);
  for (let i = 0; i < MAX_JE_KASSE + 5; i++) { jetzt += 10; st.bonMelden('KASSE-03', { bon: 'b' + i, teile }); }
  p(`Höchstens ${MAX_JE_KASSE} offene Bons je Kasse (älteste fallen raus)`, st.tabletAbfrage('tab-a', 'KASSE-03').bons.length === MAX_JE_KASSE);
  jetzt += 13 * 3600 * 1000;
  p('Nach 12 Stunden ist alles vergessen', st.tabletAbfrage('tab-a', 'ALLE').bons.length === 0 && st.uebersicht().erledigt === 0);
  p('Übersicht ohne Inhalte', JSON.stringify(Object.keys(st.uebersicht())) === '["offen","erledigt","tabletsVerbunden"]');
}

// ---------------- Quelltext-Prüfungen ----------------
function quelltext() {
  for (const d of ['pos', 'schulung/pos']) {
    p(`${d}: kc-fertigmachen.js?build=1.3.0 in Seite und Zwischenspeicher`, lies(d + '/index.html').includes("'kc-fertigmachen.js?build=1.3.0'") && lies(d + '/service-worker.js').includes('"./kc-fertigmachen.js?build=1.3.0"'));
  }
  p('Rechner lädt dieselbe Fassung', lies('rechner/index.html').includes('kc-fertigmachen.js?build=1.3.0') && lies('rechner/service-worker.js').includes('../pos/kc-fertigmachen.js?build=1.3.0'));
  p('Schulungs-Kopie identisch', lies('pos/kc-fertigmachen.js') === lies('schulung/pos/kc-fertigmachen.js'));
  const fm = lies('pos/kc-fertigmachen.js');
  p('Übungs-Bons gehen nie ans Ausgabe-Tablet', /if \(rec\.training\) neu\.uebung = true;/.test(fm) && /if \(!b \|\| b\.uebung \|\| !ausgabeMoeglich\(\)\)/.test(fm));
  p('Bilderrechner schickt nichts', /KCSyncLiveEvent\.__rechner\) return false;/.test(fm));
  p('Ausgabe-Seite ohne Service-Worker (nie veraltet aus dem Zwischenspeicher)', !/serviceWorker/.test(lies('shared/ausgabe-tablet.html')));
  p('Ausgabe-Wege nur per POST (Zwischenspeicher hebt POST nie auf)', /if \(req\.method !== 'POST' \|\| !\['abfrage', 'erledigt'\]\.includes\(aktion\)\)/.test(lies('markt-kasse-suite/backend-source/serve-frontend.js')));
}

// ---------------- Teil 2: der ganze Weg echt ----------------
async function teil2() {
  try { require.resolve('playwright'); } catch (e) { console.log('  Teil 2 übersprungen: Playwright nicht installiert'); return; }
  for (const m of ['ws', 'selfsigned', 'bonjour-service']) {
    try { require.resolve(m, { paths: [BACKEND] }); } catch (e) { console.log(`  Teil 2 übersprungen: ${m} fehlt - einmal "npm install" in markt-kasse-suite/backend-source`); return; }
  }
  const lan = Object.values(os.networkInterfaces()).flat().find((e) => e && e.family === 'IPv4' && !e.internal && !e.address.startsWith('169.254.'));
  if (!lan) { p('Netzwerkadresse für den Tablet-Zugriff vorhanden', false); return; }
  const { chromium } = require('playwright');
  const MGR_PORT = 8573, WEB_PORT = 8893;
  const ARBEIT = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-ausgabe-'));
  const LISTE = path.join(ARBEIT, 'kassen.json');
  fs.writeFileSync(LISTE, JSON.stringify([{ id: 'KASSE-01', name: 'Kasse 1' }, { id: 'KASSE-02', name: 'Kasse 2' }]));
  const VERBINDUNGSDATEI = path.join(WURZEL, 'pc-manager', 'kassen-verbindungen.json');
  const vorher = fs.existsSync(VERBINDUNGSDATEI) ? fs.readFileSync(VERBINDUNGSDATEI) : null;
  const kind = spawn(process.execPath, [path.join(BACKEND, 'run-manager-service.js'), '--db', path.join(ARBEIT, 'manager.sqlite'), '--port', String(MGR_PORT), '--webserver-port', String(WEB_PORT)], {
    cwd: BACKEND, env: { ...process.env, KC_KASSEN_DATEN: path.join(ARBEIT, 'tablet-kassen'), KC_KASSEN_LISTE: LISTE, KICC_PROGRAM_HEARTBEAT_ENDPOINT: '', KICC_PROGRAM_FLOW_ENDPOINT: '' }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = ''; const mit = (d) => { log += d; String(d).split('\n').filter((z) => /\w/.test(z)).forEach((z) => notiere('Stand-PC', ohneSchluessel(z.trim()))); };
  kind.stdout.on('data', mit); kind.stderr.on('data', mit); kind.on('exit', (c) => notiere('Stand-PC', `beendet (Code ${c})`));
  // Stockt der Rechner selbst (GitHub unter Last), ist das an diesen Zeilen zu sehen.
  let letzterTakt = Date.now(); const stockt = setInterval(() => { const zuSpaet = Date.now() - letzterTakt - 500; letzterTakt = Date.now(); if (zuSpaet > 500) notiere('Rechner', `Test stand ${zuSpaet} ms still (Last ${os.loadavg()[0].toFixed(1)}, ${os.cpus().length} Kerne)`); }, 500);
  const offeneAnfragen = [];
  const browser = await chromium.launch();
  try {
    const bereit = await bis(() => /\[Marktag-Start\] (ALLES BEREIT|BEREIT MIT WARNUNGEN)/.test(log) || kind.exitCode !== null, 70000);
    p('Stand-PC-Dienst startet', bereit && kind.exitCode === null, kind.exitCode !== null ? log.slice(-800) : '');
    if (kind.exitCode !== null) return;
    const ctxPc = await browser.newContext();
    const pc = await ctxPc.newPage();
    await pc.goto(`http://127.0.0.1:${WEB_PORT}/pc-manager/kassen-zettel.html`);
    const zst = await bis(() => pc.evaluate(() => window.KCKassenZettel && window.KCKassenZettel.zustand()), 15000);
    const ausgabeUrl = zst && zst.ausgabe && zst.ausgabe.qrAdresse;
    p('PC-Manager: Ausgabe-Zettel mit QR-Adresse über die WLAN-Adresse', !!ausgabeUrl && ausgabeUrl.includes(`/shared/ausgabe-tablet.html?kcAusgabe=`), String(ausgabeUrl).replace(/kcAusgabe=.*/, 'kcAusgabe=***'));
    p('PC-Manager: Karte „Ausgabe-Tablet“ und Druckbogen da', await pc.evaluate(() => !!document.querySelector('[data-drucke="AUSGABE-TABLET"]') && !!document.querySelector('.bogen[data-bogen="AUSGABE-TABLET"] svg.qr')));
    const zettel = Object.fromEntries((zst.kassen || []).map((k) => [k.id, k.qrAdresse]));
    if (!ausgabeUrl || !zettel['KASSE-01']) return;
    const basis = new URL(ausgabeUrl).origin;

    // Sicherheit: ohne Schlüssel nichts, nur POST
    const roh = (methode, pfad, koerper) => new Promise((resolve) => {
      const u = new URL(basis + pfad);
      const r = http.request({ hostname: u.hostname, port: u.port, path: u.pathname, method: methode, headers: { 'Content-Type': 'application/json' }, timeout: 8000 }, (res) => {
        let d = ''; res.on('data', (c) => { d += c; }); res.on('end', () => resolve({ status: res.statusCode, text: d }));
      });
      r.on('error', () => resolve({ status: 0, text: '' })); if (koerper) r.write(JSON.stringify(koerper)); r.end();
    });
    p('Ohne gültigen Schlüssel: 403, keine Bons', (await roh('POST', '/kc-ausgabe/abfrage', { schluessel: 'falsch', tabletId: 'x' })).status === 403);
    p('GET auf den Ausgabe-Weg: 404 (nichts für Zwischenspeicher)', (await roh('GET', '/kc-ausgabe/abfrage')).status === 404);
    p('Aktionen „neuer Ausgabe-Schlüssel“ nicht übers WLAN', (await roh('POST', '/kc-kassen-start/neuer-ausgabe-schluessel', {})).status === 403);

    // Kassen-Tablet (Adresse vom QR-Zettel) – zuerst OHNE Ausgabe-Tablet
    const ctxK = await browser.newContext({ viewport: { width: 1024, height: 768 }, serviceWorkers: 'block', hasTouch: true });
    const kasse = await ctxK.newPage(); offeneAnfragen.push(beobachte(kasse, 'Kasse 1', '/kc-sync-ausgabe')); const jsK = []; kasse.on('pageerror', (e) => jsK.push(e.message));
    await kasse.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
    await kasse.goto(zettel['KASSE-01'], { waitUntil: 'domcontentloaded' });
    await kasse.waitForTimeout(4000);
    const aufraeumen = () => kasse.evaluate(() => { const g = document.getElementById('fullscreenGate'); if (g) g.hidden = true; document.querySelectorAll('dialog[open]').forEach((d) => d.close());
      ['kcStartupSummary', 'kcPinLockOverlay', 'kcStartkarteOverlay'].forEach((id) => { const e = document.getElementById(id); if (e) e.style.display = 'none'; });
      [...document.querySelectorAll('body *')].filter((e) => /Startklar-Prüfung öffnen/.test(e.textContent) && getComputedStyle(e).position === 'fixed').forEach((e) => { e.style.display = 'none'; }); });
    await aufraeumen();
    const verkaufen = async () => {
      const art = await kasse.evaluate(() => {
        state.cart = []; renderCart();
        const kauf = productsForSale().filter((x) => x.price > 0 && !x.isFreieZahlung);
        const gr = (x) => (GROUPS.find((g) => g.name === x.category) || {}).id;
        const g = kauf.find((x) => gr(x) === 'WG01'), sp = kauf.find((x) => gr(x) === 'WG02'), kombi = kauf.find((x) => x.isPackage);
        [g, sp, kombi].filter(Boolean).forEach((x) => addConfiguredProduct(x, null)); renderCart();
        return { getraenk: g && g.name, speise: sp && sp.name, kombi: kombi && kombi.name, n: state.cart.length };
      });
      const bar = await kasse.evaluate(() => { const r = document.getElementById('payBtn').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      await kasse.touchscreen.tap(bar.x, bar.y); await kasse.waitForTimeout(800);
      await kasse.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
      return art;
    };
    const knopf = () => kasse.evaluate(() => { const k = document.getElementById('accountChargeBtn');
      return { modus: k.classList.contains('kc-fertig-taste'), ausgabe: k.classList.contains('kc-fertig-ausgabe'), text: (getComputedStyle(k, '::before').content + ' ' + getComputedStyle(k, '::after').content).replace(/"/g, '') }; });
    const offeneKasse = () => kasse.evaluate(() => window.KCFertigmachen.lesen().offen.map((b) => b.bon));
    const grossAuf = () => kasse.evaluate(() => { const g = document.getElementById('kcFertigGross'); return !!g && !g.hidden; });

    const art1 = await verkaufen();
    p('Kasse hat Getränk, Speise und Kombi gebucht', art1.n >= 2 && !!art1.getraenk && !!art1.speise, JSON.stringify(art1));
    const k1 = await knopf();
    p('Ohne Ausgabe-Tablet: Knopf wie bisher „🍽️ FERTIGMACHEN“', k1.modus && !k1.ausgabe && /FERTIGMACHEN/.test(k1.text), JSON.stringify(k1));
    const bon1 = (await offeneKasse())[0];

    // Ausgabe-Tablet öffnet die Adresse vom Ausgabe-Zettel
    const ctxA = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
    const aus = await ctxA.newPage(); offeneAnfragen.push(beobachte(aus, 'Ausgabe-Tablet', '/kc-ausgabe/')); const jsA = []; aus.on('pageerror', (e) => jsA.push(e.message));
    await aus.goto(ausgabeUrl);
    const ansicht = () => aus.evaluate(() => {
      const k = document.querySelector('.kasten'), v = document.getElementById('verbindung');
      const sp = (sel) => k ? [...k.querySelectorAll(sel + ' .pos')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()) : [];
      return { bon: k && k.getAttribute('data-bon'), kasse: k && k.getAttribute('data-kasse'), links: sp('.getraenke'), rechts: sp('.speisen'), verbindung: v.className, vtext: v.textContent,
        zaehler: document.getElementById('zaehler').textContent, text: document.getElementById('inhalt').innerText, url: location.href, wahl: document.getElementById('kasseWahl').textContent };
    });
    const a1 = await bis(async () => { const a = await ansicht(); return a.bon ? a : null; }, 10000);
    p('Ausgabe-Tablet zeigt den Bon von Kasse 1 (älterer Bon kam beim Abgleich nach)', a1 && a1.bon === bon1 && a1.kasse === 'KASSE-01', JSON.stringify(a1 || await ansicht()));
    if (!a1) { // Antwortet der Stand-PC überhaupt? Mit falschem Schlüssel (403), damit die Probe nicht selbst als Tablet zählt.
      const ab = Date.now(), r = await roh('POST', '/kc-ausgabe/abfrage', { schluessel: 'falsch', tabletId: 'probe' }); notiere('Probe', `Stand-PC antwortet mit ${r.status} (erwartet 403)`, Date.now() - ab);
    }
    p('Ausgabe-Tablet: links Getränke, rechts Speisen', a1 && a1.links.some((t) => t.includes(art1.getraenk)) && a1.rechts.some((t) => t.includes(art1.speise)), JSON.stringify(a1 && [a1.links, a1.rechts]));
    p('Ausgabe-Tablet: grün „Verbunden“, Schlüssel nicht mehr in der Adresszeile', a1 && a1.verbindung === 'gut' && !/kcAusgabe/.test(a1.url), JSON.stringify(a1 && [a1.verbindung, a1.url]));
    const k2 = await bis(async () => { const k = await knopf(); return k.ausgabe ? k : null; }, 10000);
    p('Kasse: Knopf wird „📲 AN AUSGABE · 1 offen“', k2 && /AN AUSGABE/.test(k2.text) && /1 offen/.test(k2.text), JSON.stringify(k2 || await knopf()));

    // Mit Ausgabe-Tablet: zweiter Verkauf kommt von selbst an, großes Fenster geht an der Kasse NICHT von selbst auf (Schalter an)
    await kasse.evaluate(() => { const d = window.KCFertigmachen.lesen(); d.grossAuto = true; localStorage.setItem('kc_fertigmachen_v1', JSON.stringify(d)); });
    const art2 = await verkaufen();
    const bon2 = (await offeneKasse()).filter((b) => b !== bon1)[0];
    await kasse.waitForTimeout(1200);
    p('Mit Ausgabe-Tablet: großes Fenster an der Kasse geht nach BAR nicht von selbst auf', !(await grossAuf()));
    const k3 = await bis(async () => { const k = await knopf(); return /2 offen/.test(k.text) ? k : null; }, 6000);
    p('Kasse: „AN AUSGABE · 2 offen“', !!k3, JSON.stringify(await knopf()));
    const a2 = await bis(async () => { const a = await ansicht(); return /2 Bons offen/.test(a.zaehler) ? a : null; }, 6000);
    p('Ausgabe-Tablet: 2 Bons offen, ältester vorn, nächster unten genannt', a2 && a2.bon === bon1 && a2.text.includes('Bon ' + bon2), JSON.stringify(a2 && [a2.zaehler, a2.bon]));
    if (process.env.KC_TEST_BILDER) { // optional: Bildschirmfotos für die Sichtprüfung
      await aus.screenshot({ path: path.join(process.env.KC_TEST_BILDER, 'ausgabe-tablet.png') });
      await kasse.screenshot({ path: path.join(process.env.KC_TEST_BILDER, 'kasse-an-ausgabe.png') });
    }
    p('Antippen des grünen Knopfs zeigt die Bons trotzdem an der Kasse', await (async () => { await kasse.evaluate(() => document.getElementById('accountChargeBtn').click()); await kasse.waitForTimeout(300); const auf = await grossAuf(); await kasse.evaluate(() => window.KCFertigmachen.grossSchliessen()); return auf; })());

    // Am Ausgabe-Tablet ausgegeben -> nächster kommt von selbst, an der Kasse verschwindet er
    // Erschien der Bon gerade erst, greift am Tablet noch die Doppeltipp-Sperre (0,8 s) - so schnell tippt niemand.
    await aus.waitForTimeout(1000);
    const btn = await aus.evaluate(() => { const r = document.getElementById('ausgegeben').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await aus.touchscreen.tap(btn.x, btn.y); await aus.touchscreen.tap(btn.x, btn.y); // Doppeltipp
    await aus.waitForTimeout(400);
    const a3 = await ansicht();
    p('„✓ AUSGEGEBEN“ -> der nächste Bon kommt von selbst', a3.bon === bon2, JSON.stringify([a3.bon, a3.zaehler]));
    await aus.waitForTimeout(2500);
    p('Doppeltipp hakt nicht gleich den nächsten Bon mit ab', (await ansicht()).bon === bon2);
    const weg = await bis(async () => !(await offeneKasse()).includes(bon1), 10000);
    p('Am Ausgabe-Tablet ausgegeben -> auch an der Kasse erledigt', weg, JSON.stringify(await offeneKasse()));

    // An der Kasse ausgegeben -> verschwindet am Ausgabe-Tablet
    await kasse.evaluate(() => { window.KCFertigmachen.grossOeffnen(); document.querySelector('#kcFertigGross [data-fg="aus"]').click(); });
    const a4 = await bis(async () => { const a = await ansicht(); return !a.bon ? a : null; }, 8000);
    p('An der Kasse ausgegeben -> auch am Ausgabe-Tablet weg („Alles ausgegeben“)', a4 && /Alles ausgegeben/.test(a4.text), JSON.stringify(a4 && a4.text));
    const k4 = await knopf();
    p('Kasse: keine offenen Bons -> wieder normaler Knopf', !k4.modus, JSON.stringify(k4));

    // Zuordnung: Ausgabe-Tablet nur für Kasse 2 -> Kasse 1 fällt auf ihr eigenes Fenster zurück
    await aus.evaluate(() => document.getElementById('kasseWahl').click());
    const wahl = await aus.evaluate(() => [...document.querySelectorAll('#wahl [data-filter]')].map((b) => b.getAttribute('data-filter')));
    p('Kassenwahl: alle Kassen, Kasse 1, Kasse 2', JSON.stringify(wahl) === JSON.stringify(['ALLE', 'KASSE-01', 'KASSE-02', '']), JSON.stringify(wahl));
    await aus.evaluate(() => document.querySelector('#wahl [data-filter="KASSE-02"]').click());
    await warte(2500);
    const art3 = await verkaufen();
    const bon3 = (await offeneKasse())[0];
    const k5 = await bis(async () => { const k = await knopf(); return k.modus && !k.ausgabe ? k : null; }, 8000);
    p('Tablet nur für Kasse 2: Kasse 1 zeigt „🍽️ FERTIGMACHEN“', !!k5 && /FERTIGMACHEN/.test(k5.text), JSON.stringify(await knopf()));
    p('… und das große Fenster geht dort wie bisher nach BAR auf (Schalter an)', await bis(grossAuf, 6000));
    const a5 = await ansicht();
    p('Tablet nur für Kasse 2 zeigt den Bon von Kasse 1 nicht', !a5.bon && /Kasse: Kasse 2/.test(a5.wahl), JSON.stringify([a5.bon, a5.wahl]));
    await kasse.evaluate(() => window.KCFertigmachen.grossSchliessen());

    // Ausgabe-Tablet fällt aus -> Kasse schaltet von selbst zurück; Kassieren geht immer
    await aus.evaluate(() => document.getElementById('kasseWahl').click());
    await aus.evaluate(() => document.querySelector('#wahl [data-filter="ALLE"]').click());
    const k6 = await bis(async () => { const k = await knopf(); return k.ausgabe ? k : null; }, 10000);
    p('Wieder „alle“: Kasse 1 wieder „AN AUSGABE“', !!k6, JSON.stringify(await knopf()));
    offeneAnfragen.pop()(); await ctxA.close();
    const k7 = await bis(async () => { const k = await knopf(); return k.modus && !k.ausgabe ? k : null; }, 30000, 1000);
    p('Ausgabe-Tablet aus -> Kasse nach spätestens ~20 s wieder „🍽️ FERTIGMACHEN“', !!k7, JSON.stringify(await knopf()));
    p('Offener Bon bleibt an der Kasse erhalten', (await offeneKasse()).includes(bon3));
    const art4 = await verkaufen();
    p('Kassieren ohne Ausgabe-Tablet geht weiter', (await offeneKasse()).length === 2 && !!art4.getraenk);
    p('Kasse: keine Skriptfehler', jsK.length === 0, jsK.slice(0, 2).join(' | '));
    p('Ausgabe-Tablet: keine Skriptfehler', jsA.length === 0, jsA.slice(0, 2).join(' | '));

    // Falscher Schlüssel am Tablet: verständliche Meldung, nie „verbunden“
    const ctxF = await browser.newContext();
    const falsch = await ctxF.newPage();
    await falsch.goto(`${basis}/shared/ausgabe-tablet.html?kcAusgabe=falsch`);
    const f1 = await bis(async () => { const t = await falsch.evaluate(() => [document.getElementById('verbindung').className, document.body.innerText]); return /ungültig/.test(t[1]) ? t : null; }, 6000);
    p('Falscher Schlüssel: rot „Zugangsschlüssel ungültig“, Hinweis auf den Zettel', f1 && f1[0] === 'schlecht' && /Ausgabe-QR-Zettel/.test(f1[1]), JSON.stringify(f1));
    await ctxF.close();
    void art2; void art3;
  } catch (e) { p('Teil 2 Abbruch', false, e.stack); }
  finally {
    clearInterval(stockt); offeneAnfragen.forEach((f) => f());
    await browser.close();
    if (kind.exitCode === null) { const w = new Promise((r) => kind.once('exit', r)); kind.kill('SIGINT'); await Promise.race([w, warte(15000)]); if (kind.exitCode === null) kind.kill('SIGKILL'); }
    if (vorher) fs.writeFileSync(VERBINDUNGSDATEI, vorher); else { try { fs.unlinkSync(VERBINDUNGSDATEI); } catch (e) { /* nie da */ } }
    try { fs.rmSync(ARBEIT, { recursive: true, force: true }); } catch (e) { /* egal */ }
  }
}

(async () => {
  try { teil1(); quelltext(); await teil2(); } catch (e) { p('Abbruch', false, e.stack); }
  if (rot) verlaufAusgeben();
  console.log(rot ? `\n${rot} FEHLER` : '\nAlle Prüfungen bestanden');
  process.exit(rot ? 1 : 0);
})();
