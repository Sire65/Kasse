// KC-FEIERABEND (PC-Manager): Knopf „🌙“ oben in der Kopfzeile + Karte unter „Verbindung prüfen“.
//   Feierabend: PC prüft, ob alles übertragen ist, wartet höchstens 2 Minuten und fährt sauber herunter.
//   Sicherheitsnetz: hat niemand gedrückt, fährt der PC zur eingestellten Uhrzeit selbst herunter (mit 10 min Vorwarnung).
// Nur am Stand-PC selbst (Manager-Dienst). Im Fernmodus zu Hause wird nichts angezeigt.
(function (global) {
  'use strict';
  const el = (id) => document.getElementById(id);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const uhr = (iso) => (iso ? new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : '–');
  const ART = { gestartet: 'Feierabend gedrückt', windows_abschaltung: 'Windows fährt herunter', abgebrochen: 'Abgebrochen', verschoben: 'Verschoben', einstellungen: 'Einstellungen geändert', fehler: 'Fehler', sicherheitsnetz: 'Sicherheitsnetz' };
  const VON = (v) => (v === 'sicherheitsnetz' ? 'Sicherheitsnetz (Uhrzeit)' : v === 'desktop' ? 'Desktop-Knopf' : v === 'pc-manager' ? 'PC-Manager' : /^kasse:/.test(v || '') ? `Kasse ${v.slice(6)}` : (v || ''));

  async function lokal(pfad, methode = 'GET', daten) {
    const a = await fetch(`/kc-kassen-start/${pfad}`, { method: methode, cache: 'no-store',
      headers: methode === 'POST' ? { 'Content-Type': 'application/json', 'X-KC-Aktion': '1' } : {}, body: methode === 'POST' ? JSON.stringify(daten || {}) : undefined });
    return { ok: a.ok, status: a.status, daten: await a.json().catch(() => ({})) };
  }
  const fern = () => { try { return global.KCFernmodus?.modus?.() === 'fern'; } catch (e) { return false; } };

  function karte() {
    const ansicht = document.querySelector('[data-view-panel="verbindung"]');
    if (!ansicht) return null;
    let k = el('kcFeierabendKarte');
    if (k) return k;
    k = document.createElement('article');
    k.className = 'secure-card'; k.id = 'kcFeierabendKarte'; k.hidden = true;
    k.innerHTML = '<h3>🌙 Feierabend – PC sauber herunterfahren</h3><div id="kcFaKInhalt" class="vb-hinweis">Wird geprüft …</div><div id="kcFaKEinst" style="margin-top:12px;padding-top:10px;border-top:1px solid #e2e8f0"></div><div id="kcFaKProt" style="margin-top:12px;padding-top:10px;border-top:1px solid #e2e8f0"></div>';
    const nach = el('kcStandBrueckeKarte');
    if (nach && nach.parentNode === ansicht) ansicht.insertBefore(k, nach.nextSibling); else ansicht.appendChild(k);
    return k;
  }
  function kopfKnopf(sichtbar, laeuft) {
    const meta = document.querySelector('.header-meta'); if (!meta) return;
    let b = el('kcFeierabendKopf');
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.id = 'kcFeierabendKopf';
      b.style.cssText = 'border:1px solid rgba(255,255,255,.35);background:transparent;color:inherit;border-radius:8px;padding:2px 8px;cursor:pointer;font-size:1rem;margin-left:6px';
      b.onclick = () => (laeuftJetzt ? abbrechen() : starten());
      meta.appendChild(b);
    }
    b.hidden = !sichtbar;
    b.textContent = laeuft ? '🌙 läuft …' : '🌙';
    b.title = laeuft ? 'PC fährt herunter – klicken zum Abbrechen' : 'Feierabend: PC vor dem Hauptschalter sauber herunterfahren';
  }
  let laeuftJetzt = false;

  function inhaltHtml(st, pruefung) {
    const plan = st.plan, netz = st.sicherheitsnetz || {};
    if (plan && plan.phase === 'faehrt_herunter') return `<div style="font-weight:800;color:#166534;font-size:1.1rem">✓ PC fährt um ${esc(uhr(plan.abschaltungUm))} Uhr herunter (${esc(VON(plan.von))}).</div><div>Erst wenn der Monitor schwarz ist, den Hauptschalter ausschalten.</div>`;
    if (plan && plan.phase === 'wartet') return `<div style="font-weight:800">⏳ Letzte Buchungen werden übertragen … (höchstens 2 Minuten)</div>${liste(plan.punkte)}`;
    if (plan && plan.phase === 'fehler') return `<div style="color:#b42318;font-weight:700">Herunterfahren fehlgeschlagen: ${esc(plan.fehler)}</div><div class="hint">Lösung: Windows-Start → Ein/Aus → Herunterfahren.</div>`;
    return (pruefung ? liste(pruefung.punkte) : '')
      + (netz.aktiv ? `<div class="hint" style="margin-top:6px">Sicherheitsnetz: ohne Knopfdruck fährt der PC um <strong>${esc(uhr(netz.naechsteAbschaltung))} Uhr</strong> selbst herunter${netz.verschoben ? ' (verschoben)' : ''}.</div>` : '<div class="hint" style="margin-top:6px">Sicherheitsnetz heute nicht aktiv.</div>')
      + (netz.vorwarnung ? '<div style="color:#b45309;font-weight:700;margin-top:6px">⚠ Der PC fährt in wenigen Minuten automatisch herunter.</div>' : '');
  }
  function liste(punkte) { return `<ul style="list-style:none;padding:0;margin:.3rem 0">${(punkte || []).map((p) => `<li>${p.ok ? '✅' : '⏳'} ${esc(p.text)}</li>`).join('')}</ul>`; }

  async function zeichne() {
    if (fern()) { kopfKnopf(false, false); const k = el('kcFeierabendKarte'); if (k) k.hidden = true; return; }
    const s = await lokal('feierabend-status').catch(() => ({ ok: false }));
    const k = karte();
    if (!s.ok) { kopfKnopf(false, false); if (k) k.hidden = true; return; }
    const st = s.daten; laeuftJetzt = !!(st.plan && st.plan.phase !== 'fehler');
    kopfKnopf(true, laeuftJetzt);
    if (!k) return;
    k.hidden = false;
    const pr = st.plan ? null : (await lokal('feierabend-pruefen', 'POST').catch(() => null));
    const netz = st.sicherheitsnetz || {};
    el('kcFaKInhalt').innerHTML = inhaltHtml(st, pr && pr.ok ? pr.daten : null)
      + '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">'
      + (laeuftJetzt ? '<button type="button" id="kcFaKAbbrechen">Abbrechen – doch weiterarbeiten</button>' : '<button type="button" class="primary" id="kcFaKStart">🌙 Feierabend: PC jetzt herunterfahren</button>')
      + (netz.aktiv && !laeuftJetzt ? '<button type="button" id="kcFaKSpaeter">⏰ Sicherheitsnetz 1 Stunde später</button>' : '') + '</div>';
    if (el('kcFaKStart')) el('kcFaKStart').onclick = starten;
    if (el('kcFaKAbbrechen')) el('kcFaKAbbrechen').onclick = abbrechen;
    if (el('kcFaKSpaeter')) el('kcFaKSpaeter').onclick = spaeter;

    const einst = el('kcFaKEinst');
    if (!einst.contains(document.activeElement)) {
      const e = st.einstellungen || {};
      einst.innerHTML = '<div style="font-weight:700">Sicherheitsnetz (falls niemand drückt)</div>'
        + '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:6px">'
        + `<label><input type="checkbox" id="kcFaKNetz" ${e.sicherheitsnetz ? 'checked' : ''}> automatisch herunterfahren um</label>`
        + `<input type="time" id="kcFaKUhr" value="${esc(e.uhrzeit || '23:30')}" style="width:7rem">`
        + '<button type="button" id="kcFaKSpeichern">Speichern</button></div>'
        + '<div class="hint" style="font-size:.85rem;margin-top:4px">Uhrzeit nach Marktende, aber VOR der Zeituhr bzw. dem Hauptschalter. 10 Minuten vorher erscheint eine Warnung an Kassen und PC (mit „1 Stunde später“). Zeiten nach Mitternacht (z. B. 00:30) gelten für die Nacht.</div>';
      el('kcFaKSpeichern').onclick = async () => {
        const a = await lokal('feierabend-einstellungen', 'POST', { sicherheitsnetz: el('kcFaKNetz').checked, uhrzeit: el('kcFaKUhr').value });
        if (!a.ok) alert(`Nicht gespeichert: ${a.daten.fehler || a.status}`); else global.KCManagerMessages?.success?.('Sicherheitsnetz gespeichert.');
        document.activeElement?.blur?.(); zeichne();
      };
    }
    const prot = (st.protokoll || []).slice().reverse();
    el('kcFaKProt').innerHTML = '<div style="font-weight:700">Protokoll (letzte Einträge)</div>'
      + (prot.length ? `<ul style="margin:4px 0 0 1rem;font-size:.85rem">${prot.map((z) => `<li>${esc(new Date(z.zeit).toLocaleString('de-DE'))} – ${esc(ART[z.art] || z.art)}${z.von ? ` (${esc(VON(z.von))})` : ''}${z.allesUebertragen === false ? ' – noch nicht alles übertragen' : ''}${z.text ? `: ${esc(z.text)}` : ''}</li>`).join('')}</ul>` : '<div class="hint">Noch keine Einträge.</div>');
  }

  async function starten() {
    if (!confirm('Feierabend: PC jetzt herunterfahren?\n\nDer PC prüft, ob alles übertragen ist, wartet höchstens 2 Minuten und fährt dann herunter (Kassen, TV-Bildschirm, alles).\n\nErst wenn der Monitor schwarz ist, den Hauptschalter ausschalten.')) return;
    const a = await lokal('feierabend-starten', 'POST', {}).catch((e) => ({ ok: false, daten: { fehler: e.message } }));
    if (!a.ok) alert(`Nicht gestartet: ${a.daten.fehler || a.status}`);
    zeichne();
  }
  async function abbrechen() {
    if (!confirm('Herunterfahren abbrechen und weiterarbeiten?')) return;
    const a = await lokal('feierabend-abbrechen', 'POST', {}).catch((e) => ({ ok: false, daten: { fehler: e.message } }));
    if (!a.ok) alert(`Abbrechen nicht möglich: ${a.daten.fehler || a.status}\n\nNotfall: Windows-Taste + R → shutdown /a → Enter.`);
    else global.KCManagerMessages?.success?.('Herunterfahren abgebrochen.');
    zeichne();
  }
  async function spaeter() {
    const a = await lokal('feierabend-verschieben', 'POST', { minuten: 60 }).catch((e) => ({ ok: false, daten: { fehler: e.message } }));
    if (!a.ok) alert(`Nicht möglich: ${a.daten.fehler || a.status}`);
    zeichne();
  }

  function init() { zeichne(); setInterval(zeichne, 10000); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  global.KCFeierabendManager = { zeichne, starten, abbrechen, spaeter };
})(window);
