// KC Bilderrechner – Rechner-Modus (Feature RECHNER-001).
//
// Laedt im Rechner als LETZTES Skript nach app.js. Aendert keine Datei der Kasse, sondern sorgt
// nur dafuer, dass im Rechner nach dem Rechnen nichts zurueckbleibt und nichts verschickt wird:
//   - Nach jedem abgeschlossenen Warenkorb wird auch der Arbeitsspeicher geleert.
//   - Keine Meldung von Verkaeufen/Entnahmen an Kassen-PC oder PC-Manager.
//     Kommen/Gehen (Stempeluhr) wird weiterhin gemeldet.
//   - Kein Bondruck, kein digitaler Bon, kein TSE-Relay, kein Testmodus.
//   - Meldungen sagen "nichts gespeichert" statt "Bon gespeichert".
// Bedienknoepfe fuer Kassenvorgaenge blendet rechner.css aus.
(function (global) {
  'use strict';
  if (global.KCRechnerModus) return;
  const nichts = function () { return undefined; };
  const nichtsAsync = function () { return Promise.resolve({ ok: true, rechner: true }); };

  document.documentElement.classList.add('kc-rechner');
  document.body && document.body.classList.add('kc-rechner');

  // 1) Arbeitsspeicher nach jedem Warenkorb leeren (app.js haelt die Liste sonst bis zum Neuladen).
  function arbeitsspeicherLeeren() {
    try { _txCache = []; } catch (e) { /* app.js nicht geladen */ }            // eslint-disable-line no-undef
    try { _trainingTxCache = []; } catch (e) { /* app.js nicht geladen */ }    // eslint-disable-line no-undef
  }
  document.addEventListener('kc:sale-completed', arbeitsspeicherLeeren);
  arbeitsspeicherLeeren();

  // 2) Funktionen der Kasse, die im Rechner nichts tun duerfen.
  ['kcBonDruckAnbieten', 'zeigeDigitalenBon', 'kcSicherMelden', 'kcSicherMeldenBeleg'].forEach((name) => {
    if (typeof global[name] === 'function') global[name] = nichts;
  });

  // 3) Meldungen an Kassen-PC/Manager: nur Kommen/Gehen ("staff") darf raus.
  function liveKanalAbsichern() {
    const k = global.KCSyncLiveEvent;
    if (!k || k.__rechner) return;
    const echt = k.send;
    global.KCSyncLiveEvent = Object.freeze({
      ...k,
      __rechner: true,
      send: function (type, payload) { return type === 'staff' && typeof echt === 'function' ? echt.call(k, type, payload) : undefined; },
      recordReliable: nichtsAsync
    });
  }
  liveKanalAbsichern();
  global.addEventListener('load', liveKanalAbsichern);

  // 4) Einstellungen im Arbeitsspeicher festlegen (die Sperre verhindert ohnehin das Speichern).
  function einstellungenFestlegen() {
    try {
      const m = state.master;                                                   // eslint-disable-line no-undef
      m.trainingMode = false;
      m.tseEntwicklungAktiv = false;
      m.digitalBonEnabled = false;
    } catch (e) { /* app.js nicht geladen */ }
  }
  einstellungenFestlegen();
  try { global.KCTseRelay && Object.keys(global.KCTseRelay).forEach((k) => { if (typeof global.KCTseRelay[k] === 'function') global.KCTseRelay[k] = nichts; }); } catch (e) { /* eingefroren */ }

  // 5) Meldetexte: im Rechner wird kein Bon gespeichert.
  const BON_TEXT = /(Trainingsbon|Bon|Vorgang|Trainingsvorgang)\s+[A-Z]?-?\d+\s+(gespeichert|wurde protokolliert)[^.]*\./g;
  ['showMessage', 'showMessageAuto'].forEach((name) => {
    const echt = global[name];
    if (typeof echt !== 'function') return;
    global[name] = function (titel, wert, text, ...rest) {
      if (typeof text === 'string') text = text.replace(BON_TEXT, 'Nur gerechnet – nichts gespeichert.');
      if (typeof titel === 'string') titel = titel.replace(/^Verkauf abgeschlossen$/, 'Fertig');
      return echt.call(this, titel, wert, text, ...rest);
    };
  });

  // 6) Knoepfe fuer Kassenvorgaenge ausblenden und irrefuehrende Texte ersetzen.
  // Die Stildateien der Kasse setzen einzelne Knoepfe mit sehr starken Regeln (!important) sichtbar,
  // deshalb hier direkt am Element (Inline-Stil mit Vorrang). Laeuft nach jedem Neuaufbau erneut.
  // Knoepfe im festen Raster: nur unsichtbar und nicht bedienbar (Platz bleibt, Raster verrutscht nicht).
  const UNSICHTBAR = [
    '#staffBtn', '#trainingModeBtn', '#trainingModeTopBtn', '#tipBtn', '#keepAsTipBtn', '#printBonBtn',
    '#accountChargeBtn', '#complaintBtn'
  ].join(',');
  // Eintraege in Listen/Menues: ganz entfernen.
  const AUSBLENDEN = [
    '#helferBtn', '#trainingBanner', '#accountBalanceOpen',
    '[data-action="lastbon"]', '[data-action="xbericht"]', '[data-action="tip"]', '[data-action="withdraw"]',
    '[data-action="reklamation"]', '[data-action="vorfuehrung"]', '[data-action="gutschein"]', '[data-action="helfer"]',
    '[data-action="wertmarke"]', '[data-action="opening"]', '[data-action="closing"]', '[data-action="cashdeposit"]',
    '[data-action="training"]'
  ].join(',');
  const TEXTE = [
    ['Speicherung auf diesem Gerät aktiv', 'Bilderrechner – Verkäufe werden nicht gespeichert'],
    ['Speicherung auf diesem Gerät läuft', 'Bilderrechner – Verkäufe werden nicht gespeichert'],
    ['Speicherung auf diesem Gerät', 'Bilderrechner – keine Speicherung von Verkäufen'],
    ['Offlinefähig · lokal gespeichert', 'Bilderrechner · keine Speicherung']
  ];
  function ersetze(t) {
    let neu = t;
    for (const [alt, ers] of TEXTE) if (neu.includes(alt) && !neu.includes(ers)) neu = neu.split(alt).join(ers);
    return neu;
  }
  function setze(n, eigenschaft, wert) {
    if (n.style.getPropertyValue(eigenschaft) !== wert || n.style.getPropertyPriority(eigenschaft) !== 'important') n.style.setProperty(eigenschaft, wert, 'important');
  }
  function aufraeumen() {
    document.querySelectorAll(UNSICHTBAR).forEach((n) => {
      setze(n, 'visibility', 'hidden');
      setze(n, 'pointer-events', 'none');
      if (n.getAttribute('aria-hidden') !== 'true') n.setAttribute('aria-hidden', 'true');
      if (n.tabIndex !== -1) n.tabIndex = -1;
    });
    document.querySelectorAll(AUSBLENDEN).forEach((n) => {
      setze(n, 'display', 'none');
      if (n.getAttribute('aria-hidden') !== 'true') n.setAttribute('aria-hidden', 'true');
    });
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let t = w.nextNode(); t; t = w.nextNode()) {
      if (t.nodeValue && /gespeichert|Speicherung/.test(t.nodeValue)) {
        const neu = ersetze(t.nodeValue);
        if (neu !== t.nodeValue) t.nodeValue = neu;
      }
    }
    document.querySelectorAll('[title*="Speicherung"],[title*="gespeichert"]').forEach((n) => {
      const neu = ersetze(n.title);
      if (neu !== n.title) n.title = neu;
    });
  }
  let geplant = false;
  function planen() {
    if (geplant) return;
    geplant = true;
    (global.requestAnimationFrame || setTimeout)(() => { geplant = false; aufraeumen(); });
  }
  function beobachten() {
    aufraeumen();
    new MutationObserver(planen).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'title', 'style', 'hidden'] });
  }
  if (document.body) beobachten(); else document.addEventListener('DOMContentLoaded', beobachten);

  // 7) Sichtbares Kennzeichen, damit jeder sofort sieht: das ist der Rechner, keine Kasse.
  function kennzeichen() {
    if (document.getElementById('kcRechnerKennzeichen')) return;
    const d = document.createElement('div');
    d.id = 'kcRechnerKennzeichen';
    d.setAttribute('role', 'status');
    d.textContent = 'BILDERRECHNER · keine Speicherung';
    document.body.appendChild(d);
  }
  if (document.body) kennzeichen(); else document.addEventListener('DOMContentLoaded', kennzeichen);

  global.KCRechnerModus = Object.freeze({ VERSION: '1.0.0', arbeitsspeicherLeeren });
})(window);
