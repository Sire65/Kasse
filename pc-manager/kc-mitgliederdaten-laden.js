// KC-PCM-MITGLIEDERDATEN 1.0.0 (r172, 23.12.2026): Namen, Anschriften und Telefonnummern für Ausweisdruck und
// Mitglieder-Nachrichten. In dieser Datei stehen keine Personen.
//
//   - Quelle ist die Mitgliederverwaltung in Supabase (kc_core_people + kc_core_club_memberships). Lesen darf nur, wem
//     die Zugriffsregeln der Datenbank das erlauben.
//   - Geladen wird erst, wenn jemand die Ausweise oder die Empfängerliste öffnet, nicht beim Programmstart.
//   - Für den Druck ohne Internet liegt eine verschlüsselte Kopie in diesem Browser (IndexedDB, AES-256-GCM). Der
//     Schlüssel ist nicht auslesbar. Wer an diesem PC angemeldet ist, sieht die Daten trotzdem: Die Kopie schützt vor
//     dem Abgreifen der Datei, nicht vor jemandem, der am offenen PC-Manager sitzt.
//   - Die Kopie gilt nur für das Konto, das sie geladen hat, höchstens 30 Tage, und ist nach dem Abmelden weg.
//
// Die Schulung lädt diese Datei nicht: Dort haben echte Anschriften nichts zu suchen.
(function (global) {
  'use strict';
  const ORG = 'KC_WERNE', DB = 'kc_mitgliederdaten_v1', FRISCH_MS = 10 * 60000, HALTBAR_MS = 30 * 864e5, WARTE_MS = 15000;
  const STATUS = { active: 'Aktiv', passive: 'Passiv', honorary: 'Ehrenmitglied', paused: 'Ruhend' };
  // quelle: 'offen' (noch nicht geladen) | 'supabase' | 'speicher' (Kopie, ohne Internet) | 'keine' (grund sagt, warum)
  let stand = { quelle: 'offen', um: 0, grund: '' }, konto = '', versuchUm = 0, laeuft = null, runde = 0;
  global.KCMitgliedsdaten = {};

  function kontoId() {
    try {
      const t = global.KCSupabase?.holeZugriffsToken?.(); if (!t) return '';
      return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub || '';
    } catch (e) { return ''; }
  }
  function setze(daten, neu) {
    global.KCMitgliedsdaten = daten; stand = neu;
    global.dispatchEvent(new CustomEvent('kc-mitgliederdaten', { detail: { ...stand } }));
  }

  // ---------- verschlüsselte Kopie auf diesem PC ----------
  const kopieMoeglich = () => !!(global.indexedDB && global.crypto?.subtle);
  function mitDb(modus, tu) {
    return new Promise((ok, nein) => {
      const auf = global.indexedDB.open(DB, 1);
      auf.onupgradeneeded = () => auf.result.createObjectStore('ablage');
      auf.onerror = () => nein(auf.error);
      auf.onsuccess = () => {
        const db = auf.result, tx = db.transaction('ablage', modus), anfrage = tu(tx.objectStore('ablage'));
        tx.oncomplete = () => { db.close(); ok(anfrage?.result); };
        tx.onerror = tx.onabort = () => { db.close(); nein(tx.error); };
      };
    });
  }
  const zusatz = (id) => new TextEncoder().encode('kc-mitgliederdaten:' + ORG + ':' + id);
  async function kopieSchreiben(id, daten, um, meineRunde) {
    if (!kopieMoeglich()) return;
    const key = await global.crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    const iv = global.crypto.getRandomValues(new Uint8Array(12));
    const inhalt = await global.crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: zusatz(id) }, key, new TextEncoder().encode(JSON.stringify(daten)));
    if (meineRunde !== runde) return;   // inzwischen abgemeldet
    await mitDb('readwrite', (s) => s.put({ key, iv, inhalt, um }, 'kopie'));
  }
  async function kopieLesen(id) {
    if (!kopieMoeglich()) return null;
    try {
      const k = await mitDb('readonly', (s) => s.get('kopie'));
      if (!k) return null;
      if (!(Date.now() - k.um < HALTBAR_MS)) { await kopieLoeschen(); return null; }
      const klar = await global.crypto.subtle.decrypt({ name: 'AES-GCM', iv: k.iv, additionalData: zusatz(id) }, k.key, k.inhalt);
      return { daten: JSON.parse(new TextDecoder().decode(klar)), um: k.um };
    } catch (e) { return null; }   // anderes Konto oder beschädigt: wie nicht vorhanden
  }
  async function kopieLoeschen() { if (global.indexedDB) try { await mitDb('readwrite', (s) => s.clear()); } catch (e) { /* nichts da */ } }

  // ---------- Laden ----------
  const text = (v) => String(v ?? '').trim();
  function zusammen(mitglieder, personen) {
    const p = new Map(personen.map((x) => [x.person_id, x])), aus = {};
    for (const m of mitglieder) {
      const nr = text(m.member_number), x = p.get(m.person_id);
      if (!nr || !x) continue;
      aus[nr] = { name: text(x.display_name) || [text(x.given_name), text(x.family_name)].filter(Boolean).join(' '),
        strasse: text(x.street), plz: text(x.postal_code), ort: text(x.city), telefon: text(x.phone),
        status: STATUS[m.membership_status] || text(m.membership_status),
        funktion: text(m.board_function) || text(m.club_function) || (m.membership_type === 'guest' ? 'Gast' : 'Mitglied') };
    }
    return aus;
  }
  async function ausSupabase() {
    const org = 'org_id=eq.' + encodeURIComponent(ORG), S = global.KCSupabase;
    let uhr;
    const zuLang = new Promise((_, nein) => { uhr = setTimeout(() => nein(new TypeError('Zeitüberschreitung')), WARTE_MS); });
    const holen = (async () => {
      // nacheinander: Die erste Abfrage erneuert bei Bedarf die Anmeldung, die zweite nutzt sie schon.
      const m = await S.rufeTabelleAuf('kc_core_club_memberships?select=person_id,member_number,membership_status,membership_type,club_function,board_function&membership_status=neq.former&' + org);
      const p = await S.rufeTabelleAuf('kc_core_people?select=person_id,display_name,given_name,family_name,street,postal_code,city,phone&' + org);
      if (!Array.isArray(m) || !Array.isArray(p)) throw new Error('Antwort nicht lesbar');
      return zusammen(m, p);
    })();
    try { return await Promise.race([holen, zuLang]); } finally { clearTimeout(uhr); }
  }
  // Kein Netz, Zeitüberschreitung, Störseite statt JSON oder Fehler 5xx: Die Kopie darf einspringen. Eine Ablehnung nicht.
  const istStoerung = (e) => e instanceof TypeError || e instanceof SyntaxError || /^Fehler 5\d\d$/.test(e?.message || '');

  async function laden(neu = false) {
    const id = kontoId();
    if (!id) {
      if (stand.quelle !== 'keine' || stand.grund !== 'anmeldung') { konto = ''; setze({}, { quelle: 'keine', um: 0, grund: 'anmeldung' }); }
      return stand;
    }
    if (laeuft) return laeuft;
    if (!neu && id === konto && Date.now() - versuchUm < FRISCH_MS) return stand;
    const meine = ++runde;
    laeuft = (async () => {
      let ergebnis;
      try {
        const daten = await ausSupabase();
        ergebnis = Object.keys(daten).length ? [daten, { quelle: 'supabase', um: Date.now(), grund: '' }] : [{}, { quelle: 'keine', um: 0, grund: 'rechte' }];
      } catch (e) {
        const k = istStoerung(e) ? await kopieLesen(id) : null;
        ergebnis = k ? [k.daten, { quelle: 'speicher', um: k.um, grund: '' }] : [{}, { quelle: 'keine', um: 0, grund: istStoerung(e) ? 'netz' : 'abgelehnt' }];
      }
      if (meine !== runde || kontoId() !== id) return stand;   // während des Ladens abgemeldet oder Konto gewechselt
      konto = id; versuchUm = Date.now();
      setze(...ergebnis);
      if (stand.quelle === 'supabase') await kopieSchreiben(id, ergebnis[0], stand.um, meine).catch(() => {});
      else if (stand.grund === 'rechte') await kopieLoeschen();
      return stand;
    })();
    try { return await laeuft; } finally { laeuft = null; }
  }
  // Beim Abmelden: Speicher und Kopie leeren.
  async function vergessen() {
    runde++; konto = ''; versuchUm = 0;
    setze({}, { quelle: 'keine', um: 0, grund: 'anmeldung' });
    await kopieLoeschen();
  }

  const zeit = (um) => new Date(um).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const GRUND = {
    anmeldung: 'Namen und Anschriften fehlen: Bitte oben in der Kopfzeile auf „Supabase“ tippen und anmelden.',
    rechte: 'Namen und Anschriften fehlen: Dieses Konto darf die Mitgliederverwaltung nicht lesen.',
    abgelehnt: 'Namen und Anschriften fehlen: Supabase hat die Abfrage abgelehnt. Bitte neu anmelden.',
    netz: 'Namen und Anschriften fehlen: keine Verbindung, und auf diesem PC liegt keine Kopie.',
  };
  function meldung() {
    if (stand.quelle === 'supabase') return { art: 'ok', text: `Namen und Anschriften aus der Mitgliederverwaltung, geladen am ${zeit(stand.um)}.` };
    if (stand.quelle === 'speicher') return { art: 'warnung', text: `Ohne Verbindung: Angaben vom ${zeit(stand.um)} (verschlüsselte Kopie auf diesem PC). Änderungen seitdem fehlen.` };
    if (stand.quelle === 'keine') return { art: 'fehler', text: GRUND[stand.grund] || GRUND.netz };
    return { art: 'warnung', text: 'Namen und Anschriften sind noch nicht geladen.' };
  }
  global.KCMitgliederdaten = { laden, vergessen, meldung, stand: () => ({ ...stand }), bereit: () => (stand.quelle === 'supabase' || stand.quelle === 'speicher') && !!konto && kontoId() === konto };
})(window);
