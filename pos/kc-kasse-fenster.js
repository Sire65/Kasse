/* KC-KASSE-EIN-FENSTER (18.12.2026, Prüfung Punkt 11): Dieselbe Kasse darf nur in EINEM Fenster arbeiten.
 *
 * BEFUND: Jedes Fenster führt die nächste Bonnummer im eigenen Arbeitsspeicher. Waren zwei Fenster derselben Kasse
 * offen (zweiter Tab, Lesezeichen doppelt angetippt), vergaben beide dieselbe Bonnummer.
 *
 * LÖSUNG – ohne Server, läuft auch ohne https (Tablets am Stand):
 *   1. Ein neu geöffnetes Fenster fragt über den gemeinsamen Browser-Speicher, ob die Kasse schon offen ist.
 *      Antwortet ein Fenster, sperrt sich das NEUE Fenster (Hinweis über dem ganzen Bildschirm).
 *   2. Sicherheitsnetz: Merkt ein Fenster, dass ein ANDERES Fenster derselben Kasse einen Bon vergeben hat
 *      (nächste Bonnummer im Speicher ist weitergelaufen), sperrt es sich – sein Stand ist veraltet.
 *   3. „Hier weiterarbeiten“ übernimmt die Kasse in dieses Fenster: die anderen sperren sich, dieses lädt neu
 *      und hat damit den aktuellen Stand.
 * Gilt je Adresse und Kassenkennung. Nicht für eingebettete Kassen (Lernvideo) und Schulungs-/Trainingsaufrufe.
 * KC-KASSE-FENSTER-PARKEN (1.3.0, r201, 30.12.2026): Ein gesperrtes Fenster blieb bisher als ganze Kasse liegen und hielt Updates auf.
 *   Jetzt wechselt es nach 10 Sekunden auf kasse-offen.html (keine Kasse mehr, schließt sich verdeckt selbst, wenn der Browser das
 *   erlaubt). Es bleibt stehen, solange dort noch ein Bon, ein laufender Verkauf oder nicht gespeicherte Einträge sind. Ein Bon gilt als
 *   geklärt, wenn das arbeitende Fenster ihn nachweislich übernommen hat (gleicher Bon-Beginn, KCBonRetten).
 * app.js fragt vor jedem Verkauf KCKasseFenster.gesperrt() – ein gesperrtes Fenster bucht nichts.
 */
