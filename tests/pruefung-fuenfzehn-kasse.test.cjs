/* r185 – Korrekturen aus der fünfzehnten Prüfung, Kasse. Aufruf: node tests/pruefung-fuenfzehn-kasse.test.cjs [F1 …]
   F1 KC-WECHSELGELD-UEBUNG-GETRENNT: geübtes Wechselgeld zählt nie in der echten Kasse.
   F2 KC-UEBERGABE-NUR-ECHT: eine Geldübergabe vom Büro nimmt nur die echte Kasse an.
   F3 KC-FERNBEFEHL-NUR-ECHT: Fernbefehle holt und bestätigt nur die echte Kasse.
   F4 KC-TRAININGSKNOPF-GETRENNT: „Ausverkauft“ und Kommen/Gehen bleiben auch beim Trainingsknopf in der Übung. */
'use strict';
const H = require('./hilfe-kasse-browser.cjs');
const pr = H.pruefer(10);
const SEITEN = ['pos', 'schulung/pos'], NUR = process.argv.slice(2);
const TEILE = {};
const HILFE = `window.zu=()=>document.querySelectorAll('dialog[open]').forEach((d)=>{try{d.close()}catch(e){}});window.c=(x)=>Math.round(Number(x||0)*100);window.warte=(ms)=>new Promise((r)=>setTimeout(r,ms));
window.bon=async(id)=>{zu();state.cart=[];resetDiscount();addConfiguredProduct(saleProductView(PRODUCTS.find((x)=>x.id===id)),null);state.given=100;const r=await completeSale('cash',{silent:true});zu();return r};
window.lage=()=>{const s=closingSnapshot();return{bons:s.tx.length,soll:c(s.expectedCash),echt:safeArray('kc_closings').length,uebung:safeArray('kc_closings_schulung').length,modus:state.master.trainingMode===true,kasse:state.master.registerId}};
window.einspielen=async(b)=>{pendingBackupImport=b;state.role='superadmin';const k=document.getElementById('applyBackupImport');k.disabled=false;k.onclick();await warte(200);document.getElementById('confirmAction').click();for(let i=0;i<60&&!document.getElementById('messageDialog').open;i++)await warte(100);const t=document.getElementById('messageTitle').textContent+' | '+document.getElementById('messageText').textContent;zu();return t};`;
async function bereit(q) { await q.waitForFunction(() => typeof _txHydrated !== 'undefined' && typeof completeSale === 'function', null, { timeout: 60000 }); await q.waitForTimeout(1800); await q.getByText('KASSE STARTEN').click({ timeout: 2500 }).catch(() => {}); await q.waitForTimeout(400); await q.evaluate(async () => { await _txHydrated; document.querySelectorAll('dialog[open]').forEach((d) => d.close()); }); await q.evaluate(HILFE); }
async function oeffne(ctx, basis, pfad, js) { const q = await ctx.newPage(); q.on('pageerror', (e) => js.push(e.message)); q.on('dialog', (d) => d.accept().catch(() => {})); await q.goto(basis + pfad + '/index.html'); await bereit(q); return q; }

// alle Meldungen an den Kassen-PC abfangen; antwort(pfad) liefert den Inhalt der Antwort
async function abfangen(ctx, basis, post, antwort) {
  await ctx.route((u) => !String(u).startsWith(basis) && /\/kc-sync-[a-z]+-|:47392/.test(String(u)), (q) => {
    const pfad = new URL(q.request().url()).pathname; if (q.request().method() === 'POST') { let b = null; try { b = JSON.parse(q.request().postData()); } catch (e) { b = null; } post.push([pfad, b]); }
    const a = antwort(pfad); if (!a) return q.abort();
    return q.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(a) });
  });
}

