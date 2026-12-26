/* r146 (21.12.2026) – Korrekturen M6 und M7 aus PRUEFUNG_FUENF.md. Aufruf: node tests/pruefung-fuenf-uhr-fenster.test.cjs
   Prüft (ohne die Korrekturen jeweils rot):
   M6  Ein gesperrtes Zweitfenster derselben Kasse (KC-KASSE-EIN-FENSTER) holt keine Fernbefehle ab und macht keinen
       Abschluss (auch keinen Fern-Abschluss). Das Fenster, das die Kasse hat, holt sie weiterhin ab.
   M7  Geräteuhr ging vor und wurde zurückgestellt: Der letzte Abschluss liegt „in der Zukunft“. Spätere Verkäufe,
       Trinkgeld, Entnahmen und Wechselgeld fallen nicht mehr aus jedem Abschluss heraus und werden nicht doppelt
       gezählt (Zuordnung nach Bonnummer/Kennung, kc_abschluss_abdeckung_v1). Die Abschluss-Prüfung warnt sichtbar
       (uhr_zurueck), der Abschluss trägt uhrKonflikt. Normalfall unverändert. */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');
const GRENZE = setTimeout(() => { console.log('FEHLER  Zeitlimit (5 min) überschritten'); process.exit(1); }, 5 * 60 * 1000); GRENZE.unref();

