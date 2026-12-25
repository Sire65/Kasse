/* r183 (25.12.2026) – Korrekturen aus der dreizehnten Prüfung, Kasse. Aufruf: node tests/pruefung-dreizehn-kasse.test.cjs [D1 …]
   D1 KC-SICHERUNG-BEIDE-ABSCHLUSSLISTEN: Sicherung aus der Schulungskasse trägt echte und Übungs-Abschlüsse getrennt.
   D3 KC-GUTSCHEIN-STORNO-GETRENNT: echte Gutscheine nur in der echten Kasse stornieren, Übungs-Gutscheine nur in der Übung. */
'use strict';
const H = require('./hilfe-kasse-browser.cjs');
const pr = H.pruefer(10);
const SEITEN = ['pos', 'schulung/pos'], NUR = process.argv.slice(2);
const TEILE = {};
// Seite im selben Browser öffnen und startklar machen; Hilfen für die Tests hineinlegen
const HILFE = `window.zu=()=>document.querySelectorAll('dialog[open]').forEach((d)=>{try{d.close()}catch(e){}});window.c=(x)=>Math.round(Number(x||0)*100);window.warte=(ms)=>new Promise((r)=>setTimeout(r,ms));
window.bon=async(id)=>{zu();state.cart=[];resetDiscount();addConfiguredProduct(saleProductView(PRODUCTS.find((x)=>x.id===id)),null);state.given=100;const r=await completeSale('cash',{silent:true});zu();return r};
window.lage=()=>{const s=closingSnapshot();return{bons:s.tx.length,soll:c(s.expectedCash),echt:safeArray('kc_closings').length,uebung:safeArray('kc_closings_schulung').length,modus:state.master.trainingMode===true,kasse:state.master.registerId}};
window.einspielen=async(b)=>{pendingBackupImport=b;state.role='superadmin';const k=document.getElementById('applyBackupImport');k.disabled=false;k.onclick();await warte(200);document.getElementById('confirmAction').click();for(let i=0;i<60&&!document.getElementById('messageDialog').open;i++)await warte(100);const t=document.getElementById('messageTitle').textContent+' | '+document.getElementById('messageText').textContent;zu();return t};`;
async function bereit(q) { await q.waitForFunction(() => typeof _txHydrated !== 'undefined' && typeof completeSale === 'function', null, { timeout: 60000 }); await q.waitForTimeout(1800); await q.getByText('KASSE STARTEN').click({ timeout: 2500 }).catch(() => {}); await q.waitForTimeout(400); await q.evaluate(async () => { await _txHydrated; document.querySelectorAll('dialog[open]').forEach((d) => d.close()); }); await q.evaluate(HILFE); }
async function oeffne(ctx, basis, pfad, js) { const q = await ctx.newPage(); q.on('pageerror', (e) => js.push(e.message)); q.on('dialog', (d) => d.accept().catch(() => {})); await q.goto(basis + pfad + '/index.html'); await bereit(q); return q; }

TEILE.D1 = async () => {
  for (const d of SEITEN) pr(`${d}: D1 Kennung und Fernlöschen der Übungs-Abschlüsse`, H.lies(d + '/app.js').includes('KC-SICHERUNG-BEIDE-ABSCHLUSSLISTEN') && H.lies(d + '/kc-sync-remote-command.js').includes("'kc_closings_schulung'"));
  await H.mitKasse(['pos'], async (p, seite, js, ctx) => {
    const basis = new URL(p.url()).origin + '/'; await p.evaluate(HILFE);
    const vor = await p.evaluate(async () => { await bon('hering'); await warte(30); createClosing({}); zu(); await warte(30); await bon('grot'); return lage(); });
    await p.close();
    const s = await oeffne(ctx, basis, 'schulung/pos', js);
    const sich = await s.evaluate(async () => { const x = { closingId: 'UEB-1', registerId: 'SCHULUNG-01', createdAt: new Date().toISOString(), expectedCash: 0 }; localStorage.setItem('kc_closings_schulung', JSON.stringify([x])); state.master.registerId = 'SCHULUNG-01'; saveMaster(); return baueVollsicherung(); });
    pr('D1 Schulungs-Sicherung: 1 echter und 1 Übungs-Abschluss getrennt, Kennung und Modus der echten Kasse', sich.closings.length === 1 && sich.closings[0].closingId !== 'UEB-1' && sich.trainingClosings.length === 1 && sich.config.master.trainingMode === false && sich.config.master.registerId === vor.kasse, JSON.stringify([sich.closings.length, sich.trainingClosings.length, sich.config.master.trainingMode, sich.config.master.registerId]));
    pr('D1 Schulungskasse bleibt dabei selbst im Übungsmodus', await s.evaluate(() => state.master.trainingMode === true && state.master.registerId === 'SCHULUNG-01'));
    await s.close();
    const e = await oeffne(ctx, basis, 'pos', js);
    const text = await e.evaluate((b) => einspielen(b), sich), nach = await e.evaluate(() => lage());
    pr('D1 in der echten Kasse eingespielt: offener Zeitraum unverändert, kein Übungsmodus', /vollständig ersetzt/.test(text) && nach.bons === vor.bons && nach.soll === vor.soll && nach.echt === 1 && nach.uebung === 1 && !nach.modus && nach.kasse === vor.kasse, JSON.stringify({ vor, nach, text }));
    // Schulungs-Sicherung aus r182: Übungs-Abschlüsse im Feld der echten
    const alt = JSON.parse(JSON.stringify(sich)); alt.closings = alt.trainingClosings; delete alt.trainingClosings; alt.config.appVersion = 'V0.31.3.6 Stand r182'; alt.config.master.trainingMode = true; alt.config.master.registerId = 'SCHULUNG-01';
    const t2 = await e.evaluate((b) => einspielen(b), alt), n2 = await e.evaluate(() => lage());
    pr('D1 Schulungs-Sicherung aus r182 auf demselben Gerät: echte Abschlüsse bleiben, kein Übungsmodus', /vollständig ersetzt/.test(t2) && n2.bons === vor.bons && n2.soll === vor.soll && n2.echt === 1 && !n2.modus && n2.kasse === vor.kasse, JSON.stringify({ n2, t2 }));
    const t3 = await e.evaluate((b) => { localStorage.setItem('kc_closings', '[]'); return einspielen(b); }, alt);
    pr('D1 dieselbe Sicherung auf einem Gerät ohne die Abschlüsse: Meldung nennt den fehlenden Abschluss', /unvollständig/.test(t3) && /1 Tagesabschlüsse fehlen/.test(t3), t3.slice(0, 160));
    // Gegenprobe: ältere Sicherung der echten Kasse ohne das neue Feld
    const echt = JSON.parse(JSON.stringify(sich)); delete echt.trainingClosings; echt.config.appVersion = 'V0.31.3.6 Stand r181';
    const t4 = await e.evaluate((b) => { localStorage.setItem('kc_closings_schulung', '[{"closingId":"UEB-2"}]'); return einspielen(b); }, echt), n4 = await e.evaluate(() => lage());
    pr('D1 Gegenprobe – ältere Sicherung der echten Kasse: wie bisher, Übungsliste des Geräts bleibt', /vollständig ersetzt/.test(t4) && n4.echt === 1 && n4.soll === vor.soll && n4.uebung === 1, JSON.stringify({ n4, t4 }));
    pr('keine Skriptfehler (D1)', js.length === 0, js.slice(0, 2).join(' | '));
  }, { uebung: true });
};

