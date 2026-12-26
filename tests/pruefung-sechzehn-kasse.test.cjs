/* r186 – Korrekturen aus der sechzehnten Prüfung, Kasse. Aufruf: node tests/pruefung-sechzehn-kasse.test.cjs [S1 …]
   S1 KC-UEBUNG-SCHREIBT-NICHT-ECHT / KC-GUTSCHEIN-EIGENES-FENSTER: Übungsfenster stellen die echte Kasse nicht um.
   S2 KC-UEBUNGSGERAET-BLEIBT / KC-TRAINING-ENDE-NUR-OHNE-BON: Übungsgeräte und offene Übungsbons buchen nie echt.
   S3 KC-SCHULUNG-AENDERT-NICHT-ECHT: Einstellen und Sammelrechnungen üben ändert die echte Kasse nicht.
   S4 KC-UEBUNGSKONTO-NUR-UEBUNG: Übungskonten gibt es nur in der Schulungskasse.
   S5 KC-PARKGRUPPE-GETRENNT: verbundene geparkte Bons bleiben in ihrer Betriebsart.
   S6 KC-KONTO-AUFTEILUNG-WIE-SUMME: „Auf Konto“ im Abschluss – Aufteilung und Summe stimmen überein. */
'use strict';
const H = require('./hilfe-kasse-browser.cjs');
const pr = H.pruefer(10);
const SEITEN = ['pos', 'schulung/pos'], NUR = process.argv.slice(2);
const TEILE = {};
const HILFE = `window.zu=()=>document.querySelectorAll('dialog[open]').forEach((d)=>{try{d.close()}catch(e){}});window.c=(x)=>Math.round(Number(x||0)*100);window.warte=(ms)=>new Promise((r)=>setTimeout(r,ms));
window.leg=(id)=>addConfiguredProduct(saleProductView(PRODUCTS.find((x)=>x.id===id)),null);
window.kassiere=async()=>{state.given=100;const r=await completeSale('cash',{silent:true});zu();return r?String(r.bon):null};
window.bon=async(id)=>{zu();state.cart=[];resetDiscount();leg(id);return kassiere()};
window.lage=()=>({uebt:state.master.trainingMode===true,kasse:state.master.registerId,naechster:Number(state.master.nextBon),echt:readTransactions().length,geuebt:readTrainingTransactions().length,soll:c(closingSnapshot().expectedCash)});
window.gespeichert=()=>{const m=JSON.parse(localStorage.getItem('kc_master_v040')||'{}');return{uebt:m.trainingMode===true,kasse:m.registerId,naechster:Number(m.nextBon)}};`;
async function bereit(q) { await q.waitForFunction(() => typeof _txHydrated !== 'undefined' && typeof completeSale === 'function' && !!window.KCGutschein, null, { timeout: 60000 }); await q.waitForTimeout(1500); await q.getByText('KASSE STARTEN').click({ timeout: 2500 }).catch(() => {}); await q.waitForTimeout(300); await q.evaluate(async (h) => { await _txHydrated; (0, eval)(h); zu(); }, HILFE); }
const mit = (tun) => H.mitKasse(['pos'], async (p, seite, js, ctx) => {
  const basis = new URL(p.url()).origin + '/'; await p.close();
  const auf = async (pfad) => { const q = await ctx.newPage(); q.on('pageerror', (e) => js.push(e.message)); q.on('dialog', (d) => d.accept().catch(() => {})); await q.goto(basis + pfad); await bereit(q); return q; };
  const neu = async (q) => { await q.reload(); await bereit(q); };
  await tun(auf, neu, js);
}, { uebung: true });
const T = JSON.stringify, echterBon = (b) => /^\d{6}$/.test(b), uebungsBon = (b) => /^T-/.test(b);
const POS = 'pos/index.html', SCHULUNG = 'schulung/pos/index.html';

