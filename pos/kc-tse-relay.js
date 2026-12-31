/* KC TSE-Relay (Entwicklung / experimentell) - Kassenseite.                       27.09.2026
 *
 * ANLASS: Elektronische Kassen brauchen eine TSE (§ 146a AO, gilt seit 2020; bis r169 stand hier faelschlich
 * "ab 2028" - 2028 beginnt nur die neue Pflicht, ueberhaupt elektronisch zu kassieren). Die TSE
 * (Swissbit-USB-Stick) steckt an einem Windows-Mini-PC am Stand; dort laeuft ein eigener Dienst
 * (NICHT Teil dieses Repos), der im WLAN Signieranfragen annimmt. Diese Datei ist NUR die
 * Kassenseite.
 *
 * WICHTIGSTE REGEL (Betreiber, woertlich): "Es darf unsere jetzige Kasse in keiner Weise
 * unbrauchbar machen." Deshalb:
 *   - Solange state.master.tseEntwicklungAktiv nicht === true ist, tut diese Datei NICHTS:
 *     kein Zeitgeber, keine Netzabfrage, kein Element im Kopfbereich.
 *   - Der Verkauf wartet nie auf den Mini-PC. signiereVorgang() startet die Anfrage und kehrt
 *     sofort zurueck; jeder fetch bricht nach 2 Sekunden ab.
 *   - Kein Fehler dieser Datei darf nach aussen durchschlagen (alles in try/catch).
 *
 * WARUM DIE SIGNATUR NICHT AM BON STEHT (mit dem Betreiber abgestimmt): Jeder Bon traegt eine
 * Pruefsumme ueber den GANZEN Datensatz (canonicalTransaction -> recordHash), die Ledger-Pruefung
 * rechnet sie nach. Ein nachtraeglich angehaengtes rec.tse wuerde dort als Manipulation gemeldet.
 * Die TSE-Ergebnisse liegen deshalb in einer eigenen Liste, zugeordnet ueber die transactionId.
 *
 * Speicher (uebersteht Neustart):
 *   IndexedDB kc_tse_v1, Ablage „signaturen“  {id: transactionId, status:"signiert", signatur, ...} - ab 0.5.0 (KC-TSE-SIGNATUREN-IDB, r197).
 *                         Vorher lag die ganze Liste in localStorage (kc_tse_signaturen_v1, rund 5 MB fuer die ganze Kasse) und wurde
 *                         bei jedem Bon komplett neu geschrieben. Sie zieht beim Start einmal um. Gelesen wird aus dem Arbeitsspeicher.
 *                         Ein Vorgang verlaesst kc_tse_offen_v1 erst, wenn seine Signatur wirklich gespeichert ist.
 *   localStorage:
 *   kc_tse_offen_v1       [ {transaktionId, kasseId, vorgangsart, startzeit, endzeit, betragCent, seit, versuche, letzterFehler} ]
 *   kc_tse_relay_token_v1 Passwort (Bearer-Token) fuer den Mini-PC - bewusst NICHT in state.master,
 *                         damit es nicht in Einstellungs-Exporte, Sync oder Backups wandert.
 *
 * Schnittstelle des Mini-PC-Dienstes (fest abgestimmt):
 *   GET  /health                          -> {ok, tseVerfuegbar, warteschlangeLaenge}
 *   POST /signieren (Bearer)              -> 200 {ok:true, signatur, signaturzaehler, transaktionsnummer, tseSeriennummer}
 *                                            optional (0.2.0, fuer den Finanzamt-Export): tseStartzeit, tseEndzeit, vorgangsdaten,
 *                                            tse:{signaturAlgorithmus, zeitformat, vorgangsdatenKodierung, publicKey, zertifikat, zertifikat2}
 *                                            503 {ok:false, grund:"tse_nicht_erreichbar", inWarteschlangeGestellt:true}
 *                                            Anfrage ab 0.3.0 zusaetzlich, wenn bestimmbar: vorgangsdaten (processData, DSFinV-K Anhang I)
 *   GET  /warteschlange (Bearer)          -> {ok:true, offen:[uuid,...]}
 *   POST /warteschlange/verarbeiten (Bearer) -> {ok:true, verarbeitet, weiterhinOffen}
 */
