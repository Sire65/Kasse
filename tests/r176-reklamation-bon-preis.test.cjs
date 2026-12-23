/* r176 (23.12.2026) – KC-REKLAMATION-BON-PREIS: Reklamation erstattet genau den bezahlten Preis vom Original-Bon
   (Entscheidung Betreiber 23.12.2026). Im Browser, Kasse und Schulungskasse.  Aufruf: node tests/r176-reklamation-bon-preis.test.cjs
   R1 Happy Hour: gekauft zum Aktionspreis, reklamiert nach der Aktion -> ausgezahlt wird der Aktionspreis.
      Gegenprobe: ohne Bon gilt weiter der heutige Normalpreis (alter Weg, unverändert).
   R2 Bon-Rabatt und Positionsrabatt: erstattet wird der Preis nach Rabatt; Teil-Reklamationen ergeben zusammen genau den bezahlten Betrag.
   R3 Nie mehr als gekauft: zu große Menge wird abgelehnt; nach der Auszahlung ist die Bon-Zeile verbraucht.
   R4 Stornierte Bons, Ersatz-Bons und Konto-Bons stehen nicht zur Wahl. Pfand wird nicht erstattet.
   R5 Bedienung: „Bon des Kunden wählen“ -> Bon -> Artikel antippen -> Auszahlung; Bon-Bezug steht an der Zeile und im Protokoll.
   R6 Ersatz mit Bon verbraucht die Bon-Zeile ebenfalls. */
'use strict';
const H = require('./hilfe-kasse-browser.cjs');
const pr = H.pruefer(8);