TEILE.F1 = async () => {
  for (const d of SEITEN) pr(`${d}: F1 Kennung und Fernlöschen`, H.lies(d + '/app.js').includes('KC-WECHSELGELD-UEBUNG-GETRENNT') && H.lies(d + '/kc-sync-remote-command.js').includes("'kc_cash_movements_uebung_v1'"));
  pr('F1 Marktstart-Leeren räumt die Übungsliste mit auf', H.lies('market-start-reset/app.js').includes("'kc_cash_movements_uebung_v1'"));
  const code = (typ, cent) => { const z = String(typ) + '1' + String(cent).padStart(6, '0'); let q = 0; for (let i = 0; i < z.length; i++) q += Number(z[i]) * (i + 2); return `${typ}-1-${z.slice(2)}-${q % 10}`; };
  const buche = (q, k) => q.evaluate((k) => { zu(); document.getElementById('cashShortCodeInput').value = k; document.getElementById('applyCashShortCode').onclick(); return document.getElementById('cashShortCodeResult').textContent; }, k);
  const geld = (q) => q.evaluate(() => { const s = closingSnapshot(); pflegeAnfangsbestandHinweis(); return { soll: c(s.expectedCash), ein: c(s.cashIn), echt: safeArray('kc_cash_movements').length, uebung: safeArray('kc_cash_movements_uebung_v1').length, benutzt: safeArray('kc_cash_used_transfers').length, protokoll: safeArray('kc_cash_import_audit').length, fehlt: !document.getElementById('closingOpeningHint').hidden && /kein Anfangsbestand/.test(document.getElementById('closingOpeningHint').textContent) }; });
  await H.mitKasse(['pos'], async (p, seite, js, ctx) => {
    const basis = new URL(p.url()).origin + '/'; await p.close(); const null0 = (x) => x.soll === 0 && x.ein === 0 && x.echt === 0 && x.benutzt === 0 && x.protokoll === 0;
    // Schulungskasse
    const s = await oeffne(ctx, basis, 'schulung/pos', js); const t1 = await buche(s, code(1, 15000)), t2 = await buche(s, code(2, 5000)), doppelt = await buche(s, code(2, 5000)), g1 = await geld(s);
    pr('F1 Schulungskasse: Einbuchen lässt sich üben, Meldung sagt „Übung“', /Übung/.test(t1) && /150,00/.test(t1) && /Übung/.test(t2) && /bereits eingelesen/.test(doppelt), JSON.stringify([t1, t2, doppelt]));
    pr('F1 Schulungskasse: Übungs-Abschluss rechnet mit dem geübten Wechselgeld (200,00 €), echte Liste leer', g1.soll === 20000 && g1.echt === 0 && g1.uebung === 2 && !g1.fehlt, JSON.stringify(g1)); await s.close();
    // echte Kasse danach
    const e = await oeffne(ctx, basis, 'pos', js); const g2 = await geld(e);
    pr('F1 echte Kasse danach: Soll 0,00 €, Anfangsbestand fehlt weiterhin', null0(g2) && g2.fehlt, JSON.stringify(g2));
    // Trainingsknopf
    await e.evaluate(() => { localStorage.removeItem('kc_cash_movements_uebung_v1'); setTrainingMode(true); }); const t3 = await buche(e, code(1, 15000)); const imTraining = await geld(e); await e.evaluate(() => setTrainingMode(false)); const g3 = await geld(e);
    pr('F1 Trainingsknopf: geübtes Wechselgeld zählt weder während noch nach der Übung', /Übung/.test(t3) && null0(imTraining) && null0(g3) && g3.uebung === 1 && g3.fehlt, JSON.stringify([t3, imTraining, g3]));
    // derselbe Code gilt danach noch echt – genau einmal
    const t4 = await buche(e, code(1, 15000)), t5 = await buche(e, code(1, 15000)), g4 = await geld(e);
    pr('F1 Gegenprobe – derselbe Code lässt sich danach echt einbuchen, genau einmal', !/Übung/.test(t4) && /gespeichert/.test(t4) && /bereits eingelesen/.test(t5) && g4.soll === 15000 && g4.echt === 1 && g4.benutzt === 1 && !g4.fehlt, JSON.stringify([t4, t5, g4]));
    const ab = await e.evaluate(() => { const r = createClosing({}); zu(); return r?.payload ? [c(r.payload.expectedCash), c(r.payload.cashIn)] : letzterAbschlussFehler; });
    pr('F1 echter Abschluss: genau 150,00 €', JSON.stringify(ab) === '[15000,15000]', JSON.stringify(ab)); await e.close();
    // Schulungstablet
    const t = await ctx.newPage(); t.on('pageerror', (x) => js.push(x.message)); await t.goto(basis + 'pos/index.html?schulung=1'); await bereit(t); await t.evaluate(() => localStorage.removeItem('kc_cash_movements_uebung_v1')); const t6 = await buche(t, code(2, 7000)), g5 = await geld(t);
    pr('F1 Schulungstablet (?schulung=1): nur in der Übungsliste', /Übung/.test(t6) && g5.echt === 1 && g5.uebung === 1, JSON.stringify([t6, g5])); await t.close();
    pr('keine Skriptfehler (F1)', js.length === 0, js.slice(0, 2).join(' | '));
  }, { uebung: true });
};

