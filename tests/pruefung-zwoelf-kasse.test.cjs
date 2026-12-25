/* r182 (25.12.2026) – Korrekturen aus der zwölften Prüfung, Kasse. Aufruf: node tests/pruefung-zwoelf-kasse.test.cjs
   K1 KC-KASSE-HALB-GRUPPENKENNZEICHEN: halbe Portionen bleiben an der Kasse, wenn der PC-Manager die Gruppe umbenennt (halfGroup). */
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
  pr.ende();
})();
