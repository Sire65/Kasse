// KC-KASSE-AKKU-WARNUNG (16.12.2026, Wunsch Betreiber)
//
// „Bei Unterschreiten eines Grenzwertes (einstellbar) sollen Warnungen kommen. Z. B. in der Kassensoftware erscheint
//  ein Meldefenster oder es blinkt was … damit im dicken Geschäftsandrang nicht der Akku leer ist.“
//
// WAS DIESE DATEI TUT (nur Anzeige – keine Buchung, kein eigener Netzverkehr, kein Eingriff in fremde Funktionen):
// - Einstellung „Akku-Warnung ab: Aus / 15 / 20 / 30 / 40 / 50 %“ (MEHR → Einstellungen → Anzeige).
//   Voreinstellung 30 %. Gilt für DIESE Kasse (localStorage), wirkt sofort.
// - Fällt der Akku auf den Grenzwert oder darunter und das Tablet lädt NICHT:
//     1. einmal ein Meldefenster mit „Verstanden“,
//     2. danach blinken ein Rahmen um die Kasse und ein Akku-Zeichen mit dem Stand oben in der Mitte, bis das Tablet lädt,
//     3. beim halben Grenzwert kommt das Fenster noch einmal („fast leer“).
//   Wird das Ladegerät angeschlossen, gehen Fenster und Zeichen von selbst weg.
// - Quelle ist derselbe Messwert, den das Lebenszeichen an den Mini-PC meldet (KCSyncLiveEvent.akku(), KASSE-AKKU-LIVE).
//   Der eingestellte Grenzwert geht im Lebenszeichen mit (warnAb), damit der PC-Manager mit demselben Wert warnt.
// - Meldet das Tablet keinen Akkustand (z. B. Chrome über http ohne die Browser-Einstellung, iPad), wird NICHTS
//   angezeigt und nichts angenommen. Die Einstellungszeile sagt dann offen, dass die Warnung hier nicht möglich ist
//   (KICC-Regel 11: unbekannt ist nie „in Ordnung“).
(function (global) {
  'use strict';
  if (global.KCAkkuWarnung) return;
  const doc = global.document;
  const VERSION = '1.0.0';
  const LAGER = 'kc-akku-warnung';
  const STUFEN = [15, 20, 30, 40, 50];
  const VORGABE = 30;
  const TAKT_MS = 15000;   // nur den vorhandenen Messwert lesen – kein Netzverkehr
  const SPERRE_MS = 700;   // ein Tipp, der einem Artikel galt, schließt das Fenster nicht
  let gemeldet = 0;        // höchste schon gemeldete Stufe seit „lädt“/„über dem Grenzwert“ (0 = keine)
  let offenSeit = 0;
  let stand = { art: 'unbekannt' };

  const STIL = `
/* Rahmen und Zeichen liegen über der Kasse, nicht in der Kopfzeile: dort ist kein Platz, und die Oberfläche gibt
   jedem Knopf im Kopf eine feste Größe. Der Rahmen nimmt keine Tipps an (pointer-events: none). */
#kcAkkuRahmen { position: fixed; z-index: 8400; top: 0; right: 0; bottom: 0; left: 0; box-sizing: border-box; border: 6px solid #dc2626; pointer-events: none;
  animation: kcAkkuRahmenBlink 1.1s steps(1, end) infinite; }
html body button#kcAkkuZeichen { position: fixed; z-index: 8401; top: 0; left: 50%; transform: translateX(-50%); display: inline-flex !important; align-items: center; justify-content: center;
  width: auto !important; min-width: 0 !important; max-width: none !important; height: 30px !important; min-height: 30px !important; padding: 0 14px !important; margin: 0 !important;
  border: 0 !important; border-radius: 0 0 12px 12px !important; background: #dc2626; color: #fff; font: 900 17px/1 Arial, sans-serif !important; white-space: nowrap; cursor: pointer; touch-action: manipulation;
  animation: kcAkkuBlink 1.1s steps(1, end) infinite; }
@keyframes kcAkkuBlink { 0% { background: #dc2626; color: #fff; } 50% { background: #fff200; color: #111827; } }
@keyframes kcAkkuRahmenBlink { 0% { border-color: #dc2626; } 50% { border-color: #fff200; } }
@media (prefers-reduced-motion: reduce) { #kcAkkuRahmen, html body button#kcAkkuZeichen { animation: none; } }
#kcAkkuFenster { display: none; position: fixed; z-index: 9000; top: 0; right: 0; bottom: 0; left: 0; align-items: center; justify-content: center; padding: 16px;
  background: rgba(10, 15, 25, .72); box-sizing: border-box; }
#kcAkkuFenster.an { display: flex; }
#kcAkkuFenster .kc-akku-karte { width: 100%; max-width: 560px; box-sizing: border-box; padding: 22px 22px 20px; border-radius: 18px; background: #0c1726; color: #fff;
  border: 4px solid #fff200; box-shadow: 0 12px 40px rgba(0,0,0,.6); text-align: center; font-family: Arial, sans-serif; }
#kcAkkuFenster.dringend .kc-akku-karte { border-color: #ef4444; }
#kcAkkuFenster .kc-akku-bild { font-size: 54px; line-height: 1; }
#kcAkkuFenster h2 { margin: 10px 0 8px; font-size: 30px; line-height: 1.15; font-weight: 900; }
#kcAkkuFenster p { margin: 0 0 8px; font-size: 20px; line-height: 1.3; font-weight: 700; }
#kcAkkuFenster p.klein { font-size: 15px; font-weight: 400; color: #cbd5e1; }
#kcAkkuFenster button { margin-top: 12px; width: 100%; min-height: 84px; border: 0; border-radius: 14px; background: #fff; color: #0c1726; font: 900 26px/1 Arial, sans-serif; cursor: pointer; touch-action: manipulation; }
`;

  function lies() { try { return global.localStorage.getItem(LAGER); } catch (e) { return null; } }
  // Eingestellter Grenzwert in Prozent; null = Warnung aus.
  function grenze() {
    const w = lies();
    if (w === 'aus') return null;
    const n = Number(w);
    return STUFEN.indexOf(n) >= 0 ? n : VORGABE;
  }
  function dringendAb(g) { return Math.max(5, Math.floor(g / 2)); }
  // Reine Bewertung (auch für die Prüfung): Messwert + Grenzwert → Zustand. Nur ein geprüfter Wert zählt.
  function bewerte(a, g) {
    if (!a || a.unbekannt || typeof a.stand !== 'number' || !isFinite(a.stand) || a.stand < 0 || a.stand > 100 || typeof a.laedt !== 'boolean') {
      return { art: 'unbekannt', grund: (a && a.grund) || 'unbekannt' };
    }
    if (g === null) return { art: 'aus', stand: a.stand };
    if (a.laedt) return { art: 'laedt', stand: a.stand };
    if (a.stand > g) return { art: 'gut', stand: a.stand };
    return { art: 'warnung', stand: a.stand, stufe: a.stand <= dringendAb(g) ? 2 : 1 };
  }
  function messwert() {
    try { return global.KCSyncLiveEvent && typeof global.KCSyncLiveEvent.akku === 'function' ? global.KCSyncLiveEvent.akku() : null; } catch (e) { return null; }
  }
  // Text unter der Einstellungszeile – sagt offen, wenn dieses Tablet keinen Akkustand meldet.
  function hilfe() {
    const z = bewerte(messwert(), grenze());
    if (z.art === 'unbekannt') {
      return z.grund === 'noch_nicht_gemessen' ? 'Akkustand wird noch gemessen …'
        : 'Dieses Tablet meldet keinen Akkustand – die Warnung ist hier nicht möglich';
    }
    return `Meldefenster und blinkendes Zeichen, wenn das Tablet nicht lädt · jetzt ${z.stand} %${z.art === 'laedt' ? ', lädt' : ''}`;
  }

  // Rahmen und Zeichen stehen NUR bei einer Warnung in der Seite; ohne Warnung werden sie ganz herausgenommen.
  let knopf = null, rahmen = null;
  function zeichenWeg() { [knopf, rahmen].forEach((e) => { if (e && e.parentNode) e.parentNode.removeChild(e); }); }
  function zeichen() {
    if (!knopf) {
      rahmen = doc.createElement('div'); rahmen.id = 'kcAkkuRahmen'; rahmen.setAttribute('aria-hidden', 'true');
      knopf = doc.createElement('button'); knopf.type = 'button'; knopf.id = 'kcAkkuZeichen';
      knopf.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (stand.art === 'warnung') fensterAuf(stand); });
    }
    if (rahmen.parentNode !== doc.body) doc.body.appendChild(rahmen);
    if (knopf.parentNode !== doc.body) doc.body.appendChild(knopf);
    return knopf;
  }
  function fenster() {
    let f = doc.getElementById('kcAkkuFenster');
    if (f) return f;
    f = doc.createElement('div'); f.id = 'kcAkkuFenster';
    f.setAttribute('role', 'alertdialog'); f.setAttribute('aria-modal', 'true'); f.setAttribute('aria-labelledby', 'kcAkkuTitel');
    f.innerHTML = '<div class="kc-akku-karte"><div class="kc-akku-bild" aria-hidden="true">🔋</div><h2 id="kcAkkuTitel"></h2><p id="kcAkkuText"></p>'
      + '<p class="klein">Rahmen und Akku-Zeichen blinken weiter, bis das Tablet lädt.</p><button type="button" id="kcAkkuOk">Verstanden</button></div>';
    doc.body.appendChild(f);
    f.querySelector('#kcAkkuOk').addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      if (Date.now() - offenSeit < SPERRE_MS) return;
      fensterZu();
    });
    return f;
  }
  function fensterText(z) {
    const f = fenster();
    f.classList.toggle('dringend', z.stufe === 2);
    f.querySelector('#kcAkkuTitel').textContent = z.stufe === 2 ? `Akku fast leer: ${z.stand} %` : `Akku nur noch ${z.stand} %`;
    f.querySelector('#kcAkkuText').textContent = z.stufe === 2
      ? 'Sofort das Ladegerät anschließen – sonst geht die Kasse aus.'
      : 'Bitte jetzt das Ladegerät anschließen.';
  }
  function fensterOffen() { const f = doc.getElementById('kcAkkuFenster'); return !!f && f.classList.contains('an'); }
  function fensterAuf(z) {
    fensterText(z);
    if (fensterOffen()) return;
    offenSeit = Date.now();
    fenster().classList.add('an');
  }
  function fensterZu() { const f = doc.getElementById('kcAkkuFenster'); if (f) f.classList.remove('an'); }

  function pruefe() {
    if (!doc.body) return stand;
    stand = bewerte(messwert(), grenze());
    if (stand.art === 'warnung') {
      const k = zeichen();
      k.textContent = `🔋 Akku ${stand.stand} % – bitte laden`;
      k.title = `Akku ${stand.stand} % – das Tablet lädt nicht. Antippen zeigt die Meldung.`;
      k.setAttribute('aria-label', k.title);
      if (stand.stufe > gemeldet) { gemeldet = stand.stufe; fensterAuf(stand); } else if (fensterOffen()) fensterText(stand);
    } else {
      zeichenWeg();
      fensterZu();
      // „unbekannt“ setzt nichts zurück: fällt die Messung kurz aus, soll dieselbe Stufe nicht noch einmal melden.
      if (stand.art !== 'unbekannt') gemeldet = 0;
    }
    return stand;
  }
  function setze(wert) {
    const neu = wert === 'aus' || wert === null ? 'aus' : String(Number(wert));
    if (neu !== 'aus' && STUFEN.indexOf(Number(neu)) < 0) return grenze();
    try { global.localStorage.setItem(LAGER, neu); } catch (e) { /* Speicher gesperrt: bleibt bei der Voreinstellung */ }
    gemeldet = 0;
    pruefe();
    return grenze();
  }

  function start() {
    if (start.laeuft) return; start.laeuft = true;
    const st = doc.createElement('style'); st.id = 'kcAkkuWarnungStil'; st.textContent = STIL;
    (doc.head || doc.documentElement).appendChild(st);
    pruefe();
    global.setInterval(pruefe, TAKT_MS);
    // Die erste Messung des Browsers kommt kurz nach dem Start – nicht erst den vollen Takt abwarten.
    global.setTimeout(pruefe, 2000);
  }

  global.KCAkkuWarnung = { grenze, setze, stufen: STUFEN.slice(), vorgabe: VORGABE, dringendAb, bewerte, pruefe, hilfe, zustand: () => stand, fensterOffen, sperreMs: SPERRE_MS, version: VERSION };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})(window);