TEILE.F2 = async () => {
  for (const d of SEITEN) for (const f of ['kc-sync-cash-transfer.js', 'kc-finance-transfer-kasse.js']) pr(`${d}: F2 Kennung in ${f}`, H.lies(`${d}/${f}`).includes('KC-UEBERGABE-NUR-ECHT'));
  await H.mitKasse(['pos'], async (p, seite, js, ctx) => {
    const basis = new URL(p.url()).origin + '/', post = []; let direkt = null, bruecke = null;
    const paket = await p.evaluate(() => { const x = { format: 'KC_CASH_TRANSFER', version: 4, type: 'topup', transferId: 'BUERO-1', registerId: state.master.registerId, registerName: 'Kasse 1', total: 50, breakdown: { 50: 1 }, looseTotal: 50, rollTotal: 0, effectiveDate: localBusinessDate(), time: new Date().toISOString() }; x.checksum = checksumObject(x); return x; }); await p.close();
    await abfangen(ctx, basis, post, (pfad) => (pfad === '/kc-sync-cash-transfer' ? { ok: true, pending: direkt } : pfad === '/kc-sync-finance-transfer' ? { ok: true, pending: bruecke } : { ok: true }));
    const quitt = () => post.filter((x) => /transfer-ack|finance|report/.test(x[0]) && JSON.stringify(x[1]).includes('BUERO')).length;
    const lage2 = (q) => q.evaluate(() => ({ echt: safeArray('kc_cash_movements').map((m) => m.total), uebung: safeArray('kc_cash_movements_uebung_v1').length, fenster: !!document.getElementById('kcFinanceTransferOverlay') }));
    const nichts = (x) => x.echt.length === 0 && x.uebung === 0 && !x.fenster;
    direkt = { transferId: 'BUERO-1', payload: paket }; bruecke = { transferId: 'BUERO-2', payload: { type: 'topup', transferId: 'BUERO-2', registerId: 'KASSE-01', amount: 30, total: 30, businessDate: paket.effectiveDate } };
    const auf = async (pfad) => { const q = await ctx.newPage(); q.on('pageerror', (x) => js.push(x.message)); await q.goto(basis + pfad); await bereit(q); return q; };
    // Schulungskasse und Schulungstablet zugleich beobachten (Takte 15 und 20 s)
    const s = await auf('schulung/pos/index.html'); await s.waitForTimeout(23000); const ls = await lage2(s); await s.close();
    pr('F2 Schulungskasse: nimmt nichts an, zeigt kein Fenster, bestätigt nichts', nichts(ls) && quitt() === 0, JSON.stringify([ls, quitt()]));
    const t = await auf('pos/index.html?schulung=1'); await t.waitForTimeout(23000); const lt = await lage2(t); await t.close();
    pr('F2 Schulungstablet (?schulung=1): nimmt nichts an, bestätigt nichts', nichts(lt) && quitt() === 0, JSON.stringify([lt, quitt()]));
    // echte Kasse mit Trainingsknopf: wartet, nach dem Ausschalten kommt das Geld an
    direkt = bruecke = null; const e = await auf('pos/index.html?schulung=0'); await e.evaluate(() => setTrainingMode(true)); direkt = { transferId: 'BUERO-1', payload: paket }; bruecke = { transferId: 'BUERO-2', payload: { type: 'topup', transferId: 'BUERO-2', registerId: 'KASSE-01', amount: 30, total: 30, businessDate: paket.effectiveDate } };
    await e.waitForTimeout(23000); const le = await lage2(e); pr('F2 Trainingsknopf an: Geld vom Büro wartet', nichts(le) && quitt() === 0, JSON.stringify([le, quitt()]));
    await e.evaluate(() => { setTrainingMode(false); zu(); }); await e.waitForFunction(() => !!document.getElementById('kcFinanceTransferOverlay') && safeArray('kc_cash_movements').length === 1, null, { timeout: 45000 }).catch(() => {}); direkt = null; const l1 = await lage2(e), q1 = quitt();
    pr('F2 Trainingsknopf aus: Direktübergabe gebucht und bestätigt, zweite Übergabe fragt nach', l1.echt.join() === '50' && l1.fenster && q1 === 1, JSON.stringify([l1, q1]));
    // Fenster steht schon, dann erst Training an: „Übernehmen“ bucht nicht als Übung
    await e.evaluate(async () => { setTrainingMode(true); document.getElementById('kcFinanceTransferUebernehmen').click(); await warte(800); }); const l2 = await lage2(e);
    pr('F2 Fenster offen und Training an: „Übernehmen“ bucht nichts', l2.echt.join() === '50' && l2.uebung === 0 && quitt() === 1, JSON.stringify([l2, quitt()]));
    await e.evaluate(async () => { setTrainingMode(false); document.getElementById('kcFinanceTransferUebernehmen')?.click(); await warte(1500); }); const l3 = await lage2(e);
    pr('F2 Gegenprobe – danach echt übernommen: 80,00 € in der Kasse', l3.echt.join() === '50,30' && await e.evaluate(() => c(closingSnapshot().cashIn)) === 8000, JSON.stringify(l3)); await e.close();
    pr('keine Skriptfehler (F2)', js.length === 0, js.slice(0, 2).join(' | '));
  }, { uebung: true });
};

