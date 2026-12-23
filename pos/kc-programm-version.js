// KC Kasse – neue Programmversion vom Kassen-PC übernehmen (Selbst-Update, 23.11.2026).
// Der Kassen-PC holt beim Start neue Dateien. Die Tablets merken das hier (alle 2 Minuten kurze Abfrage
// /kc-kassen-start/programm-version, ein paar Byte) und laden NUR in einer Ruhepause neu:
//   - kein Artikel im Bon, kein Fenster/Dialog offen, 2 Minuten niemand am Bildschirm.
// Kassieren wird nie unterbrochen. Buchungen liegen ohnehin sicher im Speicher des Tablets.
(function (global) {
  'use strict';
  if (global.KCProgrammVersion) return;
  const ABFRAGE_MS = 2 * 60 * 1000, RUHE_MS = 2 * 60 * 1000, PRUEF_MS = 15 * 1000;
  let geladen = null, neu = null, letzteBedienung = Date.now(), laeuft = false;
  // KC-PCM-LED-DETAILS Stufe 2: „Kasse neu laden“ aus dem PC-Manager (Fernbefehl neu_laden) – dieselbe Ruhepause wie beim Update.
  let angefordert = false;

  ['pointerdown', 'keydown', 'touchstart'].forEach((t) => global.addEventListener(t, () => { letzteBedienung = Date.now(); }, { capture: true, passive: true }));

  function bonLeer() {
    try { return typeof state === 'undefined' || !state || !Array.isArray(state.cart) || state.cart.length === 0; } // eslint-disable-line no-undef
    catch (e) { return false; }
  }
  function fensterOffen() {
    return !!document.querySelector('dialog[open], .modal.open, .modal.is-open, [aria-modal="true"]:not([hidden])');
  }
  function ruhig() { return bonLeer() && !fensterOffen() && Date.now() - letzteBedienung >= RUHE_MS && !document.hidden; }

  async function abfragen() {
    try {
      const a = await fetch('/kc-kassen-start/programm-version', { cache: 'no-store' });
      merkeErreichbar(true); // der Kassen-PC hat geantwortet (auch eine Fehlerantwort ist eine Antwort)
      if (!a.ok) return;
      const v = (await a.json()).version;
      if (!v) return;
      if (!geladen) geladen = v;
      else if (v !== geladen) neu = v;
    } catch (e) { merkeErreichbar(false); /* PC gerade nicht erreichbar */ }
  }

  // ---- KC-KASSE-SUPERGAU-PRUEFUNG Fall 9 (16.12.2026): Neustart ohne Kassen-PC ---------------------------------
  // Nachgestellt: Die Tablets oeffnen die Kasse ueber http://<Kassen-PC>. Dort gibt der Browser keinen
  // Offline-Speicher fuer das Programm frei (kein Service Worker ohne https). Ist der Kassen-PC aus und die Seite
  // wird neu geladen, bleibt der Bildschirm leer - die Verkaeufe liegen zwar sicher auf dem Tablet, aber kassieren
  // geht erst wieder, wenn der PC laeuft. Deshalb:
  //   1. Die Kasse laedt sich nie selbst neu, solange der Kassen-PC nicht antwortet (sicherNeuLaden).
  //   2. Faellt der PC aus, steht ein Hinweis in der Meldezeile, und der Browser fragt nach, bevor jemand die
  //      Seite neu laedt oder schliesst.
  // erreichbar: true / false / null = noch nicht gemessen (unbekannt - nie als "in Ordnung" werten).
  let erreichbar = null, gewarnt = false;
  const offlineFaehig = () => { try { return !!(navigator.serviceWorker && navigator.serviceWorker.controller); } catch (e) { return false; } };
  function merkeErreichbar(ja) {
    const vorher = erreichbar; erreichbar = ja;
    if (ja === false && !offlineFaehig() && !gewarnt) {
      gewarnt = true;
      try { global.setSystemHint?.('Kassen-PC nicht erreichbar: Seite bitte NICHT neu laden und Tablet anlassen – weiter kassieren geht, Verkäufe bleiben auf dem Tablet', 'warn'); } catch (e) { /* */ }
    }
    if (ja === true && vorher === false && gewarnt) {
      gewarnt = false;
      try { global.setSystemHint?.('Kassen-PC wieder erreichbar'); } catch (e) { /* */ }
    }
  }
  async function pcAntwortet() {
    try {
      // Zeitgrenze nur, wo der Browser sie kennt (aeltere Tablets nicht) - sonst wartet die Anfrage normal.
      const grenze = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? { signal: AbortSignal.timeout(4000) } : {};
      await fetch('/kc-kassen-start/programm-version', { cache: 'no-store', ...grenze });
      merkeErreichbar(true); return true;
    } catch (e) { merkeErreichbar(false); return false; }
  }
  // Neu laden nur, wenn danach auch wieder eine Kasse da ist. Gibt false zurueck, wenn verschoben wurde.
  async function sicherNeuLaden() {
    if (!offlineFaehig() && !(await pcAntwortet())) return false;
    global.location.reload();
    return true;
  }
  global.addEventListener('beforeunload', (e) => {
    if (erreichbar === false && !offlineFaehig()) { e.preventDefault(); e.returnValue = ''; }
  });

  async function uebernehmen() {
    if ((!neu && !angefordert) || laeuft || !ruhig()) return;
    laeuft = true;
    try {
      // Neuen Service-Worker holen (er lädt die geänderten Dateien), dann neu laden.
      // KC-KASSE-UPDATE-ATOMAR (1.3.0, r176, Regel 16): erst alles laden, dann in einem Schritt umschalten. Vorher wurde 8 Sekunden
      // gewartet und dann neu geladen – egal, ob der neue Stand schon vollständig da war. Jetzt wird abgewartet, bis das Update
      // fertig geladen ist; lädt es noch, wird nicht neu geladen (nächster Versuch in 15 Sekunden).
      const A = global.KCUpdateAtomar;
      const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
      if (reg) { await reg.update().catch(() => {}); if (A) await A.installAbwarten(60000); else await new Promise((r) => setTimeout(r, 8000)); }
      if (!ruhig()) { laeuft = false; return; }
      if (!offlineFaehig() && !(await pcAntwortet())) { laeuft = false; return; } // Kassen-PC weg: spaeter erneut, nie ins Leere laden
      if (A) {
        const e = await A.umschalten();
        if (e === 'laedt' || e === 'wartet') { laeuft = false; return; }   // noch nicht vollständig oder zweites Fenster nicht so weit
        // Umgeschaltet ist erst, wenn der neue Service-Worker diese Seite führt. Dauert das (eine alte Anfrage läuft noch), wird NICHT
        // neu geladen – sonst käme die Seite noch aus dem alten Speicher. Nächster Versuch in 15 Sekunden.
        if (e === 'umgeschaltet' && !(await A.wechselAbwarten(10000))) { laeuft = false; return; }
        if (e === 'umgeschaltet' && !bonLeer()) { laeuft = false; return; }   // in der Zwischenzeit getippt: Bon nie wegwerfen
      }
      try { if (neu) sessionStorage.setItem('kc_programm_neu_geladen', neu); } catch (e) { /* */ }
      global.location.reload();
    } catch (e) { laeuft = false; }
  }

  function neuLadenAnfordern() { angefordert = true; setTimeout(uebernehmen, 0); return true; }
  global.KCProgrammVersion = { abfragen, uebernehmen, neuLadenAnfordern, sicherNeuLaden, status: () => ({ geladen, neu, angefordert, ruhig: ruhig(), pcErreichbar: erreichbar, offlineFaehig: offlineFaehig() }) };
  // Ist der Kassen-PC weg, wird alle 15 Sekunden nachgesehen (statt alle 2 Minuten), damit die Warnung zuegig wieder verschwindet.
  const los = () => { abfragen(); setInterval(abfragen, ABFRAGE_MS); setInterval(() => { if (erreichbar === false) abfragen(); uebernehmen(); }, PRUEF_MS); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', los); else los();
})(window);
