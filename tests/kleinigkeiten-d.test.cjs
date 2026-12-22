/* r139 (20.12.2026) – dritte Prüfung, Paket D „Kleinigkeiten“. Aufruf: node tests/kleinigkeiten-d.test.cjs
   Prüft (ohne die Korrekturen jeweils rot):
   Kasse:  D1 KC-KASSE-GUTSCHEIN-BON              ganz mit Gutschein bezahlt: „GUTSCHEIN“ statt „VOUCHER“, Gutscheinzeile ohne „?“
           D2 KC-KASSE-HALB-RUECKGAENGIG          „Rückgängig“ nach dem Auflösen einer ½-Portion stellt sie wieder her
           D3 KC-KASSE-TRINKGELD-OHNE-OFFENEN-BON Trinkgeld bei offenem Bon ohne die Nummer des noch nicht gebuchten Bons
           D4 KC-XBERICHT-SPENDEN-ZEITRAUM        Spenden im X-Bericht mit denselben Zeitgrenzen wie der Rest
   PC-Manager: D5 Storno einer Reklamationsauszahlung positiv, kein „-0,00 €“ · D6 Export = angezeigte Zeilen
           D7 Warengruppenfilter zählt gelöschte Artikel wie das Kreisdiagramm · D8 „½ Portion erlaubt“ nur Anzeige der Regel
           D9 Feld „Erinnerung nach … Sekunden“ · D10 Trinkgeld-Storno lesbar
   Schulung: D11 Version aus der Build-Kennung · D12 Titel der Startseite · D13 Standardfüllung, Erinnerungsfeld, Aushilfe
           D14 Zeiterfassung 0.5.1 (kein REL-005) */
'use strict';
const { ohneUebungszwang } = require('./hilfe-kasse-browser.cjs');   // r167: Schulungskasse bucht sonst nur Übungsbons
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');

console.log('— Quelltext —');
{
  const s = lies('schulung/pos/app.js');
  pr('D11 Schulungskasse: keine fest eingetragene Version „Repair 12“ mehr, Selbstprüfung wie in der Kasse', !s.includes('const VERSION="V0.31.3.6 Repair 12";') && s.includes('add("version","Versionsstand",/ Stand r\\d+$/.test(VERSION)'));
  const start = lies('index.html'), titel = (start.match(/<title>[^<]*V(0\.29\.\d+)/) || [])[1], text = (start.match(/Schulung V(0\.29\.\d+) ·/) || [])[1];
  pr('D12 Startseite: Titel und Text nennen dieselbe Schulungsversion', titel && titel === text, `${titel} / ${text}`);
  pr('D13 Schulung: Wechselgeld-Einstellungen gleich der Kasse (mit Standardfüllung)', lies('schulung/shared/kc-cash-measure-settings.js') === lies('shared/kc-cash-measure-settings.js') && lies('schulung/shared/kc-cash-measure-settings.js').includes('standardFill'));
  const man = JSON.parse(lies('schulung/latest-release-manifest.json')), soll = JSON.stringify(man).match(/"timeClockManager":\{"requiredVersion":"([^"]+)"/)?.[1];
  const ist = (lies('schulung/pc-manager/time-clock-manager.js').match(/const VERSION = '([^']+)'/) || [])[1];
  pr('D14 Schulung: Zeiterfassung hat die verlangte Version (kein REL-005)', soll && ist === soll && lies('schulung/pc-manager/time-clock-manager.js') === lies('pc-manager/time-clock-manager.js'), `geladen ${ist}, verlangt ${soll}`);
  for (const d of ['pc-manager', 'schulung/pc-manager']) pr(`D9 ${d}: Feld „Erinnerung nach … Sekunden“ vorhanden`, lies(d + '/index.html').includes('id="sAbschlussErinnerung"'));
}

