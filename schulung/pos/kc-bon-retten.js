// KC Kasse – offener Bon übersteht das Neuladen (KC-KASSE-BON-RETTEN, r195, 27.12.2026).
// Vorher war ein halb eingetippter Bon weg, wenn die Seite neu geladen wurde (Absturz, leerer Akku, versehentlich gewischt).
//   - Nach jeder Änderung liegt der offene Bon auf dem Tablet (localStorage), getrennt für Kasse und Übung.
//   - Beim Start kommt er zurück, mit Hinweis in der Meldezeile. Nur derselbe Kalendertag und dieselbe Kasse.
//   - NIE doppelt kassieren: Unmittelbar vor dem Speichern merkt sich die Kasse die Kennung der Buchung am offenen Bon. Steht diese
//     Buchung beim Start schon im Umsatzspeicher, ist der Bon kassiert und wird verworfen.
//   - „Gegeben“ und gewählte Scheine kommen bewusst nicht zurück: das Geld wird neu eingegeben.
// Ein voller oder gesperrter Speicher stört das Kassieren nicht – dann gilt das bisherige Verhalten.
/* global state, renderCart:writable, readTransactions, readTrainingTransactions, _txHydrated, setSystemHint */
(function (global) {
  'use strict';
  if (global.KCBonRetten) return;
  const FORMAT = 1, NAME = 'kc_offener_bon_v1';
  let bereit = false, ergebnis = 'laeuft', geholt = '';
  const eingebettet = () => new URLSearchParams(location.search).get('embeddedTraining') === '1';
  const uebung = () => !!state.master.trainingMode;
  const schluessel = () => (uebung() ? NAME + '_uebung' : NAME);
  const tag = (d) => new Date(d).toLocaleDateString('sv-SE');
  const gesperrt = () => { try { return !!global.KCKasseFenster?.gesperrt?.(); } catch (e) { return false; } };
  const lies = (k) => { try { const b = JSON.parse(localStorage.getItem(k) || 'null'); return b && b.format === FORMAT && Array.isArray(b.cart) ? b : null; } catch (e) { return null; } };
  const weg = (k) => { try { localStorage.removeItem(k); } catch (e) { /* */ } };

  const ablage = () => JSON.stringify({ format: FORMAT, registerId: state.master.registerId, zeit: new Date().toISOString(), cartStartedAt: state.cartStartedAt, cart: state.cart, discount: state.discount });
  function sichern() {
    if (!bereit || gesperrt()) return;
    const k = schluessel();
    if (!state.cart.length) { weg(k); return; }
    try {
      localStorage.setItem(k, ablage());
    } catch (e) { weg(k); }   // lieber kein Bon als ein veralteter
  }
  // KC-KASSE-FENSTER-PARKEN (1.1.0, r201): „Hier weiterarbeiten“ in einem gesperrten Fenster, dessen Bon das andere Fenster nicht hat.
  // Vor dem Neuladen festhalten, aber nie den offenen Bon des anderen Fensters überschreiben.
  function festhalten() {
    const k = schluessel(); if (!bereit || !state.cart.length || lies(k)) return false;
    try { localStorage.setItem(k, ablage()); return true; } catch (e) { return false; }
  }
  // app.js ruft das unmittelbar vor dem dauerhaften Speichern auf. Nur wenn der gemerkte Bon genau der gebuchte ist (ein Ersatz- oder
  // Direktbon läuft am offenen Bon vorbei und darf ihn nicht verbrauchen).
  function buchungBeginnt(transactionId) {
    const k = schluessel(), b = lies(k); if (!b) return;
    const kennung = (c) => c.map((i) => i.key).join('|');
    if (kennung(b.cart) !== kennung(state.cart)) return;
    b.buchung = transactionId;
    try { localStorage.setItem(k, JSON.stringify(b)); } catch (e) { weg(k); }
  }
  // Gebucht? Nach der Kennung oder nach dem Beginn des Bons (hat ihn ein anderes Fenster kassiert, fehlt hier die Kennung).
  function gebucht(id, beginn) {
    const zeilen = uebung() ? readTrainingTransactions() : readTransactions();
    return zeilen.some((t) => t && ((id && t.transactionId === id) || (beginn && t.startTime === beginn)));
  }
  async function zurueckholen() {
    const k = schluessel(), b = lies(k);
    if (!b) return 'nichts';
    if (eingebettet()) return 'schulungsfenster';
    if (b.registerId !== state.master.registerId || tag(b.zeit) !== tag(Date.now())) { weg(k); return 'veraltet'; }
    // Erst wenn der Umsatzspeicher sicher gelesen ist, steht fest, ob der Bon schon kassiert wurde. Sonst: nicht zurückholen.
    const gelesen = await _txHydrated;
    if (!gelesen) return 'umsatzspeicher';
    if (gebucht(b.buchung, b.cartStartedAt)) { weg(k); return 'schon-kassiert'; }
    if (gesperrt()) return 'anderes-fenster';
    if (schluessel() !== k || state.cart.length || state.saleInProgress) return 'neuer-bon';
    state.cart = b.cart; state.cartStartedAt = b.cartStartedAt || b.zeit;
    if (b.discount && typeof b.discount === 'object') state.discount = b.discount;
    geholt = state.cartStartedAt;   // KC-KASSE-FENSTER-PARKEN: sagt einem gesperrten Fenster, dass sein Bon hier ist
    return 'zurueck';
  }
  const urspruenglich = renderCart;
  renderCart = function (...a) { const r = urspruenglich.apply(this, a); sichern(); return r; };
  global.KCBonRetten = { version: '1.1.0', buchungBeginnt, festhalten, status: () => ({ bereit, ergebnis, bon: geholt }) };
  zurueckholen().catch((e) => { console.error('Offener Bon', e); return 'fehler'; }).then((e) => {
    ergebnis = e; bereit = true; renderCart();
    if (e === 'zurueck') setSystemHint('Offener Bon von ' + new Date(state.cartStartedAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' Uhr ist wieder da – bitte prüfen', 'warn');
  });
})(window);
