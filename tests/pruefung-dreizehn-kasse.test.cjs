/* r183 (25.12.2026) – Korrekturen aus der dreizehnten Prüfung, Kasse. Aufruf: node tests/pruefung-dreizehn-kasse.test.cjs [D1 …]
   D1 KC-SICHERUNG-BEIDE-ABSCHLUSSLISTEN: Sicherung aus der Schulungskasse trägt echte und Übungs-Abschlüsse getrennt.
   D3 KC-GUTSCHEIN-STORNO-GETRENNT: echte Gutscheine nur in der echten Kasse stornieren, Übungs-Gutscheine nur in der Übung.
   D4 KC-UEBUNGS-ABSCHLUSS-BLEIBT-HIER: Übungs-Abschlüsse sind gekennzeichnet, werden nicht gemeldet und vom Kassen-PC nicht angenommen. */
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

TEILE.D4 = async () => {
  for (const d of SEITEN) pr(`${d}: D4 Kennung KC-UEBUNGS-ABSCHLUSS-BLEIBT-HIER`, H.lies(d + '/app.js').includes('KC-UEBUNGS-ABSCHLUSS-BLEIBT-HIER') && H.lies(d + '/kc-sync-remote-command.js').includes('KC-UEBUNGS-ABSCHLUSS-BLEIBT-HIER'));
  let codeUebung = null, codeEcht = null; const abschluesse = [];
  await H.mitKasse(['pos'], async (p, seite, js, ctx) => {
    const basis = new URL(p.url()).origin + '/'; await p.close();
    const abfangen = (q) => q.evaluate(() => { window.gemeldet = []; window.KCMeldeweg.ueberCompanion = async (typ, inhalt) => { gemeldet.push([typ, inhalt]); return true; }; });
    const abschliessen = (q) => q.evaluate(async () => { zu(); const e = abschliessenMitRueckmeldung({ geprueft: true }); await warte(300); const text = document.getElementById('messageText').textContent; zu(); await KCAbschlussSicherung.sichereOffeneAbschluesse(); return { code: e.code, p: e.payload, text, gemeldet: gemeldet.filter((x) => x[0] === 'closing').map((x) => x[1]), liste: safeArray(CLOSING_KEY).length }; });
    const s = await oeffne(ctx, basis, 'schulung/pos', js); await abfangen(s); const a = await abschliessen(s);
    pr('D4 Schulungskasse: Abschluss gespeichert, mit training:true, wird nie gemeldet (auch nicht nachgereicht)', a.liste === 1 && a.p.training === true && a.gemeldet.length === 0, JSON.stringify([a.liste, a.p.training, a.gemeldet.length]));
    pr('D4 Schulungskasse: Meldung sagt „Übung – geht nicht an den PC-Manager“', /Übung – geht nicht an den PC-Manager/.test(a.text) && !/Wird an den PC-Manager/.test(a.text), a.text);
    codeUebung = a.code; abschluesse.push(a.p); await s.close();
    const e = await oeffne(ctx, basis, 'pos', js); await abfangen(e);
    const b = await e.evaluate(async () => { await bon('hering'); await warte(20); setTrainingMode(true); return state.master.trainingMode; }), c = await abschliessen(e);
    pr('D4 Gegenprobe – echte Kasse bei eingeschaltetem Testmodus: echte Bons, Abschluss wird gemeldet, kein Übungskennzeichen', b === true && c.p.transactionCount === 1 && !('training' in c.p) && c.gemeldet.length === 1 && c.gemeldet[0].closingId === c.p.closingId && c.gemeldet[0].status === 'fertig', JSON.stringify([b, c.p.transactionCount, c.gemeldet.length, c.text]));
    codeEcht = c.code; abschluesse.push(c.p);
    pr('keine Skriptfehler (D4 Kasse)', js.length === 0, js.slice(0, 2).join(' | '));
  }, { uebung: true });
  // der echte Dienst des Kassen-PCs
  let MC = null; try { MC = require('../markt-kasse-suite/backend-source/manager-companion').ManagerCompanion; } catch (e) { console.log('  Dienst-Teil übersprungen: Pakete des Manager-Dienstes fehlen'); }
  if (MC && abschluesse.length === 2) {
    const dienst = new MC({ dbPath: ':memory:' }), rein = (x) => dienst._uebernehmeFachereignis({ type: 'closing', payload: { ...x, status: 'fertig' } });
    abschluesse.forEach(rein); rein({ ...abschluesse[1], closingId: 'TAB-1', registerId: 'SCHULUNG-07' });
    const da = dienst.db.prepare('SELECT closing_id FROM closings').all().map((x) => x.closing_id);
    pr('D4 Dienst am Kassen-PC: nur der echte Abschluss wird übernommen', da.length === 1 && da[0] === abschluesse[1].closingId, JSON.stringify(da));
  }
  // PC-Manager: Abschluss-Code einlesen
  let pw = null; try { pw = require('playwright'); } catch (e) { return; }
  await H.mitKasse(['pos'], async (p, seite, js, ctx) => {
    const basis = new URL(p.url()).origin + '/';
    for (const d of ['pc-manager', 'schulung/pc-manager']) {
      const q = await ctx.newPage(); q.on('pageerror', (e) => js.push(e.message)); q.on('dialog', (x) => x.accept().catch(() => {})); await q.goto(basis + d + '/index.html'); await q.waitForFunction(() => typeof processClosingCode === 'function' && Array.isArray(articles) && articles.length > 0, null, { timeout: 60000 }); await q.waitForTimeout(3000);
      const r = await q.evaluate(([u, e]) => { const lies = (c) => { const n = closings.length; try { processClosingCode(c, 'manual'); return [closings.length - n, '']; } catch (x) { return [closings.length - n, x.message]; } }; return { u: lies(u), e: lies(e) }; }, [codeUebung, codeEcht]);
      if (d === 'pc-manager') pr('D4 PC-Manager: Übungs-Abschluss mit Klartext abgelehnt, echter übernommen', r.u[0] === 0 && /Übungs-Abschluss/.test(r.u[1]) && r.e[0] === 1 && !r.e[1], JSON.stringify(r));
      else pr('D4 Schulungs-PC-Manager: Übungs-Abschluss lässt sich einlesen (üben)', r.u[0] === 1 && !r.u[1], JSON.stringify(r));
      await q.close();
    }
    pr('keine Skriptfehler (D4 PC-Manager)', js.length === 0, js.slice(0, 2).join(' | '));
  });
};

(async () => {
  pr('Test läuft in der Kassen-Prüfung (CI)', H.lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-dreizehn-kasse.test.cjs'));
  for (const k of Object.keys(TEILE)) if (!NUR.length || NUR.includes(k)) await TEILE[k]();
  pr.ende();
})().catch((e) => { console.log('FEHLER  Testlauf abgebrochen', e); process.exit(1); });
