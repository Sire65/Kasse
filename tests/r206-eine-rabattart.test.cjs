/* r206 KC-KASSE-EINE-RABATTART (Betreiber 31.12.2026: "keine doppelte Rabattierung", "Es sollte nur eine Variante möglich sein"):
   Ein Bon hat entweder Positionsrabatt oder Gesamtrabatt. Die andere Art ist grau, ein Tipp fragt nach (Behalten / Wechseln).
   Geprüft auf allen Wegen: Zeile, RABATT, SONDER, Zahlenblock, Händler-Ausweis, geparkte Bons. Kasse und Schulung. */
'use strict';
const H = require('./hilfe-kasse-browser.cjs');
const pr = H.pruefer(6);
(async () => {
  await H.mitKasse(['pos', 'schulung/pos'], async (p, seite, js) => {
    p.setDefaultTimeout(4000);
    const t = (name, b, z) => pr(`${seite}: ${name}`, b, z);
    await p.evaluate(() => {
      window.T = {
        zu: () => document.querySelectorAll('dialog[open]').forEach((d) => d.close()),
        neu: (preis = 5) => { T.zu(); state.cart = []; resetDiscount(); productsForSale().filter((x) => x.price > 0 && !x.isPackage && !(x.deposits || []).length).slice(0, 2).forEach((x) => addConfiguredProduct(x, null)); state.cart.forEach((i) => { i.price = preis; i.deposits = []; }); renderCart(); window.KCMengenfenster?.zu(); },
        pos: (n, i = 0) => { openPositionDiscount(i); if (!el('discountDialog').open) return; discountDraftPercent = n; discountDraftReason = 'Test'; renderDiscountDraft(); el('applyDiscountBtn').click(); },
        kachel: (g) => { document.getElementById('staffBtn').click(); document.querySelector(`#sonderDialog [data-sonder-rabatt="${g}"]`).click(); },
        lage: () => ({ zahlen: total(), pos: state.cart.map((i) => Number(i.positionDiscount?.percent || 0)).join('/'), gesamt: Number(state.discount.percent || 0), ausweis: !!state.discount.haendlerausweis,
          frage: el('confirmDialog').open, text: el('confirmText').textContent, ja: el('confirmAction').textContent, nein: el('confirmDialog').querySelector('button[value=cancel]').textContent,
          posGrau: [...document.querySelectorAll('[data-pos-discount]')].filter((b) => b.classList.contains('gesperrt') && b.getAttribute('aria-disabled') === 'true' && !b.disabled).length,
          rabattDialog: el('discountDialog').open, sonder: el('sonderDialog').open, meldung: el('messageDialog').open ? el('messageDialog').textContent : '', anzeige: el('discountDisplay').textContent })
      };
    });
    const l = () => p.evaluate(() => T.lage());
    const ja = async () => { await p.click('#confirmAction'); await p.waitForTimeout(80); };
    const nein = async () => { await p.click('#confirmDialog button[value=cancel]'); await p.waitForTimeout(80); };

    // Erst Gesamtrabatt, dann Positionsrabatt
    await p.evaluate(() => { T.neu(); T.kachel('Marktbeschicker'); }); let r = await l();
    t('Gesamtrabatt 20 % auf 10,00 → 8,00, Positionsrabatt-Tasten grau', r.zahlen === 8 && r.gesamt === 20 && r.posGrau === 2, JSON.stringify(r));
    await p.click('[data-pos-discount="0"]', { force: true }); r = await l();
    t('Tipp auf die graue Taste fragt nach, ändert noch nichts', r.frage && r.nein === 'Behalten' && r.ja === 'Zum Positionsrabatt wechseln' && /schon Gesamtrabatt \(20 %\)/.test(r.text) && r.zahlen === 8 && !r.rabattDialog, r.text);
    await nein(); r = await l();
    t('Behalten: alles bleibt', !r.frage && !r.rabattDialog && r.zahlen === 8 && r.gesamt === 20);
    await p.click('[data-pos-discount="0"]', { force: true }); await ja(); r = await l();
    t('Wechseln: Gesamtrabatt weg, Positionsrabatt-Fenster offen', r.gesamt === 0 && r.zahlen === 10 && r.rabattDialog && r.posGrau === 0);
    await p.evaluate(() => { discountDraftPercent = 20; discountDraftReason = 'Test'; renderDiscountDraft(); el('applyDiscountBtn').click(); T.pos(40, 1); }); r = await l();
    t('mehrere Positionsrabatte im selben Bon gehen (20 % und 40 %) → 7,00', r.pos === '20/40' && r.zahlen === 7 && !r.frage, JSON.stringify(r));
    t('Anzeige nennt bei Positionsrabatt keine „0 %“', !/0 %/.test(r.anzeige) && /3,00/.test(r.anzeige), r.anzeige);

    // Erst Positionsrabatt, dann Gesamtrabatt
    await p.click('#discountBtn', { force: true }); r = await l();
    t('RABATT fragt nach', r.frage && /schon Positionsrabatt .*und 1 weitere/.test(r.text) && r.ja === 'Zum Gesamtrabatt wechseln' && !r.sonder, r.text);
    await nein();
    await p.evaluate(() => document.getElementById('staffBtn').click());
    const s = await p.evaluate(() => ({ grau: [...document.querySelectorAll('#sonderRabattKnoepfe button')].every((b) => b.getAttribute('aria-disabled') === 'true' && getComputedStyle(b).backgroundColor === 'rgb(229, 231, 235)'), hinweis: el('sonderRabattHinweis').hidden ? '' : el('sonderRabattHinweis').textContent, gratis: !el('sonderGratis').disabled }));
    t('SONDER: Rabatt-Tasten grau mit Grund, GRATIS bleibt frei', s.grau && /Es geht nur eine Rabattart/.test(s.hinweis) && s.gratis, JSON.stringify(s));
    await p.click('#sonderDialog [data-sonder-rabatt="Marktbeschicker"]', { force: true }); r = await l();
    t('SONDER: Tipp fragt nach, ändert noch nichts', r.frage && r.pos === '20/40' && r.zahlen === 7);
    await ja(); r = await l();
    t('Wechseln: Positionsrabatte weg, 20 % Gesamtrabatt gesetzt → 8,00', r.pos === '0/0' && r.gesamt === 20 && r.zahlen === 8 && r.posGrau === 2, JSON.stringify(r));
    await p.evaluate(() => { T.neu(); T.pos(20); document.getElementById('staffBtn').click(); document.getElementById('sonderAndererRabatt').click(); }); await p.waitForTimeout(150); r = await l();
    t('ANDERER RABATT fragt nach', r.frage && !r.rabattDialog); await ja(); r = await l();
    t('… und öffnet nach dem Wechseln das Rabattfenster', r.rabattDialog && r.pos === '0/0' && r.zahlen === 10);

    // Rabatt entfernt oder Artikel storniert: beides wieder frei
    await p.evaluate(() => { T.neu(); T.pos(20); state.cart.splice(0, 1); renderCart(); T.kachel('Marktbeschicker'); }); r = await l();
    t('rabattierter Artikel storniert: Gesamtrabatt wieder frei', !r.frage && r.gesamt === 20);
    await p.evaluate(() => { el('clearDiscountBtn').onclick(); }); r = await l();
    t('Gesamtrabatt entfernt: Positionsrabatt wieder frei', r.gesamt === 0 && r.posGrau === 0);

    // Zahlenblock
    await p.evaluate(() => { T.neu(); T.kachel('Marktbeschicker'); state.selectedCartKey = state.cart[0].key; });
    const block = (n) => p.evaluate((n) => { state.keypadMode = 'discount'; state.keypadBuffer = String(n); applyKeypadValue(); }, n);
    const weg = await p.evaluate(() => typeof applyKeypadValue);
    if (/function/.test(weg)) { await block(10); r = await l(); t('Zahlenblock fragt nach', r.frage && r.gesamt === 20 && r.pos === '0/0'); await ja(); r = await l(); t('Zahlenblock: nach dem Wechseln 10 % auf der Zeile', r.pos === '10/0' && r.gesamt === 0 && r.zahlen === 9.6, JSON.stringify(r)); }
    else t('Zahlenblock-Funktion gefunden', false, weg);

    // Rabatt ohne Wirkung (Aufrunden auf 20 Cent)
    await p.evaluate(() => { T.neu(1); T.pos(10); }); r = await l();
    t('10 % auf 1,00: Meldung, Artikel nicht als rabattiert markiert', /ergibt hier keinen Nachlass/.test(r.meldung) && r.pos === '0/0' && r.zahlen === 2, JSON.stringify(r));
    await p.evaluate(() => { T.neu(0.8); state.cart.pop(); renderCart(); T.kachel('Stammgast'); }); r = await l();
    t('Gesamtrabatt ohne Wirkung: Meldung, kein Rabatt gesetzt', /ergibt hier keinen Nachlass/.test(r.meldung) && r.gesamt === 0 && r.posGrau === 0, JSON.stringify(r));

    // Händler-Ausweis zählt als Gesamtrabatt
    const code = await p.evaluate(() => { const echt = window.KCHaendlerausweis; window.KCHaendlerausweis = { ...echt, pruefen: () => ({ ok: true, percent: 10, jahr: 2026, nr: '007', code: 'TEST', muster: false }) }; T.neu(); state.cart.forEach((i) => { i.category = 'Speisen'; }); T.pos(20); haendlerScan('x'); return true; });
    r = await l();
    t('Ausweis bei Positionsrabatt fragt nach', code && r.frage && r.ja === 'Zum Händlerrabatt wechseln' && !r.ausweis && r.pos === '20/0', r.ja);
    await ja(); r = await l();
    t('Wechseln: Händlerrabatt 10 % → 9,00', r.ausweis && r.pos === '0/0' && r.zahlen === 9, JSON.stringify(r));
    await p.click('[data-pos-discount="0"]', { force: true }); r = await l();
    t('Positionsrabatt bei Händler-Ausweis fragt nach und nennt ihn', r.frage && /Händler-Ausweis Nr. 007/.test(r.text) && r.ausweis, r.text); await nein();

    // Geparkter Bon mit Gesamtrabatt an einen Bon mit Positionsrabatt anhängen
    const park = await p.evaluate(() => { T.neu(); T.kachel('Marktbeschicker'); T.zu(); return typeof window.KCAufbau?.parken; });
    if (park === 'function') {
      await p.evaluate(() => { KCAufbau.parken(); T.neu(); T.pos(40); KCAufbau.holen(KCAufbau.geparkte()[0].id, true); }); r = await l();
      t('geparkter Bon angehängt: nur Positionsrabatt bleibt, nichts doppelt → 18,00', r.gesamt === 0 && /^40/.test(r.pos) && r.zahlen === 18, JSON.stringify(r));
    } else t('Park-Funktion gefunden', false, await p.evaluate(() => Object.keys(window.KCAufbau || {}).join()));

    // Andere Rückfragen behalten ihre Beschriftung
    await p.evaluate(() => { T.zu(); askConfirm('X', 'Y', () => {}); }); r = await l();
    t('andere Rückfragen heißen weiter Abbrechen / Bestätigen', r.ja === 'Bestätigen' && r.nein === 'Abbrechen');
    await p.evaluate(() => T.zu());
    t('keine Programmfehler', js.length === 0, js.join(' | '));
  });
  pr.ende();
})();
