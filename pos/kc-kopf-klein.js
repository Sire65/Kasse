// KC-KASSE-KOPF-KLEIN (16.12.2026, Wunsch Betreiber)
//
// „Oben gibt es eine kleine Kopfzeile. Wenn man nur rechts 2 wichtige Buttons hinbaut, z. B. Ausgang und einen
//  weiteren, der die Kopfzeile einblendet und alles größer anzeigt, und dazu einen Button, der die Leiste wieder
//  ausblendet und nach kurzer Zeit von selber wieder ausblendet … Wie wäre es, die Infozeile etwas größer zu machen.“
//
// WAS DIESE DATEI TUT (nur Aussehen und Bedienung, keine Buchung, kein Eingriff in fremde Klick-Funktionen):
// - Einstellung „Kopfzeile: Klein / Immer ganz“ (MEHR → Einstellungen → Anzeige). Voreinstellung: Immer ganz
//   (wie bisher). Gilt für DIESE Kasse (localStorage), wirkt sofort.
// - KLEIN: Im Kopfbereich bleiben rechts nur die Lämpchen (Gerät, Sicherung, Online, Herz, Scanner – Störungen
//   dürfen nie versteckt sein), die Taste „☰ Leiste“ und der Ausgang. Die Meldungszeile bekommt den ganzen
//   gewonnenen Platz: volle Höhe, große Schrift, bis zu zwei Zeilen statt abgeschnitten.
// - „☰ Leiste“ legt die ECHTE Kopfzeile groß und beschriftet über die Kasse (dieselben Knöpfe, dieselben
//   Funktionen – auch das lange Drücken auf das Logo). „✕ Zu“ blendet sie aus; ohne Tipp geht sie nach
//   AUTO_ZU_MS von selbst zu, ebenso bei einem Tipp daneben oder nach Wahl einer Funktion.
// - Wirkt im kompakten Kopf der Kassenoberfläche (.kc-bereich.kopf.kompakt). In anderen Ansichten (z. B. „Schmal“)
//   bleibt die Kopfzeile wie bisher.
(function (global) {
  'use strict';
  if (global.KCKopfKlein) return;
  const doc = global.document;
  const VERSION = '1.0.1';
  const LAGER = 'kc-kopf-klein';
  const AUTO_ZU_MS = 10000;
  // Knöpfe, die im kleinen Zustand ausgeblendet sind – mit der Beschriftung für die große Leiste.
  const NAMEN = {
    secretTrigger: 'Verein', kcProgramStatusBtn: 'Programm', mirrorLayoutBtn: 'Ansicht', screenLockBtn: 'Sperren',
    cashSoundBtn: 'Ton', timeClockBtn: 'Kommen/Gehen', dienstplanBtn: 'Dienstplan', menuBtn: 'Menü', headerExitBtn: 'Ausgang'
  };
  // Nach diesen Funktionen ist die Leiste nicht mehr nötig (sie öffnen ein eigenes Fenster).
  const SCHLIESST = ['kcProgramStatusBtn', 'screenLockBtn', 'timeClockBtn', 'dienstplanBtn', 'menuBtn', 'headerExitBtn'];
  let uhr = null;

  const KL = 'body.kc-aufbau.kc-kopf-klein:not(.kc-kopf-offen) .kc-bereich.kopf.kompakt';
  const OF = 'body.kc-aufbau.kc-kopf-klein.kc-kopf-offen .kc-bereich.kopf.kompakt';
  const BEIDE = 'body.kc-aufbau.kc-kopf-klein .kc-bereich.kopf.kompakt';
  const IDS = Object.keys(NAMEN);
  // Die Oberfläche legt Größen je Knopf mit eigener Kennung fest – deshalb hier ebenfalls je Kennung.
  const jeKnopf = (vor, ids) => ids.map((id) => `${vor} button#${id}`).join(', ');
  const STIL = `
/* ---- Meldungszeile: bekommt den gewonnenen Platz ---- */
${BEIDE} { display: flex !important; flex-direction: row !important; align-items: stretch !important; gap: 6px; }
${BEIDE} > .kc-kopf-zeile2 { order: 1; flex: 1 1 auto !important; min-width: 0; height: auto !important; display: flex !important; align-items: stretch; margin: 0 !important; }
${BEIDE} > .kc-kopf-zeile2 > .mode-message-center { flex: 1 1 auto; min-width: 0; height: auto !important; min-height: 0 !important; display: flex !important; align-items: stretch !important; gap: 6px; overflow: hidden !important; }
${BEIDE} > .kc-kopf-zeile2 > .mode-message-center > #notificationBar { flex: 1 1 auto; height: auto !important; min-height: 48px !important; max-height: 100% !important; align-self: center; box-sizing: border-box;
  display: -webkit-box !important; -webkit-box-orient: vertical; -webkit-line-clamp: 3; -webkit-box-pack: center;
  font-size: clamp(17px, 1.7vw, 22px) !important; line-height: 1.15 !important; font-weight: 800 !important; padding: 0 9px !important; border: 4px solid transparent !important; border-radius: 10px !important;
  white-space: normal !important; text-align: left !important; overflow: hidden !important; }
${BEIDE} > .kc-kopf-zeile2 > .mode-message-center > button { align-self: center; }
/* ---- kleiner Kopf: Lämpchen oben, darunter Leiste + Ausgang ---- */
${KL} > header.app-header { order: 2; flex: 0 0 auto !important; width: auto !important; min-height: 0 !important; height: auto !important; position: static !important; padding: 3px 6px !important;
  display: flex !important; flex-direction: row !important; align-items: center !important; gap: 4px !important; border-radius: 10px; }
${KL} > header.app-header > #kcScanner { width: 38px !important; height: 38px !important; margin: 0 !important; flex: 0 0 38px; }
${KL} .header-status { display: flex !important; flex-direction: row !important; flex-wrap: wrap !important; flex: 0 0 236px !important; width: 236px !important; gap: 3px 4px !important; justify-content: center !important; align-content: center; align-items: center;
  min-height: 0 !important; height: auto !important; max-height: none !important; overflow: visible !important; padding: 0 !important; }
${KL} .header-status::after { content: ''; order: 50; flex: 0 0 100%; height: 0; }
${KL} .header-status > *, ${KL} .header-status > #kcLedBlock, ${KL} .header-status > .supabase-led-group, ${KL} .header-status > button#kcHerz { order: 10 !important; }
${KL} .header-status > #kcLedBlock, ${KL} .header-status > .supabase-led-group, ${KL} .header-status > button#kcHerz { height: 30px !important; min-height: 30px !important; }
${KL} .header-status > button#kcKopfAuf { order: 60 !important; }
${KL} .header-status > button#headerExitBtn { order: 61 !important; }
${KL} .header-status > button#kcKopfAuf, ${KL} .header-status > button#headerExitBtn { width: 116px !important; min-width: 116px !important; max-width: 116px !important; flex: 0 0 116px !important; height: 46px !important; min-height: 46px !important; border-radius: 10px !important; }
${jeKnopf(KL, IDS.filter((id) => id !== 'headerExitBtn'))} { display: none !important; }
#kcKopfAuf { display: none; align-items: center; justify-content: center; gap: 6px; padding: 0; border: 2px solid #94a3b8; background: #1e293b; color: #fff; font: 900 22px/1 Arial, sans-serif; cursor: pointer; touch-action: manipulation; }
#kcKopfAuf small { font: 800 13px/1 Arial, sans-serif; letter-spacing: .03em; }
${BEIDE} .header-status > button#kcKopfAuf { display: flex !important; }
/* Voreinstellung „Immer ganz“: die Taste gibt es dann nicht (die Oberfläche zeigt sonst jeden Knopf im Kopf an). */
body:not(.kc-kopf-klein) button#kcKopfAuf, body:not(.kc-kopf-klein) .kc-bereich.kopf .header-status > button#kcKopfAuf { display: none !important; }
/* ---- große Leiste: die echte Kopfzeile, groß und beschriftet, über der Kasse ---- */
${OF} > header.app-header { position: fixed !important; z-index: 8500 !important; left: 8px !important; right: 8px !important; top: 8px !important; width: auto !important; height: auto !important; min-height: 0 !important;
  max-height: none !important; overflow: visible !important;
  display: flex !important; flex-direction: row !important; flex-wrap: nowrap !important; align-items: flex-start !important; gap: 10px !important; padding: 14px !important; border-radius: 16px; background: #0c1726 !important; border: 3px solid #fff200;
  box-shadow: 0 0 0 100vmax rgba(10, 15, 25, .55), 0 12px 40px rgba(0,0,0,.6); }
${OF} > header.app-header > #kcScanner { order: 0; margin: 19px 0 0 !important; flex: 0 0 auto; }
${OF} .header-status { order: 2; flex: 1 1 0 !important; min-width: 0 !important; width: auto !important; height: auto !important; max-height: none !important; padding: 0 !important; display: flex !important; flex-direction: row !important; flex-wrap: wrap !important; justify-content: flex-start !important; align-items: center !important; gap: 10px !important; overflow: visible !important; min-height: 0 !important; }
${OF} .header-status > *, ${OF} .header-status > #kcLedBlock, ${OF} .header-status > .supabase-led-group, ${OF} .header-status > button#kcHerz { order: 50 !important; }
${jeKnopf(OF, IDS)}, ${OF} .header-status > button#kcKopfAuf { display: flex !important; flex-direction: column !important; align-items: center !important; justify-content: center !important; gap: 4px !important;
  width: 118px !important; min-width: 118px !important; max-width: 118px !important; flex: 0 0 118px !important; height: 84px !important; min-height: 84px !important; margin: 0 !important; padding: 6px !important;
  border-radius: 14px !important; font-size: 28px !important; line-height: 1 !important; overflow: hidden !important; order: 20 !important; }
${jeKnopf(OF, IDS)} { border: 2px solid #94a3b8 !important; }
${OF} [data-kc-kopf-name]::after { content: attr(data-kc-kopf-name) !important; display: block !important; position: static !important; width: auto !important; height: auto !important; background: none !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; transform: none !important; opacity: 1 !important;
  font: 800 14px/1.1 Arial, sans-serif !important; letter-spacing: 0 !important; color: inherit; white-space: nowrap; }
${OF} [data-kc-kopf-name] > small, ${OF} #secretTrigger .brand-text { display: none !important; }
${OF} [data-kc-kopf-name] * { font-size: 28px !important; }
${OF} [data-kc-kopf-name] svg { width: 34px !important; height: 34px !important; }
${OF} button#secretTrigger { order: 1 !important; position: static !important; margin: 0 !important; color: #fff !important; background: #0c1726 !important; }
${OF} button#secretTrigger img { width: 40px !important; height: 40px !important; max-width: 40px !important; }
${OF} .header-status > button#headerExitBtn { order: 30 !important; }
${OF} .header-status > button#kcKopfAuf { order: 60 !important; margin-left: auto !important; background: #fff !important; color: #0c1726 !important; border-color: #fff !important; }
${OF} .header-status > button#kcKopfAuf small { font-size: 15px; }
`;

  function lies() { try { return global.localStorage.getItem(LAGER); } catch (e) { return null; } }
  function an() { return lies() === '1'; }
  function offen() { return doc.body.classList.contains('kc-kopf-offen'); }

  function knopfBauen() {
    const reihe = doc.querySelector('header.app-header .header-status');
    if (!reihe) return null;
    let k = doc.getElementById('kcKopfAuf');
    if (!k) {
      k = doc.createElement('button'); k.type = 'button'; k.id = 'kcKopfAuf';
      k.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (offen()) zu(); else auf(); });
      reihe.appendChild(k);
    }
    Object.keys(NAMEN).forEach((id) => { const b = doc.getElementById(id); if (b && !b.dataset.kcKopfName) b.dataset.kcKopfName = NAMEN[id]; });
    return k;
  }
  function beschriften() {
    const k = doc.getElementById('kcKopfAuf'); if (!k) return;
    const o = offen();
    k.innerHTML = o ? '✕<small>Zu</small>' : '▾<small>LEISTE</small>';
    k.title = o ? 'Leiste wieder ausblenden' : 'Alle Funktionen der Kopfzeile groß anzeigen';
    k.setAttribute('aria-label', k.title); k.setAttribute('aria-expanded', String(o));
  }
  function anwenden() {
    knopfBauen();
    const klein = an();
    doc.body.classList.toggle('kc-kopf-klein', klein);
    if (!klein) zu();
    beschriften();
  }
  function fristNeu() { clearTimeout(uhr); uhr = setTimeout(zu, AUTO_ZU_MS); }
  function auf() {
    if (!an() || !doc.querySelector('.kc-bereich.kopf.kompakt > header.app-header')) return false;
    doc.body.classList.add('kc-kopf-offen'); beschriften(); fristNeu();
    return true;
  }
  function zu() {
    clearTimeout(uhr); uhr = null;
    if (!doc.body.classList.contains('kc-kopf-offen')) return;
    doc.body.classList.remove('kc-kopf-offen'); beschriften();
  }
  function setze(wert) {
    try { global.localStorage.setItem(LAGER, wert ? '1' : '0'); } catch (e) { /* Speicher gesperrt: wirkt bis zum Neuladen nicht */ }
    anwenden();
    return an();
  }

  function start() {
    if (start.laeuft) return; start.laeuft = true;
    const st = doc.createElement('style'); st.id = 'kcKopfKleinStil'; st.textContent = STIL;
    (doc.head || doc.documentElement).appendChild(st);
    anwenden();
    // Tipp in der Leiste: Frist neu. Tipp daneben: Leiste zu (der Tipp selbst wird verschluckt, damit nichts gebucht wird).
    doc.addEventListener('pointerdown', (e) => {
      if (!offen()) return;
      const kopf = doc.querySelector('header.app-header');
      if (kopf && kopf.contains(e.target)) { fristNeu(); return; }
      if (doc.querySelector('dialog[open]')) { zu(); return; }
      const schluck = (ev) => { ev.preventDefault(); ev.stopImmediatePropagation(); };
      ['click', 'pointerup', 'mouseup', 'touchend'].forEach((art) => {
        global.addEventListener(art, schluck, { capture: true, once: true, passive: false });
        setTimeout(() => global.removeEventListener(art, schluck, { capture: true }), 600);
      });
      e.preventDefault(); e.stopImmediatePropagation(); zu();
    }, true);
    doc.addEventListener('click', (e) => {
      if (!offen()) return;
      const b = e.target.closest && e.target.closest('button');
      if (b && SCHLIESST.includes(b.id)) setTimeout(zu, 0);
    }, true);
    // Die Oberfläche baut den Kopf später (und bei Ansichtswechsel neu) – Knopf und Namen nachziehen.
    let n = 0; const nach = () => { knopfBauen(); beschriften(); if (++n < 20) setTimeout(nach, 500); }; nach();
  }

  global.KCKopfKlein = { an, setze, auf, zu, offen, autoZuMs: AUTO_ZU_MS, version: VERSION };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})(window);
