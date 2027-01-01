/* r207 KC-KASSE-ARTIKELSUCHE (Betreiber 01.01.2027): Artikel über Name oder Nummer finden, mit eigener Tastatur in der Kasse.
   Geprüft mit 80 Probeartikeln: Trefferregeln, Bedienung, freie Kassiertasten, Scanner, Schließen nach dem Kassieren.
   Quer, kleines Tablet und hochkant. Kasse und Schulung. */
'use strict';
const H = require('./hilfe-kasse-browser.cjs');
const pr = H.pruefer(60);
const GROESSEN = [[1280, 800], [1024, 768], [800, 1280]];
(async () => {
  for (const [width, height] of GROESSEN) await H.mitKasse(width === 1280 ? ['pos', 'schulung/pos'] : ['pos'], async (p, seite, js) => {
    p.setDefaultTimeout(4000);
    const t = (name, b, z) => pr(`${seite} ${width}x${height}: ${name}`, b, z);
    await p.evaluate(() => {
      window.__kein = setInterval(() => document.querySelectorAll('[id^=kcStart],[id*=tartupCheck]').forEach((e) => e.remove()), 50);
      const vor = PRODUCTS.find((x) => x.id === 'apfel');
      const sorten = ['Maracuja', 'Mango', 'Erdbeere', 'Banane', 'Ananas', 'Kiwi', 'Himbeere', 'Blaubeere', 'Pfirsich', 'Melone'];
      ['Saft', 'Smoothie', 'Shake', 'Bowl', 'Eistee', 'Limo', 'Joghurt', 'Becher'].forEach((x, a) => sorten.forEach((y, b) => {
        const id = `t${a}${b}`, name = `${x} ${y}`;
        PRODUCTS.push({ ...vor, id, name, shortName: name, receiptText: '', barcode: String(1100 + a * 10 + b).padStart(5, '0'), sortOrder: 0, optionGroup: null }); displayProfile.productIds.push(id);
      }));
      renderCategories(); renderProducts();
      window.S = {
        namen: () => [...document.querySelectorAll('#productGrid .product-tile')].map((b) => productsForSale().find((x) => x.id === b.dataset.id)?.name),
        f: (q, oft) => KCArtikelSuche.finden(productsForSale(), q, oft || []).map((x) => x.name),
        bon: () => state.cart.map((i) => `${i.qty}x${i.name}`).join('|'),
        frei: (id) => { const r = document.getElementById(id).getBoundingClientRect(), o = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!o && !!o.closest('#' + id); }
      };
    });
    const tippe = async (w) => { for (const z of w) await p.click(`#kcSucheTastatur [data-suche="${z === ' ' ? 'leer' : z}"]`); };
    const namen = () => p.evaluate(() => S.namen());

    if (width === 1280) {
      const f = (q, oft) => p.evaluate(([a, b]) => S.f(a, b), [q, oft]);
      const mara = await f('mara');
      t('„mara“ findet genau die 8 Maracuja-Artikel', mara.length === 8 && mara.every((n) => n.includes('Maracuja')), mara.join());
      for (const q of ['smo mar', 'mar smo', 'SMOOTHIE MARACUJA']) { const r = await f(q); t(`„${q}“ → nur Smoothie Maracuja`, r.join() === 'Smoothie Maracuja', r.join()); }
      for (const q of ['marakuja', 'maarcuja', 'marcuja', 'maracuha']) { const r = await f(q); t(`Tippfehler „${q}“ findet Maracuja`, r.length === 8 && r.every((n) => n.includes('Maracuja')), r.join()); }
      const gl = await f('gluh'), gl2 = await f('glühwein'), gl3 = await f('gluehwein');
      t('Umlaute: gluh, glühwein, gluehwein finden dasselbe', gl.length >= 2 && gl.every((n) => /Glühwein/.test(n)) && gl.join() === gl2.join() && gl.join() === gl3.join(), gl.join());
      for (const q of ['1111', '01111']) { const r = await f(q); t(`Nummer ${q} → Smoothie Mango`, r.join() === 'Smoothie Mango', r.join()); }
      const kurz = await f('101'), lang = await f('01001');
      t('Kurznummer 101 steht für 01001', kurz.length >= 1 && lang.length === 1 && kurz[0] === lang[0], kurz.join() + ' / ' + lang.join());
      t('Häufig verkaufte zuerst', (await f('mara', ['t30']))[0] === 'Bowl Maracuja');
      t('Name beginnt so steht vor häufig verkauft', (await p.evaluate(() => KCArtikelSuche.finden([{ id: 'a', name: 'Kaffee Kiwi' }, { id: 'b', name: 'Kiwi Saft' }], 'kiwi', ['a'])[0].id)) === 'b');
      t('Unsinn findet nichts', (await f('qqxx')).length === 0 && (await f('99999')).length === 0);
      t('Kurze Wörter werden nicht geraten', (await f('xma')).length === 0);
    }

    const taste = await p.evaluate(() => { const r = document.getElementById('kcSucheTaste').getBoundingClientRect(), c = el('categories'), k = c.getBoundingClientRect(); return { b: r.width, h: r.height, drin: r.right <= k.right + 1, kein: c.scrollWidth <= c.clientWidth + 1 }; });
    t('Taste SUCHE ist ganz sichtbar und mindestens 44 px groß', taste.b >= 44 && taste.h >= 44 && taste.drin && taste.kein, JSON.stringify(taste));
    t('Taste SUCHE hat eine eigene Grafik, kein Emoji', await p.evaluate(() => { const b = document.getElementById('kcSucheTaste'); return !!b.querySelector('svg') && !/[\u{1F300}-\u{1FAFF}]/u.test(b.textContent); }));
    const vorher = (await namen()).length;
    await p.click('#kcSucheTaste'); await tippe('mara');
    t('Nur passende Kacheln bleiben', (await namen()).length === 8, (await namen()).join());
    t('Feld zeigt Eingabe und Trefferzahl', /MARA.*8 Treffer/.test(await p.textContent('#kcSucheText')));
    const mass = await p.evaluate(() => [...document.querySelectorAll('#kcSucheTastatur button')].map((b) => b.getBoundingClientRect()).every((r) => r.width >= 34 && r.height >= 36 && r.bottom <= innerHeight && r.left >= 0));
    t('Alle Tasten der Tastatur sind groß genug und im Bild', mass);
    await p.click('#productGrid .product-tile'); await p.waitForTimeout(250);
    const erster = (await namen())[0];
    t('Antippen bucht den Artikel einmal', (await p.evaluate(() => S.bon())) === `1x${erster}`, await p.evaluate(() => S.bon()));
    await p.click('#productGrid .product-tile'); await p.waitForTimeout(250);
    t('Zweites Antippen zählt denselben Artikel hoch', (await p.evaluate(() => S.bon())) === `2x${erster}`, await p.evaluate(() => S.bon()));
    const frei = await p.evaluate(() => ['payBtn', 'accountChargeBtn'].filter((id) => !S.frei(id)));
    t('BAR und KONTO bleiben bei offener Suche frei', frei.length === 0, frei.join());
    await tippe('smo ki');
    t('Nächster Buchstabe beginnt eine neue Suche', (await namen()).join() === 'Smoothie Kiwi', (await namen()).join());
    await p.click('[data-suche="zurueck"]'); t('⌫ löscht ein Zeichen', (await p.inputValue('#productSearchInput')) === 'smo k');
    await p.click('[data-suche="alles"]'); await tippe('qqxx');
    t('Nichts gefunden wird gemeldet', (await namen()).length === 0 && /Nichts gefunden/.test(await p.textContent('#kcSucheText')));

    // Scanner tippt seinen Code bei offener Suche: Artikel in den Bon, Suchtext bleibt
    await p.evaluate(() => { state.cart = []; renderCart(); });
    await p.keyboard.type('01122', { delay: 5 }); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
    t('Scanner bucht bei offener Suche weiter und löst keine Taste aus', (await p.evaluate(() => S.bon())) === '1xShake Erdbeere' && (await p.inputValue('#productSearchInput')) === 'qqxx', await p.evaluate(() => S.bon() + ' ' + el('productSearchInput').value));

    await p.click('#kcSucheFertig');
    t('FERTIG zeigt wieder die Warengruppe', (await namen()).length === vorher && !(await p.isVisible('#kcSucheTastatur')) && !(await p.evaluate(() => el('productGrid').style.paddingBottom)));
    await p.click('#kcSucheTaste'); await tippe('1111'); await p.click('#productGrid .product-tile');
    await p.evaluate(() => { window.KCMengenfenster?.zu?.(); el('payBtn').click(); }); await p.waitForTimeout(900);
    const ende = await p.evaluate(() => ({ bon: S.bon(), offen: KCArtikelSuche.offen(), text: el('productSearchInput').value }));
    t('Nach dem Kassieren ist die Suche zu', ende.bon === '' && !ende.offen && ende.text === '', JSON.stringify(ende));
    t('keine Programmfehler', js.length === 0, js.join(' | '));
  }, { viewport: { width, height } });
  const r = H.lies('rechner/index.html');
  pr('Rechner lädt die Suche', r.includes('kc-artikel-suche.js'));
  pr.ende();
})();