TEILE.S1 = async () => {
  for (const d of SEITEN) { pr(`${d}: S1 Kennung`, H.lies(d + '/app.js').includes('KC-UEBUNG-SCHREIBT-NICHT-ECHT') && H.lies(d + '/kc-gutschein.js').includes('KC-GUTSCHEIN-EIGENES-FENSTER')); }
  await mit(async (auf, neu, js) => {
    const e = await auf(POS); const b1 = await e.evaluate(() => bon('grot')); const s = await auf(SCHULUNG);
    const g1 = await e.evaluate(() => { const v = c(closingSnapshot().expectedCash), g = KCGutschein.ausstellen(20, 'gutschein'); return [g.code, g.training, g.registerId, c(closingSnapshot().expectedCash) - v]; });
    pr('S1 Schulungskasse offen: ein echter Gutschein ist echt und zählt im Soll', echterBon(b1) && g1[1] === false && g1[2] === 'KASSE-01' && g1[3] === 2000, T(g1));
    await e.evaluate(() => bon('grot')); await e.evaluate(() => bon('grot'));
    const g2 = await s.evaluate(() => { const g = KCGutschein.ausstellen(50, 'gutschein'); return [g.code, g.training]; });
    const nach = await e.evaluate((code) => [lage().soll, KCGutschein.einloesen(code, 5).ok], g2[0]);
    pr('S1 nach einem echten Verkauf bleibt ein geübter Gutschein Übung: kein Soll, echt nicht einlösbar', g2[1] === true && nach[1] === false && nach[0] === await e.evaluate((x) => 3 * x + 2000, 550), T([g2, nach]));
    pr('S1 der echte Gutschein lässt sich in der Schulungskasse nicht stornieren', await s.evaluate((code) => KCGutschein.stornieren(code, 'x').ok === false, g1[0]));
    await s.evaluate(() => { state.master.eventName = 'Übungsmarkt'; saveMaster(); saveMaster(); }); const m = await e.evaluate(() => gespeichert());
    pr('S1 Speichern in der Schulungskasse: Übungsmodus, Kennung und Bonnummer der echten Kasse bleiben', !m.uebt && m.kasse === 'KASSE-01' && m.naechster === 126, T(m));
    await neu(e); await s.evaluate(() => saveMaster()); await neu(e); const l = await e.evaluate(() => lage()), b2 = await e.evaluate(() => bon('grot'));
    pr('S1 echte Kasse mehrfach neu geladen, Schulung weiter offen: bucht echt, Bonnummer läuft weiter', !l.uebt && b2 === '000126', T([l, b2]));
    const b3 = await s.evaluate(() => bon('grot')); pr('S1 Gegenprobe – Schulungskasse bucht weiter Übung', uebungsBon(b3), b3);
    await neu(s); const ls = await s.evaluate(() => [lage().uebt, state.master.eventName]); pr('S1 Schulungskasse neu geladen: Übung, eigene Einstellung gemerkt', ls[0] && ls[1] === 'Übungsmarkt', T(ls)); await s.close();
    for (const [name, adr] of [['Schulungsvideo', '?training=1&embeddedTraining=1'], ['interaktive Schulung', '?training=1&coach=1']]) {
      const v = await auf(POS + adr), bv = await v.evaluate(() => bon('grot')); await v.close(); await neu(e); const be = await e.evaluate(() => bon('grot'));
      pr(`S1 nach „${name}“ bucht die echte Kasse echt`, uebungsBon(bv) && echterBon(be), T([bv, be]));
    }
    // Trainingsknopf der echten Kasse wirkt wie bisher, auch über ein Neuladen
    await e.evaluate(() => setTrainingMode(true)); await neu(e); const tk = await e.evaluate(async () => { const b = await bon('grot'); setTrainingMode(false); return [b, await bon('grot')]; });
    pr('S1 Gegenprobe – Trainingsknopf bleibt nach Neuladen an und lässt sich ausschalten', uebungsBon(tk[0]) && echterBon(tk[1]), T(tk));
    // Reste aus r185: gemeinsame Einstellungen stehen noch auf Übung
    await e.evaluate(() => { const m = JSON.parse(localStorage.getItem('kc_master_v040')); localStorage.setItem('kc.schulung.fest.vorher', JSON.stringify({ trainingMode: false, registerId: 'KASSE-01', registerName: 'Kasse 1' })); m.trainingMode = true; m.registerId = 'SCHULUNG-03'; localStorage.setItem('kc_master_v040', JSON.stringify(m)); }); await e.close();
    const s2 = await auf(SCHULUNG); await s2.close(); const e2 = await auf(POS); const r = await e2.evaluate(async () => [lage().uebt, lage().kasse, await bon('grot'), localStorage.getItem('kc.schulung.fest.vorher')]);
    pr('S1 Reste von r185 werden aufgeräumt, auch wenn die Schulungskasse zuerst startet', !r[0] && r[1] === 'KASSE-01' && echterBon(r[2]) && r[3] === null, T(r));
    pr('keine Skriptfehler (S1)', js.length === 0, js.slice(0, 2).join(' | '));
  });
};

