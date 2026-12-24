/* r181 (24.12.2026) – restliche Punkte aus der elften Prüfung, Kasse. Aufruf: node tests/pruefung-elf-rest-kasse.test.cjs
   R1 KC-SCHULUNG-KEINE-ECHTEN-ZAHLEN: Liegen echte Daten der Kasse auf dem Gerät, zeigt die Schulungskasse keinen X-Bericht und
      schließt nicht ab; auf einem reinen Schulungsgerät bleibt alles wie bisher.
   R2 KC-KASSE-MENGE-RUECKFRAGE: Menge ab 100 erst nach Rückfrage (Andere Menge und Zahlenblock).
   R3 KC-ABSCHLUSS-SPEICHER-VOLL: voller Speicher -> kein Abschluss, Klartext, danach geht es wieder. */
'use strict';
const H = require('./hilfe-kasse-browser.cjs');
const pr = H.pruefer(10);
(async () => {
  for (const d of ['pos', 'schulung/pos']) {
    const a = H.lies(d + '/app.js'), s = H.lies(d + '/kc-schulung.js'), h = H.lies(d + '/index.html'), sw = H.lies(d + '/service-worker.js');
    pr(`${d}: Kennungen im Programm`, ['KC-KASSE-MENGE-RUECKFRAGE', 'KC-ABSCHLUSS-SPEICHER-VOLL', 'KC-SCHULUNG-KEINE-ECHTEN-ZAHLEN'].every((k) => a.includes(k)));
    pr(`${d}: Schulungs-Modul 0.1.4 in Seite und Zwischenspeicher`, s.includes('0.1.4 (r181)') && [h, sw].every((x) => x.includes('kc-schulung.js?build=0.1.4')));
    pr(`${d}: Schulungstablet nennt den Rückweg (?schulung=0)`, s.includes('zurück zur echten Kasse: Adresse der Kasse mit ?schulung=0 öffnen'));
  }
  pr('Schulungskasse hat denselben Programmtext (Schulungs-Modul)', H.lies('pos/kc-schulung.js') === H.lies('schulung/pos/kc-schulung.js'));
  pr('Test läuft in der Kassen-Prüfung (CI)', H.lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-elf-rest-kasse.test.cjs'));

  // R2, R3
  await H.mitKasse(['pos', 'schulung/pos'], async (p, seite, js) => {
    const r = await p.evaluate(async () => {
      const zu = () => document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
      const aus = {}, P = (id) => PRODUCTS.find((x) => x.id === id);
      const leeren = () => { zu(); state.cart = []; resetDiscount(); state.given = 0; };
      const dazu = (x, n = 1) => { for (let i = 0; i < n; i++) addConfiguredProduct(saleProductView(x), null); };
      const frage = () => (document.getElementById('confirmDialog').open ? document.getElementById('confirmText').textContent : '');
      // R2
      leeren(); dazu(P('grot'), 1); state.selectedCartKey = state.cart[0].key;
      applyQuantity(99); aus.r2Klein = [state.cart[0].qty, frage()]; zu();
      applyQuantity(150); aus.r2Frage = frage(); aus.r2Vorher = state.cart[0].qty;
      document.getElementById('confirmDialog').close(); aus.r2Abgebrochen = state.cart[0].qty;
      applyQuantity(150); document.getElementById('confirmAction').click(); aus.r2Bestaetigt = state.cart[0].qty; zu();
      applyQuantity(1000); aus.r2Zuviel = [state.cart[0].qty, frage()]; zu();
      // Zahlenblock
      leeren(); dazu(P('grot'), 1); state.selectedCartKey = state.cart[0].key;
      setKeypadMode('quantity'); state.keypadBuffer = '250'; applyKeypadValue(); aus.r2BlockFrage = frage(); aus.r2BlockVorher = state.cart[0].qty;
      if (document.getElementById('confirmDialog').open) document.getElementById('confirmAction').click(); aus.r2BlockNach = state.cart[0].qty; zu();
      leeren(); dazu(P('grot'), 1); state.selectedCartKey = state.cart[0].key; setKeypadMode('quantity'); state.keypadBuffer = '7'; applyKeypadValue(); aus.r2BlockKlein = [state.cart[0].qty, frage()]; zu(); setKeypadMode('cash');
      // R3
      leeren(); dazu(P('grot'), 1); state.given = 5000; await completeSale('cash', { silent: true }); zu();
      const n0 = safeArray(CLOSING_KEY).length, echt = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) { if (k === CLOSING_KEY) { const e = new Error('voll'); e.name = 'QuotaExceededError'; throw e; } return echt.call(this, k, v); };
      let wurf = ''; try { createClosing({}); } catch (e) { wurf = String(e && e.message); }
      aus.r3 = { wurf, n: safeArray(CLOSING_KEY).length - n0, offen: closingSnapshot().tx.length }; zu();
      // über den Knopfweg: das Fenster meldet es selbst
      let knopf = null; try { knopf = abschliessenMitRueckmeldung({ geprueft: true }); } catch (e) { knopf = 'WURF ' + e.message; }
      aus.r3Knopf = { erg: knopf === null || knopf === undefined ? 'nichts' : (typeof knopf === 'string' ? knopf : 'abschluss'), n: safeArray(CLOSING_KEY).length - n0, sicht: document.body.innerText.includes('Der Speicher dieses Tablets ist voll') }; zu();
      Storage.prototype.setItem = echt;
      const ok = createClosing({}); zu(); aus.r3Danach = { erg: !!(ok && ok.payload), n: safeArray(CLOSING_KEY).length - n0, offen: closingSnapshot().tx.length };
      return aus;
    });
    pr(`${seite}: R2 Menge 99 ohne Rückfrage`, r.r2Klein[0] === 99 && r.r2Klein[1] === '');
    pr(`${seite}: R2 Menge 150: Rückfrage mit Betrag, Menge bleibt bis zur Antwort; Abbrechen ändert nichts`, /Menge 150/.test(r.r2Frage) && /€/.test(r.r2Frage) && r.r2Vorher === 99 && r.r2Abgebrochen === 99, r.r2Frage);
    pr(`${seite}: R2 nach Bestätigen gilt 150; 1000 bleibt abgelehnt`, r.r2Bestaetigt === 150 && r.r2Zuviel[0] === 150 && r.r2Zuviel[1] === '');
    pr(`${seite}: R2 Zahlenblock: 250 erst nach Rückfrage, 7 sofort`, /Menge 250/.test(r.r2BlockFrage) && r.r2BlockVorher === 1 && r.r2BlockNach === 250 && r.r2BlockKlein[0] === 7 && r.r2BlockKlein[1] === '', `${r.r2BlockFrage} ${r.r2BlockVorher}/${r.r2BlockNach}/${r.r2BlockKlein}`);
    pr(`${seite}: R3 voller Speicher: Klartext statt Browsermeldung, kein Abschluss, Bon bleibt offen`, /^Der Speicher dieses Tablets ist voll\. Es ist nichts verloren/.test(r.r3.wurf) && r.r3.n === 0 && r.r3.offen >= 1, JSON.stringify(r.r3).slice(0, 200));
    pr(`${seite}: R3 über den Abschluss-Knopf: Meldung sichtbar, kein Programmabbruch, kein Abschluss`, r.r3Knopf.erg !== 'abschluss' && !/^WURF/.test(r.r3Knopf.erg) && r.r3Knopf.n === 0 && r.r3Knopf.sicht, JSON.stringify(r.r3Knopf));
    pr(`${seite}: R3 Gegenprobe – danach gelingt der Abschluss und enthält den Bon`, r.r3Danach.erg && r.r3Danach.n === 1 && r.r3Danach.offen === 0, JSON.stringify(r.r3Danach));
    pr(`${seite}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | '));
  });

  // R1 – so, wie ausgeliefert, ohne Kassen-PC (kein /schulung/anmelden)
  await H.mitKasse(['pos'], async (p, seite, js, ctx) => {
    const basis = new URL(p.url()).origin + '/';
    const start = async (pfad) => { const q = await ctx.newPage(); q.on('dialog', (d) => d.accept().catch(() => {})); await q.goto(basis + pfad); await q.waitForTimeout(2500); await q.getByText('KASSE STARTEN').click({ timeout: 3000 }).catch(() => {}); await q.waitForTimeout(800); await q.evaluate(async () => { await _txHydrated; document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } }); }); return q; };
    const buchen = (q) => q.evaluate(async () => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); state.cart = []; addConfiguredProduct(saleProductView(PRODUCTS.find((x) => x.id === 'grot')), null); state.given = 5000; const rec = await completeSale('cash', { silent: true }); document.querySelectorAll('dialog[open]').forEach((d) => d.close()); return String(rec && rec.bon); });
    const lage = (q) => q.evaluate(() => { const s = closingSnapshot(); return { kasse: state.master.registerId, uebung: state.master.trainingMode === true, bons: s.tx.length, bar: Math.round(s.cashSales * 100), abschluesse: safeArray(CLOSING_KEY).length }; });
    await buchen(p); await buchen(p); const vorher = await lage(p); await p.close();
    const s = await start('schulung/pos/index.html'); const tBon = await buchen(s);
    const sch = await s.evaluate(() => { const zu = () => document.querySelectorAll('dialog[open]').forEach((d) => d.close()); const aus = { uebung: state.master.trainingMode === true };
      openXBerichtDialog(); aus.xOffen = document.getElementById('xBerichtDialog').open; aus.xText = document.getElementById('messageText').textContent; zu();
      openClosingDialog(); aus.cOffen = document.getElementById('closingDialog')?.open === true; zu();
      const n0 = safeArray(CLOSING_KEY).length; const e = createClosing({}); aus.abschluss = e === null; aus.grund = letzterAbschlussFehler; aus.n = safeArray(CLOSING_KEY).length - n0; zu(); return aus; }); await s.close();
    const e = await start('pos/index.html'); const danach = await lage(e);
    const echtX = await e.evaluate(() => { openXBerichtDialog(); const o = document.getElementById('xBerichtDialog').open; document.querySelectorAll('dialog[open]').forEach((d) => d.close()); return o; }); await e.close();
    pr('R1 echte Kasse vorher: zwei Bons offen', vorher.bons === 2 && !vorher.uebung, JSON.stringify(vorher));
    pr('R1 Schulungskasse bei echten Daten: kein X-Bericht, Klartext', sch.uebung && /^T-/.test(tBon) && !sch.xOffen && /nur in der echten Kasse/.test(sch.xText), JSON.stringify(sch).slice(0, 200));
    pr('R1 Schulungskasse bei echten Daten: kein Abschluss-Fenster, kein Abschluss gespeichert', !sch.cOffen && sch.abschluss && sch.n === 0 && /echte Bons dieser Kasse/.test(sch.grund));
    pr('R1 echte Kasse danach: kein Übungsmodus, beide Bons weiter offen, X-Bericht geht', danach.kasse === vorher.kasse && !danach.uebung && danach.bons === 2 && danach.bar === vorher.bar && echtX, JSON.stringify(danach));
    // Gegenprobe: reines Schulungsgerät - X-Bericht und Übungs-Abschluss gehen, auch zweimal hintereinander
    const c2 = await ctx.browser().newContext({ serviceWorkers: 'block', timezoneId: 'Europe/Berlin' });
    await c2.route('**/*', (q) => (q.request().url().startsWith(basis) ? q.continue() : q.abort())); await c2.route(/\/kc-sync-master-data(\?.*)?$/, (q) => q.fulfill({ status: 200, contentType: 'application/json', body: '{"vorhanden":false}' })); await c2.route(/\/kc-sync-(record-event|hoechste-bon|sicherung)(\?.*)?$/, (q) => q.abort()); await c2.routeWebSocket(/.*/, (ws) => ws.close());
    await c2.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
    const r = await c2.newPage(); r.on('dialog', (d) => d.accept().catch(() => {})); await r.goto(basis + 'schulung/pos/index.html'); await r.waitForTimeout(2500); await r.getByText('KASSE STARTEN').click({ timeout: 3000 }).catch(() => {}); await r.waitForTimeout(800);
    const rein = await r.evaluate(async () => { await _txHydrated; const zu = () => document.querySelectorAll('dialog[open]').forEach((d) => d.close()); zu();
      openXBerichtDialog(); const x = document.getElementById('xBerichtDialog').open; zu(); const n0 = safeArray(CLOSING_KEY).length;
      const a1 = createClosing({}); zu(); const a2 = createClosing({}); zu(); openXBerichtDialog(); const x2 = document.getElementById('xBerichtDialog').open; zu();
      return { x, x2, a1: !!(a1 && a1.payload), a2: !!(a2 && a2.payload), n: safeArray(CLOSING_KEY).length - n0, grund: letzterAbschlussFehler }; }); await c2.close();
    pr('R1 Gegenprobe – reines Schulungsgerät: X-Bericht und Übungs-Abschluss wie bisher (auch wiederholt)', rein.x && rein.x2 && rein.a1 && rein.a2 && rein.n === 2, JSON.stringify(rein));
    pr('R1 keine Skriptfehler', js.length === 0, js.slice(0, 2).join(' | '));
  }, { uebung: true });
  pr.ende();
})();
