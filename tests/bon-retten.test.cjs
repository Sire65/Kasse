/* r195 – KC-KASSE-BON-RETTEN: Der offene Bon übersteht das Neuladen, ein kassierter kommt nie zurück. Aufruf: node tests/bon-retten.test.cjs */
'use strict';
const H = require('./hilfe-kasse-browser.cjs'); const pr = H.pruefer(4);
pr('Test läuft in der Kassen-Prüfung (CI)', H.lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/bon-retten.test.cjs'));
pr('Rechner lädt den Baustein nicht', !H.lies('rechner/index.html').includes('kc-bon-retten.js'));
const NAME = 'kc_offener_bon_v1';
(async () => {
  await H.mitKasse(['pos', 'schulung/pos'], async (p, seite, js, ctx) => {
    const neu = async () => { await p.reload(); await p.waitForFunction(() => window.KCBonRetten?.status().bereit, null, { timeout: 30000 }); await p.waitForTimeout(300); };
    const lage = () => p.evaluate((n) => ({ e: KCBonRetten.status().ergebnis, namen: state.cart.map((i) => `${i.qty}x${i.id}`).join(','), summe: total(), rabatt: state.discount.percent, gegeben: state.given, bons: readTransactions().length + readTrainingTransactions().length, ablage: !!localStorage.getItem(n) || !!localStorage.getItem(n + '_uebung') }), NAME);
    const fuellen = () => p.evaluate(() => { const a = PRODUCTS.filter((x) => x.active !== false && x.price > 0 && x.category === 'Speisen').slice(0, 2); addConfiguredProduct(a[0], null); addConfiguredProduct(a[0], null); addConfiguredProduct(a[1], null); });
    const kasse = (ms) => p.evaluate(async () => { state.given = total(); return completeSale('cash', { silent: true }); }, ms);
    await fuellen(); await p.evaluate(() => { state.discount = { percent: 10, reason: 'Test', note: '', keys: [] }; state.given = 5; renderCart(); });
    const vor = await lage(); await neu(); const nach = await lage();
    pr(`${seite}: Artikel, Menge, Rabatt und Summe sind nach dem Neuladen wieder da`, vor.namen !== '' && nach.e === 'zurueck' && nach.namen === vor.namen && nach.summe === vor.summe && nach.rabatt === 10, JSON.stringify({ vor, nach }));
    pr(`${seite}: „Gegeben“ wird neu eingegeben`, nach.gegeben === 0);
    pr(`${seite}: Hinweis in der Meldezeile`, await p.evaluate(() => document.body.innerText.includes('ist wieder da')));
    await kasse(); const ab = await lage(); await neu(); const leer = await lage();
    pr(`${seite}: zurückgeholter Bon lässt sich kassieren, danach bleibt der Bon leer`, ab.bons === 1 && !ab.ablage && leer.e === 'nichts' && leer.namen === '' && leer.bons === 1, JSON.stringify({ ab, leer }));
    // Absturz genau nach dem Speichern: Die Ablage steht noch, die Buchung aber auch schon.
    await fuellen();
    await p.evaluate((n) => { const S = window.KCTransactionStore, echt = S.replaceAll; window.KCTransactionStore = { ...S, replaceAll: async (...a) => { const r = await echt.apply(S, a); for (const k of [n, n + '_uebung']) { const v = localStorage.getItem(k); if (v) sessionStorage.setItem('kc_test_' + k, v); } return r; } }; }, NAME);
    await kasse();
    const gemerkt = await p.evaluate((n) => { let z = 0; for (const k of [n, n + '_uebung']) { const v = sessionStorage.getItem('kc_test_' + k); if (v) { localStorage.setItem(k, v); z++; if (!JSON.parse(v).buchung) return 'ohne Kennung'; } } return z; }, NAME);
    await neu(); const kassiert = await lage();
    pr(`${seite}: Absturz nach dem Buchen – der kassierte Bon kommt nicht zurück`, gemerkt === 1 && kassiert.e === 'schon-kassiert' && kassiert.namen === '' && kassiert.bons === 2 && !kassiert.ablage, JSON.stringify({ gemerkt, kassiert }));
    // Absturz vor dem Speichern: Kennung steht, Buchung fehlt -> Bon kommt zurück.
    await fuellen(); await p.evaluate(() => KCBonRetten.buchungBeginnt('nie-gespeichert')); await neu(); const offen = await lage();
    pr(`${seite}: Absturz vor dem Buchen – der Bon ist wieder da`, offen.e === 'zurueck' && offen.namen !== '' && offen.bons === 2, JSON.stringify(offen));
    // Ein Direktbon am offenen Bon vorbei verbraucht ihn nicht.
    const vorbei = await p.evaluate((n) => { const c = state.cart; state.cart = [{ ...c[0], key: 'anders' }]; KCBonRetten.buchungBeginnt('direkt'); state.cart = c; return [n, n + '_uebung'].map((k) => localStorage.getItem(k)).filter(Boolean).some((v) => JSON.parse(v).buchung === 'direkt'); }, NAME);
    pr(`${seite}: Direktbon verbraucht den offenen Bon nicht`, vorbei === false);
    const aendern = (f) => p.evaluate(([n, t]) => { for (const k of [n, n + '_uebung']) { const v = localStorage.getItem(k); if (v) { const b = JSON.parse(v); Object.assign(b, t); localStorage.setItem(k, JSON.stringify(b)); } } }, [NAME, f]);
    await aendern({ zeit: '2020-01-01T10:00:00.000Z' }); await neu(); const alt = await lage();
    pr(`${seite}: Bon von einem anderen Tag kommt nicht zurück`, alt.e === 'veraltet' && alt.namen === '' && !alt.ablage, JSON.stringify(alt));
    await fuellen(); await aendern({ registerId: 'KASSE-99' }); await neu(); const andere = await lage();
    pr(`${seite}: Bon einer anderen Kasse kommt nicht zurück`, andere.e === 'veraltet' && andere.namen === '', JSON.stringify(andere));
    await fuellen(); await p.evaluate(() => { resetDiscount(); state.cart = []; renderCart(); }); await neu(); const verworfen = await lage();
    pr(`${seite}: verworfener Bon kommt nicht zurück`, verworfen.e === 'nichts' && verworfen.namen === '');
    pr(`${seite}: keine Skriptfehler`, !js.length, js.join(' | '));
  });
  pr.ende();
})().catch((e) => { pr('Ablauf ohne Abbruch', false, String(e && e.stack || e).slice(0, 500)); pr.ende(); });
