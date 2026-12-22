// KC Finance Bridge - Verwaltung eingehender Geldübergaben im PC Manager.
(function (global) {
  'use strict';
  const el = (id) => document.getElementById(id);
  const geld = (n) => Number(n || 0).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
  const FREIGEGEBEN_KEY = 'kcm_finance_transfers_freigegeben_v1';
  const LETZTE_BESTAETIGUNG_KEY = 'kcm_finance_letzte_bestaetigung_v1';
  function freigegebeneIds() { try { return JSON.parse(localStorage.getItem(FREIGEGEBEN_KEY) || '{}'); } catch (e) { return {}; } }
  function client() { if (!global.KCCommunicationClient) return null; return new global.KCCommunicationClient({ sourceProgram: 'kc-money-butler', getAccessToken: async () => global.KCSupabase?.holeZugriffsToken?.() || null }); }
  function bridge() { const kc = client(); return kc && global.createKCFinanceBridge ? global.createKCFinanceBridge(kc) : null; }
  function meldung(text, art = 'info') { const feld = el('ftMeldung'); if (feld) { feld.textContent = text; feld.className = `tc-status tc-status-${art}`; } }
  function zeichneListe(transfers) {
    const ziel = el('ftListe'); if (!ziel) return;
    if (!transfers.length) { ziel.innerHTML = '<p class="hint">Keine offenen Geldübergaben.</p>'; return; }
    const freigegeben = freigegebeneIds();
    // 20.11.2026: Weitergabe an die Kasse laeuft automatisch (kc-money-butler-cloud-intake.js). Hier nur
    // der Stand - ein Knopf erscheint nur noch als Notweg, wenn eine Uebergabe laenger als 5 Minuten haengt.
    const haengt = (t) => Date.now() - new Date(t.manager_received_at || t.created_at || Date.now()).getTime() > 5 * 60000;
    ziel.innerHTML = `<div class="table-card"><table><thead><tr><th>Datum</th><th>Kasse</th><th>Betrag</th><th>Status</th><th></th></tr></thead><tbody>${transfers.map((t) => {
      let statusText = '', aktion = '';
      // KC-F-N17 (22.12.2026, Prüfung fünf, Regel 11): Übergaben für vergangene Tage gibt der PC-Manager nicht mehr an die Kasse
      // (KC-FINANCE-WARTESCHLANGE-TAG) – die Anzeige sagte trotzdem „wird an die Kasse gegeben“. Jetzt steht da, was wirklich gilt.
      const nochNichtGegeben = t.status === 'pending_manager' || (t.status === 'manager_received' && !freigegeben[t.id]);
      if (nochNichtGegeben && istErledigbar(t)) statusText = '⚠ Für einen vergangenen Tag – geht nicht mehr automatisch an die Kasse (an der Kasse per QR buchen, dann „Erledigt“)';
      else if (t.status === 'pending_manager') statusText = '⏳ Neu – wird automatisch an die Kasse gegeben';
      else if (t.status === 'manager_received' && !freigegeben[t.id]) {
        statusText = '⏳ Wird an die Kasse gegeben …';
        if (haengt(t)) aktion = `<button type="button" data-ft-freigeben="${t.id}" title="Nur nötig, wenn die automatische Weitergabe hängt">Erneut senden</button>`;
      } else if (t.status === 'manager_received' && freigegeben[t.id]) statusText = '📨 An der Kasse – wartet auf Bestätigung';
      else if (t.status === 'handed_to_register') statusText = '✅ Von der Kasse bestätigt';
      // KC-FINANCE-UEBERGABE-ERLEDIGT (05.12.2026): offene Uebergaben von VORTAGEN kann der Manager als
      // erledigt abhaken (z. B. per QR an der Kasse gebucht). Kein Loeschen - Eintrag bleibt fuer Statistik/Nachweis.
      if (istErledigbar(t)) aktion += `<button type="button" data-ft-erledigt="${t.id}" title="Aus der Liste nehmen – der Eintrag bleibt für Statistik und Nachweis erhalten">Erledigt</button>`;
      return `<tr><td>${t.business_date || '–'}</td><td>${t.register_id}</td><td>${geld(t.amount)}</td><td>${statusText}</td><td>${aktion}</td></tr>`;
    }).join('')}</tbody></table></div>`;
    ziel.querySelectorAll('[data-ft-uebernehmen]').forEach((btn) => btn.addEventListener('click', () => uebernehmen(btn.dataset.ftUebernehmen)));
    ziel.querySelectorAll('[data-ft-freigeben]').forEach((btn) => btn.addEventListener('click', () => freigeben(btn.dataset.ftFreigeben, transfers.find((t) => t.id === btn.dataset.ftFreigeben))));
    ziel.querySelectorAll('[data-ft-erledigt]').forEach((btn) => btn.addEventListener('click', () => erledigen(btn.dataset.ftErledigt, transfers.find((t) => t.id === btn.dataset.ftErledigt))));
  }
  function heute() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  // Nur offene Uebergaben (nicht von der Kasse bestaetigt) mit Datum VOR heute. Heutige und kuenftige nie.
  function istErledigbar(t, tag = heute()) {
    return !!t && ['pending_manager', 'manager_received'].includes(t.status)
      && /^\d{4}-\d{2}-\d{2}$/.test(String(t.business_date || '')) && t.business_date < tag;
  }
  async function erledigen(id, transfer) {
    if (!transfer || !istErledigbar(transfer)) return;
    const datum = String(transfer.business_date).split('-').reverse().join('.');
    const ok = global.confirm(`Übergabe als erledigt abhaken?\n\n${geld(transfer.amount)} · ${transfer.register_id} · ${datum}\n\n`
      + 'Nur abhaken, wenn das Geld an der Kasse gebucht wurde (z. B. per QR-Code) oder die Übergabe nicht mehr gilt.\n\n'
      + 'Es wird nichts gelöscht und an der Kasse nichts gebucht oder ausgebucht. Der Eintrag bleibt in der Tagesstatistik; '
      + 'er wird nur nicht mehr angezeigt und nicht mehr an die Kassen geschickt.');
    if (!ok) return;
    const fb = bridge();
    try {
      const antwort = await fb.markCashTransfer(id, 'manager_closed');
      if (!antwort?.ok) throw new Error(antwort?.error || 'Unbekannter Fehler');
      meldung(`Übergabe über ${geld(transfer.amount)} vom ${datum} als erledigt abgehakt.`, 'ok');
      await listeLaden();
    } catch (err) {
      const m = String(err?.message || err);
      meldung(/INVALID_STATUS/.test(m) ? 'Abhaken ist auf dem Server noch nicht freigeschaltet (Server-Funktion wird nach Marktschluss aktualisiert).'
        : /NOT_CLOSABLE/.test(m) ? 'Diese Übergabe kann nicht abgehakt werden (schon bestätigt oder von heute).' : `Konnte nicht abgehakt werden: ${m}`, 'fehler');
    }
  }
  async function listeLaden(manuell = false) { const fb = bridge(); if (!fb) return meldung('KC-Communication-Bausteine nicht geladen.', 'fehler'); try { const antwort = await fb.listCashTransfers({ statuses: ['pending_manager', 'manager_received', 'handed_to_register'], limit: 100 }); if (!antwort?.ok) throw new Error(antwort?.error || 'Unbekannter Fehler'); zeichneListe(antwort.items || []); if (manuell) meldung(`${(antwort.items || []).length} Geldübergabe(n) geladen.`, 'ok'); await bestaetigungenAbholenUndMelden(); } catch (err) { const m = String(err?.message || err); meldung(/401|unauth/i.test(m) ? 'Bitte oben rechts bei Supabase anmelden – sonst können Geldübergaben nicht angezeigt und weitergegeben werden.' : `Konnte nicht geladen werden: ${m}`, 'fehler'); } }
  async function uebernehmen(id) { const fb = bridge(); try { const antwort = await fb.markCashTransfer(id, 'manager_received'); if (!antwort?.ok) throw new Error(antwort?.error || 'Unbekannter Fehler'); meldung('Übergabe übernommen.', 'ok'); await listeLaden(); } catch (err) { meldung(`Konnte nicht übernommen werden: ${err.message}`, 'fehler'); } }
  // KC-F-M14 (21.12.2026): „Erneut senden“ = derselbe Weg wie die automatische Weitergabe (kc-money-butler-cloud-intake.js),
  // damit die Kasse die Übergabe an ihrer Buchungs-ID wiedererkennt und nie doppelt bucht. Kein eigener Kurzweg mehr.
  async function freigeben(id, transfer) {
    if (!transfer) return;
    const intake = global.KCMoneyButlerCloudIntake;
    if (typeof intake?.erneutSenden !== 'function') { meldung('Erneut senden geht gerade nicht: Baustein für die Weitergabe ist nicht geladen. Bitte die Seite neu laden.', 'fehler'); return; }
    try {
      await intake.erneutSenden(transfer);
      meldung(`An ${transfer.register_id} erneut gesendet.`, 'ok');
      await listeLaden();
    } catch (err) {
      const m = String(err?.message || err);
      meldung(/fetch|network/i.test(m) ? `Manager-Dienst gerade nicht erreichbar (läuft das schwarze Fenster?): ${m}` : `Nicht gesendet: ${m}`, 'fehler');
    }
  }
  // KC-F-M13 (21.12.2026, Prüfung fünf): Der Merker „zuletzt abgeholt“ wird erst NACH erfolgreicher Verarbeitung weitergesetzt.
  // Vorher wurde er sofort gesetzt und Fehler verschluckt – war Supabase oder der Manager-Dienst kurz weg, ging die Bestätigung der
  // Kasse für immer verloren und die Übergabe blieb auf „wartet auf Bestätigung“. Jetzt: Fehler → alter Merker bleibt, beim nächsten
  // Abruf wird es erneut versucht, und oben steht ein roter Hinweis (Regel 11). Wiederholen ist gefahrlos: gesetzt wird nur, was noch
  // auf „manager_received“ steht. „Noch nicht alle Kassen bestätigt“ ist kein Fehler – die nächste Bestätigung prüft erneut.
  async function bestaetigungenAbholenUndMelden() {
    const fb = bridge(); if (!fb) return;
    try {
      const seit = localStorage.getItem(LETZTE_BESTAETIGUNG_KEY) || '';
      const antwort = await fetch(`http://127.0.0.1:47392/gelduebergaben-bestaetigungen-abholen${seit ? `?seit=${encodeURIComponent(seit)}` : ''}`);
      if (!antwort.ok) return;
      const daten = await antwort.json();
      const bestaetigungen = Array.isArray(daten.bestaetigungen) ? daten.bestaetigungen : [];
      let fehler = '';
      if (bestaetigungen.length) {
        const alsFehler = (e) => ({ ok: false, error: String(e?.message || e) });
        const antwortListe = await fb.listCashTransfers({ statuses: ['manager_received'], limit: 100 }).catch(alsFehler);
        if (!antwortListe?.ok) fehler = antwortListe?.error || 'Liste der Übergaben nicht abrufbar';
        else {
          const erledigt = new Set();
          for (const b of bestaetigungen) {
            const passend = (antwortListe.items || []).find((t) => (t.correlation_id || `finance-${t.id}`) === String(b?.transferId || '').split('#')[0]);
            if (!passend || erledigt.has(passend.id)) continue;
            const stand = await kassenStand(passend);
            if (stand === 'unbekannt') { fehler = 'Manager-Dienst nicht abrufbar'; continue; }
            if (stand !== 'ja') continue;
            const r = await fb.markCashTransfer(passend.id, 'handed_to_register').catch(alsFehler);
            if (r?.ok) erledigt.add(passend.id); else fehler = r?.error || 'Status nicht gesetzt';
          }
        }
      }
      if (fehler) { meldung(`⚠ Bestätigung der Kasse konnte noch nicht eingetragen werden (${fehler}). Wird beim nächsten Abruf automatisch erneut versucht.`, 'fehler'); return; }
      localStorage.setItem(LETZTE_BESTAETIGUNG_KEY, daten.abgefragtUm || new Date().toISOString());
    } catch (e) { /* Manager-Dienst aus: Merker bleibt, nächster Abruf versucht es erneut */ }
  }
  // KC-FINANCE-ALLE-KASSEN-BESTAETIGT (10.12.2026, Fund Hansi: Kasse 1 hatte das Wechselgeld nicht bestätigt, die Übergabe stand trotzdem auf
  // „✅ Von der Kasse bestätigt“ – gesetzt von der Bestätigung der Kasse 2): Eine Geldkassette für mehrere Kassen (scope split/shared) gilt erst
  // als bestätigt, wenn JEDE Zielkasse bestätigt hat (Übergabe-ID „<id>#<Kasse>“). Geprüft an der vollständigen Bestätigungsliste des
  // Manager-Dienstes seit Anlage der Übergabe. Nicht abrufbar → nicht bestätigt (Regel 11: unbekannt nie als OK). Einzelne Kasse wie bisher.
  function zielKassen(t) { const p = t?.payload?.cashPayload || {}; return Array.isArray(p.registerIds) && (p.scope === 'split' || p.scope === 'shared') ? p.registerIds.map((k) => String(k).toUpperCase()) : []; }
  // KC-F-M13: drei Zustände – 'ja', 'nein' (noch nicht alle Kassen) und 'unbekannt' (Manager-Dienst nicht abrufbar).
  async function alleKassenBestaetigt(t) { return (await kassenStand(t)) === 'ja'; }
  async function kassenStand(t) {
    const ziele = zielKassen(t); if (ziele.length < 2) return 'ja';
    try {
      const seit = new Date(new Date(t.created_at || Date.now()).getTime() - 3600000).toISOString();
      const antwort = await fetch(`http://127.0.0.1:47392/cash-transfer-confirmations?since=${encodeURIComponent(seit)}`); if (!antwort.ok) return 'unbekannt';
      const liste = (await antwort.json())?.bestaetigungen; if (!Array.isArray(liste)) return 'unbekannt';
      const basis = t.correlation_id || `finance-${t.id}`;
      const bestaetigt = new Set(liste.filter((b) => String(b?.transferId || '').split('#')[0] === basis).map((b) => String(b.registerId || String(b.transferId).split('#')[1] || '').toUpperCase()));
      return ziele.every((k) => bestaetigt.has(k)) ? 'ja' : 'nein';
    } catch (e) { return 'unbekannt'; }
  }
  el('ftAktualisieren')?.addEventListener('click', () => listeLaden(true));
  document.querySelectorAll('[data-view="cashprep"]').forEach((b) => b.addEventListener('click', () => setTimeout(() => listeLaden(false), 150)));
  // KC-RT-PROGRAMME (11.10.2026): Steht die direkte Leitung, meldet jede neue Übergabe sich selbst
  // (kc-direkte-leitung-manager.js lädt die Liste dann sofort). Dann nur alle 2 Minuten zur Sicherheit statt alle 30 s.
  let zuletztGeladen = 0;
  const laden = (manuell) => { zuletztGeladen = Date.now(); return listeLaden(manuell); };
  setInterval(() => { if (global.KCDirekteLeitungManager?.steht?.() && Date.now() - zuletztGeladen < 120000) return; laden(false); }, 30000);
  global.KCFinanceUebergaben = { listeLaden: laden, istErledigbar, zeichneListe, alleKassenBestaetigt, bestaetigungenAbholenUndMelden, freigeben };
})(window);
