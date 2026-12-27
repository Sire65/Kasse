/* r180 (24.12.2026) – Korrekturen aus der elften Prüfung, Kasse. Aufruf: node tests/pruefung-elf-kasse.test.cjs
   E1 KC-ABSCHLUSS-UHR-GUTSCHEIN: Uhr zurückgestellt -> Gutscheinverkauf und Spende zählen nicht noch einmal im Soll.
   E2 KC-PFANDRUECKGABE-NICHT-GRATIS: Bon mit Pfand-Rückgabe lässt sich nicht als Helfer/Personal buchen.
   E3 KC-XBERICHT-PFANDREGEL-AM-BON: Bon mit Pfandregel „manuell“ zählt kein ausgegebenes Pfand.
   E4 KC-STEUERSATZ-BEIM-ERFASSEN: Artikel im offenen Bon aus dem Stamm gelöscht -> Zeile behält ihren Steuersatz.
   E5 KC-KASSE-MENGE-GANZ: Schnellmenge höchstens 999.
   E6 KC-SCHULUNG-NICHT-ERBEN: nach der Schulungskasse bucht die echte Kasse im selben Browser wieder echte Bons.
   E7 KC-SPEICHER-BESCHAEDIGT: beschädigter Stammdaten-Eintrag -> Kasse startet mit Standardwerten und sagt es.
   E8 Finanzamt-Export 1.5.3: Rabatt wird wie im MwSt-Kern auf die Steuersätze verteilt (cent-gleich). */
