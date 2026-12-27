// KC-PCM-TSE-ANBIETER (23.12.2026): PC-Manager → System & Sicherheit → „TSE-Anbieter“.
// Trägt die TSE-Anbieter (Betreiber, Zugangsdaten, Reihenfolge) beim TSE-Dienst ein (cloudflare/kc-tse-relay,
// KC-TSE-CLOUD-RELAY ab 0.2.0, Schnittstelle /verwaltung/…). Status: DEV – nicht für den Echtbetrieb freigegeben.
//
// SICHERHEIT
//  • Zugangsdaten gehen nur vom Eingabefeld über https an den Dienst. Sie werden im PC-Manager NICHT gespeichert
//    (kein localStorage, keine Sicherung, kein Export) und vom Dienst nie zurückgegeben – die Seite sieht nur „hinterlegt“.
//  • Das Verwaltungs-Passwort bleibt nur im Arbeitsspeicher dieser Seite; nach dem Neuladen ist es weg.
//  • Gemerkt wird allein die Adresse des Dienstes (kein Geheimnis).
//  • Zugang: nur Hauptverwaltung. Die Rolle „Kassenwart“ darf die Ansicht nicht öffnen (Rechteliste in app.js), und
//    „Verbinden“ verlangt den entsperrten PC-Manager (requireAuth).
// ABLAUF BEIM ÄNDERN: Eingabe → „Prüfen“ (Dienst zeigt Auswirkung, speichert nichts) → „Eintragen“ → Dienst meldet den
// Zustand jedes Anbieters zurück → Eintrag im Protokoll. Der vorherige Stand lässt sich wiederherstellen.
// Der Knopf heißt bewusst „Eintragen“, nicht „Speichern“: manager-message-integration meldet bei jedem Knopf mit
// „speichern“ im Text sofort „erfolgreich gespeichert“ – hier darf Erfolg erst stehen, wenn der Dienst ihn bestätigt.
// Welche Arten es gibt und welche Felder sie brauchen, meldet der Dienst; hier steht kein Anbieter fest im Programm.
(function (global) {
  'use strict';
  const VERSION = '1.1.0';
  const LAGER_ADRESSE = 'kc_tse_verwaltung_adresse_v1';
  const ZEITLIMIT_MS = 20000;
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const GRUND = {
    nicht_autorisiert: 'Das Verwaltungs-Passwort stimmt nicht.',
    verwaltung_nicht_eingerichtet: 'Am Dienst fehlt die Ablage für Zugangsdaten. Die Anbieter lassen sich dort nur ansehen.',
    test_und_live_gemischt: 'Testumgebung und Echtbetrieb dürfen nicht gleichzeitig eingeschaltet sein.',
    pflichtfeld_fehlt: 'Ein Pflichtfeld fehlt.', kennung_ungueltig: 'Eine Kennung ist doppelt oder ungültig.', art_unbekannt: 'Der Dienst kennt diese Art nicht.',
    umgebung_fehlt: 'Bei einem Anbieter fehlt die Umgebung.', zu_viele_anbieter: 'Es sind höchstens 5 Anbieter möglich.', feld_zu_lang: 'Ein Feld ist zu lang.',
    kein_vorheriger_stand: 'Es gibt keinen vorherigen Stand.', live_nicht_bestaetigt: 'Der Echtbetrieb wurde nicht bestätigt.', kein_anbieter_erreichbar: 'Kein Anbieter ist erreichbar.',
    zu_viele_fehlversuche: 'Zu viele falsche Passwörter. Bitte 5 Minuten warten.', geheimnis_neu_eingeben: 'Die Adresse ist neu. Bitte das Passwort dafür neu eingeben.',
    einstellungen_unlesbar: 'Die Einstellungen am Dienst sind nicht lesbar.',
    nicht_eingerichtet: 'Angaben unvollständig', tse_nicht_erreichbar: 'nicht erreichbar', ausgeschaltet: 'ausgeschaltet', art_unbekannt_zustand: 'Art unbekannt'
  };
  const grundText = (g) => GRUND[g] || (/^tse_zustand_/.test(g || '') ? 'TSE nicht in Betrieb (' + String(g).slice(12) + ')' : g || 'unbekannt');

  // Zustand der Seite. passwort nur hier, nie im Speicher des Browsers.
  const z = { adresse: '', passwort: '', arten: [], liste: [], zustand: {}, gesamt: null, speicherbar: false, quelle: '', geprueft: '', protokoll: [], laeuft: false };

  function adresseGueltig(a) { return /^https:\/\/[^/\s]+/i.test(a) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(a); }

  async function rufe(pfad, methode = 'GET', body = null) {
    let antwort;
    try {
      antwort = await fetch(z.adresse + pfad, { method: methode, cache: 'no-store', signal: AbortSignal.timeout(ZEITLIMIT_MS),
        headers: { 'Accept': 'application/json', 'Authorization': 'Bearer ' + z.passwort, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    } catch (e) { return { http: 0, daten: { ok: false, grund: 'dienst_nicht_erreichbar' } }; }
    return { http: antwort.status, daten: (await antwort.json().catch(() => null)) || { ok: false, grund: 'antwort_unlesbar' } };
  }

  // ---- Eingaben einsammeln (ohne leere Geheimfelder: leer = hinterlegten Wert behalten) -------------------------------
  function eingabe() {
    return z.liste.map((e) => {
      const art = z.arten.find((a) => a.art === e.art) || { felder: [] }, einstellung = {}, geheim = {};
      for (const f of art.felder) { const w = String((f.geheim ? e.neuGeheim : e.einstellung)[f.name] || '').trim(); if (w) (f.geheim ? geheim : einstellung)[f.name] = w; }
      return { id: e.id, art: e.art, name: e.name, aktiv: e.aktiv, umgebung: e.umgebung, einstellung, geheim };
    });
  }
  const fingerabdruck = () => JSON.stringify(eingabe());
  function neueKennung(art) { for (let n = 1; ; n++) { const id = n === 1 ? art : `${art}-${n}`; if (!z.liste.some((e) => e.id === id)) return id; } }

  // ---- Anzeige --------------------------------------------------------------------------------------------------------
  function melde(text, art = '') { const f = $('kcTsaMeldung'); if (f) { f.className = 'kc-tsa-status ' + art; f.textContent = text; f.hidden = !text; } }

  function zeigeGesamt() {
    const f = $('kcTsaGesamt'); if (!f) return;
    const g = z.gesamt;
    if (!g) { f.className = 'kc-tsa-status'; f.innerHTML = '<strong>Zustand unbekannt</strong> – noch nicht mit dem Dienst verbunden.'; return; }
    if (z.quelle === 'unlesbar') { f.className = 'kc-tsa-status fehler'; f.innerHTML = '<strong>Die Einstellungen am Dienst sind nicht lesbar.</strong> Die Kassen bekommen keine Signatur. „Vorherigen Stand“ wiederherstellen oder die Anbieter neu eintragen.'; return; }
    const aktive = z.liste.filter((e) => e.aktiv);
    const test = g.umgebung === 'TEST' ? ' <strong>Testumgebung – Signaturen ohne rechtliche Wirkung.</strong>' : g.umgebung === 'LIVE' ? ' <strong>Echtbetrieb.</strong>' : '';
    if (!aktive.length) { f.className = 'kc-tsa-status warn'; f.innerHTML = '<strong>Kein Anbieter eingeschaltet.</strong> Die Kassen bekommen keine Signatur.'; return; }
    if (!g.verfuegbar) { f.className = 'kc-tsa-status fehler'; f.innerHTML = `<strong>TSE nicht verfügbar.</strong> Kein eingeschalteter Anbieter ist erreichbar. Die Kassen verkaufen weiter und tragen später nach.${test}`; return; }
    const name = (z.liste.find((e) => e.id === g.aktiv) || {}).name || g.aktiv;
    if (g.ersatzbetrieb) { f.className = 'kc-tsa-status warn'; f.innerHTML = `<strong>Ersatzbetrieb:</strong> Der erste Anbieter ist nicht erreichbar, es signiert „${esc(name)}“.${test}`; return; }
    f.className = 'kc-tsa-status ok'; f.innerHTML = `<strong>TSE verfügbar.</strong> Es signiert „${esc(name)}“.${test}`;
  }

  function marke(e) {
    if (!e.aktiv) return '<span class="kc-tsa-marke">ausgeschaltet</span>';
    const s = z.zustand[e.id];
    if (!s) return '<span class="kc-tsa-marke warn">Zustand unbekannt</span>';
    return s.verfuegbar ? `<span class="kc-tsa-marke ok">erreichbar${s.pausiert ? ' · pausiert' : ''}</span>` : `<span class="kc-tsa-marke fehler">${esc(grundText(s.grund))}</span>`;
  }

  function zeigeListe() {
    const feld = $('kcTsaListe'); if (!feld) return;
    const sperre = z.speicherbar ? '' : ' disabled';
    feld.innerHTML = z.liste.length ? z.liste.map((e, i) => {
      const art = z.arten.find((a) => a.art === e.art) || { bezeichnung: e.art, felder: [] };
      const s = z.zustand[e.id], klasse = !e.aktiv ? 'kc-tsa-aus' : s ? (s.verfuegbar ? 'kc-tsa-gut' : 'kc-tsa-schlecht') : '';
      const felder = art.felder.map((f) => {
        const hinterlegt = f.geheim && e.geheimHinterlegt && e.geheimHinterlegt[f.name];
        const wert = f.geheim ? (e.neuGeheim[f.name] || '') : (e.einstellung[f.name] || '');
        return `<label>${esc(f.bezeichnung)}${f.pflicht ? ' *' : ''}<input type="${f.geheim ? 'password' : 'text'}" autocomplete="${f.geheim ? 'new-password' : 'off'}" spellcheck="false" data-tsa-feld="${esc(f.name)}" data-tsa-geheim="${f.geheim ? 1 : 0}" data-tsa-i="${i}" value="${esc(wert)}" placeholder="${hinterlegt ? 'hinterlegt – leer lassen, um es zu behalten' : ''}"${sperre}>${f.hinweis ? `<span class="kc-tsa-klein">${esc(f.hinweis)}</span>` : ''}</label>`;
      }).join('');
      return `<div class="kc-tsa-karte kc-tsa-anbieter ${klasse}" data-tsa-anbieter="${esc(e.id)}">
        <div class="kc-tsa-kopf"><span class="kc-tsa-rang" title="Reihenfolge">${i + 1}</span><strong>${esc(art.bezeichnung)}</strong>${marke(e)}${art.geprueft ? `<span class="kc-tsa-marke warn">Prüfstand: ${esc(art.geprueft)}</span>` : ''}
          <span class="kc-tsa-knoepfe"><button type="button" data-tsa-hoch="${i}" title="Früher fragen" aria-label="Früher fragen"${i === 0 || !z.speicherbar ? ' disabled' : ''}>▲</button><button type="button" data-tsa-runter="${i}" title="Später fragen" aria-label="Später fragen"${i === z.liste.length - 1 || !z.speicherbar ? ' disabled' : ''}>▼</button><button type="button" data-tsa-weg="${i}"${sperre}>Entfernen</button></span></div>
        <div class="kc-tsa-zeile">
          <label>Bezeichnung<input type="text" maxlength="60" data-tsa-name="${i}" value="${esc(e.name)}"${sperre}></label>
          <label class="kurz">Umgebung<select data-tsa-umgebung="${i}"${sperre}><option value="TEST"${e.umgebung === 'TEST' ? ' selected' : ''}>Test</option><option value="LIVE"${e.umgebung === 'LIVE' ? ' selected' : ''}>Echtbetrieb</option></select></label>
          <label class="haken"><input type="checkbox" data-tsa-aktiv="${i}"${e.aktiv ? ' checked' : ''}${sperre}> eingeschaltet</label>
        </div>
        <div class="kc-tsa-zeile" style="margin-top:10px">${felder}</div>
      </div>`;
    }).join('') : '<p>Noch kein Anbieter eingetragen.</p>';
    const wahl = $('kcTsaArt');
    if (wahl) wahl.innerHTML = z.arten.map((a) => `<option value="${esc(a.art)}">${esc(a.bezeichnung)}</option>`).join('');
    const verbunden = !!z.gesamt;
    $('kcTsaBereich').hidden = !verbunden;
    for (const id of ['kcTsaNeu', 'kcTsaPruefen', 'kcTsaZurueck']) if ($(id)) $(id).disabled = !z.speicherbar || z.laeuft;
    for (const id of ['kcTsaVerbinden', 'kcTsaTrennen']) if ($(id)) $(id).disabled = z.laeuft;
    if ($('kcTsaSpeichern')) $('kcTsaSpeichern').disabled = !z.speicherbar || z.laeuft || !z.geprueft || z.geprueft !== fingerabdruck();
    if ($('kcTsaNurLesen')) $('kcTsaNurLesen').hidden = !verbunden || z.speicherbar;
    zeigeGesamt();
  }

  function zeigeProtokoll() {
    const feld = $('kcTsaProtokoll'); if (!feld) return;
    const text = { anbieter_gespeichert: 'Anbieter gespeichert', vorheriger_stand_wiederhergestellt: 'Vorheriger Stand wiederhergestellt' };
    // Eintrag des Dienstes "kennung:art:umgebung:aktiv|aus" lesbar machen
    const lesbar = (t) => { const [id, art, umg, an] = String(t).split(':'); const a = z.arten.find((x) => x.art === art); return `${(z.liste.find((e) => e.id === id) || {}).name || (a ? a.bezeichnung : id)} (${umg === 'LIVE' ? 'Echtbetrieb' : 'Test'}, ${an === 'aktiv' ? 'ein' : 'aus'})`; };
    feld.innerHTML = z.protokoll.length ? `<table class="kc-tsa-protokoll"><thead><tr><th>Zeitpunkt</th><th>Was</th><th>Stand danach</th></tr></thead><tbody>${z.protokoll.slice().reverse().map((p) => `<tr><td>${esc(new Date(p.zeit).toLocaleString('de-DE'))}</td><td>${esc(text[p.aktion] || p.aktion)}</td><td>${esc((p.stand || []).map(lesbar).join(' · ') || 'kein Anbieter')}</td></tr>`).join('')}</tbody></table>` : '<p class="kc-tsa-klein">Noch keine Änderung.</p>';
  }

  function uebernehme(daten) {
    const neu = (daten.anbieter || []).map((a) => ({ id: a.id, art: a.art, name: a.name, aktiv: a.aktiv, umgebung: a.umgebung, einstellung: { ...(a.einstellung || {}) }, geheimHinterlegt: a.geheimHinterlegt || {}, neuGeheim: {} }));
    z.liste = neu; z.zustand = Object.fromEntries((daten.zustand || []).map((s) => [s.id, s])); z.geprueft = '';
  }

  // ---- Aktionen -------------------------------------------------------------------------------------------------------
  async function laden() {
    const [arten, liste, prot] = await Promise.all([rufe('/verwaltung/anbieterarten'), rufe('/verwaltung/anbieter'), rufe('/verwaltung/protokoll')]);
    if (liste.http !== 200 || arten.http !== 200) return liste.http === 200 ? arten : liste;
    z.arten = arten.daten.arten || []; z.speicherbar = liste.daten.speicherbar === true; z.quelle = liste.daten.quelle || ''; z.gesamt = liste.daten.gesamt || { verfuegbar: false };
    uebernehme(liste.daten); z.protokoll = prot.http === 200 ? prot.daten.eintraege || [] : [];
    return liste;
  }

  async function verbinden() {
    if (z.laeuft) return;   // T11: kein zweites „Verbinden“ während der Wartezeit
    const adresse = String($('kcTsaAdresse').value || '').trim().replace(/\/+$/, ''), passwort = $('kcTsaPasswort').value || '';
    if (!adresseGueltig(adresse)) return melde('Die Adresse muss mit https:// beginnen.', 'fehler');
    if (!passwort) return melde('Bitte das Verwaltungs-Passwort eingeben.', 'fehler');
    z.adresse = adresse; z.passwort = passwort; z.gesamt = null; z.laeuft = true; melde('Verbinde …'); zeigeListe();
    const r = await laden(); z.laeuft = false;
    if (r.http !== 200) { z.passwort = ''; z.gesamt = null; zeigeListe(); return melde(r.http === 0 ? 'Der Dienst ist unter dieser Adresse nicht erreichbar.' : r.http === 401 ? GRUND.nicht_autorisiert : r.http === 429 ? GRUND.zu_viele_fehlversuche : 'Der Dienst antwortet mit einem Fehler (HTTP ' + r.http + ').', 'fehler'); }
    try { localStorage.setItem(LAGER_ADRESSE, adresse); } catch (e) { /* nur Bequemlichkeit */ }
    $('kcTsaPasswort').value = '';
    melde('Verbunden.', 'ok'); zeigeListe(); zeigeProtokoll();
  }

  function fehlerText(r) {
    const d = r.daten || {};
    const wo = d.anbieter ? ` (Anbieter „${(z.liste.find((e) => e.id === d.anbieter) || {}).name || d.anbieter}“${d.feld ? ', Feld ' + d.feld : ''})` : '';
    return r.http === 0 ? 'Der Dienst ist nicht erreichbar. Es wurde nichts geändert.' : (GRUND[d.grund] || 'Fehler: ' + (d.grund || 'HTTP ' + r.http)) + wo;
  }
  function auswirkungText(a, zust) {
    const weg = (zust || []).filter((s) => !s.verfuegbar && s.grund !== 'ausgeschaltet').map((s) => `„${(z.liste.find((e) => e.id === s.id) || {}).name || s.id}“: ${grundText(s.grund)}`);
    return `${a.aktive} eingeschaltet, davon ${a.erreichbar} erreichbar${a.umgebung ? ' · ' + (a.umgebung === 'LIVE' ? 'ECHTBETRIEB' : 'Testumgebung') : ''}${weg.length ? ' · nicht erreichbar: ' + weg.join('; ') : ''}`;
  }

  async function pruefen() {
    if (!z.speicherbar || z.laeuft) return;
    z.laeuft = true; melde('Prüfe …'); zeigeListe();
    const stand = fingerabdruck(), r = await rufe('/verwaltung/anbieter/pruefen', 'POST', { anbieter: eingabe() });
    z.laeuft = false;
    if (r.http !== 200) { z.geprueft = ''; zeigeListe(); return melde(fehlerText(r), 'fehler'); }
    z.geprueft = stand; z.zustand = Object.fromEntries((r.daten.zustand || []).map((s) => [s.id, s]));
    const a = r.daten.auswirkung; zeigeListe(); z.gesamt && zeigeGesamt();
    melde('Geprüft, noch nicht gespeichert: ' + auswirkungText(a, r.daten.zustand) + '. Jetzt „Eintragen“ drücken.', a.ohneTse ? 'warn' : 'ok');
    z.letzteAuswirkung = a;
  }

  async function speichern() {
    if (!z.speicherbar || z.laeuft || !z.geprueft || z.geprueft !== fingerabdruck()) return;
    const a = z.letzteAuswirkung || {}, body = { anbieter: eingabe() };
    if (a.umgebung === 'LIVE') { if (!global.confirm('ECHTBETRIEB\n\nDie Kassen signieren danach mit einer echten TSE. Jede Signatur ist rechtlich verbindlich und der Betrieb beim Anbieter kostenpflichtig.\n\nWirklich im Echtbetrieb eintragen?')) return; body.bestaetigeLive = true; }
    if (a.ohneTse) { if (!global.confirm('Kein eingeschalteter Anbieter ist erreichbar.\n\nDanach bekommen die Kassen keine Signatur, bis ein Anbieter erreichbar ist.\n\nTrotzdem eintragen?')) return; body.bestaetigeOhneTse = true; }
    if (a.ablageUnlesbar) { if (!global.confirm('Die bisherigen Einstellungen am Dienst sind nicht lesbar und werden durch diese Liste ersetzt.\n\nWirklich ersetzen?')) return; body.bestaetigeUnlesbar = true; }
    z.laeuft = true; melde('Speichere …'); zeigeListe();
    const r = await rufe('/verwaltung/anbieter', 'PUT', body);
    if (r.http !== 200 || r.daten.gespeichert !== true) { z.laeuft = false; zeigeListe(); return melde(fehlerText(r) + ' Es wurde nichts geändert.', 'fehler'); }
    const neu = await laden(); z.laeuft = false; zeigeListe(); zeigeProtokoll();
    melde(neu.http === 200 ? 'Gespeichert und vom Dienst bestätigt: ' + auswirkungText(r.daten.auswirkung, r.daten.zustand) + '.' : 'Gespeichert, aber der neue Stand ließ sich nicht nachlesen. Bitte neu verbinden.', neu.http === 200 ? 'ok' : 'warn');
    global.KCManagerMessages?.success?.('TSE-Anbieter gespeichert.');
  }

  async function zurueck() {
    if (!z.speicherbar || z.laeuft) return;
    if (!global.confirm('Den vorherigen Stand der TSE-Anbieter wiederherstellen?\n\nDer jetzige Stand wird dabei zum vorherigen, der Schritt lässt sich also wiederholen.')) return;
    z.laeuft = true; melde('Stelle wieder her …'); zeigeListe();
    const r = await rufe('/verwaltung/anbieter/zuruecksetzen', 'POST');
    if (r.http !== 200) { z.laeuft = false; zeigeListe(); return melde(fehlerText(r), 'fehler'); }
    await laden(); z.laeuft = false; zeigeListe(); zeigeProtokoll(); melde('Vorheriger Stand wiederhergestellt.', 'ok');
  }

  function trennen() { z.passwort = ''; z.gesamt = null; z.liste = []; z.zustand = {}; z.geprueft = ''; z.protokoll = []; zeigeListe(); zeigeProtokoll(); melde('Getrennt. Das Passwort ist aus dem Arbeitsspeicher gelöscht.'); }

  function start() {
    if (!$('kcTsaVerbinden')) return;
    try { $('kcTsaAdresse').value = localStorage.getItem(LAGER_ADRESSE) || ''; } catch (e) { /* ohne Speicher leer */ }
    // Verbinden nur mit entsperrtem PC-Manager (Master-PIN). Der Kassenwart kommt gar nicht auf diese Seite (Rollen in app.js).
    const gesichert = (fn) => () => (typeof global.requireAuth === 'function' ? global.requireAuth(fn) : fn());
    $('kcTsaVerbinden').onclick = gesichert(verbinden); $('kcTsaTrennen').onclick = trennen;
    $('kcTsaPasswort').addEventListener('keydown', (e) => { if (e.key === 'Enter') gesichert(verbinden)(); });
    $('kcTsaPruefen').onclick = pruefen; $('kcTsaSpeichern').onclick = speichern; $('kcTsaZurueck').onclick = zurueck;
    $('kcTsaNeu').onclick = () => {
      const art = $('kcTsaArt').value, a = z.arten.find((x) => x.art === art); if (!a || z.liste.length >= 5) return;
      const umgebung = (z.liste.find((e) => e.aktiv) || {}).umgebung || 'TEST';
      z.liste.push({ id: neueKennung(art), art, name: a.bezeichnung.slice(0, 60), aktiv: false, umgebung, einstellung: {}, geheimHinterlegt: {}, neuGeheim: {} }); z.geprueft = ''; zeigeListe();
    };
    const liste = $('kcTsaListe');
    // Eingaben landen sofort im Zustand; jede Änderung verlangt eine neue Prüfung vor dem Speichern.
    liste.addEventListener('input', (ev) => {
      const t = ev.target, d = t.dataset;
      if (d.tsaFeld) { const e = z.liste[Number(d.tsaI)]; (d.tsaGeheim === '1' ? e.neuGeheim : e.einstellung)[d.tsaFeld] = t.value; }
      else if (d.tsaName !== undefined) z.liste[Number(d.tsaName)].name = t.value;
      else return;
      z.geprueft = ''; if ($('kcTsaSpeichern')) $('kcTsaSpeichern').disabled = true;
    });
    liste.addEventListener('change', (ev) => {
      const d = ev.target.dataset;
      if (d.tsaUmgebung !== undefined) z.liste[Number(d.tsaUmgebung)].umgebung = ev.target.value;
      else if (d.tsaAktiv !== undefined) z.liste[Number(d.tsaAktiv)].aktiv = ev.target.checked;
      else return;
      z.geprueft = ''; zeigeListe();
    });
    liste.addEventListener('click', (ev) => {
      const d = (ev.target.closest('button') || {}).dataset; if (!d) return;
      const tausche = (i, j) => { const l = z.liste; [l[i], l[j]] = [l[j], l[i]]; };
      if (d.tsaHoch !== undefined) tausche(Number(d.tsaHoch), Number(d.tsaHoch) - 1);
      else if (d.tsaRunter !== undefined) tausche(Number(d.tsaRunter), Number(d.tsaRunter) + 1);
      else if (d.tsaWeg !== undefined) { const e = z.liste[Number(d.tsaWeg)]; if (!global.confirm(`Anbieter „${e.name}“ aus der Liste nehmen?\n\nWirksam wird das erst mit „Prüfen“ und „Eintragen“. Die hinterlegten Zugangsdaten dieses Anbieters gehen dabei verloren.`)) return; z.liste.splice(Number(d.tsaWeg), 1); }
      else return;
      z.geprueft = ''; zeigeListe();
    });
    zeigeListe(); zeigeProtokoll();
  }

  const api = { VERSION, start, adresseGueltig, grundText, eingabe, zustand: () => ({ ...z, passwort: z.passwort ? '(gesetzt)' : '' }) };
  global.KCTseAnbieter = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start(); }
})(typeof window !== 'undefined' ? window : globalThis);
