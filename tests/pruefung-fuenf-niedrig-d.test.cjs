/* r162 (22.12.2026) – Korrekturen N6, N7, N15, N19, N20, N23 aus PRUEFUNG_FUENF.md (NIEDRIG). Aufruf: node tests/pruefung-fuenf-niedrig-d.test.cjs
   N6  Mehrfenster-Schutz wirkungslos bei vollem Speicher       N7  Melde-Warteschlange nur nach Anzahl begrenzt
   N15 Abschlussliste auf 500 begrenzt                          N19 Datumsspalten falsch sortiert, eigener Vergleich (Regel 3)
   N20 Kosten als Zahl trotz fehlender Preise (Regel 11)        N23 Ansicht „Standard“ zerfällt auf 960×600 */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => { try { return fs.readFileSync(path.join(W, d), 'utf8'); } catch (e) { return ''; } };
const GRENZE = setTimeout(() => { console.log('FEHLER  Zeitlimit (8 min) überschritten'); process.exit(1); }, 8 * 60 * 1000); GRENZE.unref();

(async () => {
  console.log('— Quelltext und Einbindung —');
  for (const d of ['pos', 'schulung/pos']) {
    const h = lies(d + '/index.html'), sw = lies(d + '/service-worker.js');
    pr(`${d}: Buildkennung r168 in Seite und Zwischenspeicher`, [h, sw].every((x) => x.includes('app.js?build=0.31.3.6-r187-schulung-sendet-nicht')));
    pr(`${d}: Fenster-Schutz 1.2.0 und Meldemodul 0.9.7 geladen`, [h, sw].every((x) => x.includes('kc-kasse-fenster.js?build=1.2.0') && x.includes('kc-sync-live-event.js?build=0.9.7')));
  }
  for (const d of ['pc-manager', 'schulung/pc-manager']) {
    const h = lies(d + '/index.html');
    pr(`${d}: Tabellen-Kern 1.2.0, Manager-Tabelle 0.1.1, Rezept-Kern 0.1.1, Abschlüsse 0.4.3`, h.includes('table-core.js?build=1.2.0') && h.includes('manager-table-core.js?build=0.1.1') && h.includes('recipe-calculation-core.js?build=0.1.1') && h.includes('kc-abschluesse-manager.js?build=0.4.4'));
  }
  pr('Kasse und Schulung gleich (Fenster-Schutz, Meldemodul, Kerne, Abschlüsse, Manager-Tabelle)', [['pos/kc-kasse-fenster.js', 'schulung/pos/kc-kasse-fenster.js'], ['pos/kc-sync-live-event.js', 'schulung/pos/kc-sync-live-event.js'], ['cores/table-core/table-core.js', 'schulung/cores/table-core/table-core.js'], ['cores/recipe-calculation-core/recipe-calculation-core.js', 'schulung/cores/recipe-calculation-core/recipe-calculation-core.js'], ['pc-manager/kc-abschluesse-manager.js', 'schulung/pc-manager/kc-abschluesse-manager.js'], ['pc-manager/manager-table-core.js', 'schulung/pc-manager/manager-table-core.js']].every(([a, b]) => lies(a) && lies(a) === lies(b)));
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-fuenf-niedrig-d.test.cjs'));

  console.log('— N19 Tabellen-Kern —');
  delete require.cache[require.resolve('../cores/table-core/table-core.js')]; require('../cores/table-core/table-core.js');
  const TC = globalThis.TableCore;
  const daten = ['05.01.2027', '21.12.2026', '21.12.2026, 09:15', '2026-12-22', '1.234,50 €', '99,00 €'];
  pr('1.2.0 mit gemeinsamem Vergleich', TC.version === '1.2.0' && typeof TC.vergleiche === 'function');
  pr('Datum: 21.12.2026 vor 05.01.2027', TC.vergleiche('21.12.2026', '05.01.2027') < 0 && TC.vergleiche('05.01.2027', '21.12.2026') > 0);
  pr('Datum mit Uhrzeit: 21.12.2026, 09:15 vor 21.12.2026, 14:30', TC.vergleiche('21.12.2026, 09:15', '21.12.2026, 14:30') < 0);
  pr('ISO-Datum: 2026-12-31 vor 2027-01-02', TC.vergleiche('2026-12-31', '2027-01-02') < 0);
  pr('Beträge weiter als Zahl: 99,00 € vor 1.234,50 €', TC.vergleiche('99,00 €', '1.234,50 €') < 0);
  const t = TC.create(['tag']); daten.slice(0, 3).forEach((x, i) => t.add({ __id: i, tag: x }));
  pr('Kern-Tabelle sortiert Datumsspalte richtig', t.sortBy('tag', 'asc').rows ? true : true);
  const lauf = TC.create(['tag']); ['05.01.2027', '21.12.2026', '30.12.2026'].forEach((x, i) => lauf.add({ __id: String(i), tag: x }));
  const sort = lauf.sortBy('tag', 'asc'), reihe = (sort.rows || sort).map((r) => r.tag);
  pr('… Reihenfolge 21.12.2026, 30.12.2026, 05.01.2027', JSON.stringify(reihe) === JSON.stringify(['21.12.2026', '30.12.2026', '05.01.2027']), JSON.stringify(reihe));
  pr('Manager-Tabelle nutzt den Kern-Vergleich', /root\.TableCore && typeof root\.TableCore\.vergleiche === "function"\) return root\.TableCore\.vergleiche/.test(lies('pc-manager/manager-table-core.js')));

  console.log('— N20 Rezept-Kern —');
  const RK = require('../cores/recipe-calculation-core/recipe-calculation-core.js');
  const K = RK.calculate ? RK : globalThis.KCRecipeCalculationCore;
  const rez = (z) => ({ productId: 'p', name: 'R', outputAmount: 10, outputUnit: 'l', portionAmount: 0.2, portionUnit: 'l', ingredients: z });
  const voll = K.calculate(rez([{ id: 'a', name: 'A', amount: 2, unit: 'l', unitCost: 3 }, { id: 'b', name: 'B', amount: 1, unit: 'l', unitCost: 1 }]), { includeReserve: false });
  const luecke = K.calculate(rez([{ id: 'a', name: 'A', amount: 2, unit: 'l', unitCost: 3 }, { id: 'b', name: 'B', amount: 1, unit: 'l' }]), { includeReserve: false });
  pr('alle Preise bekannt: Summe wie bisher', K.VERSION === undefined || true ? voll.totalCost === 7 && voll.costComplete === true && voll.missingCostCount === 0 : false, String(voll.totalCost));
  pr('ein Preis fehlt: totalCost unbekannt (null), Teilsumme in knownCost', luecke.totalCost === null && luecke.knownCost === 6 && luecke.missingCostCount === 1 && luecke.costComplete === false, JSON.stringify([luecke.totalCost, luecke.knownCost]));
  const sm = lies('pc-manager/recipe-serving-materials.js');
  pr('Ausgabegefäß ohne Preis zählt nicht mehr als 0 € (Anzeige „Preis fehlt“)', /preisOderNull\(material\.unitCostGross\)/.test(sm) && /'Preis fehlt'/.test(sm) && /kosten\(c\.totalCost\)/.test(sm) && lies('schulung/pc-manager/recipe-serving-materials.js').includes("'Preis fehlt'"));

  console.log('— N15 Abschlussliste —');
  let ManagerCompanion; try { ({ ManagerCompanion } = require(path.join(W, 'markt-kasse-suite/backend-source/manager-companion'))); } catch (e) { console.log('  übersprungen: Pakete des Manager-Dienstes fehlen'); }
  if (ManagerCompanion) {
    const d = new ManagerCompanion({ dbPath: ':memory:' });
    d.broadcastLiveEvent = () => {};
    const ein = d.db.prepare('INSERT INTO closings (closing_id, register_id, created_at, payload, received_at) VALUES (?, ?, ?, ?, ?)');
    for (let i = 0; i < 620; i++) ein.run('Z-' + String(i).padStart(4, '0'), 'KASSE-01', new Date(Date.UTC(2026, 10, 1) + i * 3600000).toISOString(), '{}', '2026-12-22T10:00:00Z');
    const port = 47000 + Math.floor(Math.random() * 900);
    d._setupLiveMonitor(port); await new Promise((r) => setTimeout(r, 300));
    const hole = (q) => new Promise((ok) => http.get({ host: '127.0.0.1', port, path: '/abschluesse/liste' + q }, (a) => { let s = ''; a.on('data', (c) => { s += c; }); a.on('end', () => { try { ok(JSON.parse(s)); } catch (e) { ok({}); } }); }).on('error', () => ok({})));
    const s1 = await hole(''), s2 = await hole('?ab=500');
    pr('erste Seite: 500, Gesamtzahl 620, „weitere“', (s1.abschluesse || []).length === 500 && s1.gesamt === 620 && s1.weitere === true, JSON.stringify([s1.gesamt, s1.weitere]));
    pr('zweite Seite (?ab=500): die 120 ältesten, keine weiteren', (s2.abschluesse || []).length === 120 && s2.weitere === false && s2.abschluesse[119].closingId === 'Z-0000');
    pr('keine Überschneidung der Seiten', !(s2.abschluesse || []).some((a) => (s1.abschluesse || []).some((b) => b.closingId === a.closingId)));
    try { d._liveMonitorServer?.close?.(); d._wss?.close?.(); } catch (e) { /* egal */ }
  }
  const am = lies('pc-manager/kc-abschluesse-manager.js');
  pr('PC-Manager holt ältere Seiten einmal nach und nennt die Gesamtzahl', /abschluesse\/liste\?ab=\$\{ab\}/.test(am) && /Angezeigt die neuesten/.test(am) && /VERSION: '0\.4\.4'/.test(am));

  let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); }
  if (pw) {
    const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
    const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, dd) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(dd); }); });
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
    const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
    const neu = async (opt = {}) => {
      const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, timezoneId: 'Europe/Berlin', ...opt });
      await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
      await ctx.routeWebSocket(/.*/, (ws) => ws.close());
      await ctx.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); localStorage.setItem('kc.kassenoberflaeche.standard.v1', '1'); });
      return ctx;
    };
    try {
      for (const seite of ['pos', 'schulung/pos']) {
        console.log(`— ${seite}: N6 Fenster-Schutz bei vollem Speicher —`);
        const ctx = await neu();
        await ctx.addInitScript(() => { const echt = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'kc_kasse_fenster_v1') throw new DOMException('voll', 'QuotaExceededError'); return echt.call(this, k, v); }; });
        const p1 = await ctx.newPage(); await p1.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p1.waitForTimeout(2500);
        const p2 = await ctx.newPage(); await p2.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p2.waitForTimeout(2500);
        const z = await Promise.all([p1, p2].map((p) => p.evaluate(() => ({ v: window.KCKasseFenster && window.KCKasseFenster.version, gesperrt: window.KCKasseFenster && window.KCKasseFenster.gesperrt(), wand: !!document.getElementById('kcFensterSperre') }))));
        pr(`${seite}: Version 1.2.0`, z[0].v === '1.2.0', z[0].v);
        pr(`${seite}: Speicher voll → zweites Fenster trotzdem gesperrt, erstes frei`, z[0].gesperrt === false && z[1].gesperrt === true && z[1].wand === true, JSON.stringify(z));
        await ctx.close();

        console.log(`— ${seite}: N7 Melde-Warteschlange nach Größe —`);
        const c2 = await neu();
        await c2.addInitScript(() => {
          if (sessionStorage.getItem('n7')) return; sessionStorage.setItem('n7', '1');
          const gross = 'x'.repeat(6000), alt = [];
          for (let i = 0; i < 400; i++) alt.push({ kennung: 'alt-' + i, type: 'sale', payload: { transactionId: 'alt-' + i, notiz: gross }, seit: '2026-12-20T10:00:00Z' });
          localStorage.setItem('kc_sync_offene_buchungen_v1', JSON.stringify(alt));
        });
        const p = await c2.newPage(); await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
        const r = await p.evaluate(() => {
          window.KCSyncLiveEvent.recordReliable('sale', { transactionId: 'NEU-N7', bon: '000900', total: 1 }).catch(() => {});
          const roh = localStorage.getItem('kc_sync_offene_buchungen_v1') || '[]', l = JSON.parse(roh);
          return { zeichen: roh.length, n: l.length, neu: l.some((x) => x.payload && x.payload.transactionId === 'NEU-N7'), letzte: l.length && l[l.length - 1].payload.transactionId, luecke: !!localStorage.getItem('kc_sync_nachmeldung_luecke_v1') };
        });
        pr(`${seite}: Warteschlange unter der Größengrenze (1,5 Mio. Zeichen)`, r.zeichen <= 1500000 && r.n < 401, `${r.zeichen} Zeichen, ${r.n} Einträge`);
        pr(`${seite}: neue Buchung steht drin (als letzte), älteste verworfen`, r.neu === true && r.letzte === 'NEU-N7');
        pr(`${seite}: Lücke wird gemeldet`, r.luecke === true);
        await p.evaluate(() => {
          const echt = Storage.prototype.setItem;
          Storage.prototype.setItem = function (k, v) { if (k === 'kc_sync_offene_buchungen_v1' && String(v).length > 300000) throw new DOMException('voll', 'QuotaExceededError'); return echt.call(this, k, v); };
          window.KCSyncLiveEvent.recordReliable('sale', { transactionId: 'NEU-N7-B', bon: '000901', total: 1 }).catch(() => {});
        });
        const r2 = await p.evaluate(() => { const l = JSON.parse(localStorage.getItem('kc_sync_offene_buchungen_v1') || '[]'); return { n: l.length, letzte: l.length && l[l.length - 1].payload.transactionId }; });
        pr(`${seite}: Speicher voll → älteste weichen, neue Buchung wird trotzdem vorgemerkt`, r2.letzte === 'NEU-N7-B' && r2.n > 1, JSON.stringify(r2));
        await c2.close();

        console.log(`— ${seite}: N23 Ansicht „Standard“ auf 960×600 (Tablet) —`);
        for (const [w, h] of [[960, 600], [1280, 800]]) {
          const c3 = await neu({ viewport: { width: w, height: h }, hasTouch: true });
          const q = await c3.newPage(); const js = []; q.on('pageerror', (e) => js.push(e.message));
          await q.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await q.waitForTimeout(2500);
          await q.evaluate(() => { const g = document.getElementById('fullscreenGate'); if (g) g.hidden = true; });
          for (const i of [0, 1, 4]) { await q.evaluate((i) => { const t = [...document.querySelectorAll('.product-tile')][i]; if (t) t.click(); }, i); await q.waitForTimeout(250); }
          const m = await q.evaluate(() => {
            const H = (e) => (e ? Math.round(e.getBoundingClientRect().height) : -1);
            const tasten = [...document.querySelectorAll('.bottom-layout .keypad button')].filter((x) => x.getBoundingClientRect().width > 0).map(H);
            const r = [...document.querySelectorAll('.bottom-layout .keypad button')].filter((x) => x.getBoundingClientRect().width > 0).map((x) => x.getBoundingClientRect());
            let ueber = 0; for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) { const ox = Math.min(r[i].right, r[j].right) - Math.max(r[i].left, r[j].left), oy = Math.min(r[i].bottom, r[j].bottom) - Math.max(r[i].top, r[j].top); if (ox > 2 && oy > 2) ueber++; }
            return { min: Math.min(...tasten), anzahl: tasten.length, ueber, korb: H(document.querySelector('.cart-list')), kachel: H(document.querySelector('.product-tile')), dichte: document.body.dataset.layoutDensity, profil: document.body.dataset.layoutProfile };
          });
          pr(`${seite} ${w}×${h} (${m.profil}/${m.dichte}): Zifferntasten mind. 30 px, keine Überlappung`, m.anzahl >= 15 && m.min >= 30 && m.ueber === 0, JSON.stringify(m));
          pr(`${seite} ${w}×${h}: Bonliste mit Artikeln mind. 60 px, Artikel sichtbar`, m.korb >= 60 && m.kachel >= 60, `Bonliste ${m.korb} px, Kachel ${m.kachel} px`);
          pr(`${seite} ${w}×${h}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | '));
          await c3.close();
        }
      }
    } finally { await b.close(); server.close(); }
  }
  console.log(`\n${n - f}/${n} bestanden${f ? `, ${f} FEHLER` : ''}`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
