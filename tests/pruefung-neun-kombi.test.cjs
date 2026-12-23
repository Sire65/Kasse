/* r178 (23.12.2026) – Prüfung 9: KC-KOMBI-NUR-VOLLSTAENDIG. Aufruf: node tests/pruefung-neun-kombi.test.cjs
   Fehlt ein Bestandteil einer Kombi (z. B. im PC-Manager gelöscht), bot die Kasse die Kombi weiter an – zum Preis des Rests
   und ohne dessen Pfand. Jetzt wird sie erst wieder angeboten, wenn alle Bestandteile da sind. */
'use strict';
const H = require('./hilfe-kasse-browser.cjs');
const pr = H.pruefer(6);
(async () => {
  for (const d of ['pos', 'schulung/pos']) pr(`${d}: Kennung KC-KOMBI-NUR-VOLLSTAENDIG im Programm`, H.lies(d + '/app.js').includes('KC-KOMBI-NUR-VOLLSTAENDIG'));
  for (const d of ['pc-manager', 'schulung/pc-manager']) pr(`${d}: Löschfrage nennt betroffene Kombis`, /wirklich löschen\?\$\{kcmKombiHinweis\(/.test(H.lies(d + '/app.js')));
  pr('Test läuft in der Kassen-Prüfung (CI)', H.lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-neun-kombi.test.cjs'));
  const lief = await H.mitKasse(['pos', 'schulung/pos'], async (p, seite, js) => {
    const r = await p.evaluate(() => {
      const c = (x) => Math.round(Number(x || 0) * 100);
      const pkg = PACKAGES.find((x) => x.active !== false && (x.componentIds || []).length === 2 && x.componentIds.every((id) => PRODUCTS.some((q) => q.id === id)));
      const vor = activePackageProducts().map((x) => x.id), vorPreis = c(activePackageProducts().find((x) => x.id === pkg.id).price);
      const i = PRODUCTS.findIndex((q) => q.id === pkg.componentIds[1]), weg = PRODUCTS.splice(i, 1)[0];
      const ohne = activePackageProducts().map((x) => x.id), imVerkauf = productsForSale().some((x) => x.id === pkg.id), gespeichert = PACKAGES.some((x) => x.id === pkg.id);
      PRODUCTS.splice(i, 0, weg);
      const wieder = activePackageProducts().find((x) => x.id === pkg.id);
      return { id: pkg.id, vor: vor.includes(pkg.id), vorN: vor.length, ohne: ohne.includes(pkg.id), ohneN: ohne.length, imVerkauf, gespeichert, wieder: !!wieder, wiederPreis: wieder ? c(wieder.price) : 0, vorPreis, andere: vor.filter((x) => !ohne.includes(x)).length };
    });
    pr(`${seite}: Kombi ${r.id} wird mit allen Bestandteilen angeboten`, r.vor && r.vorPreis > 0, `${r.vorPreis} Cent`);
    pr(`${seite}: fehlt ein Bestandteil, wird die Kombi nicht mehr angeboten (bleibt aber gespeichert)`, !r.ohne && !r.imVerkauf && r.gespeichert, `${r.vorN} → ${r.ohneN} Kombis`);
    pr(`${seite}: Gegenprobe – Kombis ohne den fehlenden Artikel bleiben`, r.ohneN > 0 || r.vorN === r.andere);
    pr(`${seite}: ist der Artikel zurück, ist die Kombi zum selben Preis wieder da`, r.wieder && r.wiederPreis === r.vorPreis);
    pr(`${seite}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | '));
  });
  pr.ende();
})();
