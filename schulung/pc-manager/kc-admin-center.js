// KC PC-Manager – Admin-Center. Bündelt Verbindungsstatus, Fernbefehle und Verweise auf die
// bestehenden Dashboards (Fernverkehr, Supabase) an einem Ort.
(function (global) {
  'use strict';
  const WS_HOST = '127.0.0.1', WS_PORT = 47392;

  async function sendeBefehl(registerId, command, ergebnisFeld) {
    ergebnisFeld.textContent = 'Wird gesendet …';
    try {
      const antwort = await fetch(`http://${WS_HOST}:${WS_PORT}/remote-command/queue`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ registerId, command }),
      });
      if (!antwort.ok) throw new Error('Fehler ' + antwort.status);
      ergebnisFeld.innerHTML = `<span style="color:#166534;">✓ Eingereiht - ${registerId} holt es beim nächsten Kontakt ab (bis zu 15s).</span>`;
    } catch (e) {
      ergebnisFeld.innerHTML = `<span style="color:#b91c1c;">✗ Konnte nicht gesendet werden - läuft der Manager?</span>`;
    }
  }

  // KC-KASSE-NACHRICHT (Wunsch Hansi 10.12.2026): Nachricht an eine oder alle Kassen über denselben Fernbefehl-Weg (auch im Fernmodus)
  const NACHRICHT_VORLAGEN = ['Bitte ans Abmelden denken (Zeiterfassung)', 'Bitte heute Abend den PC herunterfahren', 'Bitte Tagesabschluss machen',
    'Bitte das Wechselgeld übernehmen', 'Bitte kurz beim Kassenwart melden'];
  const escHtml = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // KC-KASSE-MITGLIEDER-NACHRICHT (Wunsch Hansi 11.12.2026): optional an Mitglieder – erscheint erst, wenn sich der Empfänger an einer
  // Kasse anmeldet. opt = { an: {alle:true} | {nr:[KC-…], ps:[Pseudonym…]}, tage: 0 (= heute) … 14, von: 'Kassenwart' }.
  // Ohne opt.an genau wie bisher (Nachricht an die Kasse). Konzept: KONZEPT_MITGLIEDER_NACHRICHT.md.
  function nachrichtBefehl(text, jetzt = new Date(), opt = null) {
    const t = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    if (!t) return null;
    const d = { id: 'n-' + jetzt.getTime().toString(36) + '-' + Math.random().toString(36).slice(2, 6), text: t, um: jetzt.toISOString() };
    if (opt && opt.an) {
      const an = opt.an.alle === true ? { alle: true } : {};
      if (!an.alle) {
        const nr = [...new Set((opt.an.nr || []).map((x) => String(x || '').trim().toUpperCase()).filter((x) => /^KC-\d{3,5}$/.test(x)))];
        const ps = [...new Set((opt.an.ps || []).map((x) => String(x || '').replace(/\s+/g, ' ').trim()).filter(Boolean))];
        if (nr.length) an.nr = nr;
        if (ps.length) an.ps = ps;
        if (!nr.length && !ps.length) return null; // niemand ausgewählt → nichts senden (nie still „an alle“)
      }
      d.an = an;
      d.von = String(opt.von || 'Kassenwart').replace(/\s+/g, ' ').trim().slice(0, 40);
      d.bis = bisZeitpunkt(opt.tage, jetzt).toISOString();
    }
    return 'nachricht:' + JSON.stringify(d);
  }
  // „heute“ (0) = bis 23:59 Uhr; sonst N Tage ab jetzt (1…14, Standard 7)
  function bisZeitpunkt(tage, jetzt = new Date()) {
    const n = Number(tage);
    if (n === 0) { const e = new Date(jetzt.getTime()); e.setHours(23, 59, 59, 0); return e; }
    const tg = Number.isFinite(n) && n >= 1 ? Math.min(14, Math.round(n)) : 7;
    return new Date(jetzt.getTime() + tg * 864e5);
  }

  // ---------- Empfänger für Mitglieder-Nachrichten (nur im PC-Manager; zur Kasse gehen nur Nummern/Pseudonyme) ----------
  const GRUPPEN_KEY = 'kcm_nachricht_gruppen_v1';
  const wahl = { art: 'kasse', alle: false, personen: new Set(), tage: 7 };
  const nrAus = (v) => { const m = String(v || '').toUpperCase().match(/KC-\d{3,5}/); return m ? m[0] : ''; };
  const schluesselVon = (p) => p.nr || 'ps:' + String(p.ps || '').toLowerCase();
  function empfaengerListe() {
    // Quelle: dieselbe Personenliste, die auch an die Kassen geht (Zeiterfassung im PC-Manager) – ausgenommene Personen fehlen dort schon.
    let leute = [];
    try { leute = global.KCTimeClockManager?.kassenPaket?.()?.people || []; } catch (e) { leute = []; }
    const klar = global.KCMitgliedsdaten || {};
    const aus = [], gesehen = new Set();
    for (const x of leute) {
      if (!x || x.active === false) continue;
      const p = { nr: nrAus(x.credential) || nrAus(x.id), ps: String(x.displayName || '').trim(), art: x.type === 'helper' ? 'helfer' : 'mitglied' };
      if (!p.nr && !p.ps) continue;
      p.klar = p.nr && klar[p.nr]?.name ? String(klar[p.nr].name) : '';
      p.key = schluesselVon(p);
      if (gesehen.has(p.key)) continue;
      gesehen.add(p.key); aus.push(p);
    }
    return aus.sort((a, b) => (a.ps || a.nr).localeCompare(b.ps || b.nr, 'de'));
  }
  const heuteIso = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  function gespeicherteGruppen() { try { const g = JSON.parse(localStorage.getItem(GRUPPEN_KEY) || '[]'); return Array.isArray(g) ? g : []; } catch (e) { return []; } }
  function speichereGruppen(g) { try { localStorage.setItem(GRUPPEN_KEY, JSON.stringify(g.slice(0, 30))); } catch (e) { /* nachrangig */ } }
  // Gruppen: Art (Mitglied/Helfer), heute laut Dienstplan (gesamt und je Bereich), eigene gespeicherte Auswahl
  function gruppenListe(leute) {
    const g = [];
    const art = (a, name, symbol) => { const k = leute.filter((p) => p.art === a).map((p) => p.key); if (k.length) g.push({ id: 'art:' + a, name, symbol, keys: k }); };
    art('mitglied', 'Vereinsmitglieder', '🧑‍🍳'); art('helfer', 'Helfer / Aushilfen', '🤝');
    let schichten = [];
    try { schichten = global.KCDienstplanManager?.letzteSchichten?.() || []; } catch (e) { schichten = []; }
    const heute = schichten.filter((z) => z && z.date === heuteIso() && z.pseudonym);
    const keysFuer = (zeilen) => [...new Set(zeilen.map((z) => { const ps = String(z.pseudonym).trim(), p = leute.find((x) => x.ps.toLowerCase() === ps.toLowerCase()); return p ? p.key : 'ps:' + ps.toLowerCase(); }))];
    if (heute.length) {
      g.push({ id: 'dienst:heute', name: 'Heute im Dienst', symbol: '📅', keys: keysFuer(heute) });
      const bereiche = [...new Set(heute.map((z) => String(z.area || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de'));
      for (const b of bereiche) g.push({ id: 'dienst:' + b, name: 'Heute · ' + b, symbol: '📍', keys: keysFuer(heute.filter((z) => String(z.area || '').trim() === b)) });
    }
    for (const e of gespeicherteGruppen()) if (e && e.name && Array.isArray(e.keys) && e.keys.length) g.push({ id: 'eigen:' + e.name, name: e.name, symbol: '⭐', keys: e.keys, eigen: true });
    return g;
  }
  // Auswahl → „an“ für den Befehl (Mitgliedsnummer, wo bekannt; sonst Pseudonym)
  function anAusWahl() {
    if (wahl.alle) return { alle: true };
    const nr = [], ps = [];
    for (const k of wahl.personen) { if (k.startsWith('ps:')) ps.push(k.slice(3)); else nr.push(k); }
    return { nr, ps };
  }

  async function sendeNachricht(kassenIds) {
    const feld = document.getElementById('kcAdminNachrichtText'), erg = document.getElementById('kcAdminNachrichtErgebnis');
    const anMitglieder = wahl.art === 'mitglieder';
    if (anMitglieder && !wahl.alle && !wahl.personen.size) { erg.innerHTML = '<span style="color:#b45309;">Bitte „Alle“, eine Gruppe oder einzelne Mitglieder auswählen.</span>'; return; }
    const befehl = nachrichtBefehl(feld?.value, new Date(), anMitglieder ? { an: anAusWahl(), tage: wahl.tage, von: 'Kassenwart' } : null);
    if (!befehl) { erg.innerHTML = '<span style="color:#b45309;">Bitte einen Text eingeben oder eine Vorlage antippen.</span>'; return; }
    // Persönliche Nachricht an ALLE Kassen – der Empfänger kann sich an jeder anmelden; gelesen an einer → die anderen erfahren es vom Mini-PC.
    const wahlKasse = document.getElementById('kcAdminNachrichtKasse')?.value;
    const ziele = anMitglieder ? kassenIds : (wahlKasse ? [wahlKasse] : kassenIds);
    erg.textContent = 'Wird gesendet …';
    const fehler = [];
    for (const id of ziele) {
      try {
        const a = await fetch(`http://${WS_HOST}:${WS_PORT}/remote-command/queue`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ registerId: id, command: befehl }), signal: AbortSignal.timeout(45000) });
        if (!a.ok) throw new Error(String(a.status));
      } catch (e) { fehler.push(id); }
    }
    const wer = anMitglieder ? (wahl.alle ? 'alle, die sich an einer Kasse anmelden' : `${wahl.personen.size} Mitglied${wahl.personen.size === 1 ? '' : 'er'} (beim Anmelden)`) : ziele.join(', ');
    erg.innerHTML = fehler.length
      ? `<span style="color:#b91c1c;">✗ Nicht gesendet an ${escHtml(fehler.join(', '))} – läuft der Manager bzw. ist der Stand erreichbar?</span>`
      : `<span style="color:#166534;">✓ Gesendet an ${escHtml(wer)}. „Gelesen“ erscheint im Live-Monitor.</span>`;
    if (!fehler.length && feld) feld.value = '';
  }
  // HTML der Empfänger-Auswahl (eigene Funktion, damit sie nach jedem Antippen neu gezeichnet werden kann)
  function empfaengerHtml() {
    const leute = empfaengerListe(), gruppen = gruppenListe(leute);
    const chip = (an, attr, inhalt) => `<button type="button" ${attr} style="border-radius:999px;padding:4px 10px;border:1px solid ${an ? '#166534' : '#cbd5e1'};background:${an ? '#dcfce7' : '#fff'};">${inhalt}</button>`;
    const alleIn = (keys) => keys.length && keys.every((k) => wahl.personen.has(k));
    return `
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin:6px 0;">
        ${chip(wahl.alle, 'data-kcn-alle', '👥 Alle, die sich anmelden')}
        ${gruppen.map((g) => chip(!wahl.alle && alleIn(g.keys), `data-kcn-gruppe="${escHtml(g.id)}"`, `${g.symbol} ${escHtml(g.name)} <small>(${g.keys.length})</small>`)
          + (g.eigen ? `<button type="button" data-kcn-gruppe-weg="${escHtml(g.name)}" title="Gruppe löschen" style="padding:2px 6px;">✕</button>` : '')).join('')}
      </div>
      ${wahl.alle ? '<p style="color:#166534;font-size:.9rem;margin:4px 0;">Jeder, der sich an einer Kasse anmeldet (nicht „Team“), sieht sie einmal.</p>' : `
      <div style="max-height:220px;overflow-y:auto;border:1px solid #e5e7eb;border-radius:8px;padding:4px 8px;">
        ${leute.length ? leute.map((p) => `<label style="display:flex;gap:8px;align-items:center;padding:3px 0;cursor:pointer;">
          <input type="checkbox" data-kcn-person="${escHtml(p.key)}" ${wahl.personen.has(p.key) ? 'checked' : ''}>
          <span><b>${escHtml(p.ps || p.nr)}</b>${p.nr ? ` · ${escHtml(p.nr)}` : ''}${p.klar ? ` · <span style="color:#64748b;">${escHtml(p.klar)}</span>` : ''}${p.art === 'helfer' ? ' · Helfer' : ''}</span></label>`).join('')
          : '<p class="kc-live-empty">Keine Personen – bitte in der Zeiterfassung die Personenliste übernehmen.</p>'}
      </div>
      <div style="display:flex;gap:8px;align-items:center;margin-top:6px;flex-wrap:wrap;font-size:.9rem;">
        <span>${wahl.personen.size} ausgewählt</span>
        <button type="button" data-kcn-keiner>Auswahl leeren</button>
        <button type="button" data-kcn-speichern ${wahl.personen.size ? '' : 'disabled'}>⭐ Auswahl als Gruppe speichern</button>
      </div>`}
      <div style="display:flex;gap:8px;align-items:center;margin-top:8px;flex-wrap:wrap;">
        <label>Wartet <select data-kcn-tage>${[[0, 'nur heute'], [1, '1 Tag'], [3, '3 Tage'], [7, '7 Tage'], [14, '14 Tage']].map(([v, t]) => `<option value="${v}" ${wahl.tage === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <span style="color:#64748b;font-size:.85rem;">danach verschwindet sie still, auch ungelesen.</span>
      </div>
      <p style="color:#b45309;font-size:.85rem;margin:6px 0 0;">Erscheint groß am Kassenbildschirm – bitte nichts Vertrauliches schreiben. An der Kasse steht nur das Pseudonym.</p>`;
  }
  function empfaengerZeichnen(kassenIds) {
    const box = document.getElementById('kcAdminNachrichtMitglieder');
    const kasseZeile = document.getElementById('kcAdminNachrichtKasseZeile');
    if (kasseZeile) kasseZeile.style.display = wahl.art === 'kasse' ? '' : 'none';
    if (!box) return;
    box.style.display = wahl.art === 'mitglieder' ? '' : 'none';
    if (wahl.art !== 'mitglieder') return;
    const oben = box.querySelector('div[style*="overflow-y"]')?.scrollTop || 0;
    void global.KCMitgliederdaten?.laden();   // Klarnamen neben dem Pseudonym; ohne Anmeldung bleibt nur das Pseudonym
    box.innerHTML = empfaengerHtml();
    const liste = box.querySelector('div[style*="overflow-y"]'); if (liste) liste.scrollTop = oben;
    const neu = () => empfaengerZeichnen(kassenIds);
    box.querySelector('[data-kcn-alle]')?.addEventListener('click', () => { wahl.alle = !wahl.alle; neu(); });
    const gruppen = gruppenListe(empfaengerListe());
    box.querySelectorAll('[data-kcn-gruppe]').forEach((b) => b.addEventListener('click', () => {
      const g = gruppen.find((x) => x.id === b.dataset.kcnGruppe); if (!g) return;
      wahl.alle = false;
      const ganz = g.keys.every((k) => wahl.personen.has(k));
      g.keys.forEach((k) => (ganz ? wahl.personen.delete(k) : wahl.personen.add(k)));
      neu();
    }));
    box.querySelectorAll('[data-kcn-gruppe-weg]').forEach((b) => b.addEventListener('click', () => {
      if (!confirm(`Gruppe „${b.dataset.kcnGruppeWeg}“ löschen? (Die Personen bleiben unberührt.)`)) return;
      speichereGruppen(gespeicherteGruppen().filter((x) => x.name !== b.dataset.kcnGruppeWeg)); neu();
    }));
    box.querySelectorAll('[data-kcn-person]').forEach((c) => c.addEventListener('change', () => { (c.checked ? wahl.personen.add(c.dataset.kcnPerson) : wahl.personen.delete(c.dataset.kcnPerson)); neu(); }));
    box.querySelector('[data-kcn-keiner]')?.addEventListener('click', () => { wahl.personen.clear(); neu(); });
    box.querySelector('[data-kcn-speichern]')?.addEventListener('click', () => {
      const name = String(prompt('Name der Gruppe (z. B. „Ausschank“, „Aufbau-Team“):') || '').replace(/\s+/g, ' ').trim().slice(0, 40);
      if (!name) return;
      speichereGruppen([...gespeicherteGruppen().filter((x) => x.name !== name), { name, keys: [...wahl.personen] }]); neu();
    });
    box.querySelector('[data-kcn-tage]')?.addEventListener('change', (ev) => { wahl.tage = Number(ev.target.value); });
  }
  let letzteKassenIds = null;
  global.addEventListener?.('kc-mitgliederdaten', () => { if (letzteKassenIds) empfaengerZeichnen(letzteKassenIds); });
  global.KCAdminNachricht = { nachrichtBefehl, bisZeitpunkt, empfaengerListe, gruppenListe, anAusWahl, wahl, VORLAGEN: NACHRICHT_VORLAGEN };

  function artikelListe() {
    try { return JSON.parse(localStorage.getItem('kcm_articles') || '[]'); } catch (e) { return []; }
  }
  async function ladeAusverkauftListe() {
    try {
      const antwort = await fetch(`http://${WS_HOST}:${WS_PORT}/sold-out-status-alle`);
      if (!antwort.ok) return [];
      return (await antwort.json()).ausverkauft || [];
    } catch (e) { return []; }
  }
  async function setzeAusverkauft(articleId, soldOut) {
    return fetch(`http://${WS_HOST}:${WS_PORT}/sold-out-status/setzen`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ articleId, soldOut }),
    });
  }

  function kassenListe() {
    try { return JSON.parse(localStorage.getItem('kcm_registers') || localStorage.getItem('registers') || '[]'); }
    catch (e) { return []; }
  }

  async function render() {
    const ziel = document.getElementById('kcAdminCenterBody');
    if (!ziel) return;
    const kassen = kassenListe();
    const kassenIds = kassen.length ? kassen.map((k) => k.id || k.name).filter(Boolean) : ['KASSE-01', 'KASSE-02'];
    const artikel = artikelListe();
    const ausverkauftListe = await ladeAusverkauftListe();
    const ausverkauftIds = new Set(ausverkauftListe.map((a) => a.articleId));
    ziel.innerHTML = `
      <div class="kc-dash-card" style="width:auto;" id="kcAdminNachrichtKarte">
        <div class="kc-dash-card-head"><b>💬 Nachricht an die Kassen und an Mitglieder</b></div>
        <p style="color:#666;font-size:.9rem;margin-top:0;">Erscheint an der Kasse, sobald dort gerade nicht kassiert wird – mit „✓ Gelesen“. Wer gelesen hat, steht im Live-Monitor.</p>
        <div style="display:flex;gap:14px;flex-wrap:wrap;margin-bottom:8px;">
          <label style="cursor:pointer;"><input type="radio" name="kcAdminNachrichtArt" value="kasse" ${wahl.art === 'kasse' ? 'checked' : ''}> 🖥️ An die Kasse – sofort</label>
          <label style="cursor:pointer;"><input type="radio" name="kcAdminNachrichtArt" value="mitglieder" ${wahl.art === 'mitglieder' ? 'checked' : ''}> 👤 An Mitglieder – wenn sie sich an der Kasse anmelden</label>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;">${NACHRICHT_VORLAGEN.map((t) => `<button type="button" class="kc-admin-nachricht-vorlage">${escHtml(t)}</button>`).join('')}</div>
        <textarea id="kcAdminNachrichtText" maxlength="200" rows="2" style="width:100%;box-sizing:border-box;font-size:1rem;" placeholder="Eigener Text (höchstens 200 Zeichen)"></textarea>
        <div id="kcAdminNachrichtMitglieder" style="display:none;"></div>
        <div style="display:flex;gap:8px;align-items:center;margin-top:8px;flex-wrap:wrap;">
          <label id="kcAdminNachrichtKasseZeile">An <select id="kcAdminNachrichtKasse"><option value="">alle Kassen</option>${kassenIds.map((id) => `<option value="${escHtml(id)}">${escHtml(id)}</option>`).join('')}</select></label>
          <button type="button" id="kcAdminNachrichtSenden" style="background:#166534;color:#fff;border:none;font-weight:700;">💬 Senden</button>
          <span id="kcAdminNachrichtErgebnis" style="font-size:.9rem;"></span>
        </div>
      </div>
      <div class="kc-dash-card" style="width:auto;">
        <div class="kc-dash-card-head"><b>🚫 Ausverkauft</b></div>
        <p style="color:#666;font-size:.9rem;margin-top:0;">Wirkt auf allen Kassen innerhalb von etwa 15 Sekunden - genau wie an der Kasse selbst.</p>
        <!-- Sammel-Sperre wie an der Kasse: dort genügt ein Klick auf "Mettwurst", um alle
             Gerichte damit zu sperren. Im Manager musste man bisher jedes Kästchen einzeln
             suchen - bei drei Warengruppen und einem Dutzend Artikeln ist das im Betrieb zu
             langsam und man übersieht leicht eines. -->
        <div class="kc-sammel-zeile">
          <input type="text" id="kcAdminSammelWort" placeholder="Suchwort, z.B. Mettwurst"
                 title="Sperrt oder gibt alle Artikel frei, in deren Namen dieses Wort vorkommt">
          <button type="button" id="kcAdminSammelSperren">Alle sperren</button>
          <button type="button" id="kcAdminSammelFrei">Alle freigeben</button>
          <span id="kcAdminSammelInfo"></span>
        </div>
        <div style="max-height:280px;overflow-y:auto;">
          ${artikel.length ? artikel.map((a) => `
            <label style="display:flex;align-items:center;gap:8px;padding:5px 0;border-top:1px solid #f1f1f1;cursor:pointer;">
              <input type="checkbox" class="kc-admin-ausverkauft-checkbox" data-article="${(globalThis.escAttr||String)(a.id)}" ${ausverkauftIds.has(a.id) ? 'checked' : ''}>
              <span>${(globalThis.escAttr||String)(a.name)}</span>
            </label>`).join('') : '<p class="kc-live-empty">Keine Artikel gefunden - erst im Artikel-Bereich anlegen.</p>'}
        </div>
      </div>
      <div class="kc-dash-card" style="width:auto;">
        <div class="kc-dash-card-head"><b>Fernbefehle</b></div>
        <p style="color:#666;font-size:.9rem;margin-top:0;">Löst bei einer Kasse "Stammdaten sofort neu laden" aus - sie holt es beim nächsten regulären Kontakt automatisch ab (bis zu 15s), kein direkter Zugriff auf die Kasse nötig.</p>
        ${kassenIds.map((id) => `
          <div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-top:1px solid #f1f1f1;">
            <b style="min-width:100px;">${id}</b>
            <button type="button" class="kc-admin-reload-btn" data-register="${id}">🔄 Stammdaten neu laden</button>
            <span class="kc-admin-reload-ergebnis" style="font-size:.85rem;"></span>
          </div>`).join('')}
      </div>
      <div class="kc-dash-card" style="width:auto;border:2px solid #b91c1c;">
        <div class="kc-dash-card-head"><b style="color:#b91c1c;">⚠️ Notfall (z.B. bei Diebstahl)</b></div>
        ${kassenIds.map((id) => `
          <div class="kc-notfall-zeile" data-register="${id}" style="padding:10px 0;border-top:1px solid #fee2e2;">
            <b style="display:block;margin-bottom:6px;">${id}</b>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="kc-admin-sperren-btn" data-register="${id}" style="background:#7f1d1d;color:#fff;border:none;">🔒 Sperren</button>
              <button type="button" class="kc-admin-entsperren-btn" data-register="${id}" style="background:#166534;color:#fff;border:none;">🔓 Entsperren</button>
              <button type="button" class="kc-admin-wipe-btn" data-register="${id}" style="background:#fff;color:#b91c1c;border:1px solid #b91c1c;">🗑 Datenbank leeren …</button>
              <button type="button" class="kc-admin-verloren-btn" data-register="${id}" style="background:#b91c1c;color:#fff;border:none;font-weight:800;">📵 Gerät verloren melden …</button>
            </div>
            <span class="kc-admin-notfall-ergebnis" style="font-size:.85rem;display:block;margin-top:4px;"></span>
          </div>`).join('')}
      </div>
      <div class="kc-dash-card" style="width:auto;">
        <div class="kc-dash-card-head"><b>Weitere Ansichten</b></div>
        <div class="toolbar" style="flex-direction:column;align-items:stretch;gap:8px;">
          <button type="button" data-admin-link="live-monitor">📡 Live-Monitor öffnen</button>
          <button type="button" data-admin-link="fernverkehr">📈 Fernverkehr-Dashboard öffnen</button>
          <button type="button" data-admin-link="supabase-dashboard">☁️ Supabase-Überwachung öffnen</button>
        </div>
      </div>
    `;
    ziel.querySelectorAll('.kc-admin-ausverkauft-checkbox').forEach((cb) => {
      cb.onchange = async () => {
        const artikelName = cb.nextElementSibling.textContent;
        if (cb.checked && !confirm(`${artikelName} wirklich als ausverkauft markieren?`)) { cb.checked = false; return; }
        if (!cb.checked && !confirm(`${artikelName} wieder verfügbar machen?`)) { cb.checked = true; return; }
        await setzeAusverkauft(cb.dataset.article, cb.checked);
      };
    });
    // --- Sammel-Sperre ---------------------------------------------------------------------
    // Arbeitet nach derselben Regel wie an der Kasse: gesucht wird im Artikelnamen, und was
    // gefunden wird, steht VOR dem Bestaetigen vollstaendig da. So ist nachvollziehbar, was
    // gesperrt wird, und die Namenssuche muss nicht perfekt sein.
    const wortFeld = ziel.querySelector('#kcAdminSammelWort');
    const infoFeld = ziel.querySelector('#kcAdminSammelInfo');
    const treffer = () => {
      const wort = String(wortFeld?.value || '').trim().toLowerCase();
      if (!wort) return [];
      return artikel.filter((a) => String(a.name || '').toLowerCase().includes(wort));
    };
    const zeigeTreffer = () => {
      const gefunden = treffer();
      if (!infoFeld) return;
      infoFeld.textContent = wortFeld.value.trim()
        ? (gefunden.length ? `${gefunden.length} Artikel: ${gefunden.map((a) => a.name).join(', ')}` : 'Kein Artikel gefunden.')
        : '';
    };
    wortFeld?.addEventListener('input', zeigeTreffer);
    const sammel = async (sperren) => {
      const gefunden = treffer();
      if (!gefunden.length) { zeigeTreffer(); return; }
      const liste = gefunden.map((a) => a.name).join('\n  ');
      if (!confirm(`${gefunden.length} Artikel ${sperren ? 'sperren' : 'freigeben'}?\n\n  ${liste}`)) return;
      infoFeld.textContent = 'Wird übertragen …';
      // Jeden Artikel einzeln melden - so erfaehrt jede Kasse genau, welcher betroffen ist.
      for (const a of gefunden) await setzeAusverkauft(a.id, sperren);
      infoFeld.textContent = `${gefunden.length} Artikel ${sperren ? 'gesperrt' : 'freigegeben'}.`;
      render();   // Kaestchen neu einlesen, damit die Haken stimmen
    };
    ziel.querySelector('#kcAdminSammelSperren')?.addEventListener('click', () => sammel(true));
    ziel.querySelector('#kcAdminSammelFrei')?.addEventListener('click', () => sammel(false));

    ziel.querySelectorAll('.kc-admin-nachricht-vorlage').forEach((btn) => {
      btn.onclick = () => { const t = document.getElementById('kcAdminNachrichtText'); if (t) { t.value = btn.textContent; t.focus(); } };
    });
    ziel.querySelector('#kcAdminNachrichtSenden')?.addEventListener('click', () => sendeNachricht(kassenIds));
    ziel.querySelectorAll('input[name="kcAdminNachrichtArt"]').forEach((r) => r.addEventListener('change', () => { if (r.checked) { wahl.art = r.value; empfaengerZeichnen(kassenIds); } }));
    empfaengerZeichnen(kassenIds);
    letzteKassenIds = kassenIds;

    ziel.querySelectorAll('.kc-admin-reload-btn').forEach((btn) => {
      btn.onclick = () => sendeBefehl(btn.dataset.register, 'reload_stammdaten', btn.nextElementSibling);
    });
    ziel.querySelectorAll('.kc-admin-sperren-btn').forEach((btn) => {
      btn.onclick = () => {
        if (!confirm(`${btn.dataset.register} wirklich sperren? Die Kasse zeigt danach nur noch eine Sperr-Meldung, bis sie wieder entsperrt wird.`)) return;
        sendeBefehl(btn.dataset.register, 'sperren', btn.closest('.kc-notfall-zeile').querySelector('.kc-admin-notfall-ergebnis'));
      };
    });
    ziel.querySelectorAll('.kc-admin-entsperren-btn').forEach((btn) => {
      btn.onclick = () => sendeBefehl(btn.dataset.register, 'entsperren', btn.closest('.kc-notfall-zeile').querySelector('.kc-admin-notfall-ergebnis'));
    });
    ziel.querySelectorAll('.kc-admin-wipe-btn').forEach((btn) => {
      btn.onclick = () => {
        const registerId = btn.dataset.register;
        const eingabe = prompt(`ACHTUNG: Löscht ALLE Verkaufsdaten auf ${registerId} unwiderruflich (nicht die Kopplung selbst).\n\nZum Bestätigen genau eingeben: LÖSCHEN ${registerId}`);
        if (eingabe !== `LÖSCHEN ${registerId}`) { alert('Abgebrochen - Text stimmte nicht exakt überein.'); return; }
        if (!confirm(`Letzte Sicherheitsfrage: ${registerId} jetzt WIRKLICH und UNWIDERRUFLICH leeren?`)) return;
        sendeBefehl(registerId, 'datenbank_leeren', btn.closest('.kc-notfall-zeile').querySelector('.kc-admin-notfall-ergebnis'));
      };
    });
    // "Gerät verloren" - der einzige Weg, der bei einem Diebstahl tatsächlich wirkt.
    //
    // BEFUND bei der Durchsicht: Sperre und Löschbefehl gehen über die Fernbefehl-Warteschlange.
    // Die Kasse holt sie beim Abgleich ab - sie muss also mit dem Manager verbunden sein.
    // Genau das ist ein gestohlenes Gerät nicht: der Befehl bleibt liegen und wirkt nie.
    // Deshalb stehen hier DREI Schritte, von denen die ersten beiden sofort greifen, ganz ohne
    // das Gerät:
    //   1. Kopplung widerrufen  - das Gerät bekommt nichts mehr und wird nicht mehr angenommen
    //   2. Neue Karte           - der bisherige Datenschlüssel ist damit überholt
    //   3. Löschbefehl          - wirkt nur, falls sich das Gerät doch noch einmal meldet
    ziel.querySelectorAll('.kc-admin-verloren-btn').forEach((btn) => {
      btn.onclick = async () => {
        const registerId = btn.dataset.register;
        const ergebnis = btn.closest('.kc-notfall-zeile').querySelector('.kc-admin-notfall-ergebnis');
        const eingabe = prompt(`${registerId} als VERLOREN melden.\n\n`
          + 'Danach: Kopplung widerrufen, neue Startkarte, Löschbefehl. Das Gerät kann sich nicht '
          + 'mehr anmelden und seine gespeicherten Verkäufe nicht mehr lesen.\n\n'
          + `Zum Bestätigen genau eingeben: VERLOREN ${registerId}`);
        if (eingabe !== `VERLOREN ${registerId}`) { alert('Abgebrochen - Text stimmte nicht exakt überein.'); return; }
        ergebnis.textContent = 'Wird ausgeführt …';
        const schritte = [];

        // 1. Kopplung widerrufen
        try {
          const antwort = await fetch(`http://${WS_HOST}:${WS_PORT}/kassen/kopplung-widerrufen`, {
            method: 'POST', headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({registerId}), signal: AbortSignal.timeout(5000),
          });
          const daten = await antwort.json().catch(() => ({}));
          schritte.push(antwort.ok ? `Kopplung widerrufen (${daten.widerrufen || 0})` : 'Kopplung NICHT widerrufen');
        } catch (e) { schritte.push('Kopplung NICHT widerrufen (Dienst nicht erreichbar)'); }

        // 2. Neue Karte - macht den bisherigen Schlüssel wertlos
        try {
          await global.KCSecurityCardManager?.erzeuge?.(registerId);
          await global.KCSecurityCardManager?.zeichneKarte?.(registerId);
          schritte.push('neue Startkarte erstellt');
        } catch (e) { schritte.push('neue Startkarte FEHLGESCHLAGEN'); }

        // 3. Löschbefehl in die Warteschlange
        sendeBefehl(registerId, 'geraet_verloren', document.createElement('span'));
        schritte.push('Löschbefehl eingereiht');

        ergebnis.textContent = schritte.join(' · ') + '. Bitte die neue Karte ausdrucken.';
      };
    });

    ziel.querySelectorAll('[data-admin-link]').forEach((btn) => {
      btn.onclick = () => document.querySelector(`[data-view="${btn.dataset.adminLink}"]`)?.click();
    });
  }

  function initSeite() {
    if (document.querySelector('[data-view-panel="admin-center"]')) return;
    const nav = document.querySelector('[data-nav-group="operation"] .nav-submenu') || document.querySelector('.nav-submenu');
    if (!nav) return;
    const btn = document.createElement('button');
    btn.className = 'nav'; btn.type = 'button'; btn.dataset.view = 'admin-center';
    btn.textContent = 'Verwaltung';
    nav.appendChild(btn);

    const neu = document.createElement('section');
    neu.className = 'view'; neu.dataset.viewPanel = 'admin-center'; neu.hidden = true;
    neu.innerHTML = `
      <div class="page-head"><div><h1>Verwaltung</h1><p>Fernbefehle für die Kassen und schneller Zugriff auf die Dashboards.</p></div></div>
      <div id="kcAdminCenterBody" style="display:flex;flex-wrap:wrap;gap:18px;"></div>
    `;
    document.querySelector('.content')?.appendChild(neu);

    btn.onclick = () => {
      document.querySelectorAll('.nav').forEach((x) => x.classList.toggle('active', x === btn));
      document.querySelectorAll('.view').forEach((x) => { const active = x.dataset.viewPanel === 'admin-center'; x.classList.toggle('active', active); x.hidden = !active; });
      render();
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initSeite);
  else initSeite();
})(window);
