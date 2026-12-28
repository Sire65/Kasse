// KC-PROTOKOLL-LUECKENLOS (M19, r197): Menüpunkt „Änderungsprotokoll“ unter „Auswertung & Daten“.
// Zeigt je Kasse, ob das nummerierte Protokoll vollständig ist, und die Einträge dazu.
//   • Prüfergebnis: lückenlos, Lücke (welche Nummern), verändert (welche Nummern) oder unbekannt. Unbekannt gilt nie als in Ordnung (Regel 11).
//   • Im Protokoll steht nur eine Kennung. Der Name kommt hier aus der Bedienerliste dieses PC-Managers dazu, solange es die Person dort gibt.
//   • Nur am Stand-PC. Zu Hause steht „Stand unbekannt“.
//   • Es wird nichts gelöscht; die Aufbewahrungsfrist ist noch offen.
(function (global) {
  'use strict';
  const VERSION = '1.0.0', DIENST = 'http://127.0.0.1:47392', TAG_MS = 86400000;
  const el = (id) => document.getElementById(id);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const zeit = (w) => { const d = new Date(w); return Number.isFinite(d.getTime()) ? d.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'unbekannt'; };
  const heute = () => new Date().toLocaleDateString('sv-SE');
  const tagMs = (w) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(w || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : null; };
  const OBJEKT = { article: 'Artikel', group: 'Warengruppe', settings: 'Einstellungen', 'display-profile': 'Kassenansicht', package: 'Kombination', offer: 'Preisaktion', 'cart-item': 'Bonzeile', account: 'Konto', transaction: 'Bon' };
  const AKTION = { login: 'Anmeldung', logout: 'Abmeldung', 'changeset-export': 'Änderungspaket erstellt', 'config-check': 'Konfiguration geprüft', 'config-import': 'Konfiguration übernommen', 'diagnostic-export': 'Diagnose erstellt', 'diagnostics-clear': 'Diagnose geleert', 'developer-access': 'Entwicklerzugang' };
  const VERB = { create: 'angelegt', update: 'geändert', delete: 'gelöscht', reversal: 'storniert', 'price-override': 'Preis geändert', 'manual-start': 'von Hand gestartet', 'manual-stop': 'von Hand beendet' };
  const ERGEBNIS = { success: 'erledigt', rejected: 'abgelehnt', error: 'Fehler', warning: 'Warnung', info: 'Hinweis' };
  let daten = null, stand = null, grund = '';

  function namen() {
    const m = new Map([['HAUPTVERWALTER', 'Hauptverwalter']]), k = global.KCAuditCore && global.KCAuditCore.kennung;
    try {
      const s = settings; if (!k) return m;
      (s.operatorProfiles || []).forEach((p) => { if (p && p.id) m.set(k(p.id), p.name); });
      if (s.superAdminAccess && s.superAdminAccess.credentialId) m.set(k(s.superAdminAccess.credentialId), (s.superAdminAccess.owner || 'Hauptverwalter'));
    } catch (e) { /* ohne Liste nur die Kennung */ }
    return m;
  }
  const wer = (kennung, m) => (m.has(kennung) ? `${m.get(kennung)} (${kennung})` : kennung === 'unbekannt' ? 'unbekannt' : `${kennung} – Name nicht hinterlegt`);
  function was(e) {
    if (e.entity && e.action.startsWith(e.entity + '-')) { const v = e.action.slice(e.entity.length + 1); return `${OBJEKT[e.entity] || e.entity} ${VERB[v] || v}`; }
    return AKTION[e.action] || e.action;
  }
  const wert = (v) => (v === undefined || v === null || v === '' ? '–' : typeof v === 'object' ? JSON.stringify(v) : String(v));
  function inhalt(e) {
    const t = [], b = e.before, a = e.after;
    if (e.entityId && e.entity !== 'settings') t.push(e.entityId);
    if (a && a.gekuerzt) t.push(`geändert: ${(a.felder || []).join(', ')} (Inhalt zu groß, nicht festgehalten)`);
    else if (a && Array.isArray(a.felder) && Object.keys(a).length === 1) t.push(`geändert: ${a.felder.join(', ')}`);
    else if (e.action.endsWith('-create') || e.action.endsWith('-delete')) { const o = a || b; if (o && o.name) t.push(o.name); if (o && o.price !== undefined) t.push(`Preis ${o.price}`); }
    else if (a || b) [...new Set([...Object.keys(b || {}), ...Object.keys(a || {})])].forEach((k) => t.push(`${k}: ${wert((b || {})[k])} → ${wert((a || {})[k])}`));
    if (e.reason) t.push(e.reason);
    if (e.metadata && e.metadata.details) t.push(e.metadata.details);
    if (e.metadata && e.metadata.uebung) t.push('im Übungsmodus');
    return t.join(' · ');
  }

  async function hole(pfad, optionen = {}) {
    const a = await fetch(DIENST + pfad, { cache: 'no-store', signal: AbortSignal.timeout(15000), ...optionen });
    const d = await a.json().catch(() => null);
    if (!a.ok || !d || d.ok !== true) throw new Error(a.status === 404 ? 'alt' : d && d.error === 'nur_am_stand' ? 'fern' : 'aus');
    return d;
  }
  const GRUENDE = { alt: 'Der Dienst auf dem Stand-PC ist noch eine ältere Version und führt kein Änderungsprotokoll.', fern: 'Das Änderungsprotokoll ist nur direkt am Stand-PC zu sehen.', aus: 'Der Dienst auf dem Stand-PC antwortet nicht.' };
  let nummer = 0;
  async function laden() {
    const dies = ++nummer, von = tagMs(el('apVon').value), bis = tagMs(el('apBis').value), q = new URLSearchParams();
    if (von !== null) q.set('von', von); if (bis !== null) q.set('bis', new Date(bis).setDate(new Date(bis).getDate() + 1));
    if (el('apKasse').value) q.set('kasse', el('apKasse').value); if (el('apSuche').value.trim()) q.set('suche', el('apSuche').value.trim());
    let s = null, d = null, g = '';
    try { [s, d] = await Promise.all([hole('/audit-protokoll/stand'), hole('/audit-protokoll/liste?' + q)]); } catch (e) { s = d = null; g = GRUENDE[e && e.message] ? e.message : 'aus'; }
    if (dies !== nummer) return;   // eine neuere Abfrage läuft schon
    stand = s; daten = d; grund = g; zeichnen();
  }
  const nummern = (l) => l.map(([a, b]) => (a === b ? `Nr. ${a}` : `Nr. ${a} bis ${b}`)).join(', ');
  function zustandText(k) {
    const alt = Date.now() - Date.parse(k.letzte) > TAG_MS ? ' – seit über einem Tag nichts Neues' : '';
    const neu = k.neubeginnNach !== null ? ` Zählung neu begonnen am ${zeit(k.erste)} (davor bis Nr. ${k.neubeginnNach}).` : '';
    const ende = ` Stand ${zeit(k.letzte)}${alt}.${neu}`;
    if (k.zustand === 'veraendert') return `⛔ Verändert: Nr. ${k.veraendert.join(', ')} passt nicht zur Prüfsumme.${k.luecken.length ? ` Außerdem fehlt ${nummern(k.luecken)}.` : ''}${ende}`;
    if (k.zustand === 'luecke') return `⚠ Lücke: Es ${k.fehlend === 1 ? 'fehlt' : 'fehlen'} ${nummern(k.luecken)}. An der Kasse „Protokoll noch einmal senden“ antippen.${ende}`;
    return `✓ Lückenlos: Nr. 1 bis ${k.bis}.${ende}`;
  }
  function zeichnen() {
    const s = el('apStand'), body = el('apZeilen'); if (!s || !body) return;
    if (!daten || !stand) { s.innerHTML = `<p class="kc-ap-warn">${esc(grund ? GRUENDE[grund] + ' Stand unbekannt.' : 'Wird geladen …')}</p>`; body.innerHTML = ''; el('apTabelle').hidden = true; el('apAnzahl').textContent = ''; return; }
    s.innerHTML = stand.ketten.map((k) => `<p class="kc-ap-${esc(k.zustand)}"><strong>${esc(k.kasse)}</strong> ${esc(zustandText(k))}</p>`).join('')
      + stand.unbekannt.map((k) => `<p class="kc-ap-warn"><strong>${esc(k)}</strong> Unbekannt: Diese Kasse hat noch kein Protokoll gemeldet.</p>`).join('')
      + (!stand.ketten.length && !stand.unbekannt.length ? '<p class="kc-ap-warn">Noch keine Kasse hat ein Protokoll gemeldet. Stand unbekannt.</p>' : '');
    const sel = el('apKasse'), jetzt = sel.value; sel.innerHTML = '<option value="">Alle Kassen</option>' + daten.kassen.map((k) => `<option>${esc(k)}</option>`).join(''); sel.value = daten.kassen.includes(jetzt) ? jetzt : '';
    const m = namen(); el('apTabelle').hidden = false;
    body.innerHTML = daten.zeilen.length ? daten.zeilen.map((z) => { const e = z.eintrag; return e
      ? `<tr${z.echt ? '' : ' class="kc-ap-veraendert"'}><td>${esc(zeit(z.ts))}</td><td>${esc(z.kasse)}</td><td>${z.nr}</td><td>${esc(wer(e.actor, m))}</td><td>${esc(was(e))}</td><td>${esc(ERGEBNIS[e.result] || e.result)}</td><td>${esc(inhalt(e))}</td></tr>`
      : `<tr class="kc-ap-veraendert"><td>${esc(zeit(z.ts))}</td><td>${esc(z.kasse)}</td><td>${z.nr}</td><td colspan="4">Eintrag nicht lesbar</td></tr>`; }).join('') : '<tr><td colspan="7">Keine Einträge für diese Auswahl.</td></tr>';
    el('apAnzahl').textContent = daten.abgeschnitten ? `Gezeigt werden die neuesten ${daten.zeilen.length} von ${daten.gesamt} Einträgen. Bitte die Auswahl enger stellen.` : `${daten.gesamt} ${daten.gesamt === 1 ? 'Eintrag' : 'Einträge'}`;
  }

  // ---- Vollsicherung ---------------------------------------------------------------------------------------------------
  // Immer ein Ergebnis: das Protokoll oder der Grund, warum es fehlt (steht dann in Datei und Meldung).
  async function fuerSicherung() {
    const aus = { format: 'KC_AUDIT_MANAGER_1', manager: null, ketten: [], zeilen: [] };
    try { aus.manager = await global.KCAuditCore.exportJson(); } catch (e) { aus.managerFehlt = String((e && e.message) || e); }
    try { let ab = 0; do { const d = await hole(`/audit-protokoll/export?limit=1000&ab=${ab}`); aus.ketten = d.ketten; aus.zeilen.push(...d.zeilen); ab = d.weiterAb; } while (ab); }
    catch (e) { aus.ketten = []; aus.zeilen = []; aus.fehlt = GRUENDE[e && e.message] || GRUENDE.aus; }
    return aus;
  }
  async function ausSicherung(p) {
    if (!p || !Array.isArray(p.zeilen) || !p.zeilen.length) return '';
    let neu = 0, ab = 0;
    try {
      for (let i = 0; i < p.zeilen.length; i += 300) { const d = await hole('/audit-protokoll/zurueckspielen', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ketten: p.ketten || [], zeilen: p.zeilen.slice(i, i + 300) }) }); neu += d.neu; ab += d.abgelehnt; }
      return ` Änderungsprotokoll: ${neu} ${neu === 1 ? 'Eintrag' : 'Einträge'} ergänzt${ab ? `, ${ab} mit falscher Prüfsumme abgelehnt` : ''}.`;
    } catch (e) { return ` ⚠ Änderungsprotokoll nicht vollständig zurückgespielt: ${GRUENDE[e && e.message] || GRUENDE.aus}`; }
  }

  function start() {
    if (!el('apStand')) return;
    const st = document.createElement('style');
    st.textContent = '[data-view-panel="auditprotokoll"] table{width:100%;border-collapse:collapse}[data-view-panel="auditprotokoll"] td,[data-view-panel="auditprotokoll"] th{text-align:left;padding:6px 10px;border-bottom:1px solid #e2e8f0;vertical-align:top;overflow-wrap:anywhere}'
      + '#apStand p{margin:6px 0;padding:10px 12px;border-radius:10px;background:#fef3c7;color:#78350f}#apStand p.kc-ap-lueckenlos{background:#dcfce7;color:#14532d}#apStand p.kc-ap-veraendert,tr.kc-ap-veraendert td{background:#fee2e2;color:#7f1d1d}#apAnzahl{margin:10px 0;font-weight:700}';
    document.head.appendChild(st);
    el('apVon').value = heute(); el('apBis').value = heute();
    ['apVon', 'apBis', 'apKasse'].forEach((id) => el(id).addEventListener('change', laden));
    let t = null; el('apSuche').addEventListener('input', () => { clearTimeout(t); t = setTimeout(laden, 400); });
    el('apAktualisieren').addEventListener('click', laden);
    document.addEventListener('click', (ev) => { if (ev.target.closest('button.nav[data-view="auditprotokoll"]')) setTimeout(laden, 50); });
    zeichnen();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(start, 0)); else setTimeout(start, 0);
  global.KCAuditManager = { version: VERSION, laden, fuerSicherung, ausSicherung };
})(window);
