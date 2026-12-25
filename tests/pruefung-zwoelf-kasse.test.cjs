/* r182 (25.12.2026) – Korrekturen aus der zwölften Prüfung, Kasse. Aufruf: node tests/pruefung-zwoelf-kasse.test.cjs
   K1 KC-KASSE-HALB-GRUPPENKENNZEICHEN: halbe Portionen bleiben an der Kasse, wenn der PC-Manager die Gruppe umbenennt (halfGroup).
   K2 KC-SCHULUNG-EIGENE-ABSCHLUESSE: Ein Übungs-Abschluss der Schulungskasse nimmt der echten Kasse kein Wechselgeld/Gutscheingeld.
   K3 KC-KASSE-MENGE-LUECKEN: Rückfrage beim Überschreiten von 99 und Grenze 999 auch bei „+“, Kachel und Mengenreihe.
   K4 KC-GELDABLAGE-BESCHAEDIGT: beschädigte Geld-Ablagen (Trinkgeld, Gutscheine, Abschlüsse …) werden gemeldet, nie still geleert.
   K5 KC-KOMBI-STEUERSATZ-BEIM-ERFASSEN: Kombi im offenen Bon behält die Steuersätze, wenn ein Bestandteil umnummeriert/gelöscht wird.
   K6 KC-LAMPE-OFFENER-BON: die Verbindungs-Lampe lädt die Kasse nicht neu, solange Artikel im Bon liegen.
   K7 KC-AUFRUNDEN-NUR-ZAHL: Aufrunden auf einen Betrag, der keine Zahl ist, wird abgelehnt.
   K8 KC-FERNABSCHLUSS-NICHT-IN-SCHULUNG: die Schulungskasse lehnt den Tagesabschluss von zu Hause ab und zeigt kein Soll.
   K9 KC-ABSCHLUSS-ABDECKUNG-NACHZIEHEN: alter Abschluss (vor r180) + Uhr zurück: neuer Gutschein/neue Spende zählt im nächsten Abschluss. */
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
  // K3
  for (const d of SEITEN) pr(`${d}: K3 Kennung KC-KASSE-MENGE-LUECKEN`, H.lies(d + '/app.js').includes('KC-KASSE-MENGE-LUECKEN') && !H.lies(d + '/app.js').includes('if(found)found.qty++;'));
  await H.mitKasse(SEITEN, async (p, seite, js) => {
    const r = await p.evaluate(async () => {
      const zu = () => document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
      const frage = () => (document.getElementById('confirmDialog').open ? document.getElementById('confirmText').textContent : '');
      const ja = () => document.getElementById('confirmAction').click();
      const P = PRODUCTS.find((x) => x.id === 'grot'), neu = (menge) => { zu(); state.cart = []; resetDiscount(); addConfiguredProduct(saleProductView(P), null); state.cart[0].qty = menge; state.selectedCartKey = state.cart[0].key; };
      const q = () => state.cart[0].qty, aus = {};
      // „+“ in der Zeile
      neu(98); cartAction('plus', 0); aus.plus98 = [q(), frage()]; cartAction('plus', 0); aus.plus99 = [q(), frage()]; zu(); aus.plus99Nein = q();
      cartAction('plus', 0); ja(); aus.plus99Ja = q(); cartAction('plus', 0); aus.plus100 = [q(), frage()];
      undoQuantityChange(); aus.undo = q();
      neu(999); cartAction('plus', 0); aus.plus999 = [q(), frage()];
      // Tippen auf die Kachel
      neu(99); addConfiguredProduct(saleProductView(P), null); aus.kachel99 = [q(), frage()]; ja(); aus.kachel99Ja = q(); addConfiguredProduct(saleProductView(P), null); aus.kachel100 = [q(), frage()];
      neu(999); addConfiguredProduct(saleProductView(P), null); aus.kachel999 = [q(), frage(), state.cart.length];
      // Mengenreihe (Schnellmenge): 14 x 7 = 98, dann 105
      neu(1); for (let i = 0; i < 14; i++) applyQuickQuantity(7); aus.reihe98 = [q(), frage()]; applyQuickQuantity(7); aus.reihe105 = [q(), frage()]; ja(); aus.reihe105Ja = q();
      // Mengenfenster-Weg (applyQuantity): 100 -> 101 -> 100 ohne erneute Rückfrage, 100 -> 500 mit Rückfrage
      neu(100); applyQuantity(101); aus.schritt = [q(), frage()]; applyQuantity(100); aus.zurueck = [q(), frage()]; applyQuantity(500); aus.sprung = [q(), frage()]; zu();
      // Buchen bei 999: Bon stimmt
      neu(999); state.given = 9999; const rec = await completeSale('cash', { silent: true }); zu(); aus.bon = rec ? [rec.items[0].qty, Math.round(rec.total * 100)] : null; aus.preis = Math.round(P.price * 100);
      return aus;
    });
    pr(`${seite}: K3 „+“: 98→99 ohne Frage, 99→100 erst nach Rückfrage (Nein ändert nichts), danach 101 ohne Frage`, r.plus98[0] === 99 && r.plus98[1] === '' && r.plus99[0] === 99 && /Menge 100/.test(r.plus99[1]) && r.plus99Nein === 99 && r.plus99Ja === 100 && r.plus100[0] === 101 && r.plus100[1] === '', JSON.stringify([r.plus98, r.plus99, r.plus99Ja, r.plus100]));
    pr(`${seite}: K3 „Rückgängig“ nach „+“ stellt die Menge davor wieder her`, r.undo === 100, String(r.undo));
    pr(`${seite}: K3 „+“ und Kachel bei 999: Menge bleibt 999, keine zweite Zeile`, r.plus999[0] === 999 && r.kachel999[0] === 999 && r.kachel999[2] === 1, JSON.stringify([r.plus999, r.kachel999]));
    pr(`${seite}: K3 Kachel: 99→100 erst nach Rückfrage, danach 101 ohne Frage`, r.kachel99[0] === 99 && /Menge 100/.test(r.kachel99[1]) && r.kachel99Ja === 100 && r.kachel100[0] === 101 && r.kachel100[1] === '', JSON.stringify([r.kachel99, r.kachel99Ja, r.kachel100]));
    pr(`${seite}: K3 Mengenreihe: bis 98 ohne Frage, 105 erst nach Rückfrage`, r.reihe98[0] === 98 && r.reihe98[1] === '' && r.reihe105[0] === 98 && /Menge 105/.test(r.reihe105[1]) && r.reihe105Ja === 105, JSON.stringify([r.reihe98, r.reihe105, r.reihe105Ja]));
    pr(`${seite}: K3 Mengenfenster: Schritt um 1 über 100 ohne erneute Frage, Sprung auf 500 mit Frage`, r.schritt[0] === 101 && r.schritt[1] === '' && r.zurueck[0] === 100 && r.zurueck[1] === '' && r.sprung[0] === 100 && /Menge 500/.test(r.sprung[1]), JSON.stringify([r.schritt, r.zurueck, r.sprung]));
    pr(`${seite}: K3 Bon mit Menge 999 rechnet richtig`, !!r.bon && r.bon[0] === 999 && r.bon[1] >= 999 * r.preis, JSON.stringify(r.bon));
    pr(`${seite}: keine Skriptfehler (K3)`, js.length === 0, js.slice(0, 2).join(' | '));
  });
  // K4
  for (const d of SEITEN) pr(`${d}: K4 Kennung KC-GELDABLAGE-BESCHAEDIGT, Gutschein-Modul 0.3.1`, H.lies(d + '/app.js').includes('KC-GELDABLAGE-BESCHAEDIGT') && H.lies(d + '/kc-gutschein.js').includes('KC-GELDABLAGE-BESCHAEDIGT') && [d + '/index.html', d + '/service-worker.js'].every((x) => H.lies(x).includes('kc-gutschein.js?build=0.3.1')));
  for (const [schluessel, wert, wort] of [['kc_tip_records', '[{"amount":5.5', 'Trinkgeld'], ['kc_vouchers_v1', '{}', 'Gutscheine'], ['kc_vouchers_v1', '"text"', 'Gutscheine'], ['kc_closings', '{kaputt', 'Tagesabschlüsse'], ['kc_cash_movements', '7', 'Wechselgeld']]) {
    await H.mitKasse(['pos'], async (p, seite, js) => {
      const r = await p.evaluate(([k]) => { const m = document.getElementById('messageDialog'); const offen = !!(m && m.open), text = document.getElementById('messageText').textContent; document.querySelectorAll('dialog[open]').forEach((d) => d.close());
        let x = '', ab = ''; try { openXBerichtDialog(); x = document.getElementById('xBerichtDialog').open ? 'offen' : 'zu'; } catch (e) { x = 'WURF ' + e.message; } document.querySelectorAll('dialog[open]').forEach((d) => d.close());
        try { closingSnapshot(); ab = 'ok'; } catch (e) { ab = 'WURF ' + e.message; }
        return { offen, text, hinweis: document.getElementById('systemHint')?.textContent || '', aufgehoben: localStorage.getItem(k + '__beschaedigt'), x, ab }; }, [schluessel]);
      pr(`K4 ${schluessel} = ${wert}: Meldung nennt „${wort}“ und „NICHT abschließen“, Inhalt aufgehoben`, /Kassendaten waren beschädigt/.test(r.text) && new RegExp(wort).test(r.text + r.hinweis) && /NICHT abschließen/.test(r.text + r.hinweis) && r.aufgehoben === wert, JSON.stringify(r).slice(0, 220));
      pr(`K4 ${schluessel} = ${wert}: X-Bericht und Abschluss-Rechnung brechen nicht ab, keine Skriptfehler`, r.x === 'offen' && r.ab === 'ok' && js.length === 0, `${r.x} ${r.ab} ${js.slice(0, 1).join('')}`);
    }, { vorher: async (ctx) => { await ctx.addInitScript(([k, w]) => { if (!sessionStorage.getItem('zw4')) { sessionStorage.setItem('zw4', '1'); localStorage.setItem(k, w); } }, [schluessel, wert]); } });
  }
  await H.mitKasse(['pos'], async (p, seite, js) => {
    const r = await p.evaluate(() => ({ text: document.getElementById('messageText').textContent, hinweis: document.getElementById('systemHint')?.textContent || '', rest: Object.keys(localStorage).filter((k) => /__beschaedigt$/.test(k)) }));
    pr('K4 Gegenprobe – heile Ablagen: keine Meldung, nichts aufgehoben', !/beschädigt/.test(r.hinweis + r.text) && r.rest.length === 0, JSON.stringify(r));
  }, { vorher: async (ctx) => { await ctx.addInitScript(() => { if (!sessionStorage.getItem('zw4')) { sessionStorage.setItem('zw4', '1'); localStorage.setItem('kc_tip_records', '[]'); localStorage.setItem('kc_vouchers_v1', '[]'); } }); } });
  // K5
  for (const d of SEITEN) pr(`${d}: K5 Kennung KC-KOMBI-STEUERSATZ-BEIM-ERFASSEN`, H.lies(d + '/app.js').includes('KC-KOMBI-STEUERSATZ-BEIM-ERFASSEN'));
  await H.mitKasse(SEITEN, async (p, seite, js) => {
    const r = await p.evaluate(async () => {
      const zu = () => document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } }), c = (x) => Math.round(Number(x) * 100);
      const mw = (rec) => { const t = KCMwstCore.bons([rec]); const o = {}; t.saetze.forEach((x) => { o[x.satz] = c(x.brutto); }); if (t.ohneSteuersatz) o.ohne = c(t.ohneSteuersatz); return o; };
      const lauf = async (aendern) => { zu(); state.cart = []; resetDiscount(); const pk = activePackageProducts().find((k) => (k.componentIds || []).length >= 2) || activePackageProducts()[0]; if (!pk) return { keinPaket: true };
        addConfiguredProduct(pk, null); const ids = state.cart[0].components.map((k) => k.id); const merker = PRODUCTS.map((x) => ({ ...x }));
        aendern(ids); state.given = 9999; const rec = await completeSale('cash', { silent: true }); zu(); PRODUCTS.length = 0; merker.forEach((x) => PRODUCTS.push(x));
        const z = rec && rec.items.find((i) => i.isPackage); return rec ? { saetze: z.components.map((k) => k.taxRate), hilfsfeld: JSON.stringify(rec).includes('satzBeimErfassen'), mw: mw(rec), summe: c(rec.total) } : { keinBon: true }; };
      return { normal: await lauf(() => {}), umnr: await lauf((ids) => { PRODUCTS.find((x) => x.id === ids[0]).id = ids[0] + '-neu'; }), weg: await lauf((ids) => { const i = PRODUCTS.findIndex((x) => x.id === ids[1]); PRODUCTS.splice(i, 1); }) };
    });
    const gut = (x) => x && Array.isArray(x.saetze) && x.saetze.length >= 2 && x.saetze.every((t) => Number.isFinite(t)) && !x.mw.ohne && !x.hilfsfeld;
    pr(`${seite}: K5 Kombi unverändert: jeder Bestandteil mit Steuersatz, kein Hilfsfeld im Bon`, gut(r.normal), JSON.stringify(r.normal));
    pr(`${seite}: K5 Bestandteil umnummeriert bei offenem Bon: gleiche Sätze und gleiche MwSt wie unverändert, nichts „ohne Steuersatz“`, gut(r.umnr) && JSON.stringify(r.umnr.mw) === JSON.stringify(r.normal.mw) && JSON.stringify(r.umnr.saetze) === JSON.stringify(r.normal.saetze), JSON.stringify(r.umnr));
    pr(`${seite}: K5 Bestandteil gelöscht bei offenem Bon: ebenso`, gut(r.weg) && JSON.stringify(r.weg.mw) === JSON.stringify(r.normal.mw), JSON.stringify(r.weg));
    pr(`${seite}: keine Skriptfehler (K5)`, js.length === 0, js.slice(0, 2).join(' | '));
  });
  // K6
  for (const d of SEITEN) pr(`${d}: K6 Kennung KC-LAMPE-OFFENER-BON, Modul neu eingebunden (0.2.2)`, H.lies(d + '/kc-sync-status-leds.js').includes('KC-LAMPE-OFFENER-BON') && H.lies(d + '/index.html').includes('kc-sync-status-leds.js?build=0.2.2'));
  await H.mitKasse(SEITEN, async (p, seite, js) => {
    const dialoge = []; p.on('dialog', (dl) => { dialoge.push(dl.type() + ': ' + dl.message()); dl.accept().catch(() => {}); });
    const lampe = await p.evaluate(() => { const l = [...document.querySelectorAll('[role="button"]')].find((x) => /kc-led|led/i.test(x.className) && x.style.cursor === 'pointer'); if (!l) return null; l.id = l.id || 'zwLampe'; l.classList.remove('kc-led-gruen'); return l.id; });
    pr(`${seite}: K6 Verbindungs-Lampe gefunden`, !!lampe, String(lampe));
    if (!lampe) return;
    await p.evaluate(() => { window.__zwMarke = 1; state.cart = []; const a = PRODUCTS.find((x) => x.id === 'grot'); addConfiguredProduct(saleProductView(a), null); addConfiguredProduct(saleProductView(a), null); });
    const im = await p.evaluate(() => state.cart.reduce((s, z) => s + z.qty, 0));
    await p.evaluate((id) => { const l = document.getElementById(id); l.classList.remove('kc-led-gruen'); l.click(); }, lampe); await p.waitForTimeout(900);
    const r1 = await p.evaluate(() => ({ marke: window.__zwMarke === 1, cart: state.cart.length })).catch(() => ({ marke: false, cart: -1 }));
    pr(`${seite}: K6 mit offenem Bon: Hinweis statt Neuladen, Bon bleibt`, im === 2 && r1.marke && r1.cart === 1 && dialoge.some((t) => /^alert: Im Bon lieg/.test(t) && /Es wurde nichts geändert/.test(t)) && !dialoge.some((t) => /^confirm/.test(t)), JSON.stringify({ r1, dialoge }).slice(0, 260));
    // Gegenprobe: leerer Bon -> wie bisher Rückfrage, nach „OK“ wird neu geladen (der Testrahmen bestätigt Rückfragen)
    dialoge.length = 0; await p.evaluate(() => { state.cart = []; renderCart(); });
    await Promise.all([p.waitForNavigation({ timeout: 15000 }).catch(() => null), p.evaluate((id) => { const l = document.getElementById(id); l.classList.remove('kc-led-gruen'); l.click(); }, lampe)]); await p.waitForTimeout(1500);
    const r3 = await p.evaluate(() => window.__zwMarke === 1).catch(() => false);
    pr(`${seite}: K6 Gegenprobe – leerer Bon: Rückfrage wie bisher, nach „OK“ wird neu geladen`, r3 === false && dialoge.some((t) => /^confirm: KC-Sync-Verbindung zurücksetzen/.test(t)) && !dialoge.some((t) => /^alert: Im Bon/.test(t)), JSON.stringify(dialoge).slice(0, 160));
  });
  // K7
  for (const d of SEITEN) pr(`${d}: K7 Kennung KC-AUFRUNDEN-NUR-ZAHL`, H.lies(d + '/app.js').includes('KC-AUFRUNDEN-NUR-ZAHL'));
  await H.mitKasse(SEITEN, async (p, seite, js) => {
    const r = await p.evaluate(async () => {
      const zu = () => document.querySelectorAll('dialog[open]').forEach((x) => { try { x.close(); } catch (e) { /* */ } }), c = (x) => Math.round(Number(x) * 100);
      const P = PRODUCTS.find((x) => x.id === 'grot'), aus = { falsch: [] }; let hinweis = ''; const alt = window.KCMessageCore && window.KCMessageCore.add; if (alt) window.KCMessageCore.add = function (t, typ) { hinweis = String(t); return alt.apply(this, arguments); };
      const neu = () => { zu(); state.cart = []; resetDiscount(); addConfiguredProduct(saleProductView(P), null); state.given = 0; };
      for (const w of [NaN, undefined, 'abc', Infinity, -5, 0]) { neu(); hinweis = ''; const bons = readTransactions().length, tips = (JSON.parse(localStorage.getItem('kc_tip_records') || '[]')).length; await applyRoundUp(w); aus.falsch.push([String(w), readTransactions().length - bons, (JSON.parse(localStorage.getItem('kc_tip_records') || '[]')).length - tips, state.cart.length, hinweis || document.getElementById('notificationBar')?.textContent || '']); }
      neu(); const due = total(), ziel = Math.ceil(due) + 1, b0 = readTransactions().length; state.given = ziel; await applyRoundUp(ziel); zu();
      const t = JSON.parse(localStorage.getItem('kc_tip_records') || '[]').slice(-1)[0], rec = readTransactions().slice(-1)[0];
      aus.gut = { bons: readTransactions().length - b0, tip: c(t && t.amount), soll: c(ziel - due), due: c(rec && rec.due), erwartet: c(due) };
      neu(); const b1 = readTransactions().length; state.given = 20; await applyRoundUp('10'); zu(); aus.text = { bons: readTransactions().length - b1, tip: c(JSON.parse(localStorage.getItem('kc_tip_records') || '[]').slice(-1)[0].amount), soll: c(10 - total.call(null) ) };
      return aus;
    });
    pr(`${seite}: K7 keine Zahl / unendlich / zu klein: kein Bon, kein Trinkgeld, Bon bleibt offen, Hinweis`, r.falsch.every((x) => x[1] === 0 && x[2] === 0 && x[3] === 1 && /Zielbetrag muss höher sein/.test(x[4])), JSON.stringify(r.falsch).slice(0, 300));
    pr(`${seite}: K7 Gegenprobe – gültiges Aufrunden: 1 Bon, Trinkgeld = Ziel − Summe, Bon-Summe unverändert`, r.gut.bons === 1 && r.gut.tip === r.gut.soll && r.gut.due === r.gut.erwartet, JSON.stringify(r.gut));
    pr(`${seite}: K7 Gegenprobe – Ziel als Text „10“ gilt weiter als Zahl`, r.text.bons === 1 && r.text.tip > 0, JSON.stringify(r.text));
    pr(`${seite}: keine Skriptfehler (K7)`, js.length === 0, js.slice(0, 2).join(' | '));
  });
  // K8
  for (const d of SEITEN) pr(`${d}: K8 Kennung KC-FERNABSCHLUSS-NICHT-IN-SCHULUNG, Modul 1.1.2 in Seite und Zwischenspeicher`, H.lies(d + '/kc-abschluss-fern.js').includes('KC-FERNABSCHLUSS-NICHT-IN-SCHULUNG') && [d + '/index.html', d + '/service-worker.js'].every((x) => H.lies(x).includes('kc-abschluss-fern.js?build=1.1.2')));
  for (const d of ['pc-manager', 'schulung/pc-manager']) pr(`${d}: K8 PC-Manager kennt den Grund „Schulungskasse“ (Abschlüsse 0.4.3)`, H.lies(d + '/kc-abschluesse-manager.js').includes("schulung: 'das ist die Schulungskasse") && H.lies(d + '/index.html').includes('kc-abschluesse-manager.js?build=0.4.3'));
  const fern = async (p) => p.evaluate(async () => {
    const meldungen = []; window.KCSyncLiveEvent = window.KCSyncLiveEvent || {}; window.KCSyncLiveEvent.send = (art, daten) => { meldungen.push([art, daten.status, daten.grund || '', daten.expectedCash]); };
    document.querySelectorAll('dialog[open]').forEach((x) => { try { x.close(); } catch (e) { /* */ } });
    state.cart = []; resetDiscount(); addConfiguredProduct(saleProductView(PRODUCTS.find((x) => x.id === 'grot')), null); state.given = 50; await completeSale('cash', { silent: true });
    document.querySelectorAll('dialog[open]').forEach((x) => { try { x.close(); } catch (e) { /* */ } }); state.cart = [];
    const vorher = [...JSON.parse(localStorage.getItem('kc_closings') || '[]'), ...JSON.parse(localStorage.getItem('kc_closings_schulung') || '[]')].length;
    KCAbschlussFern.anfrage(); await new Promise((r) => setTimeout(r, 500));
    const f = document.getElementById('kcAbschlussFernOverlay'), text = document.body.innerText;
    const aus = { meldungen, fenster: !!f, sollImFenster: f ? /Soll in der Kasse/.test(f.textContent) : false, hinweis: /Schulungskasse \(Übung\)\. Es wurde nichts abgeschlossen/.test(text), abschluesse: [...JSON.parse(localStorage.getItem('kc_closings') || '[]'), ...JSON.parse(localStorage.getItem('kc_closings_schulung') || '[]')].length - vorher };
    if (f) f.remove(); return aus;
  });
  await H.mitKasse(['schulung/pos'], async (p, seite, js) => {
    const r = await fern(p);
    pr('K8 Schulungskasse: Anfrage wird mit Grund „schulung“ abgelehnt, kein Fenster, kein Soll gemeldet', r.meldungen.length === 1 && r.meldungen[0][1] === 'nicht_moeglich' && r.meldungen[0][2] === 'schulung' && r.meldungen[0][3] === undefined && !r.fenster, JSON.stringify(r));
    pr('K8 Schulungskasse: Hinweis an der Kasse, es wird nichts abgeschlossen', r.hinweis && r.abschluesse === 0 && js.length === 0, JSON.stringify({ h: r.hinweis, a: r.abschluesse, js: js.slice(0, 1) }));
  }, { uebung: true });
  await H.mitKasse(['pos'], async (p, seite, js) => {
    const r = await fern(p);
    pr('K8 Gegenprobe – echte Kasse: Anfrage zeigt das Fenster mit Soll und meldet „wartet“ (wie bisher)', r.fenster && r.sollImFenster && r.meldungen.some((m) => m[1] === 'wartet' && Number.isFinite(m[3])) && !r.meldungen.some((m) => m[2] === 'schulung') && !r.hinweis, JSON.stringify(r));
  });
  // K9
  for (const d of SEITEN) pr(`${d}: K9 Kennung KC-ABSCHLUSS-ABDECKUNG-NACHZIEHEN`, H.lies(d + '/app.js').includes('KC-ABSCHLUSS-ABDECKUNG-NACHZIEHEN') && H.lies(d + '/app.js').includes('kcAbdeckungNachziehen(); // KC-ABSCHLUSS-ABDECKUNG-NACHZIEHEN'));
  const uhrLauf = (p, uhrSchonZurueck) => p.evaluate(async (schonZurueck) => {
    const aus = {}, c = (x) => Math.round(Number(x || 0) * 100), zu = () => document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
    const P = (id) => PRODUCTS.find((x) => x.id === id), leeren = () => { zu(); state.cart = []; resetDiscount(); state.given = 0; }, dazu = (x) => addConfiguredProduct(saleProductView(x), null);
    const verkaufen = async () => { state.given = 5000; const r = await completeSale('cash', { silent: true }); zu(); return r; };
    const RD = Date; let off = 0; window.Date = class extends RD { constructor(...a) { if (a.length) super(...a); else super(RD.now() + off); } static now() { return RD.now() + off; } };
    const warte = (ms = 25) => new Promise((r) => setTimeout(r, ms));
    const st = () => { const x = closingSnapshot(); return { n: x.tx.length, gV: c(x.voucherSalesCash), sp: (x.donations || []).reduce((a, d) => a + c(d.amount), 0), konf: !!x.uhrKonflikt }; };
    const abd = () => JSON.parse(localStorage.getItem('kc_abschluss_abdeckung_v1') || '{}');
    // alter Abschluss: Verkauf + Gutschein 20 €, dann die Listen gs/gx/sp entfernen (Stand vor r180) und „neu starten“
    leeren(); dazu(P('grot')); await verkaufen(); const alt = KCGutschein.ausstellen(20, 'gutschein'); await warte(); createClosing({}); zu(); await warte();
    const a0 = abd(); Object.keys(a0).forEach((k) => { delete a0[k].gs; delete a0[k].gx; delete a0[k].sp; }); localStorage.setItem('kc_abschluss_abdeckung_v1', JSON.stringify(a0)); kcAbdeckungNachgezogen = false;
    if (schonZurueck) off = -3 * 3600e3;
    aus.start = st(); const a1 = Object.values(abd())[0]; aus.nachgetragen = { gs: a1.gs || null, gx: a1.gx || null, sp: a1.sp || null, alt: String((alt && alt.code) || '') };
    off = -3 * 3600e3; aus.zurueck = st();
    KCGutschein.ausstellen(10, 'gutschein'); leeren(); dazu(P('glasminus')); await pfandAlsSpendeVerbuchen(); zu(); leeren(); dazu(P('grot')); await verkaufen(); await warte();
    aus.neu = st(); const r = createClosing({}); zu(); aus.z = r && r.payload ? { gV: c(r.payload.voucherSalesCash), n: r.payload.transactionCount } : null; await warte();
    off = 0; aus.normal = st();
    const cl = safeArray(CLOSING_KEY); aus.summe = { gV: cl.reduce((x, y) => x + c(y.voucherSalesCash), 0), soll: KCGutschein.alle().filter((g) => !g.training).reduce((x, g) => x + c(g.amount), 0), spenden: donationRecords().reduce((x, d) => x + c(d.amount), 0) };
    window.Date = RD; return aus;
  }, uhrSchonZurueck);
  await H.mitKasse(['pos'], async (p, seite, js) => {
    const r = await uhrLauf(p, false);
    pr('K9 beim ersten Blick mit richtiger Uhr: Listen des alten Abschlusses nachgetragen (alter Gutschein steht drin)', Array.isArray(r.nachgetragen.gs) && Array.isArray(r.nachgetragen.gx) && Array.isArray(r.nachgetragen.sp) && r.nachgetragen.gs.includes(r.nachgetragen.alt) && r.start.gV === 0, JSON.stringify(r.nachgetragen));
    pr('K9 Uhr 3 Stunden zurück: nichts Altes taucht wieder auf', r.zurueck.gV === 0 && r.zurueck.n === 0 && r.zurueck.sp === 0, JSON.stringify(r.zurueck));
    pr('K9 neuer Gutschein 10 € und neue Spende bei zurückgestellter Uhr: stehen im Stand (früher 0)', r.neu.gV === 1000 && r.neu.sp > 0 && r.neu.n >= 1, JSON.stringify(r.neu));
    pr('K9 der Abschluss enthält den Gutscheinverkauf 10 €; danach ist nichts mehr offen', r.z && r.z.gV === 1000 && r.normal.gV === 0 && r.normal.sp === 0 && r.normal.n === 0, JSON.stringify({ z: r.z, n: r.normal }));
    pr('K9 Summe der Abschlüsse = alle verkauften Gutscheine (30 €), nichts doppelt, nichts verloren', r.summe.gV === r.summe.soll && r.summe.soll === 3000, JSON.stringify(r.summe));
    pr('keine Skriptfehler (K9)', js.length === 0, js.slice(0, 2).join(' | '));
  });
  await H.mitKasse(['pos'], async (p, seite, js) => {
    const r = await uhrLauf(p, true);
    pr('K9 Gegenprobe – Uhr steht beim Nachtragen schon vor dem alten Abschluss: es wird nichts nachgetragen (alte Regel bleibt), nichts doppelt', r.nachgetragen.gs === null && r.start.gV === 0 && r.summe.gV <= r.summe.soll && js.length === 0, JSON.stringify({ n: r.nachgetragen, s: r.summe }));
  });
  pr.ende();
})();
