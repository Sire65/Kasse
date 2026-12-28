/* r197 (28.12.2026) – Zwanzigste Prüfung: .kcpos-Datei mit Kombis und Konten, neues Tablet nach Nummernänderung, Ausverkauft-Verknüpfung,
   Lieferanten-Wettlauf, Ausgabegefäße unter alter Nummer, stiller Stammdaten-Versand.
   Aufruf: node tests/pruefung-zwanzig.test.cjs.  Alles nachgestellt, es geht nichts ins Internet. */
'use strict';
const H = require('./hilfe-kasse-browser.cjs');
const pr = H.pruefer(5);
(async () => {
  pr('Test läuft in der Kassen-Prüfung (CI)', H.lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-zwanzig.test.cjs'));

  await H.mitKasse(['pos', 'schulung/pos'], async (p, seite, js) => {
    const r = await p.evaluate(() => {
      const o = {}, artikel = PRODUCTS.map((x) => (x.id === 'grot' ? { ...x, id: 'GLUEH-R' } : { ...x })), v = [PACKAGES.length, OFFERS.length];
      const lade = (mehr) => { const c = normalizeIncomingConfig({ format: 'KC_POS_CONFIG', version: 2, groups: GROUPS, articles: artikel, settings: { artikelNummernwechsel: { grot: 'GLUEH-R' } }, ...mehr }); o.fehler = validateConfig(c); applyConfig(c); };
      PACKAGES.find((x) => x.id === 'PKG-GK-GR').imageProductId = 'grot';
      lade({}); o.ohne = [v, [PACKAGES.length, OFFERS.length]]; o.kombi = PACKAGES.find((x) => x.id === 'PKG-GK-GR'); o.aktiv = activePackageProducts().some((x) => x.id === 'PKG-GK-GR'); o.preis = [o.kombi.price, packageSum(['gruenkohl', 'GLUEH-R'])];
      lade({ packages: [], offers: [] }); o.leer = [PACKAGES.length, OFFERS.length];
      lade({ packages: [{ id: 'NEU', name: 'Neu', componentIds: ['grot', 'gruenkohl'] }] }); o.gefuellt = PACKAGES.map((x) => x.componentIds.join('+'));
      const k = () => localStorage.getItem('kc_account_master_v029');
      lade({ accounts: [{ id: 'K1', name: 'Testkonto' }] }); o.konto = [k()]; lade({ accounts: [] }); lade({}); o.konto.push(k());
      return o;
    });
    pr('.kcpos: Konten kommen an, eine leere Liste löscht sie nicht', /Testkonto/.test(r.konto[0]) && r.konto[1] === r.konto[0], r.konto);
    pr('.kcpos ohne Kombis: Kombis und Angebote der Kasse bleiben', r.fehler.length === 0 && r.ohne[0][0] > 0 && String(r.ohne[0]) === String(r.ohne[1]) && String(r.leer) === String(r.ohne[0]), JSON.stringify([r.ohne, r.leer, r.fehler]));
    pr('.kcpos mit Nummernänderung: Kombi (auch ihr Bild) zieht mit, ist verkäuflich, Preis stimmt', r.kombi.componentIds.includes('GLUEH-R') && r.kombi.imageProductId === 'GLUEH-R' && r.aktiv && r.preis[0] === r.preis[1] && r.preis[0] > 0, JSON.stringify([r.kombi.componentIds, r.kombi.imageProductId, r.aktiv, r.preis]));
    pr('.kcpos mit Kombis: sie werden übernommen, mit der neuen Nummer', String(r.gefuellt) === 'GLUEH-R+gruenkohl', r.gefuellt);

    // beide Artikel haben eine neue Nummer; die Seite startet damit neu wie nach dem Stammdaten-Abgleich
    await p.evaluate(() => { const w = { grot: 'GLUEH-R', feuer: 'FEU-1' }, m = JSON.parse(localStorage.getItem('kc_master_v040') || '{}'); m.artikelNummernwechsel = w; localStorage.setItem('kc_master_v040', JSON.stringify(m)); localStorage.setItem('kc_products_v050', JSON.stringify(DEFAULT_PRODUCTS.map((x) => (w[x.id] ? { ...x, id: w[x.id] } : x)))); });
    await p.reload(); await p.waitForTimeout(2500);
    const ww = await p.evaluate(() => { KCAusverkauftSammel.zeigeSammelFenster(PRODUCTS.find((x) => x.id === 'GLUEH-R'), false); return [...document.querySelectorAll('input[data-artikel-id]')].map((b) => b.dataset.artikelId); });
    pr('Glühwein rot ausverkauft: Feuerzangenbowle wird auch nach Nummernänderung mit vorgeschlagen', ww.includes('FEU-1') && ww.includes('GLUEH-R'), ww);

    // neues Tablet: keine gespeicherten Kombis, die Stammdaten bringen schon die neue Nummer
    await p.evaluate(() => { const m = JSON.parse(localStorage.getItem('kc_master_v040') || '{}'); m.artikelNummernwechsel = { grot: 'GLUEH-R' }; localStorage.setItem('kc_master_v040', JSON.stringify(m)); ['kc_packages_v100', 'kc_offers_v100', 'kc_kombi_gkm_ergaenzt_v1'].forEach((k) => localStorage.removeItem(k)); localStorage.setItem('kc_products_v050', JSON.stringify(DEFAULT_PRODUCTS.map((x) => (x.id === 'grot' ? { ...x, id: 'GLUEH-R' } : x)))); });
    await p.reload(); await p.waitForTimeout(2500);
    const neu = await p.evaluate(() => ({ k: activePackageProducts().map((x) => x.id).sort(), o: OFFERS[0]?.productIds }));
    pr('neues Tablet nach Nummernänderung: alle vier Kombis da, Angebotsvorlage zieht mit', String(neu.k) === 'PKG-GK-EI,PKG-GK-GR,PKG-GKM-EI,PKG-GKM-GR' && neu.o?.includes('GLUEH-R'), JSON.stringify(neu));
    pr(`${seite}: ohne Skriptfehler`, !js.length, js.join(' | '));
  });

  await H.mitKasse(['pc-manager', 'schulung/pc-manager'], async (p, seite, js) => {
    await p.waitForFunction(() => window.KCSupplierLink && document.getElementById('kcSupplierSelect'), null, { timeout: 20000 });   // wird nachgeladen
    const r = await p.evaluate(async () => {
      const o = {}, warte = (ms) => new Promise((x) => setTimeout(x, ms)), antwort = (c) => ({ supplier_ref_id: 'L-' + c, supplier_name: 'Lieferant ' + c, procurement_method: 'pickup' });
      const zeit = { grot: 400, gruenkohl: 30, eier: 200 }, gesichert = [];
      window.KCSupabase = { istAngemeldet: () => true, rufeTabelleAuf: async () => [], rufeFunktionAuf: async (n, a) => { if (n === 'kc_manager_save_article_supplier_link') { gesichert.push(a.p_payload); return {}; } if (n !== 'kc_manager_article_supplier_link') return {}; await warte(zeit[a.p_article_code] || 1); return antwort(a.p_article_code); } };
      const id = document.getElementById('aId'), wahl = document.getElementById('kcSupplierSelect'), lade = (c) => { id.value = c; return KCSupplierLink.reload(); };
      const eins = lade('grot'), zwei = lade('gruenkohl'); await Promise.all([eins, zwei]); o.wettlauf = [id.value, document.getElementById('aSupplier').value, wahl.value];
      const drei = lade('eier'); await KCSupplierLink.save('eier'); o.zuFrueh = gesichert.length; 
      wahl.value = [...wahl.options].find((x) => x.value.includes('aldi')).value; wahl.dispatchEvent(new Event('change')); await drei; o.vonHand = wahl.value;
      return o;
    });
    pr(`${seite}: schneller Artikelwechsel zeigt den Lieferanten des offenen Artikels`, r.wettlauf[1] === 'Lieferant gruenkohl' && r.wettlauf[2] === 'L-gruenkohl', JSON.stringify(r.wettlauf));
    pr(`${seite}: Speichern vor der Antwort überträgt nicht den Lieferanten des vorigen Artikels`, r.zuFrueh === 0, r.zuFrueh);
    pr(`${seite}: Auswahl von Hand geht einer späten Antwort vor`, /aldi/.test(r.vonHand), r.vonHand);

    // Nummernänderung über das echte Formular, dann Neustart
    await p.evaluate(() => { loadArticle(articles.findIndex((a) => a.id === 'grot')); document.getElementById('aId').value = 'GLUEH-R'; document.querySelector('#articleToolbar [data-cmd=save]').click(); });
    await p.waitForTimeout(400); await p.reload(); await p.waitForTimeout(2500);
    const n = await p.evaluate(() => ({ a: articles.map((a) => a.id).filter((x) => /^(grot|GLUEH-R)$/.test(x)), g: Object.keys(JSON.parse(localStorage.getItem('kcm_recipe_serving_materials_v1') || '{}')).filter((x) => /^(grot|GLUEH-R)$/.test(x)) }));
    pr(`${seite}: nach Nummernänderung und Neustart nur die neue Nummer (Artikel, Ausgabegefäße)`, String(n.a) === 'GLUEH-R' && String(n.g) === 'GLUEH-R', JSON.stringify(n));
    pr(`${seite}: auch der stille Stammdaten-Versand meldet „gesendet“`, /antwortete mit '\+response\.status\);\s*document\.dispatchEvent\(new CustomEvent\('kc:stammdaten-gesendet'\)\)/.test(H.lies(`${seite}/kc-cash-measure-central-sync.js`)));
    pr(`${seite}: ohne Skriptfehler`, !js.length, js.join(' | '));
  }, { vorher: (ctx) => ctx.addInitScript(() => { window._txHydrated = true; }) });
  pr.ende();
})();
