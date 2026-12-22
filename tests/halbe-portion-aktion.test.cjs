/* KC-KASSE-HALB-AKTION (r164, 22.12.2026) – N1 aus PRUEFUNG_FUENF.md. Aufruf: node tests/halbe-portion-aktion.test.cjs
   Keine halbe Portion, solange für den Artikel Happy Hour oder ein Aktionspreis gilt: Knopf gesperrt, Antippen nennt den Grund,
   Preis bleibt der Aktionspreis. Vorher ersetzte der feste ½-Preis den Aktionspreis. Ohne Aktion unverändert. */
'use strict';
const H = require('./hilfe-kasse-browser.cjs'), { lies } = H, pr = H.pruefer();
(async () => {
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/halbe-portion-aktion.test.cjs'));
  await H.mitKasse(['pos', 'schulung/pos'], async (p, seite, js) => {
    const r = await p.evaluate(async () => {
      const o = {}, warte = (ms) => new Promise((x) => setTimeout(x, ms));
      const A = PRODUCTS.find((x) => x.id === 'gruenkohlmett'), B = PRODUCTS.find((x) => x.id === 'gruenkohl');
      [A, B].forEach((x) => { x.halfAllowed = true; x.halfPrice = 4; });
      state.operatorConfirmedForSale = true;
      const meldungen = []; const alt = window.setSystemHint; window.setSystemHint = (t, ...r2) => { meldungen.push(String(t)); return alt(t, ...r2); };
      const aktion = (typ, preis) => { OFFERS = typ ? [sanitizeOffer({ id: 'T1', name: typ === 'happyhour' ? 'Happy Hour' : 'Kohltag', type: typ, active: true, productIds: ['gruenkohlmett'], priceMode: 'fixed', priceValue: preis, startTime: '00:00', endTime: '23:59', weekdays: [0, 1, 2, 3, 4, 5, 6] })] : []; OFFER_OVERRIDES = typ ? { T1: { activeUntil: new Date(Date.now() + 3600000).toISOString() } } : {}; refreshOfferRuntime(true); };
      const legen = (x) => addConfiguredProduct(saleProductView(x), null);
      const knopf = (i = 0) => document.querySelectorAll('.cart-row')[i]?.querySelector('[data-a="half"]');
      const zeilen = () => state.cart.map((x) => [x.id, x.qty, x.portionFactor, x.price]);
      const pruefe = async (typ, preis) => {
        state.cart = []; aktion(typ, preis); legen(A); meldungen.length = 0; const k = knopf(), e = { sperre: k?.getAttribute('aria-disabled') === 'true' && k.classList.contains('gesperrt'), titel: k?.title };
        k?.click(); await warte(50); e.meldung = meldungen.join(' | '); e.zeilen = zeilen();
        toggleSelectedHalfPortion(); e.direkt = zeilen(); return e;
      };
      o.hh = await pruefe('happyhour', 3); o.angebot = await pruefe('offer', 5);
      // anderer Artikel ohne Aktion bleibt teilbar
      state.cart = []; legen(B); o.andererFrei = !knopf().hasAttribute('aria-disabled'); knopf().click(); await warte(50); o.anderer = zeilen();
      // Zeile zum Normalpreis, dann beginnt die Happy Hour: Sperre zieht nach
      state.cart = []; aktion(null); legen(A); o.vorherFrei = !knopf().hasAttribute('aria-disabled'); aktion('happyhour', 3); o.nachher = knopf().getAttribute('aria-disabled'); knopf().click(); await warte(50); o.nachherZeilen = zeilen();
      // ½ vor der Happy Hour gebucht: bleibt, lässt sich auflösen
      state.cart = []; aktion(null); legen(A); knopf().click(); await warte(50); o.halb = zeilen(); aktion('happyhour', 3); o.halbKnopf = knopf().hasAttribute('aria-disabled'); knopf().click(); await warte(50); o.aufgeloest = zeilen();
      // Aktion vorbei, Zeile trägt noch den Aktionspreis: weiter gesperrt; ohne Aktion neu gelegt: frei
      state.cart = []; aktion('happyhour', 3); legen(A); aktion(null); o.restSperre = knopf().getAttribute('aria-disabled');
      state.cart = []; legen(A); knopf().click(); await warte(50); o.ohne = zeilen();
      state.cart = []; renderCart(); return o;
    });
    const j = JSON.stringify;
    pr('Happy Hour: Knopf gesperrt mit Hinweis', r.hh.sperre && /Happy Hour gibt es keine halbe Portion/.test(r.hh.titel), r.hh.titel);
    pr('Happy Hour: Antippen nennt den Grund, Preis bleibt 3,00', /Happy Hour gibt es keine halbe Portion/.test(r.hh.meldung) && j(r.hh.zeilen) === '[["gruenkohlmett",1,1,3]]' && j(r.hh.direkt) === j(r.hh.zeilen), j(r.hh.zeilen));
    pr('Aktionspreis: Knopf gesperrt, Grund nennt die Aktion, Preis bleibt 5,00', r.angebot.sperre && /Kohltag/.test(r.angebot.meldung) && j(r.angebot.direkt) === '[["gruenkohlmett",1,1,5]]', r.angebot.meldung);
    pr('Artikel ohne Aktion bleibt teilbar', r.andererFrei && j(r.anderer) === '[["gruenkohl",1,0.5,4]]', j(r.anderer));
    pr('Beginnt die Happy Hour bei offenem Bon, wird der Knopf gesperrt', r.vorherFrei && r.nachher === 'true' && j(r.nachherZeilen) === '[["gruenkohlmett",1,1,7]]', j(r.nachherZeilen));
    pr('Vorhandene ½-Zeile bleibt und lässt sich auflösen', j(r.halb) === '[["gruenkohlmett",1,0.5,4]]' && r.halbKnopf === false && j(r.aufgeloest) === '[["gruenkohlmett",1,1,7]]', j(r.aufgeloest));
    pr('Zeile mit Aktionspreis bleibt auch nach Aktionsende gesperrt', r.restSperre === 'true');
    pr('Ohne Aktion unverändert: ½ zu 4,00', j(r.ohne) === '[["gruenkohlmett",1,0.5,4]]', j(r.ohne));
    pr('keine Skriptfehler', js.length === 0, js.slice(0, 2).join(' | '));
  });
  pr.ende();
})().catch((e) => { console.log('FEHLER  Abbruch: ' + e.message); process.exit(1); });