/* global state, kcNachtragOffen, kcReklamationNachtrag */
(function (global) {
  'use strict';
  const VERSION = '1.3.0', KANAL = 'kc_kasse_fenster_v1', MASTER = 'kc_master_v040', WARTEN_MS = 450, PARKEN_NACH_MS = 10000, GEPARKT = 'kasse-offen.html?build=1.0.0';
  const doc = global.document;
  const parameter = new URLSearchParams(global.location.search);
  const eingebettet = (() => { try { return global.top !== global; } catch (e) { return true; } })();
  const ausgenommen = eingebettet || parameter.get('embeddedTraining') === '1' || parameter.get('schulung') === '1' || parameter.get('coach') === '1';
  // 1.1.0 (19.12.2026, zweite Prüfung): Ausgenommen ist nur, was wirklich in den Übungsbetrieb führt (…=1). Vorher genügte
  // schon das Wort "?training" in der Adresse - das ist aber eine echte Kasse und lief dann ohne Sperre.
  // Außerdem gelten ".../pos/" und ".../pos/index.html" jetzt als dieselbe Adresse.
  const gleicherPfad = (p) => String(p || '').replace(/index\.html$/, '');
  const meinPfad = gleicherPfad(global.location.pathname);
  const ich = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`, start = Date.now();
  let inhaber = false, gesperrt = false, grund = '', gesperrtSeit = 0, parkt = false;
  const woanders = new Set();   // Bon-Beginne, die das arbeitende Fenster bei sich hat

  const kasse = () => { try { return String(state.master.registerId || ''); } catch (e) { try { return String(JSON.parse(global.localStorage.getItem(MASTER) || '{}').registerId || ''); } catch (f) { return ''; } } };
  const naechsterBon = () => { try { return Number(state.master.nextBon || 0); } catch (e) { return 0; } };
  const pfadVon = (adresse) => { try { return gleicherPfad(new URL(adresse, global.location.href).pathname); } catch (e) { return ''; } };
  // 1.2.0 (KC-F-N6, 22.12.2026, Prüfung fünf): Der Abgleich lief nur über den Gerätespeicher. War der voll, ging die Nachricht
  // still verloren und zwei Fenster derselben Kasse liefen ungesperrt. Jetzt zusätzlich über einen BroadcastChannel (braucht
  // keinen Speicher). Doppelt ankommende Nachrichten schaden nicht (Sperren und „besetzt“ wirken nur einmal).
  let funk = null;
  try { if (typeof global.BroadcastChannel === 'function') funk = new global.BroadcastChannel(KANAL); } catch (e) { funk = null; }
  function sende(art, zusatz) {
    const nachricht = { art, id: ich, start, pfad: meinPfad, kasse: kasse(), n: Math.random(), ...(zusatz || {}) };
    try { if (funk) funk.postMessage(nachricht); } catch (e) { /* Kanal geschlossen: Speicherweg bleibt */ }
    try { global.localStorage.setItem(KANAL, JSON.stringify(nachricht)); } catch (e) { /* Speicher voll/gesperrt: dann nur über den Kanal */ }
  }

  function zeigeSperre() {
    if (!doc.body || doc.getElementById('kcFensterSperre')) return;
    const wand = doc.createElement('div');
    wand.id = 'kcFensterSperre'; wand.setAttribute('role', 'alertdialog'); wand.setAttribute('aria-modal', 'true'); wand.setAttribute('aria-labelledby', 'kcFensterSperreTitel');
    wand.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483647;background:rgba(12,24,48,.93);display:flex;align-items:center;justify-content:center;padding:24px;';
    wand.innerHTML = '<div style="background:#fff;color:#12233f;max-width:560px;width:100%;border-radius:18px;padding:28px 26px;font:18px/1.45 system-ui,Segoe UI,Arial,sans-serif;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.45)">'
      + '<div style="font-size:54px;line-height:1" aria-hidden="true">⚠</div>'
      + '<h2 id="kcFensterSperreTitel" style="margin:10px 0 8px;font-size:26px">Diese Kasse ist schon in einem anderen Fenster offen</h2>'
      + '<p id="kcFensterSperreText" style="margin:0 0 18px"></p>'
      + '<button type="button" id="kcFensterUebernehmen" style="font:inherit;font-weight:700;min-height:64px;width:100%;border:0;border-radius:14px;background:#173765;color:#fff;cursor:pointer;padding:12px 16px">Hier weiterarbeiten</button>'
      + '<p style="margin:14px 0 0;font-size:15px;color:#4a5a75">„Hier weiterarbeiten“ sperrt das andere Fenster. Einen dort offenen Warenkorb holt die Kasse hierher, wenn sie kann – bitte prüfen. Fertige Verkäufe bleiben erhalten.</p></div>';
    doc.body.appendChild(wand);
    doc.getElementById('kcFensterSperreText').textContent = grund === 'verkauf'
      ? 'In einem anderen Fenster wurde gerade mit dieser Kasse verkauft. Damit keine Bonnummer doppelt vergeben wird, ist dieses Fenster angehalten. Bitte nur in EINEM Fenster arbeiten und das andere schließen.'
      : 'Zwei Fenster derselben Kasse würden dieselbe Bonnummer vergeben. Bitte im anderen Fenster weiterarbeiten und dieses hier schließen.';
    doc.getElementById('kcFensterUebernehmen').addEventListener('click', uebernehmen);
    try { doc.getElementById('kcFensterUebernehmen').focus(); } catch (e) { /* egal */ }
  }
  function sperren(warum) {
    if (gesperrt) return;
    gesperrt = true; inhaber = false; grund = warum; gesperrtSeit = Date.now();
    global.setInterval(parken, 2000);
    if (doc.body) zeigeSperre(); else doc.addEventListener('DOMContentLoaded', zeigeSperre, { once: true });
  }
  // Bons, die dieses (arbeitende) Fenster bei sich hat: der offene und der beim Start zurückgeholte.
  function meineBons() {
    const l = [];
    try { if (state.cart.length && state.cartStartedAt) l.push(state.cartStartedAt); } catch (e) { /* noch nicht geladen */ }
    try { const b = global.KCBonRetten.status().bon; if (b) l.push(b); } catch (e) { /* ohne Bon-Rettung */ }
    return l;
  }
  // Was hält dieses gesperrte Fenster noch? '' = nichts, es kann weg. Im Zweifel bleibt es stehen.
  function haelt() {
    try {
      if (state.saleInProgress) return 'verkauf';
      if (kcNachtragOffen() || kcReklamationNachtrag) return 'nachtrag';
      if (state.cart.length && !woanders.has(state.cartStartedAt)) return 'bon';
      return '';
    } catch (e) { return 'unbekannt'; }
  }
  async function parken() {
    if (!gesperrt || parkt || Date.now() - gesperrtSeit < PARKEN_NACH_MS) return;
    const was = haelt();
    if (was === 'bon') sende('frage');   // hat das andere Fenster den Bon inzwischen?
    if (was) return;
    parkt = true;
    try {
      // Nur wechseln, wenn die Seite wirklich da ist (Programmspeicher oder Kassen-PC) – sonst bliebe der Bildschirm leer.
      const a = await global.fetch(GEPARKT);
      if (a.ok && !haelt()) {
        global.sessionStorage.setItem('kc_fenster_geparkt', JSON.stringify({ url: global.location.href, kasse: kasse() }));
        global.location.replace(GEPARKT); return;
      }
    } catch (e) { /* nicht erreichbar oder Speicher voll: Sperrhinweis bleibt, nächster Versuch in 2 Sekunden */ }
    parkt = false;
  }
  function uebernehmen() {
    parkt = true;
    try { if (haelt() === 'bon') global.KCBonRetten.festhalten(); } catch (e) { /* ohne Bon-Rettung wie bisher */ }
    sende('uebernahme');
    // kurz warten, bis die anderen Fenster die Nachricht haben, dann mit frischem Stand neu laden
    global.setTimeout(() => { try { global.location.reload(); } catch (e) { /* egal */ } }, 200);
  }

  function beiSpeicher(ereignis) {
    if (gesperrt && ereignis.key !== KANAL) return;
    if (ereignis.key === KANAL && ereignis.newValue) {
      let m; try { m = JSON.parse(ereignis.newValue); } catch (e) { return; }
      if (!m || m.id === ich || gleicherPfad(m.pfad) !== meinPfad || m.kasse !== kasse()) return;
      if (m.art === 'frage' && !gesperrt && (inhaber || start < m.start || (start === m.start && ich < m.id))) sende('besetzt', { an: m.id, bons: meineBons() });
      else if (m.art === 'besetzt' && m.an === ich) { (Array.isArray(m.bons) ? m.bons : []).forEach((b) => woanders.add(b)); sperren('offen'); }
      else if (m.art === 'uebernahme') sperren('offen');
      return;
    }
    // Sicherheitsnetz: ein anderes Fenster DIESER Adresse und DIESER Kasse hat die Bonnummer weitergezählt
    if (ereignis.key === MASTER && ereignis.newValue && pfadVon(ereignis.url) === meinPfad) {
      let neu; try { neu = JSON.parse(ereignis.newValue); } catch (e) { return; }
      const meiner = naechsterBon();
      if (neu && String(neu.registerId || '') === kasse() && meiner > 0 && Number(neu.nextBon || 0) > meiner) sperren('verkauf');
    }
  }

  function fragen() { if (!gesperrt) sende('frage'); }
  if (!ausgenommen) {
    global.addEventListener('storage', beiSpeicher);
    if (funk) funk.onmessage = (ev) => { try { beiSpeicher({ key: KANAL, newValue: JSON.stringify(ev.data) }); } catch (e) { /* egal */ } };
    fragen();
    global.setTimeout(() => { if (!gesperrt) inhaber = true; }, WARTEN_MS);
    // Tablet war im Hintergrund eingefroren und kommt zurück: noch einmal fragen
    doc.addEventListener('visibilitychange', () => { if (!doc.hidden) fragen(); });
  }
  global.KCKasseFenster = Object.freeze({ version: VERSION, gesperrt: () => gesperrt, inhaber: () => inhaber, haelt: () => (gesperrt ? haelt() : ''), aktiv: !ausgenommen, kennung: ich });
})(window);
