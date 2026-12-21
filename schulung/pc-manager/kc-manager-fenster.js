/* KC-MANAGER-EIN-FENSTER (r147, PRUEFUNG_FUENF M9): Der PC-Manager darf nur in EINEM Fenster arbeiten.
 *
 * BEFUND: Jedes Fenster hält den ganzen Manager-Stand (Abschlüsse, Zählungen, Verkäufe …) im Arbeitsspeicher und schreibt ihn
 * mit saveAll komplett zurück. Waren zwei Fenster offen, überschrieb Fenster B mit seinem alten Stand die Importe aus Fenster A.
 *
 * LÖSUNG – dasselbe Vorgehen wie KC-KASSE-EIN-FENSTER (pos/kc-kasse-fenster.js), ohne Server:
 *   1. Ein neu geöffnetes Fenster fragt über den gemeinsamen Browser-Speicher, ob der Manager schon offen ist.
 *      Antwortet ein Fenster, sperrt sich das NEUE Fenster (Hinweis über dem ganzen Bildschirm).
 *   2. Sicherheitsnetz: Schreibt ein ANDERES Fenster (oder ein anderes Programm derselben Herkunft, z. B. „Markt neu starten“)
 *      den Manager-Stand, sperrt sich dieses Fenster – sein Stand ist veraltet.
 *   3. „Hier weiterarbeiten“ übernimmt den Manager in dieses Fenster: die anderen sperren sich, dieses lädt neu.
 * Ein gesperrtes Fenster speichert nichts (saveAll fragt KCManagerFenster.gesperrt()).
 * Nicht für eingebettete Ansichten (Lernvideo) und Coach-Aufrufe. Kasse und Schulung haben verschiedene Adressen und stören sich nicht.
 */