let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); console.log(`\n${n - f}/${n} Prüfungen bestanden`); process.exit(f ? 1 : 0); }
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const ohneLaerm = (js) => js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR|4739|supabase|aborted/i.test(x));

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
  const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
  try {
    for (const seite of ['pos', 'schulung/pos']) {
      console.log(`— ${seite} —`);
      const ctx = await ohneUebungszwang(b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, timezoneId: 'Europe/Berlin' }));
      await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
      await ctx.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await ctx.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
      await p.clock.setFixedTime(new Date('2026-12-20T15:30:00+01:00'));
      await p.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
      await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(800);
      const r = await p.evaluate(async () => {
        const warte = (ms) => new Promise((x) => setTimeout(x, ms));
        const zu = () => document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
        const P = (id) => PRODUCTS.find((x) => x.id === id), out = { fehler: [] };
        const wagen = (ids) => { state.cart = []; resetDiscount(); state.given = 0; ids.forEach((id) => addConfiguredProduct(P(id), null)); renderCart(); };
        const schritt = async (name, fn) => { try { await fn(); } catch (e) { out.fehler.push(name + ': ' + e.message); } zu(); };
        state.master.trainingMode = false; state.master.receipt = { ...(state.master.receipt || {}), vat: 'peritem' }; saveMaster(); zu();
        out.version = VERSION;
        // D1 Gutschein
        await schritt('gutschein', async () => {
          wagen(['grot']); const voll = await completeSale('voucher', { silent: true }); zu();
          out.bonVoll = bonSeite(voll, false).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
          // Teilzahlung: Gutscheinzeile wie von kcGutscheinAnrechnen im gebuchten Bon (die Prüfung des Gutscheins braucht den Kassen-PC)
          wagen(['grot']); state.given = 20; const teil = await completeSale('cash', { silent: true }); zu();
          const mitGutschein = { ...teil, items: [...teil.items, { key: 'gutschein:TEST1', id: 'VOUCHER-TEST1', name: 'Gutschein TEST1', price: -1, qty: 1, lineTotal: -1, category: 'Gutschein', voucherCredit: { code: 'TEST1' } }] };
          const html = bonSeite(mitGutschein, false);
          out.gutscheinAngerechnet = typeof kcGutscheinAnrechnen === 'function';
          out.gutscheinUst = (html.match(/Gutschein TEST1<\/td><td class="sum">[^<]*<\/td><td class="ust">([^<]*)<\/td>/) || [])[1];
        });
        // D2 ½-Portion auflösen und zurücknehmen
        await schritt('halb', async () => {
          const z = () => state.cart.map((x) => `${x.id}:${x.qty}:${Number(x.portionFactor || 1) === 0.5 ? 'halb' : 'ganz'}`).join(',');
          wagen(['grot']); state.cart[0].qty = 2; state.selectedCartKey = state.cart[0].key; renderCart();
          toggleSelectedHalfPortion(); out.halbVorher = z();
          halbeAufloesen(state.cart.findIndex((x) => Number(x.portionFactor || 1) === 0.5)); out.halbAufgeloest = z();
          undoQuantityChange(); out.halbZurueck = z();
          wagen(['grot']); state.selectedCartKey = state.cart[0].key; toggleSelectedHalfPortion(); out.einzelVorher = z();
          halbeAufloesen(0); out.einzelAufgeloest = z();
          undoQuantityChange(); out.einzelZurueck = z();
          state.cart = []; renderCart();
        });
        // D3 Trinkgeld bei offenem Bon
        await schritt('trinkgeld', async () => {
          wagen(['gruenkohl']); const offen = bonText(); setGiven(1); el('tipBtn').click(); await warte(300); zu();
          const t = tipRecords().at(-1) || {}; out.tippBon = t.bonNumber; out.tippQuelle = t.source; out.offenerBon = offen;
          state.cart = []; resetDiscount(); renderCart();    // Bon verworfen - die Nummer wird neu vergeben
          wagen(['gruenkohl']); state.given = 20; const neu = await completeSale('cash', { silent: true }); zu();
          out.neuerBon = neu.bon;
          const vor = tipRecords().length; await reverseCompletedTransaction(readTransactions().find((x) => x.transactionId === neu.transactionId), 'Test'); zu();
          out.tippStorno = tipRecords().slice(vor).filter((x) => /-storno$/.test(String(x.source))).length;
          out.tipFeld = (() => { wagen(['gruenkohl']); state.given = 0; el('tipBtn').click(); const v = el('tipBonNumber').value; zu(); state.cart = []; renderCart(); return v; })();
        });
        // D4 Spenden im X-Bericht mit Zeitgrenze
        await schritt('spenden', async () => {
          const jetzt = Date.now(), iso = (ms) => new Date(ms).toISOString();
          const liste = JSON.parse(localStorage.getItem('kc_donation_records') || '[]');
          liste.push({ id: 'SP-VOR', time: iso(jetzt - 60000), registerId: state.master.registerId, amount: 1, source: 'pfand-spende' });
          liste.push({ id: 'SP-NACH', time: iso(jetzt + 3600000), registerId: state.master.registerId, amount: 5, source: 'pfand-spende' });
          localStorage.setItem('kc_donation_records', JSON.stringify(liste));
          const zeile = (s) => { const z = {}; xBerichtAbschnitte(s).forEach((a) => a.zeilen.forEach((x) => { z[x[0]] = String(x[1]).replace(/\s/g, ' '); })); return z['Spenden (Pfand als Spende)']; };
          out.spendenBis = zeile(closingSnapshot(iso(jetzt)));
        });
        return out;
      });
      pr(`${seite}: Bericht ohne Abbruch`, !r.fehler.length, r.fehler.join(' | '));
      pr(`${seite}: D11 Version aus der Build-Kennung („Stand r…“)`, / Stand r\d+$/.test(r.version), r.version);
      pr(`${seite}: D1 ganz mit Gutschein: Bon zeigt „GUTSCHEIN“, nicht „VOUCHER“`, /GUTSCHEIN/.test(r.bonVoll || '') && !/VOUCHER/.test(r.bonVoll || ''), (r.bonVoll || '').match(/Zahlart.{0,30}/)?.[0]);
      pr(`${seite}: D1 Gutscheinzeile ohne „?“ in der Steuerspalte`, r.gutscheinAngerechnet && r.gutscheinUst === '', JSON.stringify(r.gutscheinUst));
      pr(`${seite}: D2 „Rückgängig“ nach Auflösen (mit ganzer Zeile): ½-Portion wieder da`, r.halbVorher === 'grot:1:ganz,grot:1:halb' && r.halbAufgeloest === 'grot:2:ganz' && r.halbZurueck === r.halbVorher, `${r.halbVorher} → ${r.halbAufgeloest} → ${r.halbZurueck}`);
      pr(`${seite}: D2 „Rückgängig“ nach Auflösen (einzelne Zeile): wieder ½`, r.einzelVorher === 'grot:1:halb' && r.einzelAufgeloest === 'grot:1:ganz' && r.einzelZurueck === 'grot:1:halb', `${r.einzelVorher} → ${r.einzelAufgeloest} → ${r.einzelZurueck}`);
      pr(`${seite}: D3 Trinkgeld bei offenem Bon ohne dessen (noch nicht gebuchte) Nummer`, r.tippQuelle === 'manual-direct' && r.tippBon === null, JSON.stringify({ bon: r.tippBon, offen: r.offenerBon, q: r.tippQuelle }));
      pr(`${seite}: D3 Storno des nächsten Bons mit derselben Nummer bucht kein Trinkgeld ab`, r.neuerBon === r.offenerBon && r.tippStorno === 0, JSON.stringify({ neu: r.neuerBon, storno: r.tippStorno }));
      pr(`${seite}: D3 Trinkgeld-Fenster schlägt keine Nummer eines offenen Bons vor`, r.tipFeld === '', JSON.stringify(r.tipFeld));
      pr(`${seite}: D4 X-Bericht bis jetzt: Spende nach der Grenze zählt nicht`, /^1,00 €.*\(1 Vorgang\)$/.test(r.spendenBis || ''), r.spendenBis);
      pr(`${seite}: keine Skriptfehler`, ohneLaerm(js).length === 0, ohneLaerm(js).join(' | ').slice(0, 300));
      await ctx.close();
    }

    for (const seite of ['pc-manager', 'schulung/pc-manager']) {
      console.log(`— ${seite} —`);
      const ctx = await ohneUebungszwang(b.newContext({ serviceWorkers: 'block', viewport: { width: 1400, height: 900 }, timezoneId: 'Europe/Berlin' }));
      await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
      await ctx.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await ctx.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(3000);
      const r = await p.evaluate(() => {
        const out = { fehler: [] }; window.alert = () => {};
        const schritt = (name, fn) => { try { fn(); } catch (e) { out.fehler.push(name + ': ' + e.message); } };
        ['rRegister', 'rFrom', 'rTo', 'rOperator'].forEach((id) => { if (el(id)) el(id).value = ''; });
        // D5/D6/D13 Entnahmen
        schritt('entnahmen', () => {
          cashWithdrawals = [
            { withdrawalId: 'W1', time: '2026-12-20T14:00:00.000Z', registerId: 'KASSE-01', registerName: 'Kasse 1', amount: 3.5, reason: 'Reklamation', complaint: { reason: 'Qualität', articles: [{ qty: 1, name: 'Glühwein' }], refundBon: '000120' } },
            { withdrawalId: 'W2', time: '2026-12-20T14:10:00.000Z', registerId: 'KASSE-01', registerName: 'Kasse 1', amount: -3.5, reason: 'Reklamation', reversalOf: 'W1', complaint: { reason: 'Qualität', articles: [{ qty: 1, name: 'Glühwein' }], refundBon: '000120' } },
            { withdrawalId: 'W3', time: '2026-12-20T14:20:00.000Z', registerId: 'KASSE-01', registerName: 'Kasse 1', amount: 0, reason: 'Reklamation', complaint: { reason: 'Ersatz', articles: [] } },
            { withdrawalId: 'W4', time: '2026-12-20T14:30:00.000Z', registerId: 'KASSE-01', registerName: 'Kasse 1', amount: 20, reason: 'Direktbezahlung Aushilfe', aushilfe: { id: 'kc-0016', name: 'Maus' } }
          ];
          el('rDataType').value = 'withdrawals'; renderReport();
          const zeilen = [...el('reportBody').querySelectorAll('tr')].map((tr) => [...tr.children].map((td) => td.textContent.replace(/\s/g, ' ').trim()));
          out.betraege = zeilen.map((z) => z.at(-1));
          out.aushilfe = zeilen.some((z) => z.some((c) => /Direktbezahlung Aushilfe · Maus/.test(c)));
          const ex = exportRows(); out.exportAnzahl = ex.length; out.anzeigeAnzahl = zeilen.length;
          out.exportErste = ex[0] && ex[0][0]; out.exportBetraege = ex.map((z) => z.at(-1));
          el('rDataType').value = 'sales'; renderReport();
        });
        // D7 Warengruppe gelöschter Artikel
        schritt('gruppe', () => {
          sales = [{ transactionId: 'TX-GEL', bon: '000777', time: '2026-12-20T13:00:00.000Z', registerId: 'KASSE-01', registerName: 'Kasse 1', type: 'sale', method: 'cash', due: 4, items: [{ id: 'geloescht-xyz', name: 'Alter Eintopf', category: 'Speisen', price: 4, qty: 1 }] }];
          const sel = el('rGroup'); if (![...sel.options].some((o) => o.value === 'Speisen')) sel.add(new Option('Speisen', 'Speisen'));
          sel.value = 'Speisen'; out.gruppeZeilen = filteredSales().length; sel.value = '';
        });
        // D8 ½ Portion
        schritt('halb', () => {
          const i = articles.findIndex((a) => a.id === 'grot'); loadArticle(i);
          const k = el('aHalfAllowed'); out.halbGesperrt = k.disabled; out.halbAnfang = k.checked;
          el('aCategory').value = 'Pfand'; el('aCategory').dispatchEvent(new Event('change')); out.halbPfand = k.checked;
          out.halbErklaerung = !!document.getElementById('aHalfRegel');
          loadArticle(i);
        });
        // D9 Erinnerung
        schritt('erinnerung', () => {
          const feld = el('sAbschlussErinnerung'); out.erinnerungFeld = !!feld; if (feld) feld.value = '45';
          el('saveSettings').click(); out.erinnerungGespeichert = settings.abschlussErinnerungSek;
        });
        // D10 Trinkgeld-Storno
        schritt('storno', () => {
          managerTips = [{ id: 'T1', time: '2026-12-20T13:00:00.000Z', registerId: 'KASSE-01', amount: 1, source: 'aufrunden' }, { id: 'T2', time: '2026-12-20T13:05:00.000Z', registerId: 'KASSE-01', amount: -1, source: 'aufrunden-storno' }];
          window.KCSonderbuchungen.zeichnen(); out.sonder = el('kcSonderbuchungen').textContent.replace(/\s+/g, ' ');
        });
        return out;
      });
      pr(`${seite}: Ablauf ohne Abbruch`, !r.fehler.length, r.fehler.join(' | '));
      pr(`${seite}: D5 Storno einer Reklamationsauszahlung positiv, 0-€-Eintrag ohne „-0,00 €“`, JSON.stringify(r.betraege) === JSON.stringify(['-3,50 €', '3,50 €', '0,00 €', '-20,00 €']), JSON.stringify(r.betraege));
      pr(`${seite}: D6 CSV/Excel enthalten die angezeigten Entnahmen (nicht die Umsätze)`, r.exportAnzahl === r.anzeigeAnzahl && r.exportErste === 'Kasse 1' && JSON.stringify(r.exportBetraege) === JSON.stringify([-3.5, 3.5, 0, -20]), JSON.stringify({ n: r.exportAnzahl, a: r.anzeigeAnzahl, b: r.exportBetraege }));
      pr(`${seite}: D13 Entnahmeliste nennt die Aushilfe`, r.aushilfe);
      pr(`${seite}: D7 Warengruppenfilter zählt Zeilen gelöschter Artikel`, r.gruppeZeilen === 1, String(r.gruppeZeilen));
      pr(`${seite}: D8 „½ Portion erlaubt“ gesperrt, mit Erklärung, folgt der Warengruppe`, r.halbGesperrt === true && r.halbAnfang === true && r.halbPfand === false && r.halbErklaerung, JSON.stringify({ g: r.halbGesperrt, a: r.halbAnfang, p: r.halbPfand, e: r.halbErklaerung }));
      pr(`${seite}: D9 „Erinnerung nach … Sekunden“ wird gespeichert (nicht immer 30)`, r.erinnerungFeld && r.erinnerungGespeichert === 45, String(r.erinnerungGespeichert));
      pr(`${seite}: D10 „Ohne Umsatz“: Trinkgeld-Storno lesbar`, /Aufrunden \(Storno\)/.test(r.sonder || '') && !/aufrunden-storno/.test(r.sonder || ''), (r.sonder || '').match(/.{0,40}Storno.{0,20}/)?.[0]);
      pr(`${seite}: keine Skriptfehler`, ohneLaerm(js).length === 0, ohneLaerm(js).join(' | ').slice(0, 300));
      await ctx.close();
    }
  } catch (e) { pr('Testlauf ohne Abbruch', false, e.message.split('\n')[0]); } finally { await b.close(); server.close(); }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`); process.exit(f ? 1 : 0);
})();
