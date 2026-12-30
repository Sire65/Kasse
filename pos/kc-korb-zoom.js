// KC-KASSE-KORB-ZOOM (r188, 26.12.2026, Betreiber: „Ich brauche eine Zoom-Funktion … eine Lupe … dann muss auch ein Button
// sein für wieder normal“)
// VERSION 1.1.0 (r199: Schrift nach Bildschirmbreite, sichtbarer Rollbalken)
//
// Eine Lupe links in der GESAMT-Zeile macht den Warenkorb groß (fast volle Breite, Schrift etwa doppelt so groß).
// Dieselbe Taste heißt dann „NORMAL“ und führt zurück.
//
// NUR ANZEIGE: Es wird kein Warenkorb nachgebaut. Der vorhandene Bereich wird vergrößert, alle Tasten darin (Menge, ½, %,
// Löschen, Rabatt) sind die gewohnten. Der Baustein schreibt nichts in den Bon und merkt sich nichts nach einem Neuladen.
//
// Zurück auf Normal geht es von selbst: Bon leer oder verkauft, Warnfenster „Verkauf abschließen“, Rückgeld-Zählen,
// Zahlen-Seite, Reklamation, Sammelbestellung und jede Taste, die mit den verdeckten Artikeln arbeitet (Sonder, Pfand …).
//
// Nicht verwechseln mit der alten Vergrößerung in app.js (kc-cart-expanded): Sie gehört zum früheren Aufbau, ordnet den
// ganzen Bildschirm um und ist im heutigen Aufbau abgeschaltet.
(function (global) {
  'use strict';
  if (global.KCKorbZoom) return;
  const VERSION = '1.1.0', KLASSE = 'kc-korb-zoom', BREIT = 'kc-korb-zoom-breit', RAND = 6, BREIT_AB = 960;
  const doc = document;
  // Tasten außerhalb des Warenkorbs, bei denen er groß bleiben darf
  const BLEIBT = '.kc-bereich.bon, .kc-bereich.kopf, #payBtn, #accountChargeBtn, #printBonBtn, #kcMenge, dialog';
  let knopf = null, waechter = null, misst = false;

  const S = () => { try { return state; } catch (e) { return null; } }; // eslint-disable-line no-undef
  const bereich = () => doc.querySelector('.kc-bereich.bon');
  const aktiv = () => doc.body.classList.contains(KLASSE);
  const zeigt = (e) => !!e && !e.hidden && e.getClientRects().length > 0;
  const bonLeer = () => { const s = S(); return !s || !Array.isArray(s.cart) || !s.cart.length; };
  const verdeckt = () => ['kcZahlenEbene', 'kcSammelEbene', 'kcReklamationEbene', 'kcParkEbene', 'kcAbschlussAlarm'].some((id) => zeigt(doc.getElementById(id)))
    || doc.body.classList.contains('kc-zahl-zoom');

  function lageWeg(b) { ['left', 'top', 'width', 'height', '--kc-kz-schrift'].forEach((n) => b.style.removeProperty(n)); }

  // KC-KORB-ZOOM-SCHRIFT (r199, Betreiber 30.12.: „Die Schrift soll noch größer werden, damit man was lesen kann“): Größe des
  // Artikelnamens in px. Kleine Bildschirme bekommen im Verhältnis mehr; schmale nutzen dafür zwei Zeilen je Artikel (CSS).
  function schrift(breite) { return Math.round(breite >= BREIT_AB ? Math.min(46, Math.max(32, breite * 0.028)) : Math.min(38, Math.max(28, breite * 0.045))); }

  // Platz: unter der Kopfzeile bis über die Tasten RÜCKGELD/SONDER und BAR. Gemessen, nicht geraten – gilt für jede Ansicht.
  function legen() {
    const b = bereich(); if (!b) return false;
    doc.body.classList.remove(KLASSE, BREIT); lageWeg(b);
    const r = b.getBoundingClientRect(); if (!r.width || !r.height) return false;
    const breite = doc.documentElement.clientWidth;
    let oben = r.top, unten = r.bottom;
    const kopf = doc.querySelector('.kc-bereich.kopf');
    if (kopf) { let u = 0; [kopf, ...kopf.children].forEach((e) => { const k = e.getBoundingClientRect(); if (k.height && k.bottom <= r.top) u = Math.max(u, k.bottom); }); if (u) oben = Math.min(r.top, u + RAND); }
    ['kcZahlenTaste', 'staffBtn', 'payBtn', 'accountChargeBtn'].forEach((id) => {
      const t = doc.getElementById(id), k = t && t.getBoundingClientRect();
      if (k && k.height && k.top > oben + 200) unten = Math.min(unten, k.top - RAND);
    });
    const setze = (n, w) => b.style.setProperty(n, Math.round(w) + 'px', 'important');
    setze('left', RAND); setze('top', oben); setze('width', breite - 2 * RAND); setze('height', unten - oben); setze('--kc-kz-schrift', schrift(breite));
    doc.body.classList.add(KLASSE); doc.body.classList.toggle(BREIT, breite >= BREIT_AB);
    return true;
  }

  function beschriften() {
    if (!knopf) return;
    const an = aktiv(), text = an ? 'Warenkorb wieder normal' : 'Warenkorb vergrößern';
    knopf.setAttribute('aria-pressed', String(an)); knopf.setAttribute('aria-label', text); knopf.title = text;
    knopf.disabled = !an && bonLeer();
  }
  function mengeZu() { try { if (global.KCMengenfenster && global.KCMengenfenster.zu) global.KCMengenfenster.zu(); } catch (e) { /* */ } }

  function oeffne() {
    if (aktiv() || bonLeer() || verdeckt()) return false;
    mengeZu();
    if (!legen()) return false;
    clearInterval(waechter);
    waechter = setInterval(() => { if (bonLeer() || verdeckt() || !bereich()) schliesse(); }, 200);
    beschriften(); passt();
    const z = doc.querySelector('#cartList > .cart-row.selected'); if (z && z.scrollIntoView) z.scrollIntoView({ block: 'center' });
    return true;
  }
  function schliesse() {
    clearInterval(waechter); waechter = null;
    if (!aktiv()) return;
    mengeZu();
    doc.body.classList.remove(KLASSE, BREIT);
    const b = bereich(); if (b) lageWeg(b);
    beschriften(); passt();
  }

  // Der Gesamtbetrag darf nie abgeschnitten sein (Hochformat: „18+ Ausweis?“ schob ihn aus der Zeile).
  // Nacheinander: Hinweis kurz „18+“ → Wort GESAMT weg (im Training bleibt der Hut) → Betrag etwas kleiner.
  function passt() {
    if (misst) return;
    const gt = doc.querySelector('.kc-bereich.bon .grand-total'); if (!gt) return;
    const sum = gt.closest('.cart-summary'), wert = doc.getElementById('grandTotal'); if (!sum || !wert) return;
    misst = true;
    try {
      const stufen = ['kc-gt-eng1', 'kc-gt-eng2', 'kc-gt-eng3'];
      sum.classList.remove(...stufen);
      if (!gt.clientWidth) return;
      const zuEng = () => gt.scrollWidth > gt.clientWidth + 1 || wert.getBoundingClientRect().right > gt.getBoundingClientRect().right - 4;
      for (const k of stufen) { if (!zuEng()) break; sum.classList.add(k); }
    } finally { misst = false; }
  }

  function einbauen() {
    const gt = doc.querySelector('.cart-summary .grand-total');
    if (!gt || doc.getElementById('kcKorbZoomBtn')) return;
    knopf = doc.createElement('button'); knopf.type = 'button'; knopf.id = 'kcKorbZoomBtn';
    knopf.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="M15 15l6 6M7 10h6"/><path class="kc-kz-plus" d="M10 7v6"/></svg><b>NORMAL</b>';
    knopf.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (aktiv()) schliesse(); else oeffne(); });
    gt.insertBefore(knopf, gt.firstChild);
    let geplant = false;
    const nachziehen = () => { if (geplant) return; geplant = true; requestAnimationFrame(() => { geplant = false; if (aktiv() && bonLeer()) schliesse(); beschriften(); passt(); }); };
    new MutationObserver(nachziehen).observe(gt, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'data-kc-text'] });
    doc.addEventListener('kc:sale-completed', schliesse);
    // Tasten, die mit den verdeckten Artikeln arbeiten: erst zurück auf Normal, dann läuft ihr eigener Klick.
    doc.addEventListener('click', (e) => { if (aktiv() && e.isTrusted !== false && e.target.closest && e.target.closest('.kc-bereich button') && !e.target.closest(BLEIBT)) schliesse(); }, true);
    global.addEventListener('resize', () => { if (aktiv() && !legen()) schliesse(); nachziehen(); });
    // Ansicht gewechselt (Normal/Schmal/Linkshändig): zurück auf Normal, die gemessene Lage stimmt nicht mehr.
    let ansicht = ansichtJetzt();
    new MutationObserver(() => { const a = ansichtJetzt(); if (a !== ansicht) { ansicht = a; schliesse(); nachziehen(); } }).observe(doc.body, { attributes: true, attributeFilter: ['class'] });
    nachziehen(); setTimeout(nachziehen, 1500);
  }
  function ansichtJetzt() { return ['kc-layout-neu', 'kc-spiegel-modus', 'kc-aufbau'].map((k) => (doc.body.classList.contains(k) ? 1 : 0)).join(''); }

  global.KCKorbZoom = { version: VERSION, oeffne, schliesse, aktiv, passt };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', einbauen); else einbauen();
})(window);
