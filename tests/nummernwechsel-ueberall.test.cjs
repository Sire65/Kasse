/* r197 (28.12.2026) – KC-NUMMERNWECHSEL-UEBERALL: Nummernänderung eines Artikels in Vereinsdatenbank, Ausverkauft-Liste und an den Kassen.
   Aufruf: node tests/nummernwechsel-ueberall.test.cjs.  Datenbank und Kassen-Dienst sind nachgestellt, es geht nichts ins Internet. */
'use strict';
const H = require('./hilfe-kasse-browser.cjs');
const pr = H.pruefer(5);
(async () => {
  pr('Test läuft in der Kassen-Prüfung (CI)', H.lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/nummernwechsel-ueberall.test.cjs'));
  for (const d of ['pc-manager', 'schulung/pc-manager']) pr(`${d}: Modul vor app.js geladen, Offenes in der Vollsicherung`, /kc-nummernwechsel\.js\?build=1\.0\.0"><\/script><script src="app\.js/.test(H.lies(d + '/index.html')) && H.lies(d + '/app.js').includes('"kcm_nummernwechsel_offen_v1"'));

  const lief = await H.mitKasse(['pc-manager'], async (p, _s, js) => {
    const r = await p.evaluate(async () => {
      const o = {}, N = KCNummernwechsel, warte = (ms) => new Promise((x) => setTimeout(x, ms)), meld = []; window.kcmMeldung = (t) => meld.push(t);
      // Nachgestellte Vereinsdatenbank
      const db = { kc_manager_article_supplier_links: [], kc_manager_recipe_serving_materials: [] }; let an = false, fest = '';
      const feld = { kc_manager_article_supplier_links: 'article_code', kc_manager_recipe_serving_materials: 'product_code' };
      window.KCSupabase = { istAngemeldet: () => an, rufeFunktionAuf: async () => ({}), rufeTabelleAuf: async (pfad, m = 'GET', body) => { const [t, q] = pfad.split('?'), f = feld[t]; if (!f) return [];
        const nr = new URLSearchParams(q).get(f).replace(/^eq\./, ''), tr = db[t].filter((z) => z[f] === nr); if (m !== 'GET' && nr === fest) return [];
        if (m === 'PATCH') tr.forEach((z) => Object.assign(z, body)); if (m === 'DELETE') db[t] = db[t].filter((z) => !tr.includes(z)); return tr; } };
      // Nachgestellter Kassen-Dienst
      const aus = new Set(); let dienst = false; const echt = window.fetch;
      window.fetch = async (u, x) => { u = String(u); if (!u.includes(':47392')) return echt(u, x); if (!dienst) throw new Error('weg');
        if (u.endsWith('/sold-out-status-alle')) return new Response(JSON.stringify({ ausverkauft: [...aus].map((articleId) => ({ articleId })) }));
        if (u.endsWith('/sold-out-status/setzen')) { const d = JSON.parse(x.body); d.soldOut ? aus.add(d.articleId) : aus.delete(d.articleId); return new Response('{"gesetzt":true}'); } return new Response('{}', { status: 404 }); };
      const um = (alt, neu) => { articles.find((a) => a.id === alt).id = neu; return kcmArtikelnummerUmziehen(alt, neu); };
      const [A, B, C, D] = articles.filter((a) => a.category !== 'Pfand').slice(0, 4).map((a) => a.id);
      db.kc_manager_article_supplier_links.push({ article_code: A, n: 1 }); db.kc_manager_recipe_serving_materials.push({ product_code: A, material_id: 'm1' }, { product_code: A, material_id: 'm2' }); aus.add(A);
      um(A, 'NEU-A'); await N.abarbeiten();
      o.ohneNetz = [N.offen().length, db.kc_manager_article_supplier_links[0].article_code, aus.has(A)];
      // vor der Verbindung noch einmal geändert
      um('NEU-A', 'NEU-A2'); o.kette = N.offen().filter((x) => x.alt === A).every((x) => x.neu === 'NEU-A2');
      an = true; dienst = true; await N.abarbeiten();
      o.db = [db.kc_manager_article_supplier_links.map((z) => z.article_code), db.kc_manager_recipe_serving_materials.map((z) => z.product_code)];
      o.sperre = [...aus].sort(); o.rest = N.offen().map((x) => x.was);
      document.dispatchEvent(new CustomEvent('kc:stammdaten-gesendet')); await N.abarbeiten(); o.nochDa = aus.has(A);
      const echteUhr = Date.now; Date.now = () => echteUhr() + 4 * 60000; await N.abarbeiten(); Date.now = echteUhr; o.danach = [[...aus], N.offen().length];
      o.heute = [N.heutigeNummer(A), N.heutigeNummer('NEU-A'), N.heutigeNummer(B)];
      o.kassen = KCKassenEinstellungen(settings).artikelNummernwechsel;
      // unter der neuen Nummer steht schon der heutige Stand -> alte Zeile weg
      db.kc_manager_article_supplier_links = [{ article_code: B }, { article_code: 'NEU-B', neu: 1 }]; um(B, 'NEU-B'); await N.abarbeiten(); o.beide = db.kc_manager_article_supplier_links;
      // fest eingetragen -> Meldung, kein Dauerlauf
      fest = C; db.kc_manager_recipe_serving_materials = [{ product_code: C }]; um(C, 'NEU-C'); await N.abarbeiten(); o.fest = [meld.some((t) => /fest eingetragen/.test(t)), N.offen().filter((x) => x.alt === C && x.was === 'ausgabe').length]; fest = '';
      // alte Nummer neu vergeben -> nichts anfassen, Hinweis
      db.kc_manager_article_supplier_links = [{ article_code: D }]; an = false; um(D, 'NEU-D'); articles.push({ ...articles[0], id: D }); an = true; meld.length = 0; await N.abarbeiten();
      o.vergeben = [db.kc_manager_article_supplier_links[0].article_code, meld.some((t) => /anderen Artikel/.test(t)), N.heutigeNummer(D), D in KCKassenEinstellungen(settings).artikelNummernwechsel];
      await warte(50); return { o, A, D };
    });
    const { o, A, D } = r;
    pr('ohne Verbindung: nichts verloren, alles vorgemerkt', o.ohneNetz[0] === 3 && o.ohneNetz[1] === A && o.ohneNetz[2], JSON.stringify(o.ohneNetz));
    pr('zweimal geändert: Vorgemerktes zielt auf die letzte Nummer', o.kette);
    pr('Vereinsdatenbank: Lieferant und Ausgabegefäße stehen unter der neuen Nummer', JSON.stringify(o.db) === '[["NEU-A2"],["NEU-A2","NEU-A2"]]', JSON.stringify(o.db));
    pr('Ausverkauft gilt sofort auch unter der neuen Nummer, die alte Sperre bleibt bis zum Senden', o.sperre.includes('NEU-A2') && o.sperre.includes(A) && o.nochDa, JSON.stringify([o.sperre, o.rest]));
    pr('nach dem Senden und drei Minuten: alte Sperre weg, nichts mehr offen', !o.danach[0].includes(A) && o.danach[0].includes('NEU-A2') && o.danach[1] === 0, JSON.stringify(o.danach));
    pr('heutige Nummer zu früheren Nummern', o.heute[0] === 'NEU-A2' && o.heute[1] === 'NEU-A2' && !/NEU/.test(o.heute[2]), o.heute);
    pr('Zuordnung geht mit den Stammdaten an die Kassen', o.kassen && o.kassen[A] === 'NEU-A2', JSON.stringify(o.kassen));
    pr('neue Nummer schon eingetragen: nur die alte Zeile entfällt', o.beide.length === 1 && o.beide[0].neu === 1, JSON.stringify(o.beide));
    pr('fest eingetragene Zeile: Meldung statt Dauerschleife', o.fest[0] && o.fest[1] === 0, o.fest);
    pr('alte Nummer neu vergeben: Zeile bleibt, Hinweis, keine Umleitung', o.vergeben[0] === D && o.vergeben[1] && o.vergeben[2] === D && !o.vergeben[3], JSON.stringify(o.vergeben));
    pr('PC-Manager ohne Skriptfehler', !js.length, js.join(' | '));
  }, { vorher: (ctx) => ctx.addInitScript(() => { window._txHydrated = true; }) });   // der gemeinsame Helfer wartet auf den Umsatzspeicher der Kasse

  await H.mitKasse(['pos'], async (p, _s, js) => {
    const r = await p.evaluate(() => {
      const o = {}, S = KCMasterDataSync.nummernwechselAnwenden, w = { alt1: 'neu1', alt2: 'fehlt', alt3: 'neu3' }, art = [{ id: 'neu1' }, { id: 'neu3' }, { id: 'alt3' }];
      localStorage.setItem('kc_packages_v100', JSON.stringify([{ id: 'k', componentIds: ['alt1', 'alt2', 'alt3', 'x'] }])); localStorage.setItem('kc_offers_v100', JSON.stringify([{ id: 'o', productIds: ['alt1'] }, { id: 'p' }]));
      S(w, art); o.p = JSON.parse(localStorage.getItem('kc_packages_v100'))[0].componentIds; o.o = JSON.parse(localStorage.getItem('kc_offers_v100'))[0].productIds;
      S(null, art); S(w, []); o.gleich = JSON.parse(localStorage.getItem('kc_packages_v100'))[0].componentIds[0];
      const g = PRODUCTS.find((x) => x.id === 'grot'), f = PRODUCTS.find((x) => x.id === 'feuer'); g.id = 'GLUEH-R'; f.id = 'FEUER-1'; g.favorite = false;
      const vorher = istFavorit(g); state.master.artikelNummernwechsel = { grot: 'GLUEH-R', feuer: 'FEUER-1' }; o.fav = [vorher, istFavorit(g)];
      o.sperre = [KCAusverkauftSammel.istAusverkauft(f)]; KCAusverkauftSammel.setzeStatusMehrere(['GLUEH-R'], true); o.sperre.push(KCAusverkauftSammel.istAusverkauft(f));
      return o;
    });
    pr('Kasse: Kombi und Angebot ziehen um – nur wenn die neue Nummer da ist und die alte weg', JSON.stringify([r.p, r.o]) === '[["neu1","alt2","alt3","x"],["neu1"]]' && r.gleich === 'neu1', JSON.stringify(r));
    pr('Kasse: fester Favorit bleibt Favorit', !r.fav[0] && r.fav[1], r.fav);
    pr('Kasse: Glühwein ausverkauft sperrt die Feuerzangenbowle auch mit neuen Nummern', !r.sperre[0] && r.sperre[1], r.sperre);
    pr('Kasse ohne Skriptfehler', !js.length, js.join(' | '));
  });
  if (lief === false) pr('Browser-Teil', false);
  pr.ende();
})().catch((e) => { console.log('FEHLER', e); process.exit(1); });
