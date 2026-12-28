/* r197 (28.12.2026) – KC-REKLAMATION-ANDERE-KASSE: Reklamation mit Bons der anderen Kasse.  Aufruf: node tests/reklamation-andere-kasse.test.cjs
   Echter Manager-Dienst, zwei echte Kassen-Dienste, zwei Kassen im Browser.
   Dienst:  Auskunft ohne Personenangaben, Vormerkung, nie mehr als gekauft, Unklares gesperrt, nur gekoppelte Kassen.
   Kassen:  Bon der anderen Kasse wählen, bezahlter Preis, Bezug am Bon; zwei Kassen können dasselbe Stück nicht zweimal auszahlen;
            Storno des Bons nach der Reklamation anderswo gesperrt; Kassen-PC weg = klare Meldung, eigene Bons gehen weiter. */
'use strict';
const H = require('./hilfe-kasse-browser.cjs');
const http = require('http'), fs = require('fs'), os = require('os'), net = require('net'), path = require('path');
const pr = H.pruefer(8);
const DIENST = path.join(H.W, 'markt-kasse-suite', 'backend-source');
const { ManagerCompanion } = require(path.join(DIENST, 'manager-companion')), { DeviceCompanion } = require(path.join(DIENST, 'device-companion'));
const BA = require(path.join(DIENST, 'manager-companion', 'bon-auskunft.js'));
const freierPort = () => new Promise((r) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const post = (port, pfad, inhalt) => new Promise((r) => { const q = http.request({ host: '127.0.0.1', port, path: pfad, method: 'POST', headers: { 'Content-Type': 'application/json' } }, (a) => { let b = ''; a.on('data', (c) => { b += c; }); a.on('end', () => r({ status: a.statusCode, body: b })); }); q.on('error', () => r({ status: 0, body: '' })); q.end(inhalt); });

(async () => {
  for (const d of ['pos', 'schulung/pos']) pr(`${d}: Modul in Seite und Zwischenspeicher, vor der Reklamation geladen`, /kc-reklamation-fremd\.js\?build=0\.1\.0', 'kc-reklamation\.js/.test(H.lies(d + '/index.html')) && H.lies(d + '/service-worker.js').includes('kc-reklamation-fremd.js?build=0.1.0'));
  pr('Test läuft in der Kassen-Prüfung (CI)', H.lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/reklamation-andere-kasse.test.cjs'));

  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-rek-fremd-')), HTTPS = await freierPort(), LIVE = await freierPort();
  const mgr = new ManagerCompanion({ dbPath: path.join(ordner, 'mgr.sqlite') }), live = mgr._setupLiveMonitor.bind(mgr); mgr._setupLiveMonitor = () => live(LIVE);
  await mgr.start(HTTPS);
  const dienste = {};
  try {
    for (const k of ['KASSE-01', 'KASSE-02']) {
      const dev = new DeviceCompanion({ dbPath: path.join(ordner, k + '.sqlite') });
      await dev.pair({ pairingToken: mgr.issuePairingToken(), expectedFingerprint: mgr.identity.fingerprint, host: '127.0.0.1', port: HTTPS, registerLabel: k });
      dev.knownManagerHost = { host: '127.0.0.1', port: HTTPS };
      const port = await freierPort(); await dev.startLocalStatusServer(port); dienste[k] = { dev, port };
    }

    console.log('— Dienst —');
    let nr = 0;
    const rein = (p) => mgr.db.prepare('INSERT INTO received_events (event_id, device_instance_id, sequence_number, type, payload, received_at) VALUES (?, ?, ?, ?, ?, ?)').run('t' + (++nr), 'test', nr, 'sale', JSON.stringify(p), new Date().toISOString());
    const bon = (id, x = {}) => ({ transactionId: id, bon: '000900', type: 'sale', registerId: 'KASSE-09', registerName: 'Kasse 9', operator: 'Geheim', helperGroup: 'Gruppe', voucherCode: 'GS-X', time: '2026-01-01T10:00:00Z', method: 'cash', due: 9, items: [{ key: 'a', id: 'a', name: 'Ware', qty: 3, price: 3, note: 'Notiz' }, { key: 'v', voucherCredit: { code: 'GS-GEHEIM' }, name: 'Gutschein GS-GEHEIM', price: -1, qty: 1 }], ...x });
    rein(bon('b1')); rein(bon('b1')); rein(bon('ueb', { training: true })); rein(bon('per', { type: 'personal' }));
    const l = BA.liste(mgr.db, 'KASSE-02', {});
    pr('Liste: nur echte Verkaufs-Bons, doppelte Meldung zählt einmal', l.bons.length === 1 && l.bons[0].transactionId === 'b1' && l.stand[0].bekannt);
    pr('keine Bediener, Gutschein-Nummern, Helfergruppen, Notizen', !/Geheim|GEHEIM|GS-|Gruppe|Notiz/.test(JSON.stringify(l)), JSON.stringify(l.bons[0]).slice(0, 200));
    pr('eigene Bons nicht in der Liste, aber über die Nummer zu finden', BA.liste(mgr.db, 'kasse-09', {}).bons.length === 0 && BA.liste(mgr.db, 'KASSE-09', { nummer: '900' }).bons.length === 1 && BA.liste(mgr.db, 'KASSE-02', { nummer: 'abc' }).bons.length === 0);
    const z = (stueck) => [{ bonId: 'b1', zeile: 'a', stueck, cents: stueck * 300 }];
    const v1 = BA.vormerken(mgr.db, 'KASSE-02', { anspruchId: 'x1', zeilen: z(2), bekannt: [] });
    const v2 = BA.vormerken(mgr.db, 'KASSE-03', { anspruchId: 'x2', zeilen: z(1), bekannt: [] });
    const v3 = BA.vormerken(mgr.db, 'KASSE-03', { anspruchId: 'x2', zeilen: z(2), bekannt: ['x1'] });
    const v4 = BA.vormerken(mgr.db, 'KASSE-03', { anspruchId: 'x2', zeilen: z(1), bekannt: ['x1'] });
    pr('Vormerkung: erste geht, zweite erst mit Kenntnis der ersten, nie mehr als gekauft', v1.ok && v2.grund === 'stand_veraltet' && v2.stand[0].ansprueche.length === 1 && v3.grund === 'zu_viel' && v4.ok, JSON.stringify([v1, v2.grund, v3.grund, v4]));
    pr('verlängern geht, fremde Kasse kann nicht freigeben, eigene schon', BA.vormerken(mgr.db, 'KASSE-02', { anspruchId: 'x1', zeilen: z(2), bekannt: ['x2'] }).ok && BA.freigeben(mgr.db, 'KASSE-03', ['x1']).frei === 0 && BA.freigeben(mgr.db, 'KASSE-02', ['x1']).frei === 1);
    rein({ transactionId: 'r1', bon: '000005', type: 'sale', registerId: 'KASSE-03', items: [{ refund: true, qty: 1, price: -3, complaint: { bonTransactionId: 'b1', bonZeile: 'a', anspruchId: 'x2' } }] });
    const nachher = () => BA.liste(mgr.db, 'KASSE-02', { ids: ['b1'], mitBons: true }).stand[0];
    pr('gebuchte Reklamation ersetzt ihre Vormerkung', nachher().ansprueche.length === 1 && nachher().ansprueche[0].art === 'auszahlung' && nachher().ansprueche[0].cents === 300, JSON.stringify(nachher()));
    rein({ transactionId: 'r1s', bon: '000006', type: 'reversal', registerId: 'KASSE-03', originalTransactionId: 'r1' });
    pr('stornierte Reklamation gibt das Stück wieder frei', nachher().ansprueche.length === 0);
    pr('abgelaufene Vormerkung zählt nicht mehr', BA.vormerken(mgr.db, 'KASSE-03', { anspruchId: 'x9', zeilen: z(3), bekannt: [] }).ok && BA.liste(mgr.db, 'KASSE-02', { ids: ['b1'] }, Date.now() + BA.GILT_MS + 1000).stand[0].ansprueche.length === 0 && BA.freigeben(mgr.db, 'KASSE-03', ['x9']).ok);
    rein({ transactionId: 'r2', bon: '000007', type: 'sale', registerId: 'KASSE-03', kcSchlank: 2, complaintOfIds: 'b1', items: [{ refund: true, qty: 1, price: -3 }] });
    pr('gekürzte alte Reklamation ohne Zeile: unklar, Vormerkung abgelehnt', nachher().unklar === true && BA.vormerken(mgr.db, 'KASSE-02', { anspruchId: 'x5', zeilen: z(1), bekannt: [] }).grund === 'unklar');
    rein({ transactionId: 'b1s', bon: '000901', type: 'reversal', registerId: 'KASSE-09', originalTransactionId: 'b1' });
    pr('stornierter Bon: abgelehnt', BA.vormerken(mgr.db, 'KASSE-02', { anspruchId: 'x5', zeilen: z(1), bekannt: [] }).grund === 'storniert');
    const d2 = dienste['KASSE-02'];
    const ueber = await post(d2.port, '/kc-sync-bon-auskunft', JSON.stringify({ aktion: 'liste', nummer: '900' })), falsch = await post(d2.port, '/kc-sync-bon-auskunft', '{"aktion":"loeschen"}');
    pr('Kassen-Dienst reicht weiter, Unbekanntes lehnt er ab', ueber.status === 200 && JSON.parse(ueber.body).bons.length === 1 && falsch.status === 400, ueber.body.slice(0, 80));
    const ohne = await d2.dev._request({ host: '127.0.0.1', port: HTTPS }, 'POST', '/api/v1/bon-auskunft', { aktion: 'liste' }, {}, mgr.identity.fingerprint);
    pr('ohne Kopplung keine Auskunft', !!ohne.error && !ohne.bons, JSON.stringify(ohne));
    mgr.db.exec('DELETE FROM received_events');

    console.log('— Zwei Kassen —');
    let pcDa = true;
    const bruecke = (kasse) => async (ctx) => {
      const d = dienste[kasse];
      await ctx.route(/\/kc-sync-bon-auskunft(\?.*)?$/, async (q) => { if (!pcDa) return q.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"manager_nicht_erreichbar"}' }); const a = await post(d.port, '/kc-sync-bon-auskunft', q.request().postData()); q.fulfill({ status: a.status, contentType: 'application/json', body: a.body }); });
      await ctx.route(/\/kc-sync-record-event(\?.*)?$/, async (q) => { const a = await post(d.port, '/kc-sync-record-event', q.request().postData()); if (pcDa) await d.dev.sync().catch(() => {}); q.fulfill({ status: a.status, contentType: 'application/json', body: a.body }); });
    };
    const zu = (p) => p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } }));
    const angekommen = async (id) => { for (let i = 0; i < 60; i++) { for (const k of Object.values(dienste)) await k.dev.sync().catch(() => {}); if (mgr.db.prepare('SELECT COUNT(*) AS n FROM received_events WHERE payload LIKE ?').get(`%"transactionId":"${id}"%`).n) return true; await new Promise((r) => setTimeout(r, 200)); } return false; };
    const verkaufen = (p) => p.evaluate(async () => { state.cart = []; resetDiscount(); const w = PRODUCTS.filter((x) => x.category !== 'Pfand' && Number(x.price) >= 2 && !x.isFreieZahlung && !/pfand|wertmarke/i.test(`${x.id} ${x.name}`) && !x.optionGroup); const A = w[0];
      OFFERS.push(sanitizeOffer({ id: 'T-HH', name: 'Test-Happy-Hour', type: 'happyhour', productIds: [A.id], priceMode: 'fixed', priceValue: 1.5, startTime: '00:00', endTime: '23:59' }));
      addConfiguredProduct(saleProductView(A), null); addConfiguredProduct(saleProductView(A), null); OFFERS.splice(OFFERS.findIndex((o) => o.id === 'T-HH'), 1);
      state.given = 500; const r = await completeSale('cash', { silent: true }); return { id: r.transactionId, bon: r.bon, zeile: kcReklamationBonZeilen(r)[0].key, satz: r.items[0].taxRate }; });
    const reklamieren = (p, b, qty, art) => p.evaluate(async ([b2, q, a]) => { try { await kcReklamationBuchenPosten([{ bonId: b2.id, bonZeile: b2.zeile, qty: q }], 'Verbrannt', a, null); return ''; } catch (e) { return String(e.message); } }, [b, qty, art]);
    const kassieren = (p) => p.evaluate(async () => { const r = await completeSale('cash', { silent: true }); return r ? { id: r.transactionId, due: r.due, ids: r.complaintOfIds, bons: r.complaintOfBons, satz: r.items[0].taxRate, c: r.items[0].complaint } : { text: document.querySelector('dialog[open]')?.textContent || '' }; });
    const lief = await H.mitKasse(['pos'], async (k1, _s, js1) => {
      await H.mitKasse(['pos'], async (k2, _s2, js2) => {
        const b = await verkaufen(k1); await zu(k1);
        pr('Bon von Kasse 1 ist beim Kassen-PC', await angekommen(b.id));
        // Bedienung an Kasse 2
        await k2.evaluate(() => { const o = window.KCReklamation; (o.oeffnen || o.open || o.start).call(o); });
        await k2.click('[data-rek-bonaktion="liste"]');
        await k2.waitForSelector('[data-rek-fremdstand="ok"]', { timeout: 8000 });
        const liste = await k2.evaluate(() => [...document.querySelectorAll('[data-rek-fremd]')].map((x) => x.textContent));
        pr('Kasse 2 zeigt den Bon von Kasse 1 mit Kassenname', liste.length === 1 && /Kasse/i.test(liste[0]) && liste[0].includes(b.bon), liste);
        await k2.click('[data-rek-fremd]');
        const kopf = await k2.textContent('.kc-rek-bonzeile'), preis = await k2.textContent('.kc-rek-k-preis');
        pr('gewählter Bon nennt die Kasse, Preis = bezahlter Aktionspreis', /Bon \d+ · /.test(kopf) && /1,50/.test(preis), [kopf.slice(0, 60), preis]);
        await k2.evaluate(() => { const x = document.querySelector('[data-rek="schliessen"]'); if (x) x.click(); });
        const umsatzVorher = await k2.evaluate(() => readTransactions().length);
        // Kasse 2 merkt 1 Stück vor; Kasse 1 will beide
        pr('Kasse 2: 1 Stück zur Auszahlung', (await reklamieren(k2, b, 1, 'auszahlung')) === '');
        const e1 = await reklamieren(k1, b, 2, 'auszahlung');
        pr('Kasse 1 bekommt nicht mehr beide Stücke', /nur noch 1 Stück/.test(e1), e1);
        const st1 = await k1.evaluate(async (id) => { try { await reverseCompletedTransaction(readTransactions().find((r) => r.transactionId === id), 'Test'); return 'storniert'; } catch (e) { return e.message; } }, b.id);
        pr('Kasse 1 kann den Bon jetzt nicht stornieren', /wird gerade an KASSE-02 reklamiert/.test(st1), st1);
        const r2 = await kassieren(k2); await zu(k2);
        pr('Kasse 2 zahlt den bezahlten Preis aus, Bezug und Kasse am Bon', r2.due === -1.5 && r2.ids === b.id && /KASSE-01/.test(r2.bons) && r2.satz === b.satz && r2.c.bonRegisterId === 'KASSE-01' && !!r2.c.anspruchId, JSON.stringify(r2));
        pr('der fremde Bon zählt an Kasse 2 nicht zum Umsatz', (await k2.evaluate(() => readTransactions().length)) === umsatzVorher + 1);
        await angekommen(r2.id);
        const e3 = await reklamieren(k1, b, 1, 'ersatz'); await zu(k1);
        const e4 = await reklamieren(k2, b, 1, 'auszahlung');
        pr('das zweite Stück geht als Ersatz an Kasse 1, danach ist an Kasse 2 Schluss', e3 === '' && /schon reklamiert/.test(e4), [e3, e4]);

        // Zeile gelöscht -> Vormerkung zurück
        const c = await verkaufen(k1); await zu(k1); await angekommen(c.id);
        await reklamieren(k2, c, 2, 'auszahlung');
        const offen = () => mgr.db.prepare('SELECT COUNT(*) AS n FROM bon_ansprueche WHERE bon_id = ?').get(c.id).n;
        const vorher = offen(); await k2.evaluate(() => { state.cart = []; renderCart(); });
        for (let i = 0; i < 50 && offen(); i++) await new Promise((r) => setTimeout(r, 200));
        pr('Erstattungszeile gelöscht: Vormerkung wird zurückgegeben', vorher === 1 && offen() === 0, [vorher, offen()]);

        // Storno an Kasse 1, während an Kasse 2 die Erstattung im offenen Bon steht (Vormerkung abgelaufen)
        await reklamieren(k2, c, 1, 'auszahlung'); mgr.db.exec('DELETE FROM bon_ansprueche');
        const st2 = await k1.evaluate(async (id) => { try { return (await reverseCompletedTransaction(readTransactions().find((r) => r.transactionId === id), 'Test')).transactionId; } catch (e) { return e.message; } }, c.id);
        await angekommen(st2); const zuSpaet = await kassieren(k2); await zu(k2);
        pr('inzwischen storniert: Kasse 2 bucht nichts und sagt warum', /storniert/.test(zuSpaet.text || '') && !zuSpaet.id, JSON.stringify(zuSpaet).slice(0, 200));
        await k2.evaluate(() => { state.cart = []; renderCart(); });

        // Kassen-PC weg
        const d = await verkaufen(k1); await zu(k1); await angekommen(d.id);
        await k2.evaluate((id) => KCReklamationFremd.auffrischen([id]), d.id); pcDa = false;
        const weg = await reklamieren(k2, d, 1, 'auszahlung');
        pr('Kassen-PC weg: Bon der anderen Kasse geht nicht, klare Meldung, nichts im Bon', /Kassen-PC ist gerade nicht erreichbar/.test(weg) && (await k2.evaluate(() => state.cart.length)) === 0, weg);
        await k2.evaluate(() => { const o = window.KCReklamation; (o.oeffnen || o.open || o.start).call(o); }); await k2.click('[data-rek-bonaktion="liste"]');
        await k2.waitForSelector('[data-rek-fremdstand="offline"]', { timeout: 8000 });
        pr('Bon-Liste sagt „nicht erreichbar“ statt leer', /nicht erreichbar/.test(await k2.textContent('.kc-rek-bons')));
        await k2.evaluate(() => { const x = document.querySelector('[data-rek="schliessen"]'); if (x) x.click(); });
        const selbst = await reklamieren(k1, d, 1, 'auszahlung'), r1 = await kassieren(k1); await zu(k1);
        pr('Kassen-PC weg: eigener Bon geht an Kasse 1 weiter', selbst === '' && r1.due === -1.5, [selbst, r1]);
        const u = await verkaufen(k1); await zu(k1);
        const hinweis = await k1.evaluate(async (id) => { await reverseCompletedTransaction(readTransactions().find((r) => r.transactionId === id), 'Test'); return kcStornoHinweis; }, u.id);
        pr('Kassen-PC weg: Storno geht, mit Hinweis „nicht geprüft“', /nicht geprüft/.test(hinweis), hinweis);
        pcDa = true;
        // langer Bon: Bezug überlebt das Kürzen
        const kurz = await k1.evaluate(() => kcSchlankerBon({ transactionId: 'l', items: [{ id: 'R', name: 'R', qty: 1, price: -1, refund: true, complaint: { bonTransactionId: 'b', bonZeile: 'z', anspruchId: 'q', reason: 'lang' } }] }).items[0].complaint);
        pr('gekürzte Meldung behält den Bezug zur Bon-Zeile', JSON.stringify(kurz) === '{"bonTransactionId":"b","bonZeile":"z","anspruchId":"q"}', JSON.stringify(kurz));
        const uebung = await k2.evaluate(async (id) => { state.master.trainingMode = true; const a = [await KCReklamationFremd.laden(), KCReklamationFremd.liste().length, KCReklamationFremd.bon(id)]; state.master.trainingMode = false; return a; }, d.id);
        pr('im Übungsmodus aus', uebung[0] === 'uebung' && uebung[1] === 0 && uebung[2] === null, uebung);
        pr('keine Skriptfehler', !js1.length && !js2.length, [...js1, ...js2].join(' | '));
      }, { master: { registerId: 'KASSE-02', registerName: 'Kasse 2' }, vorher: bruecke('KASSE-02') });
    }, { master: { registerId: 'KASSE-01', registerName: 'Kasse 1' }, vorher: bruecke('KASSE-01') });
    if (lief === false) pr('Browser-Teil', false, 'Playwright fehlt');
  } finally { for (const k of Object.values(dienste)) { try { k.dev.stopLocalStatusServer(); } catch (e) { /* */ } } try { await mgr.stop(); } catch (e) { /* */ } }
  pr.ende();
})().catch((e) => { console.log('FEHLER', e); process.exit(1); });