'use strict';
(function (global) {
  const VERSION = '0.6.0';
  const LAGER_SIGNATUREN = 'kc_tse_signaturen_v1'; // bis 0.4.0, wird beim Start uebernommen
  const DB_NAME = 'kc_tse_v1', ABLAGE = 'signaturen';
  const LAGER_MARKE = 'kc_tse_ablage_v1';            // es gibt eine Signaturliste in der IndexedDB (ohne TSE wird keine angelegt)
  const LAGER_OFFEN = 'kc_tse_offen_v1';
  const LAGER_TOKEN = 'kc_tse_relay_token_v1';
  const VORGANGSART = 'Kassenbeleg-V1';
  const TIMEOUT_MS = 2000;
  const TAKT_MS = 30000;
  const MAX_PRO_RUNDE = 20;
  const ABGELEHNT_WARTEN_MS = 3600000; // T1: endgueltig abgelehnte Vorgaenge nur noch stuendlich erneut versuchen

  const NACHFRAGE_MS = 5000;
  let nachfrage = null;
  let takt = null, laeuft = false, letzteRunde = null;

  // state ist in app.js eine globale const (klassisches Skript) - kein window-Eintrag, aber
  // aus anderen klassischen Skripten ueber den gemeinsamen globalen Namensraum erreichbar.
  function master() { try { return (typeof state !== 'undefined' && state && state.master) || null; } catch (e) { return null; } }
  function aktiv() { const m = master(); return !!m && m.tseEntwicklungAktiv === true; }
  function basisAdresse(ersatz) { const m = master(); return String((ersatz != null ? ersatz : m && m.tseRelayAdresse) || '').trim().replace(/\/+$/, ''); }

  // T11 (0.4.0): Passwort und Vorgangsdaten gehen nur verschluesselt ins Internet. http gilt allein im eigenen Netz (Mini-PC am Stand).
  function adresseErlaubt(basis) {
    let u; try { u = new URL(basis); } catch (e) { return false; }
    if (u.protocol === 'https:') return true;
    if (u.protocol !== 'http:') return false;
    const h = u.hostname;
    return h === 'localhost' || h === '[::1]' || !/[.:]/.test(h) || /\.(local|lan|home|internal|box)$/i.test(h) || /^(127|10)\.\d+\.\d+\.\d+$/.test(h) || /^192\.168\.\d+\.\d+$/.test(h) || /^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/.test(h);
  }

  function lesen(schluessel, ersatz) { try { const w = JSON.parse(localStorage.getItem(schluessel) || 'null'); return w == null ? ersatz : w; } catch (e) { return ersatz; } }
  function schreiben(schluessel, wert) { try { localStorage.setItem(schluessel, JSON.stringify(wert)); } catch (e) { console.warn('TSE-Relay: lokale Speicherung fehlgeschlagen', e); } }
  function token() { try { return localStorage.getItem(LAGER_TOKEN) || ''; } catch (e) { return ''; } }
  function setzeToken(wert) { try { const t = String(wert || '').trim(); if (t) localStorage.setItem(LAGER_TOKEN, t); else localStorage.removeItem(LAGER_TOKEN); } catch (e) { /* ohne Speicher kein Token */ } }

  // ---- 0.5.0: Signaturliste in der IndexedDB, Arbeitskopie im Speicher ---------------------------------------------------
  const bestand = new Map();              // id -> Eintrag, status immer "signiert"
  const ungespeichert = new Set();        // ids, die noch in die Datenbank muessen (Speicher voll o. ae.) - naechster Takt versucht es wieder
  let dbVersprechen = null, speicherFehler = '';
  function db() {
    if (dbVersprechen) return dbVersprechen;
    dbVersprechen = new Promise((ok, nein) => {
      const q = indexedDB.open(DB_NAME, 1);
      q.onupgradeneeded = () => { q.result.createObjectStore(ABLAGE, { keyPath: 'id' }); };
      q.onsuccess = () => { const d = q.result; d.onversionchange = () => { d.close(); dbVersprechen = null; }; d.onclose = () => { dbVersprechen = null; }; ok(d); };
      q.onerror = () => nein(q.error); q.onblocked = () => nein(new Error('Speicher ist belegt'));
    });
    dbVersprechen.catch(() => { dbVersprechen = null; });
    return dbVersprechen;
  }
  async function mitAblage(art, arbeit) {
    const d = await db();
    return new Promise((ok, nein) => { const tx = d.transaction(ABLAGE, art), a = arbeit(tx.objectStore(ABLAGE)); tx.oncomplete = () => ok(a && a.result); tx.onabort = () => nein(tx.error || new Error('nicht gespeichert')); });
  }
  // Schreibt alles Vorgemerkte. Erst danach verlassen die Vorgaenge die Nachtrage-Liste.
  let schreibt = Promise.resolve();
  function sichern() {
    schreibt = schreibt.then(async () => {
      const ids = [...ungespeichert]; if (!ids.length) return;
      const stand = ids.map((id) => bestand.get(id));
      try {
        try { localStorage.setItem(LAGER_MARKE, '1'); } catch (e) { throw new Error('Speicher voll'); }
        await mitAblage('readwrite', (a) => { ids.forEach((id, i) => { if (stand[i]) a.put({ ...stand[i], id }); }); });
        ids.forEach((id, i) => { if (bestand.get(id) === stand[i]) ungespeichert.delete(id); });   // inzwischen geaendert: noch einmal
        const fertig = new Set(ids), rest = offeneRoh(); if (rest.some((e) => fertig.has(e.transaktionId))) schreiben(LAGER_OFFEN, rest.filter((e) => !fertig.has(e.transaktionId)));
        speicherFehler = '';
      } catch (e) { speicherFehler = (e && e.message) || 'unbekannt'; console.warn('TSE-Relay: Signatur noch nicht gespeichert, wird wiederholt', e); }
    });
    return schreibt;
  }
  function merken(id, eintrag) { bestand.set(id, eintrag); ungespeichert.add(id); return sichern(); }
  // Beim Start: Bestand laden, alte Liste aus localStorage uebernehmen. Die alte Liste verschwindet erst nach dem Speichern.
  async function laden() {
    try {
      const alt = lesen(LAGER_SIGNATUREN, null), hatAlt = alt && typeof alt === 'object' && !Array.isArray(alt);
      if (!hatAlt && !aktiv() && !localStorage.getItem(LAGER_MARKE)) return;
      for (const z of await mitAblage('readonly', (a) => a.getAll()) || []) { const { id, ...e } = z; if (!ungespeichert.has(id)) bestand.set(id, e); }
      if (hatAlt) {
        for (const [id, e] of Object.entries(alt)) if (e && e.status === 'signiert' && !bestand.has(id)) { bestand.set(id, e); ungespeichert.add(id); }
        await sichern();
        if (!ungespeichert.size) localStorage.removeItem(LAGER_SIGNATUREN);
      }
      const rest = offeneRoh(), neu = rest.filter((e) => !bestand.has(e.transaktionId) || ungespeichert.has(e.transaktionId)); if (neu.length !== rest.length) schreiben(LAGER_OFFEN, neu);
    } catch (e) { speicherFehler = (e && e.message) || 'unbekannt'; console.warn('TSE-Relay: Signaturliste nicht lesbar', e); }
  }
  let geladen = null;
  const neuLaden = () => (geladen = laden());
  async function allesLoeschen() {        // nur Fernbefehl „Datenbank leeren“ / „Geraet verloren“
    bestand.clear(); ungespeichert.clear(); try { localStorage.removeItem(LAGER_MARKE); localStorage.removeItem(LAGER_SIGNATUREN); } catch (e) { /* */ }
    return new Promise((ok) => { try { const q = indexedDB.deleteDatabase(DB_NAME); q.onsuccess = q.onerror = q.onblocked = () => ok(); } catch (e) { ok(); } });
  }

  function offeneRoh() { const o = lesen(LAGER_OFFEN, []); return Array.isArray(o) ? o : []; }
  function offene() { return offeneRoh().filter((e) => !bestand.has(e.transaktionId)); }
  function status(transaktionId) { const s = bestand.get(transaktionId); if (s) return s; const o = offeneRoh().find((e) => e.transaktionId === transaktionId); return o ? { status: 'ausstehend', seit: o.seit } : null; }
  function signaturen() { const s = {}; offene().forEach((e) => { s[e.transaktionId] = { status: 'ausstehend', seit: e.seit }; }); bestand.forEach((e, id) => { s[id] = e; }); return s; }

  // fetch mit hartem Zeitlimit. Ein haengender Mini-PC darf die Kasse nie aufhalten.
  function anfrage(pfad, { methode = 'GET', body = null, mitToken = true, adresse = null } = {}) {
    const basis = basisAdresse(adresse);
    if (!basis) return Promise.reject(new Error('keine Relay-Adresse eingestellt'));
    if (!adresseErlaubt(basis)) return Promise.reject(new Error('Adresse außerhalb des eigenen Netzes nur mit https://'));
    const c = new AbortController();
    const uhr = setTimeout(() => c.abort(), TIMEOUT_MS);
    const kopf = { 'Accept': 'application/json' };
    if (body) kopf['Content-Type'] = 'application/json';
    if (mitToken) kopf['Authorization'] = 'Bearer ' + token();
    return fetch(basis + pfad, { method: methode, headers: kopf, body: body ? JSON.stringify(body) : undefined, signal: c.signal, cache: 'no-store' })
      .then((r) => r.json().catch(() => ({})).then((daten) => ({ http: r.status, daten: daten || {} })))
      .finally(() => clearTimeout(uhr));
  }

  function alsSigniert(id, daten, anfrageDaten) {
    const a = anfrageDaten || {};
    // 0.2.0 (KC-PCM-DSFINVK): Kasse, Vorgangsart und Zeiten bleiben an der Signatur - der Finanzamt-Export braucht sie.
    // tseStartzeit/tseEndzeit = Zeitstempel der TSE selbst (falls der Dienst sie liefert), sonst die Zeiten der Kasse.
    const e = { status: 'signiert', signatur: daten.signatur, signaturzaehler: daten.signaturzaehler, transaktionsnummer: daten.transaktionsnummer, tseSeriennummer: daten.tseSeriennummer, signiertAm: new Date().toISOString(),
      kasseId: a.kasseId || '', vorgangsart: a.vorgangsart || VORGANGSART, startzeit: daten.tseStartzeit || a.startzeit || '', endzeit: daten.tseEndzeit || a.endzeit || '' };
    // 0.3.0: liefert der Dienst die Vorgangsdaten nicht zurueck, gelten die mitgeschickten (genau diese hat er signiert).
    const vd = typeof daten.vorgangsdaten === 'string' ? daten.vorgangsdaten : a.vorgangsdaten;
    if (typeof vd === 'string' && vd && vd.length <= 1000) e.vorgangsdaten = vd;
    if (daten.umgebung === 'TEST') e.umgebung = 'TEST'; // T4: Signatur ohne rechtliche Wirkung, Bon und Export sagen das
    merken(id, e);
    stammMerken(daten);
    signaturenMelden();
  }

  // ---- 0.2.0 (KC-PCM-DSFINVK): Signaturen und TSE-Stammdaten an den PC-Manager melden ---------------------------------
  // Über denselben sicheren Weg wie Trinkgeld und Entnahmen (Kennzeichen kcArt), mit eigener Warteschlange dort.
  // Der Bon selbst bleibt unberührt. Nur bei eingeschaltetem Schalter; nie ein Fehler nach außen.
  // TSE-Stammdaten (Algorithmus, Zeitformat, Schlüssel, Zertifikat) liefert der Mini-PC-Dienst OPTIONAL in der Antwort
  // von /signieren mit (Feld tse). Fehlen sie, bleibt das im Finanzamt-Export ein sichtbarer Befund - es wird nichts erfunden.
  const LAGER_STAMM = 'kc_tse_stamm_v1';
  const STAMM_FELDER = ['signaturAlgorithmus', 'zeitformat', 'vorgangsdatenKodierung', 'publicKey', 'zertifikat', 'zertifikat2'];
  function stammMerken(daten) {
    try {
      const serie = String(daten.tseSeriennummer || ''), t = daten.tse;
      if (!serie || !t || typeof t !== 'object') return;
      const neu = { tseSeriennummer: serie };
      for (const f of STAMM_FELDER) if (typeof t[f] === 'string' && t[f]) neu[f] = t[f].slice(0, 1000);
      const alle = lesen(LAGER_STAMM, {}), alt = alle[serie] || {};
      if (STAMM_FELDER.every((f) => (alt[f] || '') === (neu[f] || ''))) return;
      alle[serie] = { ...neu, gemeldet: false }; schreiben(LAGER_STAMM, alle);
    } catch (e) { /* nur Zusatzangaben */ }
  }
  // KC-KASSE-MELDEFENSTER (r141, Paket F6): Bisher wurde 'gemeldet' sofort nach dem Anstoßen gesetzt, noch bevor
  // recordReliable die Meldung vorgemerkt hatte. Schlug das Vormerken fehl (Speicher voll) oder wurde die Seite in
  // dieser Lücke neu geladen, galt die Signatur als gemeldet und kam nie beim PC-Manager an. Jetzt wird 'gemeldet' erst
  // gesetzt, wenn recordReliable ausdrücklich true liefert (angekommen oder sicher vorgemerkt). Bis dahin merkt sich
  // 'inMeldung', was schon unterwegs ist, damit der nächste Takt dieselbe Signatur nicht ein zweites Mal schickt.
  const inMeldung = new Set();
  function melden(sender, kennung, nutzlast, wennGesichert) {
    if (inMeldung.has(kennung)) return false;
    inMeldung.add(kennung);
    let lauf;
    try { lauf = Promise.resolve(sender('sale', nutzlast)); } catch (e) { lauf = Promise.resolve(false); }
    lauf.then((ok) => { if (ok === true) wennGesichert(); }, () => {}).finally(() => { inMeldung.delete(kennung); });
    return true;
  }
  function signaturenMelden() {
    try {
      const sender = global.KCSyncLiveEvent && global.KCSyncLiveEvent.recordReliable;
      if (!aktiv() || typeof sender !== 'function') return 0;
      const kasse = (master() && master().registerId) || '';
      const stamm = lesen(LAGER_STAMM, {});
      for (const serie of Object.keys(stamm)) {
        const e = stamm[serie]; if (!e || e.gemeldet) continue;
        const { gemeldet, ...p } = e;
        melden(sender, 'tse-stamm:' + serie, { kcArt: 'tse-stamm', id: 'tse-stamm:' + serie, registerId: kasse, time: new Date().toISOString(), ...p }, () => {
          const alle = lesen(LAGER_STAMM, {}); if (alle[serie]) { alle[serie].gemeldet = true; schreiben(LAGER_STAMM, alle); }
        });
      }
      let n = 0;
      for (const [id, e] of bestand) {
        if (e.gemeldet) continue;
        if (n >= MAX_PRO_RUNDE) break;
        const p = { kcArt: 'tse', id: 'tse:' + id, transactionId: id, registerId: e.kasseId || kasse, time: e.signiertAm, signatur: e.signatur, signaturzaehler: e.signaturzaehler, transaktionsnummer: e.transaktionsnummer, tseSeriennummer: e.tseSeriennummer, vorgangsart: e.vorgangsart || VORGANGSART, startzeit: e.startzeit || '', endzeit: e.endzeit || '' };
        if (e.vorgangsdaten) p.vorgangsdaten = e.vorgangsdaten;
        if (e.umgebung) p.umgebung = e.umgebung;
        if (!melden(sender, 'tse:' + id, p, () => {
          const jetzt = bestand.get(id); if (jetzt) merken(id, { ...jetzt, gemeldet: true });
        })) continue;
        n++;
      }
      return n;
    } catch (e) { console.warn('TSE-Relay: Melden an den PC-Manager fehlgeschlagen', e); return 0; }
  }
  const LAEUFT = 'Anfrage läuft';
  // Erstversuch direkt nach dem Verkauf: zaehlt noch nicht als offen (kein Aufblinken des
  // Hinweises bei jedem erfolgreichen Verkauf) und wird vom Takt nicht doppelt geschickt.
  function inArbeit(e) { return e.letzterFehler === LAEUFT && Date.now() - Date.parse(e.letzterVersuch || 0) < TIMEOUT_MS + 3000; }
  function alsAusstehend(anfrageDaten, grund, inRelayWarteschlange, abgelehnt = false) {
    const id = anfrageDaten.transaktionId; if (bestand.has(id)) return; // schon signiert (zweite Anfrage kam spaeter zurueck)
    const liste = offeneRoh();
    let eintrag = liste.find((e) => e.transaktionId === id);
    if (!eintrag) { eintrag = { ...anfrageDaten, seit: new Date().toISOString(), versuche: 0 }; liste.push(eintrag); }
    if (grund !== LAEUFT) eintrag.versuche = (eintrag.versuche || 0) + 1;
    eintrag.letzterFehler = String(grund || 'unbekannt').slice(0, 120);
    eintrag.letzterVersuch = new Date().toISOString();
    if (inRelayWarteschlange) eintrag.inRelayWarteschlange = true;
    if (abgelehnt) eintrag.abgelehnt = true; else if (grund !== LAEUFT) delete eintrag.abgelehnt;
    schreiben(LAGER_OFFEN, liste);
  }

  // Eine /signieren-Anfrage. Liefert immer ein Promise, das NIE rejected.
  function signieren(anfrageDaten) {
    return anfrage('/signieren', { methode: 'POST', body: anfrageDaten }).then(({ http, daten }) => {
      if (http === 200 && daten.ok === true && daten.signatur) { alsSigniert(anfrageDaten.transaktionId, daten, anfrageDaten); return true; }
      alsAusstehend(anfrageDaten, daten.grund || ('HTTP ' + http), daten.inWarteschlangeGestellt === true, http === 400 || http === 422 || http === 502 && daten.grund === 'tse_lehnt_ab');
      return false;
    }).catch((err) => {
      const zuSpaet = err && err.name === 'AbortError';
      alsAusstehend(anfrageDaten, zuSpaet ? 'Zeitüberschreitung' : (err && err.message) || 'nicht erreichbar', false);
      // T5: Der Dienst signiert nach dem Abbruch weiter. Bald noch einmal fragen, statt auf den naechsten Takt (30 s) zu warten.
      if (zuSpaet && !nachfrage && !laeuft) nachfrage = setTimeout(() => { nachfrage = null; nachtragen(); }, NACHFRAGE_MS);
      return false;
    }).then((ok) => { hinweisAktualisieren(); return ok; });
  }

  // Aufruf aus completeSale() - NACH dem vollstaendigen Abschluss, nicht awaited.
  // 0.3.0: auch Storno und Reklamation (art 'bon'), Trinkgeld und Entnahme. Jeder Vorgang wird nur einmal angestossen.
  function signiereVorgang(rec, art = 'bon') {
    try {
      if (!aktiv() || !rec || rec.training) return;
      const id = art === 'entnahme' ? rec.withdrawalId : art === 'bon' ? rec.transactionId : rec.id; // Trinkgeld, Gutschein, Einlage (0.6.0, KC-KASSE-EINZELBUCHUNG)
      if (!id || status(id)) return;
      if (art === 'entnahme' && rec.complaint && rec.complaint.refundTransactionId) return; // der Rueckerstattungs-Bon ist schon signiert
      let cent = Number.isFinite(Number(rec.dueCents)) && art === 'bon' ? Number(rec.dueCents) : Math.round(Number((art === 'bon' ? rec.due : rec.amount) || 0) * 100);
      if (art === 'entnahme') cent = -cent;            // Geld aus der Kasse
      if (art !== 'bon' && !cent) return;               // reine Protokolleintraege (Reklamation ohne eigene Auszahlung)
      const anfrageDaten = {
        transaktionId: id,
        kasseId: rec.registerId || (master() && master().registerId) || '',
        vorgangsart: VORGANGSART,
        startzeit: rec.startTime || rec.time,
        endzeit: rec.endTime || rec.time,
        betragCent: cent
      };
      const vd = vorgangsdaten(rec, art);
      if (vd) anfrageDaten.vorgangsdaten = vd;
      // Sofort als "ausstehend" merken - geht die Kasse waehrend der Anfrage aus, ist der
      // Vorgang trotzdem auf der Nachtrage-Liste.
      alsAusstehend(anfrageDaten, LAEUFT, false);
      signieren(anfrageDaten);
    } catch (e) { console.warn('TSE-Relay: Vorgang konnte nicht angestossen werden', e); }
  }
  // processData kommt aus dem gemeinsamen Export-Kern - Signatur, Bon und Finanzamt-Export nennen dieselben Betraege.
  function vorgangsdaten(rec, art) {
    try { return (global.KCDsfinvkExportCore && global.KCDsfinvkExportCore.vorgangsdaten(art, rec)) || null; } catch (e) { console.warn('TSE-Relay: Vorgangsdaten', e); return null; }
  }

  // ---- 0.3.0 (KC-KASSE-BON-PFLICHTANGABEN): TSE-Angaben fuer den Bon (§ 6 KassenSichV) ---------------------------------
  // null            = TSE aus und Vorgang nie signiert: der Bon bleibt ohne TSE-Block, es wird nichts vorgetaeuscht.
  // {ausfall:true}  = angestossen, aber (noch) keine Signatur: der Ausfall muss auf dem Beleg erkennbar sein.
  // sonst die Angaben der TSE; qr nur, wenn ALLE Felder des amtlichen Pruef-QR-Codes vorhanden sind.
  function belegAngaben(rec) {
    try {
      if (!rec || rec.training) return null;
      const e = status(rec.transactionId);
      if (!e || e.status !== 'signiert') return e ? { ausfall: true } : aktiv() ? { ausfall: true, nieAngestossen: true } : null; // nieAngestossen: Bon von vor der TSE
      const st = lesen(LAGER_STAMM, {})[e.tseSeriennummer] || {}, test = e.umgebung === 'TEST';
      const iso = (w) => { const t = Date.parse(w); return Number.isFinite(t) ? new Date(t).toISOString() : ''; };
      const a = { kasse: e.kasseId || rec.registerId || '', tseSeriennummer: e.tseSeriennummer || '', transaktionsnummer: e.transaktionsnummer, signaturzaehler: e.signaturzaehler, pruefwert: e.signatur || '', start: iso(e.startzeit), ende: iso(e.endzeit) };
      if (test) { a.test = true; a.qr = null; return a; } // T4: kein amtlicher Pruef-QR-Code fuer eine Test-Signatur
      const f = ['V0', a.kasse, e.vorgangsart, e.vorgangsdaten, a.transaktionsnummer, a.signaturzaehler, a.start, a.ende, st.signaturAlgorithmus, st.zeitformat, a.pruefwert, st.publicKey];
      a.qr = f.every((x) => x !== undefined && x !== null && String(x) !== '' && !String(x).includes(';')) ? f.join(';') : null;
      return a;
    } catch (e) { console.warn('TSE-Relay: Angaben fuer den Bon', e); return { ausfall: true }; }
  }
  // Vor dem automatischen Druck kurz auf die Signatur warten (hoechstens ms). Ohne TSE sofort.
  function warteAufSignatur(id, ms = TIMEOUT_MS + 300) {
    if (!aktiv() || !id) return Promise.resolve(false);
    const ende = Date.now() + ms;
    return new Promise((fertig) => { (function schau() { const e = status(id); if (e && e.status === 'signiert') return fertig(true); if (Date.now() >= ende || (e && !offene().some((o) => o.transaktionId === id && inArbeit(o)))) return fertig(false); setTimeout(schau, 100); })(); });
  }

  // Automatisches Nachtragen. Reihenfolge: Mini-PC erreichbar? -> dessen Warteschlange
  // verarbeiten lassen -> fuer jeden lokal offenen Vorgang /signieren erneut (die Signatur
  // selbst liefert nur /signieren). Vorgaenge, die der Dienst selbst noch als offen fuehrt,
  // werden in dieser Runde uebersprungen (TSE ist dann offensichtlich noch nicht bereit).
  async function nachtragen() {
    if (laeuft || !aktiv()) return letzteRunde;
    await geladen; if (ungespeichert.size) await sichern();
    if (laeuft) return letzteRunde;
    signaturenMelden(); // 0.2.0: noch nicht gemeldete Signaturen (auch aus der Zeit vor 0.2.0) an den PC-Manager nachreichen
    const liste = offene().filter((e) => !inArbeit(e));
    if (!liste.length) { hinweisAktualisieren(); return letzteRunde; }
    laeuft = true;
    const runde = { zeit: new Date().toISOString(), erreichbar: false, signiert: 0, offen: liste.length };
    try {
      const gesund = await anfrage('/health', { mitToken: false }).catch(() => null);
      runde.erreichbar = !!(gesund && gesund.daten && gesund.daten.ok === true);
      runde.tseVerfuegbar = !!(gesund && gesund.daten && gesund.daten.tseVerfuegbar === true);
      if (!runde.erreichbar || !runde.tseVerfuegbar) return runde;
      await anfrage('/warteschlange/verarbeiten', { methode: 'POST' }).catch(() => null);
      const ws = await anfrage('/warteschlange').catch(() => null);
      const nochImRelay = new Set(ws && ws.daten && Array.isArray(ws.daten.offen) ? ws.daten.offen : []);
      // T1: Frueher kamen je Runde immer die ersten 20 dran. Lehnte der Dienst sie dauerhaft ab (Entnahme ohne steuerliche
      // Einordnung), wurde danach kein Verkauf mehr nachsigniert. Jetzt zuerst, was am laengsten nicht versucht wurde;
      // Abgelehntes hinten an und nur stuendlich. Es bleibt sichtbar offen, nichts wird verworfen.
      const alter = (e) => Date.parse(e.letzterVersuch || 0) || 0;
      const dran = liste.filter((e) => !nochImRelay.has(e.transaktionId) && !(e.abgelehnt && Date.now() - alter(e) < ABGELEHNT_WARTEN_MS))
        .sort((a, b) => (a.abgelehnt ? 1 : 0) - (b.abgelehnt ? 1 : 0) || alter(a) - alter(b));
      for (const eintrag of dran.slice(0, MAX_PRO_RUNDE)) {
        if (!aktiv()) break;
        const { seit, versuche, letzterFehler, letzterVersuch, inRelayWarteschlange, abgelehnt, ...anfrageDaten } = eintrag;
        if (await signieren(anfrageDaten)) runde.signiert++;
      }
    } catch (e) {
      console.warn('TSE-Relay: Nachtragen fehlgeschlagen', e);
    } finally {
      laeuft = false;
      runde.offen = offene().length;
      letzteRunde = runde;
      hinweisAktualisieren();
    }
    return runde;
  }

  // Unaufdringlicher Hinweis im Kopfbereich - nur wenn eingeschaltet UND etwas offen ist.
  // Fest positioniert (styles.css), damit sich an der Anordnung der Kopfzeile nichts verschiebt.
  function hinweisAktualisieren() {
    try {
      const anzahl = aktiv() ? offene().filter((e) => !inArbeit(e)).length : 0;
      let knoten = document.getElementById('kcTseHinweis');
      if (!anzahl) { if (knoten) knoten.remove(); return; }
      if (!knoten) {
        const kopf = document.querySelector('.app-header');
        if (!kopf) return;
        knoten = document.createElement('span');
        knoten.id = 'kcTseHinweis';
        knoten.className = 'kc-tse-hinweis';
        knoten.setAttribute('role', 'status');
        kopf.appendChild(knoten);
        lageMitfuehren();
      }
      knoten.textContent = 'TSE ⏳ ' + anzahl;
      // Die Kopfzeile liegt je nach Layout an verschiedenen Stellen (klassisch oben ueber die
      // ganze Breite, im neuen Layout rechts oben). Der Hinweis haengt deshalb an ihrer
      // tatsaechlichen Lage: links unten in der Kopfzeile, ueber dem Rand des Logos.
      const r = kopfRechteck();
      if (r) { knoten.style.left = Math.round(r.left + 2) + 'px'; knoten.style.top = Math.round(r.bottom - knoten.offsetHeight - 1) + 'px'; }
      knoten.title = anzahl + ' Vorgang/Vorgänge noch ohne TSE-Signatur - wird automatisch nachgetragen (Entwicklung).';
    } catch (e) { /* reiner Hinweis */ }
  }

  function kopfRechteck() {
    const k = document.querySelector('.app-header');
    const r = k && k.getBoundingClientRect();
    return r && r.width > 0 && r.height > 0 ? r : null;
  }
  let lageBeobachter = false;
  function lageMitfuehren() {
    if (lageBeobachter) return; lageBeobachter = true;
    global.addEventListener('resize', () => { if (document.getElementById('kcTseHinweis')) hinweisAktualisieren(); });
  }

  // Zeitgeber nur, solange eingeschaltet. Wird beim Start und nach dem Speichern der
  // Einstellungen aufgerufen.
  function einstellungenGeaendert() {
    try {
      if (aktiv()) {
        if (!takt) takt = setInterval(nachtragen, TAKT_MS);
        setTimeout(nachtragen, 1500);
      } else if (takt) { clearInterval(takt); takt = null; }
      hinweisAktualisieren();
    } catch (e) { /* nie nach aussen */ }
  }

  // Nur fuer den Entwicklungsbereich in den Einstellungen.
  async function verbindungTesten(adresse) {
    try {
      const r = await anfrage('/health', { mitToken: false, adresse: adresse == null ? null : adresse });
      return { ok: r.daten.ok === true, http: r.http, tseVerfuegbar: r.daten.tseVerfuegbar === true, warteschlangeLaenge: r.daten.warteschlangeLaenge };
    } catch (e) {
      return { ok: false, fehler: e && e.name === 'AbortError' ? 'Zeitüberschreitung (2 s)' : (e && e.message) || 'nicht erreichbar' };
    }
  }

  // Knoepfe im Einstellungsbereich "TSE (Entwicklung)". Fehlen die Elemente, passiert nichts.
  function statusText() {
    const o = offene().length, s = Object.fromEntries(bestand), signiert = bestand.size;
    const r = letzteRunde ? ` · letzte Nachtrage-Runde ${new Date(letzteRunde.zeit).toLocaleTimeString('de-DE')}: ${letzteRunde.erreichbar ? (letzteRunde.tseVerfuegbar ? letzteRunde.signiert + ' nachgetragen' : 'TSE nicht verfügbar') : 'Mini-PC nicht erreichbar'}` : '';
    const ab = offene().filter((e) => e.abgelehnt).length, probe = Object.values(s).filter((e) => e && e.umgebung === 'TEST').length;
    return `Signiert: ${signiert}${probe ? ` (davon ${probe} nur Testumgebung)` : ''} · offen: ${o}${ab ? ` (davon ${ab} vom Dienst abgelehnt)` : ''} · Passwort ${token() ? 'hinterlegt' : 'FEHLT'}${speicherFehler ? ` · ⚠ Signaturen noch nicht gespeichert (${speicherFehler})` : ''}${r}`;
  }
  function knoepfeVerdrahten() {
    const $ = (id) => document.getElementById(id);
    const test = $('tseRelayTestBtn'), nach = $('tseRelayNachtragenBtn'), aus = $('tseRelayStatus');
    if (!test || !nach || !aus) return;
    const zeigen = (text) => { aus.textContent = text; };
    test.onclick = async () => {
      zeigen('Teste Verbindung …');
      const eingabe = $('tseRelayAdresseSetting') ? $('tseRelayAdresseSetting').value : null;
      const r = await verbindungTesten(eingabe);
      zeigen((r.ok ? `✓ Mini-PC erreichbar · TSE ${r.tseVerfuegbar ? 'verfügbar' : 'NICHT verfügbar'} · Warteschlange ${r.warteschlangeLaenge ?? '?'}` : `✗ Nicht erreichbar (${r.fehler || 'HTTP ' + r.http})`) + ' · ' + statusText());
    };
    nach.onclick = async () => {
      if (!aktiv()) { zeigen('Schalter ist aus (bzw. noch nicht gespeichert) - es wird nichts nachgetragen. ' + statusText()); return; }
      zeigen('Trage nach …');
      await nachtragen();
      zeigen(statusText());
    };
    const tab = document.querySelector('[data-settings-tab="tse-entwicklung"]');
    if (tab) tab.addEventListener('click', () => zeigen(statusText()));
  }

  global.KCTseRelay = { VERSION, signiereVorgang, belegAngaben, warteAufSignatur, nachtragen, signaturenMelden, einstellungenGeaendert, adresseErlaubt, verbindungTesten, offene, status, signaturen, neuLaden, bereit: () => geladen.then(() => schreibt), allesLoeschen, setzeToken, hatToken: () => !!token(), letzteRunde: () => letzteRunde };
  try { knoepfeVerdrahten(); } catch (e) { /* nur Einstellungsbereich */ }
  neuLaden().then(() => { signaturenMelden(); hinweisAktualisieren(); });
  einstellungenGeaendert();
})(window);