TEILE.S2 = async () => {
  for (const d of SEITEN) pr(`${d}: S2 Kennung`, H.lies(d + '/app.js').includes('KC-UEBUNGSGERAET-BLEIBT') && H.lies(d + '/app.js').includes('KC-TRAINING-ENDE-NUR-OHNE-BON'));
  await mit(async (auf, neu, js) => {
    const e = await auf(POS);
    const r = await e.evaluate(async () => {
      const aus = () => { const m = JSON.parse(localStorage.getItem('kc_master_v040')); m.allowTraining = false; localStorage.setItem('kc_master_v040', JSON.stringify(m)); applyMasterSettings(); };
      setTrainingMode(true); state.cart = []; leg('grot'); aus(); const offen = [state.master.trainingMode, state.cart.length], b = await kassiere(); await warte(100);
      return { offen, b, danach: state.master.trainingMode, knopf: document.body.classList.contains('training-mode'), l: lage(), b2: await bon('grot') };
    });
    pr('S2 PC-Manager schaltet Training ab, Übungsbon offen: Bon bleibt Übung, kein Umsatz', T(r.offen) === '[true,1]' && uebungsBon(r.b) && r.l.echt === 0 && r.l.soll === 0, T(r));
    pr('S2 danach endet das Training von selbst, der nächste Bon ist echt', r.danach === false && r.knopf === false && echterBon(r.b2), T(r));
    const i = await e.evaluate(async () => {
      state.master.allowTraining = true; setTrainingMode(true); state.cart = []; leg('grot'); const pkg = configOhneEingebetteteBilder(await buildConfigPackage(true)); pkg.master = { ...pkg.master, trainingMode: false }; applyConfig(pkg); const m = state.master.trainingMode, b = await kassiere(); setTrainingMode(false); return [m, b];
    });
    pr('S2 Datei einspielen mit offenem Übungsbon: bleibt Übung', i[0] === true && uebungsBon(i[1]), T(i)); await e.close();
    for (const [name, adr] of [['Schulungsvideo', '?training=1&embeddedTraining=1'], ['interaktive Schulung', '?training=1&coach=1'], ['Schulungstablet', '?schulung=1'], ['Schulungstablet ohne Zusatz', '']]) {
      const q = await auf(POS + adr);
      const x = await q.evaluate(async () => {
        const o = []; const vor = readTransactions().length; document.getElementById('rushModeBtn').click(); zu(); o.push(await bon('grot')); document.getElementById('rushModeBtn').click(); zu();
        const m = JSON.parse(localStorage.getItem('kc_master_v040')); m.allowTraining = false; localStorage.setItem('kc_master_v040', JSON.stringify(m)); applyMasterSettings(); o.push(await bon('grot')); setTrainingMode(false); o.push(await bon('grot'));
        return [o, readTransactions().length - vor];
      });
      pr(`S2 ${name}: Stoßzeiten, „Training aus“ vom PC-Manager und Trainingsknopf – bucht nie echt`, x[0].every((b) => /^T-/.test(b)) && x[1] === 0, T(x)); await q.close();
    }
    const z = await auf(POS + '?schulung=0'); const b = await z.evaluate(async () => { state.master.allowTraining = true; setTrainingMode(false); return bon('grot'); }); pr('S2 Gegenprobe – Rückweg ?schulung=0: wieder echte Kasse', echterBon(b), b);
    const st = await z.evaluate(async () => { setTrainingMode(true); document.getElementById('rushModeBtn').click(); zu(); return [state.master.rushMode, state.master.trainingMode, await bon('grot')]; });
    pr('S2 Gegenprobe – echte Kasse: Stoßzeiten beenden das Training wie bisher', st[0] === true && st[1] === false && echterBon(st[2]), T(st)); await z.close();
    pr('keine Skriptfehler (S2)', js.length === 0, js.slice(0, 2).join(' | '));
  });
};

