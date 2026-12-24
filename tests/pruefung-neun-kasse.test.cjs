/* r178 (23.12.2026) – Korrekturen aus der neunten Prüfung, Teil Kasse (Reklamation über den Original-Bon, r176).
   Im Browser, Kasse und Schulungskasse.  Aufruf: node tests/pruefung-neun-kasse.test.cjs
   K1 KC-STORNO-NACH-REKLAMATION / KC-REKLAMATION-BON-GESPERRT / KC-REKLAMATION-VOR-DEM-BUCHEN: Geld geht nicht zweimal raus.
      Ein Bon, von dem reklamiert wurde (gebucht oder im offenen Bon vorgemerkt), wird nicht storniert. Vor dem Abrechnen wird noch
      einmal geprüft (Original storniert? Menge noch offen?). Die Buchung lehnt stornierte und Personal-Bons ab.
      Gegenprobe: ein nicht reklamierter Bon lässt sich stornieren; nach Storno der Reklamation auch der Original-Bon.
   K2 KC-REKLAMATION-KOMBI-STEUERSATZ: Kombi mit 7 % und 19 % wird je Steuersatz cent-genau gegengebucht (Kasse, PC-Manager-Import,
      Finanzamt-Export) – auch mit Bon-Rabatt und bei Teilmenge.
   K3 KC-REKLAMATION-GUTSCHEIN-NICHT-BAR (Entscheidung Betreiber 23.12.2026): der Gutschein-Anteil wird nicht bar erstattet.
      Gegenprobe: Bon ohne Gutschein wird voll erstattet; Reklamation ohne Bon zum Normalpreis.
   K4 KC-REKLAMATION-RABATT-CENTGENAU: Bon-Rabatt über drei Zeilen – Summe der Erstattungen = bezahlter Warenbetrag, je Steuersatz 0 Rest.
   K5 KC-REKLAMATION-STEUERSATZ-VOM-BON: es gilt der Steuersatz des Original-Bons, nicht der heutige des Artikels.
   K6 KC-REKLAMATION-BON-SUCHE: Eingabetaste sucht; Übungsbons („T-000001“ oder „1“) sind im Übungsmodus suchbar.
   K7 KC-REKLAMATION-FENSTER-KEINE-RUHEPAUSE: offenes Reklamationsfenster ist keine Ruhepause (kein Selbst-Neuladen).
   K8 (Bezug zum Original-Bon im Export) ist NICHT umgesetzt – siehe Bericht zur Prüfung 9. */
'use strict';
const path = require('path');
const H = require('./hilfe-kasse-browser.cjs');
const pr = H.pruefer(12);
const MW = require(path.join(H.W, 'cores/mwst-core/mwst-core.js'));
const SI = require(path.join(H.W, 'cores/sales-import-core/sales-import-core.js'));
const DX = require(path.join(H.W, 'cores/dsfinvk-export-core/dsfinvk-export-core.js'));
const c = (x) => Math.round(Number(x || 0) * 100);
// MwSt je Satz in Cent als Text, z. B. „19:400 7:0 ohne:0“ – nur Sätze mit Betrag.
const mw = (liste) => { const t = MW.bons(liste); return t.saetze.map((s) => `${s.satz}:${c(s.brutto)}`).concat(t.ohneSteuersatz ? [`ohne:${c(t.ohneSteuersatz)}`] : []).join(' ') || 'nichts'; };
// Pfand eines Bons je Satz (bleibt nach voller Reklamation stehen – Pfand läuft über die Pfandrückgabe).
const pfandText = (t) => { if (t.depositRule === 'manual') return 'nichts'; const m = new Map(); t.items.forEach((i) => (i.discountLine ? [] : i.deposits || []).forEach((d) => m.set(d.taxRate, (m.get(d.taxRate) || 0) + c(d.price) * i.qty))); return [...m.entries()].filter((x) => x[1]).sort((a, b) => b[0] - a[0]).map(([s, v]) => `${s}:${v}`).join(' ') || 'nichts'; };

