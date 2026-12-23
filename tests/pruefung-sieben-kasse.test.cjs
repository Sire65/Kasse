/* r173 (23.12.2026) – Korrekturen aus der siebten Prüfung, Teil Kasse (im Browser, Kasse und Schulungskasse).
   Aufruf: node tests/pruefung-sieben-kasse.test.cjs
   A1 Der Knopf „Adminbereich jetzt öffnen“ (Zugang ohne PIN) ist weg.
   A2 Hauptverwalter-PIN funktioniert auch ohne Web-Crypto (Tablet über http); falsche PIN wird abgelehnt und gemeldet.
   A3 Kasse mit Startkarten-Schlüssel, aber ohne Web-Crypto: Verkauf wird gebucht (vorher jedes Mal „Nicht gebucht“).
   A4 Reklamation einer halben Portion zahlt den halben Preis aus.
   A5 Reklamationsausgleich trägt den Steuersatz der Ware; Reklamationszeilen sind nicht rabattfähig.
   A6 Bon-Rabatt schreibt den Bezug (sourceItemKeys) an die Rabattzeile. */
'use strict';
const crypto = require('crypto');
const H = require('./hilfe-kasse-browser.cjs');
const pr = H.pruefer(8);
const SALZ = Buffer.from('0123456789abcdef'), RUNDEN = 2000;
const HASH = crypto.pbkdf2Sync('4711', SALZ, RUNDEN, 32, 'sha256').toString('base64');
const ohneWebCrypto = async (ctx) => {
  await ctx.addInitScript(() => { try { Object.defineProperty(Crypto.prototype, 'subtle', { get() { return undefined; }, configurable: true }); } catch (e) { /* */ } });
  await ctx.route(/\/kc-sync-datenschluessel(\?.*)?$/, (q) => q.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ datenschluessel: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ012345', ausgabe: 1 }) }));
};

(async () => {
  for (const d of ['pos', 'schulung/pos']) pr(`${d}: Reklamation 0.4.1 geladen`, H.lies(d + '/kc-reklamation.js').includes("version: '0.4.1'") && H.lies(d + '/index.html').includes('kc-reklamation.js?build=0.4.1'));
  pr('Test läuft in der Kassen-Prüfung (CI)', H.lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-sieben-kasse.test.cjs'));

  // —— ohne Web-Crypto (wie Tablet über http) ——
  const lief = await H.mitKasse(['pos', 'schulung/pos'], async (p, seite, js) => {
    const a = await p.evaluate(() => ({ subtle: !!crypto.subtle, knopf: !!document.getElementById('developerAdminLogin'), kasten: !!document.querySelector('.developer-access-box') }));
    pr(`${seite}: Probe läuft ohne Web-Crypto`, a.subtle === false);
    pr(`${seite}: A1 kein Knopf „Adminbereich jetzt öffnen“`, !a.knopf && !a.kasten);
    const pin = await p.evaluate(async ({ salz, hash, runden }) => {
      state.master.superAdminAccess = { active: true, version: 2, credentialId: 'TEST', pinKdf: { algorithm: 'PBKDF2-SHA-256', salt: salz, iterations: runden, hash }, expiresAt: new Date(Date.now() + 864e5).toISOString() };
      const versuch = async (wert) => { el('servicePin').value = wert; let fehler = ''; try { await serviceLogin(); } catch (e) { fehler = String(e && e.message || e); } return { fehler, meldung: el('serviceError').textContent, rolle: state.role }; };
      const falsch = await versuch('0000'); const richtig = await versuch('4711');
      return { falsch, richtig };
    }, { salz: SALZ.toString('base64'), hash: HASH, runden: RUNDEN });
    pr(`${seite}: A2 falsche PIN abgelehnt und gemeldet`, !pin.falsch.fehler && pin.falsch.meldung.length > 3 && pin.falsch.rolle !== 'admin', JSON.stringify(pin.falsch));
    pr(`${seite}: A2 richtige PIN meldet als Hauptverwalter an (ohne Web-Crypto)`, !pin.richtig.fehler && pin.richtig.rolle === 'superadmin', JSON.stringify(pin.richtig));
    const v = await p.evaluate(async () => {
      const zu = () => document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
      zu(); state.cart = []; resetDiscount(); const vorher = readTransactions().length;
      addConfiguredProduct(PRODUCTS.find((x) => x.id === 'gruenkohl') || PRODUCTS.find((x) => x.category !== 'Pfand' && Number(x.price) > 0), null); state.given = 50;
      const rec = await completeSale('cash', { silent: true }); const text = document.querySelector('dialog[open]')?.textContent || ''; zu();
      const db = await KCTransactionStore.openDb();
      const inDb = await new Promise((r) => { const q = db.transaction('transactions').objectStore('transactions').getAll(); q.onsuccess = () => r(q.result.length); q.onerror = () => r(-1); });
      return { schluessel: !!window.KCSecurityCardPos?.schluessel?.(), bon: rec && rec.bon, mehr: readTransactions().length - vorher, inDb, text: text.slice(0, 80) };
    });
    pr(`${seite}: A3 Verkauf wird trotz Startkarten-Schlüssel ohne Web-Crypto gebucht`, !!v.bon && v.mehr === 1 && v.inDb >= 1 && !/Nicht gebucht/i.test(v.text), JSON.stringify(v));
    pr(`${seite}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | '));
  }, { vorher: ohneWebCrypto });
  if (!lief) return pr.ende();

  // —— normale Kasse ——
  await H.mitKasse(['pos', 'schulung/pos'], async (p, seite, js) => {
    const r = await p.evaluate(async () => {
      const zu = () => document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
      const c = (x) => Math.round(Number(x || 0) * 100), aus = {};
      const halbArtikel = PRODUCTS.find((x) => x.halfAllowed && Number(x.halfPrice) > 0 && x.category !== 'Pfand');
      aus.halbArtikel = halbArtikel && { preis: c(halbArtikel.price), halb: c(halbArtikel.halfPrice) };
      if (halbArtikel) {
        const [ganz] = kcReklamationPostenAufloesen([{ id: halbArtikel.id, qty: 1 }]), [halb] = kcReklamationPostenAufloesen([{ id: halbArtikel.id, qty: 2, halb: true }]);
        aus.ganz = c(ganz.preis); aus.halb = c(halb.preis); aus.halbName = halb.name;
        state.cart = []; resetDiscount();
        await kcReklamationBuchenPosten([{ id: halbArtikel.id, qty: 2, halb: true }], 'Kalt', 'auszahlung', null);
        aus.warenkorb = state.cart.map((x) => ({ preis: c(x.price), menge: x.qty, refund: !!x.refund, name: x.name }));
        aus.summe = c(state.cart.reduce((s, x) => s + lineUnit(x) * x.qty, 0));
        // A5: Reklamationszeile (auch ein positiver Ausgleich) ist nicht rabattfähig
        state.cart.push({ key: 'ausgleich-test', id: 'REFUND-ADJUSTMENT', name: 'Reklamationsausgleich', price: 1, category: 'Reklamation', qty: 1, option: null, deposits: [], refund: true, lockedQuantity: true });
        state.discount = { percent: 20, reason: 'Test', note: '', keys: [] };
        aus.rabattBasis = c(discountBase()); aus.rabattSchluessel = discountBaseKeys().length;
        state.cart = []; resetDiscount(); zu();
      }
      aus.einSatz = kcAusgleichSteuer([{ taxRate: 19, price: 3.5, qty: 2 }]);
      aus.zweiSaetze = kcAusgleichSteuer([{ taxRate: 19, price: 3.5, qty: 2 }, { taxRate: 7, price: 5.5, qty: 1 }]);
      aus.ohneSatz = kcAusgleichSteuer([{ price: 3.5, qty: 1 }]);
      // A6: Bon-Rabatt nur auf eine Zeile -> Bezug an der Rabattzeile
      const waren = PRODUCTS.filter((x) => x.category !== 'Pfand' && Number(x.price) > 0 && !x.isFreieZahlung).slice(0, 2);
      state.cart = []; resetDiscount(); waren.forEach((w) => addConfiguredProduct(w, null)); zu();
      const ziel = state.cart.find((x) => x.category !== 'Pfand' && !x.manualDeposit);
      state.discount = { percent: 20, reason: 'Test', note: '', keys: [ziel.key] }; state.given = 100;
      const rec = await completeSale('cash', { silent: true }); zu();
      const rz = rec && rec.items.find((i) => i.discountLine || i.id === 'DISCOUNT');
      aus.rabattzeile = rz ? { bezug: rz.sourceItemKeys || null, betrag: c(rz.lineTotal) } : null; aus.zielKey = ziel.key;
      return aus;
    });
    if (r.halbArtikel) {
      pr(`${seite}: A4 halbe Portion wird zum halben Preis aufgelöst`, r.halb === r.halbArtikel.halb && r.ganz === r.halbArtikel.preis && /½/.test(r.halbName), JSON.stringify({ ganz: r.ganz, halb: r.halb }));
      pr(`${seite}: A4 Auszahlung 2 × ½ = 2 × halber Preis (nicht voller Preis)`, r.warenkorb.length === 1 && r.warenkorb[0].preis === -r.halbArtikel.halb && r.warenkorb[0].menge === 2 && r.summe === -2 * r.halbArtikel.halb, JSON.stringify(r.warenkorb) + ' ' + r.summe);
      pr(`${seite}: A5 Reklamationszeilen sind nicht rabattfähig`, r.rabattBasis === 0 && r.rabattSchluessel === 0, `${r.rabattBasis}/${r.rabattSchluessel}`);
    } else pr(`${seite}: A4 Artikel mit halber Portion vorhanden`, false);
    pr(`${seite}: A5 Ausgleich bekommt den Satz der Ware`, r.einSatz.taxRate === 19 && !r.einSatz.satzGewichte, JSON.stringify(r.einSatz));
    pr(`${seite}: A5 bei zwei Sätzen anteilig nach Beträgen (7,00 zu 19 %, 5,50 zu 7 %)`, JSON.stringify(r.zweiSaetze.satzGewichte) === JSON.stringify([[19, 700], [7, 550]]), JSON.stringify(r.zweiSaetze));
    pr(`${seite}: A5 ohne bekannten Satz wird keiner erfunden`, Object.keys(r.ohneSatz).length === 0);
    pr(`${seite}: A6 Rabattzeile nennt die rabattierte Zeile`, !!r.rabattzeile && Array.isArray(r.rabattzeile.bezug) && r.rabattzeile.bezug.length === 1 && r.rabattzeile.bezug[0] === r.zielKey && r.rabattzeile.betrag < 0, JSON.stringify(r.rabattzeile));
    pr(`${seite}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | '));
  });
  pr.ende();
})().catch((e) => { console.log('FEHLER  Abbruch: ' + (e && e.stack || e)); process.exit(1); });