TEILE.S3 = async () => {
  for (const d of SEITEN) pr(`${d}: S3 Kennung`, H.lies(d + '/app.js').includes('KC-SCHULUNG-AENDERT-NICHT-ECHT'));
  await mit(async (auf, neu, js) => {
    const bild = () => { const m = JSON.parse(localStorage.getItem('kc_master_v040')); return { preis: c(PRODUCTS.find((x) => x.id === 'grot').price), gespeichert: c(JSON.parse(localStorage.getItem('kc_products_v050')).find((x) => x.id === 'grot').price), kopf: state.master.receipt.head1, imSpeicher: m.receipt?.head1, trinkgeld: state.master.showTip !== false, gruppen: GROUPS.length, konto: kcEvents().map((x) => x.status).join(), rechnungen: kcInvoices().map((x) => x.status).join() }; };
    let e = await auf(POS); await e.evaluate(async () => { state.cart = []; leg('grot'); kcSelectedAccountId = 'ACC-STADTMARKETING'; await kcPostAccount(); zu(); saveMaster(); saveProducts(); }); const vor = await e.evaluate(bild); await e.close();
    const s = await auf(SCHULUNG); const u = await s.evaluate(async () => {
      state.role = 'superadmin'; PRODUCTS.find((x) => x.id === 'grot').price = 1; saveProducts(); GROUPS.push({ ...GROUPS[0], id: 'uebung', name: 'Übung' }); saveGroups(); state.master.receipt.head1 = 'ÜBUNGSKOPF'; state.master.showTip = false; saveMaster();
      kcRenderAccountControl(); document.getElementById('invoiceAccount').value = 'ACC-STADTMARKETING'; kcCreateInvoice(); const t1 = document.getElementById('invoiceResult').textContent; await warte(200);
      return [t1, await bon('grot'), c(readTrainingTransactions().slice(-1)[0].items[0].price), document.getElementById('systemHint')?.textContent || ''];
    });
    pr('S3 Schulungskasse: der geübte Preis gilt dort sofort, Sammelrechnung wird abgelehnt', /nur in der echten Kasse/.test(u[0]) && uebungsBon(u[1]) && u[2] === 100, T(u));
    await neu(s); const s2 = await s.evaluate(bild); pr('S3 Schulungskasse neu geladen: Preis wie echt, eigene Einstellungen bleiben dort', s2.preis === vor.preis && s2.kopf === 'ÜBUNGSKOPF' && !s2.trinkgeld, T(s2)); await s.close();
    e = await auf(POS); const nach = await e.evaluate(bild); pr('S3 echte Kasse danach: Preis, Gruppen, Bonkopf, Knöpfe, Konto und Rechnungen unverändert', T(nach) === T(vor), T([vor, nach]));
    const re = await e.evaluate(() => { kcRenderAccountControl(); document.getElementById('invoiceAccount').value = 'ACC-STADTMARKETING'; kcCreateInvoice(); kcRenderAccountControl(); kcMarkInvoicePaid(); return [kcEvents()[0].status, kcInvoices()[0].status]; });
    pr('S3 Gegenprobe – echte Kasse: Sammelrechnung und Zahlung gehen wie bisher', T(re) === '["paid","paid"]', T(re));
    // bewusstes Einspielen in der Schulungskasse gilt für beide
    const pkg = await e.evaluate(async () => { const p = configOhneEingebetteteBilder(await buildConfigPackage(true)); p.products.find((x) => x.id === 'grot').price = 4.2; p.master.receipt.head1 = 'VOM PC-MANAGER'; return p; }); await e.close();
    const s3 = await auf(SCHULUNG); await s3.evaluate((p) => applyConfig(p), pkg); await s3.close(); e = await auf(POS); const ein = await e.evaluate(bild), l = await e.evaluate(async () => [lage().uebt, lage().kasse, await bon('grot')]);
    pr('S3 Gegenprobe – Datei in der Schulungskasse eingespielt: gilt für beide, echte Kasse bleibt echt', ein.preis === 420 && ein.kopf === 'VOM PC-MANAGER' && !l[0] && l[1] === 'KASSE-01' && echterBon(l[2]), T([ein, l]));
    await e.evaluate(() => { PRODUCTS.find((x) => x.id === 'grot').price = 4.5; saveProducts(); state.master.receipt.head1 = 'ECHT'; saveMaster(); }); await neu(e); const eig = await e.evaluate(bild);
    pr('S3 Gegenprobe – Ändern in der echten Kasse wird gespeichert', eig.preis === 450 && eig.kopf === 'ECHT', T(eig)); await e.close();
    pr('keine Skriptfehler (S3)', js.length === 0, js.slice(0, 2).join(' | '));
  });
};