TEILE.F3 = async () => {
  for (const d of SEITEN) pr(`${d}: F3 Kennung`, H.lies(d + '/kc-sync-remote-command.js').includes('KC-FERNBEFEHL-NUR-ECHT'));
  await H.mitKasse(['pos'], async (p, seite, js, ctx) => {
    const basis = new URL(p.url()).origin + '/', post = []; let befehl = null; await p.close();
    await abfangen(ctx, basis, post, (pfad) => (/pending-command/.test(pfad) ? befehl || { ok: true } : { ok: true }));
    const quitt = () => post.filter((x) => /command-ack/.test(x[0])).map((x) => x[1].befehlId);
    const gesperrt = (q) => q.evaluate(() => [localStorage.getItem('kc_geraet_gesperrt_v1') === '1', !!document.getElementById('kcGeraetGesperrtOverlay')].join());
    const auf = async (pfad) => { const q = await ctx.newPage(); q.on('pageerror', (x) => js.push(x.message)); await q.goto(basis + pfad); return q; };
    befehl = { befehl: 'sperren', befehlId: 7 };
    for (const [name, pfad] of [['Schulungskasse', 'schulung/pos/index.html'], ['Schulungstablet (?schulung=1)', 'pos/index.html?schulung=1']]) {
      const q = await auf(pfad); await q.waitForTimeout(23000); const g = await gesperrt(q); pr(`F3 ${name}: „Sperren“ wird weder ausgeführt noch bestätigt`, g === 'false,false' && quitt().length === 0, JSON.stringify([g, quitt()])); await q.close();
    }
    // echte Kasse – auch mit eingeschaltetem Trainingsknopf bleibt sie erreichbar
    befehl = null; const e = await auf('pos/index.html?schulung=0'); await bereit(e); await e.evaluate(() => setTrainingMode(true)); befehl = { befehl: 'sperren', befehlId: 7 };
    await e.waitForFunction(() => !!document.getElementById('kcGeraetGesperrtOverlay'), null, { timeout: 30000 }).catch(() => {}); await e.waitForTimeout(400); befehl = null;
    pr('F3 Gegenprobe – echte Kasse (auch mit Trainingsknopf): sperrt und bestätigt', await gesperrt(e) === 'true,true' && quitt().join() === '7', JSON.stringify(quitt()));
    // gesperrtes Schulungsgerät: bleibt nicht für immer gesperrt, nimmt aber nur „Entsperren“ an
    const s = await auf('schulung/pos/index.html'); await e.close(); post.length = 0; const vor = await gesperrt(s); befehl = { befehl: 'datenbank_leeren', befehlId: 8 }; await s.waitForTimeout(22000); const q8 = quitt().length;
    befehl = { befehl: 'entsperren', befehlId: 9 }; await s.waitForFunction(() => localStorage.getItem('kc_geraet_gesperrt_v1') !== '1' && !document.getElementById('kcGeraetGesperrtOverlay') && document.readyState === 'complete', null, { timeout: 40000 }).catch(() => {}); befehl = null; await s.waitForTimeout(600);
    pr('F3 gesperrtes Schulungsgerät: andere Befehle bleiben liegen, „Entsperren“ wirkt', vor === 'true,true' && q8 === 0 && quitt().join() === '9' && await gesperrt(s) === 'false,false', JSON.stringify([vor, q8, quitt()])); await s.close();
    pr('keine Skriptfehler (F3)', js.length === 0, js.slice(0, 2).join(' | '));
  }, { uebung: true });
};