(async () => {
  console.log('— Quelltext und Einbindung —');
  for (const d of ['pos', 'schulung/pos']) {
    const a = lies(d + '/app.js'), h = lies(d + '/index.html'), sw = lies(d + '/service-worker.js');
    pr(`${d}: Buildkennung r168 in Seite und Zwischenspeicher`, ['index.html', 'service-worker.js'].every((x) => lies(d + '/' + x).includes('app.js?build=0.31.3.6-r187-schulung-sendet-nicht')));
    pr(`${d}: Fernbefehl-Modul 1.8.2 und Abschluss-Prüfung 1.1.0 geladen`, h.includes('kc-sync-remote-command.js?build=1.8.6') && h.includes('kc-abschluss-pruefung.js?build=1.1.1') && sw.includes('kc-sync-remote-command.js?build=1.8.6') && sw.includes('kc-abschluss-pruefung.js?build=1.1.1'));
    pr(`${d}: M6 Fernbefehle – gesperrtes Fenster fragt nicht ab`, /async function pruefeAufBefehl\(\) \{[\s\S]{0,600}KCKasseFenster\?\.gesperrt\?\.\(\)\) return;/.test(lies(d + '/kc-sync-remote-command.js')));
    pr(`${d}: M6 createClosing prüft die Fenster-Sperre`, /function createClosing\(opts=\{\}\)\{\s*letzterAbschlussFehler="";[\s\S]{0,300}KCKasseFenster\?\.gesperrt\?\.\(\)/.test(a));
    pr(`${d}: M7 Abdeckung gehört zur Vollsicherung`, /SICHERUNG_GELD_ABLAGEN=\["kc_abschluss_abdeckung_v1"/.test(a));
    pr(`${d}: M7 „Datenbank leeren“ löscht die Abdeckung mit`, lies(d + '/kc-sync-remote-command.js').includes("'kc_abschluss_abdeckung_v1'"));
  }
  pr('Kopien gleich: Abschluss-Prüfung und Fernbefehl-Modul (Kasse = Schulung)', lies('pos/kc-abschluss-pruefung.js') === lies('schulung/pos/kc-abschluss-pruefung.js') && lies('pos/kc-sync-remote-command.js') === lies('schulung/pos/kc-sync-remote-command.js'));
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-fuenf-uhr-fenster.test.cjs'));

  let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); }
  if (pw) {
    const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
    const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, dd) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(dd); }); });
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
    const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
    try {
      for (const seite of ['pos', 'schulung/pos']) {
        console.log(`— ${seite}: M7 Geräteuhr —`);
        const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, timezoneId: 'Europe/Berlin' });
        /* r181 (KC-SCHULUNG-KEINE-ECHTEN-ZAHLEN): hier wird der Abschluss mit echten Bons geprüft (gleicher Programmtext wie die Kasse) - deshalb ohne den festen Übungsmodus der Schulungskasse */
        await ctx.addInitScript(()=>{Object.defineProperty(window,'KC_SCHULUNG_FEST',{value:false,writable:false})});
        await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
        await ctx.route(/\/kc-sync-master-data(\?.*)?$/, (q) => q.fulfill({ status: 200, contentType: 'application/json', body: '{"vorhanden":false}' }));
        await ctx.route(/\/kc-sync-(record-event|hoechste-bon|sicherung)(\?.*)?$/, (q) => q.abort());
        await ctx.routeWebSocket(/.*/, (ws) => ws.close());
        const zaehler = new Map();   // Abfragen der Fernbefehle je Seite
        await ctx.route(/\/kc-sync-pending-command(\?.*)?$/, (q) => { const pg = q.request().frame()?.page(); zaehler.set(pg, (zaehler.get(pg) || 0) + 1); return q.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); });
        await ctx.addInitScript(() => {
          if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false }));
          const si = window.setInterval; window.__abfrage = [];
          window.setInterval = function (fn, ms, ...rest) { if (ms === 20000 && typeof fn === 'function' && fn.name === 'pruefeAufBefehl') window.__abfrage.push(fn); return si.call(this, fn, ms, ...rest); };
        });
        const p = await ctx.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (dl) => dl.accept().catch(() => {}));
        await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
        await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(800);

        const r = await p.evaluate(async () => {
          const o = {};
          await _txHydrated;
          document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
          const K = state.master.registerId, R = Date.now(), iso = (ms) => new Date(R + ms).toISOString(), MIN = 60000;
          const bon = (nr, ms) => ({ transactionId: 'T' + nr, formatVersion: 6, bon: nr, bonNumber: nr, time: iso(ms), endTime: iso(ms), registerId: K, type: 'sale', method: 'cash', payment: 'cash', total: 1, due: 1, items: [] });
          const setze = (tx, tips, en, wg, closings) => {
            saveTransactions(tx); localStorage.setItem('kc_tip_records', JSON.stringify(tips)); localStorage.setItem('kc_cash_withdrawals_v018', JSON.stringify(en));
            localStorage.setItem('kc_cash_movements', JSON.stringify(wg)); localStorage.setItem('kc_closings', JSON.stringify(closings));
          };
          const tip = (id, ms) => ({ id, time: iso(ms), registerId: K, amount: 0.5, training: false });
          const ent = (id, ms) => ({ withdrawalId: id, time: iso(ms), registerId: K, amount: 2, amountCents: 200, training: false });
          const wg = (id, ms) => ({ transferId: id, importedAt: iso(ms), time: iso(ms), registerId: K, total: 50, type: 'refill' });
          const bons = (s) => (s.tx || []).map((t) => t.bon).join(',');
          try { localStorage.removeItem('kc_abschluss_abdeckung_v1'); } catch (e) { /* */ }

          // 1) Normalfall unverändert: Abschluss vor 1 h, Verkäufe davor und danach
          setze([bon(1, -90 * MIN), bon(2, -30 * MIN)], [], [], [], [{ closingId: 'A', registerId: K, createdAt: iso(-60 * MIN), periodStart: null, periodEnd: iso(-60 * MIN) }]);
          let s = closingSnapshot();
          o.normal = { bons: bons(s), konflikt: !!s.uhrKonflikt, start: s.startAt === iso(-60 * MIN) };

          // 2) Uhr ging 2 h vor: Verkäufe/Posten mit vorgestellter Zeit, Abschluss F "in der Zukunft" (Abdeckung wie r146 sie speichert)
          setze([bon(1, 60 * MIN), bon(2, 90 * MIN)], [tip('TG1', 60 * MIN)], [ent('EN1', 70 * MIN)], [wg('WG1', 30 * MIN)], []);
          s = closingSnapshot();
          o.vorF = bons(s);
          try { kcAbdeckungSpeichern('F', kcAbdeckungAus(s)); } catch (e) { o.abdeckungFehler = e.message; }
          localStorage.setItem('kc_closings', JSON.stringify([{ closingId: 'F', registerId: K, createdAt: iso(120 * MIN), periodStart: null, periodEnd: iso(120 * MIN) }]));
          // Uhr zurückgestellt: neue Posten mit (richtiger) früherer Uhrzeit
          const tx2 = readTransactions().concat([bon(3, -2 * MIN), bon(4, -1 * MIN)]); saveTransactions(tx2);
          localStorage.setItem('kc_tip_records', JSON.stringify([tip('TG1', 60 * MIN), tip('TG2', -2 * MIN)]));
          localStorage.setItem('kc_cash_withdrawals_v018', JSON.stringify([ent('EN1', 70 * MIN), ent('EN2', -1 * MIN)]));
          localStorage.setItem('kc_cash_movements', JSON.stringify([wg('WG1', 30 * MIN), wg('WG2', -3 * MIN)]));
          s = closingSnapshot();
          o.nachF = { bons: bons(s), tips: (s.tips || []).map((t) => t.id).join(','), en: (s.withdrawals || []).map((w) => w.withdrawalId).join(','), wg: (s.movements || []).map((m) => m.transferId).join(','), konflikt: !!s.uhrKonflikt, altInZukunft: !!s.uhrKonflikt?.altInZukunft };
          try { const w = window.KCAbschlussPruefung.pruefe(s) || []; o.warnung = w.find((x) => x.code === 'uhr_zurueck')?.text || ''; } catch (e) { o.warnung = 'Fehler: ' + e.message; }

          // 3) Abschluss N mit zurückgestellter Uhr – danach zählt nur, was neu ist (nichts doppelt)
          let erg = null; try { erg = createClosing({}); } catch (e) { o.closingFehler = e.message; }
          o.N = erg && erg.payload ? { konflikt: erg.payload.uhrKonflikt === true, anzahl: erg.payload.transactionCount, abdeckung: !!JSON.parse(localStorage.getItem('kc_abschluss_abdeckung_v1') || '{}')[erg.payload.closingId], code: String(document.getElementById('closingPayload')?.value || '').startsWith('KCLOSE1:') } : { fehler: letzterAbschlussFehler || 'kein Abschluss' };
          document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
          saveTransactions(readTransactions().concat([bon(5, -10 * 1000)]));
          s = closingSnapshot();
          o.nachN = { bons: bons(s), tips: (s.tips || []).length, en: (s.withdrawals || []).length, wg: (s.movements || []).length };

          // 4) Altlast: zukünftiger Abschluss OHNE Abdeckung (vor r146) – nicht zu retten, aber sichtbar
          try { localStorage.removeItem('kc_abschluss_abdeckung_v1'); } catch (e) { /* */ }
          setze([bon(1, 60 * MIN), bon(3, -2 * MIN)], [], [], [], [{ closingId: 'X', registerId: K, createdAt: iso(120 * MIN), periodStart: null, periodEnd: iso(120 * MIN) }]);
          s = closingSnapshot();
          o.alt = { konflikt: !!s.uhrKonflikt, altInZukunft: !!s.uhrKonflikt?.altInZukunft };
          try { o.altWarnung = (window.KCAbschlussPruefung.pruefe(s) || []).find((x) => x.code === 'uhr_zurueck')?.text || ''; } catch (e) { o.altWarnung = ''; }
          try { o.sicherung = 'kc_abschluss_abdeckung_v1' in leseGeldAblagen() || SICHERUNG_GELD_ABLAGEN.includes('kc_abschluss_abdeckung_v1'); } catch (e) { o.sicherung = false; }
          return o;
        }).catch((e) => ({ fehler: e.message.split('\n')[0] }));
        if (r.fehler) pr(`${seite}: Kasse auswertbar`, false, r.fehler);
        else {
          pr(`${seite} M7: Normalfall unverändert (nur Bon nach dem Abschluss, Beginn = Abschlusszeit, kein Konflikt)`, r.normal.bons === '2' && !r.normal.konflikt && r.normal.start, JSON.stringify(r.normal));
          pr(`${seite} M7: erster Abschluss mit vorgestellter Uhr enthält Bon 1 und 2`, r.vorF === '1,2' && !r.abdeckungFehler, r.vorF + (r.abdeckungFehler || ''));
          pr(`${seite} M7: nach Zurückstellen der Uhr fallen Bon 3 und 4 nicht heraus (und 1, 2 nicht doppelt)`, r.nachF.bons === '3,4', JSON.stringify(r.nachF));
          pr(`${seite} M7: Trinkgeld, Entnahme, Wechselgeld ebenso (nur TG2, EN2, WG2)`, r.nachF.tips === 'TG2' && r.nachF.en === 'EN2' && r.nachF.wg === 'WG2', JSON.stringify(r.nachF));
          pr(`${seite} M7: Uhrzeit-Konflikt erkannt`, r.nachF.konflikt && !r.nachF.altInZukunft);
          pr(`${seite} M7: Abschluss-Prüfung warnt sichtbar (uhr_zurueck, „keiner fällt heraus“)`, /verstellt/.test(r.warnung) && /keiner fällt heraus/.test(r.warnung), r.warnung.slice(0, 120));
          pr(`${seite} M7: Abschluss N trägt uhrKonflikt, enthält 2 Bons, Abdeckung gespeichert, Abschlusscode steht da`, r.N && r.N.konflikt && r.N.anzahl === 2 && r.N.abdeckung && r.N.code, JSON.stringify(r.N));
          pr(`${seite} M7: danach zählt nur der neue Bon 5 – nichts doppelt`, r.nachN.bons === '5' && r.nachN.tips === 0 && r.nachN.en === 0 && r.nachN.wg === 0, JSON.stringify(r.nachN));
          pr(`${seite} M7: Altlast ohne Abdeckung → deutliche Warnung „können fehlen“`, r.alt.konflikt && r.alt.altInZukunft && /können fehlen/.test(r.altWarnung), r.altWarnung.slice(0, 100));
          pr(`${seite} M7: Abdeckung ist Teil der Vollsicherung`, r.sicherung === true);
        }

        console.log(`— ${seite}: M6 Zweitfenster —`);
        const p2 = await ctx.newPage(); p2.on('pageerror', (e) => js.push('Fenster 2: ' + e.message)); p2.on('dialog', (dl) => dl.accept().catch(() => {}));
        await p2.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p2.waitForTimeout(2500);
        const z = await p2.evaluate(async () => {
          const o = { gesperrt: !!window.KCKasseFenster?.gesperrt?.() };
          await _txHydrated;
          const vorher = safeArray('kc_closings').length;
          let erg = null; try { erg = createClosing({}); } catch (e) { o.fehler = e.message; }
          o.abschluss = !!(erg && erg.payload); o.gleich = safeArray('kc_closings').length === vorher; o.meldung = letzterAbschlussFehler;
          const fn = (window.__abfrage || [])[0]; o.abfrageDa = !!fn; if (fn) await fn();
          return o;
        }).catch((e) => ({ fehler: e.message.split('\n')[0] }));
        await p2.waitForTimeout(300);
        const abfragenZwei = zaehler.get(p2) || 0;
        const vorEins = zaehler.get(p) || 0;
        await p.evaluate(async () => { const fn = (window.__abfrage || [])[0]; if (fn) await fn(); }).catch(() => {});
        await p.waitForTimeout(300);
        const abfragenEins = (zaehler.get(p) || 0) - vorEins;
        pr(`${seite} M6: zweites Fenster ist gesperrt`, z.gesperrt === true, JSON.stringify(z));
        pr(`${seite} M6: gesperrtes Fenster macht keinen Abschluss (Hinweis „anderen Fenster“)`, z.abschluss === false && z.gleich && /anderen Fenster/.test(z.meldung || ''), JSON.stringify(z));
        pr(`${seite} M6: gesperrtes Fenster holt keine Fernbefehle ab`, z.abfrageDa && abfragenZwei === 0, `Abfragen ${abfragenZwei}`);
        pr(`${seite} M6: das Fenster mit der Kasse holt sie weiterhin ab`, abfragenEins >= 1, `Abfragen ${abfragenEins}`);
        pr(`${seite}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | '));
        await ctx.close();
      }
    } finally { await b.close(); server.close(); }
  }
  console.log(`\n${n - f}/${n} bestanden${f ? `, ${f} FEHLER` : ''}`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
