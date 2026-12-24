/* r179 (24.12.2026) – Korrekturen aus der zehnten Prüfung, Kasse. Aufruf: node tests/pruefung-zehn-kasse.test.cjs
   Z1 KC-ERSTATTUNG-NICHT-GRATIS: Bon mit Erstattungszeile lässt sich nicht als Personal/Helfer buchen.
   Z2 Kombi mit ausgeschaltetem Bestandteil wird nicht angeboten.
   Z3 KC-REKLAMATION-NIE-MEHR-ALS-BEZAHLT: gelöschte Teilzeile einer cent-geteilten Erstattung -> zusammen nie mehr als bezahlt.
   Z4 Höchstens 6 Original-Bons je Erstattungs-Bon (Klartext beim siebten). */
'use strict';
const H = require('./hilfe-kasse-browser.cjs');
const pr = H.pruefer(10);
(async () => {
  for (const d of ['pos', 'schulung/pos']) {
    const a = H.lies(d + '/app.js'), r = H.lies(d + '/kc-reklamation.js'), h = H.lies(d + '/index.html'), sw = H.lies(d + '/service-worker.js');
    pr(`${d}: Kennungen im Programm`, ['KC-ERSTATTUNG-NICHT-GRATIS', 'KC-REKLAMATION-NIE-MEHR-ALS-BEZAHLT'].every((k) => a.includes(k)));
    pr(`${d}: Reklamation 0.4.2 im Modul, in Seite und Zwischenspeicher`, r.includes("version: '0.4.2'") && [h, sw].every((x) => x.includes('kc-reklamation.js?build=0.4.2')));
  }
  pr('Schulungskasse hat denselben Programmtext (Reklamation)', H.lies('pos/kc-reklamation.js') === H.lies('schulung/pos/kc-reklamation.js'));
  pr('Test läuft in der Kassen-Prüfung (CI)', H.lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-zehn-kasse.test.cjs'));
  const lief = await H.mitKasse(['pos', 'schulung/pos'], async (p, seite, js) => {
    const r = await p.evaluate(async () => {
      const zu = () => document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
      const c = (x) => Math.round(Number(x || 0) * 100), aus = {};
      const leeren = () => { zu(); state.cart = []; resetDiscount(); state.given = 0; };
      const verkaufen = async () => { state.given = 500; const rec = await completeSale('cash', { silent: true }); zu(); return rec; };
      const dazu = (x, n = 1) => { for (let i = 0; i < n; i++) addConfiguredProduct(saleProductView(x), null); };
      const fehler = async (f) => { try { await f(); return ''; } catch (e) { return String(e.message); } };
      const vormerken = (bon, zeile, qty) => kcReklamationBuchenPosten([{ bonId: bon.transactionId, bonZeile: zeile, qty }], 'Kalt ausgegeben', 'auszahlung', null);
      const ware = PRODUCTS.filter((x) => x.category !== 'Pfand' && Number(x.price) >= 2 && x.active !== false && x.allowStaff !== false && !x.isFreieZahlung && !/pfand|wertmarke/i.test(`${x.id} ${x.name}`) && !x.optionGroup);
      const A = ware[0], B = ware.find((x) => x.id !== A.id);
      // Z1
      leeren(); dazu(A, 2); const bon1 = await verkaufen(); leeren();
      await vormerken(bon1, kcReklamationBonZeilen(bon1)[0].key, 1); dazu(B, 1);
      aus.z1Gesperrt = staffBlockedCartItems(); const n = allTransactions().length;
      personalBuchen(); aus.z1Meldung = `${document.getElementById('messageTitle').textContent} | ${document.getElementById('messageText').textContent}`; zu();
      aus.z1NichtsGebucht = allTransactions().length === n && state.cart.length === 2;
      const norm = await verkaufen(); aus.z1NormalGeht = !!norm && norm.type === 'sale';
      leeren(); dazu(B, 1); aus.z1OhneErstattungFrei = staffBlockedCartItems().length === 0; leeren();
      // Z2
      const pkg = PACKAGES.find((x) => x.active !== false && (x.componentIds || []).every((id) => PRODUCTS.some((q) => q.id === id && q.active !== false)));
      const teil = PRODUCTS.find((q) => q.id === pkg.componentIds[0]), vorAktiv = teil.active;
      aus.z2Vor = activePackageProducts().some((x) => x.id === pkg.id); teil.active = false;
      aus.z2Inaktiv = activePackageProducts().some((x) => x.id === pkg.id); teil.active = vorAktiv;
      aus.z2Wieder = activePackageProducts().some((x) => x.id === pkg.id);
      // Z3: 3 Stück mit 33 % Rabatt, Teilzeile löschen
      const klein = PRODUCTS.find((x) => x.id === 'mettwurst') || PRODUCTS.find((x) => x.id === 'gruenkohl') || A;
      leeren(); dazu(klein, 3); state.discount = { percent: 33, reason: 'Test', note: '', keys: [] }; const bon3 = await verkaufen(); leeren();
      const z3 = kcReklamationBonZeilen(bon3)[0]; aus.z3Erstattbar = z3.erstattbarCents;
      await vormerken(bon3, z3.key, 3);
      const zeilen = state.cart.filter((i) => i.refund).map((i) => ({ key: i.key, qty: i.qty, cent: c(-i.price) }));
      aus.z3Zeilen = zeilen.map((x) => `${x.qty}×${x.cent}`).join(' + ');
      aus.z3VormerkSumme = zeilen.reduce((s, x) => s + x.qty * x.cent, 0);
      let rest = 0, gebucht = 0;
      if (zeilen.length > 1) { const weg = zeilen.find((x) => x.qty === 1) || zeilen[0]; state.cart = state.cart.filter((i) => i.key !== weg.key); const rec = await verkaufen(); gebucht = -c(rec.due); leeren();
        const z = kcReklamationBonZeilen(bon3)[0]; aus.z3Offen = z.offen; rest = z.betragFuer(z.offen); aus.z3Saetze = z.saetzeFuer(z.offen).reduce((s, x) => s + x[1], 0); }
      else { const rec = await verkaufen(); gebucht = -c(rec.due); leeren(); aus.z3Saetze = 0; }
      aus.z3Gebucht = gebucht; aus.z3Rest = rest;
      // Z4: sieben Bons
      const bons = []; for (let i = 0; i < 7; i++) { leeren(); dazu(A, 1); bons.push(await verkaufen()); } leeren();
      for (let i = 0; i < 6; i++) await vormerken(bons[i], kcReklamationBonZeilen(bons[i])[0].key, 1);
      aus.z4Siebter = await fehler(() => vormerken(bons[6], kcReklamationBonZeilen(bons[6])[0].key, 1));
      aus.z4Zeilen = state.cart.filter((i) => i.refund).length;
      const rec4 = await verkaufen(); aus.z4Bezug = String(rec4.complaintOfIds || '').split(',').length; leeren();
      aus.z4Danach = await fehler(() => vormerken(bons[6], kcReklamationBonZeilen(bons[6])[0].key, 1)); leeren();
      return aus;
    });
    pr(`${seite}: Z1 Erstattungszeile sperrt Personal/Helfer (Klartext), nichts gebucht`, r.z1Gesperrt.length === 1 && /^Reklamation/.test(r.z1Gesperrt[0]) && /Personalverbrauch nicht möglich/.test(r.z1Meldung) && r.z1NichtsGebucht, r.z1Meldung.slice(0, 90));
    pr(`${seite}: Z1 Gegenprobe – normal abrechnen geht; Bon ohne Erstattung bleibt für Personal frei`, r.z1NormalGeht && r.z1OhneErstattungFrei);
    pr(`${seite}: Z2 Kombi fehlt, solange ein Bestandteil ausgeschaltet ist, und ist danach wieder da`, r.z2Vor && !r.z2Inaktiv && r.z2Wieder);
    pr(`${seite}: Z3 vorgemerkt wird genau der bezahlte Betrag, cent-geteilt in zwei Zeilen (${r.z3Zeilen})`, r.z3VormerkSumme === r.z3Erstattbar && / \+ /.test(r.z3Zeilen), `${r.z3VormerkSumme}/${r.z3Erstattbar}`);
    pr(`${seite}: Z3 Teilzeile gelöscht: gebucht + Rest = bezahlt (nie mehr); Steuersätze passen zum Betrag`, r.z3Gebucht + r.z3Rest === r.z3Erstattbar && r.z3Rest > 0 && r.z3Offen === 1 && (r.z3Saetze === r.z3Rest || r.z3Saetze === 0), `${r.z3Gebucht} + ${r.z3Rest} = ${r.z3Erstattbar}`);
    pr(`${seite}: Z4 siebter Bon wird mit Klartext abgelehnt, sechs bleiben vorgemerkt und stehen im Bezug`, /höchstens 6 verschiedenen Bons/.test(r.z4Siebter) && r.z4Zeilen === 6 && r.z4Bezug === 6, r.z4Siebter.slice(0, 60));
    pr(`${seite}: Z4 Gegenprobe – nach dem Abrechnen geht der siebte`, r.z4Danach === '', r.z4Danach);
    pr(`${seite}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | '));
  });
  pr.ende();
})();