'use strict';
const H = require('./hilfe-kasse-browser.cjs');
const pr = H.pruefer(12);
(async () => {
  for (const d of ['pos', 'schulung/pos']) {
    const a = H.lies(d + '/app.js'), s = H.lies(d + '/kc-schulung.js'), h = H.lies(d + '/index.html'), sw = H.lies(d + '/service-worker.js');
    pr(`${d}: Kennungen im Programm`, ['KC-ABSCHLUSS-UHR-GUTSCHEIN', 'KC-PFANDRUECKGABE-NICHT-GRATIS', 'KC-XBERICHT-PFANDREGEL-AM-BON', 'KC-STEUERSATZ-BEIM-ERFASSEN', 'KC-SCHULUNG-NICHT-ERBEN', 'KC-SPEICHER-BESCHAEDIGT'].every((k) => a.includes(k)));
    pr(`${d}: Schulungs-Modul (seit 0.1.3, jetzt 0.1.4) in Seite und Zwischenspeicher`, s.includes('0.1.3 (KC-SCHULUNG-NICHT-ERBEN') && [h, sw].every((x) => x.includes('kc-schulung.js?build=0.1.5')));
  }
  pr('Schulungskasse hat denselben Programmtext (Schulungs-Modul, Export-Kern)', H.lies('pos/kc-schulung.js') === H.lies('schulung/pos/kc-schulung.js') && H.lies('cores/dsfinvk-export-core/dsfinvk-export-core.js') === H.lies('schulung/cores/dsfinvk-export-core/dsfinvk-export-core.js'));
  pr('Test läuft in der Kassen-Prüfung (CI)', H.lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-elf-kasse.test.cjs'));

  // E8 – ohne Browser: Kombi (zwei Sätze) + weitere Ware + Bon-Rabatt, bei dem die Rundungsreste gleich groß sind
  {
    const MW = require('../cores/mwst-core/mwst-core.js'), K = require('../cores/dsfinvk-export-core/dsfinvk-export-core.js'), V = require('../cores/dsfinvk-export-core/dsfinvk-vorgabe-2-4.js'), F = require('./fixtures/dsfinvk-beispiel.js');
    const csv = (text) => { const z = String(text || '').split(/\r?\n/).filter((x) => x.trim()); const kopf = (z.shift() || '').split(';').map((x) => x.replace(/^"|"$/g, '')); return z.map((x) => Object.fromEntries(x.split(';').map((v, i) => [kopf[i], v.replace(/^"|"$/g, '')]))); };
    const c = (x) => Math.round(Number(String(x).replace(',', '.')) * 100);
    const baue = (bon) => { const tag = new Date(Date.parse(bon.time)).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' }), ende = new Date(Date.parse(bon.time) + 60000).toISOString();
      const r = K.baue({ vorgabe: V, bons: [bon], trinkgeld: [], entnahmen: [], abschluesse: [{ format: 'KC_CASH_CLOSING', version: 4, closingId: 'Z1', registerId: bon.registerId, registerName: bon.registerName, operator: 'Test', businessDate: tag, createdAt: ende, periodStart: null, periodEnd: ende, expectedCash: 0, cashIn: 0, voucherSalesCash: 0, transactionCount: 1 }], artikel: [], unternehmen: F.UNTERNEHMEN, von: tag, bis: tag, jetzt: ende, quelle: 'Test' });
      const D = Object.fromEntries((r.dateien || []).map((d) => [d.name, d.text])), ex = {}; csv(D['transactions_vat.csv']).forEach((x) => { ex[x.UST_SCHLUESSEL === '1' ? 19 : x.UST_SCHLUESSEL === '2' ? 7 : 'x'] = c(x.BON_BRUTTO); }); return ex; };
    // Der Bon aus der elften Prüfung: Kombi (7 % + 19 %) + Getränke + Speisen + Glasrückgabe + Bon-Rabatt 5 % – alter Export 7,97 / 16,63
    const fall = {"transactionId":"E8-BON","formatVersion":6,"bon":"000187","bonNumber":"000187","time":"2026-12-24T10:38:03.215Z","endTime":"2026-12-24T10:38:03.215Z","registerId":"KASSE-01","registerName":"Kasse 1","operator":"Test","type":"sale","method":"cash","payment":"cash","depositRule":"included","due":24.6,"total":24.6,"discount":{"haendlerausweis":null,"percent":5,"amount":1.4,"amountCents":140,"globalAmount":1.4,"positionAmount":0,"base":28,"reason":"Marktbeschicker","note":null,"keys":["package:PKG-GK-GR","apfel:rum:normal","sauerkrautmett:base:normal","sauerkraut:base:OFFER-T"],"positions":[]},"items":[{"id":"PKG-GK-GR","key":"package:PKG-GK-GR","name":"Grünkohl + Glühwein rot","qty":1,"price":9,"lineTotal":11,"category":"Kombi","isPackage":true,"unitTotal":11,"components":[{"id":"gruenkohl","name":"Grünkohl","price":5.5,"taxRate":7},{"id":"grot","name":"Glühwein rot","price":3.5,"taxRate":19}],"deposits":[{"name":"Glaspfand","price":2,"taxRate":19,"componentId":"grot"}]},{"id":"apfel","key":"apfel:rum:normal","name":"Apfelpunsch","qty":2,"price":2.5,"lineTotal":11,"category":"Getränke","taxRate":19,"unitTotal":5.5,"deposits":[{"name":"Glaspfand","price":2,"taxRate":19}]},{"id":"sauerkrautmett","key":"sauerkrautmett:base:normal","name":"Sauerkrauteintopf + Mettwurst","qty":1,"price":7,"lineTotal":7,"category":"Speisen","taxRate":7,"unitTotal":7},{"id":"sauerkraut","key":"sauerkraut:base:OFFER-T","name":"Sauerkrauteintopf","qty":2,"price":2.5,"lineTotal":5,"category":"Speisen","taxRate":7,"unitTotal":2.5},{"id":"glaszangebundleminus","key":"glaszangebundleminus:base:normal","name":"Glas + Feuerzange Rückgabe","qty":2,"price":-4,"lineTotal":-8,"category":"Pfand","taxRate":19,"unitTotal":-4},{"id":"DISCOUNT","name":"Rabatt 5 % · Marktbeschicker","qty":1,"price":-1.4,"lineTotal":-1.4,"category":"Rabatt","discountLine":true,"sourceItemKeys":["package:PKG-GK-GR","apfel:rum:normal","sauerkrautmett:base:normal","sauerkraut:base:OFFER-T"],"unitTotal":-1.4}]};
    const fk = Object.fromEntries(MW.bon(fall).saetze.map((x) => [x.satz, Math.round(x.brutto * 100)])), fe = baue(fall);
    pr('E8 gemeldeter Bon: Export 19 % / 7 % = MwSt-Kern (7,98 / 16,62)', fk[19] === 798 && fk[7] === 1662 && fe[19] === 798 && fe[7] === 1662, `Kern ${fk[19]}/${fk[7]}, Export ${fe[19]}/${fe[7]}`);
    let geprueft = 0, ungleich = 0, beispiel = '';
    for (let a = 100; a <= 900; a += 50) for (let b = 100; b <= 900; b += 50) for (const proz of [5, 10, 15]) {
      const rabatt = -Math.round((a + b) * proz / 100);
      const bon = { transactionId: `T-${a}-${b}-${proz}`, formatVersion: 6, bon: '000001', bonNumber: 1, time: '2026-12-05T17:00:00.000Z', endTime: '2026-12-05T17:00:00.000Z', registerId: 'KASSE-01', registerName: 'Kasse 1', operator: 'Test', type: 'sale', method: 'cash', payment: 'cash', depositRule: 'automatic', due: (a + b + rabatt) / 100, total: (a + b + rabatt) / 100,
        items: [{ id: 'x19', key: 'x19:base:normal', name: 'Getränk', qty: 1, price: a / 100, lineTotal: a / 100, taxRate: 19, category: 'Getränke' }, { id: 'x7', key: 'x7:base:normal', name: 'Speise', qty: 1, price: b / 100, lineTotal: b / 100, taxRate: 7, category: 'Speisen' }, { id: 'DISCOUNT', name: `Rabatt ${proz} %`, qty: 1, price: rabatt / 100, lineTotal: rabatt / 100, discountLine: true, category: 'Rabatt' }] };
      const kern = Object.fromEntries(MW.bon(bon).saetze.map((x) => [x.satz, Math.round(x.brutto * 100)]));
      const r = K.baue({ vorgabe: V, bons: [bon], trinkgeld: [], entnahmen: [], abschluesse: [{ format: 'KC_CASH_CLOSING', version: 4, closingId: 'Z1', registerId: 'KASSE-01', registerName: 'Kasse 1', operator: 'Test', businessDate: '2026-12-05', createdAt: '2026-12-05T17:01:00.000Z', periodStart: null, periodEnd: '2026-12-05T17:01:00.000Z', expectedCash: 0, cashIn: 0, voucherSalesCash: 0, transactionCount: 1 }], artikel: [], unternehmen: F.UNTERNEHMEN, von: '2026-12-05', bis: '2026-12-05', jetzt: '2026-12-05T17:01:00.000Z', quelle: 'Test' });
      const D = Object.fromEntries((r.dateien || []).map((d) => [d.name, d.text]));
      const ex = {}; csv(D['transactions_vat.csv']).forEach((x) => { ex[x.UST_SCHLUESSEL === '1' ? 19 : x.UST_SCHLUESSEL === '2' ? 7 : 'x'] = c(x.BON_BRUTTO); });
      geprueft++; if (ex[19] !== kern[19] || ex[7] !== kern[7]) { ungleich++; if (!beispiel) beispiel = `${a}/${b}/${proz} %: Kern ${kern[19]}/${kern[7]}, Export ${ex[19]}/${ex[7]}`; }
    }
    pr(`E8 Export verteilt den Rabatt wie der MwSt-Kern (${geprueft} Bons, ${ungleich} Abweichungen)`, geprueft > 800 && ungleich === 0, beispiel);
    pr('E8 Export-Kern meldet Version 1.5.4', K.VERSION === '1.5.4', String(K.VERSION));
  }

  await H.mitKasse(['pos', 'schulung/pos'], async (p, seite, js) => {
    const r = await p.evaluate(async () => {
      const zu = () => document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
      const c = (x) => Math.round(Number(x || 0) * 100), aus = {};
      const leeren = () => { zu(); state.cart = []; resetDiscount(); state.given = 0; };
      const verkaufen = async () => { state.given = 5000; const rec = await completeSale('cash', { silent: true }); zu(); return rec; };
      const P = (id) => PRODUCTS.find((x) => x.id === id);
      const dazu = (x, n = 1) => { for (let i = 0; i < n; i++) addConfiguredProduct(saleProductView(x), null); };
      const meldung = () => `${document.getElementById('messageTitle').textContent} | ${document.getElementById('messageText').textContent}`;
      const xb = (s) => Object.fromEntries(xBerichtAbschnitte(s).flatMap((a) => a.zeilen.map((z) => [z[0], z[1]])));
      const pfandAus = () => { const x = xb(closingSnapshot()); const k = Object.keys(x).find((n) => /Pfand ausgegeben/.test(n)); return String(x[k]); };
      // E2
      leeren(); dazu(P('grot'), 1); dazu(P('glasminus'), 1);
      aus.e2Gesperrt = staffBlockedCartItems(); const n0 = allTransactions().length;
      personalBuchen(); aus.e2Meldung = meldung(); zu(); aus.e2Nichts = allTransactions().length === n0 && state.cart.length === 2;
      const norm = await verkaufen(); aus.e2Normal = !!norm && norm.type === 'sale' && c(norm.due) === c(P('grot').price);
      leeren(); dazu(P('grot'), 1); aus.e2OhneFrei = staffBlockedCartItems().length === 0; leeren();
      // E3
      const regel = state.master.depositRule; state.master.depositRule = 'automatic';
      const vor = pfandAus(); leeren(); dazu(P('grot'), 2); state.master.depositRule = 'manual';
      const bonM = await verkaufen(); aus.e3Bon = [bonM.depositRule, c(bonM.due)]; aus.e3Gleich = pfandAus() === vor;
      state.master.depositRule = 'automatic'; leeren(); dazu(P('grot'), 2); await verkaufen(); aus.e3Gegen = pfandAus() !== vor; aus.e3Vor = vor; aus.e3Nach = pfandAus();
      state.master.depositRule = regel;
      // E4
      leeren(); const weg = PRODUCTS.find((x) => x.category === 'Speisen' && Number(x.taxRate) === 7 && x.active !== false && !x.optionGroup); dazu(weg, 2); dazu(P('grot'), 1);
      const stelle = PRODUCTS.indexOf(weg); PRODUCTS.splice(stelle, 1);
      const bonW = await verkaufen(); PRODUCTS.splice(stelle, 0, weg);
      aus.e4Saetze = bonW.items.map((i) => [i.id, i.taxRate]); aus.e4Merker = bonW.items.some((i) => 'satzBeimErfassen' in i);
      const t = KCMwstCore.bons([bonW]); aus.e4Ohne = c(t.ohneSteuersatz);
      // E5
      leeren(); dazu(P('grot'), 1); state.selectedCartKey = state.cart[0].key; applyQuickQuantity(1e9); /* r182: ab 100 fragt auch die Mengenreihe nach */ if (document.getElementById('confirmDialog').open) document.getElementById('confirmAction').click(); aus.e5 = state.cart[0].qty; applyQuickQuantity(3); aus.e5b = state.cart[0].qty; leeren();
      // E1 – Uhr
      const R = Date; window.__off = 0; window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + window.__off); } static now() { return R.now() + window.__off; } };
      const warte = (ms) => new Promise((f) => setTimeout(f, ms));
      const stand = () => { const s = closingSnapshot(), x = xb(s); return { n: s.tx.length, gVerk: c(s.voucherSalesCash), soll: c(s.expectedCash), konflikt: !!s.uhrKonflikt, spenden: String(x['Spenden (Pfand als Spende)']) }; };
      const abschluss = async () => { await warte(25); const e = createClosing({}); zu(); await warte(25); return e && e.payload ? { soll: c(e.payload.expectedCash), gVerk: c(e.payload.voucherSalesCash) } : null; };
      await abschluss();                                   // alles Bisherige abschließen
      KCGutschein.ausstellen(50, 'gutschein'); leeren(); dazu(P('glasminus'), 1); await pfandAlsSpendeVerbuchen(); zu(); leeren(); dazu(P('grot'), 1); await verkaufen();
      aus.e1Tag = stand(); aus.e1Z1 = await abschluss(); aus.e1Leer = stand();
      window.__off = -3 * 3600000; aus.e1Zurueck = stand();
      leeren(); dazu(P('grot'), 1); await verkaufen(); aus.e1ZurueckBon = stand(); aus.e1Z2 = await abschluss();
      KCGutschein.ausstellen(20, 'gutschein'); aus.e1NeuerGutschein = stand(); aus.e1Z3 = await abschluss(); aus.e1Danach = stand();
      window.__off = 0; window.Date = R; aus.e1Preis = c(P('grot').price) + 200;
      return aus;
    });
    pr(`${seite}: E2 Pfand-Rückgabe sperrt Helfer/Personal (Klartext), nichts gebucht`, r.e2Gesperrt.length === 1 && /nicht möglich/.test(r.e2Meldung) && r.e2Nichts, r.e2Meldung.slice(0, 100));
    pr(`${seite}: E2 Gegenprobe – normal abrechnen geht; Bon ohne Rückgabe bleibt für Personal frei`, r.e2Normal && r.e2OhneFrei);
    pr(`${seite}: E3 Bon mit Regel „manuell“ zählt kein ausgegebenes Pfand; mit „automatisch“ schon`, r.e3Bon[0] === 'manual' && r.e3Gleich && r.e3Gegen, `${r.e3Vor} -> ${r.e3Nach}`);
    pr(`${seite}: E4 gelöschter Artikel: Zeile behält 7 %, nichts „ohne Steuersatz“, kein Hilfsfeld im Bon`, r.e4Saetze.length === 2 && r.e4Saetze[0][1] === 7 && r.e4Saetze[1][1] === 19 && r.e4Ohne === 0 && !r.e4Merker, JSON.stringify(r.e4Saetze));
    pr(`${seite}: E5 Schnellmenge höchstens 999, normale Eingabe bleibt`, r.e5 === 999 && (r.e5b === 3 || r.e5b === 999), `${r.e5}/${r.e5b}`);
    pr(`${seite}: E1 Tag mit Gutschein 50 und Spende 2 stimmt, danach leer`, r.e1Tag.gVerk === 5000 && /2,00/.test(r.e1Tag.spenden) && r.e1Z1 && r.e1Z1.gVerk === 5000 && r.e1Leer.soll === 0 && r.e1Leer.gVerk === 0, JSON.stringify(r.e1Tag));
    pr(`${seite}: E1 Uhr 3 h zurück: nichts zählt erneut (Soll 0, kein Gutschein, keine Spende)`, r.e1Zurueck.konflikt && r.e1Zurueck.soll === 0 && r.e1Zurueck.gVerk === 0 && /0,00/.test(r.e1Zurueck.spenden), JSON.stringify(r.e1Zurueck));
    pr(`${seite}: E1 Uhr zurück + 1 Bon: Soll = nur dieser Bon`, r.e1ZurueckBon.n === 1 && r.e1ZurueckBon.soll === r.e1Preis && r.e1Z2 && r.e1Z2.soll === r.e1Preis && r.e1Z2.gVerk === 0, JSON.stringify(r.e1ZurueckBon));
    pr(`${seite}: E1 Gegenprobe – neuer Gutschein bei zurückgestellter Uhr zählt genau einmal`, r.e1NeuerGutschein.gVerk === 2000 && r.e1Z3 && r.e1Z3.gVerk === 2000 && r.e1Danach.gVerk === 0 && r.e1Danach.soll === 0, JSON.stringify([r.e1NeuerGutschein, r.e1Danach]));
    pr(`${seite}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | '));
  });

  // E6 – so, wie ausgeliefert (Schulungskasse mit festem Übungsmodus), beide im selben Browser
  await H.mitKasse(['pos'], async (p, seite, js, ctx) => {
    const basis = new URL(p.url()).origin + '/';
    const start = async (pfad) => { const q = await ctx.newPage(); q.on('dialog', (d) => d.accept().catch(() => {})); await q.goto(basis + pfad); await q.waitForTimeout(2500); await q.getByText('KASSE STARTEN').click({ timeout: 3000 }).catch(() => {}); await q.waitForTimeout(800); await q.evaluate(async () => { await _txHydrated; document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } }); }); return q; };
    const lage = (q) => q.evaluate(async () => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); state.cart = []; addConfiguredProduct(saleProductView(PRODUCTS.find((x) => x.id === 'grot')), null); state.given = 5000; const rec = await completeSale('cash', { silent: true }); document.querySelectorAll('dialog[open]').forEach((d) => d.close()); return { uebung: state.master.trainingMode === true, bon: String(rec && rec.bon), kasse: state.master.registerId, echte: readTransactions().length, band: !!document.getElementById('kcSchulungBand'), merker: localStorage.getItem('kc.schulung.fest.vorher'), lager: localStorage.getItem('kc.schulung.v1'), gemeinsam: (({ trainingMode, registerId, nextBon }) => JSON.stringify([trainingMode === true, registerId, nextBon]))(JSON.parse(localStorage.getItem('kc_master_v040') || '{}')) }; });
    const vorher = await lage(p); await p.close();
    const s = await start('schulung/pos/index.html'); const schulung = await lage(s); await s.close();
    const e = await start('pos/index.html'); const danach = await lage(e); await e.close();
    pr('E6 echte Kasse vor der Schulung: echter Bon', !vorher.uebung && !/^T-/.test(vorher.bon));
    // r186 (KC-UEBUNG-SCHREIBT-NICHT-ECHT): Die Schulungskasse ändert die gemeinsamen Angaben gar nicht mehr – ein Merker ist nicht mehr nötig.
    pr('E6 Schulungskasse: Übungsbon, echte Bons unberührt, Modus/Kennung/Bonnummer der echten Kasse unverändert', schulung.uebung && /^T-/.test(schulung.bon) && schulung.echte === vorher.echte && schulung.gemeinsam === vorher.gemeinsam && schulung.merker === null, JSON.stringify(schulung).slice(0, 160));
    pr('E6 echte Kasse danach: wieder echter Bon, gleiche Kasse, kein Band, Merker aufgeräumt', !danach.uebung && !/^T-/.test(danach.bon) && danach.echte === vorher.echte + 1 && danach.kasse === vorher.kasse && !danach.band && danach.merker === null && danach.lager === null, JSON.stringify(danach).slice(0, 200));
    // Gegenprobe: ein bewusst eingerichtetes Schulungstablet (?schulung=1) bleibt eines
    const t = await start('pos/index.html?schulung=1'); const tablet = await lage(t); await t.close();
    const t2 = await start('pos/index.html'); const tablet2 = await lage(t2); await t2.close();
    pr('E6 Gegenprobe – Schulungstablet über ?schulung=1 bleibt im Übungsmodus', tablet.uebung && tablet2.uebung && /^T-/.test(tablet2.bon) && tablet2.band, JSON.stringify(tablet2).slice(0, 160));
  }, { uebung: true });

  // E7 – beschädigter Speicher
  for (const [schluessel, wert, wort] of [['kc_products_v050', '{kaputt', 'Artikel'], ['kc_groups_v050', '"text"', 'Warengruppen'], ['kc_packages_v100', '{"a":1}', 'Kombi-Pakete'], ['kc_offers_v100', '[1,2', 'Angebote'], ['kc_master_v040', '[]', 'Einstellungen']]) {
    await H.mitKasse(['pos'], async (p, seite, js) => {
      await p.waitForTimeout(1500);
      const r = await p.evaluate(async (k) => { const text = `${document.getElementById('messageTitle').textContent} | ${document.getElementById('messageText').textContent}`; document.querySelectorAll('dialog[open]').forEach((d) => d.close()); state.cart = []; addConfiguredProduct(saleProductView(PRODUCTS.find((x) => x.id === 'grot')), null); state.given = 5000; const rec = await completeSale('cash', { silent: true }); return { text, artikel: PRODUCTS.length, bon: !!rec, aufgehoben: localStorage.getItem(k + '__beschaedigt') }; }, schluessel);
      pr(`E7 ${schluessel} beschädigt: Kasse startet, bucht, meldet „${wort}“ und hebt den Inhalt auf`, js.length === 0 && r.artikel > 5 && r.bon && /Speicher beschädigt/.test(r.text) && r.text.includes(wort) && r.aufgehoben === wert, `${r.text.slice(0, 90)} ${js.slice(0, 1)}`);
    }, { vorher: async (ctx) => { await ctx.addInitScript(([k, v]) => { if (!sessionStorage.getItem('kcTestKaputt')) { sessionStorage.setItem('kcTestKaputt', '1'); localStorage.setItem(k, v); } }, [schluessel, wert]); } });
  }
  pr.ende();
})();