TEILE.D3 = async () => {
  for (const d of SEITEN) pr(`${d}: D3 Kennung KC-GUTSCHEIN-STORNO-GETRENNT`, H.lies(d + '/kc-gutschein.js').includes('KC-GUTSCHEIN-STORNO-GETRENNT'));
  await H.mitKasse(['pos'], async (p, seite, js, ctx) => {
    const basis = new URL(p.url()).origin + '/'; await p.evaluate(HILFE);
    const code = await p.evaluate(() => KCGutschein.ausstellen(20, 'gutschein').code), soll = await p.evaluate(() => lage().soll); await p.close();
    const s = await oeffne(ctx, basis, 'schulung/pos', js);
    const a = await s.evaluate((code) => { const u = KCGutschein.ausstellen(11, 'gutschein').code, u2 = KCGutschein.ausstellen(7, 'gutschein').code, r = KCGutschein.stornieren(code, 'T'), r2 = KCGutschein.stornieren(u, 'T'), g = KCGutschein.finde(code);
      return { u, u2, r, uebungOk: r2.ok, stand: [g.balance, !!g.cancelledAt], sperre: [!!KCGutschein.stornoSperre(g), !!KCGutschein.stornoSperre(KCGutschein.finde(u2))] }; }, code);
    pr('D3 Schulungskasse: echter Gutschein wird abgelehnt, Guthaben bleibt 20,00', a.r.ok === false && /echter Gutschein/.test(a.r.grund) && /nichts geändert/.test(a.r.grund) && a.stand[0] === 20 && !a.stand[1] && a.sperre[0], JSON.stringify(a));
    pr('D3 Schulungskasse: Übungs-Gutschein lässt sich weiter stornieren (üben)', a.uebungOk === true && !a.sperre[1]);
    await s.close(); const e = await oeffne(ctx, basis, 'pos', js);
    const b = await e.evaluate(([code, u2]) => { const vor = lage().soll, r = KCGutschein.stornieren(u2, 'T'), mitte = lage().soll, r2 = KCGutschein.stornieren(code, 'T'); return { vor, r, mitte, echt: r2.ok, betrag: r2.betrag, nach: lage().soll }; }, [code, a.u2]);
    pr('D3 echte Kasse: Soll nach der Übung unverändert', b.vor === soll && soll === 2000, JSON.stringify([soll, b.vor]));
    pr('D3 echte Kasse: Übungs-Gutschein wird nicht „ausgezahlt“', b.r.ok === false && /kein Geld zurückgeben/.test(b.r.grund) && b.mitte === soll, JSON.stringify(b.r));
    pr('D3 Gegenprobe – echter Gutschein in der echten Kasse: Storno wie bisher, Soll sinkt um 20,00', b.echt === true && b.betrag === 20 && b.nach === 0, JSON.stringify(b));
    pr('keine Skriptfehler (D3)', js.length === 0, js.slice(0, 2).join(' | '));
  }, { uebung: true });
};

(async () => {
  pr('Test läuft in der Kassen-Prüfung (CI)', H.lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-dreizehn-kasse.test.cjs'));
  for (const k of Object.keys(TEILE)) if (!NUR.length || NUR.includes(k)) await TEILE[k]();
  pr.ende();
})().catch((e) => { console.log('FEHLER  Testlauf abgebrochen', e); process.exit(1); });