TEILE.S4 = async () => {
  for (const d of SEITEN) pr(`${d}: S4 Kennung`, H.lies(d + '/app.js').includes('KC-UEBUNGSKONTO-NUR-UEBUNG') && H.lies(d + '/kc-schulung.js').includes('KC-UEBUNGSKONTO-NUR-UEBUNG') && H.lies(d + '/kc-sync-remote-command.js').includes("'kc_account_master_schulung_v1'"));
  await mit(async (auf, neu, js) => {
    const ids = () => kcAccounts().map((a) => a.id).sort().join();
    const s = await auf(SCHULUNG); const k1 = await s.evaluate(ids);
    const g = await s.evaluate(async () => { state.cart = []; leg('grot'); kcSelectedAccountId = 'ACC-TESTFIRMA'; await kcPostAccount(); zu(); return kcEvents().map((x) => x.accountId + x.training).join(); });
    await s.evaluate(() => { kcRenderAccountControl(); kcLoadAccountControl('ACC-STADTMARKETING'); document.getElementById('amLimit').value = '9'; kcSaveAccountControl(); }); const l1 = await s.evaluate(() => kcAccounts().find((a) => a.id === 'ACC-STADTMARKETING').limit); await neu(s);
    pr('S4 Schulungskasse: Übungskonten da und buchbar, auch nach Neuladen, geübtes Limit gilt dort', k1 === 'ACC-BAUHOF,ACC-STADTMARKETING,ACC-TESTFIRMA' && await s.evaluate(ids) === k1 && g === 'ACC-TESTFIRMAtrue' && l1 === 9, T([k1, g, l1])); await s.close();
    const e = await auf(POS); const k2 = await e.evaluate(() => [kcAccounts().map((a) => a.id).join(), kcAccounts()[0].limit]); pr('S4 echte Kasse danach: nur das echte Konto mit echtem Limit', T(k2) === '["ACC-STADTMARKETING",500]', T(k2));
    const alt = await e.evaluate(() => { const l = JSON.parse(localStorage.getItem(KC_ACCOUNT_KEY)); l.push({ id: 'ACC-TESTFIRMA', name: 'Testfirma (nur Übung)', status: 'active', limit: 99999 }, { id: 'ACC-BAUHOF', name: 'Bauhof Werne', status: 'active', limit: 500 }); localStorage.setItem(KC_ACCOUNT_KEY, JSON.stringify(l)); const a = kcAccounts().map((x) => x.id).join(); const ev = kcEvents(); ev.push({ eventId: 'x', accountId: 'ACC-BAUHOF', amount: 5, status: 'open', date: new Date().toISOString(), training: false }); kcWrite(KC_ACCOUNT_EVENTS_KEY, ev); return [a, kcAccounts().map((x) => x.id).join()]; });
    pr('S4 Reste von r185 sind ausgeblendet – mit einer echten Buchung bleibt das Konto sichtbar', T(alt) === '["ACC-STADTMARKETING","ACC-STADTMARKETING,ACC-BAUHOF"]', T(alt)); await e.close();
    pr('keine Skriptfehler (S4)', js.length === 0, js.slice(0, 2).join(' | '));
  });
};

