// KC PC-Manager – Supabase-Verbindungsanzeige in der Kopfzeile, im selben Stil wie die
// bestehenden Kassen-LEDs (Status+Aktivität-Paar) aus kc-live-monitor.js. Eigene Datei, damit
// die bestehende, bereits mehrfach geprüfte Live-Monitor-Logik unangetastet bleibt.
(function (global) {
  'use strict';

  const SUPABASE_URL = 'https://ptblnpiroqftcvlsrhac.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_SqXIeGN-clcZ4gjmpLdSww_4DLfyy24';
  const ORG_ID = 'KC_WERNE';
  const PROJECT_ID = 'KC_MANAGER';
  const STORAGE_KEY = 'kc_manager_supabase_session_v1';

  let session = null;
  try { session = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch (e) { /* ignorieren */ }
  let letzterVerbindungsStatus = 'unbekannt'; // 'ok' | 'kein-login' | 'nicht-erreichbar' | 'unbekannt'

  function accessToken() { return session?.access_token || null; }

  // KC System Check: nur NACH einem erfolgreichen echten Supabase-I/O melden.
  // Die Telemetrie selbst darf den eigentlichen Manager-Vorgang niemals fehlschlagen lassen.
  // 14.10.2026 (Datenbank schonen): vorher löste JEDER Datenbankaufruf sofort einen zweiten Aufruf
  // (kicc_report_program_flow) aus und verdoppelte so die Last. Jetzt wird gesammelt (Anzahl + Bytes je Art)
  // und höchstens einmal pro Minute gemeldet.
  const flussSammel = new Map();
  let flussTimer = 0;
  async function meldeEchtenDatenfluss(flowType, requestBody, responseBody) {
    try {
      const enc = new TextEncoder();
      const bytes = enc.encode(requestBody == null ? '' : String(requestBody)).byteLength
        + enc.encode(responseBody == null ? '' : String(responseBody)).byteLength;
      const alt = flussSammel.get(flowType) || { anzahl: 0, bytes: 0 };
      flussSammel.set(flowType, { anzahl: alt.anzahl + 1, bytes: alt.bytes + bytes });
      if (!flussTimer) flussTimer = setTimeout(() => { flussTimer = 0; void flussSenden(); }, 60000);
    } catch (_e) { /* Telemetrie darf nie stören */ }
  }
  async function flussSenden() {
    const teile = [...flussSammel.entries()];
    flussSammel.clear();
    for (const [flowType, summe] of teile) {
      try {
        // Die DB-Funktion akzeptiert absichtlich nur angemeldete Benutzer/service_role.
        // Ohne echte Manager-Sitzung gar keinen Telemetrieversuch erzeugen.
        const token = accessToken();
        if (!token) return;
        const antwort = await fetch(`${SUPABASE_URL}/rest/v1/rpc/kicc_report_program_flow`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: SUPABASE_ANON_KEY,
            Authorization: 'Bearer ' + token,
          },
          body: JSON.stringify({
            p_program_id: 'kc-pc-manager',
            p_instance_id: 'browser',
            p_source_id: 'pc-manager',
            p_target_id: 'supabase-kc-core',
            p_flow_type: flowType,
            p_event_count: summe.anzahl,
            p_byte_count: summe.bytes,
            p_status: 'OK',
            p_measured_at: new Date().toISOString(),
          }),
        });
        if (!antwort.ok) throw new Error(`Flow-Telemetrie HTTP ${antwort.status}`);
      } catch (e) {
        console.warn('KC Datenfluss-Telemetrie:', e?.message || e);
      }
    }
  }

  // Ruft eine Postgres-Funktion über die normale Supabase-REST-Schnittstelle auf (kein
  // zusätzliches supabase-js nötig, passt zum bestehenden Stil des restlichen PC-Managers,
  // der überall mit einfachem fetch() arbeitet statt mit einer zusätzlichen Bibliothek).
  function sitzungSpeichern(neu) {
    session = neu;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(session)); } catch (e) { /* Speicher evtl. voll */ }
  }

  // KC-PCM-AUTO-ANMELDUNG (03.12.2026, Weihnachtsmarkt: Strom geht abends per Zeituhr weg, morgens startet alles
  // von selbst): Am Stand-PC kann der Manager-Dienst die Anmeldung selbst übernehmen. Die Zugangsdaten liegen nur
  // im Datenordner dieses PCs (markt-kasse-suite/backend-source/supabase-zugang.js) – nie im Browser, nie auf GitHub.
  // Zu Hause (ohne Manager-Dienst) antwortet die Stelle nicht – dann bleibt alles wie bisher.
  async function standLokal(pfad, methode = 'GET', daten) {
    const a = await fetch(`/kc-kassen-start/${pfad}`, { method: methode, cache: 'no-store',
      headers: methode === 'POST' ? { 'Content-Type': 'application/json', 'X-KC-Aktion': '1' } : {}, body: methode === 'POST' ? JSON.stringify(daten || {}) : undefined });
    return { ok: a.ok, status: a.status, daten: await a.json().catch(() => ({})) };
  }
  let autoGesperrt = false;  // Supabase hat die gespeicherten Daten abgelehnt -> nicht immer wieder versuchen
  let autoStatus = null;     // { eingerichtet, email, letzteAnmeldung } vom Manager-Dienst
  let autoLaeuft = null;
  async function automatischAnmelden() {
    if (autoGesperrt) return false;
    if (autoLaeuft) return autoLaeuft;
    autoLaeuft = (async () => {
      try {
        const a = await standLokal('supabase-auto-anmelden', 'POST', {});
        if (a.daten?.status) autoStatus = a.daten.status;
        if (a.ok && a.daten?.sitzung?.access_token) { sitzungSpeichern(a.daten.sitzung); return true; }
        if (a.status === 401) autoGesperrt = true;
        return false;
      } catch (e) { return false; } finally { autoLaeuft = null; }
    })();
    return autoLaeuft;
  }
  async function autoStatusLaden() {
    try { const a = await standLokal('supabase-zugang-status'); autoStatus = a.ok ? a.daten : null; } catch (e) { autoStatus = null; }
    return autoStatus;
  }

  // Nur EINE Erneuerung gleichzeitig: Supabase gibt bei jeder Erneuerung einen neuen Schlüssel aus und beendet die
  // Sitzung, wenn derselbe alte Schlüssel zweimal benutzt wird (mehrere Abfragen liefen sonst parallel los).
  let erneuerungLaeuft = null;
  // KC-PCM-ERNEUERUNG-EINMAL (r195): Kommt die Meldung „abgelaufen“ zu einer Abfrage erst an, wenn schon ein neuer Schlüssel da ist, wird nicht
  // noch einmal erneuert – der neue Versuch nimmt den neuen Schlüssel. "benutzt" ist der Schlüssel, mit dem die Abfrage lief.
  async function tokenErneuern(benutzt) {
    if (erneuerungLaeuft) return erneuerungLaeuft;
    if (benutzt && session?.access_token && session.access_token !== benutzt) return;
    erneuerungLaeuft = (async () => {
      try {
        if (!session?.refresh_token) throw new Error('kein_refresh_token');
        const antwort = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
          body: JSON.stringify({ refresh_token: session.refresh_token }),
        });
        const daten = await antwort.json().catch(() => ({}));
        if (!antwort.ok) throw new Error(daten?.error_description || daten?.msg || 'Erneuerung fehlgeschlagen');
        sitzungSpeichern(daten);
      } catch (e) {
        // Sitzung nicht mehr zu retten (z. B. Strom weg mitten in der Erneuerung) -> am Stand-PC neu anmelden lassen.
        if (await automatischAnmelden()) return;
        throw e;
      } finally { erneuerungLaeuft = null; }
    })();
    return erneuerungLaeuft;
  }

  async function rufeFunktionAuf(name, argumente) {
    let benutzt = null;
    const versuch = async () => {
      benutzt = accessToken();
      const kopf = { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY };
      kopf.Authorization = 'Bearer ' + (accessToken() || SUPABASE_ANON_KEY);
      const antwort = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
        method: 'POST', headers: kopf, body: JSON.stringify(argumente),
      });
      const daten = await antwort.json().catch(() => null);
      if (!antwort.ok) { const fehler = new Error(daten?.message || `Fehler ${antwort.status}`); fehler.istAbgelaufen = /jwt expired|invalid jwt/i.test(daten?.message || ''); throw fehler; }
      void meldeEchtenDatenfluss('rpc', JSON.stringify(argumente), JSON.stringify(daten));
      return daten;
    };
    try {
      return await versuch();
    } catch (e) {
      // Zugangs-Token abgelaufen (normal nach einer Weile) - einmal automatisch erneuern und
      // erneut versuchen, statt die Person zur erneuten Anmeldung zu zwingen.
      if (e.istAbgelaufen && session?.refresh_token) {
        await tokenErneuern(benutzt);
        return await versuch();
      }
      throw e;
    }
  }
  // 10.09.2026 (KC System Check: "kicc-program-heartbeat" - Funktion mit Bindestrichen im
  // Namen, nicht mit Unterstrichen wie alle bisherigen hier (kc_manager_..., kc_dp_...): das
  // ist keine gewoehnliche Postgres-Funktion (/rest/v1/rpc/...) wie oben, sondern eine
  // Supabase EDGE FUNCTION - die liegt unter einem anderen Pfad (/functions/v1/...). Eigene,
  // kleine Variante von rufeFunktionAuf() mit demselben Wiederholungs-bei-abgelaufenem-Token-
  // Verhalten, nur mit dem richtigen Pfad fuer Edge Functions.
  async function rufeEdgeFunktionAuf(name, argumente) {
    let benutzt = null;
    const versuch = async () => {
      benutzt = accessToken();
      const kopf = { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY };
      kopf.Authorization = 'Bearer ' + (accessToken() || SUPABASE_ANON_KEY);
      const antwort = await fetch(`${SUPABASE_URL}/functions/v1/${name}`, {
        method: 'POST', headers: kopf, body: JSON.stringify(argumente),
      });
      const daten = await antwort.json().catch(() => null);
      if (!antwort.ok) { const fehler = new Error(daten?.message || daten?.error || `Fehler ${antwort.status}`); fehler.istAbgelaufen = /jwt expired|invalid jwt/i.test(daten?.message || daten?.error || ''); throw fehler; }
      return daten;
    };
    try {
      return await versuch();
    } catch (e) {
      if (e.istAbgelaufen && session?.refresh_token) {
        await tokenErneuern(benutzt);
        return await versuch();
      }
      throw e;
    }
  }

  // 10.09.2026 (Betreiber: "Supabase Studio ist zu kompliziert und englisch, mein Freund hat
  // mir MariaDB gezeigt, das sah aufgeraeumt aus" -> "eine einfache, deutsche Tabellen-
  // Ansicht bauen, mit allen Tabellen zur Auswahl, ansehen/bearbeiten/loeschen"): dritte
  // kleine Variante, diesmal fuer die normalen Tabellen selbst (nicht Funktionen) - Supabase
  // legt fuer JEDE Tabelle automatisch einen eigenen REST-Weg unter /rest/v1/<Tabellenname>
  // an (GET zum Lesen, PATCH zum Aendern, DELETE zum Loeschen, POST zum Anlegen). "pfad" ist
  // z.B. "received_events?select=*&limit=50" oder "received_events?event_id=eq.123" - alles
  // nach dem Tabellennamen wird 1:1 an Supabase weitergereicht.
  async function rufeTabelleAuf(pfad, methode = 'GET', body = null) {
    let benutzt = null;
    const versuch = async () => {
      benutzt = accessToken();
      const kopf = { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Prefer: 'return=representation' };
      kopf.Authorization = 'Bearer ' + (accessToken() || SUPABASE_ANON_KEY);
      const antwort = await fetch(`${SUPABASE_URL}/rest/v1/${pfad}`, {
        method: methode, headers: kopf, body: body != null ? JSON.stringify(body) : undefined,
      });
      const text = await antwort.text();
      const daten = text ? JSON.parse(text) : null;
      if (!antwort.ok) { const fehler = new Error(daten?.message || `Fehler ${antwort.status}`); fehler.istAbgelaufen = /jwt expired|invalid jwt/i.test(daten?.message || ''); throw fehler; }
      return daten;
    };
    try {
      return await versuch();
    } catch (e) {
      if (e.istAbgelaufen && session?.refresh_token) {
        await tokenErneuern(benutzt);
        return await versuch();
      }
      throw e;
    }
  }
  // 10.09.2026: die eingebaute Uebersicht, welche Tabellen ueberhaupt zugaenglich sind
  // (Supabase liefert das automatisch mit, abhaengig von den Rechten der angemeldeten Person -
  // man sieht also von vornherein nur, was man auch wirklich nutzen darf).
  // 11.09.2026 ECHTER FUND (Betreiber: "Fehler 401" beim Laden der Tabellenliste): anders als
  // die drei Funktionen oben hatte diese hier KEINE automatische Token-Erneuerung bei
  // abgelaufenem Zugangs-Token - nach einer Weile (Token laeuft nach einer Stunde ab) schlug
  // das Laden der Liste fehl, obwohl die Anmeldung selbst noch gueltig war (der
  // Erneuerungs-Schluessel haelt viel laenger). Jetzt nach demselben Muster wie
  // rufeTabelleAuf() direkt darunter behoben.
  // KC-PCM-DB-TABELLENLISTE (15.12.2026, Fund Hansi: „Tabellenliste konnte nicht geladen werden: Secret API key required“): Supabase gibt die
  // Übersicht /rest/v1/ mit dem öffentlichen Schlüssel nicht mehr heraus. Jetzt zuerst die Datenbank-Funktion kc_pcm_tabellen() – sie nennt nur die
  // Tabellen, die die eigene Anmeldung ohnehin sehen darf (kein geheimer Schlüssel). Der alte Weg bleibt als Rückfall.
  async function listeTabellen() {
    try {
      const liste = await rufeFunktionAuf('kc_pcm_tabellen', {});
      if (Array.isArray(liste)) return liste.map((z) => (typeof z === 'string' ? z : z?.tabelle || z?.kc_pcm_tabellen)).filter(Boolean).sort((a, b) => a.localeCompare(b, 'de'));
    } catch (e) { /* Funktion (noch) nicht da: alter Weg */ }
    let benutzt = null;
    const versuch = async () => {
      benutzt = accessToken();
      const kopf = { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + (accessToken() || SUPABASE_ANON_KEY) };
      const antwort = await fetch(`${SUPABASE_URL}/rest/v1/`, { headers: kopf });
      if (!antwort.ok) {
        const daten = await antwort.json().catch(() => null);
        const fehler = new Error(daten?.message || `Fehler ${antwort.status}`);
        fehler.istAbgelaufen = antwort.status === 401 || /jwt expired|invalid jwt/i.test(daten?.message || '');
        throw fehler;
      }
      const spec = await antwort.json();
      return Object.keys(spec.paths || {})
        .filter((p) => p.startsWith('/') && !p.startsWith('/rpc/') && p !== '/')
        .map((p) => p.slice(1))
        .sort((a, b) => a.localeCompare(b, 'de'));
    };
    try {
      return await versuch();
    } catch (e) {
      if (e.istAbgelaufen && session?.refresh_token) {
        await tokenErneuern(benutzt);
        return await versuch();
      }
      throw e;
    }
  }

  async function anmelden(email, passwort) {
    const antwort = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
      body: JSON.stringify({ email, password: passwort }),
    });
    const daten = await antwort.json();
    if (!antwort.ok) throw new Error(daten?.error_description || daten?.msg || 'Anmeldung fehlgeschlagen');
    sitzungSpeichern(daten);
    return daten;
  }

  // „Auf diesem PC angemeldet bleiben“: der Manager-Dienst prüft die Daten erst bei Supabase und speichert sie nur
  // bei Erfolg (im Datenordner des PCs). Gibt false zurück, wenn hier kein Manager-Dienst läuft (z. B. zu Hause).
  async function anmeldenUndMerken(email, passwort) {
    let a;
    try { a = await standLokal('supabase-zugang-einrichten', 'POST', { email, passwort, url: SUPABASE_URL, publishableKey: SUPABASE_ANON_KEY }); }
    catch (e) { return false; }
    if (a.status === 503 || a.status === 404 || a.status === 504) return false;
    if (!a.ok) throw new Error(a.daten?.fehler || `Fehler ${a.status}`);
    autoStatus = a.daten.status || null; autoGesperrt = false;
    sitzungSpeichern(a.daten.sitzung);
    return true;
  }

  async function abmelden() {
    session = null;
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignorieren */ }
    // r172: Mitgliederdaten samt verschlüsselter Kopie auf diesem PC löschen.
    try { await global.KCMitgliederdaten?.vergessen?.(); } catch (e) { /* Abmelden geht vor */ }
    // Wer sich abmeldet, will nicht sofort wieder automatisch angemeldet werden.
    try { if (autoStatus?.eingerichtet) { const a = await standLokal('supabase-zugang-entfernen', 'POST', {}); if (a.ok) autoStatus = a.daten; } } catch (e) { /* zu Hause */ }
    letzterVerbindungsStatus = 'kein-login';
    aktualisiereStatusLed();
  }

  // --- LED-Gruppe in der Kopfzeile, im selben .header-meta-Bereich wie die Kassen-LEDs ---
  function ledGruppeContainer() {
    let el = document.getElementById('kcSupabaseLedGroup');
    if (!el) {
      const meta = document.querySelector('.header-meta');
      if (!meta) return null;
      el = document.createElement('div');
      el.id = 'kcSupabaseLedGroup';
      el.className = 'kc-live-led-group';
      el.style.cursor = 'pointer';
      el.setAttribute('aria-live', 'polite');
      el.innerHTML = '<span class="kc-live-led-group-label">Supabase</span><span class="kc-live-led-pair"><span class="kc-live-led kc-live-led-status" id="kcSupabaseStatusLed"></span><span class="kc-live-led kc-live-led-activity" id="kcSupabaseActivityLed"></span></span>';
      el.addEventListener('click', zeigeSupabaseInfo);
      meta.appendChild(el);
    }
    return el;
  }

  function aktualisiereStatusLed() {
    const led = document.getElementById('kcSupabaseStatusLed');
    if (!led) return;
    led.classList.remove('kc-live-gruen', 'kc-live-gelb', 'kc-live-rot');
    if (letzterVerbindungsStatus === 'ok') { led.classList.add('kc-live-gruen'); led.title = 'Verbunden und angemeldet'; }
    else if (letzterVerbindungsStatus === 'kein-login') { led.classList.add('kc-live-gelb'); led.title = 'Erreichbar, aber nicht angemeldet'; }
    else if (letzterVerbindungsStatus === 'nicht-erreichbar') { led.classList.add('kc-live-rot'); led.title = 'Nicht erreichbar'; }
    else { led.title = 'Verbindung noch nicht geprüft'; }
  }

  function blitzeAktivitaetsLed() {
    const led = document.getElementById('kcSupabaseActivityLed');
    if (!led) return;
    led.classList.remove('kc-live-aktiv'); void led.offsetWidth; led.classList.add('kc-live-aktiv');
  }

  // Leiser Verbindungscheck im Hintergrund - ruft die einfache connection_probe-Funktion auf,
  // schreibt/löscht nichts, dient nur der Ampel.
  async function pruefeVerbindungLeise() {
    // Morgens ist der 4G-Router evtl. noch nicht online: ohne Sitzung bei jeder Probe erneut automatisch anmelden.
    if (!accessToken()) await automatischAnmelden();
    if (!accessToken()) { letzterVerbindungsStatus = 'kein-login'; aktualisiereStatusLed(); return; }
    // Abgelaufene Sitzung (PC war über Nacht aus) gleich erneuern statt erst einen Fehler abzuwarten.
    if (session?.expires_at && session.expires_at * 1000 < Date.now() + 60000) { try { await tokenErneuern(); } catch (e) { /* Probe meldet es */ } }
    try {
      await rufeFunktionAuf('kc_manager_connection_probe', { p_org_id: ORG_ID, p_project_id: PROJECT_ID });
      letzterVerbindungsStatus = 'ok';
      blitzeAktivitaetsLed();
    } catch (e) {
      letzterVerbindungsStatus = 'nicht-erreichbar';
    }
    aktualisiereStatusLed();
  }

  // --- Info-Fenster, im selben Stil wie zeigeKasseninfo() ---
  function escLabel(s) { return String(s).replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c])); }
  const zeile = (label, wert) => `<div style="display:flex;justify-content:space-between;gap:16px;padding:5px 0;border-bottom:1px solid #eee;"><span style="color:#666;">${label}</span><span style="font-weight:700;text-align:right;">${wert}</span></div>`;

  // Rundinstrument im selben Stil wie die bereits bewährte Verkehrsanzeige im Live-Monitor -
  // zeigt eine Millisekunden-Antwortzeit als Nadelausschlag (0-500ms Skala, grün/gelb/rot).
  function zeichneRundinstrument(titel, millisekunden, fehler) {
    const anteil = fehler ? 1 : Math.min(1, millisekunden / 500);
    const winkel = -90 + anteil * 180;
    const farbe = fehler ? '#b91c1c' : millisekunden < 100 ? '#166534' : millisekunden < 300 ? '#b45309' : '#b91c1c';
    return `
      <div style="text-align:center;">
        <svg viewBox="0 0 140 84" width="140" height="84">
          <path d="M 14 70 A 56 56 0 0 1 126 70" fill="none" stroke="#e2e8f0" stroke-width="10" stroke-linecap="round"/>
          <path d="M 14 70 A 56 56 0 0 1 126 70" fill="none" stroke="${farbe}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${anteil * 175.9} 175.9"/>
          <line x1="70" y1="70" x2="${70 + 44 * Math.sin(winkel * Math.PI / 180)}" y2="${70 - 44 * Math.cos(winkel * Math.PI / 180)}" stroke="#1c2430" stroke-width="2.5" stroke-linecap="round"/>
          <circle cx="70" cy="70" r="4" fill="#1c2430"/>
        </svg>
        <div style="font-size:.82rem;color:#666;">${titel}</div>
        <div style="font-weight:800;color:${farbe};">${fehler ? 'Fehler' : millisekunden + ' ms'}</div>
      </div>`;
  }

  // Echter Schreib-Lese-Löschen-Test des lokalen Speichers (PC-Manager nutzt technisch
  // localStorage, nicht IndexedDB - erfüllt hier aber denselben Zweck: "funktioniert der
  // lokale Gerätespeicher gerade normal schnell").
  function testeLokalenSpeicher() {
    const start = performance.now();
    try {
      const schluessel = '__kc_speichertest__';
      localStorage.setItem(schluessel, 'x'.repeat(1000));
      const wert = localStorage.getItem(schluessel);
      localStorage.removeItem(schluessel);
      if (wert?.length !== 1000) throw new Error('unerwarteter Wert');
      return { fehler: false, ms: Math.max(1, Math.round(performance.now() - start)) };
    } catch (e) { return { fehler: true, ms: 0 }; }
  }

  function zeigeSupabaseInfo() {
    const alter = document.getElementById('kcSupabaseInfoOverlay');
    if (alter) alter.remove();
    const overlay = document.createElement('dialog');
    overlay.id = 'kcSupabaseInfoOverlay';
    overlay.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;max-width:none;max-height:none;margin:0;padding:0;border:0;background:rgba(7,17,31,.6);align-items:center;justify-content:center;';
    const box = document.createElement('div');
    box.style.cssText = 'background:#fff;border-radius:12px;padding:22px 26px;min-width:340px;max-width:90vw;box-shadow:0 10px 40px rgba(0,0,0,.3);';
    box.innerHTML = `
      <div style="font-size:1.2rem;font-weight:900;margin-bottom:12px;">Supabase-Anbindung</div>
      ${zeile('Projekt', escLabel(SUPABASE_URL.replace('https://', '').replace('.supabase.co', '')))}
      ${zeile('Bereich', 'KC PC-Manager (kc_manager_*)')}
      ${zeile('Angemeldet als', session?.user?.email ? escLabel(session.user.email) : '<span style="color:#b91c1c;">Nicht angemeldet</span>')}
      <div id="kcSupabaseLoginBereich" style="margin-top:10px;"></div>
      <div style="margin-top:14px;padding-top:10px;border-top:2px solid #eee;">
        <button type="button" id="kcSupabaseTestBtn" style="width:100%;padding:10px;font-weight:900;border-radius:8px;border:none;background:#1677b8;color:#fff;">Verbindung jetzt testen</button>
        <div id="kcSupabaseTestErgebnis" style="margin-top:10px;font-size:.95rem;"></div>
        <div id="kcSupabaseGaugeRow" style="display:flex;gap:14px;justify-content:center;margin-top:14px;"></div>
      </div>
      <button type="button" id="kcSupabaseInfoClose" style="margin-top:14px;width:100%;padding:10px;font-weight:900;border-radius:8px;border:none;background:#166534;color:#fff;">Schließen</button>
    `;
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    overlay.showModal();
    overlay.style.display = 'flex';
    const schliessen = () => { if (overlay.open) overlay.close(); overlay.remove(); };
    document.getElementById('kcSupabaseInfoClose').addEventListener('click', schliessen);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) schliessen(); });
    overlay.addEventListener('cancel', (e) => { e.preventDefault(); schliessen(); });

    const loginBereich = document.getElementById('kcSupabaseLoginBereich');
    if (!session?.user) {
      loginBereich.innerHTML = `
        <label style="display:block;margin-bottom:6px;">E-Mail<input type="email" id="kcSupabaseEmail" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:6px;"></label>
        <label style="display:block;margin-bottom:6px;">Passwort<input type="password" id="kcSupabasePasswort" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:6px;"></label>
        <label style="display:flex;gap:8px;align-items:flex-start;margin:4px 0 8px;font-size:.92rem;"><input type="checkbox" id="kcSupabaseMerken" checked style="margin-top:3px;"><span><strong>Auf diesem PC angemeldet bleiben</strong><br><span style="color:#666;">Am Kassen-PC meldet sich der PC-Manager dann nach jedem Einschalten selbst an. Die Zugangsdaten bleiben nur auf diesem PC (nicht im Browser, nicht auf GitHub).</span></span></label>
        <button type="button" id="kcSupabaseLoginBtn" style="width:100%;padding:8px;font-weight:700;border-radius:6px;border:1px solid #1677b8;background:#fff;color:#1677b8;">Anmelden</button>
        <div id="kcSupabaseLoginFehler" style="color:#b91c1c;margin-top:6px;font-size:.9rem;"></div>
      `;
      document.getElementById('kcSupabaseLoginBtn').addEventListener('click', async () => {
        const email = document.getElementById('kcSupabaseEmail').value.trim();
        const passwort = document.getElementById('kcSupabasePasswort').value;
        const merken = document.getElementById('kcSupabaseMerken').checked;
        const fehlerFeld = document.getElementById('kcSupabaseLoginFehler');
        fehlerFeld.textContent = 'Wird angemeldet …';
        try {
          const gemerkt = merken ? await anmeldenUndMerken(email, passwort) : false;
          if (!gemerkt) await anmelden(email, passwort);
          letzterVerbindungsStatus = 'unbekannt'; pruefeVerbindungLeise();
          if (merken && !gemerkt) global.KCManagerMessages?.info?.('Angemeldet. Automatisches Anmelden nach dem Einschalten geht nur am Kassen-PC (schwarzes Fenster läuft) – hier bleibt die Sitzung im Browser gespeichert.');
          zeigeSupabaseInfo();
        }
        catch (e) { fehlerFeld.textContent = e.message; }
      });
    } else {
      const auto = autoStatus?.eingerichtet
        ? `<div style="margin-bottom:8px;padding:8px;border-radius:6px;background:#ecfdf3;color:#166534;font-size:.92rem;">✓ Automatische Anmeldung an diesem PC eingerichtet${autoStatus.email ? ` (${escLabel(autoStatus.email)})` : ''} – nach dem Einschalten ist kein Eintippen nötig.</div>`
        : '';
      loginBereich.innerHTML = auto + '<button type="button" id="kcSupabaseLogoutBtn" style="width:100%;padding:8px;font-weight:700;border-radius:6px;border:1px solid #b91c1c;background:#fff;color:#b91c1c;">Abmelden</button>';
      document.getElementById('kcSupabaseLogoutBtn').addEventListener('click', async () => {
        if (autoStatus?.eingerichtet && !confirm('Abmelden?\n\nDie automatische Anmeldung an diesem PC wird dabei ebenfalls gelöscht. Danach muss die Anmeldung wieder von Hand erfolgen.')) return;
        await abmelden(); zeigeSupabaseInfo();
      });
    }

    document.getElementById('kcSupabaseTestBtn').addEventListener('click', async () => {
      const ergebnisFeld = document.getElementById('kcSupabaseTestErgebnis');
      const gaugeZiel = document.getElementById('kcSupabaseGaugeRow');
      ergebnisFeld.textContent = 'Prüfe Verbindung …';
      const speicherErgebnis = testeLokalenSpeicher();
      if (!accessToken()) {
        ergebnisFeld.innerHTML = '<span style="color:#b91c1c;">Bitte zuerst anmelden.</span>';
        gaugeZiel.innerHTML = zeichneRundinstrument('Supabase', 0, true) + zeichneRundinstrument('Lokaler Speicher', speicherErgebnis.ms, speicherErgebnis.fehler);
        return;
      }
      try {
        const nonce = 'test-' + Date.now() + '-' + Math.random().toString(36).slice(2);
        const ergebnis = await rufeFunktionAuf('kc_manager_diagnostic_roundtrip', { p_org_id: ORG_ID, p_project_id: PROJECT_ID, p_nonce: nonce });
        const zeile = Array.isArray(ergebnis) ? ergebnis[0] : ergebnis;
        if (zeile?.ok) {
          ergebnisFeld.innerHTML = `<span style="color:#166534;">✓ ${escLabel(zeile.message)} (${zeile.latency_ms} ms)</span>`;
          letzterVerbindungsStatus = 'ok'; blitzeAktivitaetsLed(); aktualisiereStatusLed();
          gaugeZiel.innerHTML = zeichneRundinstrument('Supabase', Math.round(zeile.latency_ms), false) + zeichneRundinstrument('Lokaler Speicher', speicherErgebnis.ms, speicherErgebnis.fehler);
        } else {
          ergebnisFeld.innerHTML = `<span style="color:#b91c1c;">✗ ${escLabel(zeile?.message || 'Unerwartetes Ergebnis')}</span>`;
          gaugeZiel.innerHTML = zeichneRundinstrument('Supabase', 0, true) + zeichneRundinstrument('Lokaler Speicher', speicherErgebnis.ms, speicherErgebnis.fehler);
        }
      } catch (e) {
        ergebnisFeld.innerHTML = `<span style="color:#b91c1c;">✗ ${escLabel(e.message)}</span>`;
        letzterVerbindungsStatus = 'nicht-erreichbar'; aktualisiereStatusLed();
        gaugeZiel.innerHTML = zeichneRundinstrument('Supabase', 0, true) + zeichneRundinstrument('Lokaler Speicher', speicherErgebnis.ms, speicherErgebnis.fehler);
      }
    });
  }

  function init() {
    if (!ledGruppeContainer()) { setTimeout(init, 500); return; }
    aktualisiereStatusLed();
    autoStatusLaden().finally(() => pruefeVerbindungLeise());
    // 14.10.2026: im Hintergrund nur noch jede 2. Minute prüfen (vorher immer alle 30 s)
    let letzteProbe = Date.now();
    // KC-KASSE-SPARSAM (18.11.2026): steht die direkte Leitung (shared/kc-direkte-leitung.js), ist Supabase
    // nachweislich erreichbar - dann nur alle 10 Minuten eine Probe (Anmeldung noch gültig?), sonst wie bisher.
    setInterval(() => {
      const seit = Date.now() - letzteProbe;
      if (document.hidden && seit < 120000) return;
      if (letzterVerbindungsStatus === 'ok' && accessToken() && global.KCDirekteLeitungManager?.steht?.() && seit < 600000) return;
      letzteProbe = Date.now(); pruefeVerbindungLeise();
    }, 30000);
  }

  global.KCSupabase = { rufeFunktionAuf, rufeEdgeFunktionAuf, rufeTabelleAuf, listeTabellen, istAngemeldet: () => !!accessToken(), holeZugriffsToken: () => accessToken(),
    automatischAnmelden, autoAnmeldungStatus: () => autoStatus,
    // KS-04: öffentliche Projektangaben (kein Geheimnis) - für die Stand-Anmeldung des Mini-PCs
    konfig: { url: SUPABASE_URL, publishableKey: SUPABASE_ANON_KEY } };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
