/* KC SCHULUNG - beliebig viele Uebungstablets ueber einen QR.                          08.09.2026
 * Aufruf: pos/index.html?schulung=1 (Schulungs-QR aus der Markttag-Uebersicht).
 * 0.1.2 (KC-SCHULUNG-FEST, r167): In der Schulungskasse (schulung/pos/, KC_SCHULUNG_FEST) laeuft die Schulung immer, auch ohne
 *   ?schulung=1; ?schulung=0 hat dort keine Wirkung. In der echten Kasse bleibt ?schulung=0 der Rueckweg.
 * 0.1.5 (KC-UEBUNG-SCHREIBT-NICHT-ECHT, r186): Die Schulungskasse schreibt Übungsmodus und Kennung nicht mehr in die gemeinsamen Einstellungen.
 * 0.1.4 (r181): Ein Schulungstablet (?schulung=1) nennt beim Versuch, den Trainingsmodus auszuschalten, den Rueckweg (?schulung=0).
 * 0.1.3 (KC-SCHULUNG-NICHT-ERBEN, r180): Der Merker der Schulungskasse (fest:true) gilt nicht fuer die echte Kasse im selben
 *   Browser - sie blieb sonst im Uebungsmodus haengen. Ein Schulungstablet ueber ?schulung=1 bleibt wie bisher eines.
 * - eigene Kennung je Tablet (SCHULUNG-nn, vom Webserver vergeben, danach gemerkt)
 * - Trainingsmodus fest an und nicht abschaltbar: alle Bons in der T-Liste, nie im Umsatz
 * - keine Kopplung an einen Kassendienst (Kassenkonflikt-Sperre bleibt fuer Kasse 1/2)
 * - Lebenszeichen alle 30 s an den Webserver (der die Kasse ausliefert) -> Liste in der Uebersicht
 */
