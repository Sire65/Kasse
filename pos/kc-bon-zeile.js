// KC-KASSE-BON-ZEILE (18.12.2026, Wunsch Betreiber)
//
// „Baue die Bon-Zeile oben im Warenkorb der Kasse, Variante 1 aus dem Konzept. Mach aber eine etwas dickere Linie
//  unter die Anzeige und mach unter Einstellungen, ob die Zeile eingeblendet werden soll. Wenn ja, dann auch oben im
//  Warnfenster links neben den Mülleimer.“
//
// WAS DIESE DATEI TUT (Anzeige und ein Tipp zum vorhandenen Bon-Fenster – keine Buchung, kein eigener Zähler):
// - Eine schmale Zeile fest als erste Zeile im Warenkorb – direkt über den Positionen, unter Einkaufswagen/Mengenleiste;
//   sie scrollt nicht mit:
//       Bon 0464 · Kasse 1 · Petra · 18.12. 19:30
//   Bonnummer = die Nummer, die der offene Bon beim Abschluss bekommt (state.master.nextBon, nur gelesen).
//   Kasse und Bediener wie in der Kopfzeile. Datum und Uhrzeit = Uhr des Tablets.
// - Wird es eng (kleines Tablet, langer Name), steht nur „Bon 0464 · 19:30“.
// - Trainingsmodus und Schulungskasse: „ÜBUNG“ statt der Bonnummer – niemand hält einen Übungsbon für echt.
// - Unter der Zeile eine kräftige blaue Linie (LINIE_PX) – sie trennt die Angabe von den Positionen.
// - Einstellung „Bon-Zeile im Warenkorb: An / Aus“ (MEHR → Einstellungen → Anzeige). Voreinstellung: An.
//   Gilt für DIESE Kasse (localStorage), wirkt sofort.
// - Das Warnfenster „Verkauf abschließen“ (kc-abschluss-erinnerung.js) fragt hier text() ab und zeigt dieselbe
//   Angabe oben links neben dem Mülleimer – nur solange die Zeile eingeschaltet ist.
// - Orange Uhr (Wunsch Betreiber 18.12.2026: „Uhr noch orange“): Weicht die Uhr des Tablets um mehr als UHR_GRENZE_MS
//   vom Kassen-PC ab, steht die Uhrzeit orange mit ⚠ – in der Zeile und im Warnfenster. Die Abweichung wird nicht
//   selbst gemessen, sondern nur gelesen: KCKopfzeile.uhrenAbstandMs() (laufender Vergleich, wenn der PC-Manager
//   direkt erreichbar ist) und KCSyncLiveEvent.uhrVersatzMs() (vom Kassen-PC gemeldet, wenn er eine Buchung wegen der
//   Uhr zurückweist). Ist nichts bekannt, bleibt die Uhr normal – orange heißt „sicher falsch“, normal heißt nicht „geprüft“.
// - Antippen (Wunsch Betreiber 19.12.2026: „Antippen der Zeile für letzte Bons noch bauen“): Ein Tipp auf die Zeile im
//   Warenkorb öffnet das vorhandene Fenster „Bon drucken“ mit den letzten Bons (ansehen, drucken, suchen) – derselbe
//   Weg wie MEHR → Letzter Bon, kein zweites Fenster, keine eigene Liste. Der Tipp bucht nichts und ändert den Warenkorb
//   nicht. Ist schon ein Fenster offen oder steht das Warnfenster, passiert nichts. Die Angabe im Warnfenster bleibt
//   reine Anzeige.
(function (global) {
  'use strict';
  if (global.KCBonZeile) return;
  const doc = global.document;
  const VERSION = '1.1.0';
  const LAGER = 'kc-bon-zeile';
  const LINIE_PX = 4;
  const LINIE_FARBE = '#1d4ed8';   // trennt die Angabe deutlich von den Positionen darunter
  const TAKT_MS = 1000;
  const UHR_GRENZE_MS = 60000;    // dieselbe Grenze, ab der der Kassen-PC Buchungen wegen der Uhr zurückweist

  const STIL = `
#kcBonZeile { flex: 0 0 auto; display: flex; align-items: center; gap: 0; box-sizing: border-box; width: 100%; min-width: 0; height: 32px; margin: 0; padding: 0 8px;
  overflow: hidden; white-space: nowrap; background: #fff; color: #172338; border-bottom: ${LINIE_PX}px solid ${LINIE_FARBE};
  font: 800 15px/1 Arial, sans-serif; font-variant-numeric: tabular-nums; letter-spacing: .01em; user-select: none; cursor: pointer; -webkit-tap-highlight-color: transparent; touch-action: manipulation; }
#kcBonZeile:active { background: #e2e8f0; }
#kcBonZeile[hidden] { display: none !important; }
#kcBonZeile > span { flex: 0 0 auto; }
#kcBonZeile > span + span::before { content: '·'; margin: 0 7px; color: #64748b; font-weight: 900; }
#kcBonZeile > .kc-bz-wer { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
#kcBonZeile > .kc-bz-zeit { margin-left: auto; padding-left: 0; }
#kcBonZeile > .kc-bz-zeit::before { content: none !important; }
#kcBonZeile.kc-bz-uhr-falsch .kc-bz-uhr { background: #f59e0b; color: #172338; border-radius: 6px; padding: 3px 7px; }
#kcBonZeile.kc-bz-uhr-falsch .kc-bz-uhr::before { content: '⚠ '; }
#kcBonZeile.kc-bz-uebung > .kc-bz-bon { color: #9a3412; letter-spacing: .06em; }
#kcBonZeile.kc-bz-kurz > .kc-bz-kasse, #kcBonZeile.kc-bz-kurz > .kc-bz-wer, #kcBonZeile.kc-bz-kurz .kc-bz-datum { display: none !important; }
`;

  let zeile = null;

  function lies() { try { return global.localStorage.getItem(LAGER); } catch (e) { return null; } }
  function an() { return lies() !== '0'; }
  function st() { try { return (typeof state !== 'undefined' && state) ? state : null; } catch (e) { return null; } }
  function zwei(n) { return String(n).padStart(2, '0'); }
  function schulungskasse() { return /\/schulung\//.test(String(global.location && global.location.pathname || '')); }

  // Abweichung der Tablet-Uhr vom Kassen-PC in ms (nur gelesen). null = unbekannt.
  function uhrAbweichungMs() {
    try {
      const k = global.KCKopfzeile && typeof global.KCKopfzeile.uhrenAbstandMs === 'function' ? global.KCKopfzeile.uhrenAbstandMs() : null;
      if (typeof k === 'number' && isFinite(k)) return k;
      const v = global.KCSyncLiveEvent && typeof global.KCSyncLiveEvent.uhrVersatzMs === 'function' ? global.KCSyncLiveEvent.uhrVersatzMs() : null;
      if (typeof v === 'number' && isFinite(v) && v !== 0) return v;
    } catch (e) { /* unbekannt */ }
    return null;
  }
  // Die Angaben der Zeile – nur gelesen. null, solange die Kasse noch nicht geladen ist.
  function daten(jetzt) {
    const s = st(); const m = s && s.master; if (!m) return null;
    const d = jetzt || new Date();
    const uebung = !!m.trainingMode || schulungskasse();
    const nr = Number(m.nextBon);
    const ab = uhrAbweichungMs();
    return {
      uebung,
      uhrFalsch: ab !== null && Math.abs(ab) > UHR_GRENZE_MS, uhrAbweichungMs: ab,
      bon: uebung ? 'ÜBUNG' : (Number.isFinite(nr) && nr > 0 ? 'Bon ' + String(nr).padStart(4, '0') : 'Bon –'),
      kasse: String(m.registerName || '').trim(),
      wer: String(m.operatorName || '').trim(),
      datum: zwei(d.getDate()) + '.' + zwei(d.getMonth() + 1) + '.',
      zeit: zwei(d.getHours()) + ':' + zwei(d.getMinutes())
    };
  }
  // Dieselbe Angabe als Text (für das Warnfenster). Leer, wenn die Zeile ausgeschaltet ist.
  // text({kurz: true}) = Kurzform „Bon 0464 · 19:30“ für enge Stellen.
  function text(wie) {
    if (!an()) return '';
    const a = daten(wie && wie.jetzt); if (!a) return '';
    const zeit = (a.uhrFalsch ? '⚠ ' : '') + a.zeit;
    if (wie && wie.kurz) return a.bon + ' · ' + zeit;
    return [a.bon, a.kasse, a.wer, a.datum + ' ' + zeit].filter(Boolean).join(' · ');
  }

  // Antippen: das vorhandene Fenster „Bon drucken“ der Kasse öffnen (letzte Bons ansehen/drucken/suchen). Es wird der
  // Knopf der Kasse ausgelöst – so bleibt es genau ein Weg, auch im Trainingsmodus (dort zeigt die Kasse die Übungsbons).
  function letzteBons() {
    try {
      if (doc.querySelector('dialog[open]') || doc.body.classList.contains('kc-abschluss-alarm')) return false;
      const knopf = doc.getElementById('printBonBtn');
      if (!knopf || knopf.disabled) return false;
      knopf.click();
      return true;
    } catch (e) { console.warn('Bon-Zeile: letzte Bons', e); return false; }
  }

  function bauen() {
    if (zeile) return zeile;
    zeile = doc.createElement('div');
    zeile.id = 'kcBonZeile'; zeile.hidden = true;
    zeile.setAttribute('role', 'button'); zeile.setAttribute('aria-label', 'Offener Bon – antippen zeigt die letzten Bons');
    zeile.addEventListener('click', letzteBons);
    // Bewusst nicht mit der Tastatur erreichbar (kein tabindex, keine Enter-Taste): Der Handscanner schickt nach jedem
    // Code „Enter“ – läge der Fokus auf der Zeile, ginge bei jedem Scan das Bon-Fenster auf.
    zeile.innerHTML = '<span class="kc-bz-bon"></span><span class="kc-bz-kasse"></span><span class="kc-bz-wer"></span>'
      + '<span class="kc-bz-zeit"><span class="kc-bz-datum"></span><b class="kc-bz-uhr"></b></span>';
    return zeile;
  }
  // Die Oberfläche baut den Warenkorb später (und bei Ansichtswechsel neu) – die Zeile gehört immer direkt vor die Liste
  // der Positionen. (Dort kann das Mengenfenster sie auf kleinen Tablets mit überdecken, siehe kc-mengenfenster.js.)
  function platz() {
    const liste = doc.getElementById('cartList');
    if (!liste || !liste.parentNode) return false;
    if (zeile.parentNode !== liste.parentNode || zeile.nextElementSibling !== liste) liste.parentNode.insertBefore(zeile, liste);
    return true;
  }
  function setze(sel, t) { const e = zeile.querySelector(sel); if (e && e.textContent !== t) e.textContent = t; if (e && e.hidden !== !t) e.hidden = !t; }
  function takt() {
    bauen();
    const a = an() ? daten() : null;
    if (!a || !platz()) { if (!zeile.hidden) zeile.hidden = true; doc.body.classList.remove('kc-bon-zeile-an'); return; }
    setze('.kc-bz-bon', a.bon); setze('.kc-bz-kasse', a.kasse); setze('.kc-bz-wer', a.wer);
    setze('.kc-bz-datum', a.datum + ' '); setze('.kc-bz-uhr', a.zeit);
    zeile.classList.toggle('kc-bz-uebung', a.uebung);
    zeile.classList.toggle('kc-bz-uhr-falsch', a.uhrFalsch);
    const minuten = a.uhrFalsch ? Math.max(1, Math.round(Math.abs(a.uhrAbweichungMs) / 60000)) : 0;
    zeile.title = [a.bon, a.kasse, a.wer, a.datum + ' ' + a.zeit].filter(Boolean).join(' · ')
      + ' – antippen: letzte Bons'
      + (a.uhrFalsch ? ` – Uhr dieses Geräts geht etwa ${minuten} Minute(n) ${a.uhrAbweichungMs < 0 ? 'vor' : 'nach'} (verglichen mit dem Kassen-PC)` : '');
    if (zeile.hidden) zeile.hidden = false;
    doc.body.classList.add('kc-bon-zeile-an');
    // Passt nicht alles in die Zeile: Kurzform „Bon 0464 · 19:30“. Erst lang messen, dann entscheiden.
    zeile.classList.remove('kc-bz-kurz');
    const wer = zeile.querySelector('.kc-bz-wer');
    const eng = zeile.scrollWidth > zeile.clientWidth + 1 || (wer && !wer.hidden && wer.scrollWidth > wer.clientWidth + 1);
    zeile.classList.toggle('kc-bz-kurz', eng);
  }
  function sicherTakt() { try { takt(); } catch (e) { console.warn('Bon-Zeile', e); } }
  function setzeAn(wert) {
    try { global.localStorage.setItem(LAGER, wert ? '1' : '0'); } catch (e) { /* Speicher gesperrt: bleibt bei der Voreinstellung */ }
    sicherTakt();
    return an();
  }

  function start() {
    if (start.laeuft) return; start.laeuft = true;
    const stil = doc.createElement('style'); stil.id = 'kcBonZeileStil'; stil.textContent = STIL;
    (doc.head || doc.documentElement).appendChild(stil);
    sicherTakt();
    global.setInterval(sicherTakt, TAKT_MS);
    global.addEventListener('resize', sicherTakt);
  }

  global.KCBonZeile = { an, setze: setzeAn, text, daten, letzteBons, pruefen: sicherTakt, uhrGrenzeMs: UHR_GRENZE_MS, liniePx: LINIE_PX, linieFarbe: LINIE_FARBE, version: VERSION };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})(window);
