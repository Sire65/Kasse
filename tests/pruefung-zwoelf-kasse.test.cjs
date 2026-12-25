/* r182 (25.12.2026) – Korrekturen aus der zwölften Prüfung, Kasse. Aufruf: node tests/pruefung-zwoelf-kasse.test.cjs
   K1 KC-KASSE-HALB-GRUPPENKENNZEICHEN: halbe Portionen bleiben an der Kasse, wenn der PC-Manager die Gruppe umbenennt (halfGroup).
   K2 KC-SCHULUNG-EIGENE-ABSCHLUESSE: Ein Übungs-Abschluss der Schulungskasse nimmt der echten Kasse kein Wechselgeld/Gutscheingeld. */
'use strict';
const H = require('./hilfe-kasse-browser.cjs');
const pr = H.pruefer(10);
const SEITEN = ['pos', 'schulung/pos'];

(async () => {
  for (const d of SEITEN) { const a = H.lies(d + '/app.js'); pr(`${d}: K1 Kennung KC-KASSE-HALB-GRUPPENKENNZEICHEN`, a.includes('KC-KASSE-HALB-GRUPPENKENNZEICHEN') && a.includes('kcHalbGruppen.has(p.category)')); }
  pr('Test läuft in der Kassen-Prüfung (CI)', H.lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-zwoelf-kasse.test.cjs'));

  // K1: erst normal starten (Standard-Stammdaten entstehen), dann Gruppe umbenennen wie der PC-Manager und neu laden
  await H.mitKasse(SEITEN, async (p, seite, js) => {
    const lauf = async (mitKennzeichen, neueNummer) => {
      await p.evaluate(([k, nr]) => {
        const g = DEFAULT_GROUPS.map((x) => ({ ...x })), sp = g.find((x) => x.name === 'Speisen'); sp.name = 'Essen'; sp.shortName = 'Essen'; if (nr) sp.id = 'WG77'; if (k) sp.halfGroup = true; else delete sp.halfGroup;
        const a = JSON.parse(localStorage.getItem('kc_products_v050')).map((x) => (x.category === 'Speisen' || x.category === 'Essen' ? { ...x, category: 'Essen', halfAllowed: true, halfPrice: Math.round(x.price * 50) / 100 } : x));
        localStorage.setItem('kc_groups_v050', JSON.stringify(g)); localStorage.setItem('kc_products_v050', JSON.stringify(a));
      }, [mitKennzeichen, neueNummer]);
      await p.reload(); await p.waitForTimeout(2500); await p.getByText('KASSE STARTEN').click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(600);
      return p.evaluate(async () => { await _txHydrated; document.querySelectorAll('dialog[open]').forEach((d) => d.close());
        const essen = PRODUCTS.filter((x) => x.category === 'Essen' && Number(x.price) > 0 && !/becher|gefäß/i.test(x.name)), halb = essen.filter((x) => x.halfAllowed === true && Number(x.halfPrice) > 0);
        const getr = PRODUCTS.filter((x) => x.category === 'Getränke' && x.halfAllowed === true).length, pfand = PRODUCTS.filter((x) => x.category === 'Pfand' && x.halfAllowed === true).length;
        state.cart = []; let knopf = null; if (essen[0]) { addConfiguredProduct(saleProductView(essen[0]), null); knopf = halbePortionMoeglich(state.cart[0]); } state.cart = [];
        return { essen: essen.length, halb: halb.length, getr, pfand, knopf }; });
    };
    const a = await lauf(true, false), b = await lauf(true, true), c = await lauf(false, false);
    pr(`${seite}: K1 Gruppe „Speisen“ → „Essen“ mit Kennzeichen: alle Artikel behalten die halbe Portion, ½-Knopf geht`, a.essen >= 5 && a.halb === a.essen && a.knopf === true, JSON.stringify(a));
    pr(`${seite}: K1 dasselbe mit neuer Gruppennummer`, b.essen >= 5 && b.halb === b.essen && b.knopf === true, JSON.stringify(b));
    pr(`${seite}: K1 Getränke behalten sie, Pfand bekommt keine`, a.getr >= 5 && a.pfand === 0 && b.pfand === 0, JSON.stringify({ g: a.getr, p: a.pfand }));
    pr(`${seite}: K1 Gegenprobe – umbenannte Gruppe OHNE Kennzeichen bekommt keine halben Portionen (wie bisher)`, c.essen >= 5 && c.halb === 0 && c.knopf !== true, JSON.stringify(c));
    pr(`${seite}: keine Skriptfehler (K1)`, js.length === 0, js.slice(0, 2).join(' | '));
  });
  // K2 – so, wie ausgeliefert: echte Kasse (Wechselgeld, Gutschein, noch kein Bon) -> Schulungskasse schließt ab -> echte Kasse
  for (const d of SEITEN) { const a = H.lies(d + '/app.js'); pr(`${d}: K2 Kennung KC-SCHULUNG-EIGENE-ABSCHLUESSE`, a.includes('KC-SCHULUNG-EIGENE-ABSCHLUESSE') && a.includes('const CLOSING_KEY=KC_UEBUNG_FEST?"kc_closings_schulung":"kc_closings";')); }
  await H.mitKasse(['pos'], async (p, seite, js, ctx) => {
    const basis = new URL(p.url()).origin + '/';
    const start = async (pfad) => { const q = await ctx.newPage(); q.on('dialog', (d) => d.accept().catch(() => {})); q.on('pageerror', (e) => js.push(pfad + ': ' + e.message)); await q.goto(basis + pfad); await q.waitForTimeout(2500); await q.getByText('KASSE STARTEN').click({ timeout: 3000 }).catch(() => {}); await q.waitForTimeout(800); await q.evaluate(async () => { await _txHydrated; document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } }); }); return q; };
    const lage = (q) => q.evaluate(() => { const s = closingSnapshot(); return { soll: Math.round(s.expectedCash * 100), ein: Math.round(s.cashIn * 100), echt: JSON.parse(localStorage.getItem('kc_closings') || '[]').length, schulung: JSON.parse(localStorage.getItem('kc_closings_schulung') || '[]').length, uebung: state.master.trainingMode === true }; });
    await p.evaluate(() => { const jetzt = new Date().toISOString(), m = JSON.parse(localStorage.getItem('kc_cash_movements') || '[]'); m.push({ format: 'KC_CASH_TRANSFER', type: 'opening', registerId: state.master.registerId, total: 150, transferId: 'W-TEST-1', time: jetzt, importedAt: jetzt, effectiveDate: localBusinessDate() }); localStorage.setItem('kc_cash_movements', JSON.stringify(m)); KCGutschein.ausstellen(20, 'gutschein'); });
    const vorher = await lage(p); await p.close();
    const s = await start('schulung/pos/index.html');
    const ab = await s.evaluate(() => { const e = createClosing({}); document.querySelectorAll('dialog[open]').forEach((d) => d.close()); const e2 = createClosing({}); document.querySelectorAll('dialog[open]').forEach((d) => d.close()); return { eins: !!(e && e.payload), zwei: !!(e2 && e2.payload), soll2: e2 && e2.payload ? Math.round(e2.payload.expectedCash * 100) : null, grund: letzterAbschlussFehler }; });
    const sch = await lage(s); await s.close();
    const e = await start('pos/index.html'); const danach = await lage(e);
    const echtAb = await e.evaluate(() => { const r = createClosing({}); document.querySelectorAll('dialog[open]').forEach((d) => d.close()); return r && r.payload ? { soll: Math.round(r.payload.expectedCash * 100), ein: Math.round(r.payload.cashIn * 100) } : null; });
    const ende = await lage(e); await e.close();
    pr('K2 echte Kasse vorher: Soll 170,00 € (Wechselgeld 150 + Gutschein 20), kein Bon', vorher.soll === 17000 && vorher.ein === 15000 && vorher.echt === 0, JSON.stringify(vorher));
    pr('K2 Schulungskasse: Übungs-Abschluss geht, liegt in der eigenen Ablage, echte Liste bleibt leer', ab.eins && sch.uebung && sch.schulung === 2 && sch.echt === 0, JSON.stringify({ ab, sch }));
    pr('K2 Schulungskasse: zweiter Übungs-Abschluss beginnt nach dem ersten (Soll 0)', ab.zwei && ab.soll2 === 0, JSON.stringify(ab));
    pr('K2 echte Kasse danach: Soll weiter 170,00 €, ihr Abschluss enthält Wechselgeld und Gutscheingeld', !danach.uebung && danach.soll === 17000 && !!echtAb && echtAb.soll === 17000 && echtAb.ein === 15000 && ende.echt === 1 && ende.schulung === 2, JSON.stringify({ danach, echtAb, ende }));
    pr('K2 keine Skriptfehler', js.length === 0, js.slice(0, 2).join(' | '));
  }, { uebung: true });
  pr.ende();
})();