TEILE.S5 = async () => {
  for (const d of SEITEN) pr(`${d}: S5 Kennung`, H.lies(d + '/kc-oberflaechen-anwenden.js').includes('KC-PARKGRUPPE-GETRENNT'));
  await mit(async (auf, neu, js) => {
    const e = await auf(POS);
    const r = await e.evaluate(async () => {
      const L = 'kc.geparkte-bons.v1', knopf = () => document.getElementById('kcParkBtn').click(), liste = () => JSON.parse(localStorage.getItem(L) || '[]'), weg = () => document.getElementById('kcParkZu').click();
      const park = async (id) => { leg(id); knopf(); await warte(5); };
      const markiere = () => { [...document.querySelectorAll('[data-markieren]')].map((x) => x.dataset.markieren).forEach((i) => document.querySelector(`[data-markieren="${i}"] .kc-park-info`).click()); };
      const verbinde = () => { knopf(); markiere(); document.querySelector('[data-aktion=verbinden]').click(); }; const holeAlle = () => { knopf(); document.querySelector('[data-gruppe][data-was=holen]').click(); const n = state.cart.length; weg(); return [n, liste().length]; };
      const o = {}; state.cart = []; await park('grot'); await park('hering'); verbinde(); weg();
      setTrainingMode(true); o.echtInUebung = holeAlle(); setTrainingMode(false); o.echtInEcht = holeAlle(); o.bon = await kassiere(); o.umsatz = readTransactions().length;
      setTrainingMode(true); await park('grot'); await park('hering'); verbinde(); weg(); setTrainingMode(false); o.uebungInEcht = holeAlle(); setTrainingMode(true); o.uebungInUebung = holeAlle(); o.bon2 = await kassiere();
      await park('grot'); setTrainingMode(false); await park('hering'); verbinde(); weg(); o.gemischt = liste().some((x) => x.gruppe); localStorage.removeItem(L);
      await park('grot'); await park('hering'); verbinde(); weg(); const alt = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === L) throw new DOMException('voll', 'QuotaExceededError'); return alt.call(this, k, v); };
      o.voll = holeAlle(); Storage.prototype.setItem = alt; o.danach = holeAlle(); return o;
    });
    pr('S5 verbundene echte Bons lassen sich in der Übung nicht holen und bleiben geparkt', T(r.echtInUebung) === '[0,2]', T(r));
    pr('S5 Gegenprobe – im echten Betrieb: geholt und als ein echter Umsatz gebucht', T(r.echtInEcht) === '[2,0]' && echterBon(r.bon) && r.umsatz === 1, T(r));
    pr('S5 verbundene Übungsbons kommen nicht in den echten Verkauf, in der Übung schon', T(r.uebungInEcht) === '[0,2]' && T(r.uebungInUebung) === '[2,0]' && uebungsBon(r.bon2), T(r));
    pr('S5 echte und geübte Bons lassen sich nicht verbinden', r.gemischt === false);
    pr('S5 Speicher voll: Bons bleiben geparkt statt doppelt, danach geht es', T(r.voll) === '[0,2]' && T(r.danach) === '[2,0]', T(r)); await e.close();
    pr('keine Skriptfehler (S5)', js.length === 0, js.slice(0, 2).join(' | '));
  });
};

TEILE.S6 = async () => {
  for (const d of SEITEN) pr(`${d}: S6 Kennung`, H.lies(d + '/app.js').includes('KC-KONTO-AUFTEILUNG-WIE-SUMME'));
  await mit(async (auf, neu, js) => {
    const e = await auf(POS);
    const r = await e.evaluate(async () => {
      const konto = async () => { state.cart = []; leg('grot'); kcSelectedAccountId = 'ACC-STADTMARKETING'; await kcPostAccount(); zu(); return readTransactions().slice(-1)[0]; };
      const k = () => { const s = closingSnapshot(); return [c(s.accountSales), s.accountBreakdown.map((x) => x.name + ' ' + c(x.amount)).join()]; }, o = {};
      const erster = await konto(); await bon('grot'); o.normal = k(); createClosing({}); zu(); o.nachAbschluss = k(); await warte(20);
      await konto(); o.zweiter = k(); createClosing({}); zu(); await warte(20);
      // Uhr 3 Stunden zurück: neue Kontobuchung liegt „vor“ dem letzten Abschluss
      const D = Date, um = 3 * 3600000; window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() - um); } static now() { return D.now() - um; } };
      await konto(); o.uhr = k(); createClosing({}); zu(); window.Date = D; o.erster = erster.transactionId; return o;
    });
    pr('S6 normaler Tag: Summe und Aufteilung gleich, nach dem Abschluss leer', T(r.normal) === '[550,"Stadtmarketing Werne 550"]' && T(r.nachAbschluss) === '[0,""]' && T(r.zweiter) === '[550,"Stadtmarketing Werne 550"]', T(r));
    pr('S6 Uhr zurückgestellt: Aufteilung nennt die Buchung wie die Summe', T(r.uhr) === '[550,"Stadtmarketing Werne 550"]', T(r.uhr)); await e.close();
    pr('keine Skriptfehler (S6)', js.length === 0, js.slice(0, 2).join(' | '));
  });
};

(async () => {
  pr('Test läuft in der Kassen-Prüfung (CI)', H.lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-sechzehn-kasse.test.cjs'));
  for (const k of Object.keys(TEILE)) if (!NUR.length || NUR.includes(k)) await TEILE[k]();
  pr.ende();
})().catch((e) => { console.log('FEHLER  Testlauf abgebrochen', e); process.exit(1); });