(async () => {
  for (const d of ['pos', 'schulung/pos']) {
    const app = H.lies(d + '/app.js'), rek = H.lies(d + '/kc-reklamation.js');
    pr(`${d}: Kennungen und „r178, Prüfung 9“ im Programm`, ['KC-STORNO-NACH-REKLAMATION', 'KC-REKLAMATION-BON-GESPERRT', 'KC-REKLAMATION-VOR-DEM-BUCHEN', 'KC-REKLAMATION-KOMBI-STEUERSATZ', 'KC-REKLAMATION-GUTSCHEIN-NICHT-BAR', 'KC-REKLAMATION-RABATT-CENTGENAU', 'KC-REKLAMATION-STEUERSATZ-VOM-BON'].every((k) => app.includes(k)) && ['KC-REKLAMATION-GUTSCHEIN-NICHT-BAR', 'KC-REKLAMATION-BON-SUCHE', 'KC-REKLAMATION-FENSTER-KEINE-RUHEPAUSE'].every((k) => rek.includes(k)) && app.includes('r178, Prüfung 9') && rek.includes('r178, Prüfung 9'));
    pr(`${d}: Reklamation 0.4.2 im Modul`, rek.includes("version: '0.4.2'"));
  }
  pr('Schulungskasse hat denselben Programmtext (Reklamation)', H.lies('pos/kc-reklamation.js') === H.lies('schulung/pos/kc-reklamation.js'));

  const lief = await H.mitKasse(['pos', 'schulung/pos'], async (p, seite, js) => {
    const r = await p.evaluate(async () => {
      const zu = () => document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
      const c = (x) => Math.round(Number(x || 0) * 100), aus = {};
      const leeren = () => { zu(); state.cart = []; resetDiscount(); state.given = 0; };
      const verkaufen = async (methode = 'cash', opt = {}) => { state.given = 500; const rec = await completeSale(methode, { silent: true, ...opt }); zu(); return rec; };
      const dazu = (x, n = 1) => { for (let i = 0; i < n; i++) addConfiguredProduct(saleProductView(x), null); };
      const meldung = () => `${document.getElementById('messageTitle').textContent} | ${document.getElementById('messageText').textContent}`;
      const fehler = async (f) => { try { await f(); return 'nicht abgelehnt'; } catch (e) { return String(e.message); } };
      const anzahl = () => allTransactions().length;
      const pfandCent = (t) => (t.depositRule === 'manual' ? 0 : t.items.reduce((s, i) => s + (i.discountLine ? 0 : (i.deposits || []).reduce((a, d) => a + c(d.price), 0) * i.qty), 0));
      // Reklamation über den Bon auszahlen und abrechnen: [{zeile, qty}] -> gebuchter Bon
      const erstatten = async (bon, was) => { leeren(); await kcReklamationBuchenPosten(was.map((w) => ({ bonId: bon.transactionId, bonZeile: w.zeile, qty: w.qty })), 'Kalt ausgegeben', 'auszahlung', null); const rec = await completeSale('cash', { silent: true }); zu(); return rec; };
      const allesErstatten = async (bon, stueckweise) => { const recs = []; for (const z of kcReklamationBonZeilen(bon)) for (const q of (stueckweise ? Array(z.offen).fill(1) : [z.offen])) if (q && z.betragFuer(q) > 0) recs.push(await erstatten(bon, [{ zeile: z.key, qty: q }])); return recs; };
      const ware = PRODUCTS.filter((x) => x.category !== 'Pfand' && Number(x.price) >= 2 && !x.isFreieZahlung && !/pfand|wertmarke/i.test(`${x.id} ${x.name}`) && !x.optionGroup && Number.isFinite(Number(x.taxRate)) && x.taxRate !== '' && x.taxRate !== null);
      const A = ware[0], B = ware.find((x) => x.id !== A.id && Number(x.taxRate) !== Number(A.taxRate)) || ware[1], C = ware.find((x) => x.id !== A.id && x.id !== B.id);
      aus.artikel = [A, B, C].map((x) => `${x.id} ${c(x.price)} ${x.taxRate}%`);

      // —— K1 Storno nach Reklamation ——
      leeren(); dazu(A, 2); const bon1 = await verkaufen();
      const z1 = kcReklamationBonZeilen(bon1)[0];
      const rek1 = await erstatten(bon1, [{ zeile: z1.key, qty: 1 }]);
      let n = anzahl();
      aus.k1Storno = await fehler(() => reverseCompletedTransaction(bon1, 'Test')); zu();
      aus.k1StornoNichts = anzahl() === n; aus.k1Bon = String(bon1.bon); aus.k1RekBon = String(rek1.bon);
      // Bedienung: Hauptverwalter tippt „Stornieren“ -> Meldung statt Rückfrage
      const rolle = state.role, sitzung = adminSession; state.role = 'superadmin'; adminSession = { sessionId: 'T', valid: true };
      zu(); requestCompletedReversal(bon1.bon); aus.k1Fenster = meldung(); zu();
      aus.k1FensterNichts = anzahl() === n;
      // Gegenprobe: erst die Reklamation stornieren, dann den Bon
      const g1 = await reverseCompletedTransaction(rek1, 'Test'); zu();
      aus.k1RekStorniert = !!g1 && c(g1.due) === -c(rek1.due);
      aus.k1OffenWieder = kcReklamationBonZeilen(bon1)[0].offen;
      const g2 = await reverseCompletedTransaction(bon1, 'Test'); zu();
      aus.k1DannStorno = !!g2 && c(g2.due) === -c(bon1.due);
      // Gegenprobe: nicht reklamierter Bon – Storno wie bisher (auch über die Bedienung)
      leeren(); dazu(B, 1); const bon2 = await verkaufen();
      n = anzahl(); zu();
      { const frage = window.prompt; window.prompt = () => 'Fehlbuchung'; try { requestCompletedReversal(bon2.bon); } finally { window.prompt = frage; } }   // Grund-Abfrage beantwortet der Test
      aus.k1NormalFrage = document.getElementById('confirmDialog').open && document.getElementById('confirmTitle').textContent === 'Gebuchten Bon stornieren' && !document.getElementById('messageDialog').open;
      document.getElementById('confirmAction').click();
      for (let i = 0; i < 400 && anzahl() === n; i++) await new Promise((f) => setTimeout(f, 50));
      const g3 = allTransactions().find((t) => t.type === 'reversal' && t.originalTransactionId === bon2.transactionId); zu();
      aus.k1NormalStorno = !!g3 && c(g3.due) === -c(bon2.due) && anzahl() === n + 1;
      state.role = rolle; adminSession = sitzung;
      // Buchung lehnt stornierten Bon ab (nicht nur die Auswahlliste)
      aus.k1Storniert = await fehler(() => kcReklamationBuchenPosten([{ bonId: bon2.transactionId, bonZeile: bon2.items[0].key, qty: 1 }], 'Verbrannt', 'auszahlung', null));
      aus.k1StorniertErsatz = await fehler(() => kcReklamationBuchenPosten([{ bonId: bon2.transactionId, bonZeile: bon2.items[0].key, qty: 1 }], 'Verbrannt', 'ersatz', null));
      aus.k1KorbLeer = state.cart.length === 0;
      // Personal-Bon
      leeren(); dazu(B, 1); const bonP = await completeSale('internal-personal', { type: 'personal', silent: true }); zu();
      aus.k1PersonalBon = !!bonP && bonP.type;
      aus.k1Personal = bonP ? await fehler(() => kcReklamationBuchenPosten([{ bonId: bonP.transactionId, bonZeile: bonP.items[0].key, qty: 1 }], 'Verbrannt', 'auszahlung', null)) : 'kein Personal-Bon';
      aus.k1PersonalInListe = !!bonP && kcReklamationBons().some((b) => b.id === bonP.transactionId);
      // Im offenen Bon vorgemerkt -> kein Storno
      leeren(); dazu(A, 1); const bon3 = await verkaufen();
      leeren(); await kcReklamationBuchenPosten([{ bonId: bon3.transactionId, bonZeile: bon3.items[0].key, qty: 1 }], 'Kalt ausgegeben', 'auszahlung', null);
      aus.k1Vorgemerkt = await fehler(() => reverseCompletedTransaction(bon3, 'Test')); zu();
      // Der offene Bon wird beiseitegelegt (wie Parken), der Original-Bon storniert, dann soll abgerechnet werden -> abgelehnt
      const geparkt = state.cart; state.cart = [];
      const g4 = await reverseCompletedTransaction(bon3, 'Test'); zu(); aus.k1ParkStorno = !!g4;
      state.cart = geparkt; n = anzahl(); zu();
      const nachStorno = await completeSale('cash', { silent: true }); aus.k1VorBuchen = { ergebnis: nachStorno, text: meldung(), nichts: anzahl() === n, korb: state.cart.length }; zu();
      // Menge: 1 gekauft, einmal vorgemerkt und beiseitegelegt, einmal ausgezahlt, dann der beiseitegelegte Bon -> abgelehnt
      leeren(); dazu(A, 1); const bon4 = await verkaufen();
      leeren(); await kcReklamationBuchenPosten([{ bonId: bon4.transactionId, bonZeile: bon4.items[0].key, qty: 1 }], 'Kalt ausgegeben', 'auszahlung', null);
      const geparkt2 = state.cart; state.cart = [];
      const erste = await erstatten(bon4, [{ zeile: bon4.items[0].key, qty: 1 }]); aus.k1ErsteAuszahlung = !!erste && c(erste.due) < 0;
      state.cart = geparkt2; n = anzahl(); zu();
      const doppelt = await completeSale('cash', { silent: true }); aus.k1Doppelt = { ergebnis: doppelt, text: meldung(), nichts: anzahl() === n, korb: state.cart.length }; zu(); leeren();

      // —— K2 Kombi mit gemischten Steuersätzen ——
      const pakete = activePackageProducts(); let kombi = null;
      for (const pk of pakete) { leeren(); addConfiguredProduct(pk, null); const probe = kcMitSteuersatz(JSON.parse(JSON.stringify(state.cart[0]))); if (new Set((probe.components || []).map((k) => k.taxRate)).size > 1 && (probe.components || []).every((k) => Number.isFinite(k.taxRate))) { kombi = pk; break; } }
      leeren(); aus.k2Kombi = kombi ? `${kombi.name} ${c(kombi.price)}` : null;
      if (kombi) {
        // a) 2 Stück, volle Erstattung
        leeren(); addConfiguredProduct(kombi, null); addConfiguredProduct(kombi, null); const bonK = await verkaufen();
        const zK = kcReklamationBonZeilen(bonK)[0];
        const rekK = await erstatten(bonK, [{ zeile: zK.key, qty: 2 }]);
        aus.k2a = { bon: bonK, rek: [rekK], schlank: kcSchlankerBon(rekK), ware: c(bonK.due) - pfandCent(bonK), zeile: rekK.items.map((i) => ({ id: i.id, satz: i.taxRate, gew: i.satzGewichte, betrag: c(i.lineTotal) })) };
        // b) mit Bon-Rabatt, erst 1 von 2, dann der Rest
        leeren(); addConfiguredProduct(kombi, null); addConfiguredProduct(kombi, null); dazu(A, 1); state.discount = { percent: 15, reason: 'Test', note: '', keys: [] };
        const bonR = await verkaufen(); const zR = kcReklamationBonZeilen(bonR).find((z) => z.id === kombi.id);
        const t1 = await erstatten(bonR, [{ zeile: zR.key, qty: 1 }]);
        const restlich = await allesErstatten(bonR, false);
        aus.k2b = { bon: bonR, teil: [t1], rek: [t1, ...restlich], schlank: kcSchlankerBon(t1), ware: c(bonR.due) - pfandCent(bonR) };
      }

      // —— K4 Bon-Rabatt über drei Zeilen ——
      aus.k4 = [];
      for (const pct of [1, 5, 10, 33]) for (const stueckweise of [false, true]) {
        leeren(); dazu(A, 1); dazu(B, 1); dazu(C, stueckweise ? 3 : 1); state.discount = { percent: pct, reason: 'Test', note: '', keys: [] };
        const bon = await verkaufen(), z = kcReklamationBonZeilen(bon), recs = await allesErstatten(bon, stueckweise);
        aus.k4.push({ pct, stueckweise, bon, recs, ware: c(bon.due) - pfandCent(bon), erstattbar: z.reduce((s, x) => s + x.erstattbarCents, 0), bezahlt: z.reduce((s, x) => s + x.bezahltCents, 0), ausgezahlt: -recs.reduce((s, x) => s + c(x.due), 0), offen: kcReklamationBonZeilen(bon).reduce((s, x) => s + x.offen, 0) });
      }
      // Das Beispiel aus der Prüfung: drei Zeilen zu je 3,50 €, 1 % und 5 %
      const gleich = PRODUCTS.filter((x) => c(x.price) === 350 && x.category !== 'Pfand' && !x.isFreieZahlung && !/pfand|wertmarke/i.test(`${x.id} ${x.name}`));
      aus.k4Beispiel = [];
      if (gleich.length >= 3) for (const pct of [1, 5]) { leeren(); gleich.slice(0, 3).forEach((x) => dazu(x, 1)); state.discount = { percent: pct, reason: 'Test', note: '', keys: [] }; const bon = await verkaufen(), z = kcReklamationBonZeilen(bon); aus.k4Beispiel.push({ pct, ware: c(bon.due) - pfandCent(bon), erstattbar: z.reduce((s, x) => s + x.erstattbarCents, 0), zeilen: z.map((x) => x.erstattbarCents) }); }

      // —— K3 Gutschein-Anteil nicht bar ——
      const gutscheinBon = async (bauen, betrag) => { leeren(); bauen(); const g = KCGutschein.ausstellen(betrag, 'gutschein'); const an = kcGutscheinAnrechnen(g.code, g.balance); const bon = await verkaufen(); return { bon, code: g.code, an }; };
      const mitPfand = PRODUCTS.find((x) => { if (x.category === 'Pfand' || !(Number(x.price) > 2) || x.optionGroup || x.isFreieZahlung || /pfand|wertmarke/i.test(`${x.id} ${x.name}`)) return false; leeren(); try { addConfiguredProduct(x, null); } catch (e) { return false; } return state.cart.length === 1 && (state.cart[0].deposits || []).length > 0; });
      const ohnePfand = ware.find((x) => { leeren(); addConfiguredProduct(x, null); return (state.cart[0].deposits || []).length === 0; }) || null; leeren();
      aus.k3Artikel = [mitPfand && `${mitPfand.id} ${c(mitPfand.price)}`, ohnePfand && `${ohnePfand.id} ${c(ohnePfand.price)}`];
      if (ohnePfand) {
        // a) Teilzahlung: 2 € Gutschein auf 1 Artikel ohne Pfand
        const a = await gutscheinBon(() => dazu(ohnePfand, 1), 2);
        const za = kcReklamationBonZeilen(a.bon)[0];
        aus.k3a = { an: a.an && a.an.ok, preis: c(ohnePfand.price), due: c(a.bon.due), zeile: { bezahlt: za.bezahltCents, gutschein: za.gutscheinCents, bar: za.erstattbarCents }, liste: (kcReklamationBons().find((b) => b.id === a.bon.transactionId) || {}) };
        aus.k3a.liste = { gutschein: aus.k3a.liste.gutscheinCents, bar: aus.k3a.liste.erstattbarCents };
        const saldoVor = KCGutschein.finde(a.code).balance;
        const ra = await erstatten(a.bon, [{ zeile: za.key, qty: 1 }]);
        aus.k3a.rek = ra; aus.k3a.bon = a.bon; aus.k3a.saldoGleich = KCGutschein.finde(a.code).balance === saldoVor; aus.k3a.satzWare = a.bon.items[0].taxRate;
        // b) drei Zeilen + Rabatt + Gutschein 3,33 €: Summe der Erstattungen = bar bezahlter Warenbetrag
        const b = await gutscheinBon(() => { dazu(A, 1); dazu(B, 2); dazu(C, 1); state.discount = { percent: 10, reason: 'Test', note: '', keys: [] }; }, 3.33);
        const zb = kcReklamationBonZeilen(b.bon), recsB = await allesErstatten(b.bon, true);
        aus.k3b = { due: c(b.bon.due), pfand: pfandCent(b.bon), bezahlt: zb.reduce((s, x) => s + x.bezahltCents, 0), gutschein: zb.reduce((s, x) => s + x.gutscheinCents, 0), bar: zb.reduce((s, x) => s + x.erstattbarCents, 0), ausgezahlt: -recsB.reduce((s, x) => s + c(x.due), 0), jeZeile: zb.map((x) => x.bezahltCents - x.gutscheinCents === x.erstattbarCents && x.erstattbarCents >= 0) };
        // c) ganz mit Gutschein bezahlt (Zahlart Gutschein)
        leeren(); dazu(ohnePfand, 1); const gc = KCGutschein.ausstellen(50, 'gutschein'); const bonV = await verkaufen('voucher', { voucherCode: gc.code });
        const zc = kcReklamationBonZeilen(bonV)[0];
        aus.k3c = { methode: bonV.method, zeile: { bezahlt: zc.bezahltCents, gutschein: zc.gutscheinCents, bar: zc.erstattbarCents, offen: zc.offen }, inListe: kcReklamationBons().some((x) => x.id === bonV.transactionId) };
        leeren(); n = anzahl();
        aus.k3c.auszahlung = await fehler(() => kcReklamationBuchenPosten([{ bonId: bonV.transactionId, bonZeile: zc.key, qty: 1 }], 'Verbrannt', 'auszahlung', null));
        aus.k3c.korbLeer = state.cart.length === 0 && anzahl() === n;
        // Fenster: Hinweis am Bon, Kachel, AUSZAHLUNG gesperrt, ERSATZ geht
        leeren(); KCReklamation.oeffnen();
        const E = document.getElementById('kcReklamationEbene'), klick = (s) => { const k = E.querySelector(s); if (k) k.click(); return !!k; };
        klick('[data-rek-bonaktion="liste"]');
        aus.k3c.listeText = (E.querySelector(`[data-rek-bon="${bonV.transactionId}"]`) || {}).textContent || '';
        aus.k3c.listeWaehlbar = !(E.querySelector(`[data-rek-bon="${bonV.transactionId}"]`) || { disabled: true }).disabled;
        klick(`[data-rek-bon="${bonV.transactionId}"]`);
        aus.k3c.hinweis = (E.querySelector('[data-rek-gutschein]') || {}).textContent || '';
        aus.k3c.kachel = (E.querySelector('[data-rek-gutschein-zeile]') || {}).textContent || '';
        klick('[data-rek-plus="@0"]'); klick('[data-rek-weiter]'); klick('[data-rek-grund]');
        const knopf = E.querySelector('[data-rek-ergebnis="auszahlung"]');
        aus.k3c.knopfGesperrt = !!knopf && knopf.disabled; aus.k3c.knopfText = knopf ? knopf.textContent : '';
        klick('[data-rek-ergebnis="auszahlung"]'); await new Promise((f) => setTimeout(f, 300));
        aus.k3c.nichtsNachKlick = state.cart.length === 0 && !E.hidden;
        n = anzahl(); klick('[data-rek-ergebnis="ersatz"]');
        for (let i = 0; i < 200 && !E.hidden; i++) await new Promise((f) => setTimeout(f, 50));
        zu(); aus.k3c.ersatz = E.hidden && anzahl() === n + 1 && kcReklamationBonZeilen(bonV)[0].offen === 0;
        // Fenster bei Teilzahlung: Hinweis und gekürzter Betrag
        const d = await gutscheinBon(() => dazu(ohnePfand, 1), 2);
        leeren(); KCReklamation.oeffnen(); klick('[data-rek-bonaktion="liste"]');
        aus.k3d = { listeText: (E.querySelector(`[data-rek-bon="${d.bon.transactionId}"]`) || {}).textContent || '' };
        klick(`[data-rek-bon="${d.bon.transactionId}"]`);
        aus.k3d.hinweis = (E.querySelector('[data-rek-gutschein]') || {}).textContent || ''; aus.k3d.kachel = (E.querySelector('[data-rek-gutschein-zeile]') || {}).textContent || '';
        klick('[data-rek-plus="@0"]'); aus.k3d.summe = (E.querySelector('.kc-rek-summe') || {}).textContent || '';
        klick('[data-rek-weiter]'); klick('[data-rek-grund]');
        aus.k3d.knopf = (E.querySelector('[data-rek-ergebnis="auszahlung"]') || {}).textContent || ''; aus.k3d.knopfFrei = !(E.querySelector('[data-rek-ergebnis="auszahlung"]') || { disabled: true }).disabled;
        klick('[data-rek-ergebnis="auszahlung"]');
        for (let i = 0; i < 200 && !E.hidden; i++) await new Promise((f) => setTimeout(f, 50));
        aus.k3d.korb = state.cart.map((x) => c(x.price) * x.qty); aus.k3d.soll = c(ohnePfand.price) - 200; leeren();
      }
      if (mitPfand) {
        // e) Pfand auf dem Bon: Gutschein gilt zuerst für die Ware. Ware + Pfand, Gutschein 2 €.
        const e = await gutscheinBon(() => dazu(mitPfand, 1), 2), ze = kcReklamationBonZeilen(e.bon)[0];
        aus.k3e = { preis: c(mitPfand.price), pfand: pfandCent(e.bon), due: c(e.bon.due), bar: ze.erstattbarCents, gutschein: ze.gutscheinCents };
      }
      // Gegenproben: Bon ohne Gutschein voll; ohne Bon Normalpreis
      leeren(); dazu(A, 1); const bonG = await verkaufen(), zG = kcReklamationBonZeilen(bonG)[0];
      const [ohneBon] = kcReklamationPostenAufloesen([{ id: A.id, qty: 1 }]);
      aus.gegen = { preis: c(A.price), bar: zG.erstattbarCents, gutschein: zG.gutscheinCents, betrag: zG.betragFuer(1), ohneBon: ohneBon.cents };
      leeren(); await kcReklamationBuchenPosten([{ id: A.id, qty: 1 }], 'Kalt ausgegeben', 'auszahlung', null);
      aus.gegen.korbOhneBon = state.cart.map((x) => ({ preis: c(x.price), bezug: !!(x.complaint && x.complaint.bonTransactionId) }));
      const recOhne = await completeSale('cash', { silent: true }); zu(); aus.gegen.ohneBonGebucht = !!recOhne && c(recOhne.due) === -c(A.price) && recOhne.items[0].taxRate === Number(A.taxRate);

      // —— K5 Steuersatz des Original-Bons ——
      leeren(); dazu(A, 2); const bon5 = await verkaufen(); const alt = A.taxRate, neu = Number(alt) === 7 ? 19 : 7;
      A.taxRate = neu;
      const rek5 = await erstatten(bon5, [{ zeile: bon5.items[0].key, qty: 1 }]);
      leeren(); await kcReklamationBuchenPosten([{ id: A.id, qty: 1 }], 'Kalt ausgegeben', 'auszahlung', null); const rek5o = await completeSale('cash', { silent: true }); zu();
      A.taxRate = alt;
      aus.k5 = { bon: Number(bon5.items[0].taxRate), neu, mitBon: rek5 && rek5.items[0].taxRate, ohneBon: rek5o && rek5o.items[0].taxRate, liste: [bon5, rek5] };

      // —— K6 Bon-Suche ——
      {
        leeren(); dazu(B, 1); const bon6 = await verkaufen();
        leeren(); KCReklamation.oeffnen();
        const E = document.getElementById('kcReklamationEbene'), klick = (s) => { const k = E.querySelector(s); if (k) k.click(); return !!k; };
        const suche = (text) => { const f = E.querySelector('#kcRekBonSuche'); f.value = text; return f.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); };
        klick('[data-rek-bonaktion="liste"]');
        aus.k6 = { feld: E.querySelector('#kcRekBonSuche').getAttribute('inputmode'), vorher: E.querySelectorAll('[data-rek-bon]').length };
        const nichtVerhindert = suche(String(Number(String(bon6.bon).replace(/\D/g, ''))));
        aus.k6.enter = [...E.querySelectorAll('[data-rek-bon]')].map((x) => x.dataset.rekBon); aus.k6.soll = bon6.transactionId; aus.k6.verhindert = !nichtVerhindert;
        aus.k6.wertBleibt = E.querySelector('#kcRekBonSuche').value;
        suche('999999'); aus.k6.unbekannt = E.querySelectorAll('[data-rek-bon]').length + ' ' + ((E.querySelector('.kc-rek-leer') || {}).textContent || '');
        // Gegenprobe: der Knopf „Suchen“ geht weiter
        E.querySelector('#kcRekBonSuche').value = String(bon6.bon); klick('[data-rek-bonaktion="suchen"]');
        aus.k6.knopf = [...E.querySelectorAll('[data-rek-bon]')].map((x) => x.dataset.rekBon);
        KCReklamation.schliessen();
        // Übungsmodus
        const warUebung = state.master.trainingMode; state.master.trainingMode = true;
        leeren(); dazu(B, 1); const bonT = await verkaufen();
        aus.k6.uebBon = String(bonT.bon); aus.k6.uebIstUebung = bonT.training === true;
        leeren(); KCReklamation.oeffnen(); klick('[data-rek-bonaktion="liste"]');
        aus.k6.uebFeld = E.querySelector('#kcRekBonSuche').getAttribute('inputmode'); aus.k6.uebPlatz = E.querySelector('#kcRekBonSuche').getAttribute('placeholder');
        suche(String(bonT.bon)); aus.k6.uebVoll = [...E.querySelectorAll('[data-rek-bon]')].map((x) => x.dataset.rekBon);
        suche(String(Number(String(bonT.bon).replace(/\D/g, '')))); aus.k6.uebKurz = [...E.querySelectorAll('[data-rek-bon]')].map((x) => x.dataset.rekBon);
        suche('t-' + String(bonT.bon).replace(/\D/g, '')); aus.k6.uebKlein = [...E.querySelectorAll('[data-rek-bon]')].map((x) => x.dataset.rekBon);
        aus.k6.uebSoll = bonT.transactionId;
        KCReklamation.schliessen(); leeren(); state.master.trainingMode = warUebung;
      }

      // —— K7 offenes Reklamationsfenster ist keine Ruhepause ——
      {
        leeren(); const echt = Date.now; Date.now = () => echt() + 10 * 60000;   // „seit 10 Minuten niemand am Bildschirm“
        try {
          const E0 = document.getElementById('kcReklamationEbene');
          aus.k7 = { status: !!(window.KCProgrammVersion && KCProgrammVersion.status), zu: KCProgrammVersion.status().ruhig, sichtbar: !document.hidden, andere: [...document.querySelectorAll('dialog[open], .modal.open, .modal.is-open, [aria-modal="true"]:not([hidden])')].map((x) => x.id || x.className) };
          KCReklamation.oeffnen();
          aus.k7.offen = KCProgrammVersion.status().ruhig; aus.k7.modal = E0.getAttribute('aria-modal'); aus.k7.rolle = E0.getAttribute('role');
          KCReklamation.schliessen();
          aus.k7.wiederZu = KCProgrammVersion.status().ruhig;
        } finally { Date.now = echt; }
      }
      leeren();
      return aus;
    });

    // —— K1 ——
    pr(`${seite}: K1 Storno nach Reklamation abgelehnt, mit Klartext und Bonnummern`, new RegExp(`^Von Bon ${r.k1Bon} wurde schon reklamiert\\. Erst die Reklamation \\(Bon ${r.k1RekBon}\\) stornieren, dann den Bon\\.$`).test(r.k1Storno) && r.k1StornoNichts, r.k1Storno);
    pr(`${seite}: K1 Bedienung – „Stornieren“ zeigt die Meldung, nichts gebucht`, /^Storno nicht möglich \| Von Bon .* wurde schon reklamiert/.test(r.k1Fenster) && r.k1FensterNichts, r.k1Fenster);
    pr(`${seite}: K1 Gegenprobe – erst Reklamation stornieren, dann geht der Bon`, r.k1RekStorniert && r.k1OffenWieder === 2 && r.k1DannStorno, JSON.stringify([r.k1RekStorniert, r.k1OffenWieder, r.k1DannStorno]));
    pr(`${seite}: K1 Gegenprobe – nicht reklamierter Bon wird wie bisher storniert`, r.k1NormalFrage && r.k1NormalStorno, JSON.stringify([r.k1NormalFrage, r.k1NormalStorno]));
    pr(`${seite}: K1 Buchung lehnt stornierten Bon ab (Auszahlung und Ersatz), Warenkorb bleibt leer`, /ist storniert/.test(r.k1Storniert) && /ist storniert/.test(r.k1StorniertErsatz) && r.k1KorbLeer, `${r.k1Storniert} / ${r.k1StorniertErsatz}`);
    pr(`${seite}: K1 Buchung lehnt Personal-Bon ab, er steht nicht in der Liste`, r.k1PersonalBon === 'personal' && /Personal-\/Helfer-Bon/.test(r.k1Personal) && r.k1PersonalInListe === false, `${r.k1PersonalBon}: ${r.k1Personal}`);
    pr(`${seite}: K1 im offenen Bon vorgemerkt – Storno abgelehnt`, /Erstattung im offenen Bon vorgemerkt/.test(r.k1Vorgemerkt), r.k1Vorgemerkt);
    pr(`${seite}: K1 vor dem Abrechnen: Original inzwischen storniert – nichts gebucht, Klartext, Warenkorb bleibt`, r.k1ParkStorno && r.k1VorBuchen.ergebnis === false && /^Reklamation \| Bon .* ist storniert .*Reklamations-Zeile aus dem Bon löschen – es wurde nichts gebucht\.$/.test(r.k1VorBuchen.text) && r.k1VorBuchen.nichts && r.k1VorBuchen.korb === 1, JSON.stringify(r.k1VorBuchen));
    pr(`${seite}: K1 vor dem Abrechnen: Menge schon ausgezahlt – nichts gebucht, Klartext`, r.k1ErsteAuszahlung && r.k1Doppelt.ergebnis === false && /mehr reklamiert als gekauft \(2 von 1\)/.test(r.k1Doppelt.text) && r.k1Doppelt.nichts && r.k1Doppelt.korb === 1, JSON.stringify(r.k1Doppelt));

    // —— K2 ——
    if (r.k2Kombi) {
      const a = r.k2a, gew = a.zeile[0] && a.zeile[0].gew;
      pr(`${seite}: K2 Kombi (${r.k2Kombi}) – Erstattungszeile trägt die Sätze des Bons in Cent`, a.zeile.length === 1 && /^REFUND-/.test(a.zeile[0].id) && Array.isArray(gew) && gew.length > 1 && gew.reduce((s, x) => s + x[1], 0) === -a.zeile[0].betrag && -a.zeile[0].betrag === a.ware, JSON.stringify(a.zeile));
      pr(`${seite}: K2 nach voller Erstattung bleibt je Steuersatz nur das Pfand, nichts „ohne Steuersatz“`, mw([a.bon, ...a.rek]) === pfandText(a.bon) && !/ohne/.test(mw([a.bon, ...a.rek])), `vorher ${mw([a.bon])} · nachher ${mw([a.bon, ...a.rek])} · Pfand ${pfandText(a.bon)}`);
      const imp = (liste) => SI.unpack(SI.pack(liste.map((x) => SI.transaction(x))));
      pr(`${seite}: K2 PC-Manager-Sicht (Import, kompakter Speicher) rechnet gleich`, mw(imp([a.bon, ...a.rek])) === pfandText(a.bon) && mw(imp([a.bon, a.schlank])) === pfandText(a.bon), `${mw(imp([a.bon, ...a.rek]))} / schlank ${mw(imp([a.bon, a.schlank]))}`);
      const vd = DX.vorgangsdaten('bon', a.rek[0]), vdImp = DX.vorgangsdaten('bon', imp(a.rek)[0]), sollVd = (() => { const t = MW.bon(a.rek[0]); const z = (s) => (t.saetze.find((x) => x.satz === s) || { brutto: 0 }).brutto.toFixed(2); return `Beleg^${z(19)}_${z(7)}_0.00_0.00_0.00^${(c(a.rek[0].due) / 100).toFixed(2)}:Bar`; })();
      pr(`${seite}: K2 Finanzamt-Export: Vorgangsdaten des Erstattungsbons vorhanden und richtig`, vd !== null && vd === sollVd && vdImp === sollVd, `${vd} / Import ${vdImp} / Soll ${sollVd}`);
      const b = r.k2b;
      pr(`${seite}: K2 mit Bon-Rabatt, Teilmenge 1 von 2: Sätze an der Zeile, Vorgangsdaten vorhanden`, b.teil[0].items.every((i) => Array.isArray(i.satzGewichte) && i.satzGewichte.reduce((s, x) => s + x[1], 0) === -c(i.lineTotal)) && DX.vorgangsdaten('bon', b.teil[0]) !== null && DX.vorgangsdaten('bon', imp([b.schlank])[0]) !== null && !/ohne/.test(mw(b.teil)), `${mw(b.teil)} · ${DX.vorgangsdaten('bon', b.teil[0])}`);
      pr(`${seite}: K2 mit Bon-Rabatt, alles erstattet: je Steuersatz bleibt nur das Pfand (Kasse und Import)`, mw([b.bon, ...b.rek]) === pfandText(b.bon) && mw(imp([b.bon, ...b.rek])) === pfandText(b.bon) && -b.rek.reduce((s, x) => s + c(x.due), 0) === b.ware, `vorher ${mw([b.bon])} · nachher ${mw([b.bon, ...b.rek])} · Pfand ${pfandText(b.bon)}`);
    } else pr(`${seite}: K2 – keine Kombi mit verschiedenen Steuersätzen im Stamm (NICHT geprüft)`, false);

    // —— K4 ——
    const k4schlecht = r.k4.filter((x) => !(x.erstattbar === x.ware && x.bezahlt === x.ware && x.ausgezahlt === x.ware && x.offen === 0 && mw([x.bon, ...x.recs]) === pfandText(x.bon)));
    pr(`${seite}: K4 drei Zeilen (${r.artikel.join(' | ')}), Bon-Rabatt 1/5/10/33 %, ganz und stückweise: Erstattung = bezahlte Ware, je Steuersatz 0 Rest`, r.k4.length === 8 && k4schlecht.length === 0, k4schlecht.map((x) => `${x.pct}%${x.stueckweise ? ' stückw.' : ''}: Ware ${x.ware} erstattbar ${x.erstattbar} ausgezahlt ${x.ausgezahlt} · ${mw([x.bon, ...x.recs])} statt ${pfandText(x.bon)}`).join(' ; ') || r.k4.map((x) => x.ware).join(','));
    if (r.k4Beispiel.length) pr(`${seite}: K4 Beispiel der Prüfung (3 × 3,50 €): 1 % -> 10,40 €, 5 % -> 10,00 €`, r.k4Beispiel.every((x) => x.erstattbar === x.ware) && r.k4Beispiel[0].ware === 1040 && r.k4Beispiel[1].ware === 1000, JSON.stringify(r.k4Beispiel));
    else pr(`${seite}: K4 Beispiel 3 × 3,50 € – keine drei Artikel zu 3,50 € im Stamm (nicht geprüft)`, true);

    // —— K3 ——
    if (r.k3a) {
      const a = r.k3a;
      pr(`${seite}: K3 Teilzahlung 2,00 € Gutschein: erstattbar ist nur der bar bezahlte Rest`, a.an && a.due === a.preis - 200 && a.zeile.bezahlt === a.preis && a.zeile.gutschein === 200 && a.zeile.bar === a.preis - 200 && a.liste.gutschein === 200 && a.liste.bar === a.preis - 200, JSON.stringify([a.preis, a.due, a.zeile, a.liste]));
      pr(`${seite}: K3 Auszahlung = bar bezahlter Betrag, Steuersatz wie Original, Gutschein wird nicht aufgeladen`, !!a.rek && c(a.rek.due) === -(a.preis - 200) && c(a.rek.payout) === a.preis - 200 && a.rek.items[0].taxRate === a.satzWare && a.saldoGleich, a.rek ? `${c(a.rek.due)} Satz ${a.rek.items[0].taxRate}/${a.satzWare} Saldo gleich ${a.saldoGleich}` : 'kein Bon');
      const b = r.k3b;
      pr(`${seite}: K3 drei Zeilen + Rabatt + Gutschein 3,33 €: Summe der Erstattungen = bar bezahlte Ware, nie mehr`, b.gutschein === 333 && b.bar === b.bezahlt - 333 && b.bar === b.due - b.pfand && b.ausgezahlt === b.bar && b.jeZeile.every(Boolean), JSON.stringify(b));
      const k = r.k3c;
      pr(`${seite}: K3 ganz mit Gutschein bezahlt: 0,00 € bar, Auszahlung abgelehnt mit Klartext, nichts im Warenkorb`, k.methode === 'voucher' && k.zeile.bar === 0 && k.zeile.gutschein === k.zeile.bezahlt && k.zeile.offen === 1 && /wurde mit Gutschein bezahlt – keine Barerstattung\. Ersatz ist möglich\./.test(k.auszahlung) && k.korbLeer, JSON.stringify([k.zeile, k.auszahlung]));
      pr(`${seite}: K3 Fenster: Bon bleibt wählbar, Liste und Bon sagen „mit Gutschein bezahlt – keine Barerstattung“`, k.inListe && k.listeWaehlbar && /mit Gutschein bezahlt – keine Barerstattung/.test(k.listeText) && /Davon mit Gutschein bezahlt: .* – wird nicht bar erstattet\. Keine Barerstattung – ERSATZ ist möglich\./.test(k.hinweis) && /bar zurück 0,00/.test(k.kachel), `${k.listeText.replace(/\s+/g, ' ').slice(0, 90)} | ${k.hinweis} | ${k.kachel}`);
      pr(`${seite}: K3 Fenster: AUSZAHLUNG gesperrt mit Begründung, ERSATZ wird gebucht`, k.knopfGesperrt && /Mit Gutschein bezahlt – keine Barerstattung/.test(k.knopfText) && k.nichtsNachKlick && k.ersatz, JSON.stringify([k.knopfGesperrt, k.knopfText, k.nichtsNachKlick, k.ersatz]));
      const d = r.k3d, eur = (cent) => (cent / 100).toFixed(2).replace('.', ',');
      pr(`${seite}: K3 Fenster bei Teilzahlung: Hinweis am Bon, gekürzter Betrag an Kachel, Summe und Knopf, so im Warenkorb`, /mit Gutschein bezahlt: 2,00/.test(d.listeText) && /Davon mit Gutschein bezahlt: 2,00.*wird nicht bar erstattet\. Bar zurück höchstens/.test(d.hinweis) && d.kachel.includes(`bar zurück ${eur(d.soll)}`) && d.summe.includes(eur(d.soll)) && d.knopf.includes(`${eur(d.soll)}`) && d.knopfFrei && d.korb.length === 1 && d.korb[0] === -d.soll, JSON.stringify(d));
    } else pr(`${seite}: K3 – kein Artikel ohne Pfand im Stamm (NICHT geprüft)`, false);
    if (r.k3e) pr(`${seite}: K3 mit Pfand: der Gutschein gilt zuerst für die Ware (bar zurück = Preis − Gutschein, Pfand bleibt außen vor)`, r.k3e.pfand > 0 && r.k3e.due === r.k3e.preis + r.k3e.pfand - 200 && r.k3e.gutschein === 200 && r.k3e.bar === r.k3e.preis - 200, JSON.stringify(r.k3e));
    else pr(`${seite}: K3 mit Pfand – kein Artikel mit Pfand im Stamm (nicht geprüft)`, true);
    pr(`${seite}: Gegenprobe – Bon ohne Gutschein wird voll erstattet`, r.gegen.bar === r.gegen.preis && r.gegen.gutschein === 0 && r.gegen.betrag === r.gegen.preis, JSON.stringify(r.gegen));
    pr(`${seite}: Gegenprobe – Reklamation ohne Bon zum Normalpreis, ohne Bon-Bezug, heutiger Steuersatz`, r.gegen.ohneBon === r.gegen.preis && r.gegen.korbOhneBon.length === 1 && r.gegen.korbOhneBon[0].preis === -r.gegen.preis && r.gegen.korbOhneBon[0].bezug === false && r.gegen.ohneBonGebucht, JSON.stringify(r.gegen));

    // —— K5 ——
    pr(`${seite}: K5 Erstattung mit Bon nimmt den Steuersatz des Bons (${r.k5.bon} %), nicht den heutigen (${r.k5.neu} %)`, r.k5.mitBon === r.k5.bon && r.k5.bon !== r.k5.neu && mw(r.k5.liste) === `${r.k5.bon}:${c(r.k5.liste[0].due) + c(r.k5.liste[1].due)}`, `${r.k5.mitBon} · ${mw(r.k5.liste)}`);
    pr(`${seite}: K5 Gegenprobe – ohne Bon gilt weiter der heutige Satz des Artikels`, r.k5.ohneBon === r.k5.neu, String(r.k5.ohneBon));

    // —— K6 ——
    pr(`${seite}: K6 Eingabetaste sucht den Bon (genau 1 Treffer), Eingabe bleibt stehen`, r.k6.vorher >= 2 && r.k6.enter.length === 1 && r.k6.enter[0] === r.k6.soll && r.k6.verhindert && r.k6.wertBleibt !== '' && r.k6.feld === 'numeric', JSON.stringify([r.k6.vorher, r.k6.enter.length, r.k6.wertBleibt, r.k6.feld]));
    pr(`${seite}: K6 unbekannte Nummer: Klartext; Gegenprobe – Knopf „Suchen“ geht weiter`, /^0 Dieser Bon wurde an dieser Kasse nicht gefunden/.test(r.k6.unbekannt) && r.k6.knopf.length === 1 && r.k6.knopf[0] === r.k6.soll, r.k6.unbekannt);
    pr(`${seite}: K6 Übungsmodus: „${r.k6.uebBon}“, nur die Nummer und Kleinschreibung finden den Übungsbon`, r.k6.uebIstUebung && /^T-/.test(r.k6.uebBon) && [r.k6.uebVoll, r.k6.uebKurz, r.k6.uebKlein].every((l) => l.length === 1 && l[0] === r.k6.uebSoll) && r.k6.uebFeld === 'text' && /T-000001/.test(r.k6.uebPlatz), JSON.stringify([r.k6.uebVoll.length, r.k6.uebKurz.length, r.k6.uebKlein.length, r.k6.uebFeld, r.k6.uebPlatz]));

    // —— K7 ——
    pr(`${seite}: K7 offenes Reklamationsfenster ist keine Ruhepause (aria-modal)`, r.k7.status && r.k7.offen === false && r.k7.modal === 'true' && r.k7.rolle === 'dialog', JSON.stringify(r.k7));
    pr(`${seite}: K7 Gegenprobe – ohne Fenster und Bon ist nach 10 Minuten Ruhe`, r.k7.zu === true && r.k7.wiederZu === true, JSON.stringify(r.k7));
    pr(`${seite}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | '));
  });
  if (!lief) return pr.ende();
  pr.ende();
})();