TEILE.F4 = async () => {
  for (const d of SEITEN) for (const f of ['app.js', 'kc-ausverkauft.js', 'time-clock-pos.js']) pr(`${d}: F4 Kennung in ${f}`, H.lies(`${d}/${f}`).includes('KC-TRAININGSKNOPF-GETRENNT'));
  await H.mitKasse(['pos'], async (p, seite, js, ctx) => {
    const basis = new URL(p.url()).origin + '/', post = []; let liste = ['grot']; await p.close();
    await abfangen(ctx, basis, post, (pfad) => (/sold-out-status/.test(pfad) ? { ausverkauft: liste } : /sold-out-melden/.test(pfad) ? { gemeldet: true } : { ok: true, accepted: true, angekommen: [] }));
    const sold = () => post.filter((x) => /sold-out/.test(x[0])).map((x) => x[1]), zeit = () => post.filter((x) => /time_clock|ereignisse|"staff"/.test(JSON.stringify(x)));
    const frei = (q, id) => q.evaluate((id) => { zu(); state.cart = []; addConfiguredProduct(PRODUCTS.find((x) => x.id === id), null); const n = state.cart.length; state.cart = []; return n === 1; }, id);
    const setze = (q, id, an) => q.evaluate(([id, an]) => KCAusverkauftSammel.setzeStatusMehrere([id], an), [id, an]); const modus = (q, an) => q.evaluate((an) => { state.cart = []; return setTrainingMode(an); }, an);
    const kreuz = (q) => q.evaluate(() => KCAusverkauftSammel.aktuelleListe().sort().join());
    const e = await oeffne(ctx, basis, 'pos', js); await e.evaluate(() => localStorage.setItem('kc_time_clock_config_v1', JSON.stringify({ enabled: true, eventId: 'WM-2026', allowBirthCode: true, allowManualTime: true }))); await e.reload(); await bereit(e); await e.waitForTimeout(800);
    pr('F4 Ausgangslage: echte Sperre vom Kassen-PC gilt', !(await frei(e, 'grot')) && await frei(e, 'hering'));
    // Ausverkauft üben
    await modus(e, true); const a1 = await kreuz(e); await setze(e, 'hering', true); await setze(e, 'grot', false); const a2 = [await frei(e, 'hering'), await frei(e, 'grot')], a3 = await e.evaluate(() => localStorage.getItem('kc_ausverkauft_v1'));
    pr('F4 Trainingsknopf an: beginnt mit dem echten Stand, Sperren und Freigeben wirken in der Übung', a1 === 'grot' && a2.join() === 'false,true', JSON.stringify([a1, a2]));
    pr('F4 dabei nichts gemeldet, echte Liste unverändert', sold().length === 0 && a3 === '["grot"]', JSON.stringify([sold(), a3]));
    await e.reload(); await bereit(e); pr('F4 Neuladen mitten in der Übung: Übungsstand bleibt, echte Liste unberührt', await kreuz(e) === 'hering' && await e.evaluate(() => state.master.trainingMode === true && localStorage.getItem('kc_ausverkauft_v1') === '["grot"]'), await kreuz(e));
    liste = ['grot', 'becher']; await modus(e, false); await e.waitForFunction(() => KCAusverkauftSammel.aktuelleListe().includes('becher'), null, { timeout: 5000 }).catch(() => {});
    pr('F4 Trainingsknopf aus: sofort wieder der echte Stand, zwischenzeitliche Meldung anderer Kassen ist da', await frei(e, 'hering') && !(await frei(e, 'grot')) && await kreuz(e) === 'becher,grot', await kreuz(e));
    await modus(e, true); await e.evaluate(() => { zu(); document.getElementById('rushModeBtn')?.click(); zu(); }); const r = await e.evaluate(() => [state.master.trainingMode === true, KCAusverkauftSammel.aktuelleListe().sort().join(), localStorage.getItem('kc_ausverkauft_v1')]);
    if (!r[0]) pr('F4 Stoßzeiten beenden das Training: echte Liste gilt', r[1] === 'becher,grot', JSON.stringify(r)); await e.evaluate(() => { if (state.master.rushMode) document.getElementById('rushModeBtn')?.click(); zu(); }); await modus(e, false);
    await setze(e, 'hering', true); pr('F4 Gegenprobe – echt gesperrt: wirkt und wird gemeldet', !(await frei(e, 'hering')) && sold().length === 1 && sold()[0].articleId === 'hering', JSON.stringify(sold()));
    // Kommen/Gehen üben
    const auf = async () => { await e.evaluate(() => { zu(); document.getElementById('timeClockBtn').click(); }); await e.fill('#tcPosCredential', 'KC-0010'); await e.click('#tcPosIdentify'); return e.evaluate(() => KCTimeClockPOS.richtung()); };
    const stempeln = async () => { const x = await auf(); await e.evaluate(() => document.getElementById('tcPosCommit').click()); await e.waitForTimeout(1700); return [x, await e.evaluate(() => document.getElementById('tcPosMessage').textContent)]; };
    const lager = () => e.evaluate(() => JSON.parse(localStorage.getItem('kc_time_clock_events_v1') || '[]').map((x) => x.kind + (x.training ? '*' : '')).join());
    post.length = 0; await modus(e, true); const s1 = await stempeln(); await e.evaluate(() => KCTimeClockPOS.meldeZeiten());
    pr('F4 Trainingsknopf an: Kommen ist gekennzeichnet und wird nicht gemeldet', s1[0] === 'in' && /Übung/.test(s1[1]) && await lager() === 'in*' && zeit().length === 0, JSON.stringify([s1, await lager(), zeit().length]));
    pr('F4 danach wird in der Übung „Gehen“ angeboten', await auf() === 'out'); await modus(e, false); await e.evaluate(() => KCTimeClockPOS.meldeZeiten());
    pr('F4 Trainingsknopf aus: nichts nachgemeldet, echt wird wieder „Kommen“ angeboten', zeit().length === 0 && await auf() === 'in');
    const s2 = await stempeln(); pr('F4 Gegenprobe – echtes Kommen: ohne Kennzeichen, gemeldet', !/Übung/.test(s2[1]) && await lager() === 'in*,in' && zeit().length > 0, JSON.stringify([s2, await lager(), zeit().length]));
    const anz = await e.evaluate(() => document.getElementById('tcPosOffen')?.textContent || ''); pr('F4 Anzeige zählt nur echte Buchungen', /(Alle|von) 1 /.test(anz), anz); await e.close();
    pr('keine Skriptfehler (F4)', js.length === 0, js.slice(0, 2).join(' | '));
  }, { uebung: true });
};

(async () => {
  pr('Test läuft in der Kassen-Prüfung (CI)', H.lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-fuenfzehn-kasse.test.cjs'));
  for (const k of Object.keys(TEILE)) if (!NUR.length || NUR.includes(k)) await TEILE[k]();
  pr.ende();
})().catch((e) => { console.log('FEHLER  Testlauf abgebrochen', e); process.exit(1); });
