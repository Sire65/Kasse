// KC Sync – prüft periodisch, ob vom Manager aus ein Fernbefehl für diese Kasse ausgelöst wurde
// (z.B. "Stammdaten sofort neu laden", "Sperren bei Diebstahl", "Datenbank leeren"). Die Kasse
// muss dafür NICHT direkt erreichbar sein - sie fragt selbst regelmäßig beim eigenen, lokalen
// Companion nach, ob dort inzwischen etwas für sie hinterlegt wurde.
(function (global) {
  'use strict';
  const URL_BEFEHL = (global.KCSyncConnection?.buildUrl('/kc-sync-pending-command')) || 'http://127.0.0.1:47391/kc-sync-pending-command';
  // KC-FERNBEFEHL-QUITTUNG (r141, Paket F3): Befehle kommen mit Kennung und werden nach dem Ausführen quittiert – erst dann
  // gilt einer im Manager als zugestellt. Ohne Quittung händigt der Begleitdienst ihn nach 60 s noch einmal aus.
  const URL_QUITTUNG = (global.KCSyncConnection?.buildUrl('/kc-sync-command-ack')) || 'http://127.0.0.1:47391/kc-sync-command-ack';
  const mitQuittung = (url) => url + (url.includes('?') ? '&' : '?') + 'quittung=1';
  async function quittiere(befehlId) {
    if (befehlId == null) return;
    try {
      await fetch(URL_QUITTUNG, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ befehlId }), signal: AbortSignal.timeout(2000) });
    } catch (e) { /* Begleitdienst kurz weg: dann kommt der Befehl noch einmal */ }
  }
  const SPERR_SCHLUESSEL = 'kc_geraet_gesperrt_v1';

  // Ganz am Anfang geprüft, VOR allem anderen (auch vor app.js) - eine bereits gesperrte Kasse
  // zeigt die Sperr-Meldung sofort wieder, auch nach einem Neuladen/Neustart des Browsers.
  // Kann NUR durch den "entsperren"-Fernbefehl aufgehoben werden, nicht lokal am Gerät.
  function zeigeSperrmeldung() {
    if (document.getElementById('kcGeraetGesperrtOverlay')) return;
    const overlay = document.createElement('div');
    overlay.id = 'kcGeraetGesperrtOverlay';
    overlay.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;inset:0;background:#7f1d1d;color:#fff;z-index:999999;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:40px;font-family:system-ui,sans-serif;';
    overlay.innerHTML = `
      <div style="font-size:4rem;">🔒</div>
      <h1 style="font-size:1.8rem;margin:16px 0 8px;">Dieses Gerät wurde gesperrt</h1>
      <p style="max-width:480px;font-size:1.05rem;opacity:.9;">Bitte beim Betreiber melden. Diese Sperre kann nur vom Manager aus wieder aufgehoben werden.</p>
    `;
    document.documentElement.appendChild(overlay);
    // Bedienung der eigentlichen Seite dahinter vollständig unterbinden.
    document.addEventListener('keydown', (e) => e.stopPropagation(), true);
    document.addEventListener('click', (e) => { if (e.target !== overlay && !overlay.contains(e.target)) { e.stopPropagation(); e.preventDefault(); } }, true);
  }
  if (localStorage.getItem(SPERR_SCHLUESSEL) === '1') {
    if (document.body) zeigeSperrmeldung();
    else document.addEventListener('DOMContentLoaded', zeigeSperrmeldung);
  }

  // KC-KASSE-FERNLOESCHEN-VOLLSTAENDIG (r141, Paket F2): Abgleich mit ALLEN Schlüsseln, die pos/app.js und pos/*.js
  // schreiben. Es blieben Kassendaten liegen, teils im Klartext:
  //  - alte Bon-Ablagen (kc_transactions_v040/v030/v020; app.js liest sie beim Start noch ein) und die Übungsbons,
  //  - die Klartext-Kopie vor den Vorführdaten (kc_transactions_vor_vorfuehrung) samt Marke – „Vorführdaten entfernen“
  //    hätte die gelöschten Bons sonst wieder eingespielt (kc-vorfuehrdaten.js),
  //  - Admin-Änderungen und -Protokoll (bei Storno steht der Original-Bon darin),
  //  - Kontobuchungen, Rechnungen und Kontostände, TSE-Signaturen und offene TSE-Vorgänge,
  //  - Geld-Übergaben (verbrauchte Übergabe-Codes, gemeldetes Wechselgeld, verarbeitete/bestätigte Finanz-Übergaben),
  //  - noch nicht gesendetes Kassenprotokoll, Kassen-Nachrichten, Meldung einer Nachmelde-Lücke.
  // Bewusst NICHT hier (Kopplung bleibt, die Kasse soll danach weiter arbeiten): Kopplung, Kartenschlüssel, TSE-Zugang,
  // Stammdaten, Bon-/Gutschein-Zähler (Nummern müssen eindeutig bleiben), Bediener-Einstellungen. Die Zugänge gehen
  // erst beim Befehl „Gerät verloren“ (ZUGANG_VERLOREN_R141).
  const NACHTRAG_R141 = [
    'kc_transactions_v040', 'kc_transactions_v030', 'kc_transactions_v020', 'kc_training_transactions_v040',
    'kc_transactions_vor_vorfuehrung', 'kc_vorfuehrdaten_aktiv',
    'kc_admin_changes_v017', 'kc_admin_audit_v017',
    'kc_account_events_v029', 'kc_account_invoices_v029', 'kc_account_sync_snapshot_v029',
    'kc_tse_signaturen_v1', 'kc_tse_offen_v1',
    'kc_pos_exchange_used', 'kc_wechselgeld_gemeldet_v1', 'kc_finance_transfer_verarbeitet_v1', 'kc_finance_transfer_bestaetigt_v1',
    'kc_kassenprotokoll_v1', 'kc_kassen_nachricht_v1', 'kc_sync_nachmeldung_luecke_v1',
  ];
  // Beim Verlust zusätzlich alles, womit sich jemand anmelden oder Personen/Konten sehen könnte.
  const ZUGANG_VERLOREN_R141 = [
    'kc_tse_relay_token_v1', 'kc_datenschluessel_sitzung_v1',
    'kc_account_master_v029', 'kc_accounts_v1',
    'kc_account_master_schulung_v1', 'kc_master_schulung_v1',   // r186: eigene Ablagen der Schulungskasse
    'kc_time_clock_zugaenge_eingang_v1', 'kc_time_clock_zugaenge_stand_v1',
  ];
  global.KCFernLoeschen = { NACHTRAG_R141, ZUGANG_VERLOREN_R141 };

  async function leereVerkaufsdatenbank() {
    // Löscht Verkaufs-/Kassendaten (IndexedDB + zugehörige localStorage-Verlaufsdaten) - NICHT
    // die Kopplung/den Zugangs-Schlüssel selbst, damit die Kasse danach weiterhin erreichbar
    // bleibt (z.B. um sie anschließend auch zu sperren oder wieder normal zu nutzen).
    //
    // BEFUND bei der Durchsicht: die Liste war stehengeblieben. Es fehlten die seither
    // dazugekommenen Ablagen - die Warteschlange der noch nicht gemeldeten Buchungen, die
    // Zeitbuchungen, die Gutscheine, die Ausverkauft-Markierungen. Nach dem "Leeren" wären
    // ausgerechnet die zuletzt kassierten Verkäufe als lesbare Warteschlange liegengeblieben.
    // KC-KASSE-FERNLOESCHEN-NACHTRAG (r140, E10): Vorgemerkte, noch nicht gespeicherte Einträge (Speicher voll) zuerst
    // verwerfen - sonst schrieb die 20-s-Wiederholung der Kasse sie nach dem Löschen wieder hinein.
    try { if (typeof global.kcNachtragVerwerfen === 'function') global.kcNachtragVerwerfen(); } catch (e) { /* ignorieren */ }
    try { indexedDB.deleteDatabase('kc_pos_transactions_v1'); } catch (e) { /* ignorieren */ }
    try { global.KCTseRelay?.allesLoeschen?.(); } catch (e) { /* ignorieren */ }   // TSE-Signaturen (r197: IndexedDB)
    try { global.KCAuditCore?.allesLoeschen?.(); } catch (e) { /* ignorieren */ }   // Protokoll (M19, r197); im PC-Manager bleibt es
    try { indexedDB.deleteDatabase('kc_belegfotos_v1'); } catch (e) { /* ignorieren */ }   // Belegfotos der Entnahmen (r138)
    [
      'kc_cash_movements', 'kc_cash_movements_uebung_v1', 'kc_cash_import_audit', 'kc_cash_used_transfers', 'kc_closings', 'kc_closings_schulung',
      'kc_abschluss_abdeckung_v1',        // r146 (M7): was jeder Abschluss enthält - gehört zu den Abschlüssen
      'kc_discount_audit_v020', 'kc_voids_v040', 'kc_cash_withdrawals_v018', 'kc_tip_records',
      'kc_donation_records',              // Spenden (r140): fehlten, blieben nach dem Leeren liegen
      'kc_sync_offene_buchungen_v1',      // noch nicht gemeldete Verkäufe - lagen im Klartext
      'kc_sync_problem_buchungen_v1',     // vom Kassen-PC abgelehnte Buchungen (KC-NACHREICHEN-OHNE-STAU), ebenfalls Klartext
      'kc_voucher_gemeldet_v1',
      'kc_closings_gemeldet_v1',
      'kc_time_clock_events_v1', 'kc_time_clock_events_schulung_v1', 'kc_time_clock_gemeldet_v1', 'kc_time_clock_people_v1',
      'kc_vouchers_v1', 'kc_ausverkauft_v1', 'kc_ausverkauft_schulung_v1', 'kc_bargeld_uebergaben_v1',
      ...NACHTRAG_R141,
    ].forEach((schluessel) => { try { localStorage.removeItem(schluessel); } catch (e) { /* ignorieren */ } });
    // r183: auch die aufgehobenen Kopien beschädigter Kassendaten samt Vermerk – sie enthalten dieselben Zahlen im Klartext
    try { Object.keys(localStorage).filter((k) => /__beschaedigt(_neu)?$/.test(k) || k === 'kc_geld_schaden_v1').forEach((k) => localStorage.removeItem(k)); } catch (e) { /* ignorieren */ }

    leerenOffenFluechtig = false; try { localStorage.removeItem(LEEREN_OFFEN); } catch (e) { /* ignorieren */ }   // r144 (H8): Vormerkung erledigt
  }

  // Das Gerät unbrauchbar machen - für den Diebstahlfall.
  //
  // Der entscheidende Teil ist der KARTENSCHLÜSSEL: ohne ihn nützt selbst eine gefundene
  // Startkarte nichts mehr, denn der Datenschlüssel wird daraus berechnet. Ein Gerät ohne
  // Kartenschlüssel kann seine eigenen alten Verkäufe nicht mehr lesen - und neue Schlüssel
  // bekommt es nicht, weil dafür die Kopplung gültig sein muss, die der Manager widerrufen hat.
  async function macheGeraetUnbrauchbar() {
    await leereVerkaufsdatenbank();
    ['kc_kartenschluessel_v1', 'kc_schluessel_ausgabe_v1', 'kc_sync_connection_v1', 'kc_master_v040', ...ZUGANG_VERLOREN_R141]
      .forEach((schluessel) => { try { localStorage.removeItem(schluessel); } catch (e) { /* ignorieren */ } });
    try { sessionStorage.clear(); } catch (e) { /* ignorieren */ }
    localStorage.setItem(SPERR_SCHLUESSEL, '1');
  }

  function meldeNichtGeleert(grund) {
    const text = `Fernbefehl „Datenbank leeren“: NICHT geleert – ${grund} Es wurde nichts gelöscht. Das Löschen bleibt vorgemerkt und geschieht erst, wenn alles erfüllt ist.`;
    try { if (typeof setSystemHint === 'function') setSystemHint(text, 'warn'); } catch (e) { /* Anzeige */ }
    try { console.warn(text); } catch (e) { /* */ }
  }
  // Leerer String = alles erfuellt; sonst der Grund (fuer Hinweis und Kassenprotokoll).
  async function leerenVoraussetzung() {
    if (kasseBeschaeftigt()) return 'an der Kasse ist gerade ein Bon offen oder ein Fenster geöffnet.';
    const N = global.KCSyncNachreichen;
    if (!N || typeof N.offene !== 'function') return 'die Melde-Warteschlange ist nicht lesbar.';
    try { if (typeof N.reicheNach === 'function') await N.reicheNach(); } catch (e) { /* Zahl unten entscheidet */ }
    const offen = Number(N.offene()) || 0, abgelehnt = typeof N.probleme === 'function' ? (Number(N.probleme()) || 0) : 0;
    if (offen) return `${offen} Buchung(en) sind noch nicht beim Kassen-PC angekommen.`;
    if (abgelehnt) return `${abgelehnt} Buchung(en) hat der Kassen-PC abgelehnt – sie liegen nur auf diesem Gerät. Bitte erst klären.`;
    if (typeof global.kcVollsicherungAnPc !== 'function') return 'die Vollsicherung an den Mini-PC ist hier nicht verfügbar.';
    const bons = () => { try { return typeof readTransactions === 'function' ? readTransactions().length : -1; } catch (e) { return -1; } };
    const vorher = bons();
    try { await global.kcVollsicherungAnPc(); } catch (e) { return `die Vollsicherung an den Mini-PC ist nicht gelungen (${e && e.message ? e.message : e}).`; }
    // Waehrend der Sicherung verkauft? Dann stuende der neue Bon in keiner Sicherung - lieber spaeter noch einmal.
    if (kasseBeschaeftigt() || bons() !== vorher || (Number(N.offene()) || 0)) return 'während der Sicherung wurde kassiert.';
    return '';
  }

  // r144 (H8): Der Befehl wird beim Empfang quittiert (zugestellt) und hier dauerhaft vorgemerkt. So bleibt er nicht vorn in der
  // Warteschlange des Kassen-PCs stehen und haelt keine spaeteren Befehle (sperren, Geraet verloren) auf. Ausgefuehrt wird er
  // bei jeder Abfrage (20 s), sobald leerenVoraussetzung() erfuellt ist - wie der Stammdaten-Neustart in der Ruhepause.
  const LEEREN_OFFEN = 'kc_fernloeschen_offen_v1';
  let leerenOffenFluechtig = false, leerenLetzterGrund = '';
  const leerenVorgemerkt = () => { try { return leerenOffenFluechtig || !!localStorage.getItem(LEEREN_OFFEN); } catch (e) { return leerenOffenFluechtig; } };
  function leerenVormerken(befehlId) {
    leerenLetzterGrund = '';
    try { localStorage.setItem(LEEREN_OFFEN, JSON.stringify({ befehlId: befehlId ?? null, seit: new Date().toISOString(), naechsterVersuch: 0 })); }
    catch (e) { leerenOffenFluechtig = true; }   // Speicher voll: bis zum Neuladen im Arbeitsspeicher vorgemerkt
  }
  // Nach einer gescheiterten Sicherung erst nach 5 Minuten wieder (die Sicherung ist gross).
  function leerenSpaeter(ms) {
    try { const v = JSON.parse(localStorage.getItem(LEEREN_OFFEN) || 'null'); if (v) localStorage.setItem(LEEREN_OFFEN, JSON.stringify({ ...v, naechsterVersuch: Date.now() + ms })); } catch (e) { /* */ }
  }
  const leerenFaellig = () => { try { const v = JSON.parse(localStorage.getItem(LEEREN_OFFEN) || 'null'); return !v || !(Number(v.naechsterVersuch) > Date.now()); } catch (e) { return true; } };
  let leerenLaeuft = false;
  async function leerenVersuchen() {
    if (leerenLaeuft || !leerenVorgemerkt() || !leerenFaellig()) return false;
    leerenLaeuft = true;
    try {
      const grund = await leerenVoraussetzung();
      if (grund) {
        if (grund !== leerenLetzterGrund) { meldeNichtGeleert(grund); leerenLetzterGrund = grund; }
        if (/Vollsicherung/.test(grund)) leerenSpaeter(5 * 60000);
        return false;
      }
      await leereVerkaufsdatenbank();
      location.reload();
      return true;
    } finally { leerenLaeuft = false; }
  }

  let stammdatenNeustartOffen = false;
  const kasseBeschaeftigt = () => {
    try { return typeof state !== 'undefined' && (state.cart.length > 0 || state.saleInProgress || state.master.rushMode || !!state.discount?.haendlerausweis)
      || !!document.querySelector('dialog[open],#kcPinLockOverlay,#kcStartkarteOverlay'); } catch (e) { return true; }
  };
  // KC-KASSE-SUPERGAU-PRUEFUNG Fall 9: Der Stammdaten-Neustart laedt nur neu, wenn der Kassen-PC antwortet
  // (kc-programm-version.js: sicherNeuLaden). Sonst bliebe am Tablet der Bildschirm leer. Ohne das Modul
  // (Schulungskasse) wie bisher. Die Sicherheits-Befehle (sperren, leeren, verloren) bleiben unveraendert.
  async function ladeNeuWennMoeglich() {
    const sicher = global.KCProgrammVersion?.sicherNeuLaden;
    if (!sicher) { location.reload(); return true; }
    return sicher();
  }
  // KC-FERNBEFEHL-NUR-ECHT (1.8.5, r185, fünfzehnte Prüfung): Eine Schulungskasse am selben Kassen-PC holte Befehle ab, die der echten
  // Kasse galten, führte sie bei sich aus und bestätigte sie - die echte Kasse bekam sie nie. Reine Übungsgeräte (Schulungskasse,
  // Schulungstablet) holen deshalb nichts mehr ab; der Befehl wartet auf die echte Kasse. Die echte Kasse mit eingeschaltetem
  // Trainingsknopf bleibt erreichbar. Ausnahme: Ein bereits gesperrtes Übungsgerät nimmt „entsperren“ an - sonst nichts.
  const nurUebungsGeraet = () => global.KC_SCHULUNG_FEST === true || global.KCSchulung?.stand?.()?.aktiv === true;
  const geraetGesperrt = () => { try { return localStorage.getItem(SPERR_SCHLUESSEL) === '1' || !!document.getElementById('kcGeraetGesperrtOverlay'); } catch (e) { return false; } };
  async function pruefeAufBefehl() {
    const uebung = nurUebungsGeraet();
    if (uebung && !geraetGesperrt()) return;
    // 1.8.2 (r146, PRUEFUNG_FUENF M6): Ein gesperrtes Zweitfenster derselben Kasse (KC-KASSE-EIN-FENSTER) hat einen veralteten
    // Stand. Es holt keine Fernbefehle ab und führt nichts aus (kein Fern-Abschluss, kein Leeren) - das macht das Fenster, das
    // die Kasse hat. Befehle bleiben beim Kassen-PC liegen, bis ein aktives Fenster sie abholt ("Hier weiterarbeiten").
    try { if (global.KCKasseFenster?.gesperrt?.()) return; } catch (e) { /* ohne Fenster-Sperre wie bisher */ }
    if (stammdatenNeustartOffen && !kasseBeschaeftigt()) { if (await ladeNeuWennMoeglich()) return; }
    try { if (!uebung && await leerenVersuchen()) return; } catch (e) { /* naechste Abfrage */ }
    try {
      const antwort = await fetch(mitQuittung(URL_BEFEHL), { signal: AbortSignal.timeout(2000) });
      if (!antwort.ok) return;
      const daten = await antwort.json();
      if (uebung && daten.befehl !== 'entsperren') return;
      // Quittung VOR jedem Neuladen (sonst ginge sie mit der Seite verloren) und sonst am Ende der Auswertung.
      let quittiert = false;
      const q = async () => { if (!quittiert) { quittiert = true; await quittiere(daten.befehlId); } };
      try { await befehlAusfuehren(daten, q); } finally { if (daten.befehl) await q(); }
    } catch (e) { /* Companion gerade nicht erreichbar - beim nächsten Versuch erneut prüfen */ }
  }

  async function befehlAusfuehren(daten, q) {
    {
      if (daten.befehl === 'reload_stammdaten') {
        // Ein normaler Stammdaten-Neustart darf keinen offenen Bon verwerfen.
        await q();
        if (kasseBeschaeftigt()) stammdatenNeustartOffen = true;
        else if (!(await ladeNeuWennMoeglich())) stammdatenNeustartOffen = true; // Kassen-PC gerade weg: beim naechsten Mal
      } else if (daten.befehl === 'neu_laden') {
        // KC-PCM-LED-DETAILS Stufe 2 (12.12.2026): „Kasse neu laden“ aus dem PC-Manager. Nie mitten im Bezahlen: wie beim Update erst in
        // der nächsten Ruhepause (kc-programm-version.js: kein Bon, kein Fenster, 2 Min. niemand am Bildschirm). Ohne dieses Modul
        // (Schulungskasse) wie beim Stammdaten-Neustart: sobald kein Bon offen und nichts in Arbeit ist.
        await q();
        if (!global.KCProgrammVersion?.neuLadenAnfordern?.()) {
          if (kasseBeschaeftigt()) stammdatenNeustartOffen = true;
          else location.reload();
        }
      } else if (daten.befehl === 'sperren') {
        localStorage.setItem(SPERR_SCHLUESSEL, '1');
        zeigeSperrmeldung();
      } else if (daten.befehl === 'entsperren') {
        localStorage.removeItem(SPERR_SCHLUESSEL);
        await q();
        location.reload();
      } else if (daten.befehl === 'datenbank_leeren') {
        // KC-FERNLOESCHEN-NACHWEIS (r144, PRUEFUNG_FUENF H8, Regel 10): Geloescht wurde bisher sofort - auch mitten im Bon und
        // samt der noch NICHT beim Kassen-PC angekommenen Verkaeufe (kc_sync_offene_buchungen_v1), ohne Wiederherstellungspunkt.
        // Jetzt erst, wenn 1. kein Bon offen und nichts in Arbeit ist, 2. alle Buchungen beim Kassen-PC sind (keine offenen,
        // keine abgelehnten) und 3. eine Vollsicherung geprueft auf dem Mini-PC liegt. Sonst: nichts geloescht, sichtbarer
        // Hinweis, das Loeschen bleibt vorgemerkt (leerenVersuchen bei jeder Abfrage). „Geraet verloren“ bleibt sofort (Diebstahl).
        leerenVormerken(daten.befehlId);
        await q();
        await leerenVersuchen();
      } else if (daten.befehl === 'geraet_verloren') {
        // Letzte Stufe: Gerät als verloren gemeldet. Alles löschen, was jemandem nützen könnte,
        // und sperren. Wirkt nur, wenn sich das Gerät noch einmal meldet - der eigentliche
        // Schutz ist der Kartenwechsel im Manager, der auch ohne das Gerät sofort greift.
        await macheGeraetUnbrauchbar();
        await q();
        location.reload();
      } else if (daten.befehl === 'abschluss_melden') {
        // Auf Anfrage wird ein FERTIGER Abschluss erneut gesichert - aber NIE einer gebaut.
        // Den Abschluss zu machen bleibt eine bewusste Handlung am Stand; ein auf Zuruf
        // erzeugter Zwischenstand saehe wie eine fertige Tageszahl aus und waere nach dem
        // naechsten Verkauf still falsch. Gibt es fuer heute noch keinen, geht eine
        // ausdrueckliche Meldung "noch nicht gemacht" zurueck - besser als gar keine Antwort,
        // sonst sucht jemand den Fehler an der falschen Stelle.
        const vorhanden = global.KCAbschlussSicherung?.letzterAbschlussHeute?.();
        if (global.kcUebungsAbschluss?.(vorhanden || {})) {   // KC-UEBUNGS-ABSCHLUSS-BLEIBT-HIER (r183): in der Schulung gibt es nichts zu melden
          global.KCSyncLiveEvent?.send?.('abschluss_status', { registerId: global.KCSyncConnection?.config?.registerId || null, status: 'nicht_moeglich', grund: 'schulung' });
        } else if (vorhanden) {
          await global.KCAbschlussSicherung.meldeAbschluss(vorhanden);
        } else {
          global.KCSyncLiveEvent?.send?.('abschluss_status', {
            registerId: global.KCSyncConnection?.config?.registerId || null,
            status: 'noch_nicht_gemacht',
          });
        }
        // Bewusst ohne jede Anzeige an der Kasse: die Bedienung soll davon nichts merken.
      }
      else if (String(daten.befehl || '').startsWith('nachricht_gelesen:')) {
        // KC-KASSE-MITGLIEDER-NACHRICHT (11.12.2026, Hansi): persönliche Nachricht wurde an einer ANDEREN Kasse gelesen – hier nicht noch einmal zeigen.
        // Bewusst VOR „nachricht:“ geprüft (gleicher Wortanfang). Fehlt das Modul, ist nichts zu tun (dann gibt es hier auch keine persönliche Nachricht).
        global.KCKassenNachricht?.gelesenAnderswo?.(daten.befehl);
      }
      else if (String(daten.befehl || '').startsWith('nachricht:')) {
        // KC-KASSE-NACHRICHT (10.12.2026, Hansi): Nachricht vom Kassenwart mit „✓ Gelesen“ (kc-kassen-nachricht.js). Fehlt das
        // Modul, kommt ausdrücklich „nicht möglich“ zurück statt Schweigen (Regel 11).
        if (!global.KCKassenNachricht?.empfange?.(daten.befehl)) global.KCSyncLiveEvent?.send?.('nachricht_status', {
          registerId: global.KCSyncConnection?.config?.registerId || null, status: 'nicht_moeglich' });
      }
      else if (daten.befehl === 'abschluss_fern' || String(daten.befehl || '').startsWith('abschluss_fern:')) {
        // KC-KASSE-ABSCHLUSS-PRUEFUNG (12.12.2026): „abschluss_fern:{"trotzdem":true}“ bzw. {"bisMarkttag":true} = erneute
        // Bestätigung des Kassenwarts nach einer gemeldeten Auffälligkeit. Nur diese beiden Schalter werden übernommen.
        let fernOpts = {};
        try { const j = JSON.parse(String(daten.befehl).slice('abschluss_fern:'.length) || '{}') || {}; fernOpts = { trotzdem: j.trotzdem === true, bisMarkttag: j.bisMarkttag === true }; } catch (e) { fernOpts = {}; }
        // KC-KASSE-ABSCHLUSS-FERN (08.12.2026, Hansi): Tagesabschluss von zu Hause AUSLÖSEN. Die Kasse fragt sichtbar nach
        // und macht denselben Abschluss wie am Stand (kc-abschluss-fern.js). Fehlt das Modul (z. B. Bilderrechner ohne
        // Speicherung), kommt ausdrücklich „nicht möglich“ zurück statt Schweigen (Regel 11).
        if (global.KCAbschlussFern?.anfrage) global.KCAbschlussFern.anfrage(fernOpts);
        else global.KCSyncLiveEvent?.send?.('abschluss_status', {
          registerId: global.KCSyncConnection?.config?.registerId || null, status: 'nicht_moeglich', quelle: 'fern', grund: 'modul_fehlt',
        });
      }
    }
  }

  setInterval(pruefeAufBefehl, 20000);
})(window);
