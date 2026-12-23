// KC-FEIERABEND (Kasse): Knopf „🌙 Feierabend“ im MEHR-Menü. Der letzte Mitarbeiter drückt ihn, BEVOR er den
// Hauptschalter im Stromkasten umlegt. Der Kassen-PC prüft, ob alles übertragen ist, wartet höchstens kurz und fährt
// dann sauber herunter. Die Kasse zeigt, wann der Hauptschalter aus darf.
// Weg: Kasse -> eigener Kassen-Dienst auf dem PC (/kc-sync-feierabend, mit Schlüssel) -> Manager-Dienst (gekoppelt).
// Geschützt mit der Kassen-PIN (falls eingerichtet). Nichts geht verloren, wenn noch nicht alles übertragen ist:
// es liegt auf dem PC bzw. im Tablet und wird beim nächsten Start nachgereicht.
(function (global) {
  'use strict';
  const PIN_HASH_KEY = 'kc_pin_lock_hash_v1';
  const url = () => (global.KCSyncConnection?.buildUrl('/kc-sync-feierabend')) || 'http://127.0.0.1:47391/kc-sync-feierabend';
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const uhr = (iso) => (iso ? new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : '');
  const kasseId = () => { try { return global.KCSyncConnection?.config?.registerId || JSON.parse(localStorage.getItem('kc_master_v040') || '{}').registerId || null; } catch (e) { return null; } };
  let pollTimer = 0, fehlversuche = 0, zuletztFaehrt = false;

  async function anPc(aktion) {
    const a = await fetch(url(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
      body: JSON.stringify({ aktion, registerId: kasseId() }), signal: AbortSignal.timeout(8000) });
    const d = await a.json().catch(() => ({}));
    if (!a.ok || !d.ok) throw new Error(d.reason === 'not_paired' ? 'Kasse ist nicht mit dem PC gekoppelt.' : d.reason === 'unreachable' ? 'Manager-Dienst auf dem PC nicht erreichbar.' : (d.text || d.reason || `Fehler ${a.status}`));
    return d.daten;
  }
  // Auch die vom Kassen-PC abgelehnten Buchungen (KC-NACHREICHEN-OHNE-STAU) zählen als „noch nicht übertragen“.
  const anzahl = (k) => { try { return JSON.parse(localStorage.getItem(k) || '[]').length; } catch (e) { return 0; } };
  function tabletOffen() { return anzahl('kc_sync_offene_buchungen_v1') + anzahl('kc_sync_problem_buchungen_v1'); }
  async function pinStimmt(pin) {
    const soll = localStorage.getItem(PIN_HASH_KEY);
    if (!soll) return true;
    if (!/^\d{4,8}$/.test(String(pin || ''))) return false;
    return (await global.KCKrypto.sha256Hex(String(pin))) === soll;
  }

  function dialog() {
    let d = document.getElementById('kcFeierabendDialog');
    if (d) return d;
    d = document.createElement('dialog');
    d.id = 'kcFeierabendDialog';
    d.innerHTML = `<form method="dialog" class="dialog-card" style="max-width:560px">
      <button type="button" class="dialog-close-x" id="kcFaX" aria-label="Schließen" title="Schließen">×</button>
      <h2>🌙 Feierabend – Kassen-PC herunterfahren</h2>
      <p style="margin:.2rem 0 .8rem">Vor dem Hauptschalter drücken. Der PC prüft, ob alles übertragen ist, und fährt dann sauber herunter.</p>
      <div id="kcFaInhalt">Wird geprüft …</div>
      <div id="kcFaPinZeile" style="margin-top:.8rem"><label>Kassen-PIN<input id="kcFaPin" type="password" inputmode="numeric" maxlength="8" autocomplete="off" style="width:9rem;margin-left:.5rem"></label></div>
      <div id="kcFaMeldung" style="margin-top:.6rem;min-height:1.2em;color:#b42318"></div>
      <div class="dialog-actions" id="kcFaKnoepfe" style="display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.8rem"></div>
    </form>`;
    document.body.appendChild(d);
    d.querySelector('#kcFaX').onclick = () => schliessen();
    d.addEventListener('close', () => { clearInterval(pollTimer); pollTimer = 0; });
    return d;
  }
  function schliessen() { const d = document.getElementById('kcFeierabendDialog'); if (d?.open) d.close(); clearInterval(pollTimer); pollTimer = 0; }

  function zeichne(st, pruefung) {
    const inhalt = document.getElementById('kcFaInhalt'), knoepfe = document.getElementById('kcFaKnoepfe'), pinZeile = document.getElementById('kcFaPinZeile');
    const plan = st && st.plan;
    if (plan && plan.phase === 'faehrt_herunter') {
      zuletztFaehrt = true;
      inhalt.innerHTML = `<div style="font-size:1.25rem;font-weight:800;color:#166534">✓ Der Kassen-PC fährt um ${esc(uhr(plan.abschaltungUm))} Uhr herunter.</div>
        <ol style="margin:.6rem 0 0 1.2rem;line-height:1.5"><li>Warten, bis der kleine Monitor am PC <strong>schwarz</strong> ist (ca. 1–2 Minuten).</li><li>Dann den <strong>Hauptschalter</strong> im Stromkasten ausschalten.</li></ol>
        ${plan.allesUebertragen === false ? '<p style="color:#7c2d12;margin-top:.5rem">Noch nicht alles nach Hause übertragen – geht nicht verloren, wird morgen beim Start nachgereicht.</p>' : ''}`;
      pinZeile.hidden = true;
      knoepfe.innerHTML = '<button type="button" id="kcFaAbbrechen">Abbrechen – doch weiterarbeiten</button>';
      document.getElementById('kcFaAbbrechen').onclick = abbrechen;
      return;
    }
    if (plan && plan.phase === 'wartet') {
      inhalt.innerHTML = `<div style="font-weight:800">⏳ Letzte Buchungen werden übertragen … (höchstens 2 Minuten)</div>${liste(plan.punkte)}`;
      pinZeile.hidden = true;
      knoepfe.innerHTML = '<button type="button" id="kcFaAbbrechen">Abbrechen</button>';
      document.getElementById('kcFaAbbrechen').onclick = abbrechen;
      return;
    }
    const offen = tabletOffen();
    const netz = st && st.sicherheitsnetz;
    inhalt.innerHTML = (pruefung ? liste(pruefung.punkte) : '')
      + (offen ? `<p style="color:#7c2d12">Dieses Tablet: ${offen} Buchung(en) noch nicht beim PC – bitte kurz warten (WLAN prüfen).</p>` : '')
      + (netz && netz.aktiv ? `<p style="color:#475569;margin-top:.4rem">Sicherheitsnetz: ohne Knopfdruck fährt der PC um ${esc(uhr(netz.naechsteAbschaltung))} Uhr selbst herunter.</p>` : '');
    pinZeile.hidden = !localStorage.getItem(PIN_HASH_KEY);
    knoepfe.innerHTML = '<button type="button" class="primary" id="kcFaStart" style="font-weight:800">🌙 PC jetzt herunterfahren</button>'
      + (netz && netz.vorwarnung ? '<button type="button" id="kcFaSpaeter">⏰ 1 Stunde später</button>' : '')
      + '<button type="button" id="kcFaZu">Schließen</button>';
    document.getElementById('kcFaStart').onclick = starten;
    document.getElementById('kcFaZu').onclick = schliessen;
    const sp = document.getElementById('kcFaSpaeter'); if (sp) sp.onclick = spaeter;
  }
  function liste(punkte) {
    return `<ul style="list-style:none;padding:0;margin:.3rem 0">${(punkte || []).map((p) => `<li>${p.ok ? '✅' : '⏳'} ${esc(p.text)}</li>`).join('')}</ul>`;
  }
  function meldung(t) { const m = document.getElementById('kcFaMeldung'); if (m) m.textContent = t || ''; }

  async function aktualisieren() {
    try {
      const st = await anPc('status');
      fehlversuche = 0; meldung('');
      const pruefung = st.plan ? null : await anPc('pruefen').catch(() => null);
      zeichne(st, pruefung);
    } catch (e) {
      fehlversuche++;
      if (zuletztFaehrt && fehlversuche >= 2) {
        document.getElementById('kcFaInhalt').innerHTML = '<div style="font-size:1.25rem;font-weight:800;color:#166534">✓ Der Kassen-PC ist aus.</div><p>Jetzt den <strong>Hauptschalter</strong> ausschalten. Schönen Feierabend!</p>';
        document.getElementById('kcFaKnoepfe').innerHTML = '<button type="button" id="kcFaZu2">Schließen</button>';
        document.getElementById('kcFaZu2').onclick = schliessen; clearInterval(pollTimer); pollTimer = 0;
      } else meldung(/Failed to fetch|NetworkError|Load failed|abort/i.test(String(e && e.message)) ? 'Der Kassen-PC ist nicht erreichbar. Bitte WLAN und Kassen-PC prüfen.' : `PC nicht erreichbar: ${e.message}`);   // r173: kein englischer Browsertext
    }
  }
  async function starten() {
    if (!(await pinStimmt(document.getElementById('kcFaPin')?.value))) { meldung('Kassen-PIN stimmt nicht.'); return; }
    if (tabletOffen() && !confirm('Dieses Tablet hat noch nicht alle Buchungen an den PC gemeldet.\n\nTrotzdem herunterfahren? (Die Buchungen bleiben im Tablet und werden beim nächsten Start nachgereicht.)')) return;
    meldung('');
    try { const st = await anPc('starten'); zeichne(st, null); }
    catch (e) { meldung(`Nicht gestartet: ${e.message}`); return; }
    if (!pollTimer) pollTimer = setInterval(aktualisieren, 4000);
  }
  async function abbrechen() {
    try { const st = await anPc('abbrechen'); zuletztFaehrt = false; zeichne(st, await anPc('pruefen').catch(() => null)); meldung(''); global.KCMessages?.success?.('Herunterfahren abgebrochen.'); }
    catch (e) { meldung(`Abbrechen nicht möglich: ${e.message}`); }
  }
  async function spaeter() {
    try { await anPc('verschieben'); await aktualisieren(); } catch (e) { meldung(e.message); }
  }

  function oeffnen() {
    const d = dialog(); zuletztFaehrt = false; fehlversuche = 0;
    const pin = document.getElementById('kcFaPin'); if (pin) pin.value = '';
    if (!d.open) d.showModal();
    aktualisieren();
    if (!pollTimer) pollTimer = setInterval(aktualisieren, 5000);
  }

  function knopfEinbauen() {
    const grid = document.querySelector('#moreDialog .more-grid');
    if (!grid) return false;
    if (document.getElementById('kcFeierabendBtn')) return true;
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'kcFeierabendBtn'; b.textContent = '🌙 Feierabend';
    b.title = 'Kassen-PC vor dem Hauptschalter sauber herunterfahren';
    b.onclick = () => { const more = document.getElementById('moreDialog'); if (more?.open) more.close(); oeffnen(); };
    const schliessenKnopf = grid.querySelector('button[value="close"]');
    grid.insertBefore(b, schliessenKnopf || null);
    return true;
  }
  function init() { if (!knopfEinbauen()) setTimeout(init, 500); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  global.KCFeierabend = { oeffnen, anPc, pinStimmt };
})(window);