(async () => {
  for (const d of ['pos', 'schulung/pos']) {
    pr(`${d}: Reklamation 0.4.0 in Modul, Seite und Zwischenspeicher`, H.lies(d + '/kc-reklamation.js').includes("version: '0.4.0'") && H.lies(d + '/index.html').includes('kc-reklamation.js?build=0.4.0') && H.lies(d + '/service-worker.js').includes('kc-reklamation.js?build=0.4.0'));
    pr(`${d}: Feature-ID im Programm`, H.lies(d + '/app.js').includes('KC-REKLAMATION-BON-PREIS') && H.lies(d + '/kc-reklamation.js').includes('KC-REKLAMATION-BON-PREIS'));
  }
  pr('Test läuft in der Kassen-Prüfung (CI)', H.lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/r176-reklamation-bon-preis.test.cjs'));
  pr('Beschreibung vorhanden', H.lies('ENTSCHEIDUNGEN_23_12.md').includes('KC-REKLAMATION-BON-PREIS'));

  const lief = await H.mitKasse(['pos', 'schulung/pos'], async (p, seite, js) => {
    const r = await p.evaluate(async () => {
      const zu = () => document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } });
      const c = (x) => Math.round(Number(x || 0) * 100), aus = {};
      const leeren = () => { zu(); state.cart = []; resetDiscount(); state.given = 0; };
      const verkaufen = async (methode = 'cash') => { state.given = 500; const rec = await completeSale(methode, { silent: true }); zu(); return rec; };
      const ware = PRODUCTS.filter((x) => x.category !== 'Pfand' && Number(x.price) >= 2 && !x.isFreieZahlung && !/pfand|wertmarke/i.test(`${x.id} ${x.name}`) && !x.optionGroup);
      const A = ware[0], B = ware.find((x) => x.id !== A.id && c(x.price) !== c(A.price)) || ware[1];
      aus.normalA = c(A.price);

      // —— R1 Happy Hour ——
      OFFERS.push(sanitizeOffer({ id: 'T-HH', name: 'Test-Happy-Hour', type: 'happyhour', productIds: [A.id], priceMode: 'fixed', priceValue: 2, startTime: '00:00', endTime: '23:59' }));
      leeren(); addConfiguredProduct(saleProductView(A), null); addConfiguredProduct(saleProductView(A), null);
      aus.hhImKorb = state.cart.map((x) => ({ preis: c(x.price), menge: x.qty, aktion: x.offerId }));
      const bonHH = await verkaufen();
      OFFERS.splice(OFFERS.findIndex((o) => o.id === 'T-HH'), 1);   // Aktion vorbei
      aus.hhBonSumme = c(bonHH.due) - c(bonHH.items.reduce((s, i) => s + (i.deposits || []).reduce((a, d) => a + Number(d.price || 0), 0) * i.qty, 0));
      const zHH = kcReklamationBonZeilen(bonHH);
      aus.hhZeile = zHH.map((z) => ({ bezahlt: z.bezahltCents, gekauft: z.gekauft, offen: z.offen, aktion: z.aktion }));
      const [mitBon] = kcReklamationPostenAufloesen([{ bonId: bonHH.transactionId, bonZeile: zHH[0].key, qty: 1 }]);
      const [ohneBon] = kcReklamationPostenAufloesen([{ id: A.id, qty: 1 }]);
      aus.hhMitBon = mitBon.cents; aus.hhOhneBon = ohneBon.cents;
      // R3: zu viel
      try { kcReklamationPostenAufloesen([{ bonId: bonHH.transactionId, bonZeile: zHH[0].key, qty: 3 }]); aus.zuViel = 'nicht abgelehnt'; } catch (e) { aus.zuViel = String(e.message); }
      // Auszahlung 1 Stück, abrechnen
      leeren(); await kcReklamationBuchenPosten([{ bonId: bonHH.transactionId, bonZeile: zHH[0].key, qty: 1 }], 'Kalt ausgegeben', 'auszahlung', null);
      aus.hhKorb = state.cart.map((x) => ({ preis: c(x.price), menge: x.qty, refund: !!x.refund, ref: x.complaint && x.complaint.reference, bonId: x.complaint && x.complaint.bonTransactionId === bonHH.transactionId, zeile: x.complaint && x.complaint.bonZeile === zHH[0].key }));
      aus.hhVorgemerktOffen = kcReklamationBonZeilen(bonHH)[0].offen;   // im offenen Bon vorgemerkt zählt schon
      const vorProt = safeArray(WITHDRAWAL_KEY).length;
      const ausz = await completeSale('cash', { silent: true }); zu();
      aus.hhAuszahlung = ausz && { due: c(ausz.due), payout: c(ausz.payout), satz: ausz.items[0].taxRate, satzWare: bonHH.items[0].taxRate };
      const prot = safeArray(WITHDRAWAL_KEY).slice(vorProt)[0];
      aus.hhProtokoll = prot && { erstattung: c(prot.erstattungImBon), ref: prot.complaint.reference, bonId: prot.complaint.bonTransactionId === bonHH.transactionId, bezahlt: prot.complaint.bezahlterPreis === true, artikel: prot.complaint.articles.map((a) => ({ total: c(a.total), zeile: a.bonZeile === zHH[0].key })) };
      aus.hhOffenDanach = kcReklamationBonZeilen(bonHH)[0].offen;
      // R6: Ersatz für das zweite Stück verbraucht die Zeile
      leeren(); await kcReklamationBuchenPosten([{ bonId: bonHH.transactionId, bonZeile: zHH[0].key, qty: 1 }], 'Verbrannt', 'ersatz', null); zu();
      aus.hhOffenNachErsatz = kcReklamationBonZeilen(bonHH)[0].offen;
      try { kcReklamationPostenAufloesen([{ bonId: bonHH.transactionId, bonZeile: zHH[0].key, qty: 1 }]); aus.verbraucht = 'nicht abgelehnt'; } catch (e) { aus.verbraucht = String(e.message); }
      aus.hhInListe = kcReklamationBons().some((b) => b.id === bonHH.transactionId);
      aus.ersatzBonInListe = kcReklamationBons().some((b) => readTransactions().concat(readTrainingTransactions ? readTrainingTransactions() : []).find((t) => t.transactionId === b.id && t.method === 'ersatz-reklamation'));

      // —— R2 Rabatte ——
      leeren(); addConfiguredProduct(A, null); addConfiguredProduct(A, null); addConfiguredProduct(A, null); addConfiguredProduct(B, null);
      const zeileA = state.cart.find((x) => x.id === A.id), zeileB = state.cart.find((x) => x.id === B.id);
      zeileB.positionDiscount = { percent: 50, reason: 'Test', note: '' };
      state.discount = { percent: 10, reason: 'Test', note: '', keys: [] };
      aus.rabattSoll = { bon: c(globalDiscountAmount()), position: c(positionDiscountAmount(zeileB)), a: c(zeileA.price) * 3, b: c(zeileB.price) };
      const bonR = await verkaufen();
      const zR = kcReklamationBonZeilen(bonR), zA = zR.find((z) => z.id === A.id), zB = zR.find((z) => z.id === B.id);
      aus.rabatt = { a: zA.bezahltCents, b: zB.bezahltCents, teile: [zA.betragFuer(1), zA.betragFuer(2), zA.betragFuer(3)] };
      // Teil-Reklamation: 1 Stück auszahlen, dann die restlichen 2 – zusammen genau der bezahlte Betrag
      leeren(); await kcReklamationBuchenPosten([{ bonId: bonR.transactionId, bonZeile: zA.key, qty: 1 }], 'Kalt ausgegeben', 'auszahlung', null);
      const t1 = c(state.cart.reduce((s, x) => s + x.price * x.qty, 0)); await completeSale('cash', { silent: true }); zu();
      leeren(); await kcReklamationBuchenPosten([{ bonId: bonR.transactionId, bonZeile: zA.key, qty: 2 }], 'Kalt ausgegeben', 'auszahlung', null);
      const t2 = c(state.cart.reduce((s, x) => s + x.price * x.qty, 0)); aus.teilZeilen = state.cart.map((x) => ({ preis: c(x.price), menge: x.qty })); await completeSale('cash', { silent: true }); zu();
      aus.teilSumme = -(t1 + t2);

      // —— R4 Storno, Konto, Pfand ——
      leeren(); addConfiguredProduct(B, null); const bonS = await verkaufen();
      aus.vorStorno = kcReklamationBons().some((b) => b.id === bonS.transactionId);
      if (!bonS.training) { await reverseCompletedTransaction(bonS, 'Test'); zu(); aus.nachStorno = kcReklamationBons().some((b) => b.id === bonS.transactionId); } else aus.nachStorno = false;
      aus.konto = kcReklamationBons().length === kcReklamationBons().filter((b) => allTransactions().find((t) => t.transactionId === b.id).method !== 'account-charge').length;
      const mitPfand = PRODUCTS.find((x) => { if (x.category === 'Pfand' || !(Number(x.price) > 0) || x.optionGroup || x.isFreieZahlung || /pfand|wertmarke/i.test(`${x.id} ${x.name}`)) return false; leeren(); try { addConfiguredProduct(x, null); } catch (e) { return false; } return state.cart.length === 1 && (state.cart[0].deposits || []).length > 0; });
      if (mitPfand) { leeren(); addConfiguredProduct(mitPfand, null); const pf = (state.cart[0].deposits || []).reduce((s, d) => s + c(d.price), 0); const bonP = await verkaufen(); const zP = kcReklamationBonZeilen(bonP)[0]; aus.pfand = { pfand: pf, bezahlt: zP.bezahltCents, preis: c(mitPfand.price), due: c(bonP.due), zeilen: kcReklamationBonZeilen(bonP).length }; }

      // —— R5 Bedienung ——
      OFFERS.push(sanitizeOffer({ id: 'T-HH2', name: 'Test-Aktion', type: 'offer', productIds: [B.id], priceMode: 'percent', priceValue: 20, startTime: '00:00', endTime: '23:59' }));
      leeren(); addConfiguredProduct(saleProductView(B), null); addConfiguredProduct(saleProductView(B), null); const bonU = await verkaufen();
      OFFERS.splice(OFFERS.findIndex((o) => o.id === 'T-HH2'), 1);
      aus.uSoll = Math.round(c(B.price) * 0.8); aus.uNormal = c(B.price);
      leeren(); KCReklamation.oeffnen();
      const E = document.getElementById('kcReklamationEbene'), klick = (s) => { const k = E.querySelector(s); if (k) k.click(); return !!k; };
      aus.uKnopf = klick('[data-rek-bonaktion="liste"]');
      aus.uListe = [...E.querySelectorAll('[data-rek-bon]')].length;
      aus.uStornoInListe = !!E.querySelector(`[data-rek-bon="${bonS.transactionId}"]`);
      aus.uGewaehlt = klick(`[data-rek-bon="${bonU.transactionId}"]`);
      aus.uKachelText = (E.querySelector('.kc-rek-kachel') || {}).textContent || '';
      klick('[data-rek-plus="@0"]'); klick('[data-rek-plus="@0"]'); klick('[data-rek-plus="@0"]');   // drittes Antippen darf nicht zählen
      aus.uZahl = (E.querySelector('.kc-rek-k-zahl') || {}).textContent;
      aus.uSumme = (E.querySelector('.kc-rek-summe') || {}).textContent;
      klick('[data-rek-weiter]'); klick('[data-rek-grund]');
      aus.uBonFeld = (E.querySelector('#kcRekBon') || {}).value; aus.uBonFeldFest = !!(E.querySelector('#kcRekBon') || {}).readOnly;
      aus.uAuszahlungText = (E.querySelector('[data-rek-ergebnis="auszahlung"]') || {}).textContent;
      klick('[data-rek-ergebnis="auszahlung"]'); await new Promise((f) => setTimeout(f, 400));
      aus.uKorb = state.cart.map((x) => ({ preis: c(x.price), menge: x.qty, ref: x.complaint && x.complaint.reference, bonId: x.complaint && x.complaint.bonTransactionId === bonU.transactionId }));
      aus.uBon = String(bonU.bon); aus.uZu = E.hidden;
      // Gegenprobe im Fenster: ohne Bon steht der heutige Normalpreis da
      leeren(); KCReklamation.oeffnen();
      aus.uOhneBonZeile = !!E.querySelector('[data-rek-bonzeile="ohne"]');
      aus.uKatalog = E.querySelectorAll('.kc-rek-gruppen button').length > 0;
      KCReklamation.schliessen(); leeren();
      return aus;
    });
    const hh = 200;
    pr(`${seite}: R1 in der Happy Hour zum Aktionspreis gekauft (2 × 2,00 €)`, r.hhImKorb.length === 1 && r.hhImKorb[0].preis === hh && r.hhImKorb[0].menge === 2 && r.hhImKorb[0].aktion === 'T-HH' && r.normalA > hh, JSON.stringify([r.hhImKorb, r.normalA]));
    pr(`${seite}: R1 Bon-Zeile nennt den bezahlten Betrag und die Aktion`, r.hhZeile.length === 1 && r.hhZeile[0].bezahlt === 2 * hh && r.hhZeile[0].gekauft === 2 && r.hhZeile[0].offen === 2 && r.hhZeile[0].aktion === 'Test-Happy-Hour', JSON.stringify(r.hhZeile));
    pr(`${seite}: R1 mit Bon wird der Aktionspreis erstattet, nicht der Normalpreis`, r.hhMitBon === hh && r.hhMitBon < r.normalA, `${r.hhMitBon} / normal ${r.normalA}`);
    pr(`${seite}: R1 Gegenprobe – ohne Bon bleibt der heutige Normalpreis`, r.hhOhneBon === r.normalA, String(r.hhOhneBon));
    pr(`${seite}: R1 Minus-Zeile im Bon: −2,00 €, mit Bon-Bezug`, r.hhKorb.length === 1 && r.hhKorb[0].preis === -hh && r.hhKorb[0].menge === 1 && r.hhKorb[0].refund && r.hhKorb[0].bonId && r.hhKorb[0].zeile && !!r.hhKorb[0].ref, JSON.stringify(r.hhKorb));
    pr(`${seite}: R1 Auszahlung 2,00 €, Steuersatz der Ware`, !!r.hhAuszahlung && r.hhAuszahlung.due === -hh && r.hhAuszahlung.payout === hh && r.hhAuszahlung.satz === r.hhAuszahlung.satzWare, JSON.stringify(r.hhAuszahlung));
    pr(`${seite}: R1 Protokoll nennt Bon, Bon-Zeile und „bezahlter Preis“`, !!r.hhProtokoll && r.hhProtokoll.erstattung === hh && r.hhProtokoll.bonId && r.hhProtokoll.bezahlt && r.hhProtokoll.artikel.length === 1 && r.hhProtokoll.artikel[0].total === hh && r.hhProtokoll.artikel[0].zeile, JSON.stringify(r.hhProtokoll));
    pr(`${seite}: R3 mehr als gekauft wird abgelehnt`, /nur noch 2 Stück/.test(r.zuViel), r.zuViel);
    pr(`${seite}: R3 vorgemerkt und ausgezahlt zählt: 2 -> 1 offen`, r.hhVorgemerktOffen === 1 && r.hhOffenDanach === 1, `${r.hhVorgemerktOffen}/${r.hhOffenDanach}`);
    pr(`${seite}: R6 Ersatz verbraucht die Bon-Zeile, danach abgelehnt`, r.hhOffenNachErsatz === 0 && /schon reklamiert/.test(r.verbraucht), `${r.hhOffenNachErsatz} ${r.verbraucht}`);
    pr(`${seite}: R4 Ersatz-Bon steht nicht zur Wahl`, r.ersatzBonInListe === false && r.hhInListe === true);
    const s = r.rabattSoll, aSoll = s.a - Math.round(s.bon * s.a / s.a), bSoll = s.b - s.position;
    pr(`${seite}: R2 Bon-Rabatt 10 % mindert die Erstattung (nur die Zeile ohne Positionsrabatt)`, s.bon > 0 && r.rabatt.a === s.a - s.bon && r.rabatt.a === aSoll, JSON.stringify([s, r.rabatt]));
    pr(`${seite}: R2 Positionsrabatt 50 % mindert die Erstattung dieser Zeile`, s.position > 0 && r.rabatt.b === bSoll, JSON.stringify([s, r.rabatt]));
    pr(`${seite}: R2 Teil-Reklamationen (1 + 2 Stück) ergeben zusammen genau den bezahlten Betrag`, r.teilSumme === r.rabatt.a && r.rabatt.teile[2] === r.rabatt.a, JSON.stringify([r.teilSumme, r.rabatt, r.teilZeilen]));
    pr(`${seite}: R4 stornierter Bon steht nicht zur Wahl`, r.vorStorno === true && r.nachStorno === false, `${r.vorStorno}/${r.nachStorno}`);
    if (r.pfand) pr(`${seite}: R4 Pfand wird nicht erstattet (nur der Warenpreis)`, r.pfand.pfand > 0 && r.pfand.bezahlt === r.pfand.preis && r.pfand.due === r.pfand.preis + r.pfand.pfand && r.pfand.zeilen === 1, JSON.stringify(r.pfand));
    else pr(`${seite}: R4 Pfand – kein Artikel mit Pfand im Stamm (nicht geprüft)`, true);
    pr(`${seite}: R5 Knopf „Bon des Kunden wählen“ und Bon-Liste`, r.uKnopf && r.uListe >= 2 && r.uGewaehlt, JSON.stringify([r.uKnopf, r.uListe, r.uGewaehlt]));
    pr(`${seite}: R5 stornierter Bon fehlt in der Liste`, seite === 'pos' ? r.uStornoInListe === false : true);
    pr(`${seite}: R5 Kachel zeigt „bezahlt“ und die Aktion`, /bezahlt/.test(r.uKachelText) && /Test-Aktion/.test(r.uKachelText) && /noch 2 von 2/.test(r.uKachelText), r.uKachelText.replace(/\s+/g, ' ').slice(0, 120));
    pr(`${seite}: R5 drittes Antippen zählt nicht (nur 2 gekauft)`, String(r.uZahl) === '2', String(r.uZahl));
    pr(`${seite}: R5 Bonnummer steht fest im Feld`, r.uBonFeldFest && Number(r.uBonFeld) === Number(r.uBon) || (r.uBonFeldFest && String(r.uBonFeld).includes(String(r.uBon))), `${r.uBonFeld} / ${r.uBon}`);
    pr(`${seite}: R5 Auszahlung zum Aktionspreis (20 % günstiger) im Bon, mit Bon-Bezug`, r.uKorb.length === 1 && r.uKorb[0].preis === -r.uSoll && r.uKorb[0].menge === 2 && r.uKorb[0].bonId && r.uSoll < r.uNormal && r.uZu === true, JSON.stringify([r.uKorb, r.uSoll, r.uNormal]));
    pr(`${seite}: R5 Gegenprobe – beim Öffnen ohne Bon: Artikelauswahl wie bisher`, r.uOhneBonZeile && r.uKatalog);
    pr(`${seite}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | '));
  });
  if (!lief) return pr.ende();
  pr.ende();
})();