(function (global) {
  'use strict';
  const q = new URLSearchParams(location.search);
  const LAGER = 'kc.schulung.v1', FEST = global.KC_SCHULUNG_FEST === true;
  let st; try { st = JSON.parse(localStorage.getItem(LAGER) || 'null'); } catch (e) { st = null; }
  if (!FEST && st && st.fest === true && q.get('schulung') !== '1') { localStorage.removeItem(LAGER); st = null; }   // KC-SCHULUNG-NICHT-ERBEN (r180)
  if ((q.get('schulung') === '1' || FEST) && !(st && st.aktiv)) { st = { aktiv: true, kennung: '', name: '', seit: new Date().toISOString(), ...(FEST ? { fest: true } : {}) }; localStorage.setItem(LAGER, JSON.stringify(st)); }
  if (!FEST && st && st.fest === true) { delete st.fest; localStorage.setItem(LAGER, JSON.stringify(st)); }   // ueber ?schulung=1 bewusst zum Schulungstablet gemacht
  if (q.get('schulung') === '0' && st && !FEST) { localStorage.removeItem(LAGER); st = null; }
  if (!st || !st.aktiv) return;
  const speichern = () => { try { localStorage.setItem(LAGER, JSON.stringify(st)); } catch (e) { /* voll */ } };
  const basis = location.origin;

  function trainingFest() {
    try {
      const name = st.kennung ? 'Schulung ' + st.kennung.replace('SCHULUNG-', '') : '';
      if (typeof state !== 'undefined' && state && state.master) { state.master.trainingMode = true; if (st.kennung) { state.master.registerId = st.kennung; state.master.registerName = name; } }
      // KC-UEBUNG-SCHREIBT-NICHT-ECHT (r186): Die Schulungskasse behält Übungsmodus und Kennung für sich – sie teilt sich die
      // gespeicherten Einstellungen mit der echten Kasse. Nur ein Schulungstablet (?schulung=1) merkt sich beides dort.
      if (FEST) return;
      const m = JSON.parse(localStorage.getItem('kc_master_v040') || '{}');
      let g = false;
      if (m.trainingMode !== true) { m.trainingMode = true; g = true; }
      if (st.kennung && m.registerId !== st.kennung) { m.registerId = st.kennung; m.registerName = name; g = true; }
      if (g) localStorage.setItem('kc_master_v040', JSON.stringify(m));
    } catch (e) { /* egal */ }
  }
  /* Trainingsmodus darf hier niemand ausschalten - Schalter abfangen */
  function schalterSperren() {
    ['trainingModeTopBtn', 'trainingModeBtn'].forEach((id) => { const b = document.getElementById(id); if (b && !b.dataset.kcSchulung) { b.dataset.kcSchulung = '1'; b.addEventListener('click', (e) => { e.stopImmediatePropagation(); e.preventDefault(); trainingFest(); global.setSystemHint?.(FEST ? 'Schulung: Trainingsmodus bleibt an' : 'Schulung: Trainingsmodus bleibt an. Dieses Tablet ist als Schulungstablet eingerichtet – zurück zur echten Kasse: Adresse der Kasse mit ?schulung=0 öffnen, dann den Trainingsmodus ausschalten.', FEST ? undefined : 'warn'); }, true); } });
  }
  /* 02.12.2026 (Betreiber): im Band steht nur noch TRAINING. Mit Kennung und Name wurde es so breit,
     dass es auf dem alten Samsung-Tablet (ca. 960 Punkte breit) das Schloss in der Kopfzeile verdeckte -
     damit kam man nicht mehr an "Bildschirm reinigen". Kennung und Name stehen jetzt im Hinweistext;
     Antippen zum Namen-Eintragen bleibt wie bisher. */
  function bandTitel() { return `Schulung ${st.kennung || '…'}${st.name ? ' · ' + st.name : ''} · Übungsdaten, kein Umsatz · Tippen: Namen eintragen`; }
  function band() {
    if (document.getElementById('kcSchulungBand')) return;
    const b = document.createElement('div'); b.id = 'kcSchulungBand';
    b.style.cssText = 'position:fixed;left:50%;top:0;transform:translateX(-50%);z-index:200;background:#b45309;color:#fff;font:700 13px/1 system-ui;padding:5px 14px;white-space:nowrap;border-radius:0 0 10px 10px;box-shadow:0 2px 6px rgba(0,0,0,.4);pointer-events:auto;cursor:pointer';
    b.textContent = 'TRAINING';
    b.title = bandTitel(); b.addEventListener('click', () => { const n = prompt('Dein Name für die Schulung:', st.name || ''); if (n !== null) { st.name = n.trim().slice(0, 40); speichern(); b.title = bandTitel(); lebenszeichen(); } });
    document.body.appendChild(b);
  }
  async function lebenszeichen() {
    try {
      let bons = 0; try { bons = readTrainingTransactions().length; } catch (e) { bons = 0; }
      const r = await fetch(basis + '/schulung/anmelden', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kennung: st.kennung, name: st.name, bons, geraet: navigator.platform || '' }) });
      const j = await r.json();
      if (j && j.kennung && !st.kennung) { st.kennung = j.kennung; speichern(); trainingFest(); const b = document.getElementById('kcSchulungBand'); if (b) b.title = bandTitel(); }
    } catch (e) { /* Webserver nicht erreichbar - Schulung laeuft trotzdem, nur ohne Liste */ }
  }
  /* Uebungskonten (bisher in der Schulungs-app.js): KONTO ueben, ohne das Limit eines echten Kontos zu brauchen.
     Nur in der Schulungskasse - ein Uebungskonto gehoert nie in die echte Kasse. Vorhandene Konten bleiben unberuehrt. */
  function uebungskonten() {
    if (!FEST) return;
    try {
      // KC-UEBUNGSKONTO-NUR-UEBUNG (r186, sechzehnte Prüfung): eigene Liste – sie standen sonst im selben Browser auch in der echten Kasse.
      const alle = kcAccounts(), neu = [
        { id: 'ACC-BAUHOF', name: 'Bauhof Werne', status: 'active', validFrom: '2026-09-01', validUntil: '2027-01-31', limit: 500, allowedGroups: ['Speisen', 'Getränke'], allowProducts: [], blockProducts: [], version: 1 },
        { id: 'ACC-TESTFIRMA', name: 'Testfirma (nur Übung)', status: 'active', validFrom: '2020-01-01', validUntil: '2099-12-31', limit: 99999, allowedGroups: ['Speisen', 'Getränke', 'Pfand', 'Favoriten', 'Kombi', 'Sonstiges'], allowProducts: [], blockProducts: [], version: 1 }
      ].filter((k) => !alle.some((x) => x.id === k.id)).map((k) => ({ ...k, approvedAt: new Date().toISOString() }));
      if (neu.length) kcWrite(KC_ACCOUNT_UEBUNG_KEY, [...kcRead(KC_ACCOUNT_UEBUNG_KEY), ...neu]);
    } catch (e) { console.warn('Schulung: Übungskonten', e); }
  }
  function start() { trainingFest(); uebungskonten(); schalterSperren(); band(); lebenszeichen(); setInterval(lebenszeichen, 30000); setInterval(schalterSperren, 3000); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  global.KCSchulung = { stand: () => st };
})(window);