(function (global) {
  'use strict';
  const VERSION = '1.0.0', KANAL = 'kc_manager_fenster_v1', WARTEN_MS = 450;
  // Die Ablagen, die saveAll (app.js) schreibt. Ändert ein anderes Fenster eine davon, ist dieser Stand veraltet.
  const STAND = new Set(['kcm_groups', 'kcm_articles', 'kcm_accounts', 'kcm_settings', 'kcm_registers', 'kcm_sales', 'kcm_devices', 'kcm_receipt',
    'kcm_closings', 'kcm_cashcounts', 'kcm_sync', 'kcm_cash_movements', 'kcm_cash_audit', 'kcm_withdrawals', 'kcm_discount_audit', 'kcm_sync_queue',
    'kcm_sync_log', 'kcm_sync_conflicts', 'kcm_price_history', 'kcm_tips', 'kcm_deposit_groups', 'kcm_practice', 'kcm_exchange_used', 'kcm_exchange_log',
    'kcm_pos_admin_audit', 'kcm_pos_admin_changes', 'kcm_exchange_staff', 'kcm_exchange_shifts', 'kcm_exchange_purchases', 'kcm_exchange_expenses',
    'kcm_exchange_inventory']);
  const doc = global.document;
  const parameter = new URLSearchParams(global.location.search);
  const eingebettet = (() => { try { return global.top !== global; } catch (e) { return true; } })();
  const ausgenommen = eingebettet || parameter.get('embeddedTraining') === '1' || parameter.get('coach') === '1';
  const gleicherPfad = (p) => String(p || '').replace(/index\.html$/, '');
  const meinPfad = gleicherPfad(global.location.pathname);
  const ich = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`, start = Date.now();
  let inhaber = false, gesperrt = false, grund = '';

  function sende(art, zusatz) {
    try { global.localStorage.setItem(KANAL, JSON.stringify({ art, id: ich, start, pfad: meinPfad, n: Math.random(), ...(zusatz || {}) })); } catch (e) { /* Speicher voll: dann ohne Abgleich */ }
  }
  function zeigeSperre() {
    if (!doc.body || doc.getElementById('kcmFensterSperre')) return;
    const wand = doc.createElement('div');
    wand.id = 'kcmFensterSperre'; wand.setAttribute('role', 'alertdialog'); wand.setAttribute('aria-modal', 'true'); wand.setAttribute('aria-labelledby', 'kcmFensterSperreTitel');
    wand.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483647;background:rgba(12,24,48,.93);display:flex;align-items:center;justify-content:center;padding:24px;';
    wand.innerHTML = '<div style="background:#fff;color:#12233f;max-width:560px;width:100%;border-radius:18px;padding:28px 26px;font:18px/1.45 system-ui,Segoe UI,Arial,sans-serif;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.45)">'
      + '<div style="font-size:54px;line-height:1" aria-hidden="true">⚠</div>'
      + '<h2 id="kcmFensterSperreTitel" style="margin:10px 0 8px;font-size:26px">Der PC-Manager ist schon in einem anderen Fenster offen</h2>'
      + '<p id="kcmFensterSperreText" style="margin:0 0 18px"></p>'
      + '<button type="button" id="kcmFensterUebernehmen" style="font:inherit;font-weight:700;min-height:64px;width:100%;border:0;border-radius:14px;background:#173765;color:#fff;cursor:pointer;padding:12px 16px">Hier weiterarbeiten</button>'
      + '<p style="margin:14px 0 0;font-size:15px;color:#4a5a75">„Hier weiterarbeiten“ sperrt das andere Fenster und lädt hier den aktuellen Stand. Gespeichertes bleibt erhalten.</p></div>';
    doc.body.appendChild(wand);
    doc.getElementById('kcmFensterSperreText').textContent = grund === 'geaendert'
      ? 'In einem anderen Fenster wurde gerade der Manager-Stand gespeichert (z. B. Abschlüsse eingelesen). Damit nichts überschrieben wird, ist dieses Fenster angehalten und speichert nichts mehr.'
      : 'Zwei Fenster würden sich gegenseitig eingelesene Abschlüsse und Zählungen überschreiben. Bitte im anderen Fenster weiterarbeiten und dieses hier schließen.';
    doc.getElementById('kcmFensterUebernehmen').addEventListener('click', uebernehmen);
    try { doc.getElementById('kcmFensterUebernehmen').focus(); } catch (e) { /* egal */ }
  }
  function sperren(warum) {
    if (gesperrt) return;
    gesperrt = true; inhaber = false; grund = warum;
    if (doc.body) zeigeSperre(); else doc.addEventListener('DOMContentLoaded', zeigeSperre, { once: true });
  }
  function uebernehmen() {
    sende('uebernahme');
    global.setTimeout(() => { try { global.location.reload(); } catch (e) { /* egal */ } }, 200);
  }
  function beiSpeicher(ereignis) {
    if (gesperrt && ereignis.key !== KANAL) return;
    if (ereignis.key === KANAL && ereignis.newValue) {
      let m; try { m = JSON.parse(ereignis.newValue); } catch (e) { return; }
      if (!m || m.id === ich || gleicherPfad(m.pfad) !== meinPfad) return;
      if (m.art === 'frage' && !gesperrt && (inhaber || start < m.start || (start === m.start && ich < m.id))) sende('besetzt', { an: m.id });
      else if (m.art === 'besetzt' && m.an === ich) sperren('offen');
      else if (m.art === 'uebernahme') sperren('offen');
      return;
    }
    // Sicherheitsnetz: ein anderes Fenster hat den Manager-Stand geschrieben oder gelöscht. Gilt für jede Adresse dieser Herkunft
    // (zweiter Manager, „Markt neu starten“): der Stand hier ist dann veraltet und würde das andere beim Speichern überschreiben.
    if (ereignis.key && STAND.has(ereignis.key)) sperren('geaendert');
  }
  function fragen() { if (!gesperrt) sende('frage'); }
  if (!ausgenommen) {
    global.addEventListener('storage', beiSpeicher);
    fragen();
    global.setTimeout(() => { if (!gesperrt) inhaber = true; }, WARTEN_MS);
    doc.addEventListener('visibilitychange', () => { if (!doc.hidden) fragen(); });
  }
  // entschieden: erst nach der kurzen Rückfrage (WARTEN_MS) steht fest, ob dieses Fenster arbeiten darf.
  // Bewusst NICHT genutzt, um das Speichern beim Start zu verschieben: das Start-Speichern schreibt nur zurück, was das Fenster eben
  // gelesen hat. Später ausgeführt, überschrieb es in der Schulung die gerade automatisch geladenen Vorführdaten (r147, Prüflauf).
  global.KCManagerFenster = Object.freeze({ version: VERSION, gesperrt: () => gesperrt, inhaber: () => inhaber, entschieden: () => ausgenommen || gesperrt || inhaber, WARTEN_MS, aktiv: !ausgenommen, kennung: ich });
})(window);
